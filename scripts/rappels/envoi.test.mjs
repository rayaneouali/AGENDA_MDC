import { describe, expect, it, vi } from "vitest";
import { construireNotification, envoyerRappel } from "./envoi.mjs";

const maintenant = new Date("2026-12-20T14:00:00Z"); // 15h00 à Paris

describe("contenu de la notification", () => {
  it("rappel la veille", () => {
    const n = construireNotification({ rappel: "veille", titre: "Réception palettes", debut: "2026-12-21T07:00:00Z", section: "Opérationnel", maintenant, tacheId: "t1" });
    expect(n).toMatchObject({ titre: "URGENT · demain 08h00", corps: "Réception palettes — Opérationnel", url: "/", tag: "rappel-t1" });
  });
  it("rappel une heure avant", () => {
    const n = construireNotification({ rappel: "heure", titre: "Chargement quai 3", debut: "2026-12-20T14:45:00Z", section: "Bureau", maintenant });
    expect(n.titre).toBe("URGENT · dans 45 min (15h45)");
  });
});

function outils({ push = [], sms = { ok: true, detail: "ok" } } = {}) {
  return {
    abonnements: vi.fn(async () => push.map((_, i) => ({ id: `a${i}` }))),
    envoyerPush: vi.fn(async (a) => push[Number(a.id.slice(1))]),
    supprimerAbonnement: vi.fn(async () => {}),
    envoyerSms: vi.fn(async () => sms),
  };
}
const rappel = { profil_id: "p1", telephone: "+33612345678", notifications: true };

describe("notification d'abord, SMS en secours", () => {
  it("notification reçue : pas de SMS (gratuit)", async () => {
    const o = outils({ push: [{ ok: true }] });
    const r = await envoyerRappel(rappel, o);
    expect(r).toMatchObject({ reussi: true, canal: "notification" });
    expect(o.envoyerSms).not.toHaveBeenCalled();
  });

  it("au moins un appareil reçoit : c'est réussi, l'abonnement expiré est oublié", async () => {
    const o = outils({ push: [{ ok: false, expire: true, detail: "410" }, { ok: true }] });
    const r = await envoyerRappel(rappel, o);
    expect(r.canal).toBe("notification");
    expect(o.supprimerAbonnement).toHaveBeenCalledWith("a0");
    expect(o.envoyerSms).not.toHaveBeenCalled();
  });

  it("aucune notification reçue : SMS de secours", async () => {
    const o = outils({ push: [{ ok: false, expire: true, detail: "410" }] });
    const r = await envoyerRappel(rappel, o);
    expect(r).toMatchObject({ reussi: true, canal: "sms" });
    expect(o.envoyerSms).toHaveBeenCalledWith("+33612345678");
  });

  it("pas d'appareil abonné : SMS directement", async () => {
    const o = outils();
    const r = await envoyerRappel({ ...rappel, notifications: false }, o);
    expect(r.canal).toBe("sms");
    expect(o.abonnements).not.toHaveBeenCalled();
  });

  it("notifications seulement (pas de numéro) et échec : rien d'autre, échec noté", async () => {
    const o = outils({ push: [{ ok: false, expire: false, detail: "erreur réseau" }] });
    const r = await envoyerRappel({ ...rappel, telephone: null }, o);
    expect(r).toMatchObject({ reussi: false, canal: null });
    expect(o.supprimerAbonnement).not.toHaveBeenCalled();
    expect(o.envoyerSms).not.toHaveBeenCalled();
  });

  it("notifications non configurées sur le serveur : SMS", async () => {
    const o = { ...outils({ push: [{ ok: true }] }), envoyerPush: undefined };
    const r = await envoyerRappel(rappel, o);
    expect(r.canal).toBe("sms");
  });
});
