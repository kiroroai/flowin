#!/bin/bash
# Start the Flowin session server + Cloudflare quick tunnel on this VM.
# Test hosting only: processes die with the VM; profiles/ survive in $HOME.
# Prints the public tunnel URL when ready. Token lives in .token-local.
set -u
cd "$(dirname "$0")"
TOKEN=$(cat .token-local)
CHROME_BIN=${CHROME_BIN:-/home/hatch/browsers/chrome/linux-157.0.8103.78/chrome-linux64/chrome}
CF=${CF:-/home/hatch/workspace/tools/cloudflared}

if ! curl -s --max-time 2 http://127.0.0.1:8787/health >/dev/null; then
  FLOWIN_TOKEN=$TOKEN CHROME_BIN=$CHROME_BIN PORT=8787 nohup node server.js > /tmp/flowin-server.log 2>&1 &
  echo "server started"
fi
if ! pgrep -f "cloudflared tunnel --url http://127.0.0.1:8787" >/dev/null; then
  nohup $CF tunnel --url http://127.0.0.1:8787 --no-autoupdate > /tmp/flowin-tunnel.log 2>&1 &
  echo "tunnel starting"
fi
for i in $(seq 1 30); do
  URL=$(grep -o "https://[a-z0-9-]*\.trycloudflare\.com" /tmp/flowin-tunnel.log | head -1)
  [ -n "$URL" ] && { echo "TUNNEL_URL=$URL"; echo "SESSION_URL=${URL}/?token=${TOKEN}"; exit 0; }
  sleep 2
done
echo "tunnel URL not found yet, check /tmp/flowin-tunnel.log"; exit 1
