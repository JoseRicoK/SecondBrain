import { useTransientNotice } from "../../hooks/useTransientNotice";
import { useTheme } from "./../../components/theme";
import { useEffect, useRef, useState } from "react";
import { AppState, Text, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSession } from "../../providers/SessionProvider";
import { api, post, readEntry, saveEntry } from "../../lib/data";
import { localDate, prettyDate, shiftDate } from "../../lib/dates";
import type { Analysis, Entry } from "../../lib/contracts";
import { useResource } from "../../hooks/useResource";
import {
  Button,
  Copy,
  Icon,
  Notice,
  ResourceState,
  Title,
} from "../../components/ui";
import { emotions } from "../../lib/statistics";
import { CollapsingScreen } from "../../components/CollapsingScreen";
import { VoiceRecorder } from "../../components/VoiceRecorder";

import {
  useDiaryDrafts,
  type DiaryDraft as Draft,
} from "../../providers/DiaryDraftProvider";
export default function Diary() {
  const { user } = useSession();
  const params = useLocalSearchParams<{ date?: string; compose?: string }>();
  const date =
    typeof params.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(params.date) &&
    !Number.isNaN(new Date(`${params.date}T12:00:00`).getTime())
      ? params.date
      : localDate();
  const drafts = useDiaryDrafts();
  const [navigationBusy, setNavigationBusy] = useState(false);
  return (
    <CollapsingScreen navigationDisabled={navigationBusy}>
      <EntryEditor
        key={`${user!.id}:${date}:${params.compose || ""}`}
        owner={user!.id}
        date={date}
        compose={params.compose}
        drafts={drafts}
        onNavigationBusy={setNavigationBusy}
      />
    </CollapsingScreen>
  );
}
function EntryEditor({
  owner,
  date,
  compose,
  drafts,
  onNavigationBusy,
}: {
  owner: string;
  date: string;
  compose?: string;
  drafts: Map<string, Draft>;
  onNavigationBusy: (busy: boolean) => void;
}) {
  const { colors, s, color: themedColor } = useTheme();
  const resource = useResource<Entry | null>(date, (signal) =>
    readEntry(date, owner, signal),
  );
  const [draft, setDraft] = useState<Draft | null>(drafts.get(date) || null);
  const [editing, setEditing] = useState(drafts.has(date) || !!compose);
  const [busy, setBusy] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  useEffect(() => {
    onNavigationBusy(busy || voiceBusy);
  }, [busy, voiceBusy, onNavigationBusy]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useTransientNotice();
  const [analysis, setAnalysis] = useState<Analysis>(null);
  const analysisDeadline = useRef(0);
  const analysisRevision = useRef(0);
  const analysisStatus = analysis?.status;
  const alive = useRef(true);
  const lock = useRef(false);
  const controller = useRef(new AbortController());
  const text = draft?.text ?? resource.data?.content ?? "";
  const latestText = useRef(text);
  useEffect(() => {
    latestText.current = text;
  }, [text]);
  const original = draft ? draft.original : resource.data;
  const entry = original || resource.data;
  const dirty = !!draft && draft.text !== (draft.original?.content || "");
  const reload = resource.reload;
  useEffect(
    () => () => {
      alive.current = false;
      controller.current.abort();
    },
    [],
  );
  useEffect(() => {
    if (!entry?.id) return;
    const abort = new AbortController();
    const revision = analysisRevision.current;
    void api<{ analysis: Analysis }>(
      "/api/diary-analysis?entryId=" + encodeURIComponent(entry.id),
      owner,
      { signal: abort.signal },
    )
      .then((result) => {
        if (!abort.signal.aborted && revision === analysisRevision.current)
          setAnalysis(result.analysis);
      })
      .catch(() => {});
    return () => abort.abort();
  }, [entry?.id, owner]);
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") reload();
    });
    return () => listener.remove();
  }, [reload]);
  // Poll only a known pending job, while visible, with a bounded lifetime.
  useEffect(() => {
    if (
      !entry?.id ||
      !analysisStatus ||
      !["queued", "processing"].includes(analysisStatus)
    ) {
      analysisDeadline.current = 0;
      return;
    }
    const abort = new AbortController();
    let running = false;
    analysisDeadline.current ||= Date.now() + 5 * 60_000;
    const deadline = analysisDeadline.current;
    const timer = setInterval(() => {
      if (
        running ||
        AppState.currentState !== "active" ||
        Date.now() > deadline
      )
        return;
      running = true;
      void api<{ analysis: Analysis }>(
        "/api/diary-analysis?entryId=" + encodeURIComponent(entry.id),
        owner,
        { signal: abort.signal },
      )
        .then((data) => {
          if (!abort.signal.aborted) {
            setAnalysis(data.analysis);
            if (data.analysis?.status === "done") reload();
          }
        })
        .catch(() => {})
        .finally(() => {
          running = false;
        });
    }, 5000);
    return () => {
      clearInterval(timer);
      abort.abort();
    };
  }, [analysisStatus, entry?.id, owner, reload]);
  function change(value: string) {
    latestText.current = value;
    const next = {
      text: value,
      original: draft ? draft.original : resource.data,
    };
    setDraft(next);
    drafts.set(date, next);
    setNotice(null);
  }
  async function save() {
    if (lock.current || voiceBusy) return;
    analysisRevision.current++;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const saved = await saveEntry(
        owner,
        date,
        text,
        original || null,
        controller.current.signal,
      );
      if (!alive.current) return;
      drafts.delete(date);
      setDraft(null);
      setEditing(false);
      setAnalysis(saved.analysis);
      setNotice("Entrada guardada.");
      resource.reload();
    } catch (failure) {
      if (alive.current) setError((failure as Error).message);
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function analyze() {
    if (!entry?.id || lock.current || voiceBusy) return;
    analysisRevision.current++;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await post<{ analysis: Analysis }>(
        "/api/diary-analysis",
        owner,
        { entryId: entry.id },
        controller.current.signal,
      );
      if (alive.current) setAnalysis(result.analysis);
    } catch (failure) {
      if (alive.current) setError((failure as Error).message);
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function stylize() {
    if (lock.current || voiceBusy) return;
    const snapshot = text;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await post<{ stylizedText: string }>(
        "/api/stylize",
        owner,
        { text: snapshot, userId: owner },
        controller.current.signal,
      );
      if (
        alive.current &&
        latestText.current === snapshot &&
        typeof result.stylizedText === "string"
      ) {
        change(result.stylizedText);
        setNotice("Texto mejorado. Revísalo antes de guardar.");
      }
    } catch (failure) {
      if (alive.current) setError((failure as Error).message);
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  return (
    <View style={s.gap}>
      <View>
        <View
          style={{
            backgroundColor: themedColor("#fff"),
            padding: 18,
            paddingBottom: 10,
            gap: 18,
          }}
        >
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <Button
              title="Anterior"
              iconOnly
              icon="chevron-left"
              tone="quiet"
              compact
              onPress={() =>
                router.setParams({ date: shiftDate(date, -1), compose: "" })
              }
              disabled={busy || voiceBusy}
            />
            <Button
              title="Hoy"
              icon="calendar"
              tone="quiet"
              compact
              onPress={() =>
                router.setParams({ date: localDate(), compose: "" })
              }
              disabled={busy || voiceBusy}
            />
            <Button
              title="Siguiente"
              iconOnly
              icon="chevron-right"
              tone="quiet"
              compact
              onPress={() =>
                router.setParams({ date: shiftDate(date, 1), compose: "" })
              }
              disabled={busy || voiceBusy}
            />
          </View>
          <Text
            accessibilityRole="header"
            style={{
              textAlign: "center",
              fontSize: 22,
              fontWeight: "700",
              color: colors.ink,
            }}
          >
            {prettyDate(date)}
          </Text>
          <VoiceRecorder
            owner={owner}
            disabled={busy || resource.loading || !!resource.error}
            onBusyChange={setVoiceBusy}
            onText={(value) => {
              change(
                `${latestText.current}${latestText.current.trim() ? "\n\n" : ""}${value}`,
              );
              setEditing(true);
            }}
            before={
              editing ? (
                <Button
                  title="Estilizar"
                  icon="zap"
                  iconOnly
                  onPress={() => void stylize()}
                  disabled={busy || voiceBusy || !text.trim()}
                />
              ) : (
                <Button
                  title={entry ? "Editar" : "Escribir"}
                  icon="edit-2"
                  iconOnly
                  onPress={() => setEditing(true)}
                  disabled={
                    busy || voiceBusy || resource.loading || !!resource.error
                  }
                />
              )
            }
            after={
              editing ? (
                <>
                  <Button
                    title={busy ? "Guardando…" : "Guardar"}
                    icon="save"
                    iconOnly
                    tone="green"
                    onPress={() => void save()}
                    disabled={
                      busy || voiceBusy || resource.loading || !!resource.error
                    }
                  />
                  <Button
                    title="Cancelar"
                    icon="x"
                    iconOnly
                    tone="quiet"
                    onPress={() => {
                      drafts.delete(date);
                      setDraft(null);
                      setEditing(false);
                      setError(null);
                    }}
                    disabled={busy || voiceBusy}
                  />
                </>
              ) : (
                <Button
                  title="Analizar con IA"
                  icon="zap"
                  iconOnly
                  onPress={() => void analyze()}
                  disabled={
                    busy ||
                    voiceBusy ||
                    !entry?.content ||
                    analysis?.status === "queued" ||
                    analysis?.status === "processing"
                  }
                />
              )
            }
          />
        </View>
        <View style={{ padding: 20, paddingTop: 8, minHeight: 380, gap: 16 }}>
          <ResourceState
            loading={resource.loading}
            error={resource.error}
            retry={resource.reload}
          />
          {error && <Notice error>{error}</Notice>}
          {notice && <Notice>{notice}</Notice>}
          {dirty && <Text style={s.label}>Borrador sin guardar</Text>}
          {analysis?.status === "failed" && (
            <Notice error>
              {analysis.error ||
                "No se pudo completar el análisis. Puedes reintentarlo con Analizar con IA."}
            </Notice>
          )}
          {analysis?.warning && <Notice>{analysis.warning}</Notice>}
          {analysis && ["queued", "processing"].includes(analysis.status) && (
            <Text accessibilityLiveRegion="polite" style={s.label}>
              {analysis.status === "queued"
                ? "Análisis pendiente…"
                : "Analizando tu entrada…"}
            </Text>
          )}
          {!resource.loading &&
            !resource.error &&
            (editing ? (
              <TextInput
                accessibilityLabel="Contenido de tu diario"
                autoFocus={!!compose}
                placeholder="Escribe tu entrada del diario aquí… ✨"
                placeholderTextColor="#94a3b8"
                value={text}
                onChangeText={change}
                multiline
                scrollEnabled
                editable={!busy}
                maxLength={500000}
                textAlignVertical="top"
                style={{
                  fontSize: 18,
                  lineHeight: 30,
                  color: colors.ink,
                  minHeight: 340,
                  height: 340,
                  padding: 18,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 18,
                  backgroundColor: themedColor("#fafaff"),
                }}
              />
            ) : text ? (
              <Text
                selectable
                style={{ fontSize: 18, lineHeight: 31, color: colors.ink }}
              >
                {text}
              </Text>
            ) : (
              <View
                style={{ alignItems: "center", paddingVertical: 45, gap: 16 }}
              >
                <Icon name="book-open" color={colors.indigo} size={38} />
                <Title>Tu día merece un recuerdo</Title>
                <Copy muted>
                  Escribe lo que has vivido, sentido o aprendido.
                </Copy>
                <Button
                  title="Empezar a escribir"
                  icon="edit-2"
                  onPress={() => setEditing(true)}
                />
              </View>
            ))}
        </View>
      </View>
      {entry && emotions.some((emotion) => entry[emotion.key] != null) && (
        <View
          style={{
            padding: 20,
            gap: 14,
            borderTopWidth: 1,
            borderTopColor: themedColor("#f1edf8"),
          }}
        >
          <Title>Emociones de este día</Title>
          <Copy muted>
            Intensidades analizadas de 0 a 100; cada emoción es independiente.
          </Copy>
          <View style={s.row}>
            {emotions.map((emotion) => (
              <Text
                key={emotion.key}
                style={{ color: emotion.color, fontWeight: "600" }}
              >
                {emotion.label}:{" "}
                {entry[emotion.key] == null
                  ? "Sin datos"
                  : `${entry[emotion.key]}/100`}
              </Text>
            ))}
          </View>
        </View>
      )}
      {entry?.mentioned_people?.length ? (
        <View
          style={{
            padding: 20,
            gap: 14,
            borderTopWidth: 1,
            borderTopColor: themedColor("#f1edf8"),
          }}
        >
          <View style={s.row}>
            <Icon name="users" color={colors.purple} />
            <Title>Personas en este día</Title>
          </View>
          <View style={s.row}>
            {entry.mentioned_people.map((name) => (
              <Button
                key={name}
                title={name}
                disabled={busy || voiceBusy}
                tone="quiet"
                onPress={() =>
                  router.push({ pathname: "/people", params: { name } })
                }
              />
            ))}
          </View>
        </View>
      ) : null}
      <View style={{ paddingHorizontal: 20 }}>
        <Button
          title="Chat personal"
          icon="message-circle"
          tone="quiet"
          onPress={() => router.push("/chat")}
          disabled={busy || voiceBusy}
        />
      </View>
    </View>
  );
}
