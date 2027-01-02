// Window lifecycle, workspace assignment and Focus management.

function compInvokeLaunch(spec) {
  try {
    const result = spec.launch();
    if (result && typeof result.catch === "function") {
      result.catch((err) => Misty.log("warn", `compositor launch failed: ${err}`));
    }
  } catch (err) {
    Misty.log("warn", `compositor launch failed: ${err}`);
  }
}

function compExecutableName(exec) {
  const text = String(exec || "").trim();
  if (!text) return "";
  const match = /^(?:"([^"]+)"|'([^']+)'|(\S+))/.exec(text);
  const raw = match ? match[1] || match[2] || match[3] || "" : "";
  return raw.replace(/^.*\//, "").toLowerCase();
}

function compSchedulePendingExpiry(token, entry) {
  Misty.sleep(5000).then(() => {
    const pendingIndex = compState.pendingLaunches.findIndex((p) => p.token === token);
    if (pendingIndex < 0) return;
    compState.pendingLaunches.splice(pendingIndex, 1);
    const found = compFindEntryByUid(entry.uid);
    if (!found || !found.entry.pending) return;
    compState.workspaces[found.wsIndex].apps.splice(found.index, 1);
    compNewMotion("app-remove", COMP_DURATIONS.app, false);
    compPublishState();
    Misty.relayout();
  });
}

function compInstalledAppLabel(app) {
  const label = String(app.name || app.id || "").trim().toLowerCase();
  return label || "others";
}

function compLaunchInstalledApp(index, workspaceIndex) {
  const app = compState.installedApps[index];
  if (!app) return false;
  const wsIndex = Number.isInteger(workspaceIndex)
    ? workspaceIndex
    : compState.activeWorkspace;
  if (wsIndex < 0 || wsIndex >= compState.workspaces.length) return false;
  const ws = compState.workspaces[wsIndex];
  if (ws.apps.length >= COMP_MAX_APPS) return false; // ignore extra input

  compState.selectedOtherIndex = compClampOtherIndex(index);

  const entry = {
    uid: compState.nextUid,
    app: compInstalledAppLabel(app),
    windowId: null,
    pending: true,
  };
  compState.nextUid += 1;
  ws.apps.push(entry);

  const token = compState.nextLaunchToken;
  compState.nextLaunchToken += 1;
  compState.pendingLaunches.push({
    token,
    entryUid: entry.uid,
    workspace: wsIndex,
    installed: true,
    appId: app.id,
    appName: app.name,
    execName: compExecutableName(app.exec),
    startedAt: Date.now(),
  });

  compNewMotion("app-add", COMP_DURATIONS.app, false);
  compPublishState();
  // Reserve the new app slot immediately so an already-visible window obeys
  // the 2-app split layout even while the new process is still starting.
  Misty.relayout();
  if (app.id === "foot") {
    compInvokeLaunch({
      launch: () => Misty.spawn(`foot ${COMP_FOOT_OPTS}`),
    });
  } else {
    compInvokeLaunch({ launch: () => Misty.apps.launch(app.id) });
  }
  compSchedulePendingExpiry(token, entry);
  return true;
}

function compFavoriteById(favoriteId) {
  const id = String(favoriteId || "");
  return compState.launcherFavorites.find((fav) => fav.id === id) || null;
}

function compLaunchFavorite(index, workspaceIndex) {
  const favorite = Number.isInteger(index)
    ? compState.launcherFavorites[index]
    : null;
  if (!favorite) return false;
  return compLaunchApp(favorite.id, workspaceIndex);
}

