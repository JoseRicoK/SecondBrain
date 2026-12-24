import { expect, test } from "@playwright/test";
test.use({ baseURL: "http://localhost:8082" });
test("visible voice recording retains failed audio and inserts the retried transcription into an unsaved diary", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Fake microphone is provided by Chromium for this transport test.",
  );
  await context.grantPermissions(["microphone"], {
    origin: "http://localhost:8082",
  });
  const owner = "33333333-3333-4333-8333-333333333333";
  const user = {
    id: owner,
    email: "voice-owner@example.invalid",
    aud: "authenticated",
    role: "authenticated",
    app_metadata: { provider: "email" },
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  };
  const token = [
    Buffer.from('{"alg":"HS256"}').toString("base64url"),
    Buffer.from(
      JSON.stringify({ sub: owner, exp: Math.floor(Date.now() / 1000) + 3600 }),
    ).toString("base64url"),
    "fixture",
  ].join(".");
  const headers = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
  };
  await page.route("**/auth/v1/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers,
      body: JSON.stringify({
        access_token: token,
        refresh_token: "fixture",
        expires_in: 3600,
        token_type: "bearer",
        user,
      }),
    }),
  );
  await page.route("**/rest/v1/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers,
      body: "[]",
    }),
  );
  let attempts = 0;
  let saved = 0;
  await page.route("**/api/diary", (route) => {
    saved++;
    return route.fulfill({ status: 500, body: "Unexpected save" });
  });
  await page.route("**/api/transcribe", (route) => {
    attempts++;
    expect(route.request().headers()["authorization"]).toBe(`Bearer ${token}`);
    expect(route.request().headers()["content-type"]).toContain(
      "multipart/form-data",
    );
    expect(route.request().postDataBuffer()!.length).toBeGreaterThan(1000);
    return route.fulfill({
      status: attempts === 1 ? 500 : 200,
      contentType: "application/json",
      headers,
      body: JSON.stringify(
        attempts === 1
          ? { error: "Transcripción no disponible temporalmente" }
          : { text: "Texto dictado de prueba" },
      ),
    });
  });
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Correo electrónico", exact: true })
    .fill(user.email);
  await page.getByLabel("Contraseña", { exact: true }).fill("fixture-password");
  await page
    .getByRole("button", { name: "Entrar a mi diario", exact: true })
    .click();
  const record = page.getByRole("button", {
    name: "Grabar mi día",
    exact: true,
  });
  await expect(record).toBeInViewport();
  await record.click();
  await expect(
    page.getByRole("button", { name: "Detener grabación", exact: true }),
  ).toBeEnabled();
  await expect(page.getByText(/0:0[2-9].*10:00/)).toBeVisible({
    timeout: 10000,
  });
  await page
    .getByRole("button", { name: "Detener grabación", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Escuchar audio", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Descartar audio", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Transcribir audio", exact: true }),
  ).toHaveCount(0);
  // Stopping sends immediately. Failure keeps the exact recording for one retry.
  await expect(
    page.getByText("Transcripción no disponible temporalmente", {
      exact: true,
    }),
  ).toBeVisible();
  expect(attempts).toBe(1);
  await page
    .getByRole("button", { name: "Reintentar transcripción", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Contenido de tu diario", exact: true }),
  ).toHaveValue("Texto dictado de prueba");
  expect(attempts).toBe(2);
  expect(saved).toBe(0);
  await expect(
    page.getByText("Borrador sin guardar", { exact: true }),
  ).toBeVisible();
});
