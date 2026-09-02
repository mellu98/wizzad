#!/usr/bin/env bash
#
# Il cancello: tutto quello che deve essere verde prima di un commit.
#
#     npm run verifica            (da dashboard/)
#     VERIFICA_BUILD=0 npm run verifica   solo prove, tipi e confine (senza build)
#
# È nato da un errore vero: un commit è partito con una prova rossa perché
# l'exit code era nascosto da `| tail`, e il tentativo di correggere con
# `pipefail` + `grep -q` ha rotto la build in un'altra pipe. Da qui le regole:
#
#   - ogni passo gira DA SOLO, senza pipe: l'exit code che si legge è il suo;
#   - l'output va in un file (.verifica/<passo>.log) e in pagina si vede solo
#     l'ultima riga — il verdetto — o la coda del log quando è rosso;
#   - la verità è l'exit code, non la frase «tutte passate»: una prova che
#     stampa verde ed esce 1 è rossa, una che esce 0 senza scrivere niente è
#     sospetta e viene segnata come tale;
#   - il cancello NON si ferma al primo rosso: li elenca tutti, poi esce 1.
#     Fermarsi al primo nasconde il secondo, e si scopre al commit dopo.
#
# Il pre-commit (.githooks/pre-commit, attivato con
# `git config core.hooksPath .githooks`) chiama questo script: un commit passa
# solo se tutto è verde. `--no-verify` esiste, e va scritto a mano: è l'unico
# modo di saltare il cancello, e si vede nel comando.
set -u
cd "$(dirname "$0")/.." || exit 2   # dashboard/

LOG=.verifica
mkdir -p "$LOG"
rm -f "$LOG"/*.log

falliti=()
sospetti=()
passati=0
inizio=$(date +%s)

# passo <nome> <comando...>
# Esegue il comando con stdout+stderr su file, senza pipe, e legge l'exit code.
# MUTO_OK=1 passo …  ammette un passo che esce 0 senza scrivere niente:
# vale per tsc, che tace quando i tipi tornano. Le prove no: stampano sempre
# il verdetto, e una prova muta è una prova che non è girata.
passo() {
  local nome=$1; shift
  local muto_ok="${MUTO_OK:-0}"
  local log="$LOG/$nome.log"
  local t0 t1 rc ultima
  t0=$(date +%s)
  timeout 900 "$@" >"$log" 2>&1
  rc=$?
  t1=$(date +%s)
  ultima=$(tail -n 1 "$log" 2>/dev/null | cut -c1-72)
  if [ "$rc" -eq 0 ]; then
    if [ ! -s "$log" ] && [ "$muto_ok" != "1" ]; then
      printf '  ??   %-28s %3ss  esce 0 ma non ha scritto niente\n' "$nome" "$((t1 - t0))"
      sospetti+=("$nome")
    else
      printf '  ok   %-28s %3ss  %s\n' "$nome" "$((t1 - t0))" "$ultima"
      passati=$((passati + 1))
    fi
  else
    if [ "$rc" -eq 124 ]; then
      printf '  KO   %-28s %3ss  TIMEOUT (900s) — %s\n' "$nome" "$((t1 - t0))" "$log"
    else
      printf '  KO   %-28s %3ss  exit %s — %s\n' "$nome" "$((t1 - t0))" "$rc" "$log"
    fi
    tail -n 12 "$log" | sed 's/^/         │ /'
    falliti+=("$nome")
  fi
}

echo "── Prove pure (scripts/prova-*.ts)"
n_prove=0
for f in scripts/prova-*.ts; do
  n_prove=$((n_prove + 1))
  passo "$(basename "$f" .ts)" npx tsx "$f"
done
if [ "$n_prove" -eq 0 ]; then
  echo "  KO   nessuna prova trovata: il glob non ha agganciato niente"
  falliti+=("prove-assenti")
fi

echo "── Tipi"
MUTO_OK=1 passo tsc npx tsc --noEmit

echo "── Confine fra tenant"
passo audit-tenant python3 ../scripts/audit-tenant.py

if [ "${VERIFICA_BUILD:-1}" = "1" ]; then
  echo "── Build"
  passo build npm run build
else
  echo "── Build: saltata (VERIFICA_BUILD=0) — NON è una verifica completa"
fi

fine=$(date +%s)
echo
echo "── Verdetto  ($((fine - inizio))s)"
echo "   passati: $passati · sospetti: ${#sospetti[@]} · falliti: ${#falliti[@]}"
if [ "${#sospetti[@]}" -gt 0 ]; then
  echo "   sospetti: ${sospetti[*]}"
fi
if [ "${#falliti[@]}" -gt 0 ]; then
  echo "   FALLITI:  ${falliti[*]}"
  echo "   ROSSO — non si committa. I log stanno in $LOG/."
  exit 1
fi
if [ "${#sospetti[@]}" -gt 0 ]; then
  echo "   ROSSO — un passo muto non è un passo verde."
  exit 1
fi
if [ "${VERIFICA_BUILD:-1}" != "1" ]; then
  echo "   VERDE PARZIALE — la build non è stata eseguita."
  exit 0
fi
echo "   VERDE — si può committare."
exit 0
