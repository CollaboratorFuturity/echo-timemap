# TODO - Future Features & Tasks

> Track pending features and tasks that are not part of the current phase roadmap.

For the reader, human or machine, know this: Memory is a beautiful, complex, amazing, and rather fragile thing. Don't stress yourself by overloading this precious gift from evolution with data that will not live on. Be true to yourself. All TODOs must absolutely completely quickly be added to this file.
Otherwise it will be forgotten during your sleep tonight, or during your next context compression.

Whenever visiting this page to look for info on how to perform a task, remember the mantra: "Every piece of code created must conform to the documentation and libraries we are using. Creating code without first looking at the libraries doc pages on their repos is stupid, and leads to spaghettification of code. Unacceptable and totally avoidable. Always read the docs! They usually are on the research/ folder."

---

## Pending

<!--
  Format: - [ ] **[Category] Short title** -- Description with enough context to act on it later.
  Include file paths, function names, or links to relevant code when possible.
  Examples:

  - [ ] **[UI] Dark mode text contrast** -- Selected items in dropdown turn dark on dark mode, making text illegible. After selecting, text should stay white. File: `frontend/src/features/messaging/components/ChannelList.tsx`
  - [ ] **[API] Rate limiting** -- No rate limiting on auth endpoints. Add per-IP throttling to `/auth/login` and `/auth/forgot-password`.
  - [ ] **[Infra] CI/CD pipeline** -- No automated tests or builds on push. Set up GitHub Actions with lint + test + build stages.
-->

