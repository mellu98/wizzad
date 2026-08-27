/**
 * Le prove delle procedure del team.
 *
 * `npx tsx scripts/prova-kb.ts`. Nessun database.
 *
 * Qui si decide un CONFINE: chi entra come ospite deve vedere il suo spazio e
 * nient'altro. Un errore da questa parte non si vede come un errore — si vede
 * come una persona esterna che legge le procedure di un altro cliente.
 */

import {
  permesso, spaziVisibili, albero, inOrdine, avanzamento, slug,
  indiceInterno, ancore, senzaTitoloDoppio, estratto, pezziEvidenziati,
  blocchi, inline, minutiDiLettura,
  type Spazio, type Pagina, type Accesso,
} from "../lib/kb-conti";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

const sp = (id: number, x: Partial<Spazio> = {}): Spazio => ({
  id, nome: `Spazio ${id}`, slug: `s${id}`, descrizione: null, icona: null, ordine: id, percorso: false, ...x,
});
const ads = sp(1, { nome: "Ads" });
const form = sp(2, { nome: "Formazione", percorso: true });
const spazi = [ads, form];
const accessi: Accesso[] = [{ spazio_id: 2, email: "Nuovo@Team.it", ruolo: "lettore" }];

// ─────────────────────────────────────────────────────────────
sezione("CHI VEDE COSA");

prova("il superadmin vede tutto",
  permesso({ email: "io@x.it", ruolo: "superadmin", brand: "altro" }, ads, [], "onyx").puoLeggere);
// Le procedure sono uno strumento INTERNO, non una funzione che il cliente
// compra: l'owner del tenant non le vede a meno che non sia invitato. È il
// punto che è cambiato quando sono passate dentro la plancia.
prova("l'owner del tenant NON vede gli spazi senza invito",
  !permesso({ email: "o@x.it", ruolo: "owner", brand: "onyx" }, ads, [], "onyx").puoLeggere);
prova("nemmeno un member", 
  !permesso({ email: "m@x.it", ruolo: "member", brand: "onyx" }, ads, [], "onyx").puoLeggere);
prova("ma con un invito entra, col ruolo dell'invito e non col suo",
  permesso({ email: "nuovo@team.it", ruolo: "owner", brand: "onyx" }, form, accessi, "onyx").puoLeggere &&
  !permesso({ email: "nuovo@team.it", ruolo: "owner", brand: "onyx" }, form, accessi, "onyx").puoScrivere);
prova("un redattore invitato scrive, un lettore no",
  permesso({ email: "red@x.it", ruolo: "ospite", brand: "onyx" }, form,
            [{ spazio_id: 2, email: "red@x.it", ruolo: "redattore" }], "onyx").puoScrivere &&
  !permesso({ email: "nuovo@team.it", ruolo: "ospite", brand: "onyx" }, form, accessi, "onyx").puoScrivere);

prova("l'ospite invitato legge SOLO lo spazio dell'invito",
  permesso({ email: "nuovo@team.it", ruolo: "ospite", brand: "onyx" }, form, accessi, "onyx").puoLeggere &&
  !permesso({ email: "nuovo@team.it", ruolo: "ospite", brand: "onyx" }, ads, accessi, "onyx").puoLeggere);

prova("l'email si confronta senza badare a maiuscole e spazi",
  permesso({ email: "  NUOVO@team.IT ", ruolo: "ospite", brand: "onyx" }, form, accessi, "onyx").puoLeggere);

prova("un ospite senza invito non entra: «nessun invito», non un forse",
  permesso({ email: "estraneo@x.it", ruolo: "ospite", brand: "onyx" }, form, accessi, "onyx").motivo === "nessun invito per questo spazio");

// Il confine fra AZIENDE viene prima dell'invito: un invito è una riga, i
// brand sono clienti diversi.
prova("un invito non fa entrare nel brand di un altro",
  !permesso({ email: "nuovo@team.it", ruolo: "ospite", brand: "altro-brand" }, form, accessi, "onyx").puoLeggere);
prova("nemmeno un superadmin per sbaglio: lui passa perché è superadmin, non per il brand",
  permesso({ email: "io@x.it", ruolo: "superadmin", brand: "altro-brand" }, ads, [], "onyx").puoLeggere);
prova("senza sessione non si legge niente",
  !permesso({ email: null, ruolo: null, brand: null }, ads, [], "onyx").puoLeggere);

// Il coach: il manuale è lo strumento con cui conduce, non una stanza in cui
// va invitato. Ma leggere non è scrivere.
prova("il coach legge gli spazi del suo brand senza invito",
  permesso({ email: "c@x.it", ruolo: "coach", brand: "onyx" }, ads, [], "onyx").puoLeggere &&
  permesso({ email: "c@x.it", ruolo: "coach", brand: "onyx" }, form, [], "onyx").puoLeggere);
