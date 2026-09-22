// Prove del catalogo dei tool (`lib/tools/registry.ts`).
//
// `npx tsx scripts/prova-tools.ts` dalla cartella dashboard.
//
// Il registry è SOLO DATI, ed è la sua forza: aggiungere un tool non è un
// deploy di logica. È anche la sua trappola — nessuno dei suoi errori lo vede
// il typecheck, perché sono tutti dentro delle stringhe:
//
//  - un `{{campo}}` scritto male nel template non fallisce: `buildPrompt` lo
//    sostituisce con «(non specificato)», quindi il modello riceve un brief
//    monco e risponde lo stesso. Il tool non si rompe, mente;
//  - un campo obbligatorio che il template non cita è un modulo che il CEO
//    compila e che non arriva da nessuna parte;
//  - due tool con lo stesso id nella stessa categoria: `findTool` prende il
//    primo, e il secondo diventa irraggiungibile senza che nessuno lo sappia.

import { TOOLS, TOOL_CATEGORIES, findTool, toolsByCategory } from "../lib/tools/registry";
import { dottrinaPer } from "../lib/tools/dottrina";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

const segnaposti = (t: string): string[] =>
  [...t.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);

sezione("OGNI TOOL È RAGGIUNGIBILE");
{
  const chiavi = TOOLS.map((t) => `${t.category}/${t.id}`);
  prova("nessuna coppia categoria/id ripetuta: la seconda sarebbe irraggiungibile",
    new Set(chiavi).size === chiavi.length);
  prova("la categoria di ogni tool esiste nel catalogo",
    TOOLS.every((t) => TOOL_CATEGORIES.some((c) => c.id === t.category)));
  prova("nessuna categoria è vuota: un titolo su una stanza vuota è un titolo che mente",
    TOOL_CATEGORIES.every((c) => toolsByCategory(c.id).length > 0));
  prova("findTool trova davvero ognuno", TOOLS.every((t) => !!findTool(t.category, t.id)));
}

sezione("IL BRIEF ARRIVA TUTTO AL MODELLO");
{
  const nomi = new Set<string>();
  const orfani: string[] = [];
  const muti: string[] = [];
  for (const t of TOOLS) {
    const campi = new Set(t.fields.map((f) => f.name));
    for (const s of segnaposti(t.promptTemplate)) {
      if (!campi.has(s)) orfani.push(`${t.id}: {{${s}}}`);
    }
    for (const f of t.fields) {
      // Un campo facoltativo può restare fuori dal template solo se è davvero
      // facoltativo; uno obbligatorio no: lo si sta chiedendo per niente.
      if (f.required && !t.promptTemplate.includes(`{{${f.name}}}`)) muti.push(`${t.id}.${f.name}`);
      nomi.add(`${t.id}.${f.name}`);
    }
    prova(`«${t.name}» non ha campi con lo stesso nome`, campi.size === t.fields.length);
  }
  prova(`nessun segnaposto senza campo${orfani.length ? `: ${orfani.join(", ")}` : ""}`, orfani.length === 0);
  prova(`nessun campo obbligatorio fuori dal prompt${muti.length ? `: ${muti.join(", ")}` : ""}`, muti.length === 0);
}

sezione("I CAMPI SONO COMPILABILI");
{
  for (const t of TOOLS) {
    const chips = t.fields.filter((f) => f.type === "chips");
    prova(`«${t.name}»: ogni tendina ha almeno due opzioni`,
      chips.every((f) => (f.options?.length ?? 0) >= 2));
    prova(`«${t.name}»: solo le tendine hanno opzioni`,
      t.fields.filter((f) => f.type !== "chips").every((f) => !f.options));
  }
  prova("ogni testo lungo dichiara un tetto di caratteri",
    TOOLS.every((t) => t.fields.filter((f) => f.type === "textarea").every((f) => (f.max ?? 0) > 0)));
}

