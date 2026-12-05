#!/usr/bin/env bash
# Lancia il motore della tappa 1 (scripts/motore.ts) contro il Supabase LOCALE.
#
#   bash scripts/motore/esegui.sh <comando> [opzioni]          prova finta
#   bash scripts/motore/esegui.sh <comando> --vero [opzioni]   motori veri
#
# Il finto gira dentro sandbox-exec con la rete in uscita chiusa: passa solo il
# loopback (Supabase locale), quindi nessun fornitore è raggiungibile nemmeno
# per sbaglio. Il vero apre la rete, e rete.ts lascia passare solo Kie,
# ElevenLabs e Claude.
#
# In entrambi i casi l'ambiente parte vuoto (env -i): niente variabili del
# terminale, niente .env, l'unico database è quello locale.

set -euo pipefail

DASHBOARD="$(cd "$(dirname "$0")/../.." && pwd)"
RADICE="$(cd "$DASHBOARD/.." && pwd)"
URL="http://127.0.0.1:54321"

K="$(cd "$RADICE" && supabase status -o json 2>/dev/null | jq -r '.SERVICE_ROLE_KEY // empty')" || true
if [ -z "${K:-}" ]; then
  echo "Il Supabase locale è spento: lancia «supabase start» dalla radice del repo." >&2
  exit 1
fi

VERO=0
for a in "$@"; do
  if [ "$a" = "--vero" ]; then VERO=1; fi
done

AMBIENTE=(env -i "HOME=$HOME" "PATH=$PATH" "SUPABASE_URL=$URL" "SUPABASE_SERVICE_ROLE_KEY=$K")
if [ -n "${MOTORE_CARTELLA:-}" ]; then AMBIENTE+=("MOTORE_CARTELLA=$MOTORE_CARTELLA"); fi
# il montaggio della ripresa unica usa Python, Playwright e Chrome del Mac: percorsi diversi si dicono qui
for v in MOTORE_PYTHON MOTORE_PLAYWRIGHT MOTORE_CHROME; do
  if [ -n "${!v:-}" ]; then AMBIENTE+=("$v=${!v}"); fi
done

cd "$DASHBOARD"
TSX="$DASHBOARD/node_modules/.bin/tsx"
if [ ! -x "$TSX" ]; then
  echo "Manca tsx in node_modules: lancia «npm install» in dashboard/." >&2
  exit 1
fi
COMANDO=("$TSX" --conditions=react-server --tsconfig tsconfig.json scripts/motore.ts "$@")

if [ "$VERO" = 1 ]; then
  exec "${AMBIENTE[@]}" "${COMANDO[@]}"
fi
exec sandbox-exec -p '(version 1)(allow default)(deny network-outbound)(allow network-outbound (remote ip "localhost:*"))(allow network-outbound (remote unix-socket))' \
  "${AMBIENTE[@]}" "${COMANDO[@]}"
