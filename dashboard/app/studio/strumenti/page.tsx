import BloccoAccesso from "@/components/BloccoAccesso";
import StrumentiIndice from "@/components/StrumentiIndice";
import { brandAttivo } from "@/lib/brand";
import { leggiConto } from "@/lib/account";
import { getServerSupabase } from "@/lib/supabase";
import { statoCollegamenti } from "@/lib/studio/prontezza";

export const dynamic = "force-dynamic";
export const metadata = { title: "Strumenti — Studio" };

export default async function StrumentiPage() {
  const BRAND = await brandAttivo();
  const conto = await leggiConto(BRAND).catch(() => null);
  const moduli = conto && !conto.errore ? (conto.moduli ?? []) : [];
  if (!moduli.includes("studio")) {
    return <BloccoAccesso titolo="Gli strumenti fanno parte dello Studio" spiegazione="Il tuo piano non include il modulo Studio. Con un piano che lo include, trascrivi ads, generi voci e ridoppi clip senza aprire un progetto." />;
  }
  const [stato, prog] = await Promise.all([
    statoCollegamenti(BRAND),
    getServerSupabase().from("studio_projects").select("id, name").eq("brand", BRAND).neq("status", "draft").order("updated_at", { ascending: false }).limit(8),
  ]);
  return (
    <div className="pagina">
      <StrumentiIndice stato={stato} progetti={(prog.data as { id: number; name: string }[] | null) ?? []} />
    </div>
  );
}
