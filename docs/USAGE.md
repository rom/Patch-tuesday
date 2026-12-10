# Usage

* [Playing](#playing)
* [Running the server](#running-the-server)
* [Configuration](#configuration)
* [HTTP API](#http-api)
* [Logs and signals](#logs-and-signals)

## Playing

Open the server's address in a browser (`http://localhost:8080` with the
defaults). Pick a difficulty on the title screen and press **Start
patching**, or choose any unlocked month under **Select month**.

![Patching the dev laptops](images/play.jpg)

It is the second Tuesday of the month and the vendors have shipped their
patches. **Patched hardware** drops into the server rack: keyboards,
rack servers, monitors, laptops, desks, printers, network cables, mice,
backup tapes, hard disks, motherboards, graphics cards, desktop PCs and
smartphones. Each device has the outline of one of the seven
four-cell shapes. **Vulnerabilities** (glowing bug cells with a CVE
number) rain in from above and land on top of the stack. Fit the
hardware together:

![The fourteen devices](images/hardware.jpg)


* **A full row deploys.** It disappears, and every vulnerability in it is
  patched. Clearing two, three or four rows at once, and clearing rows on
  consecutive pieces (a combo), scores more.
* **Reboot pieces** carry a ⟳ mark. When one locks, **every row it
  touches** is cleared, full or not, along with the vulnerabilities in
  them. The catch: the servers restart (the board freezes for a moment)
  and **uptime** goes down. Drop below the month's **SLA** and the CISO
  gets angry.
* **Unpatched vulnerabilities get exploited.** Each one has a timer ring
  (low 60 s, medium 45 s, high 32 s, critical 22 s on Normal, scaled
  per month: generous in January, tight from autumn on). When it runs out the vulnerability is exploited: the CISO
  loses patience, and the attacker moves laterally: a neighbouring patch
  turns into a new vulnerability. Exploited bugs are worth 1.5× when you
  finally patch them.
* **Incoming vulnerabilities** are announced a moment before they drop:
  the column flashes at the top of the board and the threat feed lists the
  CVE. A vulnerability that drops onto a full column goes straight to
  production.
* **Zero-days** (from July): every half minute or so a row of legacy
  systems (old beige PCs) is pushed in from the bottom, with a critical vulnerability and
  one gap in it. The board flashes a warning first.

### Winning and losing

Each month has a **target**: the number of vulnerabilities to patch. Hit
it before the **maintenance window** runs out and the month is done; the
seconds left in the window, staying above the SLA and a calm CISO give
bonus points, and the CISO regains some patience for the next month.

If the window closes first, you get an **emergency extension** of 40
seconds, but the CISO loses a big chunk of patience each time.

The **CISO's patience** drains slowly all the time, faster every month.
Patching calms the CISO (critical vulnerabilities most); exploits,
extensions and missing the SLA cost patience. The portrait shows the mood
and the CISO comments on what you do.

The game ends when

* the CISO runs out of patience (**you're fired**), or
* the stack reaches the top of the rack (**system crash**).

Patch December's mainframe to win. Clearing a month unlocks the next one
for the difficulty you played it on.

### The twelve months

| Month | Environment | Target | Window | Fall speed (rows/s) | Severity mix (L/M/H/C) | Reboot patches | Zero-days | SLA |
|-------|-------------|-------:|-------:|--------------------:|------------------------|---------------:|-----------|----:|
| January | Dev Laptops | 6 | 2:00 | 0.9 | 6/3/1/0 | 5 % | — | 99 % |
| February | Test Lab | 7 | 2:00 | 1.1 | 5/4/1/0 | 5 % | — | 99 % |
| March | Print Servers | 8 | 1:58 | 1.35 | 4/4/2/0.5 | 5 % | — | 99.1 % |
| April | Mail Gateway | 9 | 1:55 | 1.6 | 3/4/3/1 | 6 % | — | 99.2 % |
| May | Intranet Wiki | 10 | 1:55 | 1.9 | 3/4/3/1 | 6 % | — | 99.25 % |
| June | Web Farm | 11 | 1:52 | 2.3 | 2/4/3/1.5 | 6 % | — | 99.3 % |
| July | Domain Controllers | 12 | 1:50 | 2.7 | 2/3/4/2 | 6 % | every ~48 s | 99.4 % |
| August | Database Cluster | 13 | 1:50 | 3.2 | 2/3/4/2 | 7 % | every ~42 s | 99.45 % |
| September | Kubernetes Fleet | 14 | 1:48 | 3.8 | 1/3/4/3 | 7 % | every ~38 s | 99.5 % |
| October | Payment Gateway | 15 | 1:45 | 4.5 | 1/3/4/3 | 7 % | every ~34 s | 99.55 % |
| November | SCADA Plant | 16 | 1:45 | 5.4 | 1/2/4/4 | 7 % | every ~30 s | 99.6 % |
| December | The Mainframe | 18 | 1:45 | 6.5 | 1/2/4/5 | 8 % | every ~26 s | 99.7 % |

The values are for **Normal**. Every month has its own background scene,
colour palette and music.

### Difficulty

| | Super Easy | Easy | Normal | Hard | Super Hard | Insane |
|-|-----------:|-----:|-------:|-----:|-----------:|-------:|
| fall speed | ×0.55 | ×0.75 | ×1 | ×1.3 | ×1.65 | ×2.1 |
| vulnerabilities | ×0.7 | ×0.85 | ×1 | ×1.15 | ×1.3 | ×1.5 |
| time before an exploit | ×1.8 | ×1.35 | ×1 | ×0.8 | ×0.65 | ×0.5 |
| CISO impatience | ×0.4 | ×0.7 | ×1 | ×1.3 | ×1.65 | ×2.1 |
| maintenance window | ×1.5 | ×1.25 | ×1 | ×0.9 | ×0.8 | ×0.7 |
| uptime cost of a reboot | ×0.5 | ×0.75 | ×1 | ×1.25 | ×1.5 | ×2 |
| next patches shown | 5 | 4 | 3 | 3 | 2 | 1 |
| lock delay | 0.8 s | 0.65 s | 0.5 s | 0.45 s | 0.4 s | 0.35 s |
| warning before a drop | 2.0 s | 1.7 s | 1.4 s | 1.2 s | 1.0 s | 0.8 s |
| **points** | ×0.5 | ×0.75 | ×1 | ×1.5 | ×2 | ×3 |

The server operator can scale the window, the CISO's patience and the
reboot chance for everyone (`windowScale`, `patienceScale`,
`rebootChance`, see [Configuration](#configuration)).

### Scoring

All points are multiplied by the month number (1–12) and the difficulty's
points factor.

| What | Points |
|------|-------:|
| 1 / 2 / 3 / 4 rows at once | 100 / 300 / 500 / 800 |
| combo (rows cleared on consecutive patches) | +50 per step |
| row cleared by a reboot patch | 40 |
| vulnerability patched: low / medium / high / critical | 50 / 120 / 250 / 500 |
| … in a combo | +25 % per combo step |
| … after it was exploited | ×1.5 |
| soft drop / hard drop | 1 / 2 per row |
| month done: seconds left in the window | 15 each |
| month done: uptime above the SLA | 500 |
| month done: CISO patience | 5 per percent |

### Controls

| Action | Keyboard (default) | Gamepad | Touch |
|--------|--------------------|---------|-------|
| move left / right | ← → or A D | D-pad, left stick | ◀ ▶ buttons, or swipe |
| soft drop | ↓ or S | D-pad down, stick down | ▼ button |
| hard drop | Space or W | Y, D-pad up, RT | ⤓ button, or flick down |
| rotate clockwise | ↑ or X | A, RB | ⟳ button, or tap |
| rotate counter-clockwise | Z or Q | B | ⟲ button |
| hold (defer a patch) | C or Shift | X, LB, LT | HOLD button, or flick up |
| pause | P or Esc | Start | ❚❚ button |
| music on/off | M | Back / Select | ♪ button |

Moving uses auto-repeat (DAS and ARR, adjustable in the settings). Menus
work with the arrow keys and Enter, the gamepad (D-pad, A, B) or touch.
Gamepads rumble on reboots, exploits and zero-days. Three keyboard layouts
are built in (*Arrows + WASD*, *Guideline Z/X/C*, *Left-handed*), and
every action can be rebound (two keys each).

On phones and tablets the touch buttons appear automatically under the
board; the HUD moves to a strip above it and a narrow column beside it.
Swipe gestures can be used instead of, or together with, the buttons.

![Phone layout](images/phone.jpg)

### Top 10

Each difficulty has its own table, kept by the server. When a game ends
with a score that makes the table, you are asked for a name (remembered for
next time). The Top 10 screen has a tab per difficulty and shows the month
reached, vulnerabilities patched and average uptime.

### Settings

Settings are stored in the browser (`localStorage`), per device.

* **Controls**: key bindings (click a key box and press the new key; Esc
  cancels, Backspace clears), layout presets, auto-repeat delay and rate,
  touch controls (automatic, buttons, swipe gestures, both, off).
* **Display**: theme (*Per environment* uses each month's palette and
  scene; *Datacenter*, *Green terminal*, *Blue screen*, *Synthwave*,
  *Daylight office*, *Solarized* and *High contrast* restyle every
  month), piece style (*Hardware*, the default, or classic blocks: glossy,
  flat, neon outline, retro pixel), effects
  quality (automatic, low, medium, high), ghost patch, grid lines,
  severity letters on vulnerabilities, column warnings, particles, screen
  shake, CRT scanlines, reduce motion, HUD text size.
* **Audio**: music, sound effects, music and effects volume.
* **Game**: difficulty, CISO speech bubbles, player name.

The server sets the starting values (`defaultDifficulty`, `defaultTheme`,
`quality`, `music`, `sounds`); players can change them.

## Running the server

```bash
make build                 # → bin/patch-tuesday (static, client embedded)
./bin/patch-tuesday                # http://localhost:8080/
./bin/patch-tuesday -port 9000     # another port
./bin/patch-tuesday -h             # every option
```

The binary has no run-time dependencies: copy it anywhere and run it. It
creates its data directory (`./data` by default) for the high scores.

Common setups:

```bash
# HTTPS on 8443 with a self-signed certificate
scripts/gen-selfsigned.sh -o certs localhost
./bin/patch-tuesday -port 8443 -tls-cert certs/fullchain.pem -tls-key certs/privkey.pem

# HTTPS on 443, HTTP on 80 redirecting to it and answering ACME challenges
sudo ./bin/patch-tuesday -port 443 -redirect-port 80 -user patch-tuesday \
     -tls-cert /etc/patch-tuesday/tls/fullchain.pem -tls-key /etc/patch-tuesday/tls/privkey.pem \
     -acme-webroot /var/lib/patch-tuesday-acme -data-dir /var/lib/patch-tuesday

# behind a reverse proxy (nginx, Caddy, Traefik) on the same host
./bin/patch-tuesday -listen 127.0.0.1 -port 8080 -trusted-proxies 127.0.0.1/32,::1/128

# development: serve web/ from disk, all levels unlocked, debug log
make dev
```

For a permanent installation as a hardened service see
[INSTALL.md](INSTALL.md).

## Configuration

Every option can be given in four ways. Later sources override earlier ones:

1. the built-in **defaults**,
2. a **JSON file** given with `-config FILE` (or `PATCH_TUESDAY_CONFIG=FILE`),
3. **environment variables** `PATCH_TUESDAY_*`,
4. **command line flags**.

```bash
patch-tuesday -config /etc/patch-tuesday/patch-tuesday.json                  # file
PATCH_TUESDAY_PORT=9000 patch-tuesday -config /etc/patch-tuesday/patch-tuesday.json  # env overrides the file
patch-tuesday -config /etc/patch-tuesday/patch-tuesday.json -port 9001       # flag overrides both
patch-tuesday -config /etc/patch-tuesday/patch-tuesday.json -print-config    # show the result
patch-tuesday -config /etc/patch-tuesday/patch-tuesday.json -check-config    # validate and exit
```

Formats:

* durations: Go syntax, for example `500ms`, `10s`, `5m`, `1h30m`;
* booleans: `true`/`false` (also `1`/`0`); a bare flag such as
  `-unlock-all` means true, and `-landlock=false` turns an option off;
* lists (`trustedProxies`, `frameAncestors`): JSON arrays in the file,
  comma-separated in flags and environment variables.

In the JSON file, unknown fields are errors (typos do not go unnoticed),
and relative paths are resolved against the file's directory.
[`configs/patch-tuesday.json`](../configs/patch-tuesday.json) is a complete example for
HTTPS; [`configs/patch-tuesday-plain.json`](../configs/patch-tuesday-plain.json) a minimal
one for plain HTTP.

### Options

| Flag | JSON field | Environment | Default | Description |
|------|------------|-------------|---------|-------------|
| `-listen` | `listen` | `PATCH_TUESDAY_LISTEN` |  | address to listen on (empty = all interfaces) |
| `-port` | `port` | `PATCH_TUESDAY_PORT` | `8080` | TCP port (HTTP, or HTTPS when a certificate is configured) |
| `-data-dir` | `dataDir` | `PATCH_TUESDAY_DATA_DIR` | `data` | directory for the high scores |
| `-static-dir` | `staticDir` | `PATCH_TUESDAY_STATIC_DIR` |  | serve the web client from this directory instead of the embedded copy |
| `-log-level` | `logLevel` | `PATCH_TUESDAY_LOG_LEVEL` | `info` | debug, info, warn or error |
| `-log-format` | `logFormat` | `PATCH_TUESDAY_LOG_FORMAT` | `text` | text or json |
| `-access-log` | `accessLog` | `PATCH_TUESDAY_ACCESS_LOG` | `false` | log every HTTP request |
| `-trusted-proxies` | `trustedProxies` | `PATCH_TUESDAY_TRUSTED_PROXIES` |  | comma separated CIDRs whose X-Forwarded-* headers are trusted |
| `-frame-ancestors` | `frameAncestors` | `PATCH_TUESDAY_FRAME_ANCESTORS` |  | comma separated origins allowed to embed the game in a frame |
| `-read-timeout` | `readTimeout` | `PATCH_TUESDAY_READ_TIMEOUT` | `10s` | HTTP read timeout |
| `-write-timeout` | `writeTimeout` | `PATCH_TUESDAY_WRITE_TIMEOUT` | `30s` | HTTP write timeout |
| `-idle-timeout` | `idleTimeout` | `PATCH_TUESDAY_IDLE_TIMEOUT` | `2m0s` | HTTP keep-alive idle timeout |
| `-shutdown-timeout` | `shutdownTimeout` | `PATCH_TUESDAY_SHUTDOWN_TIMEOUT` | `10s` | grace period for open requests on shutdown |
| `-max-header-bytes` | `maxHeaderBytes` | `PATCH_TUESDAY_MAX_HEADER_BYTES` | `16384` | maximum size of request headers |
| `-tls-cert` | `tls.certFile` | `PATCH_TUESDAY_TLS_CERT` |  | PEM certificate (chain) file; enables HTTPS |
| `-tls-key` | `tls.keyFile` | `PATCH_TUESDAY_TLS_KEY` |  | PEM private key file |
| `-redirect-port` | `tls.redirectPort` | `PATCH_TUESDAY_REDIRECT_PORT` | `0` | plain HTTP port that redirects to HTTPS and answers ACME challenges (0 = off) |
| `-public-port` | `tls.publicPort` | `PATCH_TUESDAY_PUBLIC_PORT` | `0` | HTTPS port clients use, for redirects, when port forwarding maps it to port (0 = port) |
| `-acme-webroot` | `tls.acmeWebroot` | `PATCH_TUESDAY_ACME_WEBROOT` |  | directory with .well-known/acme-challenge/ (certbot --webroot) |
| `-hsts` | `tls.hsts` | `PATCH_TUESDAY_HSTS` | `true` | send Strict-Transport-Security over HTTPS |
| `-tls-reload-interval` | `tls.reloadInterval` | `PATCH_TUESDAY_TLS_RELOAD_INTERVAL` | `5m0s` | how often to check the certificate files for changes (0 = only on SIGHUP) |
| `-user` | `hardening.user` | `PATCH_TUESDAY_USER` |  | when started as root: user to switch to after binding |
| `-group` | `hardening.group` | `PATCH_TUESDAY_GROUP` |  | when started as root: group to switch to (default: the user's group) |
| `-no-new-privs` | `hardening.noNewPrivs` | `PATCH_TUESDAY_NO_NEW_PRIVS` | `true` | set PR_SET_NO_NEW_PRIVS |
| `-drop-caps` | `hardening.dropCapabilities` | `PATCH_TUESDAY_DROP_CAPS` | `true` | drop all Linux capabilities after binding |
| `-landlock` | `hardening.landlock` | `PATCH_TUESDAY_LANDLOCK` | `true` | confine file system and network access with Landlock |
| `-seccomp` | `hardening.seccomp` | `PATCH_TUESDAY_SECCOMP` | `true` | install the seccomp system call filter |
| `-strict-hardening` | `hardening.strict` | `PATCH_TUESDAY_STRICT_HARDENING` | `false` | refuse to start if a hardening layer is unavailable |
| `-max-file-size` | `hardening.maxFileSize` | `PATCH_TUESDAY_MAX_FILE_SIZE` | `67108864` | RLIMIT_FSIZE in bytes (0 = unchanged) |
| `-scores-per-table` | `scores.perTable` | `PATCH_TUESDAY_SCORES_PER_TABLE` | `10` | entries kept per difficulty |
| `-min-round` | `scores.minRound` | `PATCH_TUESDAY_MIN_ROUND` | `3s` | shortest accepted round |
| `-max-round` | `scores.maxRound` | `PATCH_TUESDAY_MAX_ROUND` | `6h0m0s` | how long a round token stays valid |
| `-points-per-second` | `scores.pointsPerSecond` | `PATCH_TUESDAY_POINTS_PER_SECOND` | `6000` | plausibility bound for scores |
| `-rate-limit` | `rateLimit.perMinute` | `PATCH_TUESDAY_RATE_LIMIT` | `30` | API writes per minute and client address |
| `-rate-burst` | `rateLimit.burst` | `PATCH_TUESDAY_RATE_BURST` | `10` | burst size of the rate limit |
| `-title` | `game.title` | `PATCH_TUESDAY_TITLE` | `Patch Tuesday` | title shown in the browser |
| `-default-difficulty` | `game.defaultDifficulty` | `PATCH_TUESDAY_DEFAULT_DIFFICULTY` | `normal` | super-easy, easy, normal, hard, super-hard, insane |
| `-default-theme` | `game.defaultTheme` | `PATCH_TUESDAY_DEFAULT_THEME` | `auto` | auto, datacenter, terminal, bluescreen, synthwave, daylight, solarized, contrast |
| `-quality` | `game.quality` | `PATCH_TUESDAY_QUALITY` | `auto` | default graphics quality: auto, low, medium, high |
| `-attract-mode` | `game.attractMode` | `PATCH_TUESDAY_ATTRACT_MODE` | `true` | a bot plays a demo behind the title screen |
| `-unlock-all` | `game.unlockAll` | `PATCH_TUESDAY_UNLOCK_ALL` | `false` | make every level selectable from the start |
| `-music` | `game.music` | `PATCH_TUESDAY_MUSIC` | `true` | background music on by default |
| `-sounds` | `game.sounds` | `PATCH_TUESDAY_SOUNDS` | `true` | sound effects on by default |
| `-window-scale` | `game.windowScale` | `PATCH_TUESDAY_WINDOW_SCALE` | `1` | maintenance window length multiplier (0.25–4) |
| `-patience-scale` | `game.patienceScale` | `PATCH_TUESDAY_PATIENCE_SCALE` | `1` | how fast the CISO loses patience, multiplier (0.25–4) |
| `-reboot-chance` | `game.rebootChance` | `PATCH_TUESDAY_REBOOT_CHANCE` | `1` | how often a patch needs a reboot, multiplier (0–4, 0 = never) |

Action flags (command line only):

| Flag | Effect |
|------|--------|
| `-config FILE` | read the JSON configuration file (also `PATCH_TUESDAY_CONFIG`) |
| `-check-config` | validate the configuration (including the certificate and the data directory) and exit |
| `-print-config` | print the effective configuration as JSON and exit |
| `-version` | print the version and exit |
| `-h` | list all options |

Notes on some options:

* **`trustedProxies`**: only requests from these networks may set the
  client address with `X-Forwarded-For` (used for the rate limit and the
  log). Set it when a reverse proxy or the arcade launcher is in front;
  leave it empty otherwise.
* **`frameAncestors`**: origins that may show the game in an `<iframe>`, for
  example `https://arcade.example.com`. The default allows only the game's
  own origin.
* **`hardening.*`**: see [SECURITY.md](SECURITY.md). All layers are on by
  default. `user`/`group` only matter when the server is started as root.
* **`scores.minRound`, `scores.pointsPerSecond`**: the plausibility checks
  for submitted scores. The defaults suit the game; raise
  `pointsPerSecond` only if you change the scoring.

## HTTP API

All responses are JSON. Write requests (`POST`) must send
`Content-Type: application/json`, come from the game's own origin, stay
under 4 KiB and are rate limited per client (`rateLimit`). Errors look like
`{"error": "unknown difficulty"}`.

### `GET /healthz`

`200 ok` while the server runs. For load balancers, systemd and the arcade
launcher.

### `GET /api/config`

The options the client needs:

```json
{"title":"Patch Tuesday","version":"1.0.0","levels":12,"perTable":10,
 "difficulties":["super-easy","easy","normal","hard","super-hard","insane"],
 "defaultDifficulty":"normal","defaultTheme":"auto","quality":"auto",
 "attractMode":true,"unlockAll":false,"music":true,"sounds":true,
 "windowScale":1,"patienceScale":1,"rebootChance":1}
```

### `GET /api/scores?difficulty=D&limit=N`

One Top list. `D` is a difficulty, or `all` for every difficulty merged and
sorted by score; `limit` cuts the list (default: `perTable`, with `all`
six times that).

```json
{"difficulty":"insane","scores":[
  {"name":"Ada","score":391500,"level":12,"difficulty":"insane",
   "lines":212,"patched":171,"reboots":9,"uptime":9962,"completed":true,
   "date":"2026-12-09T14:41:31Z"}]}
```

### `GET /api/scores/tables`

All lists at once: `{"difficulties":[...],"tables":{"easy":[...],...}}`.

### `POST /api/round`

Called by the client when a round starts.

```json
→ {"difficulty":"normal","level":1}
← {"token":"…"}
```

### `POST /api/scores`

Called when a round ends.

```json
→ {"name":"Ada","score":12345,"level":7,"difficulty":"normal",
   "lines":48,"patched":51,"reboots":3,"uptime":9941,"completed":false,"token":"…"}
← 201 {"accepted":true,"rank":3,"difficulty":"normal","scores":[…]}
```

`rank` is the 1-based position, or 0 with status 200 when the score did not
make the list. `uptime` is the average uptime of the months played, in hundredths of a
percent (9941 = 99.41 %). `completed` (December, level 12, was patched) is
left out when false. A missing, reused, expired or foreign token, or an
implausible score, is answered with `422`; a bad name or difficulty with
`400`; too many requests with `429`.

## Logs and signals

The server logs to standard error, as text or JSON (`logFormat`), at
`logLevel`. `accessLog` adds one line per request. Start-up logs the
effective listeners, the certificate and every hardening layer applied or
skipped.

| Signal | Effect |
|--------|--------|
| `SIGHUP` | reload the TLS certificate and key (no connections are dropped) |
| `SIGINT`, `SIGTERM` | graceful shutdown: stop accepting, finish open requests (`shutdownTimeout`) |

The exit code is `0` after a normal shutdown and `1` on any error (bad
option or configuration, port in use, unreadable certificate, a hardening
layer missing with `strict`); the reason is printed on standard error.
