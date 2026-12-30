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

  // Entering Focus: zoom the real window from its MetaView tile rectangle
  // (the same geometry the workspace panel scales from).
  if (compState.focusMode && compState.motion.kind === "focus-enter") {
    const wsIndex = compWorkspaceOfWindow(win.id);
    if (wsIndex === compState.activeWorkspace) {
      const ws = compState.workspaces[wsIndex];
      const assign = compState.windowMap[win.id];
      const entryIndex = ws && assign
        ? ws.apps.findIndex((entry) => entry.uid === assign.uid)
        : -1;
      if (entryIndex >= 0) {
        const count = ws.apps.length;
        const tileDesign = COMP_GEO.tileRect("middle", entryIndex, count);
        const frame = COMP_GEO.frame(Misty.output());
        const local = COMP_GEO.mapRect(frame, tileDesign);
        return {
          duration: COMP_DURATIONS.focus,
          easing: COMP_EASING,
          fade: false,
          slide: true,
          from: { x: local.x, y: local.y, w: local.w, h: local.h },
          resize: "defer",
        };
      }
    }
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
    resize: kind === "zoom" ? "defer" : "immediate",
  };
};
