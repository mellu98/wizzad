import { NextResponse } from "next/server";
import { eroga, oggiRoma } from "@/lib/erogazione";
import { registra } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Il cron del rubinetto: una volta al giorno, apre la quota di chi ne ha
 * diritto e chiude quella scaduta.
 *
 * GIRA OGNI GIORNO, non ogni lunedì, e non è un dettaglio: i cicli partono
 * quando il cliente si abbona, quindi il «lunedì» di ognuno è un giorno
 * diverso. Un cron settimanale servirebbe solo chi si è iscritto quel giorno.
 *
 * È **idempotente**: `daFare` non ripete una quota già erogata, e sotto c'è
 * comunque un indice unico su (brand, ciclo). Girare due volte non regala due
 * settimane, e questa è la proprietà che permette di lanciarlo a mano quando
 * qualcosa è andato storto senza doverci pensare due volte.
 *
 * NON recupera le settimane saltate. Se il cron è stato fermo tre settimane,
 * quei crediti non sono dovuti: erogarli tutti insieme sarebbe esattamente
 * l'accumulo che il modello esclude.
 *
 * L'autenticazione: Vercel manda `Authorization: Bearer $CRON_SECRET` sui
 * suoi cron. Senza segreto configurato la rotta **rifiuta** invece di
 * fidarsi — è una rotta che regala valore, e una rotta così aperta è un
 * rubinetto nel senso sbagliato.
 */

function autorizzato(req: Request): boolean {
  const atteso = process.env.CRON_SECRET ?? "";
  if (!atteso) return false;
  const h = req.headers.get("authorization") ?? "";
  return h === `Bearer ${atteso}`;
}

async function giro(req: Request) {
  if (!autorizzato(req)) {
    // Il motivo resta nei log del server: dire a chi bussa *perché* non va
    // bene è un aiuto a chi sta provando.
    console.error("[cron/erogazione] rifiutato: CRON_SECRET mancante o diverso");
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const oggi = oggiRoma();
  const r = await eroga(oggi);
  const attivi = r.esiti.filter((e) => e.erogato > 0 || e.scaduto > 0);

  await registra({
    azione: "crediti_erogati",
    oggetto: oggi,
    dettaglio: {
      account: r.esiti.length,
      erogato: r.erogato,
      scaduto: r.scaduto,
      // I motivi si contano, non si elencano: con cento account la riga di
      // registro diventerebbe illeggibile, e il singolo caso si guarda
      // dall'esito della chiamata.
      fermi: r.esiti.filter((e) => e.motivo).length,
    },
  });

  return NextResponse.json({
    ok: true, giorno: oggi,
    erogato: r.erogato, scaduto: r.scaduto,
    toccati: attivi.length, esaminati: r.esiti.length,
    esiti: r.esiti,
  });
}

// Vercel Cron chiama in GET; il POST serve a lanciarlo a mano.
export const GET = giro;
export const POST = giro;
