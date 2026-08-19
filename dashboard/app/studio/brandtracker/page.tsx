import Link from "next/link";

// Brandtracker — la pagina esiste PRIMA della funzione, di proposito: dice
// cosa arriva e cosa si può già fare oggi, invece di lasciare una voce di
// menu che non porta da nessuna parte. Nessun dato finto: quando la
// funzione non c'è, si dichiara — la stessa regola di /domande.
export const dynamic = "force-dynamic";

export default function BrandtrackerPage() {
  return (
    <>
      <div className="tc-head">
        <div className="tc-kicker">IN SVILUPPO · USCIRÀ A BREVE</div>
        <h1 className="tc-title">Brandtracker — segui i brand che stanno vincendo.</h1>
        <p className="tc-sub">
          Agganci i brand da studiare e Jarvis ti tiene d&apos;occhio le loro ads: quali girano,
          da quanto tempo, quali meritano di diventare un modello per le tue.
        </p>
      </div>

      <section className="tc-grid">
        <div className="tc-card">
          <div className="tc-card-top"><span className="tc-ic">◉</span><span className="tc-count">A BREVE</span></div>
          <h2 className="tc-card-title">Brand seguiti</h2>
          <p className="tc-card-sub">La tua lista di brand da tenere d&apos;occhio.</p>
          <ul className="tc-list">
            <li>· Aggiungi un brand e vedi le sue ads attive</li>
            <li>· Lo storico nel tempo: cosa accende, cosa spegne</li>
            <li>· Novità segnalate, senza aprire dieci librerie ads</li>
          </ul>
        </div>
        <div className="tc-card">
          <div className="tc-card-top"><span className="tc-ic">◷</span><span className="tc-count">A BREVE</span></div>
          <h2 className="tc-card-title">Le ads che reggono</h2>
          <p className="tc-card-sub">Il segnale vero è la durata, non i like.</p>
          <ul className="tc-list">
            <li>· Un&apos;ad che spende da settimane sta pagando</li>
            <li>· Ordinate per longevità, non per data</li>
            <li>· Formato, angle e struttura a colpo d&apos;occhio</li>
          </ul>
        </div>
        <div className="tc-card">
          <div className="tc-card-top"><span className="tc-ic">▤</span><span className="tc-count">A BREVE</span></div>
          <h2 className="tc-card-title">Da ad a modello</h2>
          <p className="tc-card-sub">Il ponte con lo Studio che hai già.</p>
          <ul className="tc-list">
            <li>· Un&apos;ad che regge diventa un framework</li>
            <li>· La ricrei col tuo prodotto e il tuo avatar</li>
            <li>· Struttura loro, parole e volto tuoi</li>
          </ul>
        </div>
      </section>

      <div className="tc-head" style={{ marginTop: 34 }}>
        <div className="tc-kicker">NEL FRATTEMPO</div>
        <h2 className="tc-title" style={{ fontSize: 22 }}>Il ponte esiste già: parte da un&apos;ad che hai visto tu.</h2>
        <p className="tc-sub">
          Se hai già trovato un&apos;ad che funziona — nella libreria ads di Meta, nel feed — puoi
          scomporla e ricrearla oggi, senza aspettare il tracker.
        </p>
      </div>
      <section className="tc-grid">
        <Link className="tc-card" href="/studio/framework">
          <div className="tc-card-top"><span className="tc-ic">▤</span><span className="tc-count">OGGI</span></div>
          <h2 className="tc-card-title">Framework</h2>
          <p className="tc-card-sub">Scomponi un&apos;ad di riferimento sezione per sezione e scrivi la tua sulla sua struttura.</p>
          <span className="tc-open">Apri →</span>
        </Link>
        <Link className="tc-card" href="/studio/statiche">
          <div className="tc-card-top"><span className="tc-ic">▦</span><span className="tc-count">OGGI</span></div>
          <h2 className="tc-card-title">Statiche</h2>
          <p className="tc-card-sub">Da un&apos;ad statica che già funziona: riferimenti × lingue × varianti in blocco.</p>
          <span className="tc-open">Apri →</span>
        </Link>
      </section>
    </>
  );
}
