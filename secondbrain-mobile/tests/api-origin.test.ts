import { describe, expect, it } from "vitest";
import { resolveApiOrigin } from "../src/lib/api-origin";
describe("development API origin", () => {
  it("keeps each physical-phone server reachable instead of pointing to the phone's localhost", () => {
    for (const port of [8082, 8086])
      expect(
        resolveApiOrigin({
          development: true,
          metroHost: `192.168.1.45:${port}`,
          configured: "http://127.0.0.1:3002",
        }),
      ).toBe(`http://192.168.1.45:${port}`);
  });
  it("uses the browser proxy and supports simulator and IPv6 hosts", () => {
    expect(
      resolveApiOrigin({
        development: true,
        webOrigin: "http://localhost:8082",
        metroHost: "192.168.1.45:8082",
      }),
    ).toBe("http://localhost:8082");
    expect(
      resolveApiOrigin({ development: true, metroHost: "localhost:8084" }),
    ).toBe("http://localhost:8084");
    expect(
      resolveApiOrigin({ development: true, metroHost: "[::1]:8084" }),
    ).toBe("http://[::1]:8084");
  });
  it("never uses development hosts for production", () => {
    expect(
      resolveApiOrigin({
        development: false,
        webOrigin: "http://localhost:8082",
        metroHost: "192.168.1.45:8086",
      }),
    ).toBe("https://app.lumadiary.com");
    expect(
      resolveApiOrigin({
        development: false,
        metroHost: "192.168.1.45:8086",
        configured: "https://preview.example.test",
      }),
    ).toBe("https://preview.example.test");
  });
});
