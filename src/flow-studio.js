/**
 * AWS Flow Studio — a topology-first architecture lab.
 *
 * Initialized by src/main.js once the icon catalog has been lazily loaded. The
 * catalog is passed in (rather than read from a global) so the 327 KB data file
 * can be code-split and fetched only when the studio is first revealed.
 *
 * @param {Array} iconCatalog - the AWS icon catalog entries
 * @param {object} iconCatalogMeta - catalog metadata (release, count, ...)
 */
import { reviewAwsArchitecture } from "./aws-review-model.js";
import {
  fitViewport,
  normalizeViewport,
  screenToWorld,
  worldToScreen,
  zoomAt,
} from "./canvas-viewport.js";
import { estimateNodeCost, formatUsd } from "./cost-model.js";
import {
  alignNodes,
  boundedGroupDelta,
  distributeNodes,
  nodesInRect,
  nudgeNodes,
} from "./flow-selection-model.js";
import { matchIcon } from "./icon-match.js";
import {
  classifyCrossing,
  inferZone,
  normalizeZone,
  ZONE_IDS,
  ZONES,
  zoneOf,
} from "./trust-zones.js";

export function initFlowStudio(iconCatalog, iconCatalogMeta) {
  "use strict";

  const global = typeof window !== "undefined" ? window : globalThis;
  const catalog = Array.isArray(iconCatalog)
    ? iconCatalog
    : Array.isArray(global.AWS_ICON_CATALOG)
      ? global.AWS_ICON_CATALOG
      : [];
  const catalogMeta = iconCatalogMeta || global.AWS_ICON_CATALOG_META || { count: catalog.length };
  const storageKey = "aws-command-atlas-flow-studio-v2";
  const legacyStorageKey = "aws-command-atlas-flow-studio-v1";
  const criticalityColors = {
    high: "#ff635c",
    medium: "#ffb84d",
    low: "#86f7ad",
  };

  const elements = {
    nodeCount: document.getElementById("flowNodeCount"),
    connectionCount: document.getElementById("flowConnectionCount"),
    saveState: document.getElementById("flowSaveState"),
    modeButtons: [...document.querySelectorAll("[data-flow-mode]")],
    deleteButton: document.getElementById("flowDeleteButton"),
    undoButton: document.getElementById("flowUndoButton"),
    redoButton: document.getElementById("flowRedoButton"),
    fitButton: document.getElementById("flowFitButton"),
    autoLayoutButton: document.getElementById("flowAutoLayoutButton"),
    importButton: document.getElementById("flowImportButton"),
    importInput: document.getElementById("flowImportInput"),
    saveButton: document.getElementById("flowSaveButton"),
    exportButton: document.getElementById("flowExportButton"),
    exportSvgButton: document.getElementById("flowExportSvgButton"),
    iconTypeButtons: [...document.querySelectorAll("[data-icon-type]")],
    iconSearch: document.getElementById("flowIconSearch"),
    categoryFilter: document.getElementById("flowCategoryFilter"),
    libraryCount: document.getElementById("flowLibraryCount"),
    iconGrid: document.getElementById("flowIconGrid"),
    recentIcons: document.getElementById("flowRecentIcons"),
    libraryToggle: document.getElementById("flowLibraryToggle"),
    architectureName: document.getElementById("flowArchitectureName"),
    canvasHint: document.getElementById("flowCanvasHint"),
    canvas: document.getElementById("flowCanvas"),
    connections: document.getElementById("flowConnections"),
    nodeLayer: document.getElementById("flowNodeLayer"),
    emptyState: document.getElementById("flowEmptyState"),
    minimap: document.getElementById("flowMinimap"),
    templateButtons: [...document.querySelectorAll("[data-flow-template]")],
    inspectorMode: document.getElementById("flowInspectorMode"),
    selectedSummary: document.getElementById("flowSelectedSummary"),
    nodeFields: document.getElementById("flowNodeFields"),
    nodeName: document.getElementById("flowNodeName"),
    nodeEnvironment: document.getElementById("flowNodeEnvironment"),
    nodeCriticality: document.getElementById("flowNodeCriticality"),
    nodeZone: document.getElementById("flowNodeZone"),
    nodeZoneHint: document.getElementById("flowNodeZoneHint"),
    nodeNotes: document.getElementById("flowNodeNotes"),
    connectionFields: document.getElementById("flowConnectionFields"),
    connectionName: document.getElementById("flowConnectionName"),
    connectionType: document.getElementById("flowConnectionType"),
    connectionEncrypted: document.getElementById("flowConnectionEncrypted"),
    inspectorTabs: [...document.querySelectorAll("[data-inspector-tab]")],
    inspectPanel: document.getElementById("flowInspectPanel"),
    analyzePanel: document.getElementById("flowAnalyzePanel"),
    checksTitle: document.getElementById("flowChecksTitle"),
    checksList: document.getElementById("flowChecksList"),
    scoreRing: document.getElementById("flowScoreRing"),
    score: document.getElementById("flowScore"),
    scoreGrade: document.getElementById("flowScoreGrade"),
    scoreSummary: document.getElementById("flowScoreSummary"),
    securityScore: document.getElementById("flowSecurityScore"),
    reliabilityScore: document.getElementById("flowReliabilityScore"),
    observabilityScore: document.getElementById("flowObservabilityScore"),
    recoveryScore: document.getElementById("flowRecoveryScore"),
    runSimulationButton: document.getElementById("flowRunSimulationButton"),
    injectFailureButton: document.getElementById("flowInjectFailureButton"),
    resetSimulationButton: document.getElementById("flowResetSimulationButton"),
    simulationState: document.getElementById("flowSimulationState"),
    simulationMessage: document.getElementById("flowSimulationMessage"),
    affectedPaths: document.getElementById("flowAffectedPaths"),
    zoomInButton: document.getElementById("flowZoomInButton"),
    zoomOutButton: document.getElementById("flowZoomOutButton"),
    zoomLevel: document.getElementById("flowZoomLevel"),
    statusMessage: document.getElementById("flowStatusMessage"),
    region: document.getElementById("flowRegion"),
    gridToggle: document.getElementById("flowGridToggle"),
    zoom: document.getElementById("flowZoom"),
    selectionBox: document.getElementById("flowSelectionBox"),
    selectionBar: document.getElementById("flowSelectionBar"),
    selectionLabel: document.getElementById("flowSelectionLabel"),
    renameSelectionButton: document.getElementById("flowRenameSelectionButton"),
    connectSelectionButton: document.getElementById("flowConnectSelectionButton"),
    duplicateSelectionButton: document.getElementById("flowDuplicateSelectionButton"),
    alignRowButton: document.getElementById("flowAlignRowButton"),
    alignColumnButton: document.getElementById("flowAlignColumnButton"),
    distributeSelectionButton: document.getElementById("flowDistributeSelectionButton"),
    fitSelectionButton: document.getElementById("flowFitSelectionButton"),
    contextDeleteButton: document.getElementById("flowContextDeleteButton"),
    lensButtons: [...document.querySelectorAll("[data-flow-lens]")],
    lensLegend: document.getElementById("flowLensLegend"),
  };

  if (!elements.canvas || !catalog.length) {
    return;
  }

  let iconType = "service";
  let selectedLibraryIconId = null;
  let selectedNodeId = null;
  let selectedNodeIds = new Set();
  let selectedConnectionId = null;
  let editorMode = "select";
  let connectSourceId = null;
  let nodeSequence = 0;
  let connectionSequence = 0;
  const history = [];
  let future = [];
  let dragState = null;
  let inspectorTab = "inspect";
  let simulationRunning = false;
  let failedNodeId = null;
  let affectedNodeIds = new Set();
  let affectedConnectionIds = new Set();
  let recentIconIds = [];
  let autoSaveTimer = null;
  let activeLens = "build";
  let canvasInteraction = null;
  let spacePressed = false;
  let selectionClipboard = null;
  let viewportFrame = null;
  let connectionDraft = null;
  let pendingConnectFromId = null;

  const state = loadState() || {
    name: "My resilient workload",
    region: "us-east-1",
    grid: true,
    zoom: 1,
    nodes: [],
    connections: [],
  };

  Object.assign(state, normalizeViewport(state));

  state.connections = state.connections.map((connection) => ({
    type: "request",
    label: "HTTPS",
    encrypted: true,
    ...connection,
  }));

  function clamp(value, minimum, maximum) {
    return Math.min(maximum, Math.max(minimum, value));
  }

  function safeParse(value) {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }

  function loadState() {
    try {
      const saved =
        safeParse(global.localStorage.getItem(storageKey)) ||
        safeParse(global.localStorage.getItem(legacyStorageKey));
      if (!saved || !Array.isArray(saved.nodes) || !Array.isArray(saved.connections)) {
        return null;
      }
      return saved;
    } catch {
      return null;
    }
  }

  function architectureSnapshot() {
    return JSON.stringify({
      name: state.name,
      region: state.region,
      grid: state.grid,
      zoom: state.zoom,
      panX: state.panX,
      panY: state.panY,
      nodes: state.nodes,
      connections: state.connections,
    });
  }

  function historySnapshot() {
    const snapshot = safeParse(architectureSnapshot());
    delete snapshot.zoom;
    delete snapshot.panX;
    delete snapshot.panY;
    return JSON.stringify(snapshot);
  }

  function restoreSnapshot(snapshot) {
    const restored = safeParse(snapshot);
    if (!restored) {
      return;
    }
    Object.assign(state, restored);
    Object.assign(state, normalizeViewport(state));
    selectedNodeId = null;
    selectedNodeIds = new Set();
    selectedConnectionId = null;
    connectSourceId = null;
    connectionDraft = null;
    pendingConnectFromId = null;
    resetSimulationState();
    syncControls();
    renderAll();
  }

  function commit(label, mutation) {
    history.push(historySnapshot());
    if (history.length > 80) {
      history.shift();
    }
    future = [];
    mutation();
    markUnsaved(label);
    renderAll();
  }

  function selectedIds() {
    return [...selectedNodeIds].filter((id) => state.nodes.some((node) => node.id === id));
  }

  function setNodeSelection(ids, primaryId = null) {
    const valid = new Set(
      (Array.isArray(ids) ? ids : [ids]).filter((id) =>
        state.nodes.some((node) => node.id === id)
      )
    );
    selectedNodeIds = valid;
    selectedNodeId = valid.has(primaryId) ? primaryId : [...valid][0] || null;
    selectedConnectionId = null;
  }

  function clearSelection() {
    selectedNodeIds = new Set();
    selectedNodeId = null;
    selectedConnectionId = null;
    connectSourceId = null;
    connectionDraft = null;
    pendingConnectFromId = null;
  }

  function toggleNodeSelection(nodeId) {
    const next = new Set(selectedNodeIds);
    if (next.has(nodeId)) next.delete(nodeId);
    else next.add(nodeId);
    setNodeSelection([...next], next.has(nodeId) ? nodeId : [...next][0]);
  }

  function markUnsaved(message) {
    elements.saveState.textContent = "Saving…";
    elements.saveState.style.color = "var(--amber)";
    elements.statusMessage.textContent = message || "Architecture changed";
    elements.statusMessage.style.color = "var(--amber)";
    global.dispatchEvent(
      new CustomEvent("trust:designchange", { detail: { source: "aws", reason: message || "change" } })
    );
    global.clearTimeout(autoSaveTimer);
    autoSaveTimer = global.setTimeout(() => {
      try {
        global.localStorage.setItem(storageKey, architectureSnapshot());
        markSaved("Changes auto-saved");
      } catch {
        elements.saveState.textContent = "Save unavailable";
      }
    }, 500);
  }

  function markViewportChanged(message) {
    elements.statusMessage.textContent = message || "Canvas view changed";
    elements.statusMessage.style.color = "var(--cyan)";
    global.clearTimeout(autoSaveTimer);
    autoSaveTimer = global.setTimeout(() => {
      try {
        global.localStorage.setItem(storageKey, architectureSnapshot());
        markSaved("Canvas view saved");
      } catch {
        elements.saveState.textContent = "Save unavailable";
      }
    }, 350);
  }

  function markSaved(message) {
    elements.saveState.textContent = "Auto-saved";
    elements.saveState.style.color = "var(--green)";
    elements.statusMessage.textContent = message || "Saved locally";
    elements.statusMessage.style.color = "var(--green)";
  }

  function findIcon(name, preferredType = "service") {
    return matchIcon(catalog, name, preferredType);
  }

  function nextNodeId() {
    nodeSequence += 1;
    return `flow-node-${Date.now().toString(36)}-${nodeSequence}`;
  }

  function nextConnectionId() {
    connectionSequence += 1;
    return `flow-link-${Date.now().toString(36)}-${connectionSequence}`;
  }

  function makeNode(icon, x, y, overrides = {}) {
    return {
      id: nextNodeId(),
      iconId: icon.id,
      iconPath: icon.path,
      iconType: icon.type,
      category: icon.category,
      serviceName: icon.name,
      name: overrides.name || icon.name,
      x: clamp(x, 0.06, 0.94),
      y: clamp(y, 0.08, 0.92),
      environment: overrides.environment || "Production",
      criticality: overrides.criticality || "medium",
      // Placement starts from what the service implies, so an existing diagram
      // gains trust zones without anyone re-labelling every node by hand.
      zone: normalizeZone(overrides.zone, inferZone(icon.name, overrides.name)),
      notes: overrides.notes || "",
    };
  }

  function addNode(icon) {
    const slots = [];
    [0.18, 0.38, 0.58, 0.78].forEach((y) => {
      [0.16, 0.33, 0.5, 0.67, 0.84].forEach((x) => slots.push({ x, y }));
    });
    const openSlot = slots.find(
      (slot) =>
        !state.nodes.some(
          (node) => Math.abs(node.x - slot.x) < 0.09 && Math.abs(node.y - slot.y) < 0.12
        )
    );
    const fallbackIndex = state.nodes.length;
    const x = openSlot?.x ?? 0.18 + ((fallbackIndex * 0.19) % 0.64);
    const y = openSlot?.y ?? 0.22 + ((Math.floor(fallbackIndex / 4) * 0.24) % 0.54);
    addNodeAt(icon, x, y);
  }

  function addNodeAt(icon, x, y) {
    const connectFromId = pendingConnectFromId;
    commit(`Added ${icon.name}`, () => {
      const node = makeNode(icon, x, y);
      state.nodes.push(node);
      if (connectFromId && state.nodes.some((item) => item.id === connectFromId)) {
        state.connections.push({
          id: nextConnectionId(),
          from: connectFromId,
          to: node.id,
          ...connectionDefaults(connectFromId, node.id),
        });
      }
      pendingConnectFromId = null;
      setNodeSelection([node.id], node.id);
      selectedLibraryIconId = icon.id;
      rememberRecentIcon(icon.id);
    });
    if (connectFromId) {
      setMode("select");
      elements.statusMessage.textContent = `${icon.name} added and connected`;
      elements.statusMessage.style.color = "var(--green)";
    }
  }

  function rememberRecentIcon(iconId) {
    recentIconIds = [iconId, ...recentIconIds.filter((id) => id !== iconId)].slice(0, 4);
  }

  function connectionDefaults(fromId, toId) {
    const from = state.nodes.find((node) => node.id === fromId);
    const to = state.nodes.find((node) => node.id === toId);
    const names = `${from?.serviceName || ""} ${to?.serviceName || ""}`.toLowerCase();
    if (names.includes("cloudwatch") || names.includes("x-ray")) {
      return { type: "telemetry", label: "Telemetry", encrypted: true };
    }
    if (
      names.includes("eventbridge") ||
      names.includes("queue") ||
      names.includes("sqs") ||
      names.includes("sns")
    ) {
      return { type: "event", label: "Events", encrypted: true };
    }
    if (
      names.includes("dynamodb") ||
      names.includes("rds") ||
      names.includes("s3") ||
      names.includes("aurora")
    ) {
      return { type: "data", label: "Query", encrypted: true };
    }
    return { type: "request", label: "HTTPS", encrypted: true };
  }

  function addConnection(fromId, toId) {
    if (!fromId || !toId || fromId === toId) {
      elements.statusMessage.textContent = "Choose two different nodes";
      return;
    }
    if (
      state.connections.some((connection) => connection.from === fromId && connection.to === toId)
    ) {
      elements.statusMessage.textContent = "Those nodes are already connected";
      return;
    }
    commit("Connection added", () => {
      const connection = {
        id: nextConnectionId(),
        from: fromId,
        to: toId,
        ...connectionDefaults(fromId, toId),
      };
      state.connections.push(connection);
      selectedConnectionId = connection.id;
      selectedNodeId = null;
      selectedNodeIds = new Set();
      connectSourceId = null;
    });
  }

  function removeSelection() {
    const nodeIds = selectedIds();
    if (nodeIds.length) {
      const removed = new Set(nodeIds);
      commit(`Deleted ${nodeIds.length} selected service${nodeIds.length === 1 ? "" : "s"}`, () => {
        state.nodes = state.nodes.filter((item) => !removed.has(item.id));
        state.connections = state.connections.filter(
          (connection) => !removed.has(connection.from) && !removed.has(connection.to)
        );
        selectedNodeId = null;
        selectedNodeIds = new Set();
        connectSourceId = null;
        resetSimulationState();
      });
      global.requestAnimationFrame(() => elements.canvas.focus());
      return;
    }
    if (selectedConnectionId) {
      commit("Connection deleted", () => {
        state.connections = state.connections.filter(
          (connection) => connection.id !== selectedConnectionId
        );
        selectedConnectionId = null;
        resetSimulationState();
      });
      global.requestAnimationFrame(() => elements.canvas.focus());
    }
  }

  function setMode(mode) {
    editorMode = ["select", "connect", "pan"].includes(mode) ? mode : "select";
    connectSourceId = null;
    elements.canvas.closest(".flow-studio").dataset.flowMode = editorMode;
    elements.modeButtons.forEach((button) => {
      const active = button.dataset.flowMode === editorMode;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    elements.canvasHint.textContent =
      editorMode === "connect"
        ? "Select a source node, then a destination"
        : editorMode === "pan"
          ? "Drag the canvas to move around the architecture"
          : "Drag to select, or choose a service to add it";
    renderNodes();
  }

  function filteredIcons() {
    const query = elements.iconSearch.value.trim().toLowerCase();
    const category = elements.categoryFilter.value;
    return catalog.filter((icon) => {
      if (icon.type !== iconType) {
        return false;
      }
      if (category !== "all" && icon.category !== category) {
        return false;
      }
      return !query || icon.search.includes(query);
    });
  }

  function renderCategories() {
    const current = elements.categoryFilter.value;
    const categories = [
      ...new Set(catalog.filter((icon) => icon.type === iconType).map((icon) => icon.category)),
    ].sort((a, b) => a.localeCompare(b));
    elements.categoryFilter.replaceChildren();
    const allOption = document.createElement("option");
    allOption.value = "all";
    allOption.textContent = "All categories";
    elements.categoryFilter.append(allOption);
    categories.forEach((category) => {
      const option = document.createElement("option");
      option.value = category;
      option.textContent = category;
      elements.categoryFilter.append(option);
    });
    elements.categoryFilter.value = categories.includes(current) ? current : "all";
  }

  function renderLibrary() {
    const icons = filteredIcons();
    const visible = icons.slice(0, 180);
    elements.iconGrid.replaceChildren();
    visible.forEach((icon) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "flow-icon-tile";
      button.classList.toggle("is-selected", selectedLibraryIconId === icon.id);
      button.dataset.iconId = icon.id;
      button.draggable = true;
      button.title = `${icon.name} · ${icon.category}`;
      button.setAttribute("aria-label", `Add ${icon.name}`);
      const image = document.createElement("img");
      image.src = icon.path;
      image.alt = "";
      image.loading = "lazy";
      const label = document.createElement("span");
      label.textContent = icon.name.replace(/^Amazon |^AWS /, "");
      button.append(image, label);
      elements.iconGrid.append(button);
    });
    if (!visible.length) {
      const empty = document.createElement("p");
      empty.className = "flow-no-icons";
      empty.textContent = "No AWS icons match this filter.";
      elements.iconGrid.append(empty);
    }
    elements.libraryCount.textContent =
      icons.length > visible.length
        ? `Showing ${visible.length} of ${icons.length}`
        : `${icons.length} component${icons.length === 1 ? "" : "s"}`;
    renderRecentIcons();
  }

  function renderRecentIcons() {
    elements.recentIcons.replaceChildren();
    const recent = recentIconIds
      .map((id) => catalog.find((icon) => icon.id === id))
      .filter(Boolean);
    if (!recent.length) {
      ["AWS Lambda", "Amazon Simple Storage Service", "Amazon DynamoDB", "Amazon API Gateway"]
        .map((name) => findIcon(name))
        .filter(Boolean)
        .forEach((icon) => recent.push(icon));
    }
    recent.slice(0, 4).forEach((icon) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "flow-recent-icon";
      button.dataset.iconId = icon.id;
      button.draggable = true;
      button.title = `Add ${icon.name}`;
      button.setAttribute("aria-label", `Add ${icon.name}`);
      const image = document.createElement("img");
      image.src = icon.path;
      image.alt = "";
      const label = document.createElement("span");
      label.textContent = icon.name.replace(/^Amazon |^AWS /, "");
      button.append(image, label);
      elements.recentIcons.append(button);
    });
  }

  function viewport() {
    return normalizeViewport(state);
  }

  function screenPoint(clientX, clientY) {
    const rect = elements.canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left) / Math.max(1, rect.width),
      y: (clientY - rect.top) / Math.max(1, rect.height),
    };
  }

  function syncViewportControls() {
    if (elements.zoom) {
      const exact = [...elements.zoom.options].some(
        (option) => Number(option.value) === state.zoom
      );
      if (exact) elements.zoom.value = String(state.zoom);
    }
    if (elements.zoomLevel) elements.zoomLevel.textContent = `${Math.round(state.zoom * 100)}%`;
  }

  function renderViewport() {
    syncViewportControls();
    if (viewportFrame !== null) return;
    viewportFrame = global.requestAnimationFrame(() => {
      viewportFrame = null;
      renderNodes();
      renderConnections();
      renderMinimap();
    });
  }

  function setViewport(next, { message = "", save = false } = {}) {
    Object.assign(state, normalizeViewport(next));
    renderViewport();
    if (save) markViewportChanged(message || `Canvas view set to ${Math.round(state.zoom * 100)}%`);
  }

  function nodeLensLabel(node) {
    if (activeLens === "cost") {
      return `${formatUsd(estimateNodeCost(node).usd)}/mo`;
    }
    if (activeLens === "resilience") {
      return `${node.environment} · ${node.criticality}`;
    }
    if (activeLens === "trust") {
      const name = `${node.name} ${node.serviceName}`.toLowerCase();
      if (["iam", "cognito", "identity", "waf", "shield"].some((term) => name.includes(term))) {
        return "Trust control";
      }
      if (["cloudfront", "api gateway", "load balanc"].some((term) => name.includes(term))) {
        return "Public entry";
      }
      if (["s3", "dynamodb", "rds", "aurora", "database"].some((term) => name.includes(term))) {
        return "Data boundary";
      }
      return `${node.criticality} criticality`;
    }
    return "";
  }

  function connectionPathFromScreen(fromPoint, toPoint) {
    const rect = elements.canvas.getBoundingClientRect();
    const x1 = fromPoint.x * rect.width;
    const y1 = fromPoint.y * rect.height;
    const x2 = toPoint.x * rect.width;
    const y2 = toPoint.y * rect.height;
    const bend = Math.max(54, Math.abs(x2 - x1) * 0.44);
    const direction = x2 >= x1 ? 1 : -1;
    return `M ${x1} ${y1} C ${x1 + bend * direction} ${y1}, ${x2 - bend * direction} ${y2}, ${x2} ${y2}`;
  }

  function connectionPath(from, to) {
    return connectionPathFromScreen(
      worldToScreen(from, viewport()),
      worldToScreen(to, viewport())
    );
  }

  function renderConnections() {
    const nodeMap = new Map(state.nodes.map((node) => [node.id, node]));
    const rect = elements.canvas.getBoundingClientRect();
    elements.connections.setAttribute(
      "viewBox",
      `0 0 ${Math.max(1, rect.width)} ${Math.max(1, rect.height)}`
    );
    elements.connections.replaceChildren();

    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    const marker = document.createElementNS("http://www.w3.org/2000/svg", "marker");
    marker.setAttribute("id", "flowArrow");
    marker.setAttribute("viewBox", "0 0 10 10");
    marker.setAttribute("refX", "8");
    marker.setAttribute("refY", "5");
    marker.setAttribute("markerWidth", "7");
    marker.setAttribute("markerHeight", "7");
    marker.setAttribute("orient", "auto-start-reverse");
    const arrow = document.createElementNS("http://www.w3.org/2000/svg", "path");
    arrow.setAttribute("d", "M 0 0 L 10 5 L 0 10 z");
    arrow.setAttribute("fill", "#b8c7cd");
    marker.append(arrow);
    defs.append(marker);
    elements.connections.append(defs);

    state.connections.forEach((connection) => {
      const from = nodeMap.get(connection.from);
      const to = nodeMap.get(connection.to);
      if (!from || !to) {
        return;
      }
      const pathData = connectionPath(from, to);
      const visible = document.createElementNS("http://www.w3.org/2000/svg", "path");
      visible.setAttribute("d", pathData);
      visible.setAttribute(
        "class",
        [
          "flow-connection",
          `is-${connection.type || "request"}`,
          selectedConnectionId === connection.id ? "is-selected" : "",
          connection.encrypted === false ? "is-unencrypted" : "",
          affectedConnectionIds.has(connection.id) ? "is-affected" : "",
          // Encryption was stored but never drawn. A path that changes trust
          // zone, and one that carries plaintext across it, are both worth
          // seeing at a glance rather than only in the inspector.
          connection.encrypted === false ? "is-unencrypted" : "",
          `is-crossing-${classifyCrossing(zoneOf(from), zoneOf(to)).kind}`,
        ]
          .filter(Boolean)
          .join(" ")
      );
      visible.setAttribute("aria-hidden", "true");
      const hit = document.createElementNS("http://www.w3.org/2000/svg", "path");
      hit.setAttribute("d", pathData);
      hit.setAttribute("class", "flow-connection-hit");
      hit.setAttribute("aria-hidden", "true");
      hit.dataset.connectionId = connection.id;
      const focusTarget = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      const fromPoint = worldToScreen(from, viewport());
      const toPoint = worldToScreen(to, viewport());
      focusTarget.setAttribute("class", "flow-connection-keyboard");
      focusTarget.setAttribute("cx", String(((fromPoint.x + toPoint.x) / 2) * rect.width));
      focusTarget.setAttribute("cy", String(((fromPoint.y + toPoint.y) / 2) * rect.height));
      focusTarget.setAttribute("r", "9");
      focusTarget.setAttribute("role", "button");
      focusTarget.setAttribute("tabindex", "0");
      focusTarget.setAttribute("aria-label", `${from.name} to ${to.name}`);
      focusTarget.setAttribute("aria-pressed", String(selectedConnectionId === connection.id));
      focusTarget.dataset.connectionId = connection.id;
      const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
      label.setAttribute("class", "flow-connection-label");
      label.setAttribute("aria-hidden", "true");
      label.setAttribute("x", String(((fromPoint.x + toPoint.x) / 2) * rect.width));
      label.setAttribute("y", String(((fromPoint.y + toPoint.y) / 2) * rect.height - 8));
      label.textContent =
        connection.label || connectionDefaults(connection.from, connection.to).label;
      elements.connections.append(visible, label, hit, focusTarget);
    });
    if (connectionDraft) {
      const from = nodeMap.get(connectionDraft.fromId);
      if (from) {
        const draft = document.createElementNS("http://www.w3.org/2000/svg", "path");
        draft.setAttribute(
          "d",
          connectionPathFromScreen(worldToScreen(from, viewport()), connectionDraft.current)
        );
        draft.setAttribute("class", "flow-connection-draft");
        draft.setAttribute("aria-hidden", "true");
        elements.connections.append(draft);
      }
    }
  }

  function renderNodes() {
    elements.nodeLayer.replaceChildren();
    elements.canvas.style.setProperty("--flow-zoom", String(state.zoom));
    state.nodes.forEach((node) => {
      const point = worldToScreen(node, viewport());
      const button = document.createElement("button");
      button.type = "button";
      button.className = "flow-node";
      button.classList.toggle("is-selected", selectedNodeIds.has(node.id));
      button.classList.toggle("is-connect-source", connectSourceId === node.id);
      button.classList.toggle("is-failed", failedNodeId === node.id);
      button.classList.toggle("is-affected", affectedNodeIds.has(node.id));
      button.dataset.nodeId = node.id;
      button.style.left = `${point.x * 100}%`;
      button.style.top = `${point.y * 100}%`;
      button.style.setProperty(
        "--criticality",
        criticalityColors[node.criticality] || criticalityColors.medium
      );
      button.setAttribute(
        "aria-label",
        `${node.name}, ${node.environment}, ${node.criticality} criticality`
      );
      button.setAttribute("aria-pressed", String(selectedNodeIds.has(node.id)));
      const image = document.createElement("img");
      image.src = node.iconPath;
      image.alt = "";
      image.draggable = false;
      const label = document.createElement("strong");
      label.textContent = node.name;
      button.append(image, label);
      const lensLabel = nodeLensLabel(node);
      if (lensLabel) {
        const badge = document.createElement("small");
        badge.className = "flow-node-lens-badge";
        badge.textContent = lensLabel;
        button.append(badge);
      }
      const port = document.createElement("span");
      port.className = "flow-node-port";
      port.dataset.flowPort = "out";
      port.title = `Drag to connect from ${node.name}`;
      port.setAttribute("aria-hidden", "true");
      port.textContent = "+";
      button.append(port);
      elements.nodeLayer.append(button);
    });
    elements.emptyState.hidden = state.nodes.length > 0;
  }

  function renderMinimap() {
    if (!elements.minimap) {
      return;
    }
    elements.minimap.replaceChildren();
    const nodeMap = new Map(state.nodes.map((node) => [node.id, node]));
    state.connections.forEach((connection) => {
      const from = nodeMap.get(connection.from);
      const to = nodeMap.get(connection.to);
      if (!from || !to) {
        return;
      }
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", String(from.x * 160));
      line.setAttribute("y1", String(from.y * 92));
      line.setAttribute("x2", String(to.x * 160));
      line.setAttribute("y2", String(to.y * 92));
      line.setAttribute("class", "flow-minimap-line");
      elements.minimap.append(line);
    });
    state.nodes.forEach((node) => {
      const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      dot.setAttribute("cx", String(node.x * 160));
      dot.setAttribute("cy", String(node.y * 92));
      dot.setAttribute("r", failedNodeId === node.id ? "4" : "3");
      dot.setAttribute("class", "flow-minimap-node");
      if (failedNodeId === node.id) {
        dot.setAttribute("fill", criticalityColors.high);
      }
      elements.minimap.append(dot);
    });
    const topLeft = screenToWorld({ x: 0, y: 0 }, viewport());
    const bottomRight = screenToWorld({ x: 1, y: 1 }, viewport());
    const visible = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    const x = clamp(Math.min(topLeft.x, bottomRight.x), 0, 1);
    const y = clamp(Math.min(topLeft.y, bottomRight.y), 0, 1);
    const right = clamp(Math.max(topLeft.x, bottomRight.x), 0, 1);
    const bottom = clamp(Math.max(topLeft.y, bottomRight.y), 0, 1);
    visible.setAttribute("x", String(x * 160));
    visible.setAttribute("y", String(y * 92));
    visible.setAttribute("width", String(Math.max(2, (right - x) * 160)));
    visible.setAttribute("height", String(Math.max(2, (bottom - y) * 92)));
    visible.setAttribute("class", "flow-minimap-viewport");
    elements.minimap.append(visible);
  }

  function selectedNode() {
    return state.nodes.find((node) => node.id === selectedNodeId) || null;
  }

  function selectedConnection() {
    return state.connections.find((connection) => connection.id === selectedConnectionId) || null;
  }

  function renderInspector() {
    const node = selectedNode();
    const connection = selectedConnection();
    const nodeIds = selectedIds();
    elements.selectedSummary.replaceChildren();
    if (nodeIds.length > 1) {
      elements.nodeFields.hidden = true;
      elements.connectionFields.hidden = true;
      elements.inspectorMode.textContent = "Selection";
      const summary = document.createElement("div");
      summary.className = "flow-selected-node flow-selected-group";
      const mark = document.createElement("strong");
      mark.textContent = String(nodeIds.length);
      const copy = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = `${nodeIds.length} services selected`;
      const meta = document.createElement("small");
      meta.textContent = "Move, align, distribute, duplicate, or delete them together.";
      copy.append(title, meta);
      summary.append(mark, copy);
      elements.selectedSummary.append(summary);
      return;
    }
    elements.nodeFields.hidden = !node;
    elements.connectionFields.hidden = !connection;
    elements.inspectorMode.textContent = node
      ? "Node"
      : selectedConnectionId
        ? "Connection"
        : "Diagram";
    if (!node) {
      if (connection) {
        const from = state.nodes.find((item) => item.id === connection.from);
        const to = state.nodes.find((item) => item.id === connection.to);
        const summary = document.createElement("div");
        summary.className = "flow-selected-node";
        const pathMark = document.createElement("strong");
        pathMark.textContent = "→";
        pathMark.style.fontSize = "2rem";
        pathMark.style.color = "var(--cyan)";
        const copy = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = connection.label || "Architecture path";
        const meta = document.createElement("small");
        meta.textContent = `${from?.name || "Source"} → ${to?.name || "Destination"}`;
        copy.append(title, meta);
        summary.append(pathMark, copy);
        elements.selectedSummary.append(summary);
        elements.connectionName.value = connection.label || "";
        elements.connectionType.value = connection.type || "request";
        elements.connectionEncrypted.checked = connection.encrypted !== false;
      } else {
        const placeholder = document.createElement("span");
        placeholder.className = "flow-selected-placeholder";
        placeholder.textContent = "Select a node or path to inspect it.";
        elements.selectedSummary.append(placeholder);
      }
      return;
    }

    const summary = document.createElement("div");
    summary.className = "flow-selected-node";
    const image = document.createElement("img");
    image.src = node.iconPath;
    image.alt = "";
    const copy = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = node.name;
    const meta = document.createElement("small");
    meta.textContent = `${node.category} · ${node.iconType}`;
    copy.append(title, meta);
    summary.append(image, copy);
    elements.selectedSummary.append(summary);

    elements.nodeName.value = node.name;
    elements.nodeEnvironment.value = node.environment;
    elements.nodeCriticality.value = node.criticality;
    elements.nodeNotes.value = node.notes;
    if (elements.nodeZone) {
      const zone = zoneOf(node);
      elements.nodeZone.value = zone;
      if (elements.nodeZoneHint) elements.nodeZoneHint.textContent = ZONES[zone].hint;
    }
  }

  function architectureChecks() {
    return reviewAwsArchitecture(state).checks;
  }

  function architectureAnalysis() {
    return reviewAwsArchitecture(state, {
      failed: Boolean(failedNodeId),
      affectedCount: affectedNodeIds.size,
    }).analysis;
  }
  function renderScore() {
    const analysis = architectureAnalysis();
    const grade =
      analysis.overall >= 85
        ? "Excellent"
        : analysis.overall >= 70
          ? "Good"
          : analysis.overall >= 50
            ? "Developing"
            : "At risk";
    const color =
      analysis.overall >= 70
        ? "var(--green)"
        : analysis.overall >= 50
          ? "var(--amber)"
          : "var(--danger)";
    elements.score.textContent = String(analysis.overall);
    elements.scoreGrade.textContent = grade;
    elements.scoreGrade.style.color = color;
    elements.scoreRing.style.setProperty("--score", String(analysis.overall));
    elements.scoreRing.style.setProperty("--score-color", color);
    elements.securityScore.textContent = String(analysis.security);
    elements.reliabilityScore.textContent = String(analysis.reliability);
    elements.observabilityScore.textContent = String(analysis.observability);
    elements.recoveryScore.textContent = String(analysis.recovery);
    elements.scoreSummary.textContent = failedNodeId
      ? `Failure rehearsal exposes ${affectedNodeIds.size} downstream service${affectedNodeIds.size === 1 ? "" : "s"}.`
      : analysis.overall >= 70
        ? "The architecture is balanced. Resolve the prioritized recommendations to improve resilience."
        : "Strengthen identity, telemetry, and recovery intent before production.";
  }

  function traceFailure(nodeId) {
    const downstream = new Set();
    const paths = new Set();
    const queue = [nodeId];
    while (queue.length) {
      const current = queue.shift();
      state.connections
        .filter((connection) => connection.from === current)
        .forEach((connection) => {
          paths.add(connection.id);
          if (!downstream.has(connection.to) && connection.to !== nodeId) {
            downstream.add(connection.to);
            queue.push(connection.to);
          }
        });
    }
    affectedNodeIds = downstream;
    affectedConnectionIds = paths;
  }

  function renderSimulation() {
    const studio = elements.canvas.closest(".flow-studio");
    studio.classList.toggle("is-simulating", simulationRunning);
    elements.runSimulationButton.classList.toggle("is-active", simulationRunning);
    elements.runSimulationButton.innerHTML = simulationRunning
      ? '<span aria-hidden="true">&#10074;&#10074;</span>Pause traffic'
      : '<span aria-hidden="true">&#9654;</span>Run traffic';
    if (failedNodeId) {
      const failedNode = state.nodes.find((node) => node.id === failedNodeId);
      elements.simulationState.textContent = "Failure active";
      elements.simulationState.style.color = "var(--danger)";
      elements.affectedPaths.textContent = String(affectedConnectionIds.size);
      elements.affectedPaths.style.color = affectedConnectionIds.size
        ? "var(--danger)"
        : "var(--green)";
      elements.simulationMessage.textContent = `${failedNode?.name || "Selected service"} failure reaches ${affectedNodeIds.size} downstream node${affectedNodeIds.size === 1 ? "" : "s"}.`;
    } else {
      elements.simulationState.textContent = simulationRunning ? "Traffic running" : "Ready";
      elements.simulationState.style.color = simulationRunning
        ? "var(--flow-cyan)"
        : "var(--green)";
      elements.affectedPaths.textContent = "0";
      elements.affectedPaths.style.color = "var(--green)";
      elements.simulationMessage.textContent = selectedNodeId
        ? "Selected node is ready for failure rehearsal."
        : "Select a node to rehearse failure.";
    }
  }

  function toggleTrafficSimulation() {
    simulationRunning = !simulationRunning;
    elements.statusMessage.textContent = simulationRunning
      ? "Live traffic simulation started"
      : "Traffic simulation paused";
    elements.statusMessage.style.color = simulationRunning ? "var(--cyan)" : "var(--muted)";
    renderSimulation();
    renderConnections();
  }

  function injectFailure() {
    if (!selectedNodeId) {
      elements.statusMessage.textContent = "Select a node before injecting a failure";
      elements.statusMessage.style.color = "var(--amber)";
      return;
    }
    failedNodeId = selectedNodeId;
    simulationRunning = true;
    traceFailure(failedNodeId);
    renderAll();
    const node = state.nodes.find((item) => item.id === failedNodeId);
    elements.statusMessage.textContent = `${node?.name || "Service"} failure injected`;
    elements.statusMessage.style.color = "var(--danger)";
  }

  function resetSimulation() {
    simulationRunning = false;
    failedNodeId = null;
    affectedNodeIds = new Set();
    affectedConnectionIds = new Set();
    renderAll();
    elements.statusMessage.textContent = "Simulation reset";
    elements.statusMessage.style.color = "var(--green)";
  }

  function renderChecks() {
    const checks = architectureChecks();
    elements.checksTitle.textContent = `${checks.length} checks`;
    elements.checksList.replaceChildren();
    checks.forEach((check) => {
      const item = document.createElement("article");
      item.className = `flow-check-item ${check.tone}`;
      const title = document.createElement("strong");
      title.textContent = check.title;
      const detail = document.createElement("small");
      detail.textContent = check.detail;
      item.append(title, detail);
      elements.checksList.append(item);
    });
  }

  function renderSelectionBar() {
    const count = selectedIds().length;
    const hasConnection = Boolean(selectedConnectionId);
    elements.selectionBar.hidden = count === 0 && !hasConnection;
    elements.selectionLabel.textContent = hasConnection
      ? "Path selected"
      : `${count} service${count === 1 ? "" : "s"} selected`;
    elements.renameSelectionButton.hidden = count !== 1;
    elements.connectSelectionButton.hidden = count !== 1;
    elements.duplicateSelectionButton.hidden = count === 0;
    elements.alignRowButton.hidden = count < 2;
    elements.alignColumnButton.hidden = count < 2;
    elements.distributeSelectionButton.hidden = count < 3;
    elements.fitSelectionButton.hidden = count === 0;
    elements.selectionBar.querySelector(".flow-selection-divider").hidden = count < 2;
  }

  function renderLens() {
    const studio = elements.canvas.closest(".flow-studio");
    studio.dataset.flowLens = activeLens;
    const legends = {
      build: "Edit services and trust paths.",
      trust: "Unencrypted paths stand out; controls and boundaries are labelled.",
      cost: "Planning estimates appear on every AWS service.",
      resilience: "Environment and criticality are visible at a glance.",
    };
    elements.lensLegend.textContent = legends[activeLens] || legends.build;
    elements.lensButtons.forEach((button) => {
      const active = button.dataset.flowLens === activeLens;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function renderCounts() {
    elements.nodeCount.textContent = String(state.nodes.length);
    elements.connectionCount.textContent = String(state.connections.length);
    elements.undoButton.disabled = history.length === 0;
    elements.redoButton.disabled = future.length === 0;
    elements.deleteButton.disabled = selectedIds().length === 0 && !selectedConnectionId;
    renderSelectionBar();
  }

  function renderAll() {
    renderNodes();
    renderConnections();
    renderMinimap();
    renderInspector();
    renderChecks();
    renderScore();
    renderSimulation();
    renderCounts();
    renderLens();
    renderLibrary();
  }

  function refreshLayout() {
    renderConnections();
    renderMinimap();
  }

  function syncControls() {
    elements.architectureName.value = state.name;
    elements.region.value = state.region;
    elements.gridToggle.checked = state.grid;
    syncViewportControls();
    elements.canvas.classList.toggle("is-gridless", !state.grid);
  }

  function iconForTemplate(name) {
    const icon = findIcon(name, "service");
    if (!icon) {
      throw new Error(`Missing AWS icon: ${name}`);
    }
    return icon;
  }

  function templateDefinition(name) {
    const definitions = {
      serverless: {
        title: "Serverless API",
        nodes: [
          ["Amazon CloudFront", 0.09, 0.2, "Global edge"],
          ["AWS WAF", 0.23, 0.2, "Edge protection"],
          ["Amazon API Gateway", 0.38, 0.2, "Public API"],
          ["AWS Lambda", 0.55, 0.2, "Request processor"],
          ["Amazon DynamoDB", 0.75, 0.42, "Application state"],
          ["Amazon Simple Storage Service", 0.55, 0.48, "Object archive"],
          ["Amazon CloudWatch", 0.75, 0.78, "Service telemetry"],
          ["Amazon Cognito", 0.23, 0.78, "Customer identity"],
        ],
        links: [
          [0, 1],
          [1, 2],
          [2, 3],
          [3, 4],
          [3, 5],
          [3, 6],
          [7, 2],
        ],
      },
      events: {
        title: "Event pipeline",
        nodes: [
          ["Amazon EventBridge", 0.09, 0.2, "Event ingress"],
          ["AWS Step Functions", 0.29, 0.2, "Workflow orchestrator"],
          ["Amazon Simple Queue Service", 0.49, 0.2, "Durable work queue"],
          ["AWS Lambda", 0.7, 0.2, "Event worker"],
          ["Amazon DynamoDB", 0.8, 0.47, "Processing state"],
          ["Amazon Simple Storage Service", 0.55, 0.47, "Result archive"],
          ["Amazon CloudWatch", 0.7, 0.78, "Pipeline telemetry"],
          ["AWS Identity and Access Management", 0.29, 0.78, "Execution roles"],
        ],
        links: [
          [0, 1],
          [1, 2],
          [2, 3],
          [3, 4],
          [3, 5],
          [3, 6],
          [7, 1],
        ],
      },
      web: {
        title: "Resilient web app",
        nodes: [
          ["Amazon Route 53", 0.07, 0.2, "Global DNS"],
          ["Amazon CloudFront", 0.2, 0.2, "Global edge"],
          ["AWS WAF", 0.34, 0.2, "Edge protection"],
          ["Elastic Load Balancing", 0.49, 0.2, "Application load balancer"],
          ["Amazon EC2 Auto Scaling", 0.67, 0.2, "Application fleet"],
          ["Amazon RDS", 0.82, 0.44, "Primary database"],
          ["Amazon Simple Storage Service", 0.49, 0.47, "Static assets"],
          ["Amazon CloudWatch", 0.67, 0.78, "Operations telemetry"],
          ["AWS Backup", 0.82, 0.78, "Recovery vault"],
        ],
        links: [
          [0, 1],
          [1, 2],
          [2, 3],
          [3, 4],
          [4, 5],
          [6, 1],
          [4, 7],
          [5, 8],
        ],
      },
      "claude-rag": {
        title: "Claude RAG assistant",
        nodes: [
          ["Amazon API Gateway", 0.1, 0.2, "Chat API"],
          ["AWS Lambda", 0.27, 0.2, "Orchestrator"],
          ["Claude", 0.46, 0.2, "Claude — reasoning"],
          ["AI Guardrails", 0.64, 0.2, "Safety filter"],
          ["Embeddings Model", 0.27, 0.48, "Embeddings"],
          ["Vector Database", 0.46, 0.48, "Knowledge index"],
          ["Amazon Simple Storage Service", 0.64, 0.48, "Source documents"],
          ["Amazon CloudWatch", 0.46, 0.8, "Token & latency telemetry"],
        ],
        links: [
          [0, 1],
          [1, 2],
          [2, 3],
          [1, 4],
          [4, 5],
          [5, 6],
          [1, 7],
        ],
      },
      "ai-agent": {
        title: "AI agent platform",
        nodes: [
          ["Amazon API Gateway", 0.1, 0.2, "Agent API"],
          ["AI Agent", 0.28, 0.2, "Planner / orchestrator"],
          ["Foundation Model", 0.47, 0.2, "Reasoning model"],
          ["AI Guardrails", 0.65, 0.2, "Policy guardrails"],
          ["AWS Lambda", 0.28, 0.48, "Tool functions"],
          ["Amazon DynamoDB", 0.47, 0.48, "Agent memory"],
          ["Vector Database", 0.65, 0.48, "Retrieval"],
          ["Amazon CloudWatch", 0.47, 0.8, "Traces & evals"],
        ],
        links: [
          [0, 1],
          [1, 2],
          [2, 3],
          [1, 4],
          [1, 5],
          [1, 6],
          [1, 7],
        ],
      },
      chatbot: {
        title: "GenAI chatbot",
        nodes: [
          ["Amazon CloudFront", 0.08, 0.2, "Edge"],
          ["Amazon API Gateway", 0.25, 0.2, "Chat API"],
          ["AWS Lambda", 0.42, 0.2, "Backend"],
          ["ChatGPT", 0.6, 0.2, "ChatGPT"],
          ["AI Guardrails", 0.78, 0.2, "Moderation"],
          ["Amazon Cognito", 0.25, 0.48, "Customer auth"],
          ["Amazon DynamoDB", 0.6, 0.48, "Conversation history"],
          ["Amazon CloudWatch", 0.6, 0.8, "Telemetry"],
        ],
        links: [
          [0, 1],
          [1, 2],
          [2, 3],
          [3, 4],
          [5, 1],
          [2, 6],
          [2, 7],
        ],
      },
    };
    return definitions[name];
  }

  function applyTemplate(name, options = {}) {
    if (name === "blank") {
      const clear = () => {
        state.name = "Untitled architecture";
        state.nodes = [];
        state.connections = [];
        clearSelection();
        Object.assign(state, normalizeViewport({ zoom: 1, panX: 0, panY: 0 }));
        connectSourceId = null;
        resetSimulationState();
      };
      if (options.initial) {
        clear();
        renderAll();
      } else {
        commit("Blank canvas ready", clear);
      }
      elements.architectureName.value = state.name;
      return;
    }
    const definition = templateDefinition(name);
    if (!definition) {
      return;
    }
    const build = () => {
      state.name = definition.title;
      state.nodes = definition.nodes.map(([service, x, y, nodeName], index) =>
        makeNode(iconForTemplate(service), x, y, {
          name: nodeName,
          criticality: index < 3 ? "high" : "medium",
          notes: `Official ${service} component in the ${definition.title} flow.`,
        })
      );
      state.connections = definition.links.map(([from, to]) => ({
        id: nextConnectionId(),
        from: state.nodes[from].id,
        to: state.nodes[to].id,
        ...connectionDefaults(state.nodes[from].id, state.nodes[to].id),
      }));
      recentIconIds = state.nodes.slice(0, 4).map((node) => node.iconId);
      const initialSelection = state.nodes[1]?.id || state.nodes[0]?.id || null;
      setNodeSelection(initialSelection ? [initialSelection] : [], initialSelection);
      Object.assign(state, normalizeViewport({ zoom: 1, panX: 0, panY: 0 }));
      connectSourceId = null;
      resetSimulationState();
    };
    if (options.initial) {
      build();
      syncControls();
      renderAll();
      markSaved("Template ready");
    } else {
      commit(`${definition.title} template loaded`, build);
      elements.architectureName.value = state.name;
    }
  }

  function createProject(project = {}) {
    const template = templateDefinition(project.template) ? project.template : "blank";
    applyTemplate(template, { initial: true });

    const stageEnvironment = {
      production: "Production",
      prototype: "Development",
      migration: "Staging",
      learning: "Development",
    };
    const environment = stageEnvironment[project.stage] || "Production";

    state.name =
      typeof project.name === "string" && project.name.trim()
        ? project.name.trim().slice(0, 80)
        : state.name;
    state.region =
      typeof project.region === "string" && project.region ? project.region : state.region;
    state.nodes.forEach((node) => {
      node.environment = environment;
    });

    history.length = 0;
    future = [];
    selectedConnectionId = null;
    resetSimulationState();
    syncControls();
    renderAll();
    markUnsaved(`${state.name} created`);
    elements.architectureName.dispatchEvent(new Event("change", { bubbles: true }));
    global.dispatchEvent(
      new CustomEvent("atlas:projectcreated", {
        detail: {
          name: state.name,
          template,
          region: state.region,
          stage: project.stage || "production",
        },
      })
    );
  }

  function updateSelectedNode(field, value) {
    const node = selectedNode();
    if (!node || node[field] === value) return;
    const nodeId = node.id;
    commit(`${node.name} updated`, () => {
      const current = state.nodes.find((item) => item.id === nodeId);
      if (current) current[field] = value;
    });
  }

  function updateSelectedConnection(field, value) {
    const connection = selectedConnection();
    if (!connection || connection[field] === value) return;
    const connectionId = connection.id;
    commit("Architecture path updated", () => {
      const current = state.connections.find((item) => item.id === connectionId);
      if (current) current[field] = value;
    });
  }

  function setInspectorTab(tab) {
    inspectorTab = tab;
    elements.inspectorTabs.forEach((button) => {
      const active = button.dataset.inspectorTab === tab;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
    });
    elements.inspectPanel.hidden = tab !== "inspect";
    elements.analyzePanel.hidden = tab !== "analyze";
  }

  function adjustZoom(direction) {
    const levels = [0.5, 0.67, 0.8, 1, 1.25, 1.5, 2];
    const currentIndex = levels.reduce(
      (closest, level, index) =>
        Math.abs(level - state.zoom) < Math.abs(levels[closest] - state.zoom) ? index : closest,
      0
    );
    const nextIndex = clamp(currentIndex + direction, 0, levels.length - 1);
    setViewport(zoomAt(viewport(), levels[nextIndex], { x: 0.5, y: 0.5 }), {
      message: `Canvas zoom set to ${Math.round(levels[nextIndex] * 100)}%`,
      save: true,
    });
  }

  function fitArchitecture() {
    const next = fitViewport(state.nodes, { padding: 0.14 });
    setViewport(next, { message: "Architecture fitted in view", save: true });
  }

  function fitSelection() {
    const chosen = state.nodes.filter((node) => selectedNodeIds.has(node.id));
    if (!chosen.length) return;
    setViewport(fitViewport(chosen, { padding: 0.22 }), {
      message: `${chosen.length} selected service${chosen.length === 1 ? "" : "s"} fitted in view`,
      save: true,
    });
  }

  function duplicateSelection() {
    const ids = selectedIds();
    if (!ids.length) return;
    const originals = new Set(ids);
    commit(`Duplicated ${ids.length} service${ids.length === 1 ? "" : "s"}`, () => {
      const idMap = new Map();
      const copies = state.nodes
        .filter((node) => originals.has(node.id))
        .map((node) => {
          const id = nextNodeId();
          idMap.set(node.id, id);
          const directionX = node.x > 0.82 ? -1 : 1;
          const directionY = node.y > 0.82 ? -1 : 1;
          return {
            ...node,
            id,
            name: `${node.name} copy`.slice(0, 60),
            x: clamp(node.x + directionX * 0.035, 0.04, 0.96),
            y: clamp(node.y + directionY * 0.045, 0.06, 0.94),
          };
        });
      const copiedConnections = state.connections
        .filter((connection) => originals.has(connection.from) && originals.has(connection.to))
        .map((connection) => ({
          ...connection,
          id: nextConnectionId(),
          from: idMap.get(connection.from),
          to: idMap.get(connection.to),
        }));
      state.nodes.push(...copies);
      state.connections.push(...copiedConnections);
      setNodeSelection(
        copies.map((node) => node.id),
        copies[0]?.id || null
      );
    });
  }

  function copySelection() {
    const ids = selectedIds();
    if (!ids.length) return false;
    const chosen = new Set(ids);
    selectionClipboard = {
      nodes: state.nodes.filter((node) => chosen.has(node.id)).map((node) => ({ ...node })),
      connections: state.connections
        .filter((connection) => chosen.has(connection.from) && chosen.has(connection.to))
        .map((connection) => ({ ...connection })),
    };
    elements.statusMessage.textContent = `${ids.length} service${ids.length === 1 ? "" : "s"} copied`;
    elements.statusMessage.style.color = "var(--cyan)";
    return true;
  }

  function pasteSelection() {
    if (!selectionClipboard?.nodes?.length) return false;
    commit(
      `Pasted ${selectionClipboard.nodes.length} service${selectionClipboard.nodes.length === 1 ? "" : "s"}`,
      () => {
        const idMap = new Map();
        const copies = selectionClipboard.nodes.map((node) => {
          const id = nextNodeId();
          idMap.set(node.id, id);
          return {
            ...node,
            id,
            name: `${node.name} copy`.slice(0, 60),
            x: clamp(node.x + 0.045, 0.04, 0.96),
            y: clamp(node.y + 0.055, 0.06, 0.94),
          };
        });
        const connections = selectionClipboard.connections.map((connection) => ({
          ...connection,
          id: nextConnectionId(),
          from: idMap.get(connection.from),
          to: idMap.get(connection.to),
        }));
        state.nodes.push(...copies);
        state.connections.push(...connections);
        setNodeSelection(
          copies.map((node) => node.id),
          copies[0]?.id || null
        );
      }
    );
    return true;
  }

  function alignSelection(alignment, label) {
    const ids = selectedIds();
    if (ids.length < 2) return;
    commit(label, () => {
      state.nodes = alignNodes(state.nodes, ids, alignment);
    });
  }

  function distributeSelection() {
    const ids = selectedIds();
    if (ids.length < 3) return;
    const chosen = state.nodes.filter((node) => selectedNodeIds.has(node.id));
    const spreadX = Math.max(...chosen.map((node) => node.x)) - Math.min(...chosen.map((node) => node.x));
    const spreadY = Math.max(...chosen.map((node) => node.y)) - Math.min(...chosen.map((node) => node.y));
    const axis = spreadX >= spreadY ? "x" : "y";
    commit(`Selection distributed ${axis === "x" ? "horizontally" : "vertically"}`, () => {
      state.nodes = distributeNodes(state.nodes, ids, axis);
    });
  }

  function nudgeSelection(dx, dy) {
    const ids = selectedIds();
    if (!ids.length) return;
    const bounded = boundedGroupDelta(state.nodes, ids, dx, dy);
    commit("Selection nudged", () => {
      state.nodes = nudgeNodes(state.nodes, ids, bounded.dx, bounded.dy);
    });
  }

  function autoLayoutArchitecture() {
    if (!state.nodes.length) {
      return;
    }
    commit("Architecture arranged", () => {
      const indegree = new Map(state.nodes.map((node) => [node.id, 0]));
      const outgoing = new Map(state.nodes.map((node) => [node.id, []]));
      state.connections.forEach((connection) => {
        if (indegree.has(connection.to) && outgoing.has(connection.from)) {
          indegree.set(connection.to, indegree.get(connection.to) + 1);
          outgoing.get(connection.from).push(connection.to);
        }
      });
      const depth = new Map();
      const queue = state.nodes
        .filter((node) => indegree.get(node.id) === 0)
        .map((node) => node.id);
      if (!queue.length) {
        queue.push(state.nodes[0].id);
      }
      queue.forEach((id) => depth.set(id, 0));
      while (queue.length) {
        const id = queue.shift();
        outgoing.get(id)?.forEach((next) => {
          depth.set(next, Math.max(depth.get(next) || 0, (depth.get(id) || 0) + 1));
          indegree.set(next, indegree.get(next) - 1);
          if (indegree.get(next) <= 0) {
            queue.push(next);
          }
        });
      }
      state.nodes.forEach((node, index) => {
        if (!depth.has(node.id)) {
          depth.set(node.id, index % 4);
        }
      });
      const maxDepth = Math.max(1, ...depth.values());
      const layers = new Map();
      state.nodes.forEach((node) => {
        const layer = depth.get(node.id);
        layers.set(layer, [...(layers.get(layer) || []), node]);
      });
      layers.forEach((nodes, layer) => {
        nodes.forEach((node, index) => {
          node.x = 0.1 + (layer / maxDepth) * 0.78;
          node.y = nodes.length === 1 ? 0.48 : 0.16 + (index / (nodes.length - 1)) * 0.66;
        });
      });
      failedNodeId = null;
      affectedNodeIds = new Set();
      affectedConnectionIds = new Set();
    });
    setViewport(fitViewport(state.nodes, { padding: 0.14 }));
  }

  function saveArchitecture() {
    try {
      global.localStorage.setItem(storageKey, architectureSnapshot());
      markSaved("Architecture saved locally");
    } catch {
      elements.statusMessage.textContent = "Local save is unavailable";
      elements.statusMessage.style.color = "var(--danger)";
    }
  }

  function exportArchitecture() {
    const payload = {
      format: "aws-command-atlas-flow-v1",
      exportedAt: new Date().toISOString(),
      iconRelease: catalogMeta.release,
      architecture: safeParse(architectureSnapshot()),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${
      state.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "aws-architecture"
    }.json`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    elements.statusMessage.textContent = "Architecture exported as JSON";
    elements.statusMessage.style.color = "var(--cyan)";
  }

  function escapeXml(value) {
    return String(value).replace(
      /[<>&"']/g,
      (character) =>
        ({
          "<": "&lt;",
          ">": "&gt;",
          "&": "&amp;",
          '"': "&quot;",
          "'": "&apos;",
        })[character]
    );
  }

  async function iconAsDataUrl(path) {
    try {
      const response = await fetch(path);
      if (!response.ok) {
        throw new Error("Icon unavailable");
      }
      const blob = await response.blob();
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch {
      return path;
    }
  }

  async function exportSvgArchitecture() {
    const width = 1600;
    const height = 900;
    const iconEntries = await Promise.all(
      state.nodes.map(async (node) => [node.id, await iconAsDataUrl(node.iconPath)])
    );
    const iconMap = new Map(iconEntries);
    const nodeMap = new Map(state.nodes.map((node) => [node.id, node]));
    const lines = state.connections
      .map((connection) => {
        const from = nodeMap.get(connection.from);
        const to = nodeMap.get(connection.to);
        if (!from || !to) {
          return "";
        }
        const x1 = from.x * width;
        const y1 = from.y * height;
        const x2 = to.x * width;
        const y2 = to.y * height;
        const bend = Math.max(60, Math.abs(x2 - x1) * 0.42) * (x2 >= x1 ? 1 : -1);
        const dash =
          connection.type === "event" || connection.type === "telemetry"
            ? ' stroke-dasharray="10 8"'
            : "";
        return `<path d="M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}" fill="none" stroke="#9db7c3" stroke-width="3"${dash} marker-end="url(#arrow)"/><text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 12}" fill="#bfd0d7" font-size="16" text-anchor="middle">${escapeXml(connection.label || "Path")}</text>`;
      })
      .join("");
    const nodes = state.nodes
      .map((node) => {
        const x = node.x * width;
        const y = node.y * height;
        return `<g transform="translate(${x - 58} ${y - 58})"><rect width="116" height="116" rx="6" fill="#07141d" stroke="${criticalityColors[node.criticality] || criticalityColors.medium}"/><image href="${escapeXml(iconMap.get(node.id))}" x="31" y="12" width="54" height="54"/><text x="58" y="88" fill="#f5fafc" font-size="15" font-weight="700" text-anchor="middle">${escapeXml(node.name.slice(0, 22))}</text><text x="58" y="106" fill="#8fa3ad" font-size="11" text-anchor="middle">${escapeXml(node.environment)}</text></g>`;
      })
      .join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M 32 0 L 0 0 0 32" fill="none" stroke="#16303c" stroke-width="1"/></pattern><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="#9db7c3"/></marker></defs><rect width="100%" height="100%" fill="#06131d"/><rect width="100%" height="100%" fill="url(#grid)"/><text x="38" y="48" fill="#ffffff" font-size="24" font-family="system-ui" font-weight="700">${escapeXml(state.name)}</text><text x="38" y="74" fill="#8fa3ad" font-size="14" font-family="system-ui">${escapeXml(state.region)} · AWS Flow Studio</text><g font-family="system-ui">${lines}${nodes}</g></svg>`;
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${
      state.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "aws-architecture"
    }.svg`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    elements.statusMessage.textContent = "Architecture exported as SVG";
    elements.statusMessage.style.color = "var(--cyan)";
  }

  /**
   * Validate an architecture-shaped object and make it the live canvas.
   *
   * Shared by the JSON file importer and by generated sources such as the IaC
   * importer, so every entry point resolves icons, clamps coordinates, and
   * normalises enums the same way. Nodes whose service cannot be matched to a
   * catalog icon are dropped and reported back rather than failing the import.
   *
   * @returns {{imported: number, skipped: string[], connections: number}}
   */
  function adoptArchitecture(imported, label = "Architecture imported") {
    if (!imported || !Array.isArray(imported.nodes) || !Array.isArray(imported.connections)) {
      throw new Error("This file does not contain an AWS Flow Studio architecture.");
    }
    const skipped = [];
    const validNodes = imported.nodes
      .map((node) => {
        const icon =
          catalog.find((item) => item.id === node.iconId) ||
          findIcon(node.serviceName || node.name || "");
        if (!icon) {
          skipped.push(String(node.name || node.serviceName || "Unknown service"));
          return null;
        }
        return {
          ...makeNode(
            icon,
            Number.isFinite(Number(node.x)) ? Number(node.x) : 0.5,
            Number.isFinite(Number(node.y)) ? Number(node.y) : 0.5
          ),
          id: String(node.id || nextNodeId()),
          name: String(node.name || icon.name).slice(0, 60),
          environment: ["Production", "Staging", "Development", "Shared"].includes(node.environment)
            ? node.environment
            : "Production",
          criticality: ["high", "medium", "low"].includes(node.criticality)
            ? node.criticality
            : "medium",
          zone: ZONE_IDS.includes(node.zone) ? node.zone : inferZone(icon.name, node.name),
          notes: String(node.notes || "").slice(0, 280),
        };
      })
      .filter(Boolean);
    const nodeIds = new Set(validNodes.map((node) => node.id));
    const validConnections = imported.connections
      .filter(
        (connection) => nodeIds.has(String(connection.from)) && nodeIds.has(String(connection.to))
      )
      .map((connection) => ({
        id: String(connection.id || nextConnectionId()),
        from: String(connection.from),
        to: String(connection.to),
        type: ["request", "event", "data", "telemetry", "replication"].includes(connection.type)
          ? connection.type
          : "request",
        label: String(connection.label || "HTTPS").slice(0, 32),
        encrypted: connection.encrypted !== false,
      }));
    commit(label, () => {
      state.name = String(imported.name || "Imported architecture").slice(0, 80);
      state.region = String(imported.region || "us-east-1");
      state.grid = imported.grid !== false;
      Object.assign(
        state,
        normalizeViewport({
          zoom: Number(imported.zoom) || 1,
          panX: Number(imported.panX) || 0,
          panY: Number(imported.panY) || 0,
        })
      );
      state.nodes = validNodes;
      state.connections = validConnections;
      const firstNode = validNodes[0]?.id || null;
      setNodeSelection(firstNode ? [firstNode] : [], firstNode);
      resetSimulationState();
    });
    syncControls();
    return { imported: validNodes.length, skipped, connections: validConnections.length };
  }

  async function importArchitecture(file) {
    try {
      const payload = safeParse(await file.text());
      const result = adoptArchitecture(payload?.architecture || payload);
      elements.statusMessage.textContent = `${result.imported} nodes imported`;
      elements.statusMessage.style.color = "var(--green)";
    } catch (error) {
      elements.statusMessage.textContent = error.message || "Architecture import failed";
      elements.statusMessage.style.color = "var(--danger)";
    } finally {
      elements.importInput.value = "";
    }
  }

  function resetSimulationState() {
    simulationRunning = false;
    failedNodeId = null;
    affectedNodeIds = new Set();
    affectedConnectionIds = new Set();
  }

  function undo() {
    if (!history.length) {
      return;
    }
    future.push(historySnapshot());
    restoreSnapshot(history.pop());
    markUnsaved("Undid last architecture change");
  }

  function redo() {
    if (!future.length) {
      return;
    }
    history.push(historySnapshot());
    restoreSnapshot(future.pop());
    markUnsaved("Restored architecture change");
  }

  function handleNodeActivation(nodeId) {
    if (editorMode === "connect") {
      if (!connectSourceId) {
        connectSourceId = nodeId;
        setNodeSelection([nodeId], nodeId);
        elements.canvasHint.textContent = "Now choose the destination node";
        renderNodes();
        renderInspector();
        return;
      }
      addConnection(connectSourceId, nodeId);
      elements.canvasHint.textContent = "Select a source node, then a destination";
      return;
    }
    setNodeSelection([nodeId], nodeId);
    renderAll();
  }

  elements.modeButtons.forEach((button) => {
    button.addEventListener("click", () => setMode(button.dataset.flowMode));
  });

  elements.iconTypeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      iconType = button.dataset.iconType;
      elements.iconTypeButtons.forEach((candidate) => {
        const active = candidate === button;
        candidate.classList.toggle("is-active", active);
        candidate.setAttribute("aria-pressed", String(active));
      });
      renderCategories();
      renderLibrary();
    });
  });

  elements.iconSearch.addEventListener("input", renderLibrary);
  elements.categoryFilter.addEventListener("change", renderLibrary);
  elements.iconGrid.addEventListener("click", (event) => {
    const tile = event.target.closest("[data-icon-id]");
    if (!tile) {
      return;
    }
    const icon = catalog.find((item) => item.id === tile.dataset.iconId);
    if (icon) {
      addNode(icon);
      if (event.detail === 0) {
        global.requestAnimationFrame(() => {
          elements.nodeLayer.querySelector(`[data-node-id="${selectedNodeId}"]`)?.focus();
        });
      }
    }
  });
  elements.recentIcons.addEventListener("click", (event) => {
    const tile = event.target.closest("[data-icon-id]");
    if (!tile) {
      return;
    }
    const icon = catalog.find((item) => item.id === tile.dataset.iconId);
    if (icon) {
      addNode(icon);
      if (event.detail === 0) {
        global.requestAnimationFrame(() => {
          elements.nodeLayer.querySelector(`[data-node-id="${selectedNodeId}"]`)?.focus();
        });
      }
    }
  });
  [elements.iconGrid, elements.recentIcons].forEach((library) => {
    library.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const tile = event.target.closest("[data-icon-id]");
      if (!tile) return;
      event.preventDefault();
      tile.click();
    });
    library.addEventListener("dragstart", (event) => {
      const tile = event.target.closest("[data-icon-id]");
      if (!tile || !event.dataTransfer) return;
      event.dataTransfer.effectAllowed = "copy";
      event.dataTransfer.setData("text/aws-icon-id", tile.dataset.iconId);
      event.dataTransfer.setData("text/plain", tile.dataset.iconId);
    });
  });
  elements.canvas.addEventListener("dragover", (event) => {
    if (!event.dataTransfer) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    elements.canvas.classList.add("is-drag-target");
  });
  elements.canvas.addEventListener("dragleave", (event) => {
    if (!elements.canvas.contains(event.relatedTarget)) {
      elements.canvas.classList.remove("is-drag-target");
    }
  });
  elements.canvas.addEventListener("drop", (event) => {
    event.preventDefault();
    elements.canvas.classList.remove("is-drag-target");
    const iconId =
      event.dataTransfer?.getData("text/aws-icon-id") ||
      event.dataTransfer?.getData("text/plain");
    const icon = catalog.find((item) => item.id === iconId);
    if (!icon) return;
    const point = screenToWorld(screenPoint(event.clientX, event.clientY), viewport());
    addNodeAt(
      icon,
      point.x,
      point.y
    );
  });
  document.addEventListener("dragend", () => elements.canvas.classList.remove("is-drag-target"));

  elements.nodeLayer.addEventListener("pointerdown", (event) => {
    const nodeElement = event.target.closest("[data-node-id]");
    if (!nodeElement) {
      return;
    }
    const nodeId = nodeElement.dataset.nodeId;
    if (event.target.closest("[data-flow-port]")) {
      const node = state.nodes.find((item) => item.id === nodeId);
      if (!node) return;
      setNodeSelection([nodeId], nodeId);
      connectionDraft = {
        fromId: nodeId,
        current: worldToScreen(node, viewport()),
      };
      setInspectorTab("inspect");
      renderConnections();
      renderInspector();
      renderCounts();
      nodeElement.setPointerCapture?.(event.pointerId);
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    pendingConnectFromId = null;
    if (editorMode === "pan" || spacePressed || event.button === 1) return;
    if (editorMode === "connect") {
      handleNodeActivation(nodeId);
      return;
    }
    if (event.shiftKey) {
      toggleNodeSelection(nodeId);
      if (!selectedNodeIds.has(nodeId)) {
        renderAll();
        return;
      }
    } else if (!selectedNodeIds.has(nodeId)) {
      setNodeSelection([nodeId], nodeId);
    } else {
      selectedNodeId = nodeId;
      selectedConnectionId = null;
    }
    setInspectorTab("inspect");
    [...elements.nodeLayer.querySelectorAll("[data-node-id]")].forEach((candidate) => {
      candidate.classList.toggle("is-selected", selectedNodeIds.has(candidate.dataset.nodeId));
    });
    renderConnections();
    renderInspector();
    renderCounts();
    renderSimulation();
    const chosen = state.nodes.filter((node) => selectedNodeIds.has(node.id));
    if (!chosen.length) return;
    dragState = {
      nodes: chosen.map((node) => ({ node, x: node.x, y: node.y })),
      startX: event.clientX,
      startY: event.clientY,
      snapshot: historySnapshot(),
      moved: false,
    };
    nodeElement.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  });

  elements.nodeLayer.addEventListener("click", (event) => {
    if (event.detail !== 0) return;
    const nodeElement = event.target.closest("[data-node-id]");
    if (!nodeElement) return;
    const nodeId = nodeElement.dataset.nodeId;
    handleNodeActivation(nodeId);
    global.requestAnimationFrame(() => {
      elements.nodeLayer.querySelector(`[data-node-id="${nodeId}"]`)?.focus();
    });
  });

  elements.nodeLayer.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const nodeElement = event.target.closest("[data-node-id]");
    if (!nodeElement) return;
    event.preventDefault();
    nodeElement.click();
  });

  elements.nodeLayer.addEventListener("pointermove", (event) => {
    if (connectionDraft) {
      connectionDraft.current = screenPoint(event.clientX, event.clientY);
      renderConnections();
      return;
    }
    if (!dragState) {
      return;
    }
    const rect = elements.canvas.getBoundingClientRect();
    const requestedDx = (event.clientX - dragState.startX) / Math.max(1, rect.width) / state.zoom;
    const requestedDy = (event.clientY - dragState.startY) / Math.max(1, rect.height) / state.zoom;
    const origins = dragState.nodes.map((item) => ({ id: item.node.id, x: item.x, y: item.y }));
    const { dx, dy } = boundedGroupDelta(
      origins,
      origins.map((node) => node.id),
      requestedDx,
      requestedDy
    );
    dragState.moved =
      dragState.moved ||
      Math.abs(event.clientX - dragState.startX) > 2 ||
      Math.abs(event.clientY - dragState.startY) > 2;
    dragState.nodes.forEach((item) => {
      item.node.x = item.x + dx;
      item.node.y = item.y + dy;
      const point = worldToScreen(item.node, viewport());
      const candidate = elements.nodeLayer.querySelector(`[data-node-id="${item.node.id}"]`);
      if (candidate) {
        candidate.style.left = `${point.x * 100}%`;
        candidate.style.top = `${point.y * 100}%`;
      }
    });
    renderConnections();
    renderMinimap();
  });

  function endDrag() {
    if (!dragState) {
      return;
    }
    if (dragState.moved) {
      history.push(dragState.snapshot);
      future = [];
      markUnsaved(
        `${dragState.nodes.length} service${dragState.nodes.length === 1 ? "" : "s"} moved`
      );
      renderNodes();
      renderCounts();
    }
    dragState = null;
  }

  function endConnectionDraft(event) {
    if (!connectionDraft) return false;
    const draft = connectionDraft;
    connectionDraft = null;
    const target = document
      .elementFromPoint?.(event.clientX, event.clientY)
      ?.closest?.("[data-node-id]");
    const targetId = target?.dataset.nodeId;
    if (targetId && targetId !== draft.fromId) {
      addConnection(draft.fromId, targetId);
      setMode("select");
      return true;
    }
    if (targetId === draft.fromId) {
      elements.statusMessage.textContent = "Connection cancelled";
      elements.statusMessage.style.color = "var(--muted)";
      renderConnections();
      return true;
    }
    pendingConnectFromId = draft.fromId;
    setMode("select");
    const studio = elements.canvas.closest(".flow-studio");
    studio.classList.remove("is-library-collapsed");
    elements.libraryToggle.setAttribute("aria-expanded", "true");
    elements.iconSearch.value = "";
    renderLibrary();
    elements.statusMessage.textContent = "Choose a service to add and connect in one step";
    elements.statusMessage.style.color = "var(--cyan)";
    global.requestAnimationFrame(() => elements.iconSearch.focus());
    renderConnections();
    return true;
  }

  elements.nodeLayer.addEventListener("pointerup", (event) => {
    if (!endConnectionDraft(event)) endDrag();
  });
  elements.nodeLayer.addEventListener("pointercancel", () => {
    if (connectionDraft) {
      connectionDraft = null;
      renderConnections();
    }
    endDrag();
  });

  function selectConnection(connectionId, { restoreFocus = false } = {}) {
    if (!state.connections.some((connection) => connection.id === connectionId)) return;
    selectedConnectionId = connectionId;
    selectedNodeId = null;
    selectedNodeIds = new Set();
    setInspectorTab("inspect");
    renderAll();
    if (restoreFocus) {
      global.requestAnimationFrame(() => {
        elements.connections
          .querySelector(`[data-connection-id="${connectionId}"][tabindex]`)
          ?.focus();
      });
    }
  }

  elements.connections.addEventListener("click", (event) => {
    const path = event.target.closest("[data-connection-id]");
    if (!path) return;
    selectConnection(path.dataset.connectionId);
  });

  elements.connections.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const path = event.target.closest("[data-connection-id]");
    if (!path) return;
    event.preventDefault();
    selectConnection(path.dataset.connectionId, { restoreFocus: true });
  });

  function updateSelectionBox(start, current) {
    const rect = elements.canvas.getBoundingClientRect();
    const left = Math.min(start.x, current.x) * rect.width;
    const top = Math.min(start.y, current.y) * rect.height;
    const width = Math.abs(current.x - start.x) * rect.width;
    const height = Math.abs(current.y - start.y) * rect.height;
    elements.selectionBox.style.left = `${left}px`;
    elements.selectionBox.style.top = `${top}px`;
    elements.selectionBox.style.width = `${width}px`;
    elements.selectionBox.style.height = `${height}px`;
  }

  elements.canvas.addEventListener("pointerdown", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const wantsPan = editorMode === "pan" || spacePressed || event.button === 1;
    if (wantsPan) {
      canvasInteraction = {
        type: "pan",
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        panX: state.panX,
        panY: state.panY,
        moved: false,
      };
      elements.canvas.classList.add("is-panning");
      elements.canvas.setPointerCapture?.(event.pointerId);
      event.preventDefault();
      return;
    }
    if (editorMode !== "select" || event.button !== 0) return;
    if (
      target?.closest(
        ".flow-node, [data-connection-id], .flow-selection-bar, .flow-lens-bar, .flow-canvas-controls, .flow-minimap"
      )
    ) {
      return;
    }
    const start = screenPoint(event.clientX, event.clientY);
    canvasInteraction = {
      type: "marquee",
      pointerId: event.pointerId,
      start,
      current: start,
      additive: event.shiftKey,
      moved: false,
    };
    elements.selectionBox.hidden = false;
    updateSelectionBox(start, start);
    elements.canvas.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  });

  elements.canvas.addEventListener("pointermove", (event) => {
    if (!canvasInteraction || canvasInteraction.pointerId !== event.pointerId) return;
    if (canvasInteraction.type === "pan") {
      const rect = elements.canvas.getBoundingClientRect();
      const dx = (event.clientX - canvasInteraction.startX) / Math.max(1, rect.width);
      const dy = (event.clientY - canvasInteraction.startY) / Math.max(1, rect.height);
      canvasInteraction.moved = canvasInteraction.moved || Math.abs(dx) + Math.abs(dy) > 0.003;
      setViewport({
        zoom: state.zoom,
        panX: canvasInteraction.panX + dx,
        panY: canvasInteraction.panY + dy,
      });
      return;
    }
    const current = screenPoint(event.clientX, event.clientY);
    canvasInteraction.current = current;
    canvasInteraction.moved =
      canvasInteraction.moved ||
      Math.abs(current.x - canvasInteraction.start.x) +
        Math.abs(current.y - canvasInteraction.start.y) >
        0.008;
    updateSelectionBox(canvasInteraction.start, current);
  });

  function endCanvasInteraction(event) {
    if (!canvasInteraction || canvasInteraction.pointerId !== event.pointerId) return;
    const interaction = canvasInteraction;
    canvasInteraction = null;
    elements.canvas.classList.remove("is-panning");
    elements.canvas.releasePointerCapture?.(event.pointerId);
    if (interaction.type === "pan") {
      if (interaction.moved) markViewportChanged("Canvas view moved");
      return;
    }
    elements.selectionBox.hidden = true;
    if (!interaction.moved) {
      if (!interaction.additive) {
        clearSelection();
        renderAll();
      }
      return;
    }
    const start = screenToWorld(interaction.start, viewport());
    const end = screenToWorld(interaction.current, viewport());
    const canvasRect = elements.canvas.getBoundingClientRect();
    const inside = nodesInRect(state.nodes, {
      x1: start.x,
      y1: start.y,
      x2: end.x,
      y2: end.y,
    }, {
      halfWidth: 56 / Math.max(1, canvasRect.width) / state.zoom,
      halfHeight: 46 / Math.max(1, canvasRect.height) / state.zoom,
    });
    const next = interaction.additive ? [...new Set([...selectedIds(), ...inside])] : inside;
    setNodeSelection(next, inside.at(-1) || next[0] || null);
    renderAll();
  }

  elements.canvas.addEventListener("pointerup", endCanvasInteraction);
  elements.canvas.addEventListener("pointercancel", (event) => {
    if (canvasInteraction?.pointerId !== event.pointerId) return;
    canvasInteraction = null;
    elements.canvas.classList.remove("is-panning");
    elements.selectionBox.hidden = true;
  });

  elements.canvas.addEventListener(
    "wheel",
    (event) => {
      const rect = elements.canvas.getBoundingClientRect();
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        const anchor = screenPoint(event.clientX, event.clientY);
        const nextZoom = state.zoom * Math.exp(-event.deltaY * 0.0025);
        setViewport(zoomAt(viewport(), nextZoom, anchor));
        markViewportChanged(`Canvas zoom set to ${Math.round(state.zoom * 100)}%`);
        return;
      }
      setViewport({
        zoom: state.zoom,
        panX: state.panX - event.deltaX / Math.max(1, rect.width),
        panY: state.panY - event.deltaY / Math.max(1, rect.height),
      });
      markViewportChanged("Canvas view moved");
    },
    { passive: false }
  );

  elements.minimap?.addEventListener("pointerdown", (event) => {
    const rect = elements.minimap.getBoundingClientRect();
    const world = {
      x: clamp((event.clientX - rect.left) / Math.max(1, rect.width), 0, 1),
      y: clamp((event.clientY - rect.top) / Math.max(1, rect.height), 0, 1),
    };
    setViewport({
      zoom: state.zoom,
      panX: -(world.x - 0.5) * state.zoom,
      panY: -(world.y - 0.5) * state.zoom,
    });
    markViewportChanged("Canvas centred from the navigator");
  });

  elements.deleteButton.addEventListener("click", removeSelection);
  elements.contextDeleteButton.addEventListener("click", removeSelection);
  elements.undoButton.addEventListener("click", undo);
  elements.redoButton.addEventListener("click", redo);
  elements.fitButton.addEventListener("click", fitArchitecture);
  elements.fitSelectionButton.addEventListener("click", fitSelection);
  elements.duplicateSelectionButton.addEventListener("click", duplicateSelection);
  elements.alignRowButton.addEventListener("click", () =>
    alignSelection("middle", "Selection aligned into a row")
  );
  elements.alignColumnButton.addEventListener("click", () =>
    alignSelection("center", "Selection aligned into a column")
  );
  elements.distributeSelectionButton.addEventListener("click", distributeSelection);
  elements.connectSelectionButton.addEventListener("click", () => {
    const [nodeId] = selectedIds();
    if (!nodeId) return;
    setMode("connect");
    connectSourceId = nodeId;
    elements.canvasHint.textContent = "Now choose the destination service";
    renderNodes();
  });
  elements.renameSelectionButton.addEventListener("click", () => {
    const [nodeId] = selectedIds();
    if (!nodeId) return;
    const studio = elements.canvas.closest(".flow-studio");
    if (studio.classList.contains("is-inspector-collapsed")) {
      document.getElementById("flowInspectorToggleCompact")?.click();
    }
    setInspectorTab("inspect");
    global.requestAnimationFrame(() => {
      elements.nodeName.focus();
      elements.nodeName.select();
    });
  });
  elements.lensButtons.forEach((button) => {
    button.addEventListener("click", () => {
      activeLens = ["build", "trust", "cost", "resilience"].includes(button.dataset.flowLens)
        ? button.dataset.flowLens
        : "build";
      renderLens();
      renderNodes();
      renderConnections();
    });
  });
  elements.autoLayoutButton.addEventListener("click", autoLayoutArchitecture);
  elements.importButton.addEventListener("click", () => elements.importInput.click());
  elements.importInput.addEventListener("change", () => {
    const [file] = elements.importInput.files;
    if (file) {
      importArchitecture(file);
    }
  });
  elements.saveButton.addEventListener("click", saveArchitecture);
  elements.exportButton.addEventListener("click", exportArchitecture);
  elements.exportSvgButton.addEventListener("click", exportSvgArchitecture);
  elements.runSimulationButton.addEventListener("click", toggleTrafficSimulation);
  elements.injectFailureButton.addEventListener("click", injectFailure);
  elements.resetSimulationButton.addEventListener("click", resetSimulation);
  elements.zoomInButton.addEventListener("click", () => adjustZoom(1));
  elements.zoomOutButton.addEventListener("click", () => adjustZoom(-1));
  elements.libraryToggle.addEventListener("click", () => {
    const studio = elements.canvas.closest(".flow-studio");
    const collapsed = studio.classList.toggle("is-library-collapsed");
    elements.libraryToggle.setAttribute("aria-expanded", String(!collapsed));
    global.setTimeout(refreshLayout, 170);
  });

  elements.inspectorTabs.forEach((button) => {
    button.addEventListener("click", () => setInspectorTab(button.dataset.inspectorTab));
    button.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const currentIndex = elements.inspectorTabs.indexOf(button);
      const nextIndex =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? elements.inspectorTabs.length - 1
            : (currentIndex + (event.key === "ArrowRight" ? 1 : -1) + elements.inspectorTabs.length) %
              elements.inspectorTabs.length;
      const next = elements.inspectorTabs[nextIndex];
      setInspectorTab(next.dataset.inspectorTab);
      next.focus();
    });
  });

  elements.templateButtons.forEach((button) => {
    button.addEventListener("click", () => applyTemplate(button.dataset.flowTemplate));
  });

  elements.architectureName.addEventListener("change", () => {
    const name = elements.architectureName.value.trim() || "Untitled architecture";
    if (name === state.name) return;
    commit("Architecture renamed", () => {
      state.name = name;
    });
  });
  elements.region.addEventListener("change", () => {
    const region = elements.region.value;
    if (region === state.region) return;
    commit(`Region changed to ${region}`, () => {
      state.region = region;
    });
  });
  elements.gridToggle.addEventListener("change", () => {
    state.grid = elements.gridToggle.checked;
    elements.canvas.classList.toggle("is-gridless", !state.grid);
    markViewportChanged(state.grid ? "Grid enabled" : "Grid hidden");
  });
  elements.zoom.addEventListener("change", () => {
    const nextZoom = Number(elements.zoom.value);
    setViewport(zoomAt(viewport(), nextZoom, { x: 0.5, y: 0.5 }), {
      message: `Canvas zoom set to ${Math.round(nextZoom * 100)}%`,
      save: true,
    });
  });

  elements.nodeName.addEventListener("change", () =>
    updateSelectedNode("name", elements.nodeName.value)
  );
  elements.nodeEnvironment.addEventListener("change", () =>
    updateSelectedNode("environment", elements.nodeEnvironment.value)
  );
  elements.nodeZone?.addEventListener("change", () => {
    const zone = normalizeZone(elements.nodeZone.value);
    if (elements.nodeZoneHint) elements.nodeZoneHint.textContent = ZONES[zone].hint;
    updateSelectedNode("zone", zone);
  });
  elements.nodeCriticality.addEventListener("change", () =>
    updateSelectedNode("criticality", elements.nodeCriticality.value)
  );
  elements.nodeNotes.addEventListener("change", () =>
    updateSelectedNode("notes", elements.nodeNotes.value)
  );
  elements.connectionName.addEventListener("change", () =>
    updateSelectedConnection("label", elements.connectionName.value)
  );
  elements.connectionType.addEventListener("change", () =>
    updateSelectedConnection("type", elements.connectionType.value)
  );
  elements.connectionEncrypted.addEventListener("change", () =>
    updateSelectedConnection("encrypted", elements.connectionEncrypted.checked)
  );

  global.addEventListener("keydown", (event) => {
    const studioView = elements.canvas.closest(".view-studio");
    if (!studioView?.classList.contains("is-active")) {
      return;
    }
    if (event.defaultPrevented) return;
    const target = event.target;
    const typing =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      target?.isContentEditable;
    if (typing) {
      return;
    }
    const command = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    if (event.code === "Space" && !target?.closest?.("button, a, summary")) {
      spacePressed = true;
      elements.canvas.classList.add("is-space-pan");
      event.preventDefault();
      return;
    }
    if (command && key === "z") {
      event.preventDefault();
      event.shiftKey ? redo() : undo();
      return;
    }
    if (command && key === "s") {
      event.preventDefault();
      saveArchitecture();
      return;
    }
    if (command && key === "a") {
      event.preventDefault();
      setMode("select");
      setNodeSelection(
        state.nodes.map((node) => node.id),
        state.nodes[0]?.id || null
      );
      renderAll();
      return;
    }
    if (command && key === "d") {
      event.preventDefault();
      duplicateSelection();
      return;
    }
    if (command && key === "c") {
      if (copySelection()) event.preventDefault();
      return;
    }
    if (command && key === "v") {
      if (pasteSelection()) event.preventDefault();
      return;
    }
    if (!command && ["v", "c", "h"].includes(key)) {
      event.preventDefault();
      setMode(key === "c" ? "connect" : key === "h" ? "pan" : "select");
      return;
    }
    if (!command && event.key === "0") {
      event.preventDefault();
      fitArchitecture();
      return;
    }
    if (!command && event.key === "1") {
      event.preventDefault();
      setViewport({ zoom: 1, panX: 0, panY: 0 }, { message: "Canvas reset to 100%", save: true });
      return;
    }
    if (!command && event.key === "/") {
      event.preventDefault();
      const studio = elements.canvas.closest(".flow-studio");
      if (studio.classList.contains("is-focus-mode")) {
        document.querySelector("#flowFocusButton")?.click();
        if (studio.classList.contains("is-focus-mode")) return;
      }
      studio.classList.remove("is-library-collapsed");
      elements.libraryToggle.setAttribute("aria-expanded", "true");
      elements.iconSearch.focus();
      elements.iconSearch.select();
      global.setTimeout(refreshLayout, 170);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setMode("select");
      clearSelection();
      renderAll();
      elements.canvas.focus();
      return;
    }
    if (event.key === "F2" && selectedIds().length === 1) {
      event.preventDefault();
      elements.renameSelectionButton.click();
      return;
    }
    if (["Delete", "Backspace"].includes(event.key)) {
      event.preventDefault();
      removeSelection();
      return;
    }
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
      if (!selectedIds().length) return;
      event.preventDefault();
      const step = event.shiftKey ? 0.03 : 0.008;
      nudgeSelection(
        event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0,
        event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0
      );
    }
  });

  global.addEventListener("keyup", (event) => {
    if (event.code !== "Space") return;
    spacePressed = false;
    elements.canvas.classList.remove("is-space-pan");
  });

  global.addEventListener("resize", refreshLayout);
  if (typeof global.ResizeObserver === "function") {
    const canvasObserver = new global.ResizeObserver(refreshLayout);
    canvasObserver.observe(elements.canvas);
  }

  renderCategories();
  syncControls();
  setMode("select");
  setInspectorTab(inspectorTab);
  if (!state.nodes.length) {
    applyTemplate("serverless", { initial: true });
  } else {
    renderAll();
    markSaved("Saved architecture restored");
  }

  function reveal(target = {}) {
    if (target.kind === "library") {
      const query = String(target.query || "").trim();
      const match = query
        ? catalog.find((icon) => icon.search?.includes(query.toLowerCase()))
        : null;
      iconType = match?.type || "service";
      elements.iconTypeButtons.forEach((button) => {
        const active = button.dataset.iconType === iconType;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
      });
      renderCategories();
      elements.categoryFilter.value = "all";
      elements.iconSearch.value = query;
      renderLibrary();
      global.requestAnimationFrame(() => elements.iconSearch.focus());
      return true;
    }

    if (target.kind === "connection" && target.id) {
      if (!state.connections.some((connection) => connection.id === target.id)) return false;
      setMode("select");
      selectConnection(target.id);
      global.requestAnimationFrame(() => {
        if (target.field === "encrypted") elements.connectionEncrypted.focus();
        else {
          elements.connections
            .querySelector(`[data-connection-id="${target.id}"][tabindex]`)
            ?.focus();
        }
      });
      return true;
    }

    if (target.kind === "node" && target.id) {
      if (!state.nodes.some((node) => node.id === target.id)) return false;
      setMode("select");
      setNodeSelection([target.id], target.id);
      setInspectorTab("inspect");
      renderAll();
      global.requestAnimationFrame(() => {
        elements.nodeLayer.querySelector(`[data-node-id="${target.id}"]`)?.focus();
      });
      return true;
    }

    if (target.kind === "canvas") {
      setMode("connect");
      elements.canvas.focus();
      return true;
    }

    return false;
  }

  global.AWSFlowStudio = {
    getState: () => safeParse(architectureSnapshot()),
    snapshot: architectureSnapshot,
    loadArchitecture: (snapshot) => {
      restoreSnapshot(typeof snapshot === "string" ? snapshot : JSON.stringify(snapshot));
      markSaved("Session loaded");
    },
    adoptArchitecture,
    applyTemplate,
    createProject,
    save: saveArchitecture,
    reveal,
    refreshLayout,
    catalogCount: catalog.length,
  };

  return global.AWSFlowStudio;
}
