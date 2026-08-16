import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Strumenti — Clipping" };

// Il catalogo degli strumenti.
//
// Una regola sola, e vale più di qualunque card in più: qui ci sta solo ciò
// che funziona. Riempire questa pagina di riquadri che non fanno niente è il
// modo più veloce per far smettere di fidarsi di tutto il resto — e diverse
// cose che altrove stanno in una pagina come questa (voce, immagini, avatar)
// da noi vivono nello Studio, dove hanno un budget, un catalogo di motori e
// una libreria. Portarle qui in copia sarebbe una seconda verità.

type Strumento = { nome: string; ic: string; cosa: string; href: string; dove?: string };

const QUI: Strumento[] = [
  {
    nome: "AutoClip", ic: "✦", href: "/clipping/sorgenti",
    cosa: "Legge il parlato cronometrato di un video lungo e propone i momenti che reggono staccati dal resto: gancio nei primi due secondi, chiusura su un punto.",
  },
  {
    nome: "Taglio a mano", ic: "✂", href: "/clipping/sorgenti",
    cosa: "Dentro una sorgente, «Taglia da qui» crea una finestra dal punto in cui sei. I confini si agganciano comunque alle parole: mai a metà di una sillaba.",
  },
  {
    nome: "Editor di montaggio", ic: "✎", href: "/clipping/libreria",
    cosa: "Stile dei sottotitoli, modo una-parola o righe, titolo, marchio e inquadratura — con l'anteprima che mostra esattamente quello che uscirà dal render.",
  },
  {
    nome: "Trascrizione parola per parola", ic: "▤", href: "/clipping/sorgenti",
    cosa: "Ogni sorgente si trascrive una volta: da lì escono i tagli esatti e i sottotitoli precisi al fotogramma. Il testo intero resta consultabile.",
  },
  {
    nome: "Pacchetto di montaggio", ic: "⬇", href: "/clipping/sorgenti",
    cosa: "Le clip approvate escono come progetto Remotion, una composizione per clip: il render lo fa la tua macchina, che lo fa gratis.",
  },
  {
    nome: "Account seguiti", ic: "◈", href: "/clipping/account",
    cosa: "Crescita, costanza di pubblicazione e outlier virali di un profilo, col dossier in Markdown da incollare in Claude.",
  },
];

const NELLO_STUDIO: Strumento[] = [
  { nome: "Generatore di voce", ic: "♪", href: "/studio/motori", cosa: "Voci ElevenLabs, con la voce coerente per avatar.", dove: "Studio" },
  { nome: "Generatore di immagini", ic: "▣", href: "/studio", cosa: "Immagini e scene, con il catalogo dei motori e il tetto di spesa.", dove: "Studio" },
  { nome: "Avatar e volti", ic: "👤", href: "/studio/avatar", cosa: "Personaggi ricorrenti con foto di riferimento bloccate.", dove: "Studio" },
  { nome: "Ads statiche in blocco", ic: "▦", href: "/studio/statiche", cosa: "Riferimenti × lingue × varianti, col costo dichiarato prima.", dove: "Studio" },
];

export default function StrumentiPage() {
  return (
    <div className="page">
      <div className="hm-hero">
        <div className="hm-greet">cosa c&apos;è, e dove sta</div>
        <h1 className="hm-titolo">Strumenti</h1>
        <p className="hm-sub">
          Qui sotto c&apos;è solo ciò che funziona davvero. Le cose che in altri strumenti stanno
          in una pagina come questa — voce, immagini, avatar — da noi vivono nello Studio, dove
          hanno un budget, un catalogo di motori e una libreria: portarle qui in copia sarebbe
          una seconda verità da tenere allineata.
        </p>
      </div>

      <div className="panel">
        <div className="panel-head"><h3>Nel Clipping</h3></div>
        <div className="cl-tools">
          {QUI.map((s) => (
            <Link key={s.nome} className="cl-tool" href={s.href}>
              <span className="cl-tool-ic">{s.ic}</span>
              <b>{s.nome}</b>
              <p>{s.cosa}</p>
            </Link>
          ))}
        </div>
      </div>

      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Nello Studio</h3>
          <Link className="day-link" href="/studio">vai allo Studio →</Link>
        </div>
        <div className="cl-tools">
          {NELLO_STUDIO.map((s) => (
            <Link key={s.nome} className="cl-tool cl-tool-altrove" href={s.href}>
              <span className="cl-tool-ic">{s.ic}</span>
              <b>{s.nome}</b>
              <p>{s.cosa}</p>
              <em>{s.dove}</em>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
