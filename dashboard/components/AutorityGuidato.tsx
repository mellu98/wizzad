"use client";

// Il formato «autority»: un volto che spiega, e sotto la prova.
//
// Quattro tappe, e l'ordine è quello che tiene: prima CHI parla (con la sua
// posa, che diventa il fotogramma di ogni clip), poi in che MONDO stanno le
// prove, poi il copione, poi si crea. Il materiale prima delle parole, come
// nel podcast — per la stessa ragione: la continuità si rompe in silenzio e
// si scopre in montaggio, cioè dopo aver pagato tutte le clip.
//
// Il greenscreen non è un vezzo: una clip su fondo verde si monta in mezzo
// schermo, in un angolo, sopra l'inserto o dentro una cornice — la stessa
// clip serve per tre montaggi diversi. Con lo sfondo cotto dentro, quella
// clip fa una cosa sola.

import { useEffect, useRef, useState } from "react";
import { VESTIARI } from "@/lib/studio/vestiari";
import { useAttesaImmagine, ultimoIdFeed } from "@/components/useAttesaImmagine";
import { useRouter } from "next/navigation";
import ProveGenerate from "@/components/ProveGenerate";
import AvatarPicker from "@/components/AvatarPicker";
import ProvaPilota from "@/components/ProvaPilota";
import { STILI_BROLL } from "@/lib/studio/stili-broll";
import { STILI_AD, STILE_DEFAULT } from "@/lib/studio/styles";
import { LINGUE, nomeLingua } from "@/lib/lingue";
import { leggiJson } from "@/lib/leggi-json";

type Avatar = { id: number; name: string; reference_urls: string[] | null; voice_id: string | null };
type Battuta = { speech: string; durata: number; prova: string | null };

const PASSI = [
  { n: 1, eti: "Chi parla", guida: "Il volto e come si presenta. La sua posa diventa il fotogramma da cui parte OGNI clip: è ciò che rende quaranta clip la stessa ripresa invece di quaranta riprese." },
  { n: 2, eti: "Il mondo delle prove", guida: "Gli inserti hanno un'estetica loro. Il contrasto è ciò che fa capire che quella è una PROVA e non un'altra battuta: una sezione anatomica in plastilina non dimostra niente." },
  { n: 3, eti: "Il copione", guida: "Incollalo com'è. Le indicazioni visive diventano le prove da mostrare, e restano attaccate alla battuta che illustrano." },
  { n: 4, eti: "Crea l'ad", guida: "Il parlato diventa le scene, le prove i loro inserti. Nessun frame viene pagato: si rivede tutto nello Storyboard." },
] as const;

const eur = (v: number) => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(v);

