import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

/**
 * Il percorso di onboarding: sette tappe, una alla volta, stile Duolingo.
 *
 * La regola che tiene tutto: una tappa è «fatta» quando i DATI lo dicono —
 * la chiave c'è, la Bibbia ha sezioni piene, la scena ha il frame — mai
 * perché qualcuno ha spuntato una casella. Un onboarding a flag mente alla
 * seconda settimana; uno letto dai dati è vero anche per l'account che ha
 * fatto tutto da solo senza guardarlo, e sparisce da solo quando non serve
 * più.
 *
 * Il sentiero è lineare come un corso di lingua: si vede tutta la strada,
 * ma la tappa azionabile è UNA — la prima non fatta. Le successive si
 * vedono e non si premono: sapere dove si sta andando è metà della
 * motivazione, decidere cosa fare adesso è l'altra metà.
 */

export type Tappa = {
  id: string;
  emoji: string;
  titolo: string;
  /** cosa si ottiene facendola: la ricompensa, non la meccanica */
  premio: string;
  /** come si fa, in una riga */
  come: string;
  href: string;
  cta: string;
  fatto: boolean;
};

export type Percorso = {
  tappe: Tappa[];
  fatte: number;
  totale: number;
  /** la prima non fatta: l'unica azionabile */
  corrente: Tappa | null;
  completo: boolean;
};

export async function percorsoOnboarding(): Promise<Percorso> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  const [kie, bibbia, avatars, sceneConParole, frame, clip, montaggi, render] = await Promise.all([
    supabase.from("integration_settings").select("brand", { count: "exact", head: true })
      .eq("brand", BRAND).eq("connector", "kie"),
    supabase.from("bibbia_sections").select("id", { count: "exact", head: true })
      .eq("brand", BRAND).not("content", "is", null).neq("content", ""),
    supabase.from("studio_avatars").select("id", { count: "exact", head: true }).eq("brand", BRAND),
    supabase.from("studio_scenes").select("id", { count: "exact", head: true })
      .eq("brand", BRAND).not("speech", "is", null).neq("speech", ""),
    supabase.from("studio_scenes").select("id", { count: "exact", head: true })
      .eq("brand", BRAND).not("start_image_url", "is", null),
    supabase.from("studio_scenes").select("id", { count: "exact", head: true })
      .eq("brand", BRAND).not("video_url", "is", null),
    supabase.from("studio_projects").select("id", { count: "exact", head: true })
      .eq("brand", BRAND).not("montaggio", "is", null),
    supabase.from("studio_render_jobs").select("id", { count: "exact", head: true })
      .eq("brand", BRAND).eq("stato", "fatto"),
  ]);

  const n = (r: { count: number | null }) => r.count ?? 0;
  const haAvatar = n(avatars) > 0;
  const haAd = n(sceneConParole) > 0;

  const tappe: Tappa[] = [
    {
      id: "motore", emoji: "🔌", titolo: "Collega il motore",
      premio: "Da qui escono immagini e clip: senza, lo Studio è una lavagna.",
      come: "La tua chiave KIE in Integrazioni — o i crediti wizzadd.ai, se il tuo piano li porta.",
      href: "/integrazioni", cta: "Collega KIE",
      fatto: n(kie) > 0,
    },
    {
      id: "bibbia", emoji: "📖", titolo: "Racconta il tuo brand",
      premio: "Il copy delle ad esce con le parole dei TUOI clienti, non frasi da azienda.",
      come: "Incolla l'indirizzo della tua landing nella Bibbia: si compila da sola, tu correggi.",
      href: "/bibbia", cta: "Compila la Bibbia",
      fatto: n(bibbia) >= 3,
    },
    {
      id: "volto", emoji: "🎁", titolo: "La tua prima clip (regalo)",
      premio: "Da una tua foto a te che parli in uno studio podcast: la vedi in due minuti, la paghiamo noi.",
      come: "Carica un ritratto, conferma i diritti, premi. Diventa anche il tuo avatar per le ad vere.",
      href: "/studio/benvenuto", cta: "Fatti la clip di benvenuto",
      // Fatta anche quando si è andati avanti senza: gli stili senza attori
      // non ne hanno bisogno, e un sentiero che blocca su una tappa
      // facoltativa non è una guida, è un pedaggio.
      fatto: haAvatar || haAd,
    },
    {
      id: "prima_ad", emoji: "✍️", titolo: "Scrivi la prima ad",
      premio: "Struttura da 31 campagne vere e copy dalla tua Bibbia, in un minuto.",
      come: "Scegli una ricetta, metti solo ciò che serve (un volto, il copy o lo scrive lei), guarda la prima scena.",
      href: "/studio/nuovo", cta: "Nuova ad",
      fatto: haAd,
    },
    {
      id: "frame", emoji: "🖼️", titolo: "Genera i frame",
      premio: "Vedi l'ad prima di pagarla: un frame costa centesimi, una clip mezzo euro.",
      come: "«Genera tutto» e scegli di fermarti dopo i frame: li rivedi, poi via alle clip.",
      href: "/studio", cta: "Genera i frame",
      fatto: n(frame) > 0,
    },
    {
      id: "clip", emoji: "🎬", titolo: "La prima clip",
      premio: "Il frame prende vita: la coda lavora da sola, anche a scheda chiusa.",
      come: "Ripremi «Genera tutto»: le clip partono dai frame approvati.",
      href: "/studio", cta: "Genera le clip",
      fatto: n(clip) > 0,
    },
    {
      id: "montaggio", emoji: "🏁", titolo: "Monta e consegna",
      premio: "L'ad intera, pronta da pubblicare.",
      come: "Tab Finale: l'editor decide ordine e tagli, poi il pacchetto — o l'MP4 automatico, se il piano lo include.",
      href: "/studio", cta: "Vai al montaggio",
      fatto: n(montaggi) > 0 || n(render) > 0,
    },
  ];

  const fatte = tappe.filter((t) => t.fatto).length;
  const corrente = tappe.find((t) => !t.fatto) ?? null;
  return { tappe, fatte, totale: tappe.length, corrente, completo: fatte === tappe.length };
}