function compLaunchApp(appId, workspaceIndex) {
  const favorite = compFavoriteById(appId);
  if (!favorite) return false;
  const wsIndex = Number.isInteger(workspaceIndex)
    ? workspaceIndex
    : compState.activeWorkspace;
  if (wsIndex < 0 || wsIndex >= compState.workspaces.length) return false;
  const ws = compState.workspaces[wsIndex];
  if (ws.apps.length >= COMP_MAX_APPS) return false; // ignore extra input

  const launcherIndex = compState.launcherFavorites.findIndex(
    (fav) => fav.id === favorite.id,
  );
  if (launcherIndex >= 0) {
    compState.selectedLauncher = launcherIndex;
  }

  const entry = {
    uid: compState.nextUid,
    app: favorite.tileName,
    windowId: null,
    pending: true,
  };
  compState.nextUid += 1;
  ws.apps.push(entry);

  const token = compState.nextLaunchToken;
  compState.nextLaunchToken += 1;
  compState.pendingLaunches.push({
    token,
    entryUid: entry.uid,
    workspace: wsIndex,
    app: favorite.id,
    favoriteId: favorite.id,
    startedAt: Date.now(),
  });

  compNewMotion("app-add", COMP_DURATIONS.app, false);
  compPublishState();
  // Reserve the pending slot now; waiting for window-opened would keep an
  // existing single window full-screen while a slow app is still launching.
  Misty.relayout();

  compInvokeLaunch({
    launch: () => {
      if (favorite.launch) return Misty.spawn(favorite.launch);
      if (favorite.appId) return Misty.apps.launch(favorite.appId);
      return Promise.resolve(false);
    },
  });
  compSchedulePendingExpiry(token, entry);

  return true;
}

function compGuessFavoriteForWindow(appId, cmd, title) {
  // Match appId/title before the executable name: foot-hosted apps (Yazi)
  // share cmd "foot" with Terminal but announce their real appId later.
  const labels = `${appId || ""} ${title || ""}`;
  for (const favorite of compState.launcherFavorites) {
    if (favorite.match.test(labels)) return favorite;
  }
  const cmdText = cmd || "";
  for (const favorite of compState.launcherFavorites) {
    if (favorite.match.test(cmdText)) return favorite;
  }
  return null;
}

function compGuessAppForWindow(appId, cmd, title) {
  const favorite = compGuessFavoriteForWindow(appId, cmd, title);
  return favorite ? favorite.tileName : "others";
}

function compAttachPendingEntry(pending, ev) {
  const found = compFindEntryByUid(pending.entryUid);
  if (!found || !found.entry.pending) return null;
  const entry = found.entry;
  entry.windowId = ev.id;
  entry.pending = false;
  compState.windowMap[ev.id] = {
    workspace: found.wsIndex,
    uid: entry.uid,
  };
  return { workspace: found.wsIndex, entry };
}

function compAttachPendingWindow(ev) {
  const text = `${ev.appId || ""} ${ev.cmd || ""} ${ev.title || ""}`;
  // Prefer a full appId/title/cmd match so concurrent launches stay distinct.
  for (let i = 0; i < compState.pendingLaunches.length; i += 1) {
    const pending = compState.pendingLaunches[i];
    if (pending.installed) continue;
    const favorite = compFavoriteById(pending.favoriteId || pending.app);
    if (favorite && favorite.match.test(text)) {
      const attached = compAttachPendingEntry(pending, ev);
      compState.pendingLaunches.splice(i, 1);
      if (attached) return attached;
      return null;
    }
  }
  const lowerText = text.toLowerCase();
  const cmdName = (ev.cmd || "").split("/").pop().toLowerCase();
  for (let i = 0; i < compState.pendingLaunches.length; i += 1) {
    const pending = compState.pendingLaunches[i];
    if (!pending.installed) continue;
    const appId = String(pending.appId || "").toLowerCase();
    const appName = String(pending.appName || "").toLowerCase();
    const matchId = appId && lowerText.includes(appId);
    const matchName = appName && lowerText.includes(appName);
    const matchCmd = pending.execName && cmdName === pending.execName;
    if (matchId || matchName || matchCmd) {
      const attached = compAttachPendingEntry(pending, ev);
      compState.pendingLaunches.splice(i, 1);
      if (attached) return attached;
      return null;
    }
  }
  // Fall back to the launched executable (e.g. Yazi hosted inside foot).
  const cmd = (ev.cmd || "").trim();
  for (let i = 0; i < compState.pendingLaunches.length; i += 1) {
    const pending = compState.pendingLaunches[i];
    if (pending.installed) continue;
    const favorite = compFavoriteById(pending.favoriteId || pending.app);
    if (favorite && favorite.launchCmd && cmd === favorite.launchCmd) {
      const attached = compAttachPendingEntry(pending, ev);
      compState.pendingLaunches.splice(i, 1);
      if (attached) return attached;
      return null;
    }
  }
  // Arbitrary desktop apps may not expose their appId/title at map time;
  // adopt the next mapped window into the oldest pending installed launch.
  for (let i = 0; i < compState.pendingLaunches.length; i += 1) {
    const pending = compState.pendingLaunches[i];
    if (!pending.installed) continue;
    const attached = compAttachPendingEntry(pending, ev);
    compState.pendingLaunches.splice(i, 1);
    if (attached) return attached;
    return null;
  }
  return null;
}

