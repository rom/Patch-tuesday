# Design and architecture

Patch Tuesday is a falling-block puzzle about the monthly patch cycle:
patches fall into a server rack, vulnerabilities rain in on top of them,
and every cleared row deploys the patches in it. It has two parts:

* a **Go server** (`cmd/patch-tuesday`, `internal/...`): one static binary
  that serves the web client (embedded), keeps the Top 10 tables and
  confines itself with Landlock, seccomp and dropped capabilities;
* a **browser client** (`web/`): plain ES modules, no framework and no
  build step. Canvas 2D graphics with cached sprites, procedural
  backgrounds and a cartoon CISO, and Web Audio for synthesised music and
  sound effects.

```
 ┌───────────── browser ─────────────┐          ┌───── patch-tuesday (Go) ─────┐
 │ main.js  screens, loop, HUD       │  GET /   │ embedded web/ (gzip + ETag)  │
 │ game.js  simulation (no DOM)      │◄─────────┤ CSP and security headers     │
 │ levels.js difficulty.js pieces.js │          │                              │
 │ render.js bg.js ciso.js themes.js │  /api/*  │ config · round tokens        │
 │ audio.js + music.js  (Web Audio)  ├─────────►│ scores (HMAC, plausibility)  │
 │ input.js keys, pads, touch        │          │ data/scores.json, round.key  │
 │ settings.js (localStorage)        │          │ Landlock · seccomp · no caps │
 └───────────────────────────────────┘          └──────────────────────────────┘
```

