import Link from "next/link";
import AdminNav from "@/components/AdminNav";
import UtilizzoConsole from "@/components/UtilizzoConsole";
import { leggiUtilizzo } from "@/lib/utilizzo";

export const dynamic = "force-dynamic";

export const metadata = { title: "Utilizzo — Superadmin" };

// L'utilizzo della piattaforma, e quanto ci guadagni sopra.
//
// La forma è quella che serve a decidere: in alto **quanto è uscito e quanto
// è rientrato**, sotto il consumo giorno per giorno, poi chi consuma e con
// quale margine, poi su quali motori se ne va.
//
// La differenza con una pagina di consumo qualsiasi è che qui ci sono due
// prezzi, non uno: quello a cui compriamo il valore e quello a cui lo
// vendiamo. Il ricarico vive in mezzo, e non è scritto da nessuna parte —
// si ricalcola, perché cambia a ogni ricarica del pool e a ogni ritocco del
// listino.

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const eur0 = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const pct = (v: number | null) => (v === null ? "—" : `${(v * 100).toFixed(0)}%`);
const gg = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("it-IT", { day: "numeric", month: "short" });

// Cinque colori, poi si ricomincia: oltre cinque serie in una barra impilata
// non si distinguono comunque, e il resto sta nella tabella qui sotto.
const COLORI = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)", "var(--series-5, var(--accent))"];

