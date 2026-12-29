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
        const clipDesign = closing.screenClip || compState.fullClipMotion
          ? COMP_GEO.screenRect
          : COMP_GEO.tileClip(COMP_GEO.slotForOffset(wsIndex - compState.activeWorkspace));
        const placement = compVisiblePlacement(
          frame,
          closing.designRect,
          clipDesign,
          outputName,
          false,
        );
        placement.id = win.id;
        placements.push(placement);
      }
      continue;
    }
    const count = ws.apps.length;
    const offset = wsIndex - compState.activeWorkspace;

    if (compState.focusMode) {
      if (wsIndex === compState.activeWorkspace) {
        const focusRect = COMP_GEO.focusRect(entryIndex, count);
        const placement = compVisiblePlacement(
          frame,
          focusRect,
          COMP_GEO.screenRect,
          outputName,
          true,
        );
        placement.id = win.id;
        placements.push(placement);
      } else {
        const slot = COMP_GEO.slotForOffset(offset);
        const parkRect = COMP_GEO.tileRect(slot, entryIndex, count);
        const hidden = compHiddenPlacement(frame, parkRect, outputName, true);
        hidden.id = win.id;
        placements.push(hidden);
      }
      continue;
    }

    const slot = COMP_GEO.slotForOffset(offset);
    const visibleSlot = Math.abs(offset) <= 1;
    const keepOffscreen =
      !visibleSlot &&
      compState.workspaceSettling &&
      compState.mappedOffscreen.has(wsIndex);

    if (!visibleSlot && !keepOffscreen) {
      const parkRect = COMP_GEO.tileRect(slot, entryIndex, count);
      const hidden = compHiddenPlacement(frame, parkRect, outputName, true);
      hidden.id = win.id;
      placements.push(hidden);
      continue;
    }

    const rect = COMP_GEO.tileRect(slot, entryIndex, count);
    const clipDesign = compState.fullClipMotion
      ? COMP_GEO.screenRect
      : COMP_GEO.tileClip(slot);
    const placement = compVisiblePlacement(
      frame,
      rect,
      clipDesign,
      outputName,
      false,
    );
    placement.id = win.id;
    placements.push(placement);
  }

  return placements;
};