sezione("IL MATERIALE È L'UNICA COSA CHE FERMA UN TOOL");
{
  // Tutto il resto del brief, lasciato vuoto, viene preso dal brand o dedotto
  // e dichiarato. Il materiale no: senza, il tool inventerebbe la cosa su cui
  // lavorare e poi lavorerebbe su quella.
  for (const t of TOOLS) {
    const mat = t.fields.filter((f) => f.materiale);
    prova(`«${t.name}» non ha due materiali: due soggetti sono due tool`, mat.length <= 1);
    prova(`«${t.name}»: il materiale, se c'è, è obbligatorio e ci si incolla dentro`,
      mat.every((f) => f.required === true && f.type === "textarea" && (f.max ?? 0) >= 500));
  }
  const conMat = TOOLS.filter((t) => t.fields.some((f) => f.materiale));
  prova("i tool che partono da una cosa incollata lo dichiarano", conMat.length >= 4);
  prova("fra questi ci sono i due che partono dall'ad di un altro",
    conMat.some((t) => t.id === "trapianto-struttura") && conMat.some((t) => t.id === "riscrivi-competitor"));
  // Il contratto col modulo: premendo «Genera» con i campi vuoti il tool
  // parte lo stesso. Perché non produca aria, ogni tool deve avere ALMENO una
  // fonte: la cosa incollata, la Bibbia del brand, il web o le view.
  const senzaFonte = TOOLS.filter((t) =>
    !t.fields.some((f) => f.materiale) && !t.useBrand && !t.useWeb && t.category !== "numeri");
  prova(`ogni tool ha almeno una fonte${senzaFonte.length ? `: a secco ${senzaFonte.map((t) => t.id).join(", ")}` : ""}`,
    senzaFonte.length === 0);
}

sezione("LA DOTTRINA ARRIVA DAI MODULI, NON DAL TESTO DEL TOOL");
{
  const conDottrina = TOOLS.filter((t) => t.dottrina);
  prova("qualche tool la dichiara", conDottrina.length > 0);
  for (const t of conDottrina) {
    const ids = Array.isArray(t.dottrina) ? t.dottrina : [t.dottrina!];
    prova(`«${t.name}» non chiede due volte lo stesso blocco`, new Set(ids).size === ids.length);
    prova(`«${t.name}»: ogni blocco chiesto esiste davvero`,
      ids.every((id) => dottrinaPer(id).trim().length > 40));
  }
  prova("un id sconosciuto non produce testo, non esplode", dottrinaPer("inventato") === "");
  prova("un array di blocchi li concatena tutti",
    dottrinaPer(["arena", "consapevolezza"]) === dottrinaPer("arena") + dottrinaPer("consapevolezza"));
}

sezione("QUELLO CHE SI DEPOSITA È CONOSCENZA DI BRAND");
{
  const dep = TOOLS.filter((t) => t.deposita);
  prova("chi deposita punta a una sezione nella forma «NN-gruppo/campo»",
    dep.every((t) => /^\d{2}-[a-z0-9-]+\/[a-z0-9-]+$/.test(t.deposita!.path)));
  prova("due tool non scrivono nella stessa sezione: si sovrascriverebbero a vicenda",
    new Set(dep.map((t) => t.deposita!.path)).size === dep.length);
  // Un tool che deposita senza leggere la Bibbia scriverebbe sopra a ciò che
  // non ha guardato: è il modo di cancellare la ricerca credendo di sommarla.
  prova("chi deposita legge anche il contesto brand", dep.every((t) => t.useBrand));
}

sezione("LE DUE ADI ALTRUI RESTANO DUE COSE DIVERSE");
{
  // Sono i due tool che partono da un'ad di qualcun altro, e confonderli è
  // l'errore che il catalogo deve rendere impossibile a colpo d'occhio: il
  // trapianto viene da un ALTRO settore e tiene solo lo scheletro, la
  // riscrittura viene dalla TUA arena e deve dire cosa NON puoi copiare.
  const trap = findTool("copy", "trapianto-struttura");
  const risc = findTool("copy", "riscrivi-competitor");
  prova("ci sono tutti e due", !!trap && !!risc);
  prova("le due righe che si leggono nella card non si somigliano",
    (trap?.tagline ?? "") !== (risc?.tagline ?? ""));
  prova("solo la riscrittura porta il blocco dell'arena",
    (Array.isArray(risc?.dottrina) ? risc!.dottrina : [risc?.dottrina]).includes("arena")
    && !(Array.isArray(trap?.dottrina) ? trap!.dottrina : [trap?.dottrina]).includes("arena"));
  prova("la riscrittura chiede che rapporto ha con te: è il campo che decide cosa si riusa",
    (risc?.fields ?? []).some((f) => f.name === "rapporto" && f.required === true && (f.options?.length ?? 0) >= 2));
  prova("…e lo manda al modello", (risc?.promptTemplate ?? "").includes("{{rapporto}}"));
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
