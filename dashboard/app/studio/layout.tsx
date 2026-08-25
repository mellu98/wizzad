import StudioNav from "@/components/StudioNav";
import StudioRail from "@/components/StudioRail";
import Sidebar from "@/components/Sidebar";
import { leggiConto } from "@/lib/account";
import { brandAttivo } from "@/lib/brand";
import { soloStudio } from "@/lib/moduli";

// Lo shell dello Studio, e sono DUE, perché lo Studio è due cose diverse per
// due clienti diversi.
//
// Per il piano completo è un posto a parte dentro Jarvis: barra in alto, la
// porta per uscire, nessuna sidebar — mentre scrivi un'ad non devi avere P&L e
// giacenze davanti agli occhi.
//
// Per chi ha SOLO lo Studio quel guscio era una porta girevole: le
// integrazioni, i crediti e le impostazioni vivevano nell'altro guscio (quello
// con la sidebar di Jarvis), e ogni configurazione era un'uscita e un rientro.
// Uscire verso cosa, poi? La «casa» di quel piano è lo Studio stesso. Quindi
// qui monta la STESSA sidebar delle altre sue pagine — col marchio Studio e le
// stanze della fabbrica in cima — e l'app diventa una: mai più avanti e
// indietro fra due mondi.
//
// La scelta segue i MODULI del brand attivo, non lo slug del piano: lo sblocco
// per account del superadmin vince sul piano, e il guscio deve raccontare la
// stessa verità del middleware. Superadmin compreso: dentro un brand si vede
// quello che vede il cliente.
export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  let unica = false;
  try {
    const conto = await leggiConto(await brandAttivo());
    if (!conto.errore) unica = soloStudio(conto.moduli);
  } catch {
    // Se il conto non si legge si monta il guscio classico: un errore nostro
    // non deve cambiare la forma dell'app sotto i piedi di chi lavora.
  }

  if (unica) {
    return (
      <div className="shell">
        <Sidebar active="Studio" />
        <main className="main">{children}</main>
      </div>
    );
  }

  return (
    <div className="studio-app con-rail">
      <StudioNav />
      <StudioRail />
      <main className="studio-main">{children}</main>
    </div>
  );
}
