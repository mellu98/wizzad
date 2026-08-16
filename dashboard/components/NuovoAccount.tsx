"use client";

// Il modulo di nascita di un tenant, in plancia.
//
// Un account nuovo nasce completo o non nasce: riga in accounts, tetto AI
// dichiarato, catalogo modelli seminato, e — con l'email del titolare —
// posto e identità con password generata. La password si vede UNA volta,
// qui: non viene salvata da nessuna parte, si consegna al cliente adesso.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LINGUE } from "@/lib/lingue";

const slugDi = (nome: string) =>
  nome.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);

type Esito = { brand: string; email?: string; password?: string; nota?: string };

export default function NuovoAccount() {
  const router = useRouter();
  const [aperto, setAperto] = useState(false);
  const [nome, setNome] = useState("");
  const [slug, setSlug] = useState("");
  const [slugToccato, setSlugToccato] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [esito, setEsito] = useState<Esito | null>(null);

  async function crea(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
    setBusy(true); setErrore(null); setEsito(null);
    try {
      const r = await fetch("/api/admin/account", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          azione: "crea", brand: slug, name: nome,
          plan: f.plan, monthly_price: f.monthly_price, tetto: f.tetto, lingua: f.lingua,
          email: f.email, accesso: f.accesso === "on",
        }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Creazione non riuscita"); return; }
      setEsito({ brand: j.brand, email: j.email, password: j.password, nota: j.nota });
      setNome(""); setSlug(""); setSlugToccato(false);
      router.refresh();
    } catch (err) { setErrore((err as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="panel" style={{ marginBottom: 18 }}>
      <div className="panel-head">
        <h3>Nuovo account</h3>
        <span className="tk-muted">nasce completo: tetto dichiarato, catalogo seminato, titolare dentro</span>
        <button className="tk-btn adm-nuovo-toggle" type="button" onClick={() => setAperto((a) => !a)}>
          {aperto ? "chiudi ▴" : "＋ nuovo tenant"}
        </button>
      </div>

      {/* La password generata: si vede QUI e ora, poi sparisce. */}
      {esito && (
        <div className="adm-cred">
          <b>Account «{esito.brand}» creato.</b>{" "}
          <Link className="day-link" href={`/admin/account/${esito.brand}`}>gestisci →</Link>
          {esito.email && (
            <p>
              Accesso: <code>{esito.email}</code>
              {esito.password && <> · password <code>{esito.password}</code></>}
            </p>
          )}
          {esito.nota && <p className="tk-muted">{esito.nota}</p>}
        </div>
      )}
      {errore && <div className="mk-errore">{errore}</div>}

      {aperto && (
        <div className="adm-blocco" style={{ marginTop: 4 }}>
          <form onSubmit={crea}>
            <div className="mk-riga-campi">
              <label style={{ gridColumn: "span 2" }}><span>Nome</span>
                <input value={nome} required placeholder="es. ONYX · Anti-russamento"
                  onChange={(e) => { setNome(e.target.value); if (!slugToccato) setSlug(slugDi(e.target.value)); }} /></label>
              <label><span>Slug (brand)</span>
                <input value={slug} required pattern="[a-z0-9][a-z0-9_-]{1,23}"
                  title="minuscole, numeri, - e _ (2–24 caratteri)"
                  onChange={(e) => { setSlugToccato(true); setSlug(e.target.value.toLowerCase()); }} /></label>
              <label><span>Piano</span>
                <select name="plan" defaultValue="pro">
                  <option value="pro">pro — tutto</option>
                  <option value="ads_ai">ads_ai — solo fabbrica</option>
                  <option value="dev">dev — beta tester</option>
                  <option value="base">base</option>
                </select></label>
              <label><span>Canone €/mese</span>
                <input name="monthly_price" type="number" step="1" min={0} defaultValue={0} /></label>
              <label><span>Tetto AI €/giorno</span>
                <input name="tetto" type="number" step="1" min={0} defaultValue={0} /></label>
              <label><span>Lingua contenuti</span>
                <select name="lingua" defaultValue="it">
                  {LINGUE.map((l) => <option key={l.id} value={l.id}>{l.bandiera} {l.nome}</option>)}
                </select></label>
              <label style={{ gridColumn: "span 2" }}><span>Email titolare</span>
                <input name="email" type="email" placeholder="titolare@brand.it (facoltativa)" /></label>
            </div>
            <label className="adm-check">
              <input type="checkbox" name="accesso" defaultChecked />
              <span>crea anche l&apos;accesso: identità e password generata, mostrata una volta sola</span>
            </label>
            <div className="adm-nuovo-go">
              <button className="lp2-cta" disabled={busy || !slug || !nome}>
                {busy ? "Creo…" : "Crea l'account"}
              </button>
              <p className="tk-muted">
                Zero sul tetto = fermo, ma dichiarato. Limiti, pagamento e altre persone
                si gestiscono poi dalla sua scheda.
              </p>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
