"use client";

// La libreria creativa di tutta la piattaforma.
//
// Tre tavoli — ads, avatar, Bibbie — e per ogni riga la stessa domanda: dove la
// mando, e la copio o la sposto?
//
// **Copia** e **sposta** non sono due sfumature: la copia lascia l'originale al
// suo posto ed è quella che si usa per condividere; lo spostamento cambia
// padrone, e dopo nell'account di origine quella roba non c'è più. Per questo
// il bottone «Sposta» chiede conferma e la copia no.
//
// I numeri accanto a ogni riga sono lì per decidere: un'ad con le clip fatte si
// porta altrove a costo zero, una senza va rigenerata sul budget di chi la
// riceve.

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import CreativoCard from "@/components/CreativoCard";

type Conto = { brand: string; name: string };
type Avatar = {
  id: number; brand: string; name: string; foto: number; conVoce: boolean;
  usato: number; libreria: number; anteprima: string | null;
};
type Ad = {
  id: number; brand: string; name: string; style: string | null; angolo: string | null;
  stato: string; avanzamento: number;
  scene: number; frame: number; clip: number; copy: number; libreria: number;
  copertina: string | null; formato: string;
};
type Bibbia = { brand: string; sezioni: number; compilate: number; caratteri: number; aggiornata: string | null };

const NOME: Record<string, string> = {};

