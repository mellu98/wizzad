import Link from "next/link";
import { notFound } from "next/navigation";
import BloccoAccesso from "@/components/BloccoAccesso";
import StrumentiStudio from "@/components/StrumentiStudio";
import TrascriviStudio from "@/components/TrascriviStudio";
import RiadattaTesto from "@/components/RiadattaTesto";
import StrumentoAudio from "@/components/StrumentoAudio";
import { brandAttivo } from "@/lib/brand";
import { leggiConto } from "@/lib/account";
import { statoCollegamenti } from "@/lib/studio/prontezza";
import { strumento, STRUMENTI } from "@/lib/studio/strumenti";
import { COLLEGAMENTI, prontezza } from "@/lib/studio/prontezza-conti";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const s = strumento((await params).id);
  return { title: `${s?.titolo ?? "Strumento"} — Studio` };
}

// Una pagina per strumento. La testata dice le tre cose che si chiedono
// davanti a un bottone — cosa porti, cosa esce, cosa costa — e, se manca un
// collegamento, lo dice PRIMA del modulo: compilarlo per scoprire alla fine
// che non può partire è il modo più caro di dirlo.
export default async function StrumentoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = strumento(id);
  if (!s) notFound();

  const BRAND = await brandAttivo();
  const conto = await leggiConto(BRAND).catch(() => null);
  const moduli = conto && !conto.errore ? (conto.moduli ?? []) : [];
  if (!moduli.includes("studio")) {
    return <BloccoAccesso titolo="Gli strumenti fanno parte dello Studio" spiegazione="Il tuo piano non include il modulo Studio." />;
  }
  const stato = await statoCollegamenti(BRAND);
  const p = prontezza(s.serve, s.meglio, stato);
  const altri = STRUMENTI.filter((x) => x.id !== s.id);

  return (
    <div className="pagina stm">
      <nav className="stm-briciole"><Link href="/studio/strumenti">← Strumenti</Link></nav>
      <header className="stm-testa">
        <span className="cvf-icona" aria-hidden="true">{s.icona}</span>
        <div>
          <h1>{s.titolo}</h1>
          <dl className="stm-io">
            <div><dt>Porti</dt><dd>{s.porti}</dd></div>
            <div><dt>Esce</dt><dd>{s.esce}</dd></div>
            <div><dt>Costo</dt><dd>{s.costo}</dd></div>
          </dl>
        </div>
      </header>

      {p.blocchi.length > 0 && (
        <div className="stm-manca" role="status">
          <b>Prima di usarlo:</b>
          {p.blocchi.map((m) => (
            <span key={m.id}>{m.testo}. <Link href={m.href}>{m.azione} →</Link></span>
          ))}
        </div>
      )}
      {p.blocchi.length === 0 && p.avvisi.length > 0 && (
        <p className="stm-meglio">
          Funziona già. Con {p.avvisi.map((a) => COLLEGAMENTI[a.id].nome).join(" e ")} collegato fa anche di più:{" "}
          {p.avvisi.map((a) => <Link key={a.id} href={a.href}>{a.azione}</Link>)}
        </p>
      )}

      {s.id === "riadatta" && <RiadattaTesto />}
      {s.id === "trascrivi" && <TrascriviStudio />}
      {s.id === "voce" && <StrumentiStudio solo="voce" />}
      {s.id === "ridoppia" && <StrumentiStudio solo="lipsync" />}
      {s.id === "isola" && <StrumentoAudio tipo="isola" />}
      {s.id === "effetti" && <StrumentoAudio tipo="effetto" />}
      {s.id === "cambia-voce" && <StrumentoAudio tipo="cambia_voce" />}

      <nav className="stm-altri" aria-label="Altri strumenti">
        <span>Altri strumenti:</span>
        {altri.map((x) => <Link key={x.id} href={`/studio/strumenti/${x.id}`}>{x.icona} {x.titolo}</Link>)}
      </nav>
    </div>
  );
}
