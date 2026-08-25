"use client";

// Il Brandtracker — la pagina che trasforma «ho visto un'ad bella» in un dato.
//
// L'informazione che si guarda per prima non è la miniatura: è da QUANTO gira.
// Per questo ogni ad porta il suo livello scritto accanto al numero di giorni,
// e un'ad vista una volta sola dice «non lo so ancora» invece di dichiarare
// zero giorni come se fosse appena uscita.
//
// La seconda informazione, quella che una singola ad non può dare, sta in
// fondo: gli angoli che quel brand usa davvero — e ordinati per giorni, non
// per quante volte compaiono. Sei ads da due giorni sono un test in corso;
// due ads da due mesi sono la cosa che gli sta pagando l'account.

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { segnale, daFotografare, angoliOrdinati, GIORNI_STANTIO } from "@/lib/studio/reftracker-conti";

type BrandStato = {
  id: number; nome: string; sito: string | null; mercato: string | null;
  library_url: string | null; perche: string | null; attivo: boolean;
  ads: number; ads_attive: number; giorni_max: number;
  ultima_fotografia: string | null; ads_lette: number; mai_fotografata: boolean;
};
type AdRiga = {
  id: number; ref_brand_id: number; url: string; tipo: string; titolo: string | null;
  attiva: boolean; prima_vista: string; ultima_vista: string;
  giorni: number; avvistamenti: number; letture: number; angolo: string | null;
};
type Lettura = { angolo: string | null; leva: string | null; promessa: string | null; pubblico: string | null; meccanismo: string | null; errore: string | null };
type AngoloRiga = { ref_brand_id: number; angolo: string; ads: number; giorni_totali: number; giorni_max: number };

const ETICHETTA: Record<string, string> = {
  nuova: "da confermare", indizio: "indizio", regge: "regge", pilastro: "pilastro", spenta: "spenta",
};

