import { useTheme } from "./../theme";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Modal,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { api } from "../../lib/data";
import { useResource } from "../../hooks/useResource";
import { useSession } from "../../providers/SessionProvider";
import {
  emotions,
  personLabel,
  type Connection,
  type EmotionEntry,
  type PersonMetric,
} from "../../lib/statistics";
import type { MoodKey } from "../../lib/contracts";
import { Button, Card, Copy, Notice, ResourceState, Title } from "../ui";

export function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const { colors, s } = useTheme();
  const { height } = useWindowDimensions();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <View
        style={{
          flex: 1,
          backgroundColor: "#0f172a66",
          justifyContent: "flex-end",
        }}
      >
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: colors.lavender,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            maxHeight: height * 0.9,
            padding: 20,
            paddingBottom: 32,
            gap: 16,
          }}
        >
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <View style={{ flex: 1 }}>
              <Title>{title}</Title>
            </View>
            <Button
              title="Cerrar detalle"
              icon="x"
              iconOnly
              tone="quiet"
              onPress={close}
            />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 16, paddingBottom: 20 }}
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
export function EntryRow({
  entry,
  open,
}: {
  entry: EmotionEntry;
  open: (date: string) => void;
}) {
  const { s } = useTheme();
  return (
    <Card>
      <Button
        title={`Leer entrada del ${entry.date}`}
        icon="book-open"
        tone="quiet"
        onPress={() => open(entry.date)}
      />
      {!!entry.excerpt && <Copy>{entry.excerpt}</Copy>}
      <View style={s.row}>
        {emotions
          .filter((e) => entry[e.key] != null)
          .map((e) => (
            <Text
              key={e.key}
              style={{ color: e.color, fontSize: 13, fontWeight: "600" }}
            >
              {e.label}: {entry[e.key]}/100
            </Text>
          ))}
      </View>
    </Card>
  );
}
export function Ranking({
  person,
  emotion,
  period,
  open,
  close,
}: {
  person: PersonMetric;
  emotion: MoodKey;
  period: string;
  open: (date: string) => void;
  close: () => void;
}) {
  const { user } = useSession();
  const abort = useRef(new AbortController());
  const live = useRef(true);
  const [extra, setExtra] = useState<EmotionEntry[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState("");
  const query = new URLSearchParams({ person: person.name, emotion, period });
  const initial = useResource(`${person.name}:${emotion}:${period}`, (signal) =>
    api<{ entries: EmotionEntry[]; nextCursor: string | null }>(
      `/api/statistics/person-emotions?${query}`,
      user!.id,
      { signal },
    ),
  );
  useEffect(
    () => () => {
      live.current = false;
      abort.current.abort();
    },
    [],
  );
  async function more() {
    const next = cursor === undefined ? initial.data?.nextCursor : cursor;
    if (!next || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams(query);
      params.set("cursor", next);
      const result = await api<{
        entries: EmotionEntry[];
        nextCursor: string | null;
      }>(`/api/statistics/person-emotions?${params}`, user!.id, {
        signal: abort.current.signal,
      });
      if (live.current) {
        setExtra((old) => {
          const seen = new Set(
            [...initial.data!.entries, ...old].map((e) => e.date),
          );
          return [...old, ...result.entries.filter((e) => !seen.has(e.date))];
        });
        setCursor(result.nextCursor);
      }
    } catch (failure) {
      if (live.current) setError((failure as Error).message);
    } finally {
      lock.current = false;
      if (live.current) setBusy(false);
    }
  }
  const entries = [...(initial.data?.entries || []), ...extra];
  const label = emotions.find((e) => e.key === emotion)!.label;
  return (
    <Sheet title={`${label} · ${personLabel(person)}`} close={close}>
      <Copy muted>
        Entradas del periodo con esta persona, de mayor a menor intensidad. Las
        emociones no indican que esa persona las haya causado.
      </Copy>
      <ResourceState
        loading={initial.loading}
        error={initial.error}
        retry={initial.reload}
      />
      {entries.map((entry) => (
        <EntryRow key={entry.date} entry={entry} open={open} />
      ))}
      {!initial.loading && !initial.error && entries.length === 0 && (
        <Copy muted>No hay entradas analizadas con esta emoción.</Copy>
      )}
      {!!error && <Notice error>{error}</Notice>}
      {!!(cursor === undefined ? initial.data?.nextCursor : cursor) && (
        <Button
          title={busy ? "Cargando…" : "Cargar más entradas"}
          disabled={busy}
          onPress={() => void more()}
        />
      )}
    </Sheet>
  );
}
export function ConnectionMemories({
  connection,
  period,
  open,
  close,
}: {
  connection: Connection;
  period: string;
  open: (date: string) => void;
  close: () => void;
}) {
  const { user } = useSession();
  const [visible, setVisible] = useState(4);
  const params = new URLSearchParams({
    source: connection.source,
    target: connection.target,
    period,
    dates: connection.dates.slice(0, 12).join(","),
  });
  const resource = useResource(connection.key, (signal) =>
    api<{ entries: EmotionEntry[] }>(
      `/api/statistics/connections?${params}`,
      user!.id,
      { signal },
    ),
  );
  return (
    <Sheet title="Recuerdos compartidos" close={close}>
      <Copy>
        {connection.sourceLabel || connection.source} y{" "}
        {connection.targetLabel || connection.target}
      </Copy>
      <Copy muted>
        {connection.count} entradas mencionan a ambas personas. Esto no implica
        que se reunieran o tengan una relación entre sí. Se consultan hasta 12
        recuerdos recientes.
      </Copy>
      <ResourceState
        loading={resource.loading}
        error={resource.error}
        retry={resource.reload}
      />
      {resource.data?.entries.slice(0, visible).map((entry) => (
        <EntryRow key={entry.date} entry={entry} open={open} />
      ))}
      {resource.data && (
        <Copy muted>
          {Math.min(visible, resource.data.entries.length)} de{" "}
          {resource.data.entries.length} recuerdos cargados.
        </Copy>
      )}
      {resource.data && visible < resource.data.entries.length && (
        <Button
          title="Ver más recuerdos"
          onPress={() => setVisible((v) => v + 4)}
        />
      )}
      {visible > 4 && (
        <Button
          title="Mostrar menos recuerdos"
          tone="quiet"
          onPress={() => setVisible(4)}
        />
      )}
    </Sheet>
  );
}
