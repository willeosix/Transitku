# TransitKu Design System

Source of truth for the mobile UI redesign (phase 1). The design file lives outside the repo (`design/transitku-design.figcraft`, FigCraft). This document holds the rules and tokens the code must follow. `src/theme/tokens.ts` still holds the old values and will be updated when the screens are rebuilt.

Status: partner places (section 11): all frames are implemented (place sheet, "Sekitar halte ini", place search, map layer, corridor destinations); not yet tested on a phone. Icons v4, state illustrations, the component sheet and the Beranda screen (normal and "bus padat", light and dark) are designed. Beranda states (section 7) are designed in light and dark mode. Peta (section 8), Laporan (section 9) and Akun (section 10) and their states are designed in light and dark mode. All of these screens are implemented in `mobile/` (2026-12-07; see decisions.md for deviations). Not yet designed in the design file: stops per direction on Detail koridor, "ke <toward>" under the stop name on Beranda, the Laporan sign-in sheet with the 401 and 429 states, the stale data banner, the "Lokasimu belum ditemukan" state, the pulled-down Peta sheet, and the Tema setting.

## 1. Direction

- Signature: the amber LED destination strip, borrowed from the destination board on Metro Jabar Trans buses. Amber (`#FFB21A`) is used only for the LED strip and road markings, never for buttons or text elsewhere.
- Palette: blue and white. The light background is a neutral grey so blue stays reserved for the header, the advice zone and primary actions.
- Icons: flat, no gradients, realistic proportions (not cartoon). One style for every icon.
- Content first. Containers stay quiet.

## 2. Layout rules

The general heuristics (usability, layout, type, colour, touch, states, motion, generated-design tells) live in a project-agnostic file kept outside this repo: `design/UI-UX-HEURISTICS.md`. The rules below are the ones this project checks most often.

These rules are checked in FigCraft with `design.audit` (preset `recommended`, grid 4, radii 4/8/12/16 + pill; 2 is allowed only inside icon art).

1. **Concentric radius.** Only when an element sits close to the corner of a rounded container (gap 12 or less):
   `inner radius = outer radius - gap`, with a minimum of 4.
   Example: hero card r16 with padding 8 holds the LED strip at r8. Elements that are not inside a rounded container (bus rows, favourite rows) are not bound by this rule.
2. **Radius follows size.** Only use the radius scale below. Small elements (plates, chips, tags) get about 20 to 30% of their height; large surfaces about 8 to 10%. A radius far below that (r4 on a 44dp plate) looks stiff.
3. **Proximity.** Space inside a group is smaller than space between groups (padding and gaps inside a card are no larger than the gap between cards).
4. **No card inside a card.** One container level. Inside it, separate with space or a hairline divider.
5. **4/8 grid.** Every margin, padding and gap is a multiple of 4, mostly 8.
6. **Hierarchy by size and weight first, colour last.** Colour never carries meaning alone (crowding always has an icon, a word and a percentage).
7. **Tracking.** Body text 0. Uppercase signage text (LED strip) +8%. No negative tracking below 24sp.
8. **Tabular numbers** (`fontVariant: ['tabular-nums']`) for ETA, percentages, times and distances, so digits do not shift when values update.
9. **Optical alignment.** Icons align to the text cap height, not the text box. In a button with a leading icon, the icon side gets 4 less padding.
10. **One separator style.** Hairline borders, no shadows on cards. Shadows only for elements that float above content (bottom sheet, map controls).
11. **Touch targets** at least 48x48dp, at least 8dp apart.
12. **No middle dot separators** (`·`) anywhere: UI copy, labels, data strings, docs. Separate values with spacing, layout or plain words ("Padat 88%", not "Padat · 88%"). Same for em dashes in UI copy.
13. **Route direction uses an arrow**: "Kota Baru Parahyangan → Alun-Alun Bandung", not "ke". In code, give the text an accessibility label with the word ("Kota Baru Parahyangan ke Alun-Alun Bandung"), because screen readers read "→" as "right arrow". Use non-breaking hyphens in stop names so "Alun-Alun" does not wrap at the hyphen.

