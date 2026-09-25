import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { generaImmagineScena } from "./genera-scena";

// La prova pilota: UNA immagine prima di pagarne venti.
//
// Il momento più caro dei percorsi guidati non è la generazione: è scoprire
// DOPO che il sistema aveva capito un'altra ad. Una regia interpretata male,
// un avatar che non c'entra, uno stile che non è quello — con venti scene si
// scopre a valle di venti pagamenti, e il rifacimento costa quanto il lavoro.
//
// Il pilota è il gradino che mancava: si genera **la prima scena e basta**, si
// guarda, e solo allora si accoda il resto. Costa quanto un'immagine — pochi
// centesimi — contro il prezzo di un'ad intera.
//
// È la stessa idea già dichiarata per la fase «frame» della coda (rivedere
// otto immagini prima di pagare le clip), portata un gradino più indietro:
// rivederne UNA prima di pagare le altre sette.

export type Pilota = {
  scenaId: number;
  idx: number;
  /** l'immagine, quando è arrivata */
  url: string | null;
  /** `null` finché non si sa: la scena è in generazione */
  errore: string | null;
  stato: string;
};

/** La scena da cui si giudica: la prima che ha una regia da eseguire. */
async function primaScena(progettoId: number, brand: string) {
  const { data } = await getServerSupabase().from("studio_scenes")
    .select("id, idx, prompt, start_image_url, video_url, status, error")
    .eq("project_id", progettoId).eq("brand", brand)
    // I b-roll sono figli e illustrano una battuta: giudicare l'ad da un
    // inserto sarebbe giudicarla dalla nota a piè di pagina.
    .is("parent_scene_id", null)
    .order("idx").limit(40);
  type S = { id: number; idx: number; prompt: string | null; start_image_url: string | null; video_url: string | null; status: string; error: string | null };
  const scene = (data as S[]) ?? [];
  // La prima scena DA GENERARE: una ripresa dalla libreria ha già la sua
  // clip, e provarla voleva dire pagare un frame che nessuno userà — o
  // fermarsi su «la prima scena non ha una regia», perché a una clip
  // ripresa la regia non serve e non si scrive.
  return scene.find((s) => !s.video_url) ?? scene[0] ?? null;
}

/**
 * Genera la prima scena, e solo quella.
 *
 * Se il frame c'è già non si ripaga: si restituisce quello. Rigenerare è una
 * scelta esplicita (`rifai`), non un effetto collaterale del tornare indietro.
 */
export async function avviaPilota(progettoId: number, opts: { rifai?: boolean } = {}): Promise<
  { ok: true; scenaId: number; idx: number; url?: string | null; stima?: number; gia?: boolean }
  | { ok: false; error: string }
> {
  const BRAND = await brandAttivo();
  const sc = await primaScena(progettoId, BRAND);
  if (!sc) return { ok: false, error: "L'ad non ha scene: non c'è niente da provare." };
  // Tutte le scene hanno già la clip (riprese dalla libreria): non c'è
  // niente da provare e niente da pagare.
  if (sc.video_url && !opts.rifai) return { ok: true, scenaId: sc.id, idx: sc.idx, url: sc.start_image_url, gia: true };
  if (!(sc.prompt ?? "").trim()) {
    return { ok: false, error: "La prima scena non ha una regia. Scrivila nello Storyboard, poi riprova la prova." };
  }
  if (sc.start_image_url && !opts.rifai) {
    return { ok: true, scenaId: sc.id, idx: sc.idx, url: sc.start_image_url, gia: true };
  }
  const r = await generaImmagineScena(sc.id);
  if (!r.ok) return { ok: false, error: r.error };
  return { ok: true, scenaId: sc.id, idx: sc.idx, stima: Number(r.stima) || undefined };
}

/** Com'è andata: l'immagine, oppure l'errore vero della scena. */
export async function statoPilota(progettoId: number): Promise<Pilota | null> {
  const BRAND = await brandAttivo();
  const sc = await primaScena(progettoId, BRAND);
  if (!sc) return null;
  return {
    scenaId: sc.id, idx: sc.idx,
    url: sc.start_image_url,
    // L'errore si dichiara solo quando è davvero suo: una scena in bozza non
    // è una scena fallita, e confonderle farebbe apparire un allarme su un
    // lavoro che sta semplicemente aspettando.
    errore: sc.status === "error" ? (sc.error ?? "generazione fallita") : null,
    stato: sc.status,
  };
}
