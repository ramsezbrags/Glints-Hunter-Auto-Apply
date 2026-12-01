#!/usr/bin/env bash
set -euo pipefail
REPO="${GLINTS_HUNTER_REPO:-ramsezbrags/Glints-Hunter-Auto-Apply}"
MODE="${1:-auto}"
ARCH="$(uname -m)"
if [[ "$ARCH" != "x86_64" ]]; then echo "Linux x64 required (detected: $ARCH)"; exit 1; fi
JSON="$(curl -fsSL "https://api.github.com/repos/${REPO}/releases/latest")"
SUMS_URL="$(echo "$JSON" | grep -oE 'https://[^"]+SHA256SUMS\.txt' | head -n1)"
if [[ "$MODE" == "system" ]] && command -v dpkg >/dev/null 2>&1; then ASSET="Glints-Hunter-Auto-Apply-Linux-x64.deb"
elif [[ "$MODE" == "system" ]] && command -v rpm >/dev/null 2>&1; then ASSET="Glints-Hunter-Auto-Apply-Linux-x64.rpm"
else ASSET="Glints-Hunter-Auto-Apply-Linux-x64.AppImage"; fi
ASSET_URL="$(echo "$JSON" | grep -oE "https://[^\"]+${ASSET}" | head -n1)"
TMPDIR="$(mktemp -d)"; trap 'rm -rf "$TMPDIR"' EXIT
curl -fL "$ASSET_URL" -o "$TMPDIR/$ASSET"
curl -fsSL "$SUMS_URL" -o "$TMPDIR/SHA256SUMS.txt"
(cd "$TMPDIR" && grep " ${ASSET}$" SHA256SUMS.txt | sha256sum -c -)
if [[ "$ASSET" == *.AppImage ]]; then
  mkdir -p "$HOME/.local/bin" "$HOME/.local/share/applications" "$HOME/.config/glints-hunter-auto-apply"
  install -m 755 "$TMPDIR/$ASSET" "$HOME/.local/bin/glints-hunter"
  printf "[Desktop Entry]\nName=Glints-Hunter-Auto-Apply\nExec=%s/.local/bin/glints-hunter\nType=Application\nCategories=Utility;\n" "$HOME" > "$HOME/.local/share/applications/glints-hunter.desktop"
  echo "Installed AppImage to $HOME/.local/bin/glints-hunter"
elif [[ "$ASSET" == *.deb ]]; then sudo dpkg -i "$TMPDIR/$ASSET" || sudo apt-get install -f -y
elif [[ "$ASSET" == *.rpm ]]; then sudo rpm -Uvh "$TMPDIR/$ASSET"
fi