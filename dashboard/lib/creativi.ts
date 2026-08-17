import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { statoAd, contaScene } from "@/lib/studio/stato-ad";

// Tutto il creativo di tutti i tenant, in una schermata sola.
//
// È la sola lettura del sistema che attraversa il confine fra tenant di
// proposito, e per questo vive solo nel superadmin: da qui si vede cosa ha
// prodotto ogni cliente e si decide di portarlo altrove. Le stesse righe, lette
// da un cliente, sarebbero i dati di un altro.
//
// Il numero che accompagna ogni riga non è decorativo: dice se portarla altrove
// costa zero (il materiale c'è ed è già stato pagato) o va rigenerato. È
// l'informazione che rende la decisione una decisione.

export type AvatarRiga = {
  id: number; brand: string; name: string;
  foto: number; conVoce: boolean;
  /** la prima foto di riferimento: è il volto, e si riconosce guardandolo */
  anteprima: string | null;
  /** in quante ads del suo brand compare: se è usato, spostarlo le romperebbe */
  usato: number;
  /** quanti file di libreria porta con sé */
  libreria: number;
  creato: string;
};

export type AdRiga = {
  id: number; brand: string; name: string; style: string | null;
  angolo: string | null;
  /** a che punto è, CALCOLATO dalle scene: `studio_projects.status` non si muove */
  stato: string;
  /** da 0 a 100, per leggere una lista con gli occhi invece che parola per parola */
  avanzamento: number;
  /** il frame della PRIMA scena: un titolo dice come si chiama, un fotogramma dice cos'è */
  copertina: string | null;
  /** e la sua forma vera, perché una 9:16 si riconosce anche dalla sagoma */
  formato: string;
  scene: number; frame: number; clip: number; copy: number;
  /** i file della sua libreria */
  libreria: number;
  creato: string;
};

export type BibbiaRiga = {
  brand: string;
  sezioni: number;
  compilate: number;
  /** quanti caratteri di conoscenza: dice se c'è una Bibbia vera o solo lo scheletro */
  caratteri: number;
  aggiornata: string | null;
};

export type Creativi = {
  conti: { brand: string; name: string }[];
  avatars: AvatarRiga[];
  ads: AdRiga[];
  bibbie: BibbiaRiga[];
  errore?: string;
};

export async function leggiCreativi(): Promise<Creativi> {
  const vuoto: Creativi = { conti: [], avatars: [], ads: [], bibbie: [] };
  try {
    const supabase = getServerSupabase();
    const [accRes, avRes, adRes, scRes, asRes, bibRes] = await Promise.all([
      supabase.from("accounts").select("brand, name").order("name"),
      supabase.from("studio_avatars").select("id, brand, name, reference_urls, voice_id, created_at").order("brand").order("id"),
      supabase.from("studio_projects").select("id, brand, name, style, angle, status, aspect_ratio, created_at").order("id", { ascending: false }),
      // `idx` serve a prendere la copertina giusta: la prima scena, non una qualsiasi.
      supabase.from("studio_scenes").select("project_id, idx, avatar_id, layout, speech, prompt, start_image_url, video_url, status").order("idx"),
      supabase.from("studio_assets").select("project_id, avatar_id"),
      supabase.from("bibbia_sections").select("brand, content, updated_at").is("folder_id", null),
    ]);

    type Scena = {
      project_id: number; idx: number; avatar_id: number | null;
      layout: { sinistra?: { avatar_id?: number }; destra?: { avatar_id?: number } } | null;
      speech: string | null; prompt: string | null; status: string | null;
      start_image_url: string | null; video_url: string | null;
    };
    const scene = ((scRes.data as Scena[]) ?? []);
    const assets = ((asRes.data as { project_id: number | null; avatar_id: number | null }[]) ?? []);

    // Quanto è usato ogni avatar: nelle scene e nei due lati di uno split. Il
    // conteggio serve alla guardia dello spostamento — un avatar usato non si
    // sposta senza lasciare un'ad che punta al volto di un altro cliente.
    const usoAvatar = new Map<number, number>();
    const conta = (id: number | null | undefined) => {
      if (!id) return;
      usoAvatar.set(id, (usoAvatar.get(id) ?? 0) + 1);
    };
    for (const s of scene) {
      conta(s.avatar_id);
      conta(s.layout?.sinistra?.avatar_id);
      conta(s.layout?.destra?.avatar_id);
    }

    const libreriaAvatar = new Map<number, number>();
    const libreriaAd = new Map<number, number>();
    for (const a of assets) {
      if (a.avatar_id) libreriaAvatar.set(a.avatar_id, (libreriaAvatar.get(a.avatar_id) ?? 0) + 1);
      if (a.project_id) libreriaAd.set(a.project_id, (libreriaAd.get(a.project_id) ?? 0) + 1);
    }

    const avatars: AvatarRiga[] = ((avRes.data as { id: number; brand: string; name: string; reference_urls: string[] | null; voice_id: string | null; created_at: string }[]) ?? [])
      .map((a) => ({
        id: a.id, brand: a.brand, name: a.name,
        foto: a.reference_urls?.length ?? 0,
        anteprima: a.reference_urls?.[0] ?? null,
        conVoce: !!a.voice_id,
        usato: usoAvatar.get(a.id) ?? 0,
        libreria: libreriaAvatar.get(a.id) ?? 0,
        creato: a.created_at,
      }));

    const ads: AdRiga[] = ((adRes.data as { id: number; brand: string; name: string; style: string | null; angle: string | null; status: string; aspect_ratio: string | null; created_at: string }[]) ?? [])
      .map((p) => {
        const sue = scene.filter((s) => s.project_id === p.id);
        return {
          id: p.id, brand: p.brand, name: p.name, style: p.style,
          angolo: p.angle,
          // Non `p.status`: quella colonna dice «producing» per un'ad completa e
          // per una abbandonata alla prima scena. Qui si guarda cosa esiste.
          stato: statoAd(contaScene(sue)).label,
          avanzamento: statoAd(contaScene(sue)).avanzamento,
          // Le scene arrivano ordinate per idx: la prima col frame è la copertina.
          copertina: sue.find((s) => s.start_image_url)?.start_image_url ?? null,
          formato: p.aspect_ratio ?? "9:16",
          scene: sue.length,
          copy: sue.filter((s) => (s.speech ?? "").trim()).length,
          frame: sue.filter((s) => s.start_image_url).length,
          clip: sue.filter((s) => s.video_url).length,
          libreria: libreriaAd.get(p.id) ?? 0,
          creato: p.created_at,
        };
      });

    const perBrand = new Map<string, { sezioni: number; compilate: number; caratteri: number; aggiornata: string | null }>();
    for (const s of ((bibRes.data as { brand: string; content: string | null; updated_at: string }[]) ?? [])) {
      const r = perBrand.get(s.brand) ?? { sezioni: 0, compilate: 0, caratteri: 0, aggiornata: null };
      r.sezioni += 1;
      const testo = (s.content ?? "").trim();
      if (testo) { r.compilate += 1; r.caratteri += testo.length; }
      if (testo && (!r.aggiornata || s.updated_at > r.aggiornata)) r.aggiornata = s.updated_at;
      perBrand.set(s.brand, r);
    }
    const bibbie: BibbiaRiga[] = [...perBrand.entries()].map(([brand, r]) => ({ brand, ...r }))
      .sort((a, b) => b.compilate - a.compilate);

    return {
      conti: ((accRes.data as { brand: string; name: string }[]) ?? []),
      avatars, ads, bibbie,
    };
  } catch (e) {
    return { ...vuoto, errore: (e as Error).message };
  }
}
