import { useTheme } from "./../../components/theme";
import { Tabs, router } from "expo-router";
import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "../../components/ui";
import { useNavigationGuard } from "../../providers/NavigationProvider";
import { localDate } from "../../lib/dates";

export const unstable_settings = { anchor: "index" };

export default function TabLayout() {
  const { colors, color: themedColor } = useTheme();
  const insets = useSafeAreaInsets();
  const { blocked } = useNavigationGuard();
  const lowerBy = Platform.OS === "ios" && insets.bottom >= 24 ? 6 : 0;
  return (
    <Tabs
      screenListeners={{
        tabPress: (event) => {
          if (blocked) event.preventDefault();
        },
      }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.purple,
        tabBarInactiveTintColor: colors.muted,
        tabBarHideOnKeyboard: true,
        tabBarLabelPosition: "below-icon",
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600", marginTop: 4 },
        tabBarStyle: {
          height: 72 + insets.bottom,
          paddingTop: 9 + lowerBy,
          paddingBottom: Math.max(insets.bottom - lowerBy, 8),
          borderTopColor: themedColor("#ede9f4"),
          backgroundColor: themedColor("#fff"),
        },
        sceneStyle: { backgroundColor: colors.lavender },
      }}
    >
      <Tabs.Screen
        name="explore"
        options={{
          title: "Explorar",
          tabBarAccessibilityLabel: "Explorar",
          tabBarIcon: ({ color }) => (
            <Icon
              name="compass"
              color={typeof color === "string" ? color : colors.muted}
              size={23}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="people"
        options={{
          title: "Personas",
          tabBarAccessibilityLabel: "Personas",
          tabBarIcon: ({ color }) => (
            <Icon
              name="users"
              color={typeof color === "string" ? color : colors.muted}
              size={23}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="index"
        listeners={{
          tabPress: (event) => {
            event.preventDefault();
            if (!blocked)
              router.navigate({
                pathname: "/",
                params: { date: localDate(), compose: String(Date.now()) },
              });
          },
        }}
        options={{
          title: "Hoy",
          tabBarAccessibilityLabel: "Escribir la nota de hoy",
          tabBarIcon: () => (
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 19,
                backgroundColor: colors.primary,
                alignItems: "center",
                justifyContent: "center",
                marginTop: -19,
                boxShadow: "0px 4px 12px #7c3aed33",
                opacity: blocked ? 0.5 : 1,
              }}
            >
              <Icon name="plus" color="#fff" size={29} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: "Calendario",
          tabBarAccessibilityLabel: "Calendario",
          tabBarIcon: ({ color }) => (
            <Icon
              name="calendar"
              color={typeof color === "string" ? color : colors.muted}
              size={23}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Ajustes",
          tabBarAccessibilityLabel: "Ajustes",
          tabBarIcon: ({ color }) => (
            <Icon
              name="settings"
              color={typeof color === "string" ? color : colors.muted}
              size={23}
            />
          ),
        }}
      />
    </Tabs>
  );
}
