"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { messageErreur } from "@/lib/domaine/erreurs";
import type { Role } from "@/lib/domaine/types";
import { composerCle, emailAssistant, MOTIF_EMAIL_ASSISTANT, NOM_ASSISTANT, numeroAssistant } from "@/lib/assistant/cle";
import { oublierSessions } from "@/lib/assistant/session";
import { AccesRefuse, exigerAdmin } from "./garde";
import { estRole, estUuid, normaliserEmail, normaliserNom, sectionsConnues, validerAcces } from "./validation";
import { afficherTelephone, normaliserTelephone } from "@/lib/domaine/telephone";

/**
 * Actions de l'espace admin, exécutées UNIQUEMENT sur le serveur.
 *
 * Chaque action commence par `exigerAdmin()`. Les changements d'accès sont
 * écrits avec la session de l'admin : la base revérifie elle-même (RLS).
 * Le client « super-pouvoirs » n'est utilisé que pour ce que l'API publique
 * ne permet pas : inviter par email, activer / désactiver un compte, créer la
 * clé de l'assistant.
 */

export type ResultatAdmin = { ok: true; message: string } | { ok: false; erreur: string };

type Garde = Awaited<ReturnType<typeof exigerAdmin>>;

async function enTantQuAdmin(action: (g: Garde) => Promise<ResultatAdmin>): Promise<ResultatAdmin> {
  let garde: Garde;
  try {
    garde = await exigerAdmin();
  } catch (e) {
    if (e instanceof AccesRefuse) return { ok: false, erreur: e.message };
    throw e;
  }
  try {
    return await action(garde);
  } catch (e) {
    console.error("[admin]", e);
    return { ok: false, erreur: "Une erreur inattendue est survenue. Réessayez." };
  }
}

const refus = (erreur: string): ResultatAdmin => ({ ok: false, erreur });

function lienInvitation() {
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3001").replace(/\/$/, "");
  return `${site}/auth/confirmer?type=invite`;
}

function estDejaInscrit(erreur: { message?: string; code?: string }) {
  return erreur.code === "email_exists" || /already (been )?registered|already exists/i.test(erreur.message ?? "");
}

/**
 * La personne fait-elle partie de l'entreprise de l'admin ? La question passe par
 * SA session, donc par les cloisons de la base. À poser avant tout usage du client
 * « super-pouvoirs » sur un compte : lui ne connaît pas les cloisons.
 */
async function estDansMonEntreprise({ supabase }: Garde, profilId: string) {
  const { data, error } = await supabase.from("profils").select("id").eq("id", profilId).maybeSingle();
  return !error && Boolean(data);
}

/**
 * Invite une personne par email et lui donne accès aux sections choisies
 * (Opérationnel, Bureau, Projets parallèles), avec un rôle dans chacune.
 * Les sections sont vérifiées AVANT d'envoyer l'invitation.
 */
export async function inviter(saisie: { email: unknown; nom: unknown; acces: unknown }): Promise<ResultatAdmin> {
  return enTantQuAdmin(async ({ supabase, entrepriseId }) => {
    const email = normaliserEmail(saisie.email);
    if (!email) return refus("Adresse email invalide.");
    const nom = normaliserNom(saisie.nom);
    const acces = validerAcces(saisie.acces);
    if (!acces) return refus("Choisissez au moins une section et un rôle.");

    const { data: sections, error: eSections } = await supabase.from("sections").select("id");
    if (eSections) return refus(messageErreur(eSections));
    if (!sectionsConnues(acces, sections ?? [])) return refus("Une des sections choisies n'existe pas.");

    // Une adresse déjà utilisée dans une autre entreprise est refusée AVANT l'envoi :
    // sinon une invitation encore en attente ailleurs serait renvoyée d'ici.
    const admin = supabaseAdmin();
    const { data: existant, error: eExistant } = await admin.from("profils").select("entreprise_id").eq("email", email).limit(1).maybeSingle();
    if (eExistant) return refus(messageErreur(eExistant));
    if (existant && existant.entreprise_id !== null && existant.entreprise_id !== entrepriseId) {
      return refus("Un compte existe déjà avec cette adresse email.");
    }

    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      data: nom ? { nom } : {},
      redirectTo: lienInvitation(),
    });
    if (error) {
      if (estDejaInscrit(error)) return refus("Un compte existe déjà avec cette adresse email.");
      return refus(messageErreur(error));
    }

    // Le profil est créé automatiquement par la base à la création du compte. On le
    // rattache à l'entreprise de l'admin : d'ici là, il ne voit rien.
    const { data: rattache, error: eRattache } = await admin
      .from("profils")
      .update({ entreprise_id: entrepriseId })
      .eq("id", data.user.id)
      .select("entreprise_id")
      .maybeSingle();
    if (eRattache || rattache?.entreprise_id !== entrepriseId) {
      console.error("[admin] rattachement impossible", eRattache);
      return refus("Invitation envoyée, mais le compte n'a pas pu être rattaché à votre entreprise. Invitez de nouveau cette adresse.");
    }

    const { error: eAcces } = await supabase
      .from("acces_sections")
      .insert(acces.map((a) => ({ profil_id: data.user.id, section_id: a.sectionId, role: a.role })));
    if (eAcces) return refus(`Invitation envoyée, mais les accès n'ont pas pu être enregistrés : ${messageErreur(eAcces)}`);

    revalidatePath("/admin");
    return { ok: true, message: `Invitation envoyée à ${email}.` };
  });
}