## 3. Tokens

### Radius

| Token | Value | Used for |
|---|---|---|
| `xs` | 4 | code plate inside the LED strip |
| `sm` | 8 | chips, tags (Live, Perkiraan, Contoh), LED strip, inputs |
| `md` | 12 | corridor plate (44dp high), buttons |
| `lg` | 16 | cards (hero), sheets, state blocks |
| `pill` | 999 | navigation pill |

Bus rows and favourite rows are flat (no card): hairline divider only.

### Spacing

4, 8, 12, 16, 24, 32. Screen side margin 16 (20 for reading-heavy screens).

### Type scale

Six roles and three weights (400, 500, 600); one screen uses at most five sizes. Default family is the system font until a typeface is chosen.

| Role | Size / line height | Weight | Notes |
|---|---|---|---|
| Hero | 48 / 52 | 600 | main ETA number on Beranda only, tabular |
| Display | 24 / 30 | 600 | large numbers outside Beranda |
| Title | 20 / 26 | 600 | screen and state titles, LED text (uppercase, +8%), ETA in bus rows (tabular) |
| Body | 16 / 24 | 400-500 | destination names, primary text, button labels (600) |
| Secondary | 14 / 20 | 400-600 | crowd word, tags, supporting text |
| Label | 12 / 16 | 500-600 | navigation labels, minor labels only |

### Colour

| Token | Light | Dark |
|---|---|---|
| background | `#F0F2F5` | `#0E1524` |
| card border (hero) | `#D9DFEA` | `#26324A` |
| header ("papan halte" band) | `#1D4FC4` | `#16264A` |
| header text / secondary / link | `#FFFFFF` / `#DCE6FF` / `#FFFFFF` | `#E8EEFF` / `#A3ADC2` / `#8FB0FF` |
| surface | `#FFFFFF` | `#141C2E` |
| text | `#0F1A33` | `#E8EEFF` |
| text secondary | `#5B6478` | `#A3ADC2` |
| line (hairline) | `#E1E6EF` | `#26324A` |
| primary (fill) | `#1D4FC4` | `#7AA2FF` |
| on primary | `#FFFFFF` | `#0A1430` |
| primary text | `#1D4FC4` | `#8FB0FF` |
| primary soft (advice zone, active nav pill) | `#E3EAF8` | `#1D2B4A` |
| text on primary soft | `#0F2552` | `#E8EEFF` |
| LED housing | `#0F2552` | `#0A1430` |
| LED | `#FFB21A` | `#FFB21A` |
| crowd low (text / bg) | `#1E7B46` / `#E3F2E8` | `#4CC27A` / `#173326` |
| crowd medium (text / bg) | `#8A5A00` / `#FCEFD2` | `#F2C14E` / `#3A2E10` |
| crowd high (text / bg) | `#B3261E` / `#FBE3E1` | `#FF6B5E` / `#3D1A1A` |

Contrast notes:
- Dark mode primary buttons use a light blue fill with dark text, because white on `#3B7BFF` is about 3.9:1 (below 4.5:1).
- Crowd "medium" text uses `#8A5A00` in light mode; `#B07A00` is only used for the level bar inside icons.

Corridor plate colours:
- MJT: the official corridor colour from the API (`corridors.color`, synced by `sync_mjt_bandung.py`). Primary blue when the field is empty.
- TMB: a fixed temporary colour (light `#0F2552`, dark `#2E4A85`) until an official TMB colour is known. BEMO does not provide one.
- Plate text colour (white or `#0A1430`) is chosen at runtime by contrast against the plate fill, because official colours are not contrast-checked.

## 4. Components

Built in FigCraft as components (light and dark):

