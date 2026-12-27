import { describe, expect, it } from "vitest";
import { composerCle, emailAssistant, estAssistant, lireCle, numeroAssistant } from "./cle";
import { noterRefus, oublierRefus, tropDeRefus } from "./essais";
import { filtresParis, heuresParis, lireCorps, MODE_D_EMPLOI, refusDemande } from "./demande";

const A = "a0000000-0000-4000-8000-000000000001";
const B = "a0000000-0000-4000-8000-000000000002";

describe("clé de l'assistant", () => {
  const secret = "a".repeat(43);
  it("se relit, et ne désigne qu'un compte assistant", () => {
    const cle = composerCle("0123456789abcdef", secret);
    expect(lireCle(`Bearer ${cle}`)).toEqual({ email: "assistant-0123456789abcdef@acces.invalid", secret });
    expect(numeroAssistant(emailAssistant("0123456789abcdef"))).toBe("0123456789abcdef");
    expect(estAssistant({ email: emailAssistant("0123456789abcdef") })).toBe(true);
    expect(estAssistant({ email: "assistant-chef@mdc.fr" })).toBe(false);
  });
  it.each([null, "", "Bearer", `Basic ${composerCle("0123456789abcdef", secret)}`, `Bearer mdc_patron@mdc.fr_${secret}`, `Bearer mdc_0123456789abcdef_${secret}x`, "Bearer mdc_0123456789abcdef_court"])("refuse %s", (v) => {
    expect(lireCle(v)).toBeNull();
  });
  it("après 10 refus en 5 minutes, on attend", () => {
    oublierRefus();
    for (let i = 0; i < 10; i++) {
      expect(tropDeRefus(1000)).toBe(false);
      noterRefus(1000);
    }
    expect(tropDeRefus(1000 + 299_000)).toBe(true);
    expect(tropDeRefus(1000 + 300_000)).toBe(false);
    oublierRefus();
  });
});

describe("demandes de l'assistant", () => {
  const refus = (table: string, methode: "GET" | "POST" | "PATCH" | "DELETE", q = "") => refusDemande(table, methode, new URLSearchParams(q));

  it("accepte tout ce qu'une personne fait dans l'agenda", () => {
    for (const [t, m, q] of [
      ["taches", "GET", "select=id"], ["taches", "POST", ""], ["taches", "PATCH", `id=eq.${A}`], ["taches", "DELETE", `id=in.(${A},${B})`],
      ["dossiers", "POST", ""], ["dossiers", "PATCH", `id=eq.${A}`], ["dossiers", "DELETE", `id=eq.${A}`],
      ["jours_travailles", "DELETE", `dossier_id=eq.${A}&jour=eq.2027-01-05`], ["dossiers_equipe", "DELETE", `dossier_id=eq.${A}&equipier_id=eq.${B}`],
      ["equipiers", "PATCH", `id=eq.${A}`], ["profils", "GET", ""],
    ] as const) expect(refus(t, m, q), `${m} ${t}`).toBeNull();
  });
  it.each(["", "id=not.is.null", "id=neq.x", `id=gte.${A}`, "titre=like.*", `id=eq.${A}&id=not.is.null`, `id=in.(${Array(51).fill(A).join(",")})`, "id=in.()", `or=(id.eq.${A},id.not.is.null)`])(
    "pas de suppression ni de changement en masse : « %s »",
    (q) => {
      expect(refus("taches", "DELETE", q)).toMatch(/en masse/);
      expect(refus("dossiers", "PATCH", q)).toMatch(/en masse/);
    },
  );
  it("les jours s'effacent un dossier et une date à la fois", () => {
    expect(refus("jours_travailles", "DELETE", `dossier_id=eq.${A}`)).toMatch(/jour/);
    expect(refus("jours_travailles", "DELETE", `dossier_id=eq.${A}&jour=gte.2000-01-01`)).toMatch(/jour/);
  });
  it("ni numéros de téléphone, ni droits, ni entreprises, ni autre adresse", () => {
    for (const t of ["coordonnees", "acces_sections", "entreprises", "abonnements_push", "rpc/x", "../auth/v1/user", "constructor", "__proto__"]) expect(refus(t, "GET")).toMatch(/Table inconnue/);
    for (const m of ["POST", "PATCH", "DELETE"] as const) for (const t of ["profils", "sections"]) expect(refus(t, m, `id=eq.${A}`)).toMatch(/n'existe pas/);
    expect(refus("equipiers", "DELETE", `id=eq.${A}`)).toMatch(/n'existe pas/);
    expect(Object.keys(MODE_D_EMPLOI.tables)).not.toContain("acces_sections");
  });
  it("une heure sans fuseau est celle de Paris, hiver comme été", () => {
    expect(lireCorps("taches", "POST", [{ titre: "a", debut: "2027-01-05T08:30" }, { titre: "b", debut: "2027-07-05T08:30", fin: null }])).toEqual({
      ok: true,
      corps: [{ titre: "a", debut: "2027-01-05T07:30:00.000Z" }, { titre: "b", debut: "2027-07-05T06:30:00.000Z", fin: null }],
    });
    expect(lireCorps("taches", "PATCH", { debut: "2027-01-05T08:30:00+01:00" })).toEqual({ ok: true, corps: { debut: "2027-01-05T07:30:00.000Z" } });
    expect(lireCorps("dossiers", "POST", { debut: "2027-01-05" })).toEqual({ ok: true, corps: { debut: "2027-01-05" } });
    expect(filtresParis("taches", new URLSearchParams("debut=gte.2027-01-05&debut=lt.2027-01-05T12:00&titre=eq.x")).getAll("debut")).toEqual(["gte.2027-01-04T23:00:00.000Z", "lt.2027-01-05T11:00:00.000Z"]);
    expect(filtresParis("dossiers", new URLSearchParams("debut=gte.2027-01-05")).get("debut")).toBe("gte.2027-01-05");
    expect(heuresParis("taches", [{ id: 1, debut: "2027-01-05T07:30:00+00:00", fin: null }])).toEqual([{ id: 1, debut: "2027-01-05T08:30:00+01:00", fin: null }]);
  });
  it.each([
    ["taches", "POST", { debut: "2027-01-05" }, /Ligne 1, debut/],
    ["taches", "POST", [{ debut: "2027-01-05T08:30" }, { debut: "2027-02-30T08:30" }], /Ligne 2, debut/],
    ["taches", "PATCH", [{ titre: "x" }], /un seul objet/],
    ["taches", "PATCH", {}, /non vide/],
    ["dossiers", "POST", [], /Entre 1 et 50/],
    ["dossiers", "POST", Array(51).fill({ nom: "x" }), /Entre 1 et 50/],
    ["dossiers", "POST", "texte", /objet JSON/],
    ["dossiers", "POST", null, /objet JSON/],
  ] as const)("corps refusé : %s %s %j", (table, methode, corps, message) => {
    const r = lireCorps(table, methode, corps);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreur).toMatch(message);
  });
});
