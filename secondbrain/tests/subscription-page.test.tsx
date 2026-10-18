// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import SubscriptionPage from "@/app/subscription/page";
const m = vi.hoisted(() => ({
  auth: {} as any,
  sub: {} as any,
  push: vi.fn(),
  router: { push: vi.fn() },
  params: new URLSearchParams(),
  request: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => m.router,
  useSearchParams: () => m.params,
}));
vi.mock("@/contexts/SupabaseAuthContext", () => ({
  useSupabaseAuthContext: () => m.auth,
}));
vi.mock("@/hooks/useSubscription", () => ({ useSubscription: () => m.sub }));
vi.mock("@/lib/authenticated-fetch", () => ({ authenticatedFetch: m.request }));
vi.mock("@/components/BillingPortalButton", () => ({
  default: ({ userId }: any) => <button>Portal {userId}</button>,
}));
vi.mock("@/components/CheckoutForm", () => ({
  default: ({ plan, userId, enabled }: any) => (
    <div role="status">
      Checkout {plan.name} {userId} {String(enabled)}
    </div>
  ),
}));
const catalog = (extra = {}) => ({
  free: "",
  pro: "price_pro",
  elite: "price_elite",
  checkoutEnabled: false,
  ...extra,
});
beforeEach(() => {
  vi.clearAllMocks();
  m.auth = { user: { uid: "owner", email: "a@example.com" }, loading: false };
  m.sub = {
    currentPlan: "free",
    userProfile: { subscription: { status: "active" } },
  };
  m.params = new URLSearchParams();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({ ok: true, json: async () => catalog() }),
  );
  vi.stubGlobal("alert", vi.fn());
  vi.stubGlobal("confirm", vi.fn().mockReturnValue(true));
});
const ready = async () =>
  screen.findByRole("button", { name: "Seleccionar plan Pro" });
const select = (plan: string) =>
  fireEvent.click(
    screen.getByRole("button", { name: `Seleccionar plan ${plan}` }),
  );
