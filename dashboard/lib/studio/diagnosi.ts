import "server-only";
import { prezzoUnitario } from "@/lib/costi-listino";
import { getServerSupabase } from "@/lib/supabase";
import { kieConfig, higgsfieldConfig } from "./providers";
import { elevenConfig } from "./elevenlabs";
import { listaModelli } from "./models";
import { saldoKie, creditiPerGenerazione } from "./saldo";
import { brandAttivo } from "@/lib/brand";
import { tradutt } from "@/lib/i18n/attiva";

// Perché lo Studio non genera.
//
// Le generazioni falliscono per pochi motivi ricorrenti, e nessuno di questi si
// legge dall'interfaccia: si legge dalla colonna `error` dei job, dopo aver
// pagato l'attesa. Questa funzione guarda lo stato reale — connettori, catalogo
// modelli, ultimi errori del provider — e dice cosa manca prima di premere.
//
// Regola: niente diagnosi inventate. Ogni voce nasce da un fatto verificabile,
// e l'errore riportato è quello vero del provider.


export type Blocco = {
  /** `ferma` = non si genera finché non lo sistemi; `limita` = si genera ma peggio */
  gravita: "ferma" | "limita";
  titolo: string;
  /** cosa è successo davvero, con il testo del provider quando c'è */
  motivo: string;
  azione: string;
  href?: string;
};

/** Gli errori che il provider restituisce quando il conto è a secco. */
const SENZA_CREDITI = /credits? insufficient|insufficient credits|balance|top up/i;
const MODELLO_IGNOTO = /model name .* not supported|not supported.*model/i;

