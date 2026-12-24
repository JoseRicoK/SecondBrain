// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useTransientNotice } from "../src/hooks/useTransientNotice";
afterEach(() => {
  vi.useRealTimers();
});
it("clears success messages after five seconds and restarts the timer for an identical new message", () => {
  vi.useFakeTimers();
  const { result } = renderHook(() => useTransientNotice());
  act(() => result.current[1]("Entrada guardada."));
  act(() => vi.advanceTimersByTime(4500));
  expect(result.current[0]).toBe("Entrada guardada.");
  act(() => result.current[1]("Entrada guardada."));
  act(() => vi.advanceTimersByTime(4999));
  expect(result.current[0]).toBe("Entrada guardada.");
  act(() => vi.advanceTimersByTime(1));
  expect(result.current[0]).toBeNull();
});
it("cleans up pending notices when the screen unmounts", () => {
  vi.useFakeTimers();
  const { result, unmount } = renderHook(() => useTransientNotice());
  act(() => result.current[1]("Guardado"));
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
