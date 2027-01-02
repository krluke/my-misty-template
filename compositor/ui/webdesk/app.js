import { createWebdesk } from "./sdk.js";

const w = createWebdesk();
const params = new URLSearchParams(window.location.search);
const surfaceId =
  params.get("surface") ||
  (w.currentSurface() && w.currentSurface().id) ||
  "desk";
document.documentElement.dataset.surface = surfaceId;

const root = document.documentElement;
const compositor = document.getElementById("compositor");
const workspacesLayer = document.querySelector(".workspaces");
const workspaceIndicator = document.querySelector(".workspace-indicator");
const systemStatus = document.querySelector(".system-status");
const endLine = document.querySelector(".end-line");
const dock = document.querySelector(".dock");
const favoritesList = document.getElementById("launcher-favorites");
let dockItems = Array.from(document.querySelectorAll(".dock__item"));
const railCircles = Array.from(document.querySelectorAll(".rail-circle"));
const appsTrack = document.querySelector(".apps-track");
let installedApps = [];
let installedAppsKey = "";
let latestState = null;
let lastLauncherConfigKey = null;
const clockTime = document.querySelector(".clock__time");
const clockYear = document.querySelector(".clock__year");
const clockDay = document.querySelector(".clock__day");
const clockDate = document.querySelector(".clock__date");

const MAX_WORKSPACES = 9;
const WORKSPACE_SLOT_STEP = 434;
const MIN_DESIGN_WIDTH = 1440;
const DESIGN_HEIGHT = 1080;
const WORKSPACE_PANEL_WIDTH = 757;
const WORKSPACE_PANEL_HEIGHT = 426;
const WORKSPACE_COLUMN_OFFSET = 775; // panel width + 18px right margin
const WEEKDAYS = [
  "SUNDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
];
const pad = (value) => String(value).padStart(2, "0");

function fitToViewport() {
  const vw = Math.max(1, window.innerWidth || 1920);
  const vh = Math.max(1, window.innerHeight || 1080);
  // Fill the display height; let the design width follow the aspect ratio
  // (down to 4:3, where a width-fit scale is used instead).
  const scale = Math.min(vh / DESIGN_HEIGHT, vw / MIN_DESIGN_WIDTH);
  const designW = vw / scale;
  const workspaceLeft = designW - WORKSPACE_COLUMN_OFFSET;
  root.style.setProperty("--scale", String(scale));
  root.style.setProperty("--design-width", `${designW}px`);
  root.style.setProperty("--meta-workspace-left", `${workspaceLeft}px`);
  // Keep the launcher titles clear of the workspace column on narrow aspects.
  const titleLeft = Math.max(64, Math.min(200, workspaceLeft - 590));
  root.style.setProperty("--app-title-left", `${titleLeft}px`);

  const scaleX = designW / WORKSPACE_PANEL_WIDTH;
  const scaleY = DESIGN_HEIGHT / WORKSPACE_PANEL_HEIGHT;
  const halfFocusW = (designW - 68) / 2;
  root.style.setProperty("--focus-scale-x", String(scaleX));
  root.style.setProperty("--focus-scale-y", String(scaleY));
  root.style.setProperty("--focus-scale-x-delta", String(scaleX - 1));
  root.style.setProperty("--focus-scale-y-delta", String(scaleY - 1));
  root.style.setProperty("--focus-app-left", `${28 / scaleX}px`);
  root.style.setProperty("--focus-app-top", `${16 / scaleY}px`);
  root.style.setProperty(
    "--focus-app-full-w",
    `${(designW - 56) / scaleX}px`,
  );
  root.style.setProperty("--focus-app-half-w", `${halfFocusW / scaleX}px`);
  root.style.setProperty("--focus-app-h", `${1048 / scaleY}px`);
  root.style.setProperty(
    "--focus-app-split-left",
    `${(28 + halfFocusW + 12) / scaleX}px`,
  );
}
fitToViewport();
window.addEventListener("resize", fitToViewport, { passive: true });

// Clock
function setClockText(element, text) {
  if (element && element.textContent !== text) element.textContent = text;
}

function updateClock() {
  const now = new Date();
  setClockText(clockTime, `${pad(now.getHours())}:${pad(now.getMinutes())}`);
  setClockText(clockYear, String(now.getFullYear()));
  setClockText(clockDay, WEEKDAYS[now.getDay()]);
  setClockText(clockDate, `${pad(now.getMonth() + 1)}/${pad(now.getDate())}`);
  // Only the minute is displayed; avoid a 1 Hz idle repaint/commit.
  const delay = Math.max(
    1000,
    60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 50,
  );
  window.setTimeout(updateClock, delay);
}
updateClock();

