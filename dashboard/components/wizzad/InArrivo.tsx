import Link from "next/link";

// Una voce del menu che arriva in una tappa dopo. Regola 7: se una funzione
// non serve adesso resta fuori, ma il posto nel menu è quello dell'artefatto.
export default function InArrivo({ titolo, cosa, quando, link }: { titolo: string; cosa: string; quando: string; link?: { href: string; testo: string } }) {
  return (
    <section className="wz-card" style={{ maxWidth: 640, display: "flex", flexDirection: "column", gap: 10, padding: 24 }}>
      <span className="wz-kicker">{quando}</span>
      <h1 style={{ fontSize: 24 }}>{titolo}</h1>
      <p className="wz-sub" style={{ margin: 0 }}>{cosa}</p>
      <span style={{ display: "flex", gap: 10, marginTop: 6 }}>
        <Link className="wz-btn" href="/wizzad/ad-video">Intanto fai un'ad video</Link>
        {link && <Link className="wz-btn chiaro" href={link.href}>{link.testo}</Link>}
      </span>
    </section>
  );
}
