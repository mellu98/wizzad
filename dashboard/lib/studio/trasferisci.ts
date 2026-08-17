import "server-only";
import { getServerSupabase } from "@/lib/supabase";

// Portare un'ad — o un avatar — da un account all'altro.
//
// «Condiviso» qui significa una cosa precisa: le RIGHE sono del brand
// destinatario, i FILE sono gli stessi. Non esiste una riga che appartiene a due
// tenant, perché ogni lettura dello Studio filtra per brand e una riga a metà
// non la vedrebbe nessuno dei due; e non si duplica un byte, perché un frame già
// generato è già stato pagato.
//
// Il pezzo che si sbaglia in silenzio è la RIMAPPATURA. `avatar_id`, `luogo_id`,
// `folder_id` e i due `*_model_id` sono id di righe brand-scoped: copiati così
// com'è, il progetto del brand B punterebbe agli avatar del brand A — e la
// generazione allegherebbe le foto di un altro cliente. Per questo ogni
// riferimento passa da qui e viene risolto PER NOME nel brand destinatario:
// esiste → si riusa, non esiste → si crea (l'avatar coi suoi materiali) oppure
// si azzera, e in ogni caso il report lo dichiara.
//
// Nessun numero si copia dai fatti: lo storico delle generazioni (`studio_jobs`,
// `ai_spend`) resta al brand che ha pagato. Il destinatario riceve il materiale,
// non la spesa di qualcun altro.

export type Esito = {
  ok: boolean;
  id?: number;
  /** cosa è stato risolto, creato o lasciato indietro: si legge in pagina */
  note: string[];
  error?: string;
};

/** Le colonne che non si portano dietro: identità della riga e storico. */
const FUORI = ["id", "created_at", "updated_at"];

function ripulisci(r: Record<string, unknown>): Record<string, unknown> {
  const out = { ...r };
  for (const k of FUORI) delete out[k];
  return out;
}

/**
 * Tutte le righe con le stesse colonne, o PostgREST mette NULL al posto del
 * default. È la stessa lezione della variante: un insert in blocco costruisce
 * un unico INSERT con l'unione delle colonne, e una riga che non dichiara una
 * chiave non prende il default della tabella — prende NULL.
 */
function normalizza(righe: Record<string, unknown>[]): Record<string, unknown>[] {
  const chiavi = [...new Set(righe.flatMap((r) => Object.keys(r)))];
  return righe.map((r) => {
    const out: Record<string, unknown> = {};
    for (const k of chiavi) {
      if (k in r) { out[k] = r[k]; continue; }
      const con = righe.find((x) => k in x && x[k] !== null && x[k] !== undefined);
      const v = con?.[k];
      out[k] = Array.isArray(v) ? [] : (v !== null && typeof v === "object") ? null : v ?? null;
    }
    return out;
  });
}

/**
 * L'avatar nel brand destinatario: quello con lo stesso nome, altrimenti una
 * copia col suo volto.
 *
 * Le `reference_urls` si copiano come sono: sono le foto che tengono lo stesso
 * volto in ogni clip, e duplicare i file non aggiungerebbe niente — è lo stesso
 * volto, non una sua imitazione. Anche la voce viaggia: un personaggio è il suo
 * volto E il suo timbro, e separarli dà lo stesso attore con un'altra voce.
 */
export async function copiaAvatar(avatarId: number, a: string, note: string[]): Promise<number | null> {
  const supabase = getServerSupabase();
  const src = await supabase.from("studio_avatars").select("*").eq("id", avatarId).maybeSingle();
  const av = src.data as Record<string, unknown> | null;
  if (!av) { note.push(`Avatar ${avatarId} inesistente: la scena resta senza volto.`); return null; }

  const nome = String(av.name ?? "").trim();
  const gia = await supabase.from("studio_avatars")
    .select("id, reference_urls").eq("brand", a).eq("name", nome).maybeSingle();
  const esistente = gia.data as { id: number; reference_urls: string[] } | null;
  if (esistente) {
    const foto = esistente.reference_urls?.length ?? 0;
    note.push(`Avatar «${nome}»: già presente${foto ? ` con ${foto} foto` : " ma SENZA foto — il volto cambierà a ogni clip"}, riusato quello.`);
    return esistente.id;
  }

  const ins = await supabase.from("studio_avatars")
    .insert({ ...ripulisci(av), brand: a }).select("id").single();
  if (ins.error) { note.push(`Avatar «${nome}» non copiato: ${ins.error.message}`); return null; }
  const foto = ((av.reference_urls as string[]) ?? []).length;
  note.push(`Avatar «${nome}» copiato con ${foto} foto di riferimento${av.voice_id ? " e la sua voce" : ""}.`);
  return (ins.data as { id: number }).id;
}

