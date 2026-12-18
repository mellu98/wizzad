import { CASA } from "@/lib/wizzad/casa";
import Link from "next/link";
import { redirect } from "next/navigation";
import { perimetroChiuso } from "@/lib/perimetro";
import FormAccesso from "@/components/FormAccesso";
import { utenteCorrente, accessoNonConfigurato } from "@/lib/auth";
import { segretoSessione } from "@/lib/sessione";

export const dynamic = "force-dynamic";

export const metadata = { title: "Accedi — wizzadd.ai" };

// La porta fra il sito e l'applicazione.
//
// Chi ha già una sessione non la vede: viene mandato dove gli tocca, che per
// il superadmin è la plancia. Chi non ce l'ha entra da qui, e se l'ambiente
// non è ancora configurato la pagina lo dice invece di far finta.
export default async function Accedi() {
  const utente = await utenteCorrente();
  if (utente) redirect(utente.ruolo === "superadmin" ? "/admin" : perimetroChiuso() ? CASA : "/panoramica");

  const senzaSegreto = !segretoSessione();
  const aperto = accessoNonConfigurato();

  return (
    <div className="acc">
      <div className="acc-box">
        <Link className="acc-logo" href="/">◈ wizzadd.ai</Link>
        <h1 className="acc-tit">Bentornato.</h1>
        <p className="acc-sub">
          Un utente, i suoi account, il suo brand. Il superadmin entra dalla plancia
          con tutti i tenant e il quadro di mercato.
        </p>

        {senzaSegreto && (
          <div className="acc-avviso">
            <b>L&apos;accesso non è ancora configurato su questo ambiente.</b>
            <p>
              Manca <code>HERMES_EXECUTOR_SECRET</code> (o <code>SESSIONE_SECRET</code>):
              senza, le sessioni non si possono firmare e questo modulo non può funzionare.
              {aperto && " Nel frattempo l'applicazione resta raggiungibile senza password: è la cosa da chiudere per prima."}
            </p>
          </div>
        )}

        <FormAccesso />
      </div>
    </div>
  );
}
