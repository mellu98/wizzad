import LungoGuidato from "@/components/LungoGuidato";
import { brandAttivo } from "@/lib/brand";
import { linguaBrand } from "@/lib/lingua-attiva";
import { heygenConfig, stimaSpina } from "@/lib/studio/heygen";

export const dynamic = "force-dynamic";
export const metadata = { title: "Video lungo — Studio" };

// Il formato lungo: un avatar che legge un copione intero, e i b-roll sopra.
//
// Quello che si sa PRIMA di aprire la pagina si legge qui e non nel browser:
// se HeyGen non è collegato, la pagina lo dice subito invece di far incollare
// quattro minuti di copione e poi fallire al bottone.
export default async function LungoPage() {
  const BRAND = await brandAttivo();
  const [cfg, lingua, alMin] = await Promise.all([
    heygenConfig(), linguaBrand(BRAND), stimaSpina(60, "avatar"),
  ]);
  return (
    <LungoGuidato
      collegato={!!cfg}
      limiteS={cfg?.limiteS ?? 300}
      euroAlMinuto={alMin.euroMinuto ?? 0}
      linguaBrand={lingua}
    />
  );
}
