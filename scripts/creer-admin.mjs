#!/usr/bin/env node
/**
 * Crée (ou promeut) le compte ADMIN — à lancer une seule fois, depuis votre ordinateur.
 *
 * Utilisation :
 *   npm run creer-admin -- patron@entreprise.fr "Prénom Nom"
 *       → envoie une invitation par email (le patron choisit son mot de passe)
 *   npm run creer-admin -- patron@entreprise.fr "Prénom Nom" --mot-de-passe "UnMotDePasseSolide"
 *       → crée le compte directement avec ce mot de passe (pratique si les emails ne partent pas encore)
 *
 * Variables nécessaires (lues dans .env.local, ou dans l'environnement) :
 *   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, NEXT_PUBLIC_SITE_URL
 */
import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";

function chargerEnvLocal() {
  if (!existsSync(".env.local")) return;
  for (const ligne of readFileSync(".env.local", "utf8").split("\n")) {
    const m = ligne.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

function arreter(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

chargerEnvLocal();

const args = process.argv.slice(2);
const iMdp = args.indexOf("--mot-de-passe");
const motDePasse = iMdp >= 0 ? args[iMdp + 1] : undefined;
const positionnels = args.filter((_, i) => iMdp < 0 || (i !== iMdp && i !== iMdp + 1));
const [email, nom] = positionnels;

if (!email || !email.includes("@")) {
  arreter('Indiquez une adresse email. Exemple : npm run creer-admin -- patron@entreprise.fr "Prénom Nom"');
}
if (motDePasse !== undefined && motDePasse.length < 8) arreter("Le mot de passe doit faire au moins 8 caractères.");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const cle = process.env.SUPABASE_SECRET_KEY;
const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3001";
if (!url || !cle) arreter("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY doivent être définies (voir .env.example).");

const supabase = createClient(url, cle, { auth: { autoRefreshToken: false, persistSession: false } });

async function trouverParEmail(adresse) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) arreter(`Lecture des comptes impossible : ${error.message}`);
    const trouve = data.users.find((u) => u.email?.toLowerCase() === adresse.toLowerCase());
    if (trouve) return trouve;
    if (data.users.length < 200) return null;
  }
  return null;
}

let utilisateur = await trouverParEmail(email);

if (utilisateur) {
  console.log(`• Le compte ${email} existe déjà : il va être promu administrateur.`);
} else if (motDePasse) {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password: motDePasse,
    email_confirm: true,
    user_metadata: nom ? { nom } : {},
  });
  if (error) arreter(`Création impossible : ${error.message}`);
  utilisateur = data.user;
  console.log(`• Compte créé pour ${email} avec le mot de passe fourni.`);
} else {
  const { data, error } = await supabase.auth.admin.inviteUserByEmail(email, {
    data: nom ? { nom } : {},
    redirectTo: `${site}/auth/confirmer?type=invite`,
  });
  if (error) arreter(`Invitation impossible : ${error.message}`);
  utilisateur = data.user;
  console.log(`• Invitation envoyée à ${email}.`);
}

const maj = { est_admin: true, actif: true };
if (nom) maj.nom = nom;
const { error: erreurProfil } = await supabase.from("profils").update(maj).eq("id", utilisateur.id);
if (erreurProfil) arreter(`Promotion impossible : ${erreurProfil.message}`);

await supabase.auth.admin.updateUserById(utilisateur.id, { ban_duration: "none" });

console.log(`✔ ${email} est maintenant ADMINISTRATEUR (accès à toutes les sections et à l'espace Équipe).\n`);
