# 08c2 — WEATHER LAYER PANEL + ATTACHMENT MANAGER (WorkoutPanel is appended below once read)

Audited: 2026-10-10 (session 2) | Files: WeatherLayerPanel.tsx (27 KB), AttachmentManager.tsx (12 KB)
IDs: `WLP-xx`, `ATT-xx`.

---

## WLP-01 — P0-SAFETY — Satellite/"CB hazard" layers presented as LIVE; CB highlight is not an analysis
- Panel header: "NASA GIBS — live", subtitle `{Terra MODIS | Aqua MODIS | VIIRS 375m} (date)` or `(Live)` when no date. Button "⚡ Analyze CB & TCU Clouds" with red **HAZARD** badge and pulsing glow.
- Facts: NASA GIBS MODIS (Terra/Aqua) and VIIRS imagery are **polar-orbit snapshots** (1-2 passes/day, each stripe up to ~12-24 h old, large gaps between swaths), not live. Mumbai afternoon/evening convection (the dangerous CB) develops AFTER the ~10:30 (Terra) / ~13:30 (Aqua) local passes. The button only toggles overlay flag `gibs-highlight` (+ forces IR on); no CB detection logic exists in this component (verify in MapShell/layer code - NEEDS-VERIFY whether it is merely a colour-stretch).
- Impact: crew sees "no CB highlighted" and may read it as "no thunderstorm" -> false reassurance. A button labelled "Analyze CB" implies a hazard product.
- Fix: rename "Satellite imagery (last pass)"; always show acquisition time/age on the map legend; remove "Analyze CB" unless backed by geostationary IR (INSAT-3D/3DR via MOSDAC, Himawari-9/Meteosat IODC) with brightness-temp threshold and timestamp; add disclaimer "Not a substitute for IMD forecast/SIGMET".
- Status: FIXED (2026-10-10, GIBS is labeled imagery rather than live; panel says date/acquisition time unavailable when unknown, documents polar-orbit gaps and that imagery is not a CB analysis, removes the fake Analyze CB/Hazard control and its heat-map styling. Typecheck/build pass.)

