import { redirect } from "next/navigation";

// Il catalogo modelli è confluito nello Studio, dove sta accanto al budget:
// quando una generazione non parte, la risposta è in uno dei due. Questo
// alias tiene vivi i vecchi link.
export default function Page() {
  redirect("/studio/motori");
}
