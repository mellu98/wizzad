"use client";

// «Metti solo il copy».
//
// Tre schermate e nessuna domanda: incolli, guardi cosa ha capito, vedi la
// prima immagine. Il valore non è che decide da solo — è che DICHIARA cosa ha
// deciso e perché, campo per campo, prima di spendere un centesimo. Una scelta
// automatica che non si vede è una scelta che non puoi correggere, ed è quello
// che rende inutile un «fai tutto tu».
//
// La prova pilota chiude il giro: una immagine sola per capire se l'ad che ha
// in testa il sistema è quella che hai in testa tu.

import { useState } from "react";
import ProvaPilota from "@/components/ProvaPilota";
import { STILI_AD } from "@/lib/studio/styles";
import { LINGUE } from "@/lib/lingue";

type Avatar = { id: number; name: string; reference_urls: string[] | null };
type Scelte = {
  framework: "voiceover_broll" | "voiceover_racconto" | "autority";
  avatar_id: number | null; stile: string; formato: "9:16" | "1:1" | "16:9";
  luogo: string | null; nome: string;
  perche: { framework?: string; avatar?: string; stile?: string; formato?: string };
};

const eur = (v: number) => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(v);

const NOME_FW: Record<Scelte["framework"], string> = {
  voiceover_broll: "Voce fuori campo — nessuno in campo",
  voiceover_racconto: "Voce fuori campo — con il protagonista",
  autority: "Autority — un volto che spiega",
};

