import { describe, expect, it } from "vitest";
import { jourDe } from "./dossiers";
import { cleNom, dejaPrevus, encoreAilleurs, garsDuJour, joursACocher, joursDuMois, lireNoms, nomPropre, questionVeille, recapituler, semaineDe, semaineVoisine, veilleDe } from "./pointage";

const auj = jourDe("2026-12-23").set({ hour: 23, minute: 50 }); // un mercredi
const dossier = { debut: "2026-12-10", fin: "2027-01-08" };
const gars = (id: string, nom: string, actif = true) => ({ id, nom, actif });
const j = (equipier_id: string, dossier_id: string, jour: string) => ({ equipier_id, dossier_id, jour });

describe("cocher un jour", () => {
  it("la semaine va du lundi au dimanche, même au changement d'année et d'heure", () => {
    expect(semaineDe("2027-01-03")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(semaineDe("2026-03-25").at(-1)).toBe("2026-03-29");
  });
  it("s'arrête à aujourd'hui, ou à la fin du dossier", () => {
    expect(joursACocher(dossier, auj)).toEqual({ debut: "2026-12-10", fin: "2026-12-23" });
    expect(joursACocher({ debut: "2026-11-02", fin: "2026-11-20" }, auj)).toEqual({ debut: "2026-11-02", fin: "2026-11-20" });
    expect(joursACocher({ debut: "2026-12-23", fin: "2026-12-30" }, auj)).toEqual({ debut: "2026-12-23", fin: "2026-12-23" });
    expect(joursACocher({ debut: "2026-12-24", fin: "2026-12-30" }, auj)).toBeNull();
  });
  it("change de semaine sans sortir du dossier", () => {
    const limites = joursACocher(dossier, auj)!;
    expect(semaineVoisine("2026-12-23", -1, limites)).toBe("2026-12-16");
    expect(semaineVoisine("2026-12-16", -1, limites)).toBe("2026-12-10");
    expect(semaineVoisine("2026-12-18", 1, limites)).toBe("2026-12-23");
  });
  it("les mêmes qu'hier : le dernier jour pointé avant, jamais après", () => {
    const jours = [j("a", "D1", "2026-12-18"), j("b", "D1", "2026-12-18"), j("a", "D1", "2026-12-17"), j("c", "D1", "2026-12-23")];
    expect(veilleDe(jours, "2026-12-21")).toEqual({ jour: "2026-12-18", equipiers: ["a", "b"] });
    expect(veilleDe(jours, "2026-12-18")).toEqual({ jour: "2026-12-17", equipiers: ["a"] });
    expect(veilleDe(jours, "2026-12-17")).toBeNull();
  });
  it("avant le début : qui est déjà pris sur un autre dossier", () => {
    const d = (id: string, debut: string, fin: string) => ({ id, debut, fin });
    const p1 = d("P1", "2027-01-04", "2027-01-15");
    const tous = [p1, d("P2", "2027-01-15", "2027-01-29"), d("P3", "2027-01-18", "2027-01-29"), d("EC", "2026-12-01", "2027-01-08"), d("FINI", "2026-12-01", "2026-12-31")];
    const equipes = [["P1", "a"], ["P2", "b"], ["P3", "c"], ["EC", "e"]].map(([dossier_id, equipier_id]) => ({ dossier_id, equipier_id }));
    // b : un seul jour en commun suffit. c : dossier d'après. e : dossier déjà commencé, on y coche jour par jour.
    expect([...dejaPrevus(equipes, p1, tous, auj)].map(([id, x]) => [id, x.id])).toEqual([["b", "P2"]]);
    // a a fini sur EC mais est passé ailleurs depuis ; k y est encore ; f est sur un dossier terminé avant P1.
    const jours = [j("a", "EC", "2026-12-21"), j("a", "FINI", "2026-12-22"), j("k", "FINI", "2026-12-18"), j("k", "EC", "2026-12-22"), j("f", "FINI", "2026-12-22")];
    expect([...encoreAilleurs(jours, p1, tous, auj)].map(([id, x]) => [id, x.id])).toEqual([["k", "EC"]]);
  });
  it("pose la question avec le bon jour", () => {
    expect(questionVeille("2026-12-22", "2026-12-23", auj)).toBe("Les mêmes qu'hier ?");
    expect(questionVeille("2026-12-18", "2026-12-21", auj)).toBe("Les mêmes que vendredi ?");
    expect(questionVeille("2026-12-14", "2026-12-21", auj)).toBe("Les mêmes que le 14 déc. ?");
  });
  it("montre le chef, puis les habitués du dossier, et ne bouge pas quand on coche", () => {
    const liste = [gars("a", "Ali"), gars("b", "Bruno"), gars("k", "Karim"), gars("p", "Paul", false), gars("z", "Zoé")];
    const avant = [j("k", "D1", "2026-12-21"), j("p", "D1", "2026-12-21")];
    const ordre = (jours: typeof avant) => garsDuJour(liste, jours, "2026-12-22", "z").map((e) => e.id);
    expect(ordre(avant)).toEqual(["z", "k", "a", "b"]);
    expect(ordre([...avant, j("b", "D1", "2026-12-22")])).toEqual(["z", "k", "a", "b"]);
    expect(garsDuJour(liste, [], "2026-12-22", null, ["z"]).map((e) => e.id)).toEqual(["z", "a", "b", "k"]); // prévu : en haut
    expect(garsDuJour(liste, avant, "2026-12-21", null).map((e) => e.id)).toContain("p"); // parti depuis, mais coché ce jour-là
  });
});

describe("compter", () => {
  const equipe = [gars("z", "Zoé"), gars("k", "Karim"), gars("p", "Paul", false), gars("m", "Marc", false), gars("e", "Élie")];
  const jours = [j("k", "D1", "2026-12-21"), j("k", "D1", "2026-12-22"), j("k", "D2", "2026-11-30"), j("k", "D2", "2026-11-27"), j("k", "D2", "2026-12-23"), j("m", "D1", "2026-12-21")];
  const lignes = recapituler(equipe, jours);

  it("additionne les jours, par dossier et par mois", () => {
    const karim = lignes.find((l) => l.equipier.id === "k")!;
    expect(karim.total).toBe(5);
    expect(karim.dossiers).toEqual([{ dossierId: "D2", jours: 3 }, { dossierId: "D1", jours: 2 }]);
    expect(karim.parJour.get("2026-12-22")).toBe("D1");
    expect([joursDuMois(karim, "2026-12"), joursDuMois(karim, "2026-11"), joursDuMois(karim, "2026-10")]).toEqual([3, 2, 0]);
  });
  it("montre ceux qui ont zéro jour, mais pas les anciens qui n'ont pas travaillé", () => {
    expect(lignes.map((l) => `${l.equipier.nom} ${l.total}`)).toEqual(["Élie 0", "Karim 5", "Marc 1", "Zoé 0"]);
  });
});

describe("noms", () => {
  it("met les majuscules quand on tape vite", () => {
    expect(nomPropre("  karim   benali ")).toBe("Karim Benali");
    expect(nomPropre("élie saint-jean d'arc")).toBe("Élie Saint-Jean D'Arc");
    expect(nomPropre("Karim de Souza")).toBe("Karim de Souza");
  });
  it("lit plusieurs noms d'un coup, sans doublon", () => {
    const l = [gars("1", "Karim Benali"), gars("2", "Rémi Akar", false)];
    const r = lireNoms("ali haddad, KARIM benali\nremi akar;  Ali Haddad ,, \nBruno", l);
    expect(r.nouveaux).toEqual(["Ali Haddad", "Bruno"]);
    expect(r.dejaLa.map((e) => e.id)).toEqual(["1"]);
    expect(r.reviennent.map((e) => e.id)).toEqual(["2"]);
    expect(cleNom(" RÉMI  Dupont")).toBe("remi dupont");
  });
});
