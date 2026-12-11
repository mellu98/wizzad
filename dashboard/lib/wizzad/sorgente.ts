// La sorgente di un'ad (pacchetto «Sorgente e analisi»): il link o il file da
// cui si parte, e cosa se ne capisce. Puro: niente rete, niente database.
//
// Due letture, tutte e due dichiarate come stime:
//  - `leggiLink` dice di che sito è un link e se si può trascrivere;
//  - `riconosciFormato` propone il formato di wizzad più vicino, col perché.
// La seconda guarda solo il parlato e la durata (non i fotogrammi): è un
// suggerimento da correggere, mai una scelta fatta al posto di chi guida.

import { FORMATI } from "./formati";
import { rilevaLingua } from "../lingua-uscita";

export type TipoLink = "youtube" | "instagram" | "tiktok" | "adlibrary" | "file" | "altro";

export type Link =
  | { ok: true; tipo: TipoLink; url: string; id: string | null; trascrivibile: boolean; nota: string | null }
  | { ok: false; errore: string };

const youtubeId = (u: URL): string | null => {
  const h = u.hostname.replace(/^www\.|^m\./, "");
  if (h === "youtu.be") return u.pathname.split("/")[1] || null;
  if (h === "youtube.com" || h === "music.youtube.com") {
    if (u.pathname === "/watch") return u.searchParams.get("v");
    const m = u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/);
    return m ? m[1] : null;
  }
  return null;
};

