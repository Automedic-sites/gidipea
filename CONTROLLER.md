# Controller + keyboard play (GAMEPAD-01)

Founder 2026-12-07 01:43 ET: "We want this to be controller compatible too, like a web game."

The Shop Bay can be played with a game controller or the keyboard alone, the same way it is played with touch. Nothing about
touch changed: any tap, click or pen press puts the page back in touch mode (the focus ring hides).

## Files

| File | What it is |
| --- | --- |
| `public/sim-preview/gdp-input.js` | The reusable input layer (`window.GDPInput`): Gamepad API polling, pad family detection + glyphs, spatial focus navigation, focus ring, hold-to-confirm, controls card, Start menu, rumble, toast, keyboard map. Knows nothing about the Shop Bay. |
| `public/sim-preview/gdp-input-shopbay.js` | The Shop Bay bindings: dialogs, B / X / Y, tabs, zoom / pan targets, repair hold, comeback rumble, menu items. |
| `public/sim-preview/gdp-input.css` | Ring, controls card, menu, toast and glyph styles. Colours come from each theme's variables (themes 1-3). |
| `tests/test_gamepad.py` | Browser checks (port 8865), mocked `navigator.getGamepads()`. In `scripts/test-all.sh` and the port guard. |

`sim-preview/index.html` links the CSS last and loads `gdp-input.js` then `gdp-input-shopbay.js` last.

## Supported controllers

Any pad the browser exposes through the standard Gamepad API with the `standard` mapping: Xbox (One / Series / 360),
PlayStation DualShock 4 / DualSense, Switch Pro, most generic USB / Bluetooth pads. The pad is read about 60 times a second
(`requestAnimationFrame`); a pad that connects while the page is open is picked up within 0.4 s (press any button: browsers only
reveal a pad after a button press). Family is detected from the pad id (vendor ids 045e / 054c / 057e and names), and only changes
which glyphs are drawn; the button positions are the same. The glyphs are original simple SVG shapes (letters, the four
PlayStation-style shapes, position dots for generic pads): no console or pad-maker logos.

iPad Safari (iPadOS 13+) supports Bluetooth Xbox / PlayStation / Switch Pro pads. **The automated tests run in Chromium with a
mocked pad, so a real check on iPad Safari with a controller is still needed** (see "Real-device check" below).

## Button map (Shop Bay)

| Action | Controller (Xbox naming) | Keyboard |
| --- | --- | --- |
| Move the focus ring (spatial: nearest control in that direction) | D-pad / left stick (repeats when held) | Arrows, W A S D |
| Select (tap) | A | Enter, Space |
| Repair (hold to confirm, 0.8 s) | hold A on "Do the repair" | hold Enter |
| Back / close; outside dialogs: closes key help, full-screen diagram, the inspection sheet, else jumps to the tool tray | B | Esc |
| Tool tray (focus the tool in hand) | X | T |
| Inspect the car part in focus (inspection sheet); otherwise scan tool + SCAN; on the bay screen: How to play | Y | I |
| Previous / next tab (scan-tool tabs, wiring sheets, fuse boxes, quick-view sheets, level cards, payout level picker, controls card pad family) or tool (in the tray) | LB / RB | Q / E |
| Pick a tool directly | - | 1-5 (existing hotbar keys) |
| Zoom the car (or the wiring diagram when the focus is in it / Wiring view) | LT / RT (analogue: harder = faster) | - / + |
| Pan the car or the diagram (orbit, for a future 3D view) | right stick | Shift + arrows |
| Whole car / fit the diagram | L3 / R3 (click a stick) | R |
| Menu: Resume, Controls, Quick help, Back to Shop Bay (in a job), Controller rumble on / off | Menu (Start) | M |
| Controls card (this map, with glyphs for 4 pad families) | View (Select) | H, ? |

PlayStation-style: A = cross, B = circle, X = square, Y = triangle, LB / RB = L1 / R1, LT / RT = L2 / R2, Start = Options,
Select = Create. Switch-style: the glyph follows the position (the bottom button reads B, the right one A), shoulders L / R / ZL / ZR,
Start = Plus, Select = Minus.

Notes:
- **Dialogs keep the focus inside** while open, open on a sensible first button, and B / Esc presses their Back button:
  badge card (Nice), level up (Keep going), payout (focus on Next customer; no Back), comeback (Back to the car), give up (Keep
  working, the safe answer), tour (focus Next, Back = Skip), fuse boxes (close), quick help (Got it), wiring quick view (close),
  account card, full-screen diagram (exit). Overlays our layer draws (controls card, menu) sit above all of them.
- **Never lost**: when the focused control disappears (a panel closes, a list re-renders, the screen changes) the ring moves to the
  nearest control still on screen, or the screen's main action (Next customer, the next-action bar).
- **Two layers**: the page that scrolls and the bars fixed over it (tool tray, next-action bar, readout window). Up / Down stay in
  their layer while it has something in that direction, so Down walks the page to its end instead of jumping to a bar that floats
  over the bottom of the screen. X (or B) jumps to the tray any time. Left / Right only move within about one row (160 px).
