import { useTheme } from "./../../components/theme";
import { CollapsingScreen } from "../../components/CollapsingScreen";
import { Pressable, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { Copy, Icon, type IconName } from "../../components/ui";
const destinations: {
  title: string;
  copy: string;
  icon: IconName;
  href: Href;
  color: string;
}[] = [
  {
    title: "Chat personal",
    copy: "Habla de lo que tienes en la cabeza.",
    icon: "message-circle",
    href: "/chat",
    color: "#ede9fe",
  },
  {
    title: "Estadísticas",
    copy: "Descubre cómo te has sentido con el tiempo.",
    icon: "bar-chart-2",
    href: "/statistics",
    color: "#e0f2fe",
  },
  {
    title: "Mapa de personas",
    copy: "Explora tus conexiones y los recuerdos que compartís.",
    icon: "share-2",
    href: "/network",
    color: "#e6f5f0",
  },
  {
    title: "Mis historias",
    copy: "Sigue los temas que forman parte de tu vida.",
    icon: "git-branch",
    href: "/stories",
    color: "#fce7f3",
  },
];
export default function Explore() {
  const { colors, color: themedColor } = useTheme();
  return (
    <CollapsingScreen title="Explorar" padded>
      <Copy muted>Un momento para entenderte mejor.</Copy>
      {destinations.map((item) => (
        <Pressable
          key={item.href.toString()}
          accessibilityRole="button"
          accessibilityLabel={item.title}
          onPress={() => router.push(item.href)}
          style={({ pressed }) => ({
            backgroundColor: themedColor("#fff"),
            borderRadius: 24,
            padding: 22,
            gap: 20,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <View
              style={{
                backgroundColor: item.color,
                width: 52,
                height: 52,
                borderRadius: 18,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name={item.icon} color={colors.purple} size={25} />
            </View>
            <Icon name="arrow-up-right" />
          </View>
          <View style={{ gap: 6 }}>
            <Text
              style={{ fontSize: 22, fontWeight: "700", color: colors.ink }}
            >
              {item.title}
            </Text>
            <Copy muted>{item.copy}</Copy>
          </View>
        </Pressable>
      ))}
    </CollapsingScreen>
  );
}
