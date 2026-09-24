"use client";

import { useEffect, useRef, useState } from "react";
import { VESTIARI } from "@/lib/studio/vestiari";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { STILI_AD } from "@/lib/studio/styles";
import AnimaScena, { type AnimaParametri } from "@/components/AnimaScena";
import SchedaGenerazione from "@/components/SchedaGenerazione";
import { VideoShade, ImgShade } from "@/components/Shade";
import { leggiJson } from "@/lib/leggi-json";

// La directory dei personaggi. Un avatar è due cose insieme:
//
//   le FOTO DI RIFERIMENTO — poche, bloccate: sono il volto, ed entrano in ogni
//   generazione. È l'unico modo per avere la stessa persona in tutte le clip.
//
//   la LIBRERIA — tutte le scene e le clip fatte con lui. Cresce senza limite e
//   non tocca l'identità: da qui si ripesca il materiale buono e lo si anima.
//
// Ogni cosa ha il suo cestino: se una generazione è venuta male, si butta.

type Avatar = { id: number; name: string; description: string | null; voce_descrizione?: string | null; vestiario?: string | null; reference_urls: string[]; voice_id: string | null; kie_voice_id?: string | null };
type VoceEleven = { voice_id: string; name: string; category: string | null; preview_url: string | null };
type Clip = { id: number; avatar_id: number; kind: string; url: string; prompt: string | null; style: string | null; created_at: string };

const eur = (v: number) => Number(v).toFixed(2).replace(".", ",") + " €";

