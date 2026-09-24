"use client";

// Il percorso del formato lungo.
//
// Un long form non è un'ad più lunga: è **una clip sola** — un avatar che
// legge un copione da minuti — più quello che ci va sopra. Perciò questa
// pagina chiede tre cose e basta: il copione, chi lo legge, con che voce.
// Tutto il resto (dove tagliare, dove coprire, i sottotitoli, il montaggio)
// arriva dopo, dagli strumenti che lo Studio ha già.
//
// E chiede in questo ordine perché il piano si guarda **prima** di pagare:
// quanto dura, quanto costa, se sfora il tetto per render. Una spina da
// quattro minuti mandata in lavorazione e poi buttata è il costo più stupido
// del formato.

import { useEffect, useState } from "react";
import Link from "next/link";
import { useT } from "@/components/LinguaProvider";
import type { PianoLungo, Copertura } from "@/lib/studio/lungo";
import { prendiCopione } from "@/lib/passamano";

type Avatar = { id: string; nome: string; genere: "avatar" | "foto"; anteprima: string | null };
type Voce = { id: string; nome: string; lingua: string; anteprima: string | null };

export default function LungoGuidato(props: {
  collegato: boolean;
  limiteS: number;
  euroAlMinuto: number;
  linguaBrand: string;
}) {
  const t = useT();
  const [copione, setCopione] = useState("");
  // Il copione passato da «Riadatta» o «Trascrivi»: arriva già incollato.
  useEffect(() => {
    const passato = prendiCopione();
    if (passato) setCopione((t) => t.trim() ? t : passato.testo);
  }, []);
  const [nome, setNome] = useState("");
  const [formato, setFormato] = useState<"9:16" | "1:1" | "16:9">("9:16");
  const [avatar, setAvatar] = useState<Avatar[]>([]);
  const [voci, setVoci] = useState<Voce[]>([]);
  const [chi, setChi] = useState("");
  const [voce, setVoce] = useState("");
  const [piano, setPiano] = useState<(PianoLungo & { coperture: Copertura[] }) | null>(null);
  // Il prezzo al minuto lo dice il motore, non il connettore: `chi` ne
  // restituisce due, e quello che vale è quello dell'avatar scelto.
  const [alMinuto, setAlMinuto] = useState<{ avatar: number | null; foto: number | null }>(
    { avatar: props.euroAlMinuto || null, foto: null },
  );
  const genere = avatar.find((a) => a.id === chi)?.genere ?? "avatar";
  const prezzoMinuto = genere === "foto" ? alMinuto.foto : alMinuto.avatar;
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [fatto, setFatto] = useState<{ progetto: number; spina: boolean; errore?: string } | null>(null);

  async function post(corpo: Record<string, unknown>) {
    try {
      const r = await fetch("/api/studio/lungo", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
      });
      const testo = await r.text();
      try { return JSON.parse(testo) as Record<string, unknown>; }
      catch { return { ok: false, error: `${t("il server ha risposto")} HTTP ${r.status}` }; }
    } catch (e) {
      return { ok: false, error: `${t("connessione caduta")}: ${e instanceof Error ? e.message : String(e)}` };
    }
  }

  // Chi recita si legge dal conto HeyGen, non si scrive a mano: un id
  // inventato non fallisce qui, fallisce al primo job — dopo aver prenotato
  // il budget.
  useEffect(() => {
    if (!props.collegato) return;
    let vivo = true;
    void (async () => {
      const j = await post({ azione: "chi" });
      if (!vivo) return;
      if (!j.ok) { setMsg(String(j.error ?? "")); return; }
      const a = (j.avatar as Avatar[]) ?? [];
      const v = (j.voci as Voce[]) ?? [];
      setAvatar(a); setVoci(v);
      setAlMinuto({
        avatar: typeof j.euro_al_minuto === "number" ? j.euro_al_minuto : null,
        foto: typeof j.euro_al_minuto_foto === "number" ? j.euro_al_minuto_foto : null,
      });
      const pre = j.predefiniti as { avatar_id: string | null; voice_id: string | null };
      setChi(pre?.avatar_id || a[0]?.id || "");
      setVoce(pre?.voice_id || v.find((x) => x.lingua.toLowerCase().startsWith(props.linguaBrand))?.id || v[0]?.id || "");
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.collegato]);

  // Il piano è testo: si ricalcola mentre scrivi, e non costa niente.
  useEffect(() => {
    if (!props.collegato || copione.trim().length < 40) { setPiano(null); return; }
    let vivo = true;
    const id = setTimeout(() => {
      void (async () => {
        const j = await post({ azione: "piano", copione, avatar_genere: genere });
        if (vivo && j.ok) setPiano(j as unknown as PianoLungo & { coperture: Copertura[] });
      })();
    }, 500);
    return () => { vivo = false; clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [copione, props.collegato, genere]);

  async function crea() {
    setBusy("crea"); setMsg(null);
    try {
      const j = await post({ azione: "crea", copione, nome, avatar_id: chi, voice_id: voce, formato,
        avatar_genere: genere });
      if (!j.ok) { setMsg(String(j.error ?? "")); return; }
      const sp = j.spina as { ok: boolean; error?: string };
      setFatto({ progetto: Number(j.progetto_id), spina: sp?.ok === true, errore: sp?.error });
    } finally { setBusy(null); }
  }

  const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  const troppoLungo = !!piano && piano.spezzoni.length > 1;
  const puoi = props.collegato && copione.trim().length > 40 && !!chi && !!voce && !troppoLungo && !busy;

  if (!props.collegato) {
    return (
      <div className="pgd">
        <h1>{t("Video lungo")}</h1>
        <p className="pgd-nota">
          {t("Il formato lungo è un avatar che legge un copione intero in un file solo: è la spina su cui poi si montano i b-roll. Il motore è HeyGen, e non è ancora collegato.")}
        </p>
        <Link className="sb-all" href="/integrazioni">{t("Collega HeyGen")}</Link>
      </div>
    );
  }

  if (fatto) {
    return (
      <div className="pgd">
        <h1>{t("L'ad è nata")}</h1>
        <p className="pgd-nota">
          {fatto.spina
            ? t("La spina è in lavorazione: un avatar sta leggendo il tuo copione. Quando arriva, dallo Storyboard la stringi sui silenzi e le metti sopra i b-roll.")
            : `${t("Il progetto c'è col copione dentro, ma la spina non è partita")}: ${fatto.errore ?? ""}`}
        </p>
        <Link className="sb-all" href={`/studio/${fatto.progetto}`}>{t("Apri l'ad")}</Link>
      </div>
    );
  }

  return (
    <div className="pgd">
      <h1>{t("Video lungo")}</h1>
      <p className="pgd-nota">
        {t("Un avatar legge il copione intero e torna UN file: la voce non si interrompe mai, ed è quello che tiene insieme minuti di video. I b-roll ci vanno sopra dopo, senza toccare l'audio.")}
      </p>

      {msg && <div className="pgd-msg">{msg}</div>}

      <section className="pgd-passo">
        <h2>{t("Il copione")}</h2>
        <p className="pgd-nota">
          {t("Lascia una riga vuota dove vuoi uno stacco: è lì che il sistema taglia i beat, e su un beat si appende una copertura.")}
        </p>
        <textarea className="pgd-area" rows={14} value={copione} onChange={(e) => setCopione(e.target.value)}
          placeholder={t("Incolla qui il copione, un paragrafo per beat.")} />
      </section>

      {piano && (
        <section className="pgd-passo">
          <h2>{t("Cosa esce, prima di pagare")}</h2>
          <ul className="pgd-lista">
            <li>{piano.beat.length} {t("beat")} · {mm(piano.secondi)} · {piano.parole} {t("parole")}</li>
            <li>
              <b>{piano.costo.toFixed(2)} €</b> {t("di spina")} ({prezzoMinuto == null
                ? t("prezzo del credito non a listino")
                : `${prezzoMinuto.toFixed(2)} €/min ${genere === "foto" ? t("da foto") : t("con uno studio avatar")}`}).{" "}
              {t("Le clip dei b-roll e il montaggio sono a parte.")}
            </li>
            <li>
              {piano.coperture.length === 0
                ? t("Nessuna copertura necessaria: è corta abbastanza per restare sul volto.")
                : `${piano.coperture.length} ${t("punti dove servirà un b-roll sopra")}: ${t("beat")} ${piano.coperture.map((c) => c.beat).join(", ")}`}
            </li>
          </ul>
          {piano.avvisi.map((a, i) => <p key={i} className="pgd-avviso">⚠ {a}</p>)}
        </section>
      )}

      <section className="pgd-passo">
        <h2>{t("Chi lo legge")}</h2>
        {avatar.length === 0 ? (
          <p className="pgd-nota">{t("Il tuo conto HeyGen non ha nessun avatar: creane uno lì (o carica una foto) e ricarica la pagina.")}</p>
        ) : (
          <div className="pgd-griglia">
            {avatar.map((a) => (
              <button key={a.id} type="button" className={`pgd-card ${chi === a.id ? "on" : ""}`} onClick={() => setChi(a.id)}>
                {a.anteprima
                  ? <img src={a.anteprima} alt="" />
                  : <span className="pgd-card-vuota">{a.genere === "foto" ? "🖼" : "🗣"}</span>}
                <em>{a.nome}</em>
              </button>
            ))}
          </div>
        )}

        <label className="pgd-riga">
          <span>{t("La voce")}</span>
          <select value={voce} onChange={(e) => setVoce(e.target.value)}>
            {voci.map((v) => <option key={v.id} value={v.id}>{v.nome}{v.lingua ? ` · ${v.lingua}` : ""}</option>)}
          </select>
        </label>

        <label className="pgd-riga">
          <span>{t("Formato")}</span>
          <select value={formato} onChange={(e) => setFormato(e.target.value as "9:16" | "1:1" | "16:9")}>
            <option value="9:16">9:16 — {t("feed verticale")}</option>
            <option value="1:1">1:1</option>
            <option value="16:9">16:9 — {t("YouTube, landing")}</option>
          </select>
        </label>

        <label className="pgd-riga">
          <span>{t("Nome dell'ad")}</span>
          <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder={t("facoltativo")} />
        </label>
      </section>

      <div className="pgd-azioni">
        <button className="sb-all" type="button" disabled={!puoi} onClick={() => void crea()}>
          {busy === "crea" ? t("Mando in lavorazione…") : `▶ ${t("Fai leggere il copione")}${piano ? ` · ${piano.costo.toFixed(2)} €` : ""}`}
        </button>
        {troppoLungo && (
          <p className="pgd-avviso">
            {t("Sopra il tetto per render")} ({props.limiteS}s): {t("taglia il copione, o alza il tetto in Integrazioni se il tuo piano HeyGen lo permette.")}
          </p>
        )}
      </div>
    </div>
  );
}
