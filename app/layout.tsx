import type { Metadata } from "next";
import "./globals.css";
import "./landing.css";
import "./atelier-design.css";
import "./studio.css";
export const metadata: Metadata = {
  title: "Be Smart · L’atelier PFE tunisien",
  description:
    "Relisez votre rapport ou présentation et préparez votre projet de fin d’études avec les consignes disponibles pour votre formation.",
  icons: { icon: "/favicon.svg" },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
