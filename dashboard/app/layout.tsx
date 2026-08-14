import type { Metadata } from "next";
import "./globals.css";
import HermesDock from "@/components/HermesDock";
import Topbar from "@/components/Topbar";
import AvvisoAccesso from "@/components/AvvisoAccesso";
import { LinguaProvider } from "@/components/LinguaProvider";
import { accessoNonConfigurato } from "@/lib/auth";
import { linguaUI } from "@/lib/i18n/attiva";
import { dizionario, tagHtml } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Jarvis — Ecommerce OS",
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

  return (
    <html lang={tagHtml(lingua)}>
      <body>
        <LinguaProvider lingua={lingua} dizionario={dizionario(lingua)}>
          {/* Se l'ambiente è ancora aperto lo si legge in cima a ogni pagina
              dell'app. Sulla vetrina la barra non compare: lì è voluto. */}
          <AvvisoAccesso aperto={accessoNonConfigurato()} />
          {/* Topbar globale: presente in ogni pagina, ancorata in alto a destra. */}
          <Topbar />
          {children}
          <HermesDock />
        </LinguaProvider>
      </body>
    </html>
  );
}
