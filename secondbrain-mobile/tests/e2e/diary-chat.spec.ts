import { expect, test } from "@playwright/test";

test("unsaved diary survives chat, explore, shared-memory navigation and date changes", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  const editor = page.getByRole("textbox", {
    name: "Contenido de tu diario",
    exact: true,
  });
  const draft =
    "Este borrador debe acompañarme por todas las secciones sin guardarse.";
  await editor.fill(draft);
  await page
    .getByRole("button", { name: "Chat personal", exact: true })
    .click();
  await expect(page.getByTestId("chat-composer")).toBeVisible();
  await page.getByRole("button", { name: "Volver", exact: true }).click();
  await expect(editor).toHaveValue(draft);
  await expect(
    page.getByRole("button", { name: "Guardar", exact: true }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Explorar", exact: true }).click();
  await page
    .getByRole("button", { name: "Mapa de personas", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: "Explorar la conexión más frecuente",
      exact: true,
    })
    .click();
  await page
    .getByRole("button", { name: /^Leer entrada del/ })
    .first()
    .click();
  await expect(editor).toHaveValue(draft);
  await page.getByRole("button", { name: "Anterior", exact: true }).click();
  await page.getByRole("button", { name: "Siguiente", exact: true }).click();
  await expect(editor).toHaveValue(draft);
  await expect(
    page.getByRole("button", { name: "Guardar", exact: true }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Personas", exact: true }).click();
  await page
    .getByRole("tab", { name: "Escribir la nota de hoy", exact: true })
    .click();
  await expect(editor).toHaveValue(draft);
});

test("chat fills the viewport with a bottom composer and sends explicit messages", async ({
  page,
}, info) => {
  await page.goto("/chat");
  await expect(
    page.getByRole("heading", { name: "Chat personal", exact: true }),
  ).toBeVisible();
  const composer = page.getByTestId("chat-composer");
  const rect = await composer.boundingBox();
  const size = page.viewportSize()!;
  expect(rect!.x).toBeLessThanOrEqual(1);
  expect(rect!.width).toBeGreaterThanOrEqual(size.width - 1);
  expect(Math.abs(rect!.y + rect!.height - size.height)).toBeLessThan(3);
  await page
    .getByRole("button", {
      name: "¿Qué patrones aparecen en mi diario?",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Mensaje para LumaDiary", exact: true }),
  ).toHaveValue("¿Qué patrones aparecen en mi diario?");
  await expect(
    page.getByText(/Esta es una conversación de demostración/),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Enviar mensaje", exact: true })
    .click();
  await expect(
    page.getByText(/Esta es una conversación de demostración/),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `output/mobile-preview/${info.project.name}-full-screen-chat.png`,
  });
});

test("assistant Markdown renders native formatting without showing markers or loading remote images", async ({
  page,
}) => {
  const external: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("example.invalid")) external.push(request.url());
  });
  await page.goto("/chat");
  await page
    .getByRole("textbox", { name: "Mensaje para LumaDiary", exact: true })
    .fill("Prueba de formato Markdown");
  await page
    .getByRole("button", { name: "Enviar mensaje", exact: true })
    .click();
  const answer = page.getByTestId("markdown-message");
  await expect(
    answer.getByRole("heading", { name: "Tus recuerdos", exact: true }),
  ).toBeVisible();
  await expect(answer.getByText("importante", { exact: true })).toHaveCSS(
    "font-weight",
    "700",
  );
  await expect(answer.getByText("tranquilo", { exact: true })).toHaveCSS(
    "font-style",
    "italic",
  );
  await expect(answer.getByText("Un paseo", { exact: true })).toBeVisible();
  await expect(answer.getByText("Calma", { exact: true })).toBeVisible();
  await expect(
    answer.getByRole("link", { name: "un enlace", exact: true }),
  ).toBeVisible();
  await expect(answer).not.toContainText("**");
  await expect(answer).not.toContainText("##");
  await expect(answer).toContainText("Recuerdo ilustrado");
  expect(external).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
});

test("diary is a continuous page and the large title collapses to a compact navigation header", async ({
  page,
}) => {
  await page.goto("/");
  const compact = page.getByTestId("diary-compact-title");
  await expect(compact).toHaveCSS("opacity", "0");
  const header = await page
    .getByTestId("diary-navigation-header")
    .boundingBox();
  const scroll = page.getByTestId("diary-scroll");
  await scroll.evaluate((element) => {
    element.scrollTop = 160;
  });
  await expect(compact).toHaveCSS("opacity", "1");
  const collapsed = await page
    .getByTestId("diary-navigation-header")
    .boundingBox();
  expect(collapsed!.height).toBeLessThanOrEqual(44);
  expect(collapsed!.y).toBe(header!.y);
  await scroll.evaluate((element) => {
    element.scrollTop = 0;
  });
  await expect(compact).toHaveCSS("opacity", "0");
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  const editor = page.getByRole("textbox", {
    name: "Contenido de tu diario",
    exact: true,
  });
  await expect(editor).toHaveCSS("border-top-width", "1px");
  const rect = await editor.boundingBox();
  expect(rect!.width).toBeGreaterThanOrEqual(page.viewportSize()!.width - 42);
  await editor.fill(
    "Un borrador en la página del diario, sin tarjetas anidadas.",
  );
  await page.getByRole("tab", { name: "Explorar", exact: true }).click();
  await page
    .getByRole("tab", { name: "Escribir la nota de hoy", exact: true })
    .click();
  await expect(editor).toHaveValue(
    "Un borrador en la página del diario, sin tarjetas anidadas.",
  );
});

test("Explore, People, Calendar and Settings share the compact-on-scroll header", async ({
  page,
}) => {
  for (const [path, title] of [
    ["/explore", "Explorar"],
    ["/people", "Personas"],
    ["/calendar", "Calendario"],
    ["/settings", "Ajustes"],
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    const compact = page
      .getByTestId("collapsing-compact-title")
      .filter({ visible: true });
    await expect(compact).toHaveCSS("opacity", "0");
    await page
      .getByTestId("collapsing-scroll")
      .filter({ visible: true })
      .evaluate((element) => {
        element.scrollTop = 160;
      });
    await expect(compact).toHaveCSS("opacity", "1");
    await expect(compact).toHaveText(title);
  }
});

