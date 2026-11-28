// Scrive docs/studio-cataloghi.md dai cataloghi del codice: sezioni e flow di
// vendita, stili, formati, emozioni, stili degli inserti, vestiari, set e
// inquadrature, ricette, lingue, tabella durata→parole, regole degli inserti.
//
// `npx tsx scripts/esporta-cataloghi.ts` dalla cartella dashboard.
//
// È generato e non scritto a mano di proposito: un'appendice ricopiata
// diverge dal codice al primo ritocco, e allora i due dicono cose diverse.
// Si rilancia dopo ogni modifica a un catalogo.

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { SEZIONI, FLOWS, durataFlow, battuteFlow } from "../lib/studio/flows";
import { STILI_AD } from "../lib/studio/styles";
import { FONDAMENTALI, FORMATI, NON_DERIVARE, TRE_LIVELLI } from "../lib/studio/formati";
import { EMOZIONI } from "../lib/studio/emozioni";
import { STILI_BROLL } from "../lib/studio/stili-broll";
import { VESTIARI } from "../lib/studio/vestiari";
import { ANGOLI, STUDI_PODCAST } from "../lib/studio/luoghi-preset";
import { RICETTE, FAMIGLIE } from "../lib/studio/ricette";
import { LINGUE } from "../lib/lingue";
import { parolePerDurata, MANI_OPZIONI, NESSUNO_IN_CAMPO } from "../lib/studio/prompting";
import { regolaInserto } from "../lib/studio/broll-regole";

const r: string[] = [];
const p = (...righe: string[]) => r.push(...righe);
const cella = (s: unknown) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n+/g, " ");
const citazione = (s: string) => s.split("\n").map((x) => `> ${x}`).join("\n");

p(
  "# Studio — i cataloghi",
  "",
  "Generato da `scripts/esporta-cataloghi.ts` leggendo i moduli del codice. **Non si modifica a mano**: si cambia il catalogo nel codice e si rilancia lo script.",
  "",
  "Il manuale che spiega come questi pezzi lavorano insieme sta in `studio-manuale.md`.",
  "",
);

// ── Durata → parole ──────────────────────────────────────────────────────
p("## Quante parole regge una clip", "", "Sforare non allunga la clip: il modello accelera il parlato o taglia la frase. Valori per l'italiano e l'inglese, già corretti per la densità della lingua e per il ritmo misurato.", "");
p("| secondi | it min–max | en min–max |", "|---|---|---|");
for (const s of [3, 5, 6, 8, 10, 12, 15]) {
  const it = parolePerDurata(s, "it"), en = parolePerDurata(s, "en");
  p(`| ${s} | ${it.min}–${it.max} | ${en.min}–${en.max} |`);
}
p("");

// ── Fondamentali e formati ───────────────────────────────────────────────
p("## I fondamentali (valgono ovunque)", "", citazione(TRE_LIVELLI), "");
for (const f of FONDAMENTALI) p(`- **${f.titolo}** — ${f.regola} *Perché:* ${f.perche}`);
p("", "Chiusura fissa di ogni prompt video (anti-deriva):", "", "```", NON_DERIVARE, "```", "", "Su un inserto senza nessuno in campo:", "", "```", NESSUNO_IN_CAMPO, "```", "");

p("## I formati (protocolli di produzione)", "");
for (const f of FORMATI) {
  p(`### ${f.icon} ${f.nome} (\`${f.id}\`)`, "", f.definizione, "", `**Quando:** ${f.quando}`, "", `**Audio:** ${f.audio} · **personaggio bloccato:** ${f.personaggio ? "sì" : "no"}`, "", "**La catena, in ordine:**", "");
  f.pipeline.forEach((x, i) => p(`${i + 1}. ${x}`));
  p("", "**Regole:**", "");
  for (const g of f.regole) p(`- **${g.titolo}** — ${g.regola} *Perché:* ${g.perche}`);
  p("", `**Struttura dello script:** ${f.script.struttura}`, "");
  for (const v of f.script.varianti) p(`- *${v.nome}* — ${v.quando}`);
  p("", "Apertura del prompt:", "", "```", f.stilePrompt, "```", "");
}

// ── Mani ─────────────────────────────────────────────────────────────────
p("## Le mani", "");
for (const m of MANI_OPZIONI) p(`- **${m.label}** (\`${m.id}\`) — ${m.nota}`);
p("");

// ── Emozioni ─────────────────────────────────────────────────────────────
p("## Le emozioni della scena", "", "Lo stesso catalogo guida il prompt video e la voce (tag audio di Eleven v3).", "", "| id | etichetta | gruppo | frammento nel prompt |", "|---|---|---|---|");
for (const e of EMOZIONI) p(`| ${e.id} | ${cella(e.label)} | ${e.gruppo} | ${cella(e.prompt)} |`);
p("");

// ── Sezioni e flow ───────────────────────────────────────────────────────
p("## Le sezioni di vendita (i mattoni)", "", `${SEZIONI.length} sezioni. Ogni sezione dice all'AI il compito preciso di quella posizione nella vendita, non «scrivi la scena 4».`, "");
for (const s of SEZIONI) {
  const ins = regolaInserto(s.id);
  p(
    `### ${s.label} (\`${s.id}\`)`,
    "",
    `- **Obiettivo:** ${s.obiettivo}`,
    `- **Regola:** ${s.regola}`,
    `- **Concetto:** ${s.concetto}`,
    `- **Clip:** ${s.clip}`,
    `- **Durata:** ${s.durata}s${s.scene && s.scene > 1 ? ` × ${s.scene} battute` : ""}`,
    `- **Inserto b-roll:** ${ins.inserto}${ins.cosa ? ` — ${ins.cosa}` : ""} (${ins.motivo})`,
  );
  if (s.arco?.length) { p("- **Arco delle battute:**"); s.arco.forEach((a, i) => p(`  ${i + 1}. ${a}`)); }
  p("");
}

