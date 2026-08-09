# Multi-tenant — la strada

Jarvis diventa un prodotto ad abbonamento: più account (tenant), ogni account
uno o più brand, un superadmin che li vede tutti. Questo documento è il piano;
le fondamenta (tabelle `accounts` e `account_members`, plancia `/admin`) sono
già in produzione.

## Il principio

**Il tenant È il brand.** Ogni tabella operativa ha già la colonna `brand`:
non serve rifare lo schema, serve far rispettare il confine. Un account
possiede uno o più brand; un utente appartiene a uno o più account; il
superadmin li vede tutti.

## Le fasi

### Fase 0 — già fatta
- `accounts` (brand, piano, stato, prezzo) e `account_members` (email, ruolo
  owner/member/superadmin), RLS attiva senza policy anon.
- `/admin`: la plancia che aggrega per brand dalle stesse view dei tenant —
  fatturato, netto, ordini, spesa AI, progetti Studio, ultima attività, MRR.

### Fase 1 — accesso per-utente
- **Supabase Auth** (email + magic link): sostituisce la Basic Auth.
- Middleware: risolve l'utente → i suoi account → il brand attivo. Il brand
  attivo vive in un cookie; il selettore in topbar (già multi-brand nel
  design) lo cambia.
- Le route API leggono il brand dal contesto, MAI dal client: oggi `BRAND`
  è una costante, diventa `brandDaSessione(req)`. Un solo punto di modifica
  per file.

### Fase 2 — RLS per brand
- Ogni tabella operativa: policy `brand in (select brand degli account
  dell'utente)`. Il service-role resta server-side e bypassa (com'è oggi);
  la RLS protegge da errori applicativi e prepara client diretti.
- Il superadmin: ruolo in `account_members` con policy `exists (select 1
  where role='superadmin')` che apre tutti i brand.

### Fase 3 — abbonamento
- Stripe: subscription per account, webhook → `accounts.status` e
  `accounts.plan`. `status != 'active'` = tenant in sola lettura (il
  middleware blocca le scritture, i dati restano visibili).
- I piani limitano dalle tabelle che già esistono: `ai_budget.daily_cap` per
  piano, numero brand per account, numero membri.

### Fase 4 — provisioning
- «Nuovo account» dal superadmin: riga in `accounts`, brand slug, seed della
  Bibbia vuota, `ai_budget` a zero (fermo finché non configurato), invito
  owner via email.
- Onboarding del tenant: la checklist esiste già (integrazioni, Track'em,
  Bibbia): diventa la prima schermata del nuovo account.

## Regole ferme

1. Nessuna query senza `brand` nelle pagine tenant. Le uniche eccezioni sono
   in `/admin`, e aggregano per brand.
2. I segreti dei connettori diventano per-brand (`integration_settings`
   guadagna la colonna brand — oggi è single-tenant implicito).
3. Il P&L resta calcolato dalle view: la plancia superadmin legge le stesse
   view dei tenant, mai copie.
4. Un tenant `paused` non perde dati: perde la scrittura.
