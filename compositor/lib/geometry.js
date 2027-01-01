// Design-space geometry and conversion to output-local logical px.
//
// The vertical design height is fixed at 1080px and scaled to fill the output
// height. The design width flexibly follows the output aspect ratio (minimum
// 1440px, i.e. 4:3) so non-16:9 displays keep their vertical composition while
// the workspace column stays anchored to the right edge. At 16:9 this reduces
// to the original 1920x1080 layout.

const COMP_GEO = (() => {
  const designHeight = COMP_DESIGN_HEIGHT; // 1080
  const minDesignWidth = COMP_DESIGN_MIN_WIDTH; // 1440
  const panelWidth = 757;
  const panelHeight = 426;
  const panelTop = 213;
  const panelRightMargin = 18;
  const tileGap = 20;
  const layoutW = panelWidth - tileGap * 2; // 717
  const layoutH = (layoutW * 9) / 16; // 403.3125
  const splitGap = 6;
  const splitW = (layoutW - splitGap) / 2; // 355.5
  const focusMarginX = 28;
  const focusMarginY = 16;
  const focusGap = 12;
  const hiddenClip = { x: -10000, y: -10000, w: 1, h: 1 };
  const slotDeltas = {
    middle: { x: 0, y: 0 },
    top: { x: -2, y: -434 },
    bottom: { x: 0, y: 434 },
    above: { x: 0, y: -868 },
    below: { x: 0, y: 868 },
  };

  function frame(output) {
    const ow = Math.max(1, Number(output && output.w) || COMP_DESIGN_WIDTH);
    const oh = Math.max(1, Number(output && output.h) || designHeight);
    const scale = Math.min(oh / designHeight, ow / minDesignWidth);
    const designW = ow / scale;
    return {
      ow,
      oh,
      scale,
      ox: (ow - designW * scale) / 2,
      oy: (oh - designHeight * scale) / 2,
      designW,
      designH: designHeight,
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

  function panelFor(f) {
    const designW = f && Number.isFinite(f.designW) ? f.designW : COMP_DESIGN_WIDTH;
    return {
      x: designW - panelRightMargin - panelWidth,
      y: panelTop,
      w: panelWidth,
      h: panelHeight,
    };
  }

  function tileLayoutFor(f) {
    const panel = panelFor(f);
    return {
      x: panel.x + tileGap,
      y: panel.y + (panelHeight - layoutH) / 2,
      w: layoutW,
      h: layoutH,
    };
  }

  function tileRect(f, slot, index, count) {
    const layout = shiftRect(tileLayoutFor(f), slot);
    if (count < 2) {
      return layout;
    }
    const w = splitW;
    // First app is on the right, second app is on the left.
    const x = index === 0 ? layout.x + layout.w - w : layout.x;
    return { x, y: layout.y, w, h: layout.h };
  }

  function tileClip(f, slot) {
    return shiftRect(tileLayoutFor(f), slot);
  }

  function focusRect(f, index, count) {
    const designW = f && Number.isFinite(f.designW) ? f.designW : COMP_DESIGN_WIDTH;
    const h = designHeight - focusMarginY * 2;
    const totalW = designW - focusMarginX * 2;
    if (count < 2) {
      return { x: focusMarginX, y: focusMarginY, w: totalW, h };
    }
    const halfW = (totalW - focusGap) / 2;
    return index === 0
      ? {
          x: focusMarginX + halfW + focusGap,
          y: focusMarginY,
          w: halfW,
          h,
        }
      : { x: focusMarginX, y: focusMarginY, w: halfW, h };
  }

  function screenRect(f) {
    const designW = f && Number.isFinite(f.designW) ? f.designW : COMP_DESIGN_WIDTH;
    return { x: 0, y: 0, w: designW, h: designHeight };
  }

  function panelRect(f, slot) {
    return shiftRect(panelFor(f), slot);
  }

  return {
    panel: { x: 1145, y: panelTop, w: panelWidth, h: panelHeight },
    tileLayout: { x: 1165, y: 224.34375, w: layoutW, h: layoutH },
    panelFor,
    tileLayoutFor,
    splitGap,
    splitW,
    screenRect,
    hiddenClip,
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
