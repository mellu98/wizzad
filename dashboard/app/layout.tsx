import type { Metadata } from "next";
import "./globals.css";
import HermesDock from "@/components/HermesDock";
import Topbar from "@/components/Topbar";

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
        {/* Topbar globale: presente in ogni pagina, ancorata in alto a destra. */}
        <Topbar />
        {children}
        <HermesDock />
      </body>
    </html>
  );
}
