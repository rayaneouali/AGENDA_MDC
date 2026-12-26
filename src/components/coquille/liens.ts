import type { Contexte } from "@/lib/domaine/types";
import { aCalendrierGlobal } from "@/lib/domaine/sections";

export type LienNavigation = {
  href: string;
  libelle: string;
  /** Libellé court pour la barre du bas et les petits écrans d'ordinateur. */
  court: string;
  type: "accueil" | "global" | "section" | "dossiers" | "admin";
  teinte?: string;
};

/** « Projets parallèles » → « Projets » quand la place manque ; les noms courts restent entiers. */
function libelleCourt(nom: string) {
  return nom.length <= 12 ? nom : nom.split(/\s+/)[0];
}

export function liensNavigation(ctx: Contexte): LienNavigation[] {
  return [
    { href: "/", libelle: "Accueil", court: "Accueil", type: "accueil" },
    // Le calendrier Global n'apparaît qu'à partir de deux sections visibles.
    ...(aCalendrierGlobal(ctx.sections)
      ? [{ href: "/global", libelle: "Global", court: "Global", type: "global" as const }]
      : []),
    ...ctx.sections.map((s) => ({
      href: `/section/${s.slug}`,
      libelle: s.nom,
      court: libelleCourt(s.nom),
      type: "section" as const,
      teinte: s.couleur,
    })),
    ...(ctx.sectionDossiers
      ? [
          {
            href: "/dossiers",
            libelle: ctx.sectionDossiers.nom,
            court: libelleCourt(ctx.sectionDossiers.nom),
            type: "dossiers" as const,
            teinte: ctx.sectionDossiers.couleur,
          },
        ]
      : []),
    ...(ctx.moi.est_admin ? [{ href: "/admin", libelle: "Équipe", court: "Équipe", type: "admin" as const }] : []),
  ];
}

export function estActif(chemin: string, href: string) {
  return href === "/" ? chemin === "/" : chemin === href || chemin.startsWith(`${href}/`);
}
