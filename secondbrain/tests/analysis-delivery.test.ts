import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  db: {} as any,
  publish: vi.fn(),
  process: vi.fn(),
  callback: null as any,
  options: null as any,
}));
vi.mock("@/lib/supabase", () => ({ getDatabaseClient: () => m.db }));
vi.mock("@/lib/diary-analysis-jobs", () => ({
  publishAnalysisJob: m.publish,
  processAnalysisJob: m.process,
}));
vi.mock("@vercel/queue", () => ({
  handleCallback: (callback: any, options: any) => {
    m.callback = callback;
    m.options = options;
    return callback;
  },
}));
import { GET } from "@/app/api/cron/diary-analysis/route";
import "@/app/api/queues/diary-analysis/route";
const uuid = "10000000-0000-4000-8000-000000000001";
const request = (authorization?: string) =>
  new Request("https://test.local", {
    headers: authorization ? { authorization } : {},
  });
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CRON_SECRET", "test-secret");
  m.publish.mockResolvedValue(undefined);
  m.process.mockResolvedValue(undefined);
  m.db = {
    from: vi.fn(() => m.db),
    select: vi.fn(() => m.db),
    in: vi.fn(() => m.db),
    lt: vi.fn(() => m.db),
    order: vi.fn(() => m.db),
    limit: vi.fn().mockResolvedValue({ data: [] }),
  };
});
it.each([undefined, "Bearer wrong", "Bearer TEST-secret"])(
  "rejects cron requests with invalid credential %s without reading jobs",
  async (token) => {
    expect((await GET(request(token))).status).toBe(401);
    expect(m.db.from).not.toHaveBeenCalled();
  },
);
it("rejects cron calls when no secret is configured", async () => {
  vi.stubEnv("CRON_SECRET", "");
  expect((await GET(request("Bearer "))).status).toBe(401);
});
it("recovers stale jobs and counts only successful publications", async () => {
  m.db.limit.mockResolvedValueOnce({
    data: [{ id: "a" }, { id: "b" }, { id: "c" }],
  });
  m.publish.mockRejectedValueOnce(new Error("queue unavailable"));
  const response = await GET(request("Bearer test-secret"));
  expect(await response.json()).toEqual({ published: 2 });
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(m.publish).toHaveBeenCalledTimes(3);
  expect(m.publish).toHaveBeenCalledWith({ id: "b" }, true);
  expect(m.db.in).toHaveBeenCalledWith("status", ["queued", "processing"]);
  expect(m.db.limit).toHaveBeenCalledWith(500);
});
it("returns unavailable for database failure, without publishing", async () => {
  m.db.limit.mockResolvedValueOnce({ error: new Error("private detail") });
  const response = await GET(request("Bearer test-secret"));
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: "Recovery unavailable" });
  expect(m.publish).not.toHaveBeenCalled();
});
it("empty recovery handles absent rows", async () => {
  m.db.limit.mockResolvedValueOnce({ data: null });
  expect(await (await GET(request("Bearer test-secret"))).json()).toEqual({
    published: 0,
  });
});
it.each([
  null,
  {},
  { jobId: "bad", generation: uuid },
  { jobId: uuid, generation: "bad" },
])("ignores malformed queue payload %j", async (payload) => {
  await m.callback(payload);
  expect(m.process).not.toHaveBeenCalled();
});
it("processes valid IDs only and propagates worker failures for retry", async () => {
  await m.callback({ jobId: uuid, generation: uuid });
  expect(m.process).toHaveBeenCalledWith(uuid, uuid);
  m.process.mockRejectedValueOnce(new Error("busy"));
  await expect(m.callback({ jobId: uuid, generation: uuid })).rejects.toThrow(
    "busy",
  );
});
it("bounds delivery backoff and acknowledges after eight retries", () => {
  expect(m.options.visibilityTimeoutSeconds).toBe(300);
  expect(m.options.retry(new Error(), { deliveryCount: 1 })).toEqual({
    afterSeconds: 30,
  });
  expect(m.options.retry(new Error(), { deliveryCount: 8 })).toEqual({
    afterSeconds: 240,
  });
  expect(m.options.retry(new Error(), { deliveryCount: 9 })).toEqual({
    acknowledge: true,
  });
});
