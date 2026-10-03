import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import Testata from "@/components/Testata";
import CreditiPacchetti from "@/components/CreditiPacchetti";
import CreditiRichiesta from "@/components/CreditiRichiesta";
import Rubinetto from "@/components/Rubinetto";
import { brandAttivo } from "@/lib/brand";
import {
  modoCrediti, saldoCrediti, movimenti, listinoPacchetti,
  costiMisurati, consumoRecente, richiesteAperte, spesaPerPersona,
} from "@/lib/crediti";
import { leggiConto } from "@/lib/account";
import { leggiBudget } from "@/lib/studio/budget";
import { autonomia } from "@/lib/crediti-conti";
import { statoRubinetto, oggiRoma } from "@/lib/erogazione";
import { prezzoIn } from "@/lib/valute";
import { listinoPerPiano } from "@/lib/crediti-piano";

export const dynamic = "force-dynamic";
export const metadata = { title: "Crediti — wizzadd.ai" };

// Cosa paghi, e con cosa generi.
//
// Sono due cose diverse e la pagina le tiene separate perché lo sono davvero:
// l'**abbonamento** è l'accesso al prodotto, i **crediti** sono il carburante
// delle generazioni. Un cliente può avere l'uno senza gli altri — anzi, oggi
// quasi tutti hanno l'abbonamento e pagano il fornitore con la propria chiave.
//
// Prima questa pagina, per quegli account, era vuota: un titolo e un
// paragrafo. Una pagina che non dice a un cliente quanto paga e cosa ha
// comprato non è una pagina di fatturazione.
//
// Il pannello che GESTISCE l'abbonamento (disdetta, cambio piano) resta uno
// solo, in Impostazioni: due posti dove premere «disdici» sono due verità che
// prima o poi divergono. Qui c'è il riepilogo e il link.

const FINESTRA = 14;

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });
const quando = (v: string) =>
  new Date(v).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const giorno = (v: string | null) =>
  v ? new Date(v + "T00:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" }) : "—";

const NOME_TIPO: Record<string, string> = {
  acquisto: "Ricarica", bonus: "Regalo", premio: "Premio",
  consumo: "Generazione", rimborso: "Rimborso", correzione: "Correzione",
};

const COLORE_STATO: Record<string, string> = {
  attivo: "crd-good", gratuito: "crd-good", prova: "crd-warn",
  prova_scaduta: "crd-bad", in_disdetta: "crd-warn", chiuso: "crd-bad", sospeso: "crd-bad",
};

