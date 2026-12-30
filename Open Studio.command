#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ -x "$HOME/.local/share/fnm/node-versions/v22.22.1/installation/bin/node" ]]; then
  export PATH="$HOME/.local/share/fnm/node-versions/v22.22.1/installation/bin:$PATH"
fi
if [[ ! -x node_modules/.bin/wrangler ]]; then npm ci --no-audit --no-fund; fi
url="http://127.0.0.1:4317/"
if curl -fsS "$url" 2>/dev/null | grep -q '<title>Appgardn Studio</title>'; then
  open "$url"
  exit 0
fi
export PORT=4317
node scripts/studio.mjs &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for n in {1..50}; do
  if curl -fsS "$url" 2>/dev/null | grep -q '<title>Appgardn Studio</title>'; then
    open "$url"
    break
  fi
  sleep 0.1
done
wait "$pid"
