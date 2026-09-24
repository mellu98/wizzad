"use client";

// Il regalo di benvenuto, in tre passi come una lezione di Duolingo: un
// gesto per schermata, la barra che avanza, e alla fine una cosa VERA — la
// tua prima clip. Il valore si mostra prima di chiederlo: chi vede la
// propria faccia parlare in una clip capisce il prodotto meglio di dieci
// pagine di spiegazioni.
//
// La coda fa il lavoro sporco: la pagina carica la foto, preme, e poi
// guarda — ogni sguardo (`anteprima`) è anche un giro di motore.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useT } from "@/components/LinguaProvider";
import { leggiJson } from "@/lib/leggi-json";

type Scena = { start_image_url: string | null; video_url: string | null; status: string | null; error: string | null };

export default function StudioBenvenuto() {
  const t = useT();
  const [passo, setPasso] = useState<1 | 2 | 3>(1);
  const [foto, setFoto] = useState<{ path: string; anteprima: string } | null>(null);
  const [consenso, setConsenso] = useState(false);
  const [nome, setNome] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [progettoId, setProgettoId] = useState<number | null>(null);
  const [scena, setScena] = useState<Scena | null>(null);
  const vivo = useRef(true);
  useEffect(() => () => { vivo.current = false; }, []);

  const [senzaMotore, setSenzaMotore] = useState(false);

  // Già usato? Si riparte da dove si era: il regalo è uno, il risultato resta.
  // E se il motore manca, lo si dice al passo 1 — non alla fine.
  useEffect(() => {
    void fetch("/api/studio/benvenuto", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "stato" }),
    }).then(leggiJson).then((j) => {
      if (!j?.ok) return;
      if (j.usato) { setProgettoId(j.progetto_id); setPasso(3); }
      if (j.motore === false) setSenzaMotore(true);
    }).catch(() => {});
  }, []);

  async function caricaFoto(file: File) {
    setBusy(true); setMsg(null);
    try {
      const firma = await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "firma", nome: file.name, content_type: file.type }),
      }).then(leggiJson);
      if (!firma.ok) { setMsg(firma.error ?? t("upload non firmato")); return; }
      const put = await fetch(firma.url, { method: "PUT", headers: { "Content-Type": file.type || "image/jpeg", "x-upsert": "true" }, body: file });
      if (!put.ok) { setMsg(`${t("caricamento fallito")} (HTTP ${put.status})`); return; }
      setFoto({ path: firma.path, anteprima: URL.createObjectURL(file) });
      setPasso(2);
    } finally { setBusy(false); }
  }

  async function genera() {
    if (!foto || !consenso || busy) return;
    setBusy(true); setMsg(null);
    try {
      const j = await fetch("/api/studio/benvenuto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "crea", path: foto.path, nome: nome.trim() || undefined, consenso }),
      }).then(leggiJson);
      if (!j.ok) { setMsg(j.error ?? t("non riuscito")); if (j.progetto_id) { setProgettoId(j.progetto_id); setPasso(3); } return; }
      setProgettoId(j.progetto_id); setPasso(3);
    } finally { setBusy(false); }
  }

  // Il passo 3 guarda finché la clip arriva: frame prima (≈40s), clip poi
  // (≈2 min). Ogni sguardo spinge anche la coda.
  useEffect(() => {
    if (passo !== 3) return;
    let fermo = false;
    const giro = async () => {
      const j = await fetch("/api/studio/benvenuto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "anteprima" }),
      }).then(leggiJson).catch(() => null);
      if (!vivo.current || fermo) return;
      if (j?.ok && j.scena) {
        setScena(j.scena as Scena);
        if ((j.scena as Scena).video_url || (j.scena as Scena).error) return; // finito
      }
      setTimeout(() => void giro(), 8000);
    };
    void giro();
    return () => { fermo = true; };
  }, [passo]);

  const barra = passo === 1 ? 10 : passo === 2 ? 45 : scena?.video_url ? 100 : scena?.start_image_url ? 80 : 60;

  return (
    <div className="bnv">
      <div className="bnv-barra"><i style={{ width: `${barra}%` }} /></div>

      {passo === 1 && (
        <section className="bnv-card">
          {senzaMotore && (
            <p className="fg-msg">
              {t("Prima serve il motore: collega la tua chiave KIE in Integrazioni (2 minuti), poi torna qui — la clip è pronta a partire.")}{" "}
              <Link href="/integrazioni">{t("Vai a Integrazioni")} →</Link>
            </p>
          )}
          <h1>{t("Facciamo subito una cosa vera")} ✨</h1>
          <p>{t("Carica una tua foto — un ritratto, anche dal telefono — e in un paio di minuti ti mostriamo la tua prima clip: tu, in uno studio podcast, che dai il benvenuto. Te la regaliamo noi.")}</p>
          <label className="sb-all bnv-cta">
            {busy ? t("Carico…") : `📷 ${t("Carica una tua foto")}`}
            <input type="file" accept="image/*" style={{ display: "none" }}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void caricaFoto(f); e.target.value = ""; }} />
          </label>
          <p className="tk-muted">{t("Funziona meglio con un ritratto frontale, ben illuminato, senza occhiali da sole.")}</p>
        </section>
      )}

      {passo === 2 && foto && (
        <section className="bnv-card">
          <h1>{t("Eccoti")} 👋</h1>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="bnv-foto" src={foto.anteprima} alt="" />
          <label className="ve-riga" style={{ maxWidth: 380, margin: "10px auto" }}>
            <span>{t("Come ti chiami? (entra nella battuta)")}</span>
            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder={t("il tuo nome")} />
          </label>
          <label className="ve-check bnv-consenso">
            <input type="checkbox" checked={consenso} onChange={(e) => setConsenso(e.target.checked)} />
            <span>{t("Ho i diritti su questa immagine (è mia, o ho il permesso della persona ritratta) e acconsento a usarla per generare video.")}</span>
          </label>
          <button className="sb-all bnv-cta" type="button" disabled={!consenso || busy} onClick={() => void genera()}>
            {busy ? t("Preparo…") : `🎬 ${t("Genera la mia clip (regalo)")}`}
          </button>
          {msg && <p className="fg-msg">{msg}</p>}
        </section>
      )}

      {passo === 3 && (
        <section className="bnv-card">
          {scena?.video_url ? (
            <>
              <h1>🎉 {t("La tua prima clip")}</h1>
              <video className="bnv-video" src={scena.video_url} controls playsInline autoPlay />
              <p>{t("Da una foto a questo, senza girare niente. Ora immagina un'ad intera: copione dalla tua Bibbia, scene, montaggio.")}</p>
              <div className="bnv-azioni">
                <Link className="sb-all" href="/studio">{t("Continua il percorso")} →</Link>
                {progettoId && <Link className="skl-ghost" href={`/studio/${progettoId}`}>{t("Apri il progetto")}</Link>}
              </div>
            </>
          ) : scena?.error ? (
            <>
              <h1>{t("Non è partita")}</h1>
              <p className="fg-msg">{scena.error}</p>
              {progettoId && <Link className="sb-all" href={`/studio/${progettoId}`}>{t("Apri il progetto e riprova da lì")}</Link>}
            </>
          ) : (
            <>
              <h1>{scena?.start_image_url ? t("Il tuo frame è pronto — ora la clip…") : t("Sto preparando il tuo studio…")}</h1>
              {scena?.start_image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="bnv-foto" src={scena.start_image_url} alt="" />
              ) : (
                <div className="bnv-attesa">⏳</div>
              )}
              <p className="tk-muted">{t("Un paio di minuti: prima il frame (≈40s), poi la clip. Puoi anche chiudere: la ritrovi nello Studio, progetto «Benvenuto ✨».")}</p>
              {msg && <p className="fg-msg">{msg}</p>}
            </>
          )}
        </section>
      )}
    </div>
  );
}
