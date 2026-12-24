import { useTheme } from "./../components/theme";
import { useEffect, useRef, useState } from "react";
import { AppState, Pressable, Share, Text, View } from "react-native";
import { router } from "expo-router";
import { useSession } from "../providers/SessionProvider";
import { useResource } from "../hooks/useResource";
import { api, post } from "../lib/data";
import {
  emotions,
  type FullAnalytics,
  type SavedReport,
} from "../lib/statistics";
import type { Plan } from "../lib/contracts";
import {
  Button,
  Card,
  Copy,
  Notice,
  ResourceState,
  Screen,
  Title,
} from "../components/ui";
import { EmotionTimeline } from "../components/statistics/EmotionTimeline";
import { PeopleNetwork } from "../components/statistics/PeopleNetwork";
function Dashboard({
  data,
  period,
  open,
}: {
  data: FullAnalytics;
  period: string;
  open: (date: string) => void;
}) {
  const { colors, s, color: themedColor } = useTheme();
  const [calendarDate, setCalendarDate] = useState("");
  const metrics = [
    { label: "Entradas", value: data.entryCount },
    { label: "Palabras", value: data.totalWords },
    { label: "Media de palabras", value: data.averageWords },
    { label: "Días activos", value: `${data.activePercent ?? 0} %` },
    { label: "Racha actual", value: `${data.currentStreak} días` },
    { label: "Mejor racha", value: `${data.bestStreak} días` },
  ];
  return (
    <>
      <View style={s.row}>
        {metrics.map((metric) => (
          <Card key={metric.label} style={{ flexBasis: "45%", flexGrow: 1 }}>
            <Text
              style={{ fontSize: 25, color: colors.purple, fontWeight: "700" }}
            >
              {metric.value}
            </Text>
            <Text style={s.label}>{metric.label}</Text>
          </Card>
        ))}
      </View>
      <Copy muted>
        {data.start} – {data.end} · {data.people.length} personas
        {data.previousEntryCount != null
          ? ` · ${data.entryCount - data.previousEntryCount >= 0 ? "+" : ""}${data.entryCount - data.previousEntryCount} entradas frente al periodo anterior`
          : ""}
      </Copy>
      <EmotionTimeline data={data} open={open} />
      <Card>
        <Title>Tu ritmo de escritura</Title>
        <Copy muted>
          {data.frequentDay
            ? `Tu día más frecuente: ${data.frequentDay}.`
            : "Aún no hay suficientes entradas."}
        </Copy>
        {(data.weekday || []).map((day) => (
          <View key={day.label} style={s.row}>
            <Text style={{ width: 36, color: colors.muted }}>{day.label}</Text>
            <View
              style={{
                flex: 1,
                height: 12,
                backgroundColor: themedColor("#ede9fe"),
                borderRadius: 6,
              }}
            >
              <View
                style={{
                  height: 12,
                  borderRadius: 6,
                  backgroundColor: colors.purple,
                  width: `${(day.count / Math.max(1, ...data.weekday.map((d) => d.count))) * 100}%`,
                }}
              />
            </View>
            <Text style={s.label}>{day.count}</Text>
          </View>
        ))}
      </Card>
      <Card>
        <Title>Calendario de actividad</Title>
        <Copy muted>
          {data.calendarStart} – {data.calendarEnd}. El color indica la emoción
          más intensa; si hay empate, se conserva el detalle al pulsar.
        </Copy>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
          {(data.calendar || []).map((day) => (
            <Pressable
              key={day.date}
              accessibilityRole="button"
              accessibilityLabel={`${day.date}, ${day.hasEntry ? `${day.words} palabras` : "sin entrada"}`}
              onPress={() => {
                setCalendarDate(day.date);
                if (day.hasEntry) open(day.date);
              }}
              style={{
                width: "12%",
                aspectRatio: 1,
                borderRadius: 6,
                backgroundColor: day.hasEntry
                  ? emotions.find((e) => e.key === day.dominantEmotions[0])
                      ?.color || themedColor("#c4b5fd")
                  : themedColor("#f1f5f9"),
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  fontSize: 10,
                  color: day.hasEntry ? "#fff" : colors.muted,
                }}
              >
                {Number(day.date.slice(-2))}
              </Text>
            </Pressable>
          ))}
        </View>
        {!!calendarDate && <Copy muted>{calendarDate}</Copy>}
        <Copy muted>Pulsa un día con actividad para leer su entrada.</Copy>
      </Card>
      <PeopleNetwork
        data={data}
        period={period}
        open={open}
        openPerson={(name) =>
          router.dismissTo({ pathname: "/people", params: { name } })
        }
      />
    </>
  );
}
export default function Statistics() {
  const { s } = useTheme();
  const { user } = useSession();
  const [period, setPeriod] = useState("30");
  const resource = useResource<{
    analytics: FullAnalytics;
    report: SavedReport | null;
  }>(period, (signal) =>
    api(`/api/statistics/analytics?period=${period}`, user!.id, { signal }),
  );
  const plan = useResource<Plan>("statistics-plan", (signal) =>
    api(
      `/api/subscription/status?userId=${encodeURIComponent(user!.id)}`,
      user!.id,
      { signal },
    ),
  );
  const [report, setReport] = useState<SavedReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const abort = useRef(new AbortController());
  const live = useRef(true);
  const lock = useRef(false);
  const reload = resource.reload;
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") reload();
    });
    return () => listener.remove();
  }, [reload]);
  useEffect(
    () => () => {
      live.current = false;
      abort.current.abort();
    },
    [],
  );
  async function generate() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const saved = await post<SavedReport>(
        "/api/statistics/report",
        user!.id,
        { refresh: true },
        abort.current.signal,
      );
      if (live.current) {
        setReport(saved);
        plan.reload();
      }
    } catch (failure) {
      if (live.current) setError((failure as Error).message);
    } finally {
      lock.current = false;
      if (live.current) setBusy(false);
    }
  }
  const shown =
    report &&
    (!resource.data?.report ||
      report.generatedAt > resource.data.report.generatedAt)
      ? report
      : resource.data?.report;
  const maximum = plan.data?.planLimits.statisticsAccess;
  const used = plan.data?.monthlyUsage.statisticsAccess;
  const remaining =
    maximum === undefined || used === undefined
      ? null
      : maximum === -1
        ? -1
        : Math.max(0, maximum - used);
  const open = (date: string) =>
    router.dismissTo({ pathname: "/", params: { date, compose: "" } });
  return (
    <Screen title="Estadísticas" back navigationDisabled={busy}>
      <Title>Tu diario, con perspectiva</Title>
      <Copy muted>Una mirada a tus hábitos, emociones y personas.</Copy>
      <View style={s.row}>
        {[
          { value: "7", label: "7 días" },
          { value: "30", label: "30 días" },
          { value: "90", label: "90 días" },
          { value: "365", label: "1 año" },
          { value: "all", label: "Todo" },
        ].map((item) => (
          <Button
            key={item.value}
            title={item.label}
            compact
            tone={period === item.value ? "primary" : "quiet"}
            onPress={() => setPeriod(item.value)}
          />
        ))}
      </View>
      <Button
        title="Actualizar estadísticas"
        icon="refresh-cw"
        tone="quiet"
        onPress={resource.reload}
        disabled={resource.loading || busy}
      />
      <ResourceState
        loading={resource.loading}
        error={resource.error}
        retry={resource.reload}
      />
      {resource.data && (
        <Dashboard
          key={period}
          data={resource.data.analytics}
          period={period}
          open={open}
        />
      )}
      {resource.data && (
        <Card>
          <Title>Tu semana en perspectiva</Title>
          <Copy muted>
            El informe interpreta tu última semana. Se genera solo cuando lo
            solicitas y consume una consulta de tu cuota de informes; cambiar el
            periodo no genera uno nuevo.
          </Copy>
          {shown ? (
            <>
              <Copy>{shown.weekSummary}</Copy>
              <Text style={s.label}>
                Generado: {new Date(shown.generatedAt).toLocaleString("es")}
              </Text>
              <Title>Una frase para recordar</Title>
              <Copy>{shown.instagramQuote}</Copy>
              <Button
                title="Compartir frase"
                icon="share-2"
                tone="quiet"
                onPress={() => {
                  void Share.share({ message: shown.instagramQuote }).catch(
                    () => setError("No se pudo compartir la frase."),
                  );
                }}
              />
            </>
          ) : (
            <Copy muted>Aún no has generado un informe.</Copy>
          )}
          {!!error && <Notice error>{error}</Notice>}
          <Button
            title={
              busy
                ? "Generando informe…"
                : shown
                  ? "Actualizar informe con IA"
                  : "Generar informe con IA"
            }
            icon="zap"
            disabled={busy || plan.loading || !!plan.error || remaining === 0}
            onPress={() => void generate()}
          />
          <ResourceState
            loading={plan.loading}
            error={plan.error}
            retry={plan.reload}
          />
          {remaining != null && (
            <Copy muted>
              {remaining === -1
                ? "Informes sin límite mensual."
                : `${remaining} informes disponibles este mes.`}
            </Copy>
          )}
        </Card>
      )}
    </Screen>
  );
}
