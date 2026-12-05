import Link from "next/link";

// Un'ad che non c'è, o che è di un altro progetto: per chi guarda è la stessa cosa.
export default function NonTrovata() {
  return (
    <section className="wz-card" style={{ maxWidth: 560, display: "flex", flexDirection: "column", gap: 10, padding: 24 }}>
      <h1 style={{ fontSize: 24 }}>Qui non c'è niente</h1>
      <p className="wz-sub" style={{ margin: 0 }}>Questa pagina non esiste, oppure appartiene a un altro progetto.</p>
      <span style={{ display: "flex", gap: 10 }}>
        <Link className="wz-btn" href="/wizzad">Torna a Crea</Link>
        <Link className="wz-btn chiaro" href="/wizzad/libreria">Apri la Libreria</Link>
      </span>
    </section>
  );
}
