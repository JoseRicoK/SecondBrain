import { describe, expect, it, vi } from "vitest";
import {
  callbackCode,
  createGoogleAuth,
  nativeAuthRedirect,
} from "../src/lib/google-auth";
function setup(
  result = { type: "success", url: `${nativeAuthRedirect}?code=owner-code` },
) {
  const auth = {
    signInWithOAuth: vi.fn().mockResolvedValue({
      data: {
        url: "https://example.supabase.co/auth/v1/authorize?provider=google",
      },
      error: null,
    }),
    exchangeCodeForSession: vi.fn().mockResolvedValue({
      data: { session: { user: { id: "owner" } } },
      error: null,
    }),
  };
  const open = vi.fn().mockResolvedValue(result);
  return { auth, open, flow: createGoogleAuth(auth, open) };
}
describe("Google PKCE flow", () => {
  it("uses the existing Google provider, fixed return and code exchange", async () => {
    const { auth, open, flow } = setup();
    await flow.signIn(nativeAuthRedirect);
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: nativeAuthRedirect,
        skipBrowserRedirect: true,
        queryParams: { prompt: "select_account" },
      },
    });
    expect(open).toHaveBeenCalledWith(
      expect.stringContaining("provider=google"),
      nativeAuthRedirect,
    );
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("owner-code");
  });
  it.each(["cancel", "dismiss"])(
    "leaves the user signed out on %s and allows retry",
    async (type) => {
      const { auth, open, flow } = setup({ type, url: "" });
      await flow.signIn(nativeAuthRedirect);
      expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
      await flow.signIn(nativeAuthRedirect);
      expect(open).toHaveBeenCalledTimes(2);
    },
  );
  it("deduplicates taps and duplicate code delivery", async () => {
    const { auth, flow } = setup();
    await Promise.all([
      flow.signIn(nativeAuthRedirect),
      flow.signIn(nativeAuthRedirect),
    ]);
    await flow.complete(
      `${nativeAuthRedirect}?code=owner-code`,
      nativeAuthRedirect,
    );
    expect(auth.signInWithOAuth).toHaveBeenCalledTimes(1);
    expect(auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
  });
  it.each([
    "https://evil.example/auth/callback?code=stolen",
    "lumadiary://auth/callback/other?code=stolen",
    "lumadiary://auth/callback.evil?code=stolen",
    "lumadiary://auth/callback?code=a&code=b",
    "lumadiary://auth/callback#access_token=unexpected",
    "lumadiary://auth/callback?code=",
    "lumadiary://auth/callback?error=access_denied&error_description=private-token",
  ])("rejects untrusted or failed callbacks: %s", async (url) => {
    const { auth, flow } = setup({ type: "success", url });
    await expect(flow.signIn(nativeAuthRedirect)).rejects.toThrow();
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });
  it("handles rejected or expired code exchange without exposing provider data", async () => {
    const { auth, flow } = setup();
    auth.exchangeCodeForSession.mockResolvedValueOnce({
      data: { session: null },
      error: { message: "private-provider-data" },
    });
    await expect(flow.signIn(nativeAuthRedirect)).rejects.toThrow(
      "No se pudo iniciar sesión con Google.",
    );
  });
  it("accepts only the exact browser origin and callback path", () => {
    expect(
      callbackCode(
        "http://localhost:8082/auth/callback?code=web-code",
        "http://localhost:8082/auth/callback",
      ),
    ).toBe("web-code");
    expect(() =>
      callbackCode(
        "http://localhost:8085/auth/callback?code=wrong",
        "http://localhost:8082/auth/callback",
      ),
    ).toThrow();
  });
});
