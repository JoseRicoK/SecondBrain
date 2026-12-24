import { useTheme } from "./../theme";
import { useMemo, useState, type ReactNode } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  SafeAreaProvider,
  initialWindowMetrics,
  SafeAreaView,
} from "react-native-safe-area-context";
import { router } from "expo-router";
import {
  emotions,
  personLabel,
  type Connection,
  type FullAnalytics,
} from "../../lib/statistics";
import { filterNetwork } from "../../lib/people-network";
import type { MoodKey } from "../../lib/contracts";
import { Button, Card, Copy, Icon, Input, Title } from "../ui";
import { ConnectionMemories, Ranking } from "./Details";
import { Network } from "./NetworkCanvas";

export function PeopleNetwork({
  data,
  period,
  open,
  openPerson,
  standalone = false,
}: {
  data: FullAnalytics;
  period: string;
  open: (date: string) => void;
  openPerson: (name: string) => void;
  standalone?: boolean;
}) {
  const { colors, s, color: themedColor } = useTheme();
  const [search, setSearch] = useState("");
  const [selectedName, setSelectedName] = useState("");
  const [page, setPage] = useState(0);
  const [mode, setMode] = useState<"people" | "connections">("people");
  const [view, setView] = useState<"map" | "list">("map");
  const [minimum, setMinimum] = useState(1);
  const [mood, setMood] = useState(false);
  const [sort, setSort] = useState<"presence" | "recent">("presence");
  const [full, setFull] = useState(false);
  const [pair, setPair] = useState<Connection | null>(null);
  const [emotion, setEmotion] = useState<MoodKey | null>(null);
  const filtered = useMemo(
    () => filterNetwork(data.people, data.connections || [], search, minimum),
    [data.people, data.connections, search, minimum],
  );
  const people = useMemo(
    () =>
      [...filtered.people].sort((a, b) =>
        sort === "recent"
          ? (b.lastDate || "").localeCompare(a.lastDate || "") ||
            b.count - a.count
          : b.count - a.count ||
            personLabel(a).localeCompare(personLabel(b), "es"),
      ),
    [filtered.people, sort],
  );
  const selected = people.find((p) => p.name === selectedName) || people[0];
  const incident = useMemo(
    () =>
      filtered.connections
        .filter(
          (c) => c.source === selected?.name || c.target === selected?.name,
        )
        .sort((a, b) => b.count - a.count),
    [filtered.connections, selected?.name],
  );
  const neighbours = new Set(incident.flatMap((c) => [c.source, c.target]));
  const group =
    mode === "connections"
      ? data.people.filter(
          (p) => p.name !== selected?.name && neighbours.has(p.name),
        )
      : people;
  const size = view === "list" ? 12 : mode === "connections" ? 5 : 6;
  const current = Math.min(
    page,
    Math.max(0, Math.ceil(group.length / size) - 1),
  );
  const members = group.slice(current * size, (current + 1) * size);
  const visible =
    mode === "connections" && selected ? [selected, ...members] : members;
  const visibleIds = new Set(visible.map((p) => p.name));
  const links = filtered.connections.filter(
    (c) => visibleIds.has(c.source) && visibleIds.has(c.target),
  );
  const select = (id: string) => {
    setSelectedName(id);
    if (mode === "connections") {
      setSearch("");
      setPage(0);
    }
  };
  const allConnections = data.connections || [];
  const strongest = [...allConnections].sort((a, b) => b.count - a.count)[0];
  const degree = new Map<string, number>();
  for (const c of allConnections) {
    degree.set(c.source, (degree.get(c.source) || 0) + 1);
    degree.set(c.target, (degree.get(c.target) || 0) + 1);
  }
  const related = allConnections
    .filter((c) => c.source === selected?.name || c.target === selected?.name)
    .sort((a, b) => b.count - a.count);
  return (
    <View style={s.gap}>
      <Card>
        <View style={[s.row, { justifyContent: "space-between" }]}>
          <View style={{ flex: 1, gap: 6 }}>
            <Text
              style={{
                color: colors.purple,
                fontSize: 12,
                fontWeight: "700",
                letterSpacing: 1,
              }}
            >
              TU MUNDO, EN CONEXIONES
            </Text>
            <Title>Las personas de tu historia</Title>
          </View>
          <Icon name="share-2" size={28} color={colors.purple} />
        </View>
        <Copy muted>
          Descubre quién aparece en tus recuerdos y qué personas comparten
          páginas de tu diario.
        </Copy>
        <View style={[s.row, { flexWrap: "nowrap", gap: 8 }]}>
          {[
            { value: data.people.length, label: "personas" },
            { value: allConnections.length, label: "conexiones" },
            { value: data.entryCount, label: "entradas" },
          ].map((item) => (
            <View
              key={item.label}
              style={{
                flex: 1,
                backgroundColor: themedColor("#f5f3ff"),
                borderRadius: 16,
                padding: 12,
                gap: 4,
              }}
            >
              <Text
                style={{ fontSize: 24, fontWeight: "800", color: colors.ink }}
              >
                {item.value}
              </Text>
              <Text style={{ fontSize: 12, color: colors.muted }}>
                {item.label}
              </Text>
            </View>
          ))}
        </View>
        {strongest && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Explorar la conexión más frecuente"
            onPress={() => setPair(strongest)}
            style={{
              padding: 14,
              backgroundColor: themedColor("#f0faf8"),
              borderRadius: 16,
              gap: 5,
              minHeight: 48,
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: themedColor("#237b70"),
              }}
            >
              MÁS RECUERDOS EN COMÚN
            </Text>
            <Text
              style={{ fontWeight: "700", fontSize: 16, color: colors.ink }}
            >
              {strongest.sourceLabel || strongest.source} y{" "}
              {strongest.targetLabel || strongest.target}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 13 }}>
              {strongest.count} entradas compartidas · Ver recuerdos →
            </Text>
          </Pressable>
        )}
        {!standalone && (
          <Button
            title="Explorar mapa de personas"
            icon="arrow-up-right"
            tone="quiet"
            onPress={() =>
              router.push({ pathname: "/network", params: { period } })
            }
          />
        )}
      </Card>
      <Card>
        <Input
          accessibilityLabel="Buscar personas en estadísticas"
          placeholder="Busca un nombre o una relación…"
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setPage(0);
          }}
        />
        <View style={s.row}>
          <Button
            title="Personas"
            compact
            tone={mode === "people" ? "primary" : "quiet"}
            onPress={() => {
              setMode("people");
              setPage(0);
            }}
          />
          <Button
            title="Conexiones"
            compact
            tone={mode === "connections" ? "primary" : "quiet"}
            onPress={() => {
              setMode("connections");
              setPage(0);
            }}
          />
          <Button
            title={view === "map" ? "Ver lista" : "Ver mapa"}
            icon={view === "map" ? "list" : "share-2"}
            iconOnly
            tone="quiet"
            onPress={() => setView((v) => (v === "map" ? "list" : "map"))}
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {[1, 2, 5].map((value) => (
            <Button
              key={value}
              title={
                value === 1 ? "Todas las conexiones" : `${value}+ recuerdos`
              }
              compact
              tone={minimum === value ? "primary" : "quiet"}
              onPress={() => {
                setMinimum(value);
                setPage(0);
              }}
            />
          ))}
        </ScrollView>
        {data.people.length === 0 ? (
          <View style={{ padding: 20, gap: 12, alignItems: "center" }}>
            <Icon name="users" size={36} color={colors.purple} />
            <Title>Tu mapa empieza contigo</Title>
            <Copy muted>
              Las personas y sus conexiones aparecerán al analizar entradas
              donde las menciones. Prueba también otro periodo.
            </Copy>
          </View>
        ) : people.length === 0 ? (
          <View style={s.gap}>
            <Copy muted>No hay personas que coincidan con estos filtros.</Copy>
            <Button
              title="Restablecer filtros"
              tone="quiet"
              onPress={() => {
                setSearch("");
                setMinimum(1);
                setMode("people");
                setPage(0);
              }}
            />
          </View>
        ) : (
          <>
            {view === "map" ? (
              <>
                <Network
                  people={visible}
                  connections={links}
                  focus={
                    mode === "connections" ? selected?.name || "" : selectedName
                  }
                  select={select}
                  connect={setPair}
                  mood={mood}
                />
                <View style={[s.row, { justifyContent: "space-between" }]}>
                  <Copy muted>Más tamaño = más entradas</Copy>
                  <Button
                    title={mood ? "Color por presencia" : "Color por emociones"}
                    icon="droplet"
                    tone="quiet"
                    compact
                    onPress={() => setMood((v) => !v)}
                  />
                </View>
                {mood && (
                  <View style={s.row}>
                    {emotions.map((e) => (
                      <Text
                        key={e.key}
                        style={{ fontSize: 12, color: e.color }}
                      >
                        ● {e.label}
                      </Text>
                    ))}
                    <Text style={s.label}>Gris: sin análisis</Text>
                  </View>
                )}
                <Copy muted>
                  {mood
                    ? "El color muestra la emoción media más intensa en sus entradas, sin atribuirla a la persona. "
                    : ""}
                  Las líneas más gruesas indican más entradas en común. Pulsa un
                  número para leerlas.
                </Copy>
              </>
            ) : (
              <Copy muted>
                Ordena y selecciona una persona para explorar sus recuerdos.
              </Copy>
            )}
            {view === "list" && (
              <View style={s.row}>
                <Button
                  title="Más presentes"
                  compact
                  tone={sort === "presence" ? "primary" : "quiet"}
                  onPress={() => {
                    setSort("presence");
                    setPage(0);
                  }}
                />
                <Button
                  title="Más recientes"
                  compact
                  tone={sort === "recent" ? "primary" : "quiet"}
                  onPress={() => {
                    setSort("recent");
                    setPage(0);
                  }}
                />
              </View>
            )}
            <View style={[s.row, { justifyContent: "space-between" }]}>
              <Button
                title="Grupo anterior"
                icon="chevron-left"
                iconOnly
                tone="quiet"
                disabled={current === 0}
                onPress={() => setPage((p) => Math.max(0, p - 1))}
              />
              <Text style={[s.label, { flex: 1, textAlign: "center" }]}>
                {group.length
                  ? `${current * size + 1}–${Math.min((current + 1) * size, group.length)} de ${group.length}`
                  : "Sin conexiones"}{" "}
                {mode === "connections" ? "conexiones" : "personas"}
              </Text>
              <Button
                title="Grupo siguiente"
                icon="chevron-right"
                iconOnly
                tone="quiet"
                disabled={(current + 1) * size >= group.length}
                onPress={() => setPage((p) => p + 1)}
              />
            </View>
            {view === "list" ? (
              visible.map((p) => (
                <Pressable
                  key={p.name}
                  accessibilityRole="button"
                  accessibilityLabel={`Seleccionar ${personLabel(p)}`}
                  onPress={() => select(p.name)}
                  style={{
                    padding: 14,
                    borderRadius: 16,
                    backgroundColor:
                      p.name === selected?.name
                        ? themedColor("#f0eaff")
                        : themedColor("#f8fafc"),
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    minHeight: 60,
                  }}
                >
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 14,
                      backgroundColor: themedColor("#e9e2fb"),
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text style={{ fontWeight: "700", color: colors.purple }}>
                      {personLabel(p).slice(0, 1)}
                    </Text>
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ fontWeight: "700", color: colors.ink }}>
                      {personLabel(p)}
                    </Text>
                    <Text style={{ fontSize: 12, color: colors.muted }}>
                      {p.count} entradas · {degree.get(p.name) || 0} conexiones
                    </Text>
                    {!!p.lastDate && (
                      <Text style={{ fontSize: 12, color: colors.muted }}>
                        Última mención: {p.lastDate}
                      </Text>
                    )}
                  </View>
                  <Icon name="chevron-right" />
                </Pressable>
              ))
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {visible.map((p) => (
                  <Button
                    key={p.name}
                    title={`${personLabel(p)} · ${p.count}`}
                    compact
                    tone={p.name === selected?.name ? "primary" : "quiet"}
                    onPress={() => select(p.name)}
                  />
                ))}
              </ScrollView>
            )}
            {mode === "connections" && group.length === 0 && (
              <Copy muted>
                No hay otras personas conectadas con{" "}
                {selected && personLabel(selected)} con estos filtros.
              </Copy>
            )}
            <Button
              title="Abrir mapa completo"
              icon="maximize"
              tone="quiet"
              onPress={() => setFull(true)}
            />
          </>
        )}
      </Card>
      {selected && (
        <Card>
          <View style={[s.row, { flexWrap: "nowrap" }]}>
            <View style={{ flex: 1, gap: 5 }}>
              <Text style={s.label}>EXPLORANDO A</Text>
              <Title>{personLabel(selected)}</Title>
              {!!selected.relationship && (
                <Copy muted>{selected.relationship}</Copy>
              )}
            </View>
            <View
              style={{
                backgroundColor: themedColor("#f0eaff"),
                borderRadius: 18,
                padding: 14,
              }}
            >
              <Icon name="user" color={colors.purple} size={28} />
            </View>
          </View>
          <Copy>
            {selected.count} entradas · {selected.share ?? 0} % del periodo ·{" "}
            {degree.get(selected.name) || 0} conexiones
          </Copy>
          {!!selected.firstDate && (
            <Copy muted>
              Primera mención: {selected.firstDate}
              {selected.lastDate ? ` · Última: ${selected.lastDate}` : ""}
            </Copy>
          )}
          <View style={s.row}>
            <Button
              title="Abrir persona"
              icon="user"
              tone="quiet"
              onPress={() => openPerson(personLabel(selected))}
            />
            <Button
              title="Ver sus conexiones"
              icon="share-2"
              tone="quiet"
              onPress={() => {
                setSelectedName(selected.name);
                setMode("connections");
                setPage(0);
              }}
            />
          </View>
          <Text style={s.label}>EMOCIONES EN SUS RECUERDOS</Text>
          <View style={s.row}>
            {emotions.map((e) => (
              <Button
                key={e.key}
                title={`${e.label}: ${selected.emotions?.averages[e.key] == null ? "Sin datos" : `${selected.emotions.averages[e.key]}/100`}`}
                compact
                tone="quiet"
                disabled={!selected.emotions?.sampleCounts[e.key]}
                onPress={() => setEmotion(e.key)}
              />
            ))}
          </View>
          <Copy muted>
            {selected.emotions?.samples ?? 0} entradas con análisis. Estas
            emociones describen lo que escribiste, no lo que esa persona te
            causó.
          </Copy>
          {related.length > 0 && (
            <>
              <Text style={s.label}>PERSONAS QUE COMPARTEN SUS RECUERDOS</Text>
              {related.slice(0, 5).map((c) => {
                const other =
                  c.source === selected.name
                    ? c.targetLabel || c.target
                    : c.sourceLabel || c.source;
                return (
                  <Button
                    key={c.key}
                    title={`${other} · ${c.count} recuerdos`}
                    icon="git-branch"
                    tone="quiet"
                    onPress={() => setPair(c)}
                  />
                );
              })}
              {related.length > 5 && (
                <Copy muted>
                  +{related.length - 5} conexiones más disponibles en el mapa
                  completo.
                </Copy>
              )}
            </>
          )}
        </Card>
      )}
      <Copy muted>
        Una conexión significa que ambas personas aparecen en una misma entrada;
        no implica que se conozcan o se hayan reunido.
      </Copy>
      {full && (
        <Modal
          visible
          presentationStyle="fullScreen"
          animationType="slide"
          onRequestClose={() => setFull(false)}
        >
          <GestureHandlerRootView style={{ flex: 1 }}>
            <MapSafeArea>
              <SafeAreaView
                testID="people-network-fullscreen"
                accessibilityViewIsModal
                style={{ flex: 1, backgroundColor: themedColor("#fff") }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    paddingHorizontal: 16,
                    paddingVertical: 8,
                    gap: 12,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.border,
                  }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text
                      accessibilityRole="header"
                      style={{
                        fontSize: 18,
                        fontWeight: "700",
                        color: colors.ink,
                      }}
                    >
                      Mapa completo de personas
                    </Text>
                    <Text style={s.label}>
                      {filtered.people.length} personas ·{" "}
                      {filtered.connections.length} conexiones
                    </Text>
                  </View>
                  <Button
                    title="Cerrar mapa completo"
                    icon="x"
                    iconOnly
                    tone="quiet"
                    onPress={() => setFull(false)}
                  />
                </View>
                <Network
                  people={filtered.people}
                  connections={filtered.connections}
                  focus={selected?.name || ""}
                  select={(id) => {
                    setSelectedName(id);
                    setMode("connections");
                    setPage(0);
                    setFull(false);
                  }}
                  connect={(c) => {
                    setFull(false);
                    setPair(c);
                  }}
                  mood={mood}
                  full
                />
              </SafeAreaView>
            </MapSafeArea>
          </GestureHandlerRootView>
        </Modal>
      )}
      {pair && (
        <ConnectionMemories
          key={`${period}:${pair.key}`}
          connection={pair}
          period={period}
          open={(date) => {
            setPair(null);
            open(date);
          }}
          close={() => setPair(null)}
        />
      )}
      {emotion && selected && (
        <Ranking
          key={`${period}:${selected.name}:${emotion}`}
          person={selected}
          emotion={emotion}
          period={period}
          open={(date) => {
            setEmotion(null);
            open(date);
          }}
          close={() => setEmotion(null)}
        />
      )}
    </View>
  );
}

function MapSafeArea({ children }: { children: ReactNode }) {
  // The modal is a separate native window; browser modals already inherit the
  // root provider. Measuring another web provider during a slide can turn its
  // offscreen animation into a spurious bottom inset and shrink the map.
  return Platform.OS === "web" ? (
    <>{children}</>
  ) : (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      {children}
    </SafeAreaProvider>
  );
}
