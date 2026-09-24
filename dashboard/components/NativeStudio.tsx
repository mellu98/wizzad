"use client";

// Le native: tre ingressi, una macchina, un lotto salvato.
//
// Il testo vende, la foto ferma: per questo il copy occupa lo schermo e la
// foto un angolo. Ogni passo mostra COSA il sistema ha capito prima di
// pagare quello dopo — la specifica si legge, i rilievi si leggono, la foto
// si vede — e il salvataggio è un gesto esplicito.

import { useEffect, useState } from "react";
import { LINGUE } from "@/lib/lingue";
import { leggiJson } from "@/lib/leggi-json";

type Spec = Record<string, unknown> & { parole?: number; foto?: string; alternative_screditate?: string[] };
type Rilievo = { gravita: "ferma" | "avvisa"; testo: string };
type Scritto = { copy: string; hook_varianti: string[]; narratori: string[]; titolo: string | null; nota: string | null; rilievi: Rilievo[]; hook_rilievi: string[]; parole: number };

async function post(body: unknown) {
  return leggiJson(await fetch("/api/studio/native", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
}
async function carica(file: File): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const firma = await leggiJson(await fetch("/api/studio/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ azione: "firma", nome: file.name }) }));
  if (!firma.ok) return { ok: false, error: firma.error ?? "caricamento non riuscito" };
  const su = await fetch(firma.url, { method: "PUT", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
  if (!su.ok) return { ok: false, error: `Storage HTTP ${su.status}` };
  const pub = await leggiJson(await fetch("/api/studio/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ azione: "url_pubblico", path: firma.path }) }));
  return pub.ok ? { ok: true, url: pub.url } : { ok: false, error: pub.error ?? "URL non disponibile" };
}
const eur = (n: number) => `${n.toFixed(2).replace(".", ",")} €`;

export default function NativeStudio({ linguaBrand, modelli }: { linguaBrand: string; modelli: { id: number; label: string; model_id: string; stima: number }[] }) {
  const [modo, setModo] = useState<"clona" | "concetto" | "statica">("clona");
  const [lingua, setLingua] = useState("");
  const [formato, setFormato] = useState("1:1");
  const [modello, setModello] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // ── Clona ──
  const [copyRif, setCopyRif] = useState("");
  const [fotoRif, setFotoRif] = useState<string | null>(null);
  const [spec, setSpec] = useState<Spec | null>(null);
  // ── Concetto ──
  const [concetto, setConcetto] = useState("");
  const [narratore, setNarratore] = useState("");
  const [angolo, setAngolo] = useState("");
  const [alternative, setAlternative] = useState("");
  // ── Risultato ──
  const [scritto, setScritto] = useState<Scritto | null>(null);
  const [copy, setCopy] = useState("");
  const [foto, setFoto] = useState<{ job: number | null; url: string | null; asset: number | null; stima: number | null }>({ job: null, url: null, asset: null, stima: null });
  const [salvato, setSalvato] = useState<number | null>(null);
  // La native aperta dalla card: si ri-salva sullo stesso id.
  const [pid, setPid] = useState<number | null>(null);
  useEffect(() => {
    const p = Number(new URLSearchParams(window.location.search).get("p"));
    if (!p) return;
    void (async () => {
      const r = await post({ azione: "leggi", id: p });
      if (!r.ok) { setErr(r.error); return; }
      const pr = r.progetto as { id: number; testo: string | null; lingua: string | null; aspect_ratio: string | null; angle: string | null; brief: string | null; bozza: { native?: Record<string, unknown> } | null };
      const n = pr.bozza?.native ?? {};
      setPid(pr.id); setCopy(pr.testo ?? ""); setLingua(pr.lingua ?? ""); setFormato(pr.aspect_ratio ?? "1:1");
      setAngolo(pr.angle ?? ""); setConcetto(pr.brief ?? ""); if (pr.brief) setModo("concetto");
      if (n.specifica) { setSpec(n.specifica as Spec); setModo("clona"); }
      if (typeof n.foto_url === "string" && n.foto_url) setFoto({ job: null, url: n.foto_url, asset: (n.asset_id as number | null) ?? null, stima: null });
      setScritto({
        copy: pr.testo ?? "", hook_varianti: (n.hook_varianti as string[]) ?? [], narratori: (n.narratori as string[]) ?? [],
        titolo: (n.titolo as string | null) ?? null, nota: null, rilievi: (n.rilievi as Rilievo[]) ?? [], hook_rilievi: [],
        parole: (pr.testo ?? "").split(/\s+/).filter(Boolean).length,
      });
    })();
  }, []);
  // ── Statica ──
  const [staticaUrl, setStaticaUrl] = useState<string | null>(null);
  const [testi, setTesti] = useState<{ lettura: string; primario: string; titolo: string; descrizione?: string; hook_varianti?: string[] } | null>(null);

  useEffect(() => {
    if (!foto.job || foto.url) return;
    const t = setInterval(async () => {
      const r = await post({ azione: "stato", job_id: foto.job });
      if (!r.ok) return;
      if (r.status === "done") setFoto((f) => ({ ...f, url: r.url, asset: r.asset_id }));
      if (r.status === "error") { setErr(r.error ?? "La foto non è venuta."); setFoto((f) => ({ ...f, job: null })); }
    }, 7000);
    return () => clearInterval(t);
  }, [foto.job, foto.url]);

  async function upload(file: File, dove: "rif" | "statica") {
    setErr(null); setBusy("carico");
    const u = await carica(file);
    setBusy(null);
    if (!u.ok) { setErr(u.error); return; }
    if (dove === "rif") setFotoRif(u.url); else setStaticaUrl(u.url);
  }

  async function analizza() {
    setErr(null); setBusy("analizzo"); setSpec(null);
    const r = await post({ azione: "analizza", copy: copyRif, foto_url: fotoRif, lingua: lingua || undefined });
    setBusy(null);
    if (!r.ok) { setErr(r.error); return; }
    setSpec(r.specifica);
  }

  async function scrivi() {
    setErr(null); setBusy("scrivo"); setScritto(null); setSalvato(null);
    const r = await post({ azione: "scrivi", specifica: modo === "clona" ? spec : undefined, concetto: modo === "concetto" ? concetto : undefined, narratore, angolo, alternative, lingua: lingua || undefined });
    setBusy(null);
    if (!r.ok) { setErr(r.error); return; }
    setScritto(r); setCopy(r.copy);
  }

  async function generaFoto() {
    setErr(null); setBusy("foto"); setFoto({ job: null, url: null, asset: null, stima: null });
    const r = await post({ azione: "foto", lettura_foto: spec?.foto ?? "", concetto: modo === "concetto" ? concetto : (typeof spec?.narratore === "string" ? spec.narratore : ""), foto_url: fotoRif, formato, modello: modello || undefined });
    setBusy(null);
    if (!r.ok) { setErr(r.error); return; }
    setFoto({ job: r.job_id, url: null, asset: null, stima: r.stima ?? null });
  }

  async function salva() {
    setErr(null); setBusy("salvo");
    const r = await post({ azione: "salva", id: pid ?? undefined, copy, hook_varianti: scritto?.hook_varianti ?? [], narratori: scritto?.narratori ?? [], titolo: scritto?.titolo ?? undefined, specifica: spec ?? undefined, asset_id: foto.asset ?? undefined, foto_url: foto.url ?? fotoRif ?? undefined, lingua: lingua || undefined, formato, angolo, concetto, rilievi: scritto?.rilievi ?? [], nome: scritto?.titolo ?? (copy.split("\n")[0] ?? "").slice(0, 80) });
    setBusy(null);
    if (!r.ok) { setErr(r.error); return; }
    setPid(r.id); setSalvato(r.id);
  }

  async function copyStatica() {
    if (!staticaUrl) return;
    setErr(null); setBusy("leggo"); setTesti(null);
    const r = await post({ azione: "copy_statica", url: staticaUrl, lingua: lingua || undefined, angolo });
    setBusy(null);
    if (!r.ok) { setErr(r.error); return; }
    setTesti(r);
  }

  async function salvaStatica() {
    if (!testi || !staticaUrl) return;
    setErr(null); setBusy("salvo");
    const r = await post({ azione: "salva", copy: testi.primario, hook_varianti: testi.hook_varianti ?? [], titolo: testi.titolo, descrizione: testi.descrizione, url: staticaUrl, lingua: lingua || undefined, formato, angolo, nome: testi.titolo });
    setBusy(null);
    if (!r.ok) { setErr(r.error); return; }
    setPid(r.id); setSalvato(r.id);
  }

  const ferme = (scritto?.rilievi ?? []).filter((r) => r.gravita === "ferma");

  return (
    <div className="nat">
      <nav className="strum-tabs">
        {([["clona", "🧬 Clona una native"], ["concetto", "💡 Da un concetto"], ["statica", "🖼 Copy per una statica"]] as const).map(([id, l]) => (
          <button key={id} type="button" className={`btn ${modo === id ? "primary" : "ghost"}`} onClick={() => { setModo(id); setErr(null); setSalvato(null); }}>{l}</button>
        ))}
        <span className="nat-spazio" />
        <select className="sb-mani" value={lingua} onChange={(e) => setLingua(e.target.value)} title="Lingua del copy">
          <option value="">🗣 Lingua del brand ({linguaBrand})</option>
          {LINGUE.map((l) => <option key={l.id} value={l.id}>{l.bandiera} {l.nome}</option>)}
        </select>
        <select className="sb-mani" value={formato} onChange={(e) => setFormato(e.target.value)} title="Formato della foto">
          {["1:1", "4:5", "9:16", "16:9"].map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
        {modelli.length > 0 && (
          <select className="sb-mani" value={modello} onChange={(e) => setModello(e.target.value)} title="Motore della foto">
            <option value="">Motore predefinito</option>
            {modelli.map((m) => <option key={m.id} value={m.model_id}>{m.label} · {eur(m.stima)}</option>)}
          </select>
        )}
      </nav>
      {err && <p className="pgd-warn">{err}</p>}

      {modo !== "statica" && (
        <div className="nat-griglia">
          <section className="strum-card">
            {modo === "clona" ? (
              <>
                <h3>1 · La native che gira</h3>
                <p className="pgd-nota">Incolla il copy intero e carica la sua foto. Il sistema la smonta in una specifica — struttura, narratore, voce, dove entra il prodotto, lunghezza — e non la riscrive: è quella che si riusa.</p>
                <textarea rows={10} value={copyRif} onChange={(e) => setCopyRif(e.target.value)} placeholder="Il copy della native, tutto…" />
                <label className="strum-campo">La sua foto <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0], "rif")} /></label>
                {fotoRif && <img src={fotoRif} alt="" className="nat-mini" />}
                <button className="btn primary" type="button" disabled={(!copyRif.trim() && !fotoRif) || !!busy} onClick={() => void analizza()}>{busy === "analizzo" ? "Smonto…" : "Smonta la native"}</button>
                {spec && (
                  <details className="nat-spec" open>
                    <summary>Cosa ho capito · {spec.parole ? `${spec.parole} parole` : ""}</summary>
                    <dl>
                      {Object.entries(spec).filter(([k]) => k !== "struttura").map(([k, v]) => (
                        <div key={k}><dt>{k.replace(/_/g, " ")}</dt><dd>{Array.isArray(v) ? v.join(" · ") : String(v)}</dd></div>
                      ))}
                      {Array.isArray(spec.struttura) && (
                        <div><dt>struttura</dt><dd>{(spec.struttura as { beat: string; cosa_fa: string; quota: number }[]).map((b) => `${b.beat} (${Math.round((b.quota ?? 0) * 100)}%): ${b.cosa_fa}`).join(" → ")}</dd></div>
                      )}
                    </dl>
                  </details>
                )}
              </>
            ) : (
              <>
                <h3>1 · Il concetto</h3>
                <p className="pgd-nota">Chi racconta, in che situazione, con che angolo. Il copy nasce dalla dottrina della lettera nativa e dalla Bibbia del brand; le alternative che nomini vengono scartate una per una.</p>
                <textarea rows={5} value={concetto} onChange={(e) => setConcetto(e.target.value)} placeholder="Es. una donna di 52 anni che ha scoperto dal dentista di digrignare da anni; la svolta arriva da un'amica…" />
              </>
            )}
            <input value={narratore} onChange={(e) => setNarratore(e.target.value)} placeholder="Narratore (opzionale): «Paolo, 47, geometra di Monza»" />
            <input value={angolo} onChange={(e) => setAngolo(e.target.value)} placeholder="Angolo (opzionale): altrimenti dalla Bibbia" />
            <input value={alternative} onChange={(e) => setAlternative(e.target.value)} placeholder="Alternative da scartare, separate da virgola (opzionale)" />
            <button className="btn primary" type="button" disabled={!!busy || (modo === "clona" ? !spec : !concetto.trim())} onClick={() => void scrivi()}>{busy === "scrivo" ? "Scrivo…" : "Scrivi la lettera"}</button>
          </section>

          <section className="strum-card nat-copy">
            <div className="strum-riga nat-testa">
              <h3>2 · La lettera</h3>
              {scritto && (
                <>
                  <button className="btn primary" type="button" disabled={!!busy || !copy.trim()} onClick={() => void salva()}>{busy === "salvo" ? "Salvo…" : pid ? "Salva le modifiche" : "Salva fra le tue ads"}</button>
                  {salvato && <a className="btn ghost" href="/studio">Salvata · cartella Native →</a>}
                </>
              )}
            </div>
            {!scritto && <p className="pgd-nota">Qui arriva il copy, con il controllo: lunghezza, hook entro 125 caratteri, prodotto che entra dopo un terzo, alternative nominate, chiusura morbida. Si corregge nel riquadro prima di salvare.</p>}
            {scritto && (
              <>
                <div className="nat-conto">{scritto.parole} parole{scritto.titolo ? ` · titolo: ${scritto.titolo}` : ""}{ferme.length ? ` · ${ferme.length} da sistemare` : " · passa il controllo"}</div>
                {scritto.rilievi.map((r, i) => <p key={i} className={r.gravita === "ferma" ? "pgd-warn" : "pgd-nota"}>{r.gravita === "ferma" ? "✕" : "△"} {r.testo}</p>)}
                {scritto.hook_rilievi.map((r, i) => <p key={`h${i}`} className="pgd-nota">△ {r}</p>)}
                {scritto.nota && <p className="pgd-nota">{scritto.nota}</p>}
                <textarea rows={22} value={copy} onChange={(e) => setCopy(e.target.value)} />
                {scritto.hook_varianti.length > 0 && (
                  <details className="nat-spec"><summary>{scritto.hook_varianti.length} hook alternativi · {scritto.narratori.length} narratori</summary>
                    <ul>{scritto.hook_varianti.map((h, i) => <li key={i}>{h}</li>)}</ul>
                    <ul>{scritto.narratori.map((n, i) => <li key={`n${i}`}>{n}</li>)}</ul>
                    <p className="pgd-nota">Su Meta gli hook sono varianti di testo primario dello stesso annuncio: da una lettera escono {scritto.hook_varianti.length + 1} ads senza toccare la struttura.</p>
                  </details>
                )}
                <div className="strum-riga">
                  <button className="btn ghost" type="button" disabled={!!busy || !!foto.job} onClick={() => void generaFoto()}>{busy === "foto" ? "Avvio…" : "3 · Genera la foto"}</button>
                  {foto.job && !foto.url && <span className="pgd-nota">Foto in generazione{foto.stima != null ? ` · ${eur(foto.stima)}` : ""}…</span>}
                  {foto.url && <img src={foto.url} alt="" className="nat-mini" />}
                  <button className="btn primary" type="button" disabled={!!busy || !copy.trim()} onClick={() => void salva()}>{busy === "salvo" ? "Salvo…" : pid ? "4 · Salva le modifiche" : "4 · Salva fra le tue ads"}</button>
                  {salvato && <a className="btn ghost" href="/studio">Salvata · cartella Native →</a>}
                </div>
                {!foto.url && <p className="pgd-nota">Si può salvare anche senza foto: la lettera è il 90% dell&apos;ad. La foto deve solo sembrare vera e un po&apos; strana, senza scritte.</p>}
              </>
            )}
          </section>
        </div>
      )}

      {modo === "statica" && (
        <div className="nat-griglia">
          <section className="strum-card">
            <h3>1 · La statica</h3>
            <p className="pgd-nota">Carica l&apos;immagine: il sistema la legge (promessa, pubblico, prova) e scrive il testo primario, il titolo e la descrizione del post che la accompagna.</p>
            <label className="strum-campo">Immagine <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0], "statica")} /></label>
            {staticaUrl && <img src={staticaUrl} alt="" className="nat-mini" />}
            <input value={angolo} onChange={(e) => setAngolo(e.target.value)} placeholder="Angolo (opzionale)" />
            <button className="btn primary" type="button" disabled={!staticaUrl || !!busy} onClick={() => void copyStatica()}>{busy === "leggo" ? "Leggo…" : "Scrivi i testi"}</button>
          </section>
          <section className="strum-card nat-copy">
            <h3>2 · I testi</h3>
            {testi ? (
              <>
                <p className="pgd-nota"><b>Lettura:</b> {testi.lettura}</p>
                <input value={testi.titolo} onChange={(e) => setTesti({ ...testi, titolo: e.target.value })} placeholder="Titolo" />
                <input value={testi.descrizione ?? ""} onChange={(e) => setTesti({ ...testi, descrizione: e.target.value })} placeholder="Descrizione" />
                <textarea rows={12} value={testi.primario} onChange={(e) => setTesti({ ...testi, primario: e.target.value })} />
                {testi.hook_varianti?.length ? <ul>{testi.hook_varianti.map((h, i) => <li key={i}>{h}</li>)}</ul> : null}
                <div className="strum-riga">
                  <button className="btn primary" type="button" disabled={!!busy} onClick={() => void salvaStatica()}>{busy === "salvo" ? "Salvo…" : "Salva fra le tue ads"}</button>
                  {salvato && <a className="btn ghost" href="/studio">Salvata · cartella Native →</a>}
                </div>
              </>
            ) : <p className="pgd-nota">Qui arrivano i testi, modificabili prima di salvare.</p>}
          </section>
        </div>
      )}
    </div>
  );
}
