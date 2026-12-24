import { expect, it, vi } from "vitest";
import { createAppleSignIn } from "../src/lib/apple-auth";
function setup() {
  const auth = {
    signInWithIdToken: vi.fn().mockResolvedValue({
      data: { session: { user: { id: "owner" } } },
      error: null,
    }),
    updateUser: vi.fn().mockResolvedValue({ data: {}, error: null }),
  };
  const authorize = vi.fn().mockResolvedValue({
    identityToken: "signed-apple-token",
    state: "raw-nonce",
    fullName: { givenName: "Test", familyName: "Owner" },
  });
  const hash = vi.fn().mockResolvedValue("sha256-nonce");
  return {
    auth,
    authorize,
    hash,
    signIn: createAppleSignIn({
      auth,
      authorize,
      hash,
      nonce: () => "raw-nonce",
    }),
  };
}
it("binds Apple's signed identity to a hashed nonce and verifies raw nonce through Supabase", async () => {
  const { auth, authorize, signIn } = setup();
  await signIn();
  expect(authorize).toHaveBeenCalledWith({
    nonce: "sha256-nonce",
    state: "raw-nonce",
  });
  expect(auth.signInWithIdToken).toHaveBeenCalledWith({
    provider: "apple",
    token: "signed-apple-token",
    nonce: "raw-nonce",
  });
  expect(auth.updateUser).toHaveBeenCalledWith({
    data: { full_name: "Test Owner" },
  });
});
it("rejects unexpected state before sending credentials to Supabase", async () => {
  const { auth, authorize, signIn } = setup();
  authorize.mockResolvedValue({ identityToken: "token", state: "wrong" });
  await expect(signIn()).rejects.toThrow();
  expect(auth.signInWithIdToken).not.toHaveBeenCalled();
});
it("cancels quietly and prevents double taps", async () => {
  const { auth, authorize, signIn } = setup();
  authorize.mockRejectedValue({ code: "ERR_REQUEST_CANCELED" });
  await Promise.all([signIn(), signIn()]);
  expect(authorize).toHaveBeenCalledTimes(1);
  expect(auth.signInWithIdToken).not.toHaveBeenCalled();
});
it("retains the session when optional Apple name persistence fails", async () => {
  const { auth, signIn } = setup();
  auth.updateUser.mockRejectedValue(new Error("network"));
  await expect(signIn()).resolves.toBeUndefined();
});