// Status meters (Sound / Battery)
const STATUS_INK = {
  sound: { top: 10, height: 151 },
  battery: { top: 10, height: 200 },
};
let soundLevel = 30;
let batteryLevel = 90;

function applySystemStatus(levels) {
  for (const [name, rawLevel] of Object.entries(levels)) {
    const meter = document.querySelector(`.system-meter--${name}`);
    const ink = STATUS_INK[name];
    if (!meter || !ink) continue;
    const level = Math.max(0, Math.min(100, Number(rawLevel) || 0));
    const split = ink.top + (level / 100) * ink.height;
    const boxHeight = meter.offsetHeight || (name === "sound" ? 180 : 214);
    const inkBottomGap = Math.max(0, boxHeight - ink.top - ink.height);
    const hollow = meter.querySelector(".system-meter__hollow");
    const solid = meter.querySelector(".system-meter__solid");
    if (hollow) {
      hollow.style.clipPath = `inset(${split}px 0 ${inkBottomGap}px 0)`;
    }
    if (solid) {
      solid.style.clipPath = `inset(${ink.top}px 0 ${Math.max(0, boxHeight - split)}px 0)`;
    }
    meter.setAttribute("role", "img");
    meter.setAttribute(
      "aria-label",
      `${name === "sound" ? "Sound" : "Battery"} ${Math.round(level)}%`,
    );
  }
}

function parseSoundProvider(providers) {
  const entry = providers && providers.sound_volume;
  if (!entry || entry.status !== "ok" || typeof entry.value !== "string") return null;
  const match = /Volume:\s*([0-9.]+)/i.exec(entry.value);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return null;
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return /\[MUTED\]/i.test(entry.value) ? 0 : pct;
}

function applyLauncherConfig(providers) {
  const entry = providers && providers.launcher_config;
  if (!entry || entry.status !== "ok") return;
  const value = entry.value;
  if (!value || typeof value !== "object") return;
  const key = JSON.stringify(value);
  if (key === lastLauncherConfigKey) return;
  lastLauncherConfigKey = key;
  if (w.template && typeof w.template.command === "function") {
    Promise.resolve(w.template.command("launcher.config", value)).catch((err) =>
      console.warn("webdesk launcher config failed:", err),
    );
  }
}

// Workspace DOM
const workspaceElements = [];
const tileMaps = [];
const screenMaps = [];

function createWorkspaceElement(index) {
  const workspace = document.createElement("div");
  workspace.className = "workspace";
  workspace.dataset.app = "empty";
  workspace.dataset.workspace = String(index + 1);
  workspace.dataset.workspaceName = "Workspace";
  workspace.setAttribute("role", "group");

  const layout = document.createElement("div");
  layout.className = "workspace__layout";
  layout.dataset.count = "0";

  const number = document.createElement("span");
  number.className = "workspace__number";
  number.setAttribute("aria-hidden", "true");
  number.textContent = String(index + 1);

  const focusLayer = document.createElement("div");
  focusLayer.className = "focus-layer";
  focusLayer.dataset.count = "0";
  focusLayer.dataset.workspace = String(index + 1);

  workspace.append(layout, number, focusLayer);
  return { workspace, layout, focusLayer };
}

function buildWorkspaces() {
  if (!workspacesLayer) return;
  workspacesLayer.replaceChildren();
  for (let i = 0; i < MAX_WORKSPACES; i += 1) {
    const parts = createWorkspaceElement(i);
    workspaceElements.push(parts);
    tileMaps.push(new Map());
    screenMaps.push(new Map());
    workspacesLayer.append(parts.workspace);
  }
}

function buildIndicator() {
  if (!workspaceIndicator) return;
  workspaceIndicator.replaceChildren();
  const topLine = document.createElement("span");
  topLine.className = "workspace-indicator__line workspace-indicator__line--top";
  const dots = document.createElement("div");
  dots.className = "workspace-indicator__dots";
  for (let i = 0; i < MAX_WORKSPACES; i += 1) {
    const dot = document.createElement("span");
    dot.className = "workspace-indicator__dot";
    dots.append(dot);
  }
  const bottomLine = document.createElement("span");
  bottomLine.className =
    "workspace-indicator__line workspace-indicator__line--bottom";
  workspaceIndicator.append(topLine, dots, bottomLine);
}
buildIndicator();

