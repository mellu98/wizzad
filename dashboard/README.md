# Jarvis Dashboard

Dashboard read-only del P&L, pensata per il deploy su Vercel. Legge SOLO le
view (`v_monthly_pnl`, `v_daily_pnl`): nessun calcolo lato app, come da regole
del progetto.

## Deploy su Vercel

1. Su [vercel.com/new](https://vercel.com/new) importa il repo GitHub
   `Lorecavallo/onyx-tracker`.
2. In **Root Directory** seleziona `dashboard` (importante: il repo contiene
   anche script e migrations che Vercel non deve buildare).
3. Framework preset: Next.js (rilevato in automatico).
4. In **Environment Variables** aggiungi:

   | Nome | Valore |
   |---|---|
   | `SUPABASE_URL` | `https://fpmdjyibriirwkvuweua.supabase.co` |
   | `SUPABASE_SERVICE_ROLE_KEY` | la service role key (Dashboard Supabase → Settings → API) |
   | `DASHBOARD_PASSWORD` | una password a tua scelta (Basic Auth: proteggi il tuo P&L) |

5. Deploy. Al primo accesso il browser chiede la password: username qualsiasi,
   password = `DASHBOARD_PASSWORD`.

La service role key resta lato server (Server Components): non viene mai
inviata al browser.

⚠️ **Usa la service role key, NON la anon/publishable key.** Le tabelle hanno
RLS attivo senza policy: con la anon key la dashboard mostrerebbe il fatturato
ma tutti i costi parametrici a zero (la funzione `get_cost` gira con i permessi
del chiamante e non vedrebbe `cost_rules`), cioè un P&L sbagliato.

## Sviluppo locale

```bash
cd dashboard
npm install
cp ../.env.example .env.local   # e compila SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
npm run dev
```
