"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

// La directory dei personaggi. Un avatar senza foto è solo un nome: da qui
// si genera il ritratto con l'AI (e ogni ritratto successivo parte dai
// precedenti, così è sempre la stessa persona) oppure si caricano foto.

type Avatar = { id: number; name: string; description: string | null; reference_urls: string[]; voice_id: string | null };

export default function AvatarManager({ avatars: iniziali }: { avatars: Avatar[] }) {
  const router = useRouter();
  const [avatars, setAvatars] = useState<Avatar[]>(iniziali);
  const [inGen, setInGen] = useState<number[]>([]);
  const [nome, setNome] = useState("");
  const [descr, setDescr] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  async function post(body: unknown) {
    const r = await fetch("/api/studio/avatar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try { return JSON.parse(await r.text()); } catch { return { ok: false, error: "Risposta non valida" }; }
  }
  async function ricarica() {
    const r = await fetch("/api/studio/avatar");
    const j = await r.json();
    if (j.ok) { setAvatars(j.avatars); setInGen(j.in_generazione ?? []); return (j.in_generazione ?? []).length; }
    return 0;
  }
  function avviaPolling() {
    if (pollRef.current) return;
    pollRef.current = setInterval(async () => {
      const attivi = await ricarica();
      if (attivi === 0 && pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    }, 7000);
  }
  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  async function crea() {
    if (!nome.trim() || busy) return;
    setBusy("crea");
    const j = await post({ azione: "crea", nome, descrizione: descr });
    if (j.ok) { setNome(""); setDescr(""); await ricarica(); router.refresh(); }
    else setMsg(j.error);
    setBusy(null);
  }

  async function ritratto(a: Avatar) {
    setBusy(`gen-${a.id}`); setMsg(null);
    const j = await post({ azione: "genera_ritratto", id: a.id });
    if (j.ok) {
      setMsg(`Ritratto di ${a.name} in generazione (${Number(j.stima).toFixed(2).replace(".", ",")} €): compare qui da solo.`);
      setInGen((g) => [...g, a.id]); avviaPolling();
    } else setMsg(`${a.name}: ${j.error}`);
    setBusy(null);
  }

  async function caricaFoto(a: Avatar, file: File) {
    setBusy(`up-${a.id}`); setMsg(null);
    try {
      const firma = await (await fetch("/api/studio/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ azione: "firma", nome: file.name }) })).json();
      if (!firma.ok) throw new Error(firma.error);
      const put = await fetch(firma.url, { method: "PUT", headers: { "content-type": file.type || "image/jpeg" }, body: file });
      if (!put.ok) throw new Error(`Upload fallito (${put.status})`);
      const reg = await (await fetch("/api/studio/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ azione: "registra_avatar", avatar_id: a.id, path: firma.path }) })).json();
      if (!reg.ok) throw new Error(reg.error);
      await ricarica();
    } catch (e) {
      setMsg("Foto non caricata: " + (e instanceof Error ? e.message : String(e)));
    } finally { setBusy(null); }
  }

  async function rimuovi(a: Avatar, url: string) {
    await post({ azione: "rimuovi_riferimento", id: a.id, url });
    await ricarica();
  }
  async function elimina(a: Avatar) {
    if (!confirm(`Eliminare l'avatar "${a.name}"?`)) return;
    await post({ azione: "elimina", id: a.id });
    await ricarica(); router.refresh();
  }

  return (
    <div className="av">
      {msg && <div className="sb-msg">{msg}</div>}

      <div className="av-grid">
        {avatars.map((a) => (
          <div key={a.id} className="av-card">
            <div className="av-head">
              <b>{a.name}</b>
              <button className="mk-rev" onClick={() => elimina(a)} type="button">Elimina</button>
            </div>
            {a.description && <p className="av-descr">{a.description}</p>}
            <div className="av-refs">
              {(a.reference_urls ?? []).map((u) => (
                <span className="av-ref" key={u}>
                  <img src={u} alt="" loading="lazy" />
                  <button onClick={() => rimuovi(a, u)} title="Rimuovi" type="button">✕</button>
                </span>
              ))}
              {inGen.includes(a.id) && <span className="av-ref av-ref-gen">⏳</span>}
              {(a.reference_urls?.length ?? 0) === 0 && !inGen.includes(a.id) && (
                <span className="av-vuoto">Nessuna foto: la coerenza del volto non è garantita.</span>
              )}
            </div>
            <div className="av-actions">
              <button className="tk-btn" disabled={busy === `gen-${a.id}`} onClick={() => ritratto(a)} type="button">
                ✨ {a.reference_urls?.length ? "Altro ritratto (stessa persona)" : "Genera ritratto AI"}
              </button>
              <label className="tk-btn">
                Carica foto
                <input type="file" accept="image/*" hidden
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) caricaFoto(a, f); }} />
              </label>
            </div>
          </div>
        ))}
      </div>

      <div className="av-new">
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome (es. Laura, 45 anni)" />
        <input value={descr} onChange={(e) => setDescr(e.target.value)}
          placeholder="Descrizione: età, aspetto, come si veste, dove vive…" />
        <button className="tk-btn" onClick={crea} disabled={!nome.trim() || busy === "crea"} type="button">
          ＋ Crea avatar
        </button>
      </div>
    </div>
  );
}
