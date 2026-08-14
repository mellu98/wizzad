import "server-only";
import { cookies } from "next/headers";
import { getServerSupabase } from "@/lib/supabase";
import { utenteCorrente } from "@/lib/auth";
import { LINGUA_DEFAULT } from "@/lib/lingue";
import { linguaValida, traduci, type T } from "./index";

// In che lingua è l'interfaccia, adesso.
//
// Due livelli, e l'ordine conta:
//
//   1. **il cookie** — la scelta della persona davanti allo schermo. È
//      personale: due soci dello stesso account possono lavorare in due lingue
//      diverse, e nessuno dei due la impone all'altro;
//   2. **l'account** — il valore predefinito, quello che vede chi entra la
//      prima volta o da un dispositivo nuovo.
//
// Il cookie viene per primo di proposito: cambiare lingua deve avere effetto
// subito e per me, non per tutti.
//
// Sulla vetrina pubblica non c'è sessione e il database non viene interrogato:
// la home resta una pagina statica, non una query.

export const COOKIE_LINGUA = "jarvis_lingua";

export async function linguaUI(): Promise<string> {
  try {
    const c = (await cookies()).get(COOKIE_LINGUA)?.value;
    if (c) return linguaValida(c);

    const io = await utenteCorrente();
    if (!io?.brand) return LINGUA_DEFAULT;

    const { data } = await getServerSupabase()
      .from("accounts").select("lingua_ui").eq("brand", io.brand).maybeSingle();
    return linguaValida((data as { lingua_ui: string | null } | null)?.lingua_ui);
  } catch {
    // Una lingua non leggibile non deve impedire di aprire la pagina.
    return LINGUA_DEFAULT;
  }
}

/** `t` già legato alla lingua attiva, per i componenti server. */
export async function tradutt(): Promise<T> {
  return traduci(await linguaUI());
}
