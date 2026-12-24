import { expect, test } from "@playwright/test";

test("system appearance updates every main screen and keeps the diary draft", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.getByTestId("diary-navigation-header")).toHaveCSS(
    "background-color",
    "rgb(23, 26, 36)",
  );
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  const editor = page.getByRole("textbox", {
    name: "Contenido de tu diario",
    exact: true,
  });
  await editor.fill("Mi borrador se conserva al cambiar la apariencia.");
  await expect(editor).toHaveCSS("background-color", "rgb(27, 30, 42)");
  await expect(editor).toHaveCSS("color", "rgb(232, 234, 242)");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(editor).toHaveCSS("background-color", "rgb(250, 250, 255)");
  await expect(editor).toHaveValue(
    "Mi borrador se conserva al cambiar la apariencia.",
  );
  await page.emulateMedia({ colorScheme: "dark" });
  for (const title of ["Explorar", "Personas", "Calendario", "Ajustes"]) {
    await page.getByRole("tab", { name: title, exact: true }).click();
    await expect(
      page
        .getByTestId("collapsing-navigation-header")
        .filter({ hasText: title }),
    ).toHaveCSS("background-color", "rgb(23, 26, 36)");
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toHaveCSS("color", "rgb(232, 234, 242)");
  }
  await expect(page.getByText("Modo oscuro", { exact: true })).toBeVisible();
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.getByText("Modo claro", { exact: true })).toBeVisible();
});

test("dark chat and Markdown keep readable surfaces without horizontal overflow", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/chat");
  const composer = page.getByTestId("chat-composer");
  await expect(composer).toBeVisible();
  const input = page.getByRole("textbox", {
    name: "Mensaje para LumaDiary",
    exact: true,
  });
  await expect(input).toHaveCSS("color", "rgb(232, 234, 242)");
  await expect(
    page.getByRole("heading", { name: "Chat personal", exact: true }),
  ).toHaveCSS("color", "rgb(232, 234, 242)");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
});
