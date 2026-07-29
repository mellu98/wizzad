import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import ModelliCatalogo, { type Modello } from "@/components/ModelliCatalogo";
import { listaModelli } from "@/lib/studio/models";
import { statoProvider } from "@/lib/studio/providers";

export const dynamic = "force-dynamic";

export default async function ModelliPage() {
  const [modelli, prov] = await Promise.all([listaModelli(), statoProvider()]);

  const senzaRif = modelli.filter((m) => m.kind === "image" && m.is_default && !m.ref_field);

  return (
    <div className="shell">
      <Sidebar active="Integrazioni" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span>
            <Link className="day-link" href="/integrazioni">Integrazioni</Link>
            <span>/</span><span className="cur">Modelli</span>
          </div>
        </div>

        <div className="hero" style={{ marginBottom: 18 }}>
          <div className="greet">🧠 Con quale motore lavora lo Studio</div>
          <h1 style={{ fontSize: 24 }}>Modelli e app</h1>
          <p className="sim-note" style={{ maxWidth: 720, marginTop: 8 }}>
            Ogni generazione dello Studio passa da un modello di questo catalogo. Il <b>predefinito</b>
            {" "}vale per tutti i progetti; un singolo progetto può sceglierne un altro dalla sua pagina;
            e il tuo Claude, via MCP, può chiederne uno per nome. {prov.dettaglio}.
          </p>
        </div>

        {senzaRif.length > 0 && (
          <div className="error-box" style={{ marginBottom: 14 }}>
            <strong>Attenzione:</strong> il modello immagini predefinito non accetta immagini di
            riferimento. Le foto dell&apos;avatar non verrebbero usate e il volto cambierebbe a ogni
            scena — per questo lo Studio ora rifiuta la generazione invece di partire lo stesso.
            Scegli un modello con riferimenti.
          </div>
        )}

        <section>
          <ModelliCatalogo modelli={modelli as Modello[]} />
        </section>

        <section style={{ marginTop: 18, marginBottom: 24 }}>
          <div className="panel">
            <div className="panel-head"><h3>Come viene scelto il modello</h3></div>
            <ol className="mdl-catena">
              <li><b>Quello chiesto esplicitamente</b> — da te nella pagina del progetto, o da Claude via MCP (<code>modello: &quot;kling-3.0/video&quot;</code>).</li>
              <li><b>Quello del progetto</b> — se l&apos;ad ha una scelta sua.</li>
              <li><b>Il predefinito</b> di questo catalogo.</li>
              <li>Se non c&apos;è nulla di abilitato, la generazione <b>non parte</b> e te lo dice.</li>
            </ol>
            <p className="sim-note">
              La stima di costo prenotata sul budget è quella del modello scelto: un motore caro si
              dichiara caro <b>prima</b> di partire, non a fattura arrivata.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
