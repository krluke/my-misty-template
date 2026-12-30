// Keyboard input is owned by the Template while in MetaView and Focus.

const compHeldCodes = new Set();
const compConsumedCodes = new Set();

function compIsMoveUp(code) {
  return code === COMP_KEY.UP || code === COMP_KEY.K;
}

function compIsMoveDown(code) {
  return code === COMP_KEY.DOWN || code === COMP_KEY.J;
}

function compWorkspaceNumber(code) {
  return COMP_DIGIT_CODES[code] || 0;
}

function compHandled() {
  return { handled: true };
}

function compPass() {
  return { pass: true };
}

function compConsume(code) {
  compConsumedCodes.add(code);
  return compHandled();
}

function compLauncherFlatCount() {
  const count = compState.installedApps.length;
  return 3 + (count > 0 ? count : 1);
}

function compCurrentLauncherFlatIndex() {
  if (compState.selectedLauncher === COMP_APP_INDEX.others) {
    const count = compState.installedApps.length;
    return 3 + (count > 0 ? compClampOtherIndex(compState.selectedOtherIndex) : 0);
  }
  return compState.selectedLauncher;
}

function compSelectLauncherFlatIndex(index) {
  if (index < 3) {
    compState.selectedLauncher = index;
    compState.selectedOtherIndex = 0;
    return;
  }
  compState.selectedLauncher = COMP_APP_INDEX.others;
  const count = compState.installedApps.length;
  compState.selectedOtherIndex = count > 0 ? compClampOtherIndex(index - 3) : 0;
}

function compHandleIdleKey(code, mods, repeat) {
  const superOnly = !!mods.logo && !mods.ctrl && !mods.alt && !mods.shift;

  if (superOnly) {
    if (compIsMoveUp(code)) {
      const next = compState.activeWorkspace - 1;
      if (next >= 0) compSwitchWorkspace(next);
      return compConsume(code);
    }
    if (compIsMoveDown(code)) {
      const next = compState.activeWorkspace + 1;
      if (next < COMP_MAX_WORKSPACES) compSwitchWorkspace(next);
      return compConsume(code);
    }
    const workspaceNumber = compWorkspaceNumber(code);
    if (workspaceNumber > 0) {
      if (!repeat) compSwitchWorkspace(workspaceNumber - 1);
      return compConsume(code);
    }
    if (code === COMP_KEY.Q) {
      if (!repeat) compRemoveLastApp();
      return compConsume(code);
    }
    if (code === COMP_KEY.O) {
      if (!repeat) compEnterFocus();
      return compConsume(code);
    }
    const appId = COMP_APP_ENTER_CODES[code];
    if (appId) {
      if (!repeat) compLaunchApp(appId, compState.activeWorkspace);
      return compConsume(code);
    }
    return compPass();
  }

  if (mods.ctrl || mods.logo || mods.alt) {
    return compPass();
  }

  if (compIsMoveUp(code) || compIsMoveDown(code)) {
    const direction = compIsMoveDown(code) ? 1 : -1;
    const total = compLauncherFlatCount();
    const current = compCurrentLauncherFlatIndex();
    const next = (current + direction + total) % total;
    compSelectLauncherFlatIndex(next);
    compPublishState();
    return compConsume(code);
  }

  if (code === COMP_KEY.ENTER) {
    if (!repeat) {
      if (compState.selectedLauncher === COMP_APP_INDEX.others) {
        compLaunchInstalledApp(
          compState.selectedOtherIndex,
          compState.activeWorkspace,
        );
      } else {
        const selected = COMP_APP_SPECS[compState.selectedLauncher];
        if (selected) compLaunchApp(selected.id, compState.activeWorkspace);
      }
    }
    return compConsume(code);
  }

  return compPass();
}

function compHandleFocusKey(code, mods, repeat) {
  const superOnly = !!mods.logo && !mods.ctrl && !mods.alt && !mods.shift;

  if (superOnly) {
    if (compIsMoveUp(code)) {
      const next = compState.activeWorkspace - 1;
      if (next >= 0) compSwitchWorkspace(next, true);
      return compConsume(code);
    }
    if (compIsMoveDown(code)) {
      const next = compState.activeWorkspace + 1;
      if (next < COMP_MAX_WORKSPACES) compSwitchWorkspace(next, true);
      return compConsume(code);
    }
    const workspaceNumber = compWorkspaceNumber(code);
    if (workspaceNumber > 0) {
      if (!repeat) compSwitchWorkspace(workspaceNumber - 1, true);
      return compConsume(code);
    }
    if (code === COMP_KEY.Q) {
      if (!repeat) compRemoveLastApp();
      return compConsume(code);
    }
    if (code === COMP_KEY.O) {
      if (!repeat) compExitFocus();
      return compConsume(code);
    }
    const appId = COMP_APP_ENTER_CODES[code];
    if (appId) {
      if (!repeat) compLaunchApp(appId, compState.activeWorkspace);
      return compConsume(code);
    }
  }

  // Super+Left/Right or Super+H/L moves focus between the split apps.
  if (superOnly) {
    if (code === COMP_KEY.LEFT || code === COMP_KEY.H) {
      if (!repeat) compFocusWindow(-1);
      return compConsume(code);
    }
    if (code === COMP_KEY.RIGHT || code === COMP_KEY.L) {
      if (!repeat) compFocusWindow(1);
      return compConsume(code);
    }
  }

  return compPass();
}

globalThis.__misty_on_input = (ev) => {
  if (!ev || ev.type !== "key" || typeof ev.code !== "number") return null;
  const code = ev.code;
  if (!ev.pressed) {
    compHeldCodes.delete(code);
    if (compConsumedCodes.has(code)) {
      compConsumedCodes.delete(code);
      return compHandled();
    }
    return compPass();
  }

  const repeat = compHeldCodes.has(code);
  compHeldCodes.add(code);

  // Always let the compositor's exit shortcuts through.
  const mods = ev.mods || {};
  if (
    (mods.ctrl && mods.alt && code === COMP_KEY.ESC) ||
    (mods.logo && code === COMP_KEY.ESC)
  ) {
    return compPass();
  }

  if (compState.focusMode) {
    return compHandleFocusKey(code, mods, repeat);
  }
  return compHandleIdleKey(code, mods, repeat);
};
