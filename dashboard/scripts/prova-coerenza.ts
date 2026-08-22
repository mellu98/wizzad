/**
 * Prove dell'allocatore di riferimenti.
 *
 * Il punto non è che il codice giri: è che DUE CHIAMATE CON GLI STESSI
 * INGRESSI DIANO LA STESSA LISTA. Se questa proprietà si rompe, venti clip
 * dello stesso avatar ricevono corredi diversi e la serie si scolla — e non
 * te ne accorgi finché non le guardi montate.
 *
 *   npx tsx scripts/prova-coerenza.ts
 */
import { allocaSlot, ripartisci, perderebbeIlVolto, contestoEffettivo, descriviAmbiente, cartaTesto, ancoraIdentita, QUOTE, PRIORITA } from "../lib/studio/coerenza";
import type { Riferimento, Ruolo } from "../lib/studio/coerenza";

let ko = 0;
function ok(cond: boolean, msg: string) {
  if (!cond) { ko++; console.log("  ✗", msg); } else { console.log("  ✓", msg); }
}
function eq(a: unknown, b: unknown, msg: string) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa !== sb) { ko++; console.log("  ✗", msg, "\n      atteso", sb, "\n      reale ", sa); }
  else console.log("  ✓", msg);
}

const rif = (ruolo: Ruolo, n: number): Riferimento[] =>
  Array.from({ length: n }, (_, i) => ({ url: `${ruolo}-${i + 1}`, ruolo, etichetta: `${ruolo} ${i + 1}` }));

console.log("\nRIPARTIZIONE");
{
  // Il caso vero di oggi: nano-banana-2, 14 slot, tutto disponibile.
  const presenti = { volto: 6, set: 1, outfit: 3, luogo: 5, prodotto: 3, scena: 4 } as Record<Ruolo, number>;
  const q = ripartisci(presenti, 14);
  eq(q, { volto: 4, set: 1, outfit: 2, luogo: 3, prodotto: 2, scena: 2 }, "con 14 slot ognuno prende la sua quota");
  ok(PRIORITA.reduce((s, r) => s + q[r], 0) === 14, "le quote sommano esattamente a 14");
}
{
  // Kling: due slot, e il primo è il fotogramma. Resta solo l'identità.
  const q = ripartisci({ volto: 4, set: 1, outfit: 2, luogo: 3, prodotto: 2, scena: 2 } as Record<Ruolo, number>, 2);
  eq(q, { volto: 2, set: 0, outfit: 0, luogo: 0, prodotto: 0, scena: 0 }, "con 2 slot sopravvive solo il volto");
}
{
  const q = ripartisci({ volto: 4, set: 0, outfit: 2, luogo: 3, prodotto: 0, scena: 0 } as Record<Ruolo, number>, 6);
  eq(q, { volto: 4, set: 0, outfit: 2, luogo: 0, prodotto: 0, scena: 0 }, "a 6 slot il luogo cade dopo l'outfit");
}
{
  // Il minimo: un volto entra sempre, anche quando gli slot sono finiti.
  const q = ripartisci({ volto: 3, set: 1, outfit: 2, luogo: 3, prodotto: 2, scena: 2 } as Record<Ruolo, number>, 1);
  eq(q, { volto: 1, set: 0, outfit: 0, luogo: 0, prodotto: 0, scena: 0 }, "con un solo slot resta un volto");
}
{
  const q = ripartisci({ volto: 0, set: 0, outfit: 0, luogo: 2, prodotto: 0, scena: 0 } as Record<Ruolo, number>, 5);
  eq(q, { volto: 0, set: 0, outfit: 0, luogo: 2, prodotto: 0, scena: 0 }, "senza volto non si inventa un minimo dal nulla");
}

console.log("\nALLOCAZIONE");
{
  const dispo = [...rif("scena", 3), ...rif("volto", 6), ...rif("luogo", 4), ...rif("outfit", 2)];
  const a = allocaSlot(dispo, 14);
  const b = allocaSlot(dispo, 14);
  eq(a, b, "due chiamate con gli stessi ingressi danno la stessa lista");
  eq(a.map((x) => x.ruolo), ["volto","volto","volto","volto","outfit","outfit","luogo","luogo","luogo","scena","scena"],
     "l'ordine di uscita è quello di priorità, non quello di ingresso");
  eq(a.slice(0, 4).map((x) => x.url), ["volto-1","volto-2","volto-3","volto-4"],
     "dentro un ruolo si tiene l'ordine di arrivo");
}
{
  // Lo stesso avatar in due scene diverse: cambia la regia, non il corredo.
  const base = [...rif("volto", 4), ...rif("outfit", 2), ...rif("luogo", 3)];
  const scenaA = allocaSlot([...base, ...rif("scena", 2)], 14);
  const scenaB = allocaSlot([...base, ...rif("prodotto", 1)], 14);
  eq(scenaA.slice(0, 9), scenaB.slice(0, 9), "volto, outfit e luogo restano identici fra due scene della stessa serie");
}
{
  const doppi: Riferimento[] = [
    { url: "a", ruolo: "volto", etichetta: "primo" },
    { url: "a", ruolo: "prodotto", etichetta: "secondo" },
    { url: "b", ruolo: "volto", etichetta: "terzo" },
  ];
  const a = allocaSlot(doppi, 14);
  eq(a.map((x) => x.url), ["a", "b"], "lo stesso url non entra due volte con due etichette diverse");
  eq(a[0].etichetta, "primo", "del duplicato sopravvive la prima occorrenza");
}
{
  eq(allocaSlot(rif("volto", 3), 0), [], "zero slot: nessun riferimento, non un errore");
  eq(allocaSlot([], 14), [], "nessun riferimento disponibile: lista vuota");
  const senzaUrl = allocaSlot([{ url: "", ruolo: "volto", etichetta: "x" }, ...rif("volto", 1)], 14);
  eq(senzaUrl.map((x) => x.url), ["volto-1"], "gli url vuoti vengono scartati");
}