## WLP-02 — P1-SAFETY — No data age / coverage on radar & satellite, "free RainViewer" radar has weak/no coverage over parts of India
- Panel shows only "loading…" flags (`rvRadarReady`). No frame timestamp, no age warning, no coverage outline. Empty radar over India is rendered the same as "no precipitation". (Validate coverage and API terms with curl before relying on it - user's own rule.)
- Fix: show "Radar frame 14:20Z (12 min ago)" on the map; stale warning > 20 min; "No radar coverage here" mask if available; link to IMD radar mosaic (RSS/IMD) as alternative.
- Status: OPEN

## WLP-03 — P1 — API key entry modal: not mobile friendly, wrong input attributes, no validation
- `SettingsModal` fixed `w-[400px]` -> wider than a 360 dp phone (clipped, horizontal overflow); inputs `h-8` (32 px); plain text inputs for secrets without `type="password"`/reveal toggle, without `autoCapitalize="off" autoCorrect="off" spellCheck={false} autoComplete="off"` -> Android keyboard capitalises/auto-corrects pasted keys (silent "invalid key" failures). No trimming/format check (Google `AIza…` 39 chars, OWM 32 hex), no test call. Keys saved through `onSaveKeys` to localStorage (see STO / SHELL-01: keys also get sent in GET URLs).
- Fix: `max-w-[calc(100vw-2rem)]`, correct input attributes, trim + regex, optional "Test key" button, store in Capacitor Preferences/secure storage; never pass in URL.
- Status: OPEN

## WLP-04 — P1 — Touch ergonomics and invalid DOM nesting
- Sliders: `h-1` (4 px track) — practically untouchable; overlay rows `h-7` (28 px); Info button `p-0.5` (~16 px); EyeOff/Settings buttons `p-1` (~20 px); style tile labels 8 px; tooltips via `title=` only.
- `<button>` nested inside `<button>` (Info button inside layer row button) -> `validateDOMNesting` warning/hydration error under SSR (SHELL notes SSR), unpredictable tap handling in WebView.
- Fix: row = div with two sibling buttons; sliders `h-8` hit area (`input[type=range]` + padding), 48 dp rows.
- Status: OPEN

## WLP-05 — P2 — Logic bug: turning OFF "Analyze CB" turns ON the IR layer
- `onClick`: `onToggleOverlay("gibs-highlight"); if (!activeOverlays["gibs-ir"]) onToggleOverlay("gibs-ir");` runs for both enable and disable; disabling the highlight while IR is off switches IR on. Also two sequential toggles use the same stale `activeOverlays` snapshot.
- Fix: only auto-enable IR when `!activeOverlays["gibs-highlight"]` (i.e. when enabling); expose `setOverlay(id, bool)` instead of toggle.
- Status: OPEN

## WLP-06 — P2 — Licensing/ToS and unused props
- Google Maps raster tiles inside Leaflet (Roads/Satellite/Hybrid via user key) are not permitted by Google Maps Platform terms (tiles may only be shown in Google's own map SDK, with logo/attribution; Map Tiles API has its own session-token rules) - NEEDS-VERIFY with `mapStyles.ts` (area 07) and decide to remove or switch to Maps SDK for Android plugin.
- `gibsBaseUrl` prop unused; `rvSatReady` used only for disabling; `StyleButton` has stray `key` prop inside component; `bottom: bottomOffsetPx + 40` (expanded) vs `bottom: bottomOffsetPx` (collapsed) inconsistent; z-index scale ad hoc (panel 1000, strip 1100, popups 650, modals 3000).
- Status: OPEN

## ATT-01 — P1-SAFETY — Approach plates/photos have no currency (date/AIRAC) and can be stale unnoticed
- Cards show filename only; no "added on", no AIRAC/effective date, no expiry warning. Pilots may brief from superseded charts.
- Fix: store `addedAt` + optional `effectiveDate`/AIRAC cycle input; show amber badge when > 28 days since added and red when past user-set expiry; banner "Charts are user-supplied. Verify currency".
- Status: OPEN

## ATT-02 — P1 — PDF viewing via `<iframe src=dataUrl>` will not work in Android WebView
- Android System WebView has no built-in PDF viewer; `iframe` with `data:application/pdf` renders blank (and desktop Chrome restricts data-URL PDFs). Most plates are PDFs. (NEEDS-VERIFY on device, high confidence.)
- Fix: render with `pdfjs-dist` to canvas (pages, zoom), or hand off with Capacitor `FileOpener`/`Share`.
- Status: OPEN

## ATT-03 — P1 — Viewer has no touch gestures (mouse-only pan/zoom), no back-button handling
- Zoom/pan implemented through `onMouseDown/Move/Up` and `onWheel`; touch screens give no drag-pan and no pinch-zoom (only ±25 % buttons, max 800 %), pan unclamped (image can be lost off-screen). Keyboard shortcuts (+ - 0 Esc) irrelevant on tablet. Android hardware Back is not handled (may leave the screen or exit the app). Plates at phone width are unreadable.
- Fix: Pointer Events with pinch (2-pointer), double-tap zoom, clamp pan, `App.addListener('backButton')` close, or use `react-zoom-pan-pinch`.
- Status: OPEN

## ATT-04 — P1 (functional bug) — Compact mode: attachment list can never be opened
- `CompactList` root is `hidden group-focus-within:block`, but no ancestor has the `group` class and the list is a sibling of the paperclip button, so it stays `display:none` forever. The paperclip button always opens the file picker. Result: in the flight-plan waypoint row you can add files but never view or delete them (counter badge increments).
- Fix: toggle state `open` on click, render list in a popover/bottom sheet; separate "add" and "view" actions.
- Status: OPEN

## ATT-05 — P1 — Storage limits make real charts unusable (cross-ref STO)
- Items stored as data URLs through `lib/weather/attachments` in localStorage: "max 2 MB each (~4.5 MB total)". AIP plates are typically 0.5-8 MB PDFs; base64 inflates by 33 %; the same 5-10 MB origin quota is shared with settings/routes (quota error breaks other saves).
- Fix: IndexedDB (Blob) or Capacitor Filesystem in app-private storage; show used/free space.
- Status: OPEN

## ATT-06 — P2 — Delete and Download affordances do not work on touch / Android
- Delete (trash) button is `opacity-0 group-hover:opacity-100` -> invisible/untargetable on touch (2.5 px icon in a 1 px padded span); it is a `<span role=button>` nested inside a `<button>` (invalid nesting, no key handler). "Download" uses `<a download href=dataUrl>`; Capacitor WebView ignores it (needs Filesystem + Share). Uses blocking `confirm()`.
- Fix: always-visible 40-48 px delete in a long-press/overflow menu, in-app confirm dialog, `@capacitor/filesystem` + `@capacitor/share` for export.
- Status: OPEN

## ATT-07 — P2 — Partial upload failure leaves UI stale; no per-file result
- `onPick`: `for (f of files) await addAttachment(...)` then `refresh()` after the loop; if file #2 throws (size/quota), file #1 is stored but `refresh()` is skipped (inside try, after loop) -> list not updated until reload; remaining files silently not processed; only a generic message.
- Fix: refresh in `finally`; collect per-file errors; continue on error.
- Status: OPEN

## ATT-08 — P3 — Misc
- `loading="lazy"` on data-URL thumbs (no benefit; large data URLs kept in React state -> memory); thumbnails use the full image as `src` (memory blow-up with many photos); `accentClass` interpolated into `hover:${accentClass}` (Tailwind cannot generate dynamic class names -> hover colour never applies); Esc/+/- global key listeners while modal open.
- Status: OPEN
