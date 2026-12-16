import { IntegrazioniVista } from "@/components/IntegrazioniVista";

export const dynamic = "force-dynamic";

// Le chiavi e i collegamenti, dentro il guscio di wizzad.ai: si aprono da
// «Impostazioni e costi», senza passare dal menu del vecchio Studio.
export default function Integrazioni({ searchParams }: { searchParams: Promise<{ shopify?: string }> }) {
  return IntegrazioniVista({ searchParams, senzaGuscio: true });
}
