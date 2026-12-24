type Session = { access_token: string; user: { id: string } };
type Auth = {
  getSession: () => Promise<{
    data: { session: Session | null };
    error: unknown;
  }>;
  refreshSession: () => Promise<{
    data: { session: Session | null };
    error: unknown;
  }>;
};
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export type ApiTransport = (
  url: string,
  init?: RequestInit,
) => Promise<Response>;
export function createApiClient(
  origin: string,
  auth: Auth,
  transport: ApiTransport = fetch,
) {
  const base = new URL(origin);
  if (base.protocol !== "https:" && !(__DEV__ && base.protocol === "http:"))
    throw new Error("La conexión debe ser segura.");
  return async function request<T>(
    path: string,
    owner: string,
    init: RequestInit = {},
  ): Promise<T> {
    if (
      !path.startsWith("/api/") ||
      path.includes("://") ||
      path.includes("\\")
    )
      throw new Error("Ruta no válida.");
    const target = new URL(path, base);
    if (target.origin !== base.origin || !target.pathname.startsWith("/api/"))
      throw new Error("Origen no válido.");
    const { data, error } = await auth.getSession();
    if (error || !data.session || data.session.user.id !== owner)
      throw new ApiError(
        "Tu sesión ha cambiado. Vuelve a iniciar sesión.",
        401,
      );
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${data.session.access_token}`);
    let response = await transport(target.toString(), { ...init, headers });
    if (response.status === 401 && !init.signal?.aborted) {
      const refreshed = await auth.refreshSession();
      if (!refreshed.error && refreshed.data.session?.user.id === owner) {
        headers.set(
          "Authorization",
          `Bearer ${refreshed.data.session.access_token}`,
        );
        response = await transport(target.toString(), { ...init, headers });
      }
    }
    const current = await auth.getSession();
    if (current.data.session?.user.id !== owner)
      throw new ApiError("Tu sesión ha cambiado.", 401);
    const body = await response.json().catch(() => null);
    if (!response.ok)
      throw new ApiError(
        body?.error || "No se pudo completar la solicitud. Inténtalo de nuevo.",
        response.status,
      );
    return body as T;
  };
}
