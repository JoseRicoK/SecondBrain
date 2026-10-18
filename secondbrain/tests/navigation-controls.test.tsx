// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import Sidebar from "@/components/Sidebar";
import UserHeader from "@/components/UserHeader";
import SettingsDialog from "@/components/SettingsDialog";
const m = vi.hoisted(() => ({
  auth: {} as any,
  store: {} as any,
  entries: vi.fn(),
  verify: vi.fn(),
  date: vi.fn(),
  calendar: {} as any,
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => m.auth }));
vi.mock("@/lib/store", () => ({ useDiaryStore: () => m.store }));
vi.mock("@/lib/supabase-operations", () => ({
  getEntriesByMonth: m.entries,
  sendEmailVerificationToCurrentUser: m.verify,
}));
vi.mock("next/image", () => ({
  default: ({ priority, ...props }: any) => <img {...props} />,
}));
vi.mock("react-calendar", () => ({
  default: (props: any) => {
    m.calendar = props;
    return (
      <button onClick={() => props.onChange(new Date(2026, 0, 2))}>
        Elegir fecha
      </button>
    );
  },
}));
beforeEach(() => {
  vi.clearAllMocks();
  m.auth = {
    user: {
      uid: "owner",
      displayName: "Ana López",
      email: "ana@example.com",
      emailVerified: false,
    },
    signOut: vi.fn().mockResolvedValue(undefined),
  };
  m.store = {
    currentDate: "2026-01-02",
    setCurrentDate: m.date,
    dateManuallySelected: true,
  };
  m.entries.mockResolvedValue([{ date: "2026-01-02" }]);
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
it("preserves manually selected date, marks saved days and delegates navigation", async () => {
  const close = vi.fn(),
    settings = vi.fn(),
    statistics = vi.fn(),
    chat = vi.fn(),
    changed = vi.fn();
  render(
    <Sidebar
      userId="owner"
      onClose={close}
      onSettingsClick={settings}
      onStatisticsClick={statistics}
      onPersonalChatClick={chat}
      onDateChange={changed}
      isChatOpen
    />,
  );
  await waitFor(() =>
    expect(
      m.calendar.tileClassName({ date: new Date(2026, 0, 2), view: "month" }),
    ).toBe("has-entry"),
  );
  expect(
    m.calendar.tileClassName({ date: new Date(2026, 0, 3), view: "month" }),
  ).toBeNull();
  expect(
    m.calendar.tileClassName({ date: new Date(2026, 0, 2), view: "year" }),
  ).toBeNull();
  expect(m.date).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Elegir fecha" }));
  expect(m.date).toHaveBeenCalledWith("2026-01-02", true);
  expect(changed).toHaveBeenCalledTimes(1);
  for (const [name, callback] of [
    ["Cerrar menú", close],
    ["Configuración", settings],
    ["Estadísticas", statistics],
    ["Chat personal", chat],
  ] as const) {
    fireEvent.click(screen.getByRole("button", { name }));
    expect(callback).toHaveBeenCalledTimes(1);
  }
  expect(screen.getByRole("button", { name: "Chat personal" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  fireEvent.click(screen.getByRole("button", { name: "Ir al Diario de Hoy" }));
  expect(m.date).toHaveBeenLastCalledWith(
    expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    true,
  );
  act(() =>
    m.calendar.onActiveStartDateChange({
      activeStartDate: new Date(2025, 11, 1),
    }),
  );
  await waitFor(() =>
    expect(m.entries).toHaveBeenCalledWith(2025, 12, "owner"),
  );
  expect(m.calendar.formatShortWeekday("es", new Date(2026, 0, 4))).toBe("Dom");
});
it("selects today automatically only before manual selection and tolerates calendar errors", async () => {
  m.store.dateManuallySelected = false;
  m.entries.mockRejectedValue(new Error("offline"));
  render(<Sidebar userId="owner" />);
  expect(m.date).toHaveBeenCalledWith(expect.any(String), false);
  await waitFor(() => expect(console.error).toHaveBeenCalled());
  expect(
    m.calendar.tileClassName({ date: new Date(2026, 0, 2), view: "month" }),
  ).toBeNull();
  act(() => {
    m.calendar.onChange(null);
    m.calendar.onActiveStartDateChange({ activeStartDate: null });
  });
  expect(m.date).toHaveBeenCalledTimes(1);
});
it("resends verification and closes dropdown after signing out", async () => {
  m.verify.mockResolvedValueOnce(undefined);
  render(<UserHeader />);
  expect(screen.getByText("AL")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Reenviar email" }));
  expect(
    await screen.findByText(/Email de verificación enviado/),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /AL Ana López/ }));
  fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Cerrar sesión" }),
    ).not.toBeInTheDocument(),
  );
  expect(m.auth.signOut).toHaveBeenCalledTimes(1);
});
it("verification failure allows another attempt", async () => {
  m.verify.mockRejectedValueOnce(new Error("offline"));
  render(<UserHeader />);
  fireEvent.click(screen.getByRole("button", { name: "Reenviar email" }));
  expect(
    await screen.findByText("Error al enviar el email. Inténtalo más tarde."),
  ).toBeVisible();
  expect(screen.getByRole("button", { name: "Reenviar email" })).toBeEnabled();
});
it("verified users have no verification banner and email provides fallback name", () => {
  m.auth.user = { email: "ana@example.com", emailVerified: true };
  render(<UserHeader />);
  expect(screen.getByText("ana")).toBeVisible();
  expect(screen.queryByText("Email no verificado")).not.toBeInTheDocument();
});
it("renders no account controls without a user", () => {
  m.auth.user = null;
  const { container } = render(<UserHeader />);
  expect(container).toBeEmptyDOMElement();
});
it("dialog portals to body, protects inner clicks, restores focus and scroll on close", () => {
  const opener = document.createElement("button");
  document.body.appendChild(opener);
  opener.focus();
  document.body.style.overflow = "auto";
  const close = vi.fn();
  const { unmount } = render(
    <SettingsDialog label="Confirmación" onClose={close}>
      <button>Dentro</button>
    </SettingsDialog>,
  );
  const dialog = screen.getByRole("dialog", { name: "Confirmación" });
  expect(dialog.parentElement).toBe(document.body);
  expect(document.body.style.overflow).toBe("hidden");
  fireEvent.click(screen.getByRole("button", { name: "Dentro" }));
  expect(close).not.toHaveBeenCalled();
  fireEvent(dialog, new Event("cancel", { bubbles: true, cancelable: true }));
  expect(close).toHaveBeenCalledTimes(1);
  fireEvent.click(dialog);
  expect(close).toHaveBeenCalledTimes(2);
  unmount();
  expect(document.body.style.overflow).toBe("auto");
  expect(opener).toHaveFocus();
  opener.remove();
  document.body.style.overflow = "";
});