it("shows loading, then fallback quotas and disabled payment disclosure", async () => {
  render(<SubscriptionPage />);
  expect(screen.getByText("Cargando planes...")).toBeVisible();
  await ready();
  expect(screen.getByText(/Los pagos estarán disponibles/)).toBeVisible();
  expect(
    screen.getByText("50 mensajes de chat personal por mes"),
  ).toBeVisible();
  select("Elite");
  expect(
    screen.getByRole("button", { name: "Seleccionar plan Elite" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByText("Informes de estadísticas ilimitados")).toBeVisible();
});
it("uses authoritative catalogue quotas and honours selected plan URL", async () => {
  m.params = new URLSearchParams("plan=elite");
  vi.mocked(fetch).mockResolvedValueOnce({
    ok: true,
    json: async () =>
      catalog({
        limits: {
          elite: {
            personalChatMessages: 123,
            personChatMessages: 456,
            statisticsAccess: 8,
          },
        },
      }),
  } as Response);
  render(<SubscriptionPage />);
  await ready();
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Seleccionar plan Elite" }),
    ).toHaveAttribute("aria-pressed", "true"),
  );
  expect(
    screen.getByText("123 mensajes de chat personal por mes"),
  ).toBeVisible();
  expect(screen.getByText("456 mensajes con personas por mes")).toBeVisible();
});
it.each(["response", "network"])(
  "fails closed when catalogue fails (%s)",
  async (kind) => {
    if (kind === "network")
      vi.mocked(fetch).mockRejectedValueOnce(new Error("offline"));
    else vi.mocked(fetch).mockResolvedValueOnce({ ok: false } as Response);
    render(<SubscriptionPage />);
    expect(
      await screen.findByRole("button", { name: "Reintentar" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /Comenzar con Pro/ }),
    ).not.toBeInTheDocument();
  },
);
it("redirects signed-out visitors", async () => {
  m.auth.user = null;
  render(<SubscriptionPage />);
  await waitFor(() => expect(m.router.push).toHaveBeenCalledWith("/"));
  await waitFor(() =>
    expect(screen.queryByText("Cargando planes...")).not.toBeInTheDocument(),
  );
  expect(screen.queryByRole("main")).not.toBeInTheDocument();
});
it("opens checkout with selected plan and can return without purchasing", async () => {
  vi.mocked(fetch).mockResolvedValueOnce({
    ok: true,
    json: async () => catalog({ checkoutEnabled: true }),
  } as Response);
  render(<SubscriptionPage />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: /Comenzar con Pro/ }));
  expect(screen.getByRole("status")).toHaveTextContent(
    "Checkout Pro owner true",
  );
  expect(m.request).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "Volver a selección de plan" }),
  );
  expect(
    screen.getByRole("button", { name: "Seleccionar plan Pro" }),
  ).toBeVisible();
});
it("existing billing customer uses portal for a different paid plan", async () => {
  m.sub.userProfile.subscription.stripeCustomerId = "cus_existing";
  vi.mocked(fetch).mockResolvedValueOnce({
    ok: true,
    json: async () => catalog({ checkoutEnabled: true }),
  } as Response);
  render(<SubscriptionPage />);
  await ready();
  expect(screen.getByRole("button", { name: "Portal owner" })).toBeVisible();
  expect(
    screen.queryByRole("button", { name: /Comenzar con Pro/ }),
  ).not.toBeInTheDocument();
});
it("active same plan offers management; cancelling can be declined", async () => {
  m.sub.currentPlan = "pro";
  render(<SubscriptionPage />);
  await ready();
  expect(screen.getByText("Ya tienes el plan Pro")).toBeVisible();
  select("Gratuito");
  vi.mocked(confirm).mockReturnValueOnce(false);
  fireEvent.click(
    screen.getByRole("button", { name: /Cancelar Suscripción y Cambiar/ }),
  );
  expect(m.request).not.toHaveBeenCalled();
});
it.each(["success", "server", "network"])(
  "handles paid cancellation %s",
  async (kind) => {
    m.sub.currentPlan = "pro";
    m.sub.userProfile.subscription.currentPeriodEnd = "2026-11-01";
    if (kind === "network")
      m.request.mockRejectedValueOnce(new Error("offline"));
    else
      m.request.mockResolvedValueOnce({
        ok: kind === "success",
        json: async () => ({ cancelAt: "2026-11-01", error: "No autorizado" }),
      });
    render(<SubscriptionPage />);
    await ready();
    select("Gratuito");
    fireEvent.click(
      screen.getByRole("button", { name: /Cancelar Suscripción y Cambiar/ }),
    );
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(m.request.mock.calls[0][0]).toBe("/api/stripe/cancel-subscription");
    expect(JSON.parse(m.request.mock.calls[0][1].body)).toEqual({
      userId: "owner",
    });
    if (kind === "success") expect(m.router.push).toHaveBeenCalledWith("/");
    else expect(m.router.push).not.toHaveBeenCalled();
  },
);
it.each(["server", "network"])(
  "shows free activation %s failure without navigating",
  async (kind) => {
    if (kind === "network")
      m.request.mockRejectedValueOnce(new Error("offline"));
    else m.request.mockResolvedValueOnce({ ok: false });
    render(<SubscriptionPage />);
    await ready();
    select("Gratuito");
    fireEvent.click(
      screen.getByRole("button", { name: /Comenzar con Gratuito/ }),
    );
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(JSON.parse(m.request.mock.calls[0][1].body)).toEqual({
      userId: "owner",
      planType: "free",
    });
  },
);

it("explains courtesy access without offering to cancel a paid subscription", async () => {
  m.sub = {
    currentPlan: "pro",
    complimentaryPro: true,
    userProfile: { subscription: { plan: "free", status: "active" } },
  };
  render(<SubscriptionPage />);
  await ready();
  expect(screen.getByLabelText("Acceso PRO de cortesía")).toBeVisible();
  expect(
    screen.getByText(/sin coste y sin fecha de finalización definida/),
  ).toBeVisible();
  select("Gratuito");
  expect(
    screen.queryByText("Cancelar Suscripción y Cambiar a Gratuito"),
  ).not.toBeInTheDocument();
});