| Component | Anatomy |
|---|---|
| Button / Primary, Secondary, Text | min height 48, padding 12/24, r12, label 16/600 |
| Chip / Kepadatan (Longgar, Sedang, Padat) | 24dp passenger icon + word + percentage, r8 |
| Tag / Perkiraan | dashed border + status-perkiraan icon, r8; tapping opens the explanation of how the value is estimated |
| Tag / Contoh | dashed border + status-contoh icon, r8; marks sample data |
| Tag / Live | status-live icon + "Live", r8 |
| Header / Papan halte | full-bleed band at the top of Beranda: walking icon + distance, stop name 20/600 with a trailing chevron (24), Live tag + update age. The whole stop-name row (min 48) opens "ganti halte"; accessibility label "Ganti halte, sekarang <nama halte>". The only full colour band on the screen |
| Hero / Bus berikutnya | card r16, clip; LED inset 8 (r8); body padding 16; when the bus is full, an advice zone flush with the bottom edge (primary soft, padding 16) with headway icon, advice text and a filled primary button r12 |
| Plat / Koridor (MJT, TMB) | two lines: operator 12/600 +4% over code 16/600; height 44, min width 44, padding 4/8, r12. Operator is always shown because MJT and TMB codes collide (K2) |
| LED / Tujuan | LED housing r8, amber code plate r4 in two lines (operator 12 over code 16), uppercase destination 20/600 +8% |
| Row / Bus | flat row with hairline; Plat / Koridor, destination, passenger icon + crowd word + percentage, ETA 20 (tabular) |

| Navbar | 4 tabs (Beranda, Peta, Laporan, Akun), height 80, icon 24 + label 12, active pill 64x32. Uses the `nav-*-bar` icon variants (stronger light tones) so icons do not wash out on the bar |
| State | illustration 160dp, title, one-sentence explanation, one action |
| Marker / Bus | white pill r999 with border and shadow: corridor-coloured code pill (operator + code, 12/600) + passenger icon 24. Crowding is never shown by colour alone. Selected: 2dp primary stroke |
| Sheet / Peta | surface, top corners r16, handle 32x4, padding 8/16/16, shadow. Close button 48 (tutup icon) at the top right |
| Kontrol peta | floating white controls with shadow: Live status (r8), my-location button 48 round. Map attribution (OpenFreeMap, OpenMapTiles, OpenStreetMap) stays visible at the bottom right of the map |
| Base map | OpenFreeMap vector tiles: Positron in light mode, Dark in dark mode, trimmed in `src/config/mapStyle.ts` (no buildings, airports, shields or small-road names; main-road and district names only). Without WebGL it falls back to OSM raster tiles, inverted in dark mode |
| App bar / Detail | surface with bottom hairline, back 48, title 20/600, favourite 48 |

Icon placement on Beranda: walking icon before the stop distance, status icons in tags, passenger icon in every crowd status, headway icon before the "bus padat" advice. No decorative icons on section titles.

## 5. Icons and illustrations

- Icon sizes: 24dp (lists, navigation, chips) and 48dp (cards, headers). 24dp versions are drawn separately with the same composition and fewer details, not scaled down.
- Variants from `design/src/variants.py`: `nav-*-bar` (navbar, stronger light tones) and `jalan-kaki-header` and `chevron-bawah-header` (white, for the blue header).
- Sources: `design/src/v4/` (bus, halte, jalan, penumpang) and `design/src/v4b/` (lokasi, jalan-kaki, jam, headway, koridor, favorit, lapor-penuh, lapor-antre, lapor-macet, status-live, status-perkiraan, status-contoh, nav-beranda, nav-peta, nav-laporan, nav-akun, state-offline, state-gps-off, state-gangguan, kembali, tutup, favorit-garis, lihat, sembunyi, buka, radio, radio-aktif).
- UI glyphs (24dp, 2px stroke, round caps, drawn in `variants.py`): kembali, tutup, favorit-garis, lihat (show password), sembunyi (hide password, shown while the password is visible), buka (row chevron), radio, radio-aktif (primary ring + dot). Sheet in the design file: panels "Ikon UI 24" at x1292, y840 (light) and y1032 (dark). Export: `design/exports/ikon-ui.png`.
- State illustrations (160dp): offline, gps-ditolak, server-error, laporan-kosong, favorit-kosong, di-luar-area, tidak-ada-bus in `design/src/states/`. All seven are on the illustration sheet in the design file (panels "Ilustrasi state 160dp" at y1220 light, y1480 dark). Export: `design/exports/ilustrasi.png`.
- Every icon-only control needs an accessibility label.

