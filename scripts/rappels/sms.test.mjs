import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { construireMessage, envoyerSmsOvh, masquerNumero, signatureOvh, tientEnUnSms, versAlphabetSms } from "./sms.mjs";

describe("texte du SMS", () => {
  const maintenant = new Date("2026-12-20T15:00:00+01:00");

  it("rappel de la veille : jour et heure de Paris", () => {
    expect(
      construireMessage({
        rappel: "veille",
        titre: "Livraison palettes entrepôt Bonneuil",
        debut: "2026-12-21T07:00:00Z",
        section: "Opérationnel",
        maintenant,
        site: "mdc.gleamly.fr",
      }),
    ).toBe("MDCORP - URGENT demain 08h00 : Livraison palettes entrepot Bonneuil (Opérationnel). mdc.gleamly.fr");
  });

  it("rappel de l'heure : minutes restantes et heure", () => {
    expect(
      construireMessage({ rappel: "heure", titre: "Chargement quai 3", debut: "2026-12-20T14:45:00Z", section: "Bureau", maintenant, site: "mdc.gleamly.fr" }),
    ).toBe("MDCORP - URGENT dans 45 min (15h45) : Chargement quai 3 (Bureau). mdc.gleamly.fr");
  });

  it("un rappel « veille » le jour même dit « aujourd'hui »", () => {
    expect(construireMessage({ rappel: "veille", titre: "Visite", debut: "2026-12-20T20:00:00Z", section: "Projets parallèles", maintenant })).toContain("aujourd'hui 21h00");
  });

  it("toujours 1 seul SMS : titre raccourci, accents convertis", () => {
    const m = construireMessage({
      rappel: "veille",
      titre: "Réception, contrôle et rangement complet des 48 palettes de lisses et d’échelles — entrepôt principal, quai n°4, côté forêt",
      debut: "2026-12-21T07:00:00Z",
      section: "Opérationnel",
      maintenant,
      site: "mdc.gleamly.fr",
    });
    expect(tientEnUnSms(m)).toBe(true);
    expect(m.length).toBeLessThanOrEqual(160);
    expect(m).toContain("...");
    expect(m.endsWith("mdc.gleamly.fr")).toBe(true);
  });

  it("alphabet SMS : é, è, à gardés ; ê, ç, ô, ë, guillemets et tirets convertis", () => {
    expect(versAlphabetSms("Été à Noël : fenêtre, garçon, côté, «ok» – 10 €")).toBe('Été à Noel : fenetre, garcon, coté, "ok" - 10 EUR');
  });
});

describe("journaux et API OVH", () => {
  it("un numéro n'apparaît jamais en entier dans les journaux", () => {
    expect(masquerNumero("+33612345678")).toBe("+336******78");
    expect(masquerNumero("")).toBe("***");
  });

  it("signature OVH : $1$ + SHA1 des éléments joints par +", () => {
    const attendu = `$1$${createHash("sha1").update("S+C+POST+https://x/1.0/sms/s/jobs+{}+1700000000").digest("hex")}`;
    expect(signatureOvh({ secret: "S", consommateur: "C", methode: "POST", url: "https://x/1.0/sms/s/jobs", corps: "{}", horodatage: "1700000000" })).toBe(attendu);
  });

  it("envoi : requête signée vers /sms/<service>/jobs, résultat lu", async () => {
    const fetch = vi.fn(async (url, init) => {
      if (String(url).endsWith("/auth/time")) return new Response("1700000000");
      expect(String(url)).toBe("https://eu.api.ovh.com/1.0/sms/sms-ab12345-1/jobs");
      expect(init.headers["X-Ovh-Application"]).toBe("AK");
      expect(init.headers["X-Ovh-Signature"]).toMatch(/^\$1\$[0-9a-f]{40}$/);
      const corps = JSON.parse(init.body);
      expect(corps).toMatchObject({ receivers: ["+33612345678"], sender: "MDCORP", noStopClause: true, coding: "7bit" });
      return new Response(JSON.stringify({ ids: [42], totalCreditsRemoved: 1, invalidReceivers: [] }), { status: 200 });
    });
    const r = await envoyerSmsOvh({
      cles: { application: "AK", secret: "AS", consommateur: "CK" },
      service: "sms-ab12345-1",
      expediteur: "MDCORP",
      numero: "+33612345678",
      message: "Test",
      fetch,
    });
    expect(r).toEqual({ ok: true, detail: "OVH job 42, crédits : 1" });
  });

  it("un refus d'OVH est rendu lisible, sans lever d'erreur", async () => {
    const fetch = vi.fn(async (url) =>
      String(url).endsWith("/auth/time") ? new Response("1") : new Response(JSON.stringify({ message: "Not enough credits" }), { status: 403 }),
    );
    const r = await envoyerSmsOvh({ cles: { application: "a", secret: "b", consommateur: "c" }, service: "s", numero: "+33600000000", message: "x", fetch });
    expect(r).toEqual({ ok: false, detail: "OVH 403 : Not enough credits" });
  });

  it("sans expéditeur validé, OVH répond depuis un numéro court", async () => {
    let corps;
    const fetch = vi.fn(async (url, init) => {
      if (String(url).endsWith("/auth/time")) return new Response("1");
      corps = JSON.parse(init.body);
      return new Response(JSON.stringify({ ids: [1] }));
    });
    await envoyerSmsOvh({ cles: { application: "a", secret: "b", consommateur: "c" }, service: "s", numero: "+33600000000", message: "x", fetch });
    expect(corps.senderForResponse).toBe(true);
    expect(corps.sender).toBeUndefined();
  });
});
