// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import ChunkErrorHandler from "@/components/ChunkErrorHandler";
import { AuthWrapper } from "@/components/AuthWrapper";
vi.mock("@/contexts/SupabaseAuthContext", () => ({
  SupabaseAuthProvider: ({ children }: any) => children,
}));
beforeEach(() => vi.useFakeTimers());
it.each([
  "Loading chunk 42 failed",
  "webpack runtime failed",
  "timeout",
  "chunk missing",
])("schedules recovery for %s and removes listeners on unmount", (message) => {
  const remove = vi.spyOn(window, "removeEventListener");
  const { unmount } = render(<ChunkErrorHandler />);
  const event = new ErrorEvent("error", { message, cancelable: true });
  fireEvent(window, event);
  expect(event.defaultPrevented).toBe(true);
  expect(screen.getByText("🔄 Recargando aplicación...")).toBeVisible();
  expect(vi.getTimerCount()).toBe(1);
  unmount();
  expect(remove).toHaveBeenCalledWith("error", expect.any(Function), true);
  expect(remove).toHaveBeenCalledWith(
    "unhandledrejection",
    expect.any(Function),
    true,
  );
  screen.getByText("🔄 Recargando aplicación...").parentElement!.remove();
  vi.clearAllTimers();
});
it.each([
  "Loading chunk 42 failed",
  new Error("webpack failed"),
  Object.assign(new Error("missing"), { name: "ChunkLoadError" }),
])("recovers rejected chunk promises", (reason) => {
  const { unmount } = render(<ChunkErrorHandler />);
  const event = new Event("unhandledrejection", { cancelable: true });
  Object.defineProperty(event, "reason", { value: reason });
  fireEvent(window, event);
  expect(event.defaultPrevented).toBe(true);
  expect(vi.getTimerCount()).toBe(1);
  unmount();
  vi.clearAllTimers();
});
it("leaves unrelated application errors and rejections alone", () => {
  render(<ChunkErrorHandler />);
  const error = new ErrorEvent("error", {
    message: "Invalid form",
    cancelable: true,
  });
  fireEvent(window, error);
  const rejection = new Event("unhandledrejection", { cancelable: true });
  Object.defineProperty(rejection, "reason", {
    value: new Error("Invalid input"),
  });
  fireEvent(window, rejection);
  expect(error.defaultPrevented).toBe(false);
  expect(rejection.defaultPrevented).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});
it("auth wrapper renders children and catches component errors", () => {
  const { unmount } = render(
    <AuthWrapper>
      <p>Diario privado</p>
    </AuthWrapper>,
  );
  expect(screen.getByText("Diario privado")).toBeVisible();
  unmount();
  function Broken(): never {
    throw new Error("Invalid component");
  }
  render(
    <AuthWrapper>
      <Broken />
    </AuthWrapper>,
  );
  expect(screen.getByText("Cargando aplicación...")).toBeVisible();
  expect(vi.getTimerCount()).toBe(0);
});