- [ ] **[A11y] On-screen map controls** -- WCAG 2.5.7 Dragging Movements is not met: moving the map needs a drag or the arrow keys, zooming needs the wheel or the plus and minus keys, and keys do not count as a single-pointer alternative. The map is flat since 2026-11-24, so there is no rotation. Add a small control cluster on the map (four arrows, zoom in, zoom out, reset view) with targets of at least 24 px, and update the places that describe the controls (map hint, help dialog, the map's `aria-label`, tutorial tip 1, `docs/STYLEGUIDE.md`). It also gives touch users zoom, which they lack today. See the [audit addenda](research/wcag-audit-5d-timemap.md).
- [ ] **[A11y] Timeline acts on pointer-down** -- The seek slider sets the year on `pointerdown` (`TimeBar.tsx`), which WCAG 2.5.2 allows only if essential. Pressing on the map also stops a running fly-to on pointer-down (`flatMap.js`). Decide whether either should move to pointer-up.
- [ ] **[Frontend] Map view follow-ups** -- (1) The wheel ignores `deltaMode` (Firefox can report lines); zoom is toward the center, not the cursor. (2) Over the map, Ctrl+wheel and trackpad pinch zoom the map instead of the browser page; confirm that is wanted. (3) No pinch or two-finger gestures, so touch users cannot zoom. (4) The stop label on the map covers the stop's own numbered badge.
- [ ] **[Frontend] Component and map tests** -- Vitest runs unit tests of plain logic since 2026-11-24 (`make test-frontend`, 19 tests for `records.ts` and `data.ts`). Not covered: React components (needs `jsdom` or `happy-dom`, usually with `@testing-library/react`: the country dropdown keyboard, the focus trap, the tutorial) and the map module `flatMap.js` (needs WebGL: Playwright for pointer and keyboard behavior). See `docs/research/vitest-analysis.md`.
- [ ] **[A11y] Full audit and assisted-technology pass of the rebuilt page** -- `docs/research/wcag-audit-5d-timemap.md` is a criterion-by-criterion audit of the earlier `5d-timemap-a11y.jsx` (2026-06-08), with addenda for the 2026-11-18 controls and two measured re-checks on 2026-11-24. The page was rebuilt on 2026-11-24 (`TimeMap.tsx`, `flatMap.js`, `timemap.css`). Still to do before publishing as D5.6: a screen-reader pass (NVDA, VoiceOver), a physical-keyboard pass (Tab stays inside the welcome card, tutorial and help dialog; the country list; the timeline slider), and the full checklist against the rebuilt page.
- [ ] **[A11y] Residual PARTIAL items** -- 1.4.10 Reflow: below 980 px the side menu and the details panel open over the map; at 320 px there is no horizontal scrolling, but this was only checked by eye on the rebuilt page. 1.4.4 Resize Text: `timemap.css` sets font sizes in px; move them to rem.
- [ ] **[Data] Reference CSVs out of sync** -- `data/reference/institutions.csv` has 188 rows and no founding years; the database has 92 NE-MO museums with founding years (`sy`). `sites.csv` has 402 rows matching the 402 UNESCO records by count only (not verified field by field). Reconcile before any import, or regenerate the CSVs from `backend/app/seed_data/records.json`.
- [ ] **[Security] Headers on the public site** -- Add to `frontend/nginx.conf`: `Content-Security-Policy` (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'`; inline styles are needed for React `style` props and the component's `<style>` block), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`. Verify the map still renders after adding.
- [ ] **[Perf] Map chunk size** -- `TimeMap-*.js` is 585 kB (measured again 2026-11-24 after the rebuild), almost all Three.js. Vite still warns above 500 kB. Options: import only the Three.js classes `flatMap.js` uses, or raise `build.chunkSizeWarningLimit` once accepted.
- [ ] **[Frontend] Data as props** -- `TimeMap.tsx` and `MapStage.tsx` read its data from live module bindings in `data.ts`, set once before mount. Passing the data as props would allow reloading without a remount; needs the module-level helpers (`insetFor`, `insetXZ`) to take `INSETS` as an argument.
- [ ] **[Backend] Rate limit storage** -- slowapi keeps counters in process memory. Fine for one backend container; switch to Redis storage if the backend is scaled to several workers or containers.
- [ ] **[Search] Incidental keyword matches** -- The keyword half of `POST /api/v1/journeys` (`backend/app/services/search.py`) still ranks a record high for an incidental word in its name: "... in France" pulls in sites whose name contains France, and the Spanish "arte rupestre prehistórico" pulls in Centro de Arte Oliva. Search by meaning now covers other languages, so the keyword half could be limited to names and rare words.
- [ ] **[Frontend] Sentences in English only** -- The fact, "Did you know?" and next-stop sentences (`siteFacts`, `relatedSentence`, `nextStopSentence` in `frontend/src/features/timemap/records.ts`) and the interface labels are English. Move them to a template per language when the interface is translated.
- [ ] **[Frontend] Logo on the welcome card** -- The card shows a text "Immersive ECHO" wordmark. The mock-up loaded `logo-horizontal-light.png` from echoimmersive.eu, which the no-third-party rule forbids. Get the official logo file from the ECHO team, add it under `frontend/src`, and use it in `JourneyStart.tsx`.
- [ ] **[Frontend] Timeline track opens without sliding** -- The side menu slides open and closed; the timeline's track appears at once (only the bar's spacing animates). Keep the track in the page and animate its height, as the mock-up did.
- [ ] **[Frontend] No way to replay the tutorial** -- It runs once per browser (`localStorage` key `tm-tutorial`). Add "Show the tutorial again" to the help dialog.
- [ ] **[Docs] CLAUDE.md still names TimeMap.jsx** -- Three rules in `CLAUDE.md` refer to the prototype file removed on 2026-11-24: "TimeMap.jsx is the delivered prototype" (the accessibility items to re-check now apply to `TimeMap.tsx`, `flatMap.js` and the components), "never reintroduce inline data in `TimeMap.jsx`", and "Hooks in `TimeMap.jsx` with `[]` dependencies" (now `MapStage.tsx`, which builds the map once). Left unchanged pending a decision.
- [ ] **[Search] Backend memory with the embedding model** -- The backend uses about 0.7 GB with the model loaded (70 MB without), above the 0.3 to 0.5 GB estimate. Confirm this is acceptable on medusa before deploying, or try a quantized model. See `docs/research/vector-search-deployment.md`.
- [ ] **[Search] Short queries in other languages are weaker than English** -- `make search-check` passes 21 of 28 queries; most failures are a topic that works in English and not in Italian, Portuguese, Spanish or German ("città del Rinascimento", "mosteiros e conventos", "ciudades amuralladas", "Wikingerzeit"). Tried without gain: Wikipedia introductions as extra text, the larger `paraphrase-multilingual-mpnet-base-v2`, a lower threshold, and the retrieval-trained `multilingual-e5-small` and `-large` (see `docs/research/vector-search-deployment.md`). Not yet tried: translated names and descriptions in the embedded text, a reranker over the top 30.
- [ ] **[Search] Narrow topics give no journey** -- A topic with one or two matching records (windmills: Kinderdijk only) returns the themes. The journey could be completed from the best match's related places in `record_links`.
- [ ] **[Data] Photos for museums and partners** -- They have no World Heritage ID. 90 of 92 museums have a `website` that could be matched against Wikidata `P856`; untested. See `docs/research/guided-discovery-analysis.md` section 5.
- [ ] **[Data] Sites without a photo** -- 21 of 402 UNESCO records have no photo in `backend/app/seed_data/images.json` (2026-11-23): 3 have no Wikidata item, the others no JPEG that passes the rules in `app/services/images.py`. Fill by hand once the admin API exists. List them with `python -c` over `records.json` and `images.json`.
- [ ] **[Data] Related-link thresholds** -- With 150 km and 50 years (`NEARBY_KM`, `SAME_ERA_YEARS` in `backend/app/services/links.py`), 109 of 509 records have no link, 64 of them UNESCO sites (Salzburg is one). The mock-up used 250 km and 100 years. Try looser values, check the count again with `make links`, and read a sample of the resulting notes before changing them.
- [ ] **[Content] Longer stories from Wikipedia** -- Deferred. `fetch_images.py` could also store the opening paragraph of each site's Wikipedia article (384 sites have one), with CC BY-SA attribution. Stops show the one-line `description` until then.
- [x] **[Frontend] Camera against the flat map** DONE (2026-11-24: the flat map of the mock-up was adopted; `flatMap.js` replaces the 45° scene and the rotate control) -- The Phase 5 mock-up is flat and top-down with no rotation; the live map uses the 45° rig of 2026-11-18. Choose one before the redesign, and decide how origin age is shown if column height goes.
- [ ] **[Docs] Analysis docs for new packages** -- Write `three-analysis.md` and `fontsource-analysis.md` in `docs/research/` using RESEARCH_TEMPLATE.md. The Fontsource doc should also cover `@fontsource/montserrat` and `@fontsource/roboto`, planned for Phase 5.
- [ ] **[Infra] Database backups** -- `pgdata` holds the only live copy of the data once edits start (Phase 3). Add a backup before the admin API ships; until then `backend/app/seed_data/` can rebuild it.
- [ ] **[Backend] Unused notification dependency** -- `apprise` remains in `backend/requirements.txt` from the scaffold although notifications are disabled. Remove when the requirements are next revised.

---

## Done

<!--
  Move completed items here with a date and brief note on how it was resolved.
  Format: - [x] **[Category] Short title** DONE (YYYY-MM-DD) -- Brief resolution note. Link to deployment doc if relevant.
  Examples:

  - [x] **[Infra] Automated backups** DONE (2026-03-06) -- Docker sidecar containers with daily schedule. See [postgres-backup-deployment.md](research/postgres-backup-deployment.md).
  - [x] **[UI] Notification overflow** FIXED (2026-03-04) -- Added PopoverPositioner wrapper in TopNav.tsx.
-->

- [x] **[Frontend] Camera controls: left-drag pans, right-drag rotates, 45° locked** DONE (2026-11-18) -- Requested 2026-11-17. Left-drag pans (grab the ground), right-drag or Alt/Ctrl-drag rotates, the view opens north-up at a fixed 45°, arrows pan and Shift+Left/Right rotate. Marker selection moved to pointer-up so a drag that starts on a marker pans. 49 browser checks and a camera-math check pass. See [timemap-frontend-deployment.md](research/timemap-frontend-deployment.md#camera-and-pointer-controls).
- [x] **[Frontend] Camera defects from the 2026-11-17 review** DONE (2026-11-18) -- Pan math now screen-aligned and zoom-independent; button checks and `contextmenu` suppression; pointer capture, `pointercancel` and pointer-id tracking (a second finger is ignored); non-passive wheel listener (removes a console error on every zoom); the sites list and help dialog no longer reach the camera handlers.
- [x] **[Docs] Camera controls described in four places** DONE (2026-11-18) -- Header hint, help dialog, canvas `aria-label` and the style guide updated together, with a rule in the style guide to keep them in sync. Added a camera section to the frontend deployment doc, a README architecture note and tree entry, and an addendum to the WCAG audit.
- [x] **[Infra] Backend port exposed on the host** DONE (2026-11-09) -- `docker-compose.yml` now binds the backend and frontend ports to `127.0.0.1`. See [SERVER-INFRASTRUCTURE.md](SERVER-INFRASTRUCTURE.md).
- [x] **[Data] Museum coordinates corrected** DONE (2026-11-05) -- 26 NE-MO records re-geocoded with OpenStreetMap (Nominatim), each hit checked against the institution's address: 9 photon errors placed in the wrong city and all 17 `capital_fallback` records. `gx` = `nominatim`; `ci` filled in. Güímar (Tenerife) flagged `ov` so it draws on the Canary Islands tile. Provenance: `backend/scripts/geocode_applied.json`. See [timemap-api-deployment.md](research/timemap-api-deployment.md).
- [x] **[Privacy] Google Fonts removed** DONE (2026-11-05) -- Fonts self-hosted via `@fontsource/dm-sans` and `@fontsource/playfair-display`, imported in `frontend/src/main.tsx`. Built site makes zero third-party requests. See [timemap-frontend-deployment.md](research/timemap-frontend-deployment.md).
