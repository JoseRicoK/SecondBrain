type ApiOriginOptions = {
  development: boolean;
  webOrigin?: string;
  metroHost?: string;
  configured?: string;
};
export function resolveApiOrigin({
  development,
  webOrigin,
  metroHost,
  configured,
}: ApiOriginOptions) {
  if (development && webOrigin) return webOrigin;
  // Both browser and native development use their own Metro API proxy. The
  // backend may listen on the Mac's localhost; that address is not the phone.
  if (development && metroHost) {
    const metro = new URL(
      metroHost.includes("://") ? metroHost : `http://${metroHost}`,
    );
    if (metro.protocol === "http:" || metro.protocol === "https:")
      return metro.origin;
  }
  return configured || "https://app.lumadiary.com";
}