/** Legge un link incollato: sito, id, e se Scribe può provare a trascriverlo. */
export function leggiLink(grezzo: string): Link {
  const t = grezzo.trim().split(/\s+/)[0] ?? "";
  if (!t) return { ok: false, errore: "Incolla il link del video." };
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`); } catch { return { ok: false, errore: "Questo non sembra un link." }; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ok: false, errore: "Il link deve cominciare con https://" };
  if (!u.hostname.includes(".")) return { ok: false, errore: "Questo non sembra un link." };
  const h = u.hostname.replace(/^www\.|^m\./, "");
  const url = u.toString();

  const yt = youtubeId(u);
  if (yt) return { ok: true, tipo: "youtube", url, id: yt, trascrivibile: true, nota: "YouTube a volte rifiuta i server: se non parte, scarica il file e caricalo." };
  if (h === "youtube.com" || h === "youtu.be") return { ok: false, errore: "Questo link di YouTube non porta a un video: apri il video e copia il suo indirizzo." };

  if (h === "instagram.com" || h === "instagr.am") {
    const m = u.pathname.match(/^\/(?:[\w.]+\/)?(reel|reels|p|tv)\/([\w-]+)/);
    if (!m) return { ok: false, errore: "Questo link di Instagram non porta a un reel: apri il reel e copia il suo indirizzo." };
    return { ok: true, tipo: "instagram", url, id: m[2], trascrivibile: true, nota: "Instagram spesso non si lascia leggere dai server: se non parte, carica il file." };
  }
  if (h === "tiktok.com" || h.endsWith(".tiktok.com") || h === "vm.tiktok.com") {
    const m = u.pathname.match(/\/video\/(\d+)/);
    return { ok: true, tipo: "tiktok", url, id: m ? m[1] : null, trascrivibile: true, nota: null };
  }
  if (h === "facebook.com" && /^\/ads\/library/.test(u.pathname)) {
    return { ok: true, tipo: "adlibrary", url, id: u.searchParams.get("id"), trascrivibile: false, nota: "La Libreria inserzioni è una pagina, non un video: aprila, scarica il video che ti piace e caricalo qui." };
  }
  if (/\.(mp4|mov|m4v|webm|mp3|wav|m4a)(\?|$)/i.test(u.pathname)) return { ok: true, tipo: "file", url, id: null, trascrivibile: true, nota: null };
  return { ok: true, tipo: "altro", url, id: null, trascrivibile: true, nota: "Non è un sito che conosco: provo lo stesso, ma può non riuscire." };
}

export const NOME_LINK: Record<TipoLink, string> = {
  youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok", adlibrary: "Libreria inserzioni", file: "File", altro: "Link",
};

// ── Cosa c'è nel video ─────────────────────────────────────────────────────

export type Lettura = {
  parole: number;
  durata: number | null;
  /** quanti parlanti distinti ha trovato Scribe; null se non lo sa */
  parlanti: number | null;
  /** il codice della lingua del parlato (it, en…) */
  lingua: string | null;
};

export type Proposta = { formato: string; nome: string; perche: string; attivo: boolean };
export type Analisi = { lettura: Lettura; proposte: Proposta[]; italiano: boolean; sicura: boolean };

const conta = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);

export const eItaliano = (lingua: string | null | undefined, testo: string): boolean => {
  if (lingua) return /^(it|ita)/i.test(lingua);
  const r = rilevaLingua(testo);
  return r.lingua === null ? true : r.lingua === "it";
};

const SEGNI: { formato: string; re: RegExp; perche: string }[] = [
  { formato: "noi-contro-loro", re: /^(?=[\s\S]*\bloro\b)(?=[\s\S]*\b(noi|nostro|nostra)\b)/i, perche: "mette a confronto «noi» e «loro»" },
  { formato: "ugc-realistico", re: /\b(ti mostro|vi mostro|ho provato|l'ho provato|l'ho ordinat|è arrivat|ho aperto|unboxing|il pacco)\b/i, perche: "racconta un'esperienza vera col prodotto in mano" },
  { formato: "davanti-allo-schermo", re: /\b(guarda(te)? lo schermo|come vedi|come vedete|clicca|qui sullo schermo|apro il|dashboard)\b/i, perche: "spiega mentre mostra uno schermo" },
  { formato: "lavagna", re: /\b(lavagna|ti disegno|disegno qui|schema)\b/i, perche: "disegna o spiega un metodo passo per passo" },
  { formato: "cartone-a-episodi", re: /\b(episodio|stagione|puntata)\b/i, perche: "parla per episodi" },
  { formato: "oggetto-che-parla", re: /\b(sono il tuo|sono la tua|sono il|sono la)\s+(?!qui|stat|sempre)\w+/i, perche: "sembra che sia l'oggetto a parlare" },
];

/**
 * Il formato di wizzad più vicino a un video, dal parlato e dalla durata.
 * Restituisce da una a tre proposte, la prima è la più probabile. `sicura` è
 * vera solo quando un segno chiaro (non la sola durata) regge la scelta.
 */
export function riconosciFormato(testo: string, l: Omit<Lettura, "parole"> & { parole?: number }): Analisi {
  const parole = l.parole ?? conta(testo);
  const lettura: Lettura = { parole, durata: l.durata, parlanti: l.parlanti, lingua: l.lingua };
  const d = l.durata ?? (parole ? Math.round(parole / 2.5) : null);
  const f = (id: string) => FORMATI.find((x) => x.id === id)!;
  const prop: Proposta[] = [];
  const aggiungi = (id: string, perche: string) => {
    if (prop.some((p) => p.formato === id)) return;
    const x = f(id);
    prop.push({ formato: id, nome: x.nome, perche, attivo: x.attivo });
  };
  let sicura = false;

  const dialogo = (l.parlanti ?? 0) >= 2 || /^\s*[A-ZÀ-Ý][\p{L}]{1,14}\s*:/mu.test(testo);
  if (dialogo) { aggiungi("podcast", "parlano due persone, una domanda e una risposta"); sicura = true; }
  if (d !== null && d > 120) { aggiungi("vsl", `dura ${Math.round(d)} secondi: è una VSL, a blocchi`); sicura = sicura || d > 150; }
  for (const s of SEGNI) if (s.re.test(testo)) { aggiungi(s.formato, s.perche); sicura = true; }

  if (!dialogo && (d === null || d <= 40)) {
    aggiungi("persona-che-parla", d === null ? "una voce sola, breve" : `una voce sola, ${Math.round(d)} secondi`);
  }
  if (!prop.length) aggiungi("broll-voce", "una voce lunga senza altri segni: di solito sono immagini sotto una voce");
  if (!prop.some((p) => p.formato === "persona-che-parla") && !dialogo && (d ?? 0) <= 90) aggiungi("persona-che-parla", "in dubbio, il formato più semplice");

  return { lettura, proposte: prop.slice(0, 3), italiano: eItaliano(l.lingua, testo), sicura };
}
