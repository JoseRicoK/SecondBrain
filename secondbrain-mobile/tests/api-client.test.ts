import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApiClient, type ApiTransport } from "../src/lib/api-client";
const session = (id = "owner", token = "token") => ({
  data: { session: { user: { id }, access_token: token } },
  error: null,
});
const auth = { getSession: vi.fn(), refreshSession: vi.fn() };
const transport = vi.fn<ApiTransport>();
beforeEach(() => {
  auth.getSession.mockReset().mockResolvedValue(session());
  auth.refreshSession.mockReset();
  transport.mockReset();
});
describe("authenticated mobile API", () => {
  it("sends the bearer to the configured backend and preserves abort signals", async () => {
    transport.mockResolvedValue(Response.json({ ok: true }));
    const abort = new AbortController();
    const request = createApiClient(
      "https://app.lumadiary.com",
      auth,
      transport,
    );
    expect(
      await request("/api/diary", "owner", { signal: abort.signal }),
    ).toEqual({ ok: true });
    expect(transport.mock.calls[0][0]).toBe(
      "https://app.lumadiary.com/api/diary",
    );
    expect(
      new Headers(transport.mock.calls[0][1]?.headers).get("authorization"),
    ).toBe("Bearer token");
    expect(transport.mock.calls[0][1]?.signal).toBe(abort.signal);
  });
  it("rejects a request from an obsolete account before transport", async () => {
    auth.getSession.mockResolvedValue(session("other"));
    await expect(
      createApiClient(
        "https://app.lumadiary.com",
        auth,
        transport,
      )("/api/diary", "owner"),
    ).rejects.toMatchObject({ status: 401 });
    expect(transport).not.toHaveBeenCalled();
  });
  it("refreshes once on 401 with the same owner", async () => {
    transport
      .mockResolvedValueOnce(Response.json({}, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ saved: true }));
    auth.refreshSession.mockResolvedValue(session("owner", "fresh"));
    expect(
      await createApiClient(
        "https://app.lumadiary.com",
        auth,
        transport,
      )("/api/diary", "owner"),
    ).toEqual({ saved: true });
    expect(
      new Headers(transport.mock.calls[1][1]?.headers).get("authorization"),
    ).toBe("Bearer fresh");
    expect(auth.refreshSession).toHaveBeenCalledTimes(1);
  });
  it("never replays a write under another account after refresh", async () => {
    transport.mockResolvedValue(
      Response.json({ error: "Unauthorized" }, { status: 401 }),
    );
    auth.refreshSession.mockResolvedValue(session("other"));
    await expect(
      createApiClient("https://app.lumadiary.com", auth, transport)(
        "/api/diary",
        "owner",
        { method: "POST" },
      ),
    ).rejects.toMatchObject({ status: 401 });
    expect(transport).toHaveBeenCalledTimes(1);
  });
  it("discards a private response after account switch", async () => {
    auth.getSession
      .mockResolvedValueOnce(session())
      .mockResolvedValueOnce(session("other"));
    transport.mockResolvedValue(Response.json({ private: "old account" }));
    await expect(
      createApiClient(
        "https://app.lumadiary.com",
        auth,
        transport,
      )("/api/diary", "owner"),
    ).rejects.toMatchObject({ status: 401 });
  });
  it.each([403, 409, 429, 503])(
    "does not replay a rejection with status %i",
    async (status) => {
      transport.mockResolvedValue(
        Response.json({ error: "Error seguro del servidor" }, { status }),
      );
      await expect(
        createApiClient(
          "https://app.lumadiary.com",
          auth,
          transport,
        )("/api/diary", "owner"),
      ).rejects.toMatchObject({ message: "Error seguro del servidor", status });
      expect(auth.refreshSession).not.toHaveBeenCalled();
      expect(transport).toHaveBeenCalledTimes(1);
    },
  );
  it.each([
    "https://evil.invalid/api/diary",
    "//evil.invalid/api/diary",
    "/api/../outside",
    "/api/\\evil.invalid",
  ])("rejects unsafe endpoint %s", async (path) => {
    await expect(
      createApiClient(
        "https://app.lumadiary.com",
        auth,
        transport,
      )(path, "owner"),
    ).rejects.toThrow();
    expect(transport).not.toHaveBeenCalled();
  });
});
