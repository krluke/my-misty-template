// Shared constants for the Compositor template.

const COMP_DESIGN_WIDTH = 1920;
const COMP_DESIGN_HEIGHT = 1080;
const COMP_MAX_WORKSPACES = 9;
const COMP_MAX_APPS = 2;
const COMP_EASING = "cubic-bezier(0.22, 0.8, 0.26, 1)";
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
    launch: () => Misty.spawn("foot"),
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
    launch: () => Misty.spawn("foot --app-id=yazi yazi"),
  },
  {
    id: "others",
    title: "Others",
    key: "d",
    match: /fuzzel|wofi|rofi|launcher/i,
    // Launcher picker: opens an external app picker; the selected app's
    // window is then adopted into the active workspace as a normal app.
    picker: true,
    launch: () => {
      const launcher =
        typeof Misty.env === "function" && Misty.env("MISTY_LAUNCHER");
      return Misty.spawn(launcher || "fuzzel");
    },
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
  40: "others",
};
