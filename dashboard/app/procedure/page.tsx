import Link from "next/link";
import { elencoSpazi } from "@/lib/kb";
import ProcedureNuovoSpazio from "@/components/ProcedureNuovoSpazio";
import ProcedureShell from "@/components/ProcedureShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Procedure — Jarvis" };

// Le procedure del team: l'elenco degli spazi.
//
// Chi guarda vede SOLO ciò a cui ha accesso — la lista è già filtrata da
// `elencoSpazi`, non nascosta con un `hidden` in pagina. Un ospite invitato a
// un solo spazio vede un solo spazio, e non ha modo di sapere che ce ne sono
// altri.
export default async function ProcedurePage() {
  const { chi, spazi } = await elencoSpazi();
  const puoCreare = chi.ruolo === "owner" || chi.ruolo === "superadmin";

  return (
    <ProcedureShell>
      <div className="kb">
      <div className="tc-head">
        <div className="tc-kicker">PROCEDURE</div>
        <h1 className="tc-title">Come si lavora qui.</h1>
        <p className="tc-sub">
          Gli spazi sono gruppi di procedure: uno per reparto, uno per l&apos;onboarding di chi
          entra, uno per un percorso di formazione. Ogni spazio si condivide da solo — chi
          invii vede quello e nient&apos;altro, non il resto della piattaforma.
        </p>
      </div>

      {spazi.length === 0 ? (
        <p className="kb-vuoto">
          {puoCreare
            ? "Nessuno spazio ancora. Il primo può essere «Onboarding»: cosa deve sapere chi entra il primo giorno."
            : "Non sei stato invitato a nessuno spazio. Chiedi a chi gestisce l'account."}
        </p>
      ) : (
        <div className="kb-spazi">
          {spazi.map((s) => (
            <Link className="kb-spazio" key={s.id} href={`/procedure/${s.slug}`}>
              <span className="kb-spazio-ic">{s.icona || (s.percorso ? "🎓" : "📘")}</span>
              <b>{s.nome}</b>
              {s.descrizione && <p>{s.descrizione}</p>}
              <span className="kb-spazio-p">
                {s.pagine} {s.pagine === 1 ? "pagina" : "pagine"}
                {s.invitati > 0 && ` · ${s.invitati} ${s.invitati === 1 ? "invitato" : "invitati"}`}
              </span>
              {/* La barra ha senso su un PERCORSO, dove le pagine si leggono in
                  ordine e finiscono. Su un manuale di consultazione una
                  percentuale è un numero che non vuol dire niente. */}
              {s.percorso && s.pagine > 0 && (
                <span className="kb-barra" title={`${s.lette} di ${s.pagine}`}>
                  <i style={{ width: `${Math.round((s.lette / s.pagine) * 100)}%` }} />
                </span>
              )}
            </Link>
          ))}
        </div>
      )}

      {puoCreare && <ProcedureNuovoSpazio />}
      </div>
    </ProcedureShell>
  );
}
