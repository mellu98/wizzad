import AdminNavVoci from "@/components/AdminNavVoci";
import { perimetroChiuso } from "@/lib/perimetro";

// La navigazione della plancia. Il perimetro si legge QUI, sul server: la
// variabile che lo apre non arriva mai al browser, e il componente client
// riceve solo il verdetto. Le stanze fuori perimetro (delivery, procedure,
// team, mercato) non si disegnano — e il middleware non le fa rispondere.
export default function AdminNav({ problemi }: { problemi?: number }) {
  return <AdminNavVoci problemi={problemi} chiuso={perimetroChiuso()} />;
}
