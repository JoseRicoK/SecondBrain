import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const destination = `${root}secondbrain-mobile/.env.local`;
if (existsSync(destination)) {
  console.log("La configuración móvil local ya existe; se conserva.");
  process.exit(0);
}
const source = `${root}secondbrain/.env.local`;
if (!existsSync(source))
  throw new Error(
    "Configura secondbrain-mobile/.env.local siguiendo su .env.example.",
  );
const variables = Object.fromEntries(
  readFileSync(source, "utf8")
    .split(/\r?\n/)
    .flatMap((line) => {
      const match = line.match(/^([A-Z_]+)\s*=\s*(.*)$/);
      if (!match) return [];
      return [[match[1], match[2].trim().replace(/^(['"])(.*)\1$/, "$2")]];
    }),
);
const url = variables.NEXT_PUBLIC_SUPABASE_URL;
const key = variables.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key)
  throw new Error(
    "Falta la configuración pública de Supabase en el proyecto web.",
  );
if (!key.startsWith("sb_publishable_")) {
  const claims = JSON.parse(
    Buffer.from(key.split(".")[1] || "", "base64url").toString(),
  );
  if (claims.role !== "anon")
    throw new Error("Solo se permite copiar una clave pública de Supabase.");
}
// Deliberately whitelist two public values. Never copy .env files or server keys.
writeFileSync(
  destination,
  `EXPO_PUBLIC_SUPABASE_URL=${url}\nEXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${key}\nEXPO_PUBLIC_API_URL=https://app.lumadiary.com\nEXPO_PUBLIC_DEMO_MODE=false\n`,
  { mode: 0o600, flag: "wx" },
);
console.log(
  "Configuración móvil local creada con los dos valores públicos de Supabase. No se han copiado secretos del servidor.",
);
