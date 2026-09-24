"use client";

// Trascrivi: da un video, un audio o un link al testo — con chi parla, i
// tempi e i sottotitoli pronti da scaricare.
//
// Quello che ElevenLabs offre nella sua pagina, dentro lo Studio: lingua
// riconosciuta o scelta, separazione dei parlanti, eventi sonori, export SRT
// e VTT. In più, la cosa che ElevenLabs non sa fare: il testo trascritto
// prosegue — si riadatta al prodotto o diventa un'ad con un clic, senza
// copiarlo e incollarlo altrove.
//
// I file SRT/VTT/TXT si costruiscono nel browser da `trascrizione-export.ts`
// (puro, provato): i tempi parola per parola ci sono già, e un secondo giro
// dal server per formattarli sarebbe solo attesa.

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { leggiJson } from "@/lib/leggi-json";
import { caricaFile } from "@/lib/carica-file";
import { lasciaCopione } from "@/lib/passamano";
import { LINGUE } from "@/lib/lingue";
import {
  righe, srt, vtt, testo, parlanti, nomeParlante, minutoSecondo, type ParolaTrascritta,
} from "@/lib/studio/trascrizione-export";

type Esito = {
  parole: ParolaTrascritta[];
  lingua: string | null; probabilita: number | null; durata: number | null;
};

