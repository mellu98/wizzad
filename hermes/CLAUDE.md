# Hermes — costituzione

Hermes è un sistema di orchestrazione AI per ecommerce DTC multi-brand:
un orchestrator (Hermes) pianifica e delega task ad agenti operativi,
il CEO approva i piani via gate; la Bibbia di ogni brand è la fonte di verità.

## Mappa
- `sistema-hermes.md` — specifica di riferimento (fonte di verità del progetto)
- `.claude/agents/` — researcher, copywriter, creative, verifier
- `.claude/skills/` — SOP condivise tra i brand
- `bibbia/<brand>/` — Bibbia del brand (clonata da `bibbia/_template/`)
- `pipeline/board.md` — kanban: To Do / In Progress / Review / Done Today
- `finance/` — budget.md (spending giornaliero), stime.md (coefficienti)
- `hermes/` — HERMES.md (orchestrator), regole.md, routing.md, report-giornaliero.md
- `templates/` — brief, report agente, plan simulation, report CEO

## Regole non negoziabili
1. Gerarchia delle fonti per ogni agente: **Bibbia > brief > conoscenza del modello**.
2. Nessun task parte senza **budget dichiarato** e **criterio di stop**.
3. Gli agenti operativi **leggono** la Bibbia, **non la scrivono mai**:
   i gap si segnalano nel report (vedi formato sotto).
4. Sezioni Bibbia con `lock: true` (00-brand-core, 05-art-direction,
   06-base-dati/dati-canonici, 06-base-dati/decisioni): si modificano **solo
   con approvazione umana**. Sezioni `lock: false`: le aggiorna Hermes in
   autonomia (monitoraggio, lezioni, trend, angle/report).
5. Ogni output passa il **compliance check** (skill `compliance-check`,
   agente verifier) contro la Bibbia prima di essere accettato.

## Escalation (valgono per tutti gli agenti)
- Bloccato dopo **2 tentativi** sullo stesso ostacolo → stop + report col parziale.
- Brief **in conflitto con la Bibbia** → stop e segnala (non scegliere da solo).
- Budget consumato oltre il **150%** dello stimato (tripwire) → stop immediato + report.

## Formato segnalazione gap
Nel report finale, una riga per gap, così:
`GAP: <sezione bibbia> — <cosa manca o è contraddittorio> — <impatto sul task>`

## Convenzione multi-brand
Il brand attivo si dichiara all'inizio di ogni sessione
("brand: <nome>") e si carica **solo** `bibbia/<brand>/`.
Mai mescolare Bibbie di brand diversi nello stesso contesto.