export default function AutorityGuidato({ avatars, costoImg, costoClip, linguaBrand }: {
  avatars: Avatar[]; costoImg: number; costoClip: number;
  /** la lingua di casa del brand: dice cosa eredita l'opzione vuota */
  linguaBrand?: string;
}) {
  const router = useRouter();
  const [passo, setPasso] = useState<1 | 2 | 3 | 4>(1);
  const [modo, setModo] = useState<"greenscreen" | "ambiente">("greenscreen");
  const [idAvatar, setIdAvatar] = useState("");
  const [picker, setPicker] = useState(false);
  const [aspetto, setAspetto] = useState("");
  // Dove si trova: conta solo nel modo «ambiente», dove lo sfondo e' cotto
  // nella clip. Su greenscreen non c'e' nessun posto da descrivere.
  const [luogo, setLuogo] = useState("");
  const [stile, setStile] = useState(STILE_DEFAULT);
  const [stileBroll, setStileBroll] = useState("anatomia_3d");
  const [formato, setFormato] = useState("9:16");
  const [lingua, setLingua] = useState("");
  const [nome, setNome] = useState("");
  const [frame, setFrame] = useState<string | null>(null);
  const [prove, setProve] = useState<string[]>([]);
  const [testo, setTesto] = useState("");
  const [battute, setBattute] = useState<Battuta[]>([]);
  const [avvisi, setAvvisi] = useState<string[]>([]);
  const [attesa, setAttesa] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fase, setFase] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  /** L'ad creata quando le scene non sono partite: la porta resta aperta. */
  const [creata, setCreata] = useState<number | null>(null);
  /** L'ad appena creata di cui si sta guardando la prima scena. */
  const [prova, setProva] = useState<number | null>(null);
  const daId = useRef(0);

  // La lista degli avatar si ricarica dopo averne creato uno dal picker:
  // il percorso non deve mai chiedere di uscire e tornare.
  const [lista, setLista] = useState<Avatar[]>(avatars);
  async function ricaricaAvatar() {
    const j = await fetch("/api/studio/avatar").then(leggiJson).catch(() => null);
    if (j?.ok && Array.isArray(j.avatars)) setLista(j.avatars as Avatar[]);
  }
  const av = lista.find((a) => String(a.id) === idAvatar) ?? null;

  // L'attesa vive in un hook solo (`useAttesaImmagine`): ha una fine
  // dichiarata, legge l'errore vero del provider quando c'è, e rallenta man
  // mano. Prima era un ciclo infinito copiato in tre file.
  useAttesaImmagine({
    op: attesa ? `autority-parlante-${modo}` : null,
    daId: daId.current,
    onTrovata: (url) => {
      setProve((p) => [url, ...p].slice(0, 6));
      setFrame(url); setAttesa(false); setFase(null);
    },
    onFinita: (motivo) => {
      setAttesa(false); setFase(null);
      setErr(`La posa non è arrivata: ${motivo}`);
    },
  });


  // ── La bozza: lo stesso meccanismo del podcast ───────────────────────────
  // Lo stato del percorso vive nel browser: chiudere la scheda buttava una
  // posa gia' pagata. Si salva a mano e si riprende dal passo lasciato.
  const [bozzaId, setBozzaId] = useState<number | null>(null);
  const [bozzaNota, setBozzaNota] = useState<string | null>(null);
  const statoBozza = () => ({ modo, idAvatar, aspetto, luogo, stile, stileBroll, formato, lingua, nome, frame, prove, testo, battute, avvisi });
  async function salvaBozza(finalizza = false): Promise<number | null> {
    setBozzaNota(null);
    const r = await fetch("/api/studio/podcast", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        azione: "bozza_salva", percorso: "autority", progetto_id: bozzaId ?? undefined, passo, finalizza,
        nome: nome.trim() || undefined, stato: statoBozza(),
        ...(lingua ? { lingua } : {}),
      }),
    }).then(leggiJson).catch(() => ({ ok: false, error: "rete" }));
    if (!r.ok) { setBozzaNota(`Non salvata: ${r.error}`); return null; }
    setBozzaId(Number(r.id));
    if (!finalizza) setBozzaNota("Bozza salvata: la ritrovi sotto «Le tue ads», e riparte da questo passo.");
    return Number(r.id);
  }
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get("bozza"));
    if (!id) return;
    (async () => {
      const r = await fetch("/api/studio/podcast", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "bozza_leggi", progetto_id: id }),
      }).then(leggiJson).catch(() => null);
      if (!r?.ok) { setErr(r?.error ?? "Bozza non trovata."); return; }
      const st = r.stato as Partial<ReturnType<typeof statoBozza>> & { passo?: number };
      setBozzaId(id);
      if (st.modo) setModo(st.modo); setIdAvatar(st.idAvatar ?? ""); setAspetto(st.aspetto ?? ""); setLuogo(st.luogo ?? "");
      if (st.stile) setStile(st.stile); if (st.stileBroll) setStileBroll(st.stileBroll); if (st.formato) setFormato(st.formato);
      setLingua(st.lingua ?? ""); setNome(st.nome ?? r.nome ?? ""); setFrame(st.frame ?? null); setProve(st.prove ?? []);
      setTesto(st.testo ?? ""); setBattute(st.battute ?? []); setAvvisi(st.avvisi ?? []);
      setPasso((Math.min(4, Math.max(1, Number(st.passo) || 1))) as 1 | 2 | 3 | 4);
      setBozzaNota("Bozza ripresa da dove l'avevi lasciata.");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function generaParlante() {
    setBusy(true); setErr(null);
    try {
      daId.current = await ultimoIdFeed();
      const j = await fetch("/api/studio/autority", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "genera_parlante", modo, formato, avatar_id: Number(idAvatar) || undefined, descrizione: aspetto, luogo: modo === "ambiente" ? luogo : undefined }),
      }).then(leggiJson);
      if (!j.ok) throw new Error(j.error ?? "non partita");
      setFase("Genero la posa… (un minuto)"); setAttesa(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  async function leggi() {
    setBusy(true); setErr(null); setFase("Leggo il copione…");
    try {
      const j = await fetch("/api/studio/autority", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "leggi", testo }),
      }).then(leggiJson);
      if (!j.ok) throw new Error(j.error ?? "non letto");
      setBattute((j.scene ?? []).map((s: { speech: string; durata: number; inserto: string | null }) =>
        ({ speech: s.speech, durata: s.durata, prova: s.inserto })));
      setAvvisi(j.avvisi ?? []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); setFase(null); }
  }

  async function crea() {
    setBusy(true); setErr(null); setFase("Creo l'ad…");
    try {
      const p = bozzaId
        ? await (async () => { const id = await salvaBozza(true); if (!id) throw new Error("bozza non finalizzata"); return { ok: true, id }; })()
        : await fetch("/api/studio/progetto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: nome.trim() || `Autority — ${av?.name ?? "spiegazione"}`,
          stile, formato, scheletro: false,
          avatar_id: Number(idAvatar) || undefined,
          ...(lingua ? { lingua } : {}),
        }),
      }).then(leggiJson);
      if (!p.ok) throw new Error(p.error ?? "progetto non creato");

      setFase("Scrivo scene, inserti e regie…");
      const a = await fetch("/api/studio/autority", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          azione: "applica", progetto_id: p.id, battute, frame,
          avatar_id: Number(idAvatar) || undefined, stile_broll: stileBroll || undefined,
        }),
      }).then(leggiJson);
      // L'ad è creata comunque: il progetto esiste e il lavoro fatto non si
      // butta. Ma se le scene non sono partite NON si naviga via — il
      // messaggio sparirebbe con la pagina, e da dentro lo Storyboard vuoto
      // sembrerebbe che il percorso guidato non abbia fatto niente. Si dice
      // cosa è successo e si lascia la porta aperta.
      if (!a.ok) {
        setErr(`Ad creata, ma le scene non sono partite: ${a.error ?? "motivo non dichiarato"}`);
        setCreata(p.id); setBusy(false); setFase(null);
        return;
      }
      // Non si va allo Storyboard: si va alla PROVA. Una immagine sola dice
      // se il sistema ha capito l'ad che avevi in testa, e scoprirlo adesso
      // costa quanto un frame invece che quanto un'ad intera.
      setProva(p.id); setBusy(false); setFase(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  const ok1 = !!idAvatar && !!frame;
  const ok3 = battute.length > 0;
  const puoi = (n: number) => n === 1 || (n === 2 && ok1) || (n === 3 && ok1) || (n === 4 && ok3);
  const conProva = battute.filter((b) => b.prova).length;
  /** Quanto costerà generarla tutta: le clip parlate partono dalla posa già
   *  pagata, gli inserti hanno un frame proprio più la loro clip. */
  const costo = battute.length * costoClip + conProva * (costoImg + costoClip);


  // Quando la prova è aperta, la pagina è la prova: tornare indietro ai passi
  // dopo che l'ad esiste non ha più senso — si corregge nello Storyboard.
  if (prova !== null) {
    return (
      <div className="pgd">
        <h1 className="pgd-titolo">🎓 {nome.trim() || "La tua ad"}</h1>
        <ProvaPilota
          progettoId={prova} titolo={nome.trim() || "Autority"}
          scene={battute.length + conProva} costoClip={costoClip} costoImg={costoImg}
        />
      </div>
    );
  }

  return (
    <div className="pgd">
      <div className="pgd-head">
        <h1>🎓 Autority — un volto che spiega</h1>
        <p>Una persona credibile parla dritto in camera per tutta la durata, e ogni volta che dice qualcosa di dimostrabile parte un inserto: l&apos;anatomia, la macro, il numero. Il parlato non si interrompe — la prova ci va sopra.</p>
      </div>

      <div className="pgd-modi" role="radiogroup" aria-label="Come si presenta chi parla">
        {([
          { id: "greenscreen", eti: "Su greenscreen", sub: "Si monta in mezzo schermo, in un angolo, sopra l'inserto: la stessa clip serve per tre montaggi diversi." },
          { id: "ambiente", eti: "Nel suo ambiente", sub: "Sfondo reale cotto nella clip: più immediato, ma quella clip fa una cosa sola." },
        ] as const).map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={modo === m.id}
            className={`pgd-modo ${modo === m.id ? "on" : ""}`}
            onClick={() => {
              if (m.id === modo) return;
              setModo(m.id);
              // La posa è legata al fondo con cui è stata generata: tenerla
              // dopo aver cambiato modo vorrebbe dire clip descritte in un
              // ambiente reale che partono da un fotogramma su fondo verde.
              // Non si butta — resta fra le prove, e costava — ma si scollega,
              // e questo riapre il passo della posa invece di lasciar
              // proseguire con un materiale che non corrisponde più.
              if (frame) { setFrame(null); setErr(null); }
              if (attesa) { setAttesa(false); setFase(null); }
            }}>
            <b>{m.eti}</b><em>{m.sub}</em>
          </button>
        ))}
      </div>

      <div className="pgd-passi" role="tablist">
        {PASSI.map((p) => (
          <button key={p.n} type="button" role="tab" aria-selected={passo === p.n}
            className={`pgd-passo ${passo === p.n ? "on" : ""} ${passo > p.n ? "fatto" : ""}`}
            disabled={!puoi(p.n)} onClick={() => puoi(p.n) && setPasso(p.n as 1 | 2 | 3 | 4)}>
            <span className="pgd-n">{passo > p.n ? "✓" : p.n}</span> {p.eti}
          </button>
        ))}
      </div>
      <p className="pgd-guida">{PASSI[passo - 1].guida}</p>

      {/* Le due luci giravano intorno a QUESTO blocco, che è alto quanto la
          pagina: a quella misura i due archi del gradiente si leggono come
          due poligoni che attraversano lo schermo, non come un bordo. Un
          effetto pensato per una barra non regge una tela — è stato spostato
          dove la sua misura è giusta, il campo del prompt in /studio/genera. */}
      <div className={`pgd-corpo ${attesa || busy ? "in-corsa" : ""}`}>
        {passo === 1 && (
          <div className="pgd-gen">
            {/* Il volto si sceglie guardandolo: un nome in una tendina chiede
                di ricordare a memoria quale faccia gli corrisponde, e la
                faccia è la cosa che decide l'ad. */}
            <button type="button" className="pgd-volto" onClick={() => setPicker(true)}>
              {av?.reference_urls?.[0]
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={av.reference_urls[0]} alt="" />
                : <span className="pgd-volto-v">👤</span>}
              <span>{av ? av.name : "Chi parla — scegli un avatar…"}</span>
              <em>{av ? "cambia" : "scegli"}</em>
            </button>
            {av && !av.reference_urls?.length && (
              <p className="pgd-warn">Questo avatar non ha foto: il volto cambierà a ogni clip. Generane un ritratto dalla sua pagina prima di continuare.</p>
            )}
            {/* Il vestiario si sceglie da un catalogo o si scrive: un preset
                riempie la riga, che resta testo libero e si corregge. */}
            <select className="sb-mani" value="" onChange={(e) => { const v = VESTIARI.find((x) => x.id === e.target.value); if (v) setAspetto(v.prompt); }}>
              <option value="">👔 Vestiario standard…</option>
              {VESTIARI.map((v) => <option key={v.id} value={v.id}>{v.nome} — {v.quando}</option>)}
            </select>
            <textarea rows={2} value={aspetto} onChange={(e) => setAspetto(e.target.value)}
              placeholder="Come si presenta: «camicia bianca, capelli raccolti, orologio» — resta identico in tutte le clip" />
            {/* Su greenscreen non c'e' un posto: lo sfondo lo mette il montaggio.
                Nel suo ambiente si', e senza dirlo ogni posa nasce in una
                stanza diversa. */}
            {modo === "ambiente" && (
              <input value={luogo} onChange={(e) => setLuogo(e.target.value)}
                placeholder="Dove si trova: «studio medico, luce di finestra, libreria dietro» — resta lo stesso in tutte le pose" />
            )}
            <div className="pgd-fields">
              <select value={stile} onChange={(e) => setStile(e.target.value)}>
                {STILI_AD.map((x) => <option key={x.id} value={x.id}>{x.icon} {x.nome}</option>)}
              </select>
              {/* Il formato sta QUI e non alla fine: è il formato con cui la
                  posa viene generata. Sceglierlo dopo voleva dire pagare un
                  ritratto verticale e poi montare un'ad quadrata. Una volta
                  che la posa esiste si blocca — cambiarlo renderebbe inutile
                  l'immagine appena pagata, e lo scopriresti in montaggio. */}
              <select value={formato} disabled={prove.length > 0}
                onChange={(e) => setFormato(e.target.value)}
                title={prove.length > 0 ? "La posa è già stata generata in questo formato" : "Il formato dell'ad"}>
                <option value="9:16">9:16 verticale</option>
                <option value="1:1">1:1 quadrato</option>
                <option value="16:9">16:9 orizzontale</option>
              </select>
            </div>
            {prove.length > 0 && !frame && (
              <p className="pgd-nota">Hai già delle pose qui sotto, ma sono di un altro fondo: scegline una o generane una nuova per questo modo.</p>
            )}
            {prove.length > 0 && (
              <p className="pgd-nota">Il formato è bloccato: la posa è già stata generata in {formato}. Per cambiarlo, riparti da un&apos;ad nuova.</p>
            )}
            <div className="pgd-azioni">
              {/* Il prezzo sta sul bottone che spende: è lì che si decide, non
                  in fondo alla pagina. */}
              <button className="sb-all" type="button" disabled={busy || attesa || !idAvatar} onClick={generaParlante}>
                {attesa ? "Genero la posa…" : frame ? "↻ Un'altra posa" : "✦ Genera la posa"}
                {costoImg > 0 && <i className="pgd-prezzo">{eur(costoImg)}</i>}
              </button>
              {frame && <span className="pgd-ok">Da qui parte ogni clip di questa ad.</span>}
            </div>
            {frame && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img className="pgd-anteprima" src={frame} alt="" />
            )}
            <ProveGenerate
              etichetta="posa"
              prove={prove}
              scelta={frame}
              generando={attesa}
              costo={costoImg > 0 ? eur(costoImg) : undefined}
              onScegli={setFrame}
              onModifica={(_u, corr) => {
                setAspetto((a) => `${a.trim() ? a.trim() + ". " : ""}${corr}`);
                void generaParlante();
              }}
              onAncora={() => void generaParlante()}
              onTogli={(u) => { setProve((p) => p.filter((x) => x !== u)); if (frame === u) setFrame(null); }}
            />
          </div>
        )}

        {passo === 2 && (
          <div className="pgd-due">
            {STILI_BROLL.map((x) => (
              <button key={x.id} type="button" className={`pgd-modo ${stileBroll === x.id ? "on" : ""}`}
                onClick={() => setStileBroll(x.id)}>
                <b>{x.nome}</b><em>{x.quando}</em>
              </button>
            ))}
            <p className="pgd-nota">Puoi anche non sceglierne nessuno: gli inserti nasceranno nello stesso mondo di chi parla. Funziona per le ads narrative, non per quelle che devono dimostrare.</p>
          </div>
        )}

        {passo === 3 && (
          <div className="pgd-gen">
            {/* Cambiare il copione butta la lettura precedente: tenerla
                significherebbe creare l'ad con le battute di un testo che non
                esiste più — e il conto in fondo direbbe un numero che non
                corrisponde a niente. */}
            <textarea rows={10} value={testo}
              onChange={(e) => { setTesto(e.target.value); if (battute.length) { setBattute([]); setAvvisi([]); } }}
              placeholder={"Incolla il copione. Le indicazioni visive diventano le prove:\n\nIl russamento non è un problema di naso.\n[ON SCREEN: la via aerea che si stringe]\nLa mandibola scivola indietro e la lingua segue."} />
            <div className="pgd-azioni">
              <button className="sb-all" type="button" disabled={busy || !testo.trim()} onClick={leggi}>
                {busy ? (fase ?? "Leggo…") : "✦ Leggi il copione"}
              </button>
              {battute.length > 0 && (
                <span className="pgd-ok">{battute.length} battute · {conProva} prove da mostrare</span>
              )}
            </div>
            {avvisi.map((a, i) => <p className="pgd-warn" key={i}>{a}</p>)}
            {battute.length > 0 && (
              <div className="pgd-turni">
                {battute.map((b, i) => (
                  <div className={`pgd-turno ${b.prova ? "ospite" : "conduce"}`} key={i}>
                    <span className="pgd-chi">{b.prova ? "＋ prova" : "parlato"}</span>
                    <p>
                      {b.speech}
                      {b.prova && <em style={{ display: "block", opacity: .7, fontSize: 12 }}>↳ {b.prova}</em>}
                    </p>
                    <span className="pgd-sec">{b.durata}s</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {passo === 4 && (
          <div className="pgd-gen">
            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome dell'ad" />
            <div className="pgd-fields">
              <select value={lingua} onChange={(e) => setLingua(e.target.value)}>
                <option value="">🗣 {linguaBrand ? `— del brand: ${nomeLingua(linguaBrand)}` : "Lingua — quella del brand"}</option>
                {LINGUE.map((l) => <option key={l.id} value={l.id}>{l.bandiera} {l.nome}</option>)}
              </select>
            </div>
            <div className="pgd-riepilogo">
              <div><b>{battute.length}</b><span>clip parlate</span></div>
              <div><b>{conProva}</b><span>inserti</span></div>
              <div><b>{battute.reduce((t, b) => t + b.durata, 0)}s</b><span>durata</span></div>
              <div><b>{eur(costo)}</b><span>a generarla tutta</span></div>
            </div>
            {/* Il conto si dichiara prima, come ovunque: creare l'ad non paga
                niente — le clip sì, e sono quelle il numero che decide se
                questa ad si fa adesso o si accorcia. Il parlato riusa la posa
                già pagata; ogni inserto è un frame nuovo più la sua clip. */}
            <p className="pgd-nota">
              Creare l&apos;ad non costa niente: {eur(costo)} è quanto costerà generare tutte le
              clip, ai prezzi di oggi. Il parlato riparte dalla posa che hai già pagato;
              ogni inserto è un frame nuovo più la sua clip.
            </p>
            <button className="sb-all" type="button" disabled={busy || !ok3} onClick={crea}>
              {busy ? (fase ?? "Creo…") : "✦ Crea l'ad e vai allo Storyboard"}
            </button>
          </div>
        )}

        {err && <p className="pgd-err">{err}</p>}
        {creata !== null && (
          <p className="pgd-nota">
            <a className="pgd-link" href={`/studio/${creata}`}>Apri l&apos;ad comunque →</a>
            {" "}Le scene si scrivono a mano nello Storyboard, e il materiale già fatto resta.
          </p>
        )}
      </div>

      <div className="pgd-piede">
        <span className="pgd-bozza">
          <button className="tk-btn" type="button" disabled={busy} onClick={() => void salvaBozza(false)}>
            💾 {bozzaId ? "Aggiorna la bozza" : "Salva come bozza"}
          </button>
          {bozzaNota && <em>{bozzaNota}</em>}
        </span>
        {passo > 1 && <button className="tk-btn" type="button" onClick={() => setPasso((p) => (p - 1) as 1 | 2 | 3 | 4)}>← Indietro</button>}
        {passo < 4 && (
          <button className="sb-all" type="button" disabled={!puoi(passo + 1)}
            onClick={() => setPasso((p) => (p + 1) as 1 | 2 | 3 | 4)}>Avanti →</button>
        )}
      </div>

      {picker && (
        <AvatarPicker
          avatars={lista} scelto={Number(idAvatar) || null}
          titolo="Chi parla"
          nota="le sue foto entrano in ogni clip: quello che scegli è quello che uscirà"
          onScegli={(id) => setIdAvatar(id ? String(id) : "")}
          onCreato={() => void ricaricaAvatar()}
          onChiudi={() => setPicker(false)}
        />
      )}
    </div>
  );
}
