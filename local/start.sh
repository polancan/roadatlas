#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo "Nainstalujte Node.js 24 LTS a npm (https://nodejs.org/)." >&2; exit 1
fi
node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' || { echo "Potřebujete Node.js 22.13 nebo novější."; exit 1; }
if [[ ! -f node_modules/miniflare/package.json || ! -f .runtime-v11-ready ]]; then
  echo "Instaluji lokální runtime; poprvé je potřeba internet."
  npm ci --no-audit --no-fund
  echo OK > .runtime-v11-ready
fi
exec node local-server.mjs "$@"
