import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { kieConfig } from "./providers";
import { chiaveClaude } from "./statiche";
import { elevenConfig } from "./elevenlabs";
import { heygenConfig } from "./heygen";
import { credenziali as credenzialiAdLibrary } from "@/lib/adlibrary/client";
import type { StatoCollegamenti } from "./prontezza-conti";

/**
 * Cosa è collegato per questo brand, letto una volta per pagina.
 *
 * Ogni lettura può fallire da sola (una tabella che non risponde, un
 * connettore scritto male): quella voce risulta scollegata e le altre restano
 * vere. Una pagina che non si apre perché un connettore ha un campo storto è
 * peggio di una pagina che dice «questo non è collegato».
 */
export async function statoCollegamenti(brand: string): Promise<StatoCollegamenti> {
  const vero = <T,>(p: Promise<T>, test: (x: T) => boolean) => p.then(test).catch(() => false);
  const [kie, claude, elevenlabs, heygen, avatar, adlibrary] = await Promise.all([
    vero(kieConfig(), (c) => !!c),
    vero(chiaveClaude(), (c) => c.ok),
    vero(elevenConfig(), (c) => !!c),
    vero(heygenConfig(), (c) => !!c),
    vero(
      Promise.resolve(getServerSupabase().from("studio_avatars").select("reference_urls").eq("brand", brand).limit(50)),
      (r) => ((r.data as { reference_urls: string[] | null }[] | null) ?? []).some((a) => (a.reference_urls ?? []).length > 0),
    ),
    vero(credenzialiAdLibrary(), (c) => !!c?.token),
  ]);
  return { kie, claude, elevenlabs, heygen, avatar, adlibrary };
}
