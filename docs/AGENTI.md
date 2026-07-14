# Jarvis — Architettura agenti AI

Obiettivo: il brand lavora in autopilot seguendo il piano di scaling.
Gli agenti **propongono**, l'utente **approva** (human-in-the-loop) finché
non viene concessa autonomia con tetto di spesa.

## Principi
1. Gli agenti valgono quanto i dati: prima si chiudono i buchi (WiDrop
   auto-match, Meta reale), poi si delega.
2. Prima advisor (sola lettura), poi executor (con approvazione).
3. Ogni run è tracciata (`agent_runs`) con costo/token; ogni output è
   strutturato in DB, mai testo libero sparso.

## Modello dati (migration 0013)
- `agent_runs` — log esecuzioni (stato, summary, tokens, costo)
- `agent_insights` — insight/alert generati (severity, suggestion, open/…)
- `agent_questions` — domande degli agenti all'utente (dashboard)
- `agent_proposals` — azioni proposte: pending → approved → executed
- `chat_messages` — chat "chiedi al software"
- `ai_usage` — consumo per provider (claude/kie), modello, costo

## Roster
| Agente | Fase | Ruolo | Stato |
|---|---|---|---|
| Analista P&L | 1 | scansiona i dati, trova buchi/anomalie, suggerisce fix | attivo |
| Performance Ads | 2 | ROAS/CPA per campagna, flag perdenti, proposte budget | richiede Meta a livello campagna |
| Orchestratore | 2 | dal piano scaling genera i task settimanali, dispatcha, chiede quando bloccato | dopo il piano nel simulatore |
| Creative KIE | 3 | genera immagini/video dai segnali delle ads vincenti | richiede crediti KIE + approvazione |
| Competitor Intel | 3 | studia ads/landing dei competitor (Meta Ad Library) | scraping esterno |
| Landing Advisor | 3 | analizza LP e conversioni, propone migliorie | accesso LP/analytics |
| Software Advisor | 3 | osserva l'app e i buchi, consiglia dove intervenire sul software | Claude |

## Dashboard = sala di controllo
Homepage: alert (rule-based + insight agenti), stato flussi, agenti al
lavoro (run recenti, domande aperte, proposte in attesa), novità, chat AI.

## Sviluppo (pattern orchestratore)
Il planner (Fable 5) decompone e delega ai worker Sonnet
(`.claude/agents/builder.md`, `explorer.md`) task ben specificati; il
planner fa review, build check, merge. I worker non toccano `main`.
