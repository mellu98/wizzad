import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { stileById } from "./styles";
import { brandAttivo } from "@/lib/brand";

// Quale modello, di quale app, per questo lavoro.
//
// La catena è: modello chiesto esplicitamente → modello del progetto →
// predefinito del catalogo → (se il catalogo è vuoto) la vecchia configurazione
// del connettore KIE. Nessun anello silenzioso: se un modello chiesto non
// esiste, si fallisce dicendolo, invece di generare con qualcos'altro.


export type Modello = {
  id: number;
  provider: "kie" | "higgsfield";
  kind: "image" | "video";
  model_id: string;
  label: string;
  note: string | null;
  ref_field: string | null;
  ref_max: number;
  duration_field: string | null;
  duration_as_text: boolean;
  duration_min: number | null;
  duration_max: number | null;
  /** caratteri massimi nel prompt: oltre, il provider rifiuta tutto (null = nessun limite noto) */
  prompt_max: number | null;
  extra: Record<string, unknown>;
  stima: number;
  enabled: boolean;
  is_default: boolean;
  sort: number;
};

/**
 * La resa vera di ogni motore: quante volte è stato usato, quante ha funzionato,
 * quanto è costato davvero.
 *
 * Il catalogo dichiarava il prezzo e taceva sul resto, e il resto era il numero
 * che serviva: sui dati veri **Sora 2 image-to-video è stato scelto 19 volte e
 * ha fallito 19 volte** — sempre con «this interface is temporarily paused» — ed
 * era ancora abilitato e ancora nel menu, pronto a fregare il prossimo. Nello
 * stesso catalogo Veo 3 Fast, il video più economico, era spento su tutti i
 * brand.
 *
 * Nessuna query nuova sul piano dei dati: il conto è già in `ai_spend`, che porta
 * `model_ref` da quando la prenotazione esiste. Bastava guardarlo.
 */
export type Resa = {
  usi: number;
  riusciti: number;
  falliti: number;
  /** costo reale medio in euro, quando il fornitore l'ha confermato almeno una volta */
  costoReale: number | null;
};

export async function resaModelli(): Promise<Map<number, Resa>> {
  const supabase = getServerSupabase();
  const { data } = await supabase.from("ai_spend")
    .select("model_ref, status, actual")
    .eq("brand", (await brandAttivo()))
    .not("model_ref", "is", null)
    .limit(4000);
  const out = new Map<number, Resa>();
  const reali = new Map<number, number[]>();
  for (const r of ((data as { model_ref: number; status: string; actual: number | null }[]) ?? [])) {
    const v = out.get(r.model_ref) ?? { usi: 0, riusciti: 0, falliti: 0, costoReale: null };
    v.usi += 1;
    // `released` è una prenotazione restituita: il fornitore ha rifiutato o il
    // job è morto. `reserved` è ancora in volo e non conta né da una parte né
    // dall'altra — dichiararla riuscita sarebbe contare i polli non nati.
    if (r.status === "released") v.falliti += 1;
    else if (r.status === "settled") v.riusciti += 1;
    out.set(r.model_ref, v);
    // Solo un costo CONFERMATO dal fornitore entra nella media: `actual` a zero
    // è un rilascio, e un `settled` senza actual è la stima consolidata.
    if (r.status === "settled" && r.actual != null && r.actual > 0) {
      reali.set(r.model_ref, [...(reali.get(r.model_ref) ?? []), Number(r.actual)]);
    }
  }
  for (const [id, v] of reali) {
    const r = out.get(id);
    if (r && v.length > 0) r.costoReale = v.reduce((a, b) => a + b, 0) / v.length;
  }
  return out;
}

export async function listaModelli(kind?: "image" | "video"): Promise<Modello[]> {
  const supabase = getServerSupabase();
  let q = supabase.from("ai_models").select("*").eq("brand", (await brandAttivo())).order("kind").order("sort");
  if (kind) q = q.eq("kind", kind);
  const { data } = await q;
  return ((data as Modello[]) ?? []).map((m) => ({ ...m, stima: Number(m.stima) }));
}

export async function modelloPerId(id: number): Promise<Modello | null> {
  const supabase = getServerSupabase();
  const { data } = await supabase.from("ai_models").select("*").eq("id", id).eq("brand", (await brandAttivo())).maybeSingle();
  if (!data) return null;
  const m = data as Modello;
  return { ...m, stima: Number(m.stima) };
}

