// Lo studio delle ads dei concorrenti: dalle trascrizioni a cosa conviene
// dire noi. File **puro** — nessuna query, nessun I/O, la data arriva come
// parametro — prove in `scripts/prova-studio-concorrenti.ts`.
//
// Un'ad video di un concorrente letta da sola è un'opinione su un'ad. Cento
// lette insieme dicono tre cose che una sola non può dire:
//
//   1. **quali argomenti reggono**: un angolo che vive in sei ads da due mesi
//      è la cosa che sta pagando l'account, uno visto una volta è un test;
//   2. **dove vivono**: fra i diretti, fra gli indiretti, o solo in un altro
//      mercato. È `arena()` del Brandtracker — la stessa regola, non una copia;
//   3. **quanto è maturo il mercato**: se tutti spiegano un meccanismo, la
//      promessa da sola non basta più (`stadioDaMercato`, Schwartz).
//
// E una regola sopra tutte, perché è il punto dove si sbaglia in silenzio:
// **i loro numeri, studi, testimoni e garanzie non attraversano mai.** Lo
// studio porta gli argomenti, non le prove: le prove nostre stanno nella
// Bibbia, e un claim che non possiamo dimostrare non va in onda.

import { LIVELLI, livelloById, stadioDaMercato, type LivelloId, type LetturaStadio } from "./consapevolezza";
import { arena, type Arena, type Relazione } from "./reftracker-conti";

// ─────────────────────────────────────────────────────────────
// La lettura di un'ad video
// ─────────────────────────────────────────────────────────────

export type Beat = { parte: string; cosa: string };

export type LetturaVideo = {
  /** la trascrizione in italiano, se l'originale non lo era */
  traduzione: string | null;
  /** la prima frase, come la sente chi guarda (in italiano) */
  gancio: string | null;
  /** la stessa frase nella lingua in cui è stata detta */
  gancio_originale: string | null;
  angolo: string | null;
  leva: string | null;
  promessa: string | null;
  pubblico: string | null;
  meccanismo: string | null;
  consapevolezza: LivelloId | null;
  beat: Beat[];
  prove: string[];
  obiezioni: string[];
  cta: string | null;
  /** cosa ci si può portare via, secondo la relazione col concorrente */
  per_noi: string | null;
};

function riga(v: unknown, max: number): string | null {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return s ? s.slice(0, max) : null;
}