## 6. Audit exceptions

`design.audit` findings that are intentionally not fixed:

- `radius.off-scale` inside icon and illustration vector art: these are drawing details, not UI containers.
- `color.border-opacity` on the secondary button and data tags: a hairline (6-10%) would fail the 3:1 contrast needed for a control boundary and would hide the dashed "Perkiraan"/"Contoh" signifier.

## 7. Beranda states

Frames "Beranda / State / ..." in the design file, light (row y4200) and dark (row y5100). Exports: `design/exports/beranda-states.png` and `beranda-states-dark.png`. Dark skeleton `#1E2940` on surface, `#FFFFFF1F` on the header; dark Offline tag `#2A3650` with `#E8EEFF` text. Every state keeps the header band and the navbar; the content area holds one state card (surface, r16, border, padding 24, illustration 160, title 20/600, one-sentence body 16 at 150%, actions).

| State | Header | Content | Primary action |
|---|---|---|---|
| Loading | skeleton bars (white 20%) in place of distance, stop name and status | skeleton hero (LED, ETA, chip, tag) and two skeleton rows (`#E6EAF0`). No spinner | none |
| Location denied | "Lokasi belum diizinkan", "Halte belum diketahui" | gps-ditolak illustration, why location is needed | "Izinkan lokasi"; text button "Pilih halte di Peta". Favourites stay visible |
| Outside Kota Bandung | "Di luar Kota Bandung", "Tidak ada halte di sekitarmu" | di-luar-area illustration (dashed service area, pin outside), service area explanation. Not styled as an error: nothing is broken | "Buka Peta". Favourites stay visible |
| Offline (connection lost while in use) | stop stays (loaded before the connection dropped), chevron at 40% because changing the stop needs data; tag "Offline" (neutral) + "Tidak ada koneksi" | offline illustration | "Coba lagi" |
| Offline (opened while offline) | "Lokasi ditemukan", "Halte belum diketahui" (no chevron); Offline tag | offline illustration, "Data halte dan bus butuh internet" | "Coba lagi" |
| Server error | stop stays; tag "Gangguan" (state-gangguan icon, crowd-high colours) + time of last attempt | server-error illustration (stop arrival board with its LED rows off), says it is not the user's phone or connection | "Coba lagi" |
| No bus running | normal header with Live tag | tidak-ada-bus illustration (stop with LED off, clock badge), operating hours from corridor data | text button "Lihat koridor di Peta". Favourites stay visible |

Notes:
- Fallback for a missing location is the Peta tab: there is no manual stop picker in phase 1.
- Offline has no cached data in phase 1 (cache is phase 2). When the cache exists, show the last data with its age instead of the state card.
- Proposal for phase 2 (not decided): bundle the stop list in the app so the nearest stop is known offline. Stops change rarely; the bundle would need a version check against the API.
- Red (crowd-high colours, state-gangguan icon) is reserved for real failures. Conditions where nothing is broken (outside the service area, no bus running) use the neutral illustration style.
- "No bus running" uses only operating hours from the corridor data; it never predicts the first departure time. A separate case, inside operating hours but no live bus reported, still needs copy ("Belum ada bus aktif terdeteksi").

## 8. Peta

Frames "Peta / ..." and "Detail koridor" in the design file: light row y6000, dark row y6900; states light row y7800, dark row y8700. Exports: `design/exports/peta.png`, `peta-dark.png`, `peta-states.png`, `peta-states-dark.png`. Map art is a drawn sample in `design/src/peta/`, not real OSM tiles. Corridor colours are placeholders until the official MJT and TMB colours are confirmed.

