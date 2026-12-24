# Patch Tuesday

A falling-block puzzle for sysadmins. Vulnerabilities rain onto your
servers while patched hardware drops into the rack: keyboards, monitors,
laptops, printers, network cables, mice, backup tapes, hard disks,
motherboards, graphics cards, desks and smartphones. Fit the pieces
together: every full row deploys the patches in it and fixes the
vulnerabilities inside. Do it before the maintenance window closes. Some
pieces need a **reboot**: they
clear every row they touch, full or not, but cost uptime. Unpatched bugs
get exploited and spread to their neighbours, zero-days push legacy
systems up from below, and the CISO's patience runs out a little more
every second.

![Patch Tuesday](docs/images/play.jpg)

* **12 levels**, one Patch Tuesday a month, from January's dev laptops
  to December's mainframe. Each has its own scene, palette and music.
* **Six difficulties**: Super Easy, Easy, Normal, Hard, Super Hard,
  Insane.
* **Top 10** per difficulty, kept by the server, with signed round
  tokens and plausibility checks.
* **Looks and sounds good**: glossy sprites, CRT-style reboots, glitching
  exploits, particles, animated backgrounds, a CISO whose mood you can
  see, synthesised sound effects and a procedural tune per month.
* **Settings**: key bindings and presets, DAS/ARR, eight themes, hardware
  or four classic block styles, effects quality, accessibility options, volumes.
* **English and Swedish**: follows the browser, or pick a flag in the top
  right corner.
* **Responsive**: phones (touch buttons or swipe gestures), tablets,
  desktops and 4K TVs; keyboard, gamepad and touch.
* **One static Go binary** with the client embedded. Port, TLS and every
  option configurable by flag, environment variable or JSON file.
* **Hardened**: Landlock, seccomp, dropped capabilities, no_new_privs and
  rlimits in the process; a sandboxed systemd unit; SELinux and AppArmor
  policies; scripts for self-signed and Let's Encrypt certificates.
* Plugs into [arcadelauncher](https://github.com/rom/arcadelauncher):
  starts on demand, feeds the Hall of Fame and exits back to the lobby.

## Quick start

Needs Go 1.24+ and `make`.

```bash
make build
./bin/patch-tuesday
```

Then open <http://localhost:8080>. Other ports and options:

```bash
./bin/patch-tuesday -port 9000
./bin/patch-tuesday -config configs/patch-tuesday-plain.json
./bin/patch-tuesday -h
```

HTTPS with a self-signed certificate:

```bash
scripts/gen-selfsigned.sh -o certs localhost
./bin/patch-tuesday -port 8443 -tls-cert certs/fullchain.pem -tls-key certs/privkey.pem
```

Or with Let's Encrypt (`scripts/letsencrypt.sh -h` for the options):

```bash
sudo scripts/letsencrypt.sh -d game.example.com -m you@example.com
```

Install as a hardened systemd service (as root):

```bash
make build && sudo scripts/install.sh -c -e
```

## How to play

| | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Move | ← → or A D | D-pad, left stick | ◀ ▶, or swipe |
| Soft drop | ↓ or S | D-pad down | ▼ |
| Hard drop | Space or W | Y, RT | ⤓, or flick down |
| Rotate | ↑ X / Z Q | A, RB / B | ⟳ ⟲, or tap |
| Hold | C or Shift | X, LB | HOLD, or flick up |
| Pause | P or Esc | Start | ❚❚ |
| Music | M | Back | ♪ |

Patch the month's target number of vulnerabilities before the window
closes. Keep uptime above the SLA, and don't let the CISO run out of
patience or the stack reach the top. Full rules, scoring and the month
list are in [docs/USAGE.md](docs/USAGE.md).

![Phone layout](docs/images/phone.jpg)

## Documentation

* [docs/USAGE.md](docs/USAGE.md): playing, controls, settings, every
  configuration option, the HTTP API
* [docs/INSTALL.md](docs/INSTALL.md): building, systemd, TLS certificates
  (self-signed and Let's Encrypt), ports, reverse proxies, SELinux and
  AppArmor
* [docs/DESIGN.md](docs/DESIGN.md): architecture, server, simulation,
  rendering, audio and music, input, layout
* [docs/SECURITY.md](docs/SECURITY.md): the hardening layers in detail
* [docs/ARCADE.md](docs/ARCADE.md): running Patch Tuesday in the arcade
  launcher

## Development

```bash
make dev    # serve web/ from disk, all levels unlocked
make test   # gofmt, go vet, Go tests, Node tests for the game logic
make help   # all targets
```

Add `?autoplay` to the URL to let the bot play the real game.

## Licence

GPL-3.0, see [LICENSE](LICENSE). The bundled fonts (Orbitron, Inter) are
under the SIL Open Font License; see `web/fonts/`.
