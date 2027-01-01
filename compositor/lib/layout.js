// Window layout: MetaView (active + neighbours) and Focus view.

function compDesignToPlacement(frame, rect, outputName) {
  const mapped = COMP_GEO.mapRect(frame, rect);
  return {
    x: mapped.x,
    y: mapped.y,
    w: mapped.w,
    h: mapped.h,
    outputName,
  };
}

function compHiddenPlacement(frame, designRect, outputName, withPark) {
  const mapped = COMP_GEO.mapRect(frame, designRect);
  const result = {
    id: 0,
    x: mapped.x,
    y: mapped.y,
    w: mapped.w,
    h: mapped.h,
    hidden: true,
    interactive: false,
  };
  if (withPark) {
    result.park = { x: mapped.x, y: mapped.y };
  }
  if (outputName) result.output = outputName;
  return result;
}

function compVisiblePlacement(frame, designRect, clipDesignRect, outputName, interactive) {
  const mapped = COMP_GEO.mapRect(frame, designRect);
  const clip = COMP_GEO.mapRect(frame, clipDesignRect);
  const result = {
    id: 0,
    x: mapped.x,
    y: mapped.y,
    w: mapped.w,
    h: mapped.h,
    interactive: !!interactive,
    clip: { x: clip.x, y: clip.y, w: clip.w, h: clip.h },
  };
  if (outputName) result.output = outputName;
  return result;
}

globalThis.__misty_on_layout = (windows, output) => {
  const frame = COMP_GEO.frame(output);
  const outputName = output && typeof output.name === "string" ? output.name : null;
  const placements = [];

  for (const win of windows || []) {
    const assignment = compState.windowMap[win.id];
    if (!assignment) {
      // Unknown window before assignment: keep it parked off-canvas until adopted.
      const hidden = compHiddenPlacement(
        frame,
        { x: -5000, y: -5000, w: 16, h: 16 },
        outputName,
        true,
      );
      hidden.id = win.id;
      placements.push(hidden);
      continue;
    }

    const wsIndex = assignment.workspace;
    const ws = compState.workspaces[wsIndex];
    if (!ws) continue;
    const entryIndex = ws.apps.findIndex((entry) => entry.uid === assignment.uid);
    if (entryIndex < 0) {
      const closing = compState.closingWindows[win.id];
      if (closing) {
        if (compState.focusMode && closing.screenClip) {
          const placement = compVisiblePlacement(
            frame,
            closing.designRect,
            COMP_GEO.screenRect(frame),
            outputName,
            false,
          );
          placement.id = win.id;
          placements.push(placement);
        } else {
          const hidden = compHiddenPlacement(
            frame,
            closing.designRect,
            outputName,
            true,
          );
          hidden.id = win.id;
          placements.push(hidden);
        }
      }
      continue;
    }
    const count = ws.apps.length;
    const offset = wsIndex - compState.activeWorkspace;

    if (compState.focusMode) {
      const focusSwitch =
        compState.focusSwitch &&
        compState.focusSwitch.token === compState.motion.id
          ? compState.focusSwitch
          : null;
      if (wsIndex === compState.activeWorkspace) {
        const focusRect = COMP_GEO.focusRect(frame, entryIndex, count);
        const placement = compVisiblePlacement(
          frame,
          focusRect,
          COMP_GEO.screenRect(frame),
          outputName,
          true,
        );
        placement.id = win.id;
        placements.push(placement);
      } else if (focusSwitch && wsIndex === focusSwitch.fromWorkspace) {
        // Outgoing workspace: slide the whole focus view out of the screen
        // while the new active workspace slides in from the opposite side.
        // Keep a 2px overlap with the output so Smithay keeps the window
        // associated with this output while its animated position is drawn;
        // the clip inset hides that final sliver before the cleanup relayout.
        const focusRect = COMP_GEO.focusRect(frame, entryIndex, count);
        const outgoingY =
          focusSwitch.direction > 0
            ? (2 - frame.oy) / frame.scale - focusRect.h
            : (frame.oh - 2 - frame.oy) / frame.scale;
        const outgoingRect = {
          x: focusRect.x,
          y: outgoingY,
          w: focusRect.w,
          h: focusRect.h,
        };
        const screen = COMP_GEO.screenRect(frame);
        const clipInset = 8;
        const outgoingClip = {
          x: screen.x,
          y: screen.y + clipInset,
          w: screen.w,
          h: screen.h - clipInset * 2,
        };
        const placement = compVisiblePlacement(
          frame,
          outgoingRect,
          outgoingClip,
          outputName,
          false,
        );
        placement.id = win.id;
        placements.push(placement);
      } else {
        const slot = COMP_GEO.slotForOffset(offset);
        const parkRect = COMP_GEO.tileRect(frame, slot, entryIndex, count);
        const hidden = compHiddenPlacement(frame, parkRect, outputName, true);
        hidden.id = win.id;
        placements.push(hidden);
      }
      continue;
    }

    // MetaView shows abstract labels only (WebDesk tile text). Windows in the
    // visible/neighbour slots stay mapped and configured at their tile rect
    // (clipped completely offscreen) so Focus can smoothly animate them from
    // the tile to the full-screen focus rectangle.
    const slot = COMP_GEO.slotForOffset(offset);
    const rect = COMP_GEO.tileRect(frame, slot, entryIndex, count);
    if (Math.abs(offset) <= 1) {
      const placement = compVisiblePlacement(
        frame,
        rect,
        COMP_GEO.hiddenClip,
        outputName,
        false,
      );
      placement.id = win.id;
      // Pre-configure the client at the Focus canvas size while it is clipped
      // out in MetaView. Entering Focus can then scale the already-rendered
      // full-size buffer smoothly without a reflow/snap at the end.
      const focusMapped = COMP_GEO.mapRect(
        frame,
        COMP_GEO.focusRect(frame, entryIndex, count),
      );
      placement.bufW = focusMapped.w;
      placement.bufH = focusMapped.h;
      placements.push(placement);
    } else {
      const hidden = compHiddenPlacement(frame, rect, outputName, true);
      hidden.id = win.id;
      placements.push(hidden);
    }
  }

  return placements;
};