export default function AutoGuidato({ avatars, costoImg, costoClip }: {
  avatars: Avatar[]; costoImg: number; costoClip: number;
}) {
  const [copy, setCopy] = useState("");
  const [lingua, setLingua] = useState("");
  const [scelte, setScelte] = useState<Scelte | null>(null);
  const [avvisi, setAvvisi] = useState<string[]>([]);
  const [scene, setScene] = useState<number | null>(null);
  const [prova, setProva] = useState<number | null>(null);
  const [fatte, setFatte] = useState(0);
  const [busy, setBusy] = useState(false);
  const [fase, setFase] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const conFoto = avatars.filter((a) => (a.reference_urls ?? []).length > 0);

  async function leggi() {
    setBusy(true); setErr(null); setFase("Leggo il copy…");
    try {
      const j = await fetch("/api/studio/auto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "leggi", copy, lingua: lingua || undefined }),
      }).then((r) => r.json());
      if (!j.ok) throw new Error(j.error ?? "non letto");
      setScelte(j.scelte); setScene(j.scene ?? null);
      setAvvisi([...(j.avvisi ?? []), ...(j.avvisiPiano ?? [])]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); setFase(null); }
  }

  async function crea() {
    if (!scelte) return;
    setBusy(true); setErr(null); setFase("Scrivo le scene e le regie…");
    try {
      const j = await fetch("/api/studio/auto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "crea", copy, scelte, lingua: lingua || undefined }),
      }).then((r) => r.json());
      if (!j.ok) {
        // Il progetto può esistere anche quando le scene non sono partite: si
        // dice, e si lascia la porta aperta invece di navigare via.
        setErr(j.progetto_id
          ? `Ad creata, ma le scene non sono partite: ${j.error}. Aprila e scrivile a mano: /studio/${j.progetto_id}`
          : (j.error ?? "non creata"));
        return;
      }
      setFatte((j.scene ?? 0) + (j.inserti ?? 0));
      setProva(j.progetto_id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); setFase(null); }
  }

  if (prova !== null) {
    return (
      <div className="pgd">
        <h1 className="pgd-titolo">✦ {scelte?.nome ?? "La tua ad"}</h1>
        <ProvaPilota progettoId={prova} titolo={scelte?.nome ?? "Ad"}
          scene={fatte} costoClip={costoClip} costoImg={costoImg} />
      </div>
    );
  }

  return (
    <div className="pgd">
      <h1 className="pgd-titolo">✦ Metti solo il copy</h1>
      <p className="pgd-intro">
        Incolli il testo dell&apos;ad e basta: il sistema sceglie il formato, chi la gira, lo
        stile e le inquadrature — e ti dice <b>perché</b> prima di spendere un centesimo. Poi
        ti fa vedere la prima immagine, per capire se ha capito.
      </p>

      {err && <p className="pgd-warn">{err}</p>}

      <div className="pgd-corpo">
        <div className="pgd-gen">
          <textarea rows={10} value={copy}
            onChange={(e) => { setCopy(e.target.value); if (scelte) { setScelte(null); setScene(null); } }}
            placeholder="Incolla il copy dell'ad, così com'è. Non lo riscrivo: le parole sono tue — decido solo come girarlo." />
          <div className="pgd-azioni">
            <select value={lingua} onChange={(e) => { setLingua(e.target.value); setScelte(null); }}>
              <option value="">Lingua del brand</option>
              {LINGUE.map((l) => <option key={l.id} value={l.id}>{l.bandiera} {l.nome}</option>)}
            </select>
            <button className="sb-all" type="button" disabled={busy || !copy.trim()} onClick={leggi}>
              {busy ? (fase ?? "…") : scelte ? "↻ Rileggi" : "✦ Leggi e decidi"}
            </button>
            <span className="tk-muted">Leggere costa millesimi e non scrive niente.</span>
          </div>

          {conFoto.length === 0 && (
            <p className="pgd-nota">
              Non hai avatar con foto di riferimento: potrò proporre solo il formato che non
              mostra nessuno. Per gli altri, crea prima un volto dalla libreria Avatar.
            </p>
          )}

          {scelte && (
            <>
              {/* Cosa ha deciso, e perché. Ogni riga è correggibile: è la
                  differenza fra un automatismo e una scatola chiusa. */}
              <div className="auto-scelte">
                <label>
                  <span>Formato dell&apos;ad</span>
                  <select value={scelte.framework}
                    onChange={(e) => setScelte({ ...scelte, framework: e.target.value as Scelte["framework"] })}>
                    {(Object.keys(NOME_FW) as Scelte["framework"][]).map((f) => (
                      <option key={f} value={f}>{NOME_FW[f]}</option>
                    ))}
                  </select>
                  {scelte.perche.framework && <em>{scelte.perche.framework}</em>}
                </label>

                <label>
                  <span>Chi la gira</span>
                  <select value={scelte.avatar_id ?? ""}
                    onChange={(e) => setScelte({ ...scelte, avatar_id: Number(e.target.value) || null })}>
                    <option value="">nessuno in campo</option>
                    {conFoto.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                  {scelte.perche.avatar && <em>{scelte.perche.avatar}</em>}
                </label>

                <label>
                  <span>Stile</span>
                  <select value={scelte.stile} onChange={(e) => setScelte({ ...scelte, stile: e.target.value })}>
                    {STILI_AD.map((x) => <option key={x.id} value={x.id}>{x.icon} {x.nome}</option>)}
                  </select>
                  {scelte.perche.stile && <em>{scelte.perche.stile}</em>}
                </label>

                <label>
                  <span>Inquadratura</span>
                  <select value={scelte.formato}
                    onChange={(e) => setScelte({ ...scelte, formato: e.target.value as Scelte["formato"] })}>
                    <option value="9:16">9:16 verticale</option>
                    <option value="1:1">1:1 quadrato</option>
                    <option value="16:9">16:9 orizzontale</option>
                  </select>
                  {scelte.perche.formato && <em>{scelte.perche.formato}</em>}
                </label>

                <label className="auto-largo">
                  <span>Nome dell&apos;ad</span>
                  <input value={scelte.nome} onChange={(e) => setScelte({ ...scelte, nome: e.target.value })} />
                </label>
              </div>

              {avvisi.map((a, i) => <p className="pgd-warn" key={i}>{a}</p>)}

              {scene !== null && (
                <p className="pgd-conto">
                  <b>{scene}</b> clip · <b>{eur(scene * (costoImg + costoClip))}</b> a generarla tutta.
                  {" "}La prova costa {eur(costoImg)}.
                </p>
              )}

              <div className="pgd-azioni">
                <button className="sb-all" type="button" disabled={busy} onClick={crea}>
                  {busy ? (fase ?? "…") : "✦ Fai l'ad e mostrami la prima scena"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <p className="pgd-nota">
        La conversazione podcast non è fra le scelte, e non è una dimenticanza: richiede un set
        generato vuoto e due inquadrature bloccate <b>prima</b> del copione — tre immagini e un
        ordine che dal testo non si indovina. Per quella c&apos;è il percorso guidato.
      </p>
    </div>
  );
}
