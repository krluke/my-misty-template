// Shared constants for the Compositor template.

const COMP_DESIGN_WIDTH = 1920;
const COMP_DESIGN_HEIGHT = 1080;
// Narrowest design width that still fits the launcher and workspace column;
// wider/taller displays extend the design width horizontally.
const COMP_DESIGN_MIN_WIDTH = 1440;
const COMP_MAX_WORKSPACES = 9;
const COMP_MAX_APPS = 2;
const COMP_APP_TAB_COUNT = 2;
const COMP_EASING = "cubic-bezier(0.22, 0.8, 0.26, 1)";
// Keep foot filling its compositor-assigned tile when changing font size
// (Ctrl+-/+). With resize-keep-grid/resize-by-cells enabled, foot resizes its
// own surface to a cell-rounded/floating-friendly size, which can leave gaps
// or overflow the Focus rect and cover the window frame.
const COMP_FOOT_OPTS = "-o resize-by-cells=no -o resize-keep-grid=no";
const COMP_DURATIONS = {
  app: 380,
  workspace: 420,
  focus: 380,
  close: 180,
  launcher: 280,
};

const COMP_APP_SPECS = [
  {
    id: "terminal",
    title: "Terminal",
    key: "enter",
    match: /foot|alacritty|kitty|wezterm|terminal/i,
    launch: () => Misty.spawn(`foot ${COMP_FOOT_OPTS}`),
  },
  {
    id: "firefox",
    title: "Firefox",
    key: "f",
    match: /firefox/i,
    launch: () => Misty.apps.launch("firefox"),
  },
  {
    id: "yazi",
    title: "Yazi",
    key: "e",
    match: /yazi/i,
    // The initial window-opened event only carries cmd ("foot"); appId/title
    // arrive later via window-updated. Use launchCmd as a fallback to attach
    // the pending Yazi tile to its foot-hosted window.
    launchCmd: "foot",
    launch: () => Misty.spawn(`foot --app-id=yazi ${COMP_FOOT_OPTS} yazi`),
  },
  {
    id: "others",
    title: "Others",
    key: "d",
    match: /fuzzel|wofi|rofi|launcher/i,
    // Selecting Others expands the installed-application list in the
    // MetaView launcher; individual apps are launched via Misty.apps.launch.
  },
];

const COMP_APP_BY_ID = {};
const COMP_APP_INDEX = {};
COMP_APP_SPECS.forEach((spec, index) => {
  COMP_APP_BY_ID[spec.id] = spec;
  COMP_APP_INDEX[spec.id] = index;
});

// XKB keycodes (evdev + 8).
const COMP_KEY = {
  ESC: 9,
  KEY_1: 10,
  KEY_9: 18,
  E: 26,
  O: 32,
  D: 40,
  F: 41,
  H: 43,
  J: 44,
  K: 45,
  L: 46,
  ENTER: 36,
  Q: 24,
  LEFT: 113,
  RIGHT: 114,
  UP: 111,
  DOWN: 116,
};

const COMP_DIGIT_CODES = {
  10: 1,
  11: 2,
  12: 3,
  13: 4,
  14: 5,
  15: 6,
  16: 7,
  17: 8,
  18: 9,
  // Keypad 1..9
  87: 1,
  88: 2,
  89: 3,
  83: 4,
  84: 5,
  85: 6,
  79: 7,
  80: 8,
  81: 9,
};

const COMP_APP_ENTER_CODES = {
  36: "terminal",
  41: "firefox",
  26: "yazi",
};
