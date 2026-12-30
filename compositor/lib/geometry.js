// Design-space geometry (1920x1080) and conversion to output-local logical px.

const COMP_GEO = (() => {
  const panel = { x: 1145, y: 213, w: 757, h: 426 };
  const tileGap = 20;
  const splitGap = 6;
  const layoutW = panel.w - tileGap * 2; // 717
  const layoutH = (layoutW * 9) / 16; // 403.3125
  const tileLayout = {
    x: panel.x + tileGap,
    y: panel.y + (panel.h - layoutH) / 2,
    w: layoutW,
    h: layoutH,
  };
  const splitW = (layoutW - splitGap) / 2; // 355.5
  const screenRect = { x: 0, y: 0, w: COMP_DESIGN_WIDTH, h: COMP_DESIGN_HEIGHT };
  const hiddenClip = { x: -10000, y: -10000, w: 1, h: 1 };
  const focusRects = {
    full: { x: 28, y: 16, w: 1864, h: 1048 },
    right: { x: 966, y: 16, w: 926, h: 1048 },
    left: { x: 28, y: 16, w: 926, h: 1048 },
  };
  const slotDeltas = {
    middle: { x: 0, y: 0 },
    top: { x: -2, y: -434 },
    bottom: { x: 0, y: 434 },
    above: { x: 0, y: -868 },
    below: { x: 0, y: 868 },
  };

  function frame(output) {
    const ow = Math.max(1, Number(output && output.w) || COMP_DESIGN_WIDTH);
    const oh = Math.max(1, Number(output && output.h) || COMP_DESIGN_HEIGHT);
    const scale = Math.min(ow / COMP_DESIGN_WIDTH, oh / COMP_DESIGN_HEIGHT);
    return {
      ow,
      oh,
      scale,
      ox: (ow - COMP_DESIGN_WIDTH * scale) / 2,
      oy: (oh - COMP_DESIGN_HEIGHT * scale) / 2,
    };
  }

  function mapRect(f, rect) {
    const x0 = Math.round(f.ox + rect.x * f.scale);
    const y0 = Math.round(f.oy + rect.y * f.scale);
    const x1 = Math.round(f.ox + (rect.x + rect.w) * f.scale);
    const y1 = Math.round(f.oy + (rect.y + rect.h) * f.scale);
    return {
      x: x0,
      y: y0,
      w: Math.max(1, x1 - x0),
      h: Math.max(1, y1 - y0),
    };
  }

  function slotForOffset(offset) {
    if (offset === 0) return "middle";
    if (offset === -1) return "top";
    if (offset === 1) return "bottom";
    return offset < -1 ? "above" : "below";
  }

  function shiftRect(rect, slot) {
    const d = slotDeltas[slot] || slotDeltas.middle;
    return { x: rect.x + d.x, y: rect.y + d.y, w: rect.w, h: rect.h };
  }

  function tileRect(slot, index, count) {
    const layout = shiftRect(tileLayout, slot);
    if (count < 2) {
      return layout;
    }
    const w = splitW;
    // First app is on the right, second app is on the left.
    const x = index === 0 ? layout.x + layout.w - w : layout.x;
    return { x, y: layout.y, w, h: layout.h };
  }

  function tileClip(slot) {
    return shiftRect(tileLayout, slot);
  }

  function focusRect(index, count) {
    if (count < 2) return focusRects.full;
    return index === 0 ? focusRects.right : focusRects.left;
  }

  function panelRect(slot) {
    return shiftRect(panel, slot);
  }

  return {
    panel,
    tileLayout,
    tileGap,
    splitGap,
    splitW,
    screenRect,
    hiddenClip,
    focusRects,
    slotDeltas,
    slotForOffset,
    frame,
    mapRect,
    shiftRect,
    tileRect,
    tileClip,
    focusRect,
    panelRect,
  };
})();
