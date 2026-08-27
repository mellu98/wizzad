import Link from "next/link";
import { notFound } from "next/navigation";
import { apriSpazio, elencoInviti, registroVisite, templateDi } from "@/lib/kb";
import type { Nodo } from "@/lib/kb-conti";
import ProcedureNuovaPagina from "@/components/ProcedureNuovaPagina";
import ProcedureInviti from "@/components/ProcedureInviti";
import ProcedureShell from "@/components/ProcedureShell";
import ProcedureImporta from "@/components/ProcedureImporta";
import ProcedureRegistro from "@/components/ProcedureRegistro";
import ProcedureTemplate from "@/components/ProcedureTemplate";
import ProcedureVisita from "@/components/ProcedureVisita";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ spazio: string }> }) {
  const { spazio } = await params;
  const aperto = await apriSpazio(spazio);
  return { title: aperto ? `${aperto.spazio.nome} — Procedure` : "Procedure" };
}

/** L'indice, annidato come si legge. Le lette portano il segno. */
function Indice({ nodi, base, lette, livello = 0 }: {
  nodi: Nodo[]; base: string; lette: Set<number>; livello?: number;
}) {
  return (
    <ul className="kb-indice" style={{ "--liv": livello } as React.CSSProperties}>
      {nodi.map((n) => (
        <li key={n.id}>
          <Link className={`kb-voce ${lette.has(n.id) ? "letta" : ""}`} href={`${base}/${n.slug}`}>
            <span className="kb-voce-seg">{lette.has(n.id) ? "✓" : ""}</span>
            <span className="kb-voce-t">{n.titolo}</span>
            {!n.pubblicata && <span className="kb-bozza">bozza</span>}
          </Link>
          {n.figli.length > 0 && (
            <Indice nodi={n.figli} base={base} lette={lette} livello={livello + 1} />
          )}
        </li>
      ))}
    </ul>
  );
}

export default async function SpazioPage({ params }: { params: Promise<{ spazio: string }> }) {
  const { spazio: slugSpazio } = await params;
  // `null` copre due casi diversi di proposito — non esiste, e non è tuo — e
  // il 404 è la risposta giusta a entrambi: un 403 su uno slug è comunque la
  // conferma che quello slug esiste.
  const aperto = await apriSpazio(slugSpazio);
  if (!aperto) notFound();

  const { spazio, indice, avanzamento: av, puoScrivere, lette } = aperto;
  const base = `/procedure/${spazio.slug}`;
  const [inviti, visite, template] = await Promise.all([
    elencoInviti(spazio.id),
    registroVisite(spazio.id),
    templateDi(spazio.id, null),
  ]);

  return (
    <ProcedureShell>
      <div className="kb">
      <ProcedureVisita spazio={spazio.slug} />
      <Link className="kb-back" href="/procedure">← procedure</Link>

      <div className="kb-testa">
        <span className="kb-testa-ic">{spazio.icona || (spazio.percorso ? "🎓" : "📘")}</span>
        <div>
          <h1 className="tc-title">{spazio.nome}</h1>
          {spazio.descrizione && <p className="tc-sub">{spazio.descrizione}</p>}
        </div>
      </div>

      {/* Su un percorso l'unica cosa che serve a chi lo sta seguendo è la
          prossima da leggere: la percentuale dice come va, il bottone dice
          cosa fare. */}
      {spazio.percorso && av.totali > 0 && (
        <div className="kb-avanz">
          <span className="kb-barra grande">
            <i style={{ width: `${av.percentuale ?? 0}%` }} />
          </span>
          <span className="kb-avanz-n">{av.lette} di {av.totali}</span>
          {av.prossima
            ? <Link className="tk-btn" href={`${base}/${av.prossima.slug}`}>
                {av.lette === 0 ? "comincia →" : "riprendi →"}
              </Link>
            : <span className="kb-fatto">✓ completato</span>}
        </div>
      )}

      {indice.length === 0 ? (
        <p className="kb-vuoto">
          {puoScrivere
            ? "Nessuna pagina ancora. La prima di solito è quella che spieghi sempre a voce."
            : "Questo spazio è ancora vuoto."}
        </p>
      ) : (
        <Indice nodi={indice} base={base} lette={lette} />
      )}

      {puoScrivere && (
        <div className="kb-crea">
          <ProcedureNuovaPagina spazio={spazio.slug} />
          <ProcedureImporta spazio={spazio.slug} />
        </div>
      )}

      {/* I template dello spazio: quelli che valgono ovunque, non quelli di
          una procedura sola. */}
      <ProcedureTemplate spazio={spazio.slug} paginaId={null} iniziali={template} puoScrivere={puoScrivere} />

      {visite && <ProcedureRegistro visite={visite} />}

      {inviti && <ProcedureInviti spazio={spazio.slug} nome={spazio.nome} iniziali={inviti} />}
      </div>
    </ProcedureShell>
  );
}
