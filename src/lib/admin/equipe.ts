import "server-only";

import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Role, Section } from "@/lib/domaine/types";
import { exigerAdmin } from "./garde";

export type Membre = {
  id: string;
  email: string;
  nom: string | null;
  est_admin: boolean;
  actif: boolean;
  cree_le: string;
  /** Invitation envoyée mais lien jamais ouvert (email non confirmé). */
  en_attente: boolean;
  invite_le: string | null;
  derniere_connexion: string | null;
  /** id de section → rôle */
  acces: Record<string, Role>;
  /** Numéro pour les rappels SMS (format international), et si la personne les reçoit. */
  telephone: string | null;
  sms_actifs: boolean;
  /** Au moins un appareil reçoit les notifications de rappel (gratuites). */
  notifications: boolean;
};

export type Equipe = { membres: Membre[]; sections: Section[]; moiId: string };

/** Tout ce qu'affiche l'espace admin. Lève AccesRefuse si on n'est pas l'admin. */
export async function chargerEquipe(): Promise<Equipe> {
  const { supabase, uid } = await exigerAdmin();

  const [profils, acces, sections, comptes, coordonnees, abonnements] = await Promise.all([
    supabase.from("profils").select("id, email, nom, est_admin, actif, cree_le").order("nom", { nullsFirst: false }),
    supabase.from("acces_sections").select("profil_id, section_id, role"),
    supabase.from("sections").select("*").order("ordre").order("nom"),
    supabaseAdmin().auth.admin.listUsers({ page: 1, perPage: 1000 }),
    supabase.from("coordonnees").select("profil_id, telephone, sms_actifs"),
    supabase.from("abonnements_push").select("profil_id"),
  ]);
  const erreur = profils.error ?? acces.error ?? sections.error ?? comptes.error ?? coordonnees.error ?? abonnements.error;
  if (erreur) throw new Error(`Chargement de l'équipe impossible : ${erreur.message}`);

  const infosAuth = new Map(comptes.data.users.map((u) => [u.id, u]));
  const numeros = new Map((coordonnees.data ?? []).map((c) => [c.profil_id, c]));
  const avecNotifications = new Set((abonnements.data ?? []).map((a) => a.profil_id));
  const membres: Membre[] = (profils.data ?? []).map((p) => {
    const u = infosAuth.get(p.id);
    const droits: Record<string, Role> = {};
    for (const a of acces.data ?? []) if (a.profil_id === p.id) droits[a.section_id] = a.role;
    return {
      ...p,
      en_attente: !u?.email_confirmed_at,
      invite_le: u?.invited_at ?? null,
      derniere_connexion: u?.last_sign_in_at ?? null,
      acces: droits,
      telephone: numeros.get(p.id)?.telephone ?? null,
      sms_actifs: numeros.get(p.id)?.sms_actifs ?? true,
      notifications: avecNotifications.has(p.id),
    };
  });

  // Ordre : moi, puis les actifs, les invitations en attente, les désactivés.
  const rang = (m: Membre) => (m.id === uid ? 0 : !m.actif ? 3 : m.en_attente ? 2 : 1);
  membres.sort((a, b) => rang(a) - rang(b) || (a.nom ?? a.email).localeCompare(b.nom ?? b.email, "fr"));

  return { membres, sections: sections.data ?? [], moiId: uid };
}
