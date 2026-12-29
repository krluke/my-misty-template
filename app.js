// Keep the 16:9 design canvas at its native 1920×1080 proportions in any window.
(() => {
  const DESIGN_WIDTH = 1920;
  const DESIGN_HEIGHT = 1080;
  const root = document.documentElement;

  const fitToViewport = () => {
    const scale = Math.min(
      window.innerWidth / DESIGN_WIDTH,
      window.innerHeight / DESIGN_HEIGHT,
    );
    root.style.setProperty("--scale", String(scale));
  };

  fitToViewport();
  window.addEventListener("resize", fitToViewport, { passive: true });
})();

// Live local clock for the top-left readout: HH:MM, YYYY, weekday, MM/DD.
(() => {
  const timeEl = document.querySelector(".clock__time");
  const yearEl = document.querySelector(".clock__year");
  const dayEl = document.querySelector(".clock__day");
  const dateEl = document.querySelector(".clock__date");
  if (!timeEl || !yearEl || !dayEl || !dateEl) return;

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
  const setText = (element, text) => {
    if (element.textContent !== text) element.textContent = text;
  };

  const updateClock = () => {
    const now = new Date();
    setText(timeEl, `${pad(now.getHours())}:${pad(now.getMinutes())}`);
    setText(yearEl, String(now.getFullYear()));
    setText(dayEl, WEEKDAYS[now.getDay()]);
    setText(dateEl, `${pad(now.getMonth() + 1)}/${pad(now.getDate())}`);
  };

  updateClock();
  window.setInterval(updateClock, 1000);

  // Timers can be throttled in background tabs, so refresh as soon as the page is shown again.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) updateClock();
  });
  window.addEventListener("focus", updateClock);
})();

