#!/usr/bin/env bash
# Sobe um túnel público (Cloudflare) e o servidor apontando para ele.
# Uso: npm run tunnel   (Ctrl+C encerra os dois)
set -euo pipefail
cd "$(dirname "$0")/.."

command -v cloudflared >/dev/null || { echo "Instale o cloudflared: brew install cloudflared"; exit 1; }
[ -f .env ] || { echo "Crie o .env: cp .env.example .env"; exit 1; }
[ -d node_modules ] || npm install

PORT=$(grep -E '^PORT=' .env | cut -d= -f2 || true)
PORT=${PORT:-3000}
LOG=$(mktemp -t vonix-tunnel)

cloudflared tunnel --no-autoupdate --url "http://localhost:${PORT}" >"$LOG" 2>&1 &
TUNNEL_PID=$!
trap 'kill $TUNNEL_PID 2>/dev/null; rm -f "$LOG"' EXIT

URL=""
for _ in $(seq 1 60); do
  URL=$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOG" | head -1 || true)
  [ -n "$URL" ] && break
  sleep 0.5
done
[ -n "$URL" ] || { echo "O túnel não subiu:"; cat "$LOG"; exit 1; }

echo
echo "================================================================"
echo " URL para o bloco Agente de IA:"
echo "   ${URL}/vonix-ai-integration"
echo "================================================================"
echo

# A variável do ambiente tem prioridade sobre a do .env
PUBLIC_BASE_URL="$URL" node --env-file-if-exists=.env src/index.js
