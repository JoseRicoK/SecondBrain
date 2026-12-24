import type { SupabaseClient } from "@supabase/supabase-js";

export const nativeAuthRedirect = "lumadiary://auth/callback";
const failureMessage =
  "No se pudo iniciar sesión con Google. Inténtalo de nuevo.";
type Auth = Pick<
  SupabaseClient["auth"],
  "signInWithOAuth" | "exchangeCodeForSession"
>;
type BrowserResult = { type: string; url?: string };

export function callbackCode(url: string, redirectTo: string): string {
  const target = new URL(url);
  const expected = new URL(redirectTo);
  if (
    target.protocol !== expected.protocol ||
    target.host !== expected.host ||
    target.pathname !== expected.pathname ||
    target.username ||
    target.password
  )
    throw new Error(failureMessage);
  if (
    target.searchParams.has("error") ||
    target.searchParams.has("error_description") ||
    target.hash
  )
    throw new Error(
      "No se completó el acceso con Google. Puedes volver a intentarlo.",
    );
  const codes = target.searchParams.getAll("code");
  if (codes.length !== 1 || !codes[0]?.trim()) throw new Error(failureMessage);
  return codes[0];
}

export function createGoogleAuth(
  auth: Auth,
  openBrowser: (url: string, redirect: string) => Promise<BrowserResult>,
) {
  let running: Promise<void> | null = null;
  let completedCode: string | null = null;
  let exchanging: Promise<void> | null = null;
  async function complete(url: string, redirectTo: string) {
    const code = callbackCode(url, redirectTo);
    if (code === completedCode && exchanging) return exchanging;
    completedCode = code;
    exchanging = (async () => {
      const { data, error } = await auth.exchangeCodeForSession(code);
      if (error || !data.session) throw new Error(failureMessage);
    })();
    try {
      await exchanging;
    } catch (error) {
      completedCode = null;
      exchanging = null;
      throw error;
    }
  }
  async function start(redirectTo: string) {
    const { data, error } = await auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error || !data.url) throw new Error(failureMessage);
    const result = await openBrowser(data.url, redirectTo);
    if (result.type === "cancel" || result.type === "dismiss") return;
    if (result.type !== "success" || !result.url)
      throw new Error(failureMessage);
    await complete(result.url, redirectTo);
  }
  return {
    complete,
    signIn(redirectTo: string) {
      if (!running)
        running = start(redirectTo).finally(() => {
          running = null;
        });
      return running;
    },
  };
}
