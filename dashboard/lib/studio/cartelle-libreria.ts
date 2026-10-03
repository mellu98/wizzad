// Le cartelle della libreria — calcolate dalla scheda, mai scritte.
//
// Una libreria da seicento clip non si guarda in una griglia: si apre per
// USO. «Mi serve un talking head di Marco», «mi serve un b-roll in cucina»,
// «dove sono le immagini del prodotto» — è così che cerca chi monta, ed è così
// che deve trovarla chi compra il brand e riceve l'archivio intero.
//
// Le cartelle NON sono righe di una tabella. Sono una lettura della scheda
// (tipologia, soggetto, luogo, diritti, stato): cambi la tipologia di una
// clip e la clip cambia cartella, da sola. Una cartella scritta in tabella
// sarebbe un valore calcolato che smette di essere vero alla prima scheda
// corretta — e su un archivio da consegnare, una clip nella cartella
// sbagliata è una clip persa.
//
// Due livelli, non tre: cartella (a cosa serve) e sottocartella (chi o dove).
// Un terzo livello è il punto in cui un archivio diventa un labirinto.
//
// Puro: nessuna query, nessun I/O. Prove in `scripts/prova-cartelle-libreria.ts`.

import { codiceClip, orientamento, TIPOLOGIE } from "./libreria";

/** Quello che serve sapere di un file per metterlo al suo posto. */
export type VoceLibreria = {
  id: number;
  kind: string;
  url: string;
  titolo?: string | null;
  tipologia?: string | null;
  soggetto?: string | null;
  luogo?: string | null;
  angolo?: string | null;
  diritti?: string | null;
  archiviata?: boolean | null;
  stato?: string | null;
  source?: string | null;
  op?: string | null;
  scene_id?: number | null;
  avatar_id?: number | null;
  project_id?: number | null;
  tag?: string[] | null;
  durata_s?: number | null;
  larghezza?: number | null;
  altezza?: number | null;
  parlato?: boolean | null;
  qualita?: string | null;
  girata_il?: string | null;
  copione?: string | null;
  usi?: number | null;
};

export type IdCartella =
  | "parlato" | "broll" | "prodotto" | "prove" | "ads"
  | "immagini" | "audio" | "da_classificare" | "riferimenti" | "scartate";

/**
 * Il catalogo delle cartelle, nell'ordine in cui si aprono.
 *
 * `cosa` è la riga che dice a chi apre l'archivio cosa trova lì dentro: chi
 * compra un brand non sa cosa sia un «b-roll» nel vocabolario di chi l'ha
 * girato, e una cartella che non si spiega è una cartella che non si apre.
 */
export const CARTELLE: { id: IdCartella; nome: string; cosa: string; tipologie?: string[] }[] = [
  { id: "parlato", nome: "Talking head e UGC", tipologie: ["talking_head", "testimonianza"],
    cosa: "Persone che parlano in camera. Divise per chi appare." },
  { id: "broll", nome: "B-roll", tipologie: ["broll", "voce_fuori_campo", "lifestyle"],
    cosa: "Clip mute da mettere sotto una voce. Divise per dove sono girate." },
  { id: "prodotto", nome: "Prodotto e dimostrazioni", tipologie: ["prodotto", "unboxing", "dimostrazione"],
    cosa: "Il prodotto in campo: packshot, unboxing, come si usa." },
  { id: "prove", nome: "Prove e meccanismo", tipologie: ["anatomia"],
    cosa: "Anatomia e meccanismo: le clip che fanno vedere perché funziona." },
  { id: "ads", nome: "Ads intere", tipologie: ["ad_intera"],
    cosa: "Ads già montate. Divise per angolo." },
  { id: "immagini", nome: "Immagini",
    cosa: "Statiche, frame delle ads, foto caricate, ritratti degli avatar." },
  { id: "audio", nome: "Voci e audio",
    cosa: "Voci generate ed effetti sonori." },
  { id: "da_classificare", nome: "Da classificare",
    cosa: "Clip senza tipologia: «Classifica le mie clip» le mette al loro posto." },
  { id: "riferimenti", nome: "Riferimenti — non pubblicabili",
    cosa: "Materiale da studiare e non da mandare in onda: ads e frame di altri." },
  { id: "scartate", nome: "Scartate",
    cosa: "Provate e scartate: restano per sapere che sono già state provate." },
];

