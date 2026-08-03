/**
 * Pure precision-layout helpers for AWS Flow Studio.
 *
 * Nodes use normalized world coordinates so these operations stay independent
 * of the current canvas size, zoom, and pan.
 */

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function selectedSet(ids) {
  return new Set(Array.isArray(ids) ? ids.filter(Boolean) : []);
}

function selectedNodes(nodes, ids) {
  const selected = selectedSet(ids);
  return (Array.isArray(nodes) ? nodes : []).filter((node) => selected.has(node.id));
}

/** Clamp one shared drag delta so a multi-selection never compresses at an edge. */
export function boundedGroupDelta(
  nodes,
  ids,
  dx = 0,
  dy = 0,
  { minX = 0.04, maxX = 0.96, minY = 0.06, maxY = 0.94 } = {}
) {
  const items = selectedNodes(nodes, ids);
  if (!items.length) return { dx: 0, dy: 0 };
  const left = Math.min(...items.map((node) => node.x));
  const right = Math.max(...items.map((node) => node.x));
  const top = Math.min(...items.map((node) => node.y));
  const bottom = Math.max(...items.map((node) => node.y));
  return {
    dx: clamp(Number(dx) || 0, minX - left, maxX - right),
    dy: clamp(Number(dy) || 0, minY - top, maxY - bottom),
  };
}

/** Return IDs whose normalized bounds intersect a normalized rectangle. */
export function nodesInRect(nodes, rect = {}, { halfWidth = 0, halfHeight = 0 } = {}) {
  const left = Math.min(Number(rect.x1) || 0, Number(rect.x2) || 0);
  const right = Math.max(Number(rect.x1) || 0, Number(rect.x2) || 0);
  const top = Math.min(Number(rect.y1) || 0, Number(rect.y2) || 0);
  const bottom = Math.max(Number(rect.y1) || 0, Number(rect.y2) || 0);
  return (Array.isArray(nodes) ? nodes : [])
    .filter(
      (node) =>
        node.x + halfWidth >= left &&
        node.x - halfWidth <= right &&
        node.y + halfHeight >= top &&
        node.y - halfHeight <= bottom
    )
    .map((node) => node.id);
}

/** Move selected nodes while keeping every node inside the editable world. */
export function nudgeNodes(nodes, ids, dx = 0, dy = 0) {
  const selected = selectedSet(ids);
  return (Array.isArray(nodes) ? nodes : []).map((node) =>
    selected.has(node.id)
      ? {
          ...node,
          x: clamp(node.x + dx, 0.04, 0.96),
          y: clamp(node.y + dy, 0.06, 0.94),
        }
      : node
  );
}

/** Align selected node centres to a shared edge or axis. */
export function alignNodes(nodes, ids, alignment) {
  const items = selectedNodes(nodes, ids);
  if (items.length < 2) return Array.isArray(nodes) ? [...nodes] : [];

  const xs = items.map((node) => node.x);
  const ys = items.map((node) => node.y);
  const target = {
    left: Math.min(...xs),
    center: xs.reduce((sum, value) => sum + value, 0) / xs.length,
    right: Math.max(...xs),
    top: Math.min(...ys),
    middle: ys.reduce((sum, value) => sum + value, 0) / ys.length,
    bottom: Math.max(...ys),
  }[alignment];
  if (!Number.isFinite(target)) return [...nodes];

  const horizontal = ["left", "center", "right"].includes(alignment);
  const selected = selectedSet(ids);
  return nodes.map((node) =>
    selected.has(node.id) ? { ...node, [horizontal ? "x" : "y"]: clamp(target, 0.04, 0.96) } : node
  );
}

/** Evenly distribute three or more selected node centres across their current span. */
export function distributeNodes(nodes, ids, axis = "x") {
  const coordinate = axis === "y" ? "y" : "x";
  const items = selectedNodes(nodes, ids).sort(
    (left, right) => left[coordinate] - right[coordinate] || left.id.localeCompare(right.id)
  );
  if (items.length < 3) return Array.isArray(nodes) ? [...nodes] : [];
  const start = items[0][coordinate];
  const end = items.at(-1)[coordinate];
  const step = (end - start) / (items.length - 1);
  const positions = new Map(items.map((node, index) => [node.id, start + step * index]));
  return nodes.map((node) =>
    positions.has(node.id) ? { ...node, [coordinate]: positions.get(node.id) } : node
  );
}
