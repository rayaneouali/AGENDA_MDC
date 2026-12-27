import type { Database } from "@/types/database";

type Tables = Database["public"]["Tables"];
type Enums = Database["public"]["Enums"];

export type Role = Enums["role_section"];
export type Statut = Enums["statut_tache"];
export type Origine = Enums["origine_tache"];

export type Section = Tables["sections"]["Row"];
export type Profil = Tables["profils"]["Row"];
export type Acces = Tables["acces_sections"]["Row"];
export type TacheLigne = Tables["taches"]["Row"];
export type DossierLigne = Tables["dossiers"]["Row"];

/** Une personne telle qu'affichée (nom ou, à défaut, email). */
export type PersonneResume = Pick<Profil, "id" | "nom" | "email">;

/** Une section telle qu'affichée (nom, adresse web, couleur). */
export type SectionResume = Pick<Section, "id" | "nom" | "slug" | "couleur">;

/** Une tâche avec sa section, son assigné et son créateur. */
export type Tache = TacheLigne & {
  section: SectionResume | null;
  assignee: PersonneResume | null;
  createur: PersonneResume | null;
};

/** Un dossier avec son créateur (section « Dossiers »). */
export type Dossier = DossierLigne & { createur: PersonneResume | null; chef: Chef | null };

/** Un gars des chantiers (liste « Nos gars ») : un nom, pas un compte. */
export type Equipier = Pick<Tables["equipiers"]["Row"], "id" | "nom" | "actif">;
export type Chef = Pick<Equipier, "id" | "nom">;
export type JourTravaille = Pick<Tables["jours_travailles"]["Row"], "dossier_id" | "equipier_id" | "jour">;
/** Un gars prévu sur un dossier, avant son début. */
export type MembrePrevu = Pick<Tables["dossiers_equipe"]["Row"], "dossier_id" | "equipier_id">;

/** Tout ce que l'interface doit savoir sur la personne connectée. */
export type Contexte = {
  moi: Pick<Profil, "id" | "email" | "nom" | "est_admin">;
  /** Calendriers visibles, dans l'ordre d'affichage (sans « Dossiers »). */
  sections: Section[];
  /** La section « Dossiers », si j'y ai accès. */
  sectionDossiers: Section | null;
  /** Mon rôle dans chaque section (id de section → rôle). Vide pour l'admin. */
  mesRoles: Record<string, Role>;
  /** Les personnes que je peux voir (pour afficher les noms et assigner). */
  personnes: PersonneResume[];
  /** Les accès que je peux voir (pour savoir qui est membre de quelle section). */
  acces: Pick<Acces, "profil_id" | "section_id" | "role">[];
};

/** Champs saisis dans le formulaire d'une tâche. */
export type SaisieTache = {
  section_id: string;
  titre: string;
  debut: string; // ISO
  fin: string | null; // ISO
  vehicule: string | null;
  client: string | null;
  adresse: string | null;
  /** Chef d'équipe (section Opérationnel seulement). */
  chef_equipe: string | null;
  /** Observations libres (toutes les sections). */
  observations: string | null;
  statut: Statut;
  urgente: boolean;
  assignee_id: string | null;
};

/** Champs saisis dans le formulaire d'un dossier. */
export type SaisieDossier = Pick<DossierLigne, "nom" | "client" | "debut" | "fin" | "couleur" | "observations">;

export const SELECTION_DOSSIER = "*, createur:profils!dossiers_cree_par_fkey(id, nom, email), chef:equipiers!dossiers_chef_fkey(id, nom)" as const;

/** Colonnes lues pour chaque tâche (avec les jointures). */
export const SELECTION_TACHE =
  "*, section:sections(id, nom, slug, couleur), assignee:profils!taches_assignee_id_fkey(id, nom, email), createur:profils!taches_cree_par_fkey(id, nom, email)" as const;
