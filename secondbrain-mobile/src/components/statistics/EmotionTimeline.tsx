import { useTheme } from "./../theme";
import { useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import {
  distribution,
  emotions,
  pointLabel,
  type FullAnalytics,
  type TimelinePoint,
} from "../../lib/statistics";
import type { MoodKey } from "../../lib/contracts";
import { Button, Card, Copy, Title } from "../ui";
export function EmotionTimeline({
  data,
  open,
}: {
  data: FullAnalytics;
  open: (date: string) => void;
}) {
  const { colors, s, color: themedColor } = useTheme();
  const [selected, setSelected] = useState<TimelinePoint | null>(null);
  const [highlight, setHighlight] = useState<MoodKey | null>(null);
  const points = data.timeline.filter((p) => p.samples > 0);
  const global = distribution(data.averages);
  return (
    <>
      <Card>
        <Title>Tus emociones</Title>
        <Copy muted>
          Reparto relativo de las intensidades medias. Las emociones son
          independientes; esto no es un porcentaje de días.
        </Copy>
        {emotions.map((emotion) => {
          const value = data.averages[emotion.key];
          const previous = data.previousAverages?.[emotion.key];
          return (
            <View key={emotion.key} style={{ gap: 7 }}>
              <View style={[s.row, { justifyContent: "space-between" }]}>
                <Text style={s.copy}>{emotion.label}</Text>
                <Text style={s.label}>
                  {global.shares[emotion.key] == null
                    ? "Sin reparto"
                    : `${global.shares[emotion.key]} %`}
                </Text>
              </View>
              <View
                style={{
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: themedColor("#f1f5f9"),
                  overflow: "hidden",
                }}
              >
                <View
                  style={{
                    height: "100%",
                    width: `${global.shares[emotion.key] || 0}%`,
                    backgroundColor: emotion.color,
                  }}
                />
              </View>
              <Copy muted>
                {value == null ? "Sin datos" : `Intensidad media: ${value}/100`}
                {value != null && previous != null
                  ? ` · ${value - previous >= 0 ? "+" : ""}${value - previous} puntos frente al periodo anterior`
                  : ""}
              </Copy>
            </View>
          );
        })}
        <Text style={s.label}>
          {data.moodSamples} entradas con análisis emocional
          {global.partial ? " · Faltan algunas dimensiones" : ""}
        </Text>
      </Card>
      <Card>
        <Title>Evolución emocional</Title>
        <Copy muted>
          Pulsa una columna para ver el día y sus intensidades. Desliza para
          recorrer todas las fechas analizadas.
        </Copy>
        <View style={s.row}>
          {emotions.map((e) => (
            <Button
              key={e.key}
              title={e.label}
              compact
              tone={highlight === e.key ? "primary" : "quiet"}
              onPress={() => setHighlight((v) => (v === e.key ? null : e.key))}
            />
          ))}
        </View>
        {points.length === 0 ? (
          <Copy muted>Aún no hay entradas analizadas en este periodo.</Copy>
        ) : (
          <FlatList
            horizontal
            data={points}
            keyExtractor={(p) => p.date}
            initialNumToRender={30}
            windowSize={3}
            showsHorizontalScrollIndicator
            style={{ height: 205 }}
            renderItem={({ item }) => {
              const parts = distribution(item);
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Emociones del ${pointLabel(item)}`}
                  onPress={() => setSelected(item)}
                  style={{
                    width: 36,
                    paddingHorizontal: 4,
                    justifyContent: "flex-end",
                    paddingBottom: 10,
                    gap: 8,
                  }}
                >
                  <View
                    style={{
                      height: 155,
                      backgroundColor: themedColor("#f1f5f9"),
                      borderRadius: 6,
                      overflow: "hidden",
                      justifyContent: "flex-end",
                      borderWidth: selected?.date === item.date ? 2 : 0,
                      borderColor: "#7c3aed",
                    }}
                  >
                    {emotions.map((e) => (
                      <View
                        key={e.key}
                        style={{
                          height: `${parts.shares[e.key] || 0}%`,
                          backgroundColor: e.color,
                          opacity: highlight && highlight !== e.key ? 0.25 : 1,
                        }}
                      />
                    ))}
                  </View>
                  <Text
                    style={{
                      fontSize: 9,
                      textAlign: "center",
                      color: colors.muted,
                    }}
                  >
                    {item.date.slice(8)}/{item.date.slice(5, 7)}
                  </Text>
                </Pressable>
              );
            }}
          />
        )}
        <Copy muted>
          {data.bucketDays > 1
            ? "Las columnas de varias entradas indican su intervalo y su media; los últimos 30 días conservan cada día."
            : "Cada columna corresponde a una fecha con análisis. Las fechas sin análisis se omiten y no se interpretan como cero."}
        </Copy>
        {selected && (
          <View style={s.gap}>
            <Text style={s.label}>{pointLabel(selected)}</Text>
            {emotions.map((e) => (
              <Text key={e.key} style={{ color: e.color }}>
                {e.label}:{" "}
                {selected[e.key] == null
                  ? "Sin datos"
                  : `${selected[e.key]}/100 · ${distribution(selected).shares[e.key] ?? "—"} % del reparto`}
              </Text>
            ))}
            <Button
              title={
                selected.samples > 1
                  ? "Ver entrada de referencia"
                  : "Leer este día"
              }
              onPress={() => open(selected.date)}
            />
          </View>
        )}
      </Card>
    </>
  );
}