function slotForOffset(offset) {
  if (offset === 0) return "middle";
  if (offset === -1) return "top";
  if (offset === 1) return "bottom";
  return offset < -1 ? "above" : "below";
}

function syncKeyedChildren(container, entries, className, labelClassName, map, animateNew) {
  const wanted = new Set(entries.map((entry) => String(entry.uid)));

  for (const [uid, el] of Array.from(map.entries())) {
    if (!wanted.has(uid)) {
      el.remove();
      map.delete(uid);
    }
  }

  for (const entry of entries) {
    const key = String(entry.uid);
    let el = map.get(key);
    if (!el) {
      el = document.createElement("div");
      el.className = className;
      el.dataset.uid = key;
      el.dataset.app = entry.app;
      const label = document.createElement("span");
      label.className = labelClassName;
      label.textContent = entry.app;
      el.append(label);
      container.append(el);
      map.set(key, el);
      if (animateNew) {
        // Let the initial offscreen position render before removing the class
        // so the CSS transition starts without a synchronous layout flush.
        el.classList.add("is-entering");
        requestAnimationFrame(() => {
          requestAnimationFrame(() => el.classList.remove("is-entering"));
        });
      }
    } else {
      el.dataset.app = entry.app;
      const label = el.querySelector(`.${labelClassName}`);
      if (label && label.textContent !== entry.app) label.textContent = entry.app;
    }
  }

  entries.forEach((entry, index) => {
    const el = map.get(String(entry.uid));
    if (!el) return;
    const current = container.children[index];
    if (current !== el) container.insertBefore(el, current || null);
  });
}

let firstRender = true;
let lastMotionId = 0;
let lastSelectedLauncher = -1;
let lastFavoritesKey = null;
let lastSelectedTab = -1;
let lastActiveWorkspace = -1;
let lastFocusMode = null;
const FOCUS_ZOOM_EASE = [0.22, 0.8, 0.26, 1];
const FOCUS_CHROME_EASE = [0.25, 0.1, 0.25, 1];
const FOCUS_ZOOM_ENTER_DURATION = 320;
// When the active workspace has a real app, the compositor also animates the
// app window. WebKit commits the workspace background frames more slowly
// while that rendering is running, so finish the background zoom earlier and
// lead each pending frame enough to stay ahead of the window animation.
const FOCUS_ZOOM_APP_ENTER_DURATION = 160;
const FOCUS_CONTENT_DURATION = 380;
const FOCUS_CHROME_DURATION = 220;
const focusAnim = {
  raf: 0,
  start: 0,
  zoomFrom: 0,
  contentFrom: 0,
  chromeFrom: 0,
  zoomTarget: 0,
  contentTarget: 0,
  chromeTarget: 0,
  zoomDuration: 0,
  zoom: 0,
  content: 0,
  chrome: 0,
  active: false,
};

function makeCubicBezier(x1, y1, x2, y2) {
  const ax = 3 * x1 - 3 * x2 + 1;
  const bx = 3 * x2 - 6 * x1;
  const cx = 3 * x1;
  const ay = 3 * y1 - 3 * y2 + 1;
  const by = 3 * y2 - 6 * y1;
  const cy = 3 * y1;
  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 24; i += 1) {
      const mid = (lo + hi) / 2;
      if (sampleX(mid) < t) lo = mid;
      else hi = mid;
    }
    return sampleY((lo + hi) / 2);
  };
}
const focusZoomEase = makeCubicBezier(...FOCUS_ZOOM_EASE);
const focusChromeEase = makeCubicBezier(...FOCUS_CHROME_EASE);
const reducedMotionQuery =
  typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

function applyFocusAnimVars(zoom, content, chrome) {
  compositor.style.setProperty("--focus-zoom", String(zoom));
  compositor.style.setProperty("--focus-content", String(content));
  compositor.style.setProperty("--meta-chrome", String(chrome));
}

function clearFocusAnimState() {
  compositor.classList.remove("is-focus-animating", "is-focus-exiting");
  compositor.style.removeProperty("--focus-zoom");
  compositor.style.removeProperty("--focus-content");
  compositor.style.removeProperty("--meta-chrome");
}

function stopFocusAnim() {
  if (focusAnim.raf) cancelAnimationFrame(focusAnim.raf);
  focusAnim.raf = 0;
  focusAnim.active = false;
  focusAnim.zoom = 0;
  focusAnim.content = 0;
  focusAnim.chrome = 1;
  clearFocusAnimState();
}

