# Jarvis — regole per Claude Code

## Cos'è
Tracker P&L multi-brand per store DTC italiani (carta + contrassegno/COD).
Supabase = unica fonte di verità. Il P&L è calcolato SOLO dalle view.

## Regole ferree
1. MAI hardcodare un costo. I costi stanno in `cost_rules` (con valid_from).
2. MAI scrivere valori calcolati in tabella. Nuove metriche = nuove view.
3. Ogni ingestione deve essere idempotente (upsert su chiave naturale).
4. Ogni modifica allo schema = nuovo file in supabase/migrations/,
   mai modificare migration già applicate.
5. Ogni fonte esterna deve avere il fallback CSV in scripts/import-csv.ts.
6. Le API key stanno in .env (vedi .env.example). Mai committarle.

## Convenzioni
- TypeScript, Deno per le Edge Functions, tsx per gli script locali.
- Date sempre in timezone Europe/Rome per l'aggregazione giornaliera.
- Importi sempre numeric in €, mai float in centesimi.

## Stati COD
pending → shipped → delivered | cancelled | giacenza | returned
'giacenza' e 'returned' generano costi (vedi cost_rules), 'delivered'
genera revenue, 'cancelled' non genera né revenue né shipping.
