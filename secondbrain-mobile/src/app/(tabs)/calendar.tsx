import { useTheme } from "./../../components/theme";
import { CollapsingScreen } from "../../components/CollapsingScreen";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { useSession } from "../../providers/SessionProvider";
import { useResource } from "../../hooks/useResource";
import { readMonth } from "../../lib/data";
import { localDate, monthDays, prettyDate } from "../../lib/dates";
import { Button, Card, Copy, Icon, ResourceState } from "../../components/ui";
export default function Calendar() {
  const { colors, s, color: themedColor } = useTheme();
  const { user } = useSession();
  const [month, setMonth] = useState(localDate().slice(0, 7));
  const dates = useResource(month, (signal) =>
    readMonth(month, user!.id, signal),
  );
  const shift = (delta: number) => {
    const d = new Date(`${month}-01T12:00:00`);
    d.setMonth(d.getMonth() + delta);
    setMonth(localDate(d).slice(0, 7));
  };
  const open = (date: string) =>
    router.navigate({ pathname: "/", params: { date, compose: "" } });
  return (
    <CollapsingScreen title="Calendario" padded>
      <Copy muted>Vuelve a cualquier día de tu historia.</Copy>
      <Card style={{ gap: 22 }}>
        <View
          style={[
            s.row,
            { justifyContent: "space-between", flexWrap: "nowrap" },
          ]}
        >
          <Button
            title="Mes anterior"
            icon="chevron-left"
            iconOnly
            tone="quiet"
            onPress={() => shift(-1)}
          />
          <Text
            style={{
              flex: 1,
              textAlign: "center",
              fontSize: 18,
              fontWeight: "700",
              color: colors.ink,
              textTransform: "capitalize",
            }}
          >
            {new Intl.DateTimeFormat("es", {
              month: "long",
              year: "numeric",
            }).format(new Date(`${month}-01T12:00:00`))}
          </Text>
          <Button
            title="Mes siguiente"
            icon="chevron-right"
            iconOnly
            tone="quiet"
            onPress={() => shift(1)}
          />
        </View>
        <View style={{ flexDirection: "row" }}>
          {["L", "M", "X", "J", "V", "S", "D"].map((label) => (
            <Text
              key={label}
              style={{
                width: "14.285%",
                textAlign: "center",
                color: colors.muted,
                fontSize: 12,
                fontWeight: "600",
              }}
            >
              {label}
            </Text>
          ))}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {monthDays(month).map((date, i) => (
            <View
              key={date || `blank-${i}`}
              style={{ width: "14.285%", paddingVertical: 4 }}
            >
              {date && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Abrir diario del ${date}${dates.data?.includes(date) ? ", con entrada guardada" : ""}`}
                  onPress={() => open(date)}
                  style={({ pressed }) => ({
                    minHeight: 46,
                    borderRadius: 16,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor:
                      date === localDate()
                        ? colors.primary
                        : pressed
                          ? themedColor("#ede9fe")
                          : "transparent",
                    gap: 4,
                  })}
                >
                  <Text
                    style={{
                      color: date === localDate() ? "#fff" : colors.ink,
                      fontSize: 17,
                      fontWeight: date === localDate() ? "700" : "500",
                    }}
                  >
                    {Number(date.slice(-2))}
                  </Text>
                  <View
                    style={{
                      width: 4,
                      height: 4,
                      borderRadius: 2,
                      backgroundColor: dates.data?.includes(date)
                        ? date === localDate()
                          ? "#fff"
                          : colors.purple
                        : "transparent",
                    }}
                  />
                </Pressable>
              )}
            </View>
          ))}
        </View>
        <Copy muted>Los puntos indican días con una entrada.</Copy>
        <ResourceState
          loading={dates.loading}
          error={dates.error}
          retry={dates.reload}
        />
      </Card>
      <Text style={s.label}>RECUERDOS DEL MES</Text>
      {dates.data?.length === 0 && (
        <Copy muted>
          Aún no hay entradas este mes. El botón + abre tu nota de hoy.
        </Copy>
      )}
      {dates.data
        ?.slice()
        .sort()
        .reverse()
        .map((date) => (
          <Pressable
            key={date}
            accessibilityRole="button"
            accessibilityLabel={`Leer entrada del ${date}`}
            onPress={() => open(date)}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              padding: 18,
              borderRadius: 18,
              backgroundColor: pressed
                ? themedColor("#ede9fe")
                : themedColor("#fff"),
            })}
          >
            <Icon name="book-open" color={colors.purple} />
            <Text
              style={{
                flex: 1,
                color: colors.ink,
                fontSize: 16,
                fontWeight: "600",
              }}
            >
              {prettyDate(date)}
            </Text>
            <Icon name="chevron-right" />
          </Pressable>
        ))}
    </CollapsingScreen>
  );
}