function startFocusAnim(entering, motion) {
  const reduced = !!(reducedMotionQuery && reducedMotionQuery.matches);
  const prev = focusAnim.active
    ? {
        zoom: focusAnim.zoom,
        content: focusAnim.content,
        chrome: focusAnim.chrome,
      }
    : entering
      ? { zoom: 0, content: 0, chrome: 1 }
      : { zoom: 1, content: 1, chrome: 0 };
  if (focusAnim.raf) cancelAnimationFrame(focusAnim.raf);
  focusAnim.raf = 0;
  focusAnim.active = false;
  if (reduced) {
    clearFocusAnimState();
    return;
  }
  const activeIndex = Math.max(
    0,
    Math.min(
      MAX_WORKSPACES - 1,
      Number(latestState && latestState.activeWorkspace) || 0,
    ),
  );
  const activeWorkspace =
    latestState && Array.isArray(latestState.workspaces)
      ? latestState.workspaces[activeIndex]
      : null;
  const hasApps = !!(
    activeWorkspace &&
    Array.isArray(activeWorkspace.apps) &&
    activeWorkspace.apps.length > 0
  );
  const focusEnter =
    entering && motion && motion.kind === "focus-enter";
  const appZoom = focusEnter && hasApps;
  focusAnim.zoomDuration = entering
    ? appZoom
      ? FOCUS_ZOOM_APP_ENTER_DURATION
      : FOCUS_ZOOM_ENTER_DURATION
    : 420;

  // The compositor starts the real-window transition shortly after the
  // template state is published, while WebKit receives the state, schedules
  // rAF, paints, and commits the background layer a frame or two later.
  // Catch the background zoom up to the compositor timeline so the black
  // workspace never arrives after the app window.
  let elapsedAdvance = 0;
  if (focusEnter) {
    const startedAt = Number(motion.startedAtMs);
    if (Number.isFinite(startedAt)) {
      const wallElapsed = Date.now() - startedAt;
      if (wallElapsed > 0) {
        elapsedAdvance = Math.min(
          wallElapsed + 16,
          focusAnim.zoomDuration,
        );
      }
    }
  }
  focusAnim.start = performance.now() - elapsedAdvance;
  focusAnim.zoomFrom = prev.zoom;
  focusAnim.contentFrom = prev.content;
  focusAnim.chromeFrom = prev.chrome;
  focusAnim.zoomTarget = entering ? 1 : 0;
  focusAnim.contentTarget = entering ? 1 : 0;
  focusAnim.chromeTarget = entering ? 0 : 1;
  focusAnim.zoom = prev.zoom;
  focusAnim.content = prev.content;
  focusAnim.chrome = prev.chrome;
  focusAnim.active = true;
  compositor.classList.add("is-focus-animating");
  compositor.classList.toggle("is-focus-exiting", !entering);
  applyFocusAnimVars(prev.zoom, prev.content, prev.chrome);
  let prevStepAt = 0;
  let frameLead = 0;
  const step = (now) => {
    if (!focusAnim.active) return;
    const dt = prevStepAt > 0 ? now - prevStepAt : 0;
    prevStepAt = now;
    if (appZoom && dt > 0 && dt < 300) {
      // While the app window animates, WebKit often presents only sparse
      // background frames. Lead the next commit by roughly one to two
      // measured frame intervals so the presented zoom matches wall time.
      frameLead = Math.min(
        230,
        Math.max(frameLead * 0.6 + dt * 0.6, dt * 2 + 16),
      );
    }
    const elapsed = Math.max(0, now - focusAnim.start + frameLead);
    const zoomT = Math.min(1, elapsed / focusAnim.zoomDuration);
    const contentT = Math.min(1, elapsed / FOCUS_CONTENT_DURATION);
    const chromeT = Math.min(1, elapsed / FOCUS_CHROME_DURATION);
    const zE = focusZoomEase(zoomT);
    const z = focusAnim.zoomFrom + (focusAnim.zoomTarget - focusAnim.zoomFrom) * zE;
    const cE = focusZoomEase(contentT);
    const c =
      focusAnim.contentFrom +
      (focusAnim.contentTarget - focusAnim.contentFrom) * cE;
    const hE = focusChromeEase(chromeT);
    const h =
      focusAnim.chromeFrom +
      (focusAnim.chromeTarget - focusAnim.chromeFrom) * hE;
    focusAnim.zoom = z;
    focusAnim.content = c;
    focusAnim.chrome = h;
    applyFocusAnimVars(z, c, h);
    if (zoomT >= 1 && contentT >= 1 && chromeT >= 1) {
      focusAnim.raf = 0;
      focusAnim.active = false;
      focusAnim.zoom = focusAnim.zoomTarget;
      focusAnim.content = focusAnim.contentTarget;
      focusAnim.chrome = focusAnim.chromeTarget;
      clearFocusAnimState();
      return;
    }
    focusAnim.raf = requestAnimationFrame(step);
  };
  focusAnim.raf = requestAnimationFrame(step);
}
const META_WORKSPACE_DURATION = 420;
const META_WORKSPACE_RAPID_DURATION = 280;
const META_WORKSPACE_RAPID_WINDOW = 180;
const META_WORKSPACE_SNAP_LEAD = 30;
let lastMetaWorkspaceChangeAt = -Infinity;
let metaWorkspaceSnapTimer = 0;

