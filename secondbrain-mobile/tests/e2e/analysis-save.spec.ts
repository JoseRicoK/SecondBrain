import { expect, test } from "@playwright/test";
test.use({ baseURL: "http://localhost:8082" });
for (const outcome of ["partial", "failed"] as const) {
  test(`saving preserves the server ${outcome} analysis detail while success notices expire`, async ({
    page,
  }) => {
    const owner = "33333333-3333-4333-8333-333333333333";
    const user = {
      id: owner,
      email: "analysis-owner@example.invalid",
      aud: "authenticated",
      role: "authenticated",
      app_metadata: { provider: "email" },
      user_metadata: {},
      created_at: "2026-01-01T00:00:00Z",
    };
    const token = [
      Buffer.from('{"alg":"HS256"}').toString("base64url"),
      Buffer.from(
        JSON.stringify({
          sub: owner,
          exp: Math.floor(Date.now() / 1000) + 3600,
        }),
      ).toString("base64url"),
      "fixture",
    ].join(".");
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
    };
    let saved = false;
    let entry = {
      id: "44444444-4444-4444-8444-444444444444",
      user_id: owner,
      date: "2026-10-20",
      content: "Una entrada ficticia.",
      mentioned_people: [],
      created_at: "2026-10-20T09:00:00Z",
      updated_at: "2026-10-20T09:00:00Z",
    };
    const detail =
      outcome === "partial"
        ? "Emociones analizadas. Teresa queda pendiente de identificar."
        : "El análisis admite hasta 50.000 caracteres. Tu entrada se ha guardado.";
    const analysis = () =>
      !saved
        ? { status: "done" }
        : outcome === "partial"
          ? { status: "done", warning: detail }
          : { status: "failed", error: detail };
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
    await page.route("**/rest/v1/diary_entries*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers,
        body: JSON.stringify(entry),
      }),
    );
    await page.route("**/api/diary", (route) => {
      expect(route.request().headers().authorization).toBe(`Bearer ${token}`);
      const body = route.request().postDataJSON();
      expect(body.user_id).toBe(owner);
      expect(body.base_content).toBe(entry.content);
      entry = { ...entry, content: body.content };
      saved = true;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ entry, analysis: analysis() }),
      });
    });
    await page.route("**/api/diary-analysis?*", (route) => {
      expect(route.request().headers().authorization).toBe(`Bearer ${token}`);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          analysis: analysis(),
          entry: saved ? entry : null,
        }),
      });
    });
    await page.goto("/");
    await page
      .getByRole("textbox", { name: "Correo electrónico", exact: true })
      .fill(user.email);
    await page
      .getByLabel("Contraseña", { exact: true })
      .fill("fixture-password");
    await page
      .getByRole("button", { name: "Entrar a mi diario", exact: true })
      .click();
    await page.getByRole("button", { name: "Editar", exact: true }).click();
    await page
      .getByRole("textbox", { name: "Contenido de tu diario", exact: true })
      .fill("Mi entrada guardada con análisis.");
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(
      page.getByText("Entrada guardada.", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText(detail, { exact: true })).toBeVisible();
    await expect(
      page.getByText("Entrada guardada.", { exact: true }),
    ).toHaveCount(0, { timeout: 6500 });
    await expect(page.getByText(detail, { exact: true })).toBeVisible();
    await expect(
      page.getByText("Mi entrada guardada con análisis.", { exact: true }),
    ).toBeVisible();
  });
}
