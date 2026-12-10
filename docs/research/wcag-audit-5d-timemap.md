# WCAG 2.2 Accessibility Audit Report

**Content audited:** `5d-timemap.jsx` — a React + Three.js "5D TimeMap", an interactive 3D map of ~402 UNESCO World Heritage sites with a time-sweep timeline, layer filters, search, and a detail panel.
**Conformance level:** Level AA (includes all Level A criteria)
**Audit date:** 2026-06-08
**Remediated file:** `5d-timemap-a11y.jsx`

---

## Addendum 2026-12-10: timeline span and era selection

Assessed from the code; not measured in a browser and no screen-reader pass.

- **4.1.2 Name, Role, Value / 2.1.1 Keyboard:** the timeline has two sliders. The new start handle is its own `role="slider"` ("Span start year", `aria-valuemin` 3000 BCE, `aria-valuemax` the end year, Home/End/arrows/Page keys) placed before the track in the DOM, so Tab reaches it first; it is a sibling of the track, not inside it, since a slider's children are presentational. The end slider's `aria-valuemin` is now the start year. Era buttons keep `aria-pressed`; a button in an "only" span adds hidden text with the span (", shown: 1000 to 1849"). The group's label says that a second press shows only the era and that Shift, Command or Control adds or takes out an era; the help dialog says the same. Shift/Cmd/Ctrl with Enter or Space works.
- **4.1.3 Status Messages:** the `aria-live` count and the map's label say "begun between 1000 and 1499" when the span has a start.
- **2.5.8 Target Size:** the start handle is a 24 x 24 px target (a 6 x 20 px bar drawn inside it).
- **1.4.1 Use of Color / 1.4.3 Contrast:** an era in an "only" span is filled with `--ink` and its text is `--paper` and bold, the token pair used for body text, so contrast holds in both themes; it differs from the first press (`--hi`) by fill and weight, not hue only.
- **2.5.7 Dragging Movements:** the start handle can be dragged; single-pointer alternatives are the era buttons and, once the span has a start, a click on the track (moves the nearer handle). While the span starts at the beginning, a click on the track moves only the end, so an arbitrary start year needs a drag, the keys or an era button first. Open, together with the map's own 2.5.7 item.
- **2.5.2 Pointer Cancellation:** the start handle grabs on pointer-down, like the track. Already open in TODO.
- **Journey bar:** the new `×` that ends the journey is icon-only with `aria-label="End journey"` (4.1.2) and is at least 36 px wide and as high as the other buttons (2.5.8). "← Previous" now shows its name; the arrow is hidden from assistive technology, so the name is "Previous" and matches the visible text (2.5.3; before, an arrow-only button named "Previous stop"). The removed stop dots were `aria-hidden` and carried no information for assistive technology. Not checked: whether the four buttons fit on one line in the 320 px panel (1.4.10).

## Addendum 2026-12-10: dark default and fainter markers

- **Theme:** dark is now the default; light is the toggle. No color changed, so the 2026-11-24 contrast measurements of both themes still apply.
- **1.4.11 Non-text Contrast:** markers outside the timeline selection are drawn at 10% opacity (5% during a journey; before, 32% and 16%). They can still be clicked. At 10% a marker reaches no more than about 1.4:1 against the land (computed from the colors, not measured), far under 3:1. Hovering raises it to 50%, which helps neither keyboard nor touch users. Open, see [TODO](../TODO.md).
- **1.4.1 Use of Color:** unchanged; these markers are still smaller as well as fainter.

## Addendum 2026-11-24 (later the same day): flat map and rebuilt page

The page was rebuilt after the re-check below: flat map, class-based styles, new details panel. The same measurements were run again on the rebuilt page (light and dark; welcome card, journey stop, timeline and country list open).

- **Contrast, field borders, accessible names, landmarks:** no failures. Layer names are now written in the text color with a colored swatch beside them, so the earlier tint-on-tint failures cannot recur.
- **Target size:** the external links in the details panel were 17 px high; now 24 px. Nothing else under 24 px.
- **2.2.2 Pause, Stop, Hide:** the photo gallery now advances by itself every 4.6 s. It has a pause button, and does not advance under `prefers-reduced-motion`.
- **2.5.2 Pointer Cancellation:** a marker is still selected on release; a drag that starts on a marker moves the map.
- **2.5.7 Dragging Movements:** still **not met**. Moving the map needs a drag or the arrow keys; zoom needs the wheel or the plus and minus keys. Rotation no longer exists.
- **1.4.1 Use of Color:** a place that has not begun at the chosen year is smaller as well as faded; an unstandardized period is a ring; sources differ by shape.
- **Not re-tested on the rebuilt page:** reflow at 320 px beyond a visual check, and everything listed as not done below (screen reader, physical keyboard).

