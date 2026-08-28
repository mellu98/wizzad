import { notFound } from "next/navigation";
import { coachCorrente } from "@/lib/coach";
import { fascicolo } from "@/lib/delivery-fascicolo";
import CoachBarra from "@/components/CoachBarra";
import Fascicolo from "@/components/Fascicolo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fascicolo" };

// Il fascicolo, dalla parte del coach.
//
// La sua scheda di lavoro serve a FARE la call: prossima tappa, procedura,
// materiali, caricamento. Questo serve a capire un cliente che non conosce —
// il primo giorno, o dopo un passaggio di consegne. Sono due letture diverse
// della stessa persona, e mescolarle riempie la pagina del lavoro con la
// storia di sei mesi fa.
export default async function CoachFascicoloPage({ params }: { params: Promise<{ id: string }> }) {
  const io = await coachCorrente();
  if (!io) notFound();
  const { id } = await params;
  // `perCoach` è il confine: un cliente non suo non esiste, non è vietato.
  const d = await fascicolo(Number(id), io.coachId);
  if (!d) notFound();

  return (
    <>
      <CoachBarra nome={io.nome} />
      <main className="main co-solo">
        <Fascicolo d={d} base={`/coach/${id}`} />
      </main>
    </>
  );
}
