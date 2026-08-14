import Link from "next/link";
import AdminNav from "@/components/AdminNav";
import SkillGoverno from "@/components/SkillGoverno";
import { leggiSkills } from "@/lib/studio/skills-admin";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

export const metadata = { title: "Skills — Superadmin" };

// Le skill di stile, tutte in una schermata.
//
// È il posto dove si decide come esce il creativo standard: il blocco che apre
// ogni prompt, la frase anti-deriva, la tabella sintomo→rimedio. Il catalogo
// del codice resta la base — qui sopra ci sono solo le modifiche vere, con la
// versione di prima sempre a portata di clic.

export default async function SkillsPage() {
  const brand = await brandAttivo();
  const { stili, proposte, versioni, usi, errore } = await leggiSkills(brand);

  if (errore) {
    return (
      <div className="adm">
        <AdminNav />
        <div className="panel"><p className="sim-note">Errore leggendo le skill: {errore}</p></div>
      </div>
    );
  }

  const tue = stili.filter((s) => s.fonte === "database");
  const spente = stili.filter((s) => s.attivo === false);
  const aperte = proposte.filter((p) => p.stato === "aperta");
  const usate = stili.filter((s) => (usi[s.id]?.progetti ?? 0) > 0).length;

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb">
          <span>⌂</span><Link href="/admin">Superadmin</Link><span className="cur">Skills</span>
        </div>
      </div>
      <AdminNav />

      <div className="hm-hero">
        <div className="hm-greet">brand {brand}</div>
        <h1 className="hm-titolo">Skills di stile</h1>
        <p className="hm-sub">
          Il blocco che apre ogni prompt del progetto. Il catalogo del software è la base
          e resta sempre completo: qui sopra ci sono soltanto le modifiche che hai fatto
          tu — con lo stesso identificativo sostituiscono, con uno nuovo si aggiungono.
        </p>
      </div>

      <section>
        <div className="kpis">
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
            <div className="head"><span className="label">Skill disponibili</span></div>
            <div className="value">{stili.length}</div>
            <div className="detail">{usate} usate almeno una volta{spente.length ? ` · ${spente.length} spente` : ""}</div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
            <div className="head"><span className="label">Modificate da te</span></div>
            <div className="value">{tue.length}</div>
            <div className="detail">
              {tue.length ? "il resto è il catalogo di serie, intatto" : "nessuna: stai usando il catalogo di serie"}
            </div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: aperte.length ? "var(--series-3)" : "var(--good)" }}>
            <div className="head"><span className="label">Proposte in attesa</span></div>
            <div className="value">{aperte.length}</div>
            <div className="detail">{aperte.length ? "nessuna è già stata applicata" : "niente da decidere"}</div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
            <div className="head"><span className="label">Generazioni tracciate</span></div>
            <div className="value">{Object.values(usi).reduce((a, u) => a + u.generazioni, 0)}</div>
            <div className="detail">
              {Object.values(usi).reduce((a, u) => a + u.fallite, 0)} fallite — è l&apos;evidenza da cui parte «fai migliorare»
            </div>
          </div>
        </div>
      </section>

      <SkillGoverno
        stili={stili.map((s) => ({
          id: s.id, nome: s.nome, icon: s.icon, tagline: s.tagline, quando: s.quando,
          immagine: s.immagine, video: s.video, serveAvatar: s.serveAvatar,
          famiglia: s.famiglia, fisicita: s.fisicita, camera: s.camera,
          moto: (s.moto ?? []).map((m) => ({ mossa: m.mossa, come: m.come, resa: m.resa as string })),
          errori: s.errori ?? [],
          fonte: s.fonte, rowId: s.rowId, versione: s.versione, attivo: s.attivo !== false,
          origine: s.origine, note: s.note ?? null, aggiornato: s.aggiornato,
        }))}
        proposte={proposte.map((p) => ({
          id: p.id, slug: p.slug, proposta: p.proposta, motivo: p.motivo,
          evidenza: p.evidenza, stato: p.stato, modello: p.modello, creato_il: p.creato_il,
        }))}
        versioni={versioni}
        usi={usi}
      />
    </div>
  );
}