export default async function CreditiPage() {
  const BRAND = await brandAttivo();
  const oggi = oggiRoma();
  const [modo, saldo, righe, listino, budget, conto, costi, consumato, richieste, rubinetto] = await Promise.all([
    modoCrediti(BRAND), saldoCrediti(BRAND), movimenti(BRAND), listinoPacchetti(),
    leggiBudget(), leggiConto(BRAND), costiMisurati(), consumoRecente(BRAND, FINESTRA),
    richiesteAperte(BRAND), statoRubinetto(BRAND, oggi),
  ]);

  // Il listino visto dal piano di chi guarda: prezzo scontato, e il confronto
  // con i piani superiori sul ritmo VERO. Senza ritmo il confronto non esiste
  // — «non lo so» e «non conviene» non sono la stessa risposta.
  const ritmoMensile = consumato > 0 ? (consumato / FINESTRA) * 30 : null;
  const [perPiano, persone] = await Promise.all([
    listinoPerPiano(BRAND, ritmoMensile),
    spesaPerPersona(BRAND, 30),
  ]);

  const jarvis = modo === "jarvis";
  const auto = autonomia(saldo.saldo, consumato, FINESTRA);
  const q = conto.quadro;
  const chiestoJarvis = richieste.some((r) => r.tipo === "passa_a_jarvis");

  return (
    <div className="shell">
      <Sidebar active="Crediti" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span className="cur">Crediti</span></div>
        </div>

        <Testata
          titolo={<>Cosa paghi, e con cosa generi</>}
          aiuto={
            <>
              <b>Due cose diverse</b> — L&apos;<b>abbonamento</b> è l&apos;accesso al prodotto e si
              paga ogni mese. I <b>crediti</b> sono il carburante delle generazioni, e si consumano
              solo se le clip girano sul nostro pool. Chi usa la propria chiave KIE paga il
              fornitore direttamente e qui non ha un saldo: non è un errore, è l&apos;altro modo.
              Disdetta e cambio piano si fanno da Impostazioni — il posto è uno solo apposta.
            </>
          }
        />

        {/* ── L'abbonamento: sempre, in tutti e due i modi ────────────── */}
        <div className="crd-abb">
          <div className="crd-abb-testa">
            <div>
              <span className="crd-abb-occhio">il tuo piano</span>
              <h2>{conto.piano?.nome ?? conto.plan ?? "—"}</h2>
              <p className={COLORE_STATO[q.stato] ?? ""}>{q.titolo}</p>
            </div>
            <Link className="crd-abb-vai" href="/impostazioni">Gestisci →</Link>
          </div>

          <p className="crd-abb-spiega">{q.spiegazione}</p>

          <div className="crd-abb-righe">
            <div>
              <span>Canone</span>
              <b>{conto.canone.totale > 0 ? prezzoIn(conto.canone.totale, conto.valuta, conto.tasso) : "gratuito"}</b>
              {conto.canone.oltre > 0 && <em>{conto.canone.oltre} posizioni oltre l&apos;incluso</em>}
            </div>
            <div>
              <span>{q.stato === "prova" ? "La prova finisce" : q.stato === "in_disdetta" ? "Accesso fino al" : "Prossimo rinnovo"}</span>
              <b>{giorno(q.scadenza)}</b>
              {q.giorni != null && <em>{q.giorni >= 0 ? `fra ${q.giorni} giorni` : `${-q.giorni} giorni fa`}</em>}
            </div>
            <div>
              <span>Prossimo addebito</span>
              <b>{conto.prossimo > 0 ? prezzoIn(conto.prossimo, conto.valuta, conto.tasso) : "—"}</b>
              {conto.scontoAttivo != null && <em className="crd-good">−{conto.scontoAttivo}% applicato</em>}
            </div>
            <div>
              <span>Tetto AI del piano</span>
              <b>{eur.format(budget.weekly_cap)}/settimana</b>
              <em>limita la velocità, non il totale</em>
            </div>
          </div>

          {conto.moduli.length > 0 && (
            <div className="crd-abb-moduli">
              {conto.moduli.map((m) => <span key={m}>{m}</span>)}
            </div>
          )}
        </div>

        {/* ── Il carburante ───────────────────────────────────────────── */}
        {/* Il rubinetto sta SOPRA il saldo perché spiega da dove viene quel
            numero: un saldo senza la sua tabella di marcia sembra un conto in
            banca, e invece è una quota che scade. */}
        <Rubinetto stato={rubinetto} oggi={oggi} />

        {jarvis ? (
          <>
            <div className="kpis crd-kpi">
              <div className="kpi" style={{ ["--kpi-accent" as string]: saldo.saldo > 0 ? "var(--good)" : "var(--bad)" }}>
                <div className="head"><span className="label">Saldo</span></div>
                <div className="value">{eur.format(saldo.saldo)}</div>
                <div className="detail">
                  {auto.giorni == null
                    ? "non stai consumando: la durata non si sa, e «infinito» sarebbe una bugia"
                    : `al ritmo di ${eur.format(auto.ritmo)}/giorno durano ~${auto.giorni} giorni`}
                </div>
              </div>
              <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
                <div className="head"><span className="label">Di cui comprati</span></div>
                <div className="value">{eur.format(rubinetto.compratoResiduo)}</div>
                <div className="detail">
                  {rubinetto.attivo
                    ? "non scadono: si consumano dopo quelli della settimana"
                    : "da quando esiste questo account"}
                </div>
              </div>
              <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
                <div className="head"><span className="label">Consumato</span></div>
                <div className="value">{eur.format(Math.abs(saldo.consumato))}</div>
                <div className="detail">costo reale delle generazioni, non stime</div>
              </div>
              <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-4)" }}>
                <div className="head"><span className="label">Ultimi {FINESTRA} giorni</span></div>
                <div className="value">{eur.format(consumato)}</div>
                <div className="detail">è il ritmo su cui è calcolata l&apos;autonomia</div>
              </div>
            </div>

            {auto.livello === "agli_sgoccioli" && (
              <div className="crd-avviso crd-bad">
                Il saldo sta finendo. Quando arriva a zero le generazioni si fermano da sole:
                non partono a metà e non lasciano un&apos;ad incompleta, ma nemmeno partono.
              </div>
            )}
          </>
        ) : (
          <div className="crd-modo">
            <div>
              <b>Paghi il fornitore direttamente</b>
              <p>
                Questo account usa la <b>propria chiave KIE</b>: le generazioni le paghi al
                fornitore e qui non c&apos;è un saldo da consumare. Il freno è il tetto giornaliero
                in <Link className="day-link" href="/studio/motori">Studio → Motori</Link>.
              </p>
              <p className="crd-modo-alt">
                Con i <b>crediti wizzadd.ai</b> le clip girano sul nostro pool: non serve la tua chiave,
                non devi ricaricare da un&apos;altra parte, e il costo di ogni generazione lo vedi
                riga per riga qui sotto. Il passaggio lo attiviamo noi.
              </p>
            </div>
            <CreditiRichiesta
              tipo="passa_a_jarvis"
              aperta={chiestoJarvis}
              etichetta="Passa ai crediti wizzadd.ai"
              spiegazione="Cambia chi paga il fornitore, quindi la richiesta arriva a noi invece di applicarsi da sola. Le tue generazioni non si fermano nel frattempo."
            />
          </div>
        )}

        {/* ── I pacchetti ─────────────────────────────────────────────── */}
        <div className="panel crd-panel">
          <div className="panel-head">
            <h3>Blocchi di crediti</h3>
            <span className="tk-muted">il pagamento passa da Whop</span>
          </div>
          <CreditiPacchetti
            packs={listino.map((p) => {
              const pr = perPiano.prezzi.find((x) => x.pack.slug === p.slug);
              return {
                slug: p.slug, nome: p.nome, prezzo: pr?.finale ?? p.prezzo, valore: p.valore, whop: p.whop,
                pieno: pr && pr.risparmio > 0 ? pr.pieno : null,
                risparmio: pr?.risparmio ?? 0,
              };
            })}
            costi={costi}
            ritmo={consumato / FINESTRA}
            acquistabile={jarvis}
            sconto={perPiano.piano?.sconto_crediti ?? 0}
            nomePiano={perPiano.piano?.nome ?? null}
            riga={perPiano.riga}
          />
        </div>

        {/* ── Chi ha speso ────────────────────────────────────────────
            Un account con piu' persone dentro vedeva un totale e nessun nome.
            Le spese di sistema restano «(non tracciato)»: attribuirle a
            qualcuno sarebbe peggio che lasciarle senza nome. */}
        {persone.length > 0 && (
          <div className="panel crd-panel">
            <div className="panel-head">
              <h3>Chi ha speso</h3>
              <span className="tk-muted">ultimi 30 giorni</span>
            </div>
            <div className="crd-persone">
              {persone.map((x) => (
                <div className="crd-persona" key={x.attore}>
                  <div className="crd-persona-chi">
                    <b>{x.attore}</b>
                    <em className="tk-muted">
                      {x.operazioni} operazion{x.operazioni === 1 ? "e" : "i"}
                      {x.ultimo ? ` · ultima il ${giorno(x.ultimo)}` : ""}
                    </em>
                  </div>
                  <div className="crd-persona-voci">
                    <span>generazioni <b>{eur.format(x.generazioni)}</b></span>
                    <span>Claude <b>{eur.format(x.claude)}</b></span>
                  </div>
                  <b className="crd-persona-tot">{eur.format(x.totale)}</b>
                </div>
              ))}
            </div>
            <p className="crd-nota">
              Due voci separate perché sono due soldi diversi: le generazioni sono euro di valore
              generativo, le chiamate a Claude sono token a listino. Un totale solo nasconderebbe
              quale delle due sta crescendo.
            </p>
          </div>
        )}

        {/* ── I movimenti ─────────────────────────────────────────────── */}
        {jarvis && (
          <div className="panel crd-panel">
            <div className="panel-head">
              <h3>Movimenti</h3>
              <span className="tk-muted">ultimi {righe.length}</span>
            </div>
            <div className="inv-lista">
              {righe.map((r) => (
                <div className="inv-riga" key={r.id}>
                  <span>
                    <b>{NOME_TIPO[r.tipo] ?? r.tipo}</b>
                    {r.nota && <em className="tk-muted"> · {r.nota}</em>}
                  </span>
                  <em className="tk-muted">{quando(r.creato_il)}</em>
                  <span className={Number(r.importo_eur) > 0 ? "tk-good" : "tk-muted"}>
                    {Number(r.importo_eur) > 0 ? "+" : ""}{eur.format(Number(r.importo_eur))}
                  </span>
                </div>
              ))}
              {!righe.length && <p className="tk-muted">Nessun movimento ancora.</p>}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
