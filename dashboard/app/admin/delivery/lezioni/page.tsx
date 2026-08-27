import Link from "next/link";
import { argomentiLetti } from "@/lib/delivery-lettura";
import { daRegistrare } from "@/lib/delivery-conti";

export const dynamic = "force-dynamic";
export const metadata = { title: "Lezioni da registrare" };

// Cosa conviene registrare come lezione, e cosa no.
//
// Il test è quello del manuale, preso alla lettera: «se lo registro una
// volta, funziona uguale per 100 clienti?». Un argomento diventa una lezione
// solo se NON è su misura — se per dirlo bisogna guardare il materiale di
// quel cliente, quello è esattamente il lavoro della call.
//
// La soglia è su trascrizioni DISTINTE, non su occorrenze: ripetersi tre
// volte nella stessa call è una call disordinata, non un buco nel corso.
export default async function LezioniPage() {
  const argomenti = await argomentiLetti();
  const proposte = daRegistrare(argomenti);

  // Quello che è stato scartato, e perché: senza, la pagina sembra vuota
  // quando invece ha guardato e ha deciso di no.
  const perTema = new Map<string, { call: Set<number>; suMisura: number }>();
  for (const a of argomenti) {
    const k = a.tema.trim().toLowerCase();
    if (!k) continue;
    const v = perTema.get(k) ?? { call: new Set<number>(), suMisura: 0 };
    v.call.add(a.trascrizione_id);
    if (a.su_misura) v.suMisura += 1;
    perTema.set(k, v);
  }
  const suMisura = [...perTema.entries()]
    .filter(([, v]) => v.suMisura > 0 && v.call.size >= 2)
    .map(([tema, v]) => ({ tema, volte: v.call.size }))
    .sort((a, b) => b.volte - a.volte).slice(0, 12);

  return (
    <main className="main">
      <div className="dt-testa">
        <div>
          <h1 className="tc-title">Lezioni da registrare</h1>
          <p className="tc-sub">
            Cosa i coach ripetono a voce senza guardare il materiale del cliente.
            Quello si registra una volta e vale per tutti.
          </p>
        </div>
        <div className="dt-link">
          <Link href="/admin/delivery">← delivery</Link>
          <Link href="/admin/delivery/trascrizioni">trascrizioni</Link>
        </div>
      </div>

      {argomenti.length === 0 ? (
        <p className="kb-vuoto">
          Nessuna trascrizione è ancora stata letta. Questa pagina si riempie da sé:
          carica le trascrizioni e falle leggere, e gli argomenti che tornano
          compaiono qui.
        </p>
      ) : (
        <>
          <section className="del-blocco">
            <h2>Da registrare <span className="tk-muted">{proposte.length}</span></h2>
            {proposte.length === 0 ? (
              <p className="pt-vuoto">
                Niente ha ancora superato la soglia. Non è un errore: significa che
                quello che i coach spiegano è ogni volta legato al caso di quel
                cliente — cioè è call, non corso.
              </p>
            ) : (
              <ul className="lz">
                {proposte.map((p) => (
                  <li key={p.tema}>
                    <b>{p.tema}</b>
                    <span className="lz-n">{p.volte} call diverse</span>
                    {p.tappe.length > 0 && (
                      <span className="lz-t">{p.tappe.map((t) => `(${t})`).join(" ")}</span>
                    )}
                    <span className="lz-p">{p.motivo}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {suMisura.length > 0 && (
            <section className="del-blocco">
              <h2>Restano in call <span className="tk-muted">{suMisura.length}</span></h2>
              <p className="pt-vuoto">
                Tornano spesso, ma almeno una volta sono stati spiegati guardando il
                materiale di quel cliente. Una sola lettura «su misura» basta a
                tenerli fuori dal corso: nel dubbio si tiene in call, perché una
                lezione sbagliata la guardano cento persone e nessuna può
                correggerla.
              </p>
              <ul className="lz spenta">
                {suMisura.map((s) => (
                  <li key={s.tema}><b>{s.tema}</b><span className="lz-n">{s.volte} call</span></li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}
