import { NextResponse } from "next/server";
import { concludiPerExternalId, chiudiJobScaduti } from "@/lib/studio/jobs";
import { avanzaCoda } from "@/lib/studio/coda";
import { tokenCallbackValido } from "@/lib/studio/callback";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Il collettore: la rotta che il fornitore chiama a lavoro finito.
//
// Ha la sua autenticazione nel path — come `/api/mcp/<token>` — perché KIE non
// sa mandare la password del browser né un cookie di sessione, ed è per questo
// che il prefisso è escluso dal Basic Auth nel middleware.
//
// Tre regole ferme.
//
// 1. **Il corpo non è una fonte.** Da qui si prende SOLO il `taskId`, e poi si
//    chiede al fornitore com'è andata con la stessa GET autenticata che usa il
//    polling. Un callback contraffatto fa rileggere uno stato già vero: non può
//    iniettare l'URL di un video né dichiarare completo un job mai partito.
//
// 2. **Il brand arriva dal job, non dalla richiesta.** Un webhook non porta
//    cookie: leggere il brand attivo qui avrebbe scritto l'asset nel tenant di
//    chi stava guardando lo schermo, o in nessuno.
//
// 3. **Si risponde 200 anche quando non c'è niente da fare.** Un fornitore che
//    riceve un errore riprova, e riprovare su un job già concluso è rumore. Il
//    200 dice «ricevuto», non «era importante».

type Corpo = {
  data?: { taskId?: string; task_id?: string };
  taskId?: string; task_id?: string;
};

function idDelTask(c: Corpo): string {
  return String(c.data?.taskId ?? c.data?.task_id ?? c.taskId ?? c.task_id ?? "").trim();
}

export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (!tokenCallbackValido(token)) {
    return NextResponse.json({ ok: false }, { status: 404 });
  }

  let corpo: Corpo;
  try { corpo = (await req.json()) as Corpo; } catch { corpo = {}; }
  const taskId = idDelTask(corpo);
  if (!taskId) return NextResponse.json({ ok: true, ignorato: "nessun taskId nel corpo" });

  const { esito, jobId } = await concludiPerExternalId(taskId);

  // Il metronomo della coda: ogni generazione che finisce libera un posto, e
  // il posto libero tira la voce successiva. È QUESTO che fa avanzare un
  // batch a scheda chiusa — il fornitore stesso spinge, a ogni consegna.
  // Un errore del giro non deve sporcare il 200 al fornitore: il suo callback
  // ha fatto il suo mestiere, il resto è nostro.
  const giro = await avanzaCoda(6).catch(() => null);

  // E i job scaduti si chiudono QUI, a ogni consegna: la rete dei timeout
  // viveva solo nel refresh della pagina (per brand, e solo se qualcuno la
  // guarda) e nel cron, che gira una volta al giorno. Un job senza callback
  // restava «in generazione» fino a 24 ore invece di 20 minuti. Ogni
  // consegna del fornitore è un momento in cui il server è sveglio comunque.
  const scaduti = await chiudiJobScaduti().catch(() => 0);

  return NextResponse.json({ ok: true, esito, job_id: jobId, coda: giro?.avviate ?? 0, scaduti });
}

// Alcuni fornitori verificano l'indirizzo con una GET prima di usarlo.
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (!tokenCallbackValido(token)) return NextResponse.json({ ok: false }, { status: 404 });
  return NextResponse.json({ ok: true, collettore: "studio/kie" });
}
