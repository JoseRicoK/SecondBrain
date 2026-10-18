// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { create } from "zustand";
import { beforeEach, expect, it, vi } from "vitest";
import Home from "@/app/page";
const m = vi.hoisted(() => ({
  auth: {} as any,
  store: null as any,
  save: vi.fn(),
  load: vi.fn(),
  request: vi.fn(),
  restart: vi.fn(),
  analysis: null as any,
  complete: null as any,
  peopleProps: null as any,
  token: vi.fn(),
}));
vi.mock("@/hooks/useDiaryStories", () => ({ useDiaryStories: () => ({ active: [], counts: { active: 0, closed: 0 }, loading: false, error: null, dismissedDate: null, refresh: vi.fn(), dismiss: vi.fn() }), storyRequest: vi.fn() }));
vi.mock("@/hooks/useSubscription", () => ({ useSubscription: () => ({ complimentaryPro: false }) }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => m.auth }));
vi.mock("@/lib/store", () => ({
  useDiaryStore: Object.assign(() => m.store(), {
    getState: () => m.store.getState(),
    setState: (state: any) => m.store.setState(state),
  }),
}));
vi.mock("@/hooks/useDiaryAnalysis", () => ({
  useDiaryAnalysis: (_entry: any, _owner: any, complete: any) => {
    m.complete = complete;
    return { analysis: m.analysis, restart: m.restart };
  },
}));
vi.mock("@/lib/authenticated-fetch", () => ({ authenticatedFetch: m.request }));
vi.mock("@/components/Sidebar", () => ({
  default: (props: any) => (
    <nav>
      <button onClick={props.onSettingsClick}>Ajustes</button>
      <button onClick={props.onStatisticsClick}>Estadísticas de prueba</button>
      <button onClick={props.onPersonalChatClick}>Abrir chat de prueba</button>
      <button onClick={props.onDateChange}>Elegir fecha de prueba</button>
      <button onClick={props.onClose}>Cerrar menú de prueba</button>
    </nav>
  ),
}));
vi.mock("@/components/Settings", () => ({
  default: () => <p>Ajustes de prueba</p>,
}));
vi.mock("@/components/StatisticsWrapper", () => ({
  default: (props: any) => (
    <div>
      <button onClick={() => props.onOpenEntry("2026-10-01")}>
        Abrir entrada histórica
      </button>
      <button onClick={() => props.onOpenPerson("Ana")}>
        Abrir persona histórica
      </button>
    </div>
  ),
}));
vi.mock("@/components/PersonalChat", () => ({
  default: (props: any) =>
    props.isOpen ? (
      <div role="dialog" aria-label="Chat de prueba">
        <span>{props.isMinimized ? "Chat minimizado" : "Chat expandido"}</span>
        <button onClick={props.onClose}>Cerrar chat de prueba</button>
        <button onClick={props.onToggleMinimize}>Minimizar de prueba</button>
      </div>
    ) : null,
}));
vi.mock("@/components/PeopleManager", () => ({
  default: (props: any) => {
    m.peopleProps = props;
    return <p>Persona seleccionada: {props.initialSelectedName}</p>;
  },
}));
vi.mock("@/components/Auth", () => ({
  default: (props: any) => (
    <button onClick={() => props.onAuthSuccess({ uid: "owner" }, "pro")}>
      Autenticar de prueba
    </button>
  ),
}));
vi.mock("@/components/Loading", () => ({
  default: () => <p>Carga de prueba</p>,
}));
vi.mock("next/image", () => ({
  default: ({ priority, ...props }: any) => <img {...props} />,
}));
const entry = {
  id: "entry",
  date: "2026-10-16",
  user_id: "owner",
  content: "Hoy vi a Ana.",
  mentioned_people: ["Ana"],
  mentioned_person_ids: ["person-ana"],
};
beforeEach(() => {
  vi.clearAllMocks();
  m.analysis = null;
  m.token.mockResolvedValue("token");
  m.auth = { user: { uid: "owner", getIdToken: m.token }, loading: false };
  m.save.mockResolvedValue(undefined);
  m.store = create<any>((set) => ({
    currentDate: entry.date,
    currentEntry: entry,
    isLoading: false,
    error: null,
    isEditing: true,
    saveCurrentEntry: m.save,
    fetchCurrentEntry: m.load,
    toggleEditMode: () =>
      set((state: any) => ({ isEditing: !state.isEditing })),
    setCurrentDate: (currentDate: string) => set({ currentDate }),
  }));
  window.history.replaceState({}, "", "/");
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: 1440,
  });
});
const edit = (content: string) =>
  fireEvent.change(screen.getByRole("textbox"), { target: { value: content } });
