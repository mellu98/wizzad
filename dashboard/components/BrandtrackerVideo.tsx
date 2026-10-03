"use client";

// Le ads VIDEO dei concorrenti: caricarle tutte insieme, e leggerle insieme.
//
// Due pezzi, e l'ordine è quello del lavoro vero:
//
//   1. **il caricamento in blocco** — si trascinano dieci video (o si incollano
//      i link), si dice di chi sono e da quando girano, e ognuno viene
//      caricato, trascritto e letto UNO ALLA VOLTA, con lo stato scritto
//      accanto. Uno che fallisce dice perché e non ferma gli altri;
//   2. **lo studio** — quello che una singola ad non può dire: quali angoli
//      reggono e dove vivono, che obiezioni chiudono, quanto è maturo ogni
//      mercato. I conti li fa una funzione pura (`studio-concorrenti.ts`); da
//      qui si chiede alla caccia agli angoli di trasformarlo in angoli NOSTRI,
//      che finiscono nella Bibbia.
//
// Le ads americane non arrivano dall'archivio ufficiale (le commerciali solo
// UE e Regno Unito): si scaricano e si caricano a mano. La data «in onda dal»
// che Meta mostra sull'ad è il loro segnale di longevità, e qui si chiede.

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { leggiJson } from "@/lib/leggi-json";
import { nomeRelazione } from "@/lib/studio/reftracker-conti";
import type { Dossier } from "@/lib/studio/studio-concorrenti";

type BrandMin = { id: number; nome: string; relazione: string; mercato: string | null };

type Voce = {
  chiave: string;
  nome: string;
  file?: File;
  link?: string;
  stato: "in_coda" | "carico" | "leggo" | "fatta" | "errore";
  nota?: string;
};

const ETICHETTA: Record<Voce["stato"], string> = {
  in_coda: "in coda", carico: "carico il video…", leggo: "trascrivo e leggo…", fatta: "letta", errore: "non riuscita",
};

async function caricaFile(file: File): Promise<string> {
  const firma = await leggiJson(await fetch("/api/studio/upload", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ azione: "firma", nome: file.name || "ad.mp4", content_type: file.type || "video/mp4" }),
  }));
  if (!firma.ok) throw new Error(firma.error ?? "firma non riuscita");
  const put = await fetch(String(firma.url), { method: "PUT", headers: { "content-type": file.type || "video/mp4" }, body: file });
  if (!put.ok) throw new Error(`caricamento fallito (${put.status}${put.status === 413 ? ": file troppo grande" : ""})`);
  const pub = await leggiJson(await fetch("/api/studio/upload", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ azione: "url_pubblico", path: firma.path }),
  }));
  if (!pub.ok) throw new Error(pub.error ?? "indirizzo non ottenuto");
  return String(pub.url);
}

async function brandtracker(payload: Record<string, unknown>) {
  return leggiJson(await fetch("/api/studio/brandtracker", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  }));
}

