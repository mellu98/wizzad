import { redirect } from "next/navigation";

// La vetrina vive alla radice: qui resta solo il vecchio indirizzo, che
// reindirizza. Un contenuto solo, un URL solo — due copie della stessa
// pagina invecchiano in modo diverso.
export default function SitoPage() {
  redirect("/");
}
