import Link from "next/link";
import BudgetAI from "@/components/BudgetAI";
import ModelliCatalogo, { type Modello } from "@/components/ModelliCatalogo";
import { listaModelli, resaModelli } from "@/lib/studio/models";
import { statoProvider } from "@/lib/studio/providers";
import { diagnosiStudio } from "@/lib/studio/diagnosi";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import { urlCallback } from "@/lib/studio/callback";
import { tradutt } from "@/lib/i18n/attiva";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });

type Budget = { daily_cap: number; autonomous: boolean; prenotato: number; speso: number; residuo: number; operazioni_oggi: number };

// I due rubinetti dello Studio nello stesso posto: quanto può spendere oggi e
// con quale motore genera. Erano in due rami diversi del menu, e la domanda
// «perché questa generazione non parte» ha la risposta sempre in uno dei due.
export default async function StudioMotoriPage() {
  const supabase = getServerSupabase();
  const [budRes, modelli, prov, diag, resa] = await Promise.all([
    supabase.from("v_ai_budget_today").select("*").eq("brand", (await brandAttivo())).maybeSingle(),
    listaModelli(),
    statoProvider(),
    diagnosiStudio(),
    resaModelli(),
  ]);

  const b = (budRes.data as Budget | null) ?? { daily_cap: 0, autonomous: false, prenotato: 0, speso: 0, residuo: 0, operazioni_oggi: 0 };
  const senzaRif = modelli.filter((m) => m.kind === "image" && m.is_default && !m.ref_field);
  const t = await tradutt();
  const io = await utenteCorrente();
  const collettore = await urlCallback();
  const riconciliatore = collettore?.replace("/callback/kie/", "/callback/riconcilia/") ?? null;

  return (
    <>
      <div className="hm-hero">
        <div className="hm-greet">{t("Quanto può spendere, e con che motore")}</div>
        <h1 className="hm-titolo">{t("Motori e budget")}</h1>
        <p className="hm-sub">
          {t("Il tetto è giornaliero, in euro, separato dalla spesa pubblicitaria. Il motore decide costo e resa di ogni generazione. Quando una generazione non parte, la risposta sta in una di queste due sezioni.")} {prov.dettaglio}.
        </p>
      </div>

      {diag.blocchi.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <div className="dg-lista">
            {diag.blocchi.map((x) => (
              <div className={`dg ${x.gravita}`} key={x.titolo}>
                <span className="dg-ic">{x.gravita === "ferma" ? "✕" : "!"}</span>
                <div className="dg-txt">
                  <b>{x.titolo}</b>
                  <p>{x.motivo}</p>
                  <p className="dg-az">{x.azione}</p>
                </div>
                {x.href && <Link className="dg-vai" href={x.href}>Sistema →</Link>}
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className={`panel ${b.daily_cap > 0 ? "" : "panel-allarme"}`}>
          <div className="panel-head">
            <h3>Budget AI</h3>
            <span className={b.daily_cap > 0 ? "tk-good" : "tk-bad"}>
              {b.daily_cap > 0 ? `${eur.format(b.residuo)} disponibili oggi` : "fermo"}
            </span>
          </div>
          <p className="sim-note">
            Il sistema <b>prenota prima di spendere</b>: senza capienza il job non parte, e un
            fallimento rilascia la prenotazione — un errore non consuma tetto.
            {b.daily_cap === 0 && (
              <b> Adesso è a zero: nessuna generazione può partire finché non alzi questo numero.</b>
            )}
          </p>
          <BudgetAI
            cap={b.daily_cap} autonomous={b.autonomous}
            prenotato={b.prenotato} speso={b.speso} residuo={b.residuo}
            operazioni={b.operazioni_oggi}
          />
        </div>
      </section>

      {senzaRif.length > 0 && (
        <div className="error-box" style={{ margin: "18px 0 0" }}>
          <strong>Attenzione:</strong> il modello immagini predefinito non accetta immagini di
          riferimento. Le foto dell&apos;avatar non verrebbero usate e il volto cambierebbe a ogni
          scena — per questo lo Studio rifiuta la generazione invece di partire lo stesso.
          Scegli un modello con riferimenti.
        </div>
      )}

      <section style={{ marginTop: 18 }}>
        <div className="panel-head" style={{ marginBottom: 10 }}><h3>Catalogo modelli</h3></div>
        <ModelliCatalogo modelli={modelli as Modello[]} resa={Object.fromEntries(resa)} />
      </section>

      {/* Il collettore è infrastruttura di piattaforma, non configurazione di un
          cliente: il token è uno per l'installazione, quindi lo vede solo chi la
          amministra. Serve a incollare il cron da qualche parte una volta sola. */}
      {io?.ruolo === "superadmin" && collettore && (
        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head">
              <h3>Collettore dei risultati</h3>
              <span className="tk-muted">solo superadmin</span>
            </div>
            <p className="sim-note">
              KIE viene richiamato a lavoro finito su questo indirizzo, quindi chiudere la scheda
              non perde più una clip già pagata. Il polling della pagina resta come rete, non come
              unico meccanismo. Il corpo della chiamata <b>non viene creduto</b>: da lì si prende
              solo l&apos;id del task e poi si chiede al fornitore com&apos;è andata.
            </p>
            <p className="mk-token-u" style={{ marginTop: 8 }}>{collettore}</p>
            <p className="sim-note" style={{ marginTop: 10 }}>
              E questa va chiamata da uno scheduler, una volta l&apos;ora: riconcilia i job di
              <b> tutti</b> i brand, compresi quelli di chi ha chiuso il browser e non tornerà.
            </p>
            <p className="mk-token-u" style={{ marginTop: 8 }}>{riconciliatore}</p>
          </div>
        </section>
      )}

      <section style={{ marginTop: 18, marginBottom: 24 }}>
        <div className="panel">
          <div className="panel-head"><h3>Come viene scelto il modello</h3></div>
          <ol className="mdl-catena">
            <li><b>Quello chiesto esplicitamente</b> — da te nella pagina del progetto, o dal tuo Claude via MCP (<code>modello: &quot;kling-3.0/video&quot;</code>).</li>
            <li><b>Quello del progetto</b> — se l&apos;ad ha una scelta sua.</li>
            <li><b>Il predefinito</b> di questo catalogo.</li>
            <li>Se non c&apos;è nulla di abilitato, la generazione <b>non parte</b> e te lo dice.</li>
          </ol>
          <p className="sim-note">
            La stima prenotata sul budget è quella del modello scelto: un motore caro si dichiara
            caro <b>prima</b> di partire, non a fattura arrivata. Le chiavi dei provider stanno in{" "}
            <Link className="day-link" href="/integrazioni/kie">Integrazioni</Link>.
          </p>
        </div>
      </section>
    </>
  );
}
