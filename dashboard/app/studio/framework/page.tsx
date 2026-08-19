import { FLOWS, sezioniDelFlow, durataFlow } from "@/lib/studio/flows";
import FrameworkGallery from "@/components/FrameworkGallery";
import { tradutt } from "@/lib/i18n/attiva";

export const dynamic = "force-dynamic";

export const metadata = { title: "Framework — Studio" };

// La libreria dei framework: i flow che hanno già venduto, esposti come base
// di partenza. Non sono template estetici — sono l'ordine in cui le
// informazioni devono arrivare perché qualcuno compri, e ognuno viene da una
// campagna reale col suo risultato scritto sopra.
//
// La pagina non calcola niente: il catalogo sta in lib/studio/flows.ts, qui
// si risolve ogni flow nelle sue sezioni e si passa tutto alla galleria.

export default async function FrameworkPage() {
  const t = await tradutt();

  const framework = FLOWS.map((f) => ({
    id: f.id, nome: f.nome, fonte: f.fonte, quando: f.quando,
    durata: durataFlow(f.id),
    sezioni: sezioniDelFlow(f.id).map((s) => ({
      label: s.label, obiettivo: s.obiettivo,
      durata: s.durata * (s.scene ?? 1), battute: s.scene ?? 1,
    })),
  }));

  return (
    <>
      <div className="hm-hero">
        <div className="hm-greet">{t("La struttura prima della creatività")}</div>
        <h1 className="hm-titolo">{t("Framework")}</h1>
        <p className="hm-sub">
          {t("Ogni framework è un'ad vera scomposta sezione per sezione: l'ordine in cui le informazioni devono arrivare perché qualcuno compri. Scegline uno come base — il progetto parte già con la sequenza giusta, e ogni sezione sa cosa deve ottenere.")}
        </p>
      </div>

      <FrameworkGallery framework={framework} />
    </>
  );
}
