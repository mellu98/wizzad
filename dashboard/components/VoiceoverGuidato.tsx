"use client";

// Il framework «voce fuori campo»: una voce racconta, e sotto scorre qualcosa.
//
// È il formato più economico dello Studio, e la ragione è tecnica prima che
// estetica: nessuna clip parla. Il lip-sync è la parte cara e fragile della
// generazione — e qui non c'è, perché la voce è UNA, incisa dopo sul copione
// intero. Le clip sotto sono mute: costano meno, si rifanno senza toccare
// l'audio, e non possono andare fuori sincrono perché non c'è niente da
// sincronizzare.
//
// Due versioni, e la differenza non è di stile: cambia cosa si vede mentre la
// voce parla — la cosa di cui parla, oppure la persona a cui è successa.

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AvatarPicker from "@/components/AvatarPicker";
import ProvaPilota from "@/components/ProvaPilota";
import { STILI_AD, STILE_DEFAULT } from "@/lib/studio/styles";
import { LINGUE, nomeLingua } from "@/lib/lingue";
import { leggiJson } from "@/lib/leggi-json";
import { prendiCopione } from "@/lib/passamano";

type Avatar = { id: number; name: string; reference_urls: string[] | null };
const eur = (v: number) => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(v);

type Scena = { idx: number; testo: string; durata: number; parole: number; conVolto: boolean; avviso?: string };
type ClipLib = { id: number; codice: string; url: string; titolo: string | null; durata_s: number | null; source: string | null; punteggio?: number; copre?: boolean };
type VocePagina =
  | { idx: number; esito: "riuso"; testo: string; secondi: number; media: ClipLib; alternative: ClipLib[]; punteggio: number }
  | { idx: number; esito: "genera"; testo: string; secondi: number; motivo: string; vicine: ClipLib[] };
type PianoPagina = { riusate: number; daGenerare: number; costo: number; costoSenzaLibreria: number; voci: VocePagina[]; avvisi?: string[] };

/** La clip in miniatura: si vede cosa si sta riprendendo, prima di deciderlo. */
function Anteprima({ c }: { c: ClipLib }) {
  return (
    <video className="pgd-clip" src={`${c.url}#t=0.5`} muted playsInline preload="metadata"
      onMouseEnter={(e) => { void e.currentTarget.play().catch(() => {}); }}
      onMouseLeave={(e) => { e.currentTarget.pause(); }} />
  );
}

const MODI = [
  {
    id: "broll" as const,
    titolo: "Solo quello di cui parla",
    nota: "Prodotto, mani, oggetti, numeri, luoghi. Nessuna persona in campo: la prova sta nella cosa, non in chi la racconta.",
  },
  {
    id: "racconto" as const,
    titolo: "La storia, con chi l'ha vissuta",
    nota: "Il protagonista compare mentre la storia gli succede — ma non parla in camera: la voce ci va sopra.",
  },
];

// `useSearchParams` va avvolto in Suspense o il build si ferma: la pagina è
// dinamica e Next vuole saperlo esplicitamente.
export default function VoiceoverGuidato({ avatars, costoImg, costoClip, linguaBrand }: {
  avatars: Avatar[]; costoImg: number; costoClip: number;
  /** la lingua di casa del brand: dice cosa eredita l'opzione vuota */
  linguaBrand?: string;
}) {
  return (
    <Suspense fallback={null}>
      <Corpo avatars={avatars} costoImg={costoImg} costoClip={costoClip} linguaBrand={linguaBrand} />
    </Suspense>
  );
}

