import { personLabel, type Connection, type PersonMetric } from "./statistics";

export const networkSearch = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es");
export type NetworkPoint = {
  person: PersonMetric;
  x: number;
  y: number;
  radius: number;
};

// Deterministic, bounded force layout: real co-mentions attract; circles repel.
// Full maps keep every UUID, including disconnected people and homonyms.
export function layoutPeople(
  people: PersonMetric[],
  connections: Connection[],
  focus = "",
) {
  const ordered = [...people].sort((a, b) => a.name.localeCompare(b.name));
  const side = Math.max(360, Math.ceil(Math.sqrt(people.length)) * 118);
  const middle = side / 2;
  const maxCount = Math.max(1, ...people.map((p) => p.count));
  const points: NetworkPoint[] = ordered.map((person, i) => {
    const angle = i * 2.399963229728653;
    const distance =
      Math.sqrt((i + 0.5) / Math.max(1, ordered.length)) * (middle - 60);
    return {
      person,
      x: middle + Math.cos(angle) * distance,
      y: middle + Math.sin(angle) * distance,
      radius: 24 + 11 * Math.sqrt(Math.max(0, person.count) / maxCount),
    };
  });
  const index = new Map(points.map((p, i) => [p.person.name, i]));
  const edges = connections.flatMap((c) => {
    const a = index.get(c.source),
      b = index.get(c.target);
    return a == null || b == null || a === b ? [] : [{ a, b, count: c.count }];
  });
  // Bound pairwise work on very large histories while retaining all nodes.
  const iterations = points.length > 180 ? 12 : 100;
  for (let step = 0; step < iterations; step++) {
    const moves = points.map((p) => ({
      x: (middle - p.x) * 0.014,
      y: (middle - p.y) * 0.014,
    }));
    for (let a = 0; a < points.length; a++) {
      const stop =
        points.length > 180 ? Math.min(points.length, a + 45) : points.length;
      for (let b = a + 1; b < stop; b++) {
        const dx = points[b].x - points[a].x,
          dy = points[b].y - points[a].y;
        const distance = Math.max(1, Math.hypot(dx, dy));
        const minimum = points[a].radius + points[b].radius + 44;
        const force = Math.min(
          14,
          1300 / (distance * distance) + Math.max(0, minimum - distance) * 0.22,
        );
        const fx = (dx / distance) * force,
          fy = (dy / distance) * force;
        moves[a].x -= fx;
        moves[a].y -= fy;
        moves[b].x += fx;
        moves[b].y += fy;
      }
    }
    for (const edge of edges) {
      const a = points[edge.a],
        b = points[edge.b];
      const dx = b.x - a.x,
        dy = b.y - a.y,
        distance = Math.max(1, Math.hypot(dx, dy));
      const target = a.radius + b.radius + 55;
      const force =
        (distance - target) *
        0.025 *
        Math.min(2, 1 + Math.log1p(edge.count) / 4);
      moves[edge.a].x += (dx / distance) * force;
      moves[edge.a].y += (dy / distance) * force;
      moves[edge.b].x -= (dx / distance) * force;
      moves[edge.b].y -= (dy / distance) * force;
    }
    points.forEach((p, i) => {
      if (p.person.name === focus) {
        p.x = middle;
        p.y = middle;
        return;
      }
      p.x = Math.max(58, Math.min(side - 58, p.x + moves[i].x));
      p.y = Math.max(58, Math.min(side - 70, p.y + moves[i].y));
    });
  }
  return { points, side };
}
export function filterNetwork(
  people: PersonMetric[],
  connections: Connection[],
  search: string,
  minimum: number,
) {
  const ids = new Set(people.map((p) => p.name));
  const links = connections.filter(
    (c) =>
      c.source !== c.target &&
      ids.has(c.source) &&
      ids.has(c.target) &&
      c.count >= minimum,
  );
  const connected = new Set(links.flatMap((c) => [c.source, c.target]));
  const query = networkSearch(search.trim());
  const matches = people.filter(
    (p) =>
      networkSearch(`${personLabel(p)} ${p.relationship || ""}`).includes(
        query,
      ) &&
      (minimum <= 1 || connected.has(p.name)),
  );
  return { people: matches, connections: links };
}

// Place edge counts away from circles, name labels and other count badges.
export function connectionBadges(
  points: NetworkPoint[],
  connections: Connection[],
  side = Infinity,
) {
  const byId = new Map(points.map((p) => [p.person.name, p]));
  const badges = new Map<string, { x: number; y: number }>();
  for (const edge of [...connections].sort(
    (a, b) => b.count - a.count || a.key.localeCompare(b.key),
  )) {
    const a = byId.get(edge.source),
      b = byId.get(edge.target);
    if (!a || !b) continue;
    const dx = b.x - a.x,
      dy = b.y - a.y,
      distance = Math.max(1, Math.hypot(dx, dy));
    const candidates = [0.5, 0.38, 0.62, 0.28, 0.72].flatMap((t) =>
      [0, 18, -18, 36, -36, 54, -54, 72, -72].map((offset) => ({
        x: a.x + dx * t - (dy / distance) * offset,
        y: a.y + dy * t + (dx / distance) * offset,
        offset,
      })),
    );
    const cost = (candidate: (typeof candidates)[number]) => {
      let penalty = Math.abs(candidate.offset) * 0.05;
      if (
        candidate.x < 18 ||
        candidate.y < 18 ||
        candidate.x > side - 18 ||
        candidate.y > side - 18
      )
        penalty += 100000;
      for (const p of points) {
        penalty +=
          Math.max(
            0,
            p.radius + 20 - Math.hypot(candidate.x - p.x, candidate.y - p.y),
          ) * 20;
        const labelWidth = Math.min(
          110,
          Math.max(48, personLabel(p.person).length * 6),
        );
        if (
          Math.abs(candidate.x - p.x) < labelWidth / 2 + 16 &&
          candidate.y > p.y + p.radius + 2 &&
          candidate.y < p.y + p.radius + 48
        )
          penalty += 400;
      }
      for (const badge of badges.values())
        penalty +=
          Math.max(
            0,
            36 - Math.hypot(candidate.x - badge.x, candidate.y - badge.y),
          ) * 15;
      return penalty;
    };
    const best = candidates
      .map((candidate) => ({ candidate, penalty: cost(candidate) }))
      .sort((a, b) => a.penalty - b.penalty)[0].candidate;
    badges.set(edge.key, { x: best.x, y: best.y });
  }
  return badges;
}
