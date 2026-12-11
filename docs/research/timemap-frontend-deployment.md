# TimeMap Frontend -- Deployment

> **Superseded in part (2026-11-24).** The prototype component `TimeMap.jsx` and `cameraRig.js` described below were replaced by a flat map (`flatMap.js`) and a set of components around it (`TimeMap.tsx`, `timemap.css`); see the README, "Architecture Notes". Data loading, fonts, nginx and the server steps below still apply. The frontend image is built on Node 22 since the same day (Vitest 5 needs it; see `vitest-analysis.md`).

**Status:** Deployed 2026-11-09. Live at https://5dtimemap.echoimmersive.eu on medusa. Security headers and the WCAG 2.2 AA re-audit are still open (see TODO).

## How the map is integrated

- `frontend/src/features/timemap/TimeMap.jsx` is the data team's `5d-timemap-v2.jsx` with five changes:
  1. The Google Fonts `<link href="https://fonts.googleapis.com/css2?...">` line is removed.
  2. The inline constants `SITES`, `INSTS`, `ECHO_ORGS`, `EU_MAP`, `INSETS`, the `SOURCES` registry, `SRC_FALLBACK` and the derived `RECORDS`, `SITE_RECORDS`, `POINT_RECORDS` are removed and imported from `./data`.
  3. The header count reads `SITE_RECORDS.length` (402, the UNESCO records) where it read `SITES.length`.
  4. Selecting a record flies the camera to `sceneXZ(sel)` for every source. The prototype used raw coordinates for point sources, which sent overseas museums (Güímar, Tenerife) to an empty stretch of ocean instead of their inset tile.
  5. The camera controls were redone on 2026-11-18: left-drag pans, right-drag rotates, elevation is locked at 45°, the view opens north-up. The prototype had left-drag orbit with free elevation and Shift-drag pan. See [Camera and pointer controls](#camera-and-pointer-controls).
- `frontend/src/features/timemap/cameraRig.js` holds the camera math (orbit state to camera pose, grab-the-ground pan, keyboard steps) so it can be checked without the component.
- `frontend/src/features/timemap/data.ts` fetches `/api/v1/sources`, `/api/v1/records` and `/api/v1/basemap`, rebuilds the registry (including fallback colors for point sources without a color) and exposes the data as live `let` exports.
- `frontend/src/features/timemap/TimeMapPage.tsx` starts the data fetch and the lazy import of `TimeMap.jsx` together, calls `setTimemapData()`, then renders `<TimeMap />`. While loading it shows "Loading map data…" in a `role="status"` region; on failure it shows the error in a `role="alert"` region with a "Try again" button. Both screens follow the stored theme (`tm-theme`) or the OS preference.
- `frontend/src/features/timemap/TimeMap.d.ts` declares the default export so strict TypeScript (`make check`) accepts the JSX import.
- `frontend/src/App.tsx` renders `<TimeMapPage />` at `/`.
- `frontend/src/main.tsx` imports `@fontsource/montserrat` weights 500, 600, 700 and `@fontsource/roboto` weights 400, 500, 700 (until 2026-11-24: DM Sans and Playfair Display). Vite bundles the font files into `dist/assets/`.
- `frontend/index.html` sets `html,body,#root{height:100%;margin:0}` and `body{background:#070a12}`, as in the prototype page.
- Packages: `three@^0.184.0` (r184, same revision as the prototype bundle), `@fontsource/montserrat@^5.3.0`, `@fontsource/roboto@^5.3.0`.

## Verification (2026-11-05, sandbox)

| Check | Result |
|-------|--------|
| `npx tsc --noEmit` (`make check`) | Pass |
| `npm run build` | Pass; `index-*.js` 185.82 kB (61.59 kB gzip), `TimeMap-*.js` 585.67 kB (153.14 kB gzip) loaded on demand |
| `make test` (backend pytest) | 8 passed |
| Full Docker stack on ports 3300/8300, fresh `pgdata` | Backend migrated and seeded on first start; page requests `/api/v1/sources`, `/api/v1/records`, `/api/v1/basemap` through nginx |
| Chromium render through nginx | Canvas present, 403 table rows (402 sites + header), header "402 sites · 107 institutions", zero console errors, zero third-party requests |
| Screenshot diff vs prototype HTML at 1440x900 | Map view: 105 of 1,296,000 pixels differ by more than 40/255 (anti-aliasing) |
| Detail panel (Hallstatt-Dachstein) vs prototype | Panel region: 28 pixels differ; header and filters: 11; 3D scene differs while the camera flies to the selection |
| Backend stopped | Page shows "The map data could not be loaded. Bad Gateway" with a "Try again" button |

The Docker images were built in a sandbox whose outbound proxy required its CA certificate inside the build; that was added to a throwaway copy only. The project Dockerfiles are the scaffold originals.

## Camera and pointer controls

Added 2026-11-18. Code: `TimeMap.jsx` (state `orbit`, handlers `pd`, `pm`, `pu`, `pc`, `pl`, `ctxMenu`, `wheel`, `onCanvasKey`) and `cameraRig.js` (math).

### Camera model

The camera state is `orbit = { theta, phi, dist, tx, tz }`. The camera always looks at `(TGT_X + tx, 4.5, TGT_Z + tz)` from `dist` away.

| Field | Meaning | Value |
|-------|---------|-------|
| `theta` | Rotation in radians. 0 puts the camera due south of the target, so north is up the screen and east is right | Starts at 0 (was -0.7 in the prototype) |
| `phi` | Elevation above the horizon | Fixed at `TILT` = 45° (the prototype started at 35.5° and let the user change it, 6.9° to 83.1°). No input changes it |
| `dist` | Distance from the look-at point | Starts at 74; limited to 22 to 150 |
| `tx`, `tz` | Look-at offset from the base target, in scene units | Starts at 0; unbounded |

At 45° elevation and 38° vertical field of view, every pixel of the canvas sees the map surface, so the cursor ray always meets the ground.

### Inputs

| Input | Effect |
|-------|--------|
| Left-drag (mouse, pen or one finger) | Pans. The map surface point under the cursor when the drag began stays under the cursor ("grab the ground", plane at `y = SURF`). Markers above the surface drift relative to the cursor, as in any perspective view |
| Right-drag; Alt+left-drag; Ctrl+left-drag | Rotates around the look-at point, 0.005 rad per horizontal pixel. Vertical movement is ignored. Alt and Ctrl are there for trackpads without a right button |
| Click on a marker | Selects it when the button is released. Clicking the selected marker again deselects it. A press that moves less than 4 px (10 px for touch) is a click; more than that is a drag |
| Click on empty ground | Nothing. It does not deselect; use the × button |
| Drag that starts on a marker | Pans. It does not select |
| Right-click on a marker | Nothing |
| Wheel over the canvas | Zooms: 0.06 distance per wheel delta unit |
| Keys, canvas focused | Arrows pan along the screen axes (3% of the distance per press). Shift+Left/Right rotates 0.12 rad. Shift+Up/Down do nothing. + / = and - / _ zoom by 4 |
| Touch | One finger pans or taps. A second finger is ignored. There is no pinch and no rotate |

Selecting a record still flies the look-at point to it (`flyRef`, unchanged). Starting a drag or pressing a canvas key cancels the fly.

### Rules the handlers follow

- Only events that start on the canvas (or its wrapper) drive the camera. The sites list and the help dialog sit inside the same element and keep their own clicks, drags and scrolling.
- A drag uses pointer capture, so it keeps working when the cursor leaves the canvas. It ends on release, on `pointercancel` and on `lostpointercapture`. Only the pointer that started the drag counts.
- Pan is computed against a frozen copy of the camera taken when the drag starts (`snapshotCamera`), so several pointer events between frames cannot add up.
- `contextmenu` is suppressed on the canvas only. While a pointer is captured the browser sends `contextmenu` to the wrapper, which is why the wrapper counts as the canvas.
- The wheel listener is a native non-passive listener. React registers `onWheel` as passive, where `preventDefault()` is ignored and logs "Unable to preventDefault inside passive event listener" to the console. One effect of the fix: over the canvas, Ctrl+wheel and trackpad pinch now zoom the map and no longer zoom the browser page.

### Verification (2026-11-18)

| Check | Result |
|-------|--------|
| Camera math (Node, `three`, 2,000 random views at 45°) | After a pan the grabbed ground point sits within 1e-13 (normalized screen units) of the cursor; same cursor position gives the same offset; the horizon is never in view at any zoom; `placeCamera` equals the old inline formula; arrow steps move the view the right way at four rotations; at theta 0 north is straight up and east is right; elevation measures 45.00° |
| `npx tsc --noEmit`, `npm run build` | Pass; `TimeMap-*.js` 586.86 kB (152.70 kB gzip) |
| Browser, 49 checks (headless Google Chrome on macOS, software WebGL, built site, API served from the seed files) | 49 passed: pan, rotate, Alt/Ctrl rotate, click and select on release, drag from a marker, 2 px wobble, right-click, context menu suppressed, capture outside the canvas, no stuck drag, help dialog and sites list still clickable, wheel, keyboard, Tab leaves the canvas, touch tap and drag, second finger ignored, hover tooltip, zero console errors, zero third-party requests |
| Screenshots at 1440x900 | North up at 45°; right-drag rotates the whole scene |

Not covered: Safari and Firefox, a real GPU, real trackpad and touch hardware (touch was emulated through the Chrome DevTools protocol), screen readers, and the production server. The Docker stack was not used for this run (Docker Desktop was not running); the page was served from `dist/` with an API mock built from `backend/app/seed_data/`. The test scripts are not in the repository (see TODO: no frontend tests).

### Known limits

See TODO for each item.

- No on-screen buttons for pan, rotate or zoom. WCAG 2.5.7 (dragging) needs a single-pointer alternative, and keyboard keys do not count. 2.5.1 (pointer gestures) will need the same if pinch-zoom is added.
- Touch users cannot rotate or zoom (no right button, no pinch, no buttons).
- The wheel ignores `deltaMode` and the trackpad pinch scale.
- Rotation pivots on the screen center. After panning away from the selected marker it no longer pivots on that marker.
- The look-at height is fixed at 4.5 while markers stand between 1.0 and 16.2.
- There is no "reset view" control.
- The timeline slider still sets the year on pointer-down (WCAG 2.5.2); since 2026-12-10 the start handle grabs on pointer-down too.

## Timeline span and map view (2026-12-10)

Code: `TimeBar.tsx`, `TimeMap.tsx`, `MapStage.tsx`, `flatMap.js`, `timemap.css`; the journey bar in `DetailsPanel.tsx`. Builds, type-checks and passes the unit tests; not yet tried in a browser.

### Timeline span

The timeline shows a span: `from` (start) and `year` (end, the sweep year), both state in `TimeMap.tsx`. The map and the "N of M sites begun" count take the sites that began inside the span (`flatMap.setFrom`, `setYear`). With `from` at `YEAR_MIN` there is no lower limit, because 30 records start before 3000 BCE.

| Input | Effect |
|-------|--------|
| Start handle (bar at the left of the track) | Drag, or keys when focused (arrows ±10 years, Page Up/Down ±100, Home = the beginning, End = the end handle). It cannot pass the end handle |
| End handle (the track, `role="slider"`) | As before. It cannot pass the start handle |
| Click on the track | Moves the end handle while the span starts at the beginning; otherwise the nearer handle |
| Era button, plain press | 1st: the beginning to the era's end. 2nd: only the era, its start to its end (button filled `--ink`). 3rd: back to the 1st. "Now" shows everything |
| Era button with Shift, Cmd or Ctrl | Nothing chosen: only that era. After a 1st press on another era: both eras and those between. With a span of eras: adds the era (and those between), or takes it out if it is in the span: an end era shrinks the span, a middle era cuts it there keeping the eras before, the last one left returns to the whole timeline |
| Play; a journey moving the timeline | The span starts at the beginning again |

Details:
- An era ends the year before the next one starts (Medieval is 1000 to 1499), so a site is in one era only.
- `picked` in `TimeBar.tsx` holds the first and last era of a span of eras. It counts only while the handles sit on those eras' bounds, so dragging a handle away ends it. It also tells "only Antiquity" from "the beginning to the end of Antiquity", which are the same years.
- With Enter or Space, the modifier is taken from the key event (`keyAdds`), since a click made from the keyboard (`detail === 0`) may not carry it. On a Mac, Ctrl with a click opens the context menu instead of clicking, so `onContextMenu` with Ctrl counts as a press with a modifier.
- The histogram bars outside the span are faded (`.bars i.out`); the readout shows "1000 – 1499" and "Span" instead of one year and "Sweep year".

### Map view

- Closing the details panel or ending a journey keeps the view. `MapStage.tsx` no longer calls `flyHome()`; it stays in `flatMap.js` for a future reset-view control.
- The ResizeObserver in `flatMap.js` keeps what is on screen when the map element changes size: the view moves by as much as the element's middle moved, horizontally once the visitor has moved the map, vertically always. A change of height (the timeline) scales the visible map height with it, so the zoom stays; the closest zoom (`limit.min`) scales too, and `limit.max` never drops below the current zoom. Only a change of width re-fits the opening view, and only before the visitor has moved the map.
- The details panel slides in by animating `margin-right` from -384 px to 0 over 0.5 s, which narrows the map frame by frame. A fly aimed at the element's middle chased that moving middle and looked like two movements. `finalMiddle()` in `MapStage.tsx` returns where the middle will be once the panel is in (the margin still to go, ignored when the panel is `position: absolute` below 980 px), and `flyTo(..., aimX)` aims there; the resize handler moves a running fly's target with the view, so the marker lands on that point in one movement.
- The dotted sea is a CSS background on `.stage`. Its dot layer has `background-attachment: fixed`, so it is laid out from the window's corner and stays still when the side menu changes the element's left edge. It does not move with the map when panned or zoomed (as before).

### Journey bar

At a journey stop, the bottom bar of the details panel (`.ctl` in `DetailsPanel.tsx`) holds `← Previous`, `Play`, `Next →` (`Finish` on the last stop) and `×`. The `×` (`.btn.quit`, `aria-label="End journey"`, same as its tooltip) calls `onEnd`, so a visitor can quit from any stop instead of stepping to the last one; on the last stop it and `Finish` do the same. The row of stop dots was removed: the stop's number is on the map's label and badge. The arrow in `← Previous` is `aria-hidden`, so the accessible name is "Previous" (it was an arrow-only button named "Previous stop"). The `.dots` styles stay: the tutorial uses them for its tips, and the panel's other bars use an empty `.dots` as a spacer.

## Overseas tiles (2026-12-11)

The tiles for overseas territories are laid out by the frontend, not taken from the stored `tile` in `insets.json`. `insetLayout(count)` in `flatMap.js` picks the columns and the block's top-left corner in scene units; `INSET` holds the tile size (10 × 8) and the gaps (2 across, 3.4 down, which leaves room for the label above each tile).

| Tiles shown | Columns | Block corner (`left`, `top`) | Where it sits |
|---|---|---|---|
| 8 or fewer | 2 | -28, -40 | Below Iceland's south coast (about 3 units under the top labels) and about 5 units west of Ireland, level with Scotland down to the Bay of Biscay |
| More than 8 | 3 | -43, -42 | Further west, still below Iceland, so the right-hand column clears Iceland and the British Isles |

Until 2026-12-11 the two-column block started at -43, -47, out in the mid-Atlantic level with Iceland. It was moved closer to the mainland once the backend began hiding seven tiles (`HIDDEN_INSETS`, see [timemap-api-deployment.md](timemap-api-deployment.md)), leaving Greenland, the Azores, Madeira and the Canary Islands. To nudge it: a higher `left` moves it right (east), a higher `top` moves it down (south). Scene units come from `geo()`: one degree of longitude is 1.15 units, one degree of latitude 1.55. Rebuild the frontend image to see a change: `sudo docker compose up -d --build frontend`.

## Local run

1. **Dev machine, terminal, project root:** `cp .env.example .env`
2. **Dev machine, terminal, project root:** `make frontend-install`
3. **Dev machine, terminal, project root:** `make dev` (starts db + backend in Docker, seeds the database on first start, runs Vite in the foreground)
4. **Dev machine, browser:** open `http://localhost:5173`

## Server deploy

Target server: medusa. Ports, tunnel and paths are in [SERVER-INFRASTRUCTURE.md](../SERVER-INFRASTRUCTURE.md).

1. **medusa, terminal:** clone the private repo into `~/Repositories/echo-timemap` with a read-only deploy key, then `cd` into it.
2. **medusa, terminal:** `cp .env.example .env && chmod 600 .env`
3. **medusa, terminal:** before the first start, run `openssl rand -hex 32` three times; put the values into `.env` as `SECRET_KEY`, `ADMIN_API_KEY` and `POSTGRES_PASSWORD`, and put the same password inside `DATABASE_URL`.
4. **medusa, editor:** in `.env`, set `FRONTEND_PORT=8109`, `BACKEND_PORT=8110` and `ALLOWED_ORIGINS=https://<public hostname>`.
5. **medusa, terminal:** `sudo docker compose up -d --build`
6. **medusa, terminal:** `sudo docker compose logs backend | grep -E "seed loaded|migration failed|seeding failed"` and expect `TimeMap seed loaded: {'sources': 3, 'records': 509, 'countries': 38, 'insets': 8}` (the first deployment, 2026-11-09; since 2026-12-11 the seed data has 600 records, 43 countries and 11 insets, and an existing database needs `make seed-reset`)
7. **medusa, terminal:** `curl -s http://127.0.0.1:8110/health` and expect `{"status":"healthy","version":"0.1.0"}`
8. **medusa, terminal:** `curl -s http://127.0.0.1:8109/api/v1/sources` and expect three sources: `unesco`, `nemo`, `echo`
9. **Cloudflare dashboard:** Networking > Tunnels > the healthy medusa tunnel > Routes > Add route > Published application, with Service URL `http://127.0.0.1:8109`. Confirm the hostname has a proxied CNAME to `<tunnel-id>.cfargotunnel.com`. Do not use the "add an application" wizard; it creates a new, inactive tunnel.
10. **Browser:** open the public URL; confirm the map renders and the devtools Network tab lists only requests to the site's own origin. If `static.cloudflareinsights.com` appears, turn off Cloudflare Web Analytics for this hostname.

## Known issues

- **Theme (2026-12-10):** dark by default (`theme.ts`). The choice is stored under `tm-theme-choice` only when the toggle is used; the old `tm-theme` key is ignored, so a visitor who had picked light sees dark once. A light-theme visitor may see a dark flash while loading (`index.html` has the dark background). Not yet deployed.
- **Timeline span, map view and journey bar (2026-12-10):** built and unit-tested, not tried in a browser and not deployed. The four journey buttons nearly fill the 384 px panel; at the 320 px panel (below 980 px) they may not fit on one line. See [Timeline span and map view](#timeline-span-and-map-view-2026-12-10).
- **Overseas tiles (2026-12-11):** four tiles in a block moved toward the mainland. Built and unit-tested, frontend container rebuilt locally; not tried in a browser and not deployed. See [Overseas tiles](#overseas-tiles-2026-12-11).
- Map chunk above Vite's 500 kB warning threshold (see TODO).
- No security headers yet in `frontend/nginx.conf` (see TODO).
- Camera controls have no on-screen equivalents and no touch rotate or zoom (see [Known limits](#known-limits)).
