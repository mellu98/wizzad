import type { Metadata } from "next";
import "./globals.css";
import HermesDock from "@/components/HermesDock";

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
        {children}
        <HermesDock />
      </body>
    </html>
  );
}