export default function CreativiConsole({
  conti, avatars, ads, bibbie,
}: {
  conti: Conto[]; avatars: Avatar[]; ads: Ad[]; bibbie: Bibbia[];
}) {
  const router = useRouter();
  for (const c of conti) NOME[c.brand] = c.name;

  const [tab, setTab] = useState<"ads" | "avatar" | "bibbia">("ads");
  const [filtro, setFiltro] = useState("");
  const [cerca, setCerca] = useState("");
  const [materiale, setMateriale] = useState(true);
  const [dove, setDove] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [note, setNote] = useState<string[] | null>(null);

  async function invia(corpo: Record<string, unknown>, chiave: string) {
    setBusy(chiave); setErrore(null); setNote(null);
    try {
      const r = await fetch("/api/admin/studio", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
      });
      const j = await r.json();
      setNote(j.note ?? null);
      if (!j.ok) { setErrore(j.error ?? "Non riuscito"); return; }
      router.refresh();
    } catch (e) { setErrore((e as Error).message); }
    finally { setBusy(null); }
  }

  const q = cerca.trim().toLowerCase();
  const adsViste = useMemo(() => ads
    .filter((p) => (!filtro || p.brand === filtro) && (!q || p.name.toLowerCase().includes(q) || (p.angolo ?? "").toLowerCase().includes(q))), [ads, filtro, q]);
  const avViste = useMemo(() => avatars
    .filter((a) => (!filtro || a.brand === filtro) && (!q || a.name.toLowerCase().includes(q))), [avatars, filtro, q]);

  const destinazioni = (brandOrigine: string) => conti.filter((c) => c.brand !== brandOrigine);

  return (
    <div className="cre crv">
      {errore && <div className="mk-errore">{errore}</div>}
      {note && note.length > 0 && (
        <div className="adm-ok adm-tra-note">{note.map((n, i) => <p key={i}>{n}</p>)}</div>
      )}

      <div className="crv-barra">
        <div className="crv-tab">
          <button className={tab === "ads" ? "on" : ""} onClick={() => setTab("ads")} type="button">
            Ads <em>{ads.length}</em>
          </button>
          <button className={tab === "avatar" ? "on" : ""} onClick={() => setTab("avatar")} type="button">
            Avatar <em>{avatars.length}</em>
          </button>
          <button className={tab === "bibbia" ? "on" : ""} onClick={() => setTab("bibbia")} type="button">
            Bibbie <em>{bibbie.length}</em>
          </button>
        </div>
        <select value={filtro} onChange={(e) => setFiltro(e.target.value)}>
          <option value="">tutti gli account</option>
          {conti.map((c) => <option key={c.brand} value={c.brand}>{c.name}</option>)}
        </select>
        {tab !== "bibbia" && (
          <input className="crv-cerca" value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="cerca per nome…" />
        )}
      </div>

      {tab === "ads" && (
        <div className="panel">
          <div className="panel-head">
            <h3>Ogni ad di ogni account</h3>
            <span className="tk-muted">{adsViste.length} su {ads.length}</span>
          </div>
          <label className="adm-tra-mat">
            <input type="checkbox" checked={materiale} onChange={(e) => setMateriale(e.target.checked)} />
            <span>
              <b>La copia porta anche il materiale già generato</b>
              <em>
                Acceso: frame e clip arrivano con gli stessi file — l&apos;ad è montabile subito e non
                costa niente. Spento: arrivano copione, regia e assetto, e chi la riceve genera sul
                suo budget. Vale solo per la copia: uno spostamento porta via tutto per definizione.
              </em>
            </span>
          </label>
          {/* Griglia e non tabella: qui si riconosce guardando, non leggendo. */}
          <div className="crv-griglia">
            {adsViste.map((p) => (
              <CreativoCard key={p.id}
                titolo={p.name}
                sotto={p.angolo}
                badge={NOME[p.brand] ?? p.brand}
                anteprima={p.copertina}
                formato={p.formato}
                righe={[
                  // Lo stato prima dei numeri: con quindici ad di cinque clienti
                  // «completa» o «da girare · 6» dice in una parola quello che
                  // tre conteggi fanno dedurre.
                  { eti: "stato", val: p.stato, forte: p.stato === "completa", brutto: p.stato === "vuota" },
                  { eti: "scene", val: String(p.scene) },
                  { eti: "clip", val: String(p.clip), forte: p.clip > 0, brutto: p.clip === 0 },
                  { eti: "stile", val: p.style ?? "—" },
                ]}
                avviso={p.clip === 0 ? "Nessuna clip generata: chi la riceve dovrà generarla sul suo budget." : null}
                destinazioni={destinazioni(p.brand)}
                occupato={busy === `p${p.id}`}
                pericolo={`L'ad «${p.name}» esce da «${NOME[p.brand] ?? p.brand}» con le sue ${p.scene} scene e ${p.clip} clip.`}
                onCopia={(a) => invia({ azione: "progetto", progetto_id: p.id, a, modo: "copia", con_materiale: materiale }, `p${p.id}`)}
                onSposta={(a) => invia({ azione: "progetto", progetto_id: p.id, a, modo: "sposta" }, `p${p.id}`)}
              />
            ))}
            {adsViste.length === 0 && <p className="tk-muted" style={{ fontSize: 12 }}>Nessuna ad con questi filtri.</p>}
          </div>
          <p className="sim-note">
            Gli <b>avatar e i luoghi</b> usati dall&apos;ad viaggiano con lei: se la destinazione ha
            già un avatar con lo stesso nome si riusa quello, altrimenti viene copiato con le sue
            foto e la sua voce. Senza questa risoluzione l&apos;ad trasferita punterebbe agli avatar
            dell&apos;account di origine, e la generazione allegherebbe il volto di un altro cliente.
          </p>
        </div>
      )}

      {tab === "avatar" && (
        <div className="panel">
          <div className="panel-head">
            <h3>Ogni avatar di ogni account</h3>
            <span className="tk-muted">{avViste.length} su {avatars.length}</span>
          </div>
          <div className="crv-griglia crv-griglia-av">
            {avViste.map((a) => (
              <CreativoCard key={a.id}
                titolo={a.name}
                sotto={a.usato > 0 ? `in ${a.usato} scene` : "mai usato in un'ad"}
                badge={NOME[a.brand] ?? a.brand}
                anteprima={a.anteprima}
                formato="1:1"
                righe={[
                  { eti: "foto", val: String(a.foto), forte: a.foto > 0, brutto: a.foto === 0 },
                  { eti: "voce", val: a.conVoce ? "sì" : "no" },
                  { eti: "libreria", val: String(a.libreria) },
                ]}
                avviso={a.foto === 0
                  ? "Senza foto di riferimento il volto cambia a ogni clip: copiarlo non porta un volto."
                  : a.usato > 0 ? "Usato da ads di questo account: lo spostamento verrà rifiutato, usa la copia." : null}
                destinazioni={destinazioni(a.brand)}
                occupato={busy === `a${a.id}`}
                pericolo={a.usato > 0
                  ? `Attenzione: è usato in ${a.usato} scene di «${NOME[a.brand] ?? a.brand}». Lo spostamento verrà rifiutato per non lasciarle senza volto.`
                  : `L'avatar «${a.name}» esce da «${NOME[a.brand] ?? a.brand}» con le sue ${a.foto} foto. Nessuna ad lo usa.`}
                onCopia={(dest) => invia({ azione: "avatar", avatar_id: a.id, a: dest, modo: "copia" }, `a${a.id}`)}
                onSposta={(dest) => invia({ azione: "avatar", avatar_id: a.id, a: dest, modo: "sposta" }, `a${a.id}`)}
              />
            ))}
            {avViste.length === 0 && <p className="tk-muted" style={{ fontSize: 12 }}>Nessun avatar con questi filtri.</p>}
          </div>
          <p className="sim-note">
            La colonna <b>usato</b> è quella che conta per lo spostamento: un avatar usato da ads che
            restano indietro le lascerebbe a puntare al volto di un altro cliente, quindi lo
            spostamento viene rifiutato e la copia resta la strada giusta. La copia porta le foto di
            riferimento e la voce — un personaggio è il suo volto <b>e</b> il suo timbro.
          </p>
        </div>
      )}

      {tab === "bibbia" && (
        <div className="panel">
          <div className="panel-head">
            <h3>Le Bibbie</h3>
            <span className="tk-muted">la conoscenza del brand, sezione per sezione</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Account</th>
                  <th style={{ textAlign: "right" }}>Compilate</th>
                  <th style={{ textAlign: "right" }}>Conoscenza</th>
                  <th>Dove</th><th></th>
                </tr>
              </thead>
              <tbody>
                {bibbie.filter((b) => !filtro || b.brand === filtro).map((b) => (
                  <tr key={b.brand}>
                    <td><b>{NOME[b.brand] ?? b.brand}</b> <span className="tk-muted">{b.brand}</span></td>
                    <td style={{ textAlign: "right" }} className={b.compilate > 0 ? "tk-good" : "tk-bad"}>
                      {b.compilate} / {b.sezioni}
                    </td>
                    <td style={{ textAlign: "right" }} className="tk-muted">
                      {b.caratteri > 0 ? `${(b.caratteri / 1000).toFixed(1)}k caratteri` : "vuota"}
                    </td>
                    <td>
                      <select value={dove[`b${b.brand}`] ?? ""} disabled={busy === `b${b.brand}`}
                        onChange={(e) => setDove((d) => ({ ...d, [`b${b.brand}`]: e.target.value }))}>
                        <option value="">dove…</option>
                        {destinazioni(b.brand).map((c) => <option key={c.brand} value={c.brand}>{c.name}</option>)}
                      </select>
                    </td>
                    <td className="cre-az">
                      <button className="skl-ghost" type="button"
                        disabled={busy === `b${b.brand}` || !dove[`b${b.brand}`]}
                        onClick={() => invia({ azione: "bibbia", da: b.brand, a: dove[`b${b.brand}`], modo: "copia" }, `b${b.brand}`)}>
                        {busy === `b${b.brand}` ? "…" : "Copia"}
                      </button>
                      <button className="skl-ghost crv-sposta" type="button"
                        disabled={busy === `b${b.brand}` || !dove[`b${b.brand}`]}
                        title="Le sezioni di origine vengono svuotate: il contenuto resta nello storico"
                        onClick={() => {
                          const dest = dove[`b${b.brand}`];
                          const nome = conti.find((c) => c.brand === dest)?.name ?? dest;
                          if (!confirm(`Spostare la Bibbia su «${nome}»?\n\nLe ${b.compilate} sezioni compilate di «${NOME[b.brand] ?? b.brand}» verranno svuotate. Il contenuto resta nello storico e si recupera.\n\nLa copia invece lascia tutto dov'è.`)) return;
                          invia({ azione: "bibbia", da: b.brand, a: dest, modo: "sposta" }, `b${b.brand}`);
                        }}>
                        Sposta
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="sim-note">
            Viaggiano solo le <b>sezioni compilate</b>: copiare il vuoto sopra il pieno è il modo più
            rapido di cancellare una Bibbia credendo di riempirla. Ogni contenuto sostituito finisce
            in <code>bibbia_versions</code> prima di essere rimpiazzato — sovrascrivere il
            posizionamento di un cliente senza poter tornare indietro non è un&apos;operazione che si
            offre.
          </p>
        </div>
      )}
    </div>
  );
}
