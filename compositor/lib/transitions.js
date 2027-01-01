// Per-window transition overrides using Misty Core's transition extensions.

function compOutputLocalInfo(x, y) {
  if (typeof Misty.outputs === "function") {
    const outs = Misty.outputs() || [];
    for (const out of outs) {
      const ox = Number(out.x) || 0;
      const oy = Number(out.y) || 0;
      const ow = Number(out.w) || 0;
      const oh = Number(out.h) || 0;
      if (x >= ox && y >= oy && x < ox + ow && y < oy + oh) {
        return { x: x - ox, y: y - oy, w: ow, h: oh };
      }
    }
  }
  const fallback = typeof Misty.output === "function" ? Misty.output() : null;
  return {
    x,
    y,
    w: Number(fallback && fallback.w) || COMP_DESIGN_WIDTH,
    h: Number(fallback && fallback.h) || COMP_DESIGN_HEIGHT,
  };
}

function compOutputLocalPoint(x, y) {
  const local = compOutputLocalInfo(x, y);
  return { x: local.x, y: local.y };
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

  // MetaView never shows real window contents: every window is clipped
  // offscreen. Animating those invisible windows made the compositor render
  // extra frames in parallel with the WebKit tile animation and halved the
  // visible frame rate, so use instant placements until Focus is entered.
  if (!compState.focusMode) {
    return compInstantTransition();
  }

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

  // Splitting / merging Focus apps changes existing windows' widths.
  // Interpolating size while showing the old client buffer squashes or
  // stretches the content (and leaves decoration borders behind). Snap the
  // geometry and let the client reflow immediately instead; opening/closing
  // windows still keep their own slide/fade animations.
  if (
    kind === "zoom" &&
    (compState.motion.kind === "app-add" ||
      compState.motion.kind === "app-remove")
  ) {
    return compInstantTransition();
  }

  if (
    compState.motion.kind === "focus-switch" &&
    compState.focusSwitch &&
    compState.focusSwitch.token === compState.motion.id
  ) {
    const focusSwitch = compState.focusSwitch;
    const duration = focusSwitch.durationMs;
    const base = {
      duration,
      easing: COMP_EASING,
      fade: false,
      slide: true,
      // Incoming workspace windows may have a different split width than
      // before. Reconfigure immediately instead of deferring to the end of
      // the slide, which would stretch the old buffer for the whole motion.
      resize:
        compState.focusMode && kind !== "zoom" ? "defer" : "immediate",
    };
    if (
      focusSwitch.incomingIds.has(win.id) &&
      !focusSwitch.skipFromIds.has(win.id)
    ) {
      const local = compOutputLocalInfo(win.x, win.y);
      const w = Math.max(1, Number(win.w) || 1);
      const h = Math.max(1, Number(win.h) || 1);
      return {
        ...base,
        from: {
          x: local.x,
          y: local.y + focusSwitch.direction * local.h,
          w,
          h,
        },
      };
    }
    return base;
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
  if (!assignment) return null;
  const focusSwitch =
    compState.focusSwitch &&
    compState.focusSwitch.token === compState.motion.id
      ? compState.focusSwitch
      : null;
  const outgoing =
    !!focusSwitch && assignment.workspace === focusSwitch.fromWorkspace;
  if (assignment.workspace !== compState.activeWorkspace && !outgoing) {
    return null;
  }
  const selected = outgoing
    ? focusSwitch.fromFocusedWindowId === win.id
    : compState.focusedWindowId === win.id || win.active === true;
  const color = selected ? "#ffffff" : "#8c8c8c";
  let border = `border:4px solid ${color};`;
  if (outgoing && focusSwitch) {
    // The outgoing window stops with only a 2px output overlap so Smithay
    // keeps rendering it during the slide. Omit the border on that trailing
    // edge so no 4px frame sliver lingers at the screen edge before cleanup.
    border =
      focusSwitch.direction > 0
        ? `border:4px solid ${color};border-bottom:0;`
        : `border:4px solid ${color};border-top:0;`;
  }
  return {
    html:
      `<style>html,body{margin:0;padding:0;background:transparent}` +
      `.focus-frame{position:absolute;inset:0;box-sizing:border-box;` +
      `${border}background:transparent}</style>` +
      `<div class="focus-frame"></div>`,
    inset: 4,
    input: false,
  };
};