| Frame | Content | Primary action |
|---|---|---|
| Peta | map with corridor lines, stops and bus markers; sheet "Koridor" with bus count, corridor rows (plat, route, live bus count, fare) and a favourite star (48) per row | none (rows open Detail koridor) |
| Bus dipilih | selected marker has a primary stroke; sheet with plat, direction ("Menuju <terminal>"), plate number, crowd chip and "Perkiraan" tag, and a row "Halte berikutnya: <nama>, ± <n> mnt" (halte icon). The row is hidden until the backend provides `next_stop`; the "Ingatkan sebelum bus tiba" button is hidden until there is a per-stop ETA to the user's stop (decisions.md 2026-12-06) | "Ingatkan sebelum bus tiba"; text button "Lihat koridor <kode>" |
| Halte dipilih | selected stop drawn larger; sheet with stop name, facilities, plats of corridors that stop there | "Jadikan halte saya" (deviation from phase 1, see decisions.md 2026-12-06) |
| Detail koridor | full screen, no navbar: app bar, route, hours and fare, corridor map (other corridors dimmed), "bus padat" advice card when the nearest bus is full, live bus list (plate number, crowd word + percentage, ETA) | "Ingatkan sebelum bus berikutnya tiba" (only when the advice card shows) |

Notes:
- KRL and Angkot mode chips from the current app are removed (decisions.md 2026-12-06).
- The sheet and Detail koridor content scroll; the `layout.clipped` audit findings on them are accepted.
- Bus markers carry operator, code and passenger icon so MJT and TMB codes do not collide and crowding is readable without colour.

### Peta states

| State | Map | Top bar | Sheet / content | Primary action |
|---|---|---|---|---|
| Loading | OSM tiles only (corridors and buses come from the API) | filter chip; status as a skeleton bar | "Koridor" title, skeleton count and three skeleton rows. No spinner | none |
| Server error | OSM tiles only | no filter chip (nothing to filter); tag "Gangguan" (state-gangguan, crowd-high colours) + time of last attempt | icon + "Data bus belum bisa dimuat", says the map still pans but corridors and buses are missing | "Coba lagi" |
| Offline | empty map area: OSM tiles need internet and are not cached | no filter chip; neutral "Offline" tag | icon + "Tidak ada koneksi internet" | "Coba lagi" |
| Location denied | full map without the user dot, centred on Kota Bandung | normal | banner at the top of the sheet (state-gps-off, primary soft) with "Izinkan" text button (min 48), then the normal corridor list | "Izinkan" in the banner; the my-location button also asks for permission |
| Corridor without live bus (Detail koridor) | corridor map without markers | app bar | state card: tidak-ada-bus illustration, "Belum ada bus aktif terdeteksi", operating hours and the 15 s refresh | text button "Lihat koridor lain" |
| Detail koridor loading | skeleton block 328x200 in place of the corridor map | app bar | route name, hours and fare show at once (they come with the corridor list); "Bus live di koridor ini" with skeleton count and three skeleton rows (plate, status, ETA). No spinner, no advice card | none |
| Detail koridor server error | corridor map stays (route geometry is static data, no bus markers) | app bar | state card: server-error illustration, "Bus live belum bisa dimuat", says route and hours above are still right | "Coba lagi" |
| Detail koridor offline | empty map area (tiles not cached), same land colour and border as the map | app bar | state card: offline illustration, "Tidak ada koneksi internet" | "Coba lagi" |

Notes:
- The sheet states use an icon + title row instead of the 160 illustration, so the map stays visible.
- "Corridor without live bus" is the in-hours case. It never predicts a departure time. Outside operating hours, Beranda's "Tidak ada bus" state applies.
- Detail koridor states: light row y7800, dark row y8700, x 2000 (loading), 2400 (server error), 2800 (offline). Script: `design/src/peta.py` (frames `s-dmemuat`, `s-dgagal`, `s-doffline`). Exports: `design/exports/detail-koridor-states.png`, `detail-koridor-states-dark.png`.
- Detail koridor is full screen, so its error and offline states use the 160 illustration card like "Corridor without live bus", not the sheet icon row.

## 9. Laporan

