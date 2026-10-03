import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import ClipHome from "@/components/ClipHome";
import { avvisiClipping } from "@/lib/clipping/avvisi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Clipping — wizzadd.ai" };

const GIORNI = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];
const INIZIALI = ["D", "L", "M", "M", "G", "V", "S"];

export default async function ClippingPage() {
  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();
  const [prRes, moRes, eleven, claude, avvisi] = await Promise.all([
    supabase.from("clip_projects").select("id, name, durata_s, status, parole")
      .eq("brand", BRAND).order("id", { ascending: false }).limit(30),
    supabase.from("clip_moments").select("project_id, stato, editor, updated_at").eq("brand", BRAND),
    resolveCreds("elevenlabs"),
    resolveCreds("claude"),
    avvisiClipping(),
  ]);

  const momenti = (moRes.data ?? []) as { project_id: number; stato: string; editor: unknown; updated_at: string }[];
  const sorgenti = (prRes.data ?? []) as { id: number; name: string; durata_s: number | null; status: string; parole: unknown[] }[];
  const progetti = sorgenti.map((p) => ({
    id: p.id, name: p.name, durata_s: p.durata_s, status: p.status,
    clip: momenti.filter((m) => m.project_id === p.id).length,
    approvate: momenti.filter((m) => m.project_id === p.id && m.stato === "approvato").length,
  }));

  // ── I passi, letti dai fatti ────────────────────────────────────────────
  // Non è una gamification: è la distanza vera fra dove sei e una clip
  // pubblicabile. Quando dice «fatto», è successo davvero.
  const trascritte = sorgenti.filter((p) => (p.parole ?? []).length > 0);
  const approvate = momenti.filter((m) => m.stato === "approvato");
  const montate = momenti.filter((m) => Object.keys((m.editor ?? {}) as object).length > 0);
  const passi = [
    { id: "sorgente", label: "Porta dentro un video", nota: "Intervista, podcast, live: la materia prima", fatto: sorgenti.length > 0, href: "/clipping/sorgenti" },
    { id: "trascrivi", label: "Trascrivilo", nota: "Parola per parola: è ciò che rende esatti tagli e sottotitoli", fatto: trascritte.length > 0, href: "/clipping/sorgenti" },
    { id: "momenti", label: "Trova i momenti", nota: "Il modello propone i pezzi che reggono da soli", fatto: momenti.length > 0, href: "/clipping/sorgenti" },
    { id: "approva", label: "Approva quelli buoni", nota: "La decisione resta tua: il punteggio ordina, non sceglie", fatto: approvate.length > 0, href: "/clipping/libreria" },
    { id: "monta", label: "Montane una", nota: "Stile dei sottotitoli, titolo, marchio", fatto: montate.length > 0, href: "/clipping/libreria" },
  ];

  // La settimana vera: quante clip hai approvato ogni giorno, da lunedì.
  const oggi = new Date();
  const lunedi = new Date(oggi);
  lunedi.setHours(0, 0, 0, 0);
  lunedi.setDate(lunedi.getDate() - ((lunedi.getDay() + 6) % 7));
  const settimana = Array.from({ length: 7 }, (_, i) => {
    const g = new Date(lunedi);
    g.setDate(lunedi.getDate() + i);
    const dopo = new Date(g); dopo.setDate(g.getDate() + 1);
    return {
      giorno: GIORNI[g.getDay()],
      iniziale: INIZIALI[g.getDay()],
      clip: approvate.filter((m) => {
        const q = new Date(m.updated_at);
        return q >= g && q < dopo;
      }).length,
      oggi: g.toDateString() === oggi.toDateString(),
    };
  });

  const minutiTrascritti = Math.round(
    trascritte.reduce((n, p) => n + (Number(p.durata_s) || 0), 0) / 60,
  );

  const checklist = [
    {
      label: "ElevenLabs collegato", ok: !!eleven.secrets.api_key, href: "/integrazioni/elevenlabs",
      nota: "Senza, la sorgente non si può trascrivere — e senza trascrizione non si taglia niente",
    },
    {
      label: "Claude collegato", ok: !!claude.secrets.api_key, href: "/integrazioni/claude",
      nota: "Senza, restano i tagli a mano: la ricerca automatica dei momenti non parte",
    },
  ];

  return (
    <ClipHome
      progetti={progetti} checklist={checklist} clipTotali={momenti.length}
      passi={passi} settimana={settimana} minutiTrascritti={minutiTrascritti}
      avvisi={avvisi}
    />
  );
}
