# Business plan — versione per investitori e soci

Documento non tecnico. Aggiornato al 28 agosto 2026.

Ogni cifra è di uno di tre tipi, ed è etichettata: **misurata** (viene dal
sistema in funzione), **verificata** (viene da una fonte esterna citata),
**proiettata** (è un'ipotesi, e si dice quale). Non ci sono numeri di altro
tipo in questo documento.

---

## 1. Cosa vendiamo

Un abbonamento a uno strumento che produce le pubblicità video che le aziende
mandano su Meta, TikTok e Instagram.

Oggi, per girare una pubblicità video, un'azienda italiana ha tre strade: paga
un'agenzia (migliaia di euro e settimane di tempo), la gira da sé (attrezzatura,
persone, tempo), o non la gira. Il nostro strumento la produce in un pomeriggio,
e **il costo di produzione misurato è di 5,64 euro**.

Non è un editor video generico. È una catena completa: legge le pubblicità della
concorrenza, scrive il copione secondo strutture di vendita ricavate da 31
campagne reali, genera i personaggi tenendone fisso il volto in tutte le scene,
produce le clip, le monta, e poi **misura quali di quelle pubblicità hanno
davvero pagato** collegandole agli ordini incassati.

L'ultima parte è quella che ci distingue: chi genera video non misura i soldi,
chi misura i soldi non genera video.

---

## 2. Il modello di ricavo

Un canone ogni 28 giorni. Dentro il canone c'è una **quota settimanale di
produzione**: tot euro di generazione video erogati ogni lunedì, che se non si
usano scadono.

Questa scelta è il cuore del modello, e vale la pena capirla perché è quella che
rende i conti prevedibili:

> **La quota ha un tetto settimanale e non si accumula.** Quindi il costo che un
> cliente ci può generare in un mese è un numero noto in anticipo, scritto nel
> contratto. Non esiste il cliente che ci fa perdere soldi.

Un modello a consumo puro (paghi quello che usi) non ha questa proprietà: il
cliente che usa tanto erode il margine, e quello che usa poco se ne va. Un
modello «illimitato» ce l'ha ancora meno.

### Il listino

| | Ogni 28 giorni | Produzione inclusa | **Pubblicità al mese** |
|---|---|---|---|
| **Ingresso** — primi 6 cicli | 49,90 € | 30 € | 5 |
| **Piano A** | 79,90 € | 30 € | 5 |
| **Piano B** | 119,90 € | 60 € | 10 |
| **Piano C** | 379,90 € | 199 € | 35 |

*«Pubblicità al mese» è la quota divisa per il costo mediano misurato di una
pubblicità completa (5,64 €).*

Tre leve sopra il listino:

- **prezzo d'ingresso** — sei cicli a 49,90 €, poi il Piano A a listino;
- **sconto sul passaggio di piano** — chi sale entro 7 giorni dall'inizio del
  ciclo paga meno per 3 cicli. Passata la finestra, non torna;
- **annuale pagato in una volta** — 13 cicli con il 10% di sconto.

Chi finisce la quota può comprare **ricariche extra**, che è la valvola dello
stesso listino, non un secondo listino.

---

## 3. Il margine su ogni cliente

Il conto di un cliente è una sottrazione sola: il canone meno la produzione che
consuma. Sotto, il caso **peggiore possibile** — il cliente consuma tutta la sua
quota, ogni settimana, sempre.

| Piano | Incassa | Costa | **Resta** | Margine |
|---|---|---|---|---|
| Ingresso | 49,90 € | 30 € | 19,90 € | 39,9% |
| Piano A | 79,90 € | 30 € | **49,90 €** | **62,5%** |
| Piano B | 119,90 € | 60 € | **59,90 €** | **50,0%** |
| Piano C | 379,90 € | 199 € | **180,90 €** | **47,6%** |

*Misurato: il costo della produzione viene dal listino del fornitore in tabella
e dai 601 lavori consolidati fra il 31 luglio e il 25 agosto 2026.*

Nessuna riga può andare sotto zero, per costruzione. Se il cliente consuma meno
— ed è il caso normale, perché la quota scade a settimana e nessuno lavora tutte
le settimane — il margine sale: al 70% di consumo il Piano B rende il 65% invece
del 50%.

