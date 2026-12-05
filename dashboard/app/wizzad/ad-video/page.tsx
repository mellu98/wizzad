import Guida from "@/components/wizzad/Guida";
import { avatar } from "@/lib/wizzad/dati";

// Crea · Ad video, passo per passo. I volti sono quelli del progetto.
export default async function AdVideo() {
  return <Guida avatar={await avatar()} />;
}
