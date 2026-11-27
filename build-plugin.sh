#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p dist
bundle="$PWD/dist/Glowbar.mcpb"
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
(cd plugin && /usr/bin/zip -X -q -r "$temp/glowbar.mcpb" manifest.json server)
/usr/bin/unzip -tq "$temp/glowbar.mcpb"
/bin/mv "$temp/glowbar.mcpb" "$bundle"
printf '%s\n' "$bundle"

