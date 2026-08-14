"use client";

// Il governo delle skill di stile.
//
// Uno stile non è un filtro: è il blocco che apre OGNI prompt del progetto.
// Cambiarlo male non produce un errore — produce venti clip diverse dal
// solito, e te ne accorgi dopo averle pagate. Per questo la pagina è costruita
// intorno a tre cose e non intorno a un form:
//
//   1. **cosa stai guardando**: catalogo di codice o riga tua, e da quanto;
//   2. **quanto pesa**: progetti e generazioni fatte con questo stile;
//   3. **come si torna indietro**: ogni salvataggio lascia la versione prima.
//
// «Migliora» non applica niente: legge le generazioni fallite su questo stile,
// chiede una revisione mirata e la lascia in attesa. Un miglioramento che si
// applica da solo è un cambio di stile che nessuno ha deciso.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Coppia = { sintomo: string; rimedio: string };
type Mossa = { mossa: string; come: string; resa: string };

export type Stile = {
  id: string; nome: string; icon: string; tagline: string; quando: string;
  immagine: string; video: string; serveAvatar: boolean;
  famiglia?: string; fisicita?: string; camera?: string;
  moto?: Mossa[]; errori?: Coppia[];
  fonte: "catalogo" | "database";
  rowId?: number; versione?: number; attivo?: boolean; origine?: string;
  note?: string | null; aggiornato?: string;
};
export type Proposta = {
  id: number; slug: string; proposta: Record<string, unknown>; motivo: string;
  evidenza: Record<string, unknown>; stato: string; modello: string | null; creato_il: string;
};
export type Versione = { id: number; style_id: number; versione: number; motivo: string | null; autore: string | null; creato_il: string };
export type Uso = { progetti: number; generazioni: number; fallite: number };

const quandoStr = (v?: string | null) =>
  v ? new Date(v).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

/** Le coppie si scrivono una per riga, separate da «|». È più veloce di sei campi. */
const coppieATesto = (c?: Coppia[]) => (c ?? []).map((x) => `${x.sintomo} | ${x.rimedio}`).join("\n");
const testoACoppie = (t: string): Coppia[] =>
  t.split("\n").map((r) => r.split("|")).filter((p) => p[0]?.trim())
    .map((p) => ({ sintomo: p[0].trim(), rimedio: (p[1] ?? "").trim() }));

