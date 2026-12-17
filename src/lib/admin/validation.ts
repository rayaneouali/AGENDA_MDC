import type { Role } from "@/lib/domaine/types";

/** Contrôles des données reçues par les actions admin (jamais de confiance dans le navigateur). */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function estUuid(v: unknown): v is string {
  return typeof v === "string" && UUID.test(v);
}

export function estRole(v: unknown): v is Role {
  return v === "employe" || v === "responsable";
}

export function normaliserEmail(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const email = v.trim().toLowerCase();
  return email.length <= 254 && EMAIL.test(email) ? email : null;
}

export function normaliserNom(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const nom = v.trim().replace(/\s+/g, " ");
  return nom ? nom.slice(0, 80) : null;
}

export type AccesDemande = { sectionId: string; role: Role };

/** Vrai si chaque section demandée existe en base. */
export function sectionsConnues(demandes: AccesDemande[], sections: { id: string }[]) {
  return demandes.every((d) => sections.some((s) => s.id === d.sectionId));
}

/** Accès demandés à l'invitation : au moins un, sans doublon, rôles employé / responsable uniquement. */
export function validerAcces(v: unknown): AccesDemande[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length > 50) return null;
  const vus = new Set<string>();
  const res: AccesDemande[] = [];
  for (const a of v) {
    const sectionId = (a as AccesDemande)?.sectionId;
    const role = (a as AccesDemande)?.role;
    if (!estUuid(sectionId) || !estRole(role) || vus.has(sectionId)) return null;
    vus.add(sectionId);
    res.push({ sectionId, role });
  }
  return res;
}
