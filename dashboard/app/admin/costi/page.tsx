import Link from "next/link";
import AdminNav from "@/components/AdminNav";
import Testata from "@/components/Testata";
import CostiConsole from "@/components/CostiConsole";
import { leggiCosti } from "@/lib/costi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costi — Superadmin" };

// Quanto costa fare una cosa.
//
// È la quarta domanda dei soldi, e non si sovrappone alle altre tre:
// **Crescita** è quanto entra, **Pagamenti** è come entra, **Utilizzo** è
// quanto esce per ogni CLIENTE. Qui la domanda è per PRODOTTO — quanto costa
// una clip da otto secondi, quanto una VSL intera, quanto ci mangiano i
// fallimenti — ed è il numero da cui si costruisce un listino. Senza, ogni
// prezzo è un'ipotesi con un simbolo dell'euro davanti.
//
// La colonna che rende la pagina onesta è «reale su stima»: una riga costruita
// su prenotazioni non è un costo, è un preventivo, e va letta come tale prima
// di diventare un prezzo.

export default async function CostiPage() {
  const q = await leggiCosti();

  if (q.errore) {
    return (
      <div className="adm">
        <AdminNav />
        <div className="panel"><p className="sim-note">Errore leggendo i costi: {q.errore}</p></div>
      </div>
    );
  }

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb"><span>⌂</span><Link href="/admin">Superadmin</Link><span className="cur">Costi</span></div>
      </div>
      <AdminNav />

      <Testata
        titolo={<>Quanto costa fare una cosa</>}
        aiuto={
          <>
            <b>Il costo per prodotto, non per cliente</b> — Ogni generazione lascia
            una riga con provider, modello, parametri, esito, latenza e costo. Il
            costo viene dai <b>crediti</b> che il fornitore dichiara, moltiplicati
            per il prezzo a listino valido <b>quel giorno</b>: cambiare il prezzo
            oggi non riscrive il costo di marzo. Dove il prezzo manca, la riga
            resta <b>stima</b> e viene contata a parte — un margine calcolato su un
            prezzo inventato è peggio di un margine assente, perché il primo lo
            credi. Le altre tre stanze rispondono ad altro: Crescita quanto entra,
            Pagamenti come entra, Utilizzo quanto esce per ogni cliente.
          </>
        }
      />

      <CostiConsole quadro={q} />
    </div>
  );
}
