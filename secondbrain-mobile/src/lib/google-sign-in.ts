import { Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { supabase } from "./supabase";
import { createGoogleAuth, nativeAuthRedirect } from "./google-auth";

// In a browser popup, notify the opener; the opener owns the PKCE verifier.
if (Platform.OS === "web") WebBrowser.maybeCompleteAuthSession();
export const googleAuth = supabase
  ? createGoogleAuth(supabase.auth, (url, redirect) =>
      WebBrowser.openAuthSessionAsync(url, redirect),
    )
  : null;
export function googleRedirect() {
  return Platform.OS === "web" && typeof window !== "undefined"
    ? `${window.location.origin}/auth/callback`
    : nativeAuthRedirect;
}
export async function signInWithGoogle() {
  if (!googleAuth) throw new Error("No se pudo conectar con LumaDiary.");
  await googleAuth.signIn(googleRedirect());
}
