// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useDashboardResource } from "@/components/dashboard/useDashboardResource";
const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/authenticated-fetch", () => ({ authenticatedFetch: request }));
beforeEach(() => vi.clearAllMocks());
const response = (data: unknown, status = 200) => ({
  ok: status === 200,
  status,
  json: async () => data,
});
it("does not request a null resource", () => {
  const denied = vi.fn();
  const { result } = renderHook(() => useDashboardResource(null, 0, denied));
  expect(result.current).toMatchObject({
    data: null,
    loading: false,
    error: "",
  });
  expect(request).not.toHaveBeenCalled();
});
it("loads and retries a failed resource after revision changes", async () => {
  const denied = vi.fn();
  request
    .mockResolvedValueOnce(response({ error: "Servidor ocupado" }, 500))
    .mockResolvedValueOnce(response({ total: 4 }));
  const { result, rerender } = renderHook(
    ({ revision }) => useDashboardResource("/users", revision, denied),
    { initialProps: { revision: 0 } },
  );
  await waitFor(() => expect(result.current.error).toBe("Servidor ocupado"));
  expect(denied).not.toHaveBeenCalled();
  rerender({ revision: 1 });
  expect(result.current.data).toBeNull();
  await waitFor(() => expect(result.current.data).toEqual({ total: 4 }));
  expect(result.current.error).toBe("");
});
it.each([401, 403])("revokes access for status %s", async (status) => {
  request.mockResolvedValueOnce(response({}, status));
  const denied = vi.fn();
  const { result } = renderHook(() =>
    useDashboardResource("/users", 0, denied),
  );
  await waitFor(() => expect(denied).toHaveBeenCalledTimes(1));
  expect(result.current.data).toBeNull();
  expect(result.current.loading).toBe(false);
});
it("aborts a prior account request and ignores its late successful response", async () => {
  let resolveOld!: (data: any) => void;
  request
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOld = resolve;
        }),
    )
    .mockResolvedValueOnce(response({ owner: "new" }));
  const denied = vi.fn();
  const { result, rerender, unmount } = renderHook(
    ({ url }) => useDashboardResource(url, 0, denied),
    { initialProps: { url: "/old-account" } },
  );
  const signal = request.mock.calls[0][1].signal;
  rerender({ url: "/new-account" });
  expect(signal.aborted).toBe(true);
  expect(result.current.data).toBeNull();
  await waitFor(() => expect(result.current.data).toEqual({ owner: "new" }));
  await act(async () => resolveOld(response({ owner: "old" })));
  expect(result.current.data).toEqual({ owner: "new" });
  unmount();
  expect(request.mock.calls[1][1].signal.aborted).toBe(true);
});
it("ignores stale denied responses and clears data when disabled", async () => {
  let rejectOld!: (error: unknown) => void;
  request.mockImplementationOnce(
    () =>
      new Promise((_, reject) => {
        rejectOld = reject;
      }),
  );
  const denied = vi.fn();
  const { result, rerender } = renderHook(
    ({ url }: { url: string | null }) => useDashboardResource(url, 0, denied),
    { initialProps: { url: "/users" as string | null } },
  );
  rerender({ url: null });
  await act(async () => rejectOld(new Error("old failure")));
  expect(denied).not.toHaveBeenCalled();
  expect(result.current).toMatchObject({
    data: null,
    loading: false,
    error: "",
  });
});
it.each([new Error("Sin conexión"), "unstructured"])(
  "handles network rejection safely",
  async (error) => {
    request.mockRejectedValueOnce(error);
    const denied = vi.fn();
    const { result } = renderHook(() =>
      useDashboardResource("/users", 0, denied),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe(
      error instanceof Error
        ? error.message
        : "No se pudo cargar la información",
    );
    expect(denied).not.toHaveBeenCalled();
  },
);