- **Repair flow**: with a controller or keys, choosing a repair category moves the ring to its system chips, choosing a part moves
  it to the action chips, choosing an action moves it to "Do the repair". Touch is unchanged.
- **Text fields** (search boxes) get the ring but not the caret, so arrows keep moving. A / Enter starts typing; Esc leaves the field.
- The meter's rotary dial and the Car | Wiring | Tools switch keep their own arrow keys (dial: all arrows turn it; switch: left /
  right); W A S D or Tab move on from them.
- The car's hotspot dots, the inspection chips, the meter / Circuit Probe connector cavities (`#pb` / `#pp g[data-pt]`) and the
  wiring test points / pins / wires are all focus targets; A on them does exactly what a tap does.
- **Rumble** (optional, light): one short pulse when a comeback card opens, a tick on tab changes. Off when the player turns it off
  in the menu (pref `padRumble` in `GDPPrefs`, so it follows a signed-in player) and always off under reduced motion.
- **Reduced motion**: no ring glide, no bump, no toast slide; rumble off.
- Touch-only hints (`.tp-grip` "Drag here to scroll the page", the car's hover tip `#cs-tip`) are hidden while a pad or keys are in use.

## API (for other modules: Signal Bay, mechanical tests, a 3D view)

```js
var off = GDPInput.on('pan', function (d) { /* d.x, d.y in -1..1, d.phase 'start'|'move'|'end'|'step', d.source 'pad'|'key' */
  myView.orbit(d.x, d.y); return true;          // true = consumed: lower handlers and the built-in default do not run
}, { priority: 5 });                            // higher priority runs first
off();                                          // unsubscribe
```

Actions: `nav {dir}`, `select`, `back`, `tools`, `info`, `prev`, `next`, `zoom {dir: -1|1, value, phase}`, `pan {x, y, phase}`,
`recenter`, `menu`, `help`, `release {of}`, plus `mode {mode: 'touch'|'pad'|'key'}` and `pad {connected, kind, id}`. Every action
is also dispatched as a `gdp-input` CustomEvent on `window`.

| Call | Does |
| --- | --- |
| `GDPInput.focus(el)` / `.focused()` / `.move(dir)` / `.activate(el)` | Move the ring / read it / one spatial step / press a control the way a tap does |
| `GDPInput.scope(selector, {first, back, esc, priority})` | Register a dialog: focus stays inside while it is visible; `first` = first focus; `back` = selector to press or a function for B / Esc (`esc: true` only when the page has no Escape of its own) |
| `GDPInput.hold(selector, {ms, label, what})` | Controls that need a hold (default 0.8 s) with the progress dial |
| `GDPInput.focusable(selector)` | Extra focus targets (SVG parts etc.) |
| `GDPInput.menuItem({id, label, run, when})` | A Start-menu item (`when()` decides if it shows) |
| `GDPInput.describe(action, label)` | Reword a row of the controls card |
| `GDPInput.help(true/false)`, `.menu(true/false)`, `.helpOpen()`, `.menuOpen()` | Open / close the overlays |
| `GDPInput.mode()`, `.pad()`, `.kind()`, `.detect(id)`, `.glyph(name[, kind])`, `.keycap(text)` | State and glyph SVG (`A B X Y LB RB LT RT DPAD LS RS L3 R3 START SELECT`) |
| `GDPInput.rumble(kind)`, `.rumbleOn()`, `.toast(html, ms)` | Light rumble (`'tick'` or a longer pulse), whether it is allowed, a status toast |

The Shop Bay bindings add `window.GDPInputShopBay` (`tabset()`, `viewTarget()`) for tests. If a module defines
`window.GDPMechBay.shake(dx, dy)` (and optionally `.active()`), the right stick goes to it instead of the car (guarded: that module
is not on this branch).

## Tests

`python3 tests/test_gamepad.py` (port 8865; `quick` = fewer widths). With a mocked standard pad whose buttons / axes are set frame
by frame: a pad-only Apprentice job from the bay screen to the payout and the next customer (1280x900 and 768x1024), the same job
keyboard-only (1024x768), focus never lost after any press and never trapped (every target reached with direction presses; dialogs
keep it inside and B gets out), the controls card and menu render inside the viewport with glyphs and no images, ring / zoom /
pan / recenter / tabs / give-up trap / overflow / contrast at 390x844, 768x1024, 1024x768, 1280x900 in themes 1-3, reduced motion,
rumble, pad family detection, 0 console errors.

## Real-device check (still to do by a person)

On an iPad (Safari) with a Bluetooth Xbox or PlayStation controller, open the Shop Bay preview and check: the connect toast appears
after the first button press; D-pad moves the ring; A starts a job; the tour skips with B; a job can be finished with the pad
alone (hold A to repair); LT / RT zoom the car; the controls card (View / Create) shows the right glyphs; rumble (Xbox / DualSense)
pulses on a comeback. Safari exposes `vibrationActuator` only on some iPadOS versions; without it, rumble silently does nothing.