function compOnWindowOpened(ev) {
  if (!ev || typeof ev.id !== "number") return;
  if (compState.windowMap[ev.id]) return;

  const attached = compAttachPendingWindow(ev);
  let workspace = null;
  if (attached) {
    workspace = attached.workspace;
  } else {
    workspace = compNextFreeWorkspace(compState.activeWorkspace);
    if (workspace === null) {
      // Capacity is full (max 2 x 9); ignore extra windows by leaving them unmanaged.
      return;
    }
    const entry = {
      uid: compState.nextUid,
      app: compGuessAppForWindow(ev.appId, ev.cmd, ev.title),
      windowId: ev.id,
      pending: false,
      auto: true,
      cmd: ev.cmd || "",
    };
    compState.nextUid += 1;
    compState.workspaces[workspace].apps.push(entry);
    compState.windowMap[ev.id] = { workspace, uid: entry.uid };
    compNewMotion("app-add", COMP_DURATIONS.app, false);
  }

  let focusTarget = null;
  if (compState.focusMode && workspace === compState.activeWorkspace) {
    const last = compLastWindowEntry(compState.activeWorkspace);
    focusTarget = last ? last.windowId : ev.id;
    compState.focusedWindowId = focusTarget;
  }
  compPublishState();
  Misty.relayout();
  if (focusTarget !== null) {
    Misty.focus(focusTarget);
  }
}

function compOnWindowUpdated(ev) {
  if (!ev || typeof ev.id !== "number") return;
  const assignment = compState.windowMap[ev.id];
  if (!assignment) return;
  const found = compFindEntryByUid(assignment.uid);
  if (!found || !found.entry.auto) return;
  const nextApp = compGuessAppForWindow(ev.appId, found.entry.cmd, ev.title);
  if (nextApp !== found.entry.app) {
    found.entry.app = nextApp;
    compPublishState();
  }
}

function compOnWindowClosed(ev) {
  if (!ev || typeof ev.id !== "number") return;
  if (compState.closingWindows[ev.id]) {
    delete compState.closingWindows[ev.id];
    delete compState.windowMap[ev.id];
    return;
  }
  const assignment = compState.windowMap[ev.id];
  if (!assignment) return;
  delete compState.windowMap[ev.id];
  const ws = compState.workspaces[assignment.workspace];
  if (ws) {
    const index = ws.apps.findIndex((entry) => entry.uid === assignment.uid);
    if (index >= 0) ws.apps.splice(index, 1);
  }
  if (compState.focusedWindowId === ev.id) {
    compState.focusedWindowId = null;
    if (compState.focusMode) {
      const next = compLastWindowEntry(compState.activeWorkspace);
      compState.focusedWindowId = next ? next.windowId : null;
      if (next) Misty.focus(next.windowId);
      else Misty.blur();
    }
  }
  compNewMotion("app-remove", COMP_DURATIONS.app, false);
  compPublishState();
  Misty.relayout();
}

