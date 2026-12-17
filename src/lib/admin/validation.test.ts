import { describe, expect, it } from "vitest";
import { estRole, normaliserEmail, normaliserNom, sectionsConnues, validerAcces } from "./validation";

const OPERATIONNEL = "b0000000-0000-4000-8000-000000000001";
const BUREAU = "b0000000-0000-4000-8000-000000000002";

describe("validerAcces", () => {
  it("accepte une liste d'accès valide", () => {
    expect(
      validerAcces([
        { sectionId: OPERATIONNEL, role: "employe" },
        { sectionId: BUREAU, role: "responsable" },
      ]),
    ).toEqual([
      { sectionId: OPERATIONNEL, role: "employe" },
      { sectionId: BUREAU, role: "responsable" },
    ]);
  });

  it.each([
    ["liste vide", []],
    ["pas une liste", { sectionId: OPERATIONNEL, role: "employe" }],
    ["identifiant de section invalide", [{ sectionId: "operationnel", role: "employe" }]],
    ["rôle admin (jamais donné par l'application)", [{ sectionId: OPERATIONNEL, role: "admin" }]],
    ["rôle inconnu", [{ sectionId: OPERATIONNEL, role: "patron" }]],
    ["deux fois la même section", [{ sectionId: OPERATIONNEL, role: "employe" }, { sectionId: OPERATIONNEL, role: "responsable" }]],
    ["liste démesurée", Array.from({ length: 51 }, (_, i) => ({ sectionId: `b0000000-0000-4000-8000-${String(i).padStart(12, "0")}`, role: "employe" }))],
  ])("refuse : %s", (_, saisie) => {
    expect(validerAcces(saisie)).toBeNull();
  });
});

describe("sectionsConnues", () => {
  const enBase = [{ id: OPERATIONNEL }, { id: BUREAU }];

  it("vrai quand toutes les sections demandées existent", () => {
    expect(sectionsConnues([{ sectionId: BUREAU, role: "employe" }], enBase)).toBe(true);
  });

  it("faux dès qu'une section demandée n'existe pas", () => {
    expect(
      sectionsConnues(
        [
          { sectionId: BUREAU, role: "employe" },
          { sectionId: "b0000000-0000-4000-8000-0000000000ff", role: "employe" },
        ],
        enBase,
      ),
    ).toBe(false);
  });
});

describe("contrôles simples", () => {
  it("rôles acceptés : employé et responsable seulement", () => {
    expect(estRole("employe")).toBe(true);
    expect(estRole("responsable")).toBe(true);
    expect(estRole("admin")).toBe(false);
  });

  it("email : nettoyé et mis en minuscules, refusé s'il est invalide", () => {
    expect(normaliserEmail("  Nadia.Haddad@Rayonnage.TEST ")).toBe("nadia.haddad@rayonnage.test");
    expect(normaliserEmail("pas-un-email")).toBeNull();
    expect(normaliserEmail(42)).toBeNull();
  });

  it("nom : espaces en trop retirés, vide = pas de nom", () => {
    expect(normaliserNom("  Nadia   Haddad ")).toBe("Nadia Haddad");
    expect(normaliserNom("   ")).toBeNull();
  });
});
