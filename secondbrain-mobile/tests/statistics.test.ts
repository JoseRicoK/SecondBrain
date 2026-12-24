import { describe, expect, it } from "vitest";
import {
  distribution,
  graphPositions,
  pointLabel,
  type PersonMetric,
} from "../src/lib/statistics";
describe("statistics presentation contracts", () => {
  it("preserves zeros and unknowns, and rounds shares to exactly 100", () => {
    const result = distribution({
      happiness: 1,
      tranquility: 1,
      neutral: null,
      stress: 1,
      sadness: 0,
    });
    expect(result.total).toBe(3);
    expect(result.partial).toBe(true);
    expect(result.shares.neutral).toBeNull();
    expect(result.shares.sadness).toBe(0);
    expect(
      Object.values(result.shares).reduce<number>(
        (sum, v) => sum + (v || 0),
        0,
      ),
    ).toBeCloseTo(100, 10);
  });
  it("does not assign neutral to an empty or zero-total analysis", () => {
    expect(
      distribution({
        happiness: 0,
        tranquility: 0,
        neutral: 0,
        stress: 0,
        sadness: 0,
      }).shares,
    ).toEqual({
      happiness: null,
      tranquility: null,
      neutral: null,
      stress: null,
      sadness: null,
    });
  });
  it("rejects invalid intensities from the denominator", () => {
    expect(
      distribution({ happiness: NaN, stress: -1, neutral: 101, sadness: 10 })
        .shares.sadness,
    ).toBe(100);
  });
  it("labels multi-entry averages with their actual interval and sample count", () => {
    expect(
      pointLabel({
        date: "2026-01-02",
        startDate: "2026-01-02",
        endDate: "2026-01-08",
        samples: 3,
        entries: 3,
        timestamp: 0,
      }),
    ).toBe("2026-01-02 – 2026-01-08 · media de 3 entradas");
  });
  it("never truncates the complete graph and puts the selected person in the centre", () => {
    const people = Array.from({ length: 35 }, (_, i) => ({
      name: String(i),
      count: i,
    })) as PersonMetric[];
    const graph = graphPositions(people, "18");
    expect(graph).toHaveLength(35);
    expect(graph[0]).toMatchObject({ person: { name: "18" }, x: 180, y: 180 });
    expect(new Set(graph.map((p) => `${p.x}:${p.y}`)).size).toBe(35);
  });
});
