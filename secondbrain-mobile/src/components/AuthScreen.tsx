import { useTheme } from "./theme";
import { useRef, useState } from "react";
import {
  Image,
  Pressable,
  Linking,
  ScrollView,
  Text,
  View,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Button, Card, Copy, Input, Notice, Title } from "./ui";
import { AppleSignInButton } from "./AppleSignInButton";
import { signInWithGoogle } from "../lib/google-sign-in";
import { supabase } from "../lib/supabase";
import { useSession } from "../providers/SessionProvider";
export function AuthScreen() {
  const { colors, s, color: themedColor } = useTheme();
  const { error: sessionError, retrySession } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const authLock = useRef(false);
  async function socialLogin(action: () => Promise<void>) {
    if (authLock.current) return;
    authLock.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "No se pudo iniciar sesión. Inténtalo de nuevo.",
      );
    } finally {
      authLock.current = false;
      setBusy(false);
    }
  }
  async function login() {
    if (authLock.current) return;
    authLock.current = true;
    setBusy(true);
    setError(null);
    try {
      if (!supabase) throw new Error("No se pudo conectar con LumaDiary.");
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error)
        throw new Error(
          error.code === "invalid_credentials"
            ? "El correo o la contraseña no son correctos."
            : error.code === "email_not_confirmed"
              ? "Confirma tu correo antes de entrar."
              : "No se pudo iniciar sesión. Comprueba tu conexión e inténtalo de nuevo.",
        );
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      authLock.current = false;
      setBusy(false);
    }
  }
  const open = (path: string) => {
    void Linking.openURL(`https://app.lumadiary.com${path}`).catch(() =>
      setError("No se pudo abrir el navegador."),
    );
  };
  return (
    <LinearGradient
      colors={[
        themedColor("#eef2ff"),
        themedColor("#fff"),
        themedColor("#faf5ff"),
      ]}
      style={s.flex}
    >
      <SafeAreaView style={s.flex}>
        <KeyboardAvoidingView
          style={s.flex}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              flexGrow: 1,
              justifyContent: "center",
              padding: 24,
            }}
          >
            <View
              style={{
                maxWidth: 440,
                width: "100%",
                alignSelf: "center",
                gap: 26,
              }}
            >
              <View style={{ alignItems: "center", gap: 12 }}>
                <Image
                  source={require("../../assets/logo.png")}
                  style={{ width: 76, height: 76 }}
                />
                <Text
                  style={{ fontSize: 32, fontWeight: "800", color: colors.ink }}
                >
                  LumaDiary
                </Text>
                <Copy muted>Tu diario personal con IA</Copy>
              </View>
              <Card>
                <Title>Bienvenido de nuevo</Title>
                <Copy muted>Tu historia continúa aquí.</Copy>
                {(error || sessionError) && (
                  <Notice error>{error || sessionError}</Notice>
                )}
                {sessionError && (
                  <Button
                    title="Reintentar conexión"
                    tone="quiet"
                    onPress={retrySession}
                    disabled={busy}
                  />
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Continuar con Google"
                  disabled={busy}
                  onPress={() => void socialLogin(signInWithGoogle)}
                  style={{
                    minHeight: 50,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: themedColor("#747775"),
                    backgroundColor: themedColor("#fff"),
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 12,
                    padding: 12,
                    opacity: busy ? 0.5 : 1,
                  }}
                >
                  <Image
                    testID="google-symbol"
                    source={require("../../assets/google-g.png")}
                    style={{ width: 20, height: 20 }}
                    resizeMode="contain"
                    accessible={false}
                  />
                  <Text
                    style={{
                      color: themedColor("#1f1f1f"),
                      fontSize: 16,
                      fontWeight: "600",
                    }}
                  >
                    Continuar con Google
                  </Text>
                </Pressable>
                <AppleSignInButton
                  disabled={busy}
                  run={(action) => void socialLogin(action)}
                />
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <View
                    style={{
                      height: 1,
                      backgroundColor: colors.border,
                      flex: 1,
                    }}
                  />
                  <Text style={s.label}>o con tu correo</Text>
                  <View
                    style={{
                      height: 1,
                      backgroundColor: colors.border,
                      flex: 1,
                    }}
                  />
                </View>
                <Text style={s.label}>Correo electrónico</Text>
                <Input
                  accessibilityLabel="Correo electrónico"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  textContentType="username"
                  autoComplete="email"
                  placeholder="tu@email.com"
                  editable={!busy}
                />
                <Text style={s.label}>Contraseña</Text>
                <Input
                  accessibilityLabel="Contraseña"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  textContentType="password"
                  autoComplete="current-password"
                  placeholder="Tu contraseña"
                  editable={!busy}
                  onSubmitEditing={() => void login()}
                />
                <Button
                  title={busy ? "Entrando…" : "Entrar a mi diario"}
                  icon="arrow-right"
                  onPress={() => void login()}
                  disabled={busy || !email.trim() || !password}
                />
                <Button
                  title="¿Has olvidado tu contraseña?"
                  tone="quiet"
                  onPress={() => open("/reset-password")}
                  disabled={busy}
                />
              </Card>
              <Button
                title="Crear una cuenta en la web"
                tone="quiet"
                onPress={() => open("/signup")}
                disabled={busy}
              />
              <Text
                style={{
                  textAlign: "center",
                  fontSize: 13,
                  color: colors.muted,
                  lineHeight: 20,
                }}
              >
                Accede con la misma cuenta que utilizas en la web.
              </Text>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}
