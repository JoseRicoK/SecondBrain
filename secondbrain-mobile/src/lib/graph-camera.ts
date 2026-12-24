export type GraphPosition = { x: number; y: number };
export type GraphCamera = {
  width: number;
  height: number;
  side: number;
  fit: number;
  zoom: number;
  x: number;
  y: number;
};
export function graphScreen(
  point: GraphPosition,
  camera: GraphCamera,
): GraphPosition {
  "worklet";
  const scale = camera.fit * camera.zoom;
  return {
    x: camera.width / 2 + camera.x + (point.x - camera.side / 2) * scale,
    y: camera.height / 2 + camera.y + (point.y - camera.side / 2) * scale,
  };
}
export function graphWorld(
  point: GraphPosition,
  camera: GraphCamera,
): GraphPosition {
  "worklet";
  const scale = Math.max(0.0001, camera.fit * camera.zoom);
  return {
    x: (point.x - camera.width / 2 - camera.x) / scale + camera.side / 2,
    y: (point.y - camera.height / 2 - camera.y) / scale + camera.side / 2,
  };
}
export function graphRadius(radius: number, zoom: number) {
  "worklet";
  return Math.max(7, Math.min(23, radius * 0.44 * Math.sqrt(zoom)));
}
export function graphHit(
  point: GraphPosition,
  positions: GraphPosition[],
  radii: number[],
  camera: GraphCamera,
) {
  "worklet";
  let best = -1,
    distance = Infinity;
  for (let i = 0; i < positions.length; i++) {
    const screen = graphScreen(positions[i], camera),
      d = Math.hypot(screen.x - point.x, screen.y - point.y);
    if (
      d <= Math.max(20, graphRadius(radii[i], camera.zoom) + 8) &&
      d < distance
    ) {
      best = i;
      distance = d;
    }
  }
  return best;
}
// A local spring response: moving one person influences their neighbours,
// while distant people stay stable. Positions exist only in this open map.
export function relaxGraph(
  positions: GraphPosition[],
  centre: number,
  neighbours: number[],
  radii: number[],
  strength: number,
) {
  "worklet";
  if (centre < 0 || !positions[centre]) return;
  const anchor = positions[centre];
  for (const index of neighbours) {
    if (index === centre || !positions[index]) continue;
    const p = positions[index],
      dx = anchor.x - p.x,
      dy = anchor.y - p.y,
      d = Math.max(1, Math.hypot(dx, dy));
    const target = radii[centre] + radii[index] + 85;
    const force = Math.max(-12, Math.min(12, (d - target) * 0.018)) * strength;
    p.x += (dx / d) * force;
    p.y += (dy / d) * force;
  }
}
