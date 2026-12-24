import { useTheme } from "./theme";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { supabase } from "../lib/supabase";
import { createAppleSignIn } from "../lib/apple-auth";
const nativeSignIn = supabase
  ? createAppleSignIn({
      auth: supabase.auth,
      nonce: Crypto.randomUUID,
      hash: (value) =>
        Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value),
      authorize: (options) =>
        AppleAuthentication.signInAsync({
          ...options,
          requestedScopes: [
            AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
            AppleAuthentication.AppleAuthenticationScope.EMAIL,
          ],
        }),
    })
  : null;
export function AppleSignInButton({
  disabled,
  run,
}: {
  disabled: boolean;
  run: (action: () => Promise<void>) => void;
}) {
  const { dark } = useTheme();
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    let active = true;
    if (Platform.OS === "ios")
      void AppleAuthentication.isAvailableAsync()
        .then((value) => {
          if (active) setAvailable(value);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const login = async () => {
    if (Platform.OS === "ios") {
      if (!nativeSignIn) throw new Error("No se pudo conectar con LumaDiary.");
      await nativeSignIn();
    }
  };
  if (Platform.OS === "ios")
    return available ? (
      <View
        pointerEvents={disabled ? "none" : "auto"}
        accessibilityState={{ disabled }}
        style={{ opacity: disabled ? 0.5 : 1 }}
      >
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={
            AppleAuthentication.AppleAuthenticationButtonType.CONTINUE
          }
          buttonStyle={
            dark
              ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
              : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
          }
          cornerRadius={12}
          style={{ width: "100%", height: 50 }}
          onPress={() => run(login)}
        />
      </View>
    ) : null;
  return null;
}
