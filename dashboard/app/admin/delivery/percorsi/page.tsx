import Link from "next/link";
import { percorsi } from "@/lib/delivery-percorsi";
import PercorsiTappe from "@/components/PercorsiTappe";

export const dynamic = "force-dynamic";
export const metadata = { title: "Percorsi" };

// Dove si decide cosa farà un coach in call.
//
// Sta dietro un link e non nella plancia: le mappe si scrivono una volta e si
// correggono ogni tanto, mentre la tabella dei clienti si guarda dieci volte
// al giorno. Mescolarle vorrebbe dire un cruscotto che nessuno legge.
export default async function PercorsiPage() {
  const d = await percorsi();

  return (
    <main className="main">
      <div className="dt-testa">
        <div>
          <h1 className="tc-title">Percorsi</h1>
          <p className="tc-sub">
            La mappa delle call di ogni linea, e la procedura che ognuna segue.
          </p>
        </div>
        <div className="dt-link">
          <Link href="/admin/delivery">← delivery</Link>
          <Link href="/admin/procedure">procedure</Link>
        </div>
      </div>

      <PercorsiTappe percorsi={d.percorsi} pagine={d.pagine} orfane={d.orfane} />
    </main>
  );
}
