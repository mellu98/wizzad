import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import ClipHome from "@/components/ClipHome";

export const dynamic = "force-dynamic";
export const metadata = { title: "Clipping — Jarvis" };

export default async function ClippingPage() {
  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();
  const [prRes, moRes, eleven, claude] = await Promise.all([
    supabase.from("clip_projects").select("id, name, durata_s, status")
      .eq("brand", BRAND).order("id", { ascending: false }).limit(30),
    supabase.from("clip_moments").select("project_id, stato").eq("brand", BRAND),
    resolveCreds("elevenlabs"),
    resolveCreds("claude"),
  ]);

  // Quante clip ha ogni sorgente e quante ne hai approvate: è il dato che
  // dice cosa è finito e cosa no, e non merita una view — si conta qui.
  const momenti = (moRes.data ?? []) as { project_id: number; stato: string }[];
  const progetti = ((prRes.data ?? []) as { id: number; name: string; durata_s: number | null; status: string }[])
    .map((p) => ({
      ...p,
      clip: momenti.filter((m) => m.project_id === p.id).length,
      approvate: momenti.filter((m) => m.project_id === p.id && m.stato === "approvato").length,
    }));

  const checklist = [
    {
      label: "ElevenLabs collegato",
      ok: !!eleven.secrets.api_key,
      href: "/integrazioni/elevenlabs",
      nota: eleven.secrets.api_key
        ? "Trascrive la sorgente parola per parola: è ciò che rende esatti tagli e sottotitoli"
        : "Senza, la sorgente non si può trascrivere — e senza trascrizione non si taglia niente",
    },
    {
      label: "Claude collegato",
      ok: !!claude.secrets.api_key,
      href: "/integrazioni/claude",
      nota: claude.secrets.api_key
        ? "Legge il parlato cronometrato e propone i momenti"
        : "Senza, restano i tagli a mano: la ricerca automatica dei momenti non parte",
    },
  ];

  return <ClipHome progetti={progetti} checklist={checklist} clipTotali={momenti.length} />;
}
