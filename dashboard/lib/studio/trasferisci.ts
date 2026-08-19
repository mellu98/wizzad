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
  const nid = (ins.data as { id: number }).id;
  const foto = ((av.reference_urls as string[]) ?? []).length;

  // La DIRECTORY dell'avatar viaggia con lui: le scene e le clip generate col
  // suo volto fuori dai progetti (`studio_assets` con `avatar_id` e senza
  // `project_id`). Prima non si copiava e l'avatar arrivava con «0 in
  // libreria»: le foto c'erano, il lavoro fatto con lui no — e per il
  // destinatario quel lavoro è il motivo per cui l'avatar gli serve.
  //
  // Solo il fuori-progetto, di proposito: gli asset dentro un progetto
  // appartengono al SUO trasferimento — copiarli qui li duplicherebbe quando
  // si copia l'ad, e li farebbe comparire da soli quando si copia solo
  // l'avatar. Stessa regola di sempre sui file: le righe sono del
  // destinatario, gli URL sono gli stessi — un frame già generato è già stato
  // pagato. `parent_id` e `chosen_id` si azzerano: sono id della libreria di
  // origine.
  const dirRes = await supabase.from("studio_assets")
    .select("*").eq("avatar_id", avatarId).is("project_id", null);
  const dir = ((dirRes.data as Record<string, unknown>[]) ?? []);
  if (dir.length > 0) {
    const rows = dir.map((x) => ({
      ...ripulisci(x),
      brand: a, avatar_id: nid, project_id: null, scene_id: null,
      parent_id: null, chosen_id: null,
      meta: { ...((x.meta as Record<string, unknown>) ?? {}), copia_da_avatar: avatarId },
    }));
    const insA = await supabase.from("studio_assets").insert(normalizza(rows));
    if (insA.error) note.push(`Avatar «${nome}»: la sua libreria non è stata copiata (${insA.error.message}).`);
    else note.push(`Avatar «${nome}»: copiate anche ${dir.length} generazioni della sua libreria (stessi file: niente ricosto).`);
  }

  note.push(`Avatar «${nome}» copiato con ${foto} foto di riferimento${av.voice_id ? " e la sua voce" : ""}.`);
  return nid;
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

/**
 * Spostare un'ad: la stessa riga cambia padrone.
 *
 * La differenza con la copia non è tecnica, è di proprietà: dopo uno
 * spostamento nell'account di origine quell'ad **non c'è più**. Serve quando è
 * nata nel tenant sbagliato — non per condividerla.
 *
 * I riferimenti brand-scoped si rimappano come nella copia: un progetto
 * spostato che continuasse a puntare agli avatar del vecchio brand allegherebbe
 * il volto di un altro cliente, ed è la stessa fuga di sempre vista al
 * contrario.
 *
 * Lo STORICO non si sposta. `studio_jobs` e `ai_spend` dicono «questo brand ha
 * pagato queste generazioni», e resta vero anche dopo: portarli via riscriverebbe
 * il conto di due clienti insieme.
 */