function clearMetaWorkspaceMovement() {
  if (metaWorkspaceSnapTimer) {
    clearTimeout(metaWorkspaceSnapTimer);
    metaWorkspaceSnapTimer = 0;
  }
  compositor.classList.remove("is-workspace-snap", "is-workspace-rapid");
}

function scheduleMetaWorkspaceSnap(duration) {
  if (metaWorkspaceSnapTimer) clearTimeout(metaWorkspaceSnapTimer);
  if (reducedMotionQuery && reducedMotionQuery.matches) {
    compositor.classList.add("is-workspace-snap");
    metaWorkspaceSnapTimer = 0;
    return;
  }
  const delay = Math.max(40, duration - META_WORKSPACE_SNAP_LEAD);
  metaWorkspaceSnapTimer = window.setTimeout(() => {
    metaWorkspaceSnapTimer = 0;
    if (focusModeActive()) return;
    // Freeze the finished transition just before its natural end so WebKit
    // never presents a stale compositor layer at transition completion.
    compositor.classList.add("is-workspace-snap");
  }, delay);
}

function focusModeActive() {
  return compositor.classList.contains("is-focus-mode");
}

function beginMetaWorkspaceMove(rapid) {
  if (metaWorkspaceSnapTimer) {
    clearTimeout(metaWorkspaceSnapTimer);
    metaWorkspaceSnapTimer = 0;
  }
  compositor.classList.remove("is-workspace-snap");
  compositor.classList.toggle("is-workspace-rapid", rapid);
}

let lastIndicatorActive = -1;
let lastSystemSlot = null;
let lastEndLineSlot = null;
let lastBatteryShown = null;
let lastSoundShown = null;
let appsTabItems = [];
let lastAppsRenderKey = null;
let lastAppsTabSelected = -1;
const lastWorkspaceRender = Array.from({ length: MAX_WORKSPACES }, () => ({
  slot: null,
  active: null,
  focused: null,
  datasetApp: null,
  count: null,
  layoutKey: null,
  focusKey: null,
  offset: null,
}));

function normalizeInstalledApps(apps) {
  return (Array.isArray(apps) ? apps : [])
    .filter(
      (app) =>
        app &&
        typeof app.id === "string" &&
        typeof app.name === "string" &&
        app.name.trim().length > 0,
    )
    .map((app) => ({ id: app.id, name: app.name.trim() }))
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, "en", { sensitivity: "base" }) ||
        a.id.localeCompare(b.id),
    );
}

function renderLauncherFavorites(favorites) {
  if (!favoritesList || !Array.isArray(favorites)) return;
  const key = favorites
    .map((fav) => `${fav.id || ""}\u0000${fav.label || ""}`)
    .join("\u0001");
  if (key === lastFavoritesKey) return;
  lastFavoritesKey = key;
  const existing = Array.from(favoritesList.querySelectorAll(".dock__item"));
  const items = [];
  favorites.forEach((favorite, index) => {
    let item = existing[index];
    if (!item) {
      item = document.createElement("li");
      item.className = "dock__item";
      const title = document.createElement("span");
      title.className = "dock__title";
      item.append(title);
      favoritesList.append(item);
    }
    item.style.display = "";
    item.dataset.row = String(index);
    item.dataset.app = String(favorite.id || "");
    item.classList.remove("is-selected");
    item.removeAttribute("aria-current");
    let title = item.querySelector(".dock__title");
    if (!title) {
      title = document.createElement("span");
      title.className = "dock__title";
      item.append(title);
    }
    const nextLabel = String(favorite.label || favorite.id || "");
    if (title.textContent !== nextLabel) title.textContent = nextLabel;
    items.push(item);
  });
  for (let i = favorites.length; i < existing.length; i += 1) {
    existing[i].style.display = "none";
    existing[i].classList.remove("is-selected");
    existing[i].removeAttribute("aria-current");
  }
  dockItems = items;
  lastSelectedLauncher = -1;
}

