import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * ⚠️ Client « super-pouvoirs » (clé secrète, ignore les règles RLS).
 *
 * - Le fichier commence par `import "server-only"` : s'il était importé par
 *   erreur dans du code navigateur, la compilation échouerait.
 * - La clé n'a pas le préfixe NEXT_PUBLIC_ : Next.js ne l'envoie jamais au navigateur.
 * - Il n’est utilisé que dans src/lib/admin/, APRÈS avoir vérifié
 *   que la personne connectée est bien l'admin.
 */
export function supabaseAdmin() {
  const cle = process.env.SUPABASE_SECRET_KEY;
  if (!cle) {
    throw new Error("SUPABASE_SECRET_KEY manquante (voir .env.example).");
  }
  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, cle, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
