import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import ts from "typescript";

// Exercise the installed Expo encoder that rejected the old native {uri} part.
// Native file bytes are synthetic; no microphone, account or provider is used.
const require = createRequire(import.meta.url);
const encoderSource = readFileSync(
  require.resolve("expo/src/winter/fetch/convertFormData.ts"),
  "utf8",
);
const compiled = ts.transpileModule(encoderSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
const exports: Record<string, Function> = {};
runInNewContext(compiled, {
  exports,
  require: () => ({
    blobToArrayBufferAsync: (blob: Blob) => blob.arrayBuffer(),
  }),
  Blob,
  Uint8Array,
  TextEncoder,
  Math,
});
const form = (part: unknown) => ({ entries: () => [["file", part]] });
describe("native audio multipart compatibility", () => {
  it("rejects the old URI-only upload and accepts the Expo File bytes interface", async () => {
    await expect(
      exports.convertFormDataAsync(
        form({
          uri: "file:///recording.m4a",
          name: "recording.m4a",
          type: "audio/mp4",
        }),
        "boundary",
      ),
    ).rejects.toThrow("Unsupported FormDataPart implementation");
    const bytes = new Uint8Array([65, 66, 67, 68]);
    const result = await exports.convertFormDataAsync(
      form({
        name: "recording.m4a",
        type: "audio/mp4",
        bytes: async () => bytes,
      }),
      "boundary",
    );
    const body = new TextDecoder().decode(result.body);
    expect(body).toContain('filename="recording.m4a"');
    expect(body).toContain("content-type: audio/mp4");
    expect(body).toContain("ABCD");
  });
});