export async function diagnosiStudio(): Promise<{ blocchi: Blocco[]; puoGenerare: boolean }> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  // La diagnosi esce nella lingua dell'account: è una notifica, non un log.
  const t = await tradutt();
  const [kie, higgs, eleven, modelli, erroriRes] = await Promise.all([
    kieConfig(),
    higgsfieldConfig(),
    elevenConfig(),
    listaModelli(),
    supabase.from("studio_jobs")
      .select("id, provider, error, created_at")
      .eq("brand", (await brandAttivo())).eq("status", "error")
      .order("id", { ascending: false }).limit(20),
  ]);

  // I rilasci di budget registrano il motivo reale anche quando il job non è
  // mai stato creato: è lì che finiscono i «crediti insufficienti».
  const rilasci = await supabase.from("ai_spend")
    .select("note, created_at").eq("brand", BRAND).eq("status", "released")
    .order("id", { ascending: false }).limit(20);

  // Una generazione riuscita CHIUDE i guasti che la precedono.
  //
  // Senza questo taglio la diagnosi non guariva mai: bastava un «KIE è senza
  // crediti» di dieci giorni fa per tenere un blocco `ferma` in cima allo
  // Studio anche dopo la ricarica e dopo trentasette clip andate a buon fine —
  // finché venti errori nuovi non lo spingevano fuori dalla finestra. Un avviso
  // che non si spegne quando il problema è risolto insegna a ignorarlo, e allora
  // non serve più a niente.
  const ultimoOk = await supabase.from("ai_spend")
    .select("created_at").eq("brand", BRAND).eq("status", "settled")
    .order("id", { ascending: false }).limit(1).maybeSingle();
  const soglia = (ultimoOk.data as { created_at: string } | null)?.created_at ?? "";

  const motivi = [
    ...(((erroriRes.data as { error: string | null; created_at: string }[]) ?? [])
      .filter((r) => r.created_at > soglia).map((r) => r.error ?? "")),
    ...(((rilasci.data as { note: string | null; created_at: string }[]) ?? [])
      .filter((r) => r.created_at > soglia).map((r) => r.note ?? "")),
  ].filter(Boolean);

  const blocchi: Blocco[] = [];

  if (!kie) {
    blocchi.push({
      gravita: "ferma", titolo: t("KIE non collegato"),
      motivo: t("Senza API key non parte nessuna immagine e nessuna clip."),
      azione: t("Incolla la API key di KIE."), href: "/integrazioni/kie",
    });
  } else {
    const senzaCrediti = motivi.find((m) => SENZA_CREDITI.test(m));
    if (senzaCrediti) {
      blocchi.push({
        gravita: "ferma", titolo: t("KIE è senza crediti"),
        motivo: `${t("Il provider ha risposto:")} «${senzaCrediti.trim().slice(0, 160)}». ${t("La chiave è valida, il conto è a zero.")}`,
        azione: t("Ricarica i crediti su kie.ai. Finché è a secco ogni generazione fallisce subito — il budget viene rilasciato, quindi non stai perdendo soldi, ma non esce nulla."),
        href: "/integrazioni/kie",
      });
    }
    const modelloIgnoto = motivi.find((m) => MODELLO_IGNOTO.test(m));
    if (modelloIgnoto) {
      blocchi.push({
        gravita: "ferma", titolo: t("Un modello del catalogo non esiste su KIE"),
        motivo: `${t("Il provider ha risposto:")} «${modelloIgnoto.trim().slice(0, 160)}». ${t("Gli id cambiano nel market di KIE: quello salvato non è più valido.")}`,
        azione: t("Apri il catalogo e correggi il model_id del motore che stai usando con quello esatto della pagina KIE."),
        href: "/studio/motori",
      });
    }
    // Il saldo VERO del fornitore, letto adesso e non dedotto dai fallimenti.
    // È la differenza fra «hai sbattuto contro il muro venti volte» e «il muro
    // è là»: il primo si scopre dopo aver speso l'attesa, il secondo prima.
    const saldo = await saldoKie(BRAND);
    if (saldo.crediti != null && saldo.crediti <= 0) {
      blocchi.push({
        gravita: "ferma", titolo: t("Il conto KIE è a zero"),
        motivo: t("Il fornitore ha zero crediti: nessuna immagine e nessuna clip può uscire, qualunque sia il tetto di wizzadd.ai."),
        azione: t("Ricarica i crediti su kie.ai. Il budget prenotato viene rilasciato, quindi non stai perdendo soldi — semplicemente non esce niente."),
        href: "/integrazioni/kie",
      });
    } else if (saldo.crediti != null) {
      // «Poco» si misura in generazioni, non in crediti: 400 crediti sono
      // cinquanta immagini o due clip, e il numero da solo non lo dice.
      const perClip = await creditiPerGenerazione("video", null, BRAND);
      const clipCoperte = perClip ? Math.floor(saldo.crediti / perClip) : null;
      if (clipCoperte != null && clipCoperte < 5) {
        blocchi.push({
          gravita: "limita", titolo: `${t("Crediti KIE quasi finiti")}: ${clipCoperte} ${t("clip")}`,
          motivo: `${saldo.crediti.toLocaleString("it-IT", { useGrouping: true })} ${t("crediti residui e circa")} ${perClip} ${t("per clip: un'ad intera non ci sta.")}`,
          azione: t("Ricarica su kie.ai prima di lanciare «Genera tutto», o le ultime scene falliranno."),
          href: "/integrazioni/kie",
        });
      }
    }

    // Il prezzo di un credito sta nel listino versionato, non piu' in un campo
    // della configurazione: un tasso unico ri-prezzava anche il passato.
    const oggi = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Rome" });
    if ((await prezzoUnitario("kie", "credito", oggi)) == null) {
      blocchi.push({
        gravita: "limita", titolo: t("Il costo reale non è in euro"),
        motivo: t("KIE risponde in crediti, non in euro. Senza un prezzo a listino il costo resta la stima, e il tetto giornaliero non misura la spesa vera."),
        azione: t("Aggiungi il prezzo di un credito in Superadmin → Costi (lo trovi sulla fattura: dollari spesi ÷ crediti consumati)."),
        href: "/admin/costi",
      });
    }
  }

  // Un motore abilitato il cui provider non è collegato è una trappola: sta nel
  // menu, si sceglie, e fallisce solo al momento di pagare l'attesa.
  const orfani = modelli.filter((m) => m.enabled && m.provider === "higgsfield" && !higgs);
  if (orfani.length > 0) {
    blocchi.push({
      gravita: "limita", titolo: `${orfani.length} ${t("motori abilitati senza provider collegato")}`,
      motivo: `${orfani.map((m) => m.label).join(", ")}: ${t("Higgsfield non è configurato, quindi scegliendoli la generazione fallisce.")}`,
      azione: t("Collega Higgsfield oppure disabilita questi motori nel catalogo."),
      href: "/studio/motori",
    });
  }

  if (!eleven) {
    blocchi.push({
      gravita: "limita", titolo: t("ElevenLabs non collegato"),
      motivo: t("La voce unica e le voci di scena non possono partire. Le clip parlano comunque con l'audio nativo del modello video, ma i sottotitoli del montaggio restano approssimati sulla lunghezza delle parole invece di essere cronometrati sulle parole vere."),
      azione: t("Incolla la API key di ElevenLabs per abilitare la presa unica."),
      href: "/integrazioni",
    });
  }

  return { blocchi, puoGenerare: !blocchi.some((b) => b.gravita === "ferma") };
}
