// @vitest-environment jsdom
/* global document, DOMParser, window */

import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AWS_ICON_CATALOG, AWS_ICON_CATALOG_META } from "../assets/aws-icons/catalog.js";
import { initFlowStudio } from "../src/flow-studio.js";

function shortcut(key, options = {}) {
  window.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, ...options }));
}

describe("AWS Flow Studio professional canvas interactions", () => {
  beforeEach(() => {
    const html = readFileSync("index.html", "utf8");
    const parsed = new DOMParser().parseFromString(html, "text/html");
    document.body.innerHTML = parsed.body.innerHTML;
    window.localStorage.clear();
    window.requestAnimationFrame = vi.fn((callback) => window.setTimeout(callback, 0));
    window.cancelAnimationFrame = vi.fn((id) => window.clearTimeout(id));
    document.querySelector("[data-view='home']")?.classList.remove("is-active");
    document.querySelector("[data-view='studio']")?.classList.add("is-active");
    const canvas = document.querySelector("#flowCanvas");
    canvas.getBoundingClientRect = () => ({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 1200,
      bottom: 700,
      width: 1200,
      height: 700,
      toJSON() {},
    });
    const minimap = document.querySelector("#flowMinimap");
    minimap.getBoundingClientRect = () => ({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 160,
      bottom: 92,
      width: 160,
      height: 92,
      toJSON() {},
    });
  });

  it("selects, duplicates, aligns, and lenses a complete architecture", () => {
    const studio = initFlowStudio(AWS_ICON_CATALOG, AWS_ICON_CATALOG_META);
    const initial = studio.getState();

    shortcut("a", { metaKey: true });
    expect(document.querySelectorAll(".flow-node.is-selected")).toHaveLength(initial.nodes.length);
    expect(document.querySelector("#flowSelectionLabel").textContent).toContain(
      `${initial.nodes.length} services`
    );

    shortcut("d", { metaKey: true });
    const duplicated = studio.getState();
    expect(duplicated.nodes).toHaveLength(initial.nodes.length * 2);
    expect(duplicated.connections).toHaveLength(initial.connections.length * 2);

    document.querySelector("#flowAlignRowButton").click();
    const selectedY = [...document.querySelectorAll(".flow-node.is-selected")].map((node) =>
      Number.parseFloat(node.style.top)
    );
    expect(new Set(selectedY.map((value) => value.toFixed(5))).size).toBe(1);

    document.querySelector('[data-flow-lens="trust"]').click();
    expect(document.querySelector(".flow-studio").dataset.flowLens).toBe("trust");
    expect(document.querySelectorAll(".flow-node-lens-badge")).toHaveLength(
      duplicated.nodes.length
    );
    expect(document.querySelectorAll(".flow-node-port")).toHaveLength(duplicated.nodes.length);
  });

  it("keeps nodes and connectors synchronized through real viewport zoom", async () => {
    const studio = initFlowStudio(AWS_ICON_CATALOG, AWS_ICON_CATALOG_META);
    const firstPath = document.querySelector(".flow-connection").getAttribute("d");
    const nodePositions = studio.getState().nodes.map(({ id, x, y }) => ({ id, x, y }));

    const zoom = document.querySelector("#flowZoom");
    zoom.value = "2";
    zoom.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 1));

    expect(document.querySelector("#flowZoomLevel").textContent).toBe("200%");
    expect(document.querySelector(".flow-connection").getAttribute("d")).not.toBe(firstPath);
    expect(studio.getState().nodes.map(({ id, x, y }) => ({ id, x, y }))).toEqual(nodePositions);
    expect(document.querySelector(".flow-minimap-viewport")).not.toBeNull();
  });

  it("provides keyboard modes, copy/paste, and escape-to-clear", () => {
    const studio = initFlowStudio(AWS_ICON_CATALOG, AWS_ICON_CATALOG_META);
    const initialCount = studio.getState().nodes.length;

    shortcut("h");
    expect(document.querySelector(".flow-studio").dataset.flowMode).toBe("pan");
    shortcut("v");
    shortcut("a", { ctrlKey: true });
    shortcut("c", { ctrlKey: true });
    shortcut("v", { ctrlKey: true });
    expect(studio.getState().nodes).toHaveLength(initialCount * 2);

    shortcut("Escape");
    expect(document.querySelectorAll(".flow-node.is-selected")).toHaveLength(0);
    expect(document.querySelector("#flowSelectionBar").hidden).toBe(true);
  });

  it("opens the roomy component library when its search shortcut is used", () => {
    initFlowStudio(AWS_ICON_CATALOG, AWS_ICON_CATALOG_META);
    const root = document.querySelector(".flow-studio");
    const focusButton = document.querySelector("#flowFocusButton");
    const exitFocus = vi.fn(() => root.classList.remove("is-focus-mode"));
    focusButton.addEventListener("click", exitFocus, { once: true });
    root.classList.add("is-library-collapsed", "is-focus-mode");

    shortcut("/");

    expect(exitFocus).toHaveBeenCalledOnce();
    expect(root.classList.contains("is-focus-mode")).toBe(false);
    expect(root.classList.contains("is-library-collapsed")).toBe(false);
    expect(document.activeElement.id).toBe("flowIconSearch");
    const firstIcon = document.querySelector(".flow-icon-tile");
    expect(firstIcon.getAttribute("aria-label")).toMatch(/^Add /);
    expect(firstIcon.querySelector("span").textContent).not.toMatch(/^(Amazon|AWS) /);
  });

  it("keeps the primary toolbar concise and groups secondary canvas tools", () => {
    const primary = document.querySelector(".flow-toolbar-scroll");
    const more = document.querySelector(".flow-more-menu");

    expect(primary.querySelectorAll("[data-flow-mode]")).toHaveLength(2);
    expect(primary.querySelector('[data-flow-mode="select"]')).not.toBeNull();
    expect(primary.querySelector('[data-flow-mode="connect"]')).not.toBeNull();
    expect(more.querySelector('[data-flow-mode="pan"]')).not.toBeNull();
    expect(more.querySelector("#flowAutoLayoutButton")).not.toBeNull();
    expect(more.querySelector("#flowDeleteButton")).not.toBeNull();
    expect(document.querySelector("#flowInspectorToggle")).toBeNull();
    expect(document.querySelectorAll('[aria-controls="flowInspector"]')).toHaveLength(1);
  });

  it("creates a trust path by dragging a node connection handle", () => {
    const studio = initFlowStudio(AWS_ICON_CATALOG, AWS_ICON_CATALOG_META);
    const initial = studio.getState();
    const source = document.querySelector(`[data-node-id="${initial.nodes[0].id}"]`);
    const target = document.querySelector(`[data-node-id="${initial.nodes.at(-1).id}"]`);
    const port = source.querySelector("[data-flow-port]");
    document.elementFromPoint = vi.fn(() => target);

    port.dispatchEvent(
      new window.MouseEvent("pointerdown", {
        bubbles: true,
        clientX: 120,
        clientY: 140,
        button: 0,
      })
    );
    document.querySelector("#flowNodeLayer").dispatchEvent(
      new window.MouseEvent("pointerup", {
        bubbles: true,
        clientX: 900,
        clientY: 560,
        button: 0,
      })
    );

    const updated = studio.getState();
    expect(updated.connections).toHaveLength(initial.connections.length + 1);
    expect(updated.connections.at(-1)).toMatchObject({
      from: initial.nodes[0].id,
      to: initial.nodes.at(-1).id,
      encrypted: true,
    });
    expect(document.querySelector("#flowSelectionLabel").textContent).toBe("Path selected");
  });
});