The table below describes the page as it was before the rebuild; the fixes it lists were carried over.

## Addendum 2026-11-24: redesigned interface and guided journeys

Re-check of the page after the redesign (Immersive ECHO fonts and colors, three-band header, folding side menu, country dropdown, folded timeline) and the new parts (welcome card, journey strip, stop list, photo gallery, "Did you know?" notes, tutorial).

**Method.** Measured in Chrome on the local Docker stack with a script run in the page: contrast of every visible text node against its computed background, size of every button, link, field and option, accessible name of every control, heading and landmark structure. Run in five states: welcome card, tutorial, journey with details, timeline and country list open, each in the light and dark theme where it differs. Keyboard behavior was checked by driving the controls. **Not done:** a screen-reader pass (NVDA, VoiceOver), an axe run, and a check that Tab really cycles inside the dialogs with a physical keyboard (the handler is in place; a scripted Tab key cannot move focus).

| Criterion | Status | What was found and done |
|-----------|--------|-------------------------|
| 1.3.1 Info and Relationships (A) | Pass | The page had a header but no other landmark. The side menu is now `nav` ("Search and filters") and the map with the timeline is `main`; the details panel stays a labeled region. Side-menu sections are headings with a button that states `aria-expanded` |
| 1.4.3 Contrast (Minimum) (AA) | Pass after fixes | Two failures in the light theme: the commerce (4.42:1) and technology (4.14:1) labels on their tinted filter rows; layer text is now darkened further (`darkenForLight` 0.45). One in the dark theme: link-button text `#9C998E` on the button surface (4.41:1); `faint` and `muted2` are now `#A9A69A`. After the fixes no visible text is below 4.5:1 in any state |
| 1.4.10 Reflow (AA) | Partial, as before | At 320 px wide there is no horizontal scrolling. The header overlapped itself; it now wraps into two rows below 560 px. The side menu still opens over the map on narrow screens |
| 1.4.11 Non-text Contrast (AA) | Pass after fix | Field borders in the light theme were 2.6:1 against white; now 3.2:1 (`inputBorder` 0.52). The journey path and badges use the accent color |
| 2.1.1 Keyboard (A) | Pass | Country dropdown: Enter, Space or Arrow Down opens; arrows, Home, End and a typed letter move; Enter chooses; Escape closes and returns focus to the button. Journey: every stop is a button in the side menu; Previous, Play and Next are buttons. Gallery: previous and next buttons |
| 2.1.2 No Keyboard Trap (A) | Pass | The welcome card, the tutorial and the help dialog keep Tab inside while open (`focusTrap.ts`) and all close with Escape |
| 2.2.2 Pause, Stop, Hide (A) | Pass | A journey advances by itself only after the visitor presses Play, and Play becomes Pause. The photo gallery does not advance by itself. The photo fade and the tutorial movement are switched off under `prefers-reduced-motion` |
| 2.4.2 Page Titled (A) | Pass after fix | The title was "echo-timemap"; now "5D TimeMap | Immersive ECHO" |
| 2.4.3 Focus Order (A) | Pass after fixes | Closing the welcome card returns focus to "Ask for a journey". Starting a journey moves focus to the details panel (or to the tutorial on the first journey, then to the details panel) |
| 2.4.7 Focus Visible (AA) | Pass | The accent outline applies to all new controls; side-menu fields show an accent border with a highlight ring |
| 2.5.7 Dragging Movements (AA) | **Not met**, unchanged | Pan and rotate on the map still need a drag or the keyboard. The timeline is a drag target with keys and era buttons as alternatives |
| 2.5.8 Target Size (Minimum) (AA) | Pass after fixes | Three text buttons were under 24 px high ("End journey", "or explore the map freely", the place names in "Did you know?"); all are now at least 24 px. The "Wikimedia Commons" link in the photo credit is inline text, which the criterion exempts. Map markers are still smaller than 24 px; the sites table is the equivalent control |
| 4.1.2 Name, Role, Value (A) | Pass | Every control has a name. The theme button names its action and is no longer a toggle with a changing name. Country list: `listbox` and `option` with `aria-selected` and `aria-activedescendant`. Stop list: `aria-current="step"` |
| 4.1.3 Status Messages (AA) | Pass | Search progress and "not enough places" in the welcome card use `role="status"`; the current stop is announced through `aria-live` |