export default function AvatarManager({ avatars: iniziali, clip: clipIniziali = [], lingua }: { avatars: Avatar[]; clip?: Clip[]; lingua?: string }) {
  const router = useRouter();
  const [avatars, setAvatars] = useState<Avatar[]>(iniziali);
  const [clip, setClip] = useState<Clip[]>(clipIniziali);
  const [inGen, setInGen] = useState<number[]>([]);
  const [nome, setNome] = useState("");
  const [descr, setDescr] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  // Il wizard «Nuovo avatar»: PRIMA il volto (foto vere o ritratto AI), poi
  // il nome. È l'ordine del mestiere: un avatar senza foto non tiene il
  // volto, e scoprirlo dopo aver compilato un form è scoprirlo tardi.
  const [nuovoAperto, setNuovoAperto] = useState(false);
  const [nuovoVia, setNuovoVia] = useState<"foto" | "ai" | null>(null);
  const [nuoveFoto, setNuoveFoto] = useState<File[]>([]);
  // Il compositore di scene, uno per avatar: idea + stile.
  const [idea, setIdea] = useState<Record<number, string>>({});
  const [stile, setStile] = useState<Record<number, string>>({});
  // Cosa genera il compositore: la SCENA (il personaggio, foto allegate) o
  // un'IMMAGINE libera nello stile scelto (prodotto, ambiente — lui non c'è).
  const [modo, setModo] = useState<Record<number, "scena" | "immagine">>({});
  // Quante prove con lo stesso prompt: 1 o 2. La seconda costa uguale e
  // serve al CONFRONTO — due uscite dello stesso prompt non sono mai uguali,
  // e scegliere la migliore è avere il controllo invece di subire il caso.
  const [quante, setQuante] = useState<Record<number, 1 | 2>>({});
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Le voci ElevenLabs per il selettore «voce del personaggio»: la coerenza
  // della voce passa da qui — la voce sta sull'AVATAR, non sparsa nelle scene.
  const [vociEleven, setVociEleven] = useState<VoceEleven[]>([]);
  useEffect(() => {
    let vivo = true;
    fetch("/api/studio/voci").then(leggiJson)
      .then((j) => { if (vivo && j.ok) setVociEleven(j.voci as VoceEleven[]); })
      .catch(() => {});
    return () => { vivo = false; };
  }, []);
  const provinoRef = useRef<HTMLAudioElement | null>(null);
  function provaVoceEleven(voiceId: string) {
    const url = vociEleven.find((x) => x.voice_id === voiceId)?.preview_url;
    if (!url) return;
    if (provinoRef.current) provinoRef.current.pause();
    provinoRef.current = new Audio(url);
    provinoRef.current.play().catch(() => { /* autoplay negato */ });
  }
  useEffect(() => () => { provinoRef.current?.pause(); }, []);
  async function salvaVoceAvatar(a: Avatar, campo: "voce" | "voce_kie", valore: string) {
    await post({ azione: "salva", id: a.id, [campo]: valore });
    setAvatars((cur) => cur.map((x) => (x.id === a.id
      ? { ...x, ...(campo === "voce" ? { voice_id: valore || null } : { kie_voice_id: valore.trim() || null }) }
      : x)));
    if (campo === "voce" && valore) provaVoceEleven(valore);
  }

  async function post(body: unknown) {
    const r = await fetch("/api/studio/avatar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try { return JSON.parse(await r.text()); } catch { return { ok: false, error: "Risposta non valida" }; }
  }
  async function postAsset(body: unknown) {
    const r = await fetch("/api/studio/assets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try { return JSON.parse(await r.text()); } catch { return { ok: false, error: "Risposta non valida" }; }
  }
  // Le azioni sulle QUATTRO anteprime della card: le stesse della pagina
  // dedicata — anima col popup-scena, scheda, cestino.
  const [daAnimare, setDaAnimare] = useState<Clip | null>(null);
  const [scheda, setScheda] = useState<number | null>(null);
  // Il menu della card: TUTTE le azioni vivono dietro il ＋. Tre bottoni
  // impilati sotto ogni miniatura facevano di ogni card una torre — la
  // griglia deve mostrare il lavoro, non la pulsantiera.
  const [menu, setMenu] = useState<number | null>(null);
  async function anima(c: Clip, p: AnimaParametri) {
    setBusy(`anima-${c.id}`); setMsg(null);
    const j = await postAsset({
      azione: "anima", id: c.id, durata: p.durata, formato: p.formato,
      ...(p.regia ? { prompt: p.regia } : {}), ...(p.speech ? { speech: p.speech } : {}),
      ...(p.mani !== "non_specificato" ? { mani: p.mani } : {}),
      ...(p.emozione ? { emozione: p.emozione } : {}),
      ...(p.voice_id ? { voice_id: p.voice_id } : {}),
      ...(p.lingua ? { lingua: p.lingua } : {}),
      ...(p.riferimenti.length ? { riferimenti: p.riferimenti } : {}),
      ...(p.muta ? { muta: true } : {}),
    });
    setMsg(j.ok ? `Clip avviata (${eur(j.stima)}): compare nella libreria dell'avatar.` : `Non parte: ${j.error}`);
    if (j.ok) { setDaAnimare(null); setInGen((g) => [...g, c.avatar_id]); avviaPolling(); }
    setBusy(null);
  }
  async function eliminaClip(c: Clip) {
    if (!confirm("Eliminare questo file? Sparisce anche dallo storage.")) return;
    setClip((cur) => cur.filter((x) => x.id !== c.id));
    const j = await postAsset({ azione: "elimina", id: c.id });
    if (!j.ok) { setMsg(`Non eliminato: ${j.error}`); await ricarica(); }
  }
  async function ricarica() {
    const r = await fetch("/api/studio/avatar");
    const j = await leggiJson(r);
    if (j.ok) {
      setAvatars(j.avatars); setClip(j.clip ?? []); setInGen(j.in_generazione ?? []);
      return (j.in_generazione ?? []).length;
    }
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
    if (nuovoVia === "ai" && !descr.trim()) { setMsg("Per il ritratto AI serve la descrizione: età, aspetto, come si veste."); return; }
    setBusy("crea");
    try {
      const j = await post({ azione: "crea", nome, descrizione: descr });
      if (!j.ok) { setMsg(j.error); return; }
      const id = Number(j.id);
      if (nuovoVia === "foto" && nuoveFoto.length) {
        for (const f of nuoveFoto) await caricaFotoId(id, f);
        setMsg(`${nome}: avatar creato con ${nuoveFoto.length} foto di riferimento. Ora ha un volto: ogni generazione lo allega.`);
      } else if (nuovoVia === "ai") {
        const r = await post({ azione: "genera_ritratto", id });
        if (r.ok) { setMsg(`${nome}: avatar creato, ritratto in generazione (${eur(r.stima)}) — compare da solo fra le foto di riferimento.`); setInGen((g) => [...g, id]); avviaPolling(); }
        else setMsg(`${nome}: avatar creato, ma il ritratto non è partito — ${r.error}`);
      }
      setNome(""); setDescr(""); setNuoveFoto([]); setNuovoVia(null); setNuovoAperto(false);
      await ricarica(); router.refresh();
    } finally { setBusy(null); }
  }

  async function salvaDescrizione(a: Avatar, testo: string) {
    if ((a.description ?? "") === testo) return;
    await post({ azione: "salva", id: a.id, descrizione: testo });
    setAvatars((cur) => cur.map((x) => (x.id === a.id ? { ...x, description: testo || null } : x)));
  }

  async function ritratto(a: Avatar) {
    setBusy(`gen-${a.id}`); setMsg(null);
    const j = await post({ azione: "genera_ritratto", id: a.id });
    if (j.ok) {
      setMsg(`Ritratto di ${a.name} in generazione (${eur(j.stima)}): compare qui da solo.`);
      setInGen((g) => [...g, a.id]); avviaPolling();
    } else setMsg(`${a.name}: ${j.error}`);
    setBusy(null);
  }

  // Una scena nuova con la stessa persona: non diventa riferimento, va in
  // libreria. È il modo per costruirsi un archivio riusabile del personaggio.
  async function generaScena(a: Avatar) {
    const prompt = (idea[a.id] ?? "").trim();
    const conLui = (modo[a.id] ?? "scena") === "scena";
    if (!prompt) { setMsg(`${a.name}: scrivi cosa ${conLui ? "deve succedere nella scena" : "si deve vedere nell'immagine"}.`); return; }
    const n = quante[a.id] ?? 1;
    setBusy(`scena-${a.id}`); setMsg(null);
    // Due prove = due job separati con lo stesso prompt: escono due immagini
    // diverse, si confrontano in libreria e si tiene la migliore.
    let riuscite = 0; let stimaTot = 0; let errore: string | null = null;
    for (let i = 0; i < n; i++) {
      const j = await post({ azione: conLui ? "genera_scena" : "genera_immagine", id: a.id, prompt, stile: stile[a.id] ?? "ugc" });
      if (j.ok) { riuscite++; stimaTot += Number(j.stima) || 0; }
      else { errore = j.error; break; }
    }
    if (riuscite > 0) {
      setMsg(`${a.name}: ${riuscite === 1 ? (conLui ? "scena" : "immagine") : `${riuscite} prove dello stesso prompt`} in generazione (${eur(stimaTot)})${errore ? ` — la seconda non è partita: ${errore}` : ""}. ${riuscite > 1 ? "Confrontale in libreria e tieni la migliore." : "Entra nella sua libreria appena pronta."}`);
      setIdea((c) => ({ ...c, [a.id]: "" }));
      setInGen((g) => [...g, a.id]); avviaPolling();
    } else setMsg(`${a.name}: ${errore}`);
    setBusy(null);
  }

  async function caricaFoto(a: Avatar, file: File) { return caricaFotoId(a.id, file); }
  async function caricaFotoId(avatarId: number, file: File) {
    setBusy(`up-${avatarId}`); setMsg(null);
    try {
      const firma = await leggiJson(await fetch("/api/studio/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ azione: "firma", nome: file.name }) }));
      if (!firma.ok) throw new Error(firma.error);
      const put = await fetch(firma.url, { method: "PUT", headers: { "content-type": file.type || "image/jpeg" }, body: file });
      if (!put.ok) throw new Error(`Upload fallito (${put.status})`);
      const reg = await leggiJson(await fetch("/api/studio/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ azione: "registra_avatar", avatar_id: avatarId, path: firma.path }) }));
      if (!reg.ok) throw new Error(reg.error);
      await ricarica();
    } catch (e) {
      setMsg("Foto non caricata: " + (e instanceof Error ? e.message : String(e)));
    } finally { setBusy(null); }
  }

  async function rimuovi(a: Avatar, url: string) {
    if (!confirm("Togliere questa foto dai riferimenti? Le prossime generazioni non la useranno più.")) return;
    await post({ azione: "rimuovi_riferimento", id: a.id, url });
    await ricarica();
  }
  async function elimina(a: Avatar) {
    if (!confirm(`Eliminare l'avatar "${a.name}"? La sua libreria resta, ma perde il personaggio.`)) return;
    await post({ azione: "elimina", id: a.id });
    await ricarica(); router.refresh();
  }

  return (
    <div className="av">
      {msg && <div className="sb-msg">{msg}</div>}

      {/* Il gesto principale, grosso e in testa: come «Crea un progetto» di
          CapCut. Tutto il resto della pagina è gestione; questo è l'inizio. */}
      <button className="st-banner" type="button" onClick={() => { setNuovoAperto(true); setNuovoVia(null); }}>
        <span className="st-banner-ic">＋</span>
        <span className="st-banner-t">
          <b>Crea un avatar</b>
          <em>Il volto che resta uguale in tutte le clip — parti dalle foto</em>
        </span>
      </button>

      {nuovoAperto && (
        <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) setNuovoAperto(false); }}>
          <div className="an-dlg av-nuovo-dlg">
            <div className="an-head">
              <b>Nuovo avatar</b>
              <span className="tk-muted">prima il volto, poi il nome: è quello che tiene ferme le clip</span>
              <button className="an-x" type="button" onClick={() => setNuovoAperto(false)} aria-label="Chiudi">✕</button>
            </div>

            {/* Passo 1 — il volto. Due strade grandi, spiegate. */}
            {!nuovoVia && (
              <div className="av-vie">
                <label className="av-via">
                  <input type="file" accept="image/*" multiple hidden
                    onChange={(e) => {
                      const fs = Array.from(e.target.files ?? []).slice(0, 6);
                      if (fs.length) { setNuoveFoto(fs); setNuovoVia("foto"); }
                    }} />
                  <span className="av-via-ic">📷</span>
                  <b>Carica le tue foto</b>
                  <em>La strada giusta se l&apos;avatar sei tu o una persona vera: 1–6 ritratti nitidi, il volto ben visibile.</em>
                </label>
                <button type="button" className="av-via" onClick={() => setNuovoVia("ai")}>
                  <span className="av-via-ic">✨</span>
                  <b>Fallo creare all&apos;AI</b>
                  <em>Descrivi la persona e il ritratto si genera: diventa la prima foto di riferimento.</em>
                </button>
              </div>
            )}

            {/* Passo 2 — nome (e descrizione, che per l'AI è il ritratto). */}
            {nuovoVia && (
              <div className="av-nuovo-p2">
                {nuovoVia === "foto" ? (
                  <p className="av-nuovo-nota">
                    <b>{nuoveFoto.length}</b> foto scelte — entrano come riferimenti: ogni generazione le allega.
                    <label className="day-link" style={{ cursor: "pointer", marginLeft: 6 }}>
                      cambia
                      <input type="file" accept="image/*" multiple hidden
                        onChange={(e) => { const fs = Array.from(e.target.files ?? []).slice(0, 6); if (fs.length) setNuoveFoto(fs); }} />
                    </label>
                  </p>
                ) : (
                  <p className="av-nuovo-nota">Il ritratto si genera dalla descrizione: più è concreta, più il volto è tuo.</p>
                )}
                <input value={nome} onChange={(e) => setNome(e.target.value)} autoFocus
                  placeholder="Nome (es. Laura, 45 anni)" />
                <textarea value={descr} onChange={(e) => setDescr(e.target.value)}
                  placeholder={nuovoVia === "ai"
                    ? "Descrizione PER IL RITRATTO: età, aspetto, capelli, come si veste, dove vive…"
                    : "Descrizione (facoltativa): età, aspetto, come si veste — aiuta le scene"} />
                <div className="snp-actions">
                  <button className="tk-btn" type="button" onClick={() => { setNuovoVia(null); setNuoveFoto([]); }}>← Indietro</button>
                  <button className="sb-all" type="button" onClick={crea}
                    disabled={busy === "crea" || !nome.trim() || (nuovoVia === "ai" && !descr.trim())}>
                    {busy === "crea" ? "Creo…" : nuovoVia === "foto" ? `Crea con ${nuoveFoto.length} foto` : "Crea e genera il ritratto"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="av-grid">
        {avatars.map((a) => {
          const mie = clip.filter((c) => c.avatar_id === a.id);
          const senzaFoto = (a.reference_urls?.length ?? 0) === 0;
          return (
            <div key={a.id} className="av-card">
              <div className="av-head">
                {/* Il nome porta al PROFILO: da lì si genera e si guarda tutto
                    quello che ha fatto, senza il popup che si chiude a ogni
                    giro. La card resta la scorciatoia, non l'unica strada. */}
                <Link className="av-nome-link" href={`/studio/avatar/${a.id}`}>{a.name} →</Link>
                <span className="av-conta">{mie.length} in libreria</span>
                <button className="rf-del" onClick={() => elimina(a)} type="button" title="Elimina l'avatar">🗑</button>
              </div>

              <textarea
                className="av-descr-edit" defaultValue={a.description ?? ""}
                placeholder="Descrizione: età, aspetto, come si veste, dove vive… (serve per generare il ritratto)"
                onBlur={(e) => salvaDescrizione(a, e.target.value.trim())}
              />

              {/* La scheda VOCE: gemella di quella del volto. Due o tre
                  tratti, ricopiati parola per parola in ogni clip parlata —
                  senza, lo stesso personaggio cambia voce a ogni clip. */}
              <textarea
                className="av-descr-edit" rows={2} defaultValue={a.voce_descrizione ?? ""}
                placeholder="La sua voce, in 2–3 tratti: es. «voce maschile calda e profonda, ~40 anni, parlata sicura e veloce». Entra in ogni clip in cui parla."
                onBlur={(e) => { const v = e.target.value.trim(); if ((a.voce_descrizione ?? "") !== v) { void post({ azione: "salva", id: a.id, voce_descrizione: v }); setAvatars((cur) => cur.map((x) => x.id === a.id ? { ...x, voce_descrizione: v || null } : x)); } }}
              />

              {/* Il VESTIARIO: i vestiti non stanno nelle foto del volto, e se
                  nessuno li scrive cambiano a ogni clip. Un preset riempie la
                  riga, che resta testo libero e si corregge. */}
              <div className="av-vest">
                <select className="sb-mani" value="" onChange={(e) => {
                  const v = VESTIARI.find((x) => x.id === e.target.value);
                  if (!v) return;
                  void post({ azione: "salva", id: a.id, vestiario: v.prompt });
                  setAvatars((cur) => cur.map((x) => x.id === a.id ? { ...x, vestiario: v.prompt } : x));
                }}>
                  <option value="">👔 Vestiario standard…</option>
                  {VESTIARI.map((v) => <option key={v.id} value={v.id}>{v.nome} — {v.quando}</option>)}
                </select>
                <textarea
                  key={`vest-${a.id}-${a.vestiario ?? ""}`}
                  className="av-descr-edit" rows={2} defaultValue={a.vestiario ?? ""}
                  placeholder="Come è vestito, identico in ogni clip: es. «maglione grigio a girocollo, jeans scuri, niente loghi». Entra in ogni prompt del personaggio."
                  onBlur={(e) => { const v = e.target.value.trim(); if ((a.vestiario ?? "") !== v) { void post({ azione: "salva", id: a.id, vestiario: v }); setAvatars((cur) => cur.map((x) => x.id === a.id ? { ...x, vestiario: v || null } : x)); } }}
                />
              </div>

              <div className="av-sez">Foto di riferimento — il volto, bloccato</div>
              <div className="av-refs">
                {(a.reference_urls ?? []).map((u) => (
                  <span className="av-ref" key={u}>
                    <img src={u} alt="" loading="lazy" />
                    <button onClick={() => rimuovi(a, u)} title="Togli dai riferimenti" type="button">✕</button>
                  </span>
                ))}
                {inGen.includes(a.id) && <span className="av-ref av-ref-gen">⏳</span>}
                {senzaFoto && !inGen.includes(a.id) && (
                  <span className="av-vuoto">Nessuna foto: la coerenza del volto non è garantita.</span>
                )}
              </div>
              <div className="av-actions">
                <button className="tk-btn" disabled={busy === `gen-${a.id}`} onClick={() => ritratto(a)} type="button">
                  ✨ {senzaFoto ? "Genera ritratto AI" : "Altro ritratto (stessa persona)"}
                </button>
                <label className="tk-btn">
                  Carica foto
                  <input type="file" accept="image/*" hidden
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) caricaFoto(a, f); }} />
                </label>
              </div>

              {/* La voce come identità, al pari del volto: due ruoli distinti.
                  ElevenLabs fa l'audio ♪ e le clip guidate dalla voce; la voce
                  KIE parla IN clip col lip-sync. La narrante fuoricampo resta
                  del progetto — non è un personaggio, è chi racconta. */}
              <div className="av-sez">Voce di {a.name} — coerente in ogni clip</div>
              <div className="av-voci">
                <label title="ElevenLabs: l'audio ♪ delle scene e le clip guidate dalla voce">
                  <span>🎙 ElevenLabs</span>
                  <select value={a.voice_id ?? ""} onChange={(e) => void salvaVoceAvatar(a, "voce", e.target.value)}>
                    <option value="">{vociEleven.length ? "— quella del progetto" : "Voci: configura ElevenLabs"}</option>
                    {vociEleven.map((v) => (
                      <option key={v.voice_id} value={v.voice_id}>{v.name}{v.category === "cloned" ? " · clone" : ""}</option>
                    ))}
                  </select>
                </label>
                <label title="KIE/Kling: la voce in clip usata da «Adatta lip-sync»">
                  <span>💋 KIE · lip-sync</span>
                  <input defaultValue={a.kie_voice_id ?? ""} placeholder="id voce Kling"
                    onBlur={(e) => void salvaVoceAvatar(a, "voce_kie", e.target.value)} />
                </label>
              </div>

              <div className="av-sez">{(modo[a.id] ?? "scena") === "scena" ? `Nuova scena con ${a.name}` : "Nuova immagine — senza personaggio"}</div>
              <div className="av-compose">
                <textarea
                  value={idea[a.id] ?? ""} onChange={(e) => setIdea((c) => ({ ...c, [a.id]: e.target.value }))}
                  placeholder={(modo[a.id] ?? "scena") === "scena"
                    ? "Cosa succede: dove si trova, cosa fa, come è inquadrata. Il volto lo mettono le foto."
                    : "Cosa si vede: il prodotto, un ambiente, un dettaglio. Il personaggio NON compare."}
                />
                <div className="av-compose-go">
                  <select value={modo[a.id] ?? "scena"}
                    title="Scena: il personaggio c'è, le sue foto entrano come riferimento. Immagine: solo lo stile, lui non compare."
                    onChange={(e) => setModo((c) => ({ ...c, [a.id]: e.target.value as "scena" | "immagine" }))}>
                    <option value="scena">👤 scena con {a.name}</option>
                    <option value="immagine">🖼 immagine libera</option>
                  </select>
                  <select value={stile[a.id] ?? "ugc"} onChange={(e) => setStile((c) => ({ ...c, [a.id]: e.target.value }))}>
                    {STILI_AD.map((s) => <option key={s.id} value={s.id}>{s.icon} {s.nome}</option>)}
                  </select>
                  <select value={quante[a.id] ?? 1} title="Quante prove con lo stesso prompt: con 2 confronti le uscite e tieni la migliore"
                    onChange={(e) => setQuante((c) => ({ ...c, [a.id]: Number(e.target.value) === 2 ? 2 : 1 }))}>
                    <option value={1}>×1</option>
                    <option value={2}>×2 — confronto</option>
                  </select>
                  <button className="sb-all" type="button"
                    disabled={busy === `scena-${a.id}` || (senzaFoto && (modo[a.id] ?? "scena") === "scena")}
                    title={(modo[a.id] ?? "scena") === "immagine"
                      ? "Genera un'immagine nello stile scelto: il personaggio non compare"
                      : senzaFoto ? "Serve almeno una foto di riferimento" : "Genera un'immagine della stessa persona in questa scena"}
                    onClick={() => generaScena(a)}>
                    {busy === `scena-${a.id}` ? "…" : (modo[a.id] ?? "scena") === "scena" ? "✨ Genera scena" : "✨ Genera immagine"}
                  </button>
                </div>
              </div>

              {/* Le ULTIME QUATTRO, complete: info, stile e azioni come sempre.
                  L'archivio intero sta nella pagina dedicata — la card resta
                  corta anche con novanta generazioni. */}
              <div className="av-sez">Ultime generazioni di {a.name}</div>
              {mie.length === 0 ? (
                <p className="av-vuoto">Ancora niente. Le scene generate qui sopra finiscono in questa directory, pronte da animare.</p>
              ) : (
                <>
                  <div className="av-dir">
                    {mie.slice(0, 4).map((c) => (
                      <figure key={c.id} className="av-dir-item" title={c.prompt ?? ""}>
                        {c.kind === "video"
                          ? <VideoShade src={c.url} controls playsInline preload="metadata" />
                          : <ImgShade src={c.url} alt={c.prompt ?? ""} loading="lazy" />}
                        <span className="av-dir-tipo">{c.kind === "video" ? "▶ clip" : "scena"}{c.style ? ` · ${c.style}` : ""}</span>
                        {/* Un bottone solo: il ＋ apre tutte le azioni. La card
                            mostra il lavoro, non la pulsantiera. */}
                        <button className={`av-piu ${menu === c.id ? "on" : ""}`} type="button"
                          aria-haspopup="menu" aria-expanded={menu === c.id}
                          title="Anima, scheda, scarica, elimina"
                          onClick={() => setMenu(menu === c.id ? null : c.id)}>＋</button>
                        {menu === c.id && (
                          <div className="av-menu" role="menu" onMouseLeave={() => setMenu(null)}>
                            {c.kind !== "video" && (
                              <button type="button" role="menuitem" disabled={busy === `anima-${c.id}`}
                                onClick={() => { setMenu(null); setDaAnimare(c); }}>
                                <i>▶</i><span><b>Anima</b><em>da scena a clip</em></span>
                              </button>
                            )}
                            <button type="button" role="menuitem"
                              onClick={() => { setMenu(null); setScheda(c.id); }}>
                              <i>ⓘ</i><span><b>Scheda</b><em>prompt, motore, costo</em></span>
                            </button>
                            <a role="menuitem" href={c.url} target="_blank" rel="noreferrer" download
                              onClick={() => setMenu(null)}>
                              <i>⬇</i><span><b>Scarica</b></span>
                            </a>
                            <div className="av-menu-sep" aria-hidden />
                            <button type="button" role="menuitem" className="pericolo"
                              onClick={() => { setMenu(null); void eliminaClip(c); }}>
                              <i>🗑</i><span><b>Elimina</b></span>
                            </button>
                          </div>
                        )}
                      </figure>
                    ))}
                  </div>
                  {mie.length > 4 && (
                    <Link className="av-peek-tutta" href={`/studio/avatar/${a.id}`}>
                      ▤ Guarda tutte · {mie.length} →
                    </Link>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>

      {scheda != null && <SchedaGenerazione assetId={scheda} onChiudi={() => setScheda(null)} />}
      {daAnimare && (
        <AnimaScena
          url={daAnimare.url}
          linguaCasa={lingua}
          busy={busy === `anima-${daAnimare.id}`}
          onGenera={(p) => void anima(daAnimare, p)}
          onChiudi={() => setDaAnimare(null)}
        />
      )}

    </div>
  );
}
