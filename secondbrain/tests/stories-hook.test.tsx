// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("@/lib/authenticated-fetch", () => ({ authenticatedFetch: m.fetch }));
import { storyRequest, useDiaryStories } from "@/hooks/useDiaryStories";
const list = (title = "Owned story") => ({
  stories: [{ id: "story", title }],
  counts: { active: 1, closed: 0 },
  dismissedDate: null,
});
const response = (data: any, status = 200) =>
  new Response(JSON.stringify(data), { status });
beforeEach(() => {
  vi.clearAllMocks();
  m.fetch.mockImplementation(async () => response(list()));
});
it("loads the authenticated account, refreshes on focus, and persists dismissal", async () => {
  const { result } = renderHook(() => useDiaryStories("owner"));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.active[0].title).toBe("Owned story");
  await act(async () => window.dispatchEvent(new Event("focus")));
  expect(m.fetch).toHaveBeenCalledTimes(2);
  m.fetch.mockResolvedValueOnce(response({ dismissedDate: "2026-10-18" }));
  await act(async () => result.current.dismiss());
  expect(result.current.dismissedDate).toBe("2026-10-18");
  expect(m.fetch).toHaveBeenLastCalledWith(
    "/api/stories/preferences",
    expect.objectContaining({ method: "POST" }),
  );
});
it("immediately hides old-account data and ignores responses arriving after account switch/logout", async () => {
  let resolve!: (value: Response) => void;
  m.fetch.mockImplementationOnce(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  const { result, rerender } = renderHook(
    ({ owner }) => useDiaryStories(owner),
    { initialProps: { owner: "a" as string | undefined } },
  );
  rerender({ owner: "b" });
  await waitFor(() => expect(result.current.loading).toBe(false));
  await act(async () => resolve(response(list("A private story"))));
  expect(result.current.active[0].title).toBe("Owned story");
  rerender({ owner: undefined });
  expect(result.current.active).toEqual([]);
  await act(async () => result.current.refresh());
  expect(result.current.loading).toBe(false);
});
it("the latest refresh wins over a delayed older one", async () => {
  const resolvers: Array<(v: Response) => void> = [];
  m.fetch.mockImplementation(() => new Promise((r) => resolvers.push(r)));
  const { result } = renderHook(() => useDiaryStories("owner"));
  let latest!: Promise<void>;
  act(() => {
    latest = result.current.refresh();
  });
  await act(async () => {
    resolvers[1](response(list("Newest")));
    await latest;
  });
  await act(async () => resolvers[0](response(list("Outdated"))));
  expect(result.current.active[0].title).toBe("Newest");
});
it("does not turn service errors or malformed responses into an empty success", async () => {
  m.fetch.mockResolvedValueOnce(
    response({ error: "Servicio no disponible" }, 500),
  );
  const { result } = renderHook(() => useDiaryStories("owner"));
  await waitFor(() =>
    expect(result.current.error).toBe("Servicio no disponible"),
  );
  m.fetch.mockResolvedValueOnce(response({ unexpected: true }));
  await act(async () => result.current.refresh());
  expect(result.current.error).toContain("No se pudieron cargar");
  m.fetch.mockResolvedValueOnce(response(list()));
  await act(async () => result.current.refresh());
  expect(result.current.error).toBeNull();
});
it("handles malformed JSON, missing errors, no user and unmounted replies safely", async () => {
  m.fetch.mockResolvedValueOnce(new Response("not JSON", { status: 500 }));
  await expect(storyRequest("/api/stories")).rejects.toThrow(
    "No se pudieron cargar",
  );
  m.fetch.mockResolvedValueOnce(response(null));
  await expect(storyRequest("/api/stories")).rejects.toThrow();
  const { result, unmount } = renderHook(() => useDiaryStories());
  await act(async () => result.current.dismiss());
  expect(result.current.active).toEqual([]);
  unmount();
  let resolve!: (r: Response) => void;
  m.fetch.mockImplementationOnce(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  const next = renderHook(() => useDiaryStories("owner"));
  next.unmount();
  await act(async () => resolve(response(list())));
});
