"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { leggiJson } from "@/lib/leggi-json";

// Il catalogo dei motori. Due colonne — immagini e video — e per ognuna la
// lista di ciò che lo Studio può usare, con il predefinito in evidenza.
//
// La cosa che conta davvero è la colonna dei riferimenti: un modello senza
// riferimenti non può tenere il volto dell'avatar, e va detto qui, non
// scoperto dopo aver pagato sette clip con sette facce diverse.

export type Modello = {
  id: number; provider: string; kind: string; model_id: string; label: string; note: string | null;
  ref_field: string | null; ref_max: number; duration_field: string | null; duration_as_text: boolean;
  extra: Record<string, unknown>; stima: number; enabled: boolean; is_default: boolean; sort: number;
  daily_cap?: number | null;
};

/** La storia vera di un motore su questo brand. */
export type Resa = { usi: number; riusciti: number; falliti: number; costoReale: number | null };

const eur = (v: number) => Number(v).toFixed(2).replace(".", ",") + " €";
const APP: Record<string, string> = { kie: "KIE", higgsfield: "Higgsfield" };

export default function ModelliCatalogo(
  { modelli: iniziali, resa }: { modelli: Modello[]; resa?: Record<number, Resa> },
) {
  const router = useRouter();
  const [modelli, setModelli] = useState<Modello[]>(iniziali);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [apri, setApri] = useState<number | null>(null);
  const [nuovo, setNuovo] = useState(false);

  async function post(body: Record<string, unknown>) {
    const r = await fetch("/api/studio/modelli", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    try { return JSON.parse(await r.text()); } catch { return { ok: false, error: "Risposta non valida" }; }
  }
  async function ricarica() {
    const r = await fetch("/api/studio/modelli");
    const j = await leggiJson(r);
    if (j.ok) setModelli(j.modelli);
    router.refresh();
  }

  async function azione(k: string, body: Record<string, unknown>, ok: string) {
    setBusy(k); setMsg(null);
    const j = await post(body);
    setMsg(j.ok ? ok : `Fallito: ${j.error}`);
    if (j.ok) await ricarica();
    setBusy(null);
  }

  const colonna = (kind: "image" | "video") => modelli.filter((m) => m.kind === kind);

  return (
    <div className="mdl">
      {msg && <div className="sb-msg">{msg}</div>}

      <div className="mdl-cols">
        {(["image", "video"] as const).map((kind) => (
          <div className="panel" key={kind}>
            <div className="panel-head">
              <h3>{kind === "image" ? "Immagini" : "Video"}</h3>
              <span className="tk-muted">{colonna(kind).filter((m) => m.enabled).length} attivi</span>
            </div>
            {colonna(kind).length === 0 && <p className="tk-muted">Nessun modello: aggiungine uno qui sotto.</p>}
            {colonna(kind).map((m) => (
              <div key={m.id} className={`mdl-row ${m.enabled ? "" : "off"} ${m.is_default ? "def" : ""}`}>
                <div className="mdl-main" onClick={() => setApri(apri === m.id ? null : m.id)}>
                  <div className="mdl-t">
                    <b>{m.label}</b>
                    <span className="mdl-app">{APP[m.provider] ?? m.provider}</span>
                    {m.is_default && <span className="mdl-def">predefinito</span>}
                  </div>
                  <code className="mdl-id">{m.model_id}</code>
                  {/* La resa misurata, accanto al prezzo dichiarato. Un motore
                      che non ha mai funzionato lo dice da solo invece di
                      restare nel menu ad aspettare il prossimo. */}
                  {(() => {
                    const r = resa?.[m.id];
                    if (!r || r.usi === 0) return <span className="mdl-resa vuota">mai usato</span>;
                    const perc = Math.round((r.riusciti / Math.max(1, r.riusciti + r.falliti)) * 100);
                    const mai = r.riusciti === 0 && r.falliti >= 3;
                    return (
                      <span className={`mdl-resa ${mai ? "mai" : perc >= 80 ? "ok" : perc >= 50 ? "medio" : "brutto"}`}
                        title={`${r.riusciti} riuscite, ${r.falliti} fallite su ${r.usi} tentativi`}>
                        {mai
                          ? `✕ ${r.falliti} tentativi, mai una riuscita`
                          : `${perc}% riuscite · ${r.riusciti}/${r.riusciti + r.falliti}`}
                        {r.costoReale != null && ` · reale ${eur(r.costoReale)}`}
                      </span>
                    );
                  })()}
                  <div className="mdl-caps">
                    <span className={m.ref_field ? "ok" : "ko"}>
                      {m.ref_field ? `↩ riferimenti ×${m.ref_max} (${m.ref_field})` : "✗ nessun riferimento: il volto non è garantito"}
                    </span>
                    <span>{eur(m.stima)} a generazione</span>
                    {m.daily_cap != null && <span> · tetto {eur(Number(m.daily_cap))}/giorno</span>}
                    {m.duration_field && <span>durata → {m.duration_field}{m.duration_as_text ? " (testo)" : ""}</span>}
                  </div>
                  {m.note && <p className="mdl-note">{m.note}</p>}
                </div>
                <div className="mdl-acts">
                  {!m.is_default && m.enabled && (
                    <button className="tk-btn" type="button" disabled={busy === `def-${m.id}`}
                      onClick={() => azione(`def-${m.id}`, { azione: "predefinito", id: m.id }, `${m.label} è il nuovo predefinito.`)}>
                      Rendi predefinito
                    </button>
                  )}
                  <button className="tk-btn" type="button" disabled={busy === `en-${m.id}`}
                    onClick={() => azione(`en-${m.id}`, { azione: "abilita", id: m.id, enabled: !m.enabled }, m.enabled ? "Disattivato." : "Attivato.")}>
                    {m.enabled ? "Disattiva" : "Attiva"}
                  </button>
                  <button className="rf-del mdl-del" type="button" title="Elimina dal catalogo"
                    onClick={() => { if (confirm(`Togliere "${m.label}" dal catalogo?`)) azione(`del-${m.id}`, { azione: "elimina", id: m.id }, "Eliminato."); }}>
                    🗑
                  </button>
                </div>

                {apri === m.id && (
                  <FormModello m={m} onSalva={async (patch) => {
                    await azione(`sv-${m.id}`, { azione: "salva", id: m.id, ...patch }, "Salvato.");
                    setApri(null);
                  }} />
                )}
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="panel" style={{ marginTop: 14 }}>
        <div className="panel-head">
          <h3>Aggiungi un modello</h3>
          <button className="tk-btn" type="button" onClick={() => setNuovo(!nuovo)}>{nuovo ? "Chiudi" : "＋ Nuovo"}</button>
        </div>
        <p className="sim-note">
          I market dei provider cambiano più in fretta del codice: quando esce un motore nuovo lo
          aggiungi qui. Serve il <b>model_id esatto</b> che il provider si aspetta, e il nome del
          campo con cui vuole i riferimenti — <code>image_input</code>, <code>image_urls</code>, o
          niente se non li accetta.
        </p>
        {nuovo && (
          <FormModello nuovo onSalva={async (patch) => {
            await azione("crea", { azione: "crea", ...patch }, "Modello aggiunto.");
            setNuovo(false);
          }} />
        )}
      </div>
    </div>
  );
}

function FormModello({ m, nuovo, onSalva }: {
  m?: Modello; nuovo?: boolean;
  onSalva: (patch: Record<string, unknown>) => Promise<void>;
}) {
  const [v, setV] = useState({
    provider: m?.provider ?? "kie",
    kind: m?.kind ?? "image",
    model_id: m?.model_id ?? "",
    label: m?.label ?? "",
    note: m?.note ?? "",
    ref_field: m?.ref_field ?? "",
    ref_max: m?.ref_max ?? 0,
    duration_field: m?.duration_field ?? "",
    duration_as_text: m?.duration_as_text ?? false,
    stima: m?.stima ?? 0,
    daily_cap: m?.daily_cap ?? 0,
    sort: m?.sort ?? 100,
    extra: JSON.stringify(m?.extra ?? {}, null, 0),
  });
  const [err, setErr] = useState<string | null>(null);
  const set = (k: string, x: unknown) => setV((c) => ({ ...c, [k]: x }));

  async function salva() {
    let extra: Record<string, unknown>;
    try { extra = JSON.parse(v.extra || "{}"); }
    catch { setErr("I campi fissi devono essere JSON valido, es. {\"resolution\":\"1K\"}"); return; }
    setErr(null);
    const patch: Record<string, unknown> = {
      label: v.label || v.model_id, note: v.note,
      ref_field: v.ref_field, ref_max: Number(v.ref_max) || 0,
      duration_field: v.duration_field, duration_as_text: v.duration_as_text,
      stima: Number(v.stima) || 0, daily_cap: Number(v.daily_cap) || 0,
      sort: Number(v.sort) || 100, extra,
    };
    if (nuovo) Object.assign(patch, { provider: v.provider, kind: v.kind, model_id: v.model_id });
    await onSalva(patch);
  }

  return (
    <div className="mdl-form">
      {err && <div className="sb-msg">{err}</div>}
      {nuovo && (
        <div className="mdl-form-row">
          <label>App
            <select value={v.provider} onChange={(e) => set("provider", e.target.value)}>
              <option value="kie">KIE</option>
              <option value="higgsfield">Higgsfield</option>
            </select>
          </label>
          <label>Tipo
            <select value={v.kind} onChange={(e) => set("kind", e.target.value)}>
              <option value="image">Immagini</option>
              <option value="video">Video</option>
            </select>
          </label>
          <label>model_id esatto
            <input value={v.model_id} onChange={(e) => set("model_id", e.target.value)} placeholder="nano-banana-2" />
          </label>
        </div>
      )}
      <div className="mdl-form-row">
        <label>Nome<input value={v.label} onChange={(e) => set("label", e.target.value)} placeholder="Nano Banana 2" /></label>
        <label>Stima € a generazione
          <input type="number" step="0.01" min="0" value={v.stima} onChange={(e) => set("stima", e.target.value)} />
        </label>
        <label title="Tetto giornaliero di QUESTO motore, dentro quello globale. 0 = nessun tetto dedicato.">
          Tetto €/giorno (0 = nessuno)
          <input type="number" step="1" min="0" value={v.daily_cap} onChange={(e) => set("daily_cap", e.target.value)} />
        </label>
        <label>Ordine<input type="number" value={v.sort} onChange={(e) => set("sort", e.target.value)} /></label>
      </div>
      <div className="mdl-form-row">
        <label>Campo dei riferimenti
          <input value={v.ref_field} onChange={(e) => set("ref_field", e.target.value)} placeholder="image_input · vuoto = non li accetta" />
        </label>
        <label>Quanti al massimo
          <input type="number" min="0" value={v.ref_max} onChange={(e) => set("ref_max", e.target.value)} />
        </label>
        <label>Campo durata
          <input value={v.duration_field} onChange={(e) => set("duration_field", e.target.value)} placeholder="duration · vuoto = nessuna" />
        </label>
        <label className="mdl-check">
          <input type="checkbox" checked={v.duration_as_text} onChange={(e) => set("duration_as_text", e.target.checked)} />
          durata come testo
        </label>
      </div>
      <label>Nota<input value={v.note} onChange={(e) => set("note", e.target.value)} placeholder="Cosa sa fare, quando conviene" /></label>
      <label>Campi fissi (JSON)
        <input value={v.extra} onChange={(e) => set("extra", e.target.value)} placeholder='{"resolution":"1K","output_format":"png"}' />
      </label>
      <button className="sb-all" type="button" onClick={salva}>{nuovo ? "Aggiungi al catalogo" : "Salva"}</button>
    </div>
  );
}
