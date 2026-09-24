"use client";

import { useCallback, useEffect, useState } from "react";
import { leggiJson } from "@/lib/leggi-json";
import { leggiLinkLibreria, linkRicerca } from "@/lib/adlibrary/link";

// L'Ad Library dentro il Brandtracker.
//
// Serve a una cosa sola, e vale la pena dirla per intero: **la durata smette
// di essere un'inferenza**. Oggi il tracker misura da quanto gira un'ad
// guardandola più volte, e dichiara il proprio limite — «una fotografia sola
// non è una durata», «quello che non guardi smette di crescere». Con l'API la
// data di partenza la dà Meta, esatta, dal primo giorno.
//
// Quello che l'API NON dà è l'immagine: torna una pagina da aprire, non il
// file. Quindi la lettura visiva resta sulla schermata che si incolla. Le due
// fonti si completano, e ogni riga dichiara da quale delle due viene.

type Pagina = {
  id: number; page_id: string; nome: string | null; paesi: string[]; ref_brand_id: number;
  attiva: boolean; ultimo_sync: string | null; ultimo_esito: string | null;
};
type Seguito = { id: number; nome: string; relazione: string };
type Tetto = { fatte: number; restano: number; esaurito: boolean };
type Token = { valido: boolean; giorni: number | null; urgente: boolean; testo: string };

