"use client";

// Le ads e gli avatar di questo account, e dove mandarli.
//
// «Condiviso» qui vuol dire: le righe diventano del destinatario, i file restano
// gli stessi. Non c'è una riga che appartiene a due account — ogni lettura dello
// Studio filtra per brand, e una riga a metà non la vedrebbe nessuno dei due —
// ma non si duplica nemmeno un byte: un frame già generato è già stato pagato.
//
// La scelta che conta è **con o senza materiale**, ed è una scelta di soldi:
// con, il destinatario ha l'ad montabile subito e non spende niente; senza,
// riceve il template e genera sul suo budget.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Ad = { id: number; name: string; style: string | null; scene: number; clip: number; frame: number };
type Avatar = { id: number; name: string; foto: number; conVoce: boolean };
type Conto = { brand: string; name: string };

export default function AdminStudioTrasferisci({
  brand, ads, avatars, conti,
}: {
  brand: string; ads: Ad[]; avatars: Avatar[]; conti: Conto[];
}) {
  const router = useRouter();
  const altri = conti.filter((c) => c.brand !== brand);
  const [dove, setDove] = useState<Record<string, string>>({});
  const [materiale, setMateriale] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [note, setNote] = useState<string[] | null>(null);

  async function invia(corpo: Record<string, unknown>, chiave: string) {
    setBusy(chiave); setErrore(null); setNote(null);
    try {
      const r = await fetch("/api/admin/studio", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non riuscito"); setNote(j.note ?? null); return; }
      setNote(j.note ?? []);
      router.refresh();
    } catch (e) { setErrore((e as Error).message); }
    finally { setBusy(null); }
  }

  if (altri.length === 0) {
    return (
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head"><h3>Ads e avatar</h3></div>
        <p className="tk-muted" style={{ fontSize: 12 }}>
          C&apos;è un solo account: non c&apos;è nessun posto dove mandare le ads.
        </p>
      </div>
    );
  }

  return (
    <div className="panel adm-tra" style={{ marginTop: 18 }}>
      <div className="panel-head">
        <h3>Ads e avatar</h3>
        <span className="tk-muted">portali su un altro account</span>
      </div>

      {errore && <div className="mk-errore">{errore}</div>}
      {note && note.length > 0 && (
        <div className="adm-ok adm-tra-note">
          {note.map((n, i) => <p key={i}>{n}</p>)}
        </div>
      )}

      <label className="adm-tra-mat">
        <input type="checkbox" checked={materiale} onChange={(e) => setMateriale(e.target.checked)} />
        <span>
          <b>Porta anche il materiale già generato</b>
          <em>
            Acceso: frame e clip arrivano con gli stessi file — l&apos;ad è montabile subito e non
            costa niente. Spento: arrivano copione, regia e assetto, e il destinatario genera sul
            suo budget — serve quando il volto o il prodotto devono cambiare.
          </em>
        </span>
      </label>

      {ads.length === 0 ? (
        <p className="tk-muted" style={{ fontSize: 12 }}>Questo account non ha ancora ads nello Studio.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Ad</th><th>Stile</th><th style={{ textAlign: "right" }}>Materiale</th><th>Dove</th><th></th></tr>
            </thead>
            <tbody>
              {ads.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.name}</b> <span className="tk-muted">#{p.id}</span></td>
                  <td className="tk-muted">{p.style ?? "—"}</td>
                  <td style={{ textAlign: "right" }} className="tk-muted">
                    {p.scene} scene · {p.frame} frame · {p.clip} clip
                  </td>
                  <td>
                    <select value={dove[`p${p.id}`] ?? ""} onChange={(e) => setDove((d) => ({ ...d, [`p${p.id}`]: e.target.value }))}>
                      <option value="">scegli l&apos;account…</option>
                      {altri.map((c) => <option key={c.brand} value={c.brand}>{c.name}</option>)}
                    </select>
                  </td>
                  <td className="cre-az">
                    <button className="skl-ghost" type="button"
                      disabled={busy === `p${p.id}` || !dove[`p${p.id}`]}
                      onClick={() => invia({ azione: "progetto", progetto_id: p.id, a: dove[`p${p.id}`], con_materiale: materiale }, `p${p.id}`)}>
                      {busy === `p${p.id}` ? "Copio…" : "Copia →"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {avatars.length > 0 && (
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table>
            <thead>
              <tr><th>Avatar</th><th style={{ textAlign: "right" }}>Volto</th><th>Dove</th><th></th></tr>
            </thead>
            <tbody>
              {avatars.map((a) => (
                <tr key={a.id}>
                  <td><b>{a.name}</b></td>
                  <td style={{ textAlign: "right" }} className={a.foto > 0 ? "tk-muted" : "tk-bad"}>
                    {a.foto > 0 ? `${a.foto} foto` : "senza foto"}{a.conVoce ? " · con voce" : ""}
                  </td>
                  <td>
                    <select value={dove[`a${a.id}`] ?? ""} onChange={(e) => setDove((d) => ({ ...d, [`a${a.id}`]: e.target.value }))}>
                      <option value="">scegli l&apos;account…</option>
                      {altri.map((c) => <option key={c.brand} value={c.brand}>{c.name}</option>)}
                    </select>
                  </td>
                  <td className="cre-az">
                    <button className="skl-ghost" type="button"
                      disabled={busy === `a${a.id}` || !dove[`a${a.id}`]}
                      onClick={() => invia({ azione: "avatar", avatar_id: a.id, a: dove[`a${a.id}`] }, `a${a.id}`)}>
                      {busy === `a${a.id}` ? "Copio…" : "Copia →"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="sim-note">
        Gli <b>avatar e i luoghi</b> usati dall&apos;ad viaggiano con lei: se il destinatario ha già
        un avatar con lo stesso nome si riusa quello, altrimenti viene copiato con le sue foto di
        riferimento e la sua voce. Senza questa risoluzione il progetto copiato punterebbe agli
        avatar dell&apos;account di origine, e la generazione allegherebbe il volto di un altro
        cliente.
        {" "}La <b>voce unica</b> non si copia: è un file cronometrato su quel copione, e con
        un&apos;altra voce i tempi non tornano. Lo <b>storico della spesa</b> resta a chi ha pagato.
      </p>
    </div>
  );
}
