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
import CreativoCard from "@/components/CreativoCard";

type Ad = {
  id: number; name: string; style: string | null; scene: number; clip: number; frame: number;
  copertina: string | null; formato: string; angolo: string | null;
};
type Avatar = { id: number; name: string; foto: number; conVoce: boolean; anteprima: string | null; usato: number };
type Conto = { brand: string; name: string };

export default function AdminStudioTrasferisci({
  brand, ads, avatars, conti,
}: {
  brand: string; ads: Ad[]; avatars: Avatar[]; conti: Conto[];
}) {
  const router = useRouter();
  const altri = conti.filter((c) => c.brand !== brand);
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
        <div className="crv-griglia">
          {ads.map((p) => (
            <CreativoCard key={p.id}
              titolo={p.name} sotto={p.angolo} badge={p.style ?? "senza stile"}
              anteprima={p.copertina} formato={p.formato}
              righe={[
                { eti: "scene", val: String(p.scene) },
                { eti: "frame", val: String(p.frame) },
                { eti: "clip", val: String(p.clip), forte: p.clip > 0, brutto: p.clip === 0 },
              ]}
              avviso={p.clip === 0 ? "Nessuna clip generata: chi la riceve dovrà generarla sul suo budget." : null}
              destinazioni={altri} occupato={busy === `p${p.id}`}
              pericolo={`L'ad «${p.name}» esce da questo account con le sue ${p.scene} scene e ${p.clip} clip.`}
              onCopia={(a) => invia({ azione: "progetto", progetto_id: p.id, a, modo: "copia", con_materiale: materiale }, `p${p.id}`)}
              onSposta={(a) => invia({ azione: "progetto", progetto_id: p.id, a, modo: "sposta" }, `p${p.id}`)}
            />
          ))}
        </div>
      )}

      {avatars.length > 0 && (
        <div className="crv-griglia crv-griglia-av">
          {avatars.map((a) => (
            <CreativoCard key={a.id}
              titolo={a.name}
              sotto={a.usato > 0 ? `in ${a.usato} scene` : "mai usato in un'ad"}
              badge="avatar" anteprima={a.anteprima} formato="1:1"
              righe={[
                { eti: "foto", val: String(a.foto), forte: a.foto > 0, brutto: a.foto === 0 },
                { eti: "voce", val: a.conVoce ? "sì" : "no" },
              ]}
              avviso={a.foto === 0
                ? "Senza foto di riferimento il volto cambia a ogni clip."
                : a.usato > 0 ? "Usato da ads di questo account: lo spostamento verrà rifiutato, usa la copia." : null}
              destinazioni={altri} occupato={busy === `a${a.id}`}
              pericolo={a.usato > 0
                ? `Attenzione: è usato in ${a.usato} scene di questo account. Lo spostamento verrà rifiutato per non lasciarle senza volto.`
                : `L'avatar «${a.name}» esce da questo account con le sue ${a.foto} foto. Nessuna ad lo usa.`}
              onCopia={(dest) => invia({ azione: "avatar", avatar_id: a.id, a: dest, modo: "copia" }, `a${a.id}`)}
              onSposta={(dest) => invia({ azione: "avatar", avatar_id: a.id, a: dest, modo: "sposta" }, `a${a.id}`)}
            />
          ))}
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
