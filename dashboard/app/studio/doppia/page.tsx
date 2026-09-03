import Testata from "@/components/Testata";
import BloccoAccesso from "@/components/BloccoAccesso";
import DoppiaggioStudio from "@/components/DoppiaggioStudio";
import { brandAttivo } from "@/lib/brand";
import { leggiConto } from "@/lib/account";
import { linguaBrand } from "@/lib/lingua-attiva";
import { LINGUE } from "@/lib/lingue";
import { listaVoci, elevenConfig } from "@/lib/studio/elevenlabs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Traduci una creative — Studio" };

export default async function DoppiaPage() {
  const BRAND = await brandAttivo();
  const conto = await leggiConto(BRAND).catch(() => null);
  const moduli = conto && !conto.errore ? (conto.moduli ?? []) : [];
  if (!moduli.includes("studio")) {
    return <BloccoAccesso titolo="Il doppiaggio fa parte dello Studio" spiegazione="Il tuo piano non include il modulo Studio. Con un piano che lo include, porti una creative in un'altra lingua con voce, sottotitoli ed editor." />;
  }
  const [ling, voci, eleven] = await Promise.all([linguaBrand(BRAND), listaVoci().catch(() => ({ ok: false, voci: [] })), elevenConfig().catch(() => null)]);
  return (
    <div className="pagina">
      <Testata titolo={<>Traduci una creative</>} aiuto={<><b>Stessa recitazione, lingua nuova</b>{" — "}Carichi un video che esiste già: si legge il parlato, si traduce dentro le finestre in cui era detto, si incide la voce nuova e si aprono sottotitoli ed editor. Il video resta il tuo; cambiano voce e testo.</>} />
      <DoppiaggioStudio lingue={LINGUE.map((l) => ({ id: l.id, nome: l.nome, bandiera: l.bandiera }))} linguaBrand={ling} voci={(voci.voci ?? []).map((v) => ({ voice_id: v.voice_id, name: v.name }))} elevenlabs={!!eleven} />
    </div>
  );
}