function renderInstalledApps(state) {
  if (!appsTrack) return;
  const apps = installedApps;
  if (lastAppsRenderKey !== installedAppsKey) {
    lastAppsRenderKey = installedAppsKey;
    appsTabItems = apps.map((app, index) => {
      const item = document.createElement("div");
      item.className = "app-entry";
      item.dataset.index = String(index);
      item.dataset.appId = String(app.id || "");
      item.setAttribute("role", "option");
      const name = document.createElement("span");
      name.className = "dock__title";
      name.textContent = String(app.name || app.id || "");
      item.append(name);
      return item;
    });
    appsTrack.replaceChildren(...appsTabItems);
    lastAppsTabSelected = -1;
  }
  const count = apps.length;
  const clamped =
    count > 0
      ? Math.max(0, Math.min(count - 1, Number(state.selectedOtherIndex) || 0))
      : 0;
  if (lastAppsTabSelected !== clamped) {
    if (lastAppsTabSelected >= 0) noteSelectionChange();
    const previous = appsTabItems[lastAppsTabSelected];
    if (previous) {
      previous.classList.remove("is-selected");
      previous.setAttribute("aria-selected", "false");
    }
    const current = appsTabItems[clamped];
    if (current) {
      current.classList.add("is-selected");
      current.setAttribute("aria-selected", "true");
    }
    lastAppsTabSelected = clamped;
    appsTrack.style.setProperty("--apps-index", String(clamped));
  }
}
function loadInstalledApps() {
  if (!w.apps || typeof w.apps.list !== "function") return;
  Promise.resolve()
    .then(() => w.apps.list())
    .then((apps) => {
      installedApps = normalizeInstalledApps(apps);
      installedAppsKey = installedApps
        .map((app) => `${app.id}\u0000${app.name}`)
        .join("\u0001");
      if (latestState) {
        renderInstalledApps(latestState);
      }
    })
    .catch((err) => console.error("webdesk installed apps failed:", err));
}

function updateSystemStatus(force) {
  if (
    !force &&
    lastBatteryShown === batteryLevel &&
    lastSoundShown === soundLevel
  ) {
    return;
  }
  lastBatteryShown = batteryLevel;
  lastSoundShown = soundLevel;
  applySystemStatus({ sound: soundLevel, battery: batteryLevel });
}

