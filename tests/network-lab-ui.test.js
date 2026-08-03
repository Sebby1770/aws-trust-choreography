// @vitest-environment jsdom
/* global document, DOMParser, window */

import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initNetworkLab } from "../src/network-lab.js";

describe("Network Lab spacious shell", () => {
  let lab;

  beforeEach(() => {
    const html = readFileSync("index.html", "utf8");
    const parsed = new DOMParser().parseFromString(html, "text/html");
    document.body.innerHTML = parsed.body.innerHTML;
    window.localStorage.clear();
    window.requestAnimationFrame = vi.fn((callback) => callback());
    window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn() });
    window.ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
    globalThis.ResizeObserver = window.ResizeObserver;
  });

  afterEach(() => lab?.destroy());

  it("starts with intelligence out of the way and opens it on demand", () => {
    lab = initNetworkLab();
    const root = document.querySelector("#networkLab");
    const toggle = document.querySelector("#networkInspectorToggle");

    expect(root.classList.contains("network-inspector-collapsed")).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");

    toggle.click();
    expect(root.classList.contains("network-inspector-collapsed")).toBe(false);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  });

  it("keeps the building guide inside the compact project bar", () => {
    lab = initNetworkLab();
    expect(document.querySelector(".network-canvas-titlebar > .network-guidance")).not.toBeNull();
    expect(document.querySelector(".network-toolbar > .network-export-menu")).not.toBeNull();
    expect(document.querySelector(".network-toolbar-scroll .network-export-menu")).toBeNull();
  });

  it("leaves the selection intact when an outer shell consumes Escape", () => {
    lab = initNetworkLab();
    lab.reveal({ kind: "device" });
    document.activeElement?.blur?.();
    const selectedBefore = lab.getState().selectedNodeId;
    const escape = new window.KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    escape.preventDefault();
    document.dispatchEvent(escape);

    expect(selectedBefore).not.toBeNull();
    expect(lab.getState().selectedNodeId).toBe(selectedBefore);
  });
});
