"use client";

// Il framework guidato «conversazione podcast»: cinque tappe, in ordine.
//
// L'ordine non è estetico. In un'intervista la cosa che si rompe è la
// CONTINUITÀ — vestiti, luce, stanza, volto — e si rompe in silenzio: te ne
// accorgi in montaggio, cioè dopo aver pagato tutte le clip. Quindi il
// materiale si blocca PRIMA del copione: il luogo, poi le due inquadrature
// dentro quel luogo, e solo allora le parole.
//
// Ogni tappa dichiara perché serve, e non si passa avanti senza il minimo
// per lavorare: è la differenza fra una guida e un modulo da compilare.
// Alla fine l'ad è un'ad normale — stesso Storyboard, stessi controlli — con
// la differenza che nasce già coerente.

import { useEffect, useRef, useState } from "react";
import { VESTIARI } from "@/lib/studio/vestiari";
import { useRouter, useSearchParams } from "next/navigation";
import ProveGenerate from "@/components/ProveGenerate";
import AvatarPicker from "@/components/AvatarPicker";
import ProvaPilota from "@/components/ProvaPilota";
import { useAttesaImmagine, ultimoIdFeed } from "@/components/useAttesaImmagine";
import { LINGUE, nomeLingua } from "@/lib/lingue";

type Avatar = { id: number; name: string; reference_urls: string[] | null; voice_id: string | null };
type Battuta = { ruolo: "conduce" | "ospite"; speech: string; durata: number; indicazione: string | null; spezzata?: boolean };

// I passi cambiano nome col modo: in «uno in campo» c'e' una persona sola e
// una camera sola, e un'etichetta che dice «due» racconta un'ad che non si
// sta facendo.
const passiPer = (singolo: boolean) => [
  singolo
    ? { n: 1, eti: "Chi risponde e la voce", guida: "L'unica persona in campo, con le sue foto: sono quelle che tengono il volto uguale in tutte le clip. Le domande sono una voce fuori campo." }
    : { n: 1, eti: "I due protagonisti", guida: "Chi conduce e chi risponde. Ognuno porta le sue foto: sono quelle che tengono il volto uguale in tutte le clip." },
  { n: 2, eti: "Il luogo", guida: "Una foto sola del set, che entra in ogni generazione. Il modello non ricorda la stanza di ieri: «lo stesso posto di prima» non significa niente per lui." },
  singolo
    ? { n: 3, eti: "L'inquadratura", guida: "La camera di chi risponde, generata dentro quel luogo. Da qui parte ogni clip: è ciò che tiene vestiti, luce e posizione." }
    : { n: 3, eti: "Le due inquadrature", guida: "La camera dell'ospite e quella del conduttore, generate dentro quel luogo. Da qui parte ogni clip: è ciò che tiene vestiti, luce e posizione." },
  { n: 4, eti: "Il copione", guida: "Incollalo com'è. Se dice chi parla («Marco:») lo legge; se non lo dice, lo deduce Claude e tu ricontrolli con un clic." },
  { n: 5, eti: "Crea l'ad", guida: "Le scene nascono col volto giusto per il ruolo, il fotogramma della loro camera e la voce del loro avatar. Poi è uno Storyboard normale." },
] as const;

const eur = (v: number) => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(v);