### Il cliente medio

Con la distribuzione che ci aspettiamo a regime — 20% ancora nel prezzo
d'ingresso, 30% sul Piano A, 35% sul B, 15% sul C — un cliente vale:

| | Per ciclo | Per anno (13 cicli) |
|---|---|---|
| Incasso | **132,90 €** | **1.732 €** |
| Produzione consumata (caso peggiore) | −65,85 € | −859 € |
| Commissione di incasso (3%) | −3,99 € | −52 € |
| **Margine di contribuzione** | **63,06 €** | **822 €** |

*Proiettata: la distribuzione fra i piani. Tutto il resto è misurato.*

Al consumo del 70%, la contribuzione sale a **1.080 € per cliente all'anno**.

---

## 4. Quanto costa mandare avanti l'azienda

Qui non c'è niente di misurato: oggi l'azienda non ha ancora costi di struttura
perché non ha ancora clienti. **Sono tutte stime, e sono elencate una per una
perché chi legge possa contestarle.**

| Voce | 50 clienti | 200 clienti | 500 clienti |
|---|---|---|---|
| Server, database, archiviazione, dominio | 1.200 € | 3.000 € | 7.200 € |
| Servizi di intelligenza artificiale per i testi | 360 € | 1.440 € | 3.600 € |
| Voci sintetiche | 240 € | 480 € | 960 € |
| Persone (fondatore, poi supporto e contenuti) | 30.000 € | 60.000 € | 108.000 € |
| Commercialista e amministrazione | 1.800 € | 3.000 € | 4.800 € |
| **Totale costi fissi all'anno** | **33.600 €** | **67.920 €** | **124.560 €** |

Due cose che **non** stanno in questa tabella, di proposito:

- **la produzione video** non è un costo fisso: è già dentro il margine del §3,
  sottratta cliente per cliente. Metterla anche qui la conterebbe due volte;
- **la commissione di incasso** è già dentro la contribuzione, per lo stesso
  motivo.

Un solo dato di questa tabella è verificabile oggi: il costo dell'intelligenza
artificiale per i testi, **misurato a 2,47 € in 26 giorni** — l'1,5% del costo
totale. Il costo di questo prodotto è la generazione video, tutto il resto è
rumore.

---

## 5. Incasso e netto

Tre scenari. Il **caso peggiore** assume che ogni cliente consumi tutta la sua
quota; il **caso centrale** assume il 70%.

### Caso peggiore — consumo al 100%

| | 50 clienti | 200 clienti | 500 clienti |
|---|---|---|---|
| **Incasso all'anno** | **86.622 €** | **346.489 €** | **866.223 €** |
| Produzione e commissioni | −45.518 € | −182.075 € | −455.187 € |
| Margine di contribuzione | 41.104 € | 164.414 € | 411.036 € |
| Costi fissi | −33.600 € | −67.920 € | −124.560 € |
| Acquisizione e rimpiazzo | −5.866 € | −23.464 € | −58.661 € |
| **NETTO** | **1.637 €** | **73.030 €** | **227.815 €** |

### Caso centrale — consumo al 70%

| | 50 clienti | 200 clienti | 500 clienti |
|---|---|---|---|
| **Incasso all'anno** | **86.622 €** | **346.489 €** | **866.223 €** |
| Margine di contribuzione | 53.980 € | 215.918 € | 539.796 € |
| Costi fissi e acquisizione | −39.466 € | −91.384 € | −183.221 € |
| **NETTO** | **14.514 €** | **124.534 €** | **356.575 €** |

*«Acquisizione e rimpiazzo» presume che il 6% dei clienti se ne vada ogni ciclo
— circa tre su quattro in un anno — e che sostituirne uno costi 150 €. Sono due
ipotesi, entrambe da verificare col primo centinaio di clienti.*

### Il numero che conta più di tutti

> **Il pareggio è a 48 clienti paganti** nel caso peggiore, **a 35** nel caso
> centrale.