p("## I flow di vendita", "", "Un flow è solo l'ordine delle sezioni: l'ordine in cui le informazioni devono arrivare perché qualcuno compri.", "");
for (const f of FLOWS) {
  const nomi = f.sezioni.map((id) => SEZIONI.find((s) => s.id === id)?.label ?? `${id} (?)`);
  p(`### ${f.nome} (\`${f.id}\`)`, "", `- **Fonte:** ${f.fonte}`, `- **Quando:** ${f.quando}`, `- **Durata:** ~${durataFlow(f.id)}s · **battute:** ${battuteFlow(f.id)}`, `- **Sequenza:** ${nomi.join(" → ")}`, "");
}

// ── Stili ────────────────────────────────────────────────────────────────
p("## Gli stili visivi", "", "Il blocco immagine APRE ogni prompt, verbatim. Messo in coda il modello lo tratta come una nota a margine.", "");
for (const s of STILI_AD) {
  p(`### ${s.icon} ${s.nome} (\`${s.id}\`${s.famiglia ? ` · famiglia ${s.famiglia}` : ""})`, "", `*${s.tagline}*`, "", `**Quando:** ${s.quando}`, "", `Serve un avatar: ${s.serveAvatar ? "sì" : "no"}${s.prodottoComeVolto ? " · il volto è il prodotto" : ""}${s.testoInScena ? " · testo in scena" : ""}${s.dueVoci ? ` · due voci (conduce: ${s.dueVoci.conduce}; risponde: ${s.dueVoci.risponde})` : ""}`, "");
  p("Blocco immagine:", "", "```", s.immagine, "```", "", "Blocco video:", "", "```", s.video, "```", "");
  if (s.fisicita) p(`**Anti-deriva:** ${s.fisicita}`, "");
  if (s.camera) p(`**Camera:** ${s.camera}`, "");
  if (s.moto?.length) { p("| movimento | come | resa |", "|---|---|---|"); for (const m of s.moto) p(`| ${cella(m.mossa)} | ${cella(m.come)} | ${m.resa} |`); p(""); }
  if (s.errori?.length) { p("| sintomo | rimedio |", "|---|---|"); for (const e of s.errori) p(`| ${cella(e.sintomo)} | ${cella(e.rimedio)} |`); p(""); }
  if (s.motori && (s.motori.image || s.motori.video)) p(`**Motori consigliati:** immagine \`${s.motori.image ?? "—"}\`, video \`${s.motori.video ?? "—"}\``, "");
}

p("## Gli stili degli inserti b-roll", "");
for (const s of STILI_BROLL) p(`### ${s.nome} (\`${s.id}\`)`, "", `**Quando:** ${s.quando}`, "", "```", s.prompt, "```", "", `**Mai:** ${s.mai}`, "");

// ── Persone e luoghi ─────────────────────────────────────────────────────
p("## I vestiari", "", "| id | nome | per chi | riga nel prompt |", "|---|---|---|---|");
for (const v of VESTIARI) p(`| ${v.id} | ${cella(v.nome)} | ${cella(v.quando)} | ${cella(v.prompt)} |`);
p("");

p("## Le inquadrature di un luogo", "", "Ogni inquadratura è un'immagine vuota di persone, pagata una volta e riusata in ogni ad girata lì. Le due camere del podcast rispettano la regola dei 180 gradi.", "");
for (const a of ANGOLI) p(`- **${a.id}** — ${cella(JSON.stringify(a))}`);
p("");
p("## I set podcast standard", "");
for (const s of STUDI_PODCAST) p(`### ${s.nome} (\`${s.id}\`)`, "", `*${s.mood}* — ${s.quando}`, "", "```", s.descrizione, "```", "");

// ── Ricette ──────────────────────────────────────────────────────────────
p("## Le ricette (gli ingressi guidati)", "");
for (const f of FAMIGLIE) {
  p(`### ${f.nome}`, "", f.sub, "");
  for (const x of RICETTE.filter((y) => y.famiglia === f.id)) {
    p(`- **${x.icona} ${x.nome}** (\`${x.id}\`) — ${x.tagline}. *Quando:* ${x.quando} Volto: ${x.serve.avatar}, copy: ${x.serve.copy}, ~${x.clip} clip, ~${x.durata}s. Esecuzione: \`${cella(JSON.stringify(x.esecuzione))}\`.`);
    for (const d of x.decide) p(`  - decide: ${d}`);
  }
  p("");
}

// ── Lingue ───────────────────────────────────────────────────────────────
p("## Le lingue", "", "| id | nome | densità | codice voce | registro |", "|---|---|---|---|---|");
for (const l of LINGUE) p(`| ${l.id} | ${cella(l.nome)} | ${l.densita} | ${l.voce} | ${cella(l.registro)} |`);
p("");

const dove = join(__dirname, "..", "docs", "studio-cataloghi.md");
writeFileSync(dove, r.join("\n"));
console.log(`scritto ${dove}: ${r.length} righe — ${SEZIONI.length} sezioni, ${FLOWS.length} flow, ${STILI_AD.length} stili, ${FORMATI.length} formati, ${RICETTE.length} ricette`);
