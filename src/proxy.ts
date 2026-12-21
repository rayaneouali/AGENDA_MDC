import type { NextRequest } from "next/server";
import { mettreAJourSession } from "@/lib/supabase/session";

export async function proxy(requete: NextRequest) {
  return mettreAJourSession(requete);
}

export const config = {
  matcher: [
    // Tout sauf les fichiers statiques et les images.
    "/((?!_next/static|_next/image|favicon.ico|icone|sw\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|webmanifest)$).*)",
  ],
};
