import { useTheme } from "./../../components/theme";
import { CollapsingScreen } from "../../components/CollapsingScreen";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSession } from "../../providers/SessionProvider";
import { useResource } from "../../hooks/useResource";
import { readPeople } from "../../lib/data";
import { prettyDate } from "../../lib/dates";
import {
  Button,
  Card,
  Copy,
  Icon,
  Input,
  ResourceState,
  Title,
} from "../../components/ui";
const categories: Record<string, string> = {
  rol: "Rol",
  relacion: "Relación",
  cumpleaños: "Cumpleaños",
  direccion: "Dirección",
  detalles: "Recuerdos",
};
export default function People() {
  const { name } = useLocalSearchParams<{ name?: string }>();
  return <PeopleCatalogue key={name || "all"} name={name} />;
}
function PeopleCatalogue({ name }: { name?: string }) {
  const { colors, s, color: themedColor } = useTheme();
  const { user } = useSession();
  const [search, setSearch] = useState(name || "");
  const [expanded, setExpanded] = useState<string | null | undefined>(
    undefined,
  );
  const people = useResource("people", (signal) =>
    readPeople(user!.id, signal),
  );
  const filtered = people.data?.filter((person) =>
    person.name
      .toLocaleLowerCase("es")
      .includes(search.trim().toLocaleLowerCase("es")),
  );
  return (
    <CollapsingScreen title="Personas" padded>
      <View style={s.row}>
        <Title>Las personas de tu vida</Title>
      </View>
      <Copy muted>
        Los recuerdos y detalles que has compartido en tu diario.
      </Copy>
      <Input
        accessibilityLabel="Buscar personas"
        placeholder="Buscar una persona…"
        value={search}
        onChangeText={setSearch}
      />
      <ResourceState
        loading={people.loading}
        error={people.error}
        retry={people.reload}
      />
      {filtered?.map((person) => {
        const open =
          expanded === person.id ||
          (expanded === undefined && filtered.length === 1 && !!name);
        return (
          <Card key={person.id}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                accessibilityLabel={`Ver recuerdos de ${person.name}`}
                onPress={() => setExpanded(open ? null : person.id)}
                style={[
                  s.row,
                  { minHeight: 48, flex: 1, flexWrap: "nowrap", gap: 8 },
                ]}
              >
                <View
                  style={{
                    width: 46,
                    height: 46,
                    backgroundColor: themedColor("#ede9fe"),
                    borderRadius: 15,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      color: colors.purple,
                      fontSize: 20,
                      fontWeight: "700",
                    }}
                  >
                    {person.name.slice(0, 1)}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={{
                      color: colors.ink,
                      fontSize: 19,
                      fontWeight: "700",
                    }}
                  >
                    {person.name}
                  </Text>
                  <Text
                    style={{ color: colors.muted, fontSize: 13, marginTop: 4 }}
                  >
                    {person.mention_count} días en tu diario
                  </Text>
                </View>
                <Icon name={open ? "chevron-up" : "chevron-down"} />
              </Pressable>
              <Button
                title={`Abrir chat con ${person.name}`}
                iconOnly
                compact
                icon="message-circle"
                tone="quiet"
                onPress={() =>
                  router.push({
                    pathname: "/chat",
                    params: { personId: person.id, personName: person.name },
                  })
                }
              />
            </View>
            {open &&
              Object.entries(person.details || {}).map(([category, value]) =>
                !Array.isArray(value) && Array.isArray(value?.entries) ? (
                  <View key={category} style={s.gap}>
                    <Text style={[s.label, { color: colors.purple }]}>
                      {categories[category] || category}
                    </Text>
                    {value.entries.map((fact, index) => (
                      <View
                        key={index}
                        style={{
                          borderLeftWidth: 2,
                          borderLeftColor: themedColor("#ddd6fe"),
                          paddingLeft: 12,
                          gap: 4,
                        }}
                      >
                        <Copy>{fact.value}</Copy>
                        <Text style={{ fontSize: 12, color: colors.muted }}>
                          {fact.date && /^\d{4}-\d{2}-\d{2}$/.test(fact.date)
                            ? prettyDate(fact.date)
                            : "Sin fecha registrada"}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null,
              )}
          </Card>
        );
      })}
      {filtered?.length === 0 && (
        <Card>
          <Copy muted>
            {search
              ? "No hay personas que coincidan con tu búsqueda."
              : "Las personas aparecerán aquí después de analizar tus entradas."}
          </Copy>
        </Card>
      )}
    </CollapsingScreen>
  );
}
