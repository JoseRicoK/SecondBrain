import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  query: {} as any,
  request: vi.fn(),
  auth: {},
  from: vi.fn(),
}));
vi.mock("../src/lib/supabase", () => ({
  demoMode: false,
  apiOrigin: "https://app.lumadiary.com",
  supabase: { auth: m.auth, from: m.from },
}));
vi.mock("../src/lib/api-client", () => ({ createApiClient: () => m.request }));
import { readEntry, readMonth, readPeople, saveEntry } from "../src/lib/data";
import type { Entry } from "../src/lib/contracts";
beforeEach(() => {
  m.query = Object.fromEntries(
    ["select", "eq", "gte", "lte", "order", "range", "abortSignal"].map(
      (key) => [key, vi.fn(() => m.query)],
    ),
  );
  m.query.maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
  m.from.mockReset().mockReturnValue(m.query);
  m.request.mockReset();
});
it("filters diary reads by both the owner and date, with cancellation", async () => {
  const abort = new AbortController();
  expect(await readEntry("2026-10-19", "owner", abort.signal)).toBeNull();
  expect(m.query.eq).toHaveBeenCalledWith("user_id", "owner");
  expect(m.query.eq).toHaveBeenCalledWith("date", "2026-10-19");
  expect(m.query.abortSignal).toHaveBeenCalledWith(abort.signal);
});
it("treats read failure as an error, never as an empty writable diary", async () => {
  m.query.maybeSingle.mockResolvedValue({
    data: null,
    error: new Error("unavailable"),
  });
  await expect(
    readEntry("2026-10-19", "owner", new AbortController().signal),
  ).rejects.toThrow("No se pudo cargar");
});
it("bounds a month query and keeps the owner predicate", async () => {
  m.query.abortSignal.mockResolvedValue({
    data: [{ date: "2024-02-29" }],
    error: null,
  });
  expect(
    await readMonth("2024-02", "owner", new AbortController().signal),
  ).toEqual(["2024-02-29"]);
  expect(m.query.eq).toHaveBeenCalledWith("user_id", "owner");
  expect(m.query.lte).toHaveBeenCalledWith("date", "2024-02-29");
});
it("paginates people without dropping the owner scope", async () => {
  const first = Array.from({ length: 200 }, (_, i) => ({
    id: `p-${i}`,
    name: `Persona ${i}`,
    details: {},
    mention_count: 1,
  }));
  m.query.abortSignal
    .mockResolvedValueOnce({ data: first, error: null })
    .mockResolvedValueOnce({
      data: [{ id: "last", name: "Última", details: {}, mention_count: 1 }],
      error: null,
    });
  expect(await readPeople("owner", new AbortController().signal)).toHaveLength(
    201,
  );
  expect(m.query.eq).toHaveBeenNthCalledWith(1, "user_id", "owner");
  expect(m.query.eq).toHaveBeenNthCalledWith(2, "user_id", "owner");
  expect(m.query.range).toHaveBeenLastCalledWith(200, 399);
});
it("refuses new saves on an older backend, before any POST", async () => {
  m.request.mockRejectedValue(new Error("405"));
  await expect(saveEntry("owner", "2026-10-19", "draft", null)).rejects.toThrow(
    "borrador se conserva",
  );
  expect(m.request).toHaveBeenCalledTimes(1);
  expect(m.request.mock.calls[0][2]?.method).toBeUndefined();
});
it("sends an absent-entry precondition after checking backend support", async () => {
  m.request
    .mockResolvedValueOnce({ supportsExpectedAbsent: true })
    .mockResolvedValueOnce({ entry: {} });
  await saveEntry("owner", "2026-10-19", "draft", null);
  expect(JSON.parse(m.request.mock.calls[1][2].body)).toEqual({
    user_id: "owner",
    date: "2026-10-19",
    content: "draft",
    expected_absent: true,
  });
});
it("uses the original content as the existing-entry concurrency baseline", async () => {
  m.request.mockResolvedValue({ entry: {} });
  await saveEntry("owner", "2026-10-19", "new draft", {
    id: "entry",
    content: "original text",
  } as Entry);
  expect(JSON.parse(m.request.mock.calls[0][2].body)).toEqual({
    user_id: "owner",
    date: "2026-10-19",
    content: "new draft",
    id: "entry",
    base_content: "original text",
  });
});
