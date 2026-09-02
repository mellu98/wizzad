import Testata from "@/components/Testata";
import BloccoAccesso from "@/components/BloccoAccesso";
import AssistenteStudio from "@/components/AssistenteStudio";
import { brandAttivo } from "@/lib/brand";
import { leggiConto } from "@/lib/account";

export const dynamic = "force-dynamic";
export const metadata = { title: "Assistente — Studio" };

export default async function AssistentePage() {
  const conto = await leggiConto(await brandAttivo()).catch(() => null);
  const moduli = conto && !conto.errore ? (conto.moduli ?? []) : [];
  if (!moduli.includes("studio")) {
    return <BloccoAccesso titolo="L'assistente fa parte dello Studio" spiegazione="Il tuo piano non include il modulo Studio. Con un piano che lo include, l'assistente crea avatar, progetti e scene con gli strumenti veri del brand." />;
  }
  return (
    <div className="pagina">
      <Testata titolo={<>Assistente</>} aiuto={<><b>Una chat che fa le cose</b>{" — "}Usa gli stessi strumenti del tuo Claude via MCP, dentro il tuo brand: crea, scrive, genera, e per ogni azione mostra l&apos;esito vero. Vede solo le funzioni che il tuo piano ha sbloccato.</>} />
      <AssistenteStudio />
    </div>
  );
}
