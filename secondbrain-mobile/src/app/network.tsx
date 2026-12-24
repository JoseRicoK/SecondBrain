import { useTheme } from "./../components/theme";
import { useEffect, useState } from "react";
import { AppState, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { PeopleNetwork } from "../components/statistics/PeopleNetwork";
import { Button, Copy, ResourceState, Screen } from "../components/ui";
import { useResource } from "../hooks/useResource";
import { api } from "../lib/data";
import type { FullAnalytics } from "../lib/statistics";
import { useSession } from "../providers/SessionProvider";

const periods = [
  { value: "7", label: "7 días" },
  { value: "30", label: "30 días" },
  { value: "90", label: "90 días" },
  { value: "365", label: "Un año" },
  { value: "all", label: "Todo" },
];
export default function NetworkScreen() {
  const { s } = useTheme();
  const { user } = useSession();
  const params = useLocalSearchParams<{ period?: string }>();
  const [period, setPeriod] = useState(() =>
    periods.some((p) => p.value === params.period) ? params.period! : "all",
  );
  const resource = useResource<{ analytics: FullAnalytics }>(
    `network:${period}`,
    (signal) =>
      api(`/api/statistics/analytics?period=${period}`, user!.id, { signal }),
  );
  const reload = resource.reload;
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") reload();
    });
    return () => listener.remove();
  }, [reload]);
  return (
    <Screen title="Mi mapa de personas" back>
      <Copy muted>Los vínculos que aparecen entre las páginas de tu vida.</Copy>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      >
        {periods.map((item) => (
          <Button
            key={item.value}
            title={item.label}
            compact
            tone={period === item.value ? "primary" : "quiet"}
            onPress={() => setPeriod(item.value)}
          />
        ))}
      </ScrollView>
      <View style={s.row}>
        <Button
          title="Actualizar mapa"
          icon="refresh-cw"
          compact
          tone="quiet"
          disabled={resource.loading}
          onPress={reload}
        />
      </View>
      <ResourceState
        loading={resource.loading}
        error={resource.error}
        retry={reload}
      />
      {resource.data && (
        <>
          <Copy muted>
            {resource.data.analytics.start} – {resource.data.analytics.end}
          </Copy>
          <PeopleNetwork
            key={period}
            data={resource.data.analytics}
            period={period}
            standalone
            open={(date) =>
              router.dismissTo({ pathname: "/", params: { date } })
            }
            openPerson={(name) =>
              router.dismissTo({ pathname: "/people", params: { name } })
            }
          />
        </>
      )}
    </Screen>
  );
}