export async function spostaProgetto(opts: { progettoId: number; a: string }): Promise<Esito> {
  const supabase = getServerSupabase();
  const note: string[] = [];

  const [pRes, sRes, accRes] = await Promise.all([
    supabase.from("studio_projects").select("*").eq("id", opts.progettoId).maybeSingle(),
    supabase.from("studio_scenes").select("id, avatar_id, luogo_id, layout").eq("project_id", opts.progettoId),
    supabase.from("accounts").select("brand").eq("brand", opts.a).maybeSingle(),
  ]);
  const prog = pRes.data as Record<string, unknown> | null;
  if (!prog) return { ok: false, note, error: "Progetto inesistente" };
  if (!accRes.data) return { ok: false, note, error: `L'account «${opts.a}» non esiste` };
  const da = String(prog.brand);
  if (da === opts.a) return { ok: false, note, error: "Origine e destinazione sono lo stesso account" };

  // I riferimenti, risolti PRIMA di muovere: se qualcosa non si risolve è
  // meglio saperlo con il progetto ancora al suo posto.
  const avatarProgetto = prog.avatar_id ? await copiaAvatar(Number(prog.avatar_id), opts.a, note) : null;
  const [imgModel, vidModel, cartella] = await Promise.all([
    stessoModello(prog.image_model_id as number | null, opts.a),
    stessoModello(prog.video_model_id as number | null, opts.a),
    stessaCartella(prog.folder_id as number | null, opts.a),
  ]);

  const mappa = new Map<number, number | null>();
  const risolvi = async (id: number | null): Promise<number | null> => {
    if (!id) return null;
    if (!mappa.has(id)) mappa.set(id, await copiaAvatar(id, opts.a, note));
    return mappa.get(id) ?? null;
  };

  const scene = ((sRes.data as { id: number; avatar_id: number | null; luogo_id: number | null; layout: Record<string, unknown> | null }[]) ?? []);
  for (const s of scene) {
    const lay = s.layout as { sinistra?: { avatar_id?: number | null }; destra?: { avatar_id?: number | null } } | null;
    const patch: Record<string, unknown> = { brand: opts.a };
    patch.avatar_id = await risolvi(s.avatar_id);
    if (s.luogo_id) patch.luogo_id = await copiaLuogo(s.luogo_id, opts.a, note);
    if (lay && (lay.sinistra?.avatar_id || lay.destra?.avatar_id)) {
      patch.layout = {
        ...lay,
        sinistra: { ...lay.sinistra, avatar_id: await risolvi(lay.sinistra?.avatar_id ?? null) },
        destra: { ...lay.destra, avatar_id: await risolvi(lay.destra?.avatar_id ?? null) },
      };
    }
    const up = await supabase.from("studio_scenes").update(patch).eq("id", s.id).eq("brand", da);
    if (up.error) return { ok: false, note, error: `Scena ${s.id} non spostata: ${up.error.message}` };
  }

  const upA = await supabase.from("studio_assets")
    .update({ brand: opts.a }).eq("project_id", opts.progettoId).eq("brand", da);
  if (upA.error) note.push(`Libreria non spostata: ${upA.error.message}`);

  const upP = await supabase.from("studio_projects").update({
    brand: opts.a, avatar_id: avatarProgetto,
    image_model_id: imgModel, video_model_id: vidModel, folder_id: cartella,
    // La voce unica era la voce del vecchio brand: resta il file, ma va rifatta
    // se il destinatario ha una voce sua.
    updated_at: new Date().toISOString(),
  }).eq("id", opts.progettoId).eq("brand", da);
  if (upP.error) return { ok: false, note, error: upP.error.message };

  note.push(`${scene.length} ${scene.length === 1 ? "scena" : "scene"} spostate: nell'account di origine questa ad non c'è più.`);
  note.push("Lo storico della spesa resta a chi ha pagato: è un fatto, non una proprietà.");
  return { ok: true, id: opts.progettoId, note };
}

/**
 * Spostare un avatar.
 *
 * Qui la guardia non è un dettaglio: se un'ad che RESTA nell'account di origine
 * usa questo avatar, spostarlo la lascerebbe a puntare al volto di un altro
 * tenant — la stessa fuga che la rimappatura serve a evitare, causata proprio
 * dall'operazione che dovrebbe metterla in ordine.
 *
 * Quando succede lo spostamento si rifiuta e dice chi lo usa. La copia resta
 * disponibile, e in quel caso è la risposta giusta.
 */
