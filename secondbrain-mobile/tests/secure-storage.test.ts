import { expect, it, vi } from "vitest";
import { createSecureStorage } from "../src/lib/secure-storage";
function setup() {
  const values = new Map<string, string>();
  const store = {
    getItemAsync: vi.fn(async (key: string) => values.get(key) ?? null),
    setItemAsync: vi.fn(async (key: string, value: string) => {
      values.set(key, value);
    }),
    deleteItemAsync: vi.fn(async (key: string) => {
      values.delete(key);
    }),
  };
  let generation = 0;
  return {
    values,
    store,
    storage: createSecureStorage(store, () => `generation-${++generation}`),
  };
}
it("round-trips a long Unicode auth session in small secure chunks", async () => {
  const { storage, store } = setup();
  const session = JSON.stringify({
    token: "abc".repeat(4000),
    name: "María 👩🏽‍💻".repeat(40),
  });
  await storage.setItem("auth", session);
  expect(await storage.getItem("auth")).toBe(session);
  for (const [key, value] of store.setItemAsync.mock.calls)
    if (key !== "auth") expect(Buffer.byteLength(value)).toBeLessThan(2000);
});
it("deletes every previous chunk on session replacement and logout", async () => {
  const { storage, values } = setup();
  await storage.setItem("auth", "a".repeat(2000));
  await storage.setItem("auth", "new");
  expect([...values.keys()].some((key) => key.includes("generation-1"))).toBe(
    false,
  );
  expect(await storage.getItem("auth")).toBe("new");
  await storage.removeItem("auth");
  expect(values.size).toBe(0);
  expect(await storage.getItem("auth")).toBeNull();
});
it("retains the old session when a chunk write fails", async () => {
  const { storage, store, values } = setup();
  await storage.setItem("auth", "previous");
  store.setItemAsync.mockRejectedValueOnce(new Error("Keychain unavailable"));
  await expect(storage.setItem("auth", "next")).rejects.toThrow(
    "Keychain unavailable",
  );
  expect(await storage.getItem("auth")).toBe("previous");
  expect([...values.keys()].some((key) => key.includes("generation-2"))).toBe(
    false,
  );
});
it("does not restore a partial or corrupted session", async () => {
  const { storage, values } = setup();
  await storage.setItem("auth", "a".repeat(800));
  values.delete("auth.generation-1.1");
  expect(await storage.getItem("auth")).toBeNull();
  values.set("auth", "{broken");
  expect(await storage.getItem("auth")).toBeNull();
});
