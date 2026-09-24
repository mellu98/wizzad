import CosaFare from "@/components/CosaFare";
import { brandAttivo } from "@/lib/brand";
import { statoCollegamenti } from "@/lib/studio/prontezza";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cosa vuoi fare — Studio" };

// L'ingresso per esito: dieci ads che un e-commerce fa davvero, e per
// ognuna se si può partire adesso. Lo stato dei collegamenti si legge qui,
// una volta: la pagina non chiama niente dal browser.
export default async function CreaPage() {
  const stato = await statoCollegamenti(await brandAttivo());
  return <CosaFare stato={stato} />;
}
