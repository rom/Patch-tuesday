#!/usr/bin/env bash
# Installs Patch Tuesday as a hardened systemd service.
#
# Usage: sudo scripts/install.sh [-b BINARY] [-e] [-s] [-a] [-c] [-u] [-h]
#   -b BINARY  binary to install (default bin/patch-tuesday; run "make build" first)
#   -e         enable and start the service (and the certificate watcher)
#   -s         build and load the SELinux policy (needs selinux-policy-devel)
#   -a         install and load the AppArmor profile
#   -c         generate a self-signed certificate in /etc/patch-tuesday/tls if none
#              exists (the TLS configuration is then installed)
#   -u         uninstall (keeps /var/lib/patch-tuesday, the high scores, and
#              /etc/patch-tuesday; remove those by hand to delete everything)
#
# What is installed:
#   /usr/local/bin/patch-tuesday                    the server (static binary)
#   /etc/patch-tuesday/patch-tuesday.json                   configuration (never overwritten)
#   /etc/patch-tuesday/tls/                         certificates (scripts/gen-selfsigned.sh,
#                                           scripts/letsencrypt.sh)
#   /etc/systemd/system/patch-tuesday.service       the hardened unit
#   /etc/systemd/system/patch-tuesday-certs-reload.{path,service}
#   /var/lib/patch-tuesday                          high scores (StateDirectory)
#   /var/lib/patch-tuesday-acme                     ACME HTTP-01 webroot
#   /usr/local/share/doc/patch-tuesday              documentation
set -euo pipefail

here=$(cd "$(dirname "$0")/.." && pwd)
bin=$here/bin/patch-tuesday enable=0 selinux=0 apparmor=0 selfsigned=0 uninstall=0
while getopts "b:esacuh" o; do
  case "$o" in
    b) bin=$OPTARG ;;
    e) enable=1 ;;
    s) selinux=1 ;;
    a) apparmor=1 ;;
    c) selfsigned=1 ;;
    u) uninstall=1 ;;
    *) sed -n '2,23p' "$0"; exit 1 ;;
  esac
done
[ "$(id -u)" -eq 0 ] || { echo "run as root (sudo $0)" >&2; exit 1; }
have_systemd=0; [ -d /run/systemd/system ] && have_systemd=1

if [ "$uninstall" = 1 ]; then
  if [ "$have_systemd" = 1 ]; then
    systemctl disable --now patch-tuesday.service patch-tuesday-certs-reload.path 2>/dev/null || true
  fi
  rm -f /etc/systemd/system/patch-tuesday.service /etc/systemd/system/patch-tuesday-certs-reload.path \
        /etc/systemd/system/patch-tuesday-certs-reload.service /usr/local/bin/patch-tuesday \
        /etc/letsencrypt/renewal-hooks/deploy/patch-tuesday.sh
  rm -rf /usr/local/share/doc/patch-tuesday
  [ "$have_systemd" = 1 ] && systemctl daemon-reload
  if command -v semodule >/dev/null && semodule -l 2>/dev/null | grep -qw patch_tuesday; then
    semodule -r patch_tuesday || true
  fi
  if [ -f /etc/apparmor.d/usr.local.bin.patch-tuesday ]; then
    apparmor_parser -R /etc/apparmor.d/usr.local.bin.patch-tuesday 2>/dev/null || true
    rm -f /etc/apparmor.d/usr.local.bin.patch-tuesday
  fi
  echo "Patch Tuesday removed. Kept: /etc/patch-tuesday (configuration, certificates), /var/lib/patch-tuesday (high scores)."
  exit 0
fi

[ -x "$bin" ] || { echo "$bin not found: run 'make build' first or pass -b" >&2; exit 1; }
"$bin" -version

