# Running Patch Tuesday in the arcade launcher

[arcadelauncher](https://github.com/rom/arcadelauncher) is a lobby for
browser games: players pick a name, choose a game from a rail of covers, and
the launcher starts the game on demand, shows it in a frame, maps gamepads,
and collects every game's high scores into a common Hall of Fame. Patch Tuesday is built to drop straight into it.

![Arcade cover](../deploy/arcade/patch-tuesday.jpg)

## Quick start

```bash
git clone https://github.com/rom/arcadelauncher.git
git clone https://github.com/rom/Patch-tuesday.git
Patch-tuesday/scripts/arcade-add.sh arcadelauncher
cd arcadelauncher && make build && make run
```

`arcade-add.sh` adds the catalog entry to `configs/arcade.json`, copies the
cover to `web/img/covers/` and builds the game into
`games/patch-tuesday/patch-tuesday`. Rebuilding the launcher is needed because it
embeds the covers. Options: `-c CONFIG` for another catalog, `-g DIR` for
another games directory, `-n` to skip building the binary, `-f` to replace
an existing entry. Run it again after `git pull` to update the game.

## By hand

1. Add the contents of
   [`deploy/arcade/catalog-entry.json`](../deploy/arcade/catalog-entry.json)
   to the `games` list of the launcher's `configs/arcade.json`.
2. Copy [`deploy/arcade/patch-tuesday.jpg`](../deploy/arcade/patch-tuesday.jpg)
   (960×600) to the launcher's `web/img/covers/`.
3. Install the binary, either with the launcher's build script, which uses
   the entry's `source` block (clone, `make build`, install `bin/patch-tuesday`):

   ```bash
   scripts/build-games.sh patch-tuesday
   ```

   or from a local build: `install -D bin/patch-tuesday ARCADE/games/patch-tuesday/patch-tuesday`.
4. Rebuild and restart the launcher.

## The catalog entry

```json
{
  "id": "patch-tuesday",
  "command": "patch-tuesday",
  "args": ["-listen", "{address}", "-port", "{port}", "-data-dir", "{data}",
           "-trusted-proxies", "127.0.0.1/32,::1/128"],
  "healthPath": "/healthz",
  "nativeGamepad": true,
  "highScores": {
    "paths": ["/api/scores?difficulty=all"],
    "list": "scores", "name": "name", "score": "score", "date": "date",
    "detail": "difficulty",
    "submitPath": "/api/scores"
  },
  "keys": { "up": "ArrowUp", "down": "ArrowDown", "left": "ArrowLeft",
            "right": "ArrowRight", "a": "Space", "b": "KeyZ", "x": "KeyC",
            "y": "KeyX", "start": "KeyP", "select": "Escape" },
  "source": { "repo": "https://github.com/rom/Patch-tuesday",
              "build": "make build", "install": ["bin/patch-tuesday:patch-tuesday"] }
}
```

(abbreviated: the file also has the title, tagline, description, genre,
colour, cover, tags and the controls shown in the lobby.)

| Field | Why |
|-------|-----|
| `args` | the launcher fills in the loopback address, a private port and a per-game data directory; the high scores live there |
| `-trusted-proxies` | the launcher's gateway forwards the player's address in `X-Forwarded-For`; trusting loopback makes the game's rate limit work per player rather than for the whole arcade |
| `healthPath` | the launcher waits for `/healthz` before showing the game |
| `nativeGamepad` | the game reads gamepads itself (stick and D-pad move and soft drop, A or RB rotate clockwise, B rotates back, X, LB or LT hold, Y, D-pad up or RT hard drop, Start pauses, Back toggles the music; reboots and exploits rumble the pad), so the bridge does not translate them into keys |
| `highScores.paths` | `difficulty=all` returns the best scores of all six difficulties in one sorted list; `detail` shows the difficulty next to each entry in the Hall of Fame |
| `highScores.submitPath` | a `POST` there means "round over": the bridge tells the launcher, which then reads the new scores at once |
| `keys` | the arcade's virtual buttons for players without a keyboard: up rotates, A hard-drops, B rotates back, X holds, Y rotates, Start pauses |

Players can enter any name in the game's own Top 10 dialog; the Hall of
Fame shows those names.

## Starting and leaving

* The launcher starts the game on demand and shows it once `/healthz`
  answers; the game has no splash or click-to-start gate, so the title
  screen with its attract demo (a bot patching servers) appears at once. Audio starts on the
  first key, click or button press (a browser rule).
* Inside the frame the game shows **Back to arcade** on the title, pause
  and game over screens. It posts the bridge's own `exit` message to the
  launcher, which closes the game at once. Holding **Esc** (the bridge's
  gesture) works as well; a short Esc press just pauses.
* **Quit to title** inside the arcade does not submit the score: the
  launcher treats every submitted score as "round over" and would return
  to the lobby. Only a real game over (or leaving with *Back to arcade*)
  reports the round.
* The game also shows **Back to arcade** when opened with `?arcade` in
  the URL outside a frame (a launcher that opens games in a tab); there it
  goes back in the browser history.

## How it fits together

```
 browser ──► launcher :8080 (lobby)    ┌──────────────────────────────┐
    │                                  │ patch-tuesday                │
    └─frame─► gateway :8081 ─loopback─►│   -listen 127.0.0.1          │
               • starts the game       │   -port 19xxx                │
               • keeps Host, sets XFF  │   -data-dir data/...         │
               • injects bridge.js     └──────────────────────────────┘
               • frame-ancestors              ▲
              Hall of Fame ───────────────────┘ GET /api/scores?difficulty=all
```

* **Origin and frames.** Each game gets its own origin (port, or
  subdomain in subdomain routing). The gateway keeps the public `Host`
  header, so the game's same-origin check on score submissions passes,
  and it rewrites the game's `frame-ancestors` to the launcher's origin.
  You do not need to set `frameAncestors` yourself.
* **Content Security Policy.** The bridge is an external same-origin
  script (`<script src="/__arcade/bridge.js">`), which the game's strict
  CSP (`script-src 'self'`) allows. The game itself uses no inline code.
* **Sandboxes.** With `sandbox.sandboxGames`, the launcher confines the
  game process (Landlock to its directory and data directory, seccomp,
  rlimits). Patch Tuesday's own sandbox then stacks on top: Landlock rulesets and
  seccomp filters can only narrow what is allowed. Any layer the launcher
  already forbids is logged by Patch Tuesday as skipped; nothing needs configuring.
* **Idle stop.** Add `"idleStop": "30m"` to the entry to stop the game
  when nobody played for a while; the launcher starts it again on the
  next visit. The high scores are on disk, so nothing is lost.

## Running the game outside the launcher

The game can also run as its own service (for example the systemd unit
from [INSTALL.md](INSTALL.md)) and be listed as an external game:

```json
{ "id": "patch-tuesday", "mode": "external", "upstream": "127.0.0.1:8080",
  "healthPath": "/healthz", "highScores": { … }, … }
```

Start it with `-trusted-proxies 127.0.0.1/32,::1/128` so it trusts the
gateway's `X-Forwarded-For`.