/** Renvoie l'email d'invitation à quelqu'un qui n'a pas encore activé son compte. */
export async function renvoyerInvitation(profilId: unknown): Promise<ResultatAdmin> {
  return enTantQuAdmin(async (garde) => {
    if (!estUuid(profilId) || !(await estDansMonEntreprise(garde, profilId))) return refus("Personne inconnue.");
    const admin = supabaseAdmin();
    const { data, error } = await admin.auth.admin.getUserById(profilId);
    if (error || !data.user?.email) return refus("Personne inconnue.");
    if (data.user.email_confirmed_at) return refus("Cette personne a déjà activé son compte.");

    const { error: eInvit } = await admin.auth.admin.inviteUserByEmail(data.user.email, { redirectTo: lienInvitation() });
    if (eInvit) return refus(messageErreur(eInvit));
    return { ok: true, message: `Invitation renvoyée à ${data.user.email}.` };
  });
}

/** Donne, change ou retire (role = null) l'accès d'une personne à une section. */
export async function changerRole(profilId: unknown, sectionId: unknown, role: unknown): Promise<ResultatAdmin> {
  return enTantQuAdmin(async ({ supabase }) => {
    if (!estUuid(profilId) || !estUuid(sectionId)) return refus("Paramètres invalides.");
    if (role !== null && !estRole(role)) return refus("Rôle invalide.");

    const { data: section, error: eSection } = await supabase.from("sections").select("id, nom").eq("id", sectionId).maybeSingle();
    if (eSection) return refus(messageErreur(eSection));
    if (!section) return refus("Section inconnue.");

    if (role === null) {
      const { error } = await supabase.from("acces_sections").delete().eq("profil_id", profilId).eq("section_id", sectionId);
      if (error) return refus(messageErreur(error));
      revalidatePath("/admin");
      return { ok: true, message: `${section.nom} : accès retiré.` };
    }

    const { error } = await supabase
      .from("acces_sections")
      .upsert({ profil_id: profilId, section_id: sectionId, role: role as Role }, { onConflict: "profil_id,section_id" });
    if (error) return refus(messageErreur(error));
    revalidatePath("/admin");
    return { ok: true, message: `${section.nom} : désormais ${role === "responsable" ? "responsable" : "employé"}.` };
  });
}

/**
 * Enregistre (ou retire, avec une saisie vide) le numéro de portable d'une
 * personne pour les rappels SMS. Écrit avec la session de l'admin : la RLS
 * revérifie que c'est bien l'admin. Ne touche pas au choix de la personne de
 * recevoir ou non les SMS.
 */
export async function changerTelephone(profilId: unknown, saisie: unknown): Promise<ResultatAdmin> {
  return enTantQuAdmin(async ({ supabase }) => {
    if (!estUuid(profilId) || typeof saisie !== "string") return refus("Paramètres invalides.");
    const telephone = saisie.trim() ? normaliserTelephone(saisie) : null;
    if (saisie.trim() && !telephone) return refus("Ce numéro n'est pas valable. Exemple : 06 12 34 56 78.");

    const { error } = await supabase.from("coordonnees").upsert({ profil_id: profilId, telephone }, { onConflict: "profil_id" });
    if (error) return refus(messageErreur(error));
    revalidatePath("/admin");
    return { ok: true, message: telephone ? `Numéro enregistré : ${afficherTelephone(telephone)}.` : "Numéro retiré." };
  });
}

