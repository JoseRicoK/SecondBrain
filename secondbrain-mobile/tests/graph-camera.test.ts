import { expect, it } from "vitest";
import {
  graphScreen,
  graphWorld,
  graphHit,
  graphRadius,
  relaxGraph,
  type GraphCamera,
} from "../src/lib/graph-camera";
const camera: GraphCamera = {
  width: 390,
  height: 700,
  side: 600,
  fit: 0.6,
  zoom: 2,
  x: 45,
  y: -20,
};
it("maps camera screen/world coordinates in both directions after zoom and pan", () => {
  for (const point of [
    { x: 0, y: 0 },
    { x: 350, y: 280 },
    { x: 900, y: -200 },
  ]) {
    const roundTrip = graphWorld(graphScreen(point, camera), camera);
    expect(roundTrip.x).toBeCloseTo(point.x);
    expect(roundTrip.y).toBeCloseTo(point.y);
  }
});
it("hit tests the actual node after camera movement, without scaling text-sized hit areas", () => {
  const positions = [
    { x: 100, y: 100 },
    { x: 400, y: 450 },
  ];
  expect(
    graphHit(graphScreen(positions[1], camera), positions, [30, 30], camera),
  ).toBe(1);
  expect(graphHit({ x: -5000, y: -5000 }, positions, [30, 30], camera)).toBe(
    -1,
  );
  expect(graphRadius(30, 8)).toBeLessThan(graphRadius(30, 1) * 2);
});
it("drag influence moves connected neighbours while preserving the dragged anchor and distant people", () => {
  const positions = [
    { x: 500, y: 500 },
    { x: 100, y: 100 },
    { x: 1200, y: 1200 },
  ];
  const anchor = { ...positions[0] },
    distant = { ...positions[2] };
  for (let i = 0; i < 40; i++) relaxGraph(positions, 0, [1], [30, 30, 30], 1);
  expect(positions[1].x).toBeGreaterThan(100);
  expect(positions[1].y).toBeGreaterThan(100);
  expect(positions[0]).toEqual(anchor);
  expect(positions[2]).toEqual(distant);
});
