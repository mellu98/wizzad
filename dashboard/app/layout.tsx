import type { Metadata } from "next";
import "./globals.css";
import HermesDock from "@/components/HermesDock";
import Topbar from "@/components/Topbar";
import AvvisoAccesso from "@/components/AvvisoAccesso";
import { accessoNonConfigurato } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Jarvis — Ecommerce OS",
  description: "AI-powered operating system per brand e-commerce",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="it">
      <body>
        {/* Se l'ambiente è ancora aperto lo si legge in cima a ogni pagina
            dell'app. Sulla vetrina la barra non compare: lì è voluto. */}
        <AvvisoAccesso aperto={accessoNonConfigurato()} />
        {/* Topbar globale: presente in ogni pagina, ancorata in alto a destra. */}
        <Topbar />
        {children}
        <HermesDock />
      </body>
    </html>
  );
}
