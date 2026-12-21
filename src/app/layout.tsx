import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter/opsz.css";
import "./globals.css";
import { STUDIO } from "@/components/marque/RaynStudio";
import { NOM_APPLI, NOM_COMPLET } from "@/components/marque/Logo";
import { CreditConsole } from "@/components/marque/CreditConsole";

export const metadata: Metadata = {
  title: { default: NOM_COMPLET, template: `%s · ${NOM_APPLI}` },
  description: `${NOM_COMPLET} : le planning connecté de l'équipe — tâches, tournées, chantiers.`,
  applicationName: NOM_APPLI,
  authors: [{ name: STUDIO }],
  creator: STUDIO,
  appleWebApp: { capable: true, title: NOM_APPLI, statusBarStyle: "black-translucent" },
  // Next n'écrit plus que « mobile-web-app-capable » : les iPhone d'avant iOS 16.4 ont besoin de
  // l'ancienne balise pour ouvrir l'appli installée en plein écran (les récents lisent le manifeste).
  other: { "apple-mobile-web-app-capable": "yes" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className="h-full">
      <body className="min-h-full">
        {children}
        <CreditConsole />
      </body>
    </html>
  );
}
