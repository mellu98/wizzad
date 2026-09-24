import { FLOWS, sezioniDelFlow, durataFlow } from "@/lib/studio/flows";
import { PIANI, ARCHI, angoliDelPiano, strati } from "@/lib/studio/angoli";
import FrameworkGallery from "@/components/FrameworkGallery";
import Link from "next/link";
import ModelliGallery from "@/components/ModelliGallery";
import { tradutt } from "@/lib/i18n/attiva";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { linguaBrand } from "@/lib/lingua-attiva";
import { vetrina, oltreIlTetto, unisci, tettiDelPiano } from "@/lib/studio/modelli";
import type { Modello } from "@/lib/studio/modelli";
import Testata from "@/components/Testata";

export const dynamic = "force-dynamic";

export const metadata = { title: "Framework — Studio" };

// La libreria dei framework: i flow che hanno già venduto, esposti come base
// di partenza. Non sono template estetici — sono l'ordine in cui le
// informazioni devono arrivare perché qualcuno compri, e ognuno viene da una
// campagna reale col suo risultato scritto sopra.
//
// La pagina non calcola niente: il catalogo sta in lib/studio/flows.ts, qui
// si risolve ogni flow nelle sue sezioni e si passa tutto alla galleria.

export default async function FrameworkPage({ searchParams }: { searchParams: Promise<{ angolo?: string }> }) {
  // L'angolo scelto in home («Scrivi l'ad →») arriva nell'indirizzo e riempie il campo.
  const angoloIniziale = String((await searchParams).angolo ?? "").slice(0, 400);
  const t = await tradutt();
  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();

  // Le card: prima quello da cui si parte davvero — un video che ha già
  // funzionato — e sotto le strutture astratte per chi sa già cosa vuole.
  const campi = "id, brand, tipo, nome, descrizione, video_url, cover_url, fonte, flow, durata_s, tag, attivo, sort";
  const [piattaformaR, brandR, accR, linguaDelBrand] = await Promise.all([
    supabase.from("studio_modelli").select(campi).is("brand", null),
    supabase.from("studio_modelli").select(campi).eq("brand", BRAND),
    supabase.from("accounts").select("plan").eq("brand", BRAND).maybeSingle(),
    linguaBrand(BRAND),
  ]);
  const tutti = unisci((piattaformaR.data as Modello[]) ?? [], (brandR.data as Modello[]) ?? []);
  const piano = (accR.data as { plan: string | null } | null)?.plan ?? null;
  const pianoR = piano
    ? await supabase.from("billing_plans").select("max_modelli_organici, max_modelli_ads").eq("slug", piano).maybeSingle()
    : { data: null };
  const tetti = tettiDelPiano(pianoR.data as { max_modelli_organici: number | null; max_modelli_ads: number | null } | null);

  const framework = FLOWS.map((f) => ({
    id: f.id, nome: f.nome, fonte: f.fonte, quando: f.quando,
    durata: durataFlow(f.id),
    sezioni: sezioniDelFlow(f.id).map((s) => ({
      label: s.label, obiettivo: s.obiettivo,
      durata: s.durata * (s.scene ?? 1), battute: s.scene ?? 1,
    })),
  }));

  return (
    <>
      <Testata titolo={t("Framework")} aiuto={<><b>{t("La struttura prima della creatività")}</b>{" — "}{t("Modelli che hanno già funzionato — contenuti organici e ads — da rifare col tuo prodotto e le tue parole. Guardi il video, scegli, e il progetto nasce con la struttura giusta: il copy poi viene dalla tua Bibbia, non da quella di chi l'ha girato.")}</>} />

      <ModelliGallery
        organici={vetrina(tutti, "organico", tetti.organico)}
        ads={vetrina(tutti, "ads", tetti.ads)}
        oltre={{ organico: oltreIlTetto(tutti, "organico", tetti.organico), ads: oltreIlTetto(tutti, "ads", tetti.ads) }}
        linguaBrand={linguaDelBrand}
      />

      {/* Le scene podcast: non sono strutture di copy, sono modi di GIRARE.
          Stanno qui perché è dove si sceglie da cosa partire, e perché la
          differenza fra i tre si spiega in una riga: cosa si vede mentre si
          sente una battuta. */}
      {/* La strada corta, in cima: chi ha già il copy non deve attraversare
          cinque schermate di domande per scoprire che il sistema aveva capito
          un'altra ad. Qui decide lui, lo dichiara, e te lo fa vedere. */}
      <div className="fw-podcast" style={{ marginBottom: 26 }}>
        <Link className="fw-pod fw-auto" href="/studio/nuovo/auto">
          <span className="fw-pod-ic">✦</span>
          <b>{t("Metti solo il copy")}</b>
          <span className="fw-pod-sub">{t("Decide lui, e ti dice perché")}</span>
          <p>{t("Incolli il testo e basta: sceglie formato, volto, stile e inquadratura, dichiara il motivo di ogni scelta — che puoi correggere — e ti mostra la PRIMA immagine prima di generare il resto. Se ha capito, prosegui; se no, hai speso un frame.")}</p>
          <span className="fw-pod-cta">{t("Parti dal copy")} →</span>
        </Link>
      </div>

      <div className="mdl-sep">
        <h2>{t("Scene podcast")}</h2>
        <p>{t("Guidate dall'inizio: i volti, il set e le inquadrature si bloccano PRIMA del copione — in un'intervista è la continuità a rompersi, e si scopre in montaggio.")}</p>
      </div>
      <div className="fw-podcast">
        {([
          { modo: "singolo", ic: "🎧", nome: "Podcast singolo", sub: "Uno solo in campo", testo: "Si vede l'ospite; le domande arrivano come voce fuori campo e la clip lo mostra mentre ascolta. Una camera sola: metà delle clip da pagare." },
          { modo: "conversazione", ic: "🎙", nome: "Conversazione", sub: "Due avatar, due camere", testo: "Stesso luogo, stessi vestiti, stessa inquadratura per tutta l'ad: si stacca dall'uno all'altro e nient'altro cambia." },
          { modo: "conversazione_broll", ic: "🎬", nome: "Conversazione + b-roll", sub: "Due avatar e gli inserti", testo: "Come la conversazione, e ogni indicazione visiva del copione diventa una clip muta a parte — si montano sopra il parlato." },
        ] as const).map((c) => (
          <Link key={c.modo} className="fw-pod" href={`/studio/nuovo/podcast?modo=${c.modo}`}>
            <span className="fw-pod-ic">{c.ic}</span>
            <b>{t(c.nome)}</b>
            <span className="fw-pod-sub">{t(c.sub)}</span>
            <p>{t(c.testo)}</p>
            <span className="fw-pod-cta">{t("Parti guidato")} →</span>
          </Link>
        ))}
      </div>

      {/* Il formato che spiega: un volto e le sue prove. Sta accanto ai
          podcast perché è la stessa famiglia — percorsi che bloccano il
          materiale prima del copione — ma risolve un problema diverso:
          dimostrare, non conversare. */}
      <div className="fw-podcast" style={{ marginTop: -14 }}>
        <Link className="fw-pod" href="/studio/nuovo/autority">
          <span className="fw-pod-ic">🎓</span>
          <b>{t("Autority — un volto che spiega")}</b>
          <span className="fw-pod-sub">{t("Greenscreen e prove")}</span>
          <p>{t("Una persona credibile parla per tutta la durata; ogni cosa dimostrabile diventa un inserto nel SUO mondo visivo — anatomia 3D, macro, schermo. Su fondo verde la stessa clip si monta in tre modi diversi.")}</p>
          <span className="fw-pod-cta">{t("Parti guidato")} →</span>
        </Link>
        {/* Il formato più economico dello Studio, e la ragione è tecnica: qui
            NESSUNA clip parla. La voce è una, incisa dopo sul copione intero,
            e le clip sotto sono mute — niente lip-sync da pagare e niente da
            mandare fuori sincrono. */}
        <Link className="fw-pod" href="/studio/nuovo/voiceover?modo=broll">
          <span className="fw-pod-ic">🎙️</span>
          <b>{t("Voce fuori campo — b-roll")}</b>
          <span className="fw-pod-sub">{t("Nessuno in campo")}</span>
          <p>{t("Una voce racconta e sotto scorre quello di cui parla: prodotto, mani, numeri, luoghi. Le clip sono mute, quindi costano meno e non possono andare fuori sincrono — non c'è niente da sincronizzare.")}</p>
          <span className="fw-pod-cta">{t("Parti guidato")} →</span>
        </Link>
        <Link className="fw-pod" href="/studio/nuovo/voiceover?modo=racconto">
          <span className="fw-pod-ic">📖</span>
          <b>{t("Voce fuori campo — storia")}</b>
          <span className="fw-pod-sub">{t("Il protagonista in campo")}</span>
          <p>{t("La stessa voce, ma si vede la persona a cui la storia è successa — che però NON parla in camera: una bocca che si muove su una voce fuori campo butta l'ad. Lui e ciò di cui parla si alternano.")}</p>
          <span className="fw-pod-cta">{t("Parti guidato")} →</span>
        </Link>
      </div>

      {/* La piramide: l'asse che manca a un catalogo di strutture.
          Un flow dice in che ORDINE arrivano le informazioni; il piano dice a
          quale BISOGNO l'ad sta parlando — e sono i piani a spiegare perche'
          due ads con la stessa struttura vivono tre settimane e tre anni.
          Misurato su ads reali col loro tempo in aria. */}
      {/* Una struttura non basta: il risultato lo decide il contesto che il
          brand ha dato. Il rimando sta qui perche' e' il momento in cui si
          sceglie da cosa partire. */}
      <p className="fw-controllo">
        <Link href="/studio/controllo">◎ {t("Quanto e' controllato il tuo risultato")}</Link>
        {" — "}
        {t("una struttura decide l'ordine delle informazioni, non il loro contenuto: quello arriva dalla Bibbia e dal preset. Qui c'e' cosa manca.")}
      </p>

      <div className="mdl-sep">
        <h2>{t("A quale bisogno stai parlando")}</h2>
        <p>{t("Più il piano è basso, più il clic è veloce e più storia devi pagare. Più è alto, più il clic è lento e meno devi dimostrare. Non è una scala di qualità: è il prezzo diverso che due piani chiedono per la stessa longevità.")}</p>
      </div>
      <div className="fw-piani">
        {PIANI.map((p) => (
          <div className="fw-piano" key={p.id}>
            <div className="fw-piano-h">
              <span className="fw-piano-n">{p.livello}</span>
              <b>{t(p.nome)}</b>
              <span className="fw-piano-tag">{t(p.clic)}</span>
            </div>
            <p className="fw-piano-vende">{t(p.vende)}</p>
            <p className="fw-piano-dati">
              {t("si logora in")} <b>{t(p.logoramento)}</b> · {t("prova")} <b>{t(p.prova)}</b>
            </p>
            <p className="fw-piano-corsa">{p.corsa}</p>
            <ul className="fw-piano-angoli">
              {angoliDelPiano(p.id).map((a) => (
                <li key={a.id}>
                  <b>{t(a.nome)}</b>
                  <span>{a.modello}</span>
                </li>
              ))}
            </ul>
            <p className="fw-piano-att">{t(p.attenzione)}</p>
          </div>
        ))}
      </div>
      <p className="fw-piani-nota">
        {t("Due angoli non stanno su nessun piano: sono strati, si appoggiano a un altro angolo invece di reggersi da soli")}
        {" — "}
        {strati().map((a) => a.nome).join(", ")}.{" "}
        {t("E ogni arco esiste per proteggere una regola")}: {ARCHI.map((a) => a.nome).join(" · ")}.
      </p>

      {/* Le strutture nude, sotto: chi sa gia' che sequenza vuole non ha
          bisogno di guardare un video per sceglierla. */}
      <div className="mdl-sep">
        <h2>{t("Oppure parti da una struttura")}</h2>
        <p>{t("Senza un video davanti: l'ordine in cui le informazioni devono arrivare, e basta.")}</p>
      </div>
      <FrameworkGallery angoloIniziale={angoloIniziale} framework={framework} linguaBrand={linguaDelBrand} />
    </>
  );
}
