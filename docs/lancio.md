# Lancio — la strada per vendere Jarvis

Questo documento è il piano di lancio. Parte da cosa ha fatto davvero chi ci è
già arrivato, dice cosa di quel modello è replicabile e cosa no, e mette in
ordine le cose da fare — offerta, prova, contenuti, funnel, prodotto, tempi.

Regola ferma, come nel resto del progetto: qui dentro non si scrivono numeri
inventati. Le cifre di mercato sono verificate e citate; le proiezioni sono
dichiarate come proiezioni; le cose che non sappiamo sono scritte come non
sapute.

---

## 1. Il modello di riferimento: cosa ha fatto Cami

Camilo Castañeda — `@adswithcami`, YouTube *Cami's Ad Lab*, community
**Ad Creators Lab** su Skool.

Quello che è verificabile pubblicamente:

| Pezzo | Cosa |
|---|---|
| Credibilità | **Epic Ads Lab**, la sua agenzia creativa: oltre 100 M$ di spesa gestita, 150 M$ di spesa sulle ad prodotte, account scalati oltre 1 M$/mese, brand come Remington e VShred |
| Attenzione | contenuti gratuiti su X, YouTube e Instagram: breakdown di ad, prompt, formati AI |
| Monetizzazione | community Skool a **77–99 $/mese**, tier premium 129 $, ~900–1.100 membri |
| Spinta | vincitore **Skool Games 2026** — la classifica di Skool è distribuzione gratuita |
| Contenuto dell'offerta | 100+ prompt, swipe file e template; workflow di ricerca, scripting e produzione; **review live settimanali** delle ad dei membri; accesso a 700+ creator e 100+ editor selezionati; promessa «la tua prima ad AI in 24 ore» |
| Upsell | piano annuale con call 1-a-1 e audit settimanali dell'ad account |
| Software | **nessuno**. Insegna a fare a mano, con strumenti di terzi, quello che il suo studio fa per i clienti |

Il meccanismo, in una riga: **l'agenzia dà la prova, i contenuti danno
l'attenzione, la community incassa, e il prodotto venduto è un metodo.**

### Cosa di questo NON è tuo

Due cose, ed è meglio dirle subito.

1. **Non hai 100 M$ di spesa gestita.** La sua prova è un numero che non puoi
   dichiarare. Serve un'altra prova, non una versione più piccola della stessa.
2. **Non hai un pubblico.** Lui ha costruito attenzione prima di vendere. Il
   tuo giorno 1 di lancio è il suo giorno 700.

Copiare l'offerta senza copiare queste due cose produce una community vuota a
99 € che nessuno compra. La sequenza giusta parte dalla prova, non dal prezzo.

### Cosa invece è tuo, e lui non ce l'ha

1. **Il software.** Lui insegna a fare claymation, stile Zack D, podcast AI e
   UGC AI incollando insieme cinque strumenti. Nel catalogo di Jarvis quegli
   stessi stili sono 4 delle 25 voci, e il lavoro lo esegue il sistema. Vendi
   l'esecuzione, non solo il metodo.
2. **ONYX.** Hai un brand DTC vero, con ordini veri, contrassegno vero e un
   P&L che misura le ad che giri. Lui prova con i loghi dei clienti; tu puoi
   provare con **il conto aperto del tuo brand**. In Italia, dove nessuno lo
   fa, è una prova più forte di un logo.
3. **L'italiano.** Meno concorrenza, pubblico raggiungibile, e nessuno che
   oggi spieghi ads AI a chi vende in contrassegno. Mercato più piccolo: il
   soffitto realistico sono qualche centinaio di paganti, non migliaia.
4. **Il corso è già scritto.** `lib/studio/flows.ts` (33 flow, 72 sezioni),
   `styles.ts` (25 stili con la tabella «se esce storto»), `prompting.ts` (il
   budget parole, le mani dichiarate), `formati.ts` (i tre livelli). Il
   materiale didattico esiste già come codice: va solo filmato.

---

## 2. La differenza strutturale, e perché conta

Per lui la community **è** il prodotto e gli strumenti stanno fuori: un membro
che smette di pagare porta via tutto quello che ha imparato e non lascia
niente indietro. Churn facile.

Per te il lavoro **vive dentro il software**: gli avatar con le foto bloccate,
la Bibbia del brand, la libreria delle generazioni, i progetti. Chi disdice
non perde una cartella di prompt: perde la sua fabbrica.

Da qui la decisione centrale del lancio:

> **Non vendere il software da solo, e non vendere la community da sola.
> Vendi il Lab: accesso al software + il metodo + le review.**

Il software da solo non insegna cosa rende buona un'ad — e un cliente che non
sa cosa girare non gira niente, non pubblica, e disdice al secondo mese. Il
metodo da solo lo lascia a incollare cinque strumenti a mano. Insieme, l'uno
rende usabile l'altro.

---

## 3. L'offerta

### Nome

`Jarvis Lab` come nome dell'offerta, `Jarvis` come nome del software. Decidi
tu — ma tieni due nomi distinti: uno è quello che compri, l'altro è quello
che apri.

### I quattro livelli

| Livello | Cosa | Prezzo | A chi serve |
|---|---|---|---|
| **Gratis** | community aperta, un breakdown a settimana, il P&L aperto di ONYX, la prima ad guidata | 0 € | tutti — è il funnel |
| **Lab** | software Studio completo + community + review settimanale + libreria stili/flow | **149 €/mese** | chi gira creative ogni settimana |
| **Lab Numeri** | Lab + analitica e Control Tower + Track'em | **249 €/mese** | chi vende davvero e vuole sapere quali ad pagano |
| **Partner** | setup fatto insieme: avatar, Bibbia, prime 5 ad girate con te | **1.500 € una tantum** + Lab Numeri | chi vuole saltare la curva |

Più il piano che il sito già vende oggi:

| **Solo software** | Studio senza community | 99 €/mese | chi sa già cosa girare |

**Perché 149 e non 99.** Il software da solo vale 99 (è quello che dice il
sito). La community di Cami vale 99 $ senza software. 149 per entrambe le cose
è sotto la somma, sopra ciascuna, e resta un numero che un brand che spende
3.000 €/mese in ads non discute. Il rischio non è che sia caro: è che sia
troppo economico per essere preso sul serio da chi spende davvero.

**I crediti dei motori generativi sono a parte**, e la pagina prezzi lo dice
già. Due strade:

- **Pacchetti prepagati** con margine dichiarato (es. 50 € di crediti a 65 €):
  il consumo è già misurato da `ai_spend`, la prenotazione esiste, il tetto
  esiste. È la strada consigliata: il cliente non deve aprire conti su tre
  provider.
- **Chiave propria** del cliente: zero rischio per te, ma attrito alto e
  supporto pesante. Tienila come opzione per i tecnici, non come predefinito.

### Cosa c'è dentro il Lab, in concreto

Questo è l'elenco che va sulla pagina di vendita. Ogni riga esiste già o è
producibile in meno di una settimana.

- Accesso allo Studio: 25 stili, 33 flow, 72 sezioni, 16 stati d'animo
- **Il metodo, in 6 moduli** (vedi §5): dal riferimento al montaggio
- **Review settimanale live**: porti la tua ad, la smontiamo insieme
- La libreria dei prompt e delle regole per stile («se esce storto → rimedio»)
- Il registro delle ad che hanno funzionato, con i numeri quando ci sono
- Onboarding 1-a-1 per i primi (poi diventa un video)
- Canale diretto per i bug e le richieste: chi paga vede il prodotto muoversi

### Cosa NON prometti

Scrivilo nella pagina di vendita, non nella chiamata di disdetta:

- non prometti risultati sulle vendite: prometti **ad girate**;
- non prometti che il montaggio finale lo faccia il server;
- non prometti magazzino, P&L per prodotto, login per utente finché non ci sono;
- non prometti supporto 24/7: sei uno.

---

## 4. La prova — cosa deve esistere prima di chiedere soldi

Questa è la parte che non si salta, ed è la parte che ti manca oggi.

### 4.1 Le venti ad

Venti ad girate con Jarvis per ONYX, pubblicate davvero, con accanto:

- quanto ci hai messo (minuti, non «velocemente»);
- quanto è costata in crediti;
- quanto ha speso in ads e con che CPA reale e consegnato.

Venti perché tre sono un caso fortunato e venti sono un sistema. Non servono
venti vincenti: servono venti **girate**, con i numeri veri anche quando sono
brutti. Il numero brutto dichiarato è la ragione per cui ti credono sul resto.

### 4.2 Il P&L aperto

Ogni mese pubblichi il conto di ONYX: fatturato, spesa ads, consegnato, resi,
netto. È insieme la prova e il contenuto: nessuno in Italia lo fa, e chi vende
in contrassegno lo legge per forza.

Rischio da valutare tu: espone i tuoi numeri ai concorrenti di ONYX. Se non
sei disposto, l'alternativa è il P&L in percentuali senza valori assoluti —
più debole, ma ancora onesto.