prova("il coach NON scrive nel manuale senza un invito da redattore",
  !permesso({ email: "c@x.it", ruolo: "coach", brand: "onyx" }, ads, [], "onyx").puoScrivere);
prova("un invito da redattore vale anche per il coach",
  permesso({ email: "c@x.it", ruolo: "coach", brand: "onyx" }, form,
            [{ spazio_id: 2, email: "c@x.it", ruolo: "redattore" }], "onyx").puoScrivere);
prova("il coach di un brand non legge il manuale di un altro",
  !permesso({ email: "c@x.it", ruolo: "coach", brand: "altro-brand" }, ads, [], "onyx").puoLeggere);
prova("un coach vede tutti gli spazi del suo brand, non uno",
  spaziVisibili({ email: "c@x.it", ruolo: "coach", brand: "onyx" }, spazi, accessi, "onyx").length === spazi.length);

prova("l'elenco degli spazi è già filtrato per chi guarda",
  spaziVisibili({ email: "nuovo@team.it", ruolo: "ospite", brand: "onyx" }, spazi, accessi, "onyx")
    .map((s) => s.id).join(",") === "2");

// ─────────────────────────────────────────────────────────────
sezione("L'INDICE");

const pg = (id: number, x: Partial<Pagina> = {}): Pagina => ({
  id, spazio_id: 2, parent_id: null, titolo: `P${id}`, slug: `p${id}`, ordine: id, pubblicata: true, ...x,
});
const pagine = [
  pg(1, { titolo: "Introduzione", ordine: 1 }),
  pg(3, { titolo: "Capitolo 1", ordine: 2 }),
  pg(4, { titolo: "1.1", parent_id: 3, ordine: 1 }),
  pg(5, { titolo: "1.2", parent_id: 3, ordine: 2 }),
  pg(9, { titolo: "Orfana", parent_id: 999, ordine: 9 }),
  pg(10, { titolo: "Bozza", ordine: 10, pubblicata: false }),
];

const a = albero(pagine, { soloPubblicate: true });
prova("le bozze non entrano nell'indice di chi legge", !inOrdine(a).some((p) => p.titolo === "Bozza"));
prova("una pagina orfana risale alla radice invece di sparire",
  a.some((n) => n.titolo === "Orfana"));
prova("i figli stanno sotto il loro capitolo, in ordine",
  a.find((n) => n.id === 3)?.figli.map((f) => f.titolo).join(",") === "1.1,1.2");
prova("l'ordine di lettura è quello dell'indice, non quello degli id",
  inOrdine(a).map((p) => p.titolo).join(" > ") === "Introduzione > Capitolo 1 > 1.1 > 1.2 > Orfana");

// ─────────────────────────────────────────────────────────────
sezione("A CHE PUNTO È UNA PERSONA");

const zero = avanzamento(pagine, new Set());
prova("all'inizio: zero per cento e la prima da leggere",
  zero.percentuale === 0 && zero.prossima?.titolo === "Introduzione");

const dopoDue = avanzamento(pagine, new Set([1, 3]));
prova("la prossima è la prima NON letta nell'ordine, non una a caso",
  dopoDue.prossima?.titolo === "1.1");
prova("la percentuale conta solo le pubblicate", dopoDue.totali === 5);

const tutte = avanzamento(pagine, new Set([1, 3, 4, 5, 9]));
prova("finito: cento per cento e nessuna prossima",
  tutte.percentuale === 100 && tutte.prossima === null);
prova("uno spazio vuoto non dice «zero per cento»: dice che non lo sa",
  avanzamento([], new Set()).percentuale === null);

// ─────────────────────────────────────────────────────────────
sezione("GLI SLUG");

prova("accenti e spazi diventano un URL leggibile", slug("Come si girano le ADS") === "come-si-girano-le-ads");
prova("un titolo di soli simboli non produce uno slug vuoto", slug("«...»") === "senza-titolo");

// ─────────────────────────────────────────────────────────────
sezione("IL TESTO DI UNA PROCEDURA");

const b = blocchi([
  "# Come si risponde a un reso",
  "",
  "Prima si **legge** l'ordine, poi si risponde.",
  "Due righe di seguito sono lo stesso paragrafo.",
  "",
  "- [ ] aprire la scheda",
  "- [x] controllare la data",
  "",
  "1. primo",
  "2. secondo",
  "",
  "> Non si promette mai un rimborso prima di aver visto la merce.",
  "",
  "```sql",
  "select * from ordini -- **non** e' grassetto qui",
  "```",
  "---",
].join("\n"));

