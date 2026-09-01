import Link from "next/link";
import Testata from "@/components/Testata";
import { leggiControllo } from "@/lib/studio/controllo-lettura";
import { CONTESTO, INDISPENSABILI } from "@/lib/studio/contesto-bibbia";
import { comeSiCompila } from "@/lib/bibbia/struttura";

export const dynamic = "force-dynamic";
export const metadata = { title: "Controllo — Studio" };

// Il setup guidato: cosa manca perché il risultato sia controllato.
//
// Server component di proposito. Lo stato È il database — un passo è fatto
// quando i dati lo dicono, mai perché qualcuno ha spuntato una casella — e qui
// dentro non c'è niente da cliccare se non i link che portano dove si sistema.
//
// La pagina si legge dall'alto: in cima il primo problema scritto per esteso,
// poi i passi in ordine di quanto costa mancare. Non c'è un punteggio grande e
// colorato, e non è una dimenticanza: un numero fa guardare il numero, una
// frase che dice «il copy lo scrive il modello con le proprie parole» fa
// aprire la Bibbia.

const CLASSE: Record<string, string> = {
  ferma: "ctl-ferma", limita: "ctl-limita", migliora: "ctl-migliora",
};
const ETICHETTA: Record<string, string> = {
  ferma: "blocca", limita: "limita", migliora: "alza il tetto",
};

export default async function ControlloPage() {
  const q = await leggiControllo();
  const quota = Math.round(q.quota * 100);

  return (
    <>
      <Testata
        titolo="Controllo"
        aiuto={
          <>
            <b>Perché l&apos;ad non viene come vuoi</b>
            {" — "}
            quasi mai è il prompt: è il contesto che il brand non ha ancora dato. Qui c&apos;è cosa
            manca, in ordine di quanto costa, e ogni voce dice <b>cosa si rompe senza</b>.
          </>
        }
      />

      <section className={`ctl-testa ctl-${q.livello.replace(/\s/g, "-")}`}>
        <div className="ctl-quota">
          <b>{quota}%</b>
          <span>{q.livello}</span>
        </div>
        <p className="ctl-riassunto">{q.riassunto}</p>
        {q.prossimo && (
          <Link className="sb-all" href={q.prossimo.dove}>{q.prossimo.cta} →</Link>
        )}
      </section>

      <ol className="ctl-passi">
        {q.passi.map((p) => (
          <li key={p.id} className={`ctl-passo ${p.fatto ? "fatto" : ""} ${CLASSE[p.gravita] ?? ""}`}>
            <span className="ctl-nodo" aria-hidden>{p.fatto ? "✓" : "•"}</span>
            <div className="ctl-corpo">
              <div className="ctl-riga">
                <b>{p.titolo}</b>
                {!p.fatto && <span className="ctl-tag">{ETICHETTA[p.gravita]}</span>}
                {p.quanto && <span className="ctl-quanto">{p.quanto}</span>}
              </div>
              <p className="ctl-cosa">{p.cosa}</p>
              {!p.fatto && <p className="ctl-senza">{p.senza}</p>}
            </div>
            {!p.fatto && <Link className="tk-btn ctl-cta" href={p.dove}>{p.cta}</Link>}
          </li>
        ))}
      </ol>

      {q.bibbiaMancante.length > 0 && (
        <section className="ctl-bibbia">
          <h3>Le sezioni che mancano, e a cosa servono</h3>
          <p className="tk-muted">
            Sono le {INDISPENSABILI.length} sezioni senza cui il copy si scrive al buio. Ognuna entra
            nel prompt con scritto accanto perché serve, quindi compilarne una si sente subito.
          </p>
          <ul>
            {q.bibbiaMancante.map((s) => {
              const come = comeSiCompila(s.path);
              return (
                <li key={s.path}>
                  <Link href={`/bibbia/${s.path.split("/")[0]}`}><code>{s.path}</code></Link>
                  <span>{s.perche}</span>
                  <em className={`ctl-come ctl-come-${come ?? "ignota"}`}>
                    {come === "fonti" && "la compila l'AI dal tuo sito"}
                    {come === "profonda" && "ricerca profonda sull'avatar"}
                    {come === "persona" && "la scrivi tu: sono numeri da verificare"}
                  </em>
                </li>
              );
            })}
          </ul>
          {/* Dire «ti mancano otto sezioni» senza dire quali si riempiono da
              sole e' il modo di farne compilare zero. */}
          <p className="tk-muted">
            Quelle marcate <b>la compila l&apos;AI dal tuo sito</b> si riempiono in un gesto da{" "}
            <Link href="/bibbia">Bibbia → compila dalle fonti</Link>: incolli l&apos;indirizzo della
            landing e del sito, e il resto lo legge da lì. I <b>numeri veri</b> no, e non è una
            mancanza: un modello che li ricava da una pagina produce numeri plausibili, e ogni ad poi
            li cita come se fossero veri.
          </p>
        </section>
      )}

      <section className="ctl-cosa-legge">
        <h3>Cosa il modello legge quando scrive</h3>
        <p className="tk-muted">
          {CONTESTO.length} sezioni della Bibbia, in ordine di peso. Le prime {INDISPENSABILI.length} entrano
          sempre, anche a costo di sforare il budget del prompt: tagliare le parole del cliente per
          stare in un numero sarebbe lo stesso difetto che questa pagina serve a chiudere. Le sezioni
          vuote vengono <b>dichiarate al modello</b> — «di questo brand non sai X, non inventarlo» —
          perché il silenzio, per un modello, è indistinguibile da «non esiste».
        </p>
        <div className="ctl-griglia">
          {[1, 2, 3].map((peso) => (
            <div key={peso} className="ctl-peso">
              <b>
                {peso === 1 ? "Indispensabili" : peso === 2 ? "Alzano molto" : "Contorno"}
              </b>
              <ul>
                {CONTESTO.filter((v) => v.peso === peso).map((v) => (
                  <li key={v.path}>
                    <code>{v.path}</code>
                    <span>{v.perche}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
