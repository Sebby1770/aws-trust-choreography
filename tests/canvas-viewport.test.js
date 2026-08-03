import { describe, expect, it } from "vitest";
import {
  fitViewport,
  normalizeViewport,
  screenToWorld,
  worldToScreen,
  zoomAt,
} from "../src/canvas-viewport.js";

describe("normalizeViewport", () => {
  it("returns the identity viewport for missing or malformed input", () => {
    expect(normalizeViewport()).toEqual({ zoom: 1, panX: 0, panY: 0 });
    expect(normalizeViewport(null)).toEqual({ zoom: 1, panX: 0, panY: 0 });
    expect(normalizeViewport({ zoom: Number.NaN, panX: Infinity, panY: undefined })).toEqual({
      zoom: 1,
      panX: 0,
      panY: 0,
    });
  });

  it("clamps zoom and pan to the supported range", () => {
    expect(normalizeViewport({ zoom: 8, panX: -9, panY: 4 })).toEqual({
      zoom: 2,
      panX: -1.5,
      panY: 1.5,
    });
    expect(normalizeViewport({ zoom: -2, panX: 0.25, panY: -0.75 })).toEqual({
      zoom: 0.5,
      panX: 0.25,
      panY: -0.75,
    });
  });

  it("accepts finite numeric strings without mutating the source", () => {
    const source = { zoom: "1.25", panX: "0.2", panY: "-0.4" };
    const before = structuredClone(source);
    expect(normalizeViewport(source)).toEqual({ zoom: 1.25, panX: 0.2, panY: -0.4 });
    expect(source).toEqual(before);
  });
});

describe("viewport coordinate transforms", () => {
  it("uses the identity transform at the default viewport", () => {
    const point = { x: 0.18, y: 0.82 };
    expect(worldToScreen(point)).toEqual(point);
    expect(screenToWorld(point)).toEqual(point);
  });

  it("zooms around the canvas centre and then applies pan", () => {
    const viewport = { zoom: 2, panX: 0.1, panY: -0.2 };
    expect(worldToScreen({ x: 0.25, y: 0.75 }, viewport)).toEqual({ x: 0.1, y: 0.8 });
    expect(screenToWorld({ x: 0.1, y: 0.8 }, viewport)).toEqual({ x: 0.25, y: 0.75 });
  });

  it("round-trips deterministic points across multiple viewports", () => {
    const points = [
      { x: 0, y: 0 },
      { x: 0.375, y: 0.625 },
      { x: 1, y: 1 },
    ];
    const viewports = [
      { zoom: 0.5, panX: -0.4, panY: 0.3 },
      { zoom: 1, panX: 0, panY: 0 },
      { zoom: 1.75, panX: 0.6, panY: -0.8 },
    ];

    viewports.forEach((viewport) => {
      points.forEach((point) => {
        const restored = screenToWorld(worldToScreen(point, viewport), viewport);
        expect(restored.x).toBeCloseTo(point.x, 12);
        expect(restored.y).toBeCloseTo(point.y, 12);
      });
    });
  });

  it("does not mutate points or viewport values", () => {
    const point = { x: 0.3, y: 0.7 };
    const viewport = { zoom: 1.4, panX: 0.2, panY: -0.1 };
    const pointBefore = structuredClone(point);
    const viewportBefore = structuredClone(viewport);
    screenToWorld(worldToScreen(point, viewport), viewport);
    expect(point).toEqual(pointBefore);
    expect(viewport).toEqual(viewportBefore);
  });
});

