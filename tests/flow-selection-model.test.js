import { describe, expect, it } from "vitest";
import {
  alignNodes,
  boundedGroupDelta,
  distributeNodes,
  nodesInRect,
  nudgeNodes,
} from "../src/flow-selection-model.js";

const nodes = [
  { id: "a", x: 0.1, y: 0.2 },
  { id: "b", x: 0.4, y: 0.5 },
  { id: "c", x: 0.9, y: 0.8 },
  { id: "outside", x: 0.98, y: 0.98 },
];

describe("Flow Studio selection geometry", () => {
  it("selects node centres inside a rectangle regardless of drag direction", () => {
    expect(nodesInRect(nodes, { x1: 0.8, y1: 0.7, x2: 0.05, y2: 0.1 })).toEqual(["a", "b"]);
  });

  it("can select a node whose visible bounds intersect the marquee", () => {
    expect(
      nodesInRect(nodes, { x1: 0.43, y1: 0.45, x2: 0.48, y2: 0.55 }, { halfWidth: 0.04 })
    ).toEqual(["b"]);
  });

  it("nudges only selected nodes and keeps them inside the world", () => {
    const moved = nudgeNodes(nodes, ["a", "outside"], 0.1, 0.1);
    expect(moved.find((node) => node.id === "a").x).toBeCloseTo(0.2);
    expect(moved.find((node) => node.id === "a").y).toBeCloseTo(0.3);
    expect(moved.find((node) => node.id === "outside")).toMatchObject({ x: 0.96, y: 0.94 });
    expect(moved.find((node) => node.id === "b")).toBe(nodes[1]);
  });

  it("clamps one shared drag delta to preserve group spacing at an edge", () => {
    const delta = boundedGroupDelta(nodes, ["b", "c"], 0.4, -0.8);
    expect(delta.dx).toBeCloseTo(0.06);
    expect(delta.dy).toBeCloseTo(-0.44);
    expect(nodes[2].x - nodes[1].x).toBeCloseTo(0.5);
  });

  it("aligns selected nodes without mutating the input", () => {
    const aligned = alignNodes(nodes, ["a", "b", "c"], "middle");
    expect(aligned.slice(0, 3).map((node) => node.y)).toEqual([0.5, 0.5, 0.5]);
    expect(nodes[0].y).toBe(0.2);
  });

  it("distributes selected nodes deterministically", () => {
    const distributed = distributeNodes(nodes, ["a", "b", "c"], "x");
    expect(distributed.slice(0, 3).map((node) => node.x)).toEqual([0.1, 0.5, 0.9]);
  });
});
