import type { ConfigContext, ExpoConfig } from "expo/config";
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "LumaDiary",
  slug: "lumadiary-mobile",
  extra: {
    ...config.extra,
    demoMode: process.env.EXPO_PUBLIC_DEMO_MODE === "true",
  },
});
