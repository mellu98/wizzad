import Link from "next/link";
import { leggiMercato, forbice, inEuro, eta, nomeCategoria, CATEGORIE, USD_EUR } from "@/lib/mercato";
import MercatoAzioni from "@/components/MercatoAzioni";

export const dynamic = "force-dynamic";

export const metadata = { title: "Mercato — Superadmin" };

// Il quadro del mercato, in una schermata.
//
// Serve a tre decisioni, e a nient'altro: quanto far pagare, dove NON andare,
// e cosa dire in pagina di vendita che gli altri non possono dire. Ogni riga
// porta la fonte e la data: un prezzo di questo settore invecchia in un
// trimestre, e una scheda vecchia va marcata, non creduta.

const soldi = (v: number | null, valuta = "EUR") =>
  v === null || v === undefined
    ? "—"
    : new Intl.NumberFormat("it-IT", { style: "currency", currency: valuta, maximumFractionDigits: 0 }).format(v);

const OVERLAP: Record<string, string> = { diretto: "diretto", parziale: "parziale", adiacente: "adiacente" };

export default async function MercatoPage() {
  const { competitors, noi, movimenti, lezioni, snapshots, errore } = await leggiMercato();

  if (errore) {
    return (
      <div className="adm">
        <div className="topbar">
          <div className="breadcrumb"><Link href="/admin">Superadmin</Link><span className="cur">Mercato</span></div>
        </div>
        <div className="panel"><p className="sim-note">Errore leggendo il mercato: {errore}</p></div>
      </div>
    );
  }

  const altri = competitors.filter((c) => !c.noi && c.attivo);
  const diretti = altri.filter((c) => c.overlap === "diretto");
  const italia = altri.filter((c) => c.mercato === "italia");
  const daRiverificare = altri.filter((c) => (eta(c.verificato_il) ?? 999) > 90);

  // Le tre forbici che decidono i nostri tre prezzi.
  const fCreative = forbice(competitors, "creative_ai");
  const fAnalytics = forbice(competitors, "analytics");
  const fCommunity = forbice(competitors, "community");

  const nostroPrezzo = inEuro(noi?.prezzo_da ?? null, noi?.valuta ?? "EUR");

  // Dove cade il nostro prezzo dentro la forbice del creativo AI: è il numero
  // che dice se c'è spazio sopra o se stiamo già in cima.
  const posizione =
    nostroPrezzo !== null && fCreative.min !== null && fCreative.max !== null && fCreative.max > fCreative.min
      ? Math.round(((nostroPrezzo - fCreative.min) / (fCreative.max - fCreative.min)) * 100)
      : null;

  const perCategoria = CATEGORIE.map((cat) => ({
    ...cat,
    righe: altri.filter((c) => c.categoria === cat.id),
    f: forbice(competitors, cat.id),
  })).filter((c) => c.righe.length);

  const ultimaVerifica = altri
    .map((c) => c.verificato_il)
    .filter(Boolean)
    .sort()
    .reverse()[0];

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb">
          <span>⌂</span><Link href="/admin">Superadmin</Link><span className="cur">Mercato</span>
        </div>
        <Link className="day-link" href="/panoramica">← Torna a Jarvis</Link>
      </div>

      <div className="hm-hero">
        <div className="hm-greet">Chi c&apos;è, quanto costa, quanto pesa</div>
        <h1 className="hm-titolo">Il mercato</h1>
        <p className="hm-sub">
          {altri.length} concorrenti tracciati, {diretti.length} in sovrapposizione diretta.
          Ultima verifica {ultimaVerifica ?? "—"}. Cambio dichiarato per i confronti: 1 USD = {USD_EUR} EUR.
          Ogni riga porta la fonte: un prezzo senza fonte è un&apos;opinione.
        </p>
      </div>

      {/* ── I numeri che decidono il nostro prezzo ─────────────────── */}
      <section>
        <div className="kpis">
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
            <div className="head"><span className="label">Software creativo AI · ingresso</span></div>
            <div className="value">{soldi(fCreative.mediana)}</div>
            <div className="detail">
              mediana su {fCreative.quanti} · forbice {soldi(fCreative.min)}–{soldi(fCreative.max)}
            </div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
            <div className="head"><span className="label">Il nostro ingresso</span></div>
            <div className="value">{soldi(nostroPrezzo)}</div>
            <div className="detail">
              {posizione === null ? "posizione non calcolabile" : `al ${posizione}% della forbice di categoria`}
            </div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
            <div className="head"><span className="label">Analitica ecommerce · pavimento</span></div>
            <div className="value">{soldi(fAnalytics.min)}</div>
            <div className="detail">
              {fAnalytics.quanti} rilevati · il nostro add-on sta a 79 €
            </div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-4)" }}>
            <div className="head"><span className="label">Concorrenti italiani diretti</span></div>
            <div className="value">{italia.filter((c) => c.overlap === "diretto").length}</div>
            <div className="detail">{italia.length} soggetti italiani, nessuno sullo stesso campo</div>
          </div>
        </div>
      </section>

      {/* ── Dove siamo, in una riga ─────────────────────────────────── */}
      <section style={{ marginTop: 18 }}>
        <div className="panel">
          <div className="panel-head"><h3>Dove cade il nostro prezzo</h3></div>
          {[
            { nome: "Software creativo AI", f: fCreative, nostro: nostroPrezzo, nota: "il campo dove giochiamo" },
            { nome: "Analitica ecommerce", f: fAnalytics, nostro: 79, nota: "il nostro add-on" },
            { nome: "Community e metodo", f: fCommunity, nostro: 149, nota: "il Lab, se lo lanci" },
          ].map(({ nome, f, nostro, nota }) => {
            const min = f.min ?? 0;
            const max = f.max ?? Math.max(nostro ?? 0, 1);
            const pos = (v: number) => Math.max(0, Math.min(100, ((v - min) / Math.max(1, max - min)) * 100));
            return (
              <div className="mk-barra" key={nome}>
                <div className="mk-barra-cap">
                  <b>{nome}</b>
                  <em>{nota} · {f.quanti} concorrenti, {f.diretti} diretti</em>
                </div>
                <div className="mk-scala">
                  <span className="mk-riga" />
                  {f.mediana !== null && (
                    <span className="mk-punto mediana" style={{ left: `${pos(f.mediana)}%` }} title={`mediana ${soldi(f.mediana)}`} />
                  )}
                  {nostro !== null && (
                    <span className="mk-punto noi" style={{ left: `${pos(nostro)}%` }} title={`noi ${soldi(nostro)}`}>
                      <em>{soldi(nostro)}</em>
                    </span>
                  )}
                </div>
                <div className="mk-estremi">
                  <span>{soldi(f.min)}</span>
                  <span>mediana {soldi(f.mediana)}</span>
                  <span>{soldi(f.max)}</span>
                </div>
              </div>
            );
          })}
          <p className="sim-note">
            I valori sono normalizzati in euro al cambio dichiarato sopra, e usano il prezzo
            d&apos;<b>ingresso</b> di ciascuno: è il numero che il cliente confronta prima di
            chiedere un preventivo.
          </p>
        </div>
      </section>

      {/* ── Le schede, per categoria ────────────────────────────────── */}
      {perCategoria.map((cat) => (
        <section style={{ marginTop: 18 }} key={cat.id}>
          <div className="panel">
            <div className="panel-head">
              <h3>{cat.nome}</h3>
              <span className="tk-muted">
                {cat.spiega} · {cat.f.quanti} soggetti · ingresso {soldi(cat.f.min)}–{soldi(cat.f.max)}
                {cat.f.minacciaMedia !== null && ` · minaccia media ${cat.f.minacciaMedia}/5`}
              </span>
            </div>
            <div className="mk-schede">
              {cat.righe.map((c) => {
                const giorni = eta(c.verificato_il);
                const vecchia = (giorni ?? 999) > 90;
                return (
                  <article className={`mk-scheda m${c.minaccia}`} key={c.slug}>
                    <header>
                      <b>{c.nome}</b>
                      <span className={`mk-tag ${c.overlap}`}>{OVERLAP[c.overlap] ?? c.overlap}</span>
                      <span className="mk-minaccia" title="minaccia da 1 a 5">
                        {"●".repeat(c.minaccia)}<i>{"●".repeat(5 - c.minaccia)}</i>
                      </span>
                    </header>
                    <p className="mk-desc">{c.descrizione}</p>
                    <div className="mk-prezzo">
                      <b>{soldi(c.prezzo_da, c.valuta)}{c.prezzo_a ? `–${soldi(c.prezzo_a, c.valuta)}` : ""}</b>
                      <span>/mese{c.valuta !== "EUR" && c.prezzo_da ? ` · ≈ ${soldi(inEuro(c.prezzo_da, c.valuta))}` : ""}</span>
                    </div>
                    {c.prezzo_note && <p className="mk-note">{c.prezzo_note}</p>}
                    <dl className="mk-dl">
                      {c.forza && <><dt>Forza</dt><dd>{c.forza}</dd></>}
                      {c.debolezza && <><dt>Dove non arriva</dt><dd>{c.debolezza}</dd></>}
                      {c.modello && <><dt>Come monetizza</dt><dd>{c.modello}</dd></>}
                      {c.pubblico && <><dt>A chi vende</dt><dd>{c.pubblico}</dd></>}
                    </dl>
                    {c.cosa_impariamo && <p className="mk-impariamo">→ {c.cosa_impariamo}</p>}
                    <footer>
                      {c.sito && <a href={c.sito} target="_blank" rel="noreferrer">sito ↗</a>}
                      {c.fonte_url && <a href={c.fonte_url} target="_blank" rel="noreferrer">fonte ↗</a>}
                      <span className={vecchia ? "mk-vecchia" : "tk-muted"}>
                        {c.verificato_il ? `verificato ${c.verificato_il}${vecchia ? " · da riguardare" : ""}` : "mai verificato"}
                      </span>
                      <span className="mk-mercato">{c.mercato}</span>
                    </footer>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      ))}

      {/* ── Movimenti ───────────────────────────────────────────────── */}
      <section style={{ marginTop: 18 }}>
        <div className="panel">
          <div className="panel-head">
            <h3>Movimenti</h3>
            <span className="tk-muted">l&apos;ultima rilevazione di ciascuno, e come è cambiata</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Chi</th><th>Rilevato</th>
                  <th style={{ textAlign: "right" }}>Prezzo</th>
                  <th style={{ textAlign: "right" }}>Var.</th>
                  <th style={{ textAlign: "right" }}>Membri</th>
                  <th style={{ textAlign: "right" }}>Var.</th>
                  <th>Nota</th>
                </tr>
              </thead>
              <tbody>
                {movimenti.map((m) => (
                  <tr key={m.competitor_id}>
                    <td><b>{m.nome}</b> <span className="tk-muted">· {nomeCategoria(m.categoria)}</span></td>
                    <td className="tk-muted">{m.rilevato_il}</td>
                    <td style={{ textAlign: "right" }}>{m.prezzo_da ?? "—"}</td>
                    <td style={{ textAlign: "right" }} className={m.prezzo_var_pct && m.prezzo_var_pct > 0 ? "num-bad" : "num-good"}>
                      {m.prezzo_var_pct === null ? "—" : `${m.prezzo_var_pct > 0 ? "+" : ""}${m.prezzo_var_pct}%`}
                    </td>
                    <td style={{ textAlign: "right" }}>{m.membri ?? "—"}</td>
                    <td style={{ textAlign: "right" }}>
                      {m.membri_var_pct === null ? "—" : `${m.membri_var_pct > 0 ? "+" : ""}${m.membri_var_pct}%`}
                    </td>
                    <td className="tk-muted">{m.nota}</td>
                  </tr>
                ))}
                {!movimenti.length && (
                  <tr><td colSpan={7} className="tk-muted">Nessuna rilevazione ancora.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="sim-note">
            Una sola rilevazione per soggetto non dice niente: la colonna variazione si
            popola dalla seconda in poi. Aggiungerne una al mese è il lavoro minimo perché
            questa pagina resti vera — {daRiverificare.length > 0
              ? `oggi ${daRiverificare.length} schede hanno più di 90 giorni.`
              : "oggi nessuna scheda è più vecchia di 90 giorni."}
          </p>
        </div>
      </section>

      {/* ── Lezioni e decisioni ─────────────────────────────────────── */}
      <section style={{ marginTop: 18 }}>
        <div className="panel">
          <div className="panel-head">
            <h3>Cosa ne facciamo</h3>
            <span className="tk-muted">l&apos;evidenza, la decisione, e se è stata applicata</span>
          </div>
          <MercatoAzioni
            competitors={competitors.map((c) => ({ id: c.id, nome: c.nome, slug: c.slug }))}
            lezioni={lezioni}
            snapshotOggi={snapshots.filter((s) => s.rilevato_il === new Date().toISOString().slice(0, 10)).length}
          />
        </div>
      </section>
    </div>
  );
}