describe("zoomAt", () => {
  it("preserves the world point beneath an off-centre anchor", () => {
    const viewport = { zoom: 0.8, panX: 0.12, panY: -0.18 };
    const anchor = { x: 0.2, y: 0.85 };
    const before = screenToWorld(anchor, viewport);
    const next = zoomAt(viewport, 1.7, anchor);
    const after = screenToWorld(anchor, next);

    expect(next.zoom).toBe(1.7);
    expect(after.x).toBeCloseTo(before.x, 12);
    expect(after.y).toBeCloseTo(before.y, 12);
  });

  it("keeps the centre fixed when zooming around the centre", () => {
    expect(zoomAt({ zoom: 1, panX: 0, panY: 0 }, 2, { x: 0.5, y: 0.5 })).toEqual({
      zoom: 2,
      panX: 0,
      panY: 0,
    });
  });

  it("clamps requested zoom and final pan without mutating its inputs", () => {
    const viewport = { zoom: 2, panX: 1.5, panY: -1.5 };
    const anchor = { x: 1, y: 0 };
    const viewportBefore = structuredClone(viewport);
    const anchorBefore = structuredClone(anchor);
    const result = zoomAt(viewport, 10, anchor);

    expect(result.zoom).toBe(2);
    expect(result.panX).toBeGreaterThanOrEqual(-1.5);
    expect(result.panX).toBeLessThanOrEqual(1.5);
    expect(result.panY).toBeGreaterThanOrEqual(-1.5);
    expect(result.panY).toBeLessThanOrEqual(1.5);
    expect(viewport).toEqual(viewportBefore);
    expect(anchor).toEqual(anchorBefore);
  });
});

describe("fitViewport", () => {
  it("returns a centred identity viewport for no valid nodes", () => {
    expect(fitViewport()).toEqual({ zoom: 1, panX: 0, panY: 0 });
    expect(fitViewport([null, { x: "bad", y: 0.2 }])).toEqual({
      zoom: 1,
      panX: 0,
      panY: 0,
    });
  });

  it("centres a single node at maximum zoom", () => {
    const result = fitViewport([{ x: 0.25, y: 0.75 }]);
    expect(result).toEqual({ zoom: 2, panX: 0.5, panY: -0.5 });
    expect(worldToScreen({ x: 0.25, y: 0.75 }, result)).toEqual({ x: 0.5, y: 0.5 });
  });

  it("fits the limiting bounds exactly inside the requested padding", () => {
    const nodes = [
      { x: 0.1, y: 0.2 },
      { x: 0.9, y: 0.6 },
      { x: 0.5, y: 0.4 },
    ];
    const result = fitViewport(nodes, { padding: 0.1 });
    const left = worldToScreen(nodes[0], result);
    const right = worldToScreen(nodes[1], result);

    expect(result.zoom).toBeCloseTo(1, 12);
    expect(left.x).toBeCloseTo(0.1, 12);
    expect(right.x).toBeCloseTo(0.9, 12);
    expect((left.y + right.y) / 2).toBeCloseTo(0.5, 12);
  });

  it("honours custom zoom limits and normalizes reversed limits", () => {
    const compact = [
      { x: 0.48, y: 0.48 },
      { x: 0.52, y: 0.52 },
    ];
    expect(fitViewport(compact, { maximumZoom: 1.4 }).zoom).toBe(1.4);
    expect(fitViewport(compact, { minimumZoom: 1.6, maximumZoom: 1.2 }).zoom).toBe(1.6);

    const wide = [
      { x: 0, y: 0.5 },
      { x: 1, y: 0.5 },
    ];
    expect(fitViewport(wide, { padding: 0.4, minimumZoom: 0.75 }).zoom).toBe(0.75);
  });

  it("clamps finite node positions to normalized world bounds", () => {
    const result = fitViewport([
      { x: -4, y: 0.5 },
      { x: 8, y: 0.5 },
    ]);
    expect(result.zoom).toBeCloseTo(0.76, 12);
    expect(result.panX).toBe(0);
    expect(result.panY).toBe(0);
  });

  it("does not mutate source nodes or options", () => {
    const nodes = [
      { id: "a", x: 0.2, y: 0.3 },
      { id: "b", x: 0.8, y: 0.7 },
    ];
    const options = { padding: 0.2, minimumZoom: 0.6, maximumZoom: 1.8 };
    const nodesBefore = structuredClone(nodes);
    const optionsBefore = structuredClone(options);
    fitViewport(nodes, options);
    expect(nodes).toEqual(nodesBefore);
    expect(options).toEqual(optionsBefore);
  });
});