Frames "Laporan / ..." and "Kirim laporan / ..." in the design file: light row y9600, dark row y10500 (x 0, 400, 800, 1200); states light row y11400, dark row y12300 (x 0 to 2000). Scripts: `design/src/laporan.py` (screens), `design/src/laporan_states.py` (states, made by copying the built screens). Exports: `design/exports/laporan.png`, `laporan-dark.png`, `laporan-states.png`, `laporan-states-dark.png`. All report content is sample data, flagged "(data contoh)" in the frame names. Decisions: decisions.md 2026-12-06 "Laporan tab, honest labels and optional bus".

| Frame | Content | Primary action |
|---|---|---|
| Laporan | header; filter chips Semua / Bus penuh / Antrean / Macet (36 visual inside a 48 touch row, scrolls sideways); "Laporan terbaru" + count; report rows: type icon (48 tile); title = what the report is about (bus: one-line plat chip "MJT K2" + plate number; stop: stop name); line 2 = type + level word (colour + word); bus direction; note; "<time> lalu, oleh <name>"; "Tanpa GPS" tag only when the report has no coordinates. No Refresh button (pull to refresh) | "Lapor kondisi" (bottom bar, thumb zone) |
| Kirim laporan / Bus penuh | full screen, no navbar, app bar with close. Type tiles (Bus penuh / Antrean halte / Macet, icon 48 + word); "Bus yang mana?" list of nearby buses (plat, plate number, direction + minutes, radio); "Seberapa padat?" chips Longgar / Sedang / Padat with passenger icons; optional note; "Dikirim sebagai <name>" + "Ubah" | "Kirim laporan" with the GPS line above it |
| Kirim laporan / Antrean halte | same form; the target is a stop ("Halte yang mana?", nearest stop + distance, "Ganti"); chips Pendek / Sedang / Panjang. Macet uses the same stop-based form | "Kirim laporan" |
| Laporan / Terkirim | the new report on top with a primary-soft background; snackbar with a solid-ring check icon on the left and "Laporan terkirim. Terima kasih sudah berbagi." above the bottom bar | "Lapor kondisi" |

GPS tag (replaces "Terverifikasi" and the trust %): only "Tanpa GPS", dashed outline + state-gps-off icon 16, shown when a report has no coordinates. Reports with GPS have no tag. The form still shows the attached location next to the send button.

Notes:
- The bus is required only for "Bus penuh". Antrean halte and Macet target a stop; the bus field is not shown.
- Level words are per type: Longgar / Sedang / Padat (bus), Pendek / Sedang / Panjang (queue), Lancar / Tersendat / Macet (traffic). They map to `reported_status` GREEN / YELLOW / RED. Colour is never the only signal.
- The GPS line sits in the bottom bar next to the send button, so the attached location is always visible before sending.
- The check in the snackbar has a solid ring: dashed outlines mean an uncertain value in this system.
- The form content scrolls; `layout.clipped` audit findings on the form frames and the Terkirim list are accepted.

### Laporan states

| State | Content | Primary action |
|---|---|---|
| Loading | same layout as the list: filter chips, title, count and three rows as skeleton bars. No spinner | "Lapor kondisi" stays enabled |
| Empty | no filter chips; ilustrasi-laporan-kosong, "Belum ada laporan" and a line inviting the first report | "Lapor kondisi" |
| Load error | no filter chips; ilustrasi-server-error, "Laporan belum bisa dimuat", says sending still works; outline "Coba lagi" | "Lapor kondisi" |
| Offline | no filter chips; ilustrasi-offline, "Tidak ada koneksi internet"; outline "Coba lagi". "Lapor kondisi" is disabled with the reason above it ("Mengirim laporan butuh internet") | "Coba lagi" |
| Send failed (form) | all input kept; banner in the bottom bar (state-gangguan icon, crowd-high soft colours): "Laporan belum terkirim. Isian kamu tetap tersimpan, kirim ulang saat sinyal membaik." | "Kirim ulang" |
| Location denied (form) | stop field becomes "Pilih halte" with "Lokasi tidak aktif, pilih halte secara manual"; the GPS line reads "Lokasi tidak dikirim. Laporan ditandai Tanpa GPS." with state-gps-off icon and "Izinkan" text button (min 48) | "Kirim laporan" (sending without GPS is allowed) |

