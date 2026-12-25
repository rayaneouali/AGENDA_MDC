#!/usr/bin/env node
/**
 * Crée (ou promeut) le compte ADMIN d'une entreprise.
 *
 * Utilisation :
 *   npm run creer-admin -- patron@entreprise.fr "Prénom Nom"
 *       → envoie une invitation par email (le patron choisit son mot de passe)
 *   npm run creer-admin -- patron@entreprise.fr "Prénom Nom" --mot-de-passe "UnMotDePasseSolide"
 *       → crée le compte directement avec ce mot de passe (pratique si les emails ne partent pas encore)
 *
 *   --entreprise "Nom" : obligatoire dès qu'il y a plusieurs entreprises (npm run entreprises -- liste)
 *
 * Variables nécessaires (lues dans .env.local, ou dans l'environnement) :
 *   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, NEXT_PUBLIC_SITE_URL
 */
import { arreter, clientServeur, trouverEntreprise } from "./outils/serveur.mjs";

const args = process.argv.slice(2);
function option(nom) {
  const i = args.indexOf(nom);
  return i < 0 ? undefined : args.splice(i, 2)[1];
}
const motDePasse = option("--mot-de-passe");
const nomEntreprise = option("--entreprise");
const [email, nom] = args;

if (!email || !email.includes("@")) {
  arreter('Indiquez une adresse email. Exemple : npm run creer-admin -- patron@entreprise.fr "Prénom Nom"');
}
if (motDePasse !== undefined && motDePasse.length < 8) arreter("Le mot de passe doit faire au moins 8 caractères.");

const supabase = clientServeur();
const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3001";
const entreprise = await trouverEntreprise(supabase, nomEntreprise);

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
  const { data: profil, error } = await supabase.from("profils").select("entreprise_id").eq("id", utilisateur.id).single();
  if (error) arreter(`Lecture du compte impossible : ${error.message}`);
  if (profil.entreprise_id && profil.entreprise_id !== entreprise.id) {
    arreter(`${email} a déjà un compte dans une autre entreprise. Un compte n'en change jamais : utilisez une autre adresse.`);
  }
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

const maj = { est_admin: true, actif: true, entreprise_id: entreprise.id };
if (nom) maj.nom = nom;
const { error: erreurProfil } = await supabase.from("profils").update(maj).eq("id", utilisateur.id);
if (erreurProfil) arreter(`Promotion impossible : ${erreurProfil.message}`);

await supabase.auth.admin.updateUserById(utilisateur.id, { ban_duration: "none" });

console.log(`✔ ${email} est maintenant ADMINISTRATEUR de « ${entreprise.nom} » (toutes ses sections et l'espace Équipe).\n`);
