"use client";

// Le tre leve che un cliente muove sul proprio account: come si chiama, quanti
// brand tiene, chi ci lavora.
//
// Il prezzo di una posizione in più è scritto **sul bottone**, non in una nota
// sotto. Aggiungere un brand cambia la fattura, e una cosa che cambia la
// fattura non si scopre dopo averla fatta.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";

type Posizione = { brand: string; name: string; principale: boolean; status: string };
type Membro = { id: number; email: string; role: string; brand: string };

const eur = (v: number) => new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" }).format(v);

export default function ContoAzioni({
  brand, nome, proprietario, posizioni, membri, prezzoPosizione, incluse, maxUtenti, mioIndirizzo,
}: {
  brand: string; nome: string; proprietario: boolean;
  posizioni: Posizione[]; membri: Membro[];
  prezzoPosizione: number; incluse: number; maxUtenti: number; mioIndirizzo: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [nuovo, setNuovo] = useState(false);
  const t = useT();

  async function invia(corpo: Record<string, unknown>, chiave: string, fallback: string) {
    setBusy(chiave); setErrore(null); setOk(null);
    try {
      const r = await fetch("/api/account", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Operazione non riuscita"); return false; }
      setOk(j.nota ?? fallback);
      router.refresh();
      return true;
    } catch (e) { setErrore((e as Error).message); return false; }
    finally { setBusy(null); }
  }

  const campi = (f: HTMLFormElement) => Object.fromEntries(new FormData(f).entries()) as Record<string, string>;
  // Quanto costerebbe la PROSSIMA posizione: zero finché ci sono incluse libere.
  const costoProssima = posizioni.length + 1 > incluse ? prezzoPosizione : 0;
  const pieno = membri.length >= maxUtenti;

  return (
    <div className="cnt">
      {errore && <div className="mk-errore">{errore}</div>}
      {ok && <div className="adm-ok">{ok}</div>}

      <div className="cnt-due">
        {/* ── I brand ── */}
        <div className="panel">
          <div className="panel-head">
            <h3>{t("I tuoi brand")}</h3>
            <span className="tk-muted">{incluse} inclusi nel piano</span>
          </div>

          <div className="inv-lista">
            {posizioni.map((p) => (
              <div className="inv-riga" key={p.brand}>
                <span>
                  <b>{p.name}</b>
                  <em className="tk-muted"> · {p.brand}</em>
                  {p.principale && <span className="adm-pill good">{t("principale")}</span>}
                </span>
                {p.status !== "active" && <span className="adm-pill bad">{p.status}</span>}
                {proprietario && !p.principale && p.status === "active" && (
                  <button className="skl-ghost" disabled={busy === `p${p.brand}`}
                    onClick={() => invia({ azione: "posizione_rimuovi", brand: p.brand }, `p${p.brand}`, "Posizione chiusa")}>
                    {t("Chiudi")}
                  </button>
                )}
              </div>
            ))}
          </div>

          {proprietario ? (
            <>
              <button className="lp2-cta" style={{ marginTop: 12 }} onClick={() => setNuovo(!nuovo)}>
                {nuovo ? "Annulla" : costoProssima > 0
                  ? `Aggiungi un brand · +${eur(costoProssima)} al mese`
                  : "Aggiungi un brand · incluso"}
              </button>
              {nuovo && (
                <form className="skl-sotto" style={{ marginTop: 10 }} onSubmit={(e) => {
                  e.preventDefault();
                  invia({ azione: "posizione_aggiungi", ...campi(e.currentTarget) }, "new", "Brand aggiunto")
                    .then((esito) => { if (esito) setNuovo(false); });
                }}>
                  <b>Un brand in più</b>
                  <p className="tk-muted">
                    Ha i suoi ordini, le sue creative e la sua Bibbia, separati da questo. Le
                    chiavi delle integrazioni sono sue: nessun brand ne presta al vicino.
                    {costoProssima > 0
                      ? ` Costa ${eur(costoProssima)} al mese in più, dal prossimo rinnovo.`
                      : " È compreso nel tuo piano: il canone non cambia."}
                  </p>
                  <div className="cre-tre">
                    <label><span>Nome</span><input name="nome" required placeholder="Aurora Skincare" /></label>
                    <label><span>Identificativo (facoltativo)</span><input name="slug" placeholder="aurora" /></label>
                  </div>
                  <button className="lp2-cta" type="submit" disabled={busy === "new"}>
                    {busy === "new" ? "…" : costoProssima > 0 ? `Aggiungi per ${eur(costoProssima)}/mese` : "Aggiungi"}
                  </button>
                </form>
              )}
            </>
          ) : (
            <p className="tk-muted" style={{ fontSize: 12, marginTop: 12 }}>
              I brand li gestisce chi possiede l&apos;account.
            </p>
          )}
        </div>

        {/* ── Le persone ── */}
        <div className="panel">
          <div className="panel-head">
            <h3>{t("Chi ci lavora")}</h3>
            <span className="tk-muted">{membri.length} su {maxUtenti}</span>
          </div>

          <div className="inv-lista">
            {membri.map((m) => (
              <div className="inv-riga" key={m.id}>
                <span>
                  {m.email}
                  {m.email.toLowerCase() === mioIndirizzo.toLowerCase() && <em className="tk-muted"> · {t("tu")}</em>}
                </span>
                <em className="tk-muted">{m.role}</em>
                {proprietario && m.email.toLowerCase() !== mioIndirizzo.toLowerCase() && (
                  <button className="skl-ghost" disabled={busy === `m${m.id}`}
                    onClick={() => invia({ azione: "membro_rimuovi", id: m.id }, `m${m.id}`, "Persona rimossa")}>
                    {t("Togli")}
                  </button>
                )}
              </div>
            ))}
          </div>

          {proprietario && (
            <form className="skl-sotto" style={{ marginTop: 12 }} onSubmit={(e) => {
              e.preventDefault();
              const f = campi(e.currentTarget);
              invia({ azione: "membro_aggiungi", email: f.email, brand }, "mem", "Persona aggiunta")
                .then((esito) => { if (esito) e.currentTarget?.reset?.(); });
            }}>
              <b>{t("Invita qualcuno")}</b>
              <p className="tk-muted">
                {pieno
                  ? `Il piano arriva a ${maxUtenti} persone e ci sei già: per aggiungerne altre serve un piano superiore.`
                  : t("Vede lo stesso account e gli stessi brand. Non vede le chiavi in chiaro.")}
              </p>
              <label><span>{t("Email")}</span><input name="email" type="email" required disabled={pieno} /></label>
              <button className="lp2-cta" type="submit" disabled={busy === "mem" || pieno}>
                {busy === "mem" ? "…" : t("Invita")}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* ── Il nome ── */}
      {proprietario && (
        <div className="panel" style={{ marginTop: 18 }}>
          <div className="panel-head"><h3>{t("Nome dell'account")}</h3></div>
          <form className="cnt-riga" onSubmit={(e) => {
            e.preventDefault();
            invia({ azione: "rinomina", brand, ...campi(e.currentTarget) }, "nome", "Nome aggiornato");
          }}>
            <input name="nome" defaultValue={nome} />
            <button className="lp2-cta" type="submit" disabled={busy === "nome"}>
              {busy === "nome" ? "…" : t("Salva")}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
