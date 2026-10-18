// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import PersonalChat from "@/components/PersonalChat";
import PersonChat from "@/components/PersonChat";
const m = vi.hoisted(() => ({
  user: {} as any,
  check: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: m.user }) }));
vi.mock("@/hooks/useSubscription", () => ({
  useSubscription: () => ({
    loading: false,
    planLimits: { personalChatMessages: -1, personChatMessages: 50 },
    monthlyUsage: { personalChatMessages: 3, personChatMessages: 4 },
    checkCanSendPersonalChatMessage: m.check,
    checkCanSendPersonChatMessage: m.check,
    refreshMonthlyUsage: m.refresh,
  }),
}));
beforeEach(() => {
  vi.clearAllMocks();
  m.user = {
    uid: "owner",
    email: "ana@example.com",
    getIdToken: vi.fn().mockResolvedValue("token"),
  };
  m.check.mockResolvedValue(true);
  m.refresh.mockResolvedValue(undefined);
  HTMLElement.prototype.scrollIntoView = vi.fn();
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([
    { width: 10, height: 10 },
  ] as any);
});
const chat = (
  kind: string,
  close = vi.fn(),
  minimize = vi.fn(),
  isOpen = true,
  isMinimized = false,
) =>
  kind === "personal" ? (
    <PersonalChat
      userId="owner"
      isOpen={isOpen}
      isMinimized={isMinimized}
      onClose={close}
      onToggleMinimize={minimize}
    />
  ) : (
    <PersonChat
      person={
        { id: "person", name: "Ana", user_id: "owner", details: {} } as any
      }
      isOpen={isOpen}
      onClose={close}
    />
  );
async function send() {
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "  ¿Qué recuerdo?  " },
  });
  fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
}
it.each(["personal", "person"])(
  "%s chat shows server quota rejection without inventing an answer or refreshing usage",
  async (kind) => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ code: "LIMIT_EXCEEDED" }), { status: 429 }),
    );
    render(chat(kind));
    await send();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Has alcanzado el límite",
    );
    expect(m.refresh).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox")).toBeEnabled();
  },
);
it.each(["personal", "person"])(
  "%s chat exposes safe server error and recovers on next send",
  async (kind) => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: "Servicio temporalmente ocupado" }),
          { status: 503 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            response: "Ya funciona",
            entriesAnalyzed: 12,
            userName: "Alicia",
          }),
        ),
      );
    render(chat(kind));
    await send();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Servicio temporalmente ocupado",
    );
    expect(
      screen.getByText(/hubo un error al procesar tu mensaje/),
    ).toBeVisible();
    await send();
    expect(await screen.findByText("Ya funciona")).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(m.refresh).toHaveBeenCalledTimes(1);
    const request = vi.mocked(fetch).mock.calls[1];
    const payload = JSON.parse((request[1] as RequestInit).body as string);
    expect(payload.message).toBe("¿Qué recuerdo?");
    expect(
      payload.conversationHistory.some((row: any) => row.role === "user"),
    ).toBe(true);
    if (kind === "personal")
      expect(screen.getByText("12 entradas analizadas")).toBeVisible();
    else expect(payload.person.id).toBe("person");
  },
);
it.each(["personal", "person"])(
  "%s chat handles network failures and missing tokens",
  async (kind) => {
    m.user = null;
    vi.mocked(fetch).mockRejectedValueOnce("offline");
    render(chat(kind));
    await send();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Error desconocido",
    );
    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "" }),
      }),
    );
  },
);
it.each(["personal", "person"])(
  "%s keyboard trap wraps focus and Escape closes the dialog",
  async (kind) => {
    const close = vi.fn();
    const { unmount } = render(chat(kind, close));
    const dialog = screen.getByRole("dialog");
    const controls = [
      ...dialog.querySelectorAll<HTMLElement>(
        "button:not(:disabled), input:not(:disabled)",
      ),
    ];
    controls.at(-1)!.focus();
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(controls[0]).toHaveFocus();
    controls[0].focus();
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(controls.at(-1)).toHaveFocus();
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(close).toHaveBeenCalledTimes(1);
    unmount();
    expect(document.body.style.overflow).not.toBe("hidden");
  },
);
it.each(["personal", "person"])(
  "%s Enter sends once and Shift+Enter does not send",
  async (kind) => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ response: "Respuesta" })),
    );
    render(chat(kind));
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox"), "Hola");
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    expect(fetch).not.toHaveBeenCalled();
    await user.keyboard("{Enter}");
    expect(await screen.findByText("Respuesta")).toBeVisible();
    expect(fetch).toHaveBeenCalledTimes(1);
  },
);
it("personal chat minimizes without blocking the page and expands explicitly", () => {
  const minimize = vi.fn(),
    close = vi.fn();
  const { rerender } = render(chat("personal", close, minimize));
  expect(document.body.style.overflow).toBe("hidden");
  fireEvent.click(screen.getByRole("button", { name: "Minimizar chat" }));
  expect(minimize).toHaveBeenCalledTimes(1);
  rerender(chat("personal", close, minimize, true, true));
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  expect(screen.getByRole("dialog")).toHaveAttribute("aria-modal", "false");
  expect(document.body.style.overflow).not.toBe("hidden");
  fireEvent.click(screen.getByRole("button", { name: "Expandir chat" }));
  expect(minimize).toHaveBeenCalledTimes(2);
});
it.each(["personal", "person"])(
  "%s closed chat has no visible dialog or network calls",
  (kind) => {
    render(chat(kind, vi.fn(), vi.fn(), false));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  },
);
it.each(["personal", "person"])(
  "%s chat disables duplicate sends while waiting for an answer",
  async (kind) => {
    let resolve!: (r: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    render(chat(kind));
    await send();
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("textbox")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Enviar mensaje" }),
    ).toBeDisabled();
    await act(async () =>
      resolve(new Response(JSON.stringify({ response: "Respuesta tardía" }))),
    );
    expect(screen.getByText("Respuesta tardía")).toBeVisible();
  },
);