Notes:
- Filter chips are hidden when there is nothing to filter, as on Peta's error states.
- Red (crowd-high colours) is used only for the send-failed banner, which is a real failure.
- Bus penuh without location: not designed separately. Without GPS the app cannot rank nearby buses; it would show the buses of the chosen stop. Decide when implementing.

## 10. Akun

Frames "Akun / ..." in the design file: light row y13200, dark row y14100 (x 0, 400, 800, 1200). Script: `design/src/akun.py`. Exports: `design/exports/akun.png`, `akun-dark.png`. Names and emails are sample data, flagged "(data contoh)" in the frame names. Decisions: decisions.md 2026-12-07 "Akun screen redesign".

| Frame | Content | Primary action |
|---|---|---|
| Masuk | title "Akun" + why to sign in (favourites kept, name on reports) and that the app works without an account; email and password fields (label above, 48 high, show-password button 48); "Belum punya akun? Daftar"; outline "Isi akun demo" (fills the form only); Pengaturan with the Bahasa row | "Masuk" |
| Daftar | "Buat akun"; name, email, password (helper "Minimal 8 karakter"), repeat password. Validation shows under the field: red 2px border + message ("Kata sandi tidak sama dengan di atas"); "Sudah punya akun? Masuk" | "Daftar" |
| Profil | initial avatar, name, email; "Koridor favorit" + count, rows with plat (44), route name and a filled star button (48) to remove; text button "Tambah dari Peta"; Pengaturan / Bahasa; red outline "Keluar" | none (rows open Detail koridor) |
| Favorit dihapus | the row is gone at once; snackbar "<plat> dihapus dari favorit" with "Urungkan" (48) | "Urungkan" in the snackbar |

Notes:
- No user ID, JWT preview or "Sesi aktif" badge (decisions.md 2026-12-07).
- "Keluar" is an outline button with red text and border (error colour), at the bottom of the screen, below Pengaturan (decisions.md 2026-12-07, Decision 4).
- The show-password and row chevron use the set icons `lihat` and `buka` (section 5).

### Akun states

Frames: light row y15000, dark row y15900 (x 0, 400, 800, 1200, 1600). Script: `design/src/akun_states.py` (copies the built frames). Exports: `design/exports/akun-states.png`, `akun-states-dark.png`.

| State | What shows | Action |
|---|---|---|
| Memeriksa sesi | skeleton in the profile's shape (avatar circle, name and email bars, two favourite rows); Pengaturan stays because it works with or without a session. No spinner | none |
| Masuk gagal | input kept (email and password); password field red 2px border; message under it: "Email atau kata sandi salah. Periksa lagi, atau daftar kalau belum punya akun." It does not say which value is wrong | "Masuk" |
| Favorit kosong | count hidden; ilustrasi-favorit-kosong, "Belum ada koridor favorit", how to add one (star on Peta); outline "Buka Peta" replaces "Tambah dari Peta" | "Buka Peta" |
| Offline | banner at the top (state-offline icon): sign-in and sign-up need internet, the rest of the app keeps the last data; "Masuk" disabled (line fill, text2 label). "Isi akun demo" stays: it only fills the form | none while offline |
| Pilih bahasa | bottom sheet over a scrim: handle, title "Bahasa", "Berlaku langsung untuk semua layar.", radio rows (56 high) "Bahasa Indonesia" / "English", each name in its own language. No save button: the choice applies at once and the sheet closes | tap a row |

Notes:
- Radio buttons use the set icons `radio` / `radio-aktif` (section 5), the same as the bus picker in Kirim laporan.
- Audit: remaining low findings are icon strokes, imported illustrations and the 999 avatar radius (a circle); the high `layout.clipped` on Offline is the 120 bottom padding under scrollable content (accepted exception).

## 11. Partner places (JejakBandung, LokaCerita)

