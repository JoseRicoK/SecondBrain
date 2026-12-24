import { expect, test } from "@playwright/test";

test("Explore opens the independent people map with filters, list, focus and shared memories", async ({
  page,
}, info) => {
  const errors: string[] = [];
  const traffic: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      /Unexpected text node|Text strings must be rendered|Unknown event handler property/.test(
        message.text(),
      )
    )
      errors.push(message.text());
  });
  page.on("request", (request) => {
    if (/supabase\.co|app\.lumadiary\.com\/api/.test(request.url()))
      traffic.push(request.url());
  });
  await page.goto("/explore");
  await page
    .getByRole("button", { name: "Mapa de personas", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Mi mapa de personas", exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("people-network-canvas")).toBeVisible();
  // Connections are visible immediately; no mode switch is required.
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
    .getByRole("button", { name: "Cerrar detalle", exact: true })
    .click();
  await page.getByRole("button", { name: "5+ recuerdos", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Álex Fernández, 1 entradas",
      exact: true,
    }),
  ).toHaveCount(0);
  await page
    .getByRole("textbox", { name: "Buscar personas en estadísticas" })
    .fill("zz-no-match");
  await expect(
    page.getByText("No hay personas que coincidan con estos filtros.", {
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Restablecer filtros", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Color por emociones", exact: true })
    .click();
  await expect(
    page.getByText("Gris: sin análisis", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ver lista", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Seleccionar Álex Fernández",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Seleccionar Álex Fernández", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Ver sus conexiones", exact: true })
    .click();
  await expect(
    page.getByText(/No hay otras personas conectadas con Álex Fernández/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Personas", exact: true }).click();
  await page.getByRole("button", { name: "Ver mapa", exact: true }).click();
  await page.getByRole("button", { name: "30 días", exact: true }).click();
  await expect(page.getByTestId("people-network-canvas")).toBeVisible();
  await page
    .getByRole("button", { name: "Abrir mapa completo", exact: true })
    .click();
  const full = page.getByTestId("people-network-fullscreen");
  await expect
    .poll(async () => Math.round((await full.boundingBox())!.y))
    .toBe(0);
  const bounds = await full.boundingBox();
  expect(bounds!.width).toBeGreaterThanOrEqual(page.viewportSize()!.width - 1);
  expect(bounds!.height).toBeGreaterThanOrEqual(
    page.viewportSize()!.height - 1,
  );
  const graph = await page.getByTestId("people-network-viewport").boundingBox();
  expect(graph!.width).toBeGreaterThanOrEqual(page.viewportSize()!.width - 1);
  expect(graph!.height).toBeGreaterThanOrEqual(
    page.viewportSize()!.height - 150,
  );
  await page.getByRole("button", { name: "Acercar mapa", exact: true }).click();
  await expect(page.getByText("125 %", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Restablecer mapa", exact: true })
    .click();
  await expect(page.getByText("100 %", { exact: true })).toBeVisible();
  await full
    .getByRole("button", { name: "Carmen, 7 entradas", exact: true })
    .click();
  await expect(
    page.getByText("Mapa completo de personas", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Carmen, 7 entradas", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Personas", exact: true }).click();
  await page.getByTestId("people-network-canvas").scrollIntoViewIfNeeded();
  await page.getByTestId("people-network-canvas").screenshot({
    path: `output/mobile-preview/${info.project.name}-people-map-redesign.png`,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
  expect(traffic).toEqual([]);
  expect(errors).toEqual([]);
});

test("statistics still embeds the map and opens its independent screen with the selected period", async ({
  page,
}) => {
  await page.goto("/statistics");
  await page.getByRole("button", { name: "90 días", exact: true }).click();
  await page
    .getByRole("button", { name: "Explorar mapa de personas", exact: true })
    .click();
  await expect(page).toHaveURL(/\/network\?period=90/);
  await expect(
    page.getByRole("heading", { name: "Mi mapa de personas", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator('[data-testid="people-network-canvas"]:visible'),
  ).toBeVisible();
});

test("full map fills portrait and landscape screens in both appearances", async ({
  page,
}) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto("/network");
    await page
      .getByRole("button", { name: "Abrir mapa completo", exact: true })
      .click();
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(viewport);
      const full = page.getByTestId("people-network-fullscreen");
      await expect(full).toBeVisible();
      await expect
        .poll(async () => Math.round((await full.boundingBox())!.height))
        .toBe(viewport.height);
      await expect
        .poll(async () => Math.round((await full.boundingBox())!.y))
        .toBe(0);
      await expect(
        page.getByRole("button", { name: "Restablecer mapa", exact: true }),
      ).toBeInViewport();
      await expect
        .poll(
          async () =>
            (await page.getByTestId("people-network-viewport").boundingBox())!
              .height,
        )
        .toBeGreaterThanOrEqual(viewport.height - 150);
      const graph = await page
        .getByTestId("people-network-viewport")
        .boundingBox();
      expect(graph!.width).toBeGreaterThanOrEqual(viewport.width - 1);
      expect(graph!.height).toBeGreaterThanOrEqual(viewport.height - 150);
      const drawing = await full
        .getByTestId("people-network-canvas")
        .boundingBox();
      expect(drawing!.width).toBeLessThanOrEqual(graph!.width + 1);
      expect(drawing!.height).toBeLessThanOrEqual(graph!.height + 1);
      if (colorScheme === "dark" && viewport.height === 844)
        await page.screenshot({ path: "/tmp/lumadiary-map-fullscreen.png" });
    }
    await page
      .getByRole("button", { name: "Cerrar mapa completo", exact: true })
      .click();
    await expect(page.getByTestId("people-network-fullscreen")).toHaveCount(0);
  }
});

test("full map responds to dragging, pinch, zoom and reset", async ({
  page,
}) => {
  await page.goto("/network");
  await page
    .getByRole("button", { name: "Abrir mapa completo", exact: true })
    .click();
  const full = page.getByTestId("people-network-fullscreen");
  await expect
    .poll(async () => Math.round((await full.boundingBox())!.y))
    .toBe(0);
  const dot = full.getByTestId("interactive-person-0");
  const position = async () =>
    dot.evaluate((el) => ({
      x: Number(el.getAttribute("cx")),
      y: Number(el.getAttribute("cy")),
      r: Number(el.getAttribute("r")),
    }));
  const initial = await position();
  const area = await page
    .getByTestId("people-network-gesture-area")
    .boundingBox();
  const x = area!.x + area!.width / 2,
    y = area!.y + 50;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 65, y + 45, { steps: 10 });
  await page.mouse.up();
  await expect
    .poll(async () => (await position()).x)
    .toBeGreaterThan(initial.x + 30);
  await page
    .getByRole("button", { name: "Restablecer mapa", exact: true })
    .click();
  await expect.poll(async () => (await position()).x).toBeCloseTo(initial.x, 0);
  const cdp = await page.context().newCDPSession(page);
  const cy = area!.y + area!.height / 2;
  const points = (distance: number) => [
    { id: 0, x: x - distance, y: cy },
    { id: 1, x: x + distance, y: cy },
  ];
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: points(35),
  });
  for (const distance of [40, 45, 50, 55, 60, 65, 70, 80, 90]) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: points(distance),
    });
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(full.getByText("100 %", { exact: true })).toHaveCount(0);
  // The camera repositions vector primitives; it does not scale a cached image.
  await expect(full.locator("svg text").first()).toHaveCSS("font-size", "12px");
  expect((await position()).r).toBeLessThan(initial.r * 2);
  await page
    .getByRole("button", { name: "Restablecer mapa", exact: true })
    .click();
  await expect.poll(async () => (await position()).x).toBeCloseTo(initial.x, 0);
  const person = full.getByRole("button", {
    name: "Carmen, 7 entradas",
    exact: true,
  });
  const personDot = person.locator("circle");
  const before = Number(await personDot.getAttribute("cx"));
  const neighbourDot = full
    .getByRole("button", { name: "Ana, 12 entradas", exact: true })
    .locator("circle");
  const neighbourBefore = Number(await neighbourDot.getAttribute("cx"));
  const box = await personDot.boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    box!.x + box!.width / 2 + 55,
    box!.y + box!.height / 2 + 35,
    { steps: 12 },
  );
  await page.mouse.up();
  await expect
    .poll(async () => Number(await personDot.getAttribute("cx")))
    .toBeGreaterThan(before + 35);
  await expect(full).toBeVisible();
  await expect
    .poll(async () =>
      Math.abs(Number(await neighbourDot.getAttribute("cx")) - neighbourBefore),
    )
    .toBeGreaterThan(0.5);
  await page
    .getByRole("button", { name: "Restablecer mapa", exact: true })
    .click();
  await expect
    .poll(async () => Number(await personDot.getAttribute("cx")))
    .toBeCloseTo(before, 0);
  await person.click();
  await expect(full).toHaveCount(0);
});
