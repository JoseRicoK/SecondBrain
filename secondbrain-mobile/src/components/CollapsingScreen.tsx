import { useTheme } from "./theme";
import { useState, type ReactNode } from "react";
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigationLock } from "../providers/NavigationProvider";
import { demoMode } from "../lib/supabase";

export function CollapsingScreen({
  children,
  navigationDisabled = false,
  title = "Mi diario",
  padded = false,
}: {
  children: ReactNode;
  navigationDisabled?: boolean;
  title?: string;
  padded?: boolean;
}) {
  const { colors, s, color: themedColor } = useTheme();
  useNavigationLock(navigationDisabled);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [offset] = useState(() => new Animated.Value(0));
  const compactOpacity = offset.interpolate({
    inputRange: [24, 64],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  const brandOpacity = offset.interpolate({
    inputRange: [0, 32],
    outputRange: [1, 0],
    extrapolate: "clamp",
  });
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: themedColor("#fff") }}
      edges={["top", "left", "right"]}
    >
      <View
        testID={
          title === "Mi diario"
            ? "diary-navigation-header"
            : "collapsing-navigation-header"
        }
        style={{
          height: 44,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: themedColor("#fff"),
        }}
      >
        <Animated.Text
          accessible={false}
          importantForAccessibility="no"
          style={{
            position: "absolute",
            left: 20,
            color: colors.purple,
            fontWeight: "700",
            fontSize: 13,
            letterSpacing: 0.5,
            opacity: brandOpacity,
          }}
        >
          LumaDiary
        </Animated.Text>
        <Animated.Text
          testID={
            title === "Mi diario"
              ? "diary-compact-title"
              : "collapsing-compact-title"
          }
          accessible={false}
          importantForAccessibility="no"
          style={{
            fontSize: 17,
            fontWeight: "700",
            color: colors.ink,
            opacity: compactOpacity,
            transform: [
              {
                translateY: offset.interpolate({
                  inputRange: [24, 64],
                  outputRange: [8, 0],
                  extrapolate: "clamp",
                }),
              },
            ],
          }}
        >
          {title}
        </Animated.Text>
        <Animated.View
          style={{
            position: "absolute",
            height: 1,
            bottom: 0,
            left: 0,
            right: 0,
            backgroundColor: themedColor("#eeeaf4"),
            opacity: compactOpacity,
          }}
        />
      </View>
      {demoMode && <Text style={s.demo}>DEMOSTRACIÓN · DATOS FICTICIOS</Text>}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Animated.ScrollView
          testID={title === "Mi diario" ? "diary-scroll" : "collapsing-scroll"}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === "ios" ? "interactive" : "on-drag"
          }
          onLayout={(event) =>
            setViewportHeight(event.nativeEvent.layout.height)
          }
          contentContainerStyle={{
            flexGrow: 1,
            minHeight: viewportHeight + 64,
            paddingBottom: 24,
          }}
          automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
          scrollEventThrottle={16}
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { y: offset } } }],
            { useNativeDriver: Platform.OS !== "web" },
          )}
        >
          <View
            style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 14 }}
          >
            <Text
              accessibilityRole="header"
              style={{
                fontSize: 34,
                fontWeight: "800",
                letterSpacing: -1,
                color: colors.ink,
              }}
            >
              {title}
            </Text>
          </View>
          <View
            style={[
              {
                width: "100%",
                maxWidth: 800,
                alignSelf: "center",
                flexGrow: 1,
              },
              padded && s.content,
            ]}
          >
            {children}
          </View>
        </Animated.ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
