import { expect, test } from "@playwright/test";

test("diary drafts survive date navigation and save without production traffic", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (
      /Unexpected text node|Text strings must be rendered|Unknown event handler property/.test(
        message.text(),
      )
    )
      errors.push(message.text());
  });
  const privateRequests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (/supabase\.co|app\.lumadiary\.com\/api/.test(request.url()))
      privateRequests.push(request.url());
  });
  await page.goto("/");
  await expect(page.getByText("DEMOSTRACIÓN · DATOS FICTICIOS")).toBeVisible();
  await expect(page.getByText(/Hoy he empezado el día/)).toBeVisible();
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "Contenido de tu diario" });
  await editor.fill("Un borrador ficticio para verificar el diario móvil.");
  const toolbar = await Promise.all(
    ["Estilizar", "Grabar mi día", "Guardar", "Cancelar"].map((name) =>
      page.getByRole("button", { name, exact: true }).boundingBox(),
    ),
  );
  expect(toolbar.every(Boolean)).toBe(true);
  expect(
    Math.max(...toolbar.map((box) => box!.y)) -
      Math.min(...toolbar.map((box) => box!.y)),
  ).toBeLessThan(3);
  expect(toolbar.every((box) => box!.width <= 60)).toBe(true);
  await expect(
    page.getByText("Escribe con tu voz", { exact: true }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Anterior", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await page.getByRole("button", { name: "Siguiente", exact: true }).click();
  await expect(editor).toHaveValue(
    "Un borrador ficticio para verificar el diario móvil.",
  );
  await page.getByRole("tab", { name: "Explorar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Estadísticas", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("tab", { name: "Escribir la nota de hoy", exact: true })
    .click();
  await expect(editor).toHaveValue(
    "Un borrador ficticio para verificar el diario móvil.",
  );
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByText("Entrada guardada.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Entrada guardada.", { exact: true }),
  ).toHaveCount(0, { timeout: 6500 });
  await expect(
    page.getByText("Un borrador ficticio para verificar el diario móvil.", {
      exact: true,
    }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
  expect(privateRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test("bottom tabs, people, personal chat, stories and statistics are usable", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (
      /Unexpected text node|Text strings must be rendered|Unknown event handler property/.test(
        message.text(),
      )
    )
      errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("tab", { name: "Calendario", exact: true }).click();
  await expect(page.getByText("RECUERDOS DEL MES")).toBeVisible();
  await page.getByRole("tab", { name: "Personas", exact: true }).click();
  await expect(page.getByText("Las personas de tu vida")).toBeVisible();
  await page.getByRole("textbox", { name: "Buscar personas" }).fill("Ana");
  await page.getByRole("button", { name: "Ver recuerdos de Ana" }).click();
  await expect(
    page.getByText(
      "Hemos quedado para tomar un café y hablar de nuestro próximo viaje.",
    ),
  ).toBeVisible();
  const personHeader = await page
    .getByRole("button", { name: "Ver recuerdos de Ana" })
    .boundingBox();
  const chatButton = await page
    .getByRole("button", { name: "Abrir chat con Ana", exact: true })
    .boundingBox();
  expect(chatButton!.width).toBeLessThanOrEqual(50);
  expect(
    Math.abs(
      personHeader!.y +
        personHeader!.height / 2 -
        (chatButton!.y + chatButton!.height / 2),
    ),
  ).toBeLessThan(3);
  await page
    .getByRole("button", { name: "Abrir chat con Ana", exact: true })
    .click();
  await expect(page.getByText("Hablemos de Ana")).toBeVisible();
  await page
    .getByRole("button", { name: "¿Qué cosas me han hecho sentir bien?" })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Mensaje para LumaDiary" }),
  ).toHaveValue("¿Qué cosas me han hecho sentir bien?");
  await page.getByRole("button", { name: "Enviar mensaje" }).click();
  await expect(
    page.getByText(/Esta es una conversación de demostración/),
  ).toBeVisible();
  await page.goto("/statistics");
  await expect(page.getByText("Tus emociones", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Neutral", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "7 días", exact: true }).click();
  await expect(page.getByText("Tus emociones", { exact: true })).toBeVisible();
  await page.screenshot({
    path: info.outputPath("statistics.png"),
    fullPage: true,
  });
  await page.goto("/stories");
  await expect(page.getByText("Ese viaje pendiente")).toBeVisible();
  await page.getByRole("button", { name: "Abrir historia" }).click();
  await expect(
    page.getByRole("textbox", { name: "Respuesta a la historia" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("narrow layouts fit and demo mode blocks account deletion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of [
    "/",
    "/calendar",
    "/explore",
    "/people",
    "/chat",
    "/statistics",
    "/stories",
    "/settings",
  ]) {
    await page.goto(path);
    await expect(
      page
        .getByText("DEMOSTRACIÓN · DATOS FICTICIOS")
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
      path,
    ).toBe(true);
  }
  await expect(
    page.getByRole("button", { name: "Eliminar mi cuenta", exact: true }),
  ).toBeDisabled();
});

test("full statistics drill into timelines, people, connections, rankings and explicit reports", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (
      /Unexpected text node|Text strings must be rendered|Unknown event handler property/.test(
        message.text(),
      )
    )
      errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/statistics");
  await expect(
    page.getByText("Evolución emocional", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Calendario de actividad", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Tu ritmo de escritura", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /^Emociones del/ })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Leer este día", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Conexiones", exact: true }).click();
  await page
    .getByRole("button", {
      name: "Ver 5 recuerdos de Ana y Pablo",
      exact: true,
    })
    .click();
  await expect(
    page.getByText("Un recuerdo de prueba con Ana y Pablo.", { exact: true }),
  ).toHaveCount(4);
  await page
    .getByRole("button", { name: "Ver más recuerdos", exact: true })
    .click();
  await expect(
    page.getByText("Un recuerdo de prueba con Ana y Pablo.", { exact: true }),
  ).toHaveCount(5);
  await page
    .getByRole("button", { name: "Cerrar detalle", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Felicidad: 72/100", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: /^Leer entrada del/ }),
  ).toHaveCount(3);
  await page
    .getByRole("button", { name: "Cargar más entradas", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: /^Leer entrada del/ }),
  ).toHaveCount(6);
  await page
    .getByRole("button", { name: "Cerrar detalle", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Abrir mapa completo", exact: true })
    .click();
  await expect(
    page.getByText("Mapa completo de personas", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Acercar mapa", exact: true }).click();
  await page
    .getByRole("button", { name: "Cerrar mapa completo", exact: true })
    .click();
  await expect(
    page.getByText("Aún no has generado un informe.", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Generar informe con IA", exact: true })
    .click();
  await expect(
    page.getByText("Resumen sintético de la semana para pruebas.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Compartir frase", exact: true }),
  ).toBeVisible();
  await page
    .getByText("Evolución emocional", { exact: true })
    .locator("..")
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: `output/mobile-preview/${info.project.name}-emotions-verified.png`,
  });
  await page.locator("svg").first().scrollIntoViewIfNeeded();

  await page
    .locator("svg")
    .first()
    .screenshot({
      path: `output/mobile-preview/${info.project.name}-network-verified.png`,
    });
  expect(errors).toEqual([]);
});
