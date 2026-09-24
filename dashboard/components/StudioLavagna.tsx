"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FLOWS, SEZIONI, flowById, sezioneById, sezioneDiScena, durataFlow, battuteFlow } from "@/lib/studio/flows";
import { verificaSpeech, parolePerDurata, durataPerSpeech } from "@/lib/studio/prompting";
import { useT } from "@/components/LinguaProvider";
import { leggiJson } from "@/lib/leggi-json";

// La lavagna dell'ad.
//
// Ogni riga è una SEZIONE con un compito: il suo obiettivo, il concetto che
// deve far passare, la clip che conviene girarci. Da qui si aggiunge una
// sezione, si chiede all'AI di svilupparla, si confrontano le varianti, si
// butta quello che non serve.
//
// È il posto dove si gioca con l'ad prima di spendere un euro in generazioni:
// il copy costa millesimi, una clip costa cinquanta centesimi.

type Scena = {
  id: number; idx: number; section: string | null; beat: string | null;
  speech: string | null; prompt: string | null; duration_s: number;
  start_image_url: string | null; video_url: string | null; status: string;
  variants?: { speech?: string; regia?: string }[] | null;
};

export default function StudioLavagna({
  progettoId, flow, angolo, scene, angoliBibbia, haRiferimento = false,
}: {
  progettoId: number; flow: string | null; angolo: string | null;
  scene: Scena[]; angoliBibbia: string[];
  /** c'è un transcript di riferimento: abilita la strada «dal riferimento» */
  haRiferimento?: boolean;
}) {
  const router = useRouter();
  const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [apriFlow, setApriFlow] = useState(false);
  const [apriSezioni, setApriSezioni] = useState<number | null>(null);
  const [varianti, setVarianti] = useState<number | null>(null);
  const [mioAngolo, setMioAngolo] = useState(angolo ?? "");
  // La strada scelta per partire: riferimento, copy proprio, o framework.
  // Su un progetto vergine si sceglie PRIMA, e l'automazione fa il resto.
  const [via, setVia] = useState<"riferimento" | "copy" | "framework" | null>(null);
  // Il copione finale: intero, poi spezzato in scene sulla durata clip scelta.
  const [apriCopione, setApriCopione] = useState(false);
  const [copione, setCopione] = useState("");
  const [secondiClip, setSecondiClip] = useState(8);
  const contaCopione = copione.trim() ? copione.trim().split(/\s+/).length : 0;

  async function postJson(url: string, body: Record<string, unknown>) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try { return await leggiJson(r); } catch { return { ok: false, error: "Risposta non valida" }; }
  }

  // Il copy completo rifatto dal transcript del riferimento: arriva nella
  // textarea, si legge, si corregge, si approva. Poi si divide.
  async function rifaiDaRiferimento() {
    if (busy) return;
    if (copione.trim() && !confirm("Il testo nella casella viene sostituito col copy rifatto dal riferimento. Procedo?")) return;
    setBusy("riscrivi"); setMsg("Riscrivo il copy completo dal riferimento…");
    try {
      const j = await postJson("/api/studio/adatta", { progetto_id: progettoId, azione: "riscrivi" });
      if (j.ok) { setCopione(String(j.testo)); setMsg("Copy rifatto: leggilo, correggilo dove serve, poi «Dividi e completa le scene»."); }
      else setMsg(`Fallito: ${j.error}`);
    } finally { setBusy(null); }
  }

  // ── Le automazioni delle tre strade ────────────────────────────────────
  //
  // «Dal riferimento», tutto in fila: riscrivi il transcript come copy del
  // brand → dividilo in scene parola per parola → scrivi le regie in
  // sequenza. Il copy resta visibile nella colonna: si corregge anche dopo.
  async function automazioneRiferimento() {
    if (busy) return;
    setVia("riferimento"); setApriCopione(true);
    setBusy("riscrivi"); setMsg(t("Riscrivo il copy completo dal riferimento…"));
    try {
      const r = await postJson("/api/studio/adatta", { progetto_id: progettoId, azione: "riscrivi" });
      if (!r.ok) { setMsg(`${t("Fallito:")} ${r.error}`); return; }
      const testo = String(r.testo).trim();
      setCopione(testo);
      setBusy("dividi"); setMsg(t("Copy pronto. Lo divido in scene…"));
      const d = await postJson("/api/studio/scene", { azione: "dividi", progetto_id: progettoId, testo, secondi: secondiClip });
      if (!d.ok) { setMsg(`${t("Divisione fallita:")} ${d.error}`); return; }
      setMsg(`${d.n} ${t("scene")}. ${t("Scrivo le regie…")}`);
      const g = await postJson("/api/studio/adatta", { progetto_id: progettoId, azione: "regie" });
      setMsg(g.ok
        ? `${t("Fatto:")} ${d.n} ${t("scene con copy e regia. Leggile qui sotto, poi Storyboard.")}`
        : `${d.n} ${t("scene divise, ma le regie non sono partite:")} ${g.error}`);
      router.refresh();
    } finally { setBusy(null); }
  }

  // «Framework», tutto in fila: applica il flow scelto → l'AI sviluppa ogni
  // sezione sapendo il suo compito. Usata solo su progetto vergine: niente
  // scene da sostituire, niente conferme da chiedere.
  async function applicaFlowAuto(id: string) {
    if (busy) return;
    setApriFlow(false);
    setBusy("flow"); setMsg(t("Applico il framework…"));
    try {
      const j = await post({ azione: "applica", progetto_id: progettoId, flow: id });
      if (!j.ok) { setMsg(`${t("Fallito:")} ${j.error}`); return; }
      router.refresh();
      setBusy("sc-tutte"); setMsg(`${j.n} ${t("sezioni in fila. L'AI le sta sviluppando…")}`);
      const s = await post({ azione: "scrivi", progetto_id: progettoId, varianti: 1, angolo: mioAngolo.trim() || undefined });
      setMsg(s.ok
        ? `${s.scritte} ${t("sezioni scritte. Leggile, correggi dove serve, poi Storyboard.")}`
        : `${t("Sezioni create, ma lo sviluppo non è partito:")} ${s.error}`);
      router.refresh();
    } finally { setBusy(null); }
  }

  // Un gesto solo: il testo approvato si spezza parola per parola sulla
  // durata scelta, e ogni pezzo riceve la sua regia — la scena è completa.
  async function dividiECompleta() {
    if (busy || !copione.trim()) return;
    if (scene.length > 0 && !confirm(`Le ${scene.length} scene attuali vengono sostituite (le clip già generate restano in libreria). Procedo?`)) return;
    setBusy("dividi"); setMsg("Divido il copione…");
    try {
      const d = await postJson("/api/studio/scene", { azione: "dividi", progetto_id: progettoId, testo: copione.trim(), secondi: secondiClip });
      if (!d.ok) { setMsg(`Divisione fallita: ${d.error}`); return; }
      setMsg(`${d.n} scene (${d.totale_s}s totali). Scrivo le regie…`);
      const g = await postJson("/api/studio/adatta", { progetto_id: progettoId, azione: "regie" });
      setMsg(g.ok
        ? `Fatto: ${d.n} scene, parola per parola (${(d.durate as number[]).join("s, ")}s), con ${g.n} regie scritte in sequenza${Number(g.split) > 0 ? ` — ${g.split} riconosciute come split e già composte (⊞)` : ""}. Sono nello Storyboard, pronte per i frame.`
        : `${d.n} scene divise, ma le regie non sono partite: ${g.error}. Puoi scriverle nello Storyboard o riprovare.`);
      router.refresh();
    } finally { setBusy(null); }
  }

  // Lo script già progettato — tempi, descrizioni, battute — si SMONTA:
  // speech parola per parola, descrizioni → regia, timestamp → durate.
  async function importaScript() {
    if (busy || !copione.trim()) return;
    if (scene.length > 0 && !confirm(`Le ${scene.length} scene attuali vengono sostituite (le clip già generate restano in libreria). Procedo?`)) return;
    setBusy("importa"); setMsg("Smonto lo script in scene…");
    try {
      const j = await postJson("/api/studio/adatta", { azione: "importa", progetto_id: progettoId, testo: copione.trim() });
      setMsg(j.ok
        ? `Script importato: ${j.n} scene con battute intatte, regia e durate dai tempi (${j.totale_s}s totali). Sono nello Storyboard.`
        : `Import fallito: ${j.error}`);
      if (j.ok) router.refresh();
    } finally { setBusy(null); }
  }

  async function dividi(adatta: boolean) {
    if (busy || !copione.trim()) return;
    if (scene.length > 0 && !confirm(`Le ${scene.length} scene attuali vengono sostituite (le clip già generate restano in libreria). Procedo?`)) return;
    setBusy("adatta"); setMsg(null);
    try {
      const j = await postJson(adatta ? "/api/studio/adatta" : "/api/studio/scene", adatta
        ? { progetto_id: progettoId, testo: copione.trim(), secondi: secondiClip }
        : { azione: "dividi", progetto_id: progettoId, testo: copione.trim(), secondi: secondiClip });
      if (j.ok) {
        setMsg(`Adattato e diviso: ${j.n} scene con regia, target ${secondiClip}s. Le trovi qui sotto e nello Storyboard.`);
        router.refresh();
      } else setMsg(`Fallito: ${j.error}`);
    } finally { setBusy(null); }
  }

  const f = flowById(flow);

  async function post(body: Record<string, unknown>) {
    const r = await fetch("/api/studio/flow", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    try { return JSON.parse(await r.text()); } catch { return { ok: false, error: "Risposta non valida" }; }
  }

  async function azione(k: string, body: Record<string, unknown>, ok: (j: Record<string, unknown>) => string) {
    if (busy) return;
    setBusy(k); setMsg(null);
    const j = await post(body);
    setMsg(j.ok ? ok(j) : `Fallito: ${j.error}`);
    if (j.ok) router.refresh();
    setBusy(null);
  }

  const applicaFlow = (id: string) => {
    const nome = flowById(id)?.nome ?? id;
    if (scene.length > 0 && !confirm(`Applicare «${nome}»? Le scene attuali vengono sostituite (le clip già generate restano in libreria).`)) return;
    setApriFlow(false);
    azione("flow", { azione: "applica", progetto_id: progettoId, flow: id },
      (j) => `Flow «${j.flow}» applicato: ${j.n} sezioni, ognuna col suo obiettivo. Ora premi «Sviluppa».`);
  };

  const scrivi = (scenaId?: number, n = 1) =>
    azione(scenaId ? `sc-${scenaId}` : "sc-tutte", {
      azione: "scrivi", progetto_id: progettoId, scena_id: scenaId,
      varianti: n, angolo: mioAngolo.trim() || undefined,
    }, (j) => {
      const fuori = Number(j.fuori_budget ?? 0);
      return `${j.scritte} sezioni scritte${j.angolo ? ` · angolo: ${j.angolo} (${j.angolo_da})` : ""}` +
        (fuori > 0 ? ` · ⚠ ${fuori} oltre il budget di parole: accorcia o allunga la scena.` : "");
    });

  // Le scene nate prima dei flow non hanno una sezione: senza, l'AI non sa che
  // compito ha quel pezzo. Si assegna qui, e la si puo' cambiare sempre.
  const cambiaSezione = async (s: Scena, sezione: string) => {
    const sez = sezioneById(sezione);
    setBusy(`sez-${s.id}`);
    const r = await fetch("/api/studio/scene", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "salva", scena_id: s.id, section: sezione, beat: sez?.label ?? null }),
    });
    const j = await leggiJson(r).catch(() => ({ ok: false }));
    if (j.ok) router.refresh(); else setMsg("Sezione non salvata.");
    setBusy(null);
  };

  // La durata giusta e' quella che il copy richiede: piu' corta e il modello
  // accelera, piu' lunga e resta del vuoto in coda.
  const adattaDurata = async (s: Scena) => {
    const d = durataPerSpeech(s.speech ?? "");
    if (d === s.duration_s) { setMsg("La durata è già giusta per questo copy."); return; }
    setBusy(`dur-${s.id}`);
    const r = await fetch("/api/studio/scene", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "salva", scena_id: s.id, durata: d }),
    });
    const j = await leggiJson(r).catch(() => ({ ok: false }));
    if (j.ok) { setMsg(`Durata portata a ${d}s: è quella che questo copy richiede.`); router.refresh(); }
    setBusy(null);
  };

  const elimina = async (s: Scena) => {
    const nome = sezioneById(s.section ?? "")?.label ?? s.beat ?? `scena ${s.idx}`;
    if (!confirm(`Togliere «${nome}»? Le scene successive scalano di numero.`)) return;
    setBusy(`del-${s.id}`);
    const r = await fetch("/api/studio/scene", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "elimina", scena_id: s.id }),
    });
    const j = await leggiJson(r).catch(() => ({ ok: false }));
    if (j.ok) router.refresh(); else setMsg("Non eliminata.");
    setBusy(null);
  };

  const sposta = async (s: Scena, direzione: "su" | "giu") => {
    if (busy) return;
    setBusy(`mv-${s.id}`);
    const r = await fetch("/api/studio/scene", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "sposta", scena_id: s.id, direzione }),
    });
    const j = await leggiJson(r).catch(() => ({ ok: false }));
    if (j.ok) router.refresh(); else setMsg("Non spostata.");
    setBusy(null);
  };

  const durataTot = scene.reduce((t, s) => t + (s.duration_s || 0), 0);
  const scritte = scene.filter((s) => (s.speech ?? "").trim()).length;
  const conClip = scene.filter((s) => s.video_url).length;

  return (
    <div className="lav">
      {msg && <div className="sb-msg">{msg}</div>}

      <div className="lav-top">
        <div className="lav-flow">
          <span className="lav-eti">{t("Flow")}</span>
          <button className="tk-btn" type="button" onClick={() => setApriFlow(!apriFlow)}>
            {f ? `${t(f.nome)} ▾` : `${t("Scegli un flow vincente")} ▾`}
          </button>
          {f && <span className="lav-fonte">{f.fonte}</span>}
        </div>
        <div className="lav-stato">
          <b>{scritte}/{scene.length}</b> {t("scritte")} · <b>{conClip}/{scene.length}</b> {t("girate")} ·{" "}
          <b>{Math.floor(durataTot / 60)}:{String(durataTot % 60).padStart(2, "0")}</b>
        </div>
        <button className="sb-all" type="button" disabled={busy === "sc-tutte" || scene.length === 0}
          onClick={() => scrivi(undefined, 1)}>
          {busy === "sc-tutte" ? t("Scrivo…") : `✦ ${t("Sviluppa le sezioni vuote")}`}
        </button>
      </div>

      <div className="lav-angolo">
        <span className="lav-eti">{t("Angolo")}</span>
        <input value={mioAngolo} onChange={(e) => setMioAngolo(e.target.value)}
          placeholder={t("Scrivi il tuo angolo, oppure lascia vuoto: lo prende dalla Bibbia")} />
        {angoliBibbia.length > 0 && (
          <select value="" onChange={(e) => { if (e.target.value) setMioAngolo(e.target.value); }}>
            <option value="">↓ {t("dalla Bibbia")} ({angoliBibbia.length})</option>
            {angoliBibbia.map((a, i) => <option key={i} value={a}>{a.slice(0, 90)}</option>)}
          </select>
        )}
      </div>

      {/* Il copione finale, a due colonne: a sinistra IL TESTO (l'unica cosa
          che conta), a destra i passi in ordine — durata e poi le tre strade
          per trasformarlo in scene, ognuna con la sua spiegazione scritta,
          non nascosta in un tooltip. Chi non ha mai montato un'ad deve poter
          leggere cosa succede prima di premere. */}
      {/* Su progetto vergine il copione compare solo dopo la scelta della
          strada: prima la domanda, poi lo strumento. */}
      {(scene.length > 0 || via === "copy" || via === "riferimento" || !!copione.trim()) && (
      <div className="lav-copione">
        <div className="lav-cop-h">
          <span className="lav-eti">{t("Copione finale")}</span>
          <span className="lav-cop-hint">
            {t("scrivilo da zero o incollalo — poi si spezza in scene sulla durata clip che scegli")}
          </span>
          <button className="lav-cop-toggle" type="button" onClick={() => setApriCopione((a) => !a)}>
            {apriCopione ? `▾ ${t("chiudi")}` : `▸ ${t("apri")}`}
          </button>
        </div>
        {apriCopione && (
          <div className="lav-cop-due">
            {/* ── Sinistra: il copy ── */}
            <div className="lav-cop-sx">
              <div className="lav-passo-h">
                <span className="lav-passo-n">1</span>
                <b>{t("Il copy dell'ad")}</b>
                <span className="lav-cop-hint">{t("scrivilo, incollalo, o fattelo rifare dal riferimento")}</span>
              </div>
              <div className="lav-cop-fonte">
                <button className="tk-btn" type="button" disabled={!!busy} onClick={rifaiDaRiferimento}
                  title={t("L'AI riscrive per intero il transcript dell'ad di riferimento come copy per il tuo brand: un testo continuo che arriva qui, da leggere e correggere prima di dividere.")}>
                  {busy === "riscrivi" ? t("Riscrivo…") : `↻ ${t("Il copy rifatto dal riferimento")}`}
                </button>
              </div>
              <textarea className="lav-cop-testo" value={copione} onChange={(e) => setCopione(e.target.value)}
                placeholder={t("Il copione intero dell'ad, dall'hook alla CTA. Da zero, incollato, o rifatto dal riferimento col bottone qui sopra.")} />
              <span className="lav-cop-conto">
                {contaCopione > 0
                  ? `${contaCopione} ${t("parole")} → ~${Math.max(1, Math.ceil(contaCopione / parolePerDurata(secondiClip).max))} ${t("scene")}`
                  : t("Il conteggio delle scene compare mentre scrivi.")}
              </span>
            </div>

            {/* ── Destra: i passi ── */}
            <div className="lav-cop-dx">
              <div className="lav-passo">
                <div className="lav-passo-h">
                  <span className="lav-passo-n">2</span>
                  <b>{t("Quanto dura ogni clip")}</b>
                </div>
                <select className="lav-cop-durata" value={secondiClip} onChange={(e) => setSecondiClip(Number(e.target.value))}>
                  <option value={3}>{t("3 secondi · ritmo serrato")}</option>
                  <option value={5}>{t("5 secondi · veloce")}</option>
                  <option value={8}>{t("8 secondi · standard")}</option>
                  <option value={10}>{t("10 secondi · respirato")}</option>
                </select>
                <p className="lav-passo-nota">{t("Ogni durata regge un numero preciso di parole: il copy si spezza su questa misura.")}</p>
              </div>

              <div className="lav-passo">
                <div className="lav-passo-h">
                  <span className="lav-passo-n">3</span>
                  <b>{t("Trasformalo in scene")}</b>
                </div>

                <button className="sb-all lav-via" type="button" disabled={!!busy || !copione.trim()}
                  onClick={dividiECompleta}>
                  {busy === "dividi" ? t("Lavoro…") : `✂ ${t("Dividi e completa le scene")}`}
                </button>
                <p className="lav-passo-nota">{t("La strada normale. Il testo resta parola per parola: si divide in scene e ognuna riceve la sua regia, scritta in sequenza.")}</p>

                <button className="tk-btn lav-via" type="button" disabled={!!busy || !copione.trim()}
                  onClick={() => dividi(true)}>
                  {busy === "adatta" ? "…" : `✍ ${t("Adatta e dividi")}`}
                </button>
                <p className="lav-passo-nota">{t("L'AI riscrive il testo per il tuo brand e poi lo divide. Il testo NON resta uguale.")}</p>

                <button className="tk-btn lav-via" type="button" disabled={!!busy || !copione.trim()}
                  onClick={importaScript}>
                  {busy === "importa" ? t("Smonto…") : `🎬 ${t("Importa script (con regia)")}`}
                </button>
                <p className="lav-passo-nota">{t("Per script già progettati, con tempi e descrizioni: battute intatte, descrizioni → regia, timestamp → durate.")}</p>

                {!copione.trim() && (
                  <p className="lav-passo-blocco">{t("I bottoni si accendono quando c'è il copy nella colonna di sinistra.")}</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      {apriFlow && (
        <div className="lav-flows">
          {FLOWS.map((x) => (
            <button key={x.id} className={`lav-flow-card ${flow === x.id ? "on" : ""}`} type="button"
              onClick={() => (scene.length === 0 ? void applicaFlowAuto(x.id) : applicaFlow(x.id))}>
              <b>{t(x.nome)}</b>
              <em>{x.fonte}</em>
              <span className="lav-flow-q">{t(x.quando)}</span>
              <span className="lav-flow-n">{x.sezioni.length} {t("sezioni")} · {battuteFlow(x.id)} {t("battute")} · ~{durataFlow(x.id)}s</span>
            </button>
          ))}
        </div>
      )}

      {/* ── Le tre strade, su progetto vergine ─────────────────────────────
          Prima si sceglie DA DOVE si parte, poi l'automazione fa il giro:
          il riferimento si riscrive/divide/regia da solo, il framework si
          applica e si sviluppa da solo, il copy proprio apre l'editor. */}
      {scene.length === 0 && !apriFlow && !via && !busy && (
        <div className="lav-vie">
          <div className="lav-vie-t">{t("Da dove partiamo?")}</div>
          <div className="lav-vie-grid">
            <button type="button" className="lav-via-card" disabled={!haRiferimento}
              onClick={() => void automazioneRiferimento()}>
              <span className="lav-via-ic">🎞</span>
              <b>{t("Dall'ad di riferimento")}</b>
              <em>{haRiferimento
                ? t("L'AI riscrive il transcript per il tuo brand, lo divide in scene e scrive le regie. Parte e finisce da sola.")
                : t("Prima carica un'ad di riferimento nel tab Riferimento: da lì questa strada fa tutto da sola.")}</em>
            </button>
            <button type="button" className="lav-via-card"
              onClick={() => { setVia("copy"); setApriCopione(true); }}>
              <span className="lav-via-ic">✍</span>
              <b>{t("Il tuo copy")}</b>
              <em>{t("Scrivi o incolla il copione intero: si spezza in scene sulla durata che scegli, con le regie scritte in sequenza.")}</em>
            </button>
            <button type="button" className="lav-via-card"
              onClick={() => { setVia("framework"); setApriFlow(true); }}>
              <span className="lav-via-ic">⚑</span>
              <b>{t("Un framework vincente")}</b>
              <em>{t("La struttura di una campagna reale: le sezioni nascono in fila e l'AI le sviluppa tutte, ognuna col suo compito.")}</em>
            </button>
          </div>
        </div>
      )}

      {/* Mentre il copione si sta trasformando in scene, il posto dove
          arriveranno è visibile: card in caricamento, non una pagina muta. */}
      {(busy === "dividi" || busy === "adatta" || busy === "importa") && (
        <div className="lav-lista">
          {[1, 2, 3, 4].map((i) => (
            <div className="lav-riga lav-skel" key={`skel-${i}`} aria-busy="true">
              <div className="lav-n">{String(i).padStart(2, "0")}</div>
              <div className="lav-skel-corpo">
                <div className="lav-skel-riga" style={{ width: "34%" }} />
                <div className="lav-skel-riga" style={{ width: "82%" }} />
                <div className="lav-skel-riga" style={{ width: "64%" }} />
              </div>
            </div>
          ))}
          <p className="tk-muted lav-skel-nota">
            {busy === "importa" ? "Smonto lo script: battute, regie e durate…" : "Divido il copione e scrivo le scene…"}
          </p>
        </div>
      )}

      <div className={`lav-lista ${(busy === "dividi" || busy === "adatta" || busy === "importa") ? "lav-nascosta" : ""}`}>
        {scene.map((s) => {
          const sez = sezioneDiScena(s.section, s.beat);
          const v = verificaSpeech(s.speech ?? "", s.duration_s || 8);
          const b = parolePerDurata(s.duration_s || 8);
          const vars = s.variants ?? [];
          const inScrittura = busy === `sc-${s.id}` || (busy === "sc-tutte" && !(s.speech ?? "").trim());
          return (
            <div key={s.id} className={`lav-riga ${(s.speech ?? "").trim() ? "" : "vuota"} ${inScrittura ? "lavora" : ""}`}>
              <div className="lav-n">{String(s.idx).padStart(2, "0")}</div>

              <div className="lav-corpo">
                <div className="lav-head">
                  <select className="lav-sez" value={sez?.id ?? ""} title={t("Che compito ha questo pezzo nella vendita (serve solo se fai sviluppare il copy all'AI)")}
                    onChange={(e) => cambiaSezione(s, e.target.value)} disabled={busy === `sez-${s.id}`}>
                    {/* Col copy già scritto la sezione è un'etichetta facoltativa;
                        l'avviso serve solo quando l'AI dovrà scrivere il pezzo. */}
                    {!sez && <option value="">{(s.speech ?? "").trim() ? (s.beat || t("— sezione (facoltativa)")) : t("— senza sezione: l'AI non sa che compito ha")}</option>}
                    {SEZIONI.map((x) => <option key={x.id} value={x.id}>{t(x.label)}</option>)}
                  </select>
                  <span className="lav-dur">{s.duration_s}s · {b.min}–{b.max} {t("parole")}</span>
                  {s.video_url && <span className="fin-tag ok">clip</span>}
                  {!s.video_url && s.start_image_url && <span className="fin-tag mid">frame</span>}
                  <span className="lav-acts">
                    {s.idx > 1 && (
                      <button type="button" title="Sposta su" disabled={!!busy} onClick={() => sposta(s, "su")}>↑</button>
                    )}
                    {s.idx < scene.length && (
                      <button type="button" title="Sposta giù" disabled={!!busy} onClick={() => sposta(s, "giu")}>↓</button>
                    )}
                    <button type="button" title="Sviluppa con l'AI" disabled={busy === `sc-${s.id}`}
                      onClick={() => scrivi(s.id, 1)}>✦</button>
                    <button type="button" title="Chiedi 3 varianti" disabled={busy === `sc-${s.id}`}
                      onClick={() => scrivi(s.id, 3)}>⋮⋮</button>
                    {(s.speech ?? "").trim() && durataPerSpeech(s.speech ?? "") !== s.duration_s && (
                      <button type="button" title={`Porta la durata a ${durataPerSpeech(s.speech ?? "")}s, quella che questo copy richiede`}
                        disabled={busy === `dur-${s.id}`} onClick={() => adattaDurata(s)}>⏱</button>
                    )}
                    <button type="button" title="Elimina questa scena" disabled={busy === `del-${s.id}`}
                      onClick={() => elimina(s)}>🗑</button>
                  </span>
                </div>

                {sez && (
                  <div className="lav-brief">
                    <span title={t("Cosa deve ottenere questa sezione")}>🎯 {t(sez.obiettivo)}</span>
                    <span title={t("Il concetto chiave che deve passare")}>💡 {t(sez.concetto)}</span>
                    <span title={t("Che clip conviene girare qui")}>🎬 {t(sez.clip)}</span>
                  </div>
                )}

                {(s.speech ?? "").trim()
                  ? <p className="lav-copy">{s.speech}</p>
                  : <p className="lav-copy vuoto">{sez
                      ? <>{t("Da sviluppare — premi ✦ e l'AI la scrive sapendo che deve")} {t(sez.obiettivo).toLowerCase()}</>
                      : <>{t("Scegli prima la sezione qui sopra: senza, l'AI non sa che compito ha questo pezzo.")}</>}</p>}

                {(s.speech ?? "").trim() && (
                  <div className={`lav-parole ${v.stato}`}>{v.messaggio}</div>
                )}

                {vars.length > 1 && (
                  <div className="lav-var">
                    <button className="tk-btn" type="button" onClick={() => setVarianti(varianti === s.id ? null : s.id)}>
                      {varianti === s.id ? t("Chiudi") : `⋮⋮ ${vars.length} ${t("varianti")}`}
                    </button>
                    {varianti === s.id && (
                      <div className="lav-var-lista">
                        {vars.map((x, i) => {
                          const vv = verificaSpeech(x.speech ?? "", s.duration_s || 8);
                          return (
                            <div key={i} className={`lav-var-item ${x.speech === s.speech ? "on" : ""}`}>
                              <p>{x.speech}</p>
                              <div className="lav-var-go">
                                <span className={`lav-parole ${vv.stato}`}>{vv.parole} {t("parole")}</span>
                                {x.speech === s.speech
                                  ? <span className="lav-var-usata">{t("in uso")}</span>
                                  : <button className="tk-btn" type="button"
                                      onClick={() => azione(`vs-${s.id}-${i}`, { azione: "variante_scegli", scena_id: s.id, indice: i }, () => "Variante scelta.")}>
                                      {t("Usa questa")}
                                    </button>}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button className="lav-piu" type="button" title="Aggiungi una sezione qui sotto"
                onClick={() => setApriSezioni(apriSezioni === s.idx ? null : s.idx)}>＋</button>

              {apriSezioni === s.idx && (
                <div className="lav-catalogo">
                  <div className="lav-cat-t">{t("Aggiungi dopo la")} {s.idx}:</div>
                  <div className="lav-cat-lista">
                    {SEZIONI.map((x) => (
                      <button key={x.id} type="button" title={`${t(x.obiettivo)}\n\n${x.regola}`}
                        onClick={() => { setApriSezioni(null); azione(`add-${x.id}`, { azione: "aggiungi", progetto_id: progettoId, sezione: x.id, dopo: s.idx }, (j) => `Sezione «${j.sezione}» aggiunta: adesso sviluppala.`); }}>
                        {t(x.label)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {scene.length > 0 && (
        <div className="lav-fondo">
          <button className="tk-btn" type="button" onClick={() => setApriSezioni(apriSezioni === 0 ? null : 0)}>
            ＋ {t("Aggiungi una sezione in fondo")}
          </button>
          {apriSezioni === 0 && (
            <div className="lav-catalogo">
              <div className="lav-cat-lista">
                {SEZIONI.map((x) => (
                  <button key={x.id} type="button" title={`${t(x.obiettivo)}\n\n${x.regola}`}
                    onClick={() => { setApriSezioni(null); azione(`add-${x.id}`, { azione: "aggiungi", progetto_id: progettoId, sezione: x.id, dopo: scene.length }, (j) => `Sezione «${j.sezione}» aggiunta.`); }}>
                    {t(x.label)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
