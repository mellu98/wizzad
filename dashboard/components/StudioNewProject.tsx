"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";
import { STILI_AD, STILE_DEFAULT } from "@/lib/studio/styles";
import { FLOWS, durataFlow } from "@/lib/studio/flows";

// Nuova ad in due passi: PRIMA scegli il formato (i nove che funzionano nel
// feed, dal catalogo di esempi reali), POI nome/angolo/avatar. Il preset entra
// in ogni generazione del progetto: è quello che tiene le scene coerenti.
export default function StudioNewProject({ avatars, angoli = [], cartelle = [], ingresso = false }: {
  avatars: { id: number; name: string }[];
  /** gli angoli già scritti nella Bibbia: si sceglie da lì invece di inventarne uno */
  angoli?: string[];
  cartelle?: { id: number; name: string }[];
  /** true per la card d'ingresso della home: stesso dialog, altro vestito */
  ingresso?: boolean;
}) {
  const router = useRouter();
  const t = useT();
  const [aperto, setAperto] = useState(false);
  const [stile, setStile] = useState(STILE_DEFAULT);
  const [nome, setNome] = useState("");
  const [angolo, setAngolo] = useState("");
  const [avatarId, setAvatarId] = useState<string>("");
  const [formato, setFormato] = useState("9:16");
  const [cartella, setCartella] = useState<string>("");
  const [flow, setFlow] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const scelto = STILI_AD.find((s) => s.id === stile) ?? STILI_AD[0];

  async function crea() {
    if (busy || !nome.trim()) return;
    setBusy(true); setErr(null);
    try {
      // Tre partenze: i 7 beat standard (scheletro), un flow del catalogo
      // (le sue sezioni), oppure VUOTA — zero scene, si parte dalla Lavagna
      // o si aggiungono a mano.
      const r = await fetch("/api/studio/progetto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome, angolo, stile, avatar_id: avatarId ? Number(avatarId) : undefined, formato, scheletro: flow === "", folder_id: cartella ? Number(cartella) : undefined }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "errore");
      // Con un flow scelto, le scene sono le sue sezioni: ognuna sa già cosa
      // deve ottenere, e l'AI non riceve "scrivi la scena 4".
      if (flow && flow !== "vuoto") {
        await fetch("/api/studio/flow", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ azione: "applica", progetto_id: j.id, flow }),
        });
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
        : s.famiglia === "spiegazione" ? "Spiegazione"
          : s.serveAvatar ? "Con il tuo avatar" : "Senza attori";
  const GRUPPI: { nome: string; sub: string }[] = [
    { nome: "Con il tuo avatar", sub: "Una persona ricorrente che parla: prova sociale. Vive sulle foto di riferimento." },
    { nome: "Spiegazione", sub: "Si vede il perché: il corpo, la storia animata, le frecce." },
    { nome: "Senza attori", sub: "Niente volti da tenere coerenti: i più economici e veloci da iterare." },
    { nome: "Carta", sub: "Il materiale è il personaggio. Le transizioni le porta la carta stessa." },
    { nome: "Artigianale", sub: "Stop-motion: plastilina, lana, miniature. Si ferma il pollice." },
  ];

  // Il compositore era inline nell'header del pannello Progetti: con il
  // catalogo cresciuto la griglia veniva schiacciata nel flex dell'header e la
  // pagina si sfasciava. Un catalogo si sceglie in un dialog a schermo, non in
  // un angolo di testata.
  return (
    <>
      {ingresso ? (
        <button className="clh-ing clh-ing-scuro" onClick={() => setAperto(true)} type="button">
          <span className="clh-ing-ic">✦</span>
          <span className="clh-ing-t">
            <b>{t("Nuova ad")}</b>
            <em>{t("Formato, angolo, avatar: parte già coi suoi beat")}</em>
          </span>
          <span className="clh-ing-f">›</span>
        </button>
      ) : (
        <button className="sb-all" onClick={() => setAperto(true)} type="button">＋ {t("Nuova ad")}</button>
      )}
      {aperto && (
        <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) setAperto(false); }}>
          <div className="snp-dlg">
            <div className="fp-head">
              <h3>{t("Nuova ad")}</h3>
              <span className="fp-hint">prima il formato, poi nome e angolo</span>
              <button className="fp-x" onClick={() => setAperto(false)} type="button" aria-label="Chiudi">✕</button>
            </div>
            <div className="snp snp-dlg-body">
              {GRUPPI.map((g) => {
        const stili = STILI_AD.filter((s) => gruppo(s) === g.nome);
        if (stili.length === 0) return null;
        return (
          <div key={g.nome} className="snp-gruppo">
            <div className="snp-gruppo-h"><b>{g.nome}</b><span>{g.sub}</span></div>
            <div className="snp-stili">
              {stili.map((s) => (
                <button key={s.id} type="button"
                  className={`snp-stile ${stile === s.id ? "on" : ""}`}
                  onClick={() => setStile(s.id)} title={s.quando}>
                  <span className="snp-stile-ic">{s.icon}</span>
                  <b>{s.nome}</b>
                  <em>{s.tagline}</em>
                </button>
              ))}
            </div>
          </div>
        );
      })}
      <p className="snp-quando"><b>{scelto.icon} {scelto.nome}</b> — {scelto.quando}</p>

      <label className="snp-flow-eti">Flow di vendita — l&apos;ordine in cui le informazioni devono arrivare
        <select value={flow} onChange={(e) => setFlow(e.target.value)}>
          <option value="">7 beat standard (nessun flow)</option>
          <option value="vuoto">Vuota — nessuna scena, parti da zero</option>
          {FLOWS.map((f) => (
            <option key={f.id} value={f.id}>{f.nome} — {f.sezioni.length} sezioni, ~{durataFlow(f.id)}s · {f.fonte}</option>
          ))}
        </select>
      </label>
      {flow === "vuoto" && (
        <p className="snp-quando">
          Il progetto nasce senza scene: le costruisci dalla Lavagna (riferimento, copy o framework)
          o le aggiungi a mano una per una.
        </p>
      )}
      {flow && flow !== "vuoto" && <p className="snp-quando">{FLOWS.find((f) => f.id === flow)?.quando}</p>}

      <div className="snp-fields">
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome dell'ad (es. Skeleton — la via aerea che vibra)" autoFocus />
        <input value={angolo} onChange={(e) => setAngolo(e.target.value)}
          placeholder={angoli.length ? "Angolo — vuoto = lo prende dalla Bibbia" : "Angolo (es. il partner non dorme più)"}
          list="angoli-bibbia" />
        {angoli.length > 0 && (
          <datalist id="angoli-bibbia">
            {angoli.map((a, i) => <option key={i} value={a} />)}
          </datalist>
        )}
        <select value={avatarId} onChange={(e) => setAvatarId(e.target.value)}>
          <option value="">{scelto.serveAvatar ? "⚠ Scegli un avatar (questo stile vive sul personaggio)" : "Senza avatar (per questo stile va bene)"}</option>
          {avatars.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        {cartelle.length > 0 && (
          <select value={cartella} onChange={(e) => setCartella(e.target.value)} title="In quale cartella nasce il progetto">
            <option value="">🗂 Senza cartella</option>
            {cartelle.map((c) => <option key={c.id} value={c.id}>🗂 {c.name}</option>)}
          </select>
        )}
        <select value={formato} onChange={(e) => setFormato(e.target.value)}>
          <option value="9:16">9:16 verticale</option>
          <option value="1:1">1:1 quadrato</option>
          <option value="16:9">16:9 orizzontale</option>
        </select>
      </div>

      <div className="snp-actions">
        {err && <span className="tk-bad" style={{ fontSize: 12 }}>{err}</span>}
        <button className="tk-btn" onClick={() => setAperto(false)} type="button">Annulla</button>
        <button className="sb-all" onClick={crea} disabled={busy || !nome.trim()} type="button">
          {busy ? "Creo…" : flow === "vuoto" ? "Crea vuota" : flow ? "Crea con questo flow" : "Crea con i 7 beat"}
        </button>
      </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