const NOME_CARTELLA = Object.fromEntries(CARTELLE.map((c) => [c.id, c.nome])) as Record<IdCartella, string>;
const PER_TIPOLOGIA = new Map<string, IdCartella>(
  CARTELLE.flatMap((c) => (c.tipologie ?? []).map((t) => [t, c.id] as [string, IdCartella])),
);

/**
 * Il nome di una sottocartella da un campo libero.
 *
 * «cucina», «Cucina» e « cucina » sono la stessa stanza: tre cartelle per una
 * cucina sono il modo in cui un archivio si sporca senza che nessuno abbia
 * sbagliato niente. La chiave toglie maiuscole, accenti e spazi doppi; il
 * nome mostrato è il primo incontrato, con la maiuscola.
 */
export function chiaveSotto(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function nomeSotto(s: string): string {
  const t = s.replace(/\s+/g, " ").trim().slice(0, 40).trim();
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

export type Posto = {
  cartella: IdCartella;
  sotto: string;
  /** Perché sta lì, in una riga: un archivio che non si spiega non si corregge. */
  perche: string;
};

/**
 * Dove va un file. L'ordine dei controlli è il punto:
 *
 *   1. i **riferimenti** prima di tutto: un frame di un'ad altrui resta un
 *      riferimento anche se è un'immagine o ha una tipologia. Metterlo in
 *      «Immagini» lo farebbe usare in un'ad nostra, e chi compra il brand non
 *      deve poter pubblicare la roba di un altro credendola sua;
 *   2. le **scartate**: provate e non tenute, non stanno fra quelle buone;
 *   3. **audio** e **immagini** per tipo di file;
 *   4. le clip per **tipologia**, e senza tipologia «Da classificare» — mai
 *      indovinate da un prompt: un b-roll messo fra i talking head è una
 *      clip che parla sotto una voce fuori campo.
 */
export function postoDi(m: VoceLibreria): Posto {
  if (m.diritti === "solo_studio" || m.source === "reference") {
    return { cartella: "riferimenti", sotto: m.kind === "video" ? "Video" : "Immagini", perche: "materiale altrui: si studia, non si pubblica" };
  }
  if (m.stato === "scartata") {
    return { cartella: "scartate", sotto: m.kind === "video" ? "Clip" : "Immagini", perche: "segnata come scartata" };
  }
  if (m.kind === "audio") {
    const voce = /voce|voice|tts|parla/i.test(m.op ?? "");
    return { cartella: "audio", sotto: voce ? "Voci" : "Suoni ed effetti", perche: "file audio" };
  }
  if (m.kind === "image" || m.kind === "frame") {
    let sotto = "Generate";
    if (m.source === "upload") sotto = "Caricate da te";
    else if (m.avatar_id != null && m.project_id == null) sotto = "Avatar";
    else if (/statica|nativa/i.test(m.op ?? "")) sotto = "Statiche";
    else if (m.kind === "frame" || m.scene_id != null) sotto = "Frame delle ads";
    return { cartella: "immagini", sotto, perche: "immagine" };
  }
  const cartella = m.tipologia ? PER_TIPOLOGIA.get(m.tipologia) : undefined;
  if (!cartella) {
    return {
      cartella: "da_classificare",
      sotto: m.source === "upload" ? "Caricate da te" : "Generate",
      perche: m.tipologia ? `tipologia fuori catalogo («${m.tipologia}»)` : "nessuna tipologia nella scheda",
    };
  }
  const lab = TIPOLOGIE.find((t) => t.id === m.tipologia)?.label ?? m.tipologia ?? "";
  switch (cartella) {
    case "parlato":
      return { cartella, sotto: m.soggetto?.trim() ? nomeSotto(m.soggetto) : "Chi appare: da scrivere", perche: `${lab}, per chi appare` };
    case "broll":
      return { cartella, sotto: m.luogo?.trim() ? nomeSotto(m.luogo) : "Luogo: da scrivere", perche: `${lab}, per luogo` };
    case "prodotto":
      // Packshot, unboxing e dimostrazione sono tre usi diversi dello stesso
      // oggetto: la sottocartella è la tipologia, non il luogo.
      return { cartella, sotto: nomeSotto(lab.replace(/\s*\(.*\)$/, "")), perche: lab };
    default:
      return { cartella, sotto: m.angolo?.trim() ? nomeSotto(m.angolo) : "Varie", perche: `${lab}, per angolo` };
  }
}

/** Quello che la scena di una clip generata dice di lei. */
export type ScenaDiClip = {
  parent_scene_id?: number | null;
  audio_mode?: string | null;
  avatar_id?: number | null;
  speech?: string | null;
  shot?: string | null;
};

export type TipologiaDedotta = {
  tipologia: string;
  /** Se qualcuno parla: lo dice la scena, non un fotogramma. */
  parlato: boolean | null;
  perche: string;
};

/**
 * La tipologia di una clip GENERATA, letta dalla scena che l'ha prodotta.
 *
 * Una clip nata in un'ad non ha bisogno di essere guardata da un modello per
 * sapere cos'è: la scena dichiara già se è un inserto, se ha un volto, se
 * parla e se le mani tengono il prodotto. Senza questa lettura tutte le clip
 * generate restavano in «Da classificare», e il bottone che classifica guarda
 * solo quelle caricate — un buco che nessun clic chiudeva.
 *
 * Deterministica: «di che tipo è questa clip» non ammette una risposta che
 * cambia a ogni chiamata. Dove la scena non basta, `null`: la clip resta da
 * classificare a mano, che è meglio di un posto sbagliato.
 */
export function tipologiaDaScena(s: ScenaDiClip | null | undefined): TipologiaDedotta | null {
  if (!s) return null;
  const parla = !!s.speech?.trim() && s.audio_mode !== "muta";
  if (s.parent_scene_id != null) {
    return { tipologia: "broll", parlato: false, perche: "inserto b-roll di una battuta" };
  }
  if (s.avatar_id != null && parla) {
    return { tipologia: "talking_head", parlato: true, perche: "un volto che dice la battuta" };
  }
  if (!parla && s.avatar_id == null) {
    if (s.shot === "prodotto") return { tipologia: "prodotto", parlato: false, perche: "scena muta col prodotto in campo" };
    return { tipologia: "broll", parlato: false, perche: "scena muta senza volto" };
  }
  if (!parla && s.avatar_id != null) {
    return { tipologia: "lifestyle", parlato: false, perche: "il protagonista in campo, muto" };
  }
  // Parla ma senza volto: un oggetto parlante o una voce senza chi. Non si
  // indovina.
  return null;
}

export type Sottocartella = { chiave: string; nome: string; ids: number[] };
export type Cartella = { id: IdCartella; nome: string; cosa: string; ids: number[]; sotto: Sottocartella[] };
export type Albero = {
  cartelle: Cartella[];
  /** File messi in una cartella. */
  totale: number;
  /** Archiviate: fuori dall'albero, ma contate — sparire in silenzio no. */
  archiviate: number;
  /** Clip da schedare: il numero che dice quanto manca a un archivio consegnabile. */
  da_classificare: number;
};

/**
 * L'albero intero. Le cartelle vuote non compaiono — una cartella vuota in
 * un archivio è una promessa — e le sottocartelle vanno per numero di file,
 * poi per nome: in cima quello di cui c'è di più. «… da scrivere» va sempre
 * in fondo, perché è un buco, non un posto.
 */
export function albero(media: VoceLibreria[]): Albero {
  const per = new Map<IdCartella, Map<string, Sottocartella>>();
  let archiviate = 0;
  let totale = 0;
  for (const m of media) {
    if (m.archiviata) { archiviate += 1; continue; }
    const p = postoDi(m);
    const k = chiaveSotto(p.sotto);
    if (!per.has(p.cartella)) per.set(p.cartella, new Map());
    const sotto = per.get(p.cartella)!;
    if (!sotto.has(k)) sotto.set(k, { chiave: k, nome: p.sotto, ids: [] });
    sotto.get(k)!.ids.push(m.id);
    totale += 1;
  }
  const buco = (s: Sottocartella) => /da scrivere$/.test(s.nome) ? 1 : 0;
  const cartelle: Cartella[] = CARTELLE.filter((c) => per.has(c.id)).map((c) => {
    const sotto = [...per.get(c.id)!.values()].sort((a, b) =>
      buco(a) - buco(b) || b.ids.length - a.ids.length || a.nome.localeCompare(b.nome, "it"));
    return { id: c.id, nome: c.nome, cosa: c.cosa, sotto, ids: sotto.flatMap((s) => s.ids) };
  });
  const dc = cartelle.find((c) => c.id === "da_classificare")?.ids.length ?? 0;
  return { cartelle, totale, archiviate, da_classificare: dc };
}

// ─────────────────────────────────────────────────────────────
// Il pacchetto per chi compra il brand
// ─────────────────────────────────────────────────────────────

/**
 * Un nome che ogni sistema di file accetta.
 *
 * I titoli li scrivono persone e modelli, e un titolo è testo libero: una
 * barra dentro un titolo crea una cartella che nessuno ha chiesto, e «..»
 * esce dalla cartella dell'archivio. Si tengono lettere (accenti compresi),
 * cifre, spazi e trattini; il resto diventa uno spazio.
 */
export function nomeSicuro(s: string, max = 60): string {
  const t = s
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[^\p{L}\p{N} _\-—,'()]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, "");
  return t || "senza nome";
}

const ESTENSIONI: Record<string, string> = { video: "mp4", image: "png", frame: "png", audio: "mp3" };

/** L'estensione dal file vero, se l'URL la dichiara; altrimenti dal tipo. */
export function estensione(m: Pick<VoceLibreria, "url" | "kind">): string {
  const dal = m.url.split("?")[0].split("#")[0].split("/").pop() ?? "";
  const e = dal.includes(".") ? dal.split(".").pop()!.toLowerCase() : "";
  return /^[a-z0-9]{2,4}$/.test(e) ? e : ESTENSIONI[m.kind] ?? "bin";
}

/**
 * Dove finisce un file nell'archivio: `B-roll/Cucina/CLP-012 il bite sul comodino.mp4`.
 *
 * Il codice CLP- apre il nome perché è l'unica cosa che non cambia mai: due
 * clip con lo stesso titolo restano due file, e il foglio le ritrova.
 */
export function percorso(m: VoceLibreria): string {
  const p = postoDi(m);
  const titolo = m.titolo?.trim() ? ` ${nomeSicuro(m.titolo)}` : "";
  return [nomeSicuro(NOME_CARTELLA[p.cartella]), nomeSicuro(p.sotto), `${codiceClip(m.id)}${titolo}.${estensione(m)}`].join("/");
}

const cella = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

/** L'indice dell'archivio: una riga per file, il percorso accanto. */
export function indiceCsv(media: VoceLibreria[]): string {
  const testa = ["Codice", "Cartella", "Sottocartella", "File", "Titolo", "Tipo", "Tipologia", "Chi appare", "Dove",
    "Angolo", "Tag", "Durata (s)", "Formato", "Parla", "Diritti", "Qualità", "Stato", "Usata in ads", "Girata il", "Copione", "URL"];
  const righe = media.filter((m) => !m.archiviata).map((m) => {
    const p = postoDi(m);
    const tip = TIPOLOGIE.find((t) => t.id === m.tipologia)?.label ?? m.tipologia ?? "";
    return [
      codiceClip(m.id), NOME_CARTELLA[p.cartella], p.sotto, percorso(m), m.titolo ?? "", m.kind, tip,
      m.soggetto ?? "", m.luogo ?? "", m.angolo ?? "", (m.tag ?? []).join(" "),
      m.durata_s != null ? Number(m.durata_s).toFixed(1) : "", orientamento(m.larghezza, m.altezza) ?? "",
      m.parlato === true ? "sì" : m.parlato === false ? "no" : "non schedato",
      m.diritti === "solo_studio" || m.source === "reference" ? "NON pubblicabile" : "pubblicabile",
      m.qualita ?? "", m.stato ?? "", m.usi ?? "", m.girata_il ?? "", m.copione ?? "", m.url,
    ].map(cella).join(",");
  });
  return [testa.map(cella).join(","), ...righe].join("\n");
}

/** La pagina che apre l'archivio: cosa c'è, dove, e cosa non si pubblica. */
export function leggimi(media: VoceLibreria[], o: { brand: string; data: string }): string {
  const a = albero(media);
  const righe = a.cartelle.map((c) =>
    `## ${c.nome} — ${c.ids.length}\n${c.cosa}\n\n${c.sotto.map((s) => `- ${s.nome}: ${s.ids.length}`).join("\n")}`);
  return [
    `# Libreria creativa di ${o.brand}`,
    "",
    `Esportata da wizzadd.ai il ${o.data}. ${a.totale} file, divisi per uso.`,
    "",
    "Ogni file comincia col suo codice (CLP-…): è lo stesso del foglio `indice.csv`, dove ci sono",
    "chi appare, dove è girata, se qualcuno parla, l'angolo e il copione.",
    "",
    "**«Riferimenti — non pubblicabili»** è materiale di altri, tenuto per studio: non va mandato in onda.",
    a.da_classificare > 0
      ? `\n**${a.da_classificare} clip sono ancora «Da classificare»**: la scheda non dice a cosa servono.`
      : "",
    "",
    ...righe,
    "",
  ].join("\n");
}

/**
 * Lo script che ricrea l'archivio sul computer di chi lo riceve.
 *
 * Non uno zip: seicento clip sono gigabyte, e un server che li impacchetta
 * tiene occupata una funzione per minuti — o la perde a metà. Lo script è
 * un file solo, si lancia con `node`, scarica ogni file nella sua cartella e
 * scrive accanto `indice.csv` e `LEGGIMI.md`. Un file che non si scarica non
 * ferma gli altri e finisce in `non-scaricati.txt`, col motivo.
 *
 * I percorsi sono già ripuliti da `nomeSicuro`, e lo script controlla
 * comunque che ognuno resti dentro la cartella dell'archivio: un nome è
 * testo libero, e una seconda rete costa una riga.
 */
export function pacchetto(media: VoceLibreria[], o: { brand: string; data: string }): string {
  const radice = nomeSicuro(`${o.brand} libreria ${o.data}`).replace(/\s+/g, "-");
  const file = media.filter((m) => !m.archiviata).map((m) => ({ p: percorso(m), u: m.url }));
  return `// wizzadd.ai — la libreria creativa di ${o.brand.replace(/[\r\n]/g, " ")}, esportata il ${o.data}.
//
// Come si usa (serve Node 18 o più recente):
//   node ${radice}.mjs
//
// Crea la cartella «${radice}» e ci scarica dentro ${file.length} file,
// già divisi per uso, più indice.csv (il foglio con la scheda di ogni file)
// e LEGGIMI.md. Si può rilanciare: i file già scaricati non si riscaricano.
import { mkdir, writeFile, stat } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";

const RADICE = resolve(${JSON.stringify(radice)});
const FILE = ${JSON.stringify(file)};
const INDICE = ${JSON.stringify("﻿" + indiceCsv(media))};
const LEGGIMI = ${JSON.stringify(leggimi(media, o))};

const esiste = (p) => stat(p).then((s) => s.size > 0, () => false);
await mkdir(RADICE, { recursive: true });
await writeFile(join(RADICE, "indice.csv"), INDICE);
await writeFile(join(RADICE, "LEGGIMI.md"), LEGGIMI);
const falliti = [];
let fatti = 0;
for (const f of FILE) {
  const dove = resolve(RADICE, f.p);
  if (!dove.startsWith(RADICE + sep)) { falliti.push(\`\${f.p}: percorso fuori dall'archivio\`); continue; }
  if (await esiste(dove)) { fatti++; continue; }
  try {
    const r = await fetch(f.u);
    if (!r.ok) throw new Error("HTTP " + r.status);
    await mkdir(dirname(dove), { recursive: true });
    await writeFile(dove, Buffer.from(await r.arrayBuffer()));
    fatti++;
    process.stdout.write(\`\\r\${fatti}/\${FILE.length}\`);
  } catch (e) {
    falliti.push(\`\${f.p}: \${e.message}\`);
  }
}
console.log(\`\\n\${fatti} file su \${FILE.length} in \${RADICE}\`);
if (falliti.length) {
  await writeFile(join(RADICE, "non-scaricati.txt"), falliti.join("\\n"));
  console.log(\`\${falliti.length} non scaricati: l'elenco è in non-scaricati.txt\`);
}
`;
}