/**
 * Il modello da usare, risolto per davvero.
 * `richiesto` accetta l'id numerico del catalogo oppure il model_id testuale
 * (è quello che passa Claude via MCP: scrive "kling-3.0/video", non un numero).
 */
export async function risolviModello(opts: {
  kind: "image" | "video";
  richiesto?: string | number | null;
  progettoId?: number | null;
}): Promise<{ ok: true; modello: Modello } | { ok: false; error: string }> {
  const supabase = getServerSupabase();

  if (opts.richiesto != null && String(opts.richiesto).trim() !== "") {
    const chiave = String(opts.richiesto).trim();
    const numerico = Number(chiave);
    const { data } = Number.isFinite(numerico) && String(numerico) === chiave
      ? await supabase.from("ai_models").select("*").eq("id", numerico).eq("brand", (await brandAttivo())).maybeSingle()
      : await supabase.from("ai_models").select("*").eq("model_id", chiave).eq("kind", opts.kind).eq("brand", (await brandAttivo())).maybeSingle();
    const m = data as Modello | null;
    if (!m) {
      const disponibili = (await listaModelli(opts.kind)).filter((x) => x.enabled).map((x) => x.model_id).join(", ");
      return { ok: false, error: `Modello "${chiave}" non è nel catalogo. Disponibili per ${opts.kind}: ${disponibili || "nessuno"}` };
    }
    if (m.kind !== opts.kind) return { ok: false, error: `"${m.model_id}" è un modello ${m.kind}, non ${opts.kind}` };
    if (!m.enabled) return { ok: false, error: `"${m.model_id}" è disattivato nel catalogo` };
    return { ok: true, modello: { ...m, stima: Number(m.stima) } };
  }

  // Scelta del progetto — e, in mancanza, quella dello STILE del progetto.
  if (opts.progettoId) {
    const { data } = await supabase.from("studio_projects")
      .select("image_model_id, video_model_id, style").eq("id", opts.progettoId).eq("brand", (await brandAttivo())).maybeSingle();
    const p = data as { image_model_id: number | null; video_model_id: number | null; style: string | null } | null;
    const scelto = opts.kind === "image" ? p?.image_model_id : p?.video_model_id;
    if (scelto) {
      const m = await modelloPerId(scelto);
      if (m?.enabled) return { ok: true, modello: m };
    }

    // Lo stile dichiara il suo motore solo dove c'è evidenza (styles.ts): la
    // carta rende su Nano Banana, i formati parlanti vivono sul dialogo
    // nativo di Veo. Se il model_id indicato non esiste più nel catalogo o è
    // spento, si scende al predefinito senza fare rumore: è una preferenza,
    // non un requisito.
    const hint = stileById(p?.style)?.motori?.[opts.kind];
    if (hint) {
      const { data: mh } = await supabase.from("ai_models").select("*")
        .eq("brand", (await brandAttivo())).eq("kind", opts.kind).eq("model_id", hint).eq("enabled", true).maybeSingle();
      if (mh) return { ok: true, modello: { ...(mh as Modello), stima: Number((mh as Modello).stima) } };
    }
  }

  // Predefinito del catalogo.
  const { data: def } = await supabase.from("ai_models").select("*")
    .eq("brand", (await brandAttivo())).eq("kind", opts.kind).eq("is_default", true).eq("enabled", true).maybeSingle();
  if (def) return { ok: true, modello: { ...(def as Modello), stima: Number((def as Modello).stima) } };

  // Primo abilitato, come rete di sicurezza.
  const primi = (await listaModelli(opts.kind)).filter((m) => m.enabled);
  if (primi.length) return { ok: true, modello: primi[0] };

  return { ok: false, error: `Nessun modello ${opts.kind} abilitato: aprilo in Integrazioni → Modelli` };
}

/**
 * Costruisce l'input della richiesta secondo la mappatura del modello.
 *
 * È il punto in cui si evita l'errore silenzioso più caro di tutti: se un
 * modello non accetta riferimenti e noi ne passiamo, i riferimenti vengono
 * ignorati e l'avatar cambia faccia senza che nessuno se ne accorga. Qui la
 * cosa viene dichiarata a chi chiama.
 */
