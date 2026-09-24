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
  const [libreria, setLibreria] = useState<{
    riusate: number; daGenerare: number; costo: number; costoSenzaLibreria: number;
    voci: { idx: number; esito: string; testo: string; motivo?: string; media?: { id: number; url: string; titolo: string | null } }[];
  } | null>(null);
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
  async function calcola() {
    setBusy(true); setErr(null); setFase("Conto le clip…");
    try {
      const j = await fetch("/api/studio/voiceover", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          azione: "piano", modo, testo, lingua: lingua || undefined, ogni_quante: ogniQuante,
          formato, stile: stile || undefined,
        }),
      }).then(leggiJson);
      if (!j.ok) throw new Error(j.error ?? "piano non calcolato");
      setScene(j.scene ?? []); setSecondi(j.secondi ?? 0); setAvvisi(j.avvisi ?? []);
      setLibreria(j.libreria ?? null);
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
  const statoBozza = () => ({ modo, idAvatar, ogniQuante, luogo, stile, formato, lingua, nome, testo, scene, secondi, avvisi });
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
          usa_libreria: usaLibreria, formato, stile: stile || undefined,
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
              onChange={(e) => { setTesto(e.target.value); if (scene.length) setScene([]); }}
              placeholder="Incolla il racconto, così come lo diresti a voce. Si taglia dove la voce respira — a fine frase — e ogni clip dura quanto il pezzo che copre." />
            <div className="pgd-azioni">
              <button className="sb-all" type="button" disabled={busy || !testo.trim()} onClick={calcola}>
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
                <p className="pgd-conto">
                  <b>{scene.length}</b> clip · <b>{secondi}s</b> di ad
                  {modo === "racconto" ? <> · <b>{scene.filter((s) => s.conVolto).length}</b> con lui in campo</> : null}
                  {" · "}<b>{eur(scene.length * (costoImg + costoClip))}</b> a generarla tutta
                </p>
                {avvisi.map((a, i) => <p className="pgd-warn" key={i}>{a}</p>)}

                {/* La libreria, prima di pagare.
                    Il numero da leggere è il risparmio: se una VSL non riusa
                    niente, la libreria non è vuota — è che non c'entra, e
                    saperlo prima vale quanto il riuso. */}
                {libreria && (
                  <div className="pgd-lib">
                    <label>
                      <input type="checkbox" checked={usaLibreria}
                        onChange={(e) => setUsaLibreria(e.target.checked)} />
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

                <ol className="pgd-lista">
                  {scene.map((s) => {
                    const v = libreria?.voci.find((x) => x.idx === s.idx);
                    const riusata = usaLibreria && v?.esito === "riuso";
                    return (
                      <li key={s.idx} className={`${s.conVolto ? "con-volto" : ""}${riusata ? " gia-girata" : ""}`}>
                        <span className="pgd-lista-d">{s.durata}s</span>
                        <span className="pgd-lista-t">{s.testo}</span>
                        {riusata && <em className="pgd-riuso">già girata: {v?.media?.titolo || "clip in libreria"}</em>}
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