### 4.3 Tre brand terzi

Tre brand che non sono tuoi, che girano ad con Jarvis, con permesso di
raccontarlo. Prendili gratis se serve: valgono più di tre abbonamenti. Sono i
«loghi» che a Cami dà l'agenzia.

**Fino a quando questi tre pezzi non esistono, non aprire le vendite pubbliche.**
Puoi vendere a mano nel frattempo (§7, fase beta), ma non lanciare.

---

## 5. Il corso, modulo per modulo

Sei moduli, tutti già scritti come codice o come regole del sistema. Registrali
mentre lavori davvero, non in studio.

1. **Leggere un'ad che funziona** — smontare un riferimento: gancio, problema,
   prova, obiezione, chiusura. Da `flows.ts`: perché l'ordine conta.
2. **L'angolo e la Bibbia** — da dove viene quello che dici. Perché un avatar è
   un record e non una frase.
3. **Il copione** — flow e sezioni, il budget parole per durata, le mani
   dichiarate, le battute fra virgolette con l'emozione.
4. **Gli stili** — i 25, quando usare quale, e la tabella sintomo → rimedio.
   È il modulo che vende: è quello che la gente cerca su YouTube.
5. **Girare** — scene, composizioni split e in profondità, stati d'animo,
   voce, il frame che tiene la coerenza.
6. **Montare e misurare** — il pacchetto di montaggio, e poi: questa ad ha
   pagato? CPA dichiarato, reale, consegnato.

Formato: video da 8–15 minuti, uno per lezione, registrati dentro il prodotto.
Non fare 40 ore: fai 3 ore che si guardano tutte.

---

## 6. Il motore di contenuti

Un solo formato ripetibile, dichiarato, riconoscibile. Il tuo è questo:

> **«Questa ad ha speso X. L'ho rifatta in 20 minuti.»**

Prendi un'ad che gira davvero (libreria inserzioni Meta), la smonti, la rifai
con Jarvis a schermo, e metti le due a confronto. Il prodotto si vende da solo
perché è lo strumento che stai usando nel video.

Secondo formato, mensile: **il P&L aperto di ONYX**.

Terzo formato, settimanale: **una regola** — «perché la battuta va ripetuta due
volte nel prompt», «perché 8 secondi reggono 22 parole». Sono le regole vere
del sistema, e ognuna è un video da 60 secondi.

| Canale | Cosa | Cadenza |
|---|---|---|
| YouTube | il rifacimento lungo, 10–15 min | 1 a settimana |
| Instagram / TikTok | 4 tagli dal lungo + 1 regola | 5 a settimana |
| LinkedIn | il P&L aperto e le lezioni da operatore | 2 a settimana |
| Newsletter | il riassunto della settimana + un'ad smontata | 1 a settimana |

Ottanta contenuti nei primi tre mesi. È il lavoro vero del lancio: il software
è già fatto, l'attenzione no.

---

## 7. Il funnel, in ordine

```
contenuto  →  community gratis  →  prima ad guidata  →  Lab  →  Lab Numeri / Partner
```

1. **Contenuto** → porta a una cosa sola: la community gratis. Un link solo,
   sempre lo stesso.
2. **Community gratis** (Skool). Dentro: il modulo 1 gratis, il registro delle
   ad, e la promessa d'ingresso — **«la tua prima ad in 24 ore»**, la stessa di
   Cami, perché funziona.
3. **La prima ad guidata** è il momento della verità: chi la gira compra, chi
   non la gira non compra. Rendila il più corta possibile: avatar preimpostato,
   un flow scelto, un riferimento fornito da te.
4. **Lab** → checkout. Per i primi 20 clienti passa da una chiamata: non per
   vendere, per capire perché comprano. Poi automatizza.
5. **Lab Numeri / Partner** → si vendono da soli dopo il primo mese, quando la
   domanda diventa «ma queste ad stanno pagando?». Non venderli il giorno 1:
   sono la risposta a una domanda che il cliente non si è ancora fatto.

**Perché Skool e non altro.** Non per la piattaforma in sé: per la classifica e
per la meccanica dei Games, che è distribuzione gratuita, e perché il pubblico
che cerca questo modello ci è già dentro. Costa 99 $/mese. Alternative serie:
Circle (più bello, zero distribuzione), WhatsApp (attrito zero, zero
struttura). Se scegli WhatsApp accetti di rinunciare alla scoperta.

---

## 8. Cosa manca nel prodotto per poter vendere

