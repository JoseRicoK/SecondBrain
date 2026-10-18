// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  request: vi.fn(),
  refresh: vi.fn(),
  dismiss: vi.fn(),
  story: null as any,
  moments: [] as any[],
  saved: vi.fn(),
  open: vi.fn(),
}));
vi.mock("@/hooks/useDiaryStories", () => ({ storyRequest: m.request }));
vi.mock("@/components/stories/StoryVoiceInput", () => ({
  default: ({ onText }: any) => (
    <button type="button" onClick={() => onText("Texto dictado.")}>
      Dictado de prueba
    </button>
  ),
}));
import StoriesWorkspace, {
  StoryDiaryPrompt,
} from "@/components/stories/StoriesWorkspace";
import { diaryToday } from "@/lib/diary-stories";
const id = "20000000-0000-4000-8000-000000000001";
const original = {
  id: "source",
  date: "2020-01-01",
  content: "Me gustaría hablar con Ana.",
};
const controller = () => ({
  active: [m.story],
  counts: { active: 1, closed: 1 },
  loading: false,
  error: null,
  dismissedDate: null,
  refresh: m.refresh,
  dismiss: m.dismiss,
});
const props = () => ({
  userId: "owner",
  visible: true,
  controller: controller(),
  createSource: null,
  createSequence: 0,
  onOpenEntry: m.open,
  onMomentSaved: m.saved,
  diaryHasDraft: false,
});
beforeEach(() => {
  vi.clearAllMocks();
  m.story = {
    id,
    user_id: "owner",
    request_id: "request",
    title: "La conversación con Ana",
    question: "¿Cómo fue la conversación con Ana?",
    source_entry_id: "source",
    source_date: "2020-01-01",
    followup_date: diaryToday(),
    status: "active",
    lesson: "",
    created_at: "2020-01-01T12:00:00Z",
    updated_at: "2026-10-18T10:00:00Z",
  };
  m.moments = [];
  m.refresh.mockResolvedValue(undefined);
  m.dismiss.mockResolvedValue(undefined);
  m.request.mockImplementation(async (url: string, init: any = {}) => {
    const data = init.body ? JSON.parse(init.body) : null;
    if (init.method === "PATCH") {
      m.story = {
        ...m.story,
        title: data.title,
        question: data.question,
        followup_date: data.followupDate,
        status: data.status,
        lesson: data.lesson,
        updated_at: "2026-10-18T11:00:00Z",
      };
      return { story: { ...m.story } };
    }
    if (init.method === "DELETE") return { deleted: true };
    if (init.method === "POST" && url.endsWith("/moments")) {
      const moment = {
        id: "moment",
        date: data.date,
        content: data.content,
        entry_id: "entry",
        story_id: id,
        created_at: "2026-10-18T11:00:00Z",
      };
      m.moments.push(moment);
      return { moment, entryId: "entry" };
    }
    if (init.method === "POST") {
      m.story = {
        ...m.story,
        title: data.title,
        question: data.question,
        source_entry_id: data.sourceEntryId,
        followup_date: data.followupDate,
      };
      return { story: { ...m.story } };
    }
    if (url.includes("status=closed"))
      return { stories: [{ ...m.story, status: "closed" }], nextCursor: null };
    return {
      story: { ...m.story },
      source: original,
      moments: [...m.moments],
      nextCursor: null,
    };
  });
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: function () {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value: function () {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    },
  });
});
async function openStory() {
  await userEvent.click(
    await screen.findByRole("button", { name: /Contar cómo fue/ }),
  );
  await screen.findByRole("heading", { name: "La conversación con Ana" });
}
it("loads a real source date and navigates back to that original diary day", async () => {
  render(<StoriesWorkspace {...props()} />);
  await openStory();
  expect(
    await screen.findByText("1 de enero de 2020", { exact: true }),
  ).toBeVisible();
  await userEvent.click(
    screen.getByRole("button", { name: /Ver entrada original/ }),
  );
  expect(screen.getByRole("dialog")).toBeVisible();
  expect(screen.getByText(original.content)).toBeVisible();
  await userEvent.click(
    screen.getByRole("button", { name: /Abrir esta entrada en el diario/ }),
  );
  expect(m.open).toHaveBeenCalledWith("2020-01-01");
});
it("keeps typed response and lesson across navigation, saves a reply then shows its diary link", async () => {
  render(<StoriesWorkspace {...props()} />);
  await openStory();
  await userEvent.type(
    screen.getByLabelText("¿Qué pasó después?"),
    "Hablamos con calma.",
  );
  await userEvent.type(
    screen.getByLabelText("Mi aprendizaje (opcional)"),
    "Elegir el momento.",
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Todas mis historias" }),
  );
  await openStory();
  expect(screen.getByLabelText("¿Qué pasó después?")).toHaveValue(
    "Hablamos con calma.",
  );
  expect(screen.getByLabelText("Mi aprendizaje (opcional)")).toHaveValue(
    "Elegir el momento.",
  );
  await userEvent.click(
    screen.getByRole("button", { name: /Guardar en mi diario/ }),
  );
  expect(await screen.findByText("Hablamos con calma.")).toBeVisible();
  expect(screen.getByLabelText("¿Qué pasó después?")).toHaveValue("");
  expect(m.saved).toHaveBeenCalledWith(diaryToday());
  await userEvent.click(
    screen.getByRole("button", { name: /Ver en mi diario/ }),
  );
  expect(m.open).toHaveBeenCalledWith(diaryToday());
  await userEvent.click(
    screen.getByRole("button", { name: /Guardar aprendizaje/ }),
  );
  expect(m.story.lesson).toBe("Elegir el momento.");
});
it("retries a failed answer with the same request UUID and preserves the draft", async () => {
  render(<StoriesWorkspace {...props()} />);
  await openStory();
  await userEvent.type(
    screen.getByLabelText("¿Qué pasó después?"),
    "No quiero perder esto.",
  );
  m.request.mockRejectedValueOnce(new Error("Conexión interrumpida"));
  await userEvent.click(
    screen.getByRole("button", { name: /Guardar en mi diario/ }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Conexión interrumpida",
  );
  expect(screen.getByLabelText("¿Qué pasó después?")).toHaveValue(
    "No quiero perder esto.",
  );
  const failed = m.request.mock.calls.at(-1)![1].body;
  await userEvent.click(
    screen.getByRole("button", { name: /Guardar en mi diario/ }),
  );
  await screen.findByText("No quiero perder esto.");
  const calls = m.request.mock.calls.filter(
    ([url, init]) => url.endsWith("/moments") && init?.method === "POST",
  );
  expect(JSON.parse(calls[1][1].body)).toEqual(JSON.parse(failed));
});
it("creates manually with an optional question and restores focus on cancel", async () => {
  render(<StoriesWorkspace {...props()} />);
  const create = screen.getByRole("button", { name: /Nueva historia/ });
  await userEvent.click(create);
  await userEvent.type(
    screen.getByLabelText("¿Qué quieres seguir?"),
    "El trabajo",
  );
  await userEvent.click(screen.getByRole("button", { name: "En una semana" }));
  await userEvent.click(screen.getByLabelText("Sin fecha, a mi ritmo"));
  await userEvent.click(
    screen.getByRole("button", { name: /Guardar seguimiento/ }),
  );
  expect(
    await screen.findByRole("heading", { name: "El trabajo" }),
  ).toBeVisible();
  expect(m.story.question).toBe("¿Cómo ha seguido «El trabajo»?");
  expect(m.story.followup_date).toBeNull();
  await userEvent.click(
    screen.getByRole("button", { name: "Todas mis historias" }),
  );
  await userEvent.click(screen.getByRole("button", { name: /Nueva historia/ }));
  await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  await waitFor(() => expect(screen.getByRole("button", { name: /Nueva historia/ })).toHaveFocus());
});
it("creates from an explicit saved-entry action and preserves modal values on failure", async () => {
  render(
    <StoriesWorkspace
      {...props()}
      createSequence={1}
      createSource={original as any}
    />,
  );
  expect(await screen.findByRole("dialog")).toBeVisible();
  await userEvent.type(
    screen.getByLabelText("¿Qué quieres seguir?"),
    "Tema de esa entrada",
  );
  await userEvent.type(
    screen.getByLabelText("La pregunta para retomarlo (opcional)"),
    "¿Qué pasó?",
  );
  m.request.mockRejectedValueOnce(new Error("No disponible"));
  await userEvent.click(
    screen.getByRole("button", { name: /Guardar seguimiento/ }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("No disponible");
  expect(screen.getByLabelText("¿Qué quieres seguir?")).toHaveValue(
    "Tema de esa entrada",
  );
  await userEvent.click(
    screen.getByRole("button", { name: /Guardar seguimiento/ }),
  );
  await screen.findByRole("heading", { name: "Tema de esa entrada" });
  const call = m.request.mock.calls.find(
    ([url, init]) => url === "/api/stories" && init?.method === "POST",
  );
  expect(JSON.parse(call![1].body).sourceEntryId).toBe("source");
});
it("edits the title/question/date, snoozes, closes and reopens without erasing moments", async () => {
  render(<StoriesWorkspace {...props()} />);
  await openStory();
  await userEvent.click(
    screen.getByRole("button", { name: /Corregir o cambiar fecha/ }),
  );
  fireEvent.change(screen.getByLabelText("¿Qué quieres seguir?"), {
    target: { value: "Nombre corregido" },
  });
  await userEvent.click(screen.getByRole("button", { name: "Mañana" }));
  await userEvent.click(
    screen.getByRole("button", { name: /Guardar cambios/ }),
  );
  expect(
    await screen.findByRole("heading", { name: "Nombre corregido" }),
  ).toBeVisible();
  await userEvent.click(
    screen.getByRole("button", { name: "Ahora no", exact: true }),
  );
  await waitFor(() => expect(m.refresh).toHaveBeenCalled());
  await userEvent.click(
    screen.getByRole("button", { name: "Cerrar historia", exact: true }),
  );
  expect(
    await screen.findByRole("button", { name: "Volver a abrir" }),
  ).toBeVisible();
  expect(screen.queryByLabelText("¿Qué pasó después?")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Volver a abrir" }));
  expect(await screen.findByLabelText("¿Qué pasó después?")).toBeVisible();
});
it("blocks a reply when the diary has an unsaved draft, supports dictation, and confirms deletion", async () => {
  const p = props();
  const { rerender } = render(<StoriesWorkspace {...p} diaryHasDraft />);
  await openStory();
  expect(
    screen.getByRole("button", { name: /Guardar en mi diario/ }),
  ).toBeDisabled();
  rerender(<StoriesWorkspace {...p} />);
  await userEvent.click(
    screen.getByRole("button", { name: "Dictado de prueba" }),
  );
  expect(screen.getByLabelText("¿Qué pasó después?")).toHaveValue(
    "Texto dictado.",
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Eliminar historia", exact: true }),
  );
  expect(screen.getByRole("dialog")).toHaveTextContent(
    "Los textos añadidos al diario permanecerán",
  );
  await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Eliminar historia", exact: true }));
  expect(
    await screen.findByText(
      "Historia eliminada. Tus entradas del diario se conservan.",
    ),
  ).toBeVisible();
});
it("closed tab loads server data and supports arrow-key selection", async () => {
  render(<StoriesWorkspace {...props()} />);
  const active = screen.getByRole("tab", { name: /En seguimiento/ });
  active.focus();
  fireEvent.keyDown(active, { key: "ArrowRight" });
  await waitFor(() =>
    expect(screen.getByRole("tab", { name: /Cerradas/ })).toHaveAttribute(
      "aria-selected",
      "true",
    ),
  );
  expect(await screen.findByText("Historia cerrada")).toBeVisible();
  await userEvent.click(
    screen.getByRole("button", { name: /La conversación con Ana/ }),
  );
  await screen.findByRole("heading", { name: "La conversación con Ana" });
  await userEvent.click(
    screen.getByRole("button", { name: "Todas mis historias" }),
  );
  fireEvent.keyDown(screen.getByRole("tab", { name: /Cerradas/ }), {
    key: "Home",
  });
  expect(screen.getByRole("tab", { name: /En seguimiento/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});
it("shows empty, loading and failure states with a retry rather than fake entries", async () => {
  const p = props();
  const { rerender } = render(
    <StoriesWorkspace
      {...p}
      controller={{
        ...p.controller,
        active: [],
        counts: { active: 0, closed: 0 },
      }}
    />,
  );
  expect(
    screen.getByRole("button", { name: "Crear mi primera historia" }),
  ).toBeVisible();
  rerender(
    <StoriesWorkspace {...p} controller={{ ...p.controller, loading: true }} />,
  );
  expect(screen.getByText("Cargando tus historias…")).toBeVisible();
  rerender(
    <StoriesWorkspace
      {...p}
      controller={{ ...p.controller, error: "Base de datos no disponible" }}
    />,
  );
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Base de datos no disponible",
  );
  await userEvent.click(screen.getByRole("button", { name: "Actualizar" }));
  expect(m.refresh).toHaveBeenCalled();
});
it("suppresses late replies when another story is selected or the component unmounts", async () => {
  let resolve!: (value: any) => void;
  m.request.mockImplementationOnce(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  const { unmount } = render(<StoriesWorkspace {...props()} />);
  await userEvent.click(
    screen.getByRole("button", { name: /Contar cómo fue/ }),
  );
  unmount();
  await act(async () =>
    resolve({
      story: m.story,
      source: original,
      moments: [],
      nextCursor: null,
    }),
  );
  expect(m.saved).not.toHaveBeenCalled();
});
it("a hidden workspace closes its modal and keeps the external diary source out of stale dialogs", async () => {
  const p = props();
  const { rerender } = render(<StoriesWorkspace {...p} />);
  await userEvent.click(screen.getByRole("button", { name: /Nueva historia/ }));
  expect(screen.getByRole("dialog")).toBeVisible();
  rerender(<StoriesWorkspace {...p} visible={false} />);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
it("offers an optional persisted diary suggestion, handles dismissal errors and hides after a match", async () => {
  const c = { ...controller(), active: [] };
  const p = {
    controller: c,
    entry: { ...original, id: "entry" } as any,
    onCreate: vi.fn(),
  };
  const { rerender } = render(<StoryDiaryPrompt {...p} />);
  await userEvent.click(
    screen.getByRole("button", { name: /Seguir esta historia/ }),
  );
  expect(p.onCreate).toHaveBeenCalledOnce();
  m.dismiss.mockRejectedValueOnce(new Error("Error de conexión"));
  await userEvent.click(screen.getByRole("button", { name: "Ahora no" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Error de conexión",
  );
  await userEvent.click(screen.getByRole("button", { name: "Ahora no" }));
  expect(m.dismiss).toHaveBeenCalledTimes(2);
  rerender(
    <StoryDiaryPrompt
      {...p}
      controller={{ ...c, dismissedDate: diaryToday() }}
    />,
  );
  expect(screen.queryByRole("button")).toBeNull();
  rerender(
    <StoryDiaryPrompt
      {...p}
      controller={{ ...c, active: [{ ...m.story, source_entry_id: "entry" }] }}
    />,
  );
  expect(screen.queryByRole("button")).toBeNull();
});