prova("il titolo diventa un titolo, col suo livello",
  b[0].b === "titolo" && b[0].livello === 1);
prova("due righe di seguito sono un paragrafo solo",
  b[1].b === "para" && b.filter((x) => x.b === "para").length === 1);
prova("le spunte sono un blocco a parte dagli elenchi",
  b[2].b === "spunta" && b[2].voci.length === 2 && b[2].voci[1].fatta === true);
prova("l'elenco numerato non si fonde con quello puntato",
  b[3].b === "elenco" && b[3].ordinato === true && b[3].voci.length === 2);
prova("la citazione resta una citazione", b[4].b === "citazione");
prova("dentro il codice il markdown non vale: e' il punto di un blocco di codice",
  b[5].b === "codice" && b[5].lingua === "sql" && b[5].testo.includes("**non**"));
prova("tre trattini sono una riga", b[6].b === "riga");

const grassetto = inline("Prima si **legge** l'ordine");
prova("il grassetto e' un pezzo tipizzato, non dell'HTML",
  grassetto.length === 3 && grassetto[1].t === "forte" && grassetto[1].v === "legge");

const link = inline("vedi [la scheda](https://esempio.it/x)");
prova("un link normale resta un link",
  link.some((x) => x.t === "link" && x.href === "https://esempio.it/x"));

// La falla classica di ogni wiki scritto da piu' persone.
const cattivo = inline("[clicca](javascript:alert(1))");
prova("javascript: in un link non diventa un link: diventa testo",
  cattivo.every((x) => x.t === "testo") && cattivo.map((x) => x.v).join("").includes("javascript:"));
prova("un link relativo passa", inline("[qui](/procedure)").some((x) => x.t === "link"));

prova("una procedura vuota non ha blocchi", blocchi("").length === 0);
prova("i minuti di lettura non sono mai zero", minutiDiLettura("due parole") === 1);

// ─────────────────────────────────────────────────────────────
// L'indice di una pagina, e il titolo doppio
//
// Una procedura è diciassette minuti di lettura, e chi la apre dieci minuti
// prima di una call cerca una sezione, non legge tutto.

console.log("\n— L'indice interno —");
const bl = blocchi(`# (0) ONBOARDING

## 1. Obiettivo

testo

## 2. Quando si attiva

testo

## OUTCOME

testo

## OUTCOME

altro testo
`);

const idx = indiceInterno(bl);
prova("l'indice prende tutti i titoli", idx.length === 5);
prova("l'ancora è lo slug del testo", idx[1].ancora === "1-obiettivo");
prova("due sezioni con lo stesso titolo hanno ancore diverse",
  idx[3].ancora === "outcome" && idx[4].ancora === "outcome-2");
prova("le ancore del render sono le stesse dell'indice",
  ancore(bl).filter(Boolean).join(",") === idx.map((v) => v.ancora).join(","));

console.log("\n— Il titolo doppio —");
prova("il primo titolo che ripete il nome della pagina se ne va",
  senzaTitoloDoppio(bl, "(0) ONBOARDING").length === bl.length - 1);
prova("un titolo diverso resta dov'è",
  senzaTitoloDoppio(bl, "Un'altra pagina").length === bl.length);
prova("una pagina che comincia con del testo non perde niente",
  senzaTitoloDoppio(blocchi("solo testo\n\n## Titolo"), "solo testo").length === 2);


console.log("\n— La ricerca —");
const lungo = "Il prezzo unitario non è il costo. Il costo è il landed cost, cioè quanto ti costa davvero un pezzo una volta arrivato in magazzino, spedizione compresa.";
prova("l'estratto contiene la parola cercata",
  estratto(lungo, "landed cost").includes("landed cost"));
prova("l'estratto dichiara che è tagliato",
  estratto(lungo, "magazzino").startsWith("…"));
prova("una parola che non c'è restituisce l'inizio, non il vuoto",
  estratto(lungo, "zzz").length > 0);
prova("senza domanda l'estratto è l'inizio del testo",
  estratto(lungo, "").startsWith("Il prezzo"));

prova("l'evidenziazione trova tutte le occorrenze",
  pezziEvidenziati("costo, costo e ancora costo", "costo").filter((p) => p.on).length === 3);
prova("l'evidenziazione non bada alle maiuscole",
  pezziEvidenziati("Landed Cost", "landed").some((p) => p.on && p.t === "Landed"));
prova("senza domanda niente è evidenziato",
  pezziEvidenziati("testo", "").every((p) => !p.on));

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
