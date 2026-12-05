// Dal percorso guidato all'ad: controlla la richiesta e prepara le righe.
// Puro: la rotta scrive, questo decide cosa. Una scena per battuta (regola 3:
// prima il copy, poi le scene; cambiare una battuta cambia solo la sua scena).

import { formato as formatoDi, FORMATI } from "./formati";
import { secondiDi } from "./copione";

export type RichiestaAd = {
  nome?: unknown; formato?: unknown; variante?: unknown; partenza?: unknown;
  video_path?: unknown; angolo?: unknown; battute?: unknown; scelte?: unknown;
};

export type AdPronta = {
  nome: string;
  angolo: string | null;
  videoPath: string | null;
  avatarId: number | null;
  wizzad: { formato: string; variante: string | null; partenza: string; scelte: Record<string, string> };
  scene: { idx: number; beat: string; speech: string; duration_s: number; direttive: string | null }[];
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
  const direttive = f.controlli.filter((c) => c.id !== "volto").map((c) => `${c.etichetta}: ${scelte[c.id]}`).join(" · ") || null;

  return {
    ok: true,
    ad: {
      nome, angolo: testo(r.angolo, 200) || null, videoPath, avatarId,
      wizzad: { formato: f.id, variante: testo(r.variante, 60) || null, partenza: testo(r.partenza, 20) || "formato", scelte },
      scene: battute.map((b, i) => ({
        idx: i, beat: b.blocco, speech: b.testo,
        // La scena sta fra 2 e 15 secondi: il motore non fa clip più lunghe.
        duration_s: Math.min(15, Math.max(2, secondiDi(b.testo))),
        direttive,
      })),
    },
  };
}
