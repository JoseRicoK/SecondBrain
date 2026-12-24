import { beforeEach, expect, it, vi } from "vitest";
import { ensureMobileProfile } from "../src/lib/profile";
const user = {
  id: "owner",
  email: "owner@example.invalid",
  user_metadata: { full_name: "Owner", admin: true },
  app_metadata: { providers: ["google"] },
};
let query: any;
let client: any;
beforeEach(() => {
  query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    maybeSingle: vi
      .fn()
      .mockResolvedValue({ data: { uid: "owner" }, error: null }),
    insert: vi.fn(() => query),
    abortSignal: vi.fn(() => query),
  };
  client = {
    from: vi.fn(() => query),
    auth: {
      getSession: vi
        .fn()
        .mockResolvedValue({
          data: { session: { user: { id: "owner" } } },
          error: null,
        }),
    },
  };
});
it("reads the owner key and preserves existing profile content", async () => {
  await ensureMobileProfile(client, user, new AbortController().signal);
  expect(query.eq).toHaveBeenCalledWith("uid", "owner");
  expect(query.insert).not.toHaveBeenCalled();
});
it("creates only basic owner identity fields, leaving billing and privilege defaults to the database", async () => {
  query.maybeSingle.mockResolvedValue({ data: null, error: null });
  query.abortSignal.mockImplementation(() =>
    query.insert.mock.calls.length ? Promise.resolve({ error: null }) : query,
  );
  await ensureMobileProfile(client, user, new AbortController().signal);
  expect(query.insert).toHaveBeenCalledWith({
    uid: "owner",
    email: user.email,
    display_name: "Owner",
    is_google_user: true,
  });
});
it("rejects a changed session before a profile write", async () => {
  query.maybeSingle.mockResolvedValue({ data: null, error: null });
  client.auth.getSession
    .mockResolvedValueOnce({
      data: { session: { user: { id: "owner" } } },
      error: null,
    })
    .mockResolvedValueOnce({
      data: { session: { user: { id: "other" } } },
      error: null,
    });
  await expect(
    ensureMobileProfile(client, user, new AbortController().signal),
  ).rejects.toThrow("La sesión ha cambiado");
  expect(query.insert).not.toHaveBeenCalled();
});
it("does not create a profile after a failed read or aborted operation", async () => {
  query.maybeSingle.mockResolvedValue({
    data: null,
    error: { message: "unavailable" },
  });
  await expect(
    ensureMobileProfile(client, user, new AbortController().signal),
  ).rejects.toThrow("No se pudo preparar");
  expect(query.insert).not.toHaveBeenCalled();
  const controller = new AbortController();
  controller.abort();
  await expect(
    ensureMobileProfile(client, user, controller.signal),
  ).rejects.toThrow("Sesión cancelada");
});
