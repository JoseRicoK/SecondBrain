import type { SupabaseClient } from "@supabase/supabase-js";
type AppleCredential = {
  identityToken: string | null;
  state: string | null;
  fullName?: { givenName?: string | null; familyName?: string | null } | null;
};
export function createAppleSignIn(deps: {
  auth: Pick<SupabaseClient["auth"], "signInWithIdToken" | "updateUser">;
  nonce: () => string;
  hash: (value: string) => Promise<string>;
  authorize: (options: {
    nonce: string;
    state: string;
  }) => Promise<AppleCredential>;
}) {
  let running: Promise<void> | null = null;
  async function start() {
    const nonce = deps.nonce();
    const state = deps.nonce();
    let credential: AppleCredential;
    try {
      credential = await deps.authorize({
        nonce: await deps.hash(nonce),
        state,
      });
    } catch (failure) {
      if ((failure as { code?: string }).code === "ERR_REQUEST_CANCELED")
        return;
      throw new Error(
        "No se pudo abrir el acceso con Apple. Comprueba tu cuenta de Apple y vuelve a intentarlo.",
      );
    }
    if (!credential.identityToken || credential.state !== state)
      throw new Error(
        "No se pudo verificar el acceso con Apple. Inténtalo de nuevo.",
      );
    const { data, error } = await deps.auth.signInWithIdToken({
      provider: "apple",
      token: credential.identityToken,
      nonce,
    });
    if (error || !data.session)
      throw new Error(
        "No se pudo completar el acceso con Apple. Comprueba la configuración del proveedor.",
      );
    const fullName = [
      credential.fullName?.givenName,
      credential.fullName?.familyName,
    ]
      .filter(Boolean)
      .join(" ");
    // Apple provides a name only at first consent. Failure to save optional display
    // metadata must not turn an already established session into a login failure.
    if (fullName)
      await deps.auth
        .updateUser({ data: { full_name: fullName } })
        .catch(() => {});
  }
  return () => {
    if (!running)
      running = start().finally(() => {
        running = null;
      });
    return running;
  };
}