/** Désactive (ou réactive) un compte. Les comptes ne sont jamais supprimés. */
export async function changerActivation(profilId: unknown, actif: unknown): Promise<ResultatAdmin> {
  return enTantQuAdmin(async (garde) => {
    if (!estUuid(profilId) || typeof actif !== "boolean") return refus("Paramètres invalides.");
    if (profilId === garde.uid) return refus("Vous ne pouvez pas désactiver votre propre compte.");
    if (!(await estDansMonEntreprise(garde, profilId))) return refus("Personne inconnue.");

    const admin = supabaseAdmin();
    const { data: profil, error } = await admin
      .from("profils")
      .update({ actif })
      .eq("id", profilId)
      .eq("entreprise_id", garde.entrepriseId)
      .select("email")
      .maybeSingle();
    if (error) return refus(messageErreur(error));
    if (!profil) return refus("Personne inconnue.");

    // Bloque aussi la connexion et le renouvellement de session côté Supabase Auth.
    const { error: eBan } = await admin.auth.admin.updateUserById(profilId, { ban_duration: actif ? "none" : "876000h" });
    if (eBan) return refus(messageErreur(eBan));

    revalidatePath("/admin");
    return { ok: true, message: actif ? `Compte de ${profil.email} réactivé.` : `Compte de ${profil.email} désactivé.` };
  });
}

export type ResultatCle = { ok: true; cle: string } | { ok: false; erreur: string };

/**
 * Crée la clé avec laquelle une conversation Claude tient l'agenda. Première fois :
 * crée aussi son compte, « responsable » de chaque section, dossiers compris. Il n'est
 * pas admin : il ne gère ni l'équipe ni les accès. Ensuite : la nouvelle clé remplace l'ancienne et rouvre l'accès s'il était coupé.
 * La clé n'est renvoyée qu'ici : ni l'application ni la base ne peuvent la redonner.
 */
export async function creerCleAssistant(): Promise<ResultatCle> {
  let cle = "";
  const r = await enTantQuAdmin(async ({ supabase, entrepriseId }) => {
    const { data: existant, error } = await supabase.from("profils").select("id, email").like("email", MOTIF_EMAIL_ASSISTANT).limit(1).maybeSingle();
    if (error) return refus(messageErreur(error));

    const admin = supabaseAdmin();
    const secret = randomBytes(32).toString("base64url");
    const numero = (existant && numeroAssistant(existant.email)) || randomBytes(8).toString("hex");

    if (existant) {
      const { error: eCle } = await admin.auth.admin.updateUserById(existant.id, { password: secret, ban_duration: "none" });
      if (eCle) return refus(messageErreur(eCle));
      const { error: eActif } = await admin.from("profils").update({ actif: true }).eq("id", existant.id).eq("entreprise_id", entrepriseId);
      if (eActif) return refus(messageErreur(eActif));
    } else {
      const { data: sections, error: eSections } = await supabase.from("sections").select("id");
      if (eSections) return refus(messageErreur(eSections));
      const { data, error: eCompte } = await admin.auth.admin.createUser({
        email: emailAssistant(numero),
        password: secret,
        email_confirm: true,
        user_metadata: { nom: NOM_ASSISTANT },
      });
      if (eCompte) return refus(messageErreur(eCompte));
      const id = data.user.id;
      const { data: rattache, error: eRattache } = await admin.from("profils").update({ entreprise_id: entrepriseId }).eq("id", id).select("entreprise_id").maybeSingle();
      const acces = (sections ?? []).map((s) => ({ profil_id: id, section_id: s.id, role: "responsable" as const }));
      const { error: eAcces } = eRattache || rattache?.entreprise_id !== entrepriseId ? { error: eRattache ?? new Error("rattachement") } : await supabase.from("acces_sections").insert(acces);
      if (eAcces) {
        // Compte tout neuf et inutilisable : on ne le laisse pas traîner.
        console.error("[admin] accès assistant", eAcces);
        await admin.auth.admin.deleteUser(id);
        return refus("L'accès n'a pas pu être créé. Réessayez.");
      }
    }
    oublierSessions();
    cle = composerCle(numero, secret);
    revalidatePath("/admin");
    return { ok: true, message: "" };
  });
  return r.ok ? { ok: true, cle } : r;
}