Non 5.000. Non 500. Quarantotto. È il numero che dice se questo business ha
bisogno di capitale per esistere, e la risposta è no: ha bisogno di capitale per
crescere in fretta, che è una cosa diversa e si può decidere dopo.

---

## 6. Il mercato italiano

Tutti i numeri di questa sezione sono **verificati** e la fonte è citata.

| Quanti sono | Numero | Fonte |
|---|---|---|
| Negozi online su Shopify in Italia | **54.252**, +20% sull'anno | Store Leads, Q4 2025 |
| Aziende italiane che vendono online, censite e attive | **12.083** | Casaleggio Associati, ottobre 2025 |
| Content creator in Italia | **37.700** | I-Com, 2024 |
| Agenzie di comunicazione | **18.000**, di cui 8.000 web agency | ISTAT, 2024 |

E quanto spendono:

| | Valore | Fonte |
|---|---|---|
| Pubblicità su internet in Italia, 2025 | **6,2 miliardi €**, +11% | Osservatorio Internet Media, Politecnico di Milano |
| Previsione 2026 | **7 miliardi €**, +12% | idem |
| Solo il comparto video, 2026 | **2,9 miliardi €**, +16% | idem |
| Vendite online in Italia, 2024 | **85,4 miliardi €**, +6% | Casaleggio Associati |

### Il calcolo del mercato

**Mercato totale** — tutti quelli che in Italia pubblicano pubblicità e
potrebbero usare lo strumento: negozi online, creator e agenzie fanno
**circa 110.000 soggetti**. A 1.732 € all'anno di canone medio sono
**190 milioni di euro** teorici all'anno.

**Mercato raggiungibile** — quelli che davvero girano creatività con continuità
e hanno un budget: le 12.083 aziende censite come attive, più la parte di
creator che monetizza (stimata al 10%, cioè 3.770), più le 8.000 web agency.
Fanno **circa 24.000 soggetti**, cioè **41 milioni di euro** all'anno.

**Quota ottenibile** — nei prossimi tre anni:

| Quota del mercato raggiungibile | Clienti | Incasso all'anno |
|---|---|---|
| 1% | 239 | **413.000 €** |
| 2% | 477 | **826.000 €** |
| 3% | 716 | **1.240.000 €** |

Lo scenario da 500 clienti del §5 è il **2,1%** del mercato raggiungibile
italiano. Non è una quota che richiede di dominare un settore: è una quota che
richiede di essere trovati.

### Perché il prezzo non è l'ostacolo

Un'azienda che spende 3.000 € al mese in pubblicità paga il Piano B **119,90 €**:
il **4% del proprio budget pubblicitario** per produrre tutte le creatività che
manda in campagna.

Lo standard di settore per la produzione creativa è fra il 10% e il 20% del
budget media. Siamo a un quarto della fascia bassa, e a fronte di una produzione
che non richiede né agenzia né troupe. **Il rischio commerciale non è che il
prezzo sia alto: è che sia troppo basso per essere preso sul serio** da chi
spende davvero.

---

## 7. Dove siamo oggi, senza abbellimenti

| | |
|---|---|
| Prodotto | **costruito e in produzione** |
| Pubblicità già prodotte con lo strumento | **31 campagne**, 640 scene, 335 clip |
| Costo di produzione | **misurato al centesimo** |
| Clienti paganti | **zero** |
| Incasso a oggi | **zero** |

Il sistema misura il proprio costo meglio di quanto la maggior parte delle
aziende misuri il proprio, e non ha ancora incassato un euro. Le due cose non
sono in contraddizione: la prima è il lavoro fatto, la seconda è il lavoro da
fare.

Fra le due c'è un pezzo mancante concreto e piccolo: **il collegamento fra il
sistema di pagamento e l'attivazione dell'account**. Il meccanismo di incasso è
scritto, firmato e testato; manca la tabella che dice quale prodotto pagato
corrisponde a quale piano. È mezza giornata di lavoro, e finché non è fatta un
cliente può pagare e non ricevere niente.