function Corpo({ avatars, costoImg, costoClip, linguaBrand }: {
  avatars: Avatar[]; costoImg: number; costoClip: number; linguaBrand?: string;
}) {
  const cercato = useSearchParams().get("modo");
  const router = useRouter();
  const [passo, setPasso] = useState<1 | 2 | 3>(1);
  const [modo, setModo] = useState<"broll" | "racconto">(cercato === "racconto" ? "racconto" : "broll");
  const [idAvatar, setIdAvatar] = useState("");
  const [picker, setPicker] = useState(false);
  // La lista viva: un avatar creato dal picker deve comparire subito qui.
  const [lista, setLista] = useState<Avatar[]>(avatars);
  async function ricaricaAvatar() {
    const j = await fetch("/api/studio/avatar").then(leggiJson).catch(() => null);
    if (j?.ok && Array.isArray(j.avatars)) setLista(j.avatars as Avatar[]);
  }
  const [ogniQuante, setOgniQuante] = useState(2);
  const [luogo, setLuogo] = useState("");
  const [stile, setStile] = useState(STILE_DEFAULT);
  const [formato, setFormato] = useState("9:16");
  const [lingua, setLingua] = useState("");
  const [nome, setNome] = useState("");
  const [testo, setTesto] = useState("");
  // Il copione passato da «Riadatta» o «Trascrivi»: arriva già incollato.
  useEffect(() => {
    const passato = prendiCopione();
    if (passato) setTesto((t) => t.trim() ? t : passato.testo);
  }, []);
  const [scene, setScene] = useState<Scena[]>([]);
  const [secondi, setSecondi] = useState(0);
  const [avvisi, setAvvisi] = useState<string[]>([]);
  // Cosa di questa VSL è già girato. Si guarda PRIMA di creare le scene,
  // perché è il numero che cambia la decisione: un'ad in cui metà delle clip
  // esistono già costa metà, e nessun'altra schermata lo dice.
  const [libreria, setLibreria] = useState<PianoPagina | null>(null);
  // Le decisioni di chi monta, scena per scena: un id di libreria («usa
  // questa») o "genera» («falla nuova»). Il piano si ricalcola sul server a
  // ogni scelta — è testo, non costa — così quello che vedi è quello che
  // «Crea l'ad» farà, con le stesse regole (niente clip che parlano, niente
  // doppioni).
  const [scelte, setScelte] = useState<Record<number, number | "genera">>({});
  const [usaLibreria, setUsaLibreria] = useState(true);
  const [busy, setBusy] = useState(false);
  const [fase, setFase] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  /** L'ad creata quando le scene non sono partite: la porta resta aperta. */
  const [creata, setCreata] = useState<number | null>(null);
  /** L'ad appena creata di cui si sta guardando la prima scena. */
  const [prova, setProva] = useState<number | null>(null);

  const av = lista.find((a) => String(a.id) === idAvatar) ?? null;

  /** Il piano non scrive e non costa: si guarda quante volte si vuole. */
  async function calcola(nuoveScelte: Record<number, number | "genera"> = scelte) {
    setBusy(true); setErr(null); setFase("Conto le clip…");
    try {
      const j = await fetch("/api/studio/voiceover", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          azione: "piano", modo, testo, lingua: lingua || undefined, ogni_quante: ogniQuante,
          formato, stile: stile || undefined, scelte: nuoveScelte,
        }),
      }).then(leggiJson);
      if (!j.ok) throw new Error(j.error ?? "piano non calcolato");
      setScene(j.scene ?? []); setSecondi(j.secondi ?? 0); setAvvisi(j.avvisi ?? []);
      setLibreria((j.libreria as PianoPagina) ?? null);
      if ((j.scene ?? []).length > 0) setPasso(3);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); setFase(null); }
  }


  // ── La bozza: lo stesso meccanismo del podcast ───────────────────────────
  // Lo stato del percorso vive nel browser: chiudere la scheda buttava una
  // posa gia' pagata. Si salva a mano e si riprende dal passo lasciato.
  const [bozzaId, setBozzaId] = useState<number | null>(null);
  const [bozzaNota, setBozzaNota] = useState<string | null>(null);
  const statoBozza = () => ({ modo, idAvatar, ogniQuante, luogo, stile, formato, lingua, nome, testo, scene, secondi, avvisi, scelte, usaLibreria });
  async function salvaBozza(finalizza = false): Promise<number | null> {
    setBozzaNota(null);
    const r = await fetch("/api/studio/podcast", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        azione: "bozza_salva", percorso: "voiceover", progetto_id: bozzaId ?? undefined, passo, finalizza,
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
      if (st.modo) setModo(st.modo); setIdAvatar(st.idAvatar ?? ""); if (st.ogniQuante) setOgniQuante(st.ogniQuante);
      setLuogo(st.luogo ?? ""); if (st.stile) setStile(st.stile); if (st.formato) setFormato(st.formato);
      setLingua(st.lingua ?? ""); setNome(st.nome ?? r.nome ?? ""); setTesto(st.testo ?? "");
      setScene(st.scene ?? []); setSecondi(st.secondi ?? 0); setAvvisi(st.avvisi ?? []);
      setScelte((st.scelte as Record<number, number | "genera">) ?? {}); if (st.usaLibreria === false) setUsaLibreria(false);
      setPasso((Math.min(3, Math.max(1, Number(st.passo) || 1))) as 1 | 2 | 3);
      setBozzaNota("Bozza ripresa da dove l'avevi lasciata.");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function crea() {
    setBusy(true); setErr(null); setFase("Creo l'ad…");
    try {
      const p = bozzaId
        ? await (async () => { const id = await salvaBozza(true); if (!id) throw new Error("bozza non finalizzata"); return { ok: true, id }; })()
        : await fetch("/api/studio/progetto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: nome.trim() || `Voce fuori campo — ${modo === "racconto" ? (av?.name ?? "racconto") : "b-roll"}`,
          stile, formato, scheletro: false,
          avatar_id: modo === "racconto" ? Number(idAvatar) || undefined : undefined,
          ...(lingua ? { lingua } : {}),
        }),
      }).then(leggiJson);
      if (!p.ok) throw new Error(p.error ?? "progetto non creato");

      setFase("Scrivo le scene e le regie…");
      const a = await fetch("/api/studio/voiceover", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          azione: "applica", progetto_id: p.id, modo, testo,
          usa_libreria: usaLibreria, scelte: usaLibreria ? scelte : undefined, formato, stile: stile || undefined,
          lingua: lingua || undefined, ogni_quante: ogniQuante,
          avatar_id: modo === "racconto" ? Number(idAvatar) || undefined : undefined,
          luogo: luogo.trim() || undefined,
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
      // Alla PROVA, non allo Storyboard: una immagine dice se ha capito, e
      // scoprirlo adesso costa un frame invece di un'ad intera.
      // Tutto già girato: non c'è niente da provare né da pagare — si va
      // dritti all'ad, dove manca solo la voce.
      if (usaLibreria && libreria && libreria.daGenerare === 0 && !scene.some((s) => s.conVolto)) {
        router.push(`/studio/${p.id}`);
        return;
      }
      setProva(p.id); setBusy(false); setFase(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  const ok1 = modo === "broll" || !!idAvatar;

  if (prova !== null) {
    return (
      <div className="pgd">
        <h1 className="pgd-titolo">🎙️ {nome.trim() || "La tua ad"}</h1>
        <ProvaPilota
          progettoId={prova} titolo={nome.trim() || "Voce fuori campo"}
          scene={scene.length} costoClip={costoClip} costoImg={costoImg}
        />
      </div>
    );
  }

  return (
    <div className="pgd">
      <h1 className="pgd-titolo">🎙️ Voce fuori campo</h1>
      <p className="pgd-intro">
        Una voce racconta e sotto scorrono le clip. Nessuna clip parla: la voce è una sola,
        incisa dopo sul copione intero — costa meno, si rifà senza toccare l&apos;audio, e non
        può andare fuori sincrono perché non c&apos;è niente da sincronizzare.
      </p>

      <div className="pgd-modi">
        {MODI.map((m) => (
          <button key={m.id} type="button" className={`pgd-modo ${modo === m.id ? "on" : ""}`}
            onClick={() => { setModo(m.id); setScene([]); }}>
            <b>{m.titolo}</b>
            <em>{m.nota}</em>
          </button>
        ))}
      </div>

      <div className="pgd-passi">
        {[1, 2, 3].map((n) => (
          <button key={n} type="button" className={`pgd-passo ${passo === n ? "on" : ""}`}
            onClick={() => setPasso(n as 1 | 2 | 3)}>
            <i>{n}</i> {n === 1 ? "Come si racconta" : n === 2 ? "Il copione" : "Crea l'ad"}
          </button>
        ))}
      </div>

      {err && <p className="pgd-warn">{err}</p>}
      {creata !== null && (
        <p className="pgd-nota">
          <a className="pgd-link" href={`/studio/${creata}`}>Apri l&apos;ad comunque →</a>
          {" "}Le scene si scrivono a mano nello Storyboard, e il materiale già fatto resta.
        </p>
      )}

      <div className="pgd-corpo">
        {passo === 1 && (
          <div className="pgd-gen">
            {modo === "racconto" ? (
              <>
                <button type="button" className="pgd-volto" onClick={() => setPicker(true)}>
                  {av?.reference_urls?.[0]
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={av.reference_urls[0]} alt="" />
                    : <span className="pgd-volto-v">👤</span>}
                  <span>{av ? av.name : "Chi è il protagonista…"}</span>
                  <em>{av ? "cambia" : "scegli"}</em>
                </button>
                <label className="pgd-riga">
                  <span>Torna in campo ogni</span>
                  <select value={ogniQuante} onChange={(e) => { setOgniQuante(Number(e.target.value)); setScene([]); }}>
                    <option value={1}>ogni scena</option>
                    <option value={2}>una scena sì e una no</option>
                    <option value={3}>una ogni tre</option>
                  </select>
                </label>
                <p className="pgd-nota">
                  Il protagonista in ogni inquadratura è un ritratto lungo: alternare lui e ciò di
                  cui parla è quello che tiene sveglio chi guarda — e costa meno, perché una clip
                  senza volto non ha bisogno dei suoi riferimenti.
                </p>
              </>
            ) : (
              <p className="pgd-nota">
                In questa versione non compare nessuno. È la scelta giusta quando la prova sta
                nella cosa — il prodotto, il numero, il prima e dopo — e non in chi la racconta.
              </p>
            )}
            <input value={luogo} onChange={(e) => setLuogo(e.target.value)}
              placeholder="Dove siamo, se conta: «cucina di casa, luce del mattino»" />
            <div className="pgd-riga3">
              <select value={stile} onChange={(e) => setStile(e.target.value)}>
                {STILI_AD.map((x) => <option key={x.id} value={x.id}>{x.icon} {x.nome}</option>)}
              </select>
              <select value={formato} onChange={(e) => setFormato(e.target.value)}>
                <option value="9:16">9:16 — verticale</option>
                <option value="1:1">1:1 — quadrato</option>
                <option value="16:9">16:9 — orizzontale</option>
              </select>
              <select value={lingua} onChange={(e) => setLingua(e.target.value)}>
                <option value="">{linguaBrand ? `— del brand: ${nomeLingua(linguaBrand)}` : "Lingua del brand"}</option>
                {LINGUE.map((l) => <option key={l.id} value={l.id}>{l.bandiera} {l.nome}</option>)}
              </select>
            </div>
          </div>
        )}

        {passo === 2 && (
          <div className="pgd-gen">
            {/* Il piano è figlio del copione: se il copione cambia, il piano
                che hai davanti descrive un'altra ad. Si butta e si ricalcola —
                guardarlo non costa niente. */}
            <textarea rows={10} value={testo}
              onChange={(e) => { setTesto(e.target.value); if (scene.length) setScene([]); setScelte({}); }}
              placeholder="Incolla il racconto, così come lo diresti a voce. Si taglia dove la voce respira — a fine frase — e ogni clip dura quanto il pezzo che copre." />
            <div className="pgd-azioni">
              <button className="sb-all" type="button" disabled={busy || !testo.trim()} onClick={() => void calcola()}>
                {busy ? "…" : "Conta le clip"}
              </button>
              <span className="tk-muted">Guardare il piano non costa e non scrive niente.</span>
            </div>
          </div>
        )}

        {passo === 3 && (
          <div className="pgd-gen">
            {scene.length === 0 ? (
              <p className="pgd-nota">Prima incolla il copione e premi «Conta le clip».</p>
            ) : (
              <>
                {/* Il conto prima di premere: ogni clip è un frame più la sua
                    animazione, e qui non c'è un frame da riusare — ogni scena
                    è un'inquadratura diversa. */}
                {(() => {
                  const gia = usaLibreria ? (libreria?.riusate ?? 0) : 0;
                  const daCreare = scene.length - gia;
                  return (
                    <p className="pgd-conto">
                      <b>{scene.length}</b> clip · <b>{secondi}s</b> di ad
                      {modo === "racconto" ? <> · <b>{scene.filter((s) => s.conVolto).length}</b> con lui in campo</> : null}
                      {gia > 0 ? <> · <b className="pgd-verde">{gia} già girate</b> (gratis)</> : null}
                      {" · "}<b>{daCreare}</b> da creare · <b>{eur(daCreare * (costoImg + costoClip))}</b>
                      {gia > 0 ? <span className="tk-muted"> invece di {eur(scene.length * (costoImg + costoClip))}</span> : null}
                    </p>
                  );
                })()}
                {(libreria?.avvisi ?? []).map((a, i) => <p className="pgd-warn" key={`l${i}`}>{a}</p>)}
                {avvisi.map((a, i) => <p className="pgd-warn" key={i}>{a}</p>)}

                {/* La libreria, prima di pagare.
                    Il numero da leggere è il risparmio: se una VSL non riusa
                    niente, la libreria non è vuota — è che non c'entra, e
                    saperlo prima vale quanto il riuso. */}
                {libreria && (
                  <div className="pgd-lib">
                    <label>
                      <input type="checkbox" checked={usaLibreria}
                        onChange={(e) => { setUsaLibreria(e.target.checked); if (e.target.checked && !libreria) void calcola(); }} />
                      {" "}Pesca dalla libreria quello che è già girato
                    </label>
                    {usaLibreria ? (
                      libreria.riusate > 0 ? (
                        <p className="pgd-lib-conto">
                          <b>{libreria.riusate}</b> clip su {scene.length} esistono già:
                          {" "}si generano solo le altre <b>{libreria.daGenerare}</b>
                          {" — "}<b>{eur(libreria.costo)}</b> invece di {eur(libreria.costoSenzaLibreria)}.
                        </p>
                      ) : (
                        <p className="pgd-lib-conto">
                          Niente di questa VSL è già girato: si generano tutte e {scene.length}.
                          {" "}Non vuol dire che la libreria sia vuota — vuol dire che quello che c&apos;è
                          non racconta questi beat, e riempirli con «quasi» sarebbe peggio.
                        </p>
                      )
                    ) : (
                      <p className="pgd-lib-conto">Si genera tutto da zero, anche dove esisteva già.</p>
                    )}
                  </div>
                )}

                {/* Una riga per scena, e da ogni riga si decide: quello che c'è
                    si vede in miniatura e si cambia, quello che manca dice
                    perché manca e cosa si crea. «Crea l'ad» fa esattamente
                    quello che è scritto qui. */}
                <ol className="pgd-lista pgd-lista-lib">
                  {scene.map((s) => {
                    const v = usaLibreria ? libreria?.voci.find((x) => x.idx === s.idx) : undefined;
                    const scegli = (val: string) => {
                      const nuove = { ...scelte };
                      if (val === "") delete nuove[s.idx];
                      else nuove[s.idx] = val === "genera" ? "genera" : Number(val);
                      setScelte(nuove);
                      void calcola(nuove);
                    };
                    return (
                      <li key={s.idx} className={`${s.conVolto ? "con-volto" : ""}${v?.esito === "riuso" ? " gia-girata" : ""}`}>
                        <span className="pgd-lista-d">{s.durata}s</span>
                        <span className="pgd-lista-t">{s.testo}</span>
                        {s.conVolto ? (
                          <span className="pgd-esito"><span className="pgd-badge">si crea</span> con {av?.name ?? "il protagonista"} in campo</span>
                        ) : v?.esito === "riuso" ? (
                          <span className="pgd-esito">
                            <Anteprima c={v.media} />
                            <span className="pgd-esito-t">
                              <span className="pgd-badge ok">già girata · gratis</span>
                              <b>{v.media.codice}</b> {v.media.titolo ? `«${v.media.titolo}»` : ""}
                              <select className="pgd-scelta" value={String(v.media.id)} disabled={busy} onChange={(e) => scegli(e.target.value)}
                                aria-label={`Clip per la scena ${s.idx}`}>
                                <option value={String(v.media.id)}>tieni questa</option>
                                {v.alternative.map((a) => <option key={a.id} value={String(a.id)}>usa {a.codice}{a.titolo ? ` «${a.titolo}»` : ""}</option>)}
                                <option value="genera">↻ no, falla nuova</option>
                              </select>
                            </span>
                          </span>
                        ) : v?.esito === "genera" ? (
                          <span className="pgd-esito">
                            <span className="pgd-esito-t">
                              <span className="pgd-badge">si crea · {eur(costoImg + costoClip)}</span>
                              <span className="tk-muted">{v.motivo}</span>
                              {v.vicine.length > 0 && (
                                <select className="pgd-scelta" value={scelte[s.idx] === "genera" ? "genera" : ""} disabled={busy} onChange={(e) => scegli(e.target.value)}
                                  aria-label={`Usa comunque una clip per la scena ${s.idx}`}>
                                  <option value={scelte[s.idx] === "genera" ? "genera" : ""}>{scelte[s.idx] === "genera" ? "falla nuova (scelta tua)" : "falla nuova"}</option>
                                  {scelte[s.idx] === "genera" && <option value="">↺ torna alla proposta</option>}
                                  {v.vicine.map((a) => <option key={a.id} value={String(a.id)}>usa comunque {a.codice}{a.titolo ? ` «${a.titolo}»` : ""} ({a.punteggio}%{a.copre === false ? ", più corta" : ""})</option>)}
                                </select>
                              )}
                              {v.vicine.length === 0 && scelte[s.idx] === "genera" && (
                                <button type="button" className="tk-btn" disabled={busy} onClick={() => scegli("")}>↺ torna alla proposta</button>
                              )}
                            </span>
                          </span>
                        ) : null}
                        {s.avviso && <em>{s.avviso}</em>}
                      </li>
                    );
                  })}
                </ol>
                <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Come si chiama questa ad" />
                {/* Cosa succede DOPO, detto prima: in questo formato l'ad non
                    esiste finché non c'è la voce, e le clip mute da sole non
                    lo dicono. Senza questa riga si arriva allo Storyboard, si
                    generano venti clip e si scopre in montaggio che nessuno
                    parla. */}
                <p className="pgd-nota">
                  Poi, nell&apos;ordine: incidi la voce dalla tab <b>Presentatore</b> — è una
                  traccia sola per tutta l&apos;ad — e genera le clip. Le clip sono mute per
                  costruzione: la voce ci va sopra in montaggio.
                </p>
                <div className="pgd-azioni">
                  <button className="sb-all" type="button" disabled={busy || !ok1} onClick={crea}>
                    {busy ? (fase ?? "…") : "✦ Crea l'ad"}
                  </button>
                  {!ok1 && <span className="tk-muted">Scegli il protagonista nel primo passo.</span>}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="pgd-piede">
        <span className="pgd-bozza">
          <button className="tk-btn" type="button" disabled={busy} onClick={() => void salvaBozza(false)}>
            💾 {bozzaId ? "Aggiorna la bozza" : "Salva come bozza"}
          </button>
          {bozzaNota && <em>{bozzaNota}</em>}
        </span>
        {passo > 1 && <button className="tk-btn" type="button" onClick={() => setPasso((p) => (p - 1) as 1 | 2 | 3)}>← Indietro</button>}
        {passo < 3 && (
          <button className="sb-all" type="button" disabled={passo === 1 && !ok1}
            onClick={() => setPasso((p) => (p + 1) as 1 | 2 | 3)}>Avanti →</button>
        )}
      </div>

      {picker && (
        <AvatarPicker
          avatars={lista} scelto={Number(idAvatar) || null}
          titolo="Il protagonista"
          nota="compare mentre la storia gli succede, ma non parla in camera"
          onScegli={(id) => setIdAvatar(id ? String(id) : "")}
          onCreato={() => void ricaricaAvatar()}
          onChiudi={() => setPicker(false)}
        />
      )}
    </div>
  );
}
