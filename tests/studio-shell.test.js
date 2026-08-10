// @vitest-environment jsdom
/* global document, localStorage, window */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { initStudioShell } from "../src/studio-shell.js";

describe("progressive Flow Studio shell", () => {
  beforeEach(() => {
    localStorage.clear();
    window.scrollTo = vi.fn();
    window.requestAnimationFrame = vi.fn((callback) => callback());
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    document.body.innerHTML = `
      <main class="app-shell" data-active-view="studio">
        <header id="siteHeader">
          <button id="workspaceChromeToggle" aria-pressed="false"></button>
        </header>
        <button id="workspaceChromeRestore" aria-expanded="false" hidden></button>
        <section class="view view-studio is-active">
          <div class="flow-studio" data-studio-experience="guided">
            <button data-studio-experience="guided"></button>
            <button data-studio-experience="pro"></button>
            <button id="flowInspectorToggleCompact"></button>
            <button id="flowFocusButton"></button>
            <button id="flowLibraryToggle"></button>
            <details class="flow-more-menu" open>
              <summary>More</summary>
              <div class="flow-more-actions"><button id="flowHelpButton"></button></div>
            </details>
            <aside class="flow-library">
              <div id="flowLibraryResize" tabindex="0"></div>
            </aside>
            <div id="flowCanvas"><button class="flow-node"></button></div>
            <aside class="flow-inspector"></aside>
          </div>
        </section>
        <section class="view view-network">
          <div class="network-lab" id="networkLab">
            <button id="networkFocusButton" aria-pressed="false"></button>
            <button id="networkPaletteToggle" aria-expanded="true" aria-pressed="true"></button>
            <button id="networkInspectorToggle" aria-expanded="true" aria-pressed="true"></button>
            <aside id="networkPalette"></aside>
            <aside id="networkInspector"></aside>
          </div>
        </section>
      </main>
      <dialog id="studioHelpDialog"><button id="studioHelpClose"></button></dialog>`;
  });

  it("starts beginners in Guided mode with the inspector out of the way", () => {
    initStudioShell();
    const studio = document.querySelector(".flow-studio");
    expect(studio.dataset.studioExperience).toBe("guided");
    expect(studio.classList.contains("is-inspector-collapsed")).toBe(true);
  });

  it("opens editor views maximised by default while keeping navigation recoverable", () => {
    initStudioShell();
    expect(document.querySelector(".app-shell").classList.contains("is-workspace-maximised")).toBe(
      true
    );
    expect(document.querySelector("#workspaceChromeRestore").hidden).toBe(false);
  });

  it("opens the inspector contextually when a guided user selects a node", () => {
    initStudioShell();
    document.querySelector(".flow-node").click();
    expect(
      document.querySelector(".flow-studio").classList.contains("is-inspector-collapsed")
    ).toBe(false);
  });

  it("persists the Pro experience separately from architecture data", () => {
    initStudioShell();
    document.querySelector('button[data-studio-experience="pro"]').click();
    const stored = JSON.parse(localStorage.getItem("trust-choreography:studio-ui:v1"));
    expect(document.querySelector(".flow-studio").dataset.studioExperience).toBe("pro");
    expect(stored.experience).toBe("pro");
  });

  it("resizes the component library with the keyboard and remembers the width", () => {
    initStudioShell();
    const studio = document.querySelector(".flow-studio");
    const resize = document.querySelector("#flowLibraryResize");

    resize.dispatchEvent(
      new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true })
    );

    const stored = JSON.parse(localStorage.getItem("trust-choreography:studio-ui:v1"));
    expect(studio.style.getPropertyValue("--flow-library-width")).toBe("312px");
    expect(resize.getAttribute("aria-valuenow")).toBe("312");
    expect(stored.libraryWidth).toBe(312);

    resize.dispatchEvent(
      new window.MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 200 })
    );
    expect(studio.classList.contains("is-resizing-library")).toBe(true);
    resize.dispatchEvent(new window.Event("lostpointercapture"));
    expect(studio.classList.contains("is-resizing-library")).toBe(false);
  });

  it("resets an old oversized library preference to the compact default", () => {
    localStorage.setItem(
      "trust-choreography:studio-ui:v1",
      JSON.stringify({ experience: "guided", inspectorCollapsed: true, libraryWidth: 460 })
    );

    initStudioShell();

    const studio = document.querySelector(".flow-studio");
    const resize = document.querySelector("#flowLibraryResize");
    expect(studio.style.getPropertyValue("--flow-library-width")).toBe("296px");
    expect(resize.getAttribute("aria-valuenow")).toBe("296");
  });

  it("uses the single compact Insights control to open the inspector", () => {
    initStudioShell();
    const studio = document.querySelector(".flow-studio");
    const toggle = document.querySelector("#flowInspectorToggleCompact");

    toggle.click();

    expect(studio.classList.contains("is-inspector-collapsed")).toBe(false);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  });

  it("closes the More menu after a secondary action is chosen", () => {
    initStudioShell();
    const more = document.querySelector(".flow-more-menu");
    const action = document.querySelector("#flowHelpButton");
    action.focus();

    action.click();

    expect(more.open).toBe(false);
    expect(document.activeElement).toBe(document.querySelector(".flow-more-menu summary"));
  });

  it("marks full-screen editor views on the body", () => {
    initStudioShell();
    window.dispatchEvent(new CustomEvent("atlas:viewchange", { detail: { view: "network" } }));
    expect(document.body.classList.contains("is-network-view")).toBe(true);
    expect(document.body.classList.contains("is-studio-view")).toBe(false);
  });

  it("maximises either editor, moves focus to the restore control, and persists it", () => {
    initStudioShell();
    document.querySelector("#workspaceChromeToggle").click();

    const shell = document.querySelector(".app-shell");
    const stored = JSON.parse(localStorage.getItem("trust-choreography:studio-ui:v1"));
    expect(shell.classList.contains("is-workspace-maximised")).toBe(true);
    expect(document.querySelector("#siteHeader").getAttribute("aria-hidden")).toBe("true");
    expect(document.querySelector("#workspaceChromeRestore").hidden).toBe(false);
    expect(document.activeElement.id).toBe("workspaceChromeRestore");
    expect(stored.workspaceMaximised).toBe(true);
  });

  it("shows navigation outside the editors and restores maximised mode on return", () => {
    initStudioShell();
    document.querySelector("#workspaceChromeToggle").click();

    window.dispatchEvent(new CustomEvent("atlas:viewchange", { detail: { view: "home" } }));
    expect(document.querySelector(".app-shell").classList.contains("is-workspace-maximised")).toBe(
      false
    );
    expect(document.querySelector("#workspaceChromeRestore").hidden).toBe(true);

    window.dispatchEvent(new CustomEvent("atlas:viewchange", { detail: { view: "network" } }));
    expect(document.querySelector(".app-shell").classList.contains("is-workspace-maximised")).toBe(
      true
    );
  });

  it("restores the workspace bar with Escape when no inner editor panel is open", () => {
    initStudioShell();
    document.querySelector("#workspaceChromeToggle").click();
    document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

    expect(document.querySelector(".app-shell").classList.contains("is-workspace-maximised")).toBe(
      false
    );
    expect(document.querySelector("#workspaceChromeRestore").hidden).toBe(true);
    expect(document.activeElement.id).toBe("workspaceChromeToggle");
  });

  it("restores the workspace bar with Escape from Network Lab", () => {
    initStudioShell();
    document.querySelector("#workspaceChromeToggle").click();
    window.dispatchEvent(new CustomEvent("atlas:viewchange", { detail: { view: "network" } }));
    document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

    expect(document.querySelector(".app-shell").classList.contains("is-workspace-maximised")).toBe(
      false
    );
  });

  it("toggles canvas focus for either editor with F and exits with Escape", () => {
    initStudioShell();
    document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "f", bubbles: true }));
    expect(document.querySelector(".flow-studio").classList.contains("is-focus-mode")).toBe(true);

    window.dispatchEvent(new CustomEvent("atlas:viewchange", { detail: { view: "network" } }));
    document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "f", bubbles: true }));
    expect(document.querySelector("#networkLab").classList.contains("is-focus-mode")).toBe(true);
    expect(document.querySelector("#networkFocusButton").getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector("#networkPaletteToggle").getAttribute("aria-expanded")).toBe(
      "false"
    );
    expect(document.querySelector("#networkInspectorToggle").getAttribute("aria-expanded")).toBe(
      "false"
    );
    expect(document.querySelector("#networkInspectorToggle").disabled).toBe(true);

    const escape = new window.KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(escape);
    expect(document.querySelector("#networkLab").classList.contains("is-focus-mode")).toBe(false);
    expect(document.querySelector("#networkPaletteToggle").getAttribute("aria-expanded")).toBe(
      "true"
    );
    expect(document.querySelector("#networkInspectorToggle").getAttribute("aria-expanded")).toBe(
      "true"
    );
    expect(document.querySelector("#networkInspectorToggle").disabled).toBe(false);
    expect(escape.defaultPrevented).toBe(true);
  });
});