function renderState(state) {
  if (!state) return;
  latestState = state;
  const motion = state.motion || {};
  const wasFirstRender = firstRender;
  if (wasFirstRender) compositor.classList.add("is-initializing");
  const isNewMotion = !!motion.id && motion.id !== lastMotionId;
  const instantSwitch =
    motion.kind === "focus-switch" || (!!motion.instant && isNewMotion);
  if (instantSwitch && isNewMotion) compositor.classList.add("is-focus-switching");

  const focusMode = state.focusMode === true || state.focusMode === "focus";
  if (lastFocusMode !== focusMode) {
    const hadFocusMode = lastFocusMode !== null;
    const entering = focusMode;
    compositor.classList.toggle("is-focus-mode", focusMode);
    if (hadFocusMode) startFocusAnim(entering, motion);
    else stopFocusAnim();
    lastFocusMode = focusMode;
  }

  const active = Math.max(
    0,
    Math.min(MAX_WORKSPACES - 1, Number(state.activeWorkspace) || 0),
  );
  renderLauncherFavorites(state.launcherFavorites);
  const selected = Math.max(
    0,
    Math.min(Math.max(0, dockItems.length - 1), Number(state.selectedLauncher) || 0),
  );
  const tab = Math.max(
    0,
    Math.min(1, Number(state.selectedTab) || 0),
  );
  if (lastSelectedTab !== tab) {
    lastSelectedTab = tab;
    if (dock) dock.dataset.tab = String(tab);
    railCircles.forEach((circle, index) => {
      circle.classList.toggle("is-active", index === tab);
    });
  }
  const activeChanged = active !== lastActiveWorkspace;
  const metaWorkspaceChange = !wasFirstRender && activeChanged && !focusMode;
  if (wasFirstRender || focusMode) {
    clearMetaWorkspaceMovement();
  } else if (metaWorkspaceChange) {
    const now = performance.now();
    const rapid = now - lastMetaWorkspaceChangeAt < META_WORKSPACE_RAPID_WINDOW;
    lastMetaWorkspaceChangeAt = now;
    beginMetaWorkspaceMove(rapid);
    scheduleMetaWorkspaceSnap(
      rapid ? META_WORKSPACE_RAPID_DURATION : META_WORKSPACE_DURATION,
    );
  }
  const workspaces = Array.isArray(state.workspaces) ? state.workspaces : [];
  const animateNew =
    !firstRender && isNewMotion && motion.kind === "app-add";

  for (let i = 0; i < MAX_WORKSPACES; i += 1) {
    const parts = workspaceElements[i];
    if (!parts) continue;
    const wsData = workspaces[i] || { apps: [] };
    const apps = Array.isArray(wsData.apps) ? wsData.apps : [];
    const offset = i - active;
    const slot = slotForOffset(offset);
    const isActive = offset === 0;
    const isFocused = focusMode && isActive;
    const datasetApp = apps.length ? apps[apps.length - 1].app : "empty";
    const layoutKey = apps
      .map((entry) => `${entry.uid}:${entry.app}`)
      .join("|");
    const cache = lastWorkspaceRender[i];

    if (cache.slot !== slot) {
      parts.workspace.dataset.slot = slot;
      cache.slot = slot;
    }
    // Use the continuous offset rather than the clamped slot name so every
    // workspace shifts by exactly one slot on any active change. This keeps
    // spacing uniform even when rapid input jumps multiple workspaces at once.
    if (cache.offset !== offset) {
      parts.workspace.style.setProperty(
        "--ws-y",
        `${offset * WORKSPACE_SLOT_STEP}px`,
      );
      cache.offset = offset;
    }
    if (cache.active !== isActive) {
      parts.workspace.classList.toggle("is-active", isActive);
      if (isActive) parts.workspace.setAttribute("aria-current", "true");
      else parts.workspace.removeAttribute("aria-current");
      cache.active = isActive;
    }
    if (cache.focused !== isFocused) {
      parts.workspace.classList.toggle("is-focused", isFocused);
      cache.focused = isFocused;
    }
    if (cache.datasetApp !== datasetApp) {
      parts.workspace.dataset.app = datasetApp;
      cache.datasetApp = datasetApp;
    }
    if (cache.count !== apps.length) {
      parts.layout.dataset.count = String(apps.length);
      cache.count = apps.length;
    }
    if (cache.layoutKey !== layoutKey) {
      syncKeyedChildren(
        parts.layout,
        apps,
        "workspace__tile",
        "workspace__name",
        tileMaps[i],
        animateNew,
      );
      cache.layoutKey = layoutKey;
    }
    // Only build/animate the Focus placeholder layer when it is actually
    // visible; doing it for MetaView additions caused hidden transitions,
    // forced layouts and display toggles during the visible tile animation.
    if (focusMode && isFocused) {
      if (parts.focusLayer.dataset.count !== String(apps.length)) {
        parts.focusLayer.dataset.count = String(apps.length);
      }
      if (parts.focusLayer.dataset.workspace !== String(i + 1)) {
        parts.focusLayer.dataset.workspace = String(i + 1);
      }
      const focusKey = apps
        .map((entry) => `${entry.uid}:${entry.app}:${entry.windowId ?? ""}`)
        .join("|");
      if (cache.focusKey !== focusKey) {
        syncKeyedChildren(
          parts.focusLayer,
          apps,
          "app-screen",
          "app-screen__name",
          screenMaps[i],
          animateNew,
        );
        for (const entry of apps) {
          const screen = screenMaps[i].get(String(entry.uid));
          if (!screen) continue;
          screen.classList.toggle("is-real", entry.windowId != null);
        }
        cache.focusKey = focusKey;
      }
    }
  }

  if (workspaceIndicator && lastIndicatorActive !== active) {
    const dots = workspaceIndicator.querySelectorAll(".workspace-indicator__dot");
    dots.forEach((dot, index) => {
      dot.classList.toggle("is-active", index === active);
    });
    lastIndicatorActive = active;
  }

  if (activeChanged) {
    if (systemStatus) {
      const nextSlot = slotForOffset(-active);
      if (lastSystemSlot !== nextSlot) {
        systemStatus.dataset.slot = nextSlot;
        lastSystemSlot = nextSlot;
      }
    }
    if (endLine) {
      const nextSlot = slotForOffset(MAX_WORKSPACES - 1 - active);
      if (lastEndLineSlot !== nextSlot) {
        endLine.dataset.slot = nextSlot;
        lastEndLineSlot = nextSlot;
      }
    }
    lastActiveWorkspace = active;
  }

  if (metaWorkspaceChange && reducedMotionQuery && reducedMotionQuery.matches) {
    compositor.classList.add("is-workspace-snap");
  }

  if (lastSelectedLauncher !== selected) {
    noteSelectionChange();
    const previousItem = dockItems[lastSelectedLauncher];
    if (previousItem) {
      previousItem.classList.remove("is-selected");
      previousItem.removeAttribute("aria-current");
    }
    const nextItem = dockItems[selected];
    if (nextItem) {
      nextItem.classList.add("is-selected");
      nextItem.setAttribute("aria-current", "true");
    }
    lastSelectedLauncher = selected;
  }

  renderInstalledApps(state);

  if (state.status && typeof state.status.battery === "number") {
    const nextBattery = Math.max(
      0,
      Math.min(100, Math.round(state.status.battery)),
    );
    batteryLevel = nextBattery;
  }
  updateSystemStatus(wasFirstRender);

  if (instantSwitch && isNewMotion) {
    void compositor.offsetWidth;
    compositor.classList.remove("is-focus-switching");
  }
  if (wasFirstRender) {
    void compositor.offsetWidth;
    compositor.classList.remove("is-initializing");
  }
  if (motion.id) lastMotionId = motion.id;
  firstRender = false;
}

