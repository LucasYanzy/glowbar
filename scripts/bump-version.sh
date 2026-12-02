#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
exec node scripts/bump-version.mjs "$@"
