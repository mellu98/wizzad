import { redirect } from "next/navigation";

// La vecchia pagina "Agenti AI" è confluita nella pagina unica degli agenti
// (officina + roster + esecuzioni). Manteniamo la rotta per i vecchi link.
export default function AiWorkspacePage() {
  redirect("/hermes/agenti");
}
