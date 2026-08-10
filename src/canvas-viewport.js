/**
 * Pure geometry helpers for a normalized diagram viewport.
 *
 * World and screen coordinates use the same 0..1 coordinate space. A zero-pan
 * viewport keeps the world centre fixed while zooming, which makes `{ zoom: 1,
 * panX: 0, panY: 0 }` the identity transform.
 */

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2;
const MIN_PAN = -1.5;
const MAX_PAN = 1.5;
const DEFAULT_PADDING = 0.12;

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function canonicalZero(value) {
  return Object.is(value, -0) ? 0 : value;
}

function finiteNumber(value, fallback) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return fallback;
}

function normalizePoint(point) {
  const source = point && typeof point === "object" ? point : {};
  return {
    x: finiteNumber(source.x, 0),
    y: finiteNumber(source.y, 0),
  };
}

/** Clamp an untrusted viewport into the supported canvas range. */
export function normalizeViewport(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  return {
    zoom: clamp(finiteNumber(source.zoom, 1), MIN_ZOOM, MAX_ZOOM),
    panX: canonicalZero(clamp(finiteNumber(source.panX, 0), MIN_PAN, MAX_PAN)),
    panY: canonicalZero(clamp(finiteNumber(source.panY, 0), MIN_PAN, MAX_PAN)),
  };
}

/** Convert a normalized world point into normalized screen coordinates. */
export function worldToScreen(point, viewport) {
  const world = normalizePoint(point);
  const view = normalizeViewport(viewport);
  return {
    x: (world.x - 0.5) * view.zoom + 0.5 + view.panX,
    y: (world.y - 0.5) * view.zoom + 0.5 + view.panY,
  };
}

/** Convert a normalized screen point into normalized world coordinates. */
export function screenToWorld(point, viewport) {
  const screen = normalizePoint(point);
  const view = normalizeViewport(viewport);
  return {
    x: (screen.x - 0.5 - view.panX) / view.zoom + 0.5,
    y: (screen.y - 0.5 - view.panY) / view.zoom + 0.5,
  };
}

/**
 * Change zoom while preserving the world point beneath a normalized screen
 * anchor. Pan limits still take precedence at the extreme edge of the canvas.
 */
export function zoomAt(viewport, nextZoom, anchor) {
  const current = normalizeViewport(viewport);
  const screenAnchor = normalizePoint(anchor);
  const worldAnchor = screenToWorld(screenAnchor, current);
  const zoom = normalizeViewport({ ...current, zoom: nextZoom }).zoom;

  return normalizeViewport({
    zoom,
    panX: screenAnchor.x - 0.5 - (worldAnchor.x - 0.5) * zoom,
    panY: screenAnchor.y - 0.5 - (worldAnchor.y - 0.5) * zoom,
  });
}

/**
 * Fit finite node positions into the viewport with normalized screen padding.
 * Invalid nodes are ignored and the source array is never changed.
 */
export function fitViewport(
  nodes,
  { padding = DEFAULT_PADDING, minimumZoom = MIN_ZOOM, maximumZoom = MAX_ZOOM } = {}
) {
  const safePadding = clamp(finiteNumber(padding, DEFAULT_PADDING), 0, 0.49);
  const firstLimit = clamp(finiteNumber(minimumZoom, MIN_ZOOM), MIN_ZOOM, MAX_ZOOM);
  const secondLimit = clamp(finiteNumber(maximumZoom, MAX_ZOOM), MIN_ZOOM, MAX_ZOOM);
  const lowerZoom = Math.min(firstLimit, secondLimit);
  const upperZoom = Math.max(firstLimit, secondLimit);
  const positions = Array.isArray(nodes)
    ? nodes
        .filter(
          (node) =>
            node &&
            typeof node === "object" &&
            Number.isFinite(finiteNumber(node.x, Number.NaN)) &&
            Number.isFinite(finiteNumber(node.y, Number.NaN))
        )
        .map((node) => ({
          x: clamp(finiteNumber(node.x, 0), 0, 1),
          y: clamp(finiteNumber(node.y, 0), 0, 1),
        }))
    : [];

  if (!positions.length) {
    return normalizeViewport({ zoom: clamp(1, lowerZoom, upperZoom), panX: 0, panY: 0 });
  }

  const xs = positions.map((point) => point.x);
  const ys = positions.map((point) => point.y);
  const minimumX = Math.min(...xs);
  const maximumX = Math.max(...xs);
  const minimumY = Math.min(...ys);
  const maximumY = Math.max(...ys);
  const width = maximumX - minimumX;
  const height = maximumY - minimumY;
  const usableSpan = 1 - safePadding * 2;
  const horizontalZoom = width > 0 ? usableSpan / width : Number.POSITIVE_INFINITY;
  const verticalZoom = height > 0 ? usableSpan / height : Number.POSITIVE_INFINITY;
  const zoom = clamp(Math.min(horizontalZoom, verticalZoom), lowerZoom, upperZoom);
  const centreX = (minimumX + maximumX) / 2;
  const centreY = (minimumY + maximumY) / 2;

  return normalizeViewport({
    zoom,
    panX: -(centreX - 0.5) * zoom,
    panY: -(centreY - 0.5) * zoom,
  });
}
