// Per-window transition overrides using Misty Core's transition extensions.

function compOutputLocalPoint(x, y) {
  if (typeof Misty.outputs === "function") {
    const outs = Misty.outputs() || [];
    for (const out of outs) {
      const ox = Number(out.x) || 0;
      const oy = Number(out.y) || 0;
      const ow = Number(out.w) || 0;
      const oh = Number(out.h) || 0;
      if (x >= ox && y >= oy && x < ox + ow && y < oy + oh) {
        return { x: x - ox, y: y - oy };
      }
    }
  }
  return { x, y };
}

function compInstantTransition() {
  return {
    duration: 0,
    easing: COMP_EASING,
    fade: false,
    slide: false,
    resize: "immediate",
  };
}

globalThis.__misty_on_transition = (kind, win) => {
  if (!win || typeof win.id !== "number") return null;

  if (kind === "close") {
    return {
      duration: COMP_DURATIONS.close,
      easing: COMP_EASING,
      fade: true,
    };
  }

  if (compState.motion.instant) {
    return compInstantTransition();
  }


  // On Focus -> MetaView, non-active neighbour windows appear immediately in
  // their target slots (only the active workspace zooms back).
  if (!compState.focusMode && compState.motion.kind === "focus-exit") {
    const ws = compWorkspaceOfWindow(win.id);
    if (ws !== null && ws !== compState.activeWorkspace) {
      return compInstantTransition();
    }
  }

  let duration = COMP_DURATIONS.app;
  if (compState.motion.kind === "workspace") {
    duration = COMP_DURATIONS.workspace;
  } else if (
    compState.motion.kind === "focus-enter" ||
    compState.motion.kind === "focus-exit"
  ) {
    duration = COMP_DURATIONS.focus;
  }

  if (kind === "open") {
    const local = compOutputLocalPoint(win.x, win.y);
    const w = Math.max(1, Number(win.w) || 1);
    const h = Math.max(1, Number(win.h) || 1);
    return {
      duration: COMP_DURATIONS.app,
      easing: COMP_EASING,
      fade: false,
      slide: true,
      from: {
        x: local.x - w,
        y: local.y,
        w,
        h,
      },
      resize: "immediate",
    };
  }

  return {
    duration,
    easing: COMP_EASING,
    fade: false,
    slide: true,
    resize: compState.focusMode ? "defer" : "immediate",
  };
};

// Focus-mode window borders: selected window gets a white ring, the other
// visible window(s) in the active workspace get a gray ring. The decoration
// scene is drawn behind the client surface, so the 4px border sits just
// outside the window rectangle in the Focus margins / split gap.
globalThis.__misty_on_decoration = (win) => {
  if (!win || typeof win.id !== "number" || !compState.focusMode) return null;
  const assignment = compState.windowMap[win.id];
  if (!assignment || assignment.workspace !== compState.activeWorkspace) {
    return null;
  }
  const selected = compState.focusedWindowId === win.id || win.active === true;
  const color = selected ? "#ffffff" : "#8c8c8c";
  return {
    html:
      `<style>html,body{margin:0;padding:0;background:transparent}` +
      `.focus-frame{position:absolute;inset:0;box-sizing:border-box;` +
      `border:4px solid ${color};background:transparent}</style>` +
      `<div class="focus-frame"></div>`,
    inset: 4,
    input: false,
  };
};
