# Jarvis — stato reale e piano

*Aggiornato al 14 agosto 2026. Ogni voce «verificato» è stata provata, non dedotta: curl dall'esterno, test riproducibili, audit a zero. Le voci «dichiarato» sono affermazioni sul codice non ancora provate in produzione.*

---

## 1. Cosa funziona, e come lo so

### Confine fra tenant

| Controllo | Esito | Come |
|---|---|---|
| Query senza filtro brand | **0** | `scripts/audit-tenant.py`, catalogo rigenerato dal DB (89 tabelle/viste) |
| Tabelle via chiave pubblica | **401** | curl con `anon` e `publishable` |
| Viste via chiave pubblica | **401** | idem — prima erano APERTE, vedi §2 |
| `service_role` legge tutto | sì (36 viste, 84 tabelle) | query su `pg_class` |
| Default privileges revocate | sì | la prossima vista nasce chiusa |
| App chiusa senza sessione | 307 → `/accedi`, API 401 | curl dall'esterno |
| Vetrina pubblica | 200, statica, cookie `?ref=` funzionante | curl dall'esterno |

### Abbonamenti

- **Stato calcolato, mai scritto**: `lib/abbonamento.ts`, puro, 19 casi verificati compresi i bordi (ultimo giorno di prova, prova scaduta ma pagante, sospeso batte disdetta, rinnovo nel passato → stima dichiarata).
- **Disdetta**: accesso fino a fine periodo pagato, dati intatti, annullabile con un clic. Le conseguenze sono elencate *prima* del bottone.
- **Cambio piano**: salire vale subito, scendere al rinnovo. La discesa programmata è visibile e annullabile.
- **Muro**: `accesso: false` ora *fa* qualcosa — blocca le pagine dell'app lasciando aperte le porte per pagare (impostazioni, crediti, accesso, vetrina). Il superadmin non è mai murato.
- **Canone**: base + posizioni oltre l'incluso (5,90 €/posizione, sul piano). 8 casi verificati, sconto applicato al totale.

### Soldi

- **Ruota**: estrazione server-side, 200.000 estrazioni riprodotte con scarto 0,0000%, snapshot delle probabilità a ogni giro, biglietto e stock con serrature contro il doppio uso.
- **Whop**: firma Standard Webhooks verificata su 8 casi (replay, rotazione chiave, corpo alterato...). Dedup doppia (webhook-id + provider_ref). Disdetta dal portale Whop → stesse date del ciclo interno.
- **Crediti**: saldo sommato dal ledger, mai scritto. Consumo idempotente per indice unico su `spend_id`. Budget = min(tetto giornaliero, saldo), e l'errore dice quale ha morso.
- **Pool**: due numeri per ricarica, costo unitario calcolato, scoperto segnalato. Il pool presta credenziali solo a KIE/Higgsfield e solo in modo `jarvis`.

### Il resto (verificato in build, non in produzione)

Skills di stile con versioni e proposte · 8 lingue contenuti + interfaccia (~95 voci) · statiche in blocco · referral con premio alla conversione · plancia superadmin a 7 stanze · audit log con redazione dei segreti.

---

## 2. Buchi trovati e chiusi in questo giro

1. **Le viste erano leggibili con la chiave pubblica** — P&L, ordini, elenco clienti. RLS attiva sulle tabelle non copre le viste (`security definer` di default). Chiuso con revoca permessi + `security_invoker` su tutte e 36, riverificato dall'esterno.
2. **Nessuna applicazione dello stato abbonamento** — «prova scaduta» era una scritta. Ora è un muro.
3. **La disdetta da Whop veniva ignorata** — l'abbonamento sembrava attivo fino al rinnovo che non arrivava.
4. **Il modo `jarvis` non aveva credenziali** — il cliente comprava un saldo che non poteva spendere.
5. **Premi ruota e conteggi skills senza filtro brand** — probabilità e numeri sbagliati mostrati con sicurezza.
6. **L'audit era cieco** — catalogo fermo e troncatura al primo `;` che nascondeva i casi veri dietro falsi positivi.

---

## 3. Cosa NON funziona ancora — il piano

### P0 — prima di far entrare il primo cliente pagante