Verificato nel codice, oggi:

| Manca | Serve per | Dove sta il piano |
|---|---|---|
| **Password su Vercel** (`DASHBOARD_PASSWORD`) | non regalare il tuo P&L a chiunque | va fatto **oggi**, è una variabile d'ambiente |
| Login per utente (Supabase Auth) | vendere a più di ~10 persone | `docs/multi-tenant-spec.md` Fase 1 |
| RLS per brand | dormire la notte | Fase 2 |
| Stripe + stato abbonamento | incassare senza bonifici a mano | Fase 3 |
| Provisioning nuovo account | non creare tenant a mano | Fase 4 |
| Segreti connettori per-brand | oggi sono impliciti single-tenant | Fase 1–2 |
| Onboarding in-app | ridurre l'assistenza 1-a-1 | la checklist esiste, va messa in prima schermata |
| Pagine legali | vendere in Europa: ToS, privacy, DPA, elenco sub-responsabili (KIE, ElevenLabs, Supabase, Vercel, Meta) | da scrivere |
| Fatturazione elettronica | Italia | commercialista, non codice |

**Sequenza giusta**: i primi 10–20 clienti si creano a mano dall'admin (esiste
già). Non aspettare Stripe per vendere: aspetta Stripe per **scalare**. Un
bonifico e un account creato a mano sono un'ottima esperienza per il cliente
numero 3, e un incubo per il numero 30.

---

## 9. La roadmap, settimana per settimana

### Fase 0 — Fondamenta (settimane 1–2)

Obiettivo: poter incassare da qualcuno, e non regalare i dati.

- [ ] `DASHBOARD_PASSWORD` su Vercel (oggi)
- [ ] Login per utente (Fase 1 dello spec multi-tenant)
- [ ] ToS, privacy, DPA, elenco sub-responsabili
- [ ] Partita IVA / regime / fatturazione con il commercialista
- [ ] Community gratis aperta, vuota ma pronta
- [ ] Decisione presa su: nome, prezzi, crediti prepagati sì/no

### Fase 1 — Prova e contenuti (settimane 1–4, in parallelo)

Obiettivo: avere qualcosa da mostrare che non sia un'interfaccia.

- [ ] 20 ad girate per ONYX, con tempi, costi e numeri
- [ ] Primo P&L aperto pubblicato
- [ ] 6 moduli registrati (3 ore totali)
- [ ] 20 contenuti pubblicati, tutti con lo stesso formato
- [ ] 3 brand terzi dentro gratis, che girano ad davvero

### Fase 2 — Beta a pagamento (settimane 5–8)

Obiettivo: 10 paganti veri, e capire perché pagano.

- [ ] **10 posti fondatore a 99 €/mese, prezzo bloccato a vita**
- [ ] Account creati a mano, onboarding 1-a-1 di un'ora ciascuno
- [ ] Review live settimanale, anche con 3 persone collegate
- [ ] Un cambiamento al prodotto a settimana, dichiarato in community
- [ ] 3 casi studio scritti con i loro numeri

Soglia di decisione: **se dopo la settimana 8 i paganti sono meno di 5, il
problema non è il prodotto** — è l'offerta o il pubblico. Fermati, chiama i
dieci che hanno detto no e chiedi perché. Non aggiungere funzionalità.

### Fase 3 — Lancio pubblico (settimane 9–12)

Obiettivo: prezzo pieno, vendita che non passa da te.

- [ ] Stripe collegato, piani gattati, provisioning automatico
- [ ] Sito allineato all'offerta nuova (vedi §11)
- [ ] Settimana di lancio: 7 contenuti in 7 giorni, uno per modulo
- [ ] Una **challenge pubblica**: «5 ad in 5 giorni», aperta anche ai non
      paganti con accesso limitato. È il tuo equivalente dei Skool Games.
- [ ] Prezzo pieno 149 / 249 attivo, fondatori restano a 99

### Fase 4 — Scala (mesi 4–6)

- [ ] Ads a pagamento su Meta — girate con Jarvis, ed è il caso studio migliore
- [ ] Programma affiliati (30% ricorrente per 12 mesi)
- [ ] Editor certificati: chi impara il metodo vende servizi ai membri, come i
      «vetted editors» di Cami — a te porta retention, a loro clienti
- [ ] Secondo brand tuo, per dimostrare che il sistema non è cucito su ONYX

---

## 10. I numeri da guardare, e quando fermarsi

**North star: ad pubblicate per cliente al mese.** Non accessi, non sessioni.
Un cliente che non pubblica disdice entro 60 giorni, sempre. Si misura già:
`studio_jobs` e `tool_runs` per brand.