export function CaricaVideo({ brands, oggi, abilitato }: { brands: BrandMin[]; oggi: string; abilitato: boolean }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [brandId, setBrandId] = useState<number | null>(brands[0]?.id ?? null);
  const [inOnda, setInOnda] = useState("");
  const [link, setLink] = useState("");
  const [file, setFile] = useState<File[]>([]);
  const [coda, setCoda] = useState<Voce[]>([]);
  const [lavoro, setLavoro] = useState(false);
  const [sopra, setSopra] = useState(false);

  const scelto = brands.find((b) => b.id === brandId) ?? null;
  const links = link.split(/\s+/).map((l) => l.trim()).filter((l) => /^https:\/\//i.test(l));
  const scartati = link.split(/\s+/).map((l) => l.trim()).filter((l) => l && !/^https:\/\//i.test(l));
  const quante = file.length + links.length;

  function aggiungiFile(lista: FileList | File[]) {
    const video = Array.from(lista).filter((f) => f.type.startsWith("video/") || f.type.startsWith("audio/"));
    setFile((prima) => [...prima, ...video]);
  }

  async function parti() {
    if (!brandId || quante === 0) return;
    const voci: Voce[] = [
      ...file.map((f, i) => ({ chiave: `f${i}-${f.name}`, nome: f.name, file: f, stato: "in_coda" as const })),
      ...links.map((l, i) => ({ chiave: `l${i}-${l}`, nome: l, link: l, stato: "in_coda" as const })),
    ];
    setCoda(voci);
    setLavoro(true);
    const aggiorna = (chiave: string, v: Partial<Voce>) =>
      setCoda((c) => c.map((x) => (x.chiave === chiave ? { ...x, ...v } : x)));

    // Uno alla volta, di proposito: dieci trascrizioni e dieci letture in
    // parallelo non finiscono prima — finiscono contro i limiti dei fornitori,
    // e un errore si moltiplica per dieci.
    for (const v of voci) {
      try {
        let url = v.link ?? "";
        if (v.file) {
          aggiorna(v.chiave, { stato: "carico" });
          url = await caricaFile(v.file);
        }
        const titolo = v.file ? v.file.name.replace(/\.[a-z0-9]+$/i, "") : null;
        const c = await brandtracker({
          azione: "ad_crea", ref_brand_id: brandId, url, tipo: "video",
          titolo, in_onda_dal: inOnda || null, fonte: v.file ? "caricata" : "link",
        });
        if (!c.ok) throw new Error(c.error ?? "ad non creata");
        aggiorna(v.chiave, { stato: "leggo" });
        const s = await brandtracker({ azione: "ad_video_studia", id: c.id });
        if (!s.ok) {
          // L'ad resta: si può ristudiare dalla sua card. Dire in che fase si
          // è fermata cambia cosa fare — un link che Scribe non apre non si
          // risolve rileggendo.
          aggiorna(v.chiave, { stato: "errore", nota: `${s.fase === "trascrizione" ? "trascrizione" : "lettura"}: ${s.error}` });
          continue;
        }
        const l = s.lettura as { angolo?: string | null; gancio?: string | null } | undefined;
        aggiorna(v.chiave, { stato: "fatta", nota: [l?.angolo ? `angolo: ${l.angolo}` : null, l?.gancio ? `«${l.gancio}»` : null].filter(Boolean).join(" · ") });
      } catch (e) {
        aggiorna(v.chiave, { stato: "errore", nota: (e as Error).message });
      }
    }
    setLavoro(false);
    setFile([]); setLink("");
    router.refresh();
  }

  if (!abilitato) return null;
  const fatte = coda.filter((v) => v.stato === "fatta").length;
  const errori = coda.filter((v) => v.stato === "errore").length;

  return (
    <section className="btv">
      <div className="btv-h">
        <b>Carica le ads video dei concorrenti</b>
        <span className="tk-muted">
          Ogni video viene trascritto, tradotto se non è in italiano, e letto: gancio, angolo, a che
          consapevolezza parla, come è costruito, che obiezioni chiude e cosa possiamo portarci via.
          La trascrizione usa il tuo abbonamento ElevenLabs; la lettura costa un paio di centesimi ad ad.
        </span>
      </div>

      {brands.length === 0 ? (
        <p className="bt-vuoto">Segui prima un brand qui sotto: ogni ad appartiene a un concorrente, ed è la sua relazione con te a decidere cosa se ne può prendere.</p>
      ) : (
        <>
          <div className="btv-riga">
            <label className="btv-campo">
              <span>Di chi sono</span>
              <select value={brandId ?? ""} onChange={(e) => setBrandId(Number(e.target.value) || null)} disabled={lavoro}>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>{b.nome} — {nomeRelazione(b.relazione).toLowerCase()}{b.mercato ? `, ${b.mercato}` : ""}</option>
                ))}
              </select>
            </label>
            <label className="btv-campo">
              <span>In onda dal</span>
              <input type="date" max={oggi} value={inOnda} onChange={(e) => setInOnda(e.target.value)} disabled={lavoro} />
            </label>
          </div>
          {scelto && (
            <p className="bt-nota btv-nota">
              {scelto.relazione === "diretto" && "Concorrente diretto: dalle sue ads si prende il formato e la costruzione, mai l'argomento."}
              {scelto.relazione === "indiretto" && "Concorrente indiretto: il suo argomento è proprio la cosa da studiare — il cliente ce l'ha già in testa."}
              {scelto.relazione === "riferimento" && "Riferimento: si studia il mestiere (gancio, ritmo, montaggio), non l'argomento."}
              {" "}La data «in onda dal» la trovi su ogni ad nell&apos;archivio di Meta («Started running on…»): vale per tutto questo gruppo, e la puoi cambiare dopo su ogni card.
            </p>
          )}

          <div
            className={`btv-drop ${sopra ? "sopra" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setSopra(true); }}
            onDragLeave={() => setSopra(false)}
            onDrop={(e) => { e.preventDefault(); setSopra(false); if (!lavoro) aggiungiFile(e.dataTransfer.files); }}
          >
            <input ref={fileRef} type="file" accept="video/*,audio/*" multiple hidden
              onChange={(e) => { if (e.target.files) aggiungiFile(e.target.files); e.target.value = ""; }} />
            <button type="button" className="skl-ghost" disabled={lavoro} onClick={() => fileRef.current?.click()}>Scegli i video</button>
            <span>oppure trascinali qui{file.length ? ` — ${file.length} ${file.length === 1 ? "video pronto" : "video pronti"}` : ""}</span>
            {file.length > 0 && !lavoro && <button type="button" className="bt-elimina" onClick={() => setFile([])}>svuota</button>}
          </div>

          <label className="btv-campo btv-largo">
            <span>Oppure i link (TikTok, YouTube, Instagram…), uno per riga</span>
            <textarea rows={2} value={link} onChange={(e) => setLink(e.target.value)} disabled={lavoro}
              placeholder="https://www.tiktok.com/@…" />
          </label>
          {scartati.length > 0 && <p className="tk-bad btv-nota">Ignorati {scartati.length === 1 ? "un link" : `${scartati.length} link`} che non cominciano con https://</p>}
          <p className="bt-nota btv-nota">
            Un link dell&apos;archivio di Meta non si trascrive: è una pagina, non un video. Scarica il video e caricalo.
          </p>

          <div className="btv-az">
            <button type="button" className="lp2-cta" disabled={lavoro || !brandId || quante === 0} onClick={() => void parti()}>
              {lavoro ? "Lavoro…" : quante ? `Carica e studia ${quante} ${quante === 1 ? "ad" : "ads"}` : "Carica e studia"}
            </button>
            {coda.length > 0 && !lavoro && (
              <span className="tk-muted">{fatte} lette{errori ? ` · ${errori} non riuscite (riprova dalla loro card)` : ""}</span>
            )}
          </div>

          {coda.length > 0 && (
            <ul className="btv-coda">
              {coda.map((v) => (
                <li key={v.chiave} className={`s-${v.stato}`}>
                  <span className="btv-nome">{v.nome}</span>
                  <span className="btv-stato">{ETICHETTA[v.stato]}</span>
                  {v.nota && <span className="btv-esito">{v.nota}</span>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

export function StudioConcorrenti({ dossier, abilitato }: { dossier: Dossier | null; abilitato: boolean }) {
  const [lavoro, setLavoro] = useState(false);
  const [esito, setEsito] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  if (!dossier || dossier.ads === 0) return null;
  const d = dossier;

  async function angoli() {
    setLavoro(true); setErrore(null); setEsito(null);
    try {
      const j = await leggiJson(await fetch("/api/bibbia/angoli", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nota: "Parti dallo studio delle ads dei concorrenti: i varchi e gli argomenti provati all'estero prima di tutto." }),
      }));
      if (!j.ok) { setErrore(j.error ?? "Non è andata"); return; }
      const n = String(j.angoli ?? "").split("\n").filter((r: string) => /^- \[famiglia:/.test(r)).length;
      setEsito(
        `${n ? `${n} angoli nuovi` : "Angoli nuovi"} ${j.esito === "proposta" ? "depositati come proposta (la sezione è bloccata: approvali nel Centro approvazioni)" : "scritti nella Bibbia, in 04-strategia/angle"}` +
        `${j.usato_studio ? ", partendo dallo studio" : ""}.` +
        (Array.isArray(j.da_verificare) && j.da_verificare.length ? ` ${j.da_verificare.length} da verificare prima di usarli.` : ""),
      );
    } catch (e) { setErrore((e as Error).message); }
    finally { setLavoro(false); }
  }

  return (
    <section className="btv btv-studio">
      <div className="btv-h">
        <b>Lo studio: cosa dicono le loro ads, contate insieme</b>
        <span className="tk-muted">
          {d.ads} ads lette — diretti {d.per_relazione.diretto}, indiretti {d.per_relazione.indiretto}, riferimenti {d.per_relazione.riferimento}
          {d.per_mercato.length ? ` · ${d.per_mercato.map((m) => `${m.mercato} ${m.ads}`).join(", ")}` : ""}.
          I loro numeri, studi e testimoni non si portano via mai: valgono gli argomenti, le prove le mette la nostra Bibbia.
        </span>
      </div>

      {d.avvisi.length > 0 && (
        <ul className="btv-avvisi">{d.avvisi.map((a) => <li key={a}>{a}</li>)}</ul>
      )}

      {d.sofisticazione.length > 0 && (
        <div className="btv-mercati">
          {d.sofisticazione.map((s) => (
            <div key={s.mercato} className="btv-mercato">
              <b>{s.mercato}</b>
              <span>{s.lettura.stadio ? `stadio ${s.lettura.stadio.n} — ${s.lettura.stadio.nome}` : "stadio non ancora leggibile"}</span>
              <em>{s.lettura.perche}</em>
            </div>
          ))}
        </div>
      )}

      <ul className="bt-arena-l">
        {d.angoli.slice(0, 14).map((a) => (
          <li key={a.angolo} className={`a-${a.arena.tipo}${a.arena.solido ? "" : " fragile"}`}>
            <div className="bt-arena-t">
              <b>{a.angolo}</b>
              <span className="bt-arena-tag">{a.arena.titolo}</span>
              {!a.arena.solido && a.arena.tipo !== "fuori" && <span className="bt-arena-forse">da confermare</span>}
              {a.solo_estero && <span className="btv-estero">solo all&apos;estero</span>}
            </div>
            <p className="bt-arena-c">
              {a.ads} {a.ads === 1 ? "ad" : "ads"} · {a.marche.join(", ")}
              {a.mercati.length ? ` · ${a.mercati.join("/")}` : ""}
              {a.giorni_max > 0 ? ` · la più longeva ${a.giorni_max} giorni` : ""}
            </p>
            {a.ganci.map((g) => <p key={g} className="btv-gancio">«{g}»</p>)}
            {a.arena.mossa && <p className="bt-arena-m">→ {a.arena.mossa}</p>}
          </li>
        ))}
      </ul>

      {(d.obiezioni.length > 0 || d.consapevolezza.length > 0) && (
        <div className="btv-due">
          {d.obiezioni.length > 0 && (
            <div>
              <h4>Le obiezioni che chiudono</h4>
              <p className="tk-muted">Quelle che ricorrono sono quelle che il cliente ha davvero: una nostra ad che non le chiude le lascia aperte.</p>
              <ul>{d.obiezioni.map((o) => <li key={o.testo}>{o.testo} <span className="tk-muted">· {o.ads} {o.ads === 1 ? "ad" : "ads"}</span></li>)}</ul>
            </div>
          )}
          {d.consapevolezza.length > 0 && (
            <div>
              <h4>A che consapevolezza parlano</h4>
              <p className="tk-muted">Dove si affollano tutti, e dove non parla nessuno.</p>
              <ul>{d.consapevolezza.map((c) => <li key={c.id}>{c.nome} <span className="tk-muted">· {c.ads}</span></li>)}</ul>
            </div>
          )}
        </div>
      )}

      {abilitato && (
        <div className="btv-az">
          <button type="button" className="lp2-cta" disabled={lavoro} onClick={() => void angoli()}>
            {lavoro ? "Cerco gli angoli… (un paio di minuti)" : "Trasformalo in angoli per noi"}
          </button>
          <span className="tk-muted">
            La caccia agli angoli legge la Bibbia e questo studio, e scrive gli angoli nuovi in 04-strategia/angle col backup.
            Da lì li usano «Scrivi l&apos;ad», Riadatta e ogni copy.
          </span>
        </div>
      )}
      {esito && <div className="bt-msg">{esito} <a href="/bibbia">Apri la Bibbia</a></div>}
      {errore && <div className="bt-errore">{errore}</div>}
    </section>
  );
}
