# MDCORP by RAYN STUDIO · Rayonnage

**MDCORP** est l'agenda connecté de l'activité **rayonnage**, conçu par RAYN STUDIO. Il compte **3 calendriers**, chacun avec sa couleur, et une frise des **Dossiers** :

- **Opérationnel** (violet) ;
- **Bureau** (bleu) ;
- **Projets parallèles** (vert).

Une nouvelle section s'ajoute avec **une seule ligne en base**.

> Héberger l'application sur un serveur : voir **[PASSATION.md](PASSATION.md)** (architecture, variables, base de données, réglages d'authentification, vérifications).

- **Accueil** : tâches urgentes non terminées, tâches manquées et tâches des 7 prochains jours, avec un changement de statut en un clic. Les compteurs s'animent et montrent la part de chaque section.
- **Un calendrier par section** : vues Jour, Semaine, Mois et Liste, création d'une tâche en sélectionnant un créneau (2 clics : le créneau, puis « Ajouter la tâche »).
  - **Aperçu au survol** (ordinateur) : toute la tâche d'un coup d'œil, sans l'ouvrir.
  - **Glisser-déposer** pour changer l'heure ou le jour : la nouvelle heure s'affiche pendant le déplacement. Si la base refuse le changement, la tâche revient à sa place et un message dit pourquoi. Essayer de déplacer une tâche qu'on n'a pas le droit de déplacer affiche aussi la raison.
- **Calendrier Global** : les 3 sections ensemble, chacune dans sa couleur, avec une légende qui sert de filtre (un clic masque ou affiche une section). Il ne montre que ce que la personne a le droit de voir. Il n'apparaît que pour ceux qui voient au moins 2 sections.
- **Tâches** : titre et heure obligatoires ; fin, véhicule, client, adresse (avec lien itinéraire), statut, badge **URGENT** et personne assignée en option.
- **Dossiers** : une frise qui montre quel dossier commence quand, et jusqu'à quand. Une ligne par dossier, donc plusieurs dossiers aux mêmes dates se lisent l'un sous l'autre. Vues Mois, 3 mois et Année, trait « aujourd'hui », part déjà écoulée plus vive. À la souris, on déplace une barre ou on tire un bord (avec « Annuler »). Les dates sont des jours entiers, dernier jour compris. On travaille du lundi au vendredi : les durées proposées (« 1 semaine », « 2 semaines », « 1 mois », « 3 mois ») s'arrêtent toujours un vendredi. L'accès se donne dans « Équipe » comme pour les autres sections : un **employé consulte**, un **responsable crée, modifie et supprime**, sans accès la page n'existe pas.
- **Nos gars** (dans Dossiers, pour l'admin et les responsables) : la liste des gars, notée **une seule fois** (plusieurs noms d'un coup, sans compte à créer). Ensuite, dans chaque dossier, onglet **« Qui est là ? »** : on coche qui travaille ce jour-là, ou on touche **« Les mêmes qu'hier ? »** (le dernier jour pointé : vendredi pour un lundi) et on décoche les absents. **Avant le début du chantier**, le même onglet s'appelle **« L'équipe »** : on y choisit l'équipe prévue, sans compter aucun jour ; le premier jour, **« L'équipe prévue ? »** la coche en un clic. **Un gars n'est que sur un dossier à la fois** : déjà coché ce jour-là, ou déjà prévu aux mêmes dates, il est bloqué ailleurs et on voit sur quel dossier il est. Chaque clic est enregistré tout de suite, et le bouton « Enregistrer » est le même dans les deux onglets. Le **chef d'équipe** du dossier se choisit dans la même liste. La page « Nos gars » donne le **total de jours de chacun**, par mois ou par année, et sur quels dossiers. Une case = une journée.
- **Observations** : une grande case de texte libre sur chaque tâche, dans toutes les sections.
- **Section Opérationnel** : une case « chef d'équipe » en plus sur chaque tâche.
- **Rappels** des tâches urgentes : 24 h puis 1 h avant le début, à la personne assignée (sinon aux responsables de la section). D'abord par **notification** (gratuite : bouton « Activer les notifications » dans « Mon profil »), et par **SMS** seulement en secours. Chacun saisit son portable dans « Mon profil » et peut couper les SMS ; l'admin peut saisir les numéros dans Équipe. Même compte OVH que TEAMLINK (voir PASSATION.md, section 11).
- **Équipe** (admin) : inviter par email, donner un rôle dans chaque section en un clic, retirer un accès, désactiver ou réactiver un compte.
- **Accès de Claude** (admin, en bas de la page Équipe) : une **clé** avec laquelle une conversation Claude tient l'agenda : voir, ajouter, modifier, supprimer les tâches, les dossiers et les jours des gars. Elle ne gère ni l'équipe ni les accès. Affichée une seule fois, remplaçable ou coupée en un clic. Ce qu'elle ajoute est signé « Claude (assistant) ».
- **Animations discrètes** : en passant d'un calendrier à l'autre, la page arrive du côté où l'on va, avec une lueur de la couleur de la section ; les tâches apparaissent en cascade quand on change de période ; sur l'accueil, une tâche terminée s'efface et les autres glissent à sa place. Le calendrier reste en 2D. Le réglage « Réduire les animations » du téléphone ou de l'ordinateur est respecté.
- **Décor 3D** (connexion et accueil seulement, jamais derrière le calendrier) : des rayonnages dont les lisses ont les couleurs des sections, un petit drone d'inventaire qui fait briller les cartons à son passage et des palettes qui entrent et sortent des emplacements. La 3D n'est téléchargée qu'une fois la page affichée, en version allégée sur téléphone (moins de travées, 30 images/s), et elle s'arrête dès qu'elle sort de l'écran. Avec « Réduire les animations » ou sans WebGL, une image fixe la remplace.
- Interface en français, heures de **Paris** (même sur un téléphone réglé sur un autre fuseau), installable sur l'écran d'accueil du téléphone : une bannière montre comment faire sur iPhone et iPad (Safari ne le propose jamais de lui-même) et donne un bouton « Installer » sur Android ; les emails d'invitation et de mot de passe le rappellent.

