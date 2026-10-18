// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import {
  generateInstagramStoryImage,
  shareQuote,
} from "@/components/statistics/share-quote";
let context: any;
beforeEach(() => {
  context = {
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn((s: string) => ({ width: s.length * 40 })),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(
    (callback) => callback(new Blob(["image"], { type: "image/png" })),
  );
});
it("renders a PNG story with wrapped text and branding", async () => {
  const blob = await generateInstagramStoryImage(
    "Una frase suficientemente larga para que salte de línea y conserve todas las palabras",
  );
  expect(blob.type).toBe("image/png");
  expect(context.fillRect).toHaveBeenCalledWith(0, 0, 1080, 1920);
  const text = context.fillText.mock.calls.map((args: any[]) => args[0]);
  expect(text.at(-1)).toBe("LumaDiary");
  expect(text.slice(0, -1).join(" ")).toBe(
    '"Una frase suficientemente larga para que salte de línea y conserve todas las palabras"',
  );
  expect(context.fillText.mock.calls.length).toBeGreaterThan(2);
});
it("reports missing canvas and encoding failures", async () => {
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValueOnce(null);
  await expect(generateInstagramStoryImage("Cita")).rejects.toThrow(
    "Could not get canvas context",
  );
  vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementationOnce(
    (callback) => callback(null),
  );
  await expect(generateInstagramStoryImage("Cita")).rejects.toThrow(
    "Failed to generate image",
  );
});
it("shares a PNG file when file sharing is supported", async () => {
  const share = vi.fn().mockResolvedValue(undefined),
    canShare = vi.fn().mockReturnValue(true);
  vi.stubGlobal("navigator", { share, canShare });
  await shareQuote("Hoy fue un buen día");
  expect(canShare).toHaveBeenCalled();
  const payload = share.mock.calls[0][0];
  expect(payload.title).toBe("Mi cita de LumaDiary");
  expect(payload.files[0].name).toBe("secondbrain-cita.png");
  expect(payload.files[0].type).toBe("image/png");
});
it.each([false, undefined])(
  "downloads and revokes the temporary URL when sharing is unavailable (%s)",
  async (supported) => {
    vi.stubGlobal("navigator", {
      share: vi.fn(),
      canShare: supported === undefined ? undefined : () => supported,
    });
    const create = vi.fn().mockReturnValue("blob:story"),
      revoke = vi.fn();
    vi.stubGlobal("URL", { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    await shareQuote("Cita");
    expect(click).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith("blob:story");
    expect(document.querySelector("a[download]")).toBeNull();
  },
);
it("propagates native share cancellation instead of downloading unexpectedly", async () => {
  const error = new DOMException("Cancelled", "AbortError");
  vi.stubGlobal("navigator", {
    canShare: () => true,
    share: vi.fn().mockRejectedValue(error),
  });
  await expect(shareQuote("Cita")).rejects.toBe(error);
});
it("rejects server-side image generation explicitly", async () => {
  vi.stubGlobal("window", undefined);
  await expect(generateInstagramStoryImage("Cita")).rejects.toThrow(
    "Canvas API not available",
  );
});
