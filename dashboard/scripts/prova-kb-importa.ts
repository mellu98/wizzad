/**
 * Le prove dell'import.
 *
 * `npx tsx scripts/prova-kb-importa.ts`. Nessun database.
 *
 * Un import che spezza male un manuale da centottanta pagine lo scopri riga
 * per riga, a mano, dopo. Queste prove sono il motivo per cui non succede.
 */

import { daHtml, sembraHtml, spezza, conta, tagliPossibili } from "../lib/kb-importa";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

// ─────────────────────────────────────────────────────────────
sezione("DA HTML A TESTO");

const html = `<!doctype html><html><head><style>.x{color:red}</style>
<script>var segreto = "non deve comparire";</script></head>
<body><h1>Manuale</h1><p>Prima riga.</p>
<h2>Il mestiere</h2><ul><li>Giudizio</li><li>Sblocco</li></ul>
<table><tr><td>a</td><td>b</td></tr></table>
<p>Con &amp; e &laquo;virgolette&raquo; e un&rsquo;apostrofo.</p></body></html>`;

const t = daHtml(html);
prova("i titoli diventano cancelletti col loro livello",
  t.includes("# Manuale") && t.includes("## Il mestiere"));
prova("le voci di elenco diventano trattini", t.includes("- Giudizio") && t.includes("- Sblocco"));
prova("le celle restano sulla stessa riga, separate", /\|\s*a\s*\|\s*b/.test(t));
prova("lo script non finisce nel testo", !t.includes("non deve comparire"));
prova("lo stile nemmeno", !t.includes("color:red"));
prova("le entità tornano caratteri", t.includes("«virgolette»") && t.includes("&") && t.includes("un’apostrofo"));
prova("non restano tag", !/<[a-z]/i.test(t));

prova("l'HTML si riconosce", sembraHtml(html) && sembraHtml("<div>ciao</div>"));
prova("il markdown non viene scambiato per HTML", !sembraHtml("# Titolo\n\nTesto con 3 < 5."));

// ─────────────────────────────────────────────────────────────
sezione("SPEZZARE UN DOCUMENTO");

const doc = [
  "# Manuale del coach",
  "Si legge una volta per intero, poi si consulta.",
  "",
  "## Il mestiere",
  "Il coach non insegna: giudica e sblocca.",
  "### Le tre cose che fai",
  "Giudizio, sblocco, direzione.",
  "",
  "## Il percorso",
  "Tre fasi, undici procedure.",
  "### Mappa",
  "Fase A, B, C.",
  "### Chiusura",
  "Cinque passaggi.",
].join("\n");

const a2 = spezza(doc, { taglio: 2 });
prova("il taglio a 2 produce l'apertura più i capitoli",
  a2.map((p) => p.titolo).join(" | ") === "Manuale del coach | Il mestiere | Il percorso");
prova("quello che sta prima del primo titolo non si butta",
  a2[0].corpo.includes("Si legge una volta"));
prova("il titolo dell'apertura è il nome del documento, non «Introduzione»",
  a2[0].titolo === "Manuale del coach" && !a2[0].corpo.startsWith("#"));
prova("i titoli più profondi restano nel corpo, non spariscono",
  a2[1].corpo.includes("### Le tre cose che fai"));

const a3 = spezza(doc, { taglio: 2, profondita: 2 });
prova("con profondità 2 gli h3 diventano sottopagine",
  a3.find((p) => p.titolo === "Il percorso")?.figli.map((f) => f.titolo).join(",") === "Mappa,Chiusura");
prova("il padre tiene solo il testo prima del primo figlio",
  a3.find((p) => p.titolo === "Il percorso")?.corpo === "Tre fasi, undici procedure.");
prova("il conto include le sottopagine", conta(a3).pagine === 6);

// Il caso che rende l'import utilizzabile senza indovinare.
const scelte = tagliPossibili(doc);
prova("l'anteprima dice quante pagine dà ogni taglio",
  scelte.find((s) => s.taglio === 2)?.pagine === 3 && scelte.find((s) => s.taglio === 3)?.pagine === 4);
prova("l'anteprima mostra i titoli, non solo il numero",
  (scelte.find((s) => s.taglio === 2)?.titoli ?? []).includes("Il mestiere"));

prova("un documento senza titoli resta una pagina sola",
  spezza("solo testo, nessun titolo").length === 1);
prova("un titolo vuoto non apre una pagina", spezza("## \n\ntesto")[0].titolo !== "");
prova("una pagina senza titolo e senza corpo non esiste",
  spezza("## Vuota\n\n## Piena\ntesto").map((p) => p.titolo).join(",") === "Piena");
prova("un documento vuoto non produce pagine", spezza("").length === 0);

// L'annidamento sbilanciato: un h4 sotto un h2, senza h3 in mezzo.
const salto = "## A\ntesto a\n#### B\ntesto b\n## C\ntesto c";
const conSalto = spezza(salto, { taglio: 2, profondita: 3 });
prova("un livello saltato non fa perdere la pagina",
  conSalto.map((p) => p.titolo).join(",") === "A,C" && conSalto[0].figli[0]?.titolo === "B");

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