export default async function UtilizzoPage({ searchParams }: { searchParams: Promise<{ g?: string }> }) {
  const { g } = await searchParams;
  const u = await leggiUtilizzo(Number(g) || 30);

  if (u.errore) {
    return (
      <div className="adm">
        <AdminNav />
        <div className="panel"><p className="sim-note">Errore leggendo l&apos;utilizzo: {u.errore}</p></div>
      </div>
    );
  }

  const massimo = Math.max(...u.serie.map((s) => s.tot), 0.0001);
  // I brand che finiscono nella legenda: i primi cinque per consumo, gli altri
  // impilati insieme come «altri».
  const inLegenda = u.accounts.filter((a) => a.valore > 0).slice(0, 5).map((a) => a.brand);
  const coloreDi = (b: string) => {
    const i = inLegenda.indexOf(b);
    return i >= 0 ? COLORI[i] : "var(--border-strong)";
  };
  const nomeDi = Object.fromEntries(u.accounts.map((a) => [a.brand, a.name]));

  const scoperto = u.impegnato - u.poolResiduo;
  const alTetto = u.accounts.filter((a) => a.piccoSulTetto !== null && a.piccoSulTetto >= 0.9);
  const aSecco = u.accounts.filter((a) => a.giorniAlSaldoZero !== null && a.giorniAlSaldoZero <= 7);

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb">
          <span>⌂</span><Link href="/admin">Superadmin</Link><span className="cur">Utilizzo</span>
        </div>
      </div>
      <AdminNav />

      <div className="hm-hero">
        <div className="hm-greet">consumo · ricarico · crediti</div>
        <h1 className="hm-titolo">Utilizzo</h1>
        <p className="hm-sub">
          Quanto la piattaforma ha generato negli ultimi {u.giorni} giorni, quanto è costato a
          noi e quanto l&apos;hanno pagato i clienti. I tetti giornalieri si azzerano a
          mezzanotte, ora di Roma; il saldo no — quello limita il <b>totale</b>, il tetto
          limita la <b>velocità</b>.
        </p>
        <div className="ut-periodo">
          {[7, 30, 90].map((n) => (
            <Link key={n} href={`/admin/utilizzo?g=${n}`} className={u.giorni === n ? "on" : ""}>
              {n} giorni
            </Link>
          ))}
        </div>
      </div>

      <section>
        <div className="kpis">
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
            <div className="head"><span className="label">Valore generato</span></div>
            <div className="value">{eur.format(u.totale.valore)}</div>
            <div className="detail">
              {u.generazioni} generazioni consolidate · solo chi gira sul nostro pool
            </div>
            {u.stimato > 0 && (
              <div className="detail tk-bad">
                {eur.format(u.stimato)} è stima, non costo confermato dal fornitore
              </div>
            )}
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
            <div className="head"><span className="label">Costato a noi</span></div>
            <div className="value">{u.totale.costo === null ? "—" : eur.format(u.totale.costo)}</div>
            <div className="detail">
              {u.costoUnitario === null
                ? "nessuna ricarica del pool: senza, il costo non è calcolabile"
                : `${eur.format(u.costoUnitario)} per euro di generazione`}
            </div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: (u.totale.ricarico ?? 0) >= 0 ? "var(--good)" : "var(--bad)" }}>
            <div className="head"><span className="label">Ricarico</span></div>
            <div className="value">{u.totale.ricarico === null ? "—" : eur.format(u.totale.ricarico)}</div>
            <div className="detail">
              {u.totale.ricaricoPct === null
                ? "serve sia il prezzo d'acquisto sia quello di vendita"
                : `${pct(u.totale.ricaricoPct)} sul costo · venduto a ${u.prezzoMedio === null ? "—" : eur.format(u.prezzoMedio)}/€`}
            </div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: scoperto > 0 ? "var(--bad)" : "var(--series-4)" }}>
            <div className="head"><span className="label">Pool residuo</span></div>
            <div className="value">{eur0.format(u.poolResiduo)}</div>
            <div className="detail">
              {scoperto > 0
                ? `scoperto di ${eur.format(scoperto)}: venduto più di quanto comprato`
                : `copre i ${eur.format(u.impegnato)} già venduti e non consumati`}
            </div>
          </div>
        </div>
      </section>

      {(alTetto.length > 0 || aSecco.length > 0) && (
        <div className="panel ut-avvisi" style={{ marginTop: 18 }}>
          {alTetto.map((a) => (
            <p key={`t${a.brand}`}>
              <b>{a.name}</b> ha toccato il tetto giornaliero il {gg(a.picco!.day)}
              ({eur.format(a.picco!.valore)} su {eur.format(a.tetto!)}): quel giorno ha smesso
              di generare per il limite, non per scelta.
            </p>
          ))}
          {aSecco.map((a) => (
            <p key={`s${a.brand}`}>
              <b>{a.name}</b> finisce i crediti fra {a.giorniAlSaldoZero} giorni a questo ritmo
              ({eur.format(a.media)} al giorno, saldo {eur.format(a.saldo ?? 0)}).
            </p>
          ))}
        </div>
      )}

      {/* ── Il consumo giorno per giorno ────────────────────────────────── */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Giorno per giorno</h3>
          <span className="tk-muted">
            picco {eur.format(massimo)} · media {eur.format(u.serie.reduce((t, s) => t + s.tot, 0) / Math.max(1, u.serie.length))} al giorno
          </span>
        </div>
        <div className="ut-grafico" style={{ ["--n" as string]: String(u.serie.length) }}>
          {u.serie.map((s) => (
            <div className="ut-col" key={s.day} title={`${gg(s.day)} · ${eur.format(s.tot)}`}>
              <span className="ut-barra" style={{ height: `${(s.tot / massimo) * 100}%` }}>
                {Object.entries(s.per)
                  .sort((a, b) => b[1] - a[1])
                  .map(([brand, v]) => (
                    <i key={brand}
                      style={{ height: `${(v / s.tot) * 100}%`, background: coloreDi(brand) }}
                      title={`${nomeDi[brand] ?? brand}: ${eur.format(v)}`} />
                  ))}
              </span>
              <em>{new Date(s.day + "T00:00:00Z").getUTCDate()}</em>
            </div>
          ))}
        </div>
        <div className="ut-legenda">
          {inLegenda.map((b, i) => (
            <span key={b}><i style={{ background: COLORI[i] }} />{nomeDi[b] ?? b}</span>
          ))}
          {u.accounts.filter((a) => a.valore > 0).length > inLegenda.length && (
            <span><i style={{ background: "var(--border-strong)" }} />altri</span>
          )}
        </div>
        <p className="sim-note">
          Entrano solo le generazioni <b>consolidate</b>: una prenotazione rilasciata perché il
          job è fallito non è spesa, e contarla gonfierebbe il consumo di chi ha avuto errori.
          {u.stimato > 0 && (
            <> Di quelle consolidate, {eur.format(u.stimato)} sono la <b>stima</b> con cui erano
            state prenotate: il fornitore non ha mai confermato il costo reale. È il numero
            migliore che abbiamo, non è il numero vero, e finché resta alto anche il ricarico
            qui sopra è una stima.</>
          )}
        </p>
      </div>

      {/* ── I motori: dove se ne va il valore ───────────────────────────── */}
      {u.motori.length > 0 && (
        <div className="panel" style={{ marginTop: 18 }}>
          <div className="panel-head">
            <h3>Su quali motori</h3>
            <span className="tk-muted">il valore consumato per modello, come «per modello» altrove</span>
          </div>
          <div className="ut-motori">
            {u.motori.slice(0, 10).map((m) => (
              <div className="ut-motore" key={m.chiave}>
                <div className="ut-motore-t">
                  <b>{m.label ?? m.kind}</b>
                  <em>{m.provider} · {m.generazioni} {m.generazioni === 1 ? "generazione" : "generazioni"}</em>
                </div>
                <div className="ut-motore-b"><span style={{ width: `${m.quota * 100}%` }} /></div>
                <span className="ut-motore-v">{eur.format(m.valore)} <em>{pct(m.quota)}</em></span>
              </div>
            ))}
          </div>
          <p className="sim-note">
            Il modello non sta nel codice ma in <code>ai_models</code>: le righe senza etichetta
            sono generazioni fatte prima che quel motore fosse a catalogo, e restano contate.
          </p>
        </div>
      )}

      <UtilizzoConsole
        accounts={u.accounts}
        movimenti={u.movimenti}
        giorni={u.giorni}
        costoUnitario={u.costoUnitario}
        prezzoMedio={u.prezzoMedio}
      />
    </div>
  );
}
