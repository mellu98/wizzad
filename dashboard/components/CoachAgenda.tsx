"use client";

// L'agenda: la settimana di chi lavora, in cima a tutto.
//
// Call e task sono la stessa cosa su una linea del tempo — roba con una data
// che tocca a te — e tenerle in due elenchi costringe a fare l'unione a mente
// ogni mattina. È esattamente il lavoro che un software dovrebbe togliere.
//
// Le regole della schermata, in ordine di quanto costa sbagliarle:
//
// 1. quello che è **in ritardo** sta fuori dai giorni, in cima: non appartiene
//    a un giorno, appartiene a adesso. E ci sta una volta sola — comparire sia
//    lunedì sia in cima significa contarlo due volte e chiuderlo una;
// 2. **un clic apre tutto quello che serve** e si sposta **trascinando**.
//    Cambiare una scadenza è il gesto più frequente di tutti: se costa una
//    pagina non si fa, e la data resta sbagliata — cioè l'agenda comincia a
//    mentire. Il pannello sta al centro e non dentro la casella del giorno:
//    una casella di calendario è larga centoventi pixel, e un modulo lì
//    dentro esce dal bordo;
// 3. il gesto si vede **subito**. Una spunta che aspetta il server sembra non
//    aver funzionato, e la si preme due volte. Lo stato locale anticipa la
//    risposta; il server resta l'unica verità e la riscrive al giro dopo;
// 4. una **call fatta e non caricata** è lavoro aperto quanto una task. Finché
//    manca la trascrizione la verifica non parte e il recap non esiste.
//
// Nota di forma: `Riga` e `Nuova` stanno FUORI dal componente. Definite
// dentro, React le vedrebbe come un tipo diverso a ogni render e smonterebbe
// i campi mentre ci si scrive dentro.

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export type Voce = {
  tipo: "task" | "call";
  id: number;
  titolo: string;
  giorno: string;
  ora: string | null;
  studente_id: number | null;
  studente: string | null;
  fonte?: "promessa" | "capo" | "sistema";
  dettaglio?: string | null;
  tappa?: string | null;
  stato?: string;
  fathom?: string | null;
};

type Studente = { id: number; nome: string };

type Props = {
  /** tutta la griglia del mese: la settimana è una sua fetta */
  giorni: { giorno: string; voci: Voce[] }[];
  inRitardo: Voce[];
  daCaricare: Voce[];
  senzaData: Voce[];
  /** chiuse oggi: una spunta senza ritorno è una spunta che si teme */
  fatteOggi: Voce[];
  /** il lunedì della settimana ancorata */
  da: string;
  mese: number;
  anno: number;
  studenti: Studente[];
};

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
              "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const GIORNI = ["lun", "mar", "mer", "gio", "ven", "sab", "dom"];

const FONTE: Record<string, { segno: string; titolo: string }> = {
  promessa: { segno: "✋", titolo: "L'hai promessa tu in call" },
  capo: { segno: "◆", titolo: "Te l'ha messa chi guida il team" },
  sistema: { segno: "⚑", titolo: "Aperta dalla verifica: mancava dalla chiusura" },
};

const oggiISO = () => new Date().toISOString().slice(0, 10);
/** Il giorno dopo la fine della settimana che comincia in `lun`. */
const fine7 = (lun: string) => {
  const d = new Date(lun + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 7);
  return d.toISOString().slice(0, 10);
};
const fra = (giorni: number) => {
  const d = new Date(); d.setDate(d.getDate() + giorni);
  return d.toISOString().slice(0, 10);
};
const nomeGiorno = (v: string) =>
  new Date(v + "T12:00:00Z").toLocaleDateString("it-IT", { weekday: "short", timeZone: "UTC" });
const breve = (v: string) =>
  new Date(v + "T12:00:00Z").toLocaleDateString("it-IT", { day: "numeric", month: "short", timeZone: "UTC" });

/** Quello che il browser sa e il server non sa ancora. */
type Ombra = { scadenza?: string | null; chiusa?: boolean };

type Azioni = {
  busy: string | null;
  post: (payload: Record<string, unknown>, chiave: string) => Promise<boolean>;
  chiudiTask: (id: number) => void;
  spostaTask: (id: number, giorno: string | null) => void;
  /** apre il pannello di una voce: è dove sta tutto quello che serve */
  apri: (v: Voce) => void;
  trascina: (id: number | null) => void;
  studenti: Studente[];
};

