import Link from "next/link";
import { elencoSpazi } from "@/lib/kb";
import ProcedureNuovoSpazio from "@/components/ProcedureNuovoSpazio";

// L'elenco degli spazi.
//
// Vive in un componente e non in una pagina perché lo mostrano due
// superfici diverse: la plancia del superadmin, dove si gestisce, e la
// pagina dell'ospite invitato, dove si legge. Due copie divergerebbero, e la
// prima cosa che divergerebbe è il confine.
//
// `base` è la radice dei link, non una preferenza di stile: sotto /admin la
// pagina di uno spazio è un'altra rotta.
export default async function KbElenco({ base }: { base: string }) {
  const { chi, spazi } = await elencoSpazi();
  const gestisce = chi.ruolo === "superadmin";
  // Un vuoto ha cause diverse a seconda di chi guarda, e dire la causa
  // sbagliata manda a chiedere la cosa sbagliata: al coach «non sei stato
  // invitato» fa chiedere un invito che non gli serve.
  const vuoto = gestisce
    ? "Nessuno spazio ancora. Il primo può essere «Onboarding»: cosa deve sapere chi entra il primo giorno."
    : chi.ruolo === "coach"
      ? "Il manuale non è ancora stato caricato. Lo carica il capo team dalla plancia."
      : "Non sei stato invitato a nessuno spazio.";

  return (
    <>
      {spazi.length === 0 ? (
        <p className="kb-vuoto">{vuoto}</p>
      ) : (
        <div className="kb-spazi">
          {spazi.map((s) => (
            <Link className="kb-spazio" key={s.id} href={`${base}/${s.slug}`}>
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

      {gestisce && <ProcedureNuovoSpazio base={base} />}
    </>
  );
}
