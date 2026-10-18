// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import PricingPage from "@/app/precios/page";
import { FALLBACK_CATALOG } from "@/lib/plans";
const catalog = vi.hoisted(() => vi.fn());
vi.mock("@/lib/plans", async (original) => ({
  ...(await original<any>()),
  getCatalog: catalog,
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/precios" }));
it.each([false, true])(
  "public pricing structured offers match actual checkout availability (%s)",
  async (checkoutEnabled) => {
    catalog.mockResolvedValueOnce({
      ...FALLBACK_CATALOG,
      verified: true,
      checkoutEnabled,
    });
    const { container } = render(await PricingPage());
    const schema = JSON.parse(
      container.querySelector('script[type="application/ld+json"]')!
        .textContent!,
    );
    expect(schema.offers.map((offer: any) => offer.name)).toEqual(
      checkoutEnabled ? ["Gratuito", "Pro", "Elite"] : ["Gratuito"],
    );
    for (const offer of schema.offers) {
      expect(offer.priceCurrency).toBe("EUR");
      expect(offer.url).toMatch(
        /^https:\/\/app\.lumadiary\.com\/signup\?plan=/,
      );
    }
    expect(screen.getByRole("main")).toHaveAttribute("id", "main");
    expect(
      screen.getByRole("link", { name: "Comenzar Gratis" }),
    ).toHaveAttribute("href", "https://app.lumadiary.com/signup?plan=free");
    if (!checkoutEnabled)
      expect(
        screen.queryByRole("link", { name: "Comenzar Pro" }),
      ).not.toBeInTheDocument();
    else
      expect(
        screen.getByRole("link", { name: "Comenzar Pro" }),
      ).toHaveAttribute("href", "https://app.lumadiary.com/signup?plan=pro");
  },
);
