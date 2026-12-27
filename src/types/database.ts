
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "abonnements_push": {
                  Row: {
                    "appareil": string | null,"auth": string,"cree_le": string,"endpoint": string,"id": string,"p256dh": string,"profil_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appareil"?: string | null,"auth": string,"cree_le"?: string,"endpoint": string,"id"?: string,"p256dh": string,"profil_id": string
                  }
                  Update: {
                    "appareil"?: string | null,"auth"?: string,"cree_le"?: string,"endpoint"?: string,"id"?: string,"p256dh"?: string,"profil_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "abonnements_push_profil_id_fkey"
      columns: ["profil_id"]
isOneToOne: false
      referencedRelation: "profils"
      referencedColumns: ["id"]
    }
                  ]
                },"acces_sections": {
                  Row: {
                    "cree_le": string,"entreprise_id": string,"profil_id": string,"role": Database["public"]['Enums']["role_section"],"section_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cree_le"?: string,"entreprise_id"?: string,"profil_id": string,"role"?: Database["public"]['Enums']["role_section"],"section_id": string
                  }
                  Update: {
                    "cree_le"?: string,"entreprise_id"?: string,"profil_id"?: string,"role"?: Database["public"]['Enums']["role_section"],"section_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "acces_sections_profil_id_fkey"
      columns: ["profil_id","entreprise_id"]
isOneToOne: false
      referencedRelation: "profils"
      referencedColumns: ["id","entreprise_id"]
    },{
      foreignKeyName: "acces_sections_section_id_fkey"
      columns: ["section_id","entreprise_id"]
isOneToOne: false
      referencedRelation: "sections"
      referencedColumns: ["id","entreprise_id"]
    }
                  ]
                },"coordonnees": {
                  Row: {
                    "modifie_le": string,"profil_id": string,"sms_actifs": boolean,"telephone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "modifie_le"?: string,"profil_id": string,"sms_actifs"?: boolean,"telephone"?: string | null
                  }
                  Update: {
                    "modifie_le"?: string,"profil_id"?: string,"sms_actifs"?: boolean,"telephone"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "coordonnees_profil_id_fkey"
      columns: ["profil_id"]
isOneToOne: true
      referencedRelation: "profils"
      referencedColumns: ["id"]
    }
                  ]
                },"dossiers": {
                  Row: {
                    "chef_id": string | null,"client": string | null,"couleur": string,"cree_le": string,"cree_par": string,"debut": string,"entreprise_id": string,"fin": string,"id": string,"modifie_le": string,"nom": string,"observations": string | null,"section_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "chef_id"?: string | null,"client"?: string | null,"couleur": string,"cree_le"?: string,"cree_par"?: string,"debut": string,"entreprise_id"?: string,"fin": string,"id"?: string,"modifie_le"?: string,"nom": string,"observations"?: string | null,"section_id": string
                  }
                  Update: {
                    "chef_id"?: string | null,"client"?: string | null,"couleur"?: string,"cree_le"?: string,"cree_par"?: string,"debut"?: string,"entreprise_id"?: string,"fin"?: string,"id"?: string,"modifie_le"?: string,"nom"?: string,"observations"?: string | null,"section_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dossiers_chef_fkey"
      columns: ["chef_id","entreprise_id"]
isOneToOne: false
      referencedRelation: "equipiers"
      referencedColumns: ["id","entreprise_id"]
    },{
      foreignKeyName: "dossiers_cree_par_fkey"
      columns: ["cree_par","entreprise_id"]
isOneToOne: false
      referencedRelation: "profils"
      referencedColumns: ["id","entreprise_id"]
    },{
      foreignKeyName: "dossiers_section_id_fkey"
      columns: ["section_id","entreprise_id"]
isOneToOne: false
      referencedRelation: "sections"
      referencedColumns: ["id","entreprise_id"]
    }
                  ]
                },"dossiers_equipe": {
                  Row: {
                    "ajoute_le": string,"dossier_id": string,"entreprise_id": string,"equipier_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ajoute_le"?: string,"dossier_id": string,"entreprise_id"?: string,"equipier_id": string
                  }
                  Update: {
                    "ajoute_le"?: string,"dossier_id"?: string,"entreprise_id"?: string,"equipier_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dossiers_equipe_dossier_fkey"
      columns: ["dossier_id","entreprise_id"]
isOneToOne: false
      referencedRelation: "dossiers"
      referencedColumns: ["id","entreprise_id"]
    },{
      foreignKeyName: "dossiers_equipe_equipier_fkey"
      columns: ["equipier_id","entreprise_id"]
isOneToOne: false
      referencedRelation: "equipiers"
      referencedColumns: ["id","entreprise_id"]
    }
                  ]
                },"entreprises": {
                  Row: {
                    "actif": boolean,"cree_le": string,"derniere_suppression": string | null,"id": string,"nom": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actif"?: boolean,"cree_le"?: string,"derniere_suppression"?: string | null,"id"?: string,"nom": string
                  }
                  Update: {
                    "actif"?: boolean,"cree_le"?: string,"derniere_suppression"?: string | null,"id"?: string,"nom"?: string
                  }
                  Relationships: [
                    
                  ]
                },"equipiers": {
                  Row: {
                    "actif": boolean,"cree_le": string,"entreprise_id": string,"id": string,"nom": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actif"?: boolean,"cree_le"?: string,"entreprise_id"?: string,"id"?: string,"nom": string
                  }
                  Update: {
                    "actif"?: boolean,"cree_le"?: string,"entreprise_id"?: string,"id"?: string,"nom"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipiers_entreprise_id_fkey"
      columns: ["entreprise_id"]
isOneToOne: false
      referencedRelation: "entreprises"
      referencedColumns: ["id"]
    }
                  ]
                },"jours_travailles": {
                  Row: {
                    "coche_le": string,"coche_par": string | null,"dossier_id": string,"entreprise_id": string,"equipier_id": string,"jour": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coche_le"?: string,"coche_par"?: string | null,"dossier_id": string,"entreprise_id"?: string,"equipier_id": string,"jour": string
                  }
                  Update: {
                    "coche_le"?: string,"coche_par"?: string | null,"dossier_id"?: string,"entreprise_id"?: string,"equipier_id"?: string,"jour"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "jours_travailles_coche_par_fkey"
      columns: ["coche_par","entreprise_id"]
isOneToOne: false
      referencedRelation: "profils"
      referencedColumns: ["id","entreprise_id"]
    },{
      foreignKeyName: "jours_travailles_dossier_fkey"
      columns: ["dossier_id","entreprise_id"]
isOneToOne: false
      referencedRelation: "dossiers"
      referencedColumns: ["id","entreprise_id"]
    },{
      foreignKeyName: "jours_travailles_equipier_fkey"
      columns: ["equipier_id","entreprise_id"]
isOneToOne: false
      referencedRelation: "equipiers"
      referencedColumns: ["id","entreprise_id"]
    }
                  ]
                },"profils": {
                  Row: {
                    "actif": boolean,"cree_le": string,"email": string,"entreprise_id": string | null,"est_admin": boolean,"id": string,"nom": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actif"?: boolean,"cree_le"?: string,"email": string,"entreprise_id"?: string | null,"est_admin"?: boolean,"id": string,"nom"?: string | null
                  }
                  Update: {
                    "actif"?: boolean,"cree_le"?: string,"email"?: string,"entreprise_id"?: string | null,"est_admin"?: boolean,"id"?: string,"nom"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "profils_entreprise_id_fkey"
      columns: ["entreprise_id"]
isOneToOne: false
      referencedRelation: "entreprises"
      referencedColumns: ["id"]
    }
                  ]
                },"rappels_envoyes": {
                  Row: {
                    "debut": string,"detail": string | null,"envoye_le": string,"profil_id": string,"rappel": Database["public"]['Enums']["rappel_sms"],"reussi": boolean,"tache_id": string,"tentatives": number
                  }
                  ComputedFields: never
                  Insert: {
                    "debut": string,"detail"?: string | null,"envoye_le"?: string,"profil_id": string,"rappel": Database["public"]['Enums']["rappel_sms"],"reussi": boolean,"tache_id": string,"tentatives"?: number
                  }
                  Update: {
                    "debut"?: string,"detail"?: string | null,"envoye_le"?: string,"profil_id"?: string,"rappel"?: Database["public"]['Enums']["rappel_sms"],"reussi"?: boolean,"tache_id"?: string,"tentatives"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "rappels_envoyes_profil_id_fkey"
      columns: ["profil_id"]
isOneToOne: false
      referencedRelation: "profils"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rappels_envoyes_tache_id_fkey"
      columns: ["tache_id"]
isOneToOne: false
      referencedRelation: "taches"
      referencedColumns: ["id"]
    }
                  ]
                },"sections": {
                  Row: {
                    "couleur": string,"cree_le": string,"entreprise_id": string,"genre": string,"id": string,"nom": string,"ordre": number,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "couleur": string,"cree_le"?: string,"entreprise_id"?: string,"genre"?: string,"id"?: string,"nom": string,"ordre"?: number,"slug": string
                  }
                  Update: {
                    "couleur"?: string,"cree_le"?: string,"entreprise_id"?: string,"genre"?: string,"id"?: string,"nom"?: string,"ordre"?: number,"slug"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sections_entreprise_id_fkey"
      columns: ["entreprise_id"]
isOneToOne: false
      referencedRelation: "entreprises"
      referencedColumns: ["id"]
    }
                  ]
                },"taches": {
                  Row: {
                    "adresse": string | null,"assignee_id": string | null,"chef_equipe": string | null,"client": string | null,"cree_le": string,"cree_par": string,"debut": string,"entreprise_id": string,"fin": string | null,"id": string,"modifie_le": string,"observations": string | null,"origine": Database["public"]['Enums']["origine_tache"],"section_id": string,"statut": Database["public"]['Enums']["statut_tache"],"titre": string,"urgente": boolean,"vehicule": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "adresse"?: string | null,"assignee_id"?: string | null,"chef_equipe"?: string | null,"client"?: string | null,"cree_le"?: string,"cree_par"?: string,"debut": string,"entreprise_id"?: string,"fin"?: string | null,"id"?: string,"modifie_le"?: string,"observations"?: string | null,"origine"?: Database["public"]['Enums']["origine_tache"],"section_id": string,"statut"?: Database["public"]['Enums']["statut_tache"],"titre": string,"urgente"?: boolean,"vehicule"?: string | null
                  }
                  Update: {
                    "adresse"?: string | null,"assignee_id"?: string | null,"chef_equipe"?: string | null,"client"?: string | null,"cree_le"?: string,"cree_par"?: string,"debut"?: string,"entreprise_id"?: string,"fin"?: string | null,"id"?: string,"modifie_le"?: string,"observations"?: string | null,"origine"?: Database["public"]['Enums']["origine_tache"],"section_id"?: string,"statut"?: Database["public"]['Enums']["statut_tache"],"titre"?: string,"urgente"?: boolean,"vehicule"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "taches_assignee_id_fkey"
      columns: ["assignee_id","entreprise_id"]
isOneToOne: false
      referencedRelation: "profils"
      referencedColumns: ["id","entreprise_id"]
    },{
      foreignKeyName: "taches_cree_par_fkey"
      columns: ["cree_par","entreprise_id"]
isOneToOne: false
      referencedRelation: "profils"
      referencedColumns: ["id","entreprise_id"]
    },{
      foreignKeyName: "taches_section_id_fkey"
      columns: ["section_id","entreprise_id"]
isOneToOne: false
      referencedRelation: "sections"
      referencedColumns: ["id","entreprise_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "creer_entreprise":
{ Args: { "p_modele"?: string,"p_nom": string }; Returns: string
                           },
"enregistrer_abonnement_push":
{ Args: { "p_appareil"?: string,"p_auth": string,"p_endpoint": string,"p_p256dh": string }; Returns: undefined
                           },
"noter_rappel":
{ Args: { "p_debut": string,"p_detail"?: string,"p_profil": string,"p_rappel": Database["public"]['Enums']["rappel_sms"],"p_reussi": boolean,"p_tache": string }; Returns: undefined
                           },
"rappels_a_envoyer":
{ Args: { "p_maintenant"?: string }; Returns: {
              "debut": string,"notifications": boolean,"profil_id": string,"rappel": Database["public"]['Enums']["rappel_sms"],"section": string,"tache_id": string,"telephone": string,"titre": string
            }[]
                           }
          }
          Enums: {
            "origine_tache": "employe"|"encadrement","rappel_sms": "veille"|"heure","role_section": "employe"|"responsable","statut_tache": "a_faire"|"en_cours"|"terminee"|"annulee"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "origine_tache": ["employe", "encadrement"],"rappel_sms": ["veille", "heure"],"role_section": ["employe", "responsable"],"statut_tache": ["a_faire", "en_cours", "terminee", "annulee"]
          }
        }
} as const
