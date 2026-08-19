import fs from "node:fs";
import path from "node:path";

// Lo slot video della vetrina.
//
// I video li gira il CEO, non il codice: lo slot dichiara COSA va girato e
// DOVE va caricato (dashboard/public/sito/<nome>), e finché il file non c'è
// mostra una cornice onesta al posto di un buco muto. Appena il file viene
// caricato e deployato, il video parte da solo: la pagina è statica e il
// controllo sta nel build.
//
// `children` è il segnaposto ricco: dove esiste già un mockup disegnato in
// CSS (l'hero), resta lui finché il video non arriva.
export default function VideoSito({ nome, ratio = "16 / 9", label, children }: {
  nome: string;
  ratio?: string;
  label: string;
  children?: React.ReactNode;
}) {
  const esiste = fs.existsSync(path.join(process.cwd(), "public", "sito", nome));
  if (esiste) {
    return (
      <div className="lp2-vslot" style={{ aspectRatio: ratio }}>
        <video src={`/sito/${nome}`} autoPlay muted loop playsInline preload="metadata" />
      </div>
    );
  }
  if (children) return <>{children}</>;
  return (
    <div className="lp2-vslot vuoto" style={{ aspectRatio: ratio }} title={`Carica il file in dashboard/public/sito/${nome}`}>
      <span className="lp2-vslot-play" aria-hidden>▶</span>
      <b>{label}</b>
      <i>sito/{nome}</i>
    </div>
  );
}
