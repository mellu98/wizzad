import Link from "next/link";

// Discovery — il feed delle migliori ads globali, in arrivo. Come per il
// Brandtracker, la pagina dichiara cosa arriva invece di fingere dati:
// nessuna ad inventata, nessun numero stimato.
export const dynamic = "force-dynamic";

export default function DiscoveryPage() {
  return (
    <>
      <div className="tc-head">
        <div className="tc-kicker">IN SVILUPPO · USCIRÀ A BREVE</div>
        <h1 className="tc-title">Discovery — le migliori ads del mondo, in un feed solo.</h1>
        <p className="tc-sub">
          Le ads che stanno scalando davvero, per mercato e formato: le guardi, le salvi,
          le porti nello Studio come modello. Senza aprire dieci spy tool.
        </p>
      </div>

      <section className="tc-grid">
        <div className="tc-card">
          <div className="tc-card-top"><span className="tc-ic">☄</span><span className="tc-count">A BREVE</span></div>
          <h2 className="tc-card-title">Feed globale</h2>
          <p className="tc-card-sub">Cosa sta scalando adesso, non il mese scorso.</p>
          <ul className="tc-list">
            <li>· Le ads con più spesa e più longevità</li>
            <li>· Aggiornato di continuo, ordinato per segnale</li>
            <li>· Video e statiche, fianco a fianco</li>
          </ul>
        </div>
        <div className="tc-card">
          <div className="tc-card-top"><span className="tc-ic">◈</span><span className="tc-count">A BREVE</span></div>
          <h2 className="tc-card-title">Filtri che contano</h2>
          <p className="tc-card-sub">Il feed giusto per il tuo prodotto.</p>
          <ul className="tc-list">
            <li>· Nicchia, mercato e lingua</li>
            <li>· Formato: UGC, animazione, statica, VSL</li>
            <li>· Solo ads che girano da più di N settimane</li>
          </ul>
        </div>
        <div className="tc-card">
          <div className="tc-card-top"><span className="tc-ic">▣</span><span className="tc-count">A BREVE</span></div>
          <h2 className="tc-card-title">Salva e ricrea</h2>
          <p className="tc-card-sub">Dal feed al tuo Studio con un gesto.</p>
          <ul className="tc-list">
            <li>· I preferiti restano nella tua libreria</li>
            <li>· Da un&apos;ad salvata nasce un framework</li>
            <li>· E dal framework, la tua versione</li>
          </ul>
        </div>
      </section>

      <div className="tc-head" style={{ marginTop: 34 }}>
        <div className="tc-kicker">NEL FRATTEMPO</div>
        <h2 className="tc-title" style={{ fontSize: 22 }}>Un riferimento ce l&apos;hai già? Allora puoi già partire.</h2>
        <p className="tc-sub">
          La parte che trasforma un riferimento in un&apos;ad tua esiste: Framework per la struttura,
          Genera per le immagini libere.
        </p>
      </div>
      <section className="tc-grid">
        <Link className="tc-card" href="/studio/framework">
          <div className="tc-card-top"><span className="tc-ic">▤</span><span className="tc-count">OGGI</span></div>
          <h2 className="tc-card-title">Framework</h2>
          <p className="tc-card-sub">31 campagne reali scomposte sezione per sezione: scegli la struttura e scrivici la tua ad.</p>
          <span className="tc-open">Apri →</span>
        </Link>
        <Link className="tc-card" href="/studio/genera">
          <div className="tc-card-top"><span className="tc-ic">✦</span><span className="tc-count">OGGI</span></div>
          <h2 className="tc-card-title">Genera</h2>
          <p className="tc-card-sub">Il tavolo da disegno: immagini singole da zero, col tuo stile e i tuoi riferimenti.</p>
          <span className="tc-open">Apri →</span>
        </Link>
      </section>
    </>
  );
}
