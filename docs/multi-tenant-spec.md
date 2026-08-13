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

### Fase 1 — accesso per-utente — **in produzione, da accendere**
- **Supabase Auth** con email e password (non magic link: non serve SMTP, e
  l'utente si crea da `scripts/crea-utente.ts` senza far passare la password
  da nessun file). Chi sei lo dice Supabase; cosa puoi fare lo dice
  `account_members`. Un utente senza posto non entra.
- La sessione è un biglietto firmato in HMAC (`lib/sessione.ts`), verificato
  dal middleware senza chiamate di rete. Dura 30 giorni.
- **L'interruttore è esplicito**: `ACCESSO_UTENTE=1`. Il segreto di firma
  esiste già in produzione (lo usa l'executor), quindi dedurre da lì che
  l'accesso sia configurato chiuderebbe fuori prima che esista un utente con
  cui rientrare. Finché l'interruttore è spento l'ambiente resta com'era, e
  una barra rossa in cima a ogni pagina lo dichiara.
- La Basic Auth resta come rete di sicurezza finché esiste
  `DASHBOARD_PASSWORD`: è quello che fa rientrare il giorno in cui la sessione
  non va.
- Il superadmin entra da `/admin`; gli altri da `/panoramica`. `/admin` è
  chiuso agli altri ruoli anche indovinando l'URL.

Ordine di accensione: crea l'utente → prova `/accedi` → `ACCESSO_UTENTE=1`.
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

## Audit di isolamento (8/8/2026)

Fatto per-brand in questa tornata: `integration_settings` (PK brand+connector
— era il punto in cui i tenant si sarebbero mescolati le chiavi),
`claude_keys`, il collector Track'em ancorato ai domini dell'account, e il
flusso d'ingresso (/ → vetrina se non autenticato; /scegli dopo l'accesso:
Superadmin oppure account).

Tabelle ancora senza colonna brand, da migrare in Fase 1-2 (oggi innocue
perché il tenant è uno solo): agent_registry e figli (runs, steps, versions,
insights, proposals, questions), ai_usage, chat_messages,
hermes_executor_settings, hermes_skills (+versions — decidere se piattaforma
o tenant), product_costs, source_freshness_config, widrop_events.
Globali per natura: accounts, account_members, brands.

