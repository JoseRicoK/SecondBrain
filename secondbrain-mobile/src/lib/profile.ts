import type { SupabaseClient, User } from "@supabase/supabase-js";
export async function ensureMobileProfile(
  client: SupabaseClient,
  user: Pick<User, "id" | "email" | "user_metadata" | "app_metadata">,
  signal: AbortSignal,
) {
  const owns = async () => {
    if (signal.aborted) throw new Error("Sesión cancelada");
    const { data, error } = await client.auth.getSession();
    if (error || data.session?.user.id !== user.id)
      throw new Error("La sesión ha cambiado.");
  };
  await owns();
  const existing = await client
    .from("profiles")
    .select("uid")
    .eq("uid", user.id)
    .abortSignal(signal)
    .maybeSingle();
  if (existing.error)
    throw new Error(
      "No se pudo preparar tu cuenta. Comprueba tu conexión y reintenta.",
    );
  if (existing.data) return;
  await owns();
  const created = await client
    .from("profiles")
    .insert({
      uid: user.id,
      email: user.email || "",
      display_name: String(
        user.user_metadata.display_name ||
          user.user_metadata.full_name ||
          user.email?.split("@")[0] ||
          "",
      ),
      is_google_user:
        Array.isArray(user.app_metadata.providers) &&
        user.app_metadata.providers.includes("google"),
    })
    .abortSignal(signal);
  // A concurrent web/native first login may have created this same owner profile.
  if (created.error && created.error.code !== "23505")
    throw new Error(
      "No se pudo preparar tu cuenta. Comprueba tu conexión y reintenta.",
    );
  await owns();
}
