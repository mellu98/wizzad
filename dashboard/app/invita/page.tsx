import Sidebar from "@/components/Sidebar";
import Invita from "@/components/Invita";
import { brandAttivo } from "@/lib/brand";
import { leggiInvito } from "@/lib/invito";

export const dynamic = "force-dynamic";

export const metadata = { title: "Invita — wizzadd.ai" };

// Quello che vede il cliente: il suo link, i suoi inviti, i suoi giri.
//
// Le probabilità sono dichiarate in pagina, premio per premio. Una ruota che
// non le dichiara è un gioco; dichiararle costa niente e toglie l'unica
// obiezione seria che un cliente può fare.

export default async function InvitaPage() {
  const BRAND = await brandAttivo();
  const d = await leggiInvito(BRAND);

  return (
    <div className="shell">
      <Sidebar active="Invita" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span className="cur">Invita</span></div>
        </div>
        <Invita
          codice={d.codice}
          inviti={d.inviti.map((r) => ({
            id: Number(r.id),
            chi: String(r.invitato_brand ?? r.invitato_email ?? "—"),
            stato: String(r.stato),
            quando: String(r.creato_il),
          }))}
          ticket={d.ticket}
          premi={d.premi.map((p) => ({
            id: p.id, nome: p.nome, descrizione: p.descrizione ?? null,
            colore: p.colore ?? null, p: p.p, fuori: p.fuori,
          }))}
          miei={d.miei.map((m) => ({
            id: Number(m.id), nome: String(m.nome), tipo: String(m.tipo),
            stato: String(m.stato), quando: String(m.creato_il),
          }))}
        />
      </main>
    </div>
  );
}
