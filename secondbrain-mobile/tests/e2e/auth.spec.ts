import { expect, test } from "@playwright/test";

test.use({ baseURL: "http://localhost:8082" });

test("normal app requires real sign-in and reports rejected credentials", async ({
  page,
}) => {
  const attempts: { email: string; password: string }[] = [];
  await page.route("**/auth/v1/**", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "*",
        },
      });
    attempts.push(route.request().postDataJSON());
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({
        error_code: "invalid_credentials",
        msg: "Invalid login credentials",
      }),
    });
  });
  await page.goto("/");
  await expect(page.getByText("Bienvenido de nuevo")).toBeVisible();
  await expect(page.getByTestId("google-symbol")).toBeVisible();
  await expect(page.getByText(/DATOS FICTICIOS/)).toHaveCount(0);
  await expect(page.getByRole("tab")).toHaveCount(0);
  await page
    .getByRole("textbox", { name: "Correo electrónico", exact: true })
    .fill("owner@example.invalid");
  await page
    .getByLabel("Contraseña", { exact: true })
    .fill("test-password-not-a-real-account");
  await page.getByRole("button", { name: "Entrar a mi diario" }).click();
  await expect(
    page.getByText("El correo o la contraseña no son correctos."),
  ).toBeVisible();
  expect(attempts).toHaveLength(1);
  expect(attempts).toMatchObject([
    {
      email: "owner@example.invalid",
      password: "test-password-not-a-real-account",
    },
  ]);
  await expect(page.getByRole("tab")).toHaveCount(0);
});

test("authenticated owner enters the five tabs and sign-out removes private screens", async ({
  page,
}) => {
  const owner = "11111111-1111-4111-8111-111111111111";
  const errors: string[] = [];
  const reads: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const user = {
    id: owner,
    email: "owner@example.invalid",
    aud: "authenticated",
    role: "authenticated",
    app_metadata: { provider: "email" },
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  };
  const jwt = [
    Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
      "base64url",
    ),
    Buffer.from(
      JSON.stringify({
        sub: owner,
        exp: Math.floor(Date.now() / 1000) + 3600,
        role: "authenticated",
      }),
    ).toString("base64url"),
    "test-signature",
  ].join(".");
  await page.route("**/auth/v1/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
      },
      body: JSON.stringify(
        route.request().url().includes("token")
          ? {
              access_token: jwt,
              refresh_token: "test-refresh",
              token_type: "bearer",
              expires_in: 3600,
              user,
            }
          : user,
      ),
    }),
  );
  await page.route("**/rest/v1/**", (route) => {
    reads.push(route.request().url());
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
      },
      body: "[]",
    });
  });
  await page.route(/\/api\/subscription\/status(?:\?.*)?$/, (route) => {
    expect(new URL(route.request().url()).searchParams.get("userId")).toBe(
      owner,
    );
    expect(route.request().headers()["authorization"]).toBe(`Bearer ${jwt}`);
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
      },
      body: JSON.stringify({
        currentPlan: "pro",
        complimentaryPro: true,
        planLimits: { personalChatMessages: 50, personChatMessages: 150 },
        monthlyUsage: {},
      }),
    });
  });
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Correo electrónico", exact: true })
    .fill(user.email);
  await page
    .getByLabel("Contraseña", { exact: true })
    .fill("test-password-not-a-real-account");
  await page.getByRole("button", { name: "Entrar a mi diario" }).click();
  await expect(page.getByRole("tab")).toHaveCount(5);
  await expect(page.getByText(/DATOS FICTICIOS/)).toHaveCount(0);
  await expect(page.getByText("Tu día merece un recuerdo")).toBeVisible();
  await page
    .getByRole("tab", { name: "Escribir la nota de hoy", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Contenido de tu diario" }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Ajustes", exact: true }).click();
  await expect(page.getByText(user.email, { exact: true })).toBeVisible();
  await expect(page.getByText("PRO", { exact: true })).toBeVisible();
  await expect(page.getByText(/cortesía|Disfruta de PRO gratis/i)).toHaveCount(
    0,
  );
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Cerrar sesión", exact: true })
    .click();
  await expect(page.getByText("Bienvenido de nuevo")).toBeVisible();
  await expect(page.getByRole("tab")).toHaveCount(0);
  expect(reads.length).toBeGreaterThan(0);
  expect(
    reads.every((url) =>
      new URL(url).pathname.endsWith("/profiles")
        ? new URL(url).searchParams.get("uid") === `eq.${owner}` ||
          !new URL(url).searchParams.has("select")
        : new URL(url).searchParams.get("user_id") === `eq.${owner}`,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test("Google popup returns a PKCE session to the same app", async ({
  page,
  context,
}) => {
  const owner = "22222222-2222-4222-8222-222222222222";
  const user = {
    id: owner,
    email: "google-owner@example.invalid",
    aud: "authenticated",
    role: "authenticated",
    app_metadata: { provider: "google", providers: ["google"] },
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  };
  const jwt = [
    Buffer.from('{"alg":"HS256"}').toString("base64url"),
    Buffer.from(
      JSON.stringify({ sub: owner, exp: Math.floor(Date.now() / 1000) + 3600 }),
    ).toString("base64url"),
    "test-signature",
  ].join(".");
  const exchanges: Record<string, unknown>[] = [];
  await context.route("**/auth/v1/authorize**", (route) => {
    const request = new URL(route.request().url());
    expect(request.searchParams.get("provider")).toBe("google");
    expect(request.searchParams.get("code_challenge_method")).toBe("s256");
    expect(request.searchParams.get("code_challenge")).toBeTruthy();
    expect(request.searchParams.get("redirect_to")).toBe(
      "http://localhost:8082/auth/callback",
    );
    return route.fulfill({
      contentType: "text/html",
      body: '<a href="http://localhost:8082/auth/callback?code=test-google-code">Complete mocked Google sign-in</a>',
    });
  });
  await context.route("**/auth/v1/token**", (route) => {
    exchanges.push(route.request().postDataJSON());
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
      },
      body: JSON.stringify({
        access_token: jwt,
        refresh_token: "test-google-refresh",
        token_type: "bearer",
        expires_in: 3600,
        user,
      }),
    });
  });
  await context.route("**/rest/v1/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
      },
      body: "[]",
    }),
  );
  await page.goto("/");
  const popup = page.waitForEvent("popup");
  await page
    .getByRole("button", { name: "Continuar con Google", exact: true })
    .click();
  const google = await popup;
  await google
    .getByRole("link", { name: "Complete mocked Google sign-in" })
    .click();
  await expect(page.getByRole("tab")).toHaveCount(5);
  expect(exchanges).toHaveLength(1);
  expect(exchanges[0].auth_code).toBe("test-google-code");
  expect(exchanges[0].code_verifier).toEqual(expect.any(String));
  await expect(page.getByText(/DATOS FICTICIOS/)).toHaveCount(0);
});

test("closing Google leaves login available for another attempt", async ({
  page,
  context,
}) => {
  await context.route("**/auth/v1/authorize**", (route) =>
    route.fulfill({ contentType: "text/html", body: "Mock Google consent" }),
  );
  await page.goto("/");
  const popup = page.waitForEvent("popup");
  await page
    .getByRole("button", { name: "Continuar con Google", exact: true })
    .click();
  await (await popup).close();
  await expect(
    page.getByRole("button", { name: "Continuar con Google", exact: true }),
  ).toBeEnabled();
  await expect(page.getByRole("tab")).toHaveCount(0);
});
