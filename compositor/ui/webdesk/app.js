import { createWebdesk } from "./sdk.js";

const w = createWebdesk();
const params = new URLSearchParams(window.location.search);
const surfaceId =
  params.get("surface") ||
  (w.currentSurface() && w.currentSurface().id) ||
  "desk";
document.documentElement.dataset.surface = surfaceId;
const isChrome = surfaceId === "chrome";

const root = document.documentElement;
const compositor = document.getElementById("compositor");
const workspacesLayer = document.querySelector(".workspaces");
const workspaceIndicator = document.querySelector(".workspace-indicator");
const systemStatus = document.querySelector(".system-status");
const endLine = document.querySelector(".end-line");
const dockItems = Array.from(document.querySelectorAll(".dock__item"));
const clockTime = document.querySelector(".clock__time");
const clockYear = document.querySelector(".clock__year");
const clockDay = document.querySelector(".clock__day");
const clockDate = document.querySelector(".clock__date");

const MAX_WORKSPACES = 9;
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
  const scale = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  root.style.setProperty("--scale", String(scale));
}
fitToViewport();
window.addEventListener("resize", fitToViewport, { passive: true });

// Clock
function updateClock() {
  const now = new Date();
  if (clockTime) clockTime.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  if (clockYear) clockYear.textContent = String(now.getFullYear());
  if (clockDay) clockDay.textContent = WEEKDAYS[now.getDay()];
  if (clockDate) clockDate.textContent = `${pad(now.getMonth() + 1)}/${pad(now.getDate())}`;
}
updateClock();
window.setInterval(updateClock, 1000);

// Status meters (Sound / Battery)
const STATUS_INK = {
  sound: { top: 10, height: 151 },
  battery: { top: 10, height: 200 },
};
let soundLevel = 30;
let batteryLevel = 90;

function applySystemStatus(levels) {
  if (isChrome) return;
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
        el.classList.add("is-entering");
        void el.offsetWidth;
        el.classList.remove("is-entering");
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

function renderState(state) {
  if (!state) return;
  const motion = state.motion || {};
  const wasFirstRender = firstRender;
  if (wasFirstRender) compositor.classList.add("is-initializing");
  const isNewMotion = !!motion.id && motion.id !== lastMotionId;
  const instantSwitch =
    motion.kind === "focus-switch" || (!!motion.instant && isNewMotion);
  if (instantSwitch && isNewMotion) compositor.classList.add("is-focus-switching");

  const focusMode = state.focusMode === true || state.focusMode === "focus";
  compositor.classList.toggle("is-focus-mode", focusMode);

  const active = Math.max(
    0,
    Math.min(MAX_WORKSPACES - 1, Number(state.activeWorkspace) || 0),
  );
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

    if (parts.workspace.dataset.slot !== slot) parts.workspace.dataset.slot = slot;
    parts.workspace.classList.toggle("is-active", isActive);
    parts.workspace.classList.toggle("is-focused", focusMode && isActive);
    if (isActive) parts.workspace.setAttribute("aria-current", "true");
    else parts.workspace.removeAttribute("aria-current");
    parts.workspace.dataset.app = apps.length ? apps[apps.length - 1].app : "empty";
    parts.layout.dataset.count = String(apps.length);
    parts.focusLayer.dataset.count = String(apps.length);
    parts.focusLayer.dataset.workspace = String(i + 1);

    syncKeyedChildren(
      parts.layout,
      apps,
      "workspace__tile",
      "workspace__name",
      tileMaps[i],
      animateNew,
    );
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
  }

  if (workspaceIndicator) {
    const dots = workspaceIndicator.querySelectorAll(".workspace-indicator__dot");
    dots.forEach((dot, index) => {
      dot.classList.toggle("is-active", index === active);
    });
  }
  if (!isChrome) {
    if (systemStatus) systemStatus.dataset.slot = slotForOffset(-active);
    if (endLine) {
      endLine.dataset.slot = slotForOffset(MAX_WORKSPACES - 1 - active);
    }
  }

  if (!isChrome) {
    dockItems.forEach((item, index) => {
      const selected = index === Number(state.selectedLauncher);
      item.classList.toggle("is-selected", selected);
      if (selected) item.setAttribute("aria-current", "true");
      else item.removeAttribute("aria-current");
    });

    if (state.status && typeof state.status.battery === "number") {
      batteryLevel = Math.max(0, Math.min(100, Math.round(state.status.battery)));
    }
    applySystemStatus({ sound: soundLevel, battery: batteryLevel });
  }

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

let started = false;
function startRendering(envelope) {
  if (envelope && envelope.state) renderState(envelope.state);
}
w.ready
  .then((snapshot) => {
    if (!started) {
      started = true;
      if (snapshot && snapshot.template) startRendering(snapshot.template);
    }
    if (!isChrome) {
      const parsed = parseSoundProvider(w.providers && w.providers.snapshot
        ? w.providers.snapshot()
        : null);
      if (parsed !== null) {
        soundLevel = parsed;
        applySystemStatus({ sound: soundLevel, battery: batteryLevel });
      }
    }
  })
  .catch((err) => console.error("webdesk ready failed:", err));

w.onTemplateState((envelope) => {
  startRendering(envelope);
});

if (!isChrome) {
  w.onProviders((providers) => {
    const parsed = parseSoundProvider(providers);
    if (parsed !== null) {
      soundLevel = parsed;
      applySystemStatus({ sound: soundLevel, battery: batteryLevel });
    }
  });
}

if (surfaceId === "desk" && w.stats) {
  Promise.resolve()
    .then(() => w.stats.subscribe(["battery"]))
    .catch(() => {});
}