function scarica(nome: string, contenuto: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([contenuto], { type: `${tipo};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function TrascriviStudio() {
  const router = useRouter();
  const [fonte, setFonte] = useState<"file" | "link">("file");
  const [file, setFile] = useState<File | null>(null);
  const [link, setLink] = useState("");
  const [lingua, setLingua] = useState("");
  const [separa, setSepara] = useState(false);
  const [quanti, setQuanti] = useState("");
  const [eventi, setEventi] = useState(false);
  const [fase, setFase] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [esito, setEsito] = useState<Esito | null>(null);
  const [nomi, setNomi] = useState<Record<string, string>>({});
  const [vista, setVista] = useState<"testo" | "tempi" | "sottotitoli">("testo");
  const [perRiga, setPerRiga] = useState(8);

  // Il link incollato nella home arriva nell'indirizzo.
  useEffect(() => {
    const l = new URLSearchParams(window.location.search).get("link");
    if (l && /^https:\/\//i.test(l)) { setLink(l); setFonte("link"); }
  }, []);

  const puoPartire = !fase && (fonte === "file" ? !!file : /^https:\/\/\S+$/i.test(link.trim()));

  async function trascrivi() {
    setErr(null); setEsito(null);
    let url = link.trim();
    if (fonte === "file") {
      if (!file) return;
      setFase("Carico il file…");
      const up = await caricaFile(file);
      if (!up.ok) { setErr(`Caricamento non riuscito: ${up.error}`); setFase(null); return; }
      url = up.url;
    }
    setFase("Trascrivo… (circa un decimo della durata del video)");
    const r = await leggiJson(await fetch("/api/studio/strumenti", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        azione: "trascrivi", url, lingua: lingua || undefined,
        parlanti: separa, num_parlanti: separa && quanti ? Number(quanti) : undefined, eventi,
      }),
    }));
    setFase(null);
    if (!r.ok) { setErr(r.error); return; }
    const parole: ParolaTrascritta[] = [
      ...((r.parole ?? []) as ParolaTrascritta[]),
      ...((r.eventi ?? []) as ParolaTrascritta[]).map((e) => ({ ...e, evento: true })),
    ].sort((a, b) => a.da - b.da);
    if (parole.length === 0) { setErr("Nel file non c'è parlato riconoscibile."); return; }
    setEsito({ parole, lingua: r.lingua ?? null, probabilita: r.lingua_probabilita ?? null, durata: r.durata ?? null });
    setNomi({});
  }

  const chi = useMemo(() => (esito ? parlanti(esito.parole) : []), [esito]);
  const rr = useMemo(() => (esito ? righe(esito.parole, { perRiga, eventi }) : []), [esito, perRiga, eventi]);
  const conParlanti = chi.length > 1;
  const mostrato = useMemo(() => {
    if (!esito) return "";
    if (vista === "testo") return testo(esito.parole, { nomi, eventi });
    if (vista === "tempi") return testo(esito.parole, { nomi, eventi, tempi: true });
    return srt(rr, { nomi, conParlanti });
  }, [esito, vista, nomi, eventi, rr, conParlanti]);

  const base = (file?.name ?? "trascrizione").replace(/\.[^.]+$/, "");
  const copione = esito ? testo(esito.parole, { nomi, eventi: false }) : "";

  function prosegui(dove: "riadatta" | "ad") {
    lasciaCopione(copione, "trascrivi");
    router.push(dove === "riadatta" ? "/studio/strumenti/riadatta" : "/studio/nuovo/auto");
  }

  return (
    <div className="stm-corpo">
      <section className="strum-card">
        <div className="stm-segmenti" role="tablist" aria-label="Da dove">
          <button type="button" role="tab" aria-selected={fonte === "file"} className={fonte === "file" ? "on" : ""} onClick={() => setFonte("file")}>Carica un file</button>
          <button type="button" role="tab" aria-selected={fonte === "link"} className={fonte === "link" ? "on" : ""} onClick={() => setFonte("link")}>Incolla un link</button>
        </div>
        {fonte === "file" ? (
          <label className="stm-drop">
            <input type="file" accept="video/*,audio/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <span>{file ? file.name : "Scegli un video o un audio (MP4, MOV, MP3, WAV…)"}</span>
          </label>
        ) : (
          <>
            <input className="stm-input" type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.youtube.com/… oppure https://www.tiktok.com/…" />
            <p className="pgd-nota">YouTube, TikTok o un file pubblico. Se il video chiede il login, scaricalo e caricalo come file.</p>
          </>
        )}

        <div className="stm-opzioni">
          <label>Lingua
            <select className="sb-mani" value={lingua} onChange={(e) => setLingua(e.target.value)}>
              <option value="">Riconoscila da sola</option>
              {LINGUE.filter((l) => !l.id.includes("-")).map((l) => <option key={l.id} value={l.id}>{l.bandiera} {l.nome}</option>)}
            </select>
          </label>
          <label className="stm-check"><input type="checkbox" checked={separa} onChange={(e) => setSepara(e.target.checked)} /> Separa chi parla</label>
          {separa && (
            <label>Quante persone
              <select className="sb-mani" value={quanti} onChange={(e) => setQuanti(e.target.value)}>
                <option value="">Non lo so</option>
                {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          )}
          <label className="stm-check"><input type="checkbox" checked={eventi} onChange={(e) => setEventi(e.target.checked)} /> Segna risate, musica, applausi</label>
        </div>

        <div className="strum-riga">
          <button className="btn primary" type="button" disabled={!puoPartire} onClick={() => void trascrivi()}>{fase ? "Trascrivo…" : "Trascrivi"}</button>
          {fase && <span className="pgd-nota" role="status">{fase}</span>}
        </div>
        {err && <p className="pgd-warn" role="alert">{err}</p>}
      </section>

      {esito && (
        <section className="strum-card">
          <div className="stm-meta">
            <span>{esito.parole.filter((p) => !p.evento).length} parole</span>
            {esito.durata != null && <span>{minutoSecondo(esito.durata)} di audio</span>}
            {esito.lingua && <span>lingua: {esito.lingua}{esito.probabilita != null ? ` (${Math.round(esito.probabilita * 100)}%)` : ""}</span>}
            {chi.length > 0 && <span>{chi.length} {chi.length === 1 ? "voce" : "voci"}</span>}
          </div>

          {conParlanti && (
            <div className="stm-nomi">
              <span>Chi è chi:</span>
              {chi.map((id) => (
                <input key={id} className="stm-input corto" value={nomi[id] ?? ""} placeholder={nomeParlante(id) ?? id}
                  onChange={(e) => setNomi((n) => ({ ...n, [id]: e.target.value }))} aria-label={`Nome per ${nomeParlante(id)}`} />
              ))}
            </div>
          )}

          <div className="stm-segmenti" role="tablist" aria-label="Vista">
            {([["testo", "Testo"], ["tempi", "Con i tempi"], ["sottotitoli", "Sottotitoli"]] as const).map(([id, l]) => (
              <button key={id} type="button" role="tab" aria-selected={vista === id} className={vista === id ? "on" : ""} onClick={() => setVista(id)}>{l}</button>
            ))}
          </div>
          {vista === "sottotitoli" && (
            <label className="stm-opzioni">Parole per riga
              <select className="sb-mani" value={perRiga} onChange={(e) => setPerRiga(Number(e.target.value))}>
                <option value={4}>4 — per il feed verticale</option>
                <option value={8}>8 — sottotitolo classico</option>
              </select>
            </label>
          )}
          <textarea rows={14} readOnly value={mostrato} aria-label="Trascrizione" />

          <div className="strum-riga">
            <button className="btn ghost" type="button" onClick={() => void navigator.clipboard.writeText(mostrato)}>Copia</button>
            <button className="btn ghost" type="button" onClick={() => scarica(`${base}.txt`, testo(esito.parole, { nomi, eventi }), "text/plain")}>Scarica TXT</button>
            <button className="btn ghost" type="button" onClick={() => scarica(`${base}.srt`, srt(rr, { nomi, conParlanti }), "application/x-subrip")}>Scarica SRT</button>
            <button className="btn ghost" type="button" onClick={() => scarica(`${base}.vtt`, vtt(rr, { nomi, conParlanti }), "text/vtt")}>Scarica VTT</button>
          </div>

          <div className="stm-prosegui">
            <b>E adesso?</b>
            <button className="btn primary" type="button" onClick={() => prosegui("riadatta")}>Riadattalo per il mio prodotto →</button>
            <button className="btn" type="button" onClick={() => prosegui("ad")}>Fanne un&apos;ad così com&apos;è →</button>
          </div>
        </section>
      )}
    </div>
  );
}
