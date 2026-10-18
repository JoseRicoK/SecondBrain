import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  profile: vi.fn(),
  usage: vi.fn(),
  db: {} as any,
}));
vi.mock("@/lib/supabase", () => ({ getDatabaseClient: () => m.db }));
vi.mock("@/lib/subscription-operations", () => ({
  getUserProfile: m.profile,
  getUserMonthlyUsage: m.usage,
}));
import { getSubscriptionSnapshot } from "@/lib/subscription-snapshot";
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-10-16"));
  m.profile.mockResolvedValue({
    subscription: {
      plan: "pro",
      status: "active",
      currentPeriodEnd: new Date("2026-12-01"),
    },
    isFirstLogin: false,
  });
  m.usage.mockResolvedValue({ month: "2026-12", personalChatMessages: 7 });
  m.db = {
    rpc: vi.fn().mockResolvedValue({ data: false }),
    from: vi.fn(() => m.db),
    select: vi.fn(() => m.db),
    eq: vi.fn(() => m.db),
    single: vi.fn().mockResolvedValue({
      data: {
        personal_chat_messages: 75,
        person_chat_messages: 250,
        statistics_access: -1,
      },
    }),
  };
});
it("uses catalogue quotas and resets December usage in January", async () => {
  const snapshot = await getSubscriptionSnapshot("owner");
  expect(snapshot.currentPlan).toBe("pro");
  expect(snapshot.planLimits).toMatchObject({
    personalChatMessages: 75,
    personChatMessages: 250,
    statisticsAccess: -1,
    hasStatistics: true,
  });
  expect(snapshot.resetAt.toISOString()).toBe("2027-01-01T00:00:00.000Z");
  expect(m.profile).toHaveBeenCalledWith("owner");
  expect(m.usage).toHaveBeenCalledWith("owner");
  expect(snapshot.needsUpgrade).toBe(false);
});
it.each(["expired", "inactive"])(
  "downgrades %s subscription to effective free access",
  async (state) => {
    m.profile.mockResolvedValue({
      subscription: {
        plan: "pro",
        status: state === "inactive" ? "inactive" : "active",
        currentPeriodEnd: new Date("2026-01-01"),
      },
    });
    const snapshot = await getSubscriptionSnapshot("owner");
    expect(snapshot.currentPlan).toBe("free");
    expect(snapshot.needsUpgrade).toBe(true);
    expect(m.db.eq).toHaveBeenCalledWith("id", "free");
  },
);
it("fails closed for missing profiles or unavailable catalogue", async () => {
  m.profile.mockResolvedValueOnce(null);
  await expect(getSubscriptionSnapshot("owner")).rejects.toThrow(
    "Profile not found",
  );
  m.db.single.mockResolvedValueOnce({ data: null });
  await expect(getSubscriptionSnapshot("owner")).rejects.toThrow(
    "Plan limits unavailable",
  );
});

it.each(["free", "pro", "elite"])(
  "grants courtesy PRO to inactive %s without rewriting billing",
  async (plan) => {
    m.db.rpc.mockResolvedValue({ data: true });
    m.profile.mockResolvedValue({ subscription: { plan, status: "inactive" } });
    const snapshot = await getSubscriptionSnapshot("owner");
    expect(snapshot).toMatchObject({
      currentPlan: "pro",
      complimentaryPro: true,
      subscription: { plan, status: "inactive" },
      needsUpgrade: false,
    });
    expect(m.db.eq).toHaveBeenCalledWith("id", "pro");
  },
);
it("preserves active Elite privileges during courtesy access", async () => {
  m.db.rpc.mockResolvedValue({ data: true });
  m.profile.mockResolvedValue({
    subscription: { plan: "elite", status: "active" },
  });
  expect(await getSubscriptionSnapshot("owner")).toMatchObject({
    currentPlan: "elite",
    complimentaryPro: false,
  });
});
it("fails closed when courtesy policy cannot be read", async () => {
  m.db.rpc.mockResolvedValue({ data: null });
  await expect(getSubscriptionSnapshot("owner")).rejects.toThrow(
    "Courtesy access unavailable",
  );
});
