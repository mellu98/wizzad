import Link from "next/link";
import ScegliConto from "@/components/ScegliConto";
import { getServerSupabase } from "@/lib/supabase";
import { accessoNonConfigurato, utenteCorrente } from "@/lib/auth";

export const dynamic = "force-dynamic";

// La scelta dopo l'accesso: quale cappello indossi.
//
// Si vedono SOLO gli account su cui hai un posto, e il superadmin solo se il
// ruolo è il tuo. Sembra ovvio e non lo era: questa pagina elencava tutti i
// tenant della piattaforma a chiunque la aprisse — nome, piano e stato di ogni
// cliente — e mostrava il link alla plancia se esisteva UN superadmin
// qualsiasi, non se lo eri tu. Con un tenant non si vedeva; con cinque è una
// fuga.
//
// I brand del biglietto firmato sono la fonte: il browser non può
// aggiungersene uno. Il superadmin non ha l'elenco perché li vede tutti.
//
// Finché l'ambiente è aperto (nessun `ACCESSO_UTENTE`, nessuna password) non
// c'è nessuna sessione da cui filtrare: si mostra tutto e lo si DICHIARA,
// invece di far credere che ci sia un confine dove non c'è.
//
// Ci si arriva dall'accesso quando hai un posto su più account: prima non ci
// arrivava nessuno — l'accesso mandava tutti su `/panoramica` col primo account
// dell'elenco — e la pagina esisteva senza che niente la nominasse.

type Account = { id: number; brand: string; name: string; plan: string; status: string };

export default async function ScegliPage() {
  const supabase = getServerSupabase();
  const io = await utenteCorrente();
  const aperto = !io && accessoNonConfigurato();

  const accRes = await supabase.from("accounts").select("id, brand, name, plan, status").order("id");
  const tutti = (accRes.data as Account[]) ?? [];

  // Il superadmin li vede tutti; chiunque altro vede i suoi. Senza sessione
  // l'ambiente è aperto e non c'è niente su cui filtrare.
  const miei = io?.ruolo === "superadmin" || aperto
    ? tutti
    : tutti.filter((a) => (io?.brands ?? []).includes(a.brand)
        || (io?.brand ? a.brand === io.brand : false));
  const haSuperadmin = io?.ruolo === "superadmin";

  return (
    <div className="sc">
      <div className="sc-box">
        <div className="sc-logo">◈ wizzadd.ai</div>
        <h1 className="sc-tit">Dove vuoi entrare?</h1>
        <p className="sc-sub">
          I tuoi account e, se ti spetta, la plancia che li vede tutti.
        </p>

        <div className="sc-lista">
          {haSuperadmin && (
            <Link className="sc-card super" href="/admin">
              <span className="sc-ic">👁</span>
              <span className="sc-txt">
                <b>Superadmin</b>
                <em>Tutti i tenant: MRR, fatturato, spesa AI, ultima attività</em>
              </span>
              <span className="sc-vai">→</span>
            </Link>
          )}
          {miei.map((a) => (
            <ScegliConto key={a.id} brand={a.brand} nome={a.name}
              sotto={`piano ${a.plan} · ${a.status === "active" ? "attivo" : a.status}`} />
          ))}
        </div>

        {miei.length === 0 && (
          <p className="sc-nota sc-nota-ko">
            Nessun account associato a <b>{io?.email ?? "questo accesso"}</b>. Chiedi a chi gestisce
            la piattaforma di aggiungerti come membro: senza un posto su un account non c&apos;è
            niente da aprire.
          </p>
        )}

        <p className="sc-nota">
          Ogni account ha le <b>sue</b> integrazioni, le sue chiavi e i suoi numeri: niente si
          mescola. Il cambio account vive anche in topbar, dal selettore del brand.
          {aperto && (
            <>
              {" "}<b>Attenzione:</b> l&apos;accesso per utente non è ancora acceso
              (<code>ACCESSO_UTENTE</code>), quindi qui sono elencati tutti gli account e chiunque
              conosca l&apos;indirizzo può aprirli.
            </>
          )}
        </p>
      </div>
    </div>
  );
}
