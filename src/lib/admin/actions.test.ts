import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Tests du garde des actions admin.
 *
 * On remplace les clients Supabase par des doublures qui enregistrent chaque
 * appel. On vérifie que, pour toute personne qui n'est pas l'admin actif :
 *  - chaque action est refusée ;
 *  - le client « super-pouvoirs » (clé secrète) n'est JAMAIS créé ;
 *  - aucune écriture n'est tentée.
 */

vi.mock("@/lib/supabase/serveur", () => ({ supabaseServeur: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { supabaseServeur } from "@/lib/supabase/serveur";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { changerActivation, changerRole, changerTelephone, creerCleAssistant, inviter, renvoyerInvitation } from "./actions";

const ADMIN = "a0000000-0000-4000-8000-000000000001";
const AUTRE = "a0000000-0000-4000-8000-000000000003";
/** Un compte d'une AUTRE entreprise : la base ne le montre pas à cet admin. */
const AILLEURS = "a0000000-0000-4000-8000-000000000009";
const ENTREPRISE = "e0000000-0000-4000-8000-000000000001";
const AUTRE_ENTREPRISE = "e0000000-0000-4000-8000-000000000002";
const OPERATIONNEL = "b0000000-0000-4000-8000-000000000001";
const BUREAU = "b0000000-0000-4000-8000-000000000002";
const PROJETS = "b0000000-0000-4000-8000-000000000003";
const INCONNUE = "b0000000-0000-4000-8000-0000000000ff";

/** Les sections en base. */
const SECTIONS_EN_BASE = [
  { id: OPERATIONNEL, nom: "Opérationnel" },
  { id: BUREAU, nom: "Bureau" },
  { id: PROJETS, nom: "Projets parallèles" },
];

type Journal = string[];

type Appel = { methode: string; args: unknown[] };

/**
 * Requête factice : chaque méthode est enregistrée, l'objet est « attendable ».
 * Le résultat est calculé à partir des appels faits sur CETTE requête.
 */
function requete(journal: Journal, table: string, resultat: (appels: Appel[]) => unknown) {
  const appels: Appel[] = [];
  const cible: Record<string | symbol, unknown> = {};
  const q: unknown = new Proxy(cible, {
    get(_, prop) {
      if (prop === "then") {
        return (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(resultat(appels)).then(ok, ko);
      }
      return (...args: unknown[]) => {
        appels.push({ methode: String(prop), args });
        journal.push(`${table}.${String(prop)}(${JSON.stringify(args)})`);
        return q;
      };
    },
  });
  return q;
}

/** Table « sections » factice : liste complète, ou une seule ligne avec .eq("id", …).maybeSingle(). */
function lireSections(appels: Appel[]) {
  if (!appels.some((a) => a.methode === "maybeSingle")) return { data: SECTIONS_EN_BASE, error: null };
  const id = appels.find((a) => a.methode === "eq" && a.args[0] === "id")?.args[1];
  return { data: SECTIONS_EN_BASE.find((s) => s.id === id) ?? null, error: null };
}

type Profil = { est_admin: boolean; actif: boolean; entreprise_id?: string | null };

/** Client « session » factice : qui est connecté, et son profil. Comme la base, il ne montre pas les comptes d'ailleurs. */
function clientSession(journal: Journal, uid: string | null, profil: Profil | null) {
  return {
    auth: { getClaims: async () => ({ data: uid ? { claims: { sub: uid } } : null, error: null }) },
    from: (table: string) =>
      requete(journal, table, (appels) => {
        if (table === "profils") {
          if (appels.some((a) => a.methode === "eq" && a.args[1] === AILLEURS)) return { data: null, error: null };
          return { data: profil && uid ? { id: uid, entreprise_id: ENTREPRISE, ...profil } : null, error: null };
        }
        if (table === "sections") return lireSections(appels);
        return { data: null, error: null };
      }),
  };
}

/** Client « super-pouvoirs » factice. `existant` : le compte déjà en base pour l'adresse invitée. */
function clientAdmin(journal: Journal, existant: { entreprise_id: string | null } | null = null) {
  return {
    auth: {
      admin: {
        inviteUserByEmail: vi.fn(async (email: string, options: unknown) => {
          journal.push(`auth.inviteUserByEmail(${email}, ${JSON.stringify(options)})`);
          return { data: { user: { id: AUTRE } }, error: null };
        }),
        getUserById: vi.fn(async () => ({ data: { user: { id: AUTRE, email: "x@rayonnage.test", email_confirmed_at: null } }, error: null })),
        updateUserById: vi.fn(async (id: string, attrs: unknown) => {
          journal.push(`auth.updateUserById(${id}, ${JSON.stringify(attrs)})`);
          return { data: {}, error: null };
        }),
      },
    },
    from: (table: string) =>
      requete(journal, `admin:${table}`, (appels) => {
        if (appels.some((a) => a.methode === "eq" && a.args[0] === "email")) return { data: existant, error: null };
        return { data: { email: "x@rayonnage.test", entreprise_id: ENTREPRISE }, error: null };
      }),
  };
}

let journal: Journal;

function connecter(uid: string | null, profil: Profil | null) {
  vi.mocked(supabaseServeur).mockResolvedValue(clientSession(journal, uid, profil) as never);
  vi.mocked(supabaseAdmin).mockReturnValue(clientAdmin(journal) as never);
}

const toutesLesActions = {
  inviter: () => inviter({ email: "nouveau@rayonnage.test", nom: "Nouveau", acces: [{ sectionId: BUREAU, role: "employe" }] }),
  renvoyerInvitation: () => renvoyerInvitation(AUTRE),
  changerRole: () => changerRole(AUTRE, BUREAU, "responsable"),
  retirerAcces: () => changerRole(AUTRE, BUREAU, null),
  desactiver: () => changerActivation(AUTRE, false),
  reactiver: () => changerActivation(AUTRE, true),
  changerTelephone: () => changerTelephone(AUTRE, "06 12 34 56 78"),
  creerCleAssistant: () => creerCleAssistant(),
};

beforeEach(() => {
  journal = [];
  vi.mocked(supabaseServeur).mockReset();
  vi.mocked(supabaseAdmin).mockReset();
});

describe("seul l'admin accède aux fonctions admin", () => {
  const nonAdmins = [
    { cas: "personne non connectée", uid: null, profil: null, message: /pas connecté/ },
    { cas: "employé", uid: AUTRE, profil: { est_admin: false, actif: true }, message: /réservée à l'administrateur/ },
    { cas: "responsable", uid: AUTRE, profil: { est_admin: false, actif: true }, message: /réservée à l'administrateur/ },
    { cas: "admin désactivé", uid: ADMIN, profil: { est_admin: true, actif: false }, message: /réservée à l'administrateur/ },
    { cas: "admin sans entreprise", uid: ADMIN, profil: { est_admin: true, actif: true, entreprise_id: null }, message: /réservée à l'administrateur/ },
    { cas: "profil invisible (compte désactivé)", uid: AUTRE, profil: null, message: /réservée à l'administrateur/ },
  ];

  for (const { cas, uid, profil, message } of nonAdmins) {
    for (const [nom, action] of Object.entries(toutesLesActions)) {
      it(`${cas} : « ${nom} » est refusé sans toucher à la clé secrète`, async () => {
        connecter(uid, profil);
        const r = await action();
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.erreur).toMatch(message);
        expect(supabaseAdmin).not.toHaveBeenCalled();
        expect(journal.filter((l) => /insert|update|upsert|delete|auth\./.test(l))).toEqual([]);
      });
    }
  }
});

describe("numéro de portable (rappels SMS)", () => {
  beforeEach(() => connecter(ADMIN, { est_admin: true, actif: true }));

  it("l'admin enregistre un numéro : converti au format international, écrit avec sa session (RLS)", async () => {
    const r = await changerTelephone(AUTRE, " 06 12 34 56 78 ");
    expect(r).toEqual({ ok: true, message: "Numéro enregistré : 06 12 34 56 78." });
    expect(journal.some((l) => l.startsWith("coordonnees.upsert") && l.includes('"telephone":"+33612345678"'))).toBe(true);
    expect(supabaseAdmin).not.toHaveBeenCalled();
  });

  it("un numéro invalide est refusé sans rien écrire", async () => {
    const r = await changerTelephone(AUTRE, "12345");
    expect(r.ok).toBe(false);
    expect(journal.filter((l) => l.startsWith("coordonnees"))).toEqual([]);
  });

  it("une saisie vide retire le numéro", async () => {
    const r = await changerTelephone(AUTRE, "  ");
    expect(r).toEqual({ ok: true, message: "Numéro retiré." });
    expect(journal.some((l) => l.startsWith("coordonnees.upsert") && l.includes('"telephone":null'))).toBe(true);
  });
});

describe("garde-fous côté admin", () => {
  beforeEach(() => connecter(ADMIN, { est_admin: true, actif: true }));

  it("l'admin ne peut pas désactiver son propre compte", async () => {
    const r = await changerActivation(ADMIN, false);
    expect(r).toEqual({ ok: false, erreur: "Vous ne pouvez pas désactiver votre propre compte." });
    expect(supabaseAdmin).not.toHaveBeenCalled();
  });

  it.each([
    ["email invalide", { email: "pas-un-email", nom: "", acces: [{ sectionId: BUREAU, role: "employe" }] }],
    ["aucune section", { email: "a@b.fr", nom: "", acces: [] }],
    ["rôle inventé (admin)", { email: "a@b.fr", nom: "", acces: [{ sectionId: BUREAU, role: "admin" }] }],
    ["section non valide", { email: "a@b.fr", nom: "", acces: [{ sectionId: "'; drop table--", role: "employe" }] }],
    ["section qui n'existe pas", { email: "a@b.fr", nom: "", acces: [{ sectionId: INCONNUE, role: "employe" }] }],
  ])("invitation refusée : %s", async (_, saisie) => {
    const r = await inviter(saisie);
    expect(r.ok).toBe(false);
    // Aucune invitation n'est envoyée : la clé secrète n'est même pas utilisée.
    expect(supabaseAdmin).not.toHaveBeenCalled();
    expect(journal.filter((l) => l.startsWith("acces_sections"))).toEqual([]);
  });

  it("on ne peut pas donner le rôle admin via changerRole", async () => {
    const r = await changerRole(AUTRE, BUREAU, "admin");
    expect(r).toEqual({ ok: false, erreur: "Rôle invalide." });
    expect(journal.filter((l) => l.startsWith("acces_sections"))).toEqual([]);
  });

  it("invitation valide : email normalisé, accès écrits avec la session de l'admin (RLS)", async () => {
    const r = await inviter({
      email: "  Julie.Roux@Rayonnage.TEST ",
      nom: " Julie  Roux ",
      acces: [
        { sectionId: BUREAU, role: "employe" },
        { sectionId: PROJETS, role: "responsable" },
      ],
    });
    expect(r).toEqual({ ok: true, message: "Invitation envoyée à julie.roux@rayonnage.test." });
    expect(journal.some((l) => l.startsWith("auth.inviteUserByEmail(julie.roux@rayonnage.test") && l.includes("Julie Roux") && l.includes("/auth/confirmer?type=invite"))).toBe(true);
    const insertion = journal.find((l) => l.startsWith("acces_sections.insert"));
    expect(insertion).toContain(`{"profil_id":"${AUTRE}","section_id":"${BUREAU}","role":"employe"}`);
    expect(insertion).toContain(`{"profil_id":"${AUTRE}","section_id":"${PROJETS}","role":"responsable"}`);
    expect(journal.some((l) => l.startsWith("admin:acces_sections"))).toBe(false);
  });

  it("changer un rôle : une seule écriture, sur la section demandée", async () => {
    const r = await changerRole(AUTRE, BUREAU, "responsable");
    expect(r).toEqual({ ok: true, message: "Bureau : désormais responsable." });
    const ecritures = journal.filter((l) => /^acces_sections\.(insert|upsert|update|delete)/.test(l));
    expect(ecritures).toHaveLength(1);
    expect(ecritures[0]).toContain(`{"profil_id":"${AUTRE}","section_id":"${BUREAU}","role":"responsable"}`);
    expect(ecritures[0]).not.toContain(OPERATIONNEL);
    // Écrit avec la session de l'admin : la base revérifie (RLS), jamais avec la clé secrète.
    expect(journal.some((l) => l.startsWith("admin:acces_sections"))).toBe(false);
  });

  it("retirer l'accès à une section ne touche qu'à cette section", async () => {
    const r = await changerRole(AUTRE, PROJETS, null);
    expect(r).toEqual({ ok: true, message: "Projets parallèles : accès retiré." });
    expect(journal).toContain(`acces_sections.eq(["profil_id","${AUTRE}"])`);
    expect(journal).toContain(`acces_sections.eq(["section_id","${PROJETS}"])`);
  });

  it("une section inconnue est refusée", async () => {
    const r = await changerRole(AUTRE, INCONNUE, "employe");
    expect(r).toEqual({ ok: false, erreur: "Section inconnue." });
    expect(journal.filter((l) => l.startsWith("acces_sections"))).toEqual([]);
  });

  it("désactivation : profil marqué inactif ET connexion bloquée", async () => {
    const r = await changerActivation(AUTRE, false);
    expect(r.ok).toBe(true);
    expect(journal).toContain(`admin:profils.update([{"actif":false}])`);
    expect(journal).toContain(`auth.updateUserById(${AUTRE}, {"ban_duration":"876000h"})`);
  });
});

describe("l'admin d'une entreprise n'agit jamais sur une autre", () => {
  beforeEach(() => connecter(ADMIN, { est_admin: true, actif: true }));

  it.each([
    ["désactiver", () => changerActivation(AILLEURS, false)],
    ["réactiver", () => changerActivation(AILLEURS, true)],
    ["renvoyer l'invitation", () => renvoyerInvitation(AILLEURS)],
  ])("%s un compte d'une autre entreprise : refusé sans toucher à la clé secrète", async (_, action) => {
    expect(await action()).toEqual({ ok: false, erreur: "Personne inconnue." });
    expect(supabaseAdmin).not.toHaveBeenCalled();
  });

  it("la désactivation est aussi limitée à l'entreprise dans la requête elle-même", async () => {
    await changerActivation(AUTRE, false);
    expect(journal).toContain(`admin:profils.eq(["entreprise_id","${ENTREPRISE}"])`);
  });

  it("une adresse déjà utilisée ailleurs est refusée, sans renvoyer d'invitation", async () => {
    vi.mocked(supabaseAdmin).mockReturnValue(clientAdmin(journal, { entreprise_id: AUTRE_ENTREPRISE }) as never);
    const r = await inviter({ email: "a@b.fr", nom: "", acces: [{ sectionId: BUREAU, role: "employe" }] });
    expect(r).toEqual({ ok: false, erreur: "Un compte existe déjà avec cette adresse email." });
    expect(journal.filter((l) => /^auth\.|\.(insert|update)/.test(l))).toEqual([]);
  });

  it("un compte invité est rattaché à l'entreprise de l'admin, avant de recevoir ses accès", async () => {
    await inviter({ email: "a@b.fr", nom: "", acces: [{ sectionId: BUREAU, role: "employe" }] });
    const rattachement = journal.indexOf(`admin:profils.update([{"entreprise_id":"${ENTREPRISE}"}])`);
    const acces = journal.findIndex((l) => l.startsWith("acces_sections.insert"));
    expect(rattachement).toBeGreaterThan(-1);
    expect(acces).toBeGreaterThan(rattachement);
  });
});
