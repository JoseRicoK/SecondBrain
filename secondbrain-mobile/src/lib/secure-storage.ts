type Store = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
};
// Auth sessions can exceed Keychain value limits. Commit a new generation only
// after every chunk succeeds, retaining the previous session on write failure.
export function createSecureStorage(store: Store, generation: () => string) {
  const readMeta = async (
    key: string,
  ): Promise<{ generation: string; count: number } | null> => {
    const value = await store.getItemAsync(key);
    if (!value) return null;
    try {
      const meta = JSON.parse(value);
      return typeof meta.generation === "string" &&
        /^[a-zA-Z0-9-]+$/.test(meta.generation) &&
        Number.isInteger(meta.count) &&
        meta.count > 0 &&
        meta.count <= 256
        ? meta
        : null;
    } catch {
      return null;
    }
  };
  const clear = async (
    key: string,
    meta: { generation: string; count: number } | null,
  ) => {
    if (meta)
      await Promise.all(
        Array.from({ length: meta.count }, (_, i) =>
          store.deleteItemAsync(`${key}.${meta.generation}.${i}`),
        ),
      );
  };
  return {
    async getItem(key: string) {
      const meta = await readMeta(key);
      if (!meta) return null;
      const chunks = await Promise.all(
        Array.from({ length: meta.count }, (_, i) =>
          store.getItemAsync(`${key}.${meta.generation}.${i}`),
        ),
      );
      return chunks.some((chunk) => chunk === null) ? null : chunks.join("");
    },
    async setItem(key: string, value: string) {
      const old = await readMeta(key);
      const chunks = value.match(/[\s\S]{1,400}/g) || [""];
      if (chunks.length > 256)
        throw new Error("La sesión es demasiado grande.");
      const meta = { generation: generation(), count: chunks.length };
      try {
        await Promise.all(
          chunks.map((chunk, i) =>
            store.setItemAsync(`${key}.${meta.generation}.${i}`, chunk),
          ),
        );
        await store.setItemAsync(key, JSON.stringify(meta));
      } catch (error) {
        await clear(key, meta).catch(() => {});
        throw error;
      }
      await clear(key, old).catch(() => {});
    },
    async removeItem(key: string) {
      const old = await readMeta(key);
      await store.deleteItemAsync(key);
      await clear(key, old);
    },
  };
}