function compOnWindowFocused(ev) {
  if (!ev || typeof ev.id !== "number") return;
  if (compState.focusMode) {
    const assignment = compState.windowMap[ev.id];
    if (
      assignment &&
      assignment.workspace === compState.activeWorkspace &&
      compState.focusedWindowId !== ev.id
    ) {
      compState.focusedWindowId = ev.id;
      compPublishState();
    }
  }
}

let compLastFocusSwitchAt = 0;

function compCurrentDesignFrame() {
  if (typeof Misty.outputs === "function") {
    const outs = Misty.outputs() || [];
    const active = outs.find((out) => out && out.active) || outs[0];
    if (active) return COMP_GEO.frame(active);
  }
  return COMP_GEO.frame(null);
}

function compRemoveLastApp() {
  const ws = compState.workspaces[compState.activeWorkspace];
  if (!ws || ws.apps.length === 0) return false;
  const oldCount = ws.apps.length;
  let entryIndex = oldCount - 1;
  if (compState.focusMode) {
    // In Focus, close the selected (focused) window instead of the most
    // recently added one. Fall back to the last real window entry when the
    // focused id is unavailable.
    const focusedIndex = ws.apps.findIndex(
      (candidate) =>
        candidate.windowId != null &&
        candidate.windowId === compState.focusedWindowId,
    );
    if (focusedIndex >= 0) {
      entryIndex = focusedIndex;
    } else {
      for (let i = ws.apps.length - 1; i >= 0; i -= 1) {
        if (ws.apps[i].windowId != null) {
          entryIndex = i;
          break;
        }
      }
    }
  }
  const entry = ws.apps.splice(entryIndex, 1)[0];
  if (entry.windowId != null) {
    const wsIndex = compState.activeWorkspace;
    const offset = wsIndex - compState.activeWorkspace;
    let designRect;
    let screenClip = false;
    const frame = compCurrentDesignFrame();
    if (compState.focusMode && wsIndex === compState.activeWorkspace) {
      designRect = COMP_GEO.focusRect(frame, entryIndex, oldCount);
      screenClip = true;
    } else {
      const slot = COMP_GEO.slotForOffset(offset);
      designRect = COMP_GEO.tileRect(frame, slot, entryIndex, oldCount);
      screenClip = compState.fullClipMotion;
    }
    compState.closingWindows[entry.windowId] = {
      designRect,
      screenClip,
    };
  }
  const pendingIndex = compState.pendingLaunches.findIndex(
    (p) => p.entryUid === entry.uid,
  );
  if (pendingIndex >= 0) compState.pendingLaunches.splice(pendingIndex, 1);

  if (compState.focusMode) {
    const focusedStillPresent =
      compState.focusedWindowId != null &&
      ws.apps.some((candidate) => candidate.windowId === compState.focusedWindowId);
    if (compState.focusedWindowId === entry.windowId || !focusedStillPresent) {
      const next = compLastWindowEntry(compState.activeWorkspace);
      compState.focusedWindowId = next ? next.windowId : null;
      if (next) {
        Misty.focus(next.windowId);
      } else {
        Misty.blur();
      }
    }
  }
  if (entry.windowId != null) {
    try {
      const result = Misty.close(entry.windowId);
      if (result && typeof result.catch === "function") result.catch(() => {});
    } catch (err) {
      Misty.log("warn", `compositor close failed: ${err}`);
    }
  }
  compNewMotion("app-remove", COMP_DURATIONS.app, false);
  compPublishState();
  Misty.relayout();
  return true;
}

function compFocusWindow(direction) {
  if (!compState.focusMode) return false;
  const ws = compState.workspaces[compState.activeWorkspace];
  const ids = ws.apps
    .filter((entry) => entry.windowId != null)
    .map((entry) => entry.windowId);
  if (ids.length <= 1) return true;
  let currentIndex = ids.indexOf(compState.focusedWindowId);
  if (currentIndex < 0) currentIndex = ids.length - 1;
  const count = ids.length;
  const visualPosition = count - 1 - currentIndex; // left -> right is reversed order
  const nextPosition = Math.max(0, Math.min(count - 1, visualPosition + direction));
  const nextIndex = count - 1 - nextPosition;
  if (nextIndex !== currentIndex) {
    compState.focusedWindowId = ids[nextIndex];
    compPublishState();
    Misty.focus(compState.focusedWindowId);
  }
  return true;
}