export default function Brandtracker({
  brands, ads, angoli, letture, oggi, abilitato,
}: {
  brands: BrandStato[]; ads: AdRiga[]; angoli: AngoloRiga[];
  letture: Record<number, Lettura>; oggi: string; abilitato: boolean;
}) {
  const router = useRouter();
  const [aperto, setAperto] = useState<number | null>(brands[0]?.id ?? null);
  const [nuovo, setNuovo] = useState(false);
  const [form, setForm] = useState({ nome: "", sito: "", mercato: "", library_url: "", perche: "" });
  const [adForm, setAdForm] = useState({ url: "", titolo: "", prima_vista: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [carico, setCarico] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  /**
   * L'immagine dell'ad: caricata o INCOLLATA.
   *
   * Di un'ad altrui non si ha un URL: si ha uno screenshot. Chiedere un link
   * era chiedere l'unica cosa che chi guarda una libreria ads non ha in mano,
   * e una funzione che si usa solo con un dato che non esiste non si usa.
   * Il file va dritto allo storage con un URL firmato — le funzioni
   * serverless hanno un tetto di pochi MB, e uno screenshot lo supera.
   */
  async function caricaImmagine(file: File) {
    setCarico(true); setErrore(null);
    try {
      const firma = await (await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "firma", nome: file.name || "ad.png", content_type: file.type }),
      })).json();
      if (!firma.ok) throw new Error(firma.error);
      const put = await fetch(firma.url, {
        method: "PUT", headers: { "content-type": file.type || "image/png" }, body: file,
      });
      if (!put.ok) throw new Error(`caricamento fallito (${put.status})`);
      const pub = await (await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "url_pubblico", path: firma.path }),
      })).json();
      if (!pub.ok) throw new Error(pub.error);
      setAdForm((f) => ({ ...f, url: String(pub.url) }));
      setMsg("Immagine caricata: dai un nome all'ad e aggiungila.");
    } catch (e) {
      setErrore("Immagine non caricata: " + (e as Error).message);
    } finally { setCarico(false); }
  }

  /** Ctrl+V con uno screenshot negli appunti: il gesto vero di chi guarda una
   *  libreria ads. Se negli appunti c'è testo, non si intercetta niente. */
  function daAppunti(e: React.ClipboardEvent) {
    const img = Array.from(e.clipboardData?.items ?? []).find((i) => i.type.startsWith("image/"));
    if (!img) return;
    const file = img.getAsFile();
    if (!file) return;
    e.preventDefault();
    void caricaImmagine(file);
  }

  async function chiama(payload: Record<string, unknown>) {
    setBusy(true); setErrore(null);
    try {
      const r = await fetch("/api/studio/brandtracker", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non è andata"); return null; }
      router.refresh();
      return j as Record<string, unknown>;
    } catch (e) { setErrore((e as Error).message); return null; }
    finally { setBusy(false); }
  }

  const stantie = daFotografare(ads, oggi);

  return (
    <div className="bt">
      <div className="tc-head">
        <div className="tc-kicker">STUDIO · BRANDTRACKER</div>
        <h1 className="tc-title">I brand che studi, e da quanto girano le loro ads.</h1>
        <p className="tc-sub">
          Il segnale non è quanti like ha un&apos;ad: è da quanto tempo gira. Nessuno tiene in aria
          per sei settimane un&apos;inserzione che non paga. Qui la durata si costruisce guardando:
          ogni fotografia è una riga, e la storia è ciò che rende il numero credibile.
        </p>
      </div>

      {!abilitato && (
        <div className="bt-piano">
          <b>Il Brandtracker è dei piani con il metatracker.</b> Puoi guardare, non scrivere.
          Col tuo piano parti comunque da un&apos;ad che hai visto tu: incollala in
          <a href="/studio/statiche"> Statiche in blocco</a> o nel wizard di una nuova ad.
        </div>
      )}

      {errore && <div className="bt-errore">{errore}</div>}
      {msg && <div className="bt-msg">{msg}</div>}

      {/* Quello che il tracker non fa, detto prima che qualcuno lo aspetti. */}
      <div className="bt-onesta">
        <b>Le ads si aggiungono a mano.</b> Non c&apos;è raccolta automatica dalle librerie ads:
        per le inserzioni commerciali non esiste un accesso pubblico lecito, e i servizi che le
        prendono lo fanno violando i termini. Incolli il link dell&apos;immagine — o la carichi
        nella libreria e la agganci — e ogni riga dichiara da dove viene.
      </div>

      {stantie.length > 0 && (
        <div className="bt-stantie">
          <span>
            <b>{stantie.length}</b> {stantie.length === 1 ? "ad non la guardi" : "ads non le guardi"} da
            più di {GIORNI_STANTIO} giorni: finché non le rifotografi, la loro durata resta ferma
            e questo tracker le dichiara più giovani di quanto sono.
          </span>
          <button className="skl-ghost" disabled={busy}
            onClick={async () => {
              const r = await chiama({ azione: "fotografa", ids: stantie.map((a) => a.id), attiva: true });
              if (r) setMsg(`Fotografate ${r.nuove ?? 0}. ${(r.nota as string) ?? ""}`.trim());
            }}>
            Girano ancora tutte
          </button>
        </div>
      )}

      {/* ── Aggiungere un brand ── */}
      <div className="bt-nuovo">
        {!nuovo ? (
          <button className="lp2-cta" onClick={() => setNuovo(true)}>Segui un brand</button>
        ) : (
          <div className="bt-form">
            <label><span>Nome</span>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Il brand da studiare" /></label>
            <label><span>Sito</span>
              <input value={form.sito} onChange={(e) => setForm({ ...form, sito: e.target.value })} placeholder="https://" /></label>
            <label><span>Mercato</span>
              <input value={form.mercato} onChange={(e) => setForm({ ...form, mercato: e.target.value })} placeholder="Italia, USA…" /></label>
            <label><span>Libreria ads</span>
              <input value={form.library_url} onChange={(e) => setForm({ ...form, library_url: e.target.value })} placeholder="il link che apri per guardarlo" /></label>
            <label className="bt-largo"><span>Perché lo segui</span>
              <input value={form.perche} onChange={(e) => setForm({ ...form, perche: e.target.value })} placeholder="cosa vuoi imparare da lui" /></label>
            <div className="bt-form-az">
              <button className="lp2-cta" disabled={busy || !form.nome.trim()}
                onClick={async () => {
                  const r = await chiama({ azione: "brand_crea", ...form });
                  if (r) { setNuovo(false); setForm({ nome: "", sito: "", mercato: "", library_url: "", perche: "" }); setAperto(Number(r.id)); }
                }}>Segui</button>
              <button className="skl-ghost" onClick={() => setNuovo(false)}>Annulla</button>
            </div>
          </div>
        )}
      </div>

      {brands.length === 0 && !nuovo && (
        <p className="bt-vuoto">Nessun brand seguito. Il primo che aggiungi comincia a contare da oggi.</p>
      )}

      {/* ── I brand seguiti ── */}
      {brands.map((b) => {
        const sue = ads.filter((a) => a.ref_brand_id === b.id);
        const suoiAngoli = angoliOrdinati(angoli.filter((x) => x.ref_brand_id === b.id));
        const su = aperto === b.id;
        return (
          <section className="bt-brand" key={b.id}>
            <button className="bt-brand-h" onClick={() => setAperto(su ? null : b.id)}>
              <b>{b.nome}</b>
              {b.mercato && <span className="bt-tag">{b.mercato}</span>}
              <span className="tk-muted">
                {b.ads} {b.ads === 1 ? "ad" : "ads"} · {b.ads_attive} in aria
                {b.giorni_max > 0 ? ` · la più longeva ${b.giorni_max} giorni` : ""}
                {b.ads_lette ? ` · ${b.ads_lette} lette` : ""}
              </span>
              {b.mai_fotografata && <span className="bt-spia">mai fotografato</span>}
            </button>

            {su && (
              <div className="bt-corpo">
                {/* L'insight aggregato: quello che una singola ad non può dire. */}
                {suoiAngoli.length > 0 && (
                  <div className="bt-angoli">
                    <h3>Su cosa punta davvero</h3>
                    <p className="tk-muted">
                      Ordinati per giorni in aria, non per quante volte compaiono: un angolo usato
                      sei volte in due giorni è un test, uno usato due volte per due mesi è la
                      loro strategia.
                    </p>
                    <div className="bt-angoli-l">
                      {suoiAngoli.map((a) => (
                        <div className="bt-angolo" key={a.angolo}>
                          <b>{a.angolo}</b>
                          <span>{a.giorni_totali} giorni · {a.ads} {a.ads === 1 ? "ad" : "ads"}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Aggiungere un'ad di questo brand. */}
                <div className="bt-addad" onPaste={daAppunti}>
                  {adForm.url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="bt-anteprima" src={adForm.url} alt="" />
                  )}
                  <input value={adForm.url} onChange={(e) => setAdForm({ ...adForm, url: e.target.value })}
                    placeholder="incolla lo screenshot (Ctrl+V), o il link dell'immagine" />
                  <input ref={fileRef} type="file" accept="image/*" hidden
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) void caricaImmagine(f); e.target.value = ""; }} />
                  <button className="skl-ghost" disabled={carico} onClick={() => fileRef.current?.click()}>
                    {carico ? "…" : "Carica"}
                  </button>
                  <input value={adForm.titolo} onChange={(e) => setAdForm({ ...adForm, titolo: e.target.value })}
                    placeholder="come la chiami" />
                  <label className="bt-data">
                    <span>vista dal</span>
                    <input type="date" max={oggi} value={adForm.prima_vista}
                      onChange={(e) => setAdForm({ ...adForm, prima_vista: e.target.value })} />
                  </label>
                  <button className="skl-ghost" disabled={busy || !adForm.url.trim()}
                    onClick={async () => {
                      const r = await chiama({
                        azione: "ad_crea", ref_brand_id: b.id, url: adForm.url.trim(),
                        titolo: adForm.titolo, prima_vista: adForm.prima_vista || null, note: adForm.note,
                      });
                      if (r) setAdForm({ url: "", titolo: "", prima_vista: "", note: "" });
                    }}>Aggiungi l&apos;ad</button>
                </div>
                <p className="bt-nota">
                  Fai uno screenshot dell&apos;ad e incollalo qui: non serve trovarne il link.
                  E se l&apos;hai notata settimane fa, metti quella data — la durata che ha già
                  guadagnato è vera anche se hai cominciato a tracciarla oggi.
                </p>

                <div className="bt-ads">
                  {sue.map((a) => {
                    const s = segnale({ giorni: a.giorni, avvistamenti: a.avvistamenti, attiva: a.attiva });
                    const l = letture[a.id];
                    return (
                      <div className={`bt-ad ${s.livello}`} key={a.id}>
                        <a href={a.url} target="_blank" rel="noreferrer" className="bt-ad-img">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={a.url} alt={a.titolo ?? ""} loading="lazy" />
                        </a>
                        <div className="bt-ad-c">
                          <div className="bt-ad-t">
                            <b>{a.titolo || "senza nome"}</b>
                            <span className={`bt-liv ${s.livello}`}>{ETICHETTA[s.livello]}</span>
                          </div>
                          <em className="bt-perche">{s.perche}</em>
                          <span className="bt-dett">
                            {a.avvistamenti} {a.avvistamenti === 1 ? "fotografia" : "fotografie"} · vista dal {a.prima_vista}
                          </span>
                          {l?.angolo && (
                            <div className="bt-ins">
                              <b>{l.angolo}</b>
                              {l.promessa && <span>«{l.promessa}»</span>}
                              {l.pubblico && <span>a chi: {l.pubblico}</span>}
                              {l.meccanismo && <span>meccanismo: {l.meccanismo}</span>}
                            </div>
                          )}
                          {l?.errore && !l.angolo && <em className="tk-bad">{l.errore}</em>}
                          <div className="bt-ad-az">
                            <button className="skl-ghost" disabled={busy}
                              onClick={() => chiama({ azione: "fotografa", ids: [a.id], attiva: true })}>
                              Gira ancora
                            </button>
                            <button className="skl-ghost" disabled={busy}
                              onClick={() => chiama({ azione: "fotografa", ids: [a.id], attiva: false })}>
                              Non gira più
                            </button>
                            <button className="skl-ghost" disabled={busy}
                              onClick={async () => {
                                setMsg("Leggo l'ad…");
                                const r = await chiama({ azione: "studia", id: a.id });
                                setMsg(r ? "Letta." : null);
                              }}>
                              {a.letture ? "Rileggi" : "Studia"}
                            </button>
                            <button className="bt-elimina" disabled={busy}
                              onClick={() => { if (confirm("Togliere questa ad e la sua storia?")) chiama({ azione: "ad_elimina", id: a.id }); }}>
                              ✕
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {sue.length === 0 && <p className="bt-vuoto">Nessuna ad ancora. Incollane una qui sopra.</p>}
                </div>

                <div className="bt-brand-az">
                  {b.library_url && <a className="skl-ghost" href={b.library_url} target="_blank" rel="noreferrer">Apri la sua libreria ads</a>}
                  {b.sito && <a className="skl-ghost" href={b.sito} target="_blank" rel="noreferrer">Il suo sito</a>}
                  <button className="bt-elimina" disabled={busy}
                    onClick={() => { if (confirm(`Smettere di seguire ${b.nome}? Sparisce anche la storia delle sue ads.`)) chiama({ azione: "brand_elimina", id: b.id }); }}>
                    Smetti di seguirlo
                  </button>
                </div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