| # | Cosa | Perché adesso | Forma |
|---|---|---|---|
| 1 | **Registrazione self-serve** | Oggi gli account li crea il superadmin a mano. Un beta «gratis 14 giorni» con onboarding manuale non scala oltre i primi 10. | `/registrati`: email + password → Supabase Auth + `accounts` + `account_members` + prova avviata + cookie `jarvis_ref` → riga referral. Rate-limit e conferma email. |
| 2 | **Conversione referral automatica** | Oggi il premio scatta col bottone «Converti» del superadmin. Va agganciata al `payment.succeeded` di Whop: pagamento vero → coupon + giro, senza mani. | Nel webhook: se `accounts.referral_da` è valorizzato e non esiste già la conversione. |
| 3 | **Chiusura del periodo alla scadenza** | `attivo_fino_al` passa, ma nessuno scrive `chiuso_il` né sospende. Il muro regge (stato calcolato), però `rinnovo_il` non avanza mai da solo: serve il rinnovo scritto dal webhook Whop, da provare con un pagamento reale. | Test end-to-end con un prodotto Whop da 1 €. |
| 4 | **Enforcement API del muro** | Il muro copre le pagine; le rotte `/api/*` rispondono anche a un account fermo con sessione valida. Danno limitato (il tetto AI resta), ma un cliente scaduto non deve generare. | Controllo `quadro.accesso` in `prenota()` e nelle rotte di scrittura principali. |
| 5 | **Rotazione chiave `anon`** | È stata pubblica-e-utile per un periodo ignoto. | Un minuto su Supabase → Settings → API. **Tocca a te.** |

### P1 — prime settimane di beta

- **Email transazionali** (prova che scade fra 3 giorni, pagamento fallito, premio vinto, invito membro): oggi «scrivici e la attiviamo» è scritto nell'interfaccia. Resend/Postmark + `membership.trial_ending_soon` già in arrivo dal webhook.
- **Pagamento posizioni extra su Whop**: il +5,90 € è calcolato e mostrato, ma Whop fattura il piano base. Servono o metered billing o un prodotto add-on mappato.
- **Riconciliazione Whop ↔ interno**: un giro notturno che confronta membership attive su Whop con `pagamento_stato` e segnala le divergenze in `/admin/problemi` — i webhook si perdono, e un webhook perso oggi si scopre dal cliente.
- **`rinnovo_il` avanzato dal webhook**: al `payment.succeeded` scrivere anche la prossima scadenza (arriva nel payload; ora salviamo solo `ultimo_pagamento`).
- **Coupon consumato al rinnovo**: `usato_il` esiste ma nessuno lo scrive — il primo della coda va marcato quando il rinnovo scontato viene incassato, altrimenti sconta per sempre.

### P2 — quando c'è traffico

- **RLS per-brand con JWT** (difesa in profondità: oggi il confine è applicativo + niente permessi pubblici; domani anche il DB filtra da solo).
- **Fatture/ricevute** scaricabili (Whop le emette; linkarle in `/impostazioni`).
- **Export dati account** (GDPR e fiducia: «i dati restano» va reso dimostrabile).
- **Traduzione completa dell'interfaccia** (oggi ~95 voci: navigazione e azioni; le pagine dense sono in italiano).
- **Eliminazione vera di una posizione sospesa** (oggi solo sospensione; l'eliminazione con conferma a doppio passo e ritardo di 30 giorni).

### Situazioni limite già coperte (per non ridiscuterle)

| Situazione | Comportamento |
|---|---|
| Paga due volte lo stesso evento | dedup doppia, un solo accredito |
| Disdice e ci ripensa | un clic, finché il periodo non scade |
| Disdice su Whop invece che da noi | stesse date, stesso muro |
| Prova scade senza carta | muro con porte per pagare, dati intatti |
| Compra crediti e l'account si ferma | il saldo resta, torna col rientro |
| Due richieste vincono l'ultimo premio | serratura su stock, una sola vince |
| Webhook per email sconosciuta | `da_abbinare`, nessun account inventato |
| Membro prova ad aggiungere brand | 403: la fattura la fa crescere solo l'owner |
| Slug brand già occupato | 409 con messaggio, nessuna sovrascrittura |
| Il registro audit fallisce | l'operazione del cliente va avanti comunque |

---

## 4. Configurazione che manca a te (non al codice)

1. `WHOP_WEBHOOK_SECRET` su Vercel, webhook Whop puntato a `/api/webhooks/whop`.
2. Prodotti Whop mappati in `/admin/pagamenti` (piani e pacchetti).
3. Prima ricarica del pool registrata (senza, tutti i margini sono `—`).
4. KIE `eur_per_credito` nelle integrazioni (senza, si consolida la stima).
5. Ruotare la chiave `anon` su Supabase.
6. Tetto AI di ONYX: è ancora a 10.000 €/giorno.
