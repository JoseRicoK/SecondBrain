import { useTheme } from "./../components/theme";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import * as Crypto from "expo-crypto";
import { useSession } from "../providers/SessionProvider";
import { useResource } from "../hooks/useResource";
import { api, post } from "../lib/data";
import type { Story } from "../lib/contracts";
import { prettyDate } from "../lib/dates";
import {
  Button,
  Card,
  Copy,
  Input,
  Notice,
  ResourceState,
  Screen,
  Title,
} from "../components/ui";
export default function Stories() {
  const { s } = useTheme();
  const { user } = useSession();
  const [status, setStatus] = useState("active");
  const [title, setTitle] = useState("");
  const [question, setQuestion] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState<Story[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const alive = useRef(true);
  const lock = useRef(false);
  const creationId = useRef<string | null>(null);
  const abort = useRef(new AbortController());
  const resource = useResource<{
    stories: Story[];
    nextCursor: string | null;
    counts: { active: number; closed: number };
  }>(status, (signal) =>
    api(`/api/stories?status=${status}`, user!.id, { signal }),
  );
  useEffect(
    () => () => {
      alive.current = false;
      abort.current.abort();
    },
    [],
  );
  async function create() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    creationId.current ||= Crypto.randomUUID();
    try {
      await post(
        "/api/stories",
        user!.id,
        {
          requestId: creationId.current,
          title: title.trim(),
          question: question.trim() || `¿Cómo ha seguido «${title.trim()}»?`,
          followupDate: null,
        },
        abort.current.signal,
      );
      if (alive.current) {
        setTitle("");
        setQuestion("");
        setCreating(false);
        creationId.current = null;
        setMore([]);
        setNext(null);
        resource.reload();
      }
    } catch (failure) {
      if (alive.current) setError((failure as Error).message);
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function loadMore() {
    const cursor = next || resource.data?.nextCursor;
    if (!cursor || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ stories: Story[]; nextCursor: string | null }>(
        `/api/stories?status=${status}&cursor=${encodeURIComponent(cursor)}`,
        user!.id,
        { signal: abort.current.signal },
      );
      if (alive.current) {
        setMore((old) => [...old, ...result.stories]);
        setNext(result.nextCursor || "");
      }
    } catch (failure) {
      if (alive.current) setError((failure as Error).message);
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  const stories = [...(resource.data?.stories || []), ...more];
  return (
    <Screen title="Mis historias" back>
      <Title>Hay cosas que continúan</Title>
      <Copy muted>Da seguimiento a lo que te importa, a tu ritmo.</Copy>
      <View style={s.row}>
        <Button
          title={`En curso${resource.data ? ` (${resource.data.counts.active})` : ""}`}
          tone={status === "active" ? "primary" : "quiet"}
          disabled={busy}
          onPress={() => {
            setStatus("active");
            setMore([]);
            setNext(null);
          }}
        />
        <Button
          title="Cerradas"
          tone={status === "closed" ? "primary" : "quiet"}
          disabled={busy}
          onPress={() => {
            setStatus("closed");
            setMore([]);
            setNext(null);
          }}
        />
        <Button
          title="Nueva historia"
          icon="plus"
          tone="quiet"
          onPress={() => setCreating(!creating)}
          disabled={busy}
        />
      </View>
      {error && <Notice error>{error}</Notice>}
      {creating && (
        <Card>
          <Title>Una historia por seguir</Title>
          <Input
            accessibilityLabel="Título de la historia"
            placeholder="¿Qué quieres seguir recordando?"
            value={title}
            onChangeText={(value) => {
              setTitle(value);
              creationId.current = null;
            }}
            maxLength={90}
            editable={!busy}
          />
          <Input
            accessibilityLabel="Pregunta de seguimiento"
            placeholder="¿Qué te gustaría preguntarte más adelante?"
            value={question}
            onChangeText={(value) => {
              setQuestion(value);
              creationId.current = null;
            }}
            maxLength={240}
            multiline
            editable={!busy}
          />
          <Button
            title={busy ? "Guardando…" : "Crear historia"}
            onPress={() => void create()}
            disabled={busy || !title.trim()}
          />
          <Copy muted>Puedes tener hasta tres historias en curso.</Copy>
        </Card>
      )}
      <ResourceState
        loading={resource.loading}
        error={resource.error}
        retry={resource.reload}
      />
      {!resource.loading && !resource.error && stories.length === 0 && (
        <Card>
          <Copy muted>
            {status === "active"
              ? "Todavía no tienes historias en curso. Empieza con algo que quieras seguir de cerca."
              : "Todavía no has cerrado ninguna historia."}
          </Copy>
        </Card>
      )}
      {stories.map((story) => (
        <Card key={story.id}>
          <Text style={s.label}>
            {story.status === "active" ? "EN CURSO" : "CERRADA"}
          </Text>
          <Title>{story.title}</Title>
          <Copy muted>{story.question}</Copy>
          {story.followup_date && (
            <Text style={s.label}>
              Volver a mirar: {prettyDate(story.followup_date)}
            </Text>
          )}
          <Button
            title="Abrir historia"
            icon="arrow-right"
            tone="quiet"
            onPress={() =>
              router.push({ pathname: "/story", params: { id: story.id } })
            }
          />
        </Card>
      ))}
      {(next === null ? resource.data?.nextCursor : next) && (
        <Button
          title={busy ? "Cargando…" : "Ver más historias"}
          tone="quiet"
          onPress={() => void loadMore()}
          disabled={busy}
        />
      )}
    </Screen>
  );
}
