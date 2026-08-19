import Sidebar from "@/components/Sidebar";
import AssistenzaChat from "@/components/AssistenzaChat";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";

export const dynamic = "force-dynamic";

// L'assistenza dentro l'app: la chat che risponde con la conoscenza del
// prodotto e passa a un umano quando serve. La storia è caricata sul server:
// si apre la pagina e la conversazione è già lì.
export default async function AssistenzaPage() {
  const io = await utenteCorrente();
  const BRAND = await brandAttivo();
  const { data } = await getServerSupabase().from("assistenza_messaggi")
    .select("id, role, content")
    .eq("brand", BRAND).eq("utente", io?.email ?? "anonimo")
    .order("created_at", { ascending: false }).limit(60);
  const messaggi = (((data as { id: number; role: "user" | "assistant"; content: string }[]) ?? [])).reverse();

  return (
    <div className="shell">
      <Sidebar active="Assistenza" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span className="cur">Assistenza</span></div>
        </div>
        <div className="hm-hero" style={{ marginBottom: 12 }}>
          <div className="hm-greet">Risposte subito, una persona quando serve</div>
          <h1 className="hm-titolo">Assistenza</h1>
        </div>
        <AssistenzaChat iniziali={messaggi} />
      </main>
    </div>
  );
}
