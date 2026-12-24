import "react-native-url-polyfill/auto";
import { createClient, processLock } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { createSecureStorage } from "./secure-storage";
import { resolveApiOrigin } from "./api-origin";

export const demoMode =
  __DEV__ &&
  Platform.OS === "web" &&
  Constants.expoConfig?.extra?.demoMode === true;
export const apiOrigin = resolveApiOrigin({
  development: __DEV__,
  webOrigin:
    Platform.OS === "web" && typeof window !== "undefined"
      ? window.location.origin
      : undefined,
  metroHost: Constants.expoConfig?.hostUri,
  configured: process.env.EXPO_PUBLIC_API_URL,
});
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
// Web preview sessions are memory-only. Native sessions use Keychain/Keystore.
export const supabase =
  url && key
    ? createClient(url, key, {
        auth: {
          storage:
            Platform.OS === "web"
              ? undefined
              : createSecureStorage(SecureStore, Crypto.randomUUID),
          persistSession: Platform.OS !== "web",
          autoRefreshToken: true,
          detectSessionInUrl: false,
          lock: processLock,
          flowType: "pkce",
        },
      })
    : null;
