import Guida from "@/components/wizzad/Guida";
import { avatar, libreria } from "@/lib/wizzad/dati";

// Crea · Ad video, passo per passo. I volti e il materiale sono del progetto;
// i riferimenti «solo studio» (ads altrui) non si propongono come spunto.
export default async function AdVideo() {
  const [volti, voci] = await Promise.all([avatar(), libreria(60)]);
  const clip = voci
    .filter((v) => (v.kind === "video" || v.kind === "image") && v.source !== "reference")
    .slice(0, 24)
    .map((v) => ({ id: v.id, url: v.url, kind: v.kind, titolo: v.titolo, durata_s: v.durata_s }));
  return <Guida avatar={volti} clip={clip} />;
}
