import { describe, expect, it } from "vitest";
import { afficherTelephone, normaliserTelephone } from "./telephone";

describe("numéros de téléphone", () => {
  it.each([
    ["06 12 34 56 78", "+33612345678"],
    ["06.12.34.56.78", "+33612345678"],
    ["0612345678", "+33612345678"],
    ["+33 6 12 34 56 78", "+33612345678"],
    ["+33 (0)6 12 34 56 78", "+33612345678"],
    ["0033 6 12 34 56 78", "+33612345678"],
    ["07-98-76-54-32", "+33798765432"],
    ["+32 470 12 34 56", "+32470123456"],
  ])("« %s » devient %s", (saisie, attendu) => {
    expect(normaliserTelephone(saisie)).toBe(attendu);
  });

  it.each([["12345"], ["06 12 34"], ["abc"], ["+0612345678"], [""]])("« %s » est refusé", (saisie) => {
    expect(normaliserTelephone(saisie)).toBeNull();
  });

  it("affichage à la française", () => {
    expect(afficherTelephone("+33612345678")).toBe("06 12 34 56 78");
    expect(afficherTelephone("+32470123456")).toBe("+32470123456");
    expect(afficherTelephone(null)).toBe("");
  });
});
