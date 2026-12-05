import Libreria from "@/components/wizzad/Libreria";
import { elencoAd, libreria } from "@/lib/wizzad/dati";

// Libreria: girato, IA, riferimenti, e le ads del progetto.
export default async function Pagina() {
  const [voci, ads] = await Promise.all([libreria(), elencoAd(60)]);
  return <Libreria voci={voci} ads={ads} />;
}
