# Wizzad online per Lorenzo — cosa serve

Stato: il codice (main + PR 9 «rifinitura») è pronto. Mancano i passi qui sotto, che richiedono accessi di Francesco. Nessuna spesa fino alla prova di generazione (~1,05 €, serve il sì).

## 1. Database (Supabase «wizzad», ref gonkettghynghcyxeqkm)
- Schema e dati iniziali già applicati il 6/12 (130 tabelle, `anon` a 0).
- Da applicare dopo: `0166_nano_banana_2_1.sql` (già su wizzad) e **`0167_gemini_omni_catalogo.sql`** (manca). Rollback: le righe di `ai_models` si spengono, non si cancellano.

## 2. Vercel (progetto separato dal Supabase di Lorenzo, che non si tocca)
Variabili solo lato server, mai `NEXT_PUBLIC_`:
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `HERMES_EXECUTOR_SECRET`, `SESSIONE_SECRET`, `ACCESSO_UTENTE=1`, `CRON_SECRET`, `WIZZAD_SOLO` (se si vuole solo wizzad), `BRAND_DEFAULT`.
Render: `GITHUB_RENDER_REPO`, `GITHUB_RENDER_TOKEN` e, nei segreti del repo GitHub, `RENDER_WORKER_URL` (URL del collettore col token).
Le chiavi KIE ed ElevenLabs si salvano dalla pagina Integrazioni, non nelle variabili.
Non impostare `JARVIS_SEZIONI_COMPLETE`: il perimetro resta chiuso.

## 3. Accesso di Lorenzo
Con `ACCESSO_UTENTE=1` entra con un account: invito dalla plancia (`/admin`) come utente del brand, ruolo owner, poi /accedi. Il suo brand vede solo i suoi dati.

## 4. Prova prima di mandare
Aprire il sito di produzione, entrare con l'account di Lorenzo, creare una ad (0 €), vedere il preventivo in euro, e solo col sì generare.
