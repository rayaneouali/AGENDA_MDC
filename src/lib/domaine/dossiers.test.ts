import { describe, expect, it } from "vitest";
import {
  COULEURS_DOSSIER, couleurProposee, decaler, deplacerPeriode, dureeJours, DUREES, echeance, enMemeTemps, etatDossier, fenetre, finApres, garderLaDuree, jourDe, joursDeTravail,
  partEcoulee, placeAujourdhui, placer, reperesJours, reperesMois, texteDates, titreFenetre, trier, versDate,
} from "./dossiers";

const auj = jourDe("2026-03-10").set({ hour: 23, minute: 30 });
const d = (debut: string, fin: string) => ({ debut, fin });

describe("dates d'un dossier", () => {
  it("compte le premier et le dernier jour, même au changement d'heure", () => {
    expect(dureeJours(d("2026-03-02", "2026-03-02"))).toBe(1);
    expect(dureeJours(d("2026-03-28", "2026-03-30"))).toBe(3); // passage à l'heure d'été le 29
    expect(dureeJours(d("2026-10-24", "2026-10-26"))).toBe(3); // retour à l'heure d'hiver le 25
  });

  it("une semaine va du lundi au vendredi", () => {
    // 2026-03-02 est un lundi.
    expect(finApres("2026-03-02", { weeks: 1 })).toBe("2026-03-06");
    expect(finApres("2026-03-02", { weeks: 2 })).toBe("2026-03-13");
    expect(joursDeTravail(d("2026-03-02", "2026-03-06"))).toBe(5);
    expect(joursDeTravail(d("2026-03-02", "2026-03-13"))).toBe(10);
    expect(joursDeTravail(d("2026-03-07", "2026-03-08"))).toBe(0);
  });

  it("toutes les durées finissent un vendredi, jamais avant le début, quel que soit le premier jour", () => {
    for (let i = 0; i < 400; i++) {
      const debut = versDate(jourDe("2026-01-01").plus({ days: i }));
      const fins = DUREES.map((x) => finApres(debut, x.ajout));
      expect(fins.map((f) => jourDe(f).weekday)).toEqual([5, 5, 5, 5]);
      expect([debut, ...fins]).toEqual([debut, ...fins].sort());
      expect(new Set(fins).size).toBe(4);
      expect(joursDeTravail({ debut, fin: fins[0] })).toBeGreaterThanOrEqual(4);
    }
  });

  it("changer le premier jour garde la durée choisie", () => {
    expect(garderLaDuree(d("2026-03-02", "2026-03-06"), "2026-03-09")).toBe("2026-03-13"); // 1 semaine
    expect(garderLaDuree(d("2026-03-02", "2026-03-06"), "2026-03-10")).toBe("2026-03-13"); // 1 semaine, mais dès le mardi
    expect(garderLaDuree(d("2026-03-02", "2026-03-04"), "2026-03-05")).toBe("2026-03-06"); // 3 jours : pas de fin un samedi
    expect(garderLaDuree(d("2026-03-02", "2026-03-07"), "2026-03-09")).toBe("2026-03-14"); // fini un samedi exprès
  });

  it("à venir, en cours, terminé : les deux bornes sont incluses", () => {
    expect(etatDossier(d("2026-03-11", "2026-03-20"), auj)).toBe("a_venir");
    expect(etatDossier(d("2026-03-10", "2026-03-20"), auj)).toBe("en_cours");
    expect(etatDossier(d("2026-03-01", "2026-03-10"), auj)).toBe("en_cours");
    expect(etatDossier(d("2026-03-01", "2026-03-09"), auj)).toBe("termine");
  });

  it("dit clairement où on en est", () => {
    expect(echeance(d("2026-03-11", "2026-03-20"), auj)).toBe("Demain");
    expect(echeance(d("2026-03-15", "2026-03-20"), auj)).toBe("Dans 5 jours");
    expect(echeance(d("2026-03-01", "2026-03-11"), auj)).toBe("Reste 1 jour");
    expect(echeance(d("2026-03-01", "2026-03-10"), auj)).toBe("Dernier jour");
    expect(echeance(d("2026-03-01", "2026-03-09"), auj)).toBe("Terminé");
  });

  it("affiche l'année seulement quand elle change", () => {
    expect(texteDates(d("2026-03-02", "2026-04-20"), auj)).toBe("2 mars → 20 avr.");
    expect(texteDates(d("2026-12-20", "2027-01-05"), auj)).toBe("20 déc. → 5 janv. 2027");
    expect(texteDates(d("2027-01-04", "2027-02-12"), auj)).toBe("4 janv. → 12 févr. 2027");
    expect(texteDates(d("2025-12-20", "2027-02-12"), auj)).toBe("20 déc. 2025 → 12 févr. 2027");
  });
});

