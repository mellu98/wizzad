import type { Metadata } from "next";
import "./globals.css";
import HermesDock from "@/components/HermesDock";
import Topbar from "@/components/Topbar";
import { restringiModuli } from "@/lib/perimetro";
import AvvisoAccesso from "@/components/AvvisoAccesso";
import { LinguaProvider } from "@/components/LinguaProvider";
import { accessoNonConfigurato } from "@/lib/auth";
import { linguaUI } from "@/lib/i18n/attiva";
import BloccoAccesso from "@/components/BloccoAccesso";
import Onboarding from "@/components/Onboarding";
import ConfiniModuli from "@/components/ConfiniModuli";
import { TUTTI_I_MODULI } from "@/lib/moduli";
import { utenteCorrente } from "@/lib/auth";
import { leggiConto } from "@/lib/account";
import { brandAttivo } from "@/lib/brand";
import { dizionario, tagHtml } from "@/lib/i18n";
import BarraOspite from "@/components/BarraOspite";
import { cookies } from "next/headers";
import { COOKIE_TEMA, temaDa } from "@/lib/tema";

export const metadata: Metadata = {
  title: "wizzadd.ai — le tue ads, organizzate e potenziate con l'AI",
  description: "AI-powered operating system per brand e-commerce",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // La lingua dell'interfaccia si decide qui, una volta per pagina: il
  // dizionario scende ai componenti client dal provider, e `lang` sull'HTML
  // dice la verità agli screen reader e ai traduttori del browser.
  const lingua = await linguaUI();
  // Il tema si scrive sull'<html> dal server: letto nel browser, ogni pagina
  // nascerebbe del colore sbagliato e cambierebbe un istante dopo.
  const tema = temaDa((await cookies()).get(COOKIE_TEMA)?.value);

  // Il muro dell'abbonamento. Lo stato calcola `accesso`, e qui lo si fa
  // rispettare: senza questo pezzo, «prova scaduta» era una scritta nella
  // pagina Impostazioni e nient'altro — l'account continuava a funzionare
  // uguale, e nessuno ha mai pagato per togliere una scritta.
  //
  // Il superadmin non viene mai murato: deve poter entrare proprio negli
  // account fermi. Le porte (impostazioni, crediti, accesso, vetrina) le
  // decide il componente, che conosce la rotta.
  let blocco: { titolo: string; spiegazione: string } | null = null;
  // La prima domanda («chi sei?») compare quando manca la risposta E l'accesso
  // è aperto: prima si entra, poi si chiacchiera. Mai al superadmin, che gira
  // dentro gli account degli altri e non deve rispondere al posto loro.
  let onboarding: { nome: string } | null = null;
  // I moduli del piano: cosa questa sessione vede. Il superadmin vede tutto —
  // gira dentro gli account degli altri, e un confine che vale anche per lui
  // e' un superadmin che non puo' fare assistenza.
  // …ma mai oltre il perimetro (lib/perimetro.ts), nemmeno se il conto non si legge.
  let moduli: string[] = [...restringiModuli(TUTTI_I_MODULI)];
  const io = await utenteCorrente();
  // L'ospite e il coach non sono clienti: sono persone a cui è stata aperta
  // UNA stanza. La loro pagina non porta la barra dell'app, il dock di
  // Hermes, il muro dell'abbonamento né la prima domanda dell'onboarding.
  // Non è cosmetica — una barra piena di link che rimbalzano racconta un
  // prodotto a cui non sono entrati.
  const ospite = io?.ruolo === "ospite" || io?.ruolo === "coach";
  if (io && !ospite) {
    try {
      const conto = await leggiConto(await brandAttivo());
      // I moduli seguono il BRAND ATTIVO, superadmin compreso: dentro un
      // brand si vede quello che vede il cliente, o «controllo che combaci»
      // non controlla niente. Il muro dell'abbonamento e l'onboarding invece
      // restano solo per i clienti: il superadmin entra anche negli account
      // fermi, ed e' il motivo per cui esiste.
      if (!conto.errore) moduli = conto.moduli;
      if (io.ruolo !== "superadmin") {
        if (!conto.errore && !conto.quadro.accesso) {
          blocco = { titolo: conto.quadro.titolo, spiegazione: conto.quadro.spiegazione };
        } else if (!conto.errore && !conto.tipoAttivita) {
          onboarding = { nome: conto.name };
        }
      }
    } catch {
      // Se il conto non si legge, non si mura: un errore nostro non deve
      // chiudere fuori un cliente che paga.
    }
  }

  return (
    <html lang={tagHtml(lingua)} data-tema={tema}>
      <body>
        <LinguaProvider lingua={lingua} dizionario={dizionario(lingua)}>
          {/* Se l'ambiente è ancora aperto lo si legge in cima a ogni pagina
              dell'app. Sulla vetrina la barra non compare: lì è voluto. */}
          <AvvisoAccesso aperto={accessoNonConfigurato()} />
          {ospite ? (
            <>
              {/* La barra la mette la pagina: quella del coach porta il link
                  al manuale, quella dell'ospite no. */}
              {io?.ruolo === "ospite" && <BarraOspite email={io.email} />}
              {children}
            </>
          ) : (
            <>
              {/* Topbar globale: presente in ogni pagina, ancorata in alto a destra. */}
              <Topbar />
              {blocco && <BloccoAccesso titolo={blocco.titolo} spiegazione={blocco.spiegazione} />}
              {!blocco && onboarding && <Onboarding nomeAccount={onboarding.nome} />}
              {!blocco && <ConfiniModuli moduli={moduli} />}
              {children}
              {/* Hermes e' un addon: chi ha solo lo Studio non deve nemmeno
                  vederne il dock. Un widget sempre presente racconta un prodotto
                  che quel piano non contiene. */}
              {moduli.includes("hermes") && <HermesDock />}
            </>
          )}
        </LinguaProvider>
      </body>
    </html>
  );
}