function Riga({ v, azioni, inRitardo }: { v: Voce; azioni: Azioni; inRitardo?: boolean }) {
  const { busy, post, chiudiTask, apri, trascina } = azioni;

  if (v.tipo === "call") {
    return (
      <li className={`ag-v call ${inRitardo ? "male" : ""}`}>
        <span className="ag-ora">{v.ora ?? "—"}</span>
        <div className="ag-testo">
          <button className="ag-titolo tasto" type="button" onClick={() => apri(v)}>{v.titolo}</button>
          {inRitardo
            ? <span className="ag-sotto">{breve(v.giorno)} · manca la trascrizione</span>
            : v.tappa && <span className="ag-sotto">{v.tappa}</span>}
        </div>
      </li>
    );
  }

  const chiave = `t${v.id}`;
  return (
    <li className={`ag-v task ${inRitardo ? "male" : ""}`}
        draggable
        onDragStart={(e) => { trascina(v.id); e.dataTransfer.effectAllowed = "move"; }}
        onDragEnd={() => trascina(null)}>
      <button className="ct-spunta" type="button" disabled={busy === chiave} title="Segna fatta"
              onClick={() => { chiudiTask(v.id); post({ azione: "task_chiudi", task_id: v.id }, chiave); }} />
      <div className="ag-testo">
        <button className="ag-titolo tasto" type="button" title="Apri" onClick={() => apri(v)}>
          <span className="ct-fonte" title={FONTE[v.fonte ?? "capo"]?.titolo}>{FONTE[v.fonte ?? "capo"]?.segno}</span>
          {v.titolo}
        </button>
        <span className="ag-sotto">
          {inRitardo && v.giorno && <b className="del-male">{breve(v.giorno)}</b>}
          {v.studente && v.studente_id && <span>{v.studente}</span>}
          {v.dettaglio && <span className="tk-muted">{v.dettaglio}</span>}
        </span>
      </div>
    </li>
  );
}

/**
 * Il pannello di una voce: tutto quello che serve per decidere, in un posto.
 *
 * Era un modulo dentro la casella del giorno, e una casella di calendario è
 * larga centoventi pixel: il campo della data usciva dal bordo e i tasti
 * finivano sotto la colonna dopo. Un pannello al centro non ha quel problema
 * e ci sta anche quello che prima non ci stava — di una call: chi è, che
 * tappa, se la trascrizione c'è, e da dove si apre la sua scheda.
 */