// Launcher controls:
// - ArrowDown / ArrowUp or J / K move the app selection (wrapping around).
// - Alt+Enter / Alt+F / Alt+E / Alt+D add that app to the active workspace.
// - Enter adds the selected launcher app to the active workspace.
// - Alt+Q removes the most recently added app from the active workspace.
// - Alt+ArrowUp / ArrowDown or Alt+K / Alt+J switch the active workspace.
// - Alt+1 … Alt+9 jump directly to that numbered workspace.
// - Alt+O toggles the focused, full-screen detail view of the active workspace.
//   Inside focus, app add/remove and workspace switching stay available.
(() => {
  const items = Array.from(document.querySelectorAll(".dock__item"));
  const workspaceLayer = document.querySelector(".workspaces");
  const workspaceIndicator = document.querySelector(".workspace-indicator");
  const systemStatus = document.querySelector(".system-status");
  const endLine = document.querySelector(".end-line");
  const compositor = document.querySelector(".compositor");
  if (items.length === 0) return;

  const APP_SHORTCUTS = {
    Enter: { app: "terminal", name: "Terminal" },
    NumpadEnter: { app: "terminal", name: "Terminal" },
    KeyF: { app: "firefox", name: "Firefox" },
    KeyE: { app: "yazi", name: "Yazi" },
    KeyD: { app: "others", name: "Others" },
  };
  const APP_SHORTCUTS_BY_KEY = {
    enter: APP_SHORTCUTS.Enter,
    f: APP_SHORTCUTS.KeyF,
    e: APP_SHORTCUTS.KeyE,
    d: APP_SHORTCUTS.KeyD,
  };
  const EMPTY_WORKSPACE = { app: "empty", name: "Empty" };

  let selectedIndex = Math.max(
    0,
    items.findIndex((item) => item.classList.contains("is-selected")),
  );

  // All open workspaces, oldest to newest. The active one sits in the main
  // slot; its neighbours peek in from the top / bottom slots.
  const workspaces = [];
  let activeWorkspaceIndex = -1;
  let focusState = "idle"; // "idle" | "focus" | "closing"
  let focusedWorkspace = null;
  let focusCleanupTimer = 0;
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  );

  const isEditableTarget = (target) =>
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

  const select = (nextIndex) => {
    if (nextIndex === selectedIndex) return;

    const previousItem = items[selectedIndex];
    const nextItem = items[nextIndex];

    previousItem.classList.remove("is-selected");
    previousItem.removeAttribute("aria-current");

    nextItem.classList.add("is-selected");
    nextItem.setAttribute("aria-current", "true");

    selectedIndex = nextIndex;
  };

  const slotForOffset = (offset) => {
    if (offset === 0) return "middle";
    if (offset === -1) return "top";
    if (offset === 1) return "bottom";
    return offset < -1 ? "above" : "below";
  };

  const applyWorkspaceSlot = (workspace, index) => {
    workspace.dataset.slot = slotForOffset(index - activeWorkspaceIndex);
    const isActive = index === activeWorkspaceIndex;
    workspace.classList.toggle("is-active", isActive);
    if (isActive) {
      workspace.setAttribute("aria-current", "true");
    } else {
      workspace.removeAttribute("aria-current");
    }
  };

  const layoutWorkspaces = () => {
    workspaces.forEach((workspace, index) => {
      applyWorkspaceSlot(workspace, index);
    });
    updateWorkspaceIndicator();
    // The status strip belongs to workspace 1, so it rides along with that
    // workspace's slot transform (including when workspace 1 leaves the stage).
    if (systemStatus) {
      systemStatus.dataset.slot = slotForOffset(-activeWorkspaceIndex);
    }
    // The bottom rule belongs to workspace 9 (the last workspace), so it
    // rides with that workspace's slot transform in the same way.
    if (endLine) {
      endLine.dataset.slot = slotForOffset(
        workspaces.length - 1 - activeWorkspaceIndex,
      );
    }
  };

  // Demo system status values (0–100). The sound and battery meters fill
  // upward from the bottom of the vertical word by this percentage.
  const STATUS_LEVELS = { sound: 30, battery: 90 };
  // Vertical ink extents of each rotated word, in px relative to its meter box.
  const STATUS_INK = {
    sound: { top: 10, height: 151 },
    battery: { top: 10, height: 200 },
  };

  const applySystemStatus = (levels = STATUS_LEVELS) => {
    Object.entries(levels).forEach(([name, rawLevel]) => {
      const meter = document.querySelector(`.system-meter--${name}`);
      const ink = STATUS_INK[name];
      if (!meter || !ink) return;

      const level = Math.max(0, Math.min(100, Number(rawLevel) || 0));
      const fraction = level / 100;
      const boxHeight = meter.offsetHeight;
      // The word fills from the top downward; the lower remainder stays hollow.
      const split = ink.top + fraction * ink.height;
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
    });
  };

  const MAX_WORKSPACES = 9;
  const MAX_APPS_PER_WORKSPACE = 2;

  // Focus-mode workspace rail: a vertical line with one dot per workspace
  // (filled = active, outlined = the others).
  const buildWorkspaceIndicator = () => {
    if (!workspaceIndicator) return;
    workspaceIndicator.replaceChildren();

    const topLine = document.createElement("span");
    topLine.className = "workspace-indicator__line workspace-indicator__line--top";

    const dots = document.createElement("div");
    dots.className = "workspace-indicator__dots";
    for (let index = 0; index < MAX_WORKSPACES; index += 1) {
      const dot = document.createElement("span");
      dot.className = "workspace-indicator__dot";
      dots.append(dot);
    }

    const bottomLine = document.createElement("span");
    bottomLine.className =
      "workspace-indicator__line workspace-indicator__line--bottom";

    workspaceIndicator.append(topLine, dots, bottomLine);
  };

  const updateWorkspaceIndicator = () => {
    if (!workspaceIndicator) return;
    const dots = workspaceIndicator.querySelectorAll(
      ".workspace-indicator__dot",
    );
    dots.forEach((dot, index) => {
      dot.classList.toggle("is-active", index === activeWorkspaceIndex);
    });
  };

  // Workspace numbers follow the current creation order (1 … 9), so closing a
  // workspace compacts the numbers of the ones that remain.
  const updateWorkspaceNumbers = () => {
    workspaces.forEach((workspace, index) => {
      const number = index + 1;
      workspace.dataset.workspace = String(number);
      const numberEl = workspace.querySelector(".workspace__number");
      if (numberEl) numberEl.textContent = String(number);
      const name = workspace.dataset.workspaceName ?? "Workspace";
      workspace.setAttribute("aria-label", `${name} workspace ${number}`);
    });
  };

  const createAppTile = (app, { entering = false } = {}) => {
    const tile = document.createElement("div");
    tile.className = entering
      ? "workspace__tile is-entering"
      : "workspace__tile";
    tile.dataset.app = app;
    const label = document.createElement("span");
    label.className = "workspace__name";
    label.textContent = app;
    tile.append(label);
    return tile;
  };

  const createWorkspaceElement = (shortcut) => {
    const workspace = document.createElement("div");
    workspace.className = "workspace";
    workspace.dataset.app = shortcut.app;
    workspace.dataset.workspaceName = shortcut.name;
    workspace.setAttribute("role", "group");

    const layout = document.createElement("div");
    layout.className = "workspace__layout";
    if (shortcut.app === "empty") {
      // A blank workspace starts with zero app tiles.
      layout.dataset.count = "0";
    } else {
      layout.dataset.count = "1";
      layout.append(createAppTile(shortcut.app));
    }
    workspace.append(layout);

    const numberEl = document.createElement("span");
    numberEl.className = "workspace__number";
    numberEl.setAttribute("aria-hidden", "true");
    workspace.append(numberEl);

    return workspace;
  };

  // Start with nine blank workspaces, numbered 1–9, with workspace 1 active.
  const seedInitialWorkspaces = () => {
    if (!workspaceLayer) return;
    buildWorkspaceIndicator();
    for (let index = 0; index < MAX_WORKSPACES; index += 1) {
      const workspace = createWorkspaceElement(EMPTY_WORKSPACE);
      workspaceLayer.append(workspace);
      workspaces.push(workspace);
    }
    activeWorkspaceIndex = 0;
    layoutWorkspaces();
    updateWorkspaceNumbers();
  };

  const createAppScreen = (app, { entering = false } = {}) => {
    const screen = document.createElement("div");
    screen.className = entering ? "app-screen is-entering" : "app-screen";
    screen.dataset.app = app;
    const name = document.createElement("span");
    name.className = "app-screen__name";
    name.textContent = app;
    screen.append(name);
    return screen;
  };

  const addAppToActiveWorkspace = (app) => {
    if (activeWorkspaceIndex < 0) return;

    const workspace = workspaces[activeWorkspaceIndex];
    const layout = workspace.querySelector(".workspace__layout");
    if (!layout) return;

    const count = Number(layout.dataset.count ?? layout.childElementCount);
    if (count >= MAX_APPS_PER_WORKSPACE) return; // a 3rd app is ignored

    // Adding an app also selects that app in the launcher.
    const appIndex = items.findIndex((item) => item.dataset.app === app);
    if (appIndex >= 0) select(appIndex);

    const tile = createAppTile(app, { entering: true });
    layout.append(tile);
    layout.dataset.count = String(count + 1);

    void tile.offsetWidth; // commit the off-left entry position
    tile.classList.remove("is-entering"); // slide in left → right

    // While focused full-screen, animate the matching detail screen too.
    if (focusState === "focus" && focusedWorkspace === workspace) {
      const layer = workspace.querySelector(".focus-layer");
      if (layer) {
        const screen = createAppScreen(app, { entering: true });
        layer.append(screen);
        layer.dataset.count = String(
          layer.querySelectorAll(".app-screen").length,
        );
        void screen.offsetWidth;
        screen.classList.remove("is-entering");
      }
    }
  };

  const switchWorkspace = (direction) => {
    if (activeWorkspaceIndex < 0) return;
    const nextIndex = activeWorkspaceIndex + direction;
    if (nextIndex < 0 || nextIndex >= workspaces.length) return;

    activeWorkspaceIndex = nextIndex;
    layoutWorkspaces();
  };

  // Alt+Q removes one app from the active workspace, newest addition first
  // (LIFO). Removing the second app lets the first one expand to full size.
  const removeLastAppFromActiveWorkspace = () => {
    if (activeWorkspaceIndex < 0) return;

    const workspace = workspaces[activeWorkspaceIndex];
    const layout = workspace.querySelector(".workspace__layout");
    if (!layout) return;

    const tiles = layout.querySelectorAll(".workspace__tile");
    if (tiles.length === 0) return;

    tiles[tiles.length - 1].remove();
    layout.dataset.count = String(tiles.length - 1);

    // Keep the focused detail layer in sync while staying full-screen.
    if (focusState === "focus" && focusedWorkspace === workspace) {
      const layer = workspace.querySelector(".focus-layer");
      if (layer) {
        const screens = layer.querySelectorAll(".app-screen");
        if (screens.length > 0) screens[screens.length - 1].remove();
        layer.dataset.count = String(
          layer.querySelectorAll(".app-screen").length,
        );
      }
    }
  };

  // Alt+O zooms the active workspace itself to fill the canvas. MetaView
  // labels fade out while a placeholder detail layer (dark app screens) fades
  // in; on return those screens fade out and the MetaView labels fade back in
  // over the same continuous black workspace background.
  const buildFocusLayer = (workspace) => {
    let layer = workspace.querySelector(".focus-layer");
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "focus-layer";
      workspace.append(layer);
    }
    layer.replaceChildren();

    const apps = Array.from(
      workspace.querySelectorAll(".workspace__tile"),
      (tile) => tile.dataset.app,
    );
    layer.dataset.count = String(apps.length);
    layer.dataset.workspace = workspace.dataset.workspace;

    apps.forEach((app) => {
      layer.append(createAppScreen(app));
    });
  };

  // Switch which workspace is focused without leaving full-screen mode.
  // The new workspace is shown directly in its detail form (Focus → Focus);
  // no MetaView labels or numbers are shown during the swap.
  const focusWorkspace = (nextIndex) => {
    if (!compositor || focusState !== "focus") return;
    if (nextIndex < 0 || nextIndex >= workspaces.length) return;
    if (nextIndex === activeWorkspaceIndex) return;

    const nextWorkspace = workspaces[nextIndex];
    compositor.classList.add("is-focus-switching");

    activeWorkspaceIndex = nextIndex;
    layoutWorkspaces();

    if (focusedWorkspace) {
      focusedWorkspace.classList.remove("is-focused");
      focusedWorkspace.querySelector(".focus-layer")?.remove();
    }

    buildFocusLayer(nextWorkspace);
    focusedWorkspace = nextWorkspace;
    nextWorkspace.classList.add("is-focused");
    void nextWorkspace.offsetWidth; // commit the full-screen detail state
    compositor.classList.remove("is-focus-switching");
  };

  // Reads a CSS time value such as "380ms" or "0.38s" as milliseconds.
  const getCssTimeMs = (property, fallback) => {
    const raw = getComputedStyle(document.documentElement)
      .getPropertyValue(property)
      .trim();
    const value = Number.parseFloat(raw);
    if (!Number.isFinite(value)) return fallback;
    if (raw.endsWith("ms")) return value;
    if (raw.endsWith("s")) return value * 1000;
    return value;
  };

  const finishFocusExit = () => {
    if (focusState !== "closing") return;
    if (focusedWorkspace) {
      focusedWorkspace.classList.remove("is-focused");
      focusedWorkspace.querySelector(".focus-layer")?.remove();
    }
    focusedWorkspace = null;
    focusState = "idle";
  };

  const openFocusView = () => {
    if (!compositor || activeWorkspaceIndex < 0) return;
    const workspace = workspaces[activeWorkspaceIndex];
    window.clearTimeout(focusCleanupTimer);

    if (focusedWorkspace && focusedWorkspace !== workspace) {
      focusedWorkspace.classList.remove("is-focused");
      focusedWorkspace.querySelector(".focus-layer")?.remove();
      focusedWorkspace = null;
    }

    const hasLayer =
      focusedWorkspace === workspace &&
      Boolean(workspace.querySelector(".focus-layer"));

    if (!hasLayer) {
      buildFocusLayer(workspace);
      workspace.classList.add("is-focused");
      focusedWorkspace = workspace;
      void workspace.offsetWidth; // commit opacity:0 detail layer before fading in
    }

    focusState = "focus";
    compositor.classList.add("is-focus-mode");
  };

  const closeFocusView = () => {
    if (!compositor || focusState !== "focus") return;

    focusState = "closing";
    compositor.classList.remove("is-focus-mode");
    window.clearTimeout(focusCleanupTimer);

    if (prefersReducedMotion.matches) {
      finishFocusExit();
      return;
    }

    const duration = getCssTimeMs("--focus-duration", 380);
    focusCleanupTimer = window.setTimeout(finishFocusExit, duration + 60);
  };

  const workspaceNumberFromEvent = (event, key) => {
    const codeMatch = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
    if (codeMatch) return Number(codeMatch[1]);
    return /^[1-9]$/.test(key) ? Number(key) : 0;
  };

  window.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || isEditableTarget(event.target)) return;

    // Alt emulates the Super key for app and workspace shortcuts.
    const hasAlt = event.altKey && !event.ctrlKey && !event.metaKey;
    const key = event.key.toLowerCase();
    // Vim HJKL option: J = Down, K = Up (H / L have no left/right action yet).
    const moveDown =
      event.key === "ArrowDown" || event.code === "KeyJ" || key === "j";
    const moveUp =
      event.key === "ArrowUp" || event.code === "KeyK" || key === "k";
    const appShortcut =
      APP_SHORTCUTS[event.code] ?? APP_SHORTCUTS_BY_KEY[key];
    const isFocusToggle =
      hasAlt &&
      !event.shiftKey &&
      (event.code === "KeyO" || key === "o");
    const workspaceNumber =
      hasAlt && !event.shiftKey
        ? workspaceNumberFromEvent(event, key)
        : 0;

    // While focused (or shrinking back), Alt+O always toggles. During the
    // stable focus state, app add/remove and workspace movement still work.
    if (focusState !== "idle") {
      if (isFocusToggle) {
        event.preventDefault();
        if (event.repeat || event.isComposing) return;
        if (focusState === "focus") {
          closeFocusView();
        } else {
          openFocusView(); // reverse a closing transition
        }
        return;
      }
      if (focusState !== "focus") return;
      if (!hasAlt || event.shiftKey) return;

      if (moveUp || moveDown) {
        event.preventDefault();
        focusWorkspace(activeWorkspaceIndex + (moveDown ? 1 : -1));
        return;
      }

      if (workspaceNumber) {
        event.preventDefault();
        if (event.isComposing) return;
        focusWorkspace(workspaceNumber - 1);
        return;
      }

      if (event.code === "KeyQ" || key === "q") {
        if (event.isComposing) return;
        event.preventDefault();
        if (event.repeat) return;
        removeLastAppFromActiveWorkspace();
        return;
      }

      if (appShortcut) {
        event.preventDefault();
        if (event.repeat || event.isComposing) return;
        addAppToActiveWorkspace(appShortcut.app);
      }
      return;
    }

    if (isFocusToggle) {
      event.preventDefault();
      if (event.repeat || event.isComposing) return;
      openFocusView();
      return;
    }

    // Workspace creation has been removed; Shift-modified keys are unused.
    if (event.shiftKey) return;

    // Alt-only shortcuts: switch workspace, remove an app, or add an app.
    if (hasAlt) {
      // Alt+ArrowUp / ArrowDown (or Alt+K / Alt+J) switch the active workspace.
      if (moveUp || moveDown) {
        event.preventDefault();
        switchWorkspace(moveDown ? 1 : -1);
        return;
      }

      // Alt+1 … Alt+9 jump directly to the numbered workspace.
      if (workspaceNumber) {
        event.preventDefault();
        if (event.repeat || event.isComposing) return;
        if (workspaceNumber > workspaces.length) return;
        activeWorkspaceIndex = workspaceNumber - 1;
        layoutWorkspaces();
        return;
      }

      // Alt+Q removes the most recently added app from the active workspace.
      if (event.code === "KeyQ" || key === "q") {
        if (event.isComposing) return;
        event.preventDefault();
        if (event.repeat) return;
        removeLastAppFromActiveWorkspace();
        return;
      }

      // Alt + an app's normal shortcut key adds that app to the active workspace.
      if (!appShortcut) return;
      event.preventDefault();
      if (event.repeat || event.isComposing) return;
      addAppToActiveWorkspace(appShortcut.app);
      return;
    }

    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return;
    }

    // Plain arrow keys (or J / K) only move the launcher selection.
    if (moveDown || moveUp) {
      event.preventDefault();
      const direction = moveDown ? 1 : -1;
      const nextIndex =
        (selectedIndex + direction + items.length) % items.length;
      select(nextIndex);
      return;
    }

    // Enter adds the selected launcher app to the active workspace.
    if (event.key === "Enter") {
      if (event.repeat || event.isComposing) return;
      event.preventDefault();
      addAppToActiveWorkspace(items[selectedIndex].dataset.app);
    }
  });

  applySystemStatus();
  seedInitialWorkspaces();
})();