function compEnterFocus() {
  if (compState.focusMode) return;
  compState.focusMode = true;
  compState.focusSwitch = null;
  const last = compLastWindowEntry(compState.activeWorkspace);
  compState.focusedWindowId = last ? last.windowId : null;
  compNewMotion("focus-enter", COMP_DURATIONS.focus, false);
  compScheduleSettle(COMP_DURATIONS.focus, { fullClip: true });
  compPublishState();
  // Give WebKit a moment to paint the first zoomed workspace frame before the
  // real window starts transitioning; otherwise the window briefly outruns
  // the black workspace background.
  const enterMotionId = compState.motion.id;
  Misty.sleep(35).then(() => {
    if (!compState.focusMode || compState.motion.id !== enterMotionId) return;
    Misty.relayout();
  });
  if (last) Misty.focus(last.windowId);
  else Misty.blur();
}

function compExitFocus() {
  if (!compState.focusMode) return;
  compState.focusMode = false;
  compState.focusSwitch = null;
  compState.focusedWindowId = null;
  compNewMotion("focus-exit", COMP_DURATIONS.focus, false);
  compScheduleSettle(COMP_DURATIONS.focus, { fullClip: true });
  compPublishState();
  Misty.blur();
  // Let WebKit paint the first exit frame before the focused window is
  // clipped away in MetaView; otherwise a full-screen black frame shows.
  const exitMotionId = compState.motion.id;
  Misty.sleep(35).then(() => {
    if (!compState.focusMode && compState.motion.id === exitMotionId) {
      Misty.relayout();
    }
  });
}

function compOnWindowTransitionDone(ev) {
  const active = compState.focusSwitch;
  if (!active || !ev || typeof ev.id !== "number") return;
  if (!active.pendingDone || !active.pendingDone.has(ev.id)) return;
  active.pendingDone.delete(ev.id);
  if (active.pendingDone.size > 0) return;
  if (!compState.focusMode || compState.activeWorkspace !== active.toWorkspace) {
    return;
  }
  compState.focusSwitch = null;
  Misty.relayout();
}

