import Link from "next/link";
import BudgetAI from "@/components/BudgetAI";
import ModelliCatalogo, { type Modello } from "@/components/ModelliCatalogo";
import { listaModelli, resaModelli } from "@/lib/studio/models";
import { statoProvider } from "@/lib/studio/providers";
import { diagnosiStudio } from "@/lib/studio/diagnosi";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import { urlCallback } from "@/lib/studio/callback";
import { tradutt } from "@/lib/i18n/attiva";
import Testata from "@/components/Testata";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });

type Budget = { weekly_cap: number; autonomous: boolean; prenotato: number; speso: number; residuo: number; operazioni: number; inizio: string | null; ancorata: boolean; morde: "tetto" | "saldo"; saldo: number | null };

// I due rubinetti dello Studio nello stesso posto: quanto può spendere oggi e
// con quale motore genera. Erano in due rami diversi del menu, e la domanda
// «perché questa generazione non parte» ha la risposta sempre in uno dei due.
// Le voci del registro Claude, tradotte per chi legge: la fonte è un id
// tecnico, la riga della tabella è una spesa da capire al volo.
const VOCI_CLAUDE: Record<string, string> = {
  "studio-flow-scrivi": "Copy della Lavagna",
  "studio-adatta": "Adatta un riferimento",
  "studio-regie": "Regia delle scene",
  "studio-riscrivi": "Riscrittura per il mercato",
  "studio-traduci": "Traduzione fedele",
  "studio-importa": "Importa script",
  "studio-montaggio": "Montatore AI",
  "studio-variante-regia": "Regia delle varianti",
  "statiche-struttura": "Statiche — lettura riferimento",
  "statiche-copy": "Statiche — copy per lingua",
  "bibbia-landing": "Bibbia dalla landing",
  "clip-momenti": "Clipping — momenti",
  "hermes-chat": "Hermes — chat",
  "hermes-knowledge-analyze": "Hermes — conoscenza",
  "agents-analyst": "Advisor",
  "agente-run": "Agenti — esecuzione task",
  "integrazioni-verifica": "Verifica chiave",
};

