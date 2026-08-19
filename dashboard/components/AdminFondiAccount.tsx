"use client";

// La zona rossa della scheda account: fondere questo account in un altro e
// spegnerlo. È l'operazione più irreversibile della plancia, quindi il
// bottone non basta: si sceglie la destinazione, si legge COSA succede
// (contenuto trasferito, spesa che resta, chiavi revocate) e si scrive il
// nome dell'account per confermare. Il report torna riga per riga.

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminFondiAccount({ brand, altri }: {
  brand: string;
  altri: { brand: string; name: string }[];
}) {
  const router = useRouter();
  const [dest, setDest] = useState("");
  const [conferma, setConferma] = useState("");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<string[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function esegui() {
    if (busy || !dest || conferma.trim().toLowerCase() !== brand) return;
    setBusy(true); setErr(null); setReport(null);
    try {
      const r = await fetch("/api/admin/account", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "fondi_ed_elimina", brand, destinazione: dest }),
      });
      const j = await r.json();
      if (!j.ok) { setErr(j.error ?? "fusione fallita"); setReport(j.report ?? null); return; }
      setReport(j.report ?? []);
      // L'account non esiste più: si torna alla plancia dopo aver letto.
      setTimeout(() => router.push("/admin"), 6000);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  return (
    <div className="panel panel-allarme" style={{ marginTop: 18 }}>
      <div className="panel-head">
        <h3>Elimina questo account</h3>
        <span className="tk-bad">irreversibile</span>
      </div>
      <p className="sim-note">
        Il <b>contenuto</b> — ads, scene, libreria, avatar, luoghi, cartelle, Bibbia — viene
        trasferito all&apos;account che scegli (gli omonimi si rinominano, le sezioni di Bibbia
        doppie finiscono nello storico del destinatario). Lo <b>storico di spesa resta qui</b>{" "}
        come archivio, le <b>chiavi MCP vengono revocate</b> e i <b>membri non si trasferiscono</b>:
        un accesso non si sposta da solo. Poi l&apos;account viene eliminato.
      </p>
      <div className="af-editor-actions" style={{ marginTop: 10 }}>
        <select value={dest} onChange={(e) => setDest(e.target.value)} disabled={busy}>
          <option value="">Trasferisci tutto a…</option>
          {altri.map((a) => <option key={a.brand} value={a.brand}>{a.name} ({a.brand})</option>)}
        </select>
        <input value={conferma} onChange={(e) => setConferma(e.target.value)} disabled={busy}
          placeholder={`Scrivi «${brand}» per confermare`} style={{ minWidth: 220 }} />
        <button className="tk-btn tk-btn-rosso" type="button" onClick={esegui}
          disabled={busy || !dest || conferma.trim().toLowerCase() !== brand}>
          {busy ? "Fondo ed elimino…" : "🗑 Trasferisci tutto ed elimina"}
        </button>
      </div>
      {err && <p className="tk-bad" style={{ marginTop: 10, fontSize: 12.5 }}>{err}</p>}
      {report && report.length > 0 && (
        <ul className="sim-note" style={{ marginTop: 10 }}>
          {report.map((r) => <li key={r}>· {r}</li>)}
        </ul>
      )}
    </div>
  );
}
