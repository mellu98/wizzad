// Prove dei tre cataloghi di «Cosa vuoi fare»: le casistiche, gli strumenti
// singoli e cosa serve collegato.
//
// `npx tsx scripts/prova-casistiche.ts` dalla cartella dashboard.
//
// Sono solo dati, e nessuno dei loro errori lo vede il typecheck: un link a
// una ricetta rinominata compila e porta a una pagina che non preseleziona
// niente; una casistica che non dichiara il volto lascia partire chi non ce
// l'ha e lo ferma al passo due.

import { CASISTICHE, DI_SUPPORTO, casistica } from "../lib/studio/casistiche";
import { STRUMENTI, strumento, hrefStrumento } from "../lib/studio/strumenti";
import { COLLEGAMENTI, mancaPer, prontezza, type Collegamento } from "../lib/studio/prontezza-conti";
import { ricettaById } from "../lib/studio/ricette";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);
const tutti = Object.keys(COLLEGAMENTI) as Collegamento[];

sezione("LE DIECI CASISTICHE");
{
  prova("sono dieci", CASISTICHE.length === 10);
  prova("id unici", new Set(CASISTICHE.map((c) => c.id)).size === CASISTICHE.length);
  prova("href unici: due casistiche sullo stesso percorso sono una casistica", new Set(CASISTICHE.map((c) => c.href)).size === CASISTICHE.length);
  prova("ogni href sta nello Studio", CASISTICHE.every((c) => c.href.startsWith("/studio/")));
  prova("da uno a quattro passi: di più, il percorso è troppo lungo",
    CASISTICHE.every((c) => c.passi.length >= 1 && c.passi.length <= 4));
  prova("ognuna dice cosa porti e cosa esce", CASISTICHE.every((c) => c.porti.length > 5 && c.esce.length > 5));
  prova("ognuna dichiara almeno un collegamento necessario", CASISTICHE.every((c) => c.serve.length > 0));
  prova("i collegamenti dichiarati esistono",
    CASISTICHE.every((c) => [...c.serve, ...c.meglio].every((x) => tutti.includes(x))));
  prova("nessun collegamento è insieme necessario e facoltativo",
    CASISTICHE.every((c) => c.meglio.every((m) => !c.serve.includes(m))));
  prova("il titolo è un desiderio, non il nome di una funzione (niente «framework», «Scribe», «lip-sync»)",
    CASISTICHE.every((c) => !/framework|scribe|lip-?sync|ricetta/i.test(c.titolo)));
  prova("nessun prezzo scritto a mano: il costo lo dice il listino", CASISTICHE.every((c) => !/\d\s*€|€\s*\d/.test(c.costo)));
  prova("casistica() trova per id", casistica("vsl")?.href === "/studio/nuovo/lungo" && casistica("boh") === null);
  prova("i link di supporto stanno nello Studio", DI_SUPPORTO.every((d) => d.href.startsWith("/studio")));
}

sezione("LE CASISTICHE CHE APRONO UNA RICETTA");
{
  for (const c of CASISTICHE.filter((x) => x.ricetta)) {
    const r = ricettaById(c.ricetta);
    prova(`«${c.id}» apre una ricetta che esiste (${c.ricetta})`, !!r);
    if (!r) continue;
    const viaQuery = c.href === `/studio/nuovo?ricetta=${r.id}`;
    const viaGuidato = r.esecuzione.tipo === "guidato" && c.href === r.esecuzione.href.split("?")[0];
    prova(`«${c.id}» porta dove la ricetta si esegue`, viaQuery || viaGuidato);
    if (r.serve.avatar === "si" || r.serve.avatar === "due") {
      prova(`«${c.id}»: la ricetta vuole un volto, e la casistica lo dichiara`, c.serve.includes("avatar"));
    }
  }
}

sezione("GLI STRUMENTI SINGOLI");
{
  prova("sette strumenti, id unici", STRUMENTI.length === 7 && new Set(STRUMENTI.map((s) => s.id)).size === 7);
  prova("ogni nota sta in una riga", STRUMENTI.every((s) => s.nota.length > 0 && s.nota.length <= 48));
  prova("ogni strumento ha un'icona di un carattere", STRUMENTI.every((s) => [...s.icona].length === 1));
  prova("ognuno dice cosa porti, cosa esce, cosa costa",
    STRUMENTI.every((s) => s.porti.length > 5 && s.esce.length > 5 && s.costo.length > 5));
  prova("nessun prezzo scritto a mano", STRUMENTI.every((s) => !/\d\s*€|€\s*\d/.test(s.costo)));
  prova("strumento() trova per id", strumento("trascrivi")?.titolo.startsWith("Trascrivi") === true && strumento("x") === null);
  prova("l'href è quello della pagina dedicata", hrefStrumento("isola") === "/studio/strumenti/isola");
  prova("gli strumenti citati dalle casistiche esistono",
    CASISTICHE.filter((c) => c.href.startsWith("/studio/strumenti/"))
      .every((c) => !!strumento(c.href.replace("/studio/strumenti/", ""))));
}

sezione("COSA MANCA, DETTO PRIMA");
{
  const niente = mancaPer(["kie", "claude"], { kie: true, claude: true });
  prova("tutto collegato → niente da dire", niente.length === 0);
  const due = mancaPer(["kie", "elevenlabs"], { kie: false });
  prova("un collegamento assente è mancante, come uno falso", due.length === 2);
  prova("ogni mancanza porta dove si sistema", due.every((m) => m.href.startsWith("/") && m.azione.length > 5));
  prova("l'ordine è quello dichiarato", due[0].id === "kie");
  prova("un doppione non si ripete", mancaPer(["kie", "kie"], {}).length === 1);

  prova("tutto c'è → pronto", prontezza(["kie"], ["claude"], { kie: true, claude: true }).livello === "pronto");
  prova("manca solo il facoltativo → quasi", prontezza(["kie"], ["claude"], { kie: true }).livello === "quasi");
  prova("manca il necessario → fermo", prontezza(["kie"], ["claude"], { claude: true }).livello === "fermo");
  const p = prontezza(["kie"], ["kie", "claude"], {});
  prova("un collegamento necessario non ricompare fra i facoltativi", p.avvisi.every((a) => a.id !== "kie"));
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