function Dettaglio({ v, azioni, chiudi }: { v: Voce; azioni: Azioni; chiudi: () => void }) {
  const { busy, post, chiudiTask, studenti } = azioni;
  const chiave = v.tipo === "task" ? `t${v.id}` : `c${v.id}`;

  return (
    <div className="ag-modale" role="dialog" aria-modal="true"
         onClick={(e) => { if (e.target === e.currentTarget) chiudi(); }}>
      <div className="ag-scheda" onKeyDown={(e) => { if (e.key === "Escape") chiudi(); }}>
        <div className="ag-scheda-testa">
          <span className={`ag-tipo ${v.tipo}`}>
            {v.tipo === "call" ? "call" : FONTE[v.fonte ?? "capo"]?.titolo ?? "cosa da fare"}
          </span>
          <button className="kb-link" type="button" onClick={chiudi}>chiudi ✕</button>
        </div>

        {v.tipo === "call" ? (
          <>
            <h3>{v.titolo}</h3>
            <dl className="ag-dati">
              <div><dt>quando</dt><dd>{breve(v.giorno)}{v.ora ? ` · ${v.ora}` : ""}</dd></div>
              {v.tappa && <div><dt>tappa</dt><dd>{v.tappa}</dd></div>}
              {v.studente && <div><dt>cliente</dt><dd>{v.studente}</dd></div>}
              <div><dt>stato</dt><dd>{v.stato ?? "—"}</dd></div>
              <div>
                <dt>trascrizione</dt>
                <dd className={v.fathom ? "" : "del-male"}>
                  {v.fathom ? "caricata" : "manca — la verifica non parte senza"}
                </dd>
              </div>
            </dl>
            {/* Da qui si arriva dove si lavora: la scheda del cliente ha la
                procedura della tappa, i materiali e il caricamento Fathom. */}
            {v.studente_id && (
              <div className="ag-scheda-azioni">
                <Link className="tk-btn" href={`/coach/${v.studente_id}`}>apri la scheda del cliente →</Link>
              </div>
            )}
          </>
        ) : (
          <form onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
            chiudi();
            await post({
              azione: "task_salva", task_id: v.id,
              titolo: f.titolo, dettaglio: f.dettaglio || null,
              scadenza: f.scadenza || null,
              studente_id: f.studente_id ? Number(f.studente_id) : null,
            }, chiave);
          }}>
            <label className="ag-campo">
              <span>cosa</span>
              <input name="titolo" defaultValue={v.titolo} required autoFocus />
            </label>
            <label className="ag-campo">
              <span>dettaglio</span>
              <input name="dettaglio" defaultValue={v.dettaglio ?? ""} placeholder="facoltativo" />
            </label>
            <label className="ag-campo">
              <span>entro</span>
              <div className="ag-mod-riga">
                <input name="scadenza" type="date" defaultValue={v.giorno || ""} id={`sc${v.id}`} />
                {([["oggi", 0], ["domani", 1], ["+7", 7]] as [string, number][]).map(([et, n]) => (
                  <button key={et} type="button" className="ag-chip-t" onClick={() => {
                    const el = document.getElementById(`sc${v.id}`) as HTMLInputElement | null;
                    if (el) el.value = fra(n);
                  }}>{et}</button>
                ))}
                <button type="button" className="ag-chip-t" onClick={() => {
                  const el = document.getElementById(`sc${v.id}`) as HTMLInputElement | null;
                  if (el) el.value = "";
                }}>senza data</button>
              </div>
            </label>
            <label className="ag-campo">
              <span>cliente</span>
              <select name="studente_id" defaultValue={v.studente_id ?? ""}>
                <option value="">nessuno</option>
                {studenti.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
              </select>
            </label>

            <div className="ag-scheda-azioni">
              <button className="tk-btn" type="submit" disabled={busy === chiave}>salva</button>
              <button className="kb-link" type="button" onClick={() => {
                chiudi(); chiudiTask(v.id); post({ azione: "task_chiudi", task_id: v.id }, chiave);
              }}>segna fatta</button>
              <button className="kb-link ag-butta" type="button" onClick={() => {
                chiudi(); chiudiTask(v.id); post({ azione: "task_annulla", task_id: v.id }, chiave);
              }}>elimina</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function Nuova({ giorno, azioni, chiudi }: {
  giorno: string | null; azioni: Azioni; chiudi: () => void;
}) {
  const chiave = `n${giorno ?? "x"}`;
  return (
    <form className="ag-nuova"
      onKeyDown={(e) => { if (e.key === "Escape") chiudi(); }}
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
        if (!f.titolo.trim()) return;
        if (await azioni.post({ azione: "task_crea", titolo: f.titolo, scadenza: giorno }, chiave)) chiudi();
      }}>
      <input name="titolo" placeholder="cosa devi fare" required autoFocus disabled={azioni.busy === chiave} />
      <button className="kb-link" type="button" onClick={chiudi} title="Annulla">×</button>
    </form>
  );
}

export default function CoachAgenda({ giorni, inRitardo, daCaricare, senzaData, fatteOggi, da, mese, anno, studenti }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [aperta, setAperta] = useState<Voce | null>(null);
  /** il giorno su cui si sta aggiungendo; "" è la lista senza data */
  const [aggiungi, setAggiungi] = useState<string | null>(null);
  const [ombre, setOmbre] = useState<Record<number, Ombra>>({});
  const [preso, setPreso] = useState<number | null>(null);
  const [sopra, setSopra] = useState<string | null>(null);
  const [vista, setVista] = useState<"mese" | "settimana" | "elenco">("mese");

  // La vista scelta resta scelta: cambiarla a ogni caricamento è il modo di
  // farla cambiare a nessuno. Sta nel browser di chi guarda e basta.
  useEffect(() => {
    try {
      const v = window.localStorage.getItem("coach-vista");
      if (v === "elenco" || v === "settimana" || v === "mese") setVista(v);
    } catch { /* private, storage spento: la vista resta quella di default */ }
  }, []);
  const cambiaVista = (v: "mese" | "settimana" | "elenco") => {
    setVista(v);
    try { window.localStorage.setItem("coach-vista", v); } catch { /* niente */ }
  };

  const oggi = oggiISO();

  async function post(payload: Record<string, unknown>, chiave: string) {
    setBusy(chiave); setErrore(null);
    try {
      const r = await fetch("/api/coach", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!j.ok) {
        // Il server ha detto no: l'ombra va tolta, o la schermata resterebbe
        // a raccontare una cosa che non è successa.
        setErrore(j.error ?? "Non riuscito");
        setOmbre((o) => { const n = { ...o }; delete n[Number(payload.task_id)]; return n; });
        return false;
      }
      router.refresh();
      return true;
    } catch (e) {
      setErrore((e as Error).message);
      setOmbre((o) => { const n = { ...o }; delete n[Number(payload.task_id)]; return n; });
      return false;
    } finally { setBusy(null); }
  }

  const chiudiTask = (id: number) => setOmbre((o) => ({ ...o, [id]: { ...o[id], chiusa: true } }));
  const spostaTask = (id: number, giorno: string | null) =>
    setOmbre((o) => ({ ...o, [id]: { ...o[id], scadenza: giorno } }));

  const azioni: Azioni = {
    busy, post, chiudiTask, spostaTask, apri: setAperta,
    trascina: setPreso, studenti,
  };

  // ── Le voci, con sopra quello che il browser sa già ──────────────────────
  //
  // Si ricostruisce tutto da una lista piatta: così una task trascinata
  // cambia posto subito, senza aspettare il giro dal server.
  const tuttiTask = new Map<number, Voce>();
  for (const v of [...inRitardo, ...senzaData, ...giorni.flatMap((g) => g.voci)]) {
    if (v.tipo === "task") tuttiTask.set(v.id, v);
  }
  const task = [...tuttiTask.values()]
    .filter((v) => !ombre[v.id]?.chiusa)
    .map((v) => {
      const o = ombre[v.id];
      return o && "scadenza" in o ? { ...v, giorno: o.scadenza ?? "" } : v;
    });

  const call = giorni.flatMap((g) => g.voci).filter((v) => v.tipo === "call");
  const arretrate = daCaricare;

  const inRitardoOra = task.filter((t) => t.giorno && t.giorno < oggi)
    .sort((a, b) => a.giorno.localeCompare(b.giorno));
  const senza = task.filter((t) => !t.giorno);
  const adesso = [...inRitardoOra, ...arretrate];

  // Tutta la griglia del mese, ricostruita con le ombre sopra. La settimana
  // è una fetta di questa: due viste sullo stesso dato, non due schermate.
  const celle = giorni.map((g) => ({
    giorno: g.giorno,
    voci: [
      ...call.filter((c) => c.giorno === g.giorno),
      ...task.filter((t) => t.giorno === g.giorno && g.giorno >= oggi),
    ].sort((x, y) => (x.ora ?? "99").localeCompare(y.ora ?? "99")),
  }));
  const settimana = celle.filter((g) => g.giorno >= da && g.giorno < fine7(da));

  const vaA = (giorno: string) => router.push(`/coach?da=${giorno}`);
  const sposta = (settimane: number) => {
    const d = new Date(da + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + settimane * 7);
    vaA(d.toISOString().slice(0, 10));
  };
  const spostaMese = (mesi: number) => {
    const d = new Date(Date.UTC(anno, mese + mesi, 1));
    vaA(d.toISOString().slice(0, 10));
  };

  /** Trascinare una task su un giorno: è la scadenza nuova. */
  const posa = (giorno: string | null) => {
    if (preso == null) return;
    const id = preso;
    setPreso(null); setSopra(null);
    spostaTask(id, giorno);
    post({ azione: "task_salva", task_id: id, scadenza: giorno }, `t${id}`);
  };

  const fine = settimana.length ? settimana[settimana.length - 1].giorno : da;
  const questoMese = new Date().getUTCMonth() === mese && new Date().getUTCFullYear() === anno;
  const questaSettimana = settimana.some((g) => g.giorno === oggi);
  const suOggi = vista === "mese" ? questoMese : questaSettimana;

  // Per la vista elenco: gli stessi dati, raccolti per quando servono.
  const gruppi: [string, Voce[]][] = [
    ["Oggi", celle.find((g) => g.giorno === oggi)?.voci ?? []],
    ["Domani", celle.find((g) => g.giorno === fra(1))?.voci ?? []],
    ["Poi", celle.filter((g) => g.giorno > fra(1)).flatMap((g) => g.voci)],
    ["Senza scadenza", senza],
  ];

  return (
    <section className="ag">
      <div className="ag-testa">
        <h2>{vista === "mese" ? `${MESI[mese]} ${anno}` : vista === "settimana" ? "La settimana" : "Da fare"}</h2>
        <div className="ag-viste">
          <button type="button" className={vista === "mese" ? "on" : ""}
                  onClick={() => cambiaVista("mese")}>mese</button>
          <button type="button" className={vista === "settimana" ? "on" : ""}
                  onClick={() => cambiaVista("settimana")}>settimana</button>
          <button type="button" className={vista === "elenco" ? "on" : ""}
                  onClick={() => cambiaVista("elenco")}>elenco</button>
        </div>
        {vista !== "elenco" && (
          <div className="ag-nav">
            <button type="button"
                    onClick={() => (vista === "mese" ? spostaMese(-1) : sposta(-1))}
                    title={vista === "mese" ? "Mese prima" : "Settimana prima"}>←</button>
            <span>{vista === "mese" ? `${MESI[mese]}` : `${breve(da)} – ${breve(fine)}`}</span>
            <button type="button"
                    onClick={() => (vista === "mese" ? spostaMese(1) : sposta(1))}
                    title={vista === "mese" ? "Mese dopo" : "Settimana dopo"}>→</button>
            {!suOggi && (
              <button type="button" className="ag-oggi" onClick={() => router.push("/coach")}>oggi</button>
            )}
          </div>
        )}
      </div>

      {/* Adesso: quello che è già scaduto. Sta fuori dai giorni perché non
          appartiene più a un giorno. */}
      {adesso.length > 0 && (
        <div className="ag-adesso">
          <h3>Adesso <span>{adesso.length}</span></h3>
          <ul>{adesso.map((v) => <Riga key={`${v.tipo}${v.id}`} v={v} azioni={azioni} inRitardo />)}</ul>
        </div>
      )}

      {vista === "mese" ? (
        <div className="ag-mese">
          <div className="ag-mese-testa">
            {GIORNI.map((g) => <span key={g}>{g}</span>)}
          </div>
          <div className="ag-mese-griglia">
            {celle.map((g) => {
              const fuori = new Date(g.giorno + "T12:00:00Z").getUTCMonth() !== mese;
              return (
                <div
                  key={g.giorno}
                  className={`ag-cella ${g.giorno === oggi ? "oggi" : ""} ${fuori ? "fuori" : ""} ${sopra === g.giorno ? "sopra" : ""}`}
                  onDragOver={(e) => { if (preso != null) { e.preventDefault(); setSopra(g.giorno); } }}
                  onDragLeave={() => setSopra((x) => (x === g.giorno ? null : x))}
                  onDrop={(e) => { e.preventDefault(); posa(g.giorno); }}
                  onDoubleClick={() => setAggiungi(g.giorno)}
                >
                  <div className="ag-cella-testa">
                    <i>{Number(g.giorno.slice(8, 10))}</i>
                    <button type="button" className="ag-piu" title="Aggiungi una cosa da fare"
                            onClick={() => setAggiungi(aggiungi === g.giorno ? null : g.giorno)}>＋</button>
                  </div>
                  <ul className="ag-chip">
                    {g.voci.slice(0, aggiungi === g.giorno ? 2 : 4).map((v) => (
                      <li key={`${v.tipo}${v.id}`}
                          className={v.tipo === "call" ? "call" : `task ${v.fonte ?? "capo"}`}
                          draggable={v.tipo === "task"}
                          onDragStart={(e) => { if (v.tipo === "task") { setPreso(v.id); e.dataTransfer.effectAllowed = "move"; } }}
                          onDragEnd={() => setPreso(null)}
                          onClick={() => setAperta(v)}
                          title={`${v.ora ? v.ora + " · " : ""}${v.titolo}${v.dettaglio ? " — " + v.dettaglio : ""}`}>
                        {v.tipo === "call"
                          ? <><b>{v.ora}</b> {v.titolo}</>
                          : <>
                              {/* La spunta sta anche qui: il gesto più
                                  frequente non deve costare un cambio vista. */}
                              <button className="ag-chip-ok" type="button" title="Segna fatta"
                                      onClick={(e) => { e.stopPropagation(); chiudiTask(v.id); post({ azione: "task_chiudi", task_id: v.id }, `t${v.id}`); }} />
                              {v.titolo}
                            </>}
                      </li>
                    ))}
                    {g.voci.length > (aggiungi === g.giorno ? 2 : 4) && (
                      <li className="ag-altri">
                        <button type="button" onClick={() => { cambiaVista("settimana"); vaA(g.giorno); }}>
                          +{g.voci.length - (aggiungi === g.giorno ? 2 : 4)} altri
                        </button>
                      </li>
                    )}
                  </ul>
                  {aggiungi === g.giorno && (
                    <Nuova giorno={g.giorno} azioni={azioni} chiudi={() => setAggiungi(null)} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : vista === "settimana" ? (
        <div className="ag-giorni">
          {settimana.map((g) => (
            <div
              key={g.giorno}
              className={`ag-g ${g.giorno === oggi ? "oggi" : ""} ${g.giorno < oggi ? "passato" : ""} ${sopra === g.giorno ? "sopra" : ""}`}
              onDragOver={(e) => { if (preso != null) { e.preventDefault(); setSopra(g.giorno); } }}
              onDragLeave={() => setSopra((s) => (s === g.giorno ? null : s))}
              onDrop={(e) => { e.preventDefault(); posa(g.giorno); }}
            >
              <div className="ag-g-testa">
                <b>{nomeGiorno(g.giorno)}</b>
                <i>{Number(g.giorno.slice(8, 10))}</i>
                <button type="button" className="ag-piu" title="Aggiungi una cosa da fare"
                        onClick={() => setAggiungi(aggiungi === g.giorno ? null : g.giorno)}>＋</button>
              </div>
              <ul>{g.voci.map((v) => <Riga key={`${v.tipo}${v.id}`} v={v} azioni={azioni} />)}</ul>
              {aggiungi === g.giorno && <Nuova giorno={g.giorno} azioni={azioni} chiudi={() => setAggiungi(null)} />}
              {g.voci.length === 0 && aggiungi !== g.giorno && <p className="ag-niente">—</p>}
            </div>
          ))}
        </div>
      ) : (
        <div className="ag-elenco">
          {gruppi.filter(([, l]) => l.length).map(([nome, lista]) => (
            <div key={nome} className="ag-gr">
              <h3>{nome} <span>{lista.length}</span></h3>
              <ul>{lista.map((v) => <Riga key={`${v.tipo}${v.id}`} v={v} azioni={azioni} />)}</ul>
            </div>
          ))}
          {gruppi.every(([, l]) => !l.length) && adesso.length === 0 && (
            <p className="kb-vuoto">Niente in sospeso.</p>
          )}
        </div>
      )}

      {/* Senza data: esistono, e in un calendario sparirebbero. È anche il
          posto dove si lascia cadere una task che non ha più un giorno. */}
      {vista !== "elenco" && (
        <div
          className={`ag-senza ${sopra === "" ? "sopra" : ""}`}
          onDragOver={(e) => { if (preso != null) { e.preventDefault(); setSopra(""); } }}
          onDragLeave={() => setSopra((s) => (s === "" ? null : s))}
          onDrop={(e) => { e.preventDefault(); posa(null); }}
        >
          <h3>Senza scadenza {senza.length > 0 && <span>{senza.length}</span>}</h3>
          <ul>{senza.map((v) => <Riga key={`t${v.id}`} v={v} azioni={azioni} />)}</ul>
          {aggiungi === "" ? (
            <Nuova giorno={null} azioni={azioni} chiudi={() => setAggiungi(null)} />
          ) : (
            <button className="kb-link" type="button" onClick={() => setAggiungi("")}>
              ＋ una cosa da fare, senza data
            </button>
          )}
        </div>
      )}

      {/* Quello che è stato chiuso oggi. Una spunta senza ritorno è una spunta
          che si teme: se sbagliare costa aprire un ticket, si smette di
          spuntare e la lista smette di dire la verità. */}
      {fatteOggi.filter((v) => !ombre[v.id]?.chiusa).length > 0 && (
        <div className="ag-fatte">
          <h3>Fatte oggi <span>{fatteOggi.filter((v) => !ombre[v.id]?.chiusa).length}</span></h3>
          <ul>
            {fatteOggi.filter((v) => !ombre[v.id]?.chiusa).map((v) => (
              <li key={`f${v.id}`}>
                <span className="ag-ok">✓</span>
                <span className="ag-fatte-t">{v.titolo}</span>
                {v.studente && <span className="tk-muted">{v.studente}</span>}
                <button className="kb-link" type="button" onClick={() => {
                  // L'ombra qui vale al contrario: la riga sparisce da «fatte»
                  // e torna in lista al giro dopo.
                  chiudiTask(v.id);
                  post({ azione: "task_riapri", task_id: v.id }, `t${v.id}`);
                }}>riapri</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {errore && <div className="mk-errore">{errore}</div>}

      {aperta && <Dettaglio v={aperta} azioni={azioni} chiudi={() => setAperta(null)} />}
    </section>
  );
}
