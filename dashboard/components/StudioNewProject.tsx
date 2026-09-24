"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";
import { STILI_AD, STILE_DEFAULT } from "@/lib/studio/styles";
import { FLOWS, durataFlow, battuteFlow } from "@/lib/studio/flows";
import { LINGUE, nomeLingua } from "@/lib/lingue";
import { leggiJson } from "@/lib/leggi-json";

// Nuova ad GUIDATA, in tre passi: stile → informazioni → struttura. Prima era
// un modulo unico con i dettagli richiusi, e i dettagli richiusi restavano
// chiusi: i progetti nascevano senza angolo e senza flow, e l'AI lavorava
// senza il quadro. Tre passi brevi dicono in che ordine si decide e PERCHÉ
// ogni informazione serve — così il progetto parte già completo e la prima
// generazione lavora verso l'ad finale, non verso un segnaposto.
export default function StudioNewProject({ avatars, angoli = [], cartelle = [], ingresso = false, banner = false, recenti = {}, linguaBrand, apriSubito = false }: {
  /** `conFoto` false = l'avatar non ha foto di riferimento: non tiene il volto, e si dice */
  avatars: { id: number; name: string; conFoto?: boolean }[];
  /** gli angoli già scritti nella Bibbia: si sceglie da lì invece di inventarne uno */
  angoli?: string[];
  cartelle?: { id: number; name: string }[];
  /** true per la card d'ingresso della home: stesso dialog, altro vestito */
  ingresso?: boolean;
  /** true per il bottegone a tutta larghezza in testa alla home: il gesto
      principale, grosso come su CapCut — stesso wizard guidato dentro */
  banner?: boolean;
  /**
   * Quante volte ogni stile è stato usato negli ultimi progetti.
   *
   * Serve a una cosa sola: far vedere che ti stai ripetendo. Il vantaggio di
   * questi formati è il CONTRASTO nel feed — un'ad che non somiglia a niente
   * ferma il pollice — e nel momento in cui il feed impara il tuo stile quel
   * vantaggio è finito. Ogni template decade; la rotazione è come si corre più
   * veloce del decadimento.
   */
  recenti?: Record<string, number>;
  /** la lingua di casa del brand: dice cosa eredita l'opzione vuota */
  linguaBrand?: string;
  /** già aperto: da /studio/nuovo («Decido tutto io») il wizard È la pagina */
  apriSubito?: boolean;
}) {
  const router = useRouter();
  const t = useT();
  const [aperto, setAperto] = useState(apriSubito);
  const [passo, setPasso] = useState<1 | 2>(1);
  const [opzioni, setOpzioni] = useState(false);
  const [stile, setStile] = useState(STILE_DEFAULT);
  const [nome, setNome] = useState("");
  const [angolo, setAngolo] = useState("");
  const [avatarId, setAvatarId] = useState<string>("");
  const [formato, setFormato] = useState("9:16");
  const [cartella, setCartella] = useState<string>("");
  const [flow, setFlow] = useState("");
  // Lingua parlata e mercato di vendita: due cose diverse. Il caso che li
  // separa: girare in inglese (il TTS rende meglio) per doppiare in italiano.
  const [linguaAd, setLinguaAd] = useState("");
  const [mercato, setMercato] = useState("");
  const [busy, setBusy] = useState(false);
  const [fase, setFase] = useState<string | null>(null);
  // Il copy scritto subito è il default: un'ad che nasce con le scene vuote
  // chiede al CEO di fare il lavoro che il sistema sa già fare — struttura dal
  // flow, parole dalla Bibbia. Chi vuole scrivere a mano lo spegne.
  const [copySubito, setCopySubito] = useState(true);
  // Il copy già scritto: chi ce l'ha non deve farlo riscrivere all'AI. Il
  // testo viene INTERPRETATO — timestamp, direzioni [ON SCREEN], separatori —
  // e diventa scene con le durate vere e le regie scritte sopra le sue
  // indicazioni. È l'import del copione, portato dov'era il buco: al momento
  // in cui l'ad nasce, invece che dopo, dentro un dialog da cercare.
  const [copyMio, setCopyMio] = useState("");
  const [err, setErr] = useState<string | null>(null);

  // L'anteprima di ogni stile: lo stesso avatar (Lorenzo) generato nello
  // Studio, già usato nella striscia della vetrina. Uno stile si SCEGLIE
  // guardandolo, non leggendone la descrizione — dove l'anteprima manca
  // resta l'icona, mai un buco.
  const ANTEPRIME: Record<string, string> = {
    ugc: "ugc", unboxing: "unboxing", podcast: "podcast",
    skeleton_cinema: "skeleton-cinema", skeleton_vestito: "skeleton-vestito",
    animation2d: "animation2d", talking_object: "talking-object",
    clay_pulita: "clay-pulita", clay_puppet: "clay-puppet",
    feltro: "feltro", miniatura: "miniatura", asmr: "asmr",
    paper_cutout: "paper-cutout", paper_collage: "paper-collage", paper_origami: "paper-origami",
    skeleton_mascotte: "skeleton-mascotte", singing: "singing", tipografia: "tipografia",
    paper_stopmotion: "paper-stopmotion", clay_premium: "clay-premium",
  };

  const scelto = STILI_AD.find((s) => s.id === stile) ?? STILI_AD[0];
  // Tre volte sullo stesso stile negli ultimi progetti è il punto in cui vale
  // dirlo: due possono essere una serie voluta, tre sono un'abitudine.
  const ripetuto = STILI_AD.find((s) => (recenti[s.id] ?? 0) >= 3) ?? null;

  function apri() { setPasso(1); setErr(null); setAperto(true); }

  // Il passo 2 non si supera senza il minimo per lavorare: il nome, e
  // l'avatar quando lo stile vive sul personaggio — scoprirlo alla prima
  // generazione è il modo più caro di scoprirlo.
  const passo2ok = nome.trim() !== "" && (!scelto.serveAvatar || avatarId !== "");

  async function crea() {
    if (busy || !passo2ok) return;
    setBusy(true); setErr(null);
    try {
      // Tre partenze: i 7 beat standard (scheletro), un flow del catalogo
      // (le sue sezioni), oppure VUOTA — zero scene, si parte dalla Lavagna
      // o si aggiungono a mano.
      // «Lo sceglie l'AI»: la scelta avviene PRIMA di creare qualunque cosa —
      // se non riesce, non resta un progetto mezzo fatto con la struttura
      // sbagliata. Il catalogo dice quando ogni flow funziona; incrociarlo
      // con la Bibbia è una classificazione, e costa millesimi.
      let flowScelto = flow;
      if (flow === "auto") {
        setFase(t("L'AI sceglie la struttura dalla tua Bibbia…"));
        const cf = await fetch("/api/studio/flow", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ azione: "consiglia_flow", ...(angolo.trim() ? { angolo: angolo.trim() } : {}) }),
        }).then(leggiJson).catch(() => ({ ok: false, error: "rete" }));
        if (!cf.ok) throw new Error(cf.error ?? t("L'AI non ha scelto: prendi un flow dal selettore."));
        flowScelto = String(cf.flow);
        setFase(`${t("Struttura")}: ${cf.nome}${cf.perche ? ` — ${cf.perche}` : ""}`);
      }
      const r = await fetch("/api/studio/progetto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome, angolo, stile, avatar_id: avatarId ? Number(avatarId) : undefined, formato, scheletro: flowScelto === "", folder_id: cartella ? Number(cartella) : undefined, ...(linguaAd ? { lingua: linguaAd } : {}), ...(mercato ? { mercato } : {}) }),
      });
      const j = await leggiJson(r);
      if (!j.ok) throw new Error(j.error ?? "errore");
      // Con un flow scelto, le scene sono le sue sezioni: ognuna sa già cosa
      // deve ottenere, e l'AI non riceve "scrivi la scena 4".
      if (flowScelto && flowScelto !== "vuoto") {
        setFase(t("Applico la struttura…"));
        await fetch("/api/studio/flow", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ azione: "applica", progetto_id: j.id, flow: flowScelto }),
        });
      }
      // Il copy incollato vince su tutto: se ce l'hai già scritto, l'AI non
      // deve inventarne un altro — lo legge e lo trasforma in scene.
      if (copyMio.trim()) {
        setFase(t("Interpreto il tuo copy: scene, durate e regie…"));
        const imp = await fetch("/api/studio/importa", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ progetto_id: j.id, testo: copyMio, sostituisci: true }),
        }).then(leggiJson).catch(() => ({ ok: false, error: "rete" }));
        if (!imp.ok) setErr(`${t("Ad creata; il copy incollato non è stato applicato:")} ${imp.error ?? ""}`);
        router.push(`/studio/${j.id}`);
        return;
      }

      // E poi il copy, subito: vale sia col flow scelto sia coi 7 beat
      // standard — ogni scena sa comunque che posizione occupa nella vendita.
      // Su un progetto VUOTO non c'è niente da scrivere, e non si finge.
      if (copySubito && flow !== "vuoto") {
        setFase(t("L'AI scrive il copy dalla tua Bibbia… (mezzo minuto)"));
        const c = await fetch("/api/studio/flow", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ azione: "scrivi", progetto_id: j.id, ...(angolo.trim() ? { angolo: angolo.trim() } : {}) }),
        }).then(leggiJson).catch(() => ({ ok: false, error: "rete" }));
        // Il copy che non parte non porta via il progetto: si arriva comunque
        // sull'ad, con l'errore vero in mano invece che con una pagina bianca.
        if (!c.ok) setErr(`${t("Ad creata; il copy non è partito:")} ${c.error ?? ""}`);
      }
      router.push(`/studio/${j.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  // Ventitré stili in una griglia sola non si scelgono: si raggruppano per
  // famiglia, come il menu numerato di Starpop, e ogni gruppo dice a cosa
  // serve. La scelta è per contenuto, non per estetica.
  const gruppo = (s: (typeof STILI_AD)[number]) =>
    s.famiglia === "paper" ? "Carta"
      : s.famiglia === "artigianale" ? "Artigianale"
        : s.famiglia === "animazione" ? "Animazione"
          : s.famiglia === "spiegazione" ? "Spiegazione"
            : s.serveAvatar ? "Con il tuo avatar" : "Senza attori";
  const GRUPPI: { nome: string; sub: string }[] = [
    { nome: "Con il tuo avatar", sub: "Una persona ricorrente che parla: prova sociale. Vive sulle foto di riferimento." },
    { nome: "Spiegazione", sub: "Si vede il perché: dentro il corpo, la storia animata, le frecce." },
    { nome: "Animazione", sub: "Si vede benissimo che non l'ha girata una persona, ed è il vantaggio: nel feed è contrasto." },
    { nome: "Senza attori", sub: "Niente volti da tenere coerenti: i più economici e veloci da iterare." },
    { nome: "Carta", sub: "Il materiale è il personaggio. Le transizioni le porta la carta stessa." },
    { nome: "Artigianale", sub: "Stop-motion: plastilina, lana, miniature. Si ferma il pollice." },
  ];

  // Due passi, non tre: lo stile e il nome. Tutto il resto ha un default che
  // funziona (7 beat, 9:16, angolo dalla Bibbia) e sta sotto «Opzioni» —
  // a prova di principiante significa che la strada corta È la strada.
  const PASSI: { n: 1 | 2; eti: string; guida: string }[] = [
    { n: 1, eti: "Stile", guida: "Come si presenta nel feed. Il contrasto ferma il pollice: ruota gli stili, non ripetere quello che il feed ha già imparato." },
    { n: 2, eti: "Nome e via", guida: "Un nome, il formato, chi parla — e crea. Il resto ha un default che funziona e sta sotto Opzioni." },
  ];
  const corrente = PASSI[passo - 1];

  return (
    <>
      {banner ? (
        <button className="st-banner" type="button" onClick={apri}>
          <span className="st-banner-ic">＋</span>
          <span className="st-banner-t">
            <b>{t("Crea un'ad")}</b>
            <em>{t("Tre passi guidati: stile, informazioni, struttura — poi scrive e gira lei")}</em>
          </span>
        </button>
      ) : ingresso ? (
        <button className="clh-ing clh-ing-scuro" onClick={apri} type="button">
          <span className="clh-ing-ic">✦</span>
          <span className="clh-ing-t">
            <b>{t("Nuova ad")}</b>
            <em>{t("Tre passi guidati: stile, informazioni, struttura")}</em>
          </span>
          <span className="clh-ing-f">›</span>
        </button>
      ) : (
        <button className="sb-all" onClick={apri} type="button">＋ {t("Nuova ad")}</button>
      )}
      {aperto && (
        <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) setAperto(false); }}>
          <div className="snp-dlg">
            <div className="fp-head">
              <h3>{t("Nuova ad")}</h3>
              <button className="fp-x" onClick={() => setAperto(false)} type="button" aria-label="Chiudi">✕</button>
            </div>

            {/* La bussola: dove sei, cosa manca. I passi fatti si ricliccano —
                tornare indietro non butta niente. */}
            <div className="snp-passi" role="tablist" aria-label={t("Passi")}>
              {PASSI.map((p) => (
                <button key={p.n} type="button" role="tab" aria-selected={passo === p.n}
                  className={`snp-passo ${passo === p.n ? "on" : ""} ${passo > p.n ? "fatto" : ""}`}
                  onClick={() => setPasso(p.n)}>
                  <span className="snp-passo-n">{passo > p.n ? "✓" : p.n}</span> {t(p.eti)}
                </button>
              ))}
            </div>
            <p className="snp-guida">{t(corrente.guida)}</p>

            <div className="snp snp-dlg-body">
              {passo === 1 && (<>
                {ripetuto && (
                  <p className="snp-ruota">
                    <b>{t("Stai ripetendo lo stile.")}</b> {ripetuto.nome} — {recenti[ripetuto.id]}/8. {t("Il vantaggio di questi formati è che non somigliano a niente nel feed: appena il feed impara il tuo stile, quel vantaggio è finito. Prova un altro gruppo per questa ad.")}
                  </p>
                )}
                {GRUPPI.map((g) => {
                  const stili = STILI_AD.filter((s) => gruppo(s) === g.nome);
                  if (stili.length === 0) return null;
                  return (
                    <div key={g.nome} className="snp-gruppo">
                      <div className="snp-gruppo-h"><b>{t(g.nome)}</b><span>{t(g.sub)}</span></div>
                      <div className="snp-stili">
                        {stili.map((s) => (
                          <button key={s.id} type="button"
                            className={`snp-stile ${stile === s.id ? "on" : ""}`}
                            onClick={() => setStile(s.id)} title={s.quando}>
                            {ANTEPRIME[s.id]
                              /* eslint-disable-next-line @next/next/no-img-element */
                              ? <img className="snp-stile-img" src={`/sito/marquee/${ANTEPRIME[s.id]}.webp`} alt="" loading="lazy" />
                              : <span className="snp-stile-ph" aria-hidden><i>{s.icon}</i></span>}
                            <b>{t(s.nome)}</b>
                            <em>{t(s.tagline)}</em>
                            {!!recenti[s.id] && (
                              <span className="snp-stile-usato"
                                title={`Usato in ${recenti[s.id]} degli ultimi progetti: ruotare tiene il vantaggio`}>
                                ×{recenti[s.id]}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
                <p className="snp-quando"><b>{scelto.icon} {t(scelto.nome)}</b> — {t(scelto.quando)}</p>
              </>)}

              {passo === 2 && (<>
                <p className="snp-quando"><b>{scelto.icon} {t(scelto.nome)}</b> — {t(scelto.tagline)}</p>
                <div className="snp-fields">
                  <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder={t("Nome dell'ad (es. Skeleton — la via aerea che vibra)")} autoFocus />
                  <select value={formato} onChange={(e) => setFormato(e.target.value)}>
                    <option value="9:16">{t("9:16 verticale (Reels, TikTok)")}</option>
                    <option value="1:1">{t("1:1 quadrato (feed)")}</option>
                    <option value="16:9">{t("16:9 orizzontale (YouTube)")}</option>
                  </select>
                </div>
                <div className="snp-fields">
                  <select value={avatarId} onChange={(e) => setAvatarId(e.target.value)}>
                    <option value="">{scelto.serveAvatar
                      ? t("⚠ Scegli un avatar — questo stile vive sul personaggio")
                      : t("Senza avatar (per questo stile va bene)")}</option>
                    {/* Un avatar senza foto non tiene il volto: si vede nel
                        nome, e dove lo stile vive sul personaggio non si
                        sceglie — scoprirlo alla prima clip è il modo più caro. */}
                    {avatars.map((a) => (
                      <option key={a.id} value={a.id} disabled={a.conFoto === false && scelto.serveAvatar}>
                        {a.name}{a.conFoto === false ? ` — ${t("senza foto: non tiene il volto")}` : ""}
                      </option>
                    ))}
                  </select>
                  <input value={angolo} onChange={(e) => setAngolo(e.target.value)}
                    placeholder={angoli.length ? t("Angolo — vuoto = lo prende dalla Bibbia") : t("Angolo (es. il partner non dorme più)")}
                    list="angoli-bibbia" />
                  {angoli.length > 0 && (
                    <datalist id="angoli-bibbia">
                      {angoli.map((a, i) => <option key={i} value={a} />)}
                    </datalist>
                  )}
                </div>
                <div className="snp-fields">
                  <select value={linguaAd} onChange={(e) => setLinguaAd(e.target.value)}
                    title={t("In che lingua PARLANO le clip: comanda voce, prompt e budget di parole")}>
                    <option value="">🗣 {linguaBrand ? `${t("— del brand")}: ${nomeLingua(linguaBrand)}` : t("Lingua parlata — quella del brand")}</option>
                    {LINGUE.map((l) => <option key={l.id} value={l.id}>🗣 {l.bandiera} {l.nome}</option>)}
                  </select>
                  <select value={mercato} onChange={(e) => setMercato(e.target.value)}
                    title={t("A CHI si vende: valuta, prezzi e riferimenti restano del mercato anche se la lingua è un'altra (es. giri in inglese e doppi in italiano)")}>
                    <option value="">🎯 {t("Mercato — come la lingua")}</option>
                    {LINGUE.map((l) => <option key={l.id} value={l.id}>🎯 {l.bandiera} {l.nome}</option>)}
                  </select>
                </div>
                {linguaAd && mercato && linguaAd !== mercato && (
                  <p className="snp-nota">
                    {t("Lingua e mercato diversi: le clip parlano")} {LINGUE.find((l) => l.id === linguaAd)?.nome ?? linguaAd},{" "}
                    {t("ma valuta, prezzi e riferimenti restano del mercato")} {LINGUE.find((l) => l.id === mercato)?.nome ?? mercato}.{" "}
                    {t("È la strada del doppiaggio: giri nella lingua che rende meglio, poi ridoppi.")}
                  </p>
                )}
                <button type="button" className="snp-opzioni" aria-expanded={opzioni}
                  onClick={() => setOpzioni((v) => !v)}>
                  {opzioni ? "▾" : "▸"} {t("Opzioni")} <em>{t("flow di vendita, angolo, cartella — hanno già un default che funziona")}</em>
                </button>
                {opzioni && (<>
                  <label className="snp-flow-eti">{t("Flow di vendita — l'ordine in cui le informazioni arrivano")}
                    <select value={flow} onChange={(e) => setFlow(e.target.value)}>
                      <option value="">{t("7 beat standard (consigliato)")}</option>
                      <option value="auto">{t("✨ Lo sceglie l'AI — dal tuo angolo e dalla Bibbia")}</option>
                      <option value="vuoto">{t("Vuota — nessuna scena, parti da zero")}</option>
                      {FLOWS.map((f) => (
                        <option key={f.id} value={f.id}>{f.nome} — {battuteFlow(f.id)} {t("battute")}, ~{durataFlow(f.id)}s · {f.fonte}</option>
                      ))}
                    </select>
                  </label>
                  {flow && flow !== "vuoto" && <p className="snp-quando">{FLOWS.find((f) => f.id === flow)?.quando}</p>}
                  {cartelle.length > 0 && (
                    <div className="snp-fields">
                      <select value={cartella} onChange={(e) => setCartella(e.target.value)} title="In quale cartella nasce il progetto">
                        <option value="">🗂 {t("Senza cartella")}</option>
                        {cartelle.map((c) => <option key={c.id} value={c.id}>🗂 {c.name}</option>)}
                      </select>
                    </div>
                  )}
                </>)}
                <label className="snp-copy-mio">
                  <b>{t("Hai già il copy? Incollalo qui")}</b>
                  <em>{t("L'AI lo interpreta: riconosce i timestamp come durate vere, le direzioni [ON SCREEN] come inserti b-roll, i separatori come blocchi — e scrive la regia di ogni scena sopra le tue indicazioni. Vuoto = scrive lei dalla Bibbia.")}</em>
                  <textarea rows={4} value={copyMio} disabled={busy}
                    onChange={(e) => setCopyMio(e.target.value)}
                    placeholder={t("[00:00 – 00:03] [ON SCREEN: lo store vuoto]\nQuesto è un cimitero di soldi.\n\n[00:03 – 00:09]\nHo costruito un brand da zero e l'ho venduto…")} />
                </label>
                {flow !== "vuoto" && !copyMio.trim() && (
                  <label className="snp-copy">
                    <input type="checkbox" checked={copySubito} disabled={busy}
                      onChange={(e) => setCopySubito(e.target.checked)} />
                    <span>
                      <b>{t("Scrivi il copy subito")}</b>
                      <em>{t("Ogni scena nasce con la sua battuta, la sua regia, l'emozione e le mani già decise — struttura dal flow, parole dalla tua Bibbia. Costa millesimi, e si rivede tutto prima di generare qualunque cosa.")}</em>
                    </span>
                  </label>
                )}
                <p className="snp-nota">{t("L'angolo vuoto si eredita dalla Bibbia del brand. Tutto si cambia anche dopo, dal progetto.")}</p>
              </>)}

              <div className="snp-actions">
                {err && <span className="tk-bad" style={{ fontSize: 12 }}>{err}</span>}
                {passo > 1 && (
                  <button className="tk-btn" onClick={() => setPasso(1)} type="button">← {t("Indietro")}</button>
                )}
                <button className="tk-btn" onClick={() => setAperto(false)} type="button">{t("Annulla")}</button>
                {passo === 1 ? (
                  <button className="sb-all" type="button" onClick={() => setPasso(2)}>
                    {t("Avanti")} →
                  </button>
                ) : (
                  <button className="sb-all" onClick={crea} disabled={busy || !passo2ok} type="button"
                    title={!passo2ok ? t("Serve un nome — e l'avatar, se lo stile lo richiede") : undefined}>
                    {busy ? (fase ?? t("Creo…"))
                      : copyMio.trim() ? `✍ ${t("Crea l'ad dal mio copy")}`
                        : copySubito && flow !== "vuoto" ? `✍ ${t("Crea e scrivi l'ad")}` : `✦ ${t("Crea l'ad")}`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
