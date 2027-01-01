// Template state (source of truth shared with the WebDesk UI).

function compEscapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Misty.spawn splits argv on whitespace while honoring double quotes.
function compQuoteArgv(parts) {
  return parts
    .map((part) => {
      const value = String(part);
      if (!/[\s"]/.test(value)) return value;
      return `"${value.replace(/"/g, "")}"`;
    })
    .join(" ");
}

function compFavoriteSlug(text, fallback) {
  const slug = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || fallback;
}

function compNormalizeFavoriteEntry(raw, index, usedIds) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const appIdRaw = raw.appId ?? raw.app;
  const appId =
    typeof appIdRaw === "string" && appIdRaw.trim()
      ? appIdRaw.trim()
      : null;
  const launchRaw = raw.launch ?? raw.command;
  let launch = null;
  if (Array.isArray(launchRaw)) {
    const parts = launchRaw
      .map((part) =>
        typeof part === "string" || typeof part === "number"
          ? String(part)
          : "",
      )
      .filter((part) => part.length > 0);
    if (parts.length > 0) launch = compQuoteArgv(parts);
  } else if (typeof launchRaw === "string" && launchRaw.trim()) {
    launch = launchRaw.trim();
  }
  if (!appId && !launch) return null;
  const labelRaw = raw.label ?? raw.name ?? raw.title;
  let label =
    typeof labelRaw === "string" && labelRaw.trim() ? labelRaw.trim() : "";
  if (!label) label = appId || compExecutableName(launch) || "";
  if (!label) label = `Favorite ${index + 1}`;
  label = label.slice(0, 64);

  const matchRaw = raw.match;
  let matchSource =
    typeof matchRaw === "string" && matchRaw.trim()
      ? matchRaw.trim()
      : typeof matchRaw === "number"
        ? String(matchRaw)
        : "";
  if (!matchSource) {
    const candidates = [];
    if (appId) candidates.push(appId);
    if (label) candidates.push(label);
    if (!appId && !label && launch) {
      const exec = compExecutableName(launch);
      if (exec) candidates.push(exec);
    }
    matchSource = candidates.map(compEscapeRegExp).join("|") || label;
  }
  let match;
  try {
    match = new RegExp(matchSource, "i");
  } catch (_err) {
    matchSource = compEscapeRegExp(matchSource);
    match = new RegExp(matchSource, "i");
  }

  const idSource = raw.id ?? raw.key ?? appId ?? label;
  let id = compFavoriteSlug(idSource, `favorite-${index + 1}`);
  if (usedIds.has(id)) {
    let suffix = 2;
    while (usedIds.has(`${id}-${suffix}`)) suffix += 1;
    id = `${id}-${suffix}`;
  }
  usedIds.add(id);
  return {
    id,
    label,
    tileName: label.toLowerCase(),
    appId,
    launch,
    launchCmd: launch ? compExecutableName(launch) : "",
    matchSource,
    match,
  };
}

function compNormalizeLauncherFavorites(rawList) {
  const usedIds = new Set();
  const result = [];
  const list = Array.isArray(rawList) ? rawList : [];
  for (let i = 0; i < list.length && result.length < COMP_MAX_FAVORITES; i += 1) {
    const favorite = compNormalizeFavoriteEntry(list[i], i, usedIds);
    if (favorite) result.push(favorite);
  }
  if (result.length > 0) return result;
  const defaults = [];
  usedIds.clear();
  for (let i = 0; i < COMP_DEFAULT_LAUNCHER_FAVORITES.length; i += 1) {
    const favorite = compNormalizeFavoriteEntry(
      COMP_DEFAULT_LAUNCHER_FAVORITES[i],
      i,
      usedIds,
    );
    if (favorite && defaults.length < COMP_MAX_FAVORITES) defaults.push(favorite);
  }
  return defaults;
}

function compLauncherFavoritesSignature(favorites) {
  return favorites
    .map((fav) =>
      [fav.id, fav.label, fav.appId || "", fav.launch || "", fav.matchSource].join("\u0000"),
    )
    .join("\u0001");
}

const compState = {
  selectedLauncher: 0,
  selectedTab: 0,
  activeWorkspace: 0,
  focusMode: false,
  focusedWindowId: null,
  focusSwitch: null,
  selectedOtherIndex: 0,
  installedApps: [],
  launcherFavorites: [],
  launcherFavoritesSignature: "",
  workspaces: Array.from({ length: COMP_MAX_WORKSPACES }, () => ({ apps: [] })),
  windowMap: {},
  closingWindows: {},
  pendingLaunches: [],
  motion: {
    id: 0,
    kind: "init",
    startedAtMs: Date.now(),
    durationMs: 0,
    instant: true,
  },
  status: { battery: 90 },
  nextUid: 1,
  nextMotionId: 1,
  nextLaunchToken: 1,
  nextSettleToken: 1,
  mappedOffscreen: new Set(),
  workspaceSettling: false,
  fullClipMotion: false,
};

compState.launcherFavorites = compNormalizeLauncherFavorites(
  COMP_DEFAULT_LAUNCHER_FAVORITES,
);
compState.launcherFavoritesSignature = compLauncherFavoritesSignature(
  compState.launcherFavorites,
);

function compNewMotion(kind, durationMs, instant) {
  compState.nextMotionId += 1;
  compState.motion = {
    id: compState.nextMotionId,
    kind,
    startedAtMs: Date.now(),
    durationMs,
    instant: !!instant,
  };
  return compState.motion;
}

function compPublicState() {
  return {
    selectedLauncher: compState.selectedLauncher,
    selectedTab: compState.selectedTab,
    launcherFavorites: compState.launcherFavorites.map((favorite) => ({
      id: favorite.id,
      label: favorite.label,
    })),
    activeWorkspace: compState.activeWorkspace,
    focusMode: compState.focusMode,
    focusedWindowId: compState.focusedWindowId,
    selectedOtherIndex: compState.selectedOtherIndex,
    motion: {
      id: compState.motion.id,
      kind: compState.motion.kind,
      startedAtMs: compState.motion.startedAtMs,
      durationMs: compState.motion.durationMs,
      instant: compState.motion.instant,
    },
    status: { battery: compState.status.battery },
    workspaces: compState.workspaces.map((ws) => ({
      apps: ws.apps.map((entry) => ({
        uid: entry.uid,
        app: entry.app,
        windowId: entry.windowId,
        pending: !!entry.pending,
      })),
    })),
  };
}

function compPublishState() {
  Misty.publishTemplateState(compPublicState());
}

function compWorkspaceApps(wsIndex) {
  const ws = compState.workspaces[wsIndex];
  return ws ? ws.apps : [];
}

function compFindEntryByUid(uid) {
  for (let wsIndex = 0; wsIndex < compState.workspaces.length; wsIndex += 1) {
    const apps = compState.workspaces[wsIndex].apps;
    const index = apps.findIndex((entry) => entry.uid === uid);
    if (index >= 0) {
      return { wsIndex, index, entry: apps[index] };
    }
  }
  return null;
}

function compWorkspaceOfWindow(windowId) {
  const assignment = compState.windowMap[windowId];
  return assignment ? assignment.workspace : null;
}

function compLastWindowEntry(wsIndex) {
  const apps = compWorkspaceApps(wsIndex);
  for (let i = apps.length - 1; i >= 0; i -= 1) {
    if (apps[i].windowId != null) return apps[i];
  }
  return null;
}

function compNextFreeWorkspace(preferred) {
  const pref = Number.isInteger(preferred) ? preferred : compState.activeWorkspace;
  if (
    pref >= 0 &&
    pref < compState.workspaces.length &&
    compState.workspaces[pref].apps.length < COMP_MAX_APPS
  ) {
    return pref;
  }
  for (let i = 0; i < compState.workspaces.length; i += 1) {
    if (compState.workspaces[i].apps.length < COMP_MAX_APPS) return i;
  }
  return null;
}

function compVisibleWorkspaces(active) {
  const result = [];
  for (let i = active - 1; i <= active + 1; i += 1) {
    if (i >= 0 && i < COMP_MAX_WORKSPACES) result.push(i);
  }
  return result;
}

function compScheduleSettle(durationMs, opts) {
  const options = opts || {};
  compState.nextSettleToken += 1;
  const token = compState.nextSettleToken;
  if (options.fullClip) compState.fullClipMotion = true;
  if (options.workspaceSettle) compState.workspaceSettling = true;
  if (!options.fullClip && !options.workspaceSettle) return;
  Misty.sleep(durationMs + 80).then(() => {
    if (token !== compState.nextSettleToken) return;
    // These flags only affect the ongoing transition. Re-running relayout
    // here used to force an extra full redraw after the animation settled;
    // avoid it to prevent a late one-frame flash.
    if (compState.fullClipMotion) compState.fullClipMotion = false;
    if (compState.workspaceSettling) {
      compState.workspaceSettling = false;
      compState.mappedOffscreen.clear();
    }
  });
}

function compClampLauncherIndex(index) {
  const count = compState.launcherFavorites.length;
  if (count <= 0) return 0;
  const value = Number.isInteger(index) ? index : 0;
  return Math.max(0, Math.min(count - 1, value));
}

function compApplyLauncherConfig(payload) {
  let rawList = null;
  if (Array.isArray(payload)) {
    rawList = payload;
  } else if (
    payload &&
    typeof payload === "object" &&
    Array.isArray(payload.favorites)
  ) {
    rawList = payload.favorites;
  }
  const favorites = compNormalizeLauncherFavorites(rawList || []);
  const signature = compLauncherFavoritesSignature(favorites);
  if (signature === compState.launcherFavoritesSignature) return;
  compState.launcherFavorites = favorites;
  compState.launcherFavoritesSignature = signature;
  compState.selectedLauncher = compClampLauncherIndex(
    compState.selectedLauncher,
  );
  compPublishState();
  Misty.log(
    "info",
    `compositor favorites updated: ${favorites.map((f) => f.label).join(", ")}`,
  );
}

function compClampOtherIndex(index) {
  const count = compState.installedApps.length;
  if (count <= 0) return 0;
  const value = Number.isInteger(index) ? index : 0;
  return Math.max(0, Math.min(count - 1, value));
}

function compSelectTab(index) {
  const next = Math.max(
    0,
    Math.min(COMP_APP_TAB_COUNT - 1, Number(index) || 0),
  );
  if (next === compState.selectedTab) return false;
  compState.selectedTab = next;
  return true;
}

function compLoadInstalledApps() {
  if (!Misty.apps || typeof Misty.apps.list !== "function") return;
  Promise.resolve()
    .then(() => Misty.apps.list())
    .then((apps) => {
      const list = (Array.isArray(apps) ? apps : [])
        .filter(
          (app) =>
            app &&
            typeof app.id === "string" &&
            typeof app.name === "string" &&
            app.name.trim().length > 0,
        )
        .map((app) => ({
          id: app.id,
          name: app.name.trim(),
          exec: typeof app.exec === "string" ? app.exec : "",
        }))
        .sort(
          (a, b) =>
            a.name.localeCompare(b.name, "en", { sensitivity: "base" }) ||
            a.id.localeCompare(b.id),
        );
      compState.installedApps = list;
      compState.selectedOtherIndex = compClampOtherIndex(
        compState.selectedOtherIndex,
      );
      compPublishState();
    })
    .catch((err) =>
      Misty.log("warn", `compositor installed app scan failed: ${err}`),
    );
}

function compUpdateBattery() {
  if (!Misty.stats || typeof Misty.stats.battery !== "function") return;
  Promise.resolve()
    .then(() => Misty.stats.battery())
    .then((battery) => {
      if (!battery || !battery.present) return;
      const capacity = Number(battery.capacity);
      if (!Number.isFinite(capacity)) return;
      const pct = Math.max(0, Math.min(100, Math.round(capacity)));
      if (pct !== compState.status.battery) {
        compState.status.battery = pct;
        compPublishState();
      }
    })
    .catch(() => {});
}
