import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import ClipHome from "@/components/ClipHome";

export const dynamic = "force-dynamic";
export const metadata = { title: "Clipping — Jarvis" };

export default async function ClippingPage() {
  const supabase = getServerSupabase();
  const [progetti, eleven, claude] = await Promise.all([
    supabase.from("clip_projects")
      .select("id, name, source_kind, durata_s, status, created_at")
      .eq("brand", (await brandAttivo()))
      .order("id", { ascending: false }).limit(60),
    resolveCreds("elevenlabs"),
    resolveCreds("claude"),
  ]);

  // Cosa serve DAVVERO per lavorare qui, verificato sui fatti del brand
  // attivo: le credenziali sono per tenant, e una pagina che non dice cosa
  // manca lascia credere che sia rotta.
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

  return <ClipHome progetti={(progetti.data ?? []) as never[]} checklist={checklist} />;
}
