import { useTheme } from "./../components/theme";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SessionProvider, useSession } from "../providers/SessionProvider";
import { AuthScreen } from "../components/AuthScreen";
import {
  NavigationProvider,
  useNavigationGuard,
} from "../providers/NavigationProvider";
import { DiaryDraftProvider } from "../providers/DiaryDraftProvider";
import { Loading } from "../components/ui";
function Navigation() {
  const { color: themedColor } = useTheme();
  const { user, loading } = useSession();
  const { blocked } = useNavigationGuard();
  if (loading) return <Loading />;
  if (!user) return <AuthScreen />;
  return (
    <DiaryDraftProvider key={user.id}>
      <Stack
        key={user.id}
        screenOptions={{
          headerShown: false,
          gestureEnabled: !blocked,
          contentStyle: { backgroundColor: themedColor("#f5f3ff") },
        }}
      >
        <Stack.Screen name="(tabs)" />
      </Stack>
    </DiaryDraftProvider>
  );
}
export default function Layout() {
  const { dark } = useTheme();
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style={dark ? "light" : "dark"} />
        <NavigationProvider>
          <Navigation />
        </NavigationProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