Photos carry the record name and position as alternative text ("Naumburg Cathedral, photo 1 of 4"), with author and license as visible text (1.1.1).

## Addendum 2026-11-18: pointer and keyboard controls in the v2 component

This audit covers the earlier `5d-timemap-a11y.jsx`. The delivered component, `frontend/src/features/timemap/TimeMap.jsx`, changed its map controls on 2026-11-18 (full description: [timemap-frontend-deployment.md](./timemap-frontend-deployment.md#camera-and-pointer-controls)). The rows below replace the statements in this document for those criteria. This is an assessment of the controls, not a re-audit of v2; the rest of v2 is still unaudited (see TODO).

**Controls now:** left-drag pans, right-drag (or Alt/Ctrl-drag) rotates, wheel zooms; keys: arrows pan, Shift+Left/Right rotates, +/- zoom. Wherever this document says "arrow keys orbit, Shift+arrows pan", read the new mapping.

| Criterion | Status | Why |
|-----------|--------|-----|
| 2.1.1 Keyboard (A) | Pass | Every camera action has a key (pan, rotate, zoom); marker selection is reachable through the sites list. Checked in Chrome |
| 2.1.2 No Keyboard Trap (A) | Pass | Tab leaves the canvas (checked in Chrome) |
| 2.5.2 Pointer Cancellation (A) | Pass for the map, open for the timeline | Selecting a marker now completes on release, and moving the pointer past the 4 px slop turns the press into a drag instead of a selection. The earlier text said selection was not on the down-event, but the v2 code selected on pointer-down before this change. Open: the timeline slider still sets the year on pointer-down, and pressing on the canvas stops a running fly-to animation |
| 2.5.7 Dragging Movements (AA) | **Not met** | Panning and rotating work by dragging, and the only alternatives are keys. The W3C understanding document says a keyboard alternative does not satisfy this criterion; it needs a single-pointer alternative such as on-screen pan, rotate and zoom buttons, and its own example is a map with arrow buttons. The earlier PASS rested on the keyboard equivalents and is superseded. The timeline is unaffected: a single click on its track sets the year |
| 2.5.1 Pointer Gestures (A) | Not triggered today | The map uses no multipoint or path-based gesture (a second finger is ignored). It applies as soon as pinch-zoom or two-finger rotate is added, and then needs on-screen buttons too |
| 2.5.8 Target Size (Minimum) (AA) | Unchanged | Markers in the scene are smaller than 24 px; the sites list is the equivalent control |

Usability gaps that are not WCAG failures: touch users cannot rotate or zoom, and there is no "reset view" control.

## Summary

| Verdict | Count |
|---------|-------|
| ✅ PASS (after remediation) | 27 |
| ❌ FAIL (remaining) | 0 |
| ⚠️ PARTIAL (remaining) | 3 |
| — N/A | 20 |
| **Total applicable** | 30 |

**Overall conformance:** The original component **did not conform** to WCAG 2.2 Level AA. After the changes applied to `5d-timemap-a11y.jsx`, it **substantially conforms**, with three residual PARTIAL items tied to the inherent limits of a WebGL canvas (these are mitigated by the new text-equivalent data table rather than fully resolved inside the 3D scene).

The most critical original problems were that the entire experience was pointer-only (no keyboard path to orbit, scrub time, or select a site), form fields had no programmatic labels, custom controls exposed no name/role/state to assistive technology, and large bands of secondary text fell below the 4.5:1 contrast minimum.

---

## What changed, at a glance

- A visually-hidden, screen-reader-and-keyboard-reachable **data table** now mirrors every filtered site (name, country, layer, period, active span) and every institution. Each row name is a button that opens the detail panel. This is the text alternative to the 3D scene and the keyboard route to "select a pin". It reveals itself visibly on keyboard focus.
- The **3D canvas** is now a focusable `role="application"` with an `aria-label` describing the controls; **arrow keys orbit, Shift+arrows pan, +/- zoom**.
- The **timeline** is now a real `role="slider"` (Arrow/Page/Home/End keys), no longer drag-only.
- Every control (search, country, layer toggles, All/None, institutions toggle, play/pause, spotlight, era jumps, close) now has a programmatic **name, role and pressed/expanded state**.
- A polite **aria-live region** announces the active-site count as the sweep year changes.
- **Focus is visible** everywhere (the global `outline:none` was removed and a `:focus-visible` ring added).
- **Contrast** of muted greys raised to ≥4.5:1; toggle state no longer relies on colour alone (filled vs. hollow markers, bold active era, `aria-pressed`).
- Interactive **targets** padded to ≥24px.

---

## Principle 1: Perceivable

### 1.1.1 Non-text Content (A) — ✅ PASS *(was ❌ FAIL)*
**What it requires:** All non-text content has an equivalent text alternative.
**Original finding:** The whole 3D WebGL scene conveyed all data visually with no text equivalent. Icon-only controls (play `▶`, pause `❚❚`, close `×`) and emoji layer glyphs had no accessible names.
**Fix applied:** Added the hidden `<table>` text alternative for sites and institutions; gave the canvas an `aria-label`; added `aria-label` to play/pause and close; wrapped purely decorative glyphs/emoji in `aria-hidden="true"` so their names come from the button label, not the glyph.

### 1.3.1 Info and Relationships (A) — ✅ PASS *(was ❌ FAIL)*
**Original finding:** "Search" and "Country" were styled `<div>`s, not associated with their `<input>`/`<select>`. The layer filter was an unlabelled cluster of buttons.
**Fix applied:** Real `<label htmlFor>` tied to `id`s on the search and country controls; the layer group is now `role="group"` with `aria-labelledby` pointing at its heading; the data alternative uses proper `<table>` semantics with `<th scope>`.

### 1.3.2 Meaningful Sequence (A) — ✅ PASS
DOM order (header → filters → map/alternative → timeline → details) is logical and matches the visual reading order.

### 1.3.4 Orientation (AA) — ✅ PASS
No orientation lock. (Layout is dense on small screens — see 1.4.10.)

### 1.3.5 Identify Input Purpose (AA) — — N/A
No fields collecting personal user data (search/country filter only).

### 1.4.1 Use of Color (A) — ✅ PASS *(was ❌ FAIL)*
**Original finding:** Layer on/off and active-era state were signalled by colour alone (a coloured vs. grey dot; orange vs. grey text).
**Fix applied:** Layer/institution markers are now **filled when on, hollow-outlined when off**; the active era is also **bold**; all toggles expose `aria-pressed`. State no longer depends on hue.

### 1.4.3 Contrast (Minimum) (AA) — ✅ PASS *(was ❌ FAIL)*
**Original finding:** `#5a6478` on `#070a12` ≈ **3.3:1**; `#454f63`, `#3f4860`, `#6a7488` were lower still — used for sub-labels, axis ticks, the "older is taller" note, era labels and the controls hint, all below the 4.5:1 minimum for normal text.
**Fix applied:** These tokens were raised to `#9aa3b4` (~7:1) and `#8a93a5` (~6:1). Body text (`#e8ecf2`, `#c2cad8`) and `#7a8498` (~5.2:1) already passed.
*Note: contrast is computed mechanically from the colour values; verify final rendering once in the host page.*

### 1.4.4 Resize Text (AA) — ⚠️ PARTIAL
Text uses px sizing; it will scale with browser/page zoom but not with text-only zoom. The layout is flex-based and tolerates zoom reasonably. Recommendation: move font sizes to `rem` if you need guaranteed 200% text-only resize.

### 1.4.5 Images of Text (AA) — ✅ PASS
Site/era/axis labels are live text. The only rasterised text is the inset-tile labels drawn into the WebGL scene (overseas-territory names), which are now also present as live text in the data table.

### 1.4.10 Reflow (AA) — ⚠️ PARTIAL
The three fixed side panels (222px filters, 312px details) plus the canvas can require two-dimensional scrolling at 320 CSS px width. Recommendation: collapse the side panels into stacked/drawer layouts under a narrow breakpoint. (Not blocking on desktop; flagged for mobile.)

### 1.4.11 Non-text Contrast (AA) — ✅ PASS *(was ⚠️ PARTIAL)*
**Original finding:** Input/select borders at `rgba(255,255,255,0.09)` were under 3:1 against the background.
**Fix applied:** Raised the form-control border to `rgba(255,255,255,0.32)`; focus ring is `#6ec6ff` (well above 3:1). Toggle buttons also carry text + marker, not boundary alone.

### 1.4.12 Text Spacing (AA) — ✅ PASS
No content is clipped by a fixed line-height/height that would break under user text-spacing overrides; text containers grow with content.

### 1.4.13 Content on Hover or Focus (AA) — ✅ PASS *(was ⚠️ PARTIAL)*
**Original finding:** The map hover tooltip was pointer-triggered, not dismissible/persistent, and could overlap content.
**Fix applied:** The tooltip is a non-essential visual duplicate, now `aria-hidden` and repositioned to the opposite corner from the (focus-revealed) data table; the same information is available, persistently, in the detail panel and table.

---

## Principle 2: Operable

### 2.1.1 Keyboard (A) — ✅ PASS *(was ❌ FAIL)*
**Original finding:** Orbiting, panning, zooming, scrubbing the timeline, and selecting a pin were all pointer-only.
**Fix applied:** Canvas is focusable with arrow/Shift-arrow/+/- key handling; the timeline is a keyboard slider; pins are selectable from the keyboard-reachable data table. All other controls are native buttons/inputs.

### 2.1.2 No Keyboard Trap (A) — ✅ PASS
All new interactive elements are standard focusable elements; focus can always move away with Tab/Shift+Tab.

### 2.1.4 Character Key Shortcuts (A) — ✅ PASS
The `+`/`-` zoom keys only act while the canvas itself holds focus, so they do not hijack typing elsewhere.

### 2.2.1 Timing Adjustable (A) — ✅ PASS
No imposed time limits.

### 2.2.2 Pause, Stop, Hide (A) — ✅ PASS
The time sweep is **opt-in** (starts paused) and has an accessible Play/Pause control with `aria-pressed`.

### 2.3.1 Three Flashes (A) — ✅ PASS
Animations are smooth eases/rotations; nothing flashes more than three times per second.

### 2.4.1 Bypass Blocks (A) — — N/A
Single-view component, not a multi-page site with repeated blocks.

### 2.4.2 Page Titled (A) — — N/A
Component-level; the host page is responsible for `<title>`.

### 2.4.3 Focus Order (A) — ✅ PASS
Tab order follows the logical DOM sequence; the data table sits with the map it describes.

### 2.4.4 Link Purpose (In Context) (A) — ✅ PASS
The external links ("UNESCO listing", "Official site", "Visit website") sit inside a region labelled with the selected site's name, so their purpose is clear in context.

### 2.4.6 Headings and Labels (AA) — ✅ PASS
`<h1>` title, `<h2>` for the detail panel and the sites table caption/heading; all controls now have descriptive labels.

### 2.4.7 Focus Visible (AA) — ✅ PASS *(was ❌ FAIL)*
**Original finding:** `outline:"none"` on inputs/select and no focus styling on custom buttons.
**Fix applied:** Removed `outline:none`; added a global `:focus-visible` ring (2px `#6ec6ff`, 2px offset).

### 2.4.11 Focus Appearance (AA) 🆕 — ✅ PASS *(was ❌ FAIL)*
The focus indicator fully encloses each control, is ≥2px thick, and `#6ec6ff` against the dark background far exceeds the 3:1 change-of-state contrast.

### 2.5.1 Pointer Gestures (A) — ✅ PASS
No multipoint/path gestures are required; all camera moves have single-key/single-pointer equivalents.

### 2.5.2 Pointer Cancellation (A) — ✅ PASS
Selection fires on a discrete click/keypress, not on down-event in a way that can't be aborted by moving off.

### 2.5.3 Label in Name (A) — ✅ PASS
Visible button text matches each accessible name; icon-only buttons use matching `aria-label`s.

### 2.5.4 Motion Actuation (A) — — N/A
No device-motion actuation.

### 2.5.7 Dragging Movements (AA) 🆕 — ✅ PASS *(was ❌ FAIL)*
**Original finding:** Orbit, pan, and timeline scrub all required dragging.
**Fix applied:** Keyboard equivalents for camera (arrows/Shift-arrows/±) and timeline (slider keys); the timeline can also be set with a single click anywhere on its track.

### 2.5.8 Target Size (Minimum) (AA) 🆕 — ✅ PASS *(was ❌ FAIL)*
**Original finding:** All/None buttons (4px padding), era pills, layer rows, and the close `×` were under 24×24px.
**Fix applied:** Layer rows `minHeight:26`, All/None `minHeight:28`, era pills `minHeight:26`, institutions toggle `minHeight:30`, close button `minWidth/Height:28`. The timeline target is 46px tall.

---

## Principle 3: Understandable

### 3.1.1 Language of Page (A) — ✅ PASS *(host-dependent)*
Added `lang="en"` on the component root as a safeguard; the host `<html lang>` remains authoritative.

### 3.1.2 Language of Parts (AA) — ✅ PASS
Content is English; site names in other languages are proper nouns (exempt).

### 3.2.1 On Focus (A) — ✅ PASS
Focusing a control never triggers an automatic context change.

### 3.2.2 On Input (A) — ✅ PASS
Changing search/country/filters updates the same view predictably; no navigation or new window on input.

### 3.2.3 / 3.2.4 Consistent Navigation / Identification (AA) — — N/A
Single view; no repeated cross-page navigation.

### 3.2.6 Consistent Help (A) 🆕 — — N/A
No help mechanism present.

### 3.3.1 Error Identification (A) — — N/A
No form submission or validatable input (free-text filter only).

### 3.3.2 Labels or Instructions (A) — ✅ PASS *(was ❌ FAIL)*
Search and country now have explicit labels; the canvas `aria-label` and slider labels state how to operate them.

### 3.3.3 / 3.3.4 Error Suggestion / Prevention (AA) — — N/A
No errors, commitments, or data submission.

### 3.3.7 Redundant Entry (A) 🆕 — — N/A
No multi-step entry.

### 3.3.8 Accessible Authentication (AA) 🆕 — — N/A
No authentication.

---

## Principle 4: Robust

### 4.1.2 Name, Role, Value (A) — ✅ PASS *(was ❌ FAIL)*
**Original finding:** Custom toggle buttons exposed no pressed state; the seek bar and canvas had no role/value; inputs had no names.
**Fix applied:** `aria-pressed` on layer, institutions, play, spotlight and era toggles; `role="slider"` with `aria-valuemin/max/now/text` on the timeline; `role="application"` + label on the canvas; labels on inputs.

### 4.1.3 Status Messages (AA) — ✅ PASS *(was ❌ FAIL)*
**Original finding:** The active-site count and sweep year updated silently.
**Fix applied:** A visually-hidden `aria-live="polite"` region announces "N of M shown sites active in {year}" as it changes.

---

## 🛠️ Prioritised Remediation Plan

### Critical (Level A) — done
1. Keyboard operability of the map, timeline and pin selection — resolved via canvas keys, slider role, and the keyboard-reachable data table.
2. Programmatic labels and name/role/value for all controls — resolved.
3. Text alternative for the 3D scene — resolved via the hidden data table.

### Important (Level AA) — done
4. Contrast ≥4.5:1, visible focus, focus appearance, target size, dragging alternatives, status messages — resolved.

### Recommended (residual PARTIAL)
5. **Reflow / small-screen (1.4.10):** collapse the 222px and 312px panels into drawers under a narrow breakpoint so nothing needs 2-axis scrolling at 320px.
6. **Text-only resize (1.4.4):** migrate px font sizes to `rem` for guaranteed 200% text scaling.
7. **Deeper canvas semantics:** the data table is the equivalent; if you later want focusable in-scene pins, expose each pin via an offscreen focus proxy that drives the camera. Optional, beyond AA.

---

## Verification notes

- The remediated file was parsed and bundled with esbuild (JSX loader, React/Three external) with **no syntax errors**.
- Contrast figures are **computed from colour values**, not measured on-screen; confirm once mounted in the host page and theme.
- Screen-reader behaviour (NVDA/VoiceOver) and full keyboard walkthroughs are **manual checks** worth running before release; the structure now supports them.