export default async function StudioMotoriPage() {
  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();
  const da30 = new Date(Date.now() - 30 * 864e5).toISOString();
  const [budRes, modelli, prov, diag, resa, genRes, usoRes] = await Promise.all([
    supabase.from("v_pool_settimana").select("*").eq("brand", BRAND).maybeSingle(),
    listaModelli(),
    statoProvider(),
    diagnosiStudio(),
    resaModelli(),
    supabase.from("ai_spend").select("kind, status, reserved, actual").eq("brand", BRAND).gte("created_at", da30).limit(5000),
    supabase.from("v_ai_usage_daily").select("action, chiamate, input_tokens, output_tokens, costo_eur, senza_prezzo")
      .eq("brand", BRAND).eq("provider", "claude").gte("giorno", da30.slice(0, 10)),
  ]);

  // Generazioni: due riscontri, mai confusi — la stima prenotata prima di
  // partire e il costo reale confermato dal fornitore. Quanta parte del
  // totale è ancora stima si dichiara, non si nasconde nella somma.
  type Gen = { kind: string; status: string; reserved: number | null; actual: number | null };
  const gen = ((genRes.data as Gen[]) ?? []).filter((r) => r.status === "settled");
  const genPerKind = new Map<string, { n: number; stima: number; reale: number; confermate: number }>();
  for (const r of gen) {
    const g = genPerKind.get(r.kind) ?? { n: 0, stima: 0, reale: 0, confermate: 0 };
    g.n += 1;
    g.stima += Number(r.reserved ?? 0);
    if (r.actual != null && Number(r.actual) > 0) { g.reale += Number(r.actual); g.confermate += 1; }
    genPerKind.set(r.kind, g);
  }
  const genTot = [...genPerKind.values()].reduce(
    (a, g) => ({ n: a.n + g.n, stima: a.stima + g.stima, reale: a.reale + g.reale, confermate: a.confermate + g.confermate }),
    { n: 0, stima: 0, reale: 0, confermate: 0 });

  // Claude: token REALI del provider × listino. Un modello fuori listino
  // produce righe «senza prezzo», contate a parte invece di sommate a zero.
  type Uso = { action: string; chiamate: number; input_tokens: number; output_tokens: number; costo_eur: number | null; senza_prezzo: number };
  const usoPerFonte = new Map<string, { chiamate: number; tokens: number; costo: number; senzaPrezzo: number }>();
  for (const r of ((usoRes.data as Uso[]) ?? [])) {
    const u = usoPerFonte.get(r.action) ?? { chiamate: 0, tokens: 0, costo: 0, senzaPrezzo: 0 };
    u.chiamate += Number(r.chiamate ?? 0);
    u.tokens += Number(r.input_tokens ?? 0) + Number(r.output_tokens ?? 0);
    u.costo += Number(r.costo_eur ?? 0);
    u.senzaPrezzo += Number(r.senza_prezzo ?? 0);
    usoPerFonte.set(r.action, u);
  }
  const vociClaude = [...usoPerFonte.entries()].sort((a, b) => b[1].costo - a[1].costo);
  const claudeTot = vociClaude.reduce(
    (a, [, u]) => ({ chiamate: a.chiamate + u.chiamate, tokens: a.tokens + u.tokens, costo: a.costo + u.costo, senzaPrezzo: a.senzaPrezzo + u.senzaPrezzo }),
    { chiamate: 0, tokens: 0, costo: 0, senzaPrezzo: 0 });

  const b = (budRes.data as Budget | null) ?? { weekly_cap: 0, autonomous: false, prenotato: 0, speso: 0, residuo: 0, operazioni: 0, inizio: null, ancorata: false, morde: "tetto" as const, saldo: null };
  const senzaRif = modelli.filter((m) => m.kind === "image" && m.is_default && !m.ref_field);
  const t = await tradutt();
  const io = await utenteCorrente();
  const collettore = await urlCallback();
  const riconciliatore = collettore?.replace("/callback/kie/", "/callback/riconcilia/") ?? null;

  return (
    <>
      <Testata titolo={t("Motori e budget")} aiuto={<><b>{t("Quanto può spendere, e con che motore")}</b>{" — "}{t("Il tetto è giornaliero, in euro, separato dalla spesa pubblicitaria. Il motore decide costo e resa di ogni generazione. Quando una generazione non parte, la risposta sta in una di queste due sezioni.")} {prov.dettaglio}.</>} />

      {diag.blocchi.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <div className="dg-lista">
            {diag.blocchi.map((x) => (
              <div className={`dg ${x.gravita}`} key={x.titolo}>
                <span className="dg-ic">{x.gravita === "ferma" ? "✕" : "!"}</span>
                <div className="dg-txt">
                  <b>{x.titolo}</b>
                  <p>{x.motivo}</p>
                  <p className="dg-az">{x.azione}</p>
                </div>
                {x.href && <Link className="dg-vai" href={x.href}>Sistema →</Link>}
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className={`panel ${b.weekly_cap > 0 ? "" : "panel-allarme"}`}>
          <div className="panel-head">
            <h3>Budget AI</h3>
            <span className={b.weekly_cap > 0 ? "tk-good" : "tk-bad"}>
              {b.weekly_cap > 0 ? `${eur.format(b.residuo)} disponibili questa settimana` : "fermo"}
            </span>
          </div>
          <p className="sim-note">
            Il sistema <b>prenota prima di spendere</b>: senza capienza il job non parte, e un
            fallimento rilascia la prenotazione — un errore non consuma tetto.
            {b.weekly_cap === 0 && (
              <b> Adesso è a zero: nessuna generazione può partire finché non alzi questo numero.</b>
            )}
          </p>
          <BudgetAI
            cap={b.weekly_cap} autonomous={b.autonomous}
            prenotato={b.prenotato} speso={b.speso} residuo={b.residuo}
            operazioni={b.operazioni}
            inizio={b.inizio} ancorata={b.ancorata} morde={b.morde} saldo={b.saldo}
          />
        </div>
      </section>

      {senzaRif.length > 0 && (
        <div className="error-box" style={{ margin: "18px 0 0" }}>
          <strong>Attenzione:</strong> il modello immagini predefinito non accetta immagini di
          riferimento. Le foto dell&apos;avatar non verrebbero usate e il volto cambierebbe a ogni
          scena — per questo lo Studio rifiuta la generazione invece di partire lo stesso.
          Scegli un modello con riferimenti.
        </div>
      )}

      {/* Quanto si sta spendendo, per ogni singola cosa. Due riscontri, mai
          confusi: la stima prenotata prima di partire (realistico) e il costo
          confermato dal fornitore o calcolato dai token reali (reale). */}
      <section style={{ marginTop: 18 }}>
        <div className="panel">
          <div className="panel-head">
            <h3>La spesa, voce per voce</h3>
            <span className="tk-muted">ultimi 30 giorni</span>
          </div>

          <p className="sim-note">
            <b>Generazioni</b> (immagini, clip, audio): la <b>stima</b> è prenotata prima di
            partire, il <b>reale</b> è il costo confermato dal fornitore a lavoro finito.
            {genTot.n > 0 && genTot.confermate < genTot.n && (
              <> Su {genTot.n} lavori, <b>{genTot.n - genTot.confermate} senza conferma</b>: lì
              vale la stima, ed è dichiarato — non spacciato per certo.</>
            )}
          </p>
          {genTot.n === 0 ? (
            <p className="sim-note">Nessuna generazione negli ultimi 30 giorni.</p>
          ) : (
            <div className="table-wrap" style={{ marginTop: 8 }}>
              <table>
                <thead><tr><th>Tipo</th><th>Lavori</th><th>Stima prenotata</th><th>Reale confermato</th></tr></thead>
                <tbody>
                  {[...genPerKind.entries()].sort((a, b) => b[1].stima - a[1].stima).map(([kind, g]) => (
                    <tr key={kind}>
                      <td>{kind}</td>
                      <td>{g.n}</td>
                      <td>{eur.format(g.stima)}</td>
                      <td>{g.confermate > 0 ? `${eur.format(g.reale)} (${g.confermate}/${g.n})` : "solo stima"}</td>
                    </tr>
                  ))}
                  <tr>
                    <td><b>Totale</b></td>
                    <td><b>{genTot.n}</b></td>
                    <td><b>{eur.format(genTot.stima)}</b></td>
                    <td><b>{genTot.confermate > 0 ? eur.format(genTot.reale) : "—"}</b></td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          <p className="sim-note" style={{ marginTop: 14 }}>
            <b>Claude</b> (copy, regie, montaggio, analisi): i token sono quelli <b>reali</b>{" "}
            restituiti dal provider a ogni chiamata; il costo è token × listino (aggiornabile
            in tabella, non cablato nel codice).
            {claudeTot.senzaPrezzo > 0 && (
              <> <b>{claudeTot.senzaPrezzo} chiamate fuori listino</b>: costo non calcolato,
              dichiarato invece che inventato.</>
            )}
          </p>
          {claudeTot.chiamate === 0 ? (
            <p className="sim-note">Nessuna chiamata Claude registrata negli ultimi 30 giorni.</p>
          ) : (
            <div className="table-wrap" style={{ marginTop: 8 }}>
              <table>
                <thead><tr><th>Voce</th><th>Chiamate</th><th>Token</th><th>Costo (listino)</th></tr></thead>
                <tbody>
                  {vociClaude.map(([fonte, u]) => (
                    <tr key={fonte}>
                      <td>{VOCI_CLAUDE[fonte] ?? fonte}</td>
                      <td>{u.chiamate}</td>
                      <td>{u.tokens.toLocaleString("it-IT", { useGrouping: true })}</td>
                      <td>{u.costo > 0 ? eur.format(u.costo) : u.senzaPrezzo > 0 ? "fuori listino" : eur.format(0)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td><b>Totale</b></td>
                    <td><b>{claudeTot.chiamate}</b></td>
                    <td><b>{claudeTot.tokens.toLocaleString("it-IT", { useGrouping: true })}</b></td>
                    <td><b>{eur.format(claudeTot.costo)}</b></td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <section style={{ marginTop: 18 }}>
        <div className="panel-head" style={{ marginBottom: 10 }}><h3>Catalogo modelli</h3></div>
        <ModelliCatalogo modelli={modelli as Modello[]} resa={Object.fromEntries(resa)} />
      </section>

      {/* Il collettore è infrastruttura di piattaforma, non configurazione di un
          cliente: il token è uno per l'installazione, quindi lo vede solo chi la
          amministra. Serve a incollare il cron da qualche parte una volta sola. */}
      {io?.ruolo === "superadmin" && collettore && (
        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head">
              <h3>Collettore dei risultati</h3>
              <span className="tk-muted">solo superadmin</span>
            </div>
            <p className="sim-note">
              KIE viene richiamato a lavoro finito su questo indirizzo, quindi chiudere la scheda
              non perde più una clip già pagata. Il polling della pagina resta come rete, non come
              unico meccanismo. Il corpo della chiamata <b>non viene creduto</b>: da lì si prende
              solo l&apos;id del task e poi si chiede al fornitore com&apos;è andata.
            </p>
            <p className="mk-token-u" style={{ marginTop: 8 }}>{collettore}</p>
            <p className="sim-note" style={{ marginTop: 10 }}>
              E questa va chiamata da uno scheduler, una volta l&apos;ora: riconcilia i job di
              <b> tutti</b> i brand, compresi quelli di chi ha chiuso il browser e non tornerà.
            </p>
            <p className="mk-token-u" style={{ marginTop: 8 }}>{riconciliatore}</p>
          </div>
        </section>
      )}

      <section style={{ marginTop: 18, marginBottom: 24 }}>
        <div className="panel">
          <div className="panel-head"><h3>Come viene scelto il modello</h3></div>
          <ol className="mdl-catena">
            <li><b>Quello chiesto esplicitamente</b> — da te nella pagina del progetto, o dal tuo Claude via MCP (<code>modello: &quot;kling-3.0/video&quot;</code>).</li>
            <li><b>Quello del progetto</b> — se l&apos;ad ha una scelta sua.</li>
            <li><b>Il predefinito</b> di questo catalogo.</li>
            <li>Se non c&apos;è nulla di abilitato, la generazione <b>non parte</b> e te lo dice.</li>
          </ol>
          <p className="sim-note">
            La stima prenotata sul budget è quella del modello scelto: un motore caro si dichiara
            caro <b>prima</b> di partire, non a fattura arrivata. Le chiavi dei provider stanno in{" "}
            <Link className="day-link" href="/integrazioni/kie">Integrazioni</Link>.
          </p>
        </div>
      </section>
    </>
  );
}
