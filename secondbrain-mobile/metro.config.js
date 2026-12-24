const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
// Expo inlines the public manifest into web modules. Keep concurrent real-auth
// and synthetic-test servers from reusing each other's transformed manifest.
config.cacheVersion = `${config.cacheVersion || ""}:lumadiary:${process.env.EXPO_PUBLIC_DEMO_MODE === "true" ? "fixtures" : "live"}:${process.env.EXPO_PUBLIC_API_URL || "production"}`;
// Browser and native development use this Metro API proxy. Production apps
// call the configured HTTPS backend directly; production CORS stays unchanged.
const enhance = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) => {
  const nextMiddleware = enhance ? enhance(middleware, server) : middleware;
  const backend =
    process.env.EXPO_PUBLIC_API_URL || "https://app.lumadiary.com";
  return (request, response, next) => {
    if (!request.url?.startsWith("/api/"))
      return nextMiddleware(request, response, next);
    const target = new URL(request.url, backend);
    if (!["http:", "https:"].includes(target.protocol)) {
      response.writeHead(502).end();
      return;
    }
    const transport =
      target.protocol === "https:"
        ? require("node:https")
        : require("node:http");
    const upstream = transport.request(
      target,
      {
        method: request.method,
        headers: { ...request.headers, host: target.host },
      },
      (incoming) => {
        response.writeHead(incoming.statusCode || 502, incoming.headers);
        incoming.pipe(response);
      },
    );
    upstream.on("error", () => {
      if (!response.headersSent)
        response.writeHead(502, { "content-type": "application/json" });
      response.end(
        JSON.stringify({ error: "No se pudo conectar con LumaDiary." }),
      );
    });
    request.on("aborted", () => upstream.destroy());
    request.pipe(upstream);
  };
};
module.exports = config;