| Metrica | Soglia | Cosa fare se sotto |
|---|---|---|
| Attivazione: prima ad girata entro 7 giorni | 70% | l'onboarding è troppo lungo, non il prodotto |
| Ad pubblicate / cliente / mese | ≥ 4 | manca il metodo, non la funzionalità: più review, non più bottoni |
| Churn mensile | ≤ 6% | guarda l'attivazione dei churnati: quasi sempre è lì |
| Da gratis a pagante | ≥ 4% | la prima ad guidata è troppo difficile |
| Margine sui crediti | ≥ 25% | stai sussidiando: alza il pacchetto o passa a chiave propria |

Proiezione, dichiarata come tale: 30 clienti a 149 € sono ~4.500 €/mese; 100 a
media 180 € sono ~18.000 €/mese. Cami è a ~900–1.100 membri in inglese. In
italiano, con questo posizionamento, **100 paganti è un obiettivo serio a 12
mesi**, non un passaggio verso mille.

---

## 11. Il sito va allineato

Oggi la vetrina vende il software da solo a 99 €. Se l'offerta di lancio è il
Lab, il sito deve dirlo, o il funnel dei contenuti finisce su una pagina che
vende un'altra cosa.

Le modifiche concrete:

1. `/prezzi`: il **Lab a 149 €** diventa la base; «solo software 99 €» resta
   come piano minore, non come prodotto principale.
2. Una pagina `/lab`: cosa c'è dentro, i moduli, la review settimanale, la
   promessa delle 24 ore.
3. Una pagina `/prova` (o `/casi`): le 20 ad, i tempi, i numeri, il P&L aperto.
   È la pagina che converte, più della home.
4. La home: sotto l'hero, una riga di prova vera al posto dei numeri di
   catalogo — «20 ad girate per ONYX, 4.812 € di spesa misurata».
5. Il CTA cambia da «Attiva Jarvis» a **«Entra nel Lab»**, e punta alla
   community gratis, non alla mail.

Sono un giorno di lavoro. Vanno fatte quando i punti di §4 esistono, non prima:
una pagina di prova senza prove è peggio di nessuna pagina.

---

## 12. Come si rompe

- **Un solo fondatore.** Sei tu il supporto, la review, lo sviluppo e i
  contenuti. Il primo collo di bottiglia sarà l'onboarding: registralo appena
  l'hai fatto cinque volte.
- **I costi generativi.** Il tetto giornaliero e la prenotazione esistono e
  reggono. Quello che non regge è un cliente che sbaglia budget e si arrabbia:
  il tetto predefinito per un account nuovo resta **basso**, non zero e non alto.
- **I provider cambiano.** Modelli che spariscono, prezzi che raddoppiano. Il
  catalogo `ai_models` è già dati e non codice: è la protezione giusta, usala.
- **La community vuota.** Una community a pagamento con 5 persone e nessun
  messaggio è un rimborso che aspetta. Nei primi mesi l'unico modo è che ci sei
  tu, ogni giorno.
- **Il mercato italiano è piccolo.** Se a 12 mesi sei a 100 clienti e il
  soffitto si vede, la mossa non è abbassare il prezzo: è aprire in inglese
  con lo stesso prodotto — e lì incontri Cami e chi fa come lui, con la sua
  prova. Preparati per tempo o non aprire.

---

## 13. Cosa fare domani mattina

Nell'ordine, senza saltare:

1. `DASHBOARD_PASSWORD` su Vercel.
2. Scegli il nome e blocca i prezzi. Scrivili qui dentro.
3. Apri la community gratis, vuota.
4. Gira la prima delle venti ad e cronometrala.
5. Pubblica il primo contenuto con il formato del §6.

Le prime tre sono di oggi. Le altre due sono il lavoro dei prossimi tre mesi,
ripetuto.

---

## Fonti

- [Ad Creators Lab — pagina «about» su Skool](https://www.skool.com/adcreatorslab/about)
- [Cami's Ad Lab — YouTube @adswithcami](https://www.youtube.com/@adswithcami)
- [Epic Ads Lab — l'agenzia](https://www.epicadslab.com/)
- [Ad Creators Lab — recensione con prezzi e membri](https://skoolmakers.com/communities/ad-creators-lab/)
- [Ad Creators Lab — recensione 2026](https://aifunnelinsider.com/ad-creators-lab-review-2026/)
- [Camilo Castañeda su X](https://x.com/adswithcami)
