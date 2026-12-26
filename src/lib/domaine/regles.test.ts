import { describe, expect, it } from "vitest";
import {
  assignablesDans,
  estEncadrement,
  peutChangerStatut,
  peutCreerDans,
  peutGererDossiers,
  peutModifierEntierement,
  peutSupprimer,
  pourquoiNonDeplacable,
  sectionParDefaut,
  sectionsCreables,
  sectionsEncadrees,
} from "./regles";
import { liensNavigation } from "@/components/coquille/liens";
import { toutesMesSections } from "./sections";
import type { Contexte, Role, Section } from "./types";

/**
 * Miroir des règles côté interface (boutons affichés ou non).
 * La vraie barrière reste la base (RLS), testée par les tests pgTAP.
 */

const section = (id: string, slug: string, ordre: number, genre = "calendrier"): Section => ({
  id,
  slug,
  nom: slug,
  couleur: "#8052ff",
  ordre,
  genre,
  entreprise_id: "e",
  cree_le: "2026-12-01T00:00:00Z",
});

const OP = section("op", "operationnel", 1);
const BU = section("bu", "bureau", 2);
const PR = section("pr", "projets-paralleles", 3);
const DO = section("do", "dossiers", 4, "dossiers");

const MOI = "moi";
const SOPHIE = "sophie";
const LUCAS = "lucas";

function contexte(roles: Record<string, Role>, est_admin = false): Contexte {
  const visibles = est_admin ? [OP, BU, PR] : [OP, BU, PR].filter((s) => roles[s.id]);
  return {
    moi: { id: MOI, email: "moi@rayonnage.test", nom: "Moi", est_admin },
    sections: visibles,
    sectionDossiers: est_admin || roles[DO.id] ? DO : null,
    mesRoles: est_admin ? {} : roles,
    personnes: [
      { id: MOI, nom: "Moi", email: "moi@rayonnage.test" },
      { id: SOPHIE, nom: "Sophie", email: "sophie@rayonnage.test" },
      { id: LUCAS, nom: "Lucas", email: "lucas@rayonnage.test" },
    ],
    acces: [
      ...Object.entries(roles).map(([section_id, role]) => ({ profil_id: MOI, section_id, role })),
      { profil_id: SOPHIE, section_id: OP.id, role: "responsable" as const },
      { profil_id: LUCAS, section_id: OP.id, role: "employe" as const },
    ],
  };
}

describe("employée du Bureau", () => {
  const ctx = contexte({ [BU.id]: "employe" });

  it("ne peut créer que dans le Bureau", () => {
    expect(peutCreerDans(ctx, BU.id)).toBe(true);
    expect(peutCreerDans(ctx, OP.id)).toBe(false);
    expect(sectionsCreables(ctx).map((s) => s.id)).toEqual([BU.id]);
  });

  it("modifie entièrement sa propre tâche, pas celle d'un autre", () => {
    expect(peutModifierEntierement(ctx, { section_id: BU.id, cree_par: MOI, assignee_id: MOI })).toBe(true);
    expect(peutModifierEntierement(ctx, { section_id: BU.id, cree_par: SOPHIE, assignee_id: MOI })).toBe(false);
  });

  it("sur une tâche qui lui est assignée : statut seulement", () => {
    const t = { section_id: BU.id, cree_par: SOPHIE, assignee_id: MOI };
    expect(peutChangerStatut(ctx, t)).toBe(true);
    expect(peutSupprimer(ctx, t)).toBe(false);
  });

  it("ne s'assigne à rien d'autre qu'elle-même", () => {
    expect(assignablesDans(ctx, BU.id).map((p) => p.id)).toEqual([MOI]);
  });

  it("aucun droit sur l'Opérationnel", () => {
    const t = { section_id: OP.id, cree_par: MOI, assignee_id: MOI };
    expect(peutModifierEntierement(ctx, t)).toBe(false);
    expect(peutChangerStatut(ctx, t)).toBe(false);
  });
});