function lista(v: unknown, max: number, lung: number): string[] {
  if (!Array.isArray(v)) return [];
  const visti = new Set<string>();
  const out: string[] = [];
  for (const x of v) {
    const s = riga(x, lung);
    if (!s) continue;
    const k = s.toLowerCase();
    if (visti.has(k)) continue;
    visti.add(k);
    out.push(s);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * L'angolo è la chiave con cui le ads si contano insieme: due ads che dicono
 * «prezzo vs dentista» e «Prezzo vs dentista.» sono lo stesso angolo, e un
 * angolo di dodici parole non si confronta con niente. Minuscolo, senza
 * punteggiatura in coda, al massimo cinque parole.
 */
export function chiaveAngolo(v: unknown): string | null {
  const s = String(v ?? "").toLowerCase().replace(/[«»"“”.,!?;:]+/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return null;
  return s.split(" ").slice(0, 5).join(" ");
}

/**
 * Quello che torna dal modello, ripulito. Un livello di consapevolezza fuori
 * catalogo diventa null (un livello inventato non fallisce: finisce in un
 * conteggio che non esiste), le liste si accorciano, i doppioni spariscono.
 */
export function normalizzaLetturaVideo(raw: unknown): LetturaVideo {
  const x = (raw ?? {}) as Record<string, unknown>;
  const beat = Array.isArray(x.beat)
    ? (x.beat as unknown[]).flatMap((b) => {
        const o = (b ?? {}) as Record<string, unknown>;
        const parte = riga(o.parte, 40), cosa = riga(o.cosa, 240);
        return parte && cosa ? [{ parte, cosa }] : [];
      }).slice(0, 12)
    : [];
  return {
    traduzione: riga(x.traduzione, 12000),
    gancio: riga(x.gancio, 300),
    gancio_originale: riga(x.gancio_originale, 300),
    angolo: chiaveAngolo(x.angolo),
    leva: riga(x.leva, 300),
    promessa: riga(x.promessa, 300),
    pubblico: riga(x.pubblico, 200),
    meccanismo: riga(x.meccanismo, 300),
    consapevolezza: livelloById(String(x.consapevolezza ?? "").trim())?.id ?? null,
    beat,
    prove: lista(x.prove, 8, 200),
    obiezioni: lista(x.obiezioni, 8, 80),
    cta: riga(x.cta, 200),
    per_noi: riga(x.per_noi, 1000),
  };
}

/**
 * Se la trascrizione va tradotta. Scribe dichiara la lingua in tre lettere
 * («eng», «ita»), altri in due: valgono entrambe. Senza codice non si sa, e
 * nel dubbio si traduce — una traduzione di troppo costa millesimi, un'ad
 * inglese letta come italiana sballa il controllo di somiglianza di Riadatta.
 */
export function eItaliano(codice: string | null | undefined): boolean {
  const c = String(codice ?? "").trim().toLowerCase();
  return c === "it" || c === "ita" || c.startsWith("it-") || c.startsWith("it_");
}

/** Il testo da passare a Riadatta: quello in italiano, se c'è. */
export function testoPerRiadatta(a: { trascrizione: string | null; trascrizione_it: string | null; lingua_audio: string | null; corpo?: string | null }): string {
  const parlato = eItaliano(a.lingua_audio) ? a.trascrizione : (a.trascrizione_it ?? a.trascrizione);
  return [parlato, a.corpo].map((t) => String(t ?? "").trim()).filter(Boolean).join("\n\n");
}

// ─────────────────────────────────────────────────────────────
// Il mercato
// ─────────────────────────────────────────────────────────────

/**
 * Il mercato di un brand seguito è un campo libero («USA», «Stati Uniti»,
 * «america»…): si riporta a un nome solo, o lo stesso mercato si conterebbe
 * tre volte. Vuoto resta vuoto: non si indovina.
 */
export function mercatoNorm(v: string | null | undefined): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  if (/\b(usa|us|u\.s\.a?\.?|stati uniti|america|united states)\b/i.test(s)) return "USA";
  if (/\b(it|ita|italia|italy|italiano)\b/i.test(s)) return "Italia";
  if (/\b(uk|regno unito|united kingdom|gran bretagna|inghilterra)\b/i.test(s)) return "Regno Unito";
  if (/\b(de|germania|germany|deutschland)\b/i.test(s)) return "Germania";
  if (/\b(fr|francia|france)\b/i.test(s)) return "Francia";
  if (/\b(es|spagna|spain|españa)\b/i.test(s)) return "Spagna";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ─────────────────────────────────────────────────────────────
// Il dossier: tutte le ads insieme
// ─────────────────────────────────────────────────────────────

export type RigaStudio = {
  ad_id: number;
  marca: string;
  relazione: Relazione | string;
  mercato: string | null;
  angolo: string | null;
  gancio: string | null;
  consapevolezza: string | null;
  meccanismo: string | null;
  promessa: string | null;
  obiezioni: string[];
  giorni: number;
  attiva: boolean;
};

export type AngoloStudio = {
  angolo: string;
  ads: number;
  marche: string[];
  mercati: string[];
  giorni_max: number;
  /** i ganci delle ads più longeve con questo angolo: è da lì che si parte a scrivere */
  ganci: string[];
  promesse: string[];
  arena: Arena;
  /** vive solo fuori dall'Italia — e dei concorrenti italiani se ne è letto almeno uno */
  solo_estero: boolean;
};

export type Dossier = {
  ads: number;
  per_relazione: Record<"diretto" | "indiretto" | "riferimento", number>;
  per_mercato: { mercato: string; ads: number }[];
  angoli: AngoloStudio[];
  obiezioni: { testo: string; ads: number; marche: string[] }[];
  consapevolezza: { id: LivelloId; nome: string; ads: number }[];
  sofisticazione: { mercato: string; lettura: LetturaStadio }[];
  avvisi: string[];
};

/** Un'obiezione si conta per significato grezzo: minuscolo, senza punteggiatura. */
function chiaveObiezione(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
}

const PESO_ARENA: Record<Arena["tipo"], number> = { varco: 0, posizionamento: 1, categoria: 2, fuori: 3, vuoto: 4 };

/**
 * Il dossier. Ogni numero si conta dalle righe, nessuno si chiede a un modello:
 * un modello a cui si chiede «cosa ricorre?» risponde sempre qualcosa.
 *
 * L'ordine degli angoli è quello dell'arena — prima i varchi solidi, poi lo
 * scontro frontale, poi le verità di categoria, poi il fuori categoria — e a
 * parità vince la longevità.
 */
export function dossier(righe: RigaStudio[]): Dossier {
  const lette = righe.filter((r) => r.angolo);
  const per_relazione = { diretto: 0, indiretto: 0, riferimento: 0 };
  const mercati = new Map<string, number>();
  for (const r of lette) {
    const rel = (["diretto", "indiretto", "riferimento"].includes(r.relazione) ? r.relazione : "diretto") as keyof typeof per_relazione;
    per_relazione[rel] += 1;
    const m = mercatoNorm(r.mercato) ?? "mercato non indicato";
    mercati.set(m, (mercati.get(m) ?? 0) + 1);
  }
  const italiane = lette.filter((r) => mercatoNorm(r.mercato) === "Italia").length;

  // Gli angoli, contati per relazione come fa la vista dell'arena.
  const gruppi = new Map<string, RigaStudio[]>();
  for (const r of lette) {
    const k = r.angolo!;
    gruppi.set(k, [...(gruppi.get(k) ?? []), r]);
  }
  const angoli: AngoloStudio[] = [...gruppi.entries()].map(([angolo, rs]) => {
    const conta = (rel: string) => rs.filter((r) => r.relazione === rel).length;
    const gmax = (rel: string) => Math.max(0, ...rs.filter((r) => r.relazione === rel).map((r) => r.giorni));
    const ordinate = [...rs].sort((a, b) => b.giorni - a.giorni);
    const ms = [...new Set(rs.map((r) => mercatoNorm(r.mercato)).filter((m): m is string => !!m))];
    return {
      angolo,
      ads: rs.length,
      marche: [...new Set(rs.map((r) => r.marca))],
      mercati: ms,
      giorni_max: Math.max(0, ...rs.map((r) => r.giorni)),
      ganci: [...new Set(ordinate.map((r) => r.gancio).filter((g): g is string => !!g))].slice(0, 3),
      promesse: [...new Set(ordinate.map((r) => r.promessa).filter((g): g is string => !!g))].slice(0, 2),
      arena: arena({
        ads_dirette: conta("diretto"), ads_indirette: conta("indiretto"), ads_riferimento: conta("riferimento"),
        giorni_max_diretti: gmax("diretto"), giorni_max_indiretti: gmax("indiretto"),
      }),
      // «Solo all'estero» si può dire solo se qualcosa d'italiano è stato
      // letto: senza, ogni angolo risulterebbe «solo estero» per costruzione.
      solo_estero: italiane > 0 && ms.length > 0 && !ms.includes("Italia"),
    };
  }).sort((a, b) => {
    const pa = PESO_ARENA[a.arena.tipo] + (a.arena.solido ? 0 : 1);
    const pb = PESO_ARENA[b.arena.tipo] + (b.arena.solido ? 0 : 1);
    return pa - pb || b.giorni_max - a.giorni_max || b.ads - a.ads || a.angolo.localeCompare(b.angolo);
  });

  // Le obiezioni che le ads chiudono: quelle che ricorrono sono quelle che il
  // cliente ha davvero, e una nostra ad che non le chiude le lascia aperte.
  const obie = new Map<string, { testo: string; ads: Set<number>; marche: Set<string> }>();
  for (const r of lette) {
    for (const o of r.obiezioni) {
      const k = chiaveObiezione(o);
      if (!k) continue;
      const e = obie.get(k) ?? { testo: o, ads: new Set<number>(), marche: new Set<string>() };
      e.ads.add(r.ad_id); e.marche.add(r.marca);
      obie.set(k, e);
    }
  }
  const obiezioni = [...obie.values()]
    .map((e) => ({ testo: e.testo, ads: e.ads.size, marche: [...e.marche] }))
    .sort((a, b) => b.ads - a.ads || a.testo.localeCompare(b.testo))
    .slice(0, 12);

  const consapevolezza = LIVELLI.map((l) => ({
    id: l.id, nome: l.nome, ads: lette.filter((r) => r.consapevolezza === l.id).length,
  })).filter((l) => l.ads > 0);

  // La sofisticazione si legge PER MERCATO: il mercato americano può essere
  // allo stadio 4 mentre il nostro è al 2, ed è esattamente il motivo per cui
  // i suoi argomenti valgono qui — ma va detto quale dei due si sta leggendo.
  const sofisticazione = [...mercati.keys()].map((m) => {
    const rs = lette.filter((r) => (mercatoNorm(r.mercato) ?? "mercato non indicato") === m);
    const mecc = rs.filter((r) => (r.meccanismo ?? "").trim().length > 0).length;
    const distinti = new Set(rs.map((r) => r.angolo)).size;
    return { mercato: m, lettura: stadioDaMercato(rs.length, mecc, distinti) };
  });

  const avvisi: string[] = [];
  if (lette.length === 0) avvisi.push("Nessuna ad letta: carica e studia qualche ad prima di guardare lo studio.");
  if (lette.length > 0 && italiane === 0) {
    avvisi.push("Nessuna ad di un concorrente italiano letta: non si può dire quali argomenti «in Italia non usa nessuno». Leggine qualcuna dei diretti italiani per avere il confronto.");
  }
  const nonLette = righe.length - lette.length;
  if (nonLette > 0) avvisi.push(`${nonLette} ${nonLette === 1 ? "ad caricata non è ancora letta" : "ads caricate non sono ancora lette"}: non entrano nei conti.`);
  const senzaData = lette.filter((r) => r.giorni === 0).length;
  if (senzaData > 0) {
    avvisi.push(`${senzaData} ${senzaData === 1 ? "ad non ha" : "ads non hanno"} una durata: metti la data «in onda dal» che Meta mostra sull'ad, o la longevità non conta.`);
  }

  return {
    ads: lette.length,
    per_relazione,
    per_mercato: [...mercati.entries()].map(([mercato, ads]) => ({ mercato, ads })).sort((a, b) => b.ads - a.ads),
    angoli, obiezioni, consapevolezza, sofisticazione, avvisi,
  };
}

// ─────────────────────────────────────────────────────────────
// Il dossier come evidenza per chi scrive
// ─────────────────────────────────────────────────────────────

/** Le regole del trasferimento: cosa attraversa e cosa no, per relazione. */
export const REGOLE_TRASFERIMENTO = [
  "I loro numeri, studi, testimoni, nomi del meccanismo e termini della garanzia NON attraversano mai: non li possiamo dimostrare. Le prove nostre stanno nella Bibbia.",
  "Da un concorrente DIRETTO si prende il formato e la costruzione, mai l'argomento: sullo stesso terreno vince chi ha l'offerta migliore.",
  "Da un INDIRETTO si prende proprio l'argomento: il cliente ce l'ha già in testa, e nella nostra categoria è un varco.",
  "Da un RIFERIMENTO si prende il mestiere (ritmo, gancio, montaggio), non l'argomento: in un'altra categoria non è una prova.",
  "Un angolo provato in un altro mercato è un'ipotesi forte per il nostro, non una certezza: va scritto per il nostro cliente, nella sua lingua.",
].join("\n");

/**
 * Il dossier in forma da prompt: quello che serve a chi cerca angoli, non le
 * tabelle intere. Dentro un tetto di caratteri, perché il resto del contesto
 * (la Bibbia) conta di più.
 */
export function testoDossier(d: Dossier, max = 5000): string {
  if (d.ads === 0) return "";
  const r: string[] = [];
  r.push(`Ads dei concorrenti lette: ${d.ads} (diretti ${d.per_relazione.diretto}, indiretti ${d.per_relazione.indiretto}, riferimenti ${d.per_relazione.riferimento}); mercati: ${d.per_mercato.map((m) => `${m.mercato} ${m.ads}`).join(", ")}.`);
  for (const s of d.sofisticazione) {
    r.push(`Mercato ${s.mercato}: ${s.lettura.stadio ? `stadio ${s.lettura.stadio.n} di sofisticazione` : "stadio non leggibile"} — ${s.lettura.perche}`);
  }
  r.push("ANGOLI (in ordine: varchi, scontro frontale, verità di categoria, fuori categoria):");
  for (const a of d.angoli) {
    r.push(`- «${a.angolo}» — ${a.arena.titolo}${a.arena.solido ? "" : " (da confermare)"}; ${a.ads} ads, ${a.marche.join(", ")}${a.mercati.length ? `, ${a.mercati.join("/")}` : ""}${a.giorni_max > 0 ? `, la più longeva ${a.giorni_max} giorni` : ""}${a.solo_estero ? "; SOLO ALL'ESTERO" : ""}.`);
    for (const g of a.ganci) r.push(`  gancio: «${g}»`);
    for (const p of a.promesse) r.push(`  promessa: «${p}»`);
  }
  if (d.obiezioni.length) {
    r.push("OBIEZIONI CHE CHIUDONO (le più ricorrenti prima):");
    for (const o of d.obiezioni) r.push(`- ${o.testo} (${o.ads} ads)`);
  }
  if (d.consapevolezza.length) {
    r.push(`A CHE CONSAPEVOLEZZA PARLANO: ${d.consapevolezza.map((c) => `${c.nome} ${c.ads}`).join(", ")}.`);
  }
  r.push("REGOLE DEL TRASFERIMENTO:", REGOLE_TRASFERIMENTO);
  let out = "";
  for (const l of r) {
    if (out.length + l.length + 1 > max) break;
    out += `${l}\n`;
  }
  return out.trim();
}