Esiste anche una prova commerciale interna — un marchio di prodotti fisici,
ONYX, gestito con questo stesso sistema — che nei mesi da maggio a luglio 2026
ha fatturato fra 786 € e 2.761 € al mese con un margine netto positivo, e che
in agosto è in perdita per un calo delle consegne in contrassegno. È una prova
onesta e va presentata così: **serve a dimostrare che il sistema misura, non
che il sistema arricchisce.**

---

## 8. Come si rompe

Cinque rischi veri, in ordine di quanto sono probabili.

1. **Nessuno ci trova.** È il rischio principale e non è tecnico. Il prodotto è
   costruito, il mercato esiste ed è misurato, ma non abbiamo pubblico. Il
   pareggio a 48 clienti è raggiungibile; trovare i primi 48 è il lavoro vero.
2. **I clienti se ne vanno presto.** Il modello regge con un abbandono del 6% per
   ciclo. Se fosse del 15%, lo sconto d'ingresso passerebbe dal costare il 18,6%
   del valore di un cliente al costarne il **37,4%**, e il pareggio si
   allontanerebbe. Il segnale da guardare non è quanti si iscrivono: è quante
   pubblicità pubblica un cliente nel primo mese.
3. **Il fornitore alza i prezzi.** I costi di generazione sono in tabella e
   versionati, quindi un aumento si vede subito e la storia non si riscrive. Ma
   non c'è cuscinetto: il fornitore non fa sconti di volume, verificato. Un
   aumento del 30% toglierebbe 9 € per cliente per ciclo sul Piano A.
4. **Un fondatore solo.** Supporto, sviluppo, vendita e contenuti sulla stessa
   persona. Il primo collo di bottiglia non sarà il prodotto: sarà l'assistenza
   al cliente numero venti.
5. **Il mercato italiano ha un soffitto.** 24.000 soggetti raggiungibili sono un
   mercato da qualche milione, non da centinaia. A 700–1.000 clienti il soffitto
   si vede, e la mossa successiva è aprire in inglese — dove il prodotto funziona
   già, perché gestisce otto lingue, ma dove la concorrenza è diversa.

---

## 9. Cosa serve, e per fare cosa

Il business non ha bisogno di capitale per esistere: ha bisogno di capitale per
non impiegare tre anni ad arrivare dove può arrivare in uno.

| A cosa | Perché |
|---|---|
| **Contenuti e distribuzione** | è il collo di bottiglia unico. Il prodotto c'è, il pubblico no |
| **Una persona sull'assistenza** | libera il fondatore dal supporto, che è ciò che oggi limiterebbe la crescita oltre i 20 clienti |
| **Anticipo sulla produzione** | comprare capacità dal fornitore prima di venderla, invece che dopo |

Ogni euro investito in acquisizione ha un ritorno calcolabile: un cliente costa
150 € (ipotesi) e lascia **822 € di margine** nel caso peggiore, **1.080 €** in
quello centrale. È un rapporto fra 5 e 7 a 1, e regge anche se il costo di
acquisizione fosse il doppio.

---

## Nota sul metodo

Questo documento non contiene numeri arrotondati per convenienza. Dove un dato
manca è scritto che manca; dove è una stima è scritto che è una stima e da cosa
dipende. La matematica del listino è codice verificato da 78 controlli
automatici, e chiunque può rieseguirla.

È una scelta deliberata: un business plan si legge una volta e si usa per tre
anni, e un numero comodo scritto oggi diventa una decisione sbagliata a marzo.

**Fonti esterne:** [Store Leads — Shopify in Italia](https://storeleads.app/reports/shopify/IT/top-stores) ·
[Casaleggio Associati — Ecommerce Italia](https://www.casaleggio.it/e-commerce/) ·
[Osservatorio Internet Media, Politecnico di Milano](https://www.osservatori.net/comunicato/internet-media/internet-advertising-italia-in-crescita/) ·
[I-Com via Food Affairs — creator in Italia](https://www.foodaffairs.it/2025/03/11/creator-economy-in-italia-ci-sono-37-700-content-creator-ecco-come-costruire-un-business-indipendente-da-social-e-influencer/) ·
[Analisi di mercato agenzie di comunicazione](https://www.bsness.com/analisi-di-mercato/analisi-mercato-agenzia-comunicazione/)
