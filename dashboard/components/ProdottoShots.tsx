"use client";

// Le referenze visuali, nella Bibbia.
//
// Ogni scatto del catalogo è una card: perché serve, come farlo, e le foto
// reali caricate. Quali scatti servano dipende da COSA vende il brand: un
// e-commerce ha un packshot e una confezione, un personal brand la propria
// faccia e le copertine dei lead magnet, un prodotto digitale la schermata
// mentre lavora. Chiedere a tutti la foto della scatola è il modo più rapido
// di far chiudere la pagina.
//
// Le referenze d'identità entrano automaticamente nelle generazioni: sono
// quelle senza cui il modello inventa la cosa sbagliata.

import { useState } from "react";
import { shotPerTipo, ordinePriorita, type ShotProdotto } from "@/lib/studio/prodotto";

type Foto = { id: number; shot_id: string; url: string; note: string | null };

export default function ProdottoShots({ iniziali, tipo = null }: { iniziali: Foto[]; tipo?: string | null }) {
  const [foto, setFoto] = useState<Foto[]>(iniziali);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function post(body: unknown) {
    const r = await fetch("/api/studio/prodotto", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    try { return await r.json(); } catch { return { ok: false, error: `HTTP ${r.status}` }; }
  }

  async function carica(shot: ShotProdotto, file: File) {
    setBusy(shot.id); setMsg(null);
    try {
      const firma = await (await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "firma", nome: file.name }),
      })).json();
      if (!firma.ok) throw new Error(firma.error);
      const up = await fetch(firma.url, { method: "PUT", body: file, headers: { "Content-Type": file.type || "image/jpeg" } });
      if (!up.ok) throw new Error(`upload HTTP ${up.status}`);
      const reg = await post({ azione: "registra", shot_id: shot.id, path: firma.path });
      if (!reg.ok) throw new Error(reg.error);
      setFoto((f) => [{ id: reg.foto.id, shot_id: shot.id, url: reg.foto.url, note: null }, ...f]);
      setMsg(`«${shot.nome}» caricata${reg.verified ? " e verificata" : ""}.`);
    } catch (e) {
      setMsg(`${shot.nome}: ${e instanceof Error ? e.message : String(e)}`);
    } finally { setBusy(null); }
  }

  async function elimina(f: Foto) {
    if (!confirm("Eliminare questa foto?")) return;
    const j = await post({ azione: "elimina", id: f.id });
    if (j.ok) setFoto((cur) => cur.filter((x) => x.id !== f.id));
  }

  const catalogo = shotPerTipo(tipo);
  const shots = [...catalogo].sort((a, b) => ordinePriorita[a.priorita] - ordinePriorita[b.priorita]);
  const essenziali = catalogo.filter((s) => s.priorita === "essenziale");
  const essFatte = essenziali.filter((s) => foto.some((f) => f.shot_id === s.id)).length;

  return (
    <div>
      <p className="ps-prog">
        Referenze d&apos;identità: <b>{essFatte}/{essenziali.length} essenziali caricate</b>.
        {essFatte < essenziali.length
          ? " Senza queste, il modello inventa un prodotto che non è il tuo: sono le prime da fare."
          : " Le generazioni con il prodotto le allegano in automatico."}
      </p>
      {msg && <div className="sb-msg" style={{ marginBottom: 10 }}>{msg}</div>}

      <div className="ps-grid">
        {shots.map((s) => {
          const mie = foto.filter((f) => f.shot_id === s.id);
          const cls = mie.length > 0 ? "ok" : s.priorita === "essenziale" ? "manca-ess" : "";
          return (
            <div key={s.id} className={`ps-card ${cls}`}>
              <div className="ps-head">
                <span>{s.icon}</span>
                <b>{s.nome}</b>
                <span className={`ps-pri ${s.priorita}`}>{mie.length > 0 ? `${mie.length} foto` : s.priorita}</span>
              </div>
              <p className="ps-perche">{s.perche}</p>
              <p className="ps-come">📷 {s.come}</p>
              {mie.length > 0 && (
                <div className="ps-foto">
                  {mie.map((f) => (
                    <figure key={f.id}>
                      <img src={f.url} alt={s.nome} loading="lazy" />
                      <button className="rf-del" type="button" title="Elimina" onClick={() => elimina(f)}>🗑</button>
                    </figure>
                  ))}
                </div>
              )}
              <label className="tk-btn ps-up" style={{ cursor: busy === s.id ? "wait" : "pointer" }}>
                {busy === s.id ? "Carico…" : mie.length ? "＋ Aggiungi un'altra" : "↑ Carica la foto"}
                <input type="file" accept="image/*" hidden disabled={busy === s.id}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) carica(s, f); e.target.value = ""; }} />
              </label>
              <span className="ps-uso">{s.uso}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