export default function AdLibraryPannello() {
  const [collegata, setCollegata] = useState<boolean | null>(null);
  const [tetto, setTetto] = useState<Tetto | null>(null);
  const [token, setToken] = useState<Token | null>(null);
  const [pagine, setPagine] = useState<Pagina[]>([]);
  const [seguiti, setSeguiti] = useState<Seguito[]>([]);
  const [refBrand, setRefBrand] = useState("");
  const [pid, setPid] = useState("");
  const [nome, setNome] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [avvisi, setAvvisi] = useState<string[]>([]);

  const chiama = useCallback(async (corpo: Record<string, unknown>) => {
    const r = await fetch("/api/studio/adlibrary", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    });
    return leggiJson(r);
  }, []);

  // La ricerca nell'archivio pubblico: funziona anche senza token, perché
  // apre il sito di Meta già filtrato invece di interrogarne l'API.
  const [parola, setParola] = useState("");
  const [paese, setPaese] = useState("IT");
  // Cosa si è capito dal link incollato nel campo della pagina.
  const [letto, setLetto] = useState<string | null>(null);

  const carica = useCallback(async () => {
    const j = await chiama({ azione: "stato" }).catch(() => null);
    // Se lo stato non si legge il pannello si mostra lo stesso, scollegato,
    // con il motivo: restare `null` lo faceva sparire senza dire niente.
    if (!j?.ok) { setCollegata(false); setMsg(j?.error ? `Stato dell'archivio non leggibile: ${j.error}` : null); return; }
    setCollegata(Boolean(j.collegata));
    setTetto(j.tetto as Tetto);
    setToken((j.token as Token) ?? null);
    setPagine((j.pagine as Pagina[]) ?? []);
    setSeguiti((j.seguiti as Seguito[]) ?? []);
  }, [chiama]);

  useEffect(() => { void carica(); }, [carica]);

  async function aggiungi() {
    if (busy || !pid.trim() || !refBrand) return;
    setBusy(true); setMsg(null);
    const j = await chiama({
      azione: "pagina_aggiungi", page_id: pid.trim(), nome: nome.trim(),
      ref_brand_id: Number(refBrand),
    });
    setBusy(false);
    if (!j.ok) { setMsg(j.error); return; }
    setPid(""); setNome("");
    if (j.muti?.length) setMsg(`Aggiunta. ${j.muti.join(", ")}: fuori dall'UE l'archivio non espone le ads commerciali, quindi non sono stati inclusi.`);
    void carica();
  }

  // Si incolla il LINK che si ha in mano: il page id si legge da lì. Un link
  // di una singola ad non contiene la pagina, e lo si dice invece di
  // indovinare.
  function leggiCampo(v: string) {
    const l = leggiLinkLibreria(v);
    if (l?.tipo === "pagina") {
      setPid(l.pageId);
      setLetto(/^\d+$/.test(v.trim()) ? null : `Page id letto dal link: ${l.pageId}`);
      return;
    }
    setPid(v);
    setLetto(l?.tipo === "ad"
      ? "Questo è il link di una sola ad. Aprila, premi il nome del brand («Vedi tutte le ads») e incolla quel link."
      : l?.tipo === "ricerca" ? "Questo è il link di una ricerca: apri la pagina del brand e incolla quel link." : null);
  }

  async function togli(id: number) {
    setBusy(true);
    await chiama({ azione: "pagina_togli", id });
    setBusy(false);
    void carica();
  }

  async function sincronizza() {
    if (busy) return;
    setBusy(true); setMsg(null); setAvvisi([]);
    const j = await chiama({ azione: "sincronizza" });
    setBusy(false);
    if (!j.ok) { setMsg(`${j.error}${j.leva ? ` — ${j.leva}` : ""}`); return; }
    setMsg(`${j.trovate} ads: ${j.nuove} nuove, ${j.aggiornate} aggiornate. ${j.chiamate} chiamate usate.`);
    setAvvisi((j.avvisi as string[]) ?? []);
    void carica();
  }

  if (collegata === null) return null;

  return (
    <div className="adl">
      <div className="adl-testa">
        <b>🔎 Ad Library di Meta</b>
        {collegata
          ? (
            <>
              {tetto && (
                <span className={tetto.esaurito ? "tk-bad" : "tk-muted"}>
                  {tetto.restano} chiamate disponibili quest&apos;ora
                </span>
              )}
              {/* La scadenza del token si dice PRIMA che scada. Un token che
                  muore in silenzio si scopre dalla sincronizzazione che
                  smette di funzionare — e quel messaggio manda a cercare
                  nel posto sbagliato. */}
              {token && (token.urgente || !token.valido) && (
                <span className="tk-bad">🔑 {token.testo}</span>
              )}
            </>
          )
          : <span className="tk-bad">non collegata</span>}
      </div>

      <form className="adl-cerca" onSubmit={(e) => { e.preventDefault(); if (parola.trim()) window.open(linkRicerca(parola, paese), "_blank", "noopener"); }}>
        <label className="adl-cerca-l" htmlFor="adl-parola">Cerca cosa gira adesso</label>
        <input id="adl-parola" className="tk-input" value={parola} onChange={(e) => setParola(e.target.value)}
          placeholder="Una parola: il prodotto, il problema, il nome di un concorrente" />
        <select className="tk-input" value={paese} onChange={(e) => setPaese(e.target.value)} aria-label="Paese">
          {["IT", "ES", "FR", "DE", "PT", "NL", "BE", "AT", "GB"].map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <button className="tk-btn" type="submit" disabled={!parola.trim()}>Apri nell&apos;archivio ↗</button>
        <span className="tk-muted">Funziona senza token: apre l&apos;archivio pubblico di Meta già filtrato. Trovato un brand, copia il link della sua pagina e seguilo qui sotto.</span>
      </form>

      {!collegata ? (
        <p className="adl-nota">
          È l&apos;archivio pubblico che il DSA obbliga Meta a pubblicare, e da qui arriva la cosa che
          questo tracker misura: <b>da quanto tempo un&apos;ad sta girando</b>, dichiarato da Meta invece
          che dedotto guardandola più volte. Serve un&apos;app Meta con l&apos;accesso all&apos;archivio —
          conferma d&apos;identità con documento e verifica del luogo, giorni non minuti — e il token
          va in <a href="/integrazioni">Integrazioni → Meta Ad Library</a>. Il token è uno per tutta
          la piattaforma: l&apos;archivio è pubblico, non sono dati di nessun cliente.
        </p>
      ) : null}
      {!collegata ? (
        <ol className="adl-passi">
          <li>Su <a href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">developers.facebook.com</a> crea un&apos;app di tipo «Business».</li>
          <li>Completa la conferma d&apos;identità su <a href="https://www.facebook.com/ID" target="_blank" rel="noreferrer">facebook.com/ID</a>: senza, l&apos;archivio non risponde (richiede qualche giorno).</li>
          <li>Genera un token dal Graph API Explorer e incollalo in <a href="/integrazioni">Integrazioni → Meta Ad Library</a>.</li>
        </ol>
      ) : (
        <>
          <p className="adl-nota">
            Le ads <b>commerciali</b> l&apos;archivio le espone solo per <b>UE e Regno Unito</b>: per un
            brand italiano funziona, per uno che vende negli Stati Uniti la stessa richiesta torna
            vuota — e vuota non vuol dire che non facciano pubblicità. Non arrivano né la spesa né le
            impression (sono campi delle ads politiche) e <b>non arriva l&apos;immagine</b>: quella resta
            la schermata che incolli.
          </p>

          <div className="adl-form">
            {/* Di CHI e' questa pagina non e' un dettaglio anagrafico: e' il
                brand seguito a dire se e' un concorrente diretto, indiretto o
                un riferimento, e da quello dipende come verranno letti tutti i
                suoi angoli. Senza, le sue ads finirebbero fuori dall'arena. */}
            <select className="tk-input" value={refBrand} onChange={(e) => setRefBrand(e.target.value)}>
              <option value="">Di quale brand seguito?</option>
              {seguiti.map((b) => (
                <option key={b.id} value={b.id}>{b.nome} — {b.relazione}</option>
              ))}
            </select>
            <input className="tk-input" value={pid} onChange={(e) => leggiCampo(e.target.value)}
              placeholder="Link della pagina nell'Ad Library (o il page id)" />
            <input className="tk-input" value={nome} onChange={(e) => setNome(e.target.value)}
              placeholder="Nome, per riconoscerla" />
            <button className="tk-btn" type="button" onClick={() => void aggiungi()}
              disabled={busy || !pid.trim() || !refBrand}>
              + Segui
            </button>
            <button className="sb-all" type="button" onClick={() => void sincronizza()}
              disabled={busy || pagine.length === 0}>
              {busy ? "…" : "↻ Sincronizza"}
            </button>
          </div>
          {letto && <p className="adl-nota" role="status">{letto}</p>}

          {seguiti.length === 0 && (
            <p className="adl-nota">
              Prima aggiungi almeno un <b>brand seguito</b> qui sotto, dichiarando se è un concorrente
              diretto, indiretto o un riferimento: è quella scelta a decidere come verranno letti i suoi
              angoli, e una pagina Meta va sempre agganciata a uno di loro.
            </p>
          )}

          {pagine.length > 0 && (
            <ul className="adl-pagine">
              {pagine.map((p) => (
                <li key={p.id}>
                  <b>{p.nome || p.page_id}</b>
                  <code>{p.page_id}</code>
                  <span className="tk-muted">{(p.paesi ?? []).join(", ")}</span>
                  <span className="tk-muted">
                    {p.ultimo_sync ? `${p.ultimo_esito ?? ""} · ${new Date(p.ultimo_sync).toLocaleDateString("it-IT")}` : "mai sincronizzata"}
                  </span>
                  <button type="button" onClick={() => void togli(p.id)} aria-label="Smetti di seguirla">✕</button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {msg && <p className="adl-msg">{msg}</p>}
      {avvisi.map((a, i) => <p className="adl-nota" key={i}>⚠ {a}</p>)}
    </div>
  );
}
