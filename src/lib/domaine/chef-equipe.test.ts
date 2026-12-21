import { describe, expect, it } from "vitest";
import { aChefEquipe } from "./chef-equipe";

describe("case « chef d'équipe »", () => {
  it("seulement dans la section Opérationnel", () => {
    expect(aChefEquipe({ slug: "operationnel" })).toBe(true);
    expect(aChefEquipe({ slug: "bureau" })).toBe(false);
    expect(aChefEquipe({ slug: "projets-paralleles" })).toBe(false);
    expect(aChefEquipe(undefined)).toBe(false);
  });
});
