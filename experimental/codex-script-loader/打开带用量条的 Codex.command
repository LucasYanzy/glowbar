#!/bin/bash
set -euo pipefail

project_dir="$(cd -- "$(dirname -- "$0")/../.." && pwd)"
loader_dir="$project_dir/.build/codex-script-loader"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"

if ! command -v node >/dev/null 2>&1; then
  printf '%s\n' '需要 Node.js 22 或更新版本。' >&2
  exit 1
fi
if [[ ! -f "$loader_dir/src/cli.mjs" || ! -f "$loader_dir/runtime/scripts/local.xc-usage.composer/manifest.json" ]]; then
  printf '%s\n' '找不到 XC Usage 的本地加载环境。请从项目目录运行此文件。' >&2
  exit 1
fi

case "${1:-}" in
  --check)
    exec node "$loader_dir/src/cli.mjs" doctor --data-dir "$loader_dir/runtime"
    ;;
  '')
    if /usr/bin/pgrep -x -u "$(id -u)" ChatGPT >/dev/null ||
       /usr/bin/pgrep -x -u "$(id -u)" Codex >/dev/null; then
      printf '%s\n' 'ChatGPT 或 Codex 仍在运行。请先用 ⌘Q 退出 App，再双击这个文件。' >&2
      exit 1
    fi
    printf '%s\n' '此次启动会开启仅本机可访问的调试端口。使用期间请保留这个终端窗口。'
    exec node "$loader_dir/src/cli.mjs" run --live --data-dir "$loader_dir/runtime"
    ;;
  *)
    printf '%s\n' '仅支持 --check，或直接在 Finder 中双击。' >&2
    exit 2
    ;;
esac