# 1. the service account: no shell, no home, no login
if ! getent group patch-tuesday >/dev/null; then groupadd --system patch-tuesday; fi
if ! getent passwd patch-tuesday >/dev/null; then
  useradd --system --gid patch-tuesday --home-dir /var/lib/patch-tuesday --no-create-home \
          --shell /usr/sbin/nologin --comment "Patch Tuesday" patch-tuesday
fi

# 2. files
install -D -m 0755 -o root -g root "$bin" /usr/local/bin/patch-tuesday
install -d -m 0750 -o root -g patch-tuesday /etc/patch-tuesday
install -d -m 0750 -o root -g patch-tuesday /etc/patch-tuesday/tls
install -d -m 0700 -o patch-tuesday -g patch-tuesday /var/lib/patch-tuesday
install -d -m 0755 -o root -g root /var/lib/patch-tuesday-acme

if [ "$selfsigned" = 1 ] && [ ! -f /etc/patch-tuesday/tls/fullchain.pem ]; then
  "$here/scripts/gen-selfsigned.sh" -o /etc/patch-tuesday/tls "$(hostname -f 2>/dev/null || hostname)" localhost
fi
if [ -f /etc/patch-tuesday/tls/privkey.pem ]; then
  chown root:patch-tuesday /etc/patch-tuesday/tls/privkey.pem /etc/patch-tuesday/tls/fullchain.pem
  chmod 0640 /etc/patch-tuesday/tls/privkey.pem
  chmod 0644 /etc/patch-tuesday/tls/fullchain.pem
fi

if [ ! -f /etc/patch-tuesday/patch-tuesday.json ]; then
  if [ -f /etc/patch-tuesday/tls/fullchain.pem ]; then
    src=$here/configs/patch-tuesday.json      # HTTPS on 8443, redirect + ACME on 8080
  else
    src=$here/configs/patch-tuesday-plain.json # plain HTTP on 8080
  fi
  install -m 0640 -o root -g patch-tuesday "$src" /etc/patch-tuesday/patch-tuesday.json
  echo "installed /etc/patch-tuesday/patch-tuesday.json (from $(basename "$src"))"
else
  echo "keeping existing /etc/patch-tuesday/patch-tuesday.json"
fi

install -d -m 0755 /usr/local/share/doc/patch-tuesday
install -m 0644 "$here"/docs/*.md "$here/README.md" "$here/LICENSE" /usr/local/share/doc/patch-tuesday/
install -m 0644 "$here/configs/patch-tuesday.json" /usr/local/share/doc/patch-tuesday/patch-tuesday.json.example

# 3. systemd
if [ "$have_systemd" = 1 ]; then
  install -m 0644 "$here"/deploy/systemd/patch-tuesday.service \
                  "$here"/deploy/systemd/patch-tuesday-certs-reload.path \
                  "$here"/deploy/systemd/patch-tuesday-certs-reload.service /etc/systemd/system/
  systemctl daemon-reload
fi

# 4. mandatory access control (optional)
if [ "$selinux" = 1 ]; then
  (cd "$here/deploy/selinux" && ./build.sh)
fi
if [ "$apparmor" = 1 ]; then
  install -m 0644 "$here/deploy/apparmor/usr.local.bin.patch-tuesday" /etc/apparmor.d/
  apparmor_parser -r /etc/apparmor.d/usr.local.bin.patch-tuesday
fi

# 5. check and start
runuser -u patch-tuesday -- /usr/local/bin/patch-tuesday -config /etc/patch-tuesday/patch-tuesday.json -check-config
if [ "$enable" = 1 ] && [ "$have_systemd" = 1 ]; then
  systemctl enable --now patch-tuesday.service
  [ -f /etc/patch-tuesday/tls/fullchain.pem ] && systemctl enable --now patch-tuesday-certs-reload.path
  systemctl --no-pager status patch-tuesday.service | head -5 || true
else
  echo "start with: systemctl enable --now patch-tuesday.service"
fi
echo "Done. Check the sandbox with: systemd-analyze security patch-tuesday.service"
