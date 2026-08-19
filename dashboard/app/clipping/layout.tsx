import ClipNav from "@/components/ClipNav";
import Sidebar from "@/components/Sidebar";
import { leggiConto } from "@/lib/account";
import { brandAttivo } from "@/lib/brand";
import { soloStudio } from "@/lib/moduli";

// Lo shell del Clipping: come lo Studio, due gusci per due clienti.
//
// Piano completo: posto a parte, barra in alto, si entra e si lavora. Chi ha
// solo la fabbrica creativa invece non ha un «fuori» in cui tornare: la sua
// app è una sola, e il Clipping ne è una stanza — stessa sidebar, stesse
// integrazioni a portata, niente porta girevole. La decisione è la stessa di
// `app/studio/layout.tsx`, per la stessa ragione.
export default async function ClippingLayout({ children }: { children: React.ReactNode }) {
  let unica = false;
  try {
    const conto = await leggiConto(await brandAttivo());
    if (!conto.errore) unica = soloStudio(conto.moduli);
  } catch {
    // Guscio classico se il conto non si legge: la forma dell'app non deve
    // cambiare per un errore nostro.
  }

  if (unica) {
    return (
      <div className="shell">
        <Sidebar active="Clipping" />
        <main className="main">{children}</main>
      </div>
    );
  }

  return (
    <div className="studio-app">
      <ClipNav />
      <main className="studio-main">{children}</main>
    </div>
  );
}
