import { describe, expect, it } from "vitest";
import { parseMarkdown, safeMarkdownLink } from "../src/lib/markdown";
describe("assistant Markdown", () => {
  it("parses emphasis, headings, ordered lists, tables and line breaks", () => {
    const tree = parseMarkdown(
      "## Recuerdos\n\nUn **día** *tranquilo*.\n\n1. Pasear\n2. Escribir\n\n| Día | Ánimo |\n| --- | --- |\n| Hoy | Bien |\n\nUna línea  \ny otra.",
    );
    expect(tree.children.map((node) => node.type)).toEqual([
      "heading",
      "paragraph",
      "list",
      "table",
      "paragraph",
    ]);
    const paragraph = tree.children[1];
    expect(
      paragraph.type === "paragraph" &&
        paragraph.children.some((node) => node.type === "strong"),
    ).toBe(true);
    expect(
      paragraph.type === "paragraph" &&
        paragraph.children.some((node) => node.type === "emphasis"),
    ).toBe(true);
  });
  it("allows explicitly tapped web/email links while blocking executable, local and malformed targets", () => {
    expect(safeMarkdownLink("https://example.invalid/recuerdo")).toBe(
      "https://example.invalid/recuerdo",
    );
    expect(safeMarkdownLink("mailto:example@example.invalid")).toBe(
      "mailto:example@example.invalid",
    );
    for (const target of [
      "javascript:alert(1)",
      "data:text/html,hello",
      "file:///private/test",
      "lumadiary://auth/callback",
      "/relative",
    ])
      expect(safeMarkdownLink(target)).toBeNull();
  });
});
