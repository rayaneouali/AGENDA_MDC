import { describe, expect, it } from "vitest";
import { banniereAAfficher, DELAI_REPORT_MS, detecterPlateforme, estInstallee, estReportee } from "./installation";

const UA = {
  iphoneSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  iphoneChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/138.0.7204.156 Mobile/15E148 Safari/604.1",
  iphoneInstagram:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 380.0.0.0",
  ipadSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
  ipadAncien:
    "Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1.2 Mobile/15E148 Safari/604.1",
  macSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
  androidChrome:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36",
  windowsChrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
};

describe("quel appareil, quel navigateur", () => {
  it.each([
    ["iPhone, Safari", UA.iphoneSafari, 5, "iphone-safari"],
    ["iPhone, Chrome (ne sait pas installer comme Safari)", UA.iphoneChrome, 5, "ios-autre-navigateur"],
    ["iPhone, navigateur d'Instagram", UA.iphoneInstagram, 5, "ios-autre-navigateur"],
    ["iPad récent (se présente comme un Mac, mais tactile)", UA.ipadSafari, 5, "ipad-safari"],
    ["iPad ancien", UA.ipadAncien, 5, "ipad-safari"],
    ["Mac (pas tactile) : ordinateur", UA.macSafari, 0, "autre"],
    ["Android, Chrome", UA.androidChrome, 5, "android"],
    ["PC Windows : ordinateur", UA.windowsChrome, 0, "autre"],
  ])("%s", (_, ua, points, attendu) => {
    expect(detecterPlateforme(ua, points)).toBe(attendu);
  });
});

describe("appli déjà installée", () => {
  it("iPhone : navigator.standalone ; ailleurs : display-mode standalone", () => {
    expect(estInstallee(true, false)).toBe(true);
    expect(estInstallee(undefined, true)).toBe(true);
    expect(estInstallee(false, false)).toBe(false);
    expect(estInstallee(undefined, false)).toBe(false);
  });
});

describe("« Plus tard » : cachée 7 jours", () => {
  const maintenant = Date.UTC(2026, 11, 22, 9, 0);
  it.each([
    ["jamais touché", null, false],
    ["valeur abîmée", "n'importe quoi", false],
    ["il y a 1 jour", String(maintenant - 86_400_000), true],
    ["il y a 6 jours et 23 h", String(maintenant - DELAI_REPORT_MS + 3_600_000), true],
    ["il y a 7 jours pile : elle revient", String(maintenant - DELAI_REPORT_MS), false],
    ["il y a 30 jours", String(maintenant - 30 * 86_400_000), false],
    ["date dans le futur (horloge déréglée) : elle revient", String(maintenant + 86_400_000), false],
  ])("%s", (_, valeur, attendu) => {
    expect(estReportee(valeur, maintenant)).toBe(attendu);
  });
});

describe("quelle bannière", () => {
  const base = { installee: false, reportee: false, installationProposee: false };
  it("iPhone et iPad dans Safari : les étapes", () => {
    expect(banniereAAfficher({ ...base, plateforme: "iphone-safari" })).toBe("iphone");
    expect(banniereAAfficher({ ...base, plateforme: "ipad-safari" })).toBe("ipad");
  });
  it("Android : seulement quand Chrome propose l'installation (bouton « Installer »)", () => {
    expect(banniereAAfficher({ ...base, plateforme: "android" })).toBeNull();
    expect(banniereAAfficher({ ...base, plateforme: "android", installationProposee: true })).toBe("android");
  });
  it("rien sur ordinateur, même si Chrome propose l'installation", () => {
    expect(banniereAAfficher({ ...base, plateforme: "autre", installationProposee: true })).toBeNull();
  });
  it("rien dans un autre navigateur sur iPhone", () => {
    expect(banniereAAfficher({ ...base, plateforme: "ios-autre-navigateur" })).toBeNull();
  });
  it("rien si l'appli est installée ou si « Plus tard » a été touché", () => {
    expect(banniereAAfficher({ ...base, plateforme: "iphone-safari", installee: true })).toBeNull();
    expect(banniereAAfficher({ ...base, plateforme: "iphone-safari", reportee: true })).toBeNull();
    expect(banniereAAfficher({ ...base, plateforme: "android", installationProposee: true, reportee: true })).toBeNull();
  });
});