/** Il luogo nel brand destinatario: stesso nome, altrimenti una copia. */
async function copiaLuogo(luogoId: number, a: string, note: string[]): Promise<number | null> {
  const supabase = getServerSupabase();
  const src = await supabase.from("studio_luoghi").select("*").eq("id", luogoId).maybeSingle();
  const lu = src.data as Record<string, unknown> | null;
  if (!lu) return null;
  const nome = String(lu.name ?? "").trim();
  const gia = await supabase.from("studio_luoghi").select("id").eq("brand", a).eq("name", nome).maybeSingle();
  if (gia.data) return (gia.data as { id: number }).id;
  const ins = await supabase.from("studio_luoghi").insert({ ...ripulisci(lu), brand: a }).select("id").single();
  if (ins.error) { note.push(`Luogo «${nome}» non copiato: ${ins.error.message}`); return null; }
  note.push(`Luogo «${nome}» copiato.`);
  return (ins.data as { id: number }).id;
}

/** Il modello del catalogo: la riga del brand destinatario con lo stesso `model_id`. */
async function stessoModello(modelId: number | null, a: string): Promise<number | null> {
  if (!modelId) return null;
  const supabase = getServerSupabase();
  const src = await supabase.from("ai_models").select("model_id, kind").eq("id", modelId).maybeSingle();
  const m = src.data as { model_id: string; kind: string } | null;
  if (!m) return null;
  const dest = await supabase.from("ai_models").select("id")
    .eq("brand", a).eq("model_id", m.model_id).eq("kind", m.kind).maybeSingle();
  return (dest.data as { id: number } | null)?.id ?? null;
}

/** La cartella con lo stesso nome nel brand destinatario, altrimenti nessuna. */
async function stessaCartella(folderId: number | null, a: string): Promise<number | null> {
  if (!folderId) return null;
  const supabase = getServerSupabase();
  const src = await supabase.from("studio_folders").select("name").eq("id", folderId).maybeSingle();
  const nome = (src.data as { name: string } | null)?.name;
  if (!nome) return null;
  const dest = await supabase.from("studio_folders").select("id").eq("brand", a).eq("name", nome).maybeSingle();
  return (dest.data as { id: number } | null)?.id ?? null;
}

/**
 * Un'ad intera nel brand destinatario.
 *
 * `conMateriale` è la decisione che conta:
 *
 *   true  → arrivano anche frame e clip, con gli stessi URL. Il destinatario ha
 *           l'ad montabile subito e non spende niente. È il caso «condividi il
 *           lavoro fatto»;
 *   false → arrivano copione, regia e assetto, ma nessuna immagine e nessuna
 *           clip: il destinatario genera sul suo budget. È il caso «passa il
 *           template», e serve quando il volto o il prodotto devono cambiare.
 */
