/**
 * La case « chef d'équipe » n'existe que dans la section Opérationnel.
 * Pour l'ajouter à une autre section, ajouter son identifiant (slug) ici.
 */
export const SECTIONS_AVEC_CHEF_EQUIPE: readonly string[] = ["operationnel"];

export function aChefEquipe(section: { slug: string } | null | undefined): boolean {
  return !!section && SECTIONS_AVEC_CHEF_EQUIPE.includes(section.slug);
}
