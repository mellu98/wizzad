"use client";

// L'ingresso unico dello Studio: una ricetta, il materiale, la prima scena.
//
// Tre passi e nessuna domanda che non finisca in una clip:
// 1. CHE AD — si sceglie guardando: dodici ricette, ognuna dice cosa serve,
//    quante clip escono e quanto costano;
// 2. IL MATERIALE — solo ciò che la ricetta non può decidere da sola: il
//    volto (con «crealo adesso»), il copione (o «lo scrive lei»), il nome;
// 3. CONFERMA — cosa è stato deciso per te, riga per riga, e il conto. Poi
//    la prova pilota: UNA immagine prima di pagarne venti.
//
// Da lì l'ad è un progetto normale: Direzione, Lavagna, Storyboard. È il
// «guidato al 100% all'inizio, controllo totale a ritroso»: le scelte fatte
// qui non sono nascoste in un default, stanno scritte sul progetto e si
// cambiano.
//
// Non è un secondo modo di costruire un'ad. Chiama le stesse rotte del
// wizard e di «metti solo il copy» (`/api/studio/progetto`, `/flow`,
// `/importa`, `/auto`): un percorso parallelo con regole sue sarebbe un
// secondo posto dove i bug si nascondono.

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import ProvaPilota from "@/components/ProvaPilota";
import AvatarPicker, { type AvatarScelta } from "@/components/AvatarPicker";
import StudioNewProject from "@/components/StudioNewProject";
import {
  FAMIGLIE, ricettePerFamiglia, ricettaById, cosaManca, costoRicetta, passiRicetta,
  nomeProposto, strutturaRicetta, type Ricetta, type StatoBrand,
} from "@/lib/studio/ricette";
import { stileById } from "@/lib/studio/styles";
import { LINGUE, nomeLingua } from "@/lib/lingue";
import { leggiJson } from "@/lib/leggi-json";
import { prendiCopione, lasciaCopione } from "@/lib/passamano";

type Avatar = { id: number; name: string; reference_urls: string[] | null };

const eur = (v: number) => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(v);

const PASSI = [
  { n: 1, eti: "Che ad", guida: "Scegli guardando. Ogni ricetta dice cosa le serve, quante clip escono e quanto costa: il resto lo decide lei, e te lo scrive prima di partire." },
  { n: 2, eti: "Il materiale", guida: "Solo ciò che la ricetta non può decidere da sola. Se manca un volto lo crei qui; se il copy non ce l'hai, lo scrive lei dalla tua Bibbia." },
  { n: 3, eti: "Conferma", guida: "Cosa è stato deciso per te, e il conto. La prima scena si vede prima di pagare le altre: se ha capito un'altra ad, hai speso un frame." },
];

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return leggiJson(r).catch(() => ({ ok: false, error: `HTTP ${r.status}` }));
}

