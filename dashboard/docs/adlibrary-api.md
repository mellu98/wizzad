# L'Ad Library API di Meta — cosa dà, cosa non darà mai, cosa costa

Verificato sulla documentazione ufficiale e sullo stato dell'API a settembre
2026, non a memoria. Codice in `lib/adlibrary/` — `conti.ts` è **puro**, con 61
prove in `scripts/prova-adlibrary.ts`.

---

## Prima cosa: questo non è scraping, ed è il punto

Il progetto ha una posizione scritta, in CLAUDE.md e in due skill: *«nessuno
scraping, e non è una mancanza temporanea: le librerie ads non hanno un accesso
pubblico lecito per le inserzioni commerciali»*.

**Quella frase era giusta sui servizi che raschiano le pagine, e sbagliata come
affermazione generale.** Un accesso pubblico lecito esiste: è questa API, la
pubblica Meta, ed è gratuita. La posizione si aggiorna così:

- **lo scraping resta rifiutato**, per sempre e per la stessa ragione di prima;
- **l'API ufficiale si integra**, perché è la strada lecita — e chi la offre è
  la piattaforma stessa.

---

## Cos'è davvero

Non è uno strumento di marketing intelligence: è uno **strumento di
conformità**. Meta l'ha costruito per soddisfare l'Honest Ads Act americano e
l'**articolo 39 del DSA europeo**, che obbliga le piattaforme molto grandi a
mantenere un archivio pubblico di tutte le inserzioni mostrate nell'UE.

Questo spiega tutto il resto: cosa c'è dentro, cosa non ci sarà mai, e perché
l'accesso costa un documento d'identità.

---

## La regola che decide se serve o no

> **`ad_type=ALL` — le ads commerciali — risponde solo se i paesi richiesti
> sono stati membri dell'UE o il Regno Unito.** Fuori da lì l'API serve
> soltanto ads politiche e di argomento sociale.

Per un DTC italiano è il caso buono: l'Italia è nell'UE. Per un cliente che
vende negli Stati Uniti la stessa chiamata **torna vuota** — e una lista vuota,
senza spiegazione, si legge come «il concorrente non fa pubblicità».

È la bugia peggiore che questo strumento possa dire, quindi
`costruisciQuery()` si **rifiuta di partire** e scrive il motivo, invece di
restituire zero risultati.

---

## Cosa si tira fuori

| Campo | Cosa vale |
|---|---|
| `ad_delivery_start_time` | **il campo che cambia tutto** — quando l'ad è partita, dichiarato da Meta |
| `ad_delivery_stop_time` | quando si è spenta; assente = sta ancora girando |
| `ad_creative_bodies` | il testo principale dell'ad, per esteso |
| `ad_creative_link_titles` / `_descriptions` / `_captions` | titolo, descrizione e dominio |
| `page_id` / `page_name` | chi la paga, e l'unità con cui si cerca |
| `publisher_platforms` | Facebook, Instagram, Audience Network, Messenger |
| `languages` | in che lingua gira |
| `eu_total_reach` | quante persone raggiunte nell'UE, **totale cumulativo** |
| `target_ages` / `target_gender` / `target_locations` | il targeting dichiarato |
| `beneficiary_payers` | chi paga e per conto di chi (solo UE) |
| `ad_snapshot_url` | una **pagina** che rende l'ad — non il file |

### Cosa NON dà

1. **Non dà l'immagine né il video.** `ad_snapshot_url` è una pagina da aprire
   in un browser. Il file non è nella risposta, e andarselo a prendere
   automaticamente sarebbe di nuovo scraping — con un nome più elegante.
   Quindi: **la lettura visiva resta sulla schermata che si incolla.** Le due
   fonti si completano e ogni riga dichiara la sua `fonte`.
2. **Non dà spesa né impression** sulle ads commerciali: quelli sono campi
   delle ads politiche. C'è `eu_total_reach`, un totale senza andamento nel
   tempo.
3. **Non dà un ranking, un punteggio o una stima di performance.** Niente di
   tutto ciò che i tool commerciali inventano sopra questi stessi dati.

---

## Cosa cambia per il Brandtracker, e non è poco

Il Brandtracker misura **da quanto tempo un'ad gira**, ed è il suo unico
segnale vero: nessuno tiene in aria per sei settimane un'inserzione che non
paga. Oggi quella durata si misura guardando l'ad più volte, e il tracker
dichiara i propri limiti:

> *una fotografia sola non è una durata* · *quello che non guardi smette di
> crescere*

**Con l'API la data di partenza arriva da Meta, esatta, dal primo giorno.** Il
difetto sparisce per le ads che l'archivio copre — e `daFotografare()` resta
per le altre.

`durata()` restituisce sempre il numero **con la sua fonte**:

- `fonte: "api"`, `certa: true` → è quello di Meta;
- `fonte: "avvistamenti"`, `certa: false` → è il tempo per cui l'**abbiamo
  vista**, non per cui è girata.

