// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useDiaryAnalysis } from "@/hooks/useDiaryAnalysis";
const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/authenticated-fetch", () => ({ authenticatedFetch: request }));
const entry = {
  id: "entry",
  user_id: "owner",
  updated_at: "version-1",
  content: "draft",
} as any;
const reply = (status: string, generation = "g1") => ({
  ok: true,
  json: async () => ({
    analysis: { status, generation, error: null },
    entry: { ...entry, content: "saved" },
  }),
});
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
});
it("does not poll absent or differently owned entries", () => {
  const complete = vi.fn();
  const { rerender } = renderHook(
    ({ item }) => useDiaryAnalysis(item, "other", complete),
    { initialProps: { item: null as any } },
  );
  rerender({ item: entry });
  expect(request).not.toHaveBeenCalled();
});
it("polls pending jobs, notifies completed generations once and stops polling", async () => {
  request
    .mockResolvedValueOnce(reply("queued"))
    .mockResolvedValue(reply("done"));
  const complete = vi.fn();
  const { result } = renderHook(() =>
    useDiaryAnalysis(entry, "owner", complete),
  );
  await act(async () => {});
  expect(result.current.analysis?.status).toBe("queued");
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(complete).toHaveBeenCalledTimes(1);
  expect(result.current.analysis?.status).toBe("done");
  await act(async () => vi.advanceTimersByTimeAsync(30000));
  expect(request).toHaveBeenCalledTimes(2);
  await act(async () => result.current.restart());
  expect(complete).toHaveBeenCalledTimes(1);
});
it("pauses in hidden tabs and resumes without consuming hidden attempts", async () => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  request.mockResolvedValue(reply("skipped"));
  const complete = vi.fn();
  renderHook(() => useDiaryAnalysis(entry, "owner", complete));
  await act(async () => vi.advanceTimersByTimeAsync(10000));
  expect(request).not.toHaveBeenCalled();
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  await act(async () => vi.advanceTimersByTimeAsync(5000));
  expect(request).toHaveBeenCalledTimes(1);
  expect(complete).not.toHaveBeenCalled();
});
it("bounds repeated request failures to 100 attempts", async () => {
  request.mockResolvedValue({ ok: false });
  const complete = vi.fn();
  renderHook(() => useDiaryAnalysis(entry, "owner", complete));
  await act(async () => vi.advanceTimersByTimeAsync(310000));
  expect(request).toHaveBeenCalledTimes(100);
  expect(complete).not.toHaveBeenCalled();
});
it("aborts and ignores replies for the old date/account", async () => {
  let resolve!: (value: any) => void;
  request.mockImplementationOnce(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  const complete = vi.fn();
  const { result, rerender } = renderHook(
    ({ owner }) => useDiaryAnalysis(entry, owner, complete),
    { initialProps: { owner: "owner" } },
  );
  const signal = request.mock.calls[0][1].signal;
  rerender({ owner: "other" });
  expect(signal.aborted).toBe(true);
  await act(async () => resolve(reply("done")));
  expect(complete).not.toHaveBeenCalled();
  expect(result.current.analysis).toBeNull();
});
it("unmount clears pending poll timer and aborts current request", async () => {
  request.mockResolvedValue(reply("processing"));
  const complete = vi.fn();
  const { unmount } = renderHook(() =>
    useDiaryAnalysis(entry, "owner", complete),
  );
  await act(async () => {});
  const signal = request.mock.calls[0][1].signal;
  unmount();
  await act(async () => vi.advanceTimersByTimeAsync(10000));
  expect(signal.aborted).toBe(true);
  expect(request).toHaveBeenCalledTimes(1);
});