export default function SkillGoverno({
  stili, proposte, versioni, usi,
}: { stili: Stile[]; proposte: Proposta[]; versioni: Record<number, Versione[]>; usi: Record<string, Uso> }) {
  const router = useRouter();
  const [aperto, setAperto] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [filtro, setFiltro] = useState("");
  const [copia, setCopia] = useState<string | null>(null);
  const [osserva, setOsserva] = useState<string | null>(null);

  async function invia(corpo: Record<string, unknown>, chiave: string, messaggio: string) {
    setBusy(chiave); setErrore(null); setOk(null);
    try {
      const r = await fetch("/api/admin/skills", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Operazione non riuscita"); return null; }
      setOk(j.nessuna ? `Nessuna modifica proposta: ${j.motivo}` : messaggio);
      router.refresh();
      return j as Record<string, unknown>;
    } catch (e) { setErrore((e as Error).message); return null; }
    finally { setBusy(null); }
  }

  const q = filtro.trim().toLowerCase();
  const visibili = q
    ? stili.filter((s) => `${s.id} ${s.nome} ${s.famiglia ?? ""} ${s.tagline}`.toLowerCase().includes(q))
    : stili;

  const aperte = proposte.filter((p) => p.stato === "aperta");

  return (
    <div className="skl">
      {errore && <div className="mk-errore">{errore}</div>}
      {ok && <div className="adm-ok">{ok}</div>}

      {/* ── Cosa è stato proposto e non ancora deciso ── */}
      {aperte.length > 0 && (
        <div className="panel" style={{ marginTop: 18 }}>
          <div className="panel-head">
            <h3>Proposte in attesa</h3>
            <span className="tk-muted">nate da generazioni reali, non applicate</span>
          </div>
          <div className="skl-proposte">
            {aperte.map((p) => (
              <div className="skl-proposta" key={p.id}>
                <div className="skl-prop-h">
                  <b>{p.slug}</b>
                  <span className="tk-muted">{quandoStr(p.creato_il)}{p.modello ? ` · ${p.modello}` : ""}</span>
                </div>
                <p className="skl-motivo">{p.motivo}</p>
                <div className="skl-evidenza">
                  {Object.entries(p.evidenza ?? {}).filter(([, v]) => v !== null && v !== undefined).map(([k, v]) => (
                    <span key={k}><em>{k.replace(/_/g, " ")}</em> {Array.isArray(v) ? v.length : String(v).slice(0, 60)}</span>
                  ))}
                </div>
                {Object.entries(p.proposta ?? {}).map(([k, v]) => (
                  <div className="skl-diff" key={k}>
                    <span className="skl-campo">{k}</span>
                    <pre>{typeof v === "string" ? v : JSON.stringify(v, null, 2)}</pre>
                  </div>
                ))}
                <div className="skl-azioni">
                  <button className="lp2-cta" disabled={busy === `p${p.id}`}
                    onClick={() => invia({ azione: "proposta_decidi", id: p.id, applica: true }, `p${p.id}`, "Proposta applicata")}>
                    Applica
                  </button>
                  <button className="skl-ghost" disabled={busy === `p${p.id}`}
                    onClick={() => invia({ azione: "proposta_decidi", id: p.id, applica: false }, `p${p.id}`, "Proposta scartata")}>
                    Scarta
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Catalogo</h3>
          <input className="skl-cerca" placeholder="cerca uno stile…" value={filtro}
            onChange={(e) => setFiltro(e.target.value)} />
        </div>

        <div className="skl-lista">
          {visibili.map((s) => {
            const u = usi[s.id] ?? { progetti: 0, generazioni: 0, fallite: 0 };
            const storia = s.rowId ? (versioni[s.rowId] ?? []) : [];
            const su = aperto === s.id;
            return (
              <div className={`skl-riga${su ? " su" : ""}${s.attivo === false ? " spenta" : ""}`} key={s.id}>
                <button className="skl-testa" onClick={() => setAperto(su ? null : s.id)}>
                  <span className="skl-icon">{s.icon}</span>
                  <span className="skl-nome">
                    <b>{s.nome}</b>
                    <em>{s.tagline}</em>
                  </span>
                  <span className={`skl-fonte ${s.fonte}`}>
                    {s.fonte === "catalogo" ? "di serie" : `tua · v${s.versione ?? 1}`}
                  </span>
                  <span className="skl-uso">
                    {u.progetti} progetti · {u.generazioni} generazioni
                    {u.fallite > 0 && <b className="tk-bad"> · {u.fallite} fallite</b>}
                  </span>
                  <span className="skl-chevron">{su ? "−" : "+"}</span>
                </button>

                {su && (
                  <div className="skl-corpo">
                    <form onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      invia({
                        azione: "salva", slug: s.id,
                        nome: f.get("nome"), tagline: f.get("tagline"), quando: f.get("quando"),
                        immagine: f.get("immagine"), video: f.get("video"),
                        fisicita: f.get("fisicita"), camera: f.get("camera"),
                        errori: testoACoppie(String(f.get("errori") ?? "")),
                        note: f.get("note"),
                      }, `s${s.id}`, "Stile salvato — la versione precedente è nello storico");
                    }}>
                      <div className="skl-due">
                        <label><span>Nome</span><input name="nome" defaultValue={s.nome} /></label>
                        <label><span>In una riga</span><input name="tagline" defaultValue={s.tagline} /></label>
                      </div>
                      <label><span>Quando conviene</span><input name="quando" defaultValue={s.quando} /></label>

                      <label>
                        <span>Blocco immagine — apre ogni prompt, verbatim</span>
                        <textarea name="immagine" rows={7} defaultValue={s.immagine} />
                      </label>
                      <label>
                        <span>Blocco video — come si muove questo stile</span>
                        <textarea name="video" rows={5} defaultValue={s.video} />
                      </label>
                      <label>
                        <span>Frase anti-deriva — contro il default del modello</span>
                        <textarea name="fisicita" rows={2} defaultValue={s.fisicita ?? ""} />
                      </label>
                      <label>
                        <span>Camera</span>
                        <textarea name="camera" rows={2} defaultValue={s.camera ?? ""} />
                      </label>
                      <label>
                        <span>Sintomo → rimedio · uno per riga, separati da «|»</span>
                        <textarea name="errori" rows={5} defaultValue={coppieATesto(s.errori)} />
                      </label>
                      <label><span>Nota interna</span><input name="note" defaultValue={s.note ?? ""} /></label>

                      <div className="skl-azioni">
                        <button className="lp2-cta" type="submit" disabled={busy === `s${s.id}`}>
                          {busy === `s${s.id}` ? "…" : "Salva"}
                        </button>
                        <button className="skl-ghost" type="button" disabled={busy === `s${s.id}`}
                          onClick={() => invia({ azione: "salva", slug: s.id, attivo: s.attivo === false }, `s${s.id}`,
                            s.attivo === false ? "Stile riacceso" : "Stile spento — i progetti che lo usano tornano al catalogo")}>
                          {s.attivo === false ? "Riaccendi" : "Spegni"}
                        </button>
                        <button className="skl-ghost" type="button" onClick={() => setCopia(copia === s.id ? null : s.id)}>
                          Copia in una nuova skill
                        </button>
                        <button className="skl-ghost" type="button" onClick={() => setOsserva(osserva === s.id ? null : s.id)}>
                          Fai migliorare
                        </button>
                      </div>
                    </form>

                    {s.moto && s.moto.length > 0 && (
                      <div className="skl-moto">
                        <span className="skl-campo">movimenti che regge</span>
                        {s.moto.map((m, i) => (
                          <span key={i} className={`skl-mossa ${m.resa}`}>{m.mossa}</span>
                        ))}
                      </div>
                    )}

                    {copia === s.id && (
                      <form className="skl-sotto" onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        invia({ azione: "duplica", slug: s.id, nuovo_slug: f.get("nuovo_slug"), nome: f.get("nome") },
                          `c${s.id}`, "Copia creata: ora è una skill a sé").then((j) => { if (j) setCopia(null); });
                      }}>
                        <b>Copia da «{s.nome}»</b>
                        <p className="tk-muted">
                          Parte identica e poi diverge. Serve quando vuoi una variante senza
                          rischiare quella che sta già girando nelle campagne.
                        </p>
                        <div className="skl-due">
                          <label><span>Identificativo</span><input name="nuovo_slug" required placeholder="paper-notturno" /></label>
                          <label><span>Nome</span><input name="nome" defaultValue={`${s.nome} (copia)`} /></label>
                        </div>
                        <button className="lp2-cta" type="submit" disabled={busy === `c${s.id}`}>
                          {busy === `c${s.id}` ? "…" : "Crea la copia"}
                        </button>
                      </form>
                    )}

                    {osserva === s.id && (
                      <form className="skl-sotto" onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        invia({ azione: "migliora", slug: s.id, osservazione: f.get("osservazione") },
                          `m${s.id}`, "Proposta pronta, in cima alla pagina");
                      }}>
                        <b>Fai migliorare questa skill</b>
                        <p className="tk-muted">
                          Legge le {u.generazioni} generazioni fatte con questo stile
                          {u.fallite > 0 ? `, ${u.fallite} delle quali fallite,` : ""} e propone una
                          revisione mirata. Non applica niente: la proposta resta in attesa.
                        </p>
                        <label>
                          <span>Cosa hai visto tu (facoltativo, ma vale più dei log)</span>
                          <textarea name="osservazione" rows={3}
                            placeholder="dalla quinta clip il materiale diventa lucido e il volto cambia" />
                        </label>
                        <button className="lp2-cta" type="submit" disabled={busy === `m${s.id}`}>
                          {busy === `m${s.id}` ? "Sto leggendo le generazioni…" : "Proponi una revisione"}
                        </button>
                      </form>
                    )}

                    {storia.length > 0 && (
                      <div className="skl-storia">
                        <span className="skl-campo">com&apos;era prima</span>
                        {storia.map((v) => (
                          <div className="skl-versione" key={v.id}>
                            <b>v{v.versione}</b>
                            <span className="tk-muted">{quandoStr(v.creato_il)} · {v.autore ?? "—"}</span>
                            <em>{v.motivo ?? ""}</em>
                            <button className="skl-ghost" disabled={busy === `r${v.id}`}
                              onClick={() => invia({ azione: "ripristina", style_id: v.style_id, versione: v.versione },
                                `r${v.id}`, `Tornata alla v${v.versione}`)}>
                              Ripristina
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {!visibili.length && <p className="tk-muted">Nessuno stile con questo nome.</p>}
        </div>
      </div>
    </div>
  );
}