export default function PodcastGuidato({ avatars, luoghi = [], costoImg = 0, costoClip = 0, linguaBrand }: {
  avatars: Avatar[];
  /** i luoghi già bloccati del brand: riusarne uno è gratis e coerente */
  luoghi?: { id: number; name: string; reference_urls: string[]; angolazioni?: { angolo: string; url: string }[] }[];
  /** quanto costa un'immagine: qui si paga PRIMA del copione, e va detto */
  costoImg?: number;
  /** quanto costa una clip: serve al conto della prova pilota */
  costoClip?: number;
  /** la lingua di casa del brand: dice cosa eredita l'opzione vuota */
  linguaBrand?: string;
}) {
  const router = useRouter();
  const query = useSearchParams();
  // La bozza: l'id del progetto in draft che tiene lo stato del percorso.
  // Arriva da «Le tue ads» (?bozza=) o nasce al primo «Salva bozza».
  const [bozzaId, setBozzaId] = useState<number | null>(Number(query.get("bozza")) || null);
  const [bozzaNota, setBozzaNota] = useState<string | null>(null);
  // Da dove arriva il copione: il tuo, uno raw con la regia dentro, o un'ad
  // di riferimento da trascrivere e ristrutturare per il brand.
  const [fonte, setFonte] = useState<"tuo" | "raw" | "riferimento">("tuo");
  // Nel modo singolo chi conduce non e' una persona: e' una VOCE fuori campo,
  // scelta qui, senza avatar. Chiedergli un volto era chiedere una cosa che
  // non finira' in nessuna clip.
  const [voceFuoriCampo, setVoceFuoriCampo] = useState("");
  const [rifUrl, setRifUrl] = useState<string | null>(null);
  const [struttura, setStruttura] = useState<{ parte: string; cosa_fa: string; come?: string; peso?: string }[]>([]);
  const [passo, setPasso] = useState<1 | 2 | 3 | 4 | 5>(1);
  // I tre modi: cambia cosa si VEDE mentre si sente una battuta, quindi
  // cambia quante camere servono e quante clip si pagano.
  const daUrl = query.get("modo");
  const [modo, setModo] = useState<"singolo" | "conversazione" | "conversazione_broll">(
    daUrl === "singolo" || daUrl === "conversazione_broll" ? daUrl : "conversazione");
  // Il luogo scelto dalla libreria: se esiste già bloccato, non se ne genera
  // un altro — due set «simili» sono due stanze diverse in montaggio.
  const [luogoId, setLuogoId] = useState<number | null>(null);
  const [nome, setNome] = useState("");
  const [formato, setFormato] = useState("9:16");

  const [idConduce, setIdConduce] = useState("");
  const [picker, setPicker] = useState<"conduce" | "ospite" | null>(null);
  const [idOspite, setIdOspite] = useState("");
  const [aspettoConduce, setAspettoConduce] = useState("");
  const [aspettoOspite, setAspettoOspite] = useState("");

  // Le voci ElevenLabs disponibili: la voce è metà della recitazione, e due
  // volti diversi con la stessa voce sono una persona sola che si risponde.
  const [voci, setVoci] = useState<{ voice_id: string; name: string; category: string | null; preview_url: string | null }[]>([]);
  const [lista, setLista] = useState<Avatar[]>(avatars);
  // La lingua parlata e il mercato: le stesse due cose della nuova ad, perché
  // un'intervista girata in inglese per l'Italia è un caso normale.
  const [linguaAd, setLinguaAd] = useState("");
  const [mercato, setMercato] = useState("");
  // Creare un protagonista che non esiste ancora, senza uscire dal percorso.
  const [nuovo, setNuovo] = useState<null | "conduce" | "ospite">(null);
  const [nuovoNome, setNuovoNome] = useState("");
  const [nuovaDesc, setNuovaDesc] = useState("");

  // Il LOOK di ciascuno: una foto di riferimento (caricata o generata) che
  // vale come «così deve essere vestito». Tre strade — la carichi, la
  // descrivi, o te la fai generare e scegli fra le prove — perché il
  // vestiario è la cosa che cambia in silenzio da una clip all'altra.
  const [lookConduce, setLookConduce] = useState<string | null>(null);
  const [lookOspite, setLookOspite] = useState<string | null>(null);
  // Le foto scelte per QUESTA ad, una o due per persona. Con sei ritratti
  // allegati il modello ne fa una media e la faccia si ammorbidisce;
  // sceglierne una o due dice «questa angolazione, questa luce» invece di
  // «questa persona, più o meno». Vuoto = tutte quelle dell'avatar.
  const [foto, setFoto] = useState<Record<string, string[]>>({});

  const [luogoDesc, setLuogoDesc] = useState("");
  const [luogoUrl, setLuogoUrl] = useState<string | null>(null);
  // Le inquadrature gia' bloccate sul luogo (camera ospite, camera
  // conduttore): la persona viene messa in QUELLA vista, non nella tavola
  // generica. Sono pagate una volta e valgono per ogni ad girata li'.
  const [angoliLuogo, setAngoliLuogo] = useState<Record<string, string>>({});
  const [frameConduce, setFrameConduce] = useState<string | null>(null);
  const [frameOspite, setFrameOspite] = useState<string | null>(null);
  // Le prove: ogni generazione si aggiunge invece di sostituire, così si
  // sceglie fra quelle fatte. Una generazione buttata è una generazione
  // pagata, e rigenerare «finché non esce» è il modo più caro di lavorare.
  const [prove, setProve] = useState<Record<string, string[]>>({});

  const [testo, setTesto] = useState("");
  const [battute, setBattute] = useState<Battuta[]>([]);
  const [avvisi, setAvvisi] = useState<string[]>([]);
  const [via, setVia] = useState<"lettura" | "modello" | null>(null);

  type Cosa = "luogo" | "conduce" | "ospite" | "look-conduce" | "look-ospite";
  const [attesa, setAttesa] = useState<Cosa | null>(null);
  const [busy, setBusy] = useState(false);
  const [fase, setFase] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  /** L'ad creata quando le scene non sono partite: la porta resta aperta. */
  const [creata, setCreata] = useState<number | null>(null);
  /** L'ad appena creata di cui si sta guardando la prima scena. */
  const [prova, setProva] = useState<number | null>(null);
  // L'id più alto del feed prima di lanciare: il risultato è il primo asset
  // con la stessa operazione nato DOPO questo — senza, si raccoglierebbe una
  // generazione vecchia e si crederebbe finita quella nuova.
  const daId = useRef(0);

  useEffect(() => {
    void fetch("/api/studio/voci").then((r) => r.json())
      .then((j) => { if (j?.ok) setVoci(j.voci ?? []); }).catch(() => null);
  }, []);

  // La lista degli avatar si ricarica dopo aver creato o cambiato qualcosa:
  // il percorso non deve mai chiedere di uscire e tornare.
  async function ricaricaAvatar() {
    const j = await fetch("/api/studio/avatar").then((r) => r.json()).catch(() => null);
    if (j?.ok && Array.isArray(j.avatars)) setLista(j.avatars as Avatar[]);
  }

  const nomeDi = (id: string) => lista.find((a) => String(a.id) === id)?.name ?? "";
  /** Chi conduce, per il copione: nel modo singolo non ha un avatar, ha un ruolo. */
  const nomeConduce = () => (modo === "singolo" ? "Intervistatore" : nomeDi(idConduce));

  // Il look caricato a mano: una foto vale più di qualunque descrizione,
  // perché si ri-allega identica invece di essere reinterpretata ogni volta.
  async function caricaLook(ruolo: "conduce" | "ospite", file: File) {
    setBusy(true); setErr(null);
    try {
      const firma = await (await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "firma", nome: file.name }),
      })).json();
      if (!firma.ok) throw new Error(firma.error);
      const up = await fetch(firma.url, { method: "PUT", body: file, headers: { "Content-Type": file.type || "image/jpeg" } });
      if (!up.ok) throw new Error(`upload HTTP ${up.status}`);
      const pub = await (await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "url_pubblico", path: firma.path }),
      })).json();
      if (!pub.ok) throw new Error(pub.error);
      if (ruolo === "conduce") setLookConduce(pub.url); else setLookOspite(pub.url);
      setProve((pv) => ({ ...pv, [`look-${ruolo}`]: [pub.url, ...(pv[`look-${ruolo}`] ?? [])].slice(0, 6) }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }
  const avatarConduce = lista.find((a) => String(a.id) === idConduce) ?? null;
  const avatarOspite = lista.find((a) => String(a.id) === idOspite) ?? null;

  // L'attesa: un hook solo per tutti e tre i percorsi guidati. Ha una fine
  // dichiarata e legge l'errore vero del provider — prima era un ciclo
  // infinito, e una generazione fallita lasciava «genero…» per sempre.
  const opAttesa = !attesa ? null
    : attesa === "luogo" ? "podcast-luogo"
      : attesa.startsWith("look-") ? `podcast-look-${attesa.slice(5)}`
        : `podcast-inquadratura-${attesa}`;
  useAttesaImmagine({
    op: opAttesa,
    daId: daId.current,
    onTrovata: (url) => {
      if (!attesa) return;
      setProve((p) => ({ ...p, [attesa]: [url, ...(p[attesa] ?? [])].slice(0, 6) }));
      if (attesa === "luogo") setLuogoUrl(url);
      else if (attesa === "conduce") setFrameConduce(url);
      else if (attesa === "ospite") setFrameOspite(url);
      else if (attesa === "look-conduce") setLookConduce(url);
      else setLookOspite(url);
      setAttesa(null); setFase(null);
    },
    onFinita: (motivo) => {
      setAttesa(null); setFase(null);
      setErr(`Non è arrivata: ${motivo}`);
    },
  });

  async function segnaFeed() { daId.current = await ultimoIdFeed(); }

  /** Lo stato del percorso, serializzabile: e' cio' che la bozza conserva. */
  const statoBozza = () => ({
    modo, formato, idConduce, idOspite, aspettoConduce, aspettoOspite, lookConduce, lookOspite, foto,
    luogoDesc, luogoUrl, luogoId, frameConduce, frameOspite, prove, testo, battute, avvisi, via,
    linguaAd, mercato, nome, fonte, rifUrl, struttura, voceFuoriCampo, angoliLuogo,
  });

  // Salva a mano, mai da solo: una bozza che si scrive a ogni tasto e' una
  // bozza che non si sa quando e' stata lasciata. Il set e le inquadrature
  // sono gia' pagati: e' questo che si sta mettendo al sicuro.
  async function salvaBozza(finalizza = false): Promise<number | null> {
    setBozzaNota(null);
    const r = await fetch("/api/studio/podcast", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        azione: "bozza_salva", progetto_id: bozzaId ?? undefined, passo, finalizza,
        nome: nome.trim() || `Podcast — ${nomeDi(idOspite) || "intervista"}`, stato: statoBozza(),
        ...(linguaAd ? { lingua: linguaAd } : {}), ...(mercato ? { mercato } : {}),
      }),
    }).then((x) => x.json()).catch(() => ({ ok: false, error: "rete" }));
    if (!r.ok) { setBozzaNota(`Non salvata: ${r.error}`); return null; }
    setBozzaId(Number(r.id));
    if (!finalizza) setBozzaNota("Bozza salvata: la ritrovi sotto «Le tue ads», e riparte da questo passo.");
    return Number(r.id);
  }

  // Riprendere: lo stato torna com'era, compreso il passo.
  useEffect(() => {
    const id = Number(query.get("bozza"));
    if (!id) return;
    (async () => {
      const r = await fetch("/api/studio/podcast", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "bozza_leggi", progetto_id: id }),
      }).then((x) => x.json()).catch(() => null);
      if (!r?.ok) { setErr(r?.error ?? "Bozza non trovata."); return; }
      const st = r.stato as ReturnType<typeof statoBozza> & { passo?: number };
      if (st.modo) setModo(st.modo); if (st.formato) setFormato(st.formato);
      setIdConduce(st.idConduce ?? ""); setIdOspite(st.idOspite ?? "");
      setAspettoConduce(st.aspettoConduce ?? ""); setAspettoOspite(st.aspettoOspite ?? "");
      setLookConduce(st.lookConduce ?? null); setLookOspite(st.lookOspite ?? null); setFoto(st.foto ?? {});
      setLuogoDesc(st.luogoDesc ?? ""); setLuogoUrl(st.luogoUrl ?? null); setLuogoId(st.luogoId ?? null);
      setFrameConduce(st.frameConduce ?? null); setFrameOspite(st.frameOspite ?? null); setProve(st.prove ?? {});
      setTesto(st.testo ?? ""); setBattute(st.battute ?? []); setAvvisi(st.avvisi ?? []); setVia(st.via ?? null);
      setLinguaAd(st.linguaAd ?? ""); setMercato(st.mercato ?? ""); setNome(st.nome ?? r.nome ?? "");
      setFonte(st.fonte ?? "tuo"); setRifUrl(st.rifUrl ?? null); setStruttura(st.struttura ?? []);
      setVoceFuoriCampo(st.voceFuoriCampo ?? ""); setAngoliLuogo(st.angoliLuogo ?? {});
      setPasso((Math.min(5, Math.max(1, Number(st.passo) || 1))) as 1 | 2 | 3 | 4 | 5);
      setBozzaNota("Bozza ripresa da dove l'avevi lasciata.");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // L'ad di riferimento: si carica il video, si trascrive, e la struttura
  // torna riproposta per il brand come dialogo. Il costo vero e' la
  // trascrizione, quindi il bottone lo dice.
  async function caricaRiferimento(file: File) {
    setBusy(true); setErr(null);
    try {
      const firma = await (await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "firma", nome: file.name }),
      })).json();
      if (!firma.ok) throw new Error(firma.error);
      const up = await fetch(firma.url, { method: "PUT", body: file, headers: { "Content-Type": file.type || "video/mp4" } });
      if (!up.ok) throw new Error(`upload HTTP ${up.status}`);
      const pub = await (await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "url_pubblico", path: firma.path }),
      })).json();
      if (!pub.ok) throw new Error(pub.error);
      setRifUrl(pub.url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  async function daRiferimento() {
    if (!rifUrl) return;
    setBusy(true); setErr(null); setFase("Trascrivo l'ad e ne leggo la struttura… (un minuto)");
    try {
      const r = await fetch("/api/studio/podcast", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "riferimento", url: rifUrl, conduce: nomeConduce(), ospite: nomeDi(idOspite), modo, lingua: linguaAd || undefined }),
      }).then((x) => x.json());
      if (!r.ok) throw new Error(r.error ?? "non riproposta");
      setTesto(r.dialogo); setBattute(r.battute); setAvvisi(r.avvisi ?? []); setVia(r.via);
      setStruttura(r.struttura ?? []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); setFase(null); }
  }

  async function daRaw() {
    setBusy(true); setErr(null); setFase("Separo il parlato dalla regia…");
    try {
      const r = await fetch("/api/studio/podcast", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "interpreta_raw", testo, conduce: nomeConduce(), ospite: nomeDi(idOspite), modo, lingua: linguaAd || undefined }),
      }).then((x) => x.json());
      if (!r.ok) throw new Error(r.error ?? "non letto");
      setBattute(r.battute); setAvvisi(r.avvisi ?? []); setVia(r.via);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); setFase(null); }
  }

  // La voce si assegna all'AVATAR, non al progetto: così vale anche per la
  // prossima ad, e il cast resta quello ovunque.
  async function assegnaVoce(avatarId: number, voiceId: string) {
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/studio/avatar", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "salva", id: avatarId, voce: voiceId }),
      }).then((x) => x.json());
      if (!r.ok) throw new Error(r.error ?? "voce non salvata");
      await ricaricaAvatar();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  // Un protagonista che non esiste ancora: si crea qui, e la sua faccia
  // arriva da una descrizione o da una foto — mai da niente, perché un
  // avatar senza riferimenti cambia volto a ogni clip.
  async function creaAvatar(ruolo: "conduce" | "ospite", con: "descrizione" | "foto", file?: File) {
    if (!nuovoNome.trim()) { setErr("Serve un nome per il personaggio."); return; }
    if (con === "descrizione" && !nuovaDesc.trim()) { setErr("Descrivi il personaggio: età, aspetto, come si veste."); return; }
    setBusy(true); setErr(null);
    try {
      const c = await fetch("/api/studio/avatar", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "crea", nome: nuovoNome.trim(), descrizione: nuovaDesc.trim() }),
      }).then((x) => x.json());
      if (!c.ok) throw new Error(c.error ?? "avatar non creato");

      if (con === "foto" && file) {
        const firma = await (await fetch("/api/studio/upload", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ azione: "firma", nome: file.name }),
        })).json();
        if (!firma.ok) throw new Error(firma.error);
        const up = await fetch(firma.url, { method: "PUT", body: file, headers: { "Content-Type": file.type || "image/jpeg" } });
        if (!up.ok) throw new Error(`upload HTTP ${up.status}`);
        const reg = await (await fetch("/api/studio/upload", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ azione: "registra_avatar", avatar_id: c.id, path: firma.path }),
        })).json();
        if (!reg.ok) throw new Error(reg.error);
      } else {
        // Il ritratto diventa un riferimento BLOCCATO dell'avatar: è la foto
        // che verrà allegata a ogni generazione, per sempre.
        const g = await fetch("/api/studio/avatar", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ azione: "genera_ritratto", id: c.id }),
        }).then((x) => x.json());
        if (!g.ok) throw new Error(g.error ?? "ritratto non partito");
        setFase("Genero il ritratto… (un minuto). Poi scegli il look.");
      }
      if (ruolo === "conduce") setIdConduce(String(c.id)); else setIdOspite(String(c.id));
      setNuovo(null); setNuovoNome(""); setNuovaDesc("");
      await ricaricaAvatar();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  async function genera(cosa: Cosa) {
    setBusy(true); setErr(null);
    try {
      await segnaFeed();
      const ruolo = cosa.replace("look-", "") as "conduce" | "ospite";
      const body = cosa === "luogo"
        ? { azione: "genera_luogo", descrizione: luogoDesc, formato }
        : cosa.startsWith("look-")
          ? {
            azione: "genera_look", ruolo, formato,
            avatar_id: Number(ruolo === "conduce" ? idConduce : idOspite) || undefined,
            aspetto: ruolo === "conduce" ? aspettoConduce : aspettoOspite,
            foto: foto[ruolo] ?? [],
          }
          : {
            azione: "genera_inquadratura", ruolo, formato,
            avatar_id: Number(ruolo === "conduce" ? idConduce : idOspite) || undefined,
            aspetto: ruolo === "conduce" ? aspettoConduce : aspettoOspite,
            look_url: ruolo === "conduce" ? lookConduce : lookOspite,
            foto: foto[ruolo] ?? [],
            luogo_url: angoliLuogo[ruolo] ?? luogoUrl, descrizione: luogoDesc,
          };
      const r = await fetch("/api/studio/podcast", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      }).then((x) => x.json());
      if (!r.ok) throw new Error(r.error ?? "non partita");
      setFase(cosa === "luogo" ? "Genero il set… (un minuto)"
        : cosa.startsWith("look-") ? "Genero il look… (un minuto)"
          : "Genero l'inquadratura… (un minuto)");
      setAttesa(cosa);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  async function interpreta() {
    setBusy(true); setErr(null); setFase("Leggo chi parla…");
    try {
      const r = await fetch("/api/studio/podcast", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "interpreta", testo, conduce: nomeConduce(), ospite: nomeDi(idOspite), modo }),
      }).then((x) => x.json());
      if (!r.ok) throw new Error(r.error ?? "non interpretato");
      setBattute(r.battute); setAvvisi(r.avvisi ?? []); setVia(r.via);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); setFase(null); }
  }

  // Il ruolo di una battuta si corregge con un clic: l'attribuzione è la cosa
  // che costa di più sbagliare, e deve costare zero rimetterla a posto.
  const inverti = (i: number) => setBattute((b) => b.map((x, j) =>
    j === i ? { ...x, ruolo: x.ruolo === "conduce" ? "ospite" : "conduce" } : x));

  async function crea() {
    setBusy(true); setErr(null);
    try {
      setFase("Creo l'ad…");
      // Se il percorso era una bozza, l'ad E' quel progetto: si finalizza
      // invece di crearne un secondo — altrimenti sotto «Le tue ads» restano
      // una bozza orfana e un'ad, con lo stesso set pagato una volta sola.
      const p = bozzaId
        ? await (async () => {
          const id = await salvaBozza(true);
          if (!id) throw new Error("bozza non finalizzata");
          return { ok: true, id };
        })()
        : await fetch("/api/studio/progetto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: nome.trim() || `Podcast — ${nomeDi(idOspite) || "intervista"}`,
          stile: "podcast", formato, scheletro: false,
          avatar_id: Number(idOspite) || undefined,
          host_avatar_id: modo === "singolo" ? undefined : Number(idConduce) || undefined,
          ...(linguaAd ? { lingua: linguaAd } : {}),
          ...(mercato ? { mercato } : {}),
        }),
      }).then((x) => x.json());
      if (!p.ok) throw new Error(p.error ?? "progetto non creato");

      // Il set sul progetto: da qui in poi entra in ogni immagine dell'ad,
      // anche in quelle che aggiungerai domani dallo Storyboard.
      if (luogoUrl) {
        await fetch("/api/studio/progetto", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ azione: "set", id: p.id, url: luogoUrl, nota: luogoDesc.slice(0, 300) }),
        }).catch(() => null);
      }

      setFase("Scrivo le scene e le regie… (mezzo minuto)");
      const a = await fetch("/api/studio/podcast", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          azione: "applica", progetto_id: p.id, modo, battute,
          avatar_conduce: modo === "singolo" ? undefined : Number(idConduce) || undefined,
          voce_conduce: modo === "singolo" ? voceFuoriCampo || undefined : undefined,
          avatar_ospite: Number(idOspite) || undefined,
          frame_conduce: frameConduce, frame_ospite: frameOspite,
          luogo_id: luogoId ?? undefined,
        }),
      }).then((x) => x.json());
      // L'ad esiste comunque — il progetto è creato e il set è salvato — ma se
      // le scene non sono partite NON si naviga via: il messaggio sparirebbe
      // con la pagina, e da dentro uno Storyboard vuoto sembrerebbe che il
      // percorso guidato non abbia fatto niente. Si dice cosa è successo e si
      // lascia la porta aperta.
      if (!a.ok) {
        setErr(`Ad creata, ma le scene non sono partite: ${a.error ?? "motivo non dichiarato"}`);
        setCreata(p.id); setBusy(false); setFase(null);
        return;
      }
      // Alla prova: qui il materiale è già stato bloccato passo per passo, ma
      // la prima scena è il primo posto in cui si vede tutto insieme —
      // volto, set, inquadratura e regia nella stessa immagine.
      setProva(p.id); setBusy(false); setFase(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  const ok1 = modo === "singolo"
    ? idOspite !== "" && voceFuoriCampo !== ""
    : idConduce !== "" && idOspite !== "" && idConduce !== idOspite;
  /** C'è già almeno un'immagine pagata in questo formato: cambiarlo adesso la
   *  renderebbe inutile, e lo scopriresti in montaggio. */
  const girato = !!(luogoUrl || frameConduce || frameOspite || lookConduce || lookOspite);
  /** Il percorso e' in cammino: da qui il modo non si cambia con un clic. */
  const inCammino = passo > 1 || girato || idOspite !== "" || idConduce !== "" || voceFuoriCampo !== "";

  // Cambiare modo a meta' strada non e' una modifica: e' un'altra ad. Le
  // camere, la voce fuori campo, il copione letto valgono per UN modo, e
  // tenerli dopo il cambio produce un'intervista con un conduttore che non
  // esiste piu' o una camera per una persona che non e' in campo. Quindi:
  // le card si spengono, e chi clicca comunque sceglie di ricominciare —
  // sapendo che le prove gia' generate restano in libreria, non si buttano.
  function cambiaModo(nuovo: typeof modo) {
    if (nuovo === modo) return;
    if (inCammino) {
      const cosa = [
        (idOspite || idConduce || voceFuoriCampo) ? "i protagonisti" : "",
        luogoUrl ? "il set" : "",
        (frameConduce || frameOspite || lookConduce || lookOspite) ? "le inquadrature e i look scelti" : "",
        (testo || battute.length) ? "il copione letto" : "",
      ].filter(Boolean).join(", ");
      const ok = window.confirm(
        `Cambiare modo vuol dire ricominciare da capo: si azzerano ${cosa || "le scelte fatte"}.\n\n`
        + "Le prove gia' generate non si buttano — restano nella libreria — ma per quest'ad si riparte dal passo 1.\n\nRicomincio?",
      );
      if (!ok) return;
    }
    setModo(nuovo);
    setPasso(1);
    setIdConduce(""); setIdOspite(""); setVoceFuoriCampo("");
    setAspettoConduce(""); setAspettoOspite(""); setLookConduce(null); setLookOspite(null); setFoto({});
    setLuogoDesc(""); setLuogoUrl(null); setLuogoId(null); setAngoliLuogo({});
    setFrameConduce(null); setFrameOspite(null); setProve({});
    setTesto(""); setBattute([]); setAvvisi([]); setVia(null); setStruttura([]); setRifUrl(null);
    setAttesa(null); setFase(null); setErr(null); setBozzaNota(null);
  }
  /** Chi non entra mai in campo: nel modo singolo il conduttore è solo una
   *  voce, e tutto ciò che riguarda il suo aspetto è un'immagine pagata per
   *  qualcuno che non si vedrà. */
  const soloVoce = (ruolo: "conduce" | "ospite") => modo === "singolo" && ruolo === "conduce";
  const ok2 = !!luogoUrl;
  // In modalità singola la seconda camera non esiste: chiederla sarebbe una
  // clip pagata per una persona che non entra mai in campo.
  const ok3 = modo === "singolo" ? !!frameOspite : (!!frameConduce && !!frameOspite);
  const ok4 = battute.length > 0;
  const puoi = (n: number) => n === 1 || (n === 2 && ok1) || (n === 3 && ok1 && ok2) || (n === 4 && ok3) || (n === 5 && ok4);

  if (prova !== null) {
    return (
      <div className="pgd">
        <div className="pgd-head">
          <h1>🎙 {nome.trim() || "La tua ad"}</h1>
          <p>Il materiale l&apos;hai bloccato passo per passo; questa è la prima volta che si vede
            tutto insieme — volto, set, inquadratura e regia nella stessa immagine.</p>
        </div>
        <ProvaPilota
          progettoId={prova} titolo={nome.trim() || "Podcast"}
          scene={battute.length} costoClip={costoClip} costoImg={costoImg}
        />
      </div>
    );
  }

  return (
    <div className="pgd">
      <div className="pgd-head">
        <h1>🎙 Conversazione podcast</h1>
        <p>Il formato più facile da rovinare: due persone, un posto solo, e ogni clip deve sembrare girata nello stesso minuto delle altre. Qui il materiale si blocca prima delle parole.</p>
      </div>

      <div className="pgd-modi" role="radiogroup" aria-label="Come è fatta la conversazione">
        {([
          { id: "singolo", eti: "Uno in campo", sub: "Si vede solo l'ospite; le domande sono voce fuori campo. Una camera sola, meno clip da pagare." },
          { id: "conversazione", eti: "Due in campo", sub: "Due camere fisse, si stacca da uno all'altro. Stesso luogo, stessi vestiti, stessa inquadratura." },
          { id: "conversazione_broll", eti: "Due + b-roll", sub: "Come sopra, e ogni indicazione del copione diventa un inserto muto da montare sopra il parlato." },
        ] as const).map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={modo === m.id}
            className={`pgd-modo ${modo === m.id ? "on" : ""} ${inCammino && modo !== m.id ? "spento" : ""}`}
            title={inCammino && modo !== m.id ? "Cambiare modo ricomincia da capo" : undefined}
            onClick={() => cambiaModo(m.id)}>
            <b>{m.eti}</b><em>{m.sub}</em>
          </button>
        ))}
      </div>
      {inCammino && (
        <p className="pgd-modi-nota">
          Il modo e' fissato per quest&apos;ad: le camere, la voce e il copione valgono per questo modo.
          Cliccarne un altro ricomincia dal passo 1 (le prove generate restano in libreria).
        </p>
      )}

      <div className="pgd-passi" role="tablist">
        {passiPer(modo === "singolo").map((p) => (
          <button key={p.n} type="button" role="tab" aria-selected={passo === p.n}
            className={`pgd-passo ${passo === p.n ? "on" : ""} ${passo > p.n ? "fatto" : ""}`}
            disabled={!puoi(p.n)}
            onClick={() => puoi(p.n) && setPasso(p.n as 1 | 2 | 3 | 4 | 5)}>
            <span className="pgd-n">{passo > p.n ? "✓" : p.n}</span> {p.eti}
          </button>
        ))}
      </div>
      <p className="pgd-guida">{passiPer(modo === "singolo")[passo - 1].guida}</p>

      {/* Le due luci giravano intorno a QUESTO blocco, che è alto quanto la
          pagina: a quella misura i due archi del gradiente si leggono come
          due poligoni che attraversano lo schermo, non come un bordo. Un
          effetto pensato per una barra non regge una tela — è stato spostato
          dove la sua misura è giusta, il campo del prompt in /studio/genera. */}
      <div className={`pgd-corpo ${attesa || busy ? "in-corsa" : ""}`}>
        {passo === 1 && (
          <div className="pgd-due">
            {(["conduce", "ospite"] as const).map((ruolo) => {
              const id = ruolo === "conduce" ? idConduce : idOspite;
              const setId = ruolo === "conduce" ? setIdConduce : setIdOspite;
              const asp = ruolo === "conduce" ? aspettoConduce : aspettoOspite;
              const setAsp = ruolo === "conduce" ? setAspettoConduce : setAspettoOspite;
              const av = lista.find((a) => String(a.id) === id);
              return (
                <div className={`pgd-card ${soloVoce(ruolo) ? "solo-voce" : ""}`} key={ruolo}>
                  <b>{ruolo === "conduce" ? "🎤 Chi conduce" : "💬 Chi risponde"}</b>
                  <em>
                    {ruolo === "conduce"
                      ? (modo === "singolo"
                        ? "Fa le domande fuori campo: non si vede mai. Di lui serve solo la VOCE."
                        : "Fa le domande, apre e chiude.")
                      : "L'esperto: è il volto che vende."}
                  </em>
                  {/* Chi conduce fuori campo NON e' una persona: e' una voce.
                      Niente volto, niente foto, niente avatar da creare —
                      niente di tutto questo finirebbe in una clip. */}
                  {soloVoce(ruolo) && (
                    <div className="pgd-voce pgd-voce-sola">
                      <select value={voceFuoriCampo} disabled={busy || voci.length === 0}
                        onChange={(e) => setVoceFuoriCampo(e.target.value)}>
                        <option value="">{voci.length ? "🔊 La voce che fa le domande" : "🔊 Voci: collega ElevenLabs"}</option>
                        {voci.map((x) => <option key={x.voice_id} value={x.voice_id}>{x.name}{x.category === "cloned" ? " · clone" : ""}</option>)}
                      </select>
                      {voceFuoriCampo && voci.find((x) => x.voice_id === voceFuoriCampo)?.preview_url && (
                        <button className="pgd-link" type="button"
                          onClick={() => { const u = voci.find((x) => x.voice_id === voceFuoriCampo)?.preview_url; if (u) void new Audio(u).play(); }}>
                          ▶ Ascolta
                        </button>
                      )}
                    </div>
                  )}
                  {/* Il volto si sceglie guardandolo: in un podcast a due, i
                      due volti sono la scelta che decide l'ad — e da una
                      tendina di nomi non si vede se si somigliano. */}
                  {!soloVoce(ruolo) && (
                  <button type="button" className="pgd-volto" onClick={() => setPicker(ruolo)}>
                    {av?.reference_urls?.[0]
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={av.reference_urls[0]} alt="" />
                      : <span className="pgd-volto-v">👤</span>}
                    <span>{av ? av.name : "Scegli un avatar…"}</span>
                    <em>{av ? "cambia" : "scegli"}</em>
                  </button>
                  )}
                  {/* Se il protagonista non esiste ancora si crea qui, e la
                      faccia arriva da una descrizione o da una foto: senza
                      riferimenti l'avatar cambia volto a ogni clip. */}
                  {soloVoce(ruolo) ? null : nuovo !== ruolo ? (
                    <button className="pgd-link" type="button" onClick={() => { setNuovo(ruolo); setNuovoNome(""); setNuovaDesc(""); }}>
                      ＋ Non c&apos;è: crealo adesso
                    </button>
                  ) : (
                    <div className="pgd-nuovo">
                      <input value={nuovoNome} onChange={(e) => setNuovoNome(e.target.value)} placeholder="Nome del personaggio" />
                      <textarea rows={2} value={nuovaDesc} onChange={(e) => setNuovaDesc(e.target.value)}
                        placeholder="Chi è: età, corporatura, capelli, come si veste, che aria ha. Serve a generare il volto — o lascia vuoto se carichi una foto." />
                      <div className="pgd-azioni">
                        <button className="tk-btn" type="button" disabled={busy}
                          onClick={() => creaAvatar(ruolo, "descrizione")}>✦ Crea dalla descrizione</button>
                        <label className="pgd-carica">
                          Crea da una foto
                          <input type="file" accept="image/*" hidden disabled={busy}
                            onChange={(e) => { const f = e.target.files?.[0]; if (f) creaAvatar(ruolo, "foto", f); e.target.value = ""; }} />
                        </label>
                        <button className="pgd-link" type="button" onClick={() => setNuovo(null)}>Annulla</button>
                      </div>
                    </div>
                  )}
                  {/* La voce: si assegna all'avatar, quindi vale anche per le
                      prossime ads. Due volti con la stessa voce sono una
                      persona sola, e si sente al primo stacco. */}
                  {!soloVoce(ruolo) && av && (
                    <div className="pgd-voce">
                      <select value={av.voice_id ?? ""} disabled={busy || voci.length === 0}
                        onChange={(e) => e.target.value && assegnaVoce(av.id, e.target.value)}>
                        <option value="">{voci.length ? "🔊 Voce — scegline una" : "🔊 Voci: collega ElevenLabs"}</option>
                        {voci.map((x) => <option key={x.voice_id} value={x.voice_id}>{x.name}{x.category === "cloned" ? " · clone" : ""}</option>)}
                      </select>
                      {av.voice_id && voci.find((x) => x.voice_id === av.voice_id)?.preview_url && (
                        <button className="pgd-link" type="button"
                          onClick={() => { const u = voci.find((x) => x.voice_id === av.voice_id)?.preview_url; if (u) void new Audio(u).play(); }}>
                          ▶ Ascolta
                        </button>
                      )}
                    </div>
                  )}
                  {!soloVoce(ruolo) && av && !av.reference_urls?.length && (
                    <p className="pgd-warn">Questo avatar non ha foto di riferimento: il volto cambierà da una clip all&apos;altra. Generane un ritratto dalla libreria avatar prima di continuare.</p>
                  )}
                  {!soloVoce(ruolo) && av?.reference_urls?.length ? (<>
                    <span className="pgd-eti">
                      Quali foto usare <em>{(foto[ruolo] ?? []).length ? `${(foto[ruolo] ?? []).length}/2 scelte` : "tutte"}</em>
                    </span>
                    <div className="pgd-foto">
                      {[...(av.reference_urls ?? []), ...(foto[ruolo] ?? [])]
                        .filter((u, i, a) => a.indexOf(u) === i).slice(0, 8).map((u) => {
                          const on = (foto[ruolo] ?? []).includes(u);
                          return (
                            <button type="button" key={u} className={`pgd-foto-b ${on ? "on" : ""}`}
                              title={on ? "tolta dalla scelta" : "usa questa foto"}
                              onClick={() => setFoto((f) => {
                                const ora = f[ruolo] ?? [];
                                // Al massimo due: la terza scalza la più vecchia
                                // invece di rifiutare il clic in silenzio.
                                const nuove = ora.includes(u) ? ora.filter((x) => x !== u) : [...ora, u].slice(-2);
                                return { ...f, [ruolo]: nuove };
                              })}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={u} alt="" />
                            </button>
                          );
                        })}
                      <label className="pgd-foto-add" title="carica un'altra foto solo per quest'ad">
                        ＋
                        <input type="file" accept="image/*" hidden disabled={busy}
                          onChange={async (e) => {
                            const f = e.target.files?.[0]; e.target.value = "";
                            if (!f) return;
                            setBusy(true); setErr(null);
                            try {
                              const firma = await (await fetch("/api/studio/upload", {
                                method: "POST", headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ azione: "firma", nome: f.name }),
                              })).json();
                              if (!firma.ok) throw new Error(firma.error);
                              const up = await fetch(firma.url, { method: "PUT", body: f, headers: { "Content-Type": f.type || "image/jpeg" } });
                              if (!up.ok) throw new Error(`upload HTTP ${up.status}`);
                              const pub = await (await fetch("/api/studio/upload", {
                                method: "POST", headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ azione: "url_pubblico", path: firma.path }),
                              })).json();
                              if (!pub.ok) throw new Error(pub.error);
                              setFoto((x) => ({ ...x, [ruolo]: [...(x[ruolo] ?? []), pub.url].slice(-2) }));
                            } catch (e2) {
                              setErr(e2 instanceof Error ? e2.message : String(e2));
                            } finally { setBusy(false); }
                          }} />
                      </label>
                    </div>
                    <p className="pgd-nota">Vuoto = tutte le sue foto. Sceglierne una o due dà una faccia più definita: allegandone sei, il modello ne fa una media.</p>
                  </>) : null}
                  {/* Tutto ciò che riguarda l'ASPETTO sparisce per chi non
                      entra in campo: nel modo singolo del conduttore serve
                      solo la voce, e chiedergli i vestiti è far compilare un
                      campo che non finirà in nessuna immagine. */}
                  {!soloVoce(ruolo) ? (
                    <>
                    <select className="sb-mani" value="" onChange={(e) => { const v = VESTIARI.find((x) => x.id === e.target.value); if (v) setAsp(v.prompt); }}>
                      <option value="">👔 Vestiario standard…</option>
                      {VESTIARI.map((v) => <option key={v.id} value={v.id}>{v.nome} — {v.quando}</option>)}
                    </select>
                    <textarea rows={2} value={asp} onChange={(e) => setAsp(e.target.value)}
                      placeholder="Com'è vestito: «maglione blu a collo alto, orologio nero» — resta identico in tutte le clip" />
                    </>
                  ) : (
                    <p className="pgd-nota">
                      Le domande si sentono e non si vedono: la clip mostra chi risponde che ascolta.
                      Vestiti, foto e inquadratura non servono.
                    </p>
                  )}
                  {/* Le tre strade del look: descriverlo (sopra), generarlo o
                      caricarne una foto. Le ultime due producono un
                      RIFERIMENTO, che è l'unica cosa che tiene il vestiario
                      fra due generazioni che non si ricordano fra loro. */}
                  <div className="pgd-azioni">
                    {/* Nel modo singolo il conduttore non entra MAI in campo:
                        generargli un look è pagare un'immagine di una persona
                        che non si vedrà. Il bottone sparisce, e al suo posto
                        si dice perché — un tasto disabilitato senza spiegazione
                        fa cercare l'errore altrove. */}
                    {!soloVoce(ruolo) && (
                      <button className="tk-btn" type="button" disabled={busy || attesa !== null || !id}
                        onClick={() => genera(`look-${ruolo}` as Cosa)}>
                        {attesa === `look-${ruolo}` ? "Genero il look…" : "✦ Genera il look"}
                        {costoImg > 0 && <i className="pgd-prezzo">{eur(costoImg)}</i>}
                      </button>
                    )}
                    {!soloVoce(ruolo) && (
                    <label className="pgd-carica">
                      Carica una foto
                      <input type="file" accept="image/*" hidden disabled={busy}
                        onChange={(e) => { const f = e.target.files?.[0]; if (f) caricaLook(ruolo, f); e.target.value = ""; }} />
                    </label>
                    )}
                  </div>
                  {/* Le prove del look: il riquadro che pulsa mentre arriva,
                      e da ogni prova finita le quattro cose che si fanno
                      davvero — usala, correggila, un'altra copia, toglila. */}
                  {!soloVoce(ruolo) && (
                    <ProveGenerate
                      etichetta="look"
                      prove={prove[`look-${ruolo}`] ?? []}
                      scelta={ruolo === "conduce" ? lookConduce : lookOspite}
                      generando={attesa === `look-${ruolo}`}
                      costo={costoImg > 0 ? eur(costoImg) : undefined}
                      onScegli={(u) => (ruolo === "conduce" ? setLookConduce(u) : setLookOspite(u))}
                      onModifica={(_u, corr) => {
                        // La correzione entra nell'aspetto: e' la stessa
                        // strada del look, con una riga in piu'.
                        setAsp(`${asp.trim() ? asp.trim() + ". " : ""}${corr}`);
                        void genera(`look-${ruolo}` as Cosa);
                      }}
                      onAncora={() => void genera(`look-${ruolo}` as Cosa)}
                      onTogli={(u) => {
                        setProve((pv) => ({ ...pv, [`look-${ruolo}`]: (pv[`look-${ruolo}`] ?? []).filter((x) => x !== u) }));
                        if ((ruolo === "conduce" ? lookConduce : lookOspite) === u) {
                          if (ruolo === "conduce") setLookConduce(null); else setLookOspite(null);
                        }
                      }}
                    />
                  )}
                </div>
              );
            })}
            {modo !== "singolo" && idConduce !== "" && idConduce === idOspite && (
              <p className="pgd-warn">Sono la stessa persona: un&apos;intervista con un avatar solo è qualcuno che si risponde da solo, e si vede al primo stacco.</p>
            )}
            {/* Il cast vocale: due volti con la stessa voce è lo stesso errore
                dei due volti uguali, ma sull'audio — e si sente al primo
                stacco, dopo aver pagato tutte le clip. */}
            {modo !== "singolo" && ok1 && avatarConduce?.voice_id && avatarOspite?.voice_id && avatarConduce.voice_id === avatarOspite.voice_id && (
              <p className="pgd-warn">I due hanno la <b>stessa voce</b>: l&apos;intervista suonerà come una persona sola. Cambiane una dalla libreria avatar.</p>
            )}
            {modo !== "singolo" && ok1 && (!avatarConduce?.voice_id || !avatarOspite?.voice_id) && (
              <p className="pgd-warn">
                {!avatarConduce?.voice_id && !avatarOspite?.voice_id
                  ? "Nessuno dei due ha una voce assegnata: parleranno entrambi con la voce del progetto, cioè la stessa."
                  : `${!avatarConduce?.voice_id ? nomeDi(idConduce) : nomeDi(idOspite)} non ha una voce assegnata: prenderà quella del progetto. Assegnagliela dalla libreria avatar per tenere il cast separato.`}
              </p>
            )}
            {/* Il formato sta QUI e non alla fine, ed è la correzione di un
                errore che costava davvero: da qui in poi si generano il set,
                i due look e le due inquadrature — cinque immagini — tutte nel
                formato scelto. Sceglierlo all'ultimo passo voleva dire pagarle
                verticali e poi montare un'ad quadrata. Quando la prima è stata
                generata si blocca. */}
            <label className="pgd-riga pgd-largo">
              <span>Formato dell&apos;ad</span>
              <select value={formato} disabled={girato}
                onChange={(e) => setFormato(e.target.value)}
                title={girato ? "C'è già materiale generato in questo formato" : "Vale per tutte le immagini di questa ad"}>
                <option value="9:16">9:16 verticale (Reels, TikTok)</option>
                <option value="1:1">1:1 quadrato</option>
                <option value="16:9">16:9 orizzontale</option>
              </select>
              {girato && <em>bloccato: c&apos;è già materiale in {formato}</em>}
            </label>
          </div>
        )}

        {passo === 2 && (
          <div className="pgd-gen">
            {luoghi.length > 0 && (
              <>
                <p className="pgd-nota"><b>Hai già dei luoghi bloccati.</b> Riusarne uno costa zero ed è l&apos;unico modo di girare due ads nello stesso posto davvero.</p>
                <div className="pgd-prove">
                  {luoghi.filter((l) => l.reference_urls?.length).map((l) => (
                    <button key={l.id} type="button" className={`pgd-prova ${luogoId === l.id ? "on" : ""}`}
                      title={l.name}
                      onClick={() => { setLuogoId(l.id); setLuogoUrl(l.reference_urls[0]); setLuogoDesc(l.name); setAngoliLuogo(Object.fromEntries((l.angolazioni ?? []).map((a) => [a.angolo, a.url]))); }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={l.reference_urls[0]} alt={l.name} />
                    </button>
                  ))}
                </div>
              </>
            )}
            <textarea rows={3} value={luogoDesc} onChange={(e) => { setLuogoDesc(e.target.value); setLuogoId(null); setAngoliLuogo({}); }}
              placeholder="Dove siete: «studio caldo, due poltrone, microfoni a braccio, libreria dietro, luce morbida di lato». Vuoto = uno studio podcast standard." />
            <div className="pgd-azioni">
              {/* Il prezzo sta SUL bottone che spende, non in fondo alla
                  pagina: è lì che si decide. */}
              <button className="sb-all" type="button" disabled={busy || attesa !== null} onClick={() => genera("luogo")}>
                {attesa === "luogo" ? "Genero il set…" : luogoUrl ? "↻ Rigenera il set" : "✦ Genera il set"}
                {costoImg > 0 && <i className="pgd-prezzo">{eur(costoImg)}</i>}
              </button>
              {luogoUrl && <span className="pgd-ok">Set pronto — entra in ogni generazione di questa ad.</span>}
            </div>
            {luogoUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img className="pgd-anteprima" src={luogoUrl} alt="Il set" />
            )}
            <ProveGenerate
              etichetta="set"
              prove={prove.luogo ?? []}
              scelta={luogoUrl}
              generando={attesa === "luogo"}
              costo={costoImg > 0 ? eur(costoImg) : undefined}
              onScegli={(u) => { setLuogoUrl(u); setLuogoId(null); }}
              onModifica={(_u, corr) => { setLuogoDesc((d) => `${d.trim() ? d.trim() + ". " : ""}${corr}`); setLuogoId(null); void genera("luogo"); }}
              onAncora={() => void genera("luogo")}
              onTogli={(u) => { setProve((pv) => ({ ...pv, luogo: (pv.luogo ?? []).filter((x) => x !== u) })); if (luogoUrl === u) setLuogoUrl(null); }}
            />
            <p className="pgd-nota">Il set si genera <b>vuoto</b>, senza persone: una foto con qualcuno dentro diventa un riferimento ambiguo e il modello copia anche lui — le due inquadrature nascerebbero con la stessa faccia in due punti diversi.</p>
          </div>
        )}

        {passo === 3 && (
          <div className="pgd-due">
            {(modo === "singolo" ? (["ospite"] as const) : (["ospite", "conduce"] as const)).map((ruolo) => {
              const url = ruolo === "conduce" ? frameConduce : frameOspite;
              const chi = ruolo === "conduce" ? avatarConduce : avatarOspite;
              return (
                <div className="pgd-card" key={ruolo}>
                  <b>{ruolo === "conduce" ? "Camera 2 — chi conduce" : "Camera 1 — chi risponde"}</b>
                  <em>
                    {chi?.name ?? "—"}: seduto in quel set, mezzo busto, microfono in basso.
                    {ruolo === "conduce"
                      ? " Guarda a DESTRA, sta a sinistra: il set e' visto dall'altro lato, specchiato."
                      : " Guarda a SINISTRA, sta a destra: il set com'e'."}
                  </em>
                  {url
                    /* eslint-disable-next-line @next/next/no-img-element */
                    ? <img className="pgd-anteprima" src={url} alt="" />
                    : <div className="pgd-vuoto">Non ancora generata</div>}
                  <button className="tk-btn" type="button" disabled={busy || attesa !== null || !luogoUrl}
                    onClick={() => genera(ruolo)}>
                    {attesa === ruolo ? "Genero…" : url ? "↻ Un'altra prova" : "✦ Genera l'inquadratura"}
                    {costoImg > 0 && <i className="pgd-prezzo">{eur(costoImg)}</i>}
                  </button>
                  {/* Lo stesso prompt si puo' rigenerare quante volte serve
                      («un'altra copia»): e' deterministico per ruolo, quindi
                      ogni copia cambia solo cio' che il modello interpreta,
                      non la direzione dello sguardo ne' il lato del set. */}
                  <ProveGenerate
                    etichetta="inquadratura"
                    prove={prove[ruolo] ?? []}
                    scelta={url}
                    generando={attesa === ruolo}
                    costo={costoImg > 0 ? eur(costoImg) : undefined}
                    onScegli={(u) => (ruolo === "conduce" ? setFrameConduce(u) : setFrameOspite(u))}
                    onModifica={(_u, corr) => {
                      const setAsp = ruolo === "conduce" ? setAspettoConduce : setAspettoOspite;
                      setAsp((a) => `${a.trim() ? a.trim() + ". " : ""}${corr}`);
                      void genera(ruolo);
                    }}
                    onAncora={() => void genera(ruolo)}
                    onTogli={(u) => {
                      setProve((pv) => ({ ...pv, [ruolo]: (pv[ruolo] ?? []).filter((x) => x !== u) }));
                      if (url === u) { if (ruolo === "conduce") setFrameConduce(null); else setFrameOspite(null); }
                    }}
                  />
                </div>
              );
            })}
            <p className="pgd-nota">Le foto dell&apos;avatar tengono il volto, il set tiene la stanza: vanno allegati <b>insieme</b>, o esce la faccia giusta in un&apos;altra stanza. Ogni clip di quella persona partirà da questo fotogramma.</p>
          </div>
        )}

        {passo === 4 && (
          <div className="pgd-gen">
            {/* Tre ingressi, e la differenza e' cosa deve fare il sistema:
                col TUO copione legge solo chi parla; con uno RAW separa il
                parlato dalla regia («(mostra il bite)», «B-ROLL: …») e la
                tiene come indicazione; con un RIFERIMENTO trascrive l'ad,
                ne legge la struttura e la ripropone per il brand — stessa
                architettura, casa nostra. */}
            <div className="pgd-fonte">
              {([
                ["tuo", "Il tuo copione", "Gia' scritto, una battuta per riga. Si legge chi parla."],
                ["raw", "Copione raw con indicazioni", "Con dentro regia, scene, b-roll. Il parlato resta verbatim, la regia diventa indicazione."],
                ["riferimento", "Un'ad di riferimento", "Carichi il video: si trascrive, si legge come e' costruita, e si ripropone per il tuo brand parte per parte."],
              ] as const).map(([id, t, d]) => (
                <button key={id} type="button" className={`pgd-fonte-b ${fonte === id ? "on" : ""}`} onClick={() => setFonte(id)}>
                  <b>{t}</b><em>{d}</em>
                </button>
              ))}
            </div>

            {fonte === "riferimento" && (
              <div className="pgd-azioni">
                <label className="pgd-carica">
                  {rifUrl ? "↻ Un altro video" : "Carica il video dell'ad"}
                  <input type="file" accept="video/*" hidden disabled={busy}
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) void caricaRiferimento(f); e.target.value = ""; }} />
                </label>
                <button className="sb-all" type="button" disabled={busy || !rifUrl} onClick={daRiferimento}>
                  {busy ? (fase ?? "…") : "✦ Trascrivi e riproponi per il brand"}
                </button>
                {rifUrl && !busy && <span className="pgd-ok">Video caricato.</span>}
              </div>
            )}
            {fonte === "riferimento" && struttura.length > 0 && (
              <div className="pgd-struttura">
                <b>Come e' costruita l'ad di riferimento — e cosa e' diventata qui</b>
                {struttura.map((x, i) => (
                  <li key={i}><b>{x.parte}</b> · {x.cosa_fa}{x.come ? ` · ${x.come}` : ""}{x.peso ? ` · ${x.peso}` : ""}</li>
                ))}
              </div>
            )}

            {/* Riscrivere il copione butta la lettura: creare l'ad con le
                battute di un testo che non esiste più è il modo di ritrovarsi
                un'intervista che nessuno ha scritto. */}
            <textarea rows={10} value={testo}
              onChange={(e) => { setTesto(e.target.value); if (battute.length) { setBattute([]); setVia(null); setAvvisi([]); } }}
              placeholder={`Incolla il copione. Se dice chi parla è meglio:\n\n${nomeConduce() || "Giulia"}: Partiamo dall'inizio — perché succede?\n${nomeDi(idOspite) || "Marco"}: Perché la mandibola scivola indietro…`} />
            <div className="pgd-azioni">
              <button className="sb-all" type="button" disabled={busy || !testo.trim()}
                onClick={fonte === "raw" ? daRaw : interpreta}>
                {busy ? (fase ?? "Leggo…") : fonte === "raw" ? "✦ Separa parlato e regia" : "✦ Leggi chi parla"}
              </button>
              {via && (
                <span className="pgd-ok">
                  {via === "lettura" ? "Letto dal copione: attribuzione certa." : "Dedotto da Claude: ricontrolla i turni qui sotto."}
                </span>
              )}
            </div>
            {avvisi.map((a, i) => <p className="pgd-warn" key={i}>{a}</p>)}
            {battute.length > 0 && (
              <div className="pgd-turni">
                {battute.map((b, i) => (
                  <div className={`pgd-turno ${b.ruolo}`} key={i}>
                    <button type="button" className="pgd-chi" onClick={() => inverti(i)}
                      title="Cambia chi parla">
                      {b.ruolo === "conduce" ? `🎤 ${nomeConduce() || "Conduce"}` : `💬 ${nomeDi(idOspite) || "Ospite"}`}
                    </button>
                    <p>{b.speech}</p>
                    <span className="pgd-sec">{b.durata}s{b.spezzata ? " · pezzo" : ""}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {passo === 5 && (
          <div className="pgd-gen">
            <input value={nome} onChange={(e) => setNome(e.target.value)}
              placeholder={`Nome dell'ad (es. Podcast — ${nomeDi(idOspite) || "l'intervista"})`} />

            {/* Lingua e mercato: due cose diverse. Si gira nella lingua che
                il motore rende meglio, e si vende dove si vende — valuta,
                prezzi e riferimenti restano del mercato. */}
            <div className="pgd-fields">
              <select value={linguaAd} onChange={(e) => setLinguaAd(e.target.value)}
                title="In che lingua PARLANO le clip">
                <option value="">🗣 {linguaBrand ? `— del brand: ${nomeLingua(linguaBrand)}` : "Lingua parlata — quella del brand"}</option>
                {LINGUE.map((l) => <option key={l.id} value={l.id}>🗣 {l.bandiera} {l.nome}</option>)}
              </select>
              <select value={mercato} onChange={(e) => setMercato(e.target.value)}
                title="A CHI si vende: valuta e riferimenti restano suoi anche se la lingua è un'altra">
                <option value="">🎯 Mercato — come la lingua</option>
                {LINGUE.map((l) => <option key={l.id} value={l.id}>🎯 {l.bandiera} {l.nome}</option>)}
              </select>
            </div>
            {linguaAd && mercato && linguaAd !== mercato && (
              <p className="pgd-nota">
                Le clip parlano {LINGUE.find((l) => l.id === linguaAd)?.nome ?? linguaAd}, ma valuta, prezzi e
                riferimenti restano del mercato {LINGUE.find((l) => l.id === mercato)?.nome ?? mercato}: è la
                strada del doppiaggio — si gira dove rende meglio, poi si ridoppia.
              </p>
            )}
            <div className="pgd-riepilogo">
              <div><b>{battute.length}</b><span>clip</span></div>
              <div><b>{battute.reduce((t, b) => t + b.durata, 0)}s</b><span>durata</span></div>
              <div><b>{battute.filter((b) => b.ruolo === "conduce").length}</b><span>domande</span></div>
              <div><b>{battute.filter((b) => b.ruolo === "ospite").length}</b><span>risposte</span></div>
            </div>
            <p className="pgd-nota">Adesso nascono solo le <b>scene</b>: testo, regia, volto e fotogramma di partenza. Nessun frame e nessuna clip vengono pagati — si rivede tutto nello Storyboard e si genera da lì.</p>
            <button className="sb-all" type="button" disabled={busy || !ok4} onClick={crea}>
              {busy ? (fase ?? "Creo…") : "✦ Crea l'ad e vai allo Storyboard"}
            </button>
          </div>
        )}

        {err && <p className="pgd-err">{err}</p>}
        {creata !== null && (
          <p className="pgd-nota">
            <a className="pgd-link" href={`/studio/${creata}`}>Apri l&apos;ad comunque →</a>
            {" "}Le scene si scrivono a mano nello Storyboard, e il materiale già fatto resta.
          </p>
        )}
      </div>

      <div className="pgd-piede">
        {/* La bozza si salva a mano e si ritrova sotto «Le tue ads»: set e
            inquadrature sono gia' pagati, e chiudere la scheda non deve
            costare una seconda generazione. */}
        <span className="pgd-bozza">
          <button className="tk-btn" type="button" disabled={busy} onClick={() => void salvaBozza(false)}>
            💾 {bozzaId ? "Aggiorna la bozza" : "Salva come bozza"}
          </button>
          {bozzaNota && <em>{bozzaNota}</em>}
        </span>
        {passo > 1 && <button className="tk-btn" type="button" onClick={() => setPasso((p) => (p - 1) as 1 | 2 | 3 | 4 | 5)}>← Indietro</button>}
        {passo < 5 && (
          <button className="sb-all" type="button" disabled={!puoi(passo + 1)}
            onClick={() => setPasso((p) => (p + 1) as 1 | 2 | 3 | 4 | 5)}
            title={!puoi(passo + 1) ? "Completa questa tappa: serve per la continuità delle clip" : undefined}>
            Avanti →
          </button>
        )}
      </div>

      {picker && (
        <AvatarPicker
          avatars={lista}
          scelto={Number(picker === "conduce" ? idConduce : idOspite) || null}
          titolo={picker === "conduce" ? "Chi conduce" : "Chi risponde"}
          nota="le sue foto entrano in ogni clip: quello che scegli è quello che uscirà"
          onScegli={(id) => {
            (picker === "conduce" ? setIdConduce : setIdOspite)(id ? String(id) : "");
            setNuovo(null);
          }}
          onCreato={() => void ricaricaAvatar()}
          onChiudi={() => setPicker(null)}
        />
      )}
    </div>
  );
}
