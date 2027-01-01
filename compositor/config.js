// Wrap the whole template in a function scope so hot reloads never collide
// with top-level lexical declarations left in the V8 isolate.
(function () {
"use strict";

// Compositor — Misty Template entry point.
//
//   MISTY_TEMPLATE_DIR=<dir> misty-compositor --template compositor
//
// 見た目は ui/webdesk/ の WebKit サーフェス、挙動と実ウィンドウ配置は
// この config.js と lib/*.js が担当する。

//@misty-import "./lib/constants.js"
//@misty-import "./lib/geometry.js"
//@misty-import "./lib/state.js"
//@misty-import "./lib/windows.js"
//@misty-import "./lib/layout.js"
//@misty-import "./lib/transitions.js"
//@misty-import "./lib/input.js"

Misty.configure({
  cursor: true,
  animations: {
    enabled: true,
    duration: 220,
    easing: "cubic-out",
    fade: true,
    slide: true,
  },
  effects: { enabled: false },
});

Misty.setInputPolicy({
  clickToFocus: true,
  raiseOnClick: true,
  blurOnBackgroundClick: false,
  focusNewWindows: false,
});

Misty.setInputCapture({
  keyboard: true,
  grabKeyboard: false,
});

// Replace Rust's built-in default keybinds with explicit exit keys only;
// all other key handling is done by __misty_on_input via setInputCapture.
Misty.setKeybinds([
  { mods: ["ctrl", "alt"], code: 9, action: "quit" },
  { mods: ["logo"], code: 9, action: "quit" },
]);

Misty.on("window-opened", compOnWindowOpened);
Misty.on("window-updated", compOnWindowUpdated);
Misty.on("window-closed", compOnWindowClosed);
Misty.on("window-focused", compOnWindowFocused);
Misty.on("window-transition-done", compOnWindowTransitionDone);
Misty.on("template-event", compOnTemplateEvent);

compAdoptExistingWindows();
compNewMotion("init", 0, true);
compPublishState();
compLoadInstalledApps();
Misty.relayout();
Misty.blur();
compUpdateBattery();
Misty.setInterval(compUpdateBattery, 5000);

Misty.log("info", "compositor template loaded");

})();