* [Repository layout](#repository-layout)
* [Server](#server)
* [Client](#client)
* [Simulation](#simulation)
* [Levels and difficulty](#levels-and-difficulty)
* [Rendering and effects](#rendering-and-effects)
* [Audio and music](#audio-and-music)
* [Input](#input)
* [Responsive layout](#responsive-layout)
* [Arcade launcher integration](#arcade-launcher-integration)
* [Tests](#tests)

## Repository layout

| Path | Contents |
|------|----------|
| `cmd/patch-tuesday` | `main`: configuration, start-up order, signals |
| `internal/config` | defaults, JSON file, environment, flags, validation |
| `internal/server` | HTTP handlers, static files, headers, TLS, rate limit |
| `internal/scores` | Top 10 store, round tokens, plausibility checks |
| `internal/harden` | Landlock, seccomp, capabilities, rlimits, user switch |
| `web/` | the client (embedded into the binary by `web/embed.go`) |
| `test/web` | Node tests for the game logic, levels, difficulties and music |
| `configs/` | example configuration files |
| `deploy/` | systemd units, SELinux and AppArmor policies, arcade catalog entry and cover |
| `scripts/` | certificates (self-signed, Let's Encrypt), install, arcade |
| `docs/` | this documentation and screenshots |

## Server

### Start-up order

The order matters for security: everything that needs privileges or wide
file system access happens first, then the process locks itself down,
then it starts serving.

1. **Configuration.** Defaults, then the JSON file (`-config` or
   `PATCH_TUESDAY_CONFIG`), then `PATCH_TUESDAY_*` environment variables, then command line
   flags. Unknown JSON fields are errors, so typos do not go unnoticed.
   Relative paths in the file are resolved against the file's directory.
2. **Score store.** Opens (or creates) `scores.json` and the HMAC key
   `round.key` in the data directory.
3. **TLS.** Loads and checks the certificate, if configured.
4. **Listeners.** Opens the main socket and, optionally, the plain HTTP
   redirect socket. Ports below 1024 need `CAP_NET_BIND_SERVICE` only for
   this step.
5. **Hardening** (`internal/harden`). Applied to every thread of the Go
   runtime (`syscall.AllThreadsSyscall`), see [SECURITY.md](SECURITY.md).
6. **Serve** until SIGINT/SIGTERM, then shut down gracefully
   (`shutdownTimeout`). SIGHUP reloads the certificate.

### HTTP

* `net/http` with the Go 1.22 method-aware `ServeMux`; no third-party web
  framework. The only dependency is `golang.org/x/sys`.
* Strict timeouts (`readTimeout`, `writeTimeout`, `idleTimeout`) and a
  header size limit protect against slow-loris clients.
* **Static files** are embedded with `go:embed`. At start-up every asset is
  gzip-compressed once in memory and gets a strong ETag, so requests cost a
  map lookup. Fonts are cached for a week; everything else is `no-cache`
  and revalidated by ETag (a 304 costs one round trip), so a new version
  is picked up at once. `-static-dir` serves a
  directory from disk instead, for development.
* **Security headers** on every response: a strict Content Security Policy
  (no inline script or style, `connect-src 'self'`, `object-src 'none'`,
  `base-uri 'none'`, configurable `frame-ancestors`), `X-Content-Type-Options`,
  `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy`,
  `Permissions-Policy`, `X-Frame-Options` (unless frame ancestors are
  configured) and HSTS over HTTPS.
* **TLS**: TLS 1.2 or newer, modern AEAD cipher suites, X25519MLKEM768 (post-quantum hybrid), X25519
  and P-256 key exchange. The
  certificate lives in a `CertHolder` used by `GetCertificate`; it is
  reloaded on SIGHUP and when the files' modification time changes
  (`tls.reloadInterval`). A broken new certificate is logged and the old one
  keeps working.
* **Redirect listener** (`tls.redirectPort`): answers
  `/.well-known/acme-challenge/` from `tls.acmeWebroot` (for certbot's webroot
  mode) and redirects everything else to HTTPS (301).

### API

| Method and path | Purpose |
|-----------------|---------|
| `GET /healthz` | liveness probe, `ok` |
| `GET /api/config` | game options for the client (title, defaults, levels, version) |
| `GET /api/scores?difficulty=D&limit=N` | one Top list; `difficulty=all` merges all six |
| `GET /api/scores/tables` | all lists at once |
| `POST /api/round` | starts a round, returns a single-use token |
| `POST /api/scores` | submits a finished round |

Details and examples are in [USAGE.md](USAGE.md#http-api).

### High scores and cheating

A browser game cannot prove a score is honest: the player controls the
client. The server therefore aims to make casual cheating (editing a request
in the developer tools, replaying requests, scripting thousands of
submissions) pointless while keeping the format simple.

* `POST /api/round` returns a token: `base64(difficulty, level, issue time,
  random nonce) + HMAC-SHA256` with a key that never leaves the data
  directory. It is not stored server-side.
* `POST /api/scores` must present a valid, unexpired token (`maxRound`) for
  the same difficulty. Every nonce is accepted once (the store remembers
  the nonces of live tokens), so a submission cannot be replayed.
* Plausibility: the round must have lasted at least `minRound`, the score
  must be below `5000 + pointsPerSecond × duration`, and the level (1–12),
  rows, patched vulnerabilities, reboots and uptime (0–100 %) must be in
  range.
* Names are normalised (spaces trimmed and collapsed) and must be 1–16
  letters, digits, spaces, `-`, `_` or `.`; anything else is rejected.
* Writes need `Content-Type: application/json`, a same-origin `Origin` /
  `Sec-Fetch-Site`, a body under 4 KiB, and they are rate limited per client
  address (token bucket; `X-Forwarded-For` is only trusted from
  `trustedProxies`).
* The store keeps the top `perTable` entries per difficulty and writes
  `scores.json` atomically (temporary file, fsync, rename), so a crash never
  leaves a half-written file.

## Client

The client is about 220 KB of plain JavaScript, CSS and HTML (60 KB
gzipped) plus the bundled fonts (Orbitron and Inter, OFL). It loads no
third-party code, no images (except the favicon) and no audio files:
sprites, backgrounds, the CISO, music and sounds are all generated.

| Module | Responsibility |
|--------|----------------|
| `main.js` | controller: boot, screens (title, month select, Top 10, settings, help, pause, game over), main loop, HUD layout and updates, event → sound/effect/quote mapping, attract mode, menu navigation |
| `game.js` | the simulation: board, pieces, gravity and lock delay, vulnerabilities, exploits, reboots, zero-days, maintenance window, uptime, CISO patience, scoring; emits events and never touches the DOM |
| `pieces.js` | the seven patch shapes, SRS rotation and wall kicks, the 7-bag randomiser, patch names |
| `levels.js` | the twelve months and the four severities |
| `difficulty.js` | the six difficulty tiers |
| `bot.js` | a placement bot: the attract mode, `?autoplay`, and the tests |
| `render.js` | the canvas: rack, board layer, sprites, ghost, particles, floaters, reboot and glitch effects, CRT overlay, the mini piece views |
| `bg.js` | procedural animated backgrounds (office, circuit board, server racks, network, hex rain, cloud, synth grid, terminal, blue screen) |
| `ciso.js` | the CISO portrait (mood follows the patience meter) and the lines they say |
| `items.js` | the hardware the pieces are drawn as (two devices per shape) and the legacy PCs of zero-day rows |
| `themes.js` | themes, piece and severity colour sets, piece styles |
| `audio.js` | Web Audio engine and synthesised sound effects |
| `music.js` | procedural composer and look-ahead sequencer |
| `input.js` | remappable keyboard with DAS/ARR, gamepads, touch buttons and swipe gestures |
| `settings.js` | settings, key presets and per-difficulty progress in `localStorage` |
| `api.js` | the JSON API client |
| `arcade.js` | detection of and exit to the arcade launcher |
| `rng.js` | seeded random numbers (mulberry32): runs, tunes and backgrounds are reproducible |

The main loop runs on `requestAnimationFrame` with the frame time capped
at 50 ms (the simulation caps a step at 100 ms), so a stalled tab does not
fast-forward. The game pushes events (`spawn`, `move`, `rotate`, `lock`,
`harddrop`, `clear`, `reboot`, `vulnwarn`, `vulndrop`, `vulnland`,
`exploit`, `zerodaywarn`, `zeroday`, `windowlow`, `windowmissed`,
`patience`, `levelclear`, `victory`, `gameover`, …) into a queue that
`main.js` drains once per frame and turns into sounds, rumble,
particles, banners, CISO quotes and HUD updates; the renderer reads the
same events for its animations. Because `game.js` knows nothing about the
browser, the Node tests run it headless, and the title screen's attract
mode is just a game played by the bot.

## Simulation

The board is 10 columns × 20 visible rows, plus 2 hidden rows on top
where patches spawn. A cell is empty, a **patch** cell (shape, reboot
flag), a **vulnerability** (severity, CVE id, exploit timer) or a
**legacy** cell (from zero-days).

* **Pieces** follow the modern guideline: SRS rotation with wall kicks, a
  7-bag randomiser, hold (once per piece), a ghost piece, a lock delay
  that move and rotate reset up to 15 times, soft and hard drop. Each
  piece in the queue may be a **reboot patch** (chance per month × the
  server's `rebootChance`; never two in a row).
* **Vulnerabilities** are announced (`warn` seconds, per difficulty) in a
  free column, preferring low columns, then fall at 26 rows/s and land on
  the stack. A falling one comes to rest on the active piece when it is in
  the way. Their exploit timer is `severity life × month factor ×
  difficulty factor`. When it runs out, the cell is marked exploited, the
  timer restarts at 80 %, the CISO loses patience and a random
  neighbouring patch cell turns into a new vulnerability (lateral
  movement).
* **Locking** collects the rows the piece touched if it was a reboot
  patch, plus every full row. All of them are removed together; the
  `clear` event carries a map from new to old row so that the renderer
  can animate the rest falling into place. Vulnerabilities in the removed
  rows count as patched. A reboot then costs `0.12 % × difficulty × (1 +
  0.25 per extra row)` uptime and freezes the game for 1.15 s.
* **Zero-days** push a legacy row in from the bottom (one gap, one critical
  vulnerability); a filled top row crashes the system.
* **The maintenance window** counts down; at zero an emergency extension
  of 40 s starts and the CISO loses 15 + 10 per extension.
* **Patience** drains by `month drain × difficulty × patienceScale` per
  second, goes up on clears and patched vulnerabilities, down on exploits,
  extensions and reboots below the SLA. At zero the player is fired.
* **The month is done** when the target is reached; `nextLevel()` then
  starts the next month with a clean board and 25 points of patience back.

`Game.result()` is what the client submits: score, month reached, rows,
vulnerabilities patched, reboots, the average uptime over the months
played (hundredths of a percent) and whether December was completed.

## Levels and difficulty

`levels.js` describes each month as data: fall speed, window length,
target, average time between vulnerabilities, severity weights, exploit
time factor, reboot chance, zero-day interval, patience drain and SLA,
plus the scene, palette, music parameters and the tip shown when the
month starts. The tables are in [USAGE.md](USAGE.md#the-twelve-months).

`difficulty.js` holds multipliers on those values (fall speed,
vulnerability rate, exploit time, patience drain, window, reboot cost,
points) and the absolute values for the preview count, lock delay and
warning time. The difficulty curve was tuned by letting the bot play
complete runs at human-like speeds (one move every 0.5–1.2 s) on every
difficulty: Normal and below are winnable at a relaxed pace, Insane needs
quick, clean play. The same runs set the server's `pointsPerSecond`
plausibility bound with a wide margin.

## Rendering and effects

Everything is drawn on one canvas sized to the window in CSS pixels times
the device pixel ratio (capped at 2, or 3 on *High* quality, so a 4K TV
stays fast).

* **Hardware pieces.** Each piece is drawn as a device (`items.js`):
  keyboard or rack server (I), monitor or laptop (O), desk or printer (T),
  network cable or mouse (S), backup tapes or hard disks (Z), motherboard
  or graphics card (L), desktop PC with a phone or hard disk with its
  cables (J). The game picks the variant when the piece enters the queue.
  A device is drawn with canvas paths in cell units into its n×n box,
  turned to the piece's rotation (SRS rotations are rotations about the
  box centre, so the picture turns with the shape) and cached per type,
  variant, rotation, colour and size. The falling piece is blitted whole.
  Locked cells remember their place in the piece (`rot`, `bx`, `by`) and
  each draws its own slice of the picture. Rows can then be cleared out of
  the middle of a device, and the rest of it stays put.
* **Sprites.** Everything else (vulnerabilities, legacy PCs and the
  classic block styles) is also drawn once per colour and cell size into
  an offscreen canvas and then blitted, so a full board costs a few
  hundred `drawImage` calls.
  Vulnerabilities are a bug glyph with a severity colour, a countdown ring
  and, when exploited, a pulsing red glow.
* **Board layer.** The board is drawn into its own canvas first and then
  composited into the rack. That makes the big effects cheap: a **reboot**
  squeezes the board to a line like an old CRT switching off, shows boot
  text and expands it again; an **exploit** tears it into horizontally
  offset glitch slices.
* **Row clears** flash the rows, burst them into particles and let the
  remaining rows fall into place with an eased animation; patched
  vulnerabilities pop up their CVE id and points as floating text.
* **The rack** around the board has status LEDs that follow the state of
  the servers, a hard-drop trail, a danger vignette when the stack is
  high, and an optional CRT scanline overlay.
* **Backgrounds** (`bg.js`) draw their static part once into a layer and
  animate only the moving parts (blinking rack LEDs, packets on a network,
  falling hex, a synthwave grid…). Each month has its own scene and
  palette; global themes override both.
* **Quality** levels reduce particles, glows and background detail;
  *Automatic* starts high (medium on small screens) and steps down when
  the frame rate stays below 40 fps. *Reduce motion* turns off particles,
  screen shake, glitches, the falling-rows animation and the background
  motion.

## Audio and music

`audio.js` synthesises every sound effect with oscillators, noise buffers,
filters and envelopes: moves, rotations, holds, locks, hard drops, line
clears (pitched by the number of rows), a four-row fanfare, combos, the
patched chime, warnings, landings, the exploit alarm, the reboot
power-down and power-up, the window clock tick, zero-day rumble, level
clear, victory, game over and menu sounds.

`music.js` composes a tune for every month from the month's seed and its
root note, mode, tempo, lead sound, drum pattern and chord progression: a
bass line, an arpeggio, a lead motif with a counter-melody, and drums. A
look-ahead scheduler (25 ms timer, 140 ms horizon) plays it with
sample-accurate timing. The **intensity** follows the game: calm on the
title screen, normal while patching, and driving (faster, fuller drums)
when the window is almost closed or the CISO is about to explode.

## Input

`input.js` turns three sources into actions (`left`, `right`, `softDrop`,
`hardDrop`, `rotateCW`, `rotateCCW`, `hold`, `pause`, `music`):

* **Keyboard** with remappable bindings (two keys per action, three
  presets); bindings are matched on `KeyboardEvent.code`, so they follow
  the physical key on any layout. Horizontal movement uses DAS (delay
  before auto-repeat) and ARR (repeat rate), both adjustable.
* **Gamepads** through the Gamepad API (standard mapping), with the same
  auto-repeat; menus navigate with the D-pad, A and B. Reboots, exploits
  and zero-days rumble the pad.
* **Touch**: on-screen buttons (shown automatically on touch devices)
  and/or swipe gestures on the board: drag to move a column at a time, tap
  to rotate, flick down to hard-drop, flick up to hold.

## Responsive layout

The board's cell size is computed from the window. On landscape screens
(laptops, tablets on their side, TVs) the HUD panels stack in a column on
each side of the board; on portrait screens (phones) the main panels form
a strip above the board and the rest a narrow column to its right, with
the touch buttons in one row below. Panel heights are watched with a
`ResizeObserver`, so panels restack when their content changes, and
panels that do not fit are hidden instead of overlapping. Text sizes
follow the cell size, so the HUD scales from a phone to a 4K TV; the HUD
text size setting adjusts it further. Safe-area insets keep everything
clear of notches.

## Arcade launcher integration

Patch Tuesday runs standalone, and it fits
[arcadelauncher](https://github.com/rom/arcadelauncher) without changes:

* **Start**: the launcher starts the binary with `-listen`, `-port` and
  `-data-dir` (see `deploy/arcade/catalog-entry.json`) and waits for
  `/healthz`.
* **In the frame**: `arcade.js` detects the frame (or `?arcade` in the
  URL) and adds a **Back to arcade** entry to the title, pause and game
  over screens. The game reads gamepads itself (`nativeGamepad`).
* **Exit**: *Back to arcade* posts `{source: 'arcade-bridge', type:
  'exit'}` to the launcher's origin, the same message the launcher's
  bridge script sends when the player holds Esc. Opened in its own tab, it
  goes back in the history instead.
* **Scores**: `GET /api/scores?difficulty=all` feeds the Hall of Fame;
  the bridge sees each `POST /api/scores` and refreshes it at once.

See [ARCADE.md](ARCADE.md) for setting it up.

## Tests

* `go test ./...`: configuration precedence and validation, score store,
  tokens and plausibility, HTTP handlers and headers, and the sandbox (in
  a child process).
* `node --test test/web/*.test.mjs`: the game logic headless: twelve
  complete months and six ordered difficulties; pieces, the bag and wall
  kicks; row clears patch vulnerabilities; reboot patches clear their rows
  and cost uptime (more on harder difficulties); exploits spread and anger
  the CISO; firing, crashes, missed windows and month clears; runs are
  reproducible from the seed; bot runs stay within the server's
  plausibility bound; every month has its own tune.

`make test` runs `gofmt`, `go vet` and both suites.
