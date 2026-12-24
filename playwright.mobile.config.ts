import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./secondbrain-mobile/tests/e2e",
  outputDir: "./test-results/mobile",
  fullyParallel: true,
  workers: 2,
  reporter: "list",
  use: {
    baseURL: "http://localhost:8085",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    timezoneId: "Europe/Madrid",
    launchOptions: {
      args: [
        "--use-fake-ui-for-media-stream",
        "--use-fake-device-for-media-stream",
      ],
    },
  },
  projects: [
    {
      name: "iphone-preview",
      use: {
        ...devices["iPhone 13"],
        browserName: "chromium",
        channel: "chrome",
      },
    },
    {
      name: "android-preview",
      use: { ...devices["Pixel 7"], channel: "chrome" },
    },
    ...(process.env.MOBILE_WEBKIT === "1"
      ? [
          {
            name: "safari-preview",
            use: { ...devices["iPhone 13"], browserName: "webkit" as const },
          },
        ]
      : []),
  ],
  webServer: [
    {
      command: "npm run preview:test --workspace secondbrain-mobile",
      url: "http://localhost:8085",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: "npm run preview --workspace secondbrain-mobile",
      url: "http://localhost:8082",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