describe("période affichée", () => {
  it("un mois, trois mois ou douze mois, à partir du mois en cours", () => {
    expect(fenetre("mois", auj).jours).toBe(31);
    expect([versDate(fenetre("trimestre", auj).debut), fenetre("trimestre", auj).jours]).toEqual(["2026-03-01", 92]);
    expect([versDate(fenetre("annee", auj).debut), fenetre("annee", auj).jours]).toEqual(["2026-03-01", 365]);
  });

  it("change de période", () => {
    expect(versDate(deplacerPeriode("trimestre", auj, 1))).toBe("2026-04-01");
    expect(versDate(deplacerPeriode("mois", jourDe("2026-03-31"), -1))).toBe("2026-02-01");
    expect(versDate(deplacerPeriode("annee", auj, 1))).toBe("2026-06-01");
  });

  it("donne un titre lisible", () => {
    expect(titreFenetre("mois", fenetre("mois", auj))).toBe("mars 2026");
    expect(titreFenetre("trimestre", fenetre("trimestre", auj))).toBe("mars – mai 2026");
    expect(titreFenetre("trimestre", fenetre("trimestre", jourDe("2026-12-26")))).toBe("déc. – févr. 2027");
    expect(titreFenetre("annee", fenetre("annee", auj))).toBe("mars – févr. 2027");
  });

  it("place les mois et les jours", () => {
    const f = fenetre("trimestre", auj);
    expect(reperesMois(f).map((m) => m.long)).toEqual(["mars", "avril", "mai"]);
    expect(reperesMois(f).reduce((t, m) => t + m.largeur, 0)).toBeCloseTo(100);
    expect(reperesJours(f, true)[0].cle).toBe("2026-03-02");
    expect(reperesJours(fenetre("mois", auj), false)).toHaveLength(31);
  });
});

describe("place d'un dossier sur la frise", () => {
  const f = fenetre("mois", jourDe("2026-04-10")); // avril : 30 jours

  it("du premier au dernier jour inclus", () => {
    expect(placer(d("2026-04-01", "2026-04-30"), f)).toEqual({ gauche: 0, largeur: 100, avant: false, apres: false });
    expect(placer(d("2026-04-16", "2026-04-18"), f)).toEqual({ gauche: 50, largeur: 10, avant: false, apres: false });
  });

  it("coupé quand il déborde, absent quand il est ailleurs", () => {
    expect(placer(d("2026-03-01", "2026-04-03"), f)).toEqual({ gauche: 0, largeur: 10, avant: true, apres: false });
    expect(placer(d("2026-04-28", "2026-06-01"), f)).toMatchObject({ gauche: 90, avant: false, apres: true });
    expect(placer(d("2026-03-01", "2026-03-31"), f)).toBeNull();
    expect(placer(d("2026-05-01", "2026-05-02"), f)).toBeNull();
  });

  it("deux dossiers aux mêmes dates ont la même place : chacun a sa ligne", () => {
    expect(placer(d("2026-04-05", "2026-04-20"), f)).toEqual(placer(d("2026-04-05", "2026-04-20"), f));
  });

  it("part déjà écoulée", () => {
    expect(partEcoulee(d("2026-04-01", "2026-04-20"), f, jourDe("2026-04-10"))).toBe(47.5);
    expect(partEcoulee(d("2026-04-11", "2026-04-20"), f, jourDe("2026-04-10"))).toBe(0);
    expect(partEcoulee(d("2026-04-01", "2026-04-05"), f, jourDe("2026-04-10"))).toBe(100);
  });
});

