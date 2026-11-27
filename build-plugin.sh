#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p dist
bundle="$PWD/dist/XC Usage.mcpb"
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
(cd plugin && /usr/bin/zip -X -q -r "$temp/xc-usage.mcpb" manifest.json server)
/usr/bin/unzip -tq "$temp/xc-usage.mcpb"
/bin/mv "$temp/xc-usage.mcpb" "$bundle"
printf '%s\n' "$bundle"