function compSwitchWorkspace(nextIndex, instant) {
  if (
    !Number.isInteger(nextIndex) ||
    nextIndex < 0 ||
    nextIndex >= COMP_MAX_WORKSPACES ||
    nextIndex === compState.activeWorkspace
  ) {
    return false;
  }
  const previous = compState.activeWorkspace;
  if (compState.focusMode) {
    const prevSwitch =
      compState.focusSwitch &&
      compState.focusSwitch.token === compState.motion.id
        ? compState.focusSwitch
        : null;
    const direction = nextIndex > previous ? 1 : -1;
    const previousFocusedWindowId = compState.focusedWindowId;
    const outgoingIds = new Set();
    const incomingIds = new Set();
    const previousWs = compState.workspaces[previous];
    if (previousWs) {
      for (const entry of previousWs.apps) {
        if (entry.windowId != null) outgoingIds.add(entry.windowId);
      }
    }
    const nextWs = compState.workspaces[nextIndex];
    if (nextWs) {
      for (const entry of nextWs.apps) {
        if (entry.windowId != null) incomingIds.add(entry.windowId);
      }
    }
    compState.activeWorkspace = nextIndex;
    compState.mappedOffscreen.clear();
    compState.workspaceSettling = false;
    compState.fullClipMotion = false;
    const last = compLastWindowEntry(nextIndex);
    compState.focusedWindowId = last ? last.windowId : null;
    const now = Date.now();
    const rapid =
      prevSwitch !== null || now - compLastFocusSwitchAt < 180;
    compLastFocusSwitchAt = now;
    const duration = rapid
      ? COMP_DURATIONS.focusSwitchRapid
      : COMP_DURATIONS.focusSwitch;
    compNewMotion("focus-switch", duration, false);
    const token = compState.motion.id;
    compState.focusSwitch = {
      token,
      fromWorkspace: previous,
      toWorkspace: nextIndex,
      direction,
      durationMs: duration,
      fromFocusedWindowId: previousFocusedWindowId,
      outgoingIds,
      incomingIds,
      pendingDone: new Set([...outgoingIds, ...incomingIds]),
      // Reversing direction mid-animation: windows already sliding out from
      // the previous workspace are currently visible, so let core continue
      // from their current animated position instead of jumping offscreen.
      skipFromIds: prevSwitch ? prevSwitch.outgoingIds : new Set(),
    };
    compPublishState();
    Misty.relayout();
    if (last) Misty.focus(last.windowId);
    else Misty.blur();
    // Fallback cleanup in case no window transition completion event arrives
    // (e.g. both workspaces are empty).
    Misty.sleep(duration + 200).then(() => {
      const active = compState.focusSwitch;
      if (!active || active.token !== token) return;
      if (!compState.focusMode || compState.activeWorkspace !== nextIndex) return;
      compState.focusSwitch = null;
      Misty.relayout();
    });
    return true;
  }

  const oldVisible = compVisibleWorkspaces(previous);
  const newVisible = compVisibleWorkspaces(nextIndex);
  for (const wsIndex of oldVisible) {
    if (!newVisible.includes(wsIndex)) {
      compState.mappedOffscreen.add(wsIndex);
    }
  }
  for (const wsIndex of newVisible) {
    compState.mappedOffscreen.delete(wsIndex);
  }
  compState.activeWorkspace = nextIndex;
  compNewMotion("workspace", COMP_DURATIONS.workspace, false);
  compScheduleSettle(COMP_DURATIONS.workspace, {
    fullClip: true,
    workspaceSettle: true,
  });
  compPublishState();
  Misty.relayout();
  return true;
}

function compAdoptExistingWindows() {
  const wins = Misty.windows() || [];
  for (const win of wins) {
    if (compState.windowMap[win.id]) continue;
    const workspace = compNextFreeWorkspace(compState.activeWorkspace);
    if (workspace === null) continue;
    const entry = {
      uid: compState.nextUid,
      app: compGuessAppForWindow(win.appId, win.cmd, win.title),
      windowId: win.id,
      pending: false,
      auto: true,
      cmd: win.cmd || "",
    };
    compState.nextUid += 1;
    compState.workspaces[workspace].apps.push(entry);
    compState.windowMap[win.id] = { workspace, uid: entry.uid };
  }
}

function compOnTemplateEvent(ev) {
  if (!ev) return;
  if (ev.name === "launcher.config") {
    compApplyLauncherConfig(ev.payload);
    return;
  }
  if (ev.name !== "ui.action") return;
  const payload = ev.payload || {};
  const action = payload.action;
  if (action === "select") {
    const index = Number(payload.index);
    if (
      Number.isInteger(index) &&
      index >= 0 &&
      index < compState.launcherFavorites.length
    ) {
      compState.selectedLauncher = index;
      compState.selectedOtherIndex = 0;
      compPublishState();
    }
  } else if (action === "add") {
    compLaunchApp(payload.app, compState.activeWorkspace);
  } else if (action === "remove") {
    compRemoveLastApp();
  } else if (action === "toggle-focus") {
    if (compState.focusMode) compExitFocus();
    else compEnterFocus();
  } else if (action === "workspace") {
    const index = Number(payload.workspace);
    if (Number.isInteger(index)) compSwitchWorkspace(index - 1);
  } else if (action === "focus-move") {
    compFocusWindow(Number(payload.direction) < 0 ? -1 : 1);
  }
}
