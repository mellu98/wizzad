import Link from "next/link";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { utenteCorrente } from "@/lib/auth";
import { tabella } from "@/lib/delivery";
import DeliveryTabella from "@/components/DeliveryTabella";
import DeliveryAvvio from "@/components/DeliveryAvvio";

export const dynamic = "force-dynamic";
export const metadata = { title: "Delivery — Superadmin" };

// Il delivery: una tabella sola.
//
// La schermata è quella che usate già in Notion — una riga per cliente, tutto
// modificabile sulla riga — e non è una scelta estetica: è il posto dove si
// guarda «chi va richiamato oggi» dieci volte al giorno, e ogni pagina da
// aprire per cambiare una data è una cosa che non si fa.
//
// Sopra la tabella ci sta solo quello che RICHIEDE UNA DECISIONE oggi: chi è
// fermo, e cosa manca perché il sistema funzioni. Il resto — coach, compensi,
// procedure, trascrizioni — sta dietro un link, perché sono cose che si
// toccano una volta al mese.

export default async function DeliveryPage() {
  const io = await utenteCorrente();
  if (io && io.ruolo !== "superadmin") redirect("/panoramica");

  const { righe, opzioni, allarmi: avvisi, daLeggere, proposte, senzaProcedura } = await tabella();
  const vuoto = opzioni.tappe.length === 0;

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb"><span>⌂</span><Link href="/admin">Superadmin</Link><span className="cur">Delivery</span></div>
      </div>
      <AdminNav />

      <div className="dt-testa">
        <div>
          <h1 className="tc-title">Delivery</h1>
          <p className="tc-sub">Dove sta ogni cliente, chi lo segue, quante consulenze restano.</p>
        </div>
        <nav className="dt-link">
          <Link href="/admin/delivery/coach">coach e compensi</Link>
          <Link href="/admin/delivery/trascrizioni">
            trascrizioni{daLeggere + proposte > 0 && <b> {daLeggere + proposte}</b>}
          </Link>
          <Link href="/admin/delivery/percorsi">percorsi e tappe</Link>
          <Link href="/admin/delivery/lezioni">lezioni da registrare</Link>
          <Link href="/admin/procedure">procedure</Link>
        </nav>
      </div>

      {/* Cosa manca perché il sistema faccia il suo lavoro. Sta qui e non in
          una pagina di impostazioni: un avviso che bisogna andare a cercare
          non è un avviso. */}
      <DeliveryAvvio
        vuoto={vuoto}
        senzaProcedura={senzaProcedura}
        tappe={opzioni.tappe.length}
        coach={opzioni.coach.length}
        conAccesso={opzioni.coach.filter((c) => c.accesso).length}
      />

      {/* Chi è fermo: una riga per problema, e ognuna porta sul cliente. È la
          sola cosa sopra la tabella che richiede una decisione oggi. */}
      {avvisi.length > 0 && (
        <ul className="dt-avvisi">
          {avvisi.slice(0, 6).map((a, i) => (
            <li key={i} className={a.gravita}>
              <Link href={`/admin/delivery/studente/${a.studente_id}`}>{a.nome}</Link>
              <span>{a.cosa}</span>
            </li>
          ))}
          {avvisi.length > 6 && <li className="tk-muted">e altri {avvisi.length - 6}</li>}
        </ul>
      )}

      {!vuoto && <DeliveryTabella righe={righe} opzioni={opzioni} />}
    </div>
  );
}
