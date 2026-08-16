import Link from "next/link";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { stileSottotitoloById, montaggioDa } from "@/lib/clipping/stili-sottotitoli";
import { templateById } from "@/lib/clipping/template";

export const dynamic = "force-dynamic";
export const metadata = { title: "Libreria — Clipping" };

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

// Tutte le clip di tutte le sorgenti, in un posto solo.
//
// È la vista che serve quando il lavoro è fatto e bisogna pubblicare: le
// clip non si cercano più per sorgente («in quale video era quel pezzo?»)
// ma per stato — cosa è approvato, cosa è montato, cosa manca.
export default async function LibreriaPage() {
  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();
  const [moRes, prRes] = await Promise.all([
    supabase.from("clip_moments")
      .select("id, project_id, idx, da, a, titolo, punteggio, stato, template, editor")
      .eq("brand", BRAND).order("id", { ascending: false }).limit(200),
    supabase.from("clip_projects").select("id, name").eq("brand", BRAND),
  ]);
  const momenti = (moRes.data ?? []) as {
    id: number; project_id: number; idx: number; da: number; a: number;
    titolo: string | null; punteggio: number | null; stato: string; template: string | null; editor: unknown;
  }[];
  const nomi = Object.fromEntries(((prRes.data ?? []) as { id: number; name: string }[]).map((p) => [p.id, p.name]));

  const approvate = momenti.filter((m) => m.stato === "approvato");
  const proposte = momenti.filter((m) => m.stato === "proposto");

  const Griglia = ({ righe }: { righe: typeof momenti }) => (
    <div className="cl-lib">
      {righe.map((m) => {
        const mo = montaggioDa(m.editor);
        const st = stileSottotitoloById(mo.stile);
        const tpl = templateById(m.template);
        const montato = Object.keys((m.editor ?? {}) as object).length > 0;
        return (
          <Link key={m.id} className="cl-lib-item" href={`/clipping/clip/${m.id}`}>
            <span className="cl-lib-top">
              <span className="cl-lib-punteggio">{m.punteggio ?? "—"}</span>
              <span className="cl-lib-durata">{Math.round(Number(m.a) - Number(m.da))}s</span>
            </span>
            <b>{m.titolo || `Clip ${m.idx}`}</b>
            <span className="cl-lib-fonte">
              {nomi[m.project_id] ?? "—"} · {mmss(Number(m.da))}
            </span>
            <span className="cl-lib-tag">
              <span className="sb-chip">{tpl.icon} {tpl.nome}</span>
              <span className="sb-chip" style={{ color: st.evidenza }}>◐ {st.nome}</span>
              {!montato && <span className="sb-chip ko">da montare</span>}
            </span>
          </Link>
        );
      })}
    </div>
  );

  return (
    <div className="page">
      <div className="hm-hero">
        <div className="hm-greet">tutte le clip, tutte le sorgenti</div>
        <h1 className="hm-titolo">Libreria</h1>
        <p className="hm-sub">
          Quando il lavoro è fatto le clip non si cercano più per sorgente, ma per stato:
          cosa è approvato, cosa è già montato, cosa aspetta ancora una decisione.
        </p>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h3>Approvate</h3>
          <span className="tk-muted">{approvate.length} pronte da montare o esportare</span>
        </div>
        {approvate.length === 0
          ? <p className="tk-muted">Nessuna clip approvata: le trovi dentro le sorgenti, dopo l&apos;analisi.</p>
          : <Griglia righe={approvate} />}
      </div>

      {proposte.length > 0 && (
        <div className="panel" style={{ marginTop: 18 }}>
          <div className="panel-head">
            <h3>In attesa di una decisione</h3>
            <span className="tk-muted">{proposte.length} proposte dal modello, non ancora approvate</span>
          </div>
          <Griglia righe={proposte} />
        </div>
      )}
    </div>
  );
}
