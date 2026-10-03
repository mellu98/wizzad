import Link from "next/link";
import { salute } from "@/lib/salute";
import Testata from "@/components/Testata";

export const dynamic = "force-dynamic";
export const metadata = { title: "Salute — wizzadd.ai" };

// La stanza delle spie: il sistema in una schermata.
//
// Ogni spia è una misura fatta ADESSO con la sua soglia scritta accanto:
// verde = dentro, giallo = da guardare, rosso = sta costando. Ricaricare la
// pagina rimisura tutto — niente cache, niente numeri di ieri.
export default async function SalutePage() {
  const s = await salute();
  const rossi = s.spie.filter((x) => x.stato === "rosso").length;
  const gialli = s.spie.filter((x) => x.stato === "giallo").length;

  return (
    <>
      <Testata titolo="Salute del sistema" aiuto={<><b>Le spie, misurate adesso</b> — ogni riga è una query fatta al caricamento, con la soglia dichiarata accanto: sai esattamente quando una spia cambia colore. Ricarica per rimisurare.</>} />

      <p className="tk-muted" style={{ marginBottom: 14 }}>
        {rossi === 0 && gialli === 0
          ? "✅ Tutto verde."
          : `${rossi ? `🔴 ${rossi} da sistemare` : ""}${rossi && gialli ? " · " : ""}${gialli ? `🟡 ${gialli} da guardare` : ""}`}
        {" · misurato "}{new Date(s.misurato_il).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
      </p>

      <div className="sal-griglia">
        {s.spie.map((sp) => (
          <div key={sp.id} className={`sal-card ${sp.stato}`}>
            <div className="sal-testa">
              <span className="sal-luce" aria-label={sp.stato} />
              <b>{sp.nome}</b>
              {sp.href && <Link className="sal-vai" href={sp.href}>→</Link>}
            </div>
            <div className="sal-valore">{sp.valore}</div>
            <div className="sal-soglia">{sp.soglia}</div>
            {sp.dettaglio && <div className="sal-dett">{sp.dettaglio}</div>}
          </div>
        ))}
      </div>
    </>
  );
}
