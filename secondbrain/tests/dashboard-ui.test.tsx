// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import DashboardUsers from "@/components/dashboard/DashboardUsers";
import DashboardFeedback from "@/components/dashboard/DashboardFeedback";
import DashboardOverview, {
  planLabel,
  statusLabel,
  date,
} from "@/components/dashboard/DashboardOverview";
import AdminDashboard from "@/components/dashboard/AdminDashboard";
const m = vi.hoisted(() => ({ request: vi.fn(), auth: {} as any }));
vi.mock("@/lib/authenticated-fetch", () => ({ authenticatedFetch: m.request }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => m.auth }));
vi.mock("@/components/dashboard/DiaryReanalysisDialog", () => ({
  default: ({ user, onClose }: any) => (
    <div role="dialog" aria-label="Reanálisis">
      {user.display_name}
      <button onClick={onClose}>Cerrar reanálisis</button>
    </div>
  ),
}));
const user = {
  uid: "owner",
  display_name: "Ana",
  email: "ana@example.com",
  admin: true,
  has_profile: true,
  created_at: "2026-10-01",
  last_login_at: null,
  email_confirmed: true,
  is_google_user: false,
  plan: "pro",
  effective_plan: "free",
  status: "inactive",
  entries: 3,
  people: 2,
  usage: { personalChatMessages: 7 },
};
const report = {
  id: "report-1",
  user_id: "owner",
  type: "problem",
  message: "No puedo guardar",
  display_name: "Ana",
  email: "ana@example.com",
  status: "open",
  priority: "normal",
  admin_notes: "",
  created_at: "2026-10-01",
  updated_at: "2026-10-01T10:00:00Z",
};
const overview = {
  generatedAt: "2026-10-16T12:00:00Z",
  users: 4,
  admins: 1,
  missingProfiles: 0,
  newUsers30: 2,
  activeUsers30: 3,
  entries: 6,
  people: 2,
  feedback: { open: 2, in_progress: 1 },
  feedbackTypes: { problem: 2, suggestion: 1 },
  monthly: [
    { month: "2026-09-01", users: 0, entries: 0 },
    { month: "2026-10-01", users: 4, entries: 6 },
  ],
  plans: { free: 3, pro: 1 },
  providerSubscriptions: 1,
  cancellations: 0,
  subscriptionStates: { active: 1, inactive: 3 },
  usageMonth: "2026-10-01",
  usage: {},
  transcriptions: 2,
  analysedEntries: 3,
  reports: 1,
  checkoutEnabled: false,
  billingEmailsEnabled: true,
  pendingBillingEmails: 0,
  failedBillingEmails: 1,
  billingEvents30: 2,
  catalog: [
    {
      id: "elite",
      personal_chat_messages: 100,
      person_chat_messages: 500,
      statistics_access: -1,
    },
  ],
};
const response = (data: unknown, status = 200) => ({
  ok: status === 200,
  status,
  json: async () => data,
});
beforeEach(() => {
  vi.clearAllMocks();
  m.auth = {
    user: { uid: "admin", email: "admin@example.com" },
    loading: false,
  };
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  m.request.mockImplementation(async (url: string, options?: any) => {
    if (options?.method === "PATCH") return response({ saved: true });
    if (url.includes("/overview")) return response(overview);
    if (url.includes("users?id="))
      return response({
        ...user,
        transcriptions: 1,
        analysedEntries: 2,
        feedback: 1,
        usageHistory: [
          {
            month: "2026-10-01",
            feature: "personalChatMessages",
            used: 7,
            reserved: 0,
          },
        ],
        billingEvents: [
          { id: "evt_1", type: "invoice.paid", occurred_at: "2026-10-01" },
        ],
      });
    return response({
      items: url.includes("/feedback") ? [report] : [user],
      total: 21,
      page:
        new URL(url, "https://test.local").searchParams.get("page") === "2"
          ? 2
          : 1,
      pageSize: 20,
    });
  });
});
it("user directory searches only on submit, filters, pages and opens complete detail", async () => {
  render(<DashboardUsers revision={0} onDenied={vi.fn()} />);
  await screen.findByText("ana@example.com");
  const input = screen.getByRole("textbox", { name: "Buscar usuarios" });
  fireEvent.change(input, { target: { value: "  Ana  " } });
  expect(m.request).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Buscar", exact: true }));
  await waitFor(() =>
    expect(m.request).toHaveBeenLastCalledWith(
      expect.stringContaining("q=Ana"),
      expect.anything(),
    ),
  );
  fireEvent.change(screen.getByLabelText("Plan"), {
    target: { value: "free" },
  });
  await waitFor(() =>
    expect(m.request).toHaveBeenLastCalledWith(
      expect.stringContaining("plan=free"),
      expect.anything(),
    ),
  );
  await screen.findByText("ana@example.com");
  fireEvent.click(screen.getByRole("button", { name: "Página siguiente" }));
  await waitFor(() =>
    expect(m.request).toHaveBeenLastCalledWith(
      expect.stringContaining("page=2"),
      expect.anything(),
    ),
  );
  await screen.findByText("ana@example.com");
  fireEvent.click(screen.getByRole("button", { name: "Ver ficha de Ana" }));
  const dialog = await screen.findByRole("dialog");
  expect(await within(dialog).findByText("invoice.paid")).toBeVisible();
  expect(within(dialog).getByText("Chat con el diario")).toBeVisible();
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Cerrar ventana" }),
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Volver a analizar diario de Ana" }),
  );
  expect(screen.getByRole("dialog", { name: "Reanálisis" })).toBeVisible();
  fireEvent.click(screen.getByText("Cerrar reanálisis"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
it("empty directory renders empty state with bounded pagination", async () => {
  m.request.mockResolvedValueOnce(
    response({ items: [], total: 0, page: 1, pageSize: 20 }),
  );
  render(<DashboardUsers revision={0} onDenied={vi.fn()} />);
  expect(
    await screen.findByText(/No hay usuarios que coincidan/),
  ).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Página anterior" }),
  ).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Página siguiente" }),
  ).toBeDisabled();
});
it("feedback edits send optimistic version and refresh after success", async () => {
  const updated = vi.fn();
  render(
    <DashboardFeedback revision={0} onDenied={vi.fn()} onUpdated={updated} />,
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Revisar error de Ana" }),
  );
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("Estado"), {
    target: { value: "resolved" },
  });
  fireEvent.change(within(dialog).getByLabelText("Prioridad"), {
    target: { value: "high" },
  });
  fireEvent.change(within(dialog).getByLabelText("Notas internas"), {
    target: { value: "Solucionado" },
  });
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Guardar seguimiento" }),
  );
  await waitFor(() => expect(updated).toHaveBeenCalledTimes(1));
  const patch = m.request.mock.calls.find(
    ([, options]) => options.method === "PATCH",
  )!;
  expect(JSON.parse(patch[1].body)).toEqual({
    id: "report-1",
    status: "resolved",
    priority: "high",
    notes: "Solucionado",
    version: report.updated_at,
  });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByText("Seguimiento guardado correctamente.")).toBeVisible();
});
it.each([403, 409])(
  "feedback retains draft after %s rejection and reports access denial only for forbidden",
  async (status) => {
    const denied = vi.fn(),
      updated = vi.fn();
    const original = m.request.getMockImplementation()!;
    m.request.mockImplementation((url, options) =>
      options?.method === "PATCH"
        ? Promise.resolve(response({ error: "No se pudo guardar" }, status))
        : original(url, options),
    );
    render(
      <DashboardFeedback revision={0} onDenied={denied} onUpdated={updated} />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Revisar error de Ana" }),
    );
    fireEvent.change(screen.getByLabelText("Notas internas"), {
      target: { value: "Conservar borrador" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Guardar seguimiento" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudo guardar",
    );
    expect(screen.getByLabelText("Notas internas")).toHaveValue(
      "Conservar borrador",
    );
    expect(updated).not.toHaveBeenCalled();
    expect(denied).toHaveBeenCalledTimes(status === 403 ? 1 : 0);
  },
);
it("feedback filters submit trimmed search and reset page", async () => {
  render(
    <DashboardFeedback revision={0} onDenied={vi.fn()} onUpdated={vi.fn()} />,
  );
  await screen.findByText("No puedo guardar");
  fireEvent.change(screen.getByLabelText("Buscar reportes"), {
    target: { value: "  guardar  " },
  });
  fireEvent.change(screen.getByLabelText("Tipo"), {
    target: { value: "problem" },
  });
  fireEvent.change(screen.getByLabelText("Estado"), {
    target: { value: "open" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Buscar", exact: true }));
  await waitFor(() =>
    expect(m.request).toHaveBeenLastCalledWith(
      "/api/dashboard/feedback?q=guardar&type=problem&status=open&page=1",
      expect.anything(),
    ),
  );
});
it("overview displays live totals, unlimited quota and operational states", () => {
  const users = vi.fn(),
    feedback = vi.fn();
  render(
    <DashboardOverview
      data={overview as any}
      onUsers={users}
      onFeedback={feedback}
    />,
  );
  expect(screen.getByText("Ilimitado")).toBeVisible();
  expect(screen.getByText("Habilitados")).toBeVisible();
  expect(screen.getByText("Desactivados")).toBeVisible();
  fireEvent.click(screen.getAllByText("Ver detalle →")[0]);
  expect(users).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Gestionar sugerencias y errores"));
  expect(feedback).toHaveBeenCalledTimes(1);
  expect(planLabel("unknown")).toBe("unknown");
  expect(statusLabel("unknown")).toBe("unknown");
  expect(date(null)).toBe("—");
});
it("admin gate never requests data without a settled session", () => {
  m.auth.loading = true;
  const { rerender } = render(<AdminDashboard />);
  expect(screen.getByRole("status")).toHaveTextContent("Comprobando sesión");
  expect(m.request).not.toHaveBeenCalled();
  m.auth = { user: null, loading: false };
  rerender(<AdminDashboard />);
  expect(screen.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute(
    "href",
    "/login",
  );
  expect(m.request).not.toHaveBeenCalled();
});
it("admin panel switches tabs and refreshes its server overview", async () => {
  render(<AdminDashboard />);
  await screen.findByText("Catálogo de planes");
  fireEvent.click(
    screen.getByRole("button", { name: "Usuarios", exact: true }),
  );
  expect(await screen.findByText("Usuarios y suscripciones")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Bandeja", exact: true }));
  expect(await screen.findByText("No puedo guardar")).toBeVisible();
  fireEvent.click(
    screen.getByRole("button", { name: "Actualizar", exact: true }),
  );
  await waitFor(() =>
    expect(
      m.request.mock.calls.filter(([url]) => url.includes("/overview")).length,
    ).toBe(2),
  );
});
it("server denial removes administration data", async () => {
  m.request.mockResolvedValueOnce(response({ error: "Forbidden" }, 403));
  render(<AdminDashboard />);
  expect(
    await screen.findByText("Tu cuenta no tiene permisos de administrador."),
  ).toBeVisible();
  expect(screen.queryByText("Catálogo de planes")).not.toBeInTheDocument();
});
