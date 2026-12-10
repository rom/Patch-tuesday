#!/usr/bin/env bash
# Builds and installs the SELinux policy module for Patch Tuesday, labels
# its files and its ports. Run as root on an SELinux system (Fedora, RHEL,
# CentOS Stream, Rocky, Alma) after scripts/install.sh.
#
# Usage: deploy/selinux/build.sh [PORT...]      (default ports: 8080 8443)
# Needs: selinux-policy-devel (make, checkmodule), policycoreutils-python-utils (semanage)
set -euo pipefail
cd "$(dirname "$0")"
[ "$(id -u)" -eq 0 ] || { echo "run as root" >&2; exit 1; }
command -v semodule >/dev/null || { echo "SELinux tools not found" >&2; exit 1; }
[ -f /usr/share/selinux/devel/Makefile ] || { echo "install selinux-policy-devel" >&2; exit 1; }

ports=("$@")
[ ${#ports[@]} -gt 0 ] || ports=(8080 8443)

make -f /usr/share/selinux/devel/Makefile patch_tuesday.pp
semodule -i patch_tuesday.pp

for p in "${ports[@]}"; do
  case "$p" in *[!0-9]*) echo "bad port $p" >&2; exit 1 ;; esac
  # http_port_t already covers 80/443/8080/8443 on most systems; a port
  # can only have one type, so modify when it is defined already.
  if semanage port -l | awk '{print $NF}' | tr ',' '\n' | grep -qx "$p"; then
    echo "port $p already has a type: $(semanage port -l | grep -w "$p" | awk '{print $1}' | head -1) (patch_tuesday_t may bind http_port_t)"
  else
    semanage port -a -t patch_tuesday_port_t -p tcp "$p"
  fi
done

restorecon -Rv /usr/local/bin/patch-tuesday /etc/patch-tuesday /var/lib/patch-tuesday 2>/dev/null || true
[ -d /var/lib/patch-tuesday-acme ] && restorecon -Rv /var/lib/patch-tuesday-acme
echo "SELinux module patch_tuesday installed. Restart the service: systemctl restart patch-tuesday"
echo "Check denials with: ausearch -m AVC -ts recent -c patch-tuesday"