export async function spostaAvatar(opts: { avatarId: number; a: string }): Promise<Esito> {
  const supabase = getServerSupabase();
  const note: string[] = [];
  const src = await supabase.from("studio_avatars").select("*").eq("id", opts.avatarId).maybeSingle();
  const av = src.data as Record<string, unknown> | null;
  if (!av) return { ok: false, note, error: "Avatar inesistente" };
  const da = String(av.brand);
  if (da === opts.a) return { ok: false, note, error: "Origine e destinazione sono lo stesso account" };
  const acc = await supabase.from("accounts").select("brand").eq("brand", opts.a).maybeSingle();
  if (!acc.data) return { ok: false, note, error: `L'account «${opts.a}» non esiste` };

  // Chi lo usa nel brand di origine: progetti, scene, e i due lati di uno split.
  const [pUso, sUso, lUso] = await Promise.all([
    supabase.from("studio_projects").select("id, name").eq("brand", da).eq("avatar_id", opts.avatarId),
    supabase.from("studio_scenes").select("id").eq("brand", da).eq("avatar_id", opts.avatarId),
    supabase.from("studio_scenes").select("id, layout").eq("brand", da).not("layout", "is", null),
  ]);
  const progetti = ((pUso.data as { id: number; name: string }[]) ?? []);
  const scene = ((sUso.data as { id: number }[]) ?? []).length;
  const negliSplit = ((lUso.data as { id: number; layout: { sinistra?: { avatar_id?: number }; destra?: { avatar_id?: number } } }[]) ?? [])
    .filter((s) => s.layout?.sinistra?.avatar_id === opts.avatarId || s.layout?.destra?.avatar_id === opts.avatarId).length;

  if (progetti.length > 0 || scene > 0 || negliSplit > 0) {
    const dove = [
      progetti.length ? `${progetti.length} ad (${progetti.slice(0, 3).map((p) => `«${p.name}»`).join(", ")})` : "",
      scene ? `${scene} scene` : "",
      negliSplit ? `${negliSplit} scene composte` : "",
    ].filter(Boolean).join(", ");
    return {
      ok: false, note,
      error: `Non lo sposto: nell'account di origine è usato da ${dove}, e restando indietro punterebbero al volto di un altro cliente. Usa «copia» — l'avatar arriva a destinazione con le sue foto e qui continua a funzionare.`,
    };
  }

  const up = await supabase.from("studio_avatars")
    .update({ brand: opts.a, updated_at: new Date().toISOString() })
    .eq("id", opts.avatarId).eq("brand", da);
  if (up.error) return { ok: false, note, error: up.error.message };
  // La libreria dell'avatar lo segue: sono le sue scene e le sue clip.
  const upA = await supabase.from("studio_assets")
    .update({ brand: opts.a }).eq("avatar_id", opts.avatarId).eq("brand", da);
  if (upA.error) note.push(`Libreria dell'avatar non spostata: ${upA.error.message}`);
  note.push(`Avatar «${String(av.name)}» spostato: nell'account di origine non c'è più. Nessuna ad lo usava.`);
  return { ok: true, id: opts.avatarId, note };
}

export type EsitoBibbia = Esito & { sovrascritte: number; scritte: number };

/**
 * La Bibbia da un tenant all'altro, sezione per sezione.
 *
 * Due cose la rendono diversa da una copia qualsiasi:
 *
 * 1. **il contenuto sostituito si conserva.** Sovrascrivere il posizionamento
 *    di un cliente senza poter tornare indietro non è un'operazione che si
 *    offre: ogni sezione non vuota finisce in `bibbia_versions` prima di essere
 *    rimpiazzata;
 * 2. **le sezioni vuote non viaggiano.** Copiare il vuoto sopra il pieno è il
 *    modo più rapido di cancellare una Bibbia credendo di riempirla.
 *
 * Con `modo: "sposta"` la sezione di origine viene svuotata dopo la copia — e
 * anche il suo contenuto finisce nello storico, perché anche quella è una
 * sostituzione.
 */
