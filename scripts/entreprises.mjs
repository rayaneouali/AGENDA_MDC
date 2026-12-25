#!/usr/bin/env node
/**
 * Gérer les entreprises de cette installation. À lancer sur le serveur seulement
 * (clé secrète) : rien de tout cela n'est accessible depuis l'application.
 *
 *   npm run entreprises -- liste
 *   npm run entreprises -- creer "Dupont SARL" [--sections-de "Nom d'une autre"]
 *   npm run entreprises -- couper "Dupont SARL"       ses comptes ne voient plus rien, les données restent
 *   npm run entreprises -- retablir "Dupont SARL"
 *
 * Ensuite, son admin : npm run creer-admin -- patron@dupont.fr "Prénom Nom" --entreprise "Dupont SARL"
 */
import { arreter, clientServeur, trouverEntreprise } from "./outils/serveur.mjs";

const [action, nom, option, modele] = process.argv.slice(2);
const supabase = clientServeur();

if (action === "liste") {
  const { data, error } = await supabase.from("entreprises").select("id, nom, actif").order("cree_le");
  if (error) arreter(error.message);
  for (const e of data) {
    const { count } = await supabase.from("profils").select("id", { count: "exact", head: true }).eq("entreprise_id", e.id);
    console.log(`• ${e.nom} : ${count} compte${count > 1 ? "s" : ""}${e.actif ? "" : " (coupée)"}`);
  }
  const { count: seuls } = await supabase.from("profils").select("id", { count: "exact", head: true }).is("entreprise_id", null);
  if (seuls) console.log(`! ${seuls} compte${seuls > 1 ? "s" : ""} sans entreprise (ne voi${seuls > 1 ? "en" : ""}t rien)`);
} else if (action === "creer" && nom?.trim() && (option === undefined || (option === "--sections-de" && modele))) {
  const source = modele ? await trouverEntreprise(supabase, modele) : null;
  const { error } = await supabase.rpc("creer_entreprise", { p_nom: nom, p_modele: source?.id ?? null });
  if (error) arreter(error.code === "23505" ? `L'entreprise « ${nom} » existe déjà.` : error.message);
  console.log(`✔ Entreprise « ${nom.trim()} » créée${source ? `, avec les sections de « ${source.nom} »` : ", sans section"}.`);
  console.log(`  Son admin : npm run creer-admin -- email@exemple.fr "Prénom Nom" --entreprise "${nom.trim()}"`);
} else if ((action === "couper" || action === "retablir") && nom) {
  const e = await trouverEntreprise(supabase, nom);
  const { error } = await supabase.from("entreprises").update({ actif: action === "retablir" }).eq("id", e.id);
  if (error) arreter(error.message);
  console.log(`✔ « ${e.nom} » est ${action === "couper" ? "coupée : ses comptes ne voient plus rien" : "rétablie"}.`);
} else {
  arreter('Actions : liste, creer "Nom" [--sections-de "Nom"], couper "Nom", retablir "Nom".');
}
