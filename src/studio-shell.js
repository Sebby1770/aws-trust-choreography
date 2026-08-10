/**
 * Progressive editor shell shared by the full-screen AWS and network views.
 *
 * The architecture data remains owned by Flow Studio. This module only stores
 * presentation preferences such as Guided/Pro and panel visibility.
 */

const STORAGE_KEY = "trust-choreography:studio-ui:v1";
const LIBRARY_WIDTH_MIN = 264;
const LIBRARY_WIDTH_MAX = 380;
const LIBRARY_WIDTH_DEFAULT = 296;

function normalizeLibraryWidth(value) {
  const width = Number(value);
  if (!Number.isFinite(width)) return LIBRARY_WIDTH_DEFAULT;
  return Math.round(Math.min(LIBRARY_WIDTH_MAX, Math.max(LIBRARY_WIDTH_MIN, width)));
}

function readPreferences() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
    return stored && typeof stored === "object" ? stored : null;
  } catch {
    return null;
  }
}

function writePreferences(preferences) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    /* The editor remains fully usable when storage is unavailable. */
  }
}

export function initStudioShell() {
  const studio = document.querySelector(".flow-studio");
  if (!studio || studio.dataset.shellInitialized === "true") return null;

  const library = document.querySelector(".flow-library");
  const inspector = document.querySelector(".flow-inspector");
  const canvas = document.querySelector("#flowCanvas");
  const libraryToggle = document.querySelector("#flowLibraryToggle");
  const libraryClose = document.querySelector("#flowLibraryClose");
  const libraryResize = document.querySelector("#flowLibraryResize");
  const inspectorToggles = [
    document.querySelector("#flowInspectorToggle"),
    document.querySelector("#flowInspectorToggleCompact"),
  ].filter(Boolean);
  const focusButton = document.querySelector("#flowFocusButton");
  const networkLab = document.querySelector("#networkLab");
  const networkFocusButton = document.querySelector("#networkFocusButton");
  const networkPalette = document.querySelector("#networkPalette");
  const networkPaletteToggle = document.querySelector("#networkPaletteToggle");
  const networkInspector = document.querySelector("#networkInspector");
  const networkInspectorToggle = document.querySelector("#networkInspectorToggle");
  const experienceButtons = [...document.querySelectorAll("button[data-studio-experience]")];
  const helpButton = document.querySelector("#flowHelpButton");
  const helpDialog = document.querySelector("#studioHelpDialog");
  const helpClose = document.querySelector("#studioHelpClose");
  const shell = document.querySelector(".app-shell");
  const siteHeader = document.querySelector("#siteHeader");
  const workspaceChromeToggle = document.querySelector("#workspaceChromeToggle");
  const workspaceChromeRestore = document.querySelector("#workspaceChromeRestore");
  const mobileLibraryMedia = window.matchMedia("(max-width: 760px)");
  const compactLibraryMedia = window.matchMedia("(max-width: 1180px)");
  const compactInspectorMedia = window.matchMedia("(max-width: 1050px)");
  const preferences = readPreferences() || {
    experience: "guided",
    inspectorCollapsed: true,
  };
  let activeView = shell?.dataset.activeView || "home";
  let workspacePreferenceSet = preferences.workspaceChromePreferenceSet === true;
  let workspaceMaximised = workspacePreferenceSet ? Boolean(preferences.workspaceMaximised) : true;
  const storedLibraryWidth = Number(preferences.libraryWidth);
  let libraryWidth =
    Number.isFinite(storedLibraryWidth) && storedLibraryWidth > LIBRARY_WIDTH_MAX
      ? LIBRARY_WIDTH_DEFAULT
      : normalizeLibraryWidth(preferences.libraryWidth);

  function refreshLayout() {
    window.requestAnimationFrame(() => window.AWSFlowStudio?.refreshLayout?.());
  }

  function persist() {
    writePreferences({
      experience: studio.dataset.studioExperience,
      inspectorCollapsed: studio.classList.contains("is-inspector-collapsed"),
      libraryWidth,
      workspaceMaximised,
      workspaceChromePreferenceSet: workspacePreferenceSet,
    });
  }

  function syncWorkspaceChrome({ focus = null } = {}) {
    const isEditorView = activeView === "studio" || activeView === "network";
    const isMaximised = workspaceMaximised && isEditorView;
    shell?.classList.toggle("is-workspace-maximised", isMaximised);
    document.body.classList.toggle("is-workspace-maximised", isMaximised);
    workspaceChromeToggle?.setAttribute("aria-pressed", String(isMaximised));
    workspaceChromeRestore?.setAttribute("aria-expanded", String(!isMaximised));
    if (siteHeader) {
      if (isMaximised) siteHeader.setAttribute("aria-hidden", "true");
      else siteHeader.removeAttribute("aria-hidden");
    }
    if (workspaceChromeRestore) workspaceChromeRestore.hidden = !isMaximised;

    window.requestAnimationFrame(() => {
      if (focus === "restore") workspaceChromeRestore?.focus();
      if (focus === "toggle") workspaceChromeToggle?.focus();
      refreshLayout();
      window.dispatchEvent(
        new CustomEvent("atlas:workspacechromechange", {
          detail: { maximised: isMaximised, view: activeView },
        })
      );
    });
  }

  function setWorkspaceMaximised(maximised, { save = true, focus = null } = {}) {
    workspaceMaximised = Boolean(maximised);
    if (save) workspacePreferenceSet = true;
    if (save) persist();
    syncWorkspaceChrome({ focus });
  }

  function syncInspectorControls(collapsed) {
    const visuallyCollapsed = collapsed || studio.classList.contains("is-focus-mode");
    inspectorToggles.forEach((button) => {
      button.setAttribute("aria-expanded", String(!visuallyCollapsed));
      button.setAttribute("aria-pressed", String(!visuallyCollapsed));
    });
  }

  function setInspectorCollapsed(collapsed, { save = true } = {}) {
    const focusWasInside = collapsed && inspector?.contains(document.activeElement);
    studio.classList.toggle("is-inspector-collapsed", collapsed);
    syncInspectorControls(collapsed);
    if (save) persist();
    refreshLayout();
    if (focusWasInside) {
      window.requestAnimationFrame(() => {
        inspectorToggles.find((button) => button.offsetParent !== null)?.focus();
        if (!document.activeElement?.matches?.("[aria-controls='flowInspector']")) {
          inspectorToggles[0]?.focus();
        }
      });
    }
  }

  function setLibraryCollapsed(collapsed, { restoreFocus = false } = {}) {
    studio.classList.toggle("is-library-collapsed", collapsed);
    libraryToggle?.setAttribute(
      "aria-expanded",
      String(!collapsed && !studio.classList.contains("is-focus-mode"))
    );
    refreshLayout();
    if (restoreFocus) window.requestAnimationFrame(() => libraryToggle?.focus());
  }

  function setLibraryWidth(width, { save = true } = {}) {
    libraryWidth = normalizeLibraryWidth(width);
    studio.style.setProperty("--flow-library-width", `${libraryWidth}px`);
    libraryResize?.setAttribute("aria-valuenow", String(libraryWidth));
    libraryResize?.setAttribute("aria-valuetext", `${libraryWidth} pixels wide`);
    if (save) persist();
    refreshLayout();
  }

  function setExperience(requested, { save = true } = {}) {
    const experience = requested === "pro" ? "pro" : "guided";
    studio.dataset.studioExperience = experience;
    experienceButtons.forEach((button) => {
      const active = button.dataset.studioExperience === experience;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    if (save) persist();
    refreshLayout();
  }

  function setFocusMode(active) {
    studio.classList.toggle("is-focus-mode", active);
    focusButton?.setAttribute("aria-pressed", String(active));
    syncInspectorControls(studio.classList.contains("is-inspector-collapsed"));
    libraryToggle?.setAttribute(
      "aria-expanded",
      String(!active && !studio.classList.contains("is-library-collapsed"))
    );
    refreshLayout();
  }

  function setNetworkFocusMode(active) {
    const focusWasInHiddenPanel =
      active &&
      (networkPalette?.contains(document.activeElement) ||
        networkInspector?.contains(document.activeElement));
    networkLab?.classList.toggle("is-focus-mode", active);
    networkFocusButton?.setAttribute("aria-pressed", String(active));
    const paletteCollapsed = networkLab?.classList.contains("network-palette-collapsed");
    const inspectorCollapsed = networkLab?.classList.contains("network-inspector-collapsed");
    networkPaletteToggle?.setAttribute("aria-expanded", String(!active && !paletteCollapsed));
    networkPaletteToggle?.setAttribute("aria-pressed", String(!active && !paletteCollapsed));
    networkInspectorToggle?.setAttribute("aria-expanded", String(!active && !inspectorCollapsed));
    networkInspectorToggle?.setAttribute("aria-pressed", String(!active && !inspectorCollapsed));
    [networkPaletteToggle, networkInspectorToggle].filter(Boolean).forEach((button) => {
      button.disabled = active;
      button.setAttribute("aria-disabled", String(active));
    });
    refreshLayout();
    if (focusWasInHiddenPanel) window.requestAnimationFrame(() => networkFocusButton?.focus());
  }

  experienceButtons.forEach((button) => {
    button.addEventListener("click", () => setExperience(button.dataset.studioExperience));
  });
  inspectorToggles.forEach((button) => {
    button.addEventListener("click", () => {
      setInspectorCollapsed(!studio.classList.contains("is-inspector-collapsed"));
    });
  });
  focusButton?.addEventListener("click", () => {
    setFocusMode(!studio.classList.contains("is-focus-mode"));
  });
  networkFocusButton?.addEventListener("click", () => {
    setNetworkFocusMode(!networkLab?.classList.contains("is-focus-mode"));
  });
  workspaceChromeToggle?.addEventListener("click", () => {
    setWorkspaceMaximised(true, { focus: "restore" });
  });
  workspaceChromeRestore?.addEventListener("click", () => {
    setWorkspaceMaximised(false, { focus: "toggle" });
  });
  libraryToggle?.addEventListener("click", () => {
    window.requestAnimationFrame(() => {
      const collapsed = studio.classList.contains("is-library-collapsed");
      libraryToggle.setAttribute("aria-expanded", String(!collapsed));
      refreshLayout();
    });
  });
  libraryClose?.addEventListener("click", () => {
    setLibraryCollapsed(true, { restoreFocus: true });
  });
  let resizePointerId = null;
  let resizeStartX = 0;
  let resizeStartWidth = libraryWidth;
  libraryResize?.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || mobileLibraryMedia.matches) return;
    event.preventDefault();
    resizePointerId = event.pointerId;
    resizeStartX = event.clientX;
    resizeStartWidth = libraryWidth;
    studio.classList.add("is-resizing-library");
    libraryResize.setPointerCapture?.(event.pointerId);
  });
  libraryResize?.addEventListener("pointermove", (event) => {
    if (resizePointerId !== event.pointerId) return;
    setLibraryWidth(resizeStartWidth + event.clientX - resizeStartX, { save: false });
  });
  const finishLibraryResize = (event = null) => {
    if (resizePointerId === null) return;
    if (event?.pointerId !== undefined && resizePointerId !== event.pointerId) return;
    resizePointerId = null;
    studio.classList.remove("is-resizing-library");
    persist();
  };
  libraryResize?.addEventListener("pointerup", finishLibraryResize);
  libraryResize?.addEventListener("pointercancel", finishLibraryResize);
  libraryResize?.addEventListener("lostpointercapture", finishLibraryResize);
  window.addEventListener("blur", () => finishLibraryResize());
  libraryResize?.addEventListener("dblclick", () => setLibraryWidth(LIBRARY_WIDTH_DEFAULT));
  libraryResize?.addEventListener("keydown", (event) => {
    const step = event.shiftKey ? 32 : 16;
    let next = null;
    if (event.key === "ArrowLeft") next = libraryWidth - step;
    if (event.key === "ArrowRight") next = libraryWidth + step;
    if (event.key === "Home") next = LIBRARY_WIDTH_MIN;
    if (event.key === "End") next = LIBRARY_WIDTH_MAX;
    if (next === null) return;
    event.preventDefault();
    setLibraryWidth(next);
  });

  studio.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (
      studio.dataset.studioExperience === "guided" &&
      target.closest(".flow-node, [data-connection-id]")
    ) {
      setInspectorCollapsed(false);
    }
    if (target.closest("[data-flow-template]")) {
      target.closest(".flow-template-menu")?.removeAttribute("open");
    }
    if (target.closest(".flow-export-actions button")) {
      target.closest(".flow-export-menu")?.removeAttribute("open");
    }
    if (target.closest(".flow-more-actions button")) {
      const menu = target.closest(".flow-more-menu");
      const restoreFocus = menu?.contains(document.activeElement);
      menu?.removeAttribute("open");
      if (restoreFocus) menu?.querySelector("summary")?.focus();
    }
  });

  function openHelp() {
    if (!helpDialog) return;
    if (typeof helpDialog.showModal === "function") helpDialog.showModal();
    else helpDialog.setAttribute("open", "");
  }

  function closeHelp() {
    if (!helpDialog) return;
    if (typeof helpDialog.close === "function") helpDialog.close();
    else helpDialog.removeAttribute("open");
  }

  helpButton?.addEventListener("click", openHelp);
  helpClose?.addEventListener("click", closeHelp);
  helpDialog?.addEventListener("click", (event) => {
    if (event.target === helpDialog) closeHelp();
  });

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const typing =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      target?.isContentEditable;
    if (
      event.key.toLowerCase() === "f" &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !typing &&
      (activeView === "studio" || activeView === "network")
    ) {
      event.preventDefault();
      if (activeView === "studio") {
        setFocusMode(!studio.classList.contains("is-focus-mode"));
      } else {
        setNetworkFocusMode(!networkLab?.classList.contains("is-focus-mode"));
      }
      return;
    }
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (helpDialog?.open) {
      event.preventDefault();
      closeHelp();
      return;
    }
    if (activeView === "network" && networkLab?.classList.contains("is-focus-mode")) {
      event.preventDefault();
      setNetworkFocusMode(false);
      return;
    }
    const studioView = studio.closest(".view");
    if (studioView?.classList.contains("is-active")) {
      if (studio.classList.contains("is-focus-mode")) {
        event.preventDefault();
        setFocusMode(false);
        return;
      }
      if (
        !studio.classList.contains("is-inspector-collapsed") &&
        (studio.dataset.studioExperience === "guided" ||
          window.matchMedia("(max-width: 1050px)").matches)
      ) {
        setInspectorCollapsed(true);
        return;
      }
    }
    if (shell?.classList.contains("is-workspace-maximised")) {
      setWorkspaceMaximised(false, { focus: "toggle" });
    }
  });

  window.addEventListener("atlas:viewchange", (event) => {
    const view = event.detail?.view;
    activeView = view || "home";
    document.body.classList.toggle("is-studio-view", view === "studio");
    document.body.classList.toggle("is-network-view", view === "network");
    if (view === "studio" || view === "network") {
      window.scrollTo({ top: 0, left: 0 });
    }
    syncWorkspaceChrome();
    refreshLayout();
  });

  if (typeof ResizeObserver === "function" && canvas) {
    const observer = new ResizeObserver(refreshLayout);
    observer.observe(canvas);
  }

  if (library) library.id ||= "flowLibrary";
  if (inspector) inspector.id ||= "flowInspector";
  setLibraryWidth(libraryWidth, { save: false });
  libraryToggle?.setAttribute("aria-expanded", "true");
  setExperience(preferences.experience, { save: false });
  setInspectorCollapsed(Boolean(preferences.inspectorCollapsed), { save: false });
  syncWorkspaceChrome();
  if (mobileLibraryMedia.matches) setLibraryCollapsed(true);
  if (compactLibraryMedia.matches) setLibraryCollapsed(true);
  if (compactInspectorMedia.matches) setInspectorCollapsed(true, { save: false });
  mobileLibraryMedia.addEventListener?.("change", (event) => {
    if (event.matches) setLibraryCollapsed(true);
  });
  compactLibraryMedia.addEventListener?.("change", (event) => {
    if (event.matches) setLibraryCollapsed(true);
  });
  compactInspectorMedia.addEventListener?.("change", (event) => {
    if (event.matches) setInspectorCollapsed(true, { save: false });
  });
  studio.dataset.shellInitialized = "true";

  return {
    setExperience,
    setInspectorCollapsed,
    setLibraryCollapsed,
    setLibraryWidth,
    setFocusMode,
    setNetworkFocusMode,
    setWorkspaceMaximised,
    refreshLayout,
  };
}
