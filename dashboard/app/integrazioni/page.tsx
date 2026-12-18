import { IntegrazioniVista } from "@/components/IntegrazioniVista";

export const dynamic = "force-dynamic";

export default function Integrazioni({ searchParams }: { searchParams: Promise<{ shopify?: string }> }) {
  return IntegrazioniVista({ searchParams });
}
