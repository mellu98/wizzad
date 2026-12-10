// Dal percorso guidato all'ad: controlla la richiesta e prepara le righe.
// Puro: la rotta scrive, questo decide cosa. Una scena per battuta (regola 3:
// prima il copy, poi le scene; cambiare una battuta cambia solo la sua scena).

import { formato as formatoDi, FORMATI } from "./formati";
import { secondiDi } from "./copione";
import { dividiRipresa } from "./ripresa";

export type RichiestaAd = {
  nome?: unknown; formato?: unknown; variante?: unknown; partenza?: unknown;
  video_path?: unknown; angolo?: unknown; battute?: unknown; scelte?: unknown;
  fedelta?: unknown; riferimenti?: unknown; spunti?: unknown; broll?: unknown; sottotitoli?: unknown; guida_asset?: unknown;
};

export type AdPronta = {
  nome: string;
  angolo: string | null;
  videoPath: string | null;
  avatarId: number | null;
  wizzad: {
    formato: string; variante: string | null; partenza: string; scelte: Record<string, string>;
    fedelta: "fedele" | "adattata"; broll: "nessuno" | "se-serve" | "ogni-4"; sottotitoli: boolean;
    riferimenti: number[]; spunti: string[];
  };
  /** L'immagine di prova scelta (id in libreria): da verificare nel brand prima di usarla. */
  guidaAsset: number | null;
  scene: { idx: number; beat: string; speech: string; duration_s: number; direttive: string | null; audio_mode: string }[];
  /** La ripresa unica di Omni: il motore video dell'ad e la voce del personaggio. */
  ripresa: { modello: string; voce: string } | null;
};

const testo = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Un percorso è del brand solo se sta nella sua cartella di upload. */
export const pathDelBrand = (path: string, brand: string) =>
  path.startsWith(`upload/${brand}/`) && !path.includes("..") && /^[\w./-]+$/.test(path);

export function preparaAd(r: RichiestaAd, brand: string): { ok: true; ad: AdPronta } | { ok: false; errore: string } {
  const nome = testo(r.nome, 120);
  if (!nome) return { ok: false, errore: "Dai un nome all'ad." };
  const fid = testo(r.formato, 60);
  if (!FORMATI.some((f) => f.id === fid)) return { ok: false, errore: "Formato sconosciuto." };
  const f = formatoDi(fid);
  if (!f.attivo) return { ok: false, errore: `«${f.nome}» arriva dopo: per ora il motore fa «Persona che parla».` };

  const grezze = Array.isArray(r.battute) ? r.battute : [];
  const battute = grezze.map((b) => {
    const o = (b ?? {}) as Record<string, unknown>;
    return { blocco: testo(o.blocco, 60) || "Battuta", testo: testo(o.testo, 600) };
  });
  if (!battute.length) return { ok: false, errore: "Il copione è vuoto." };
  if (battute.length > 30) return { ok: false, errore: "Troppe battute: al massimo 30." };
  if (battute.some((b) => !b.testo)) return { ok: false, errore: "C'è una battuta vuota." };

  const scelteGrezze = (r.scelte && typeof r.scelte === "object" ? r.scelte : {}) as Record<string, unknown>;
  const scelte: Record<string, string> = {};
  for (const c of f.controlli) {
    const v = testo(scelteGrezze[c.id], 120);
    if (!v) return { ok: false, errore: `Manca la scelta «${c.etichetta}».` };
    scelte[c.id] = v;
  }

  const videoPath = testo(r.video_path, 300) || null;
  if (videoPath && !pathDelBrand(videoPath, brand)) return { ok: false, errore: "Il video di partenza non è di questo progetto." };

  // Il volto: un avatar del brand si passa come «avatar:<id>», il resto è testo.
  const m = /^avatar:(\d+)$/.exec(scelte.volto ?? "");
  const avatarId = m ? Number(m[1]) : null;

  // Chi e dove valgono per tutte le scene: si scrivono una volta, uguali su ognuna.
  const direttive = f.controlli.filter((c) => c.id !== "volto" && c.id !== "voce").map((c) => `${c.etichetta}: ${scelte[c.id]}`).join(" · ") || null;

  const riferimenti = (Array.isArray(r.riferimenti) ? r.riferimenti : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 3);
  const spunti = (Array.isArray(r.spunti) ? r.spunti : []).map(String).filter((x) => ["sfondo", "gancio", "inquadratura"].includes(x));
  if (riferimenti.length && !spunti.length) return { ok: false, errore: "Hai scelto del materiale: dì cosa prenderne (sfondo, gancio, inquadratura)." };
  const broll = (["nessuno", "se-serve", "ogni-4"] as const).find((x) => x === r.broll) ?? "se-serve";
  const wizzad = {
    formato: f.id, variante: testo(r.variante, 60) || null, partenza: testo(r.partenza, 20) || "formato", scelte,
    fedelta: r.fedelta === "fedele" ? "fedele" as const : "adattata" as const,
    broll, sottotitoli: r.sottotitoli !== false, riferimenti, spunti: riferimenti.length ? spunti : [],
  };
  const guidaN = Number(r.guida_asset);
  const base = { nome, angolo: testo(r.angolo, 200) || null, videoPath, avatarId, wizzad, guidaAsset: Number.isInteger(guidaN) && guidaN > 0 ? guidaN : null };

  if (f.ripresa) {
    // La ripresa unica: due scene, la prima parte e l'allungamento. La voce la
    // fa Omni (modo «parlata»): niente ridoppio, niente costo in più. La durata
    // si salva un secondo sotto, perché il conto dei job ne aggiunge uno.
    if (!avatarId) return { ok: false, errore: "Per la ripresa unica serve un volto del progetto." };
    const d = dividiRipresa(battute.map((b) => ({ ...b, secondi: secondiDi(b.testo) })), f.ripresa);
    if (!d.ok) return { ok: false, errore: d.errore };
    const sec = [f.ripresa.base, f.ripresa.allunga];
    return {
      ok: true,
      ad: {
        ...base,
        ripresa: { modello: "google/gemini-omni-flash-1-2", voce: scelte.voce },
        scene: d.parti.map((t, i) => ({
          idx: i, beat: i === 0 ? "La ripresa" : "L'allungamento", speech: t,
          duration_s: sec[i] - 1, direttive, audio_mode: "parlata",
        })),
      },
    };
  }

  return {
    ok: true,
    ad: {
      ...base, ripresa: null,
      scene: battute.map((b, i) => ({
        idx: i, beat: b.blocco, speech: b.testo,
        // La scena sta fra 2 e 15 secondi: il motore non fa clip più lunghe.
        duration_s: Math.min(15, Math.max(2, secondiDi(b.testo))),
        direttive, audio_mode: "auto",
      })),
    },
  };
}
