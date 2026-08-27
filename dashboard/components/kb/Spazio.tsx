import Link from "next/link";
import { notFound } from "next/navigation";
import { apriSpazio, elencoInviti, registroVisite, templateDi } from "@/lib/kb";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import type { Nodo } from "@/lib/kb-conti";
import ProcedureNuovaPagina from "@/components/ProcedureNuovaPagina";
import ProcedureInviti from "@/components/ProcedureInviti";
import ProcedureImporta from "@/components/ProcedureImporta";
import ProcedureRegistro from "@/components/ProcedureRegistro";
import ProcedureTemplate from "@/components/ProcedureTemplate";
import ProcedureVisita from "@/components/ProcedureVisita";

type Extra = { template: Map<number, number>; tappa: Map<number, string> };

/**
 * L'indice, annidato come si legge.
 *
 * Ogni voce dice tre cose che si vogliono sapere PRIMA di aprirla: a quale
 * tappa del percorso serve, quanti template ha da copiare, e se è già stata
 * letta. Un elenco di titoli soli costringe ad aprirle una per una.
 */
function Indice({ nodi, base, lette, extra, livello = 0 }: {
  nodi: Nodo[]; base: string; lette: Set<number>; extra: Extra; livello?: number;
}) {
  return (
    <ul className="kb-indice" style={{ "--liv": livello } as React.CSSProperties}>
      {nodi.map((n) => {
        const t = extra.template.get(n.id) ?? 0;
        const tappa = extra.tappa.get(n.id);
        return (
          <li key={n.id}>
            <Link className={`kb-voce ${lette.has(n.id) ? "letta" : ""}`} href={`${base}/${n.slug}`}>
              <span className="kb-voce-seg">{lette.has(n.id) ? "✓" : ""}</span>
              <span className="kb-voce-t">{n.titolo}</span>
              {tappa && <span className="kb-voce-tappa" title="La tappa del percorso che segue questa procedura">tappa {tappa}</span>}
              {t > 0 && <span className="kb-voce-tpl" title="Recap e prompt pronti da copiare">📋 {t}</span>}
              {!n.pubblicata && <span className="kb-bozza">bozza</span>}
            </Link>
            {n.figli.length > 0 && <Indice nodi={n.figli} base={base} lette={lette} extra={extra} livello={livello + 1} />}
          </li>
        );
      })}
    </ul>
  );
}

export default async function KbSpazio({ slugSpazio, base }: { slugSpazio: string; base: string }) {
  // `null` copre due casi diversi di proposito — non esiste, e non è tuo — e
  // il 404 è la risposta giusta a entrambi: un 403 su uno slug è comunque la
  // conferma che quello slug esiste.
  const aperto = await apriSpazio(slugSpazio);
  if (!aperto) notFound();

  const { spazio, indice, avanzamento: av, puoScrivere, lette } = aperto;
  const dentro = `${base}/${spazio.slug}`;
  const brand = await brandAttivo();
  const supabase = getServerSupabase();
  const [inviti, visite, template, tpl, tap] = await Promise.all([
    elencoInviti(spazio.id),
    registroVisite(spazio.id),
    templateDi(spazio.id, null),
    // Due letture leggere che riempiono l'indice: quanti template ha ogni
    // pagina, e a quale tappa del percorso è agganciata.
    supabase.from("kb_template").select("pagina_id").eq("brand", brand).eq("spazio_id", spazio.id),
    supabase.from("del_tappe").select("codice, pagina_id").eq("brand", brand).not("pagina_id", "is", null),
  ]);

  const conta = new Map<number, number>();
  for (const r of ((tpl.data as { pagina_id: number | null }[]) ?? [])) {
    if (r.pagina_id) conta.set(r.pagina_id, (conta.get(r.pagina_id) ?? 0) + 1);
  }
  const extra: Extra = {
    template: conta,
    tappa: new Map(((tap.data as { codice: string; pagina_id: number }[]) ?? [])
      .map((r) => [r.pagina_id, r.codice])),
  };

  return (
    <>
      <ProcedureVisita spazio={spazio.slug} />
      <Link className="kb-back" href={base}>← procedure</Link>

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
          <span className="kb-barra grande"><i style={{ width: `${av.percentuale ?? 0}%` }} /></span>
          <span className="kb-avanz-n">{av.lette} di {av.totali}</span>
          {av.prossima
            ? <Link className="tk-btn" href={`${dentro}/${av.prossima.slug}`}>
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
        <Indice nodi={indice} base={dentro} lette={lette} extra={extra} />
      )}

      {puoScrivere && (
        <div className="kb-crea">
          <ProcedureNuovaPagina spazio={spazio.slug} base={base} />
          <ProcedureImporta spazio={spazio.slug} />
        </div>
      )}

      {/* I template dello spazio: quelli che valgono ovunque, non quelli di
          una procedura sola. */}
      <ProcedureTemplate spazio={spazio.slug} paginaId={null} iniziali={template} puoScrivere={puoScrivere} />

      {inviti && <ProcedureInviti spazio={spazio.slug} nome={spazio.nome} iniziali={inviti} />}
      {visite && <ProcedureRegistro visite={visite} />}
    </>
  );
}
