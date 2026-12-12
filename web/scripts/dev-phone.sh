#!/bin/sh
# Dev server reachable from a phone on the same Wi-Fi (`sh scripts/dev-phone.sh prod`: production build). The camera needs HTTPS outside localhost, so this
# makes a throwaway self-signed certificate (nothing is installed in the keychain). On the phone, open
# the printed https:// address and accept the certificate warning once.
set -e
cd "$(dirname "$0")/.."

IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}')"
PORT="${PORT:-3000}"
DIR=.certs
mkdir -p "$DIR"
if [ ! -f "$DIR/dev-cert.pem" ] || [ "$(cat "$DIR/ip" 2>/dev/null)" != "$IP" ]; then
  openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=crowdcut-dev" \
    -keyout "$DIR/dev-key.pem" -out "$DIR/dev-cert.pem" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1${IP:+,IP:$IP}" >/dev/null 2>&1
  echo "$IP" > "$DIR/ip"
fi

echo ""
echo "  On your phone (same Wi-Fi): https://${IP:-<this-mac-ip>}:$PORT"
echo "  Accept the certificate warning once; the camera then works."
echo ""
if [ "$1" = "prod" ]; then
  # Real speed: production build behind an HTTPS proxy (no hot reload; run again after changes).
  npx next build
  exec node scripts/phone-prod.mjs "$PORT" "$DIR/dev-key.pem" "$DIR/dev-cert.pem"
fi
export CROWDCUT_DEV_HOST="$IP"
exec npx next dev -H 0.0.0.0 -p "$PORT" --experimental-https \
  --experimental-https-key "$DIR/dev-key.pem" --experimental-https-cert "$DIR/dev-cert.pem"