### Le code visuel des tâches

Chaque information a son propre repère, pour qu'aucun ne se confonde avec la couleur des sections :

| Information               | Repère                                                                  |
| ------------------------- | ----------------------------------------------------------------------- |
| La **section**            | la couleur : fond teinté et barre à gauche (pastille en vue Mois)        |
| **Créée par un employé**  | bordure en **pointillés** et icône **personne**                          |
| **Urgente**               | badge rouge **URGENT** et halo rouge, toujours visibles                  |
| **Manquée**               | **hachures** rouges et badge **MANQUÉE**                                 |
| **Terminée / annulée**    | grisée, titre barré                                                      |

Le rouge et l'ambre ne sont jamais utilisés comme couleur de section.

Technique : Next.js 16 (App Router) + TypeScript, Supabase (Postgres, Auth, RLS), FullCalendar, Tailwind CSS, Framer Motion (`motion`), React Three Fiber (three.js). Le tout tient dans l'offre gratuite de Supabase.

---

## Sommaire

1. [Qui peut faire quoi](#1-qui-peut-faire-quoi)
2. [Lancer en local](#2-lancer-en-local)
3. [Lancer les tests](#3-lancer-les-tests)
4. [Créer le premier admin](#4-créer-le-premier-admin)
5. [Ajouter une section](#5-ajouter-une-section)
6. [Mettre en ligne](#6-mettre-en-ligne)
7. [Architecture et sécurité](#7-architecture-et-sécurité)

---

## 1. Qui peut faire quoi

Les rôles se donnent **section par section** : une personne peut être responsable de l'Opérationnel et employée du Bureau, ou n'avoir accès qu'à une seule section.

|                            | Admin                       | Responsable de la section                     | Employé de la section                                                                 |
| -------------------------- | --------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------- |
| Voir les tâches            | tout, dans toutes les sections | toutes les tâches de sa section            | seulement celles **qui lui sont assignées** ou **qu'il a créées**                       |
| Créer une tâche            | partout, pour n'importe qui | dans sa section, pour un membre de la section | dans sa section, pour **lui-même** (ou sans personne assignée)                          |
| Modifier une tâche         | tout                        | toutes les tâches de sa section               | entièrement : ses propres tâches. Seulement le **statut** : les tâches qu'on lui a assignées |
| Déplacer vers une autre section | oui                    | seulement entre deux sections qu'il encadre    | jamais                                                                                  |
| Supprimer une tâche        | partout                     | dans sa section                               | jamais (il la passe en « annulée »)                                                     |
| Calendrier **Global**      | les 3 sections              | ses sections, s'il en voit au moins 2         | ses tâches de chaque section, s'il en voit au moins 2                                   |
| Section **Dossiers**       | voit et gère tout           | voit et gère tous les dossiers (s'il est responsable de « Dossiers ») | consulte tous les dossiers (s'il a accès à « Dossiers »)                      |
| **Nos gars** et leurs jours | voit et gère tout          | voit et gère tout (s'il est responsable de « Dossiers »)              | voit seulement le nom du chef de chaque dossier, jamais les jours             |
| Espace **Équipe**          | ✅                           | ❌                                             | ❌                                                                                       |
| Changer un rôle / un accès | ✅                           | ❌                                             | ❌ (ni le sien, ni celui des autres)                                                     |

Autres règles :

- Une tâche est **manquée** quand son début est passé et qu'elle est encore « à faire ».
- L'**origine** (encadrement ou employé) est fixée à la création et ne change plus.
- Le premier admin se crée **uniquement par script** (voir la section 4). Les comptes ne sont jamais supprimés : on les **désactive**, et un compte désactivé ne peut plus se connecter ni rien lire.

Ces règles ne sont pas de simples boutons cachés : elles sont appliquées **par la base de données elle-même** (voir la section 7). Un employé du Bureau qui interrogerait l'API directement ne recevrait **rien** de l'Opérationnel.

---

## 2. Lancer en local

### Prérequis

- **Node.js 20.9 ou plus récent**.
- **Docker** (Docker Desktop sur Mac ou Windows), installé et **démarré** : Supabase tourne en local dans des conteneurs.
- Le reste (la ligne de commande Supabase comprise) s'installe avec le projet.

> Ce projet utilise ses **propres ports** (application sur **3001**, Supabase sur **553xx**). Il peut donc tourner en même temps que l'agenda multisecteur (ports 3000 et 543xx).

### Étapes

Installer les dépendances :

```bash
npm install
```

Démarrer Supabase en local. La première fois, le téléchargement prend plusieurs minutes. La base est alors créée avec les migrations et les données de démonstration.

```bash
npx supabase start
```

Copier le modèle de configuration :

```bash
cp .env.example .env.local
```

Afficher les clés locales :

```bash
npx supabase status -o env
```

Recopier dans `.env.local` :

- `PUBLISHABLE_KEY` → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` ;
- `SECRET_KEY` → `SUPABASE_SECRET_KEY`.

Les autres valeurs par défaut conviennent en local.

Lancer l'application :

```bash
npm run dev
```

Ouvrir **http://localhost:3001**.

### Comptes de démonstration

Tous les comptes ont le mot de passe **`Rayonnage2026!`**.

| Email                     | Personne      | Rôle                                         |
| ------------------------- | ------------- | -------------------------------------------- |
| `patron@rayonnage.test`   | Rayane Moreau | Admin                                        |
| `sophie@rayonnage.test`   | Sophie Martin | Responsable Opérationnel                     |
| `lucas@rayonnage.test`    | Lucas Bernard | Employé Opérationnel                         |
| `nadia@rayonnage.test`    | Nadia Haddad  | Employée Bureau                              |
| `thomas@rayonnage.test`   | Thomas Petit  | Employé Projets parallèles                   |
| `karim@rayonnage.test`    | Karim Benali  | Employé Bureau **et** Projets parallèles (il a donc le calendrier Global) |

Une vingtaine de tâches sont réparties autour d'aujourd'hui dans les 3 sections : urgentes, manquées, terminées, créées par un employé ou par l'encadrement, et certaines avec seulement le titre et l'heure.

À essayer :

- `nadia@` ne voit que le Bureau, et seulement ses tâches. L'adresse `/section/operationnel` lui répond « Page introuvable ».
- `karim@` voit le Global avec ses 2 sections ; `patron@` le voit avec les 3.
- Dans le Global, cliquer sur une section de la légende la masque ; l'adresse garde ce choix (`/global?masquer=bureau`).

### Outils utiles en local

- **Emails** (invitations, mot de passe oublié) : aucun email ne part vraiment. Ils arrivent tous dans Mailpit : **http://127.0.0.1:55324**
- **Supabase Studio** (tables, utilisateurs) : **http://127.0.0.1:55323**

Remettre la base à zéro (migrations + données de démo) :

```bash
npm run db:reset
```

Arrêter Supabase :

```bash
npm run db:stop
```

---

## 3. Lancer les tests

Supabase doit être démarré pour les tests de la base.

**Tests des règles d'accès (RLS)** : 504 tests pgTAP, exécutés dans Postgres avec les vrais comptes et les vraies règles.

```bash
npm run db:test
```

Ils vérifient notamment :

- un employé du Bureau ne voit **rien** de l'Opérationnel ni des Projets parallèles (tâches, section, collègues) ;
- un employé ne voit **pas** les tâches d'un autre employé de sa section ;
- un responsable voit **toute sa section**, mais **rien** des autres ;
- la requête du calendrier **Global** ne renvoie à chacun que ses sections et ses tâches, avec la bonne couleur pour la légende ;
- **Dossiers** : sans accès, on ne lit rien ; un employé lit mais ne peut ni créer, ni modifier, ni supprimer ; aucune tâche ne peut être rangée dans Dossiers, ni un dossier dans un calendrier ; le dernier jour n'est jamais avant le premier ; un dossier ne passe pas d'une entreprise à l'autre ;
- **Nos gars** : seuls l'admin et le responsable des dossiers voient la liste et les jours ; un employé ne voit que le nom des chefs ; un jour coché est dans les dates du dossier et jamais à venir ; raccourcir un dossier sur des jours cochés est refusé ; un gars n'est coché que sur un dossier par jour, et prévu que sur un dossier à venir aux mêmes dates (même si deux personnes cliquent en même temps) ; aucun gars ni aucun jour ne passe d'une entreprise à l'autre ;
- **seul l'admin** accède aux fonctions admin : gérer les accès, voir toute l'équipe ;
- un employé ne peut **ni changer son rôle, ni s'ajouter à une section**, ni se déclarer admin ;
- un employé ne modifie que le statut d'une tâche qu'on lui a assignée, et ne supprime rien ;
- seul un responsable des deux sections peut déplacer une tâche d'une section à l'autre ;
- « créée par » et l'origine ne peuvent pas être falsifiées ;
- **deux entreprises ne se mélangent jamais** : ni lecture, ni écriture, ni lien de l'une vers l'autre, même pour un admin ;
- un compte désactivé ou un visiteur non connecté ne voit rien.

**Tests de l'application** (Vitest) :

```bash
npm test
```

Ils vérifient que :

- chaque action de l'espace Équipe est refusée à un non-admin, avant tout appel à la clé secrète ;
- une invitation vers une section inexistante est refusée avant l'envoi de l'email ;
- l'accès de Claude : clé bien formée exigée, pas de changement ni de suppression en masse, ni téléphones ni droits d'accès, heures comprises à l'heure de Paris ;
- la clé secrète n'apparaît que dans un seul fichier, réservé au serveur, qu'aucun composant du navigateur n'importe ;
- les règles affichées par l'interface (boutons, section proposée par défaut) suivent celles de la base ;
- les couleurs des sections restent bien distinctes une fois posées sur le fond sombre.

**Qualité du code** : les trois commandes suivantes doivent passer sans erreur.

```bash
npm run lint
```

```bash
npm run typecheck
```

```bash
npm run build
```

---

## 4. Créer le premier admin

Personne ne peut devenir admin depuis l'application. Le premier admin se crée **une seule fois**, depuis votre ordinateur, avec un script qui utilise la clé secrète.

> En local, c'est inutile : `patron@rayonnage.test` est déjà admin.

1. Dans `.env.local`, mettre les valeurs du projet **en ligne** : `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY` (Supabase → *Project Settings* → *API Keys*) et `NEXT_PUBLIC_SITE_URL` (l'adresse publique de l'application).
2. Lancer le script, au choix :

   - **par invitation** : la personne reçoit un email et choisit son mot de passe.

     ```bash
     npm run creer-admin -- patron@entreprise.fr "Prénom Nom"
     ```

   - **directement avec un mot de passe** : pratique si les emails ne partent pas encore.

     ```bash
     npm run creer-admin -- patron@entreprise.fr "Prénom Nom" --mot-de-passe "UnMotDePasseSolide"
     ```

   Si le compte existe déjà, il est simplement promu admin.
3. L'admin se connecte et ouvre **Équipe** pour inviter les autres personnes et choisir leur rôle dans chaque section.
4. Remettre ensuite les valeurs locales dans `.env.local`, pour ne pas garder la clé secrète de production sur l'ordinateur.

---

## 5. Ajouter une section

Exemple : ajouter une section « SAV ».

1. Créer une nouvelle migration :

   ```bash
   npx supabase migration new section_sav
   ```

2. Dans le fichier créé (`supabase/migrations/<date>_section_sav.sql`), écrire **une seule ligne** :

   ```sql
   insert into public.sections (slug, nom, couleur, ordre) values ('sav', 'SAV', '#ff5fd2', 5);
   ```

   - `slug` : l'adresse (`/section/sav`), en minuscules, chiffres et tirets uniquement ;
   - `nom` : le nom affiché ;
   - `couleur` : la couleur de ses tâches, au format `#rrggbb` en minuscules. **Éviter le rouge et l'ambre**, réservés à l'urgence et aux tâches manquées ;
   - `ordre` : la position dans la barre de navigation.

3. Appliquer la migration en local, sans effacer les données :

   ```bash
   npx supabase migration up
   ```

   Puis en production, une fois le projet lié (voir la section 6) :

   ```bash
   npx supabase db push
   ```

4. Dans **Équipe**, donner un rôle aux personnes concernées. Une nouvelle section n'est visible que de l'admin tant que personne n'y a de rôle.

Rien d'autre à faire : la section apparaît avec sa couleur, son calendrier, sa place dans le Global et sa légende, sa colonne dans l'espace Équipe et sur l'accueil. Les règles d'accès s'appliquent automatiquement.

---

## Plusieurs entreprises

Une installation peut servir plusieurs entreprises, chacune avec son admin, ses comptes et ses sections. Aucune ne voit que les autres existent. Tout se gère sur le serveur, jamais depuis l'application :

```bash
npm run entreprises -- liste
```

```bash
npm run entreprises -- creer "Dupont SARL" --sections-de "MDCORP"
```

```bash
npm run creer-admin -- patron@dupont.fr "Prénom Nom" --entreprise "Dupont SARL"
```

Couper une entreprise (ses comptes ne voient plus rien, ses données restent), puis la rétablir :

```bash
npm run entreprises -- couper "Dupont SARL"
```

```bash
npm run entreprises -- retablir "Dupont SARL"
```

- Une adresse email appartient à une seule entreprise, et un compte n'en change jamais.
- Dès qu'il y a plusieurs entreprises, ajouter une section demande de préciser `entreprise_id`.
- **Trois verrous dans la base** : une règle RLS restrictive « entreprise : cloison » sur chaque table, des liens entre tables qui portent l'entreprise des deux côtés, et rien par défaut pour un compte non rattaché.
- **Nouvelle table** : elle doit avoir sa règle « entreprise : cloison » (`as restrictive`). Le test `10_entreprises` échoue si on l'oublie.
- **Clé secrète** : elle passe au-dessus des cloisons. Avant de l'utiliser sur un compte, vérifier avec la session de l'admin que ce compte est dans son entreprise (`estDansMonEntreprise`).

---

## 6. Mettre en ligne

### a) Créer le projet Supabase

1. Créer un projet sur [supabase.com](https://supabase.com) (offre gratuite), de préférence dans une région européenne (Paris ou Francfort).
2. Envoyer le schéma : tables, règles RLS, sections. Les données de démonstration ne sont **pas** envoyées. Se connecter :

   ```bash
   npx supabase login
   ```

   Lier le projet (le `project-ref` figure dans l'adresse du tableau de bord Supabase) :

   ```bash
   npx supabase link --project-ref VOTRE_PROJECT_REF
   ```

   Envoyer les migrations :

   ```bash
   npx supabase db push
   ```

### b) Régler l'authentification (tableau de bord Supabase → *Authentication*)

Le fichier `supabase/config.jsonc` règle tout cela en local. **En ligne, il faut le refaire à la main** :

1. **Désactiver les inscriptions libres** (*Sign In / Providers* → *Allow new users to sign up* : **off**). Seules les personnes invitées peuvent entrer. Même si quelqu'un réussissait à créer un compte, la RLS ne lui donnerait accès à rien.
2. **URL Configuration** :
   - *Site URL* = l'adresse de l'application, par exemple `https://rayonnage.mon-entreprise.fr` ;
   - *Redirect URLs* = la même adresse suivie de `/**`.
3. **Durée des liens** : dans *Email*, régler *Email OTP Expiration* sur `86400` (24 h), pour que les invitations restent valables une journée.
4. **Modèles d'email** (*Emails* → *Templates*) : recopier les modèles en français de ce dépôt.
   - *Invite user* : sujet « Vous êtes invité·e sur MDCORP », contenu de `supabase/templates/invitation.html` ;
   - *Reset password* : sujet « MDCORP : réinitialisation de votre mot de passe », contenu de `supabase/templates/mot-de-passe.html`.
5. **Envoi des emails (SMTP)** : *indispensable avant d'inviter l'équipe*.

   Le service d'envoi fourni par défaut par Supabase sert aux essais :

   - il n'envoie qu'aux adresses des membres du projet Supabase ;
   - il ne permet que quelques emails par heure.

   Configurer un vrai service dans *Emails* → *SMTP Settings*, par exemple :

   | Service    | Hôte                    | Port | Identifiant              | Mot de passe     |
   | ---------- | ----------------------- | ---- | ------------------------ | ---------------- |
   | **Resend** | `smtp.resend.com`       | 465  | `resend`                 | une clé API Resend |
   | **Brevo**  | `smtp-relay.brevo.com`  | 587  | l'identifiant SMTP Brevo | une clé SMTP Brevo |

   Les deux ont une offre gratuite suffisante pour une équipe : à vérifier sur leur site. Il faut y **valider votre nom de domaine**, puis mettre comme expéditeur une adresse de ce domaine, par exemple `teamlink@mon-entreprise.fr`.

### c) Héberger l'application Next.js

N'importe quel hébergeur Node.js convient : Vercel, Netlify, Render, ou un petit serveur avec `npm run build` puis `npm start`.

> L'offre gratuite « Hobby » de Vercel est réservée à un usage non commercial. Pour une entreprise, prévoir l'offre payante ou un autre hébergeur.

Variables d'environnement à déclarer chez l'hébergeur :

| Variable                               | Valeur                                                      |
| -------------------------------------- | ----------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | `https://VOTRE_PROJECT_REF.supabase.co`                     |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | la clé « publishable » (`sb_publishable_…`)                 |
| `SUPABASE_SECRET_KEY`                  | la clé « secret » (`sb_secret_…`) — **variable serveur, jamais préfixée `NEXT_PUBLIC_`** |
| `NEXT_PUBLIC_SITE_URL`                 | l'adresse publique, par exemple `https://rayonnage.mon-entreprise.fr` |

Ensuite :

1. Créer le premier admin (section 4).
2. Inviter l'équipe depuis **Équipe**.

### d) Points d'attention de l'offre gratuite Supabase

- Un projet **sans aucune activité pendant une semaine est mis en pause**. Il se relance en un clic depuis le tableau de bord. Avec un usage quotidien, cela n'arrive pas.
- Il n'y a **pas de sauvegarde téléchargeable**. Faire de temps en temps une copie des données :

  ```bash
  npx supabase db dump --data-only -f sauvegarde.sql
  ```

### Installer l'application sur un téléphone

- **iPhone** : ouvrir l'adresse dans Safari, puis *Partager* → *Sur l'écran d'accueil*.
- **Android** : ouvrir l'adresse dans Chrome, puis menu ⋮ → *Installer l'application* (ou *Ajouter à l'écran d'accueil*).

MDCORP s'ouvre alors en plein écran, comme une application.

---

## 7. Architecture et sécurité

### Où se trouve quoi

```
supabase/
  migrations/                 le schéma, versionné (une migration = un fichier daté)
    …_schema.sql                 tables : sections, profils, acces_sections, taches
    …_fonctions_et_declencheurs.sql   fonctions d'aide (prive.*) et déclencheurs de contrôle
    …_regles_rls.sql             TOUTES les règles d'accès
    …_sections_initiales.sql     les 3 sections et leurs couleurs
    …_dossiers.sql               section « Dossiers » : table dossiers et ses règles
    …_jours_travailles.sql       « Nos gars » : la liste, le chef d'équipe d'un dossier, les jours travaillés
    …_equipes_prevues.sql        L'équipe prévue avant le chantier ; un gars, un seul dossier à la fois
  tests/                      les 504 tests pgTAP des règles d'accès
  seed.sql                    les données de démonstration (local uniquement)
  templates/                  les emails en français
scripts/creer-admin.mjs       création du premier admin
scripts/entreprises.mjs       créer, couper ou rétablir une entreprise (serveur seulement)
src/
  proxy.ts                    renvoie vers /connexion quand on n'est pas connecté
  app/                        les pages : accueil, global, section/[slug], admin, profil, connexion…
  components/                 l'interface : calendrier, tâches, accueil, admin, animations
  components/decor/rayonnage/ le décor 3D (scène, image fixe, chargement à la demande)
  components/marque/          logo de l'appli, crédit « designed by RAYN STUDIO » (RaynStudio) et logo vivant (LogoVivant)
  lib/supabase/
    navigateur.ts, serveur.ts    clients avec la session de la personne (soumis à la RLS)
    admin.ts                     client à clé secrète — serveur uniquement
  lib/admin/                  espace Équipe : garde, actions serveur, validation
  lib/domaine/                règles métier, sections et couleurs, requêtes, dates (Europe/Paris)
```

### L'accès de Claude (`/api/assistant`)

`GET /api/assistant` avec l'en-tête `Authorization: Bearer mdc_…` donne le mode d'emploi et les sections ; `/api/assistant/<table>` lit, ajoute, modifie et supprime.

- La clé ouvre la session d'un compte à part, « responsable » de chaque section, jamais admin. La demande est transmise à la base avec la clé **publique** : les règles RLS décident, comme pour une personne.
- L'application ne garde pas la clé (Supabase n'en a qu'une empreinte). La remplacer ou couper l'accès prend effet tout de suite.
- Modifier ou supprimer exige de désigner les lignes (50 au maximum) ; supprimer un dossier qui a des jours travaillés demande une confirmation. Au-delà de 10 mauvaises clés en 5 minutes, les essais sont bloqués.
- La clé se colle dans les secrets réseau de l'environnement Claude (hôte : l'adresse du site), jamais dans un message.

### Les principes de sécurité

1. **La base décide, pas l'interface.**
   - Chaque table est protégée par la RLS (*Row Level Security*). Un visiteur non connecté n'a aucun droit.
   - Une personne connectée n'a que ce que les règles de `…_regles_rls.sql` lui donnent, **même si elle appelle l'API Supabase directement**, sans passer par l'application.
   - Le calendrier Global n'a aucun droit particulier : il fait la même requête que les autres, et la base ne lui renvoie que ce que la personne peut voir.
   - Les boutons masqués dans l'interface ne sont qu'un confort.
2. **Les déclencheurs verrouillent ce que la RLS ne peut pas exprimer seule** :
   - « créée par » et l'origine sont imposés par la base ;
   - un employé ne peut changer que le statut d'une tâche créée par un autre ;
   - la personne assignée doit être membre de la section ;
   - une tâche ne change de section que si l'on encadre les deux sections.
3. **Droits colonne par colonne** : sur son profil, chacun ne peut modifier que son nom. `est_admin` et `actif` ne sont modifiables par aucun appel venant du navigateur.
4. **La clé secrète ne quitte jamais le serveur.**
   - Elle n'est utilisée que dans `src/lib/supabase/admin.ts`. Ce fichier commence par `import "server-only"` : la compilation échoue s'il est importé par un composant du navigateur.
   - Un test vérifie aussi que la clé n'est lue nulle part ailleurs.
   - Elle ne sert qu'à deux choses : envoyer une invitation, et bloquer ou débloquer la connexion d'un compte désactivé.
5. **Espace Équipe : double contrôle.**
   - Chaque action serveur commence par `exigerAdmin()`, qui relit le profil de la personne avec **sa propre session**.
   - Les changements d'accès sont ensuite écrits avec cette même session : la RLS revérifie donc que c'est bien un admin.
6. **Compte désactivé** : la RLS ne lui montre plus rien, et Supabase Auth bloque sa connexion.
