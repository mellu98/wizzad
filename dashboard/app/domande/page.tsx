import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import { rispondi } from "@/lib/domande";

export const dynamic = "force-dynamic";

const ICONA: Record<string, string> = { ok: "✓", attenzione: "!", male: "✕", manca: "?" };
const ETICHETTA: Record<string, string> = {
  ok: "a posto", attenzione: "da guardare", male: "ti sta costando", manca: "dato mancante",
};

export default async function DomandePage() {
  const { risposte } = await rispondi();

  const male = risposte.filter((r) => r.stato === "male").length;
  const att = risposte.filter((r) => r.stato === "attenzione").length;
  const manca = risposte.filter((r) => r.stato === "manca").length;

  return (
    <div className="shell">
      <Sidebar active="Domande" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Numeri</span><span>/</span><span className="cur">Domande</span>
          </div>
        </div>

        <div className="hero" style={{ marginBottom: 18 }}>
          <div className="greet">Le domande che conta farsi, con la risposta accanto</div>
          <h1 style={{ fontSize: 24 }}>Domande</h1>
          <p className="sim-note" style={{ maxWidth: 760, marginTop: 8 }}>
            I numeri c&apos;erano già, sparsi in dodici pagine. Qui stanno sotto la domanda che li rende
            utili, in ordine di quanto ti stanno costando adesso. Dove il dato manca è scritto
            «manca» — <b>una stima inventata è peggio di un buco dichiarato</b>.
          </p>
        </div>

        <section>
          <div className="dm-sommario">
            <span className={`dm-pill ${male > 0 ? "male" : "off"}`}>{male} ti stanno costando</span>
            <span className={`dm-pill ${att > 0 ? "att" : "off"}`}>{att} da guardare</span>
            <span className={`dm-pill ${manca > 0 ? "manca" : "off"}`}>{manca} senza dato</span>
            <span className="dm-pill ok">{risposte.filter((r) => r.stato === "ok").length} a posto</span>
          </div>
        </section>

        <section style={{ marginTop: 14, marginBottom: 24 }}>
          <div className="dm-lista">
            {risposte.map((r) => (
              <div key={r.id} className={`dm-card ${r.stato} ${r.id === "adesso" ? "primo" : ""}`}>
                <div className="dm-head">
                  <span className="dm-ic">{ICONA[r.stato]}</span>
                  <h3>{r.domanda}</h3>
                  <span className="dm-tag">{ETICHETTA[r.stato]}</span>
                </div>
                <p className="dm-risposta">{r.risposta}</p>
                {r.azione && <p className="dm-azione">{r.azione}</p>}
                {r.dove && (
                  <Link className="dm-dove" href={r.dove.href}>{r.dove.label} →</Link>
                )}
              </div>
            ))}
          </div>
        </section>

        <section style={{ marginBottom: 24 }}>
          <div className="panel">
            <div className="panel-head"><h3>Le stesse domande, dal tuo Claude</h3></div>
            <p className="sim-note">
              Collegato l&apos;MCP, in chat basta chiedere: <i>«wizzadd.ai, cosa devo fare adesso?»</i> oppure{" "}
              <i>«quale inserzione stacco?»</i>. Risponde con questi stessi numeri, e da lì può anche
              agire — creare il task, scrivere la Bibbia, avviare una generazione.
            </p>
            <Link className="day-link" href="/integrazioni/mcp">Collega Claude in tre passi →</Link>
          </div>
        </section>
      </main>
    </div>
  );
}
