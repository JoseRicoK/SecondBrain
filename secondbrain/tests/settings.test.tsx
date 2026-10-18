// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import Settings from "@/components/Settings";
const mocks = vi.hoisted(() => ({
  auth: {} as any,
  subscription: {} as any,
  fetch: vi.fn(),
  profile: vi.fn(),
  password: vi.fn(),
  remove: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/hooks/useSubscription", () => ({
  useSubscription: () => mocks.subscription,
}));
vi.mock("@/lib/authenticated-fetch", () => ({
  authenticatedFetch: mocks.fetch,
}));
vi.mock("@/lib/supabase-operations", () => ({
  updateUserProfile: mocks.profile,
  updateUserPassword: mocks.password,
  deleteUserAccount: mocks.remove,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("next/image", () => ({ default: (props: any) => <img {...props} /> }));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth = {
    user: { uid: "owner", email: "ana@example.com", displayName: "Ana" },
    signOut: vi.fn(),
    isGoogleUser: false,
  };
  mocks.subscription = {
    currentPlan: "free",
    userProfile: { subscription: { status: "active" } },
    planLimits: {
      maxTranscriptions: -1,
      maxPeopleManagement: -1,
      personalChatMessages: 10,
      personChatMessages: 50,
      statisticsAccess: 0,
    },
    monthlyUsage: {
      personalChatMessages: 3,
      personChatMessages: 4,
      statisticsAccess: 0,
    },
    resetAt: new Date("2026-11-01"),
    refreshMonthlyUsage: mocks.refresh,
  };
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () =>
  fireEvent.click(screen.getByRole("button", { name: /Guardar Cambios/i }));
it("keeps verified contact readonly and rejects empty feedback", () => {
  render(<Settings userId="owner" />);
  for (const input of screen.getAllByLabelText("Tu email de contacto")) {
    expect(input).toHaveValue("ana@example.com");
    expect(input).toHaveAttribute("readonly");
  }
  expect(
    screen.getByRole("button", { name: "Enviar Sugerencia" }),
  ).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Reportar Problema" }),
  ).toBeDisabled();
  expect(screen.getByLabelText("Tu sugerencia")).toHaveAttribute(
    "maxlength",
    "5000",
  );
});
it("updates trimmed display name and password and clears secret fields", async () => {
  render(<Settings userId="owner" />);
  change("Nombre de usuario", "  Alicia  ");
  change("Nueva contraseña", "secret123");
  change("Confirmar contraseña", "secret123");
  save();
  expect(
    await screen.findByText("Perfil y contraseña actualizados correctamente"),
  ).toBeVisible();
  expect(mocks.profile).toHaveBeenCalledWith({ displayName: "Alicia" });
  expect(mocks.password).toHaveBeenCalledWith("secret123");
  expect(screen.getByLabelText("Nueva contraseña")).toHaveValue("");
});
it.each([
  ["123", "456", "Las contraseñas no coinciden"],
  ["123", "123", "La contraseña debe tener al menos 6 caracteres"],
])(
  "validates passwords %s/%s before writing",
  async (password, confirmation, error) => {
    render(<Settings userId="owner" />);
    change("Nueva contraseña", password);
    change("Confirmar contraseña", confirmation);
    save();
    expect(await screen.findByText(error)).toBeVisible();
    expect(mocks.password).not.toHaveBeenCalled();
  },
);
it("reports unchanged profile and backend update errors", async () => {
  render(<Settings userId="owner" />);
  save();
  expect(
    await screen.findByText("No se detectaron cambios para actualizar"),
  ).toBeVisible();
  mocks.profile.mockRejectedValueOnce(new Error("No se pudo actualizar"));
  change("Nombre de usuario", "Otra");
  save();
  expect(await screen.findByText("No se pudo actualizar")).toBeVisible();
  expect(screen.getByLabelText("Nombre de usuario")).toHaveValue("Otra");
});
it("Google identities cannot edit name or password", () => {
  mocks.auth.isGoogleUser = true;
  render(<Settings userId="owner" />);
  expect(screen.getByLabelText("Nombre de usuario")).toBeDisabled();
  expect(screen.queryByLabelText("Nueva contraseña")).not.toBeInTheDocument();
});
it.each([
  ["Tu sugerencia", "Enviar Sugerencia", "suggestion"],
  ["Describe el problema", "Reportar Problema", "problem"],
])(
  "persists %s and clears only the submitted draft",
  async (label, button, type) => {
    mocks.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ notificationSent: false }),
    });
    render(<Settings userId="owner" />);
    change("Tu sugerencia", "idea pendiente");
    change("Describe el problema", "fallo pendiente");
    change(label, "  Mi mensaje  ");
    fireEvent.click(screen.getByRole("button", { name: button }));
    await waitFor(() => expect(screen.getByLabelText(label)).toHaveValue(""));
    expect(JSON.parse(mocks.fetch.mock.calls[0][1].body)).toEqual({
      type,
      message: "Mi mensaje",
      userEmail: "ana@example.com",
    });
    expect(
      screen.getByLabelText(
        type === "suggestion" ? "Describe el problema" : "Tu sugerencia",
      ),
    ).not.toHaveValue("");
    expect(screen.getByText(/enviado correctamente y guardado/)).toBeVisible();
  },
);
it("retains feedback after a server error and allows retry", async () => {
  mocks.fetch.mockResolvedValueOnce({
    ok: false,
    json: async () => ({ error: "Inténtalo más tarde" }),
  });
  render(<Settings userId="owner" />);
  change("Tu sugerencia", "Mi idea");
  fireEvent.click(screen.getByRole("button", { name: "Enviar Sugerencia" }));
  expect(await screen.findByText("Inténtalo más tarde")).toBeVisible();
  expect(screen.getByLabelText("Tu sugerencia")).toHaveValue("Mi idea");
  expect(
    screen.getByRole("button", { name: "Enviar Sugerencia" }),
  ).toBeEnabled();
});
it("requires exact deletion confirmation, can cancel, and explains reauthentication", async () => {
  mocks.remove.mockRejectedValueOnce(
    new Error("volver a introducir tu contraseña"),
  );
  render(<Settings userId="owner" />);
  fireEvent.click(screen.getByRole("button", { name: "Eliminar mi cuenta" }));
  expect(
    screen.getByRole("button", { name: "Confirmar Eliminación" }),
  ).toBeDisabled();
  fireEvent.change(screen.getByPlaceholderText("Escribe ELIMINAR"), {
    target: { value: "eliminar" },
  });
  expect(
    screen.getByRole("button", { name: "Confirmar Eliminación" }),
  ).toBeDisabled();
  fireEvent.click(
    screen.getByRole("button", { name: "Cancelar", exact: true }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Eliminar mi cuenta" }));
  expect(screen.getByPlaceholderText("Escribe ELIMINAR")).toHaveValue("");
  fireEvent.change(screen.getByPlaceholderText("Escribe ELIMINAR"), {
    target: { value: "ELIMINAR" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Confirmar Eliminación" }),
  );
  expect(
    await screen.findByText(/necesitas cerrar sesión, volver a entrar/),
  ).toBeVisible();
  expect(mocks.remove).toHaveBeenCalledTimes(1);
});
it("routes free upgrades to the subscription screen", () => {
  render(<Settings userId="owner" />);
  fireEvent.click(screen.getByRole("button", { name: "Mejorar Plan" }));
  expect(mocks.push).toHaveBeenCalledWith("/subscription");
});
it("cancels paid subscription only after confirmation and refreshes usage", async () => {
  mocks.subscription.currentPlan = "pro";
  mocks.subscription.userProfile.subscription.currentPeriodEnd = "2026-11-01";
  mocks.fetch.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ message: "Cancelada", cancelAt: "2026-11-01" }),
  });
  render(<Settings userId="owner" />);
  fireEvent.click(screen.getByRole("button", { name: "Mejorar a Elite" }));
  expect(mocks.push).toHaveBeenCalledWith("/subscription?plan=elite");
  fireEvent.click(
    screen.getByRole("button", { name: "Cancelar", exact: true }),
  );
  expect(mocks.fetch).not.toHaveBeenCalled();
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: /cancelar/i }));
  await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());
  expect(mocks.fetch.mock.calls[0][0]).toBe("/api/stripe/cancel-subscription");
  fireEvent.click(await screen.findByRole("button", { name: "Entendido" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("toggles password visibility without losing typed values", () => {
  const { container } = render(<Settings userId="owner" />);
  change("Nueva contraseña", "secret123");
  const toggle = container
    .querySelector("#newPassword")!
    .parentElement!.querySelector("button")!;
  fireEvent.click(toggle);
  expect(screen.getByLabelText("Nueva contraseña")).toHaveAttribute(
    "type",
    "text",
  );
  expect(screen.getByLabelText("Confirmar contraseña")).toHaveAttribute(
    "type",
    "text",
  );
  fireEvent.click(toggle);
  expect(screen.getByLabelText("Nueva contraseña")).toHaveAttribute(
    "type",
    "password",
  );
  expect(screen.getByLabelText("Nueva contraseña")).toHaveValue("secret123");
});
it("subscription errors offer an explicit retry and signout delegates to Auth", () => {
  mocks.subscription.error = "No se pudo leer la cuota";
  render(<Settings userId="owner" />);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "No se pudo leer la cuota",
  );
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(mocks.refresh).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
  expect(mocks.auth.signOut).toHaveBeenCalledTimes(1);
});
it.each(["server", "network"])(
  "failed subscription cancellation (%s) leaves confirmation recoverable",
  async (kind) => {
    mocks.subscription.currentPlan = "elite";
    if (kind === "server")
      mocks.fetch.mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: "No se pudo cancelar ahora" }),
      });
    else mocks.fetch.mockRejectedValueOnce(new Error("Sin conexión"));
    render(<Settings userId="owner" />);
    fireEvent.click(screen.getByRole("button", { name: "Cambiar Plan" }));
    expect(mocks.push).toHaveBeenCalledWith("/subscription");
    fireEvent.click(
      screen.getByRole("button", { name: "Cancelar", exact: true }),
    );
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: /cancelar/i,
      }),
    );
    expect(
      await screen.findByText(
        kind === "server" ? "No se pudo cancelar ahora" : "Sin conexión",
      ),
    ).toBeVisible();
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeVisible();
  },
);
it("cancel confirmation can be dismissed without sending a cancellation", () => {
  mocks.subscription.currentPlan = "pro";
  render(<Settings userId="owner" />);
  fireEvent.click(
    screen.getByRole("button", { name: "Cancelar", exact: true }),
  );
  fireEvent(
    screen.getByRole("dialog"),
    new Event("cancel", { bubbles: true, cancelable: true }),
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(mocks.fetch).not.toHaveBeenCalled();
});
it.each([new Date("2026-11-01"), "2026-11-01", "invalid-date"])(
  "scheduled cancellation displays the actual end or unknown date (%s)",
  (periodEnd) => {
    mocks.subscription.currentPlan = "pro";
    mocks.subscription.userProfile.subscription = {
      status: "active",
      cancelAtPeriodEnd: true,
      currentPeriodEnd: periodEnd,
    };
    render(<Settings userId="owner" />);
    expect(screen.getByText("⚠️ Suscripción cancelada:")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Cancelar", exact: true }),
    ).not.toBeInTheDocument();
    if (periodEnd === "invalid-date")
      expect(screen.getByText(/fecha pendiente de confirmación/)).toBeVisible();
    else
      expect(screen.getByText(/domingo, 1 de noviembre de 2026/)).toBeVisible();
  },
);
it("ordinary deletion failures keep confirmation draft for retry", async () => {
  mocks.remove.mockRejectedValueOnce(new Error("No se pudo eliminar"));
  render(<Settings userId="owner" />);
  fireEvent.click(screen.getByRole("button", { name: "Eliminar mi cuenta" }));
  fireEvent.change(screen.getByPlaceholderText("Escribe ELIMINAR"), {
    target: { value: "ELIMINAR" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Confirmar Eliminación" }),
  );
  expect(await screen.findByText("No se pudo eliminar")).toBeVisible();
  expect(screen.getByPlaceholderText("Escribe ELIMINAR")).toHaveValue(
    "ELIMINAR",
  );
  expect(
    screen.getByRole("button", { name: "Confirmar Eliminación" }),
  ).toBeEnabled();
});
