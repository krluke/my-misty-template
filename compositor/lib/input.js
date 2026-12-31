// Keyboard input is owned by the Template while in MetaView and Focus.

const compHeldCodes = new Set();
const compConsumedCodes = new Set();
const COMP_REPEAT_DELAY_MS = 350;
const COMP_REPEAT_INTERVAL_MS = 70;
const COMP_REPEAT_TICK_MS = 20;
let compRepeat = null;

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
  if (compState.selectedTab === 1) return compState.installedApps.length;
  return 3;
}

function compCurrentLauncherFlatIndex() {
  if (compState.selectedTab === 1) {
    return compClampOtherIndex(compState.selectedOtherIndex);
  }
  const index = Number(compState.selectedLauncher);
  return Number.isInteger(index) ? Math.max(0, Math.min(2, index)) : 0;
}

function compSelectLauncherFlatIndex(index) {
  if (compState.selectedTab === 1) {
    compState.selectedOtherIndex = compClampOtherIndex(index);
    return;
  }
  const clamped = Math.max(0, Math.min(2, Number(index) || 0));
  compState.selectedLauncher = clamped;
}

function compMoveLauncher(direction) {
  const total = compLauncherFlatCount();
  if (total <= 0) return false;
  const current = compCurrentLauncherFlatIndex();
  const next = Math.max(0, Math.min(total - 1, current + direction));
  if (next === current) return false;
  compSelectLauncherFlatIndex(next);
  compPublishState();
  return true;
}

function compMoveWorkspace(direction) {
  const next = compState.activeWorkspace + direction;
  if (next < 0 || next >= COMP_MAX_WORKSPACES) return false;
  if (compState.focusMode) {
    return compSwitchWorkspace(next, true) !== false;
  }
  return compSwitchWorkspace(next) !== false;
}

function compStopRepeat() {
  if (!compRepeat) return;
  const current = compRepeat;
  compRepeat = null;
  if (current.cancel) current.cancel();
}

function compRepeatStep(state) {
  if (compRepeat !== state) return;
  if (!compHeldCodes.has(state.code)) {
    compStopRepeat();
    return;
  }
  const changed =
    state.kind === "workspace"
      ? compMoveWorkspace(state.direction)
      : compMoveLauncher(state.direction);
  if (!changed) compStopRepeat();
}

function compStartRepeat(code, mods, kind, direction) {
  compStopRepeat();
  const state = {
    code,
    mods,
    kind,
    direction,
    startedAt: Date.now(),
    lastStepAt: 0,
    cancel: null,
  };
  compRepeat = state;
  state.cancel = Misty.setInterval(() => {
    if (compRepeat !== state) return;
    const now = Date.now();
    const elapsed = now - state.startedAt;
    if (elapsed < COMP_REPEAT_DELAY_MS) return;
    if (state.lastStepAt && now - state.lastStepAt < COMP_REPEAT_INTERVAL_MS) {
      return;
    }
    state.lastStepAt = now;
    compRepeatStep(state);
  }, COMP_REPEAT_TICK_MS);
}

function compHandleIdleKey(code, mods, repeat) {
  const superOnly = !!mods.logo && !mods.ctrl && !mods.alt && !mods.shift;

  if (superOnly) {
    if (compIsMoveUp(code)) {
      if (!repeat) {
        if (compMoveWorkspace(-1)) {
          compStartRepeat(code, mods, "workspace", -1);
        }
      }
      return compConsume(code);
    }
    if (compIsMoveDown(code)) {
      if (!repeat) {
        if (compMoveWorkspace(1)) {
          compStartRepeat(code, mods, "workspace", 1);
        }
      }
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

  if (
    code === COMP_KEY.LEFT ||
    code === COMP_KEY.H ||
    code === COMP_KEY.RIGHT ||
    code === COMP_KEY.L
  ) {
    if (!repeat) {
      const direction =
        code === COMP_KEY.RIGHT || code === COMP_KEY.L ? 1 : -1;
      if (compSelectTab(compState.selectedTab + direction)) {
        compPublishState();
      }
    }
    return compConsume(code);
  }

  if (compIsMoveUp(code) || compIsMoveDown(code)) {
    const direction = compIsMoveDown(code) ? 1 : -1;
    if (!repeat) {
      if (compMoveLauncher(direction)) {
        compStartRepeat(code, mods, "launcher", direction);
      }
    }
    return compConsume(code);
  }

  if (code === COMP_KEY.ENTER) {
    if (!repeat) {
      if (compState.selectedTab === 1) {
        compLaunchInstalledApp(
          compCurrentLauncherFlatIndex(),
          compState.activeWorkspace,
        );
      } else {
        const selected = COMP_APP_SPECS[compCurrentLauncherFlatIndex()];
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
      if (!repeat) {
        if (compMoveWorkspace(-1)) {
          compStartRepeat(code, mods, "workspace", -1);
        }
      }
      return compConsume(code);
    }
    if (compIsMoveDown(code)) {
      if (!repeat) {
        if (compMoveWorkspace(1)) {
          compStartRepeat(code, mods, "workspace", 1);
        }
      }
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
    compStopRepeat();
    compHeldCodes.delete(code);
    if (compConsumedCodes.has(code)) {
      compConsumedCodes.delete(code);
      return compHandled();
    }
    return compPass();
  }

  const repeat = compHeldCodes.has(code);
  if (!repeat && compRepeat && compRepeat.code !== code) {
    compStopRepeat();
  }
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
