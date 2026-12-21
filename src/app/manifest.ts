import type { MetadataRoute } from "next";
import { NOM_APPLI, NOM_COMPLET } from "@/components/marque/Logo";

/** Permet d'installer MDCORP sur l'écran d'accueil du téléphone. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: NOM_COMPLET,
    short_name: NOM_APPLI,
    description: "Le planning connecté de l'équipe.",
    lang: "fr",
    start_url: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/icones/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icones/icone-masquable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