export function costruisciInput(m: Modello, opts: {
  prompt: string;
  aspectRatio?: string;
  riferimenti?: string[];
  durata?: number;
  /**
   * Il seme dell'avatar. A parità di prompt e riferimenti, un seme fisso
   * riduce la varianza fra due generazioni: è la terza gamba della coerenza,
   * dopo le foto e la carta d'identità. Fino a qui `studio_avatars.seed` era
   * una colonna che nessuno leggeva.
   */
  seed?: string | null;
}): { input: Record<string, unknown>; riferimentiUsati: number; riferimentiIgnorati: number } {
  const input: Record<string, unknown> = { prompt: opts.prompt };
  if (opts.aspectRatio) input.aspect_ratio = opts.aspectRatio;

  const rif = (opts.riferimenti ?? []).filter(Boolean);
  let usati = 0;
  if (m.ref_field && m.ref_max > 0 && rif.length) {
    const tagliati = rif.slice(0, m.ref_max);
    input[m.ref_field] = tagliati;
    usati = tagliati.length;
  }

  if (opts.durata && m.duration_field) {
    // La durata si stringe nell'intervallo del motore: Kling accetta 3-15s,
    // le scene fino a 30. Fuori intervallo il provider fallirebbe comunque —
    // ma dopo aver prenotato il budget e pagato l'attesa.
    let d = Math.round(opts.durata);
    if (m.duration_min != null) d = Math.max(d, m.duration_min);
    if (m.duration_max != null) d = Math.min(d, m.duration_max);
    input[m.duration_field] = m.duration_as_text ? String(d) : d;
  }

  // Il seme entra solo se il modello dichiara di accettarlo: `extra.seed_field`
  // dice come si chiama il campo da quel fornitore. Senza dichiarazione non si
  // manda niente — un campo sconosciuto fa rifiutare la richiesta, e il rifiuto
  // arriva prima che il job esista.
  const campoSeed = typeof m.extra?.seed_field === "string" ? m.extra.seed_field : null;
  if (campoSeed && opts.seed != null && String(opts.seed).trim() !== "") {
    const n = Number(opts.seed);
    input[campoSeed] = Number.isFinite(n) ? n : String(opts.seed);
  }

  // `extra` va applicato PER ULTIMO, non per primo.
  //
  // Prima veniva sparso all'inizio e ogni campo calcolato qui lo sovrascriveva:
  // un modello che chiama il formato `image_size` invece di `aspect_ratio` non
  // aveva modo di dirlo, e si ritrovava un `aspect_ratio` che ignora e nessun
  // `image_size`. È lo stesso errore silenzioso di `ref_field`, che era già
  // costato un avatar con la faccia diversa a ogni scena.
  // `seed_field` è metadato NOSTRO, non un parametro del fornitore: dice come
  // si chiama il campo del seme, e mandarlo farebbe rifiutare la richiesta.
  const { seed_field: _ignora, ...extraVero } = (m.extra ?? {}) as Record<string, unknown>;
  Object.assign(input, extraVero);

  return { input, riferimentiUsati: usati, riferimentiIgnorati: rif.length - usati };
}

/**
 * Quanti riferimenti accetta davvero il modello che verrà usato.
 *
 * Serve a chi COSTRUISCE la lista dei riferimenti, che altrimenti deve
 * indovinare: fino a questa funzione la rotta di generazione tagliava a 8
 * fissi mentre Nano Banana 2 ne accetta 14, e sei slot — cioè tutto lo spazio
 * per vestiti, luogo e luce — venivano buttati senza che nessuno lo sapesse.
 *
 * Se il modello non si risolve si torna 0: nessun riferimento è meglio di
 * riferimenti tagliati a caso, perché una mappa di etichette che non
 * corrisponde alle immagini allegate fa fondere le immagini al modello.
 */
export async function slotRiferimenti(opts: {
  kind: "image" | "video";
  richiesto?: string | number | null;
  progettoId?: number | null;
}): Promise<{ max: number; label: string; accetta: boolean }> {
  const scelta = await risolviModello(opts);
  // Modello non risolto: zero slot, ma NON e' un modello «senza riferimenti» —
  // sara' la generazione vera a dare l'errore giusto. Dire qui che il modello
  // rifiuta i riferimenti manderebbe fuori strada.
  if (!scelta.ok) return { max: 0, label: "", accetta: true };
  const m = scelta.modello;
  const accetta = !!m.ref_field && m.ref_max > 0;
  return { max: accetta ? m.ref_max : 0, label: m.label, accetta };
}
