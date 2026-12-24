import { describe, expect, it } from "vitest";
import { filterNetwork, layoutPeople } from "../src/lib/people-network";
import type { PersonMetric, Connection } from "../src/lib/statistics";
const person = (name: string, displayName = name, count = 4) =>
  ({
    name,
    displayName,
    count,
    share: 10,
    firstDate: "2026-01-01",
    lastDate: "2026-01-03",
    dates: [],
  }) satisfies PersonMetric;
const link = (source: string, target: string, count = 3) =>
  ({
    key: `${source}:${target}`,
    source,
    target,
    count,
    dates: [],
  }) satisfies Connection;
describe("people network exploration", () => {
  it("preserves separate UUIDs for homonyms and disconnected people", () => {
    const people = [
      person("uuid-a", "Ana"),
      person("uuid-b", "Ana"),
      person("uuid-c", "José"),
    ];
    const graph = layoutPeople(people, [link("uuid-a", "uuid-b")], "uuid-b");
    expect(new Set(graph.points.map((p) => p.person.name)).size).toBe(3);
    expect(graph.points.find((p) => p.person.name === "uuid-b")).toMatchObject({
      x: graph.side / 2,
      y: graph.side / 2,
    });
    expect(
      graph.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)),
    ).toBe(true);
  });
  it("searches accented names and known relationships without inventing connections", () => {
    const people = [
      { ...person("a", "José"), relationship: "Compañero" },
      person("b", "Ana"),
      person("c", "Elena"),
    ];
    const connections = [
      link("a", "b", 5),
      link("b", "c", 1),
      link("a", "missing", 99),
      link("a", "a", 99),
    ];
    expect(
      filterNetwork(people, connections, "jose", 1).people.map((p) => p.name),
    ).toEqual(["a"]);
    expect(
      filterNetwork(people, connections, "companero", 1).people.map(
        (p) => p.name,
      ),
    ).toEqual(["a"]);
    const filtered = filterNetwork(people, connections, "", 2);
    expect(filtered.people.map((p) => p.name)).toEqual(["a", "b"]);
    expect(filtered.connections).toEqual([connections[0]]);
    expect(filterNetwork(people, connections, "", 6).people).toEqual([]);
  });
  it("retains a large complete map with finite bounded positions and stable order-independent layout", () => {
    const people = Array.from({ length: 220 }, (_, i) =>
      person(`id-${i}`, `Persona ${i}`, i + 1),
    );
    const connections = people
      .slice(1)
      .map((p, i) => link(people[i].name, p.name, (i % 5) + 1));
    const graph = layoutPeople(people, connections);
    expect(graph.points).toHaveLength(220);
    expect(
      graph.points.every(
        (p) =>
          p.x - p.radius >= 0 &&
          p.y - p.radius >= 0 &&
          p.x + p.radius <= graph.side &&
          p.y + p.radius < graph.side,
      ),
    ).toBe(true);
    expect(layoutPeople([...people].reverse(), connections)).toEqual(graph);
    expect(
      graph.points.find((p) => p.person.count === 220)!.radius,
    ).toBeGreaterThan(graph.points.find((p) => p.person.count === 1)!.radius);
  });
  it("renders empty and single-person histories without invalid coordinates", () => {
    expect(layoutPeople([], []).points).toEqual([]);
    const graph = layoutPeople([person("a")], [], "a");
    expect(graph.points[0]).toMatchObject({
      x: graph.side / 2,
      y: graph.side / 2,
    });
  });
});