Frames "Mitra / ..." in the design file: screens light row y16800, dark row y18400 (x 0 to 2400); states light row y20000, dark row y21600; icon sheets "Mitra / Ikon" at x2800. Script: `design/src/mitra.py` (screens, Beranda is copied from the designed Beranda frame), `design/src/mitra_icons.py` (icons in `design/src/mitra/`). Exports: `design/exports/mitra.png`, `mitra-dark.png`, `mitra-states.png`, `mitra-states-dark.png`, `ikon-mitra.png`. Place names, ratings, tips and walking times are sample data; the photo is a grey placeholder for the Wikimedia Commons image. Decisions: decisions.md 2026-12-09 "Partner integration".

| Frame | Content | Primary action |
|---|---|---|
| Beranda / Sekitar halte ini | section between "Setelah itu" and "Koridor favorit": title + source line, at most 3 flat rows (48 category tile r12, name, type + cost, walk icon + "n mnt jalan, m", rating; tags "Permata tersembunyi" and "Ada cerita LokaCerita" wrap). LokaCerita rows show "Titik cerita LokaCerita, <kategori>" and "Radius n m". Text button "Lihat semua di Peta" when there are more | none (rows open the place sheet) |
| Peta / Cari tempat | search label "Cari koridor atau tempat"; corridor results first, then "Tujuan wisata & sejarah" + count; rows: tile, name, source, halte icon + nearest MJT stop and walk time, one-line plates of its corridors | tap a row: map centres on that stop and opens its sheet |
| Peta / Lapisan Wisata & Cerita | toggle chip "Wisata & Cerita" at the top right (off by default; on = primary soft fill, primary border, check icon). Pins: JejakBandung round (r999) with the category icon, LokaCerita square (r8) with the story icon, same place in both = pill with both icons. Selected pin: 2dp primary stroke | toggle chip |
| Peta / Tempat JejakBandung | sheet from y96: name 20, type + area; photo r12 with the credit line under it (always shown with a photo); rating; description; facts (clock: opening hours, hourglass: visit length, money: cost); "Ramah anak / lansia / turis" outline tags with check; "Tips pengunjung terverifikasi" rows (tip, verified ring icon + name and "cocok untuk"). Action bar stays at the bottom: halte icon + "Halte MJT terdekat", stop and walk time | "Lihat bus ke halte terdekat" |
| Peta / Titik cerita LokaCerita | tile with story icon, Indonesian name + English name; tags "LokaCerita" and category; address; primary soft note: story and quiz open in the LokaCerita app within the radius | "Lihat bus ke halte terdekat" |
| Peta / Tempat di JejakBandung dan LokaCerita | JejakBandung content (no photo here: category tile beside the name) + the LokaCerita note | "Lihat bus ke halte terdekat" |
| Detail koridor / Tujuan | "Tujuan di sepanjang koridor" chips (category icon + name, 40 visual in a 48 row, scrolls sideways) above the corridor map; stop rows get a trailing pin icon + "n tempat" | none (chips open the place sheet) |

States:

| State | What shows |
|---|---|
| Sekitar halte memuat | section title and three skeleton rows (tile and three bars). No spinner |
| Tips memuat | two skeleton tip rows under the tips title |
| Tips kosong | one line: no tips yet from visitors who checked in |
| Tips gagal dimuat | one line saying the place info above still holds, text button "Coba lagi" |
| Foto memuat | skeleton block in place of the photo and a skeleton credit line. A photo that fails to load falls back to the category tile |
| Partner off or failing | no frame: every partner block is hidden and the screen looks as before. No error is shown for a partner |

Notes:
- The pin shape tells the source, so the source is never colour only. Pins are drawn only while the toggle is on, so the bus map stays as before.
- Category icons (48 and 24): alam, sejarah, kuliner, seni-budaya, hiburan, makanan, kerajinan, fesyen, and cerita (open book) for LokaCerita and legends. Glyphs 24: centang, terverifikasi, rating, biaya, durasi, lama, alamat, radius, cari.
- Audit: the remaining `layout.clipped` findings are the scrolling sheet content and the sideways chip row (accepted).