console.log("\nIL VOLTO NON SI PERDE IN SILENZIO");
{
  // Il caso vero: un modello che non accetta riferimenti (in catalogo c'è
  // google/nano-banana, ref_field nullo) fa uscire una lista vuota anche con
  // sei foto in mano. Se nessuno se ne accorge, l'ad esce con un'altra faccia.
  const conVolto = [...rif("volto", 6), ...rif("luogo", 2)];
  ok(perderebbeIlVolto(conVolto, 0), "modello senza riferimenti + avatar = va rifiutato, non degradato");
  ok(!perderebbeIlVolto(conVolto, 1), "con un solo slot il volto entra: si può procedere");
  ok(!perderebbeIlVolto(conVolto, 14), "con tutti gli slot, nessun problema");
  ok(!perderebbeIlVolto(rif("luogo", 3), 0), "senza avatar non si blocca niente: non c'è volto da perdere");
  ok(!perderebbeIlVolto([], 0), "nessun riferimento: non è un errore");
  ok(perderebbeIlVolto([{ url: "a", ruolo: "volto", etichetta: "x" }], 0), "basta un volto solo per far scattare il blocco");
  ok(!perderebbeIlVolto([{ url: "", ruolo: "volto", etichetta: "x" }], 0), "un volto con url vuoto non è un volto");
}

console.log("\nAMBIENTE");
{
  const a = { nome: "Studio casa", outfit: "black crewneck", luogo: "home office, wood desk", luce: "soft key from the left", inquadratura: "35mm, chest-up" };
  const t = descriviAmbiente(a);
  ok(t.indexOf("Location:") < t.indexOf("Wardrobe:"), "l'ordine dei blocchi è fisso: luogo prima di vestiti");
  ok(t.indexOf("Wardrobe:") < t.indexOf("Lighting:"), "vestiti prima di luce");
  ok(t.indexOf("Lighting:") < t.indexOf("Camera:"), "luce prima di inquadratura");
  eq(descriviAmbiente(a), descriviAmbiente(a), "stesso ambiente, stesso testo");
  eq(descriviAmbiente(null), "", "nessun ambiente: stringa vuota, non un blocco vuoto");
  eq(descriviAmbiente({ nome: "x", outfit: null, luogo: null, luce: null, inquadratura: null }), "",
     "ambiente senza campi compilati: stringa vuota");
}
{
  const parziale = descriviAmbiente({ nome: "x", outfit: "white shirt", luogo: null, luce: null, inquadratura: null });
  ok(parziale.includes("Wardrobe: white shirt") && !parziale.includes("Location"),
     "i campi vuoti non producono frasi a vuoto che il modello riempirebbe");
}

console.log("\nSET CONTRO AMBIENTE");
{
  const amb = { nome: "x", outfit: "white shirt", luogo: "kitchen", luce: null, inquadratura: null };
  eq(contestoEffettivo(null, amb), amb, "senza set, l'ambiente parla");
  eq(contestoEffettivo("", amb), amb, "set vuoto = nessun set");
  eq(contestoEffettivo("https://x/set.jpg", amb), null,
     "col set il fotogramma vince: una foto è prova, una descrizione è un'intenzione");
  eq(contestoEffettivo("https://x/set.jpg", null), null, "set senza ambiente: niente da dire");
  eq(descriviAmbiente(contestoEffettivo("https://x/set.jpg", amb)), "",
     "e il testo dell'ambiente non finisce nel prompt a contraddire la foto");
}

console.log("\nCARTA D'IDENTITÀ");
{
  const c = { eta: "early 30s", corporatura: "slim", capelli: "short dark", tratti: "trimmed beard", incarnato: "olive", occhiali: null, base: null };
  const t = cartaTesto("Marco", c);
  ok(t.startsWith("Marco — "), "la carta si apre col nome");
  ok(t.indexOf("apparent age") < t.indexOf("build"), "l'ordine dei campi è fisso");
  ok(!t.includes("eyewear"), "i campi vuoti non compaiono");
  eq(cartaTesto("Marco", c), cartaTesto("Marco", c), "stessa carta, stesso testo — nessuna parafrasi");
  eq(cartaTesto("Marco", null), "", "carta assente: stringa vuota");
  eq(cartaTesto("Marco", { eta: null, corporatura: null, capelli: null, tratti: null, incarnato: null, occhiali: null, base: null }), "",
     "carta tutta vuota: stringa vuota");
}

console.log("\nANCORA");
{
  ok(ancoraIdentita("foto").includes("reference photos"), "con le foto allegate si cita le foto");
  ok(ancoraIdentita("frame").includes("start frame"), "in image-to-video si cita il fotogramma");
  ok(!ancoraIdentita("testo").includes("reference"), "senza immagini NON si parla di riferimenti inesistenti");
}

console.log("\nQUOTE");
{
  const somma = PRIORITA.reduce((s, r) => s + QUOTE[r], 0);
  ok(somma === 14, `le quote sommano alla capienza del modello immagine (${somma} = 14)`);
  ok(QUOTE.volto >= 3, "almeno tre volti di quota: sotto i tre angoli il modello ricostruisce i lati che non ha visto");
}

console.log(ko === 0 ? "\nTutte le prove passano.\n" : `\n${ko} prove fallite.\n`);
process.exit(ko === 0 ? 0 : 1);