describe("aujourd'hui et chevauchements", () => {
  it("place le trait au milieu de la journée, ou nulle part", () => {
    const f = fenetre("mois", jourDe("2026-04-10"));
    expect(placeAujourdhui(f, jourDe("2026-04-15").set({ hour: 23 }))).toBeCloseTo((14.5 / 30) * 100);
    expect(placeAujourdhui(f, auj)).toBeNull();
    expect(placeAujourdhui(f, jourDe("2026-05-01"))).toBeNull();
  });
  it("trouve les dossiers superposés, même pour un seul jour commun", () => {
    const l = [["a", "2026-03-01", "2026-03-10"], ["b", "2026-03-10", "2026-03-20"], ["c", "2026-03-11", "2026-03-12"]].map(([id, debut, fin]) => ({ id, debut, fin }));
    expect(enMemeTemps(l, l[0], "a").map((x) => x.id)).toEqual(["b"]);
    expect(enMemeTemps(l, l[1], "b").map((x) => x.id)).toEqual(["a", "c"]);
  });
});

describe("déplacer et prolonger", () => {
  const x = d("2026-03-27", "2026-03-30");
  it("déplace sans changer la durée, changement d'heure compris", () => {
    expect(decaler(x, "bouger", 3)).toEqual(d("2026-03-30", "2026-04-02"));
    expect(decaler(x, "bouger", -30)).toEqual(d("2026-02-25", "2026-02-28"));
  });
  it("change un seul bord, et garde au moins un jour", () => {
    expect(decaler(x, "fin", 5)).toEqual(d("2026-03-27", "2026-04-04"));
    expect(decaler(x, "fin", -10)).toEqual(d("2026-03-27", "2026-03-27"));
    expect(decaler(x, "debut", 10)).toEqual(d("2026-03-30", "2026-03-30"));
  });
});

describe("liste et couleurs", () => {
  it("trie par début, puis par fin, puis par nom", () => {
    const l = [["B", "2026-03-02", "2026-03-09"], ["A", "2026-03-02", "2026-03-09"], ["C", "2026-03-02", "2026-03-05"], ["D", "2026-02-01", "2026-09-01"]];
    expect(trier(l.map(([nom, debut, fin]) => ({ nom, debut, fin }))).map((x) => x.nom)).toEqual(["D", "C", "A", "B"]);
  });
  it("propose une couleur encore libre, puis la moins utilisée", () => {
    const pris = COULEURS_DOSSIER.map((c) => ({ ...d("2026-03-01", "2026-04-01"), couleur: c.valeur as string }));
    expect(couleurProposee([], auj)).toBe("#8052ff");
    expect(couleurProposee(pris.slice(0, 2), auj)).toBe("#2fcf9b");
    expect(couleurProposee([...pris, pris[0]], auj)).toBe("#4c9dff");
    expect(couleurProposee([{ ...pris[0], fin: "2026-03-02" }], auj)).toBe("#8052ff"); // un dossier terminé libère sa couleur
  });
  it("n'utilise ni le rouge de l'urgence ni l'ambre", () => {
    expect(COULEURS_DOSSIER.map((c) => c.valeur)).not.toContain("#ff4d5e");
    expect(COULEURS_DOSSIER.map((c) => c.valeur)).not.toContain("#ffb829");
  });
});