it("saves the edited draft with authoritative person identities and can cancel back to saved content", async () => {
  render(<Home />);
  expect(screen.getByRole("textbox")).toHaveValue(entry.content);
  edit("Borrador nuevo");
  fireEvent.click(screen.getByTitle("Guardar"));
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith(
      "Borrador nuevo",
      "owner",
      ["Ana"],
      ["person-ana"],
    ),
  );
  fireEvent.click(screen.getByTitle("Cancelar"));
  expect(screen.getByTitle("Haz clic para editar")).toHaveTextContent(
    entry.content,
  );
  fireEvent.click(screen.getByTitle("Editar"));
  expect(screen.getByRole("textbox")).toHaveValue(entry.content);
});
it("failed saves keep the draft and show an error", async () => {
  m.save.mockRejectedValueOnce(new Error("offline"));
  render(<Home />);
  edit("No perder esto");
  fireEvent.click(screen.getByTitle("Guardar"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Error al guardar la entrada",
  );
  expect(screen.getByRole("textbox")).toHaveValue("No perder esto");
});
it("cancelling a new unsaved entry restores the empty state", () => {
  m.store.setState({ currentEntry: null });
  render(<Home />);
  edit("Sin guardar");
  fireEvent.click(screen.getByTitle("Cancelar"));
  expect(screen.getByText("Tu diario está esperando")).toBeVisible();
  expect(screen.queryByText("Personas mencionadas")).not.toBeInTheDocument();
});
it("stylizes via authenticated request and saves the result without changing person identities", async () => {
  vi.mocked(fetch).mockResolvedValueOnce(
    new Response(JSON.stringify({ stylizedText: "Un día memorable con Ana." })),
  );
  render(<Home />);
  fireEvent.click(screen.getByTitle("Estilizar con IA"));
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith(
      "Un día memorable con Ana.",
      "owner",
      ["Ana"],
      ["person-ana"],
    ),
  );
  expect(screen.getByRole("textbox")).toHaveValue("Un día memorable con Ana.");
  expect(fetch).toHaveBeenCalledWith(
    "/api/stylize",
    expect.objectContaining({
      headers: expect.objectContaining({ Authorization: "Bearer token" }),
      body: JSON.stringify({ text: entry.content, userId: "owner" }),
    }),
  );
});
it.each(["server", "empty", "save"])(
  "handles %s failure during stylization",
  async (failure) => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify(
          failure === "empty" ? {} : { stylizedText: "Texto estilizado" },
        ),
        { status: failure === "server" ? 500 : 200 },
      ),
    );
    if (failure === "save") m.save.mockRejectedValueOnce(new Error("offline"));
    render(<Home />);
    fireEvent.click(screen.getByTitle("Estilizar con IA"));
    if (failure === "save") {
      await waitFor(() => expect(m.save).toHaveBeenCalled());
      expect(screen.getByRole("textbox")).toHaveValue("Texto estilizado");
    } else
      expect(await screen.findByRole("alert")).toHaveTextContent(
        failure === "empty"
          ? "No se pudo estilizar el texto"
          : "Error al estilizar el texto",
      );
    await waitFor(() =>
      expect(screen.getByTitle("Estilizar con IA")).toBeEnabled(),
    );
  },
);
it("manual analysis saves first, deduplicates clicks and restarts status only after success", async () => {
  m.store.setState({ isEditing: false });
  let resolve!: () => void;
  m.save.mockImplementationOnce(
    () =>
      new Promise<void>((r) => {
        resolve = r;
      }),
  );
  m.request.mockResolvedValueOnce(
    new Response(JSON.stringify({ analysis: { status: "queued" } })),
  );
  render(<Home />);
  fireEvent.click(screen.getByTitle("Analizar con IA"));
  fireEvent.click(screen.getByTitle("Analizar con IA"));
  expect(m.save).toHaveBeenCalledTimes(1);
  expect(m.request).not.toHaveBeenCalled();
  await act(async () => resolve());
  expect(m.request).toHaveBeenCalledWith(
    "/api/diary-analysis",
    expect.objectContaining({ body: JSON.stringify({ entryId: "entry" }) }),
  );
  expect(m.restart).toHaveBeenCalledTimes(1);
});
it.each(["save", "server"])(
  "manual analysis displays %s errors without restarting polling",
  async (failure) => {
    m.store.setState({ isEditing: false });
    if (failure === "save")
      m.save.mockImplementationOnce(async () => {
        m.store.setState({ error: "Guardado fallido" });
      });
    else
      m.request.mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Espera antes de reintentar" }), {
          status: 429,
        }),
      );
    render(<Home />);
    fireEvent.click(screen.getByTitle("Analizar con IA"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      failure === "save" ? "Guardado fallido" : "Espera antes de reintentar",
    );
    expect(m.restart).not.toHaveBeenCalled();
  },
);
it("a date change while saving prevents analysis of the previous date", async () => {
  m.store.setState({ isEditing: false });
  let resolve!: () => void;
  m.save.mockImplementationOnce(
    () =>
      new Promise<void>((r) => {
        resolve = r;
      }),
  );
  render(<Home />);
  fireEvent.click(screen.getByTitle("Analizar con IA"));
  act(() => m.store.setState({ currentDate: "2026-10-17" }));
  await act(async () => resolve());
  expect(m.request).not.toHaveBeenCalled();
  expect(m.restart).not.toHaveBeenCalled();
});
it("settings and statistics navigation preserve draft and open the actual selected date", () => {
  render(<Home />);
  edit("Borrador persistente");
  fireEvent.click(screen.getByText("Ajustes"));
  expect(screen.getByText("Ajustes de prueba")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Volver al diario" }));
  expect(screen.getByRole("textbox")).toHaveValue("Borrador persistente");
  fireEvent.click(screen.getByText("Estadísticas de prueba"));
  fireEvent.click(screen.getByText("Abrir entrada histórica"));
  expect(m.store.getState().currentDate).toBe("2026-10-01");
  fireEvent.click(screen.getByText("Estadísticas de prueba"));
  fireEvent.click(screen.getByRole("button", { name: "Volver al diario" }));
  expect(screen.getByRole("textbox")).toHaveValue("Borrador persistente");
});
it("opens, minimizes, reopens and closes chat without saving or clearing the draft", () => {
  render(<Home />);
  edit("Seguir escribiendo");
  fireEvent.click(screen.getByText("Abrir chat de prueba"));
  expect(screen.getByText("Chat expandido")).toBeVisible();
  fireEvent.click(screen.getByText("Minimizar de prueba"));
  expect(screen.getByText("Chat minimizado")).toBeVisible();
  fireEvent.click(screen.getByText("Abrir chat de prueba"));
  expect(screen.getByText("Chat expandido")).toBeVisible();
  fireEvent.click(screen.getByText("Cerrar chat de prueba"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("textbox")).toHaveValue("Seguir escribiendo");
  expect(m.save).not.toHaveBeenCalled();
});
it.each([400, 1440])(
  "opens selected person at viewport %s and clears selection when closed",
  (width) => {
    Object.defineProperty(window, "innerWidth", { value: width });
    render(<Home />);
    fireEvent.click(screen.getByTitle("Ver detalles de Ana"));
    expect(m.peopleProps.initialSelectedName).toBe("Ana");
    fireEvent.click(screen.getByLabelText("Cerrar panel de personas"));
    expect(
      screen.queryByText("Persona seleccionada:", { exact: false }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Estadísticas de prueba"));
    fireEvent.click(screen.getByText("Abrir persona histórica"));
    expect(m.peopleProps.initialSelectedName).toBe("Ana");
  },
);
it("opens settings from account-management deep link and closes via date selection", () => {
  window.history.replaceState({}, "", "/?settings=true");
  render(<Home />);
  expect(screen.getByText("Ajustes de prueba")).toBeVisible();
  fireEvent.click(screen.getByText("Elegir fecha de prueba"));
  expect(screen.getByRole("textbox")).toBeVisible();
});
it("analysis completion updates only matching saved metadata, never an unsaved draft", () => {
  render(<Home />);
  const completed = { ...entry, mentioned_people: ["Ana", "Luis"] };
  act(() => m.complete(completed));
  expect(m.store.getState().currentEntry).toEqual(completed);
  edit("Texto sin guardar");
  const newer = { ...completed, mentioned_people: ["Ana", "Luis", "Eva"] };
  act(() => m.complete(newer));
  expect(screen.getByRole("textbox")).toHaveValue("Texto sin guardar");
  expect(m.store.getState().currentEntry).toEqual(completed);
  act(() => m.complete({ ...newer, id: "another" }));
  expect(m.store.getState().currentEntry).toEqual(completed);
});
it("loading and signed-out states never expose diary content", () => {
  m.auth.loading = true;
  const { rerender } = render(<Home />);
  expect(screen.getByText("Carga de prueba")).toBeVisible();
  m.auth = { user: null, loading: false };
  rerender(<Home />);
  expect(screen.getByText("Autenticar de prueba")).toBeVisible();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
});
it.each(["same", "server", "network"])(
  "post-login plan check %s does not force an inappropriate redirect",
  async (scenario) => {
    m.auth.user = null;
    if (scenario === "network")
      m.request.mockRejectedValueOnce(new Error("offline"));
    else
      m.request.mockResolvedValueOnce(
        new Response(JSON.stringify({ subscription: { plan: "pro" } }), {
          status: scenario === "server" ? 500 : 200,
        }),
      );
    render(<Home />);
    fireEvent.click(screen.getByText("Autenticar de prueba"));
    await waitFor(() => expect(m.request).toHaveBeenCalledTimes(1));
    expect(window.location.pathname).toBe("/");
  },
);
it("microphone rejection reports a recoverable error", async () => {
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: vi.fn().mockRejectedValue(new Error("Permission denied")),
    },
  });
  render(<Home />);
  fireEvent.click(screen.getByTitle("Iniciar grabación"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Error al acceder al micrófono",
  );
  expect(screen.getByTitle("Iniciar grabación")).toBeEnabled();
});
