// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import ProductPreview from "@/components/ProductPreview";
import Home from "@/app/page";
import GuidePage, {
  generateStaticParams,
  generateMetadata,
} from "@/app/[slug]/page";
import Privacy from "@/app/privacidad/page";
import Terms from "@/app/terminos/page";
import Support from "@/app/soporte/page";
import { guides } from "@/lib/content";
const preference = {
  matches: false,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
};
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("next/image", () => ({
  default: ({ priority, ...props }: any) => <img {...props} />,
}));
beforeEach(() => {
  vi.clearAllMocks();
  preference.matches = false;
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => preference),
  );
});
it("lets visitors explore all demo panels without integration requests", () => {
  const { container } = render(<ProductPreview />);
  expect(screen.getByText(/datos ficticios/)).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Diario", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  for (const [label, text] of [
    ["Voz", "A veces, es más fácil contarlo."],
    ["Chat IA", "Mira tu día desde otro ángulo."],
    ["Gráficas", "Un poco de perspectiva."],
  ] as const) {
    fireEvent.click(screen.getByRole("button", { name: label, exact: true }));
    expect(screen.getByText(text)).toBeVisible();
    expect(
      screen.getByRole("button", { name: label, exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  }
  fireEvent.click(screen.getByRole("button", { name: "Diario", exact: true }));
  expect(container.querySelector(".preview-calendar")).toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
});
it("respects reduced motion changes, supports pause and cleans up its listener", () => {
  preference.matches = true;
  const { container, unmount } = render(<ProductPreview />);
  expect(container.firstChild).toHaveAttribute("data-motion", "off");
  fireEvent.click(screen.getByRole("button", { name: "Activar animaciones" }));
  expect(container.firstChild).toHaveAttribute("data-motion", "on");
  fireEvent.click(screen.getByRole("button", { name: "Pausar animaciones" }));
  expect(container.firstChild).toHaveAttribute("data-motion", "off");
  const callback = preference.addEventListener.mock.calls[0][1];
  preference.matches = false;
  act(() => callback());
  expect(container.firstChild).toHaveAttribute("data-motion", "on");
  unmount();
  expect(preference.removeEventListener).toHaveBeenCalledWith(
    "change",
    callback,
  );
});
it("home exposes free signup, guide links and truthful structured software offer", () => {
  const { container } = render(<Home />);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
    "recuerdo borroso",
  );
  expect(
    screen.getAllByRole("link", { name: /Crear mi diario gratis/ })[0],
  ).toHaveAttribute("href", "https://app.lumadiary.com/signup?plan=free");
  for (const guide of guides)
    expect(
      container.querySelector(`a[href="/${guide.slug}"]`),
    ).toBeInTheDocument();
  const schema = JSON.parse(
    container.querySelector('script[type="application/ld+json"]')!.textContent!,
  );
  expect(schema["@type"]).toBe("SoftwareApplication");
  expect(schema.offers.price).toBe("0");
  expect(schema.aggregateRating).toBeUndefined();
});
it.each(guides)(
  "guide $slug has metadata, navigable sections and canonical schema",
  async (guide) => {
    const props = { params: Promise.resolve({ slug: guide.slug }) };
    const metadata = await generateMetadata(props);
    expect(metadata.alternates?.canonical).toContain(guide.slug);
    const { container } = render(await GuidePage(props));
    expect(
      screen.getByRole("heading", { level: 1, name: guide.title }),
    ).toBeVisible();
    for (let i = 0; i < guide.sections.length; i++)
      expect(
        container.querySelector(`a[href="#seccion-${i}"]`),
      ).toBeInTheDocument();
    const schema = JSON.parse(
      container.querySelector('script[type="application/ld+json"]')!
        .textContent!,
    );
    expect(schema["@graph"][0].headline).toBe(guide.title);
    expect(schema["@graph"][1].itemListElement[1].item).toContain(guide.slug);
    expect(screen.getByText(guide.prompt)).toBeVisible();
  },
);
it("static guide inventory matches published guides and unknown guides fail with 404", async () => {
  expect(generateStaticParams()).toEqual(guides.map(({ slug }) => ({ slug })));
  const props = { params: Promise.resolve({ slug: "inexistente" }) };
  expect(await generateMetadata(props)).toEqual({});
  await expect(GuidePage(props)).rejects.toThrow("NEXT_NOT_FOUND");
});
it.each([
  ["privacy", Privacy],
  ["terms", Terms],
  ["support", Support],
] as const)(
  "%s page exposes a main landmark and usable public navigation",
  async (_, Page) => {
    render(await Page());
    expect(screen.getByRole("main")).toHaveAttribute("id", "main");
    expect(screen.getByRole("heading", { level: 1 })).toBeVisible();
    expect(
      screen.getAllByRole("link", { name: /LumaDiary/ }).length,
    ).toBeGreaterThan(0);
  },
);

it.each([Privacy, Terms])(
  "legal pages omit personal tax identifiers and residential addresses",
  async (Page) => {
    const { container } = render(await Page());
    expect(container.textContent).not.toMatch(
      /\b(?:DNI|NIF)\b|domicilio|\b\d{8}[A-Z]\b/i,
    );
    expect(container.textContent).toContain("hello@secondbrainapp.com");
  },
);
