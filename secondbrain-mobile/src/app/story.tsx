import { useTransientNotice } from "../hooks/useTransientNotice";
import { useTheme } from "./../components/theme";
import { useEffect, useRef, useState } from "react";
import { Text } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Crypto from "expo-crypto";
import { useSession } from "../providers/SessionProvider";
import { useResource } from "../hooks/useResource";
import { api, post } from "../lib/data";
import type { StoryDetail } from "../lib/contracts";
import { localDate, prettyDate } from "../lib/dates";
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
export default function StoryScreen() {
  const { s } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const resource = useResource<StoryDetail>(id, (signal) =>
    api(`/api/stories/${encodeURIComponent(id)}`, user!.id, { signal }),
  );
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useTransientNotice();
  const [more, setMore] = useState<StoryDetail["moments"]>([]);
  const [next, setNext] = useState<string | null>(null);
  const requestId = useRef<string | null>(null);
  const alive = useRef(true);
  const lock = useRef(false);
  const abort = useRef(new AbortController());
  useEffect(
    () => () => {
      alive.current = false;
      abort.current.abort();
    },
    [],
  );
  async function respond() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    requestId.current ||= Crypto.randomUUID();
    try {
      await post(
        `/api/stories/${encodeURIComponent(id)}/moments`,
        user!.id,
        { requestId: requestId.current, date: localDate(), content: text },
        abort.current.signal,
      );
      if (alive.current) {
        setText("");
        requestId.current = null;
        setMore([]);
        setNext(null);
        setNotice("Respuesta guardada en la historia y en el diario de hoy.");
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
      const result = await api<StoryDetail>(
        `/api/stories/${encodeURIComponent(id)}?cursor=${encodeURIComponent(cursor)}`,
        user!.id,
        { signal: abort.current.signal },
      );
      if (alive.current) {
        setMore((old) => [...old, ...result.moments]);
        setNext(result.nextCursor || "");
      }
    } catch (failure) {
      if (alive.current) setError((failure as Error).message);
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  const data = resource.data;
  return (
    <Screen title="Mis historias" back>
      <ResourceState
        loading={resource.loading}
        error={resource.error}
        retry={resource.reload}
      />
      {error && <Notice error>{error}</Notice>}
      {notice && <Notice>{notice}</Notice>}
      {data && (
        <>
          <Card>
            <Text style={s.label}>
              {data.story.status === "active" ? "EN CURSO" : "CERRADA"}
            </Text>
            <Title>{data.story.title}</Title>
            <Copy>{data.story.question}</Copy>
            {data.story.lesson ? <Copy>{data.story.lesson}</Copy> : null}
            {data.source && (
              <Button
                title={`Abrir entrada · ${prettyDate(data.source.date)}`}
                icon="book-open"
                tone="quiet"
                onPress={() =>
                  router.push({
                    pathname: "/",
                    params: { date: data.source!.date },
                  })
                }
              />
            )}
          </Card>
          {data.story.status === "active" && (
            <Card>
              <Title>¿Cómo ha seguido?</Title>
              <Input
                accessibilityLabel="Respuesta a la historia"
                placeholder="Escribe qué ha pasado…"
                multiline
                value={text}
                onChangeText={(value) => {
                  setText(value);
                  requestId.current = null;
                }}
                maxLength={5000}
                editable={!busy}
              />
              <Copy muted>
                La respuesta se añadirá también a tu diario de hoy.
              </Copy>
              <Button
                title={busy ? "Guardando…" : "Guardar respuesta"}
                icon="save"
                onPress={() => void respond()}
                disabled={busy || !text.trim()}
              />
            </Card>
          )}
          {[...data.moments, ...more].map((moment) => (
            <Card key={moment.id}>
              <Text style={s.label}>{prettyDate(moment.date)}</Text>
              <Copy>{moment.content}</Copy>
              <Button
                title="Abrir en el diario"
                tone="quiet"
                onPress={() =>
                  router.push({ pathname: "/", params: { date: moment.date } })
                }
              />
            </Card>
          ))}
          {(next === null ? data.nextCursor : next) && (
            <Button
              title="Ver más recuerdos"
              tone="quiet"
              onPress={() => void loadMore()}
              disabled={busy}
            />
          )}
        </>
      )}
    </Screen>
  );
}