buildWorkspaces();
loadInstalledApps();

let started = false;
let pendingEnvelope = null;
let renderScheduled = false;
let lastTemplateUpdateAt = -Infinity;
let lastSelectionChangeAt = -Infinity;
let rapidSelectionTimer = 0;

function noteSelectionChange() {
  const now = performance.now();
  if (now - lastSelectionChangeAt < 150) {
    compositor.classList.add("is-rapid-selection");
    if (rapidSelectionTimer) clearTimeout(rapidSelectionTimer);
    rapidSelectionTimer = window.setTimeout(() => {
      rapidSelectionTimer = 0;
      compositor.classList.remove("is-rapid-selection");
    }, 170);
  }
  lastSelectionChangeAt = now;
}

function startRendering(envelope) {
  if (!envelope || !envelope.state) return;
  const now = performance.now();
  const rapid = now - lastTemplateUpdateAt < 150;
  lastTemplateUpdateAt = now;
  pendingEnvelope = envelope;
  if (!rapid) {
    // First change (or after a quiet period): apply immediately for low
    // latency instead of waiting one extra animation frame.
    pendingEnvelope = null;
    renderState(envelope.state);
    return;
  }
  // Rapid template updates: coalesce with WebKit's animation-frame cadence so
  // transitions retarget on frame boundaries instead of stalling mid-frame.
  if (renderScheduled) return;
  renderScheduled = true;
  requestAnimationFrame(() => {
    renderScheduled = false;
    const pending = pendingEnvelope;
    pendingEnvelope = null;
    if (pending && pending.state) renderState(pending.state);
  });
}
w.ready
  .then((snapshot) => {
    if (!started) {
      started = true;
      if (snapshot && snapshot.template) startRendering(snapshot.template);
    }
    const providers = w.providers && w.providers.snapshot
      ? w.providers.snapshot()
      : (snapshot && snapshot.providers) || null;
    const parsed = parseSoundProvider(providers);
    if (parsed !== null) {
      soundLevel = parsed;
      updateSystemStatus(false);
    }
    applyLauncherConfig(providers);
  })
  .catch((err) => console.error("webdesk ready failed:", err));

w.onTemplateState((envelope) => {
  startRendering(envelope);
});

w.onProviders((providers) => {
  const parsed = parseSoundProvider(providers);
  if (parsed !== null) {
    soundLevel = parsed;
    updateSystemStatus(false);
  }
  applyLauncherConfig(providers);
});

if (surfaceId === "desk" && w.stats) {
  Promise.resolve()
    .then(() => w.stats.subscribe(["battery"]))
    .catch(() => {});
}
