import StudioBenvenuto from "@/components/StudioBenvenuto";

export const dynamic = "force-dynamic";
export const metadata = { title: "Benvenuto — Studio" };

// La pagina è solo l'involucro: il flusso vive nel componente.
export default function BenvenutoPage() {
  return <StudioBenvenuto />;
}
