// Le prove delle ricette: il catalogo regge, e «cosa manca» dice la verità.
//
// Esegui con: npx tsx scripts/prova-ricette.ts

import { RICETTE, FAMIGLIE, cosaManca, costoRicetta, passiRicetta, nomeProposto, ricettaById, strutturaRicetta, type StatoBrand } from "../lib/studio/ricette";
import { STILI_AD } from "../lib/studio/styles";
import { flowById } from "../lib/studio/flows";

let ok = 0, ko = 0;
function prova(nome: string, cond: boolean) {
  if (cond) { ok++; console.log(`  ✓ ${nome}`); } else { ko++; console.log(`  ✗ ${nome}`); }
}
function sezione(t: string) { console.log(`\n${t}`); }

const pronto: StatoBrand = { kie: true, claude: true, budgetOk: true, avatarConFoto: 2 };

sezione("IL CATALOGO");
prova("almeno dieci ricette", RICETTE.length >= 10);
prova("gli id sono unici", new Set(RICETTE.map((r) => r.id)).size === RICETTE.length);
prova("ogni ricetta appartiene a una famiglia dichiarata",
  RICETTE.every((r) => FAMIGLIE.some((f) => f.id === r.famiglia)));
prova("ogni famiglia ha almeno una ricetta",
  FAMIGLIE.every((f) => RICETTE.some((r) => r.famiglia === f.id)));
prova("ogni stile citato esiste nel catalogo degli stili",
  RICETTE.every((r) => {
    const e = r.esecuzione;
    if (e.tipo === "progetto" || e.tipo === "auto") return STILI_AD.some((s) => s.id === e.stile);
    return true;
  }));
prova("ogni flow citato esiste nel catalogo dei flow",
  RICETTE.every((r) => r.esecuzione.tipo !== "progetto" || r.esecuzione.flow === null || !!flowById(r.esecuzione.flow)));
prova("una ricetta con un volto obbligatorio usa uno stile che vive sull'avatar, o un percorso che lo chiede",
  RICETTE.filter((r) => r.serve.avatar === "si").every((r) => {
    const e = r.esecuzione;
    if (e.tipo === "progetto") return STILI_AD.find((s) => s.id === e.stile)?.serveAvatar === true;
    return true;
  }));
prova("una ricetta senza volto NON usa uno stile che lo richiede",
  RICETTE.filter((r) => r.serve.avatar === "no").every((r) => {
    const e = r.esecuzione;
    if (e.tipo === "progetto") return STILI_AD.find((s) => s.id === e.stile)?.serveAvatar !== true;
    return true;
  }));
prova("ogni ricetta che crea da sola dichiara almeno tre scelte",
  RICETTE.filter((r) => r.esecuzione.tipo === "progetto" || r.esecuzione.tipo === "auto").every((r) => r.decide.length >= 3));
prova("clip e durata sono numeri positivi", RICETTE.every((r) => r.clip > 0 && r.durata > 0));
prova("ricettaById trova e non inventa", ricettaById("persona_parla")?.nome === "Una persona che parla" && ricettaById("x") === null);
prova("la struttura in parole: 7 beat quando il flow è nullo, il nome del flow altrimenti",
  /7 beat/.test(strutturaRicetta(ricettaById("persona_parla")!)) && /monologo/i.test(strutturaRicetta(ricettaById("cattivo_animato")!)));

sezione("COSA MANCA — i blocchi");
{
  const persona = ricettaById("persona_parla")!;
  const senzaVolti = cosaManca(persona, { ...pronto, avatarConFoto: 0 }, "");
  prova("senza un volto con foto la ricetta «persona» si ferma, e si risolve in pagina",
    senzaVolti.blocchi.some((m) => m.id === "avatar" && m.inPagina));
  prova("con un volto con foto non c'è nessun blocco", cosaManca(persona, pronto, "").blocchi.length === 0);
  const clay = ricettaById("clay_spiegazione")!;
  prova("una ricetta senza volto non chiede il volto anche a zero avatar",
    cosaManca(clay, { ...pronto, avatarConFoto: 0 }, "").blocchi.length === 0);
  prova("copy facoltativo + Claude scollegato + niente copy → blocco Claude",
    cosaManca(clay, { ...pronto, claude: false }, "").blocchi.some((m) => m.id === "claude"));
  prova("copy facoltativo + Claude scollegato + copy incollato → nessun blocco (l'import di forma basta)",
    cosaManca(clay, { ...pronto, claude: false }, "Prima battuta.\nSeconda battuta.").blocchi.length === 0);
  const voce = ricettaById("voce_broll")!;
  prova("copy obbligatorio senza copy → blocco copy, in pagina",
    cosaManca(voce, pronto, "   ").blocchi.some((m) => m.id === "copy" && m.inPagina));
  prova("una ricetta «auto» senza Claude si ferma anche col copy",
    cosaManca(voce, { ...pronto, claude: false }, "testo").blocchi.some((m) => m.id === "claude"));
  const due = ricettaById("podcast_due")!;
  prova("la conversazione a due chiede due volti con foto",
    cosaManca(due, { ...pronto, avatarConFoto: 1 }, "x").blocchi.some((m) => m.id === "avatar_due")
    && cosaManca(due, { ...pronto, avatarConFoto: 2 }, "x").blocchi.every((m) => m.id !== "avatar_due"));
  prova("«decido tutto io» non ferma mai",
    cosaManca(ricettaById("personalizza")!, { kie: false, claude: false, budgetOk: false, avatarConFoto: 0 }, "").blocchi.length === 0);
}

sezione("COSA MANCA — gli avvisi");
{
  const persona = ricettaById("persona_parla")!;
  prova("motore scollegato → avviso, non blocco: l'ad nasce lo stesso",
    (() => { const m = cosaManca(persona, { ...pronto, kie: false }, ""); return m.blocchi.length === 0 && m.avvisi.some((a) => a.id === "kie"); })());
  prova("tetto a zero → avviso sul budget",
    cosaManca(persona, { ...pronto, budgetOk: false }, "").avvisi.some((a) => a.id === "budget"));
  prova("motore scollegato non aggiunge anche l'avviso budget: è un problema solo",
    cosaManca(persona, { ...pronto, kie: false, budgetOk: false }, "").avvisi.length === 1);
}

sezione("IL CONTO E I PASSI");
prova("la prova costa un'immagine, l'ad intera clip × (immagine + clip)",
  (() => { const c = costoRicetta(ricettaById("persona_parla")!, 0.05, 0.6); return c.prova === 0.05 && c.totale === 4.55 && c.clip === 7; })());
prova("il conto segue le clip vere quando si sanno",
  costoRicetta(ricettaById("voce_broll")!, 0.05, 0.6, 12).totale === 7.8);
prova("«persona» chiede volto, copy e nome — e niente altro",
  passiRicetta(ricettaById("persona_parla")!).join(",") === "avatar,copy,nome");
prova("«voce senza nessuno» non chiede il volto",
  passiRicetta(ricettaById("voce_broll")!).join(",") === "copy,nome");
prova("un percorso guidato non chiede niente qui: chiede nella sua pagina",
  passiRicetta(ricettaById("podcast_singolo")!).length === 0);
prova("il nome proposto è deterministico per data",
  nomeProposto(ricettaById("clay_spiegazione")!, new Date(2026, 8, 9)) === "Plastilina che spiega · 09/09");

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
