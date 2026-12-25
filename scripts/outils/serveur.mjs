/** Outils communs aux scripts du serveur (clé secrète : jamais dans l'application). */
import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";

export function arreter(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

function chargerEnvLocal() {
  if (!existsSync(".env.local")) return;
  for (const ligne of readFileSync(".env.local", "utf8").split("\n")) {
    const m = ligne.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

export function clientServeur() {
  chargerEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SECRET_KEY;
  if (!url || !cle) arreter("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY doivent être définies (voir .env.example).");
  return createClient(url, cle, { auth: { autoRefreshToken: false, persistSession: false } });
}

/** L'entreprise de ce nom. Sans nom : l'unique entreprise, sinon on s'arrête (jamais de choix au hasard). */
export async function trouverEntreprise(supabase, nom) {
  const { data, error } = await supabase.from("entreprises").select("id, nom").order("cree_le");
  if (error) arreter(`Lecture des entreprises impossible : ${error.message}`);
  const noms = data.map((e) => `« ${e.nom} »`).join(", ");
  if (nom === undefined) {
    if (data.length === 1) return data[0];
    arreter(`Il y a plusieurs entreprises : précisez --entreprise "Nom". Existantes : ${noms}.`);
  }
  const e = data.find((x) => x.nom.trim().toLowerCase() === nom.trim().toLowerCase());
  return e ?? arreter(`Entreprise « ${nom} » inconnue. Existantes : ${noms}.`);
}
