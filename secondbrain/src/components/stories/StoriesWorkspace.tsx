"use client";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  FiArrowLeft,
  FiArrowRight,
  FiBookOpen,
  FiCheck,
  FiClock,
  FiEdit2,
  FiGitBranch,
  FiFeather,
  FiPlus,
  FiRefreshCw,
  FiTrash2,
  FiX,
} from "react-icons/fi";
import { DiaryEntry } from "@/lib/supabase-operations";
import {
  DiaryStory,
  StoryDetail,
  StoryMoment,
  diaryToday,
  displayStoryDate,
  nextStoryDay,
  storyQuestion,
} from "@/lib/diary-stories";
import { StoriesController, storyRequest } from "@/hooks/useDiaryStories";
import StoryVoiceInput from "./StoryVoiceInput";
import s from "./StoriesWorkspace.module.css";
type Props = {
  userId: string;
  visible: boolean;
  controller: StoriesController;
  createSource: DiaryEntry | null;
  createSequence: number;
  onOpenEntry: (date: string) => void;
  onMomentSaved: (date: string) => void;
  diaryHasDraft: boolean;
};
type FormState = {
  title: string;
  question: string;
  date: string;
  noDate: boolean;
};
const blankForm = (): FormState => ({
  title: "",
  question: "",
  date: nextStoryDay(),
  noDate: false,
});
export default function StoriesWorkspace({
  userId,
  visible,
  controller,
  createSource,
  createSequence,
  onOpenEntry,
  onMomentSaved,
  diaryHasDraft,
}: Props) {
  const [tab, setTab] = useState<"active" | "closed">("active"),
    [selected, setSelected] = useState<string | null>(null),
    [detail, setDetail] = useState<StoryDetail | null>(null),
    [closed, setClosed] = useState<DiaryStory[]>([]),
    [closedCursor, setClosedCursor] = useState<string | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState<string | null>(null),
    [notice, setNotice] = useState<string | null>(null),
    [pending, setPending] = useState(false),
    [voiceBusy, setVoiceBusy] = useState(false);
  const [drafts, setDrafts] = useState<
      Record<string, { answer: string; lesson?: string }>
    >({}),
    [form, setForm] = useState<FormState>(blankForm),
    [modal, setModal] = useState<
      "create" | "edit" | "source" | "delete" | null
    >(null),
    [modalError, setModalError] = useState<string | null>(null),
    [sourceId, setSourceId] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null),
    returnFocus = useRef<HTMLElement | null>(null),
    heading = useRef<HTMLHeadingElement>(null),
    alive = useRef(true),
    selection = useRef(selected),
    operation = useRef(false),
    loadRevision = useRef(0),
    newRequest = useRef(""),
    answerRequests = useRef<
      Record<string, { id: string; date: string; content: string }>
    >({});
  selection.current = selected;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      loadRevision.current++;
    };
  }, [userId]);
  useEffect(() => {
    if (!visible) {
      if (dialog.current?.open) dialog.current.close();
      setModal(null);
      return;
    }
    if (modal && dialog.current && !dialog.current.open) {
      returnFocus.current = document.activeElement as HTMLElement;
      dialog.current.showModal();
    }
    if (!modal && dialog.current?.open) {
      dialog.current.close();
      returnFocus.current?.focus();
    }
  }, [modal, visible]);
  const loadDetail = useCallback(
    async (id: string, more = false, cursor: string | null = null) => {
      const revision = ++loadRevision.current;
      setLoading(true);
      setError(null);
      try {
        const data = await storyRequest<StoryDetail>(
          `/api/stories/${id}${cursor ? "?cursor=" + encodeURIComponent(cursor) : ""}`,
        );
        if (
          alive.current &&
          selection.current === id &&
          revision === loadRevision.current
        ) {
          const attempted = answerRequests.current[id];
          if (
            attempted &&
            data.moments.some((moment) => moment.request_id === attempted.id)
          ) {
            delete answerRequests.current[id];
            setDrafts((old) => ({
              ...old,
              [id]: {
                ...old[id],
                answer:
                  old[id]?.answer.trim() === attempted.content
                    ? ""
                    : old[id]?.answer || "",
              },
            }));
            setNotice(
              "La respuesta ya estaba guardada. Se ha recuperado en esta historia.",
            );
          }
          setDetail((previous) => ({
            ...data,
            moments:
              more && previous
                ? [
                    ...previous.moments,
                    ...data.moments.filter(
                      (m) => !previous.moments.some((p) => p.id === m.id),
                    ),
                  ]
                : data.moments,
          }));
        }
      } catch (e) {
        if (
          alive.current &&
          selection.current === id &&
          revision === loadRevision.current
        )
          setError(
            e instanceof Error ? e.message : "No se pudo cargar la historia.",
          );
      } finally {
        if (alive.current && revision === loadRevision.current)
          setLoading(false);
      }
    },
    [],
  );
  const loadClosed = useCallback(async (cursor: string | null = null) => {
    const revision = ++loadRevision.current;
    setLoading(true);
    setError(null);
    try {
      const data = await storyRequest<{
        stories: DiaryStory[];
        nextCursor: string | null;
      }>(
        `/api/stories?status=closed${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`,
      );
      if (alive.current && revision === loadRevision.current) {
        setClosed((previous) =>
          cursor
            ? [
                ...previous,
                ...data.stories.filter(
                  (story) => !previous.some((p) => p.id === story.id),
                ),
              ]
            : data.stories,
        );
        setClosedCursor(data.nextCursor);
      }
    } catch (e) {
      if (alive.current && revision === loadRevision.current)
        setError(
          e instanceof Error
            ? e.message
            : "No se pudieron cargar las historias.",
        );
    } finally {
      if (alive.current && revision === loadRevision.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (!visible) return;
    if (selected) {
      void loadDetail(selected);
      heading.current?.focus();
    } else if (tab === "closed") void loadClosed();
  }, [selected, tab, visible, loadDetail, loadClosed]);
  function openCreate(entry: DiaryEntry | null) {
    newRequest.current = crypto.randomUUID();
    setSourceId(entry?.id || null);
    setForm(blankForm());
    setModalError(null);
    setModal("create");
  }
  useEffect(() => {
    if (createSequence > 0 && visible) openCreate(createSource);
  }, [createSequence]); // Explicit diary action; don't reopen when entry metadata refreshes.
  const story = detail?.story,
    draft = selected ? drafts[selected] || { answer: "" } : { answer: "" };
  function remember(patch: { answer?: string; lesson?: string }) {
    if (!selected) return;
    setDrafts((old) => ({
      ...old,
      [selected]: {
        ...old[selected],
        answer: old[selected]?.answer || "",
        ...patch,
      },
    }));
  }
  async function run(work: () => Promise<void>, inModal = false) {
    if (operation.current) return;
    operation.current = true;
    setPending(true);
    if (inModal) setModalError(null);
    else setError(null);
    try {
      await work();
    } catch (e) {
      if (alive.current)
        (inModal ? setModalError : setError)(
          e instanceof Error
            ? e.message
            : "No se pudo guardar. Puedes reintentarlo.",
        );
    } finally {
      operation.current = false;
      if (alive.current) setPending(false);
    }
  }
  async function update(patch: Partial<DiaryStory>) {
    if (!story) return;
    const id = story.id;
    const data = await storyRequest<{ story: DiaryStory }>(
      `/api/stories/${id}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          version: story.updated_at,
          title: patch.title ?? story.title,
          question: patch.question ?? story.question,
          followupDate:
            patch.followup_date === undefined
              ? story.followup_date
              : patch.followup_date,
          status: patch.status ?? story.status,
          lesson: patch.lesson ?? story.lesson,
        }),
      },
    );
    if (!alive.current) return;
    if (selection.current === id) {
      setDetail((old) => (old ? { ...old, story: data.story } : old));
      setNotice("Cambios guardados.");
    }
    await controller.refresh();
  }
  function openEdit() {
    if (!story) return;
    setForm({
      title: story.title,
      question: story.question,
      date: story.followup_date || nextStoryDay(),
      noDate: !story.followup_date,
    });
    setModalError(null);
    setModal("edit");
  }
  async function submitForm(event: FormEvent) {
    event.preventDefault();
    const kind = modal;
    await run(async () => {
      if (kind === "create") {
        const data = await storyRequest<{ story: DiaryStory }>("/api/stories", {
          method: "POST",
          body: JSON.stringify({
            requestId: newRequest.current,
            title: form.title.trim(),
            question: form.question.trim() || storyQuestion(form.title.trim()),
            followupDate: form.noDate ? null : form.date,
            sourceEntryId: sourceId,
          }),
        });
        if (!alive.current) return;
        selection.current = data.story.id;
        setDetail(null);
        setSelected(data.story.id);
        setNotice("Historia creada. Puedes continuarla cuando te apetezca.");
        await controller.refresh();
      } else
        await update({
          title: form.title.trim(),
          question: form.question.trim() || storyQuestion(form.title.trim()),
          followup_date: form.noDate ? null : form.date,
        });
      if (alive.current) setModal(null);
    }, true);
  }
  async function submitAnswer(event: FormEvent) {
    event.preventDefault();
    if (!story || !draft.answer.trim()) return;
    const id = story.id,
      content = draft.answer.trim();
    const request = (answerRequests.current[id] ??= {
      id: crypto.randomUUID(),
      date: diaryToday(),
      content,
    });
    await run(async () => {
      const data = await storyRequest<{ moment: StoryMoment; entryId: string }>(
        `/api/stories/${id}/moments`,
        {
          method: "POST",
          body: JSON.stringify({
            requestId: request.id,
            content,
            date: request.date,
          }),
        },
      );
      if (!alive.current) return;
      delete answerRequests.current[id];
      setDrafts((old) => ({ ...old, [id]: { ...old[id], answer: "" } }));
      onMomentSaved(data.moment.date);
      if (selection.current === id) {
        setNotice("Momento guardado en tu diario y en esta historia.");
        await loadDetail(id);
      }
      await controller.refresh();
    });
  }
  function select(id: string) {
    loadRevision.current++;
    selection.current = id;
    setDetail(null);
    setSelected(id);
    setNotice(null);
    setError(null);
  }
  function back() {
    loadRevision.current++;
    selection.current = null;
    setSelected(null);
    setDetail(null);
    setError(null);
    setLoading(false);
    if (tab === "closed") void loadClosed();
    heading.current?.focus();
  }
  const busy = pending || voiceBusy;
  const listed = tab === "active" ? controller.active : closed;
  const due = controller.active
    .filter((item) => item.followup_date && item.followup_date <= diaryToday())
    .sort((a, b) => a.followup_date!.localeCompare(b.followup_date!))[0]?.id;
  function tabsKey(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const next =
        event.key === "Home"
          ? "active"
          : event.key === "End"
            ? "closed"
            : tab === "active"
              ? "closed"
              : "active";
      setTab(next);
      document.getElementById(`stories-${next}-tab`)?.focus();
    }
  }
  const combinedError = error || controller.error;
  return (
    <section className={s.workspace} aria-label="Mis historias">
      {selected ? (
        <>
          <button
            className={`${s.quiet} ${s.back}`}
            onClick={back}
            disabled={busy}
          >
            <FiArrowLeft /> Todas mis historias
          </button>
          {story && (
            <div className={s.header}>
              <div>
                <span className={s.badge}>
                  {story.status === "closed" ? <FiCheck /> : <FiGitBranch />}
                  {story.status === "closed"
                    ? "Historia cerrada"
                    : "En seguimiento"}
                </span>
                <h1
                  tabIndex={-1}
                  ref={heading}
                  className={`${s.title} ${s.detailTitle}`}
                >
                  {story.title}
                </h1>
                <p className={s.tiny}>
                  Empezó el{" "}
                  {displayStoryDate(
                    story.source_date || story.created_at.slice(0, 10),
                  )}
                </p>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <div className={s.header}>
            <div>
              <h1 tabIndex={-1} ref={heading} className={s.title}>
                Mis historias
              </h1>
              <p className={s.subtitle}>
                Un espacio para lo que sigue pasando.
              </p>
            </div>
            <button
              className={s.primary}
              onClick={() => openCreate(null)}
              disabled={controller.loading || pending}
            >
              <FiPlus /> Nueva historia
            </button>
          </div>
          <div className={s.intro}>
            <FiGitBranch />
            <div>
              <h2>Hay cosas que merecen un «¿cómo fue?»</h2>
              <p>
                Una conversación, una decisión, algo que te importa. Elige
                cuándo retomarlo y guarda lo que ocurrió después.
              </p>
              <p>
                Sin obligación de responder. Tú decides cuándo cerrar cada
                historia.
              </p>
            </div>
          </div>
        </>
      )}
      {notice && (
        <p role="status" className={s.status}>
          {notice}
        </p>
      )}
      {combinedError && (
        <div role="alert" className={`${s.status} ${s.error}`}>
          {combinedError}
          <button
            className={s.errorButton}
            onClick={() => {
              void controller.refresh();
              if (selected) void loadDetail(selected);
              else if (tab === "closed") void loadClosed();
            }}
          >
            Actualizar
          </button>
        </div>
      )}
      {selected && loading && !detail && (
        <p role="status" className={s.loader}>
          Cargando historia…
        </p>
      )}
      {selected && story && detail && (
        <div className={s.columns}>
          <div>
            <p className={s.eyebrow}>El hilo de esta historia</p>
            <div className={s.timeline}>
              <article className={s.moment}>
                <p className={s.tiny}>
                  {displayStoryDate(
                    story.source_date || story.created_at.slice(0, 10),
                  )}
                </p>
                <div className={s.card}>
                  <h3>Así empezó</h3>
                  <p className={s.body}>
                    {detail.source
                      ? `«${detail.source.content.slice(0, 1200)}${detail.source.content.length > 1200 ? "…" : ""}»`
                      : story.source_date
                        ? "La entrada original ya no está disponible. Los momentos de esta historia siguen aquí."
                        : "Un tema que has elegido retomar."}
                  </p>
                  {detail.source && (
                    <button
                      className={s.quiet}
                      onClick={() => setModal("source")}
                    >
                      <FiBookOpen /> Ver entrada original <FiArrowRight />
                    </button>
                  )}
                </div>
              </article>
              {detail.nextCursor && (
                <button
                  disabled={loading || pending}
                  className={s.secondary}
                  onClick={() =>
                    void loadDetail(story.id, true, detail.nextCursor)
                  }
                >
                  {loading ? "Cargando…" : "Ver momentos anteriores"}
                </button>
              )}
              {[...detail.moments]
                .sort(
                  (a, b) =>
                    a.date.localeCompare(b.date) ||
                    a.created_at.localeCompare(b.created_at) ||
                    a.id.localeCompare(b.id),
                )
                .map((moment) => (
                  <article className={s.moment} key={moment.id}>
                    <p className={s.tiny}>{displayStoryDate(moment.date)}</p>
                    <div className={s.card}>
                      <h3>Lo que ocurrió después</h3>
                      <p className={s.body}>{moment.content}</p>
                      {moment.entry_id ? (
                        <button
                          className={s.quiet}
                          onClick={() => onOpenEntry(moment.date)}
                        >
                          <FiBookOpen /> Ver en mi diario <FiArrowRight />
                        </button>
                      ) : (
                        <p className={s.tiny}>
                          La entrada del diario ya no está disponible.
                        </p>
                      )}
                    </div>
                  </article>
                ))}
            </div>
            {story.status === "active" ? (
              <form
                onSubmit={(event) => void submitAnswer(event)}
                className={s.answer}
              >
                <p className={s.eyebrow}>Un momento para volver a ello</p>
                <h2>{story.question}</h2>
                <p className={s.tiny}>
                  Puede haber pasado mucho, poco o nada. Lo que tú quieras
                  contar.
                </p>
                {diaryHasDraft && (
                  <p className={`${s.status} ${s.error}`}>
                    Tienes cambios sin guardar en el diario. Guárdalos antes de
                    añadir una respuesta.
                  </p>
                )}
                <label htmlFor="story-answer" className={s.field}>
                  ¿Qué pasó después?
                </label>
                <textarea
                  id="story-answer"
                  maxLength={5000}
                  required
                  className={s.textarea}
                  value={draft.answer}
                  disabled={pending}
                  onChange={(event) => remember({ answer: event.target.value })}
                  placeholder="Escribe cómo fue, cómo te sentiste o qué ha cambiado…"
                />
                <p className={s.tiny}>
                  Se añadirá a tu diario de hoy,{" "}
                  {displayStoryDate(diaryToday())}, sin sustituir lo que ya
                  escribiste.
                </p>
                <div className={s.actions}>
                  <button
                    type="submit"
                    className={s.primary}
                    disabled={busy || diaryHasDraft || !draft.answer.trim()}
                  >
                    Guardar en mi diario <FiCheck />
                  </button>
                  <button
                    type="button"
                    className={s.quiet}
                    disabled={busy}
                    onClick={() =>
                      void run(() => update({ followup_date: nextStoryDay() }))
                    }
                  >
                    <FiClock /> Ahora no
                  </button>
                  {visible && (
                    <StoryVoiceInput
                      key={story.id}
                      disabled={pending || diaryHasDraft}
                      onBusy={setVoiceBusy}
                      onText={(text) =>
                        setDrafts((old) => {
                          const previous = old[story.id]?.answer || "";
                          return {
                            ...old,
                            [story.id]: {
                              ...old[story.id],
                              answer: previous ? previous + "\n" + text : text,
                            },
                          };
                        })
                      }
                    />
                  )}
                </div>
              </form>
            ) : (
              <p className={s.status}>
                Has cerrado esta historia. Lo que escribiste sigue aquí y puedes
                volver a abrirla.
              </p>
            )}
          </div>
          <aside className={s.aside}>
            <div className={s.card}>
              <h3>Esta historia, a tu ritmo</h3>
              <p>Tú decides cuándo retomarla y cuándo ha llegado a su fin.</p>
              <p className={s.status} style={{ marginTop: 15 }}>
                {story.followup_date
                  ? `Próximo seguimiento: ${displayStoryDate(story.followup_date)}`
                  : "Sin fecha. Continúa cuando quieras."}
              </p>
              <div className={s.controlList}>
                <button className={s.quiet} disabled={busy} onClick={openEdit}>
                  <FiEdit2 /> Corregir o cambiar fecha
                </button>
                <button
                  className={s.quiet}
                  disabled={busy}
                  onClick={() =>
                    void run(() =>
                      update({
                        status: story.status === "active" ? "closed" : "active",
                      }),
                    )
                  }
                >
                  <FiCheck />
                  {story.status === "active"
                    ? "Cerrar historia"
                    : "Volver a abrir"}
                </button>
                <button
                  className={`${s.quiet} ${s.danger}`}
                  disabled={busy}
                  onClick={() => {
                    setModalError(null);
                    setModal("delete");
                  }}
                >
                  <FiTrash2 /> Eliminar historia
                </button>
              </div>
            </div>
            <form
              className={`${s.card} ${s.lesson}`}
              onSubmit={(event) => {
                event.preventDefault();
                void run(() =>
                  update({ lesson: draft.lesson ?? story.lesson }),
                );
              }}
            >
              <p className={s.eyebrow}>Lo que me llevo</p>
              <h3 style={{ marginTop: 9 }}>¿Qué te gustaría recordar?</h3>
              <p>Escríbelo con tus palabras, si te apetece.</p>
              <label htmlFor="story-lesson" className={s.field}>
                Mi aprendizaje (opcional)
              </label>
              <textarea
                id="story-lesson"
                maxLength={1000}
                className={s.textarea}
                value={draft.lesson ?? story.lesson}
                onChange={(event) => remember({ lesson: event.target.value })}
                disabled={pending}
                placeholder="Algo que quieras tener presente…"
              />
              <button className={s.quiet} disabled={busy}>
                Guardar aprendizaje <FiCheck />
              </button>
            </form>
          </aside>
        </div>
      )}
      {!selected && (
        <div className={s.columns}>
          <div>
            <div
              className={s.tabs}
              role="tablist"
              aria-label="Estado de las historias"
            >
              {(["active", "closed"] as const).map((value) => (
                <button
                  key={value}
                  id={`stories-${value}-tab`}
                  role="tab"
                  aria-selected={tab === value}
                  tabIndex={tab === value ? 0 : -1}
                  aria-controls="stories-list"
                  onClick={() => setTab(value)}
                  onKeyDown={tabsKey}
                >
                  {value === "active" ? "En seguimiento" : "Cerradas"}{" "}
                  <span className={s.count}>{controller.counts[value]}</span>
                </button>
              ))}
            </div>
            <div
              id="stories-list"
              role="tabpanel"
              aria-labelledby={`stories-${tab}-tab`}
            >
              {(controller.loading || loading) && (
                <p className={s.loader} role="status">
                  Cargando tus historias…
                </p>
              )}
              {!controller.loading &&
                !loading &&
                !combinedError &&
                listed.length === 0 && (
                  <div className={s.empty}>
                    <FiFeather className="mx-auto" />
                    <h2 style={{ marginTop: 12, fontWeight: 550 }}>
                      {tab === "active"
                        ? "Un espacio para lo que te importa"
                        : "Cada historia tiene su momento"}
                    </h2>
                    <p>
                      {tab === "active"
                        ? "Elige una conversación, una decisión o algo que te gustaría retomar."
                        : "Aquí verás las historias que decidas cerrar. Puedes volver a ellas cuando quieras."}
                    </p>
                    {tab === "active" && (
                      <button
                        className={s.secondary}
                        onClick={() => openCreate(null)}
                      >
                        Crear mi primera historia
                      </button>
                    )}
                  </div>
                )}
              {[...listed]
                .sort((a, b) => (a.id === due ? -1 : b.id === due ? 1 : 0))
                .map((item) => (
                  <article
                    key={item.id}
                    className={`${s.card} ${item.id === due && item.status === "active" ? s.featured : ""}`}
                  >
                    {item.id === due && item.status === "active" ? (
                      <>
                        <span className={s.badge}>
                          <FiGitBranch /> Para retomar
                        </span>
                        <h2 className={s.question}>{item.question}</h2>
                        <p className={s.tiny}>
                          {item.title}
                          {item.source_date
                            ? ` · Desde el ${displayStoryDate(item.source_date)}`
                            : ""}
                        </p>
                        <div className={s.actions}>
                          <button
                            className={s.primary}
                            onClick={() => select(item.id)}
                          >
                            Contar cómo fue <FiArrowRight />
                          </button>
                          <button
                            className={s.quiet}
                            onClick={() => select(item.id)}
                          >
                            Ver historia
                          </button>
                        </div>
                      </>
                    ) : (
                      <button
                        className={s.storyButton}
                        onClick={() => select(item.id)}
                      >
                        <span className={s.symbol}>
                          <FiGitBranch />
                        </span>
                        <span className="flex-1">
                          <strong>{item.title}</strong>
                          <span className={s.tiny}>
                            {item.status === "closed"
                              ? "Historia cerrada"
                              : item.followup_date
                                ? `Retomar el ${displayStoryDate(item.followup_date)}`
                                : "A tu ritmo · Sin fecha de seguimiento"}
                          </span>
                        </span>
                        <FiArrowRight className="shrink-0" />
                      </button>
                    )}
                  </article>
                ))}
              {tab === "closed" && closedCursor && (
                <button
                  className={s.secondary}
                  disabled={loading}
                  onClick={() => void loadClosed(closedCursor)}
                >
                  Ver más historias cerradas
                </button>
              )}
            </div>
            <p className={s.notice}>
              <FiFeather className="shrink-0 mt-1" />
              Puedes posponer, corregir o cerrar cualquier historia.
            </p>
          </div>
          <aside className={s.aside}>
            <div className={s.card}>
              <FiGitBranch size={30} className="text-purple-300 mb-5" />
              <h3>No todas las historias se cuentan en un día.</h3>
              <p>
                Conecta lo que te preocupaba con lo que ocurrió después. A tu
                ritmo, con tus propias palabras.
              </p>
            </div>
            <div className={s.card}>
              <h3>Sin presión por responder</h3>
              <p>
                Hasta tres historias en seguimiento. Elige las que te importan
                ahora; siempre puedes cerrar una y volver a abrirla después.
              </p>
            </div>
          </aside>
        </div>
      )}
      <dialog
        ref={dialog}
        className={s.dialog}
        aria-labelledby="story-dialog-title"
        onCancel={(event) => {
          if (pending) event.preventDefault();
          else setModal(null);
        }}
        onClose={() => setModal(null)}
      >
        <div className={s.dialogHead}>
          <h2 id="story-dialog-title">
            {modal === "create"
              ? "Una historia que continúa"
              : modal === "edit"
                ? "Tu historia, a tu manera"
                : modal === "delete"
                  ? "¿Eliminar esta historia?"
                  : "Así empezó esta historia"}
          </h2>
          <button
            type="button"
            aria-label="Cerrar diálogo"
            disabled={pending}
            onClick={() => setModal(null)}
          >
            <FiX />
          </button>
        </div>
        {modalError && (
          <p role="alert" className={`${s.status} ${s.error}`}>
            {modalError}
          </p>
        )}
        {(modal === "create" || modal === "edit") && (
          <form onSubmit={(event) => void submitForm(event)}>
            <p className={s.tiny} style={{ marginTop: 10 }}>
              Elige qué quieres seguir y cuándo te gustaría retomarlo. Siempre
              puedes cambiar de idea.
            </p>
            <label className={s.field} htmlFor="story-title">
              ¿Qué quieres seguir?
            </label>
            <input
              id="story-title"
              required
              maxLength={90}
              className={s.input}
              value={form.title}
              onChange={(event) =>
                setForm((old) => ({ ...old, title: event.target.value }))
              }
              disabled={pending}
              placeholder="Por ejemplo, la conversación con Ana"
            />
            <label className={s.field} htmlFor="story-question">
              La pregunta para retomarlo (opcional)
            </label>
            <input
              id="story-question"
              maxLength={240}
              className={s.input}
              value={form.question}
              onChange={(event) =>
                setForm((old) => ({ ...old, question: event.target.value }))
              }
              disabled={pending}
              placeholder={
                form.title
                  ? storyQuestion(form.title)
                  : "¿Qué te gustaría preguntarte después?"
              }
            />
            <label className={s.field} htmlFor="story-followup">
              ¿Cuándo lo retomamos?
            </label>
            <input
              id="story-followup"
              type="date"
              min="1900-01-01"
              max="2200-12-31"
              required={!form.noDate}
              disabled={form.noDate || pending}
              className={s.input}
              value={form.date}
              onChange={(event) =>
                setForm((old) => ({ ...old, date: event.target.value }))
              }
            />
            <div className={s.inline}>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  setForm((old) => ({
                    ...old,
                    date: nextStoryDay(),
                    noDate: false,
                  }))
                }
              >
                Mañana
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  const date = new Date(diaryToday() + "T12:00:00Z");
                  date.setUTCDate(date.getUTCDate() + 7);
                  setForm((old) => ({
                    ...old,
                    date: date.toISOString().slice(0, 10),
                    noDate: false,
                  }));
                }}
              >
                En una semana
              </button>
            </div>
            <label className={s.checkRow}>
              <input
                type="checkbox"
                checked={form.noDate}
                disabled={pending}
                onChange={(event) =>
                  setForm((old) => ({ ...old, noDate: event.target.checked }))
                }
              />
              Sin fecha, a mi ritmo
            </label>
            {sourceId && modal === "create" && (
              <p className={s.tiny}>
                Se vinculará a la entrada desde la que has abierto este
                seguimiento.
              </p>
            )}
            <p className={s.tiny}>
              Lo verás al abrir Mis historias. No se enviarán correos ni
              notificaciones externas.
            </p>
            <div className={s.flexEnd}>
              <button
                className={s.quiet}
                type="button"
                disabled={pending}
                onClick={() => setModal(null)}
              >
                Cancelar
              </button>
              <button
                className={s.primary}
                disabled={pending || !form.title.trim()}
              >
                {pending
                  ? "Guardando…"
                  : modal === "create"
                    ? "Guardar seguimiento"
                    : "Guardar cambios"}
                <FiCheck />
              </button>
            </div>
          </form>
        )}
        {modal === "source" && detail?.source && (
          <>
            <p className={s.tiny} style={{ marginTop: 12 }}>
              {displayStoryDate(detail.source.date)}
            </p>
            <div className={`${s.body} ${s.sourceQuote}`}>
              {detail.source.content.slice(0, 12000)}
              {detail.source.content.length > 12000 ? "…" : ""}
            </div>
            <button
              className={s.secondary}
              onClick={() => {
                setModal(null);
                onOpenEntry(detail.source!.date);
              }}
            >
              Abrir esta entrada en el diario <FiBookOpen />
            </button>
          </>
        )}
        {modal === "delete" && story && (
          <>
            <p className={s.body} style={{ marginTop: 18 }}>
              Se eliminarán esta historia, su aprendizaje y sus momentos. Los
              textos añadidos al diario permanecerán allí.
            </p>
            <div className={s.flexEnd}>
              <button
                className={s.quiet}
                disabled={pending}
                onClick={() => setModal(null)}
              >
                Cancelar
              </button>
              <button
                className={`${s.secondary} ${s.danger}`}
                disabled={pending}
                onClick={() =>
                  void run(async () => {
                    await storyRequest(`/api/stories/${story.id}`, {
                      method: "DELETE",
                      body: JSON.stringify({ version: story.updated_at }),
                    });
                    if (!alive.current) return;
                    setModal(null);
                    back();
                    setNotice(
                      "Historia eliminada. Tus entradas del diario se conservan.",
                    );
                    await controller.refresh();
                  }, true)
                }
              >
                Eliminar historia
              </button>
            </div>
          </>
        )}
      </dialog>
    </section>
  );
}
export function StoryDiaryPrompt({
  controller,
  entry,
  onCreate,
}: {
  controller: StoriesController;
  entry: DiaryEntry | null;
  onCreate: () => void;
}) {
  const [error, setError] = useState<string | null>(null),
    [pending, setPending] = useState(false);
  if (
    controller.loading ||
    controller.error ||
    !entry?.content.trim() ||
    controller.active.length >= 3 ||
    controller.dismissedDate === diaryToday() ||
    controller.active.some((story) => story.source_entry_id === entry.id)
  )
    return null;
  return (
    <section
      className={s.prompt}
      aria-label="Seguir una historia de esta entrada"
    >
      <FiGitBranch />
      <div>
        <h2>¿Te gustaría volver a algo de esta entrada?</h2>
        <p>Puedes elegir un tema y cuándo contar cómo siguió. Es opcional.</p>
        <div className={s.actions}>
          <button className={s.primary} onClick={onCreate}>
            Seguir esta historia <FiArrowRight />
          </button>
          <button
            className={s.quiet}
            disabled={pending}
            onClick={async () => {
              setPending(true);
              setError(null);
              try {
                await controller.dismiss();
              } catch (e) {
                setError(
                  e instanceof Error
                    ? e.message
                    : "No se pudo guardar tu preferencia.",
                );
              } finally {
                setPending(false);
              }
            }}
          >
            Ahora no
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
    </section>
  );
}
