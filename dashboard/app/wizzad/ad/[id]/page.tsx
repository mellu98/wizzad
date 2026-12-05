import { notFound } from "next/navigation";
import AdInLavorazione from "@/components/wizzad/AdInLavorazione";
import { leggiAd } from "@/lib/wizzad/dati";

// Crea · ad in lavorazione. Un'ad di un altro progetto non esiste: 404.
export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) notFound();
  const ad = await leggiAd(n);
  if (!ad) notFound();
  return <AdInLavorazione ad={ad} />;
}
