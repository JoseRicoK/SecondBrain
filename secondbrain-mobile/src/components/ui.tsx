import { useTheme } from "./theme";
import type { ComponentProps, ReactNode } from "react";
import { useNavigationLock } from "../providers/NavigationProvider";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Feather from "@expo/vector-icons/Feather";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { demoMode } from "../lib/supabase";

export type IconName = ComponentProps<typeof Feather>["name"];
export function Icon({
  name,
  color,
  size = 20,
}: {
  name: IconName;
  color?: ComponentProps<typeof Feather>["color"];
  size?: number;
}) {
  const { colors } = useTheme();
  return <Feather name={name} size={size} color={color || colors.muted} />;
}
export function Button({
  title,
  icon,
  onPress,
  disabled,
  tone = "primary",
  compact = false,
  iconOnly = false,
}: {
  title: string;
  icon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  tone?: "primary" | "quiet" | "danger" | "green";
  compact?: boolean;
  iconOnly?: boolean;
}) {
  const { colors, s, color: themedColor, dark } = useTheme();
  const filled = tone !== "quiet";
  const labelColor = filled
    ? dark && tone === "green"
      ? "#10121b"
      : "#fff"
    : colors.ink;
  const backgroundColor = {
    primary: colors.primary,
    quiet: themedColor("#f1f5f9"),
    danger: "#e11d48",
    green: colors.green,
  }[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        s.button,
        { backgroundColor, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 },
        compact && { paddingHorizontal: 12 },
        iconOnly && { minWidth: 46, paddingHorizontal: 10 },
      ]}
    >
      {icon && <Icon name={icon} color={labelColor} size={18} />}
      {!iconOnly && (
        <Text style={[s.buttonLabel, { color: labelColor }]}>{title}</Text>
      )}
    </Pressable>
  );
}
export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: ComponentProps<typeof View>["style"];
}) {
  const { s } = useTheme();
  return <View style={[s.card, style]}>{children}</View>;
}
export function Title({ children }: { children: ReactNode }) {
  const { s } = useTheme();
  return (
    <Text accessibilityRole="header" style={s.title}>
      {children}
    </Text>
  );
}
export function Copy({
  children,
  muted = false,
}: {
  children: ReactNode;
  muted?: boolean;
}) {
  const { colors, s } = useTheme();
  return (
    <Text style={[s.copy, muted && { color: colors.muted }]}>{children}</Text>
  );
}
export function Notice({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  const { colors, s, color: themedColor } = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole={error ? "alert" : undefined}
      style={[
        s.notice,
        error && {
          backgroundColor: themedColor("#fff1f2"),
          borderColor: themedColor("#fecdd3"),
        },
      ]}
    >
      <Text
        style={{
          color: error ? colors.danger : themedColor("#6d28d9"),
          fontSize: 14,
          lineHeight: 21,
        }}
      >
        {children}
      </Text>
    </View>
  );
}
export function Input(props: ComponentProps<typeof TextInput>) {
  const { s } = useTheme();
  return (
    <TextInput
      placeholderTextColor="#94a3b8"
      {...props}
      style={[
        s.input,
        props.multiline && { minHeight: 120, textAlignVertical: "top" },
        props.style,
      ]}
    />
  );
}
export function Loading() {
  const { colors, s } = useTheme();
  return (
    <View style={{ padding: 36, alignItems: "center" }}>
      <ActivityIndicator accessibilityLabel="Cargando" color={colors.purple} />
      <Text style={[s.copy, { marginTop: 12, color: colors.muted }]}>
        Cargando…
      </Text>
    </View>
  );
}
export function ResourceState({
  loading,
  error,
  retry,
}: {
  loading: boolean;
  error: string | null;
  retry: () => void;
}) {
  const { s } = useTheme();
  return loading ? (
    <Loading />
  ) : error ? (
    <View style={s.gap}>
      <Notice error>{error}</Notice>
      <Button
        title="Reintentar"
        icon="refresh-cw"
        tone="quiet"
        onPress={retry}
      />
    </View>
  ) : null;
}
export function Screen({
  title,
  children,
  scroll = true,
  back = false,
  navigationDisabled = false,
}: {
  title?: string;
  children: ReactNode;
  scroll?: boolean;
  back?: boolean;
  navigationDisabled?: boolean;
}) {
  const { colors, s, color: themedColor } = useTheme();
  useNavigationLock(navigationDisabled);
  const content = <View style={s.content}>{children}</View>;
  return (
    <LinearGradient
      colors={[
        themedColor("#eef2ff"),
        themedColor("#ffffff"),
        themedColor("#faf5ff"),
      ]}
      style={s.flex}
    >
      <SafeAreaView
        style={s.flex}
        edges={
          back ? ["top", "left", "right", "bottom"] : ["top", "left", "right"]
        }
      >
        <View style={s.header}>
          {back && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Volver"
              disabled={navigationDisabled}
              onPress={() =>
                router.canGoBack() ? router.back() : router.replace("/explore")
              }
              style={s.iconButton}
            >
              <Icon name="chevron-left" color={colors.purple} size={27} />
            </Pressable>
          )}
          <View style={{ flex: 1, gap: 5 }}>
            <Text
              style={{
                color: colors.purple,
                fontSize: 13,
                fontWeight: "700",
                letterSpacing: 0.6,
              }}
            >
              LumaDiary
            </Text>
            <Text accessibilityRole="header" style={s.brand}>
              {title || "Mi diario"}
            </Text>
          </View>
        </View>
        {demoMode && <Text style={s.demo}>DEMOSTRACIÓN · DATOS FICTICIOS</Text>}
        <KeyboardAvoidingView
          style={s.flex}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          {scroll ? (
            <ScrollView
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={
                Platform.OS === "ios" ? "interactive" : "on-drag"
              }
              contentContainerStyle={{ flexGrow: 1 }}
              automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
            >
              {content}
            </ScrollView>
          ) : (
            content
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}