export default function NuovoGuidato({ avatars: avatarsIniziali, stato: statoIniziale, costoImg, costoClip, linguaBrand, angoli, cartelle, recenti, iniziale }: {
  /** la ricetta da aprire subito: arriva da «Cosa vuoi fare» (`?ricetta=`) */
  iniziale?: string | null;
  avatars: Avatar[];
  stato: StatoBrand;
  costoImg: number; costoClip: number;
  linguaBrand?: string;
  angoli: string[];
  cartelle: { id: number; name: string }[];
  recenti: Record<string, number>;
}) {
  const router = useRouter();
  const [passo, setPasso] = useState<1 | 2 | 3>(1);
  const [ricettaId, setRicettaId] = useState<string | null>(null);
  const [avatars, setAvatars] = useState<Avatar[]>(avatarsIniziali);
  const [avatarId, setAvatarId] = useState<number | null>(null);
  const [picker, setPicker] = useState(false);
  const [copy, setCopy] = useState("");
  const [nome, setNome] = useState("");
  const [lingua, setLingua] = useState("");
  const [busy, setBusy] = useState(false);
  const [fase, setFase] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [prova, setProva] = useState<{ id: number; scene: number } | null>(null);

  const ricetta = ricettaById(ricettaId);
  const conFoto = avatars.filter((a) => (a.reference_urls ?? []).length > 0);
  // Lo stato si ricalcola sui volti che esistono ORA: crearne uno qui deve
  // sbloccare la ricetta senza ricaricare la pagina.
  const stato: StatoBrand = { ...statoIniziale, avatarConFoto: conFoto.length };
  const manca = ricetta ? cosaManca(ricetta, stato, copy) : { blocchi: [], avvisi: [] };
  const passi = ricetta ? passiRicetta(ricetta) : [];
  const conto = ricetta ? costoRicetta(ricetta, costoImg, costoClip) : null;
  const avatarScelto = avatars.find((a) => a.id === avatarId) ?? null;
  // Il volto è un blocco solo se la ricetta lo esige e non è stato scelto.
  const serveVolto = ricetta?.serve.avatar === "si" && !avatarScelto;
  const puoAvanzare = !!ricetta && manca.blocchi.length === 0 && !serveVolto && nome.trim() !== "";

  const oggi = useMemo(() => new Date(), []);

  function scegli(r: Ricetta) {
    setRicettaId(r.id); setErr(null);
    setNome((n) => n.trim() && ricetta && n === nomeProposto(ricetta, oggi) ? nomeProposto(r, oggi) : n.trim() ? n : nomeProposto(r, oggi));
    // Un volto solo? È quello. Non c'è niente da scegliere, e non si chiede.
    if (r.serve.avatar !== "no" && conFoto.length === 1 && avatarId === null) setAvatarId(conFoto[0].id);
    if (r.serve.avatar === "no") setAvatarId(null);
  }

  // Arrivando da «Cosa vuoi fare» la scelta è già fatta: si apre la ricetta
  // e, se il copione è stato passato da «Riadatta» o «Trascrivi», lo si
  // trova già incollato. Rifare la domanda a chi ha appena risposto è il
  // gesto che fa sembrare un prodotto un labirinto.
  useEffect(() => {
    const passato = prendiCopione();
    if (passato) setCopy(passato.testo);
    const r = ricettaById(iniziale);
    if (!r) return;
    scegli(r);
    if (r.esecuzione.tipo === "guidato") {
      if (passato) lasciaCopione(passato.testo, passato.da);
      router.push(r.esecuzione.href);
      return;
    }
    if (r.esecuzione.tipo !== "personalizza") setPasso(2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function avanti() {
    if (!ricetta) return;
    if (ricetta.esecuzione.tipo === "guidato") { router.push(ricetta.esecuzione.href); return; }
    if (ricetta.esecuzione.tipo === "personalizza") return; // il wizard è già aperto sotto
    setErr(null);
    setPasso(passo === 1 ? 2 : 3);
  }

  async function crea() {
    if (!ricetta || busy || !puoAvanzare) return;
    const e = ricetta.esecuzione;
    setBusy(true); setErr(null);
    try {
      if (e.tipo === "progetto") {
        setFase("Creo l'ad…");
        const p = await post("/api/studio/progetto", {
          nome: nome.trim(), stile: e.stile, formato: e.formato,
          avatar_id: avatarScelto?.id, scheletro: e.flow === null,
          ...(lingua ? { lingua } : {}),
        });
        if (!p.ok) throw new Error(p.error ?? "L'ad non è stata creata.");
        const pid = Number(p.id);
        let scene = 7;
        if (e.flow) {
          setFase("Applico la struttura…");
          const f = await post("/api/studio/flow", { azione: "applica", progetto_id: pid, flow: e.flow });
          if (!f.ok) throw new Error(`Ad creata (#${pid}) ma senza struttura: ${f.error}. Aprila e scegli il flow dalla Lavagna.`);
          scene = Number(f.totale) || Number(f.n) || scene;
        }
        if (copy.trim()) {
          setFase("Leggo il tuo copy: scene, durate e regie…");
          const imp = await post("/api/studio/importa", { progetto_id: pid, testo: copy, sostituisci: true });
          if (!imp.ok) throw new Error(`Ad creata (#${pid}) ma il copy non è stato letto: ${imp.error}. Aprila e incollalo nella Lavagna.`);
          scene = Number(imp.scene) || scene;
        } else {
          setFase("L'AI scrive il copy dalla tua Bibbia… (mezzo minuto)");
          const c = await post("/api/studio/flow", { azione: "scrivi", progetto_id: pid });
          if (!c.ok) throw new Error(`Ad creata (#${pid}) ma il copy non è partito: ${c.error}. Aprila e scrivilo dalla Lavagna.`);
        }
        // Senza motore la prova non può partire: si va sull'ad, che è pronta
        // da leggere e correggere, e la generazione aspetta il collegamento.
        if (!stato.kie) { router.push(`/studio/${pid}`); return; }
        setProva({ id: pid, scene });
        return;
      }
      if (e.tipo === "auto") {
        setFase("Leggo il copione e scrivo le regie…");
        const j = await post("/api/studio/auto", {
          azione: "crea", copy,
          scelte: {
            framework: e.framework, avatar_id: avatarScelto?.id ?? null, stile: e.stile, formato: e.formato,
            luogo: null, nome: nome.trim(), stile_broll: e.stile_broll ?? null, perche: {},
          },
          ...(lingua ? { lingua } : {}),
        });
        if (!j.ok) {
          throw new Error(j.progetto_id
            ? `Ad creata (#${j.progetto_id}) ma le scene non sono partite: ${j.error}. Aprila da «Le tue ads».`
            : (j.error ?? "L'ad non è stata creata."));
        }
        const pid = Number(j.progetto_id);
        if (!stato.kie) { router.push(`/studio/${pid}`); return; }
        setProva({ id: pid, scene: (Number(j.scene) || 0) + (Number(j.inserti) || 0) || ricetta.clip });
        return;
      }
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
    } finally { setBusy(false); setFase(null); }
  }

  if (prova && ricetta) {
    return (
      <div className="pgd">
        <h1 className="pgd-titolo">{ricetta.icona} {nome.trim()}</h1>
        <ProvaPilota progettoId={prova.id} titolo={nome.trim()} scene={prova.scene} costoClip={costoClip} costoImg={costoImg} />
        <p className="pgd-nota" style={{ marginTop: 14 }}>
          Da qui in poi è un&apos;ad normale: tutto ciò che è stato deciso per te sta scritto nella <b>Direzione</b> del progetto, e si cambia.
        </p>
      </div>
    );
  }

  return (
    <div className="pgd nv">
      <div className="pgd-head">
        <h1>＋ Nuova ad</h1>
        <p>Scegli che ad vuoi, metti solo ciò che serve, guarda la prima scena. Il resto lo decide la ricetta — e te lo scrive.</p>
      </div>

      <div className="pgd-passi" role="tablist" aria-label="Passi">
        {PASSI.map((p) => (
          <button key={p.n} type="button" role="tab" aria-selected={passo === p.n}
            className={`pgd-passo ${passo === p.n ? "on" : ""} ${passo > p.n ? "fatto" : ""}`}
            disabled={p.n > 1 && (!ricetta || ricetta.esecuzione.tipo === "guidato" || ricetta.esecuzione.tipo === "personalizza")}
            onClick={() => setPasso(p.n as 1 | 2 | 3)}>
            <span className="pgd-n">{passo > p.n ? "✓" : p.n}</span> {p.eti}
          </button>
        ))}
      </div>
      <p className="pgd-guida">{PASSI[passo - 1].guida}</p>

      {err && <p className="pgd-err">{err}</p>}

      {/* ── Passo 1: che ad ─────────────────────────────────────────────── */}
      {passo === 1 && (
        <div className="pgd-corpo">
          {FAMIGLIE.map((f) => (
            <section key={f.id} className="nv-fam">
              <div className="nv-fam-h"><b>{f.nome}</b><span>{f.sub}</span></div>
              <div className="nv-griglia">
                {ricettePerFamiglia(f.id).map((r) => {
                  const c = costoRicetta(r, costoImg, costoClip);
                  const on = ricettaId === r.id;
                  const usato = r.esecuzione.tipo === "progetto" ? recenti[r.esecuzione.stile] ?? 0 : 0;
                  return (
                    <button key={r.id} type="button" className={`nv-card ${on ? "on" : ""}`} onClick={() => scegli(r)}>
                      {r.anteprima
                        /* eslint-disable-next-line @next/next/no-img-element */
                        ? <img className="nv-card-img" src={`/sito/marquee/${r.anteprima}.webp`} alt="" loading="lazy" />
                        : <span className="nv-card-ph" aria-hidden><i>{r.icona}</i></span>}
                      <span className="nv-card-t">
                        <b>{r.nome}</b>
                        <em>{r.tagline}</em>
                      </span>
                      <span className="nv-chips">
                        <i>{r.serve.avatar === "no" ? "nessun volto" : r.serve.avatar === "due" ? "due volti" : r.serve.avatar === "facoltativo" ? "volto facoltativo" : "un volto"}</i>
                        <i>{r.serve.copy === "obbligatorio" ? "il tuo copy" : r.serve.copy === "facoltativo" ? "copy tuo o scritto da lei" : "senza copy"}</i>
                        {r.esecuzione.tipo !== "personalizza" && <i>≈ {c.clip} clip · {eur(c.totale)}</i>}
                        {usato >= 3 && <i className="nv-chip-ruota" title="Usato spesso negli ultimi progetti: ruotare tiene il vantaggio nel feed">×{usato} di recente</i>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}

          {ricetta && (
            <div className="nv-scelta">
              <p><b>{ricetta.icona} {ricetta.nome}</b> — {ricetta.quando}</p>
              {ricetta.esecuzione.tipo === "personalizza" ? (
                <StudioNewProject
                  apriSubito
                  avatars={avatars.map((a) => ({ id: a.id, name: a.name, conFoto: (a.reference_urls ?? []).length > 0 }))}
                  angoli={angoli} cartelle={cartelle} recenti={recenti} linguaBrand={linguaBrand}
                />
              ) : (
                <div className="pgd-azioni">
                  <button className="sb-all" type="button" onClick={avanti}>
                    {ricetta.esecuzione.tipo === "guidato" ? "Parti guidato →" : "Avanti →"}
                  </button>
                  {ricetta.esecuzione.tipo === "guidato" && (
                    <span className="tk-muted">Questa ricetta blocca il materiale nella sua pagina: volti, set, camere, poi il copione.</span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Passo 2: il materiale ───────────────────────────────────────── */}
      {passo === 2 && ricetta && (
        <div className="pgd-corpo">
          <div className="pgd-due">
            {passi.includes("avatar") && (
              <div className="pgd-card">
                <b>{ricetta.serve.avatar === "si" ? "Chi è in campo" : "Chi è in campo (facoltativo)"}</b>
                <em>Il volto lo tengono le sue foto di riferimento, allegate a ogni generazione. Senza, cambierebbe faccia a ogni clip.</em>
                <div className="nv-volti">
                  {ricetta.serve.avatar === "facoltativo" && (
                    <button type="button" className={`nv-volto ${avatarId === null ? "on" : ""}`} onClick={() => setAvatarId(null)}>
                      <span className="nv-volto-ph">∅</span><b>Nessuno</b>
                    </button>
                  )}
                  {conFoto.map((a) => (
                    <button key={a.id} type="button" className={`nv-volto ${avatarId === a.id ? "on" : ""}`} onClick={() => setAvatarId(a.id)}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={a.reference_urls![0]} alt="" /><b>{a.name}</b>
                    </button>
                  ))}
                  <button type="button" className="nv-volto nv-volto-add" onClick={() => setPicker(true)}>
                    <span className="nv-volto-ph">＋</span><b>Crealo adesso</b>
                  </button>
                </div>
                {avatars.length > conFoto.length && (
                  <p className="pgd-nota">
                    {avatars.length - conFoto.length} avatar senza foto non compaiono: senza una foto di riferimento non tengono il volto. Si completano in <Link href="/studio/avatar">Avatar</Link>.
                  </p>
                )}
              </div>
            )}

            {passi.includes("copy") && (
              <div className="pgd-card">
                <b>{ricetta.serve.copy === "obbligatorio" ? "Il copione" : "Il copione (se ce l'hai)"}</b>
                <em>
                  {ricetta.serve.copy === "obbligatorio"
                    ? "Incollalo com'è: timestamp, indicazioni fra parentesi, «B-ROLL: …». Il parlato resta parola per parola tuo."
                    : "Vuoto = lo scrive l'AI dalla tua Bibbia, con le parole dei tuoi clienti. Incollato = lo legge e lo spezza in scene con le tue indicazioni."}
                </em>
                <textarea rows={9} value={copy} onChange={(e) => setCopy(e.target.value)}
                  placeholder={ricetta.serve.copy === "obbligatorio"
                    ? "Il primo giorno che ho usato il bite… (mostra il bite in mano)\nDopo una settimana…"
                    : "Lascia vuoto e lo scrive lei. Oppure incolla il tuo."} />
              </div>
            )}

            <div className="pgd-card">
              <b>Come si chiama, in che lingua parla</b>
              <em>Il nome serve a ritrovarla fra le altre. La lingua comanda voce, prompt e budget di parole: vuota, è quella del brand.</em>
              <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome dell'ad" />
              <select value={lingua} onChange={(e) => setLingua(e.target.value)}>
                <option value="">🗣 {linguaBrand ? `— del brand: ${nomeLingua(linguaBrand)}` : "Lingua del brand"}</option>
                {LINGUE.map((l) => <option key={l.id} value={l.id}>🗣 {l.bandiera} {l.nome}</option>)}
              </select>
            </div>

            {manca.blocchi.filter((m) => !(m.id === "avatar" && avatarScelto)).map((m) => (
              <p className="pgd-warn" key={m.id}>
                {m.testo}{" "}
                {m.href && !m.inPagina && <Link href={m.href}>Vai →</Link>}
              </p>
            ))}
            {serveVolto && manca.blocchi.every((m) => m.id !== "avatar") && (
              <p className="pgd-warn">Scegli chi è in campo: questa ricetta vive sul volto.</p>
            )}
          </div>

          <div className="pgd-azioni">
            <button className="tk-btn" type="button" onClick={() => setPasso(1)}>← Indietro</button>
            <button className="sb-all" type="button" disabled={!puoAvanzare} onClick={avanti}
              title={!puoAvanzare ? "Manca qualcosa: guarda gli avvisi qui sopra" : undefined}>
              Avanti →
            </button>
          </div>
        </div>
      )}

      {/* ── Passo 3: conferma ───────────────────────────────────────────── */}
      {passo === 3 && ricetta && conto && (
        <div className="pgd-corpo">
          <div className="pgd-due">
            <div className="pgd-card">
              <b>Deciso per te</b>
              <em>Ogni riga sta scritta sul progetto e si cambia dopo, dalla Direzione. Niente è nascosto in un default.</em>
              <ul className="nv-lista">
                {ricetta.decide.map((d, i) => <li key={i}>{d}</li>)}
                {ricetta.esecuzione.tipo === "progetto" && <li>Struttura: {strutturaRicetta(ricetta)}</li>}
                {(ricetta.esecuzione.tipo === "progetto" || ricetta.esecuzione.tipo === "auto") && (
                  <li>Stile: {stileById(ricetta.esecuzione.stile).icon} {stileById(ricetta.esecuzione.stile).nome}</li>
                )}
              </ul>
            </div>
            <div className="pgd-card">
              <b>Deciso da te</b>
              <em>Il materiale che la ricetta non poteva inventare.</em>
              <ul className="nv-lista">
                {ricetta.serve.avatar !== "no" && (
                  <li>In campo: {avatarScelto ? <b>{avatarScelto.name}</b> : "nessuno"}</li>
                )}
                <li>Copione: {copy.trim() ? <b>il tuo</b> : "lo scrive l'AI dalla Bibbia"}{copy.trim() ? ` (${copy.trim().split(/\s+/).length} parole)` : ""}</li>
                <li>Nome: <b>{nome.trim()}</b></li>
                <li>Lingua: {lingua ? nomeLingua(lingua) : `del brand${linguaBrand ? ` (${nomeLingua(linguaBrand)})` : ""}`}</li>
              </ul>
            </div>
          </div>

          <p className="pgd-conto">
            La prova costa <b>{eur(conto.prova)}</b> (una immagine). L&apos;ad intera, ≈ <b>{conto.clip}</b> clip, costerebbe <b>{eur(conto.totale)}</b>:
            per questo si guarda la prima scena prima di generare il resto.
          </p>

          {manca.avvisi.map((m) => (
            <p className="pgd-warn" key={m.id}>{m.testo} {m.href && <Link href={m.href}>Vai →</Link>}</p>
          ))}

          <div className="pgd-azioni">
            <button className="tk-btn" type="button" disabled={busy} onClick={() => setPasso(2)}>← Indietro</button>
            <button className="sb-all" type="button" disabled={busy || !puoAvanzare} onClick={() => void crea()}>
              {busy ? (fase ?? "…") : stato.kie ? "✦ Crea l'ad e mostrami la prima scena" : "✦ Crea l'ad (la prova parte quando colleghi il motore)"}
            </button>
          </div>
        </div>
      )}

      {picker && (
        <AvatarPicker
          avatars={avatars}
          scelto={avatarId}
          titolo="Chi è in campo"
          nota="il volto lo mettono le sue foto di riferimento"
          onScegli={(id) => setAvatarId(id)}
          onChiudi={() => setPicker(false)}
          onCreato={(a: AvatarScelta) => setAvatars((prev) => [{ id: a.id, name: a.name, reference_urls: a.reference_urls ?? [] }, ...prev.filter((x) => x.id !== a.id)])}
        />
      )}
    </div>
  );
}
