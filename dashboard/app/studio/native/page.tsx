import Testata from "@/components/Testata";
import BloccoAccesso from "@/components/BloccoAccesso";
import NativeStudio from "@/components/NativeStudio";
import { brandAttivo } from "@/lib/brand";
import { leggiConto } from "@/lib/account";
import { linguaBrand } from "@/lib/lingua-attiva";
import { listaModelli } from "@/lib/studio/models";

export const dynamic = "force-dynamic";
export const metadata = { title: "Native — Studio" };

export default async function NativePage() {
  const BRAND = await brandAttivo();
  const conto = await leggiConto(BRAND).catch(() => null);
  const moduli = conto && !conto.errore ? (conto.moduli ?? []) : [];
  if (!moduli.includes("studio")) {
    return <BloccoAccesso titolo="Le native fanno parte dello Studio" spiegazione="Il tuo piano non include il modulo Studio. Con un piano che lo include, cloni le native che girano, ne scrivi da un concetto e generi la foto." />;
  }
  const [ling, modelli] = await Promise.all([linguaBrand(BRAND), listaModelli("image").catch(() => [])]);
  return (
    <div className="pagina">
      <Testata titolo={<>Native</>} aiuto={<><b>Il testo vende, la foto ferma</b>{" — "}Una native è una foto che sembra vera e un copy lungo in prima persona. Qui si smonta una native che gira e si riscrive con la stessa architettura per il brand, o si parte da un concetto; la foto si genera senza scritte. Il risultato è un lotto fra le statiche.</>} />
      <NativeStudio linguaBrand={ling} modelli={modelli.map((m) => ({ id: m.id, label: m.label, model_id: m.model_id, stima: m.stima }))} />
    </div>
  );
}
