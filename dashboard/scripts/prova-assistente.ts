// Prove di `lib/studio/assistente-conti.ts`: domande e bottoni della chat.
//
// `npx tsx scripts/prova-assistente.ts` dalla cartella dashboard.

import {
  DESTINAZIONI, FUNZIONI, MAX_BOTTONI, bottone, bottoniDaAzioni, sceneDaAzioni,
  testoPerStoria, unisci, validaBottoni, validaDomanda,
} from "../lib/studio/assistente-conti";
import { NAV_STUDIO } from "../lib/studio/nav";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };

console.log("\nI BOTTONI VENGONO DAL CATALOGO");
{
  prova("un progetto si apre col suo id", bottone("progetto", { id: 12 })?.href === "/studio/12");
  prova("senza id il bottone del progetto non nasce", bottone("progetto") === null);
  prova("un id non intero non nasce", bottone("progetto", { id: 1.5 }) === null && bottone("progetto", { id: -3 }) === null);
  prova("una destinazione inventata non nasce", bottone("admin") === null && bottone("https://evil") === null);
  prova("l'angolo viaggia codificato nell'indirizzo", bottone("framework", { testo: "450 € & 44,90 €" })?.href === `/studio/framework?angolo=${encodeURIComponent("450 € & 44,90 €")}`);
  prova("l'etichetta del modello si usa, ma accorciata", (bottone("libreria", { etichetta: "x".repeat(200) })?.etichetta.length ?? 0) === 48);
  const v = validaBottoni([{ dest: "progetto", id: 7 }, { dest: "hack", href: "/admin" }, { dest: "progetto", id: 7 }, "stringa", null]);
  prova("dal modello passano solo destinazioni vere, senza doppioni", v.length === 1 && v[0].href === "/studio/7");
  prova("un href proposto dal modello viene ignorato", validaBottoni([{ dest: "bibbia", href: "https://altro.it" }])[0].href === "/bibbia");
  prova("mai più di quattro", unisci(Object.keys(DESTINAZIONI).map((d) => bottone(d, { id: 1 })!).filter(Boolean)).length === MAX_BOTTONI);
  prova("non è un array → nessun bottone", validaBottoni({ dest: "bibbia" }).length === 0);
}

console.log("\nLE PAGINE ESISTONO");
{
  const navHref = new Set(NAV_STUDIO.map((v) => v.href));
  const fuoriNav = new Set(["/bibbia", "/bibbia/04-strategia", "/hermes/approvazioni"]);
  const semplici = Object.entries(DESTINAZIONI)
    .map(([k, d]) => [k, d.href({ id: 1 })] as const)
    .filter(([k]) => k !== "progetto" && k !== "editor");
  const mancanti = semplici.filter(([, h]) => h && !navHref.has(h.split("?")[0]) && !fuoriNav.has(h.split("?")[0]));
  prova(`ogni destinazione senza id è una voce della nav dello Studio (${mancanti.map(([k]) => k).join(", ") || "tutte"})`, mancanti.length === 0);
}

console.log("\nLA DOMANDA");
{
  const d = validaDomanda({ domanda: "Quale angolo usiamo?", opzioni: ["Il dentista", "Prova prima", "il dentista", "", "Il ponte", "Lo stress", "Quinta"] });
  prova("le opzioni vuote e doppie spariscono", d?.opzioni.join("|") === "Il dentista|Prova prima|Il ponte|Lo stress");
  prova("mai più di quattro opzioni", d?.opzioni.length === 4);
  prova("con opzioni valide la risposta non è libera", d?.libera === false);
  const una = validaDomanda({ domanda: "Come si chiama il volto?", opzioni: ["Anna"] });
  prova("una sola opzione non è una scelta: diventa risposta libera", una?.opzioni.length === 0 && una.libera === true);
  prova("libera si può chiedere anche con le opzioni", validaDomanda({ domanda: "Che formato?", opzioni: ["9:16", "1:1"], libera: true })?.libera === true);
  prova("una domanda vuota non è una domanda", validaDomanda({ domanda: " ", opzioni: ["a", "b"] }) === null && validaDomanda(null) === null);
}

console.log("\nI BOTTONI DALLE AZIONI FATTE");
{
  const azioni = [
    { tool: "studio_progetto_crea", input: { nome: "x" }, esito: 'Progetto #41 "Dentista" creato. Ora scrivi…', ok: true },
    { tool: "studio_genera_immagine", input: { scena_id: 900 }, esito: "Generazione avviata — job 5.", ok: true },
    { tool: "studio_genera_video", input: { scena_id: 901 }, esito: "Non parte: budget", ok: false },
    { tool: "bibbia_scrivi", input: { path: "04-strategia/angle" }, esito: "La sezione è bloccata: ho depositato una proposta (id 3)", ok: true },
  ];
  const b = bottoniDaAzioni(azioni, new Map([[900, 41]]));
  prova("il progetto creato si apre", b[0].href === "/studio/41");
  prova("la scena in generazione porta al suo progetto (stesso indirizzo: un bottone solo)", b.filter((x) => x.href === "/studio/41").length === 1);
  prova("una sezione bloccata porta alle approvazioni", b.some((x) => x.href === "/hermes/approvazioni"));
  prova("un'azione fallita non dà bottoni", bottoniDaAzioni([azioni[2]], new Map([[901, 41]])).length === 0);
  prova("una scena senza progetto noto non dà bottoni", bottoniDaAzioni([azioni[1]]).length === 0);
  prova("le scene da risolvere sono solo quelle riuscite", sceneDaAzioni(azioni).join() === "900");
}

console.log("\nLA STORIA E LE FUNZIONI");
{
  const t = testoPerStoria("Ho letto il banco.", { domanda: "Quale angolo?", opzioni: ["A", "B"], libera: false });
  prova("la domanda e le opzioni tornano al modello nella storia", t.includes("DOMANDA: Quale angolo?") && t.includes("«A» · «B»"));
  prova("senza domanda resta la risposta", testoPerStoria("ciao", null) === "ciao");
  prova("le funzioni hanno id unici", new Set(FUNZIONI.map((f) => f.id)).size === FUNZIONI.length);
  prova("ogni funzione apre con un messaggio vero", FUNZIONI.every((f) => f.messaggio.length > 20));
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
