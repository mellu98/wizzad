import Sidebar from "@/components/Sidebar";
import AssistenzaChat from "@/components/AssistenzaChat";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import Testata from "@/components/Testata";

export const dynamic = "force-dynamic";

// L'assistenza dentro l'app: la chat che risponde con la conoscenza del
// prodotto e passa a un umano quando serve. La storia è caricata sul server:
// si apre la pagina e la conversazione è già lì.
export default async function AssistenzaPage() {
  const io = await utenteCorrente();
  const BRAND = await brandAttivo();
  const { data } = await getServerSupabase().from("assistenza_messaggi")
    .select("id, role, content, meta")
    .eq("brand", BRAND).eq("utente", io?.email ?? "anonimo")
    .order("created_at", { ascending: false }).limit(60);
  // I bottoni di una risposta tornano con lei: una conversazione riaperta che
  // dice «premi qui» senza il qui è peggio che non averli mai avuti.
  type Meta = { azioni?: { tipo: "vai"; label: string; href: string }[] | { tipo: "chiedi"; label: string; testo: string }[]; chiedi_foto?: string | null; immagini?: string[] } | null;
  const messaggi = (((data as { id: number; role: "user" | "assistant"; content: string; meta: Meta }[]) ?? [])).reverse();

  return (
    <div className="shell">
      <Sidebar active="Assistenza" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span className="cur">Assistenza</span></div>
        </div>
        <Testata titolo="Assistenza" aiuto={<>Risposte subito, una persona quando serve.</>} />
        <AssistenzaChat iniziali={messaggi} />
      </main>
    </div>
  );
}