È la stessa regola di `matched_by` in Track'em: un dato debole non si presenta
mai come una certezza. La view `v_ref_ad_durata` porta `fonte_durata` accanto
al numero, e `inizio_reale` **non** sovrascrive `prima_vista` — sono due fatti
diversi, e sovrapporli cancellerebbe la differenza fra «quando è partita» e «da
quando la seguiamo».

---

## Cosa comporta: il conto onesto

### L'accesso non è immediato

Serve un'app sul portale sviluppatori Meta e la **conferma d'identità con
documento governativo più la verifica del luogo**. Giorni, non minuti. È il
processo nato per le ads politiche e si applica all'accesso all'archivio.

### Il tetto è dell'app, non del cliente

Circa **200 chiamate all'ora** per un'app di sviluppo, e **ogni pagina di
risultati è una chiamata**. Su una piattaforma multi-tenant questo è il vincolo
architetturale che decide tutto:

- il token è **uno solo, di piattaforma** (`resolveCreds` lo presta a tutti);
- il tetto è condiviso, quindi si registra in `ref_sync` e si legge da
  `v_adlibrary_tetto`: senza un registro comune non c'è modo di sapere quante
  ne restano;
- il turno fra i brand è **a rotazione**, non per ordine di arrivo — un tenant
  che segue quaranta pagine non deve mettere in fila chi ne segue una. È lo
  stesso principio già scritto per la coda delle generazioni.

`sincronizza` usa fino a **dieci pagine per chiamata** (il massimo
dell'endpoint): dieci concorrenti costano una chiamata, non dieci.

### Perché il token si presta a tutti

`resolveCreds` ha una regola scritta: *«Shopify, Meta e WiDrop restano fuori per
sempre: quelli sono i dati di un'azienda»*. L'Ad Library è una **terza
categoria** e va tenuta distinta, non infilata in quella lista:

| Connettore | Cosa tiene | Si presta? |
|---|---|---|
| `meta` | il token dell'account pubblicitario **del cliente** | mai |
| `kie`, `higgsfield` | i motori generativi | solo a chi ha comprato crediti |
| `adlibrary` | il token della **nostra** app verso un archivio pubblico | **a tutti** |

Non contiene dati privati di nessuno, e la verifica d'identità è sulla nostra
società, non sul tenant.

---

## Cosa si può fare, in ordine di quanto vale

1. **La longevità diventa un fatto.** Il segnale principale del Brandtracker
   smette di dipendere da quante volte hai guardato.
2. **Il copy dei concorrenti arriva in chiaro**, senza leggerlo da
   un'immagine: `ad_creative_bodies` è testo. Per le ads native lunghe — dove
   il corpo *è* l'ad — questo è quasi tutto il materiale.
3. **Si scopre quando un concorrente lancia**, non settimane dopo: una
   sincronizzazione quotidiana vede le ads nuove il giorno in cui partono.
4. **Le ads spente si chiudono da sole.** Senza risincronizzare, un'ad spenta
   resterebbe «in aria» per sempre — e `spenta dopo due mesi` è una prova
   quanto `viva da due mesi`.
5. **Il targeting dichiarato** (età, genere, luoghi) dice a chi stanno
   parlando, senza doverlo dedurre dal copy.

## Cosa resta impossibile

- **il creativo automatico** (immagine/video): resta incollato a mano;
- **la spesa**: non esiste per le commerciali, e nessun tool onesto può
  dedurla;
- **gli Stati Uniti e il resto del mondo**: per le commerciali l'archivio non
  le espone, e non è una limitazione che si aggira.

---

## Come si configura

1. app sul portale sviluppatori Meta;
2. conferma d'identità (documento) e verifica del luogo;
3. token in **Integrazioni → Meta Ad Library**, sul brand di piattaforma —
   una volta per tutti;
4. nel Brandtracker, aggiungi le **pagine Meta** dei concorrenti col loro page
   id (il numero, non il nome: si legge nell'URL dell'Ad Library);
5. «Sincronizza».

## Tabelle e view

Tabelle: `ref_pagine` (le pagine seguite per brand), `ref_sync` (il registro
delle chiamate), più quindici colonne su `ref_ads`.
View: `v_adlibrary_tetto` (quante chiamate restano nell'ora),
`v_ref_ad_durata` (la longevità **con la sua fonte**).

## Fonti

- [Meta — riferimento `ads_archive`](https://developers.facebook.com/docs/graph-api/reference/ads_archive/)
- [Meta Ad Library tools — Transparency Center](https://transparency.meta.com/researchtools/ad-library-tools)
- [Limiti dell'Ad Library API, con la regola UE/UK](https://adlibrary.com/posts/meta-ad-library-api-limitations)
- [Campi disponibili e `ad_snapshot_url`](https://www.admapix.com/blog/ad-intelligence/meta-ads-library-api-developers)
- [Guida all'accesso e ai limiti](https://swipekit.app/articles/meta-ad-library-api)
