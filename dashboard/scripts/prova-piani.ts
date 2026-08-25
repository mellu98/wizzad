/**
 * Le prove del controllo di coerenza del listino.
 *
 * `npx tsx scripts/prova-piani.ts`. Nessun database.
 *
 * Un piano sbagliato non fallisce: vende. Queste prove servono a far fallire
 * qui quello che altrimenti fallisce dopo il pagamento di un cliente.
 */

import { rilieviListino, type Piano } from "../lib/piani-coerenza";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

const GATE = { autoediting: "il render", corsia_preferenziale: "la coda", metatracker: "il Brandtracker" };
const UMANE = new Set(["onboarding", "call_founder", "corso", "whatsapp", "sconto_agency"]);

const p = (x: Partial<Piano>): Piano => ({
  slug: "x", nome: "X", prezzo_mese: 99, attivo: true, pubblico: true, gratuito: false,
  moduli: ["studio"], funzioni: [], tetto_ai: 10, prova_giorni: 0,
  crediti_settimane: [], ciclo_giorni: 28, ...x,
});

// Un listino sano, che serve anche da base: senza, ogni prova dovrebbe
// ripetere la funzione con gate posseduta da qualcuno.
const sano = [p({ slug: "completo", moduli: ["studio", "clipping", "numeri", "commerce"],
  funzioni: ["autoediting", "corsia_preferenziale", "metatracker"] })];

// ─────────────────────────────────────────────────────────────
sezione("UN LISTINO SANO NON PRODUCE RUMORE");
prova("nessun rilievo", rilieviListino(sano, GATE, UMANE).length === 0);

// ─────────────────────────────────────────────────────────────
sezione("QUELLO CHE BLOCCA IL CLIENTE");

const numeriSoli = rilieviListino([...sano, p({ slug: "mezzo", moduli: ["studio", "numeri"] })], GATE, UMANE);
prova("numeri senza commerce: blocca",
  numeriSoli.some((r) => r.slug === "mezzo" && r.gravita === "blocca" && /riempirsi/.test(r.cosa)));

const provaSecca = rilieviListino([...sano, p({ slug: "secco", prova_giorni: 14, tetto_ai: 0 })], GATE, UMANE);
prova("prova con tetto a zero: blocca",
  provaSecca.some((r) => r.slug === "secco" && r.gravita === "blocca"));
prova("stesso caso col tetto null (non solo zero)",
  rilieviListino([...sano, p({ slug: "nullo", prova_giorni: 7, tetto_ai: null })], GATE, UMANE)
    .some((r) => r.slug === "nullo" && r.gravita === "blocca"));

const vuoto = rilieviListino([...sano, p({ slug: "vuoto", moduli: [] })], GATE, UMANE);
prova("in vendita senza moduli: blocca", vuoto.some((r) => r.slug === "vuoto" && r.gravita === "blocca"));
prova("lo stesso piano NON pubblico non produce quel rilievo",
  !rilieviListino([...sano, p({ slug: "interno", moduli: [], pubblico: false })], GATE, UMANE)
    .some((r) => r.slug === "interno" && /nessun modulo/.test(r.cosa)));
prova("un piano spento non si controlla affatto",
  rilieviListino([...sano, p({ slug: "morto", attivo: false, moduli: [], prova_giorni: 30, tetto_ai: 0 })], GATE, UMANE)
    .every((r) => r.slug !== "morto"));

// ─────────────────────────────────────────────────────────────
sezione("LE ETICHETTE CHE NON ACCENDONO NIENTE");

const etichetta = rilieviListino([...sano, p({ slug: "eti", funzioni: ["teletrasporto"] })], GATE, UMANE);
prova("funzione senza gate: segnalata",
  etichetta.some((r) => r.slug === "eti" && /etichetta/.test(r.cosa)));
prova("le funzioni consegnate da persone NON sono un buco",
  !rilieviListino([...sano, p({ slug: "umano", funzioni: ["onboarding", "whatsapp"] })], GATE, UMANE)
    .some((r) => r.slug === "umano"));

prova("una funzione con gate che nessuno vende viene dichiarata chiusa a tutti",
  rilieviListino([p({ slug: "solo", funzioni: [], moduli: ["studio"] })], GATE, UMANE)
    .filter((r) => /chiusa a tutti/.test(r.cosa)).length === 3);

// ─────────────────────────────────────────────────────────────
sezione("IL RUBINETTO");

prova("ciclo diverso da 28 con crediti: da verificare",
  rilieviListino([...sano, p({ slug: "drift", crediti_settimane: [10, 5], ciclo_giorni: 30 })], GATE, UMANE)
    .some((r) => r.slug === "drift" && r.gravita === "verifica"));
prova("gratuito col rubinetto acceso: da verificare",
  rilieviListino([...sano, p({ slug: "regalo", gratuito: true, crediti_settimane: [10] })], GATE, UMANE)
    .some((r) => r.slug === "regalo" && /regala/.test(r.cosa)));

// ─────────────────────────────────────────────────────────────
sezione("LA SCALA DEI PIANI");

const scala = rilieviListino([
  p({ slug: "piccolo", prezzo_mese: 50, moduli: ["studio", "numeri", "commerce"],
      funzioni: ["autoediting", "corsia_preferenziale", "metatracker"] }),
  p({ slug: "grande", prezzo_mese: 200, moduli: ["studio"] }),
], GATE, UMANE);
prova("il piano caro che apre meno stanze viene segnalato",
  scala.some((r) => r.slug === "grande" && /perde una stanza/.test(r.cosa)));
prova("il piano economico non riceve quel rilievo",
  !scala.some((r) => r.slug === "piccolo" && /perde una stanza/.test(r.cosa)));
prova("la prova gratuita non è un gradino: non genera rilievi su chi paga",
  !rilieviListino([
    p({ slug: "prova", prezzo_mese: 0, prova_giorni: 14, tetto_ai: 5,
        moduli: ["studio", "clipping", "numeri", "commerce", "hermes"],
        funzioni: ["autoediting", "corsia_preferenziale", "metatracker"] }),
    p({ slug: "pagante", prezzo_mese: 99, moduli: ["studio"] }),
  ], GATE, UMANE).some((r) => /perde una stanza/.test(r.cosa)));
prova("a parità di prezzo nessun rilievo di scala",
  !rilieviListino([
    p({ slug: "a", prezzo_mese: 99, moduli: ["studio", "numeri", "commerce"],
        funzioni: ["autoediting", "corsia_preferenziale", "metatracker"] }),
    p({ slug: "b", prezzo_mese: 99, moduli: ["studio"] }),
  ], GATE, UMANE).some((r) => /perde una stanza/.test(r.cosa)));

// ─────────────────────────────────────────────────────────────
sezione("L'ORDINE");

const misto = rilieviListino([...sano,
  p({ slug: "b_verifica", funzioni: ["boh"] }),
  p({ slug: "a_blocca", moduli: ["numeri"] }),
], GATE, UMANE);
prova("chi blocca viene prima di chi va verificato", misto[0].gravita === "blocca");

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