export async function duplicaProgetto(opts: {
  progettoId: number;
  /** brand destinatario */
  a: string;
  nome?: string | null;
  conMateriale: boolean;
}): Promise<Esito> {
  const supabase = getServerSupabase();
  const note: string[] = [];

  const [pRes, sRes, accRes] = await Promise.all([
    supabase.from("studio_projects").select("*").eq("id", opts.progettoId).maybeSingle(),
    supabase.from("studio_scenes").select("*").eq("project_id", opts.progettoId).order("idx"),
    supabase.from("accounts").select("brand, name").eq("brand", opts.a).maybeSingle(),
  ]);
  const prog = pRes.data as Record<string, unknown> | null;
  if (!prog) return { ok: false, note, error: "Progetto inesistente" };
  if (!accRes.data) return { ok: false, note, error: `L'account «${opts.a}» non esiste` };
  const da = String(prog.brand);
  if (da === opts.a) return { ok: false, note, error: "Origine e destinazione sono lo stesso account" };
  const scene = ((sRes.data as Record<string, unknown>[]) ?? []);

  // ── I riferimenti brand-scoped, risolti nel brand destinatario ──────────
  const avatarProgetto = prog.avatar_id
    ? await copiaAvatar(Number(prog.avatar_id), opts.a, note) : null;
  const [imgModel, vidModel, cartella] = await Promise.all([
    stessoModello(prog.image_model_id as number | null, opts.a),
    stessoModello(prog.video_model_id as number | null, opts.a),
    stessaCartella(prog.folder_id as number | null, opts.a),
  ]);
  if (prog.folder_id && !cartella) note.push("La cartella non esiste nell'account di destinazione: il progetto arriva senza cartella.");

  const ins = await supabase.from("studio_projects").insert({
    ...ripulisci(prog),
    brand: opts.a,
    name: (opts.nome ?? "").trim() || String(prog.name),
    avatar_id: avatarProgetto,
    image_model_id: imgModel, video_model_id: vidModel,
    folder_id: cartella,
    status: "draft",
    // La voce unica non si copia: è un file cronometrato su questo copione, e
    // il destinatario la rifarà con la sua voce. Copiarla darebbe un'ad che
    // parla con la voce di un altro cliente.
    vo_url: null, vo_words: null, vo_duration: null,
  }).select("id").single();
  if (ins.error) return { ok: false, note, error: ins.error.message };
  const nid = (ins.data as { id: number }).id;

  // ── Gli avatar e i luoghi delle singole scene ───────────────────────────
  // Un'ad con due personaggi ha `avatar_id` per scena, e lo split-screen ne
  // porta due dentro `layout`: tutti vanno risolti, o la scena del brand B
  // allegherebbe il volto di un cliente del brand A.
  const mappaAvatar = new Map<number, number | null>();
  const mappaLuogo = new Map<number, number | null>();
  const risolviAvatar = async (id: number | null): Promise<number | null> => {
    if (!id) return null;
    if (!mappaAvatar.has(id)) mappaAvatar.set(id, await copiaAvatar(id, opts.a, note));
    return mappaAvatar.get(id) ?? null;
  };
  const risolviLuogo = async (id: number | null): Promise<number | null> => {
    if (!id) return null;
    if (!mappaLuogo.has(id)) mappaLuogo.set(id, await copiaLuogo(id, opts.a, note));
    return mappaLuogo.get(id) ?? null;
  };

  const righe: Record<string, unknown>[] = [];
  for (const s of scene) {
    const lay = s.layout as { sinistra?: { avatar_id?: number | null }; destra?: { avatar_id?: number | null } } | null;
    let layout = lay;
    if (lay && (lay.sinistra?.avatar_id || lay.destra?.avatar_id)) {
      layout = {
        ...lay,
        sinistra: { ...lay.sinistra, avatar_id: await risolviAvatar(lay.sinistra?.avatar_id ?? null) },
        destra: { ...lay.destra, avatar_id: await risolviAvatar(lay.destra?.avatar_id ?? null) },
      };
    }
    righe.push({
      ...ripulisci(s),
      brand: opts.a, project_id: nid,
      avatar_id: await risolviAvatar(s.avatar_id as number | null),
      luogo_id: await risolviLuogo(s.luogo_id as number | null),
      layout,
      // I tempi della voce unica seguono quella voce, che non arriva.
      vo_start: null, vo_end: null, vo_words: null, error: null,
      ...(opts.conMateriale
        ? { status: s.video_url ? "done" : "draft" }
        : {
            start_image_url: null, end_image_url: null, video_url: null,
            audio_url: null, status: "draft",
          }),
    });
  }

  if (righe.length > 0) {
    const insS = await supabase.from("studio_scenes").insert(normalizza(righe));
    if (insS.error) {
      await supabase.from("studio_projects").delete().eq("id", nid).eq("brand", opts.a);
      return { ok: false, note, error: insS.error.message };
    }
  }
  note.push(`${righe.length} ${righe.length === 1 ? "scena" : "scene"} copiate.`);

  // ── La libreria ─────────────────────────────────────────────────────────
  // Le righe si clonano con `meta.copia_da`: il file NON è suo, e chi lo
  // elimina non deve portarsi via il materiale dell'account di origine. La
  // guardia sta già nel cestino della libreria — un file si rimuove solo se
  // nessun'altra riga o scena lo usa.
  if (opts.conMateriale) {
    const nuove = await supabase.from("studio_scenes").select("id, idx").eq("project_id", nid).eq("brand", opts.a);
    const idPerIdx = new Map(((nuove.data as { id: number; idx: number }[]) ?? []).map((x) => [x.idx, x.id]));
    const idxPerVecchio = new Map(scene.map((s) => [Number(s.id), Number(s.idx)]));

    const aRes = await supabase.from("studio_assets").select("*").eq("project_id", opts.progettoId);
    const assets = ((aRes.data as Record<string, unknown>[]) ?? []);
    if (assets.length > 0) {
      const rows = assets.map((x) => {
        const idxVecchio = x.scene_id ? idxPerVecchio.get(Number(x.scene_id)) : undefined;
        return {
          ...ripulisci(x),
          brand: opts.a, project_id: nid,
          scene_id: idxVecchio ? idPerIdx.get(idxVecchio) ?? null : null,
          // L'avatar dell'asset è del brand di origine: si rimappa o si stacca.
          avatar_id: x.avatar_id ? mappaAvatar.get(Number(x.avatar_id)) ?? null : null,
          // Il parent è un id della libreria di origine: nella nuova non esiste.
          parent_id: null, chosen_id: null,
          meta: { ...((x.meta as Record<string, unknown>) ?? {}), copia_da: opts.progettoId },
        };
      });
      // Il brand si impone NELLA riga dell'insert, non dodici righe sopra: è
      // una garanzia (non si può perdere per strada in un map) e la scrittura
      // si legge per quello che è — anche dall'audit dei tenant, che guarda il
      // punto in cui si scrive e non quello in cui si preparava.
      const righeAsset = normalizza(rows);
      const insA = await supabase.from("studio_assets")
        .insert(righeAsset.map((r) => ({ ...r, brand: opts.a })));
      note.push(insA.error
        ? `Libreria non copiata: ${insA.error.message}`
        : `${righeAsset.length} file di libreria condivisi (stessi URL: niente ricosto).`);
    }
  } else {
    note.push("Senza materiale: il destinatario genera frame e clip sul suo budget.");
  }

  return { ok: true, id: nid, note };
}