export async function trasferisciBibbia(opts: {
  da: string; a: string; modo: "copia" | "sposta";
  /** i path da portare; vuoto = tutte le sezioni compilate */
  paths?: string[];
  attore?: string | null;
}): Promise<EsitoBibbia> {
  const supabase = getServerSupabase();
  const note: string[] = [];
  if (opts.da === opts.a) return { ok: false, note, error: "Origine e destinazione sono lo stesso account", sovrascritte: 0, scritte: 0 };
  const acc = await supabase.from("accounts").select("brand").eq("brand", opts.a).maybeSingle();
  if (!acc.data) return { ok: false, note, error: `L'account «${opts.a}» non esiste`, sovrascritte: 0, scritte: 0 };

  let q = supabase.from("bibbia_sections")
    .select("path, section_group, title, hint, locked, content, folder_id")
    .eq("brand", opts.da).is("folder_id", null);
  if (opts.paths?.length) q = q.in("path", opts.paths);
  const src = await q;
  type Sez = { path: string; section_group: string; title: string; hint: string | null; locked: boolean; content: string; folder_id: number | null };
  const sezioni = ((src.data as Sez[]) ?? []).filter((s) => (s.content ?? "").trim());
  if (sezioni.length === 0) {
    return { ok: false, note, error: "Nessuna sezione compilata da portare: una Bibbia vuota copiata sopra una piena la cancella.", sovrascritte: 0, scritte: 0 };
  }

  const dest = await supabase.from("bibbia_sections")
    .select("id, path, content, title").eq("brand", opts.a).is("folder_id", null);
  const gia = new Map(((dest.data as { id: number; path: string; content: string; title: string }[]) ?? []).map((s) => [s.path, s]));

  let scritte = 0, sovrascritte = 0;
  for (const s of sezioni) {
    const esistente = gia.get(s.path);
    // Il backup prima della sostituzione, e solo se c'era davvero qualcosa.
    if (esistente && (esistente.content ?? "").trim()) {
      await supabase.from("bibbia_versions").insert({
        brand: opts.a, path: s.path, folder_id: null, title: esistente.title,
        content: esistente.content, motivo: `bibbia ricevuta da ${opts.da}`, attore: opts.attore ?? null,
      });
      sovrascritte++;
    }
    // Update se la sezione c'è, insert se manca — e NON upsert: l'indice unico
    // di `bibbia_sections` è su `(brand, path, coalesce(folder_id, 0))`, cioè
    // un'espressione, e `onConflict` non sa agganciarla. Un upsert qui
    // fallirebbe con «no unique or exclusion constraint matching».
    const up = esistente
      ? await supabase.from("bibbia_sections").update({
          title: s.title, hint: s.hint, locked: s.locked, content: s.content,
          updated_at: new Date().toISOString(),
        }).eq("id", esistente.id).eq("brand", opts.a)
      : await supabase.from("bibbia_sections").insert({
          brand: opts.a, path: s.path, section_group: s.section_group,
          title: s.title, hint: s.hint, locked: s.locked, content: s.content,
          folder_id: null,
        });
    if (up.error) { note.push(`«${s.path}» non scritta: ${up.error.message}`); continue; }
    scritte++;

    if (opts.modo === "sposta") {
      // Anche svuotare è una sostituzione: il contenuto di origine va nello
      // storico, o uno spostamento sarebbe una cancellazione.
      await supabase.from("bibbia_versions").insert({
        brand: opts.da, path: s.path, folder_id: null, title: s.title,
        content: s.content, motivo: `bibbia spostata su ${opts.a}`, attore: opts.attore ?? null,
      });
      await supabase.from("bibbia_sections").update({ content: "", updated_at: new Date().toISOString() })
        .eq("brand", opts.da).eq("path", s.path).is("folder_id", null);
    }
  }

  note.push(`${scritte} ${scritte === 1 ? "sezione scritta" : "sezioni scritte"} su «${opts.a}».`);
  if (sovrascritte > 0) note.push(`${sovrascritte} contenuti sostituiti: la versione precedente è conservata e si recupera.`);
  if (opts.modo === "sposta") note.push(`Le sezioni di «${opts.da}» sono state svuotate: il contenuto resta nello storico.`);
  return { ok: scritte > 0, note, sovrascritte, scritte };
}
