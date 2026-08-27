import "server-only";
import { getServerSupabase } from "@/lib/supabase";

// L'identità di una persona: Supabase Auth, gestita server-side.
//
// Sta in un file suo perché ormai la creano in due posti — la plancia
// superadmin quando nasce un account, e le procedure quando si invita
// qualcuno — e due copie della stessa funzione sono due politiche di
// password che prima o poi divergono.
//
// Il posto (`account_members`) e l'identità (Auth) restano due cose diverse:
// avere una password non è avere un posto, e infatti l'accesso controlla
// entrambi.
//
// La password generata si vede UNA volta, nella risposta, e non viene
// salvata da nessuna parte: chi la perde ne genera un'altra.

const ALFABETO_PW = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!%+*";

export function generaPassword(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => ALFABETO_PW[x % ALFABETO_PW.length]).join("");
}

export async function trovaUtenteAuth(email: string) {
  const supabase = getServerSupabase();
  // L'admin API non filtra per email: si scorre. A questa scala (decine di
  // utenti) sono una-due pagine.
  const cercata = email.trim().toLowerCase();
  for (let page = 1; page <= 5; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Auth: ${error.message}`);
    const u = data.users.find((x) => (x.email ?? "").toLowerCase() === cercata);
    if (u) return u;
    if (data.users.length < 200) break;
  }
  return null;
}

/** Crea l'identità se manca. La password torna solo se è stata creata ORA. */
export async function creaIdentita(email: string): Promise<{ password?: string; esisteva: boolean }> {
  const esistente = await trovaUtenteAuth(email);
  if (esistente) return { esisteva: true };
  const password = generaPassword();
  const { error } = await getServerSupabase().auth.admin.createUser({
    email: email.trim().toLowerCase(), password, email_confirm: true,
  });
  if (error) throw new Error(`Auth: ${error.message}`);
  return { password, esisteva: false };
}
