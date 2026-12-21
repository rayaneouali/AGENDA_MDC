import { describe, expect, it } from "vitest";
import { cleEnOctets, etatNotifications } from "./notifications";

const base = {
  cleConfiguree: true,
  plateforme: "android" as const,
  installee: false,
  supportees: true,
  permission: "default" as NotificationPermission,
  abonne: false,
};

describe("état des notifications sur cet appareil", () => {
  it("Android dans Chrome : bouton « Activer » directement, sans installer", () => {
    expect(etatNotifications(base)).toBe("inactif");
  });
  it("iPhone dans Safari, appli pas installée : il faut l'ajouter à l'écran d'accueil", () => {
    expect(etatNotifications({ ...base, plateforme: "iphone-safari", supportees: false })).toBe("installer");
    expect(etatNotifications({ ...base, plateforme: "ipad-safari" })).toBe("installer");
  });
  it("iPhone, appli installée : bouton « Activer »", () => {
    expect(etatNotifications({ ...base, plateforme: "iphone-safari", installee: true })).toBe("inactif");
  });
  it("activées, refusées, non prises en charge, serveur pas prêt", () => {
    expect(etatNotifications({ ...base, permission: "granted", abonne: true })).toBe("actif");
    expect(etatNotifications({ ...base, permission: "denied" })).toBe("bloque");
    expect(etatNotifications({ ...base, supportees: false })).toBe("non-supporte");
    expect(etatNotifications({ ...base, cleConfiguree: false })).toBe("non-configure");
  });
  it("abonnement présent mais permission retirée depuis : on repropose d'activer", () => {
    expect(etatNotifications({ ...base, permission: "default", abonne: true })).toBe("inactif");
  });
});

describe("clé publique", () => {
  it("base64url → octets", () => {
    expect(Array.from(cleEnOctets("AQID_-8"))).toEqual([1, 2, 3, 255, 239]);
  });
});
