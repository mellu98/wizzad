import { redirect } from "next/navigation";

// Alias legacy: la schermata è stata spostata nella nuova struttura a sezioni.
export default function Page() {
  redirect("/piano/simulatore");
}