describe("glisser-déposer refusé : le message explique pourquoi", () => {
  const ctx = contexte({ [BU.id]: "employe" });

  it("tâche confiée par quelqu'un d'autre : on peut changer le statut, pas l'horaire", () => {
    const t = { section_id: BU.id, cree_par: SOPHIE, assignee_id: MOI, createur: { nom: "Sophie Martin", email: "sophie@rayonnage.test" } };
    expect(pourquoiNonDeplacable(ctx, t)).toBe("Cette tâche vous a été confiée par Sophie Martin : vous pouvez changer son statut, mais pas son horaire.");
  });

  it("aucun message quand le déplacement est permis", () => {
    expect(pourquoiNonDeplacable(ctx, { section_id: BU.id, cree_par: MOI, assignee_id: MOI })).toBeNull();
  });

  it("message générique dans les autres cas", () => {
    expect(pourquoiNonDeplacable(ctx, { section_id: OP.id, cree_par: SOPHIE, assignee_id: LUCAS })).toBe("Vous ne pouvez pas changer l'horaire de cette tâche.");
  });
});

describe("responsable de l'Opérationnel", () => {
  const ctx = contexte({ [OP.id]: "responsable" });

  it("encadre l'Opérationnel : modifier, supprimer, assigner les membres", () => {
    const t = { section_id: OP.id, cree_par: LUCAS, assignee_id: LUCAS };
    expect(estEncadrement(ctx, OP.id)).toBe(true);
    expect(peutModifierEntierement(ctx, t)).toBe(true);
    expect(peutSupprimer(ctx, t)).toBe(true);
    expect(assignablesDans(ctx, OP.id).map((p) => p.id).sort()).toEqual([LUCAS, MOI, SOPHIE].sort());
  });

  it("n'encadre pas une autre section", () => {
    expect(estEncadrement(ctx, BU.id)).toBe(false);
    expect(sectionsEncadrees(ctx).map((s) => s.id)).toEqual([OP.id]);
  });
});

describe("admin", () => {
  const ctx = contexte({}, true);

  it("encadre toutes les sections", () => {
    expect(sectionsEncadrees(ctx).map((s) => s.id)).toEqual([OP.id, BU.id, PR.id]);
    expect(peutSupprimer(ctx, { section_id: PR.id })).toBe(true);
  });
});

describe("section proposée pour une nouvelle tâche", () => {
  it("celle du calendrier ouvert quand on peut y créer", () => {
    const ctx = contexte({ [BU.id]: "employe", [PR.id]: "employe" });
    expect(sectionParDefaut(ctx, "projets-paralleles")).toBe(PR.id);
  });

  it("sinon la première où l'on peut créer (accueil, Global)", () => {
    const ctx = contexte({ [BU.id]: "employe", [PR.id]: "employe" });
    expect(sectionParDefaut(ctx, null)).toBe(BU.id);
    expect(sectionParDefaut(ctx, "operationnel")).toBe(BU.id);
  });

  it("aucune quand on n'a accès à rien", () => {
    expect(sectionParDefaut(contexte({}), null)).toBeNull();
  });
});

describe("dossiers", () => {
  const pages = (ctx: Contexte) => liensNavigation(ctx).map((l) => l.href);

  it("l'admin et le responsable gèrent, l'employé consulte, les autres ne voient rien", () => {
    expect(peutGererDossiers(contexte({}, true))).toBe(true);
    expect(peutGererDossiers(contexte({ [DO.id]: "responsable" }))).toBe(true);
    expect(peutGererDossiers(contexte({ [DO.id]: "employe" }))).toBe(false);
    expect(peutGererDossiers(contexte({ [OP.id]: "responsable" }))).toBe(false);
  });

  it("la page n'est dans le menu que pour ceux qui y ont accès, après les calendriers", () => {
    expect(pages(contexte({}, true))).toEqual(["/", "/global", "/section/operationnel", "/section/bureau", "/section/projets-paralleles", "/dossiers", "/admin"]);
    expect(pages(contexte({ [DO.id]: "employe" }))).toEqual(["/", "/dossiers"]);
    expect(pages(contexte({ [OP.id]: "responsable" }))).toEqual(["/", "/section/operationnel"]);
  });

  it("n'est jamais proposée pour y ranger une tâche", () => {
    const ctx = contexte({ [OP.id]: "employe", [DO.id]: "responsable" });
    expect(sectionsCreables(ctx).map((s) => s.id)).toEqual(["op"]);
    expect(sectionsEncadrees(contexte({}, true)).map((s) => s.id)).toEqual(["op", "bu", "pr"]);
    expect(toutesMesSections(ctx).map((s) => s.id)).toEqual(["op", "do"]);
  });
});
