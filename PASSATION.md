# Passation : héberger et déployer MDCORP · Rayonnage

Document destiné à la personne (ou à l'agent) qui reprend le projet pour l'héberger sur un serveur (VPS). Le **README.md** reste la référence pour le fonctionnement, les rôles et les tests. Ce document se concentre sur ce qu'il faut savoir **pour déployer sans casser la sécurité**.

---

## 1. En bref

| Élément | Valeur |
| --- | --- |
| Dépôt | `rayaneouali/AGENDA_MDC`, branche `main` |
| Application | Agenda d'équipe pour l'activité rayonnage : 3 calendriers (Opérationnel, Bureau, Projets parallèles), calendrier Global, frise des Dossiers, espace admin « Équipe » |
| Front + serveur | Next.js **16.5.1** (App Router, rendu à la demande), React 19.3, TypeScript |
| Données + comptes | Supabase : Postgres, Auth (email + mot de passe, invitations), Realtime, règles **RLS** |
| Autres bibliothèques | FullCalendar 7, Tailwind CSS 4, Framer Motion (`motion`), React Three Fiber + three.js (décor 3D de la connexion et de l'accueil) |
| Node.js | **20.9 ou plus récent** |
| État | Terminé et vérifié : 152 tests pgTAP (règles d'accès), 159 tests Vitest, lint, typecheck et build sans erreur |
| Hébergement choisi | **Supabase Cloud** pour la base et les comptes (région européenne) ; le VPS n'héberge que l'application Next.js |

Ce dépôt est **indépendant** de l'agenda multisecteur (dépôt `mon_projet`) : rien à déployer de ce côté.

---

## 2. Architecture

```
Navigateur ──HTTPS──▶ Next.js (Node, port 3001 par défaut)
    │                      │  pages rendues côté serveur avec la session de la personne
    │                      │  actions serveur de l'espace Équipe (seul endroit qui utilise la clé secrète)
    │                      ▼
    └──────HTTPS──────▶ Supabase (API REST/Auth/Realtime) ──▶ Postgres + RLS
```

- **Le navigateur parle aussi directement à Supabase** (lecture et écriture des tâches, temps réel), avec la clé **publique**. C'est voulu : toute la sécurité est dans la base (RLS + déclencheurs). L'URL Supabase doit donc être joignable publiquement en HTTPS.
- **La clé secrète** (`SUPABASE_SECRET_KEY`) n'est lue que dans `src/lib/supabase/admin.ts` (marqué `server-only`). Elle sert à trois choses : envoyer une invitation, bloquer ou débloquer un compte, créer la clé de l'accès de Claude (README, section 7). Elle ne doit **jamais** être exposée au navigateur ni préfixée `NEXT_PUBLIC_`.
- `src/proxy.ts` (l'équivalent du « middleware » dans Next 16) rafraîchit la session et renvoie vers `/connexion` quand on n'est pas connecté.
- Aucun stockage de fichiers, aucune tâche planifiée, aucun service tiers en dehors de Supabase et de l'envoi d'emails (SMTP).

Modèle de données (détail dans `supabase/migrations/`) :

| Table | Rôle |
| --- | --- |
| `sections` | Les sections (slug, nom, couleur, ordre, genre : `calendrier` ou `dossiers`). Une section s'ajoute avec une ligne SQL (README, section 5). |
| `profils` | Une ligne par compte (nom, `est_admin`, `actif`), créée automatiquement à la création du compte Auth. |
| `acces_sections` | Rôle d'une personne dans une section : `employe` ou `responsable`. |
| `dossiers` | Les dossiers de la frise : nom, client, premier et dernier jour, couleur, observations, chef d'équipe (`chef_id`, facultatif). |
| `equipiers` | « Nos gars » : un nom et `actif`. Ce ne sont pas des comptes. Jamais supprimés : on cesse de les proposer. |
| `jours_travailles` | Une ligne = ce gars a travaillé ce jour-là sur ce dossier. Un seul dossier par gars et par jour (contrainte `jours_travailles_un_dossier_par_jour`). Lisible seulement par l'admin et le responsable des dossiers. Supprimer un dossier efface ses jours. |
| `dossiers_equipe` | L'équipe prévue d'un dossier, choisie avant son début. Ne compte aucun jour. Un gars n'est prévu que sur un dossier à venir aux mêmes dates (déclencheur). Mêmes accès que `jours_travailles`. |
| `taches` | Les tâches (section, titre, début/fin, statut, urgente, assignée à, créée par, origine). |

---

## 3. Variables d'environnement

| Variable | Où | Valeur |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | navigateur + serveur | URL publique HTTPS de l'API Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | navigateur + serveur | clé publique (`sb_publishable_…`) |
| `SUPABASE_SECRET_KEY` | **serveur uniquement** | clé secrète (`sb_secret_…`) |
| `NEXT_PUBLIC_SITE_URL` | serveur | URL publique de l'application, sans `/` final (sert aux liens d'invitation) |

⚠️ **Les variables `NEXT_PUBLIC_*` sont figées dans le code au moment du `next build`.** Elles doivent donc avoir leurs valeurs de production **pendant la construction** (et pas seulement au démarrage). Avec Docker, les passer en arguments de construction, ou construire sur le serveur avec le bon fichier d'environnement.

Le modèle est dans `.env.example`. Ne jamais committer de fichier `.env*` contenant de vraies clés (déjà ignorés par git).

---

## 4. Base de données

### Migrations (à appliquer dans l'ordre)

```
supabase/migrations/20261217100000_schema.sql                     tables, contraintes, index
supabase/migrations/20261217100100_fonctions_et_declencheurs.sql  fonctions prive.*, déclencheurs de contrôle
supabase/migrations/20261217100200_regles_rls.sql                 toutes les règles d'accès
supabase/migrations/20261217100300_sections_initiales.sql         les 3 sections + publication temps réel de `taches`
supabase/migrations/20261220110000_rappels_sms.sql                rappels SMS : numéros (table coordonnees), journal des envois, fonctions réservées au serveur
supabase/migrations/20261221100000_chef_equipe.sql                case « chef d'équipe » des tâches (section Opérationnel)
supabase/migrations/20261222100000_observations.sql               case « observations » des tâches (toutes les sections)
supabase/migrations/20261222110000_notifications_push.sql        notifications de rappel : table abonnements_push, rappels par notification d'abord
supabase/migrations/20261226100000_entreprises.sql                niveau « entreprise » : cloison entre entreprises, publication temps réel de `entreprises`, sans diffusion des suppressions
supabase/migrations/20261226120000_dossiers.sql                  section « Dossiers » : table dossiers (dates en jours), règles d'accès, publication temps réel
supabase/migrations/20261227100000_jours_travailles.sql          « Nos gars » : tables equipiers et jours_travailles, colonne dossiers.chef_id, règles d'accès, publication temps réel
supabase/migrations/20261227160000_equipes_prevues.sql           Table dossiers_equipe, un gars = un seul dossier à la fois, règles d'accès, publication temps réel
```

- Avec **Supabase Cloud** : `npx supabase link --project-ref …` puis `npx supabase db push` (README, section 6a).
- Avec **Supabase auto-hébergé** : appliquer les 12 fichiers dans l'ordre (par exemple avec `psql`) sur la base, ou utiliser `npx supabase db push --db-url postgresql://…`. Les migrations ajoutent `taches`, `dossiers`, `dossiers_equipe`, `jours_travailles` et `entreprises` à la publication `supabase_realtime` si elle existe : vérifier que le temps réel est actif.

### Ce qu'il ne faut PAS envoyer en production

- `supabase/seed.sql` : comptes et tâches **de démonstration** (mot de passe connu). Uniquement en local.
- `supabase/config.jsonc` : réglages du Supabase **local** (ports 553xx, URL `localhost:3001`). Ils ne s'appliquent pas à un projet en ligne : voir la section 5.

### Vérifier les règles d'accès

`npm run db:test` lance les 152 tests pgTAP sur un Supabase **local** (Docker). À relancer après toute modification du schéma ou des règles, avant de pousser en production.

---

## 5. Réglages d'authentification à refaire en production

À faire dans le tableau de bord Supabase (Cloud) ou dans la configuration de GoTrue (auto-hébergé : variables `GOTRUE_*` / `.env` du docker-compose Supabase) :

| Réglage | Valeur | Pourquoi |
| --- | --- | --- |
| Inscriptions libres | **désactivées** | Seules les personnes invitées entrent |
| Site URL | `https://<domaine de l'appli>` | Les emails utilisent `{{ .SiteURL }}/auth/confirmer?token_hash=…` |
| Redirect URLs | `https://<domaine de l'appli>/**` | Retour après invitation / mot de passe oublié |
| Durée des liens email (OTP) | `86400` s (24 h) | Une invitation reste valable une journée |
| Modèle « Invite user » | `supabase/templates/invitation.html`, sujet « Vous êtes invité·e sur MDCORP » | Email en français |
| Modèle « Reset password » | `supabase/templates/mot-de-passe.html`, sujet « MDCORP : réinitialisation de votre mot de passe » | Email en français |
| SMTP | un vrai service (Resend, Brevo…) avec domaine validé | Indispensable avant d'inviter l'équipe |

---

## 6. Déployer l'application Next.js

```bash
npm ci
npm run build
npm start
```

- `npm start` écoute sur le **port 3001** (fixé dans `package.json`). Pour un autre port : `npx next start -p <port>`, ou garder 3001 derrière le proxy.
- Mettre un **reverse proxy HTTPS** devant (Caddy, Nginx, Traefik…) : les cookies de session et l'installation sur téléphone (PWA) demandent HTTPS.
- Faire tourner le processus avec un gestionnaire qui le relance (systemd, PM2, ou un conteneur avec `restart: unless-stopped`).
- Pour une image Docker légère, on peut ajouter `output: "standalone"` dans `next.config.ts` (pas activé aujourd'hui).
- Les en-têtes de sécurité (X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy) sont déjà posés par `next.config.ts`.
- Le décor 3D ne demande rien côté serveur : three.js est téléchargé par le navigateur, à la demande.

> **Next.js 16 diffère des versions précédentes** (par exemple `proxy.ts` au lieu de `middleware.ts`, `params` et `searchParams` asynchrones). Avant de modifier le code ou la configuration Next, lire la documentation livrée dans `node_modules/next/dist/docs/` (voir `AGENTS.md`).

### Créer le premier admin

Une seule fois, une fois la base en place :

```bash
npm run creer-admin -- patron@entreprise.fr "Prénom Nom"
```

Le script lit `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY` et `NEXT_PUBLIC_SITE_URL` (variables d'environnement ou `.env.local`). Option `--mot-de-passe "…"` si les emails ne partent pas encore. Personne ne peut devenir admin depuis l'application.

---

## 7. Serveur partagé : protéger la clé secrète

D'autres personnes ont accès au VPS. Avec Supabase Cloud, les données ne sont pas stockées sur le VPS, mais le fichier d'environnement de l'application contient `SUPABASE_SECRET_KEY`, qui **ignore toutes les règles RLS** : quiconque la lit peut lire et modifier toutes les données. Donc :

- faire tourner l'application sous un **utilisateur système dédié**, propriétaire du dossier de l'application ;
- fichier d'environnement en `chmod 600`, lisible par ce seul utilisateur, jamais dans le dépôt ;
- les autres comptes du VPS ne doivent avoir ni `sudo`, ni appartenance au groupe `docker` (équivalent à `root`) ; un compte `root` peut tout lire, aucune règle de fichier ne l'en empêche ;
- accès GitHub par **clé de déploiement SSH en lecture seule**, propre à ce dépôt ;
- ne jamais coller de clé dans une conversation : écrire les valeurs directement dans le fichier sur le serveur ;
- en cas de doute sur une fuite : régénérer la clé secrète dans Supabase (*Project Settings* → *API Keys*) puis redémarrer l'application.

---

## 8. Vérifications après le déploiement

1. `https://<domaine>/` renvoie vers `/connexion`, qui s'affiche (avec le décor 3D).
2. L'admin se connecte, ouvre **Équipe**, invite une adresse de test : l'email arrive, le lien ouvre la page de choix du mot de passe sur le **bon domaine**.
3. La personne invitée (employée d'une seule section) ne voit que cette section ; `/section/<autre-section>` affiche « Page introuvable ».
4. Une tâche créée dans un navigateur apparaît sans recharger dans un autre (temps réel).
5. Dans les outils du navigateur, aucune requête ni aucun fichier JavaScript ne contient la clé secrète (`sb_secret_…`).
6. Un compte désactivé dans **Équipe** ne peut plus se connecter.

---

## 9. Décisions qui restent à prendre (hors du code)

- ~~Supabase Cloud ou auto-hébergé~~ : **Supabase Cloud** (choisi). Attention : l'offre gratuite met le projet en pause après une semaine sans aucune activité.
- Nom de domaine et certificat HTTPS.
- Fournisseur SMTP.
- Sauvegardes de la base : l'offre gratuite n'en fournit pas de téléchargeables ; prévoir `npx supabase db dump --data-only -f sauvegarde.sql` à intervalle régulier, stocké hors du VPS partagé.
- Éventuellement : intégration continue (lint, typecheck, tests, build à chaque push) et supervision.

---

## 10. Plan validé pour le serveur Gleamly (réponses au plan proposé)

Le plan de déploiement proposé (clé de déploiement, Caddy, systemd, migrations, SMTP OVH, sauvegardes) est **validé**, avec les décisions et corrections ci-dessous. Une fois le dépôt cloné, tout peut être installé sans nouvelle validation, sauf les étapes que seul Rayane peut faire (fin de section).

### Décisions

| Question | Décision |
| --- | --- |
| Domaine | `mdc.gleamly.fr` (déjà couvert par la règle DNS `*.gleamly.fr`, via Cloudflare) |
| Utilisateur qui fait tourner l'appli | **`mdc`, dédié**, sans shell ni sudo. `deploy` lance seulement `deployer.sh`, qui fait `git pull`, `npm ci` et `npm run build` **en tant que `mdc`** (`sudo -u mdc`) : le fichier d'environnement reste en 600, lisible par `mdc` seul. |
| Boîte `agenda@gleamly.fr` (OVH, 2,70 €/mois) | **Oui**, à noter dans le JOURNAL. Indispensable : sans SMTP perso, Supabase n'envoie qu'aux membres du projet, donc aucune invitation ne partirait. |
| Copie des sauvegardes hors du serveur | **Non.** Sauvegardes dans `/var/backups/agenda-mdc/` (pg_dump chaque nuit à 3h50 via le pooler, `postgresql-client-17`, 14 jours, chmod 600). |

### Corrections au plan

- **Email OTP expiration : `86400` s (24 h)**, pas 3600 : une invitation doit rester valable une journée.
- **Modèles d'e-mails** : l'appli n'en utilise que deux (inscriptions fermées, pas de lien magique). Reprendre ceux du dépôt sans les réécrire : leurs liens sont déjà au bon format (`{{ .SiteURL }}/auth/confirmer?token_hash={{ .TokenHash }}&type=invite` ou `type=recovery`).
  - « Invite user » : `supabase/templates/invitation.html`, sujet « Vous êtes invité·e sur MDCORP » ;
  - « Reset password » : `supabase/templates/mot-de-passe.html`, sujet « MDCORP : réinitialisation de votre mot de passe ».
- **URL** : Site URL `https://mdc.gleamly.fr`, Redirect URLs `https://mdc.gleamly.fr/**`. `NEXT_PUBLIC_SITE_URL=https://mdc.gleamly.fr` (sans `/` final).
- **systemd** : avec `ProtectSystem=strict`, ajouter `ReadWritePaths=/opt/agenda-mdc/app/.next` (Next écrit dans `.next/cache` à l'exécution). Lancer `next start -H 127.0.0.1 -p 3001` directement (le script `npm start` ne fixe pas l'hôte). Le build demande environ 1,5 à 2 Go de mémoire : ne pas le lancer sous la limite mémoire du service.
- **Caddy** : l'appli envoie déjà `X-Frame-Options: DENY`, `X-Content-Type-Options`, `Referrer-Policy` et `Permissions-Policy`. Ajouter HSTS, sans envoyer d'autres valeurs pour ces quatre en-têtes. Garder le même mode SSL Cloudflare que `maquettes.gleamly.fr` (Full strict).
- **Contrôle de la clé secrète** après chaque build (aucune occurrence dans `.next/static`, aucune variable secrète préfixée `NEXT_PUBLIC_`) : garder tel que prévu.
- **Après les migrations**, vérifier :
  - les tables `sections`, `profils`, `acces_sections`, `taches`, `dossiers`, `equipiers`, `dossiers_equipe` et `jours_travailles`, RLS activée ;
  - 4 lignes dans `sections` (dont « Dossiers », `genre = 'dossiers'`) ;
  - `taches` et `entreprises` dans la publication `supabase_realtime`, sans les suppressions (`pubdelete` à faux).
- **Premier admin**, une fois le SMTP en place : `npm run creer-admin -- <adresse de Rayane> "Rayane Ouali"`, en tant que `mdc`, avec l'environnement de production (demander l'adresse à Rayane). Si les e-mails ne partent pas encore, utiliser `--mot-de-passe` et laisser Rayane saisir le mot de passe lui-même.

### Ce que seul Rayane peut faire (à lui présenter en une seule liste, dans l'ordre)

1. Ajouter la clé de déploiement du VPS sur ce dépôt (Settings › Deploy keys, lecture seule, empreinte `SHA256:nJFaXhMvNvyCSP8evr+v09zHjhkXT8Bl7Sr/aOc5xEI`).
2. Créer le projet Supabase Cloud en région Europe.
3. Saisir lui-même, sur le serveur, les clés dans `/etc/agenda-mdc/app.env` et le mot de passe de la base dans son fichier en 600. Ne jamais les coller dans une conversation.
4. Régler l'authentification dans le tableau de bord Supabase (section 5, corrigée ci-dessus).
5. Créer la boîte `agenda@gleamly.fr`, si l'API OVH ne permet pas de le faire depuis le serveur.

Tout le reste se fait sans repasser par lui. Terminer par les vérifications de la section 8, puis par un compte rendu court.

---

## 11. Rappels SMS des tâches urgentes

Pour chaque tâche **urgente** non terminée, un SMS **24 h avant** son début, puis un **1 h avant**. Le SMS va à la personne assignée ; s'il n'y en a pas, aux responsables de la section. Seuls les comptes actifs qui ont un numéro et n'ont pas coupé les SMS sont concernés. Un même rappel n'est jamais envoyé deux fois ; une tâche déplacée repart avec de nouveaux rappels.

- **Numéros** : chacun saisit le sien dans « Mon profil » (et peut couper les SMS), l'admin peut le saisir dans Équipe. Ils sont rangés dans la table `coordonnees`, lisible seulement par la personne et l'admin.
- **Envoi** : le script `scripts/envoyer-rappels.mjs` (`npm run rappels`), à lancer **chaque minute** sur le serveur (minuteur systemd, sous l'utilisateur de l'appli). Il demande la liste à la base (`rappels_a_envoyer`), envoie par l'**API OVHcloud SMS**, puis note chaque envoi (`noter_rappel`). Ces deux fonctions et le journal `rappels_envoyes` ne sont accessibles qu'avec la clé secrète.
- **Texte** : toujours **1 seul SMS** (160 caractères, accents convertis au besoin), par exemple : « MDCORP - URGENT demain 08h00 : Reception palettes quai 2 (Operationnel). mdc.gleamly.fr ».

### Variables du script (en plus de celles de l'appli)

| Variable | Rôle |
| --- | --- |
| `SMS_MODE` | `journal` (défaut) : affiche les SMS dans les journaux **sans les envoyer** ; `envoi` : envoie réellement |
| `SMS_MAX_PAR_PASSAGE` | garde-fou contre un emballement (défaut 30 SMS par minute) |
| `OVH_APP_KEY`, `OVH_APP_SECRET`, `OVH_CONSUMER_KEY` | clés de l'API OVHcloud, limitées si possible au droit `POST /sms/<service>/jobs` |
| `OVH_SMS_SERVICE` | le compte SMS OVH, par exemple `sms-ab12345-1` |
| `OVH_SMS_EXPEDITEUR` | facultatif : `MDCORP` une fois l'expéditeur validé par OVH (ou celui déjà validé pour TEAMLINK) ; vide = OVH envoie depuis un numéro court |

Ces clés sont **secrètes** : un fichier d'environnement en 600, lisible par l'utilisateur de l'appli seul, jamais préfixées `NEXT_PUBLIC_`.

### Mise en place sur le serveur

1. Appliquer la migration `20261220110000_rappels_sms.sql`, puis redéployer l'appli.
2. Créer le compte SMS OVH, acheter un premier pack de crédits, créer les clés d'API ; demander un expéditeur (`MDCORP`, ou le même que TEAMLINK) (validation par OVH).
3. Un service systemd `oneshot` qui lance `node scripts/envoyer-rappels.mjs` dans le dossier de l'appli, sous son utilisateur, avec les fichiers d'environnement ; et un minuteur toutes les minutes.
4. Laisser d'abord `SMS_MODE=journal` et lire les journaux, puis passer à `envoi`.
5. Test réel : saisir son numéro dans « Mon profil », créer une tâche urgente qui commence dans moins de 24 h et se l'assigner : le SMS part à la minute suivante.

### Même compte OVH que TEAMLINK

MDCORP utilise **le même compte SMS OVH** (mêmes clés, même `OVH_SMS_SERVICE`) que l'agenda multisecteur : les deux applis consomment **les mêmes crédits**. Le plus simple : réutiliser le fichier d'environnement SMS de TEAMLINK pour le minuteur de MDCORP (un minuteur par appli, chacun avec la base Supabase de son appli). Les journaux d'envoi restent séparés (chaque base a le sien).

### Notifications (gratuites) avant les SMS

Chaque personne peut activer les notifications dans « Mon profil » (bouton « Activer les notifications ») : sur Android, directement depuis Chrome ; sur iPhone, après avoir ajouté l'appli à l'écran d'accueil (exigence d'Apple, iOS 16.4 ou plus). Le script des rappels envoie alors une **notification** (gratuite, via les services d'Apple et de Google) sur chacun de ses appareils, et un **SMS seulement si aucune notification n'est passée** (pas d'appareil, ou abonnement expiré). Les appareils désabonnés sont oubliés automatiquement.

Mise en place, une seule fois :

1. Générer une paire de clés VAPID (dans le dossier de l'appli) : `npx web-push generate-vapid-keys`.
2. Variables :

| Variable | Où | Rôle |
| --- | --- | --- |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | appli **et** minuteur des rappels | clé publique ; elle est intégrée au moment du **build** : la mettre avant `npm run build` |
| `VAPID_PRIVATE_KEY` | minuteur des rappels **seulement** | clé privée : secrète, jamais dans l'appli ni préfixée `NEXT_PUBLIC_` |
| `VAPID_SUJET` | minuteur des rappels | un contact pour les services de notification, par exemple `mailto:agenda@gleamly.fr` |
| `SMS_SECOURS` | minuteur des rappels | `oui` (défaut) : SMS si la notification n'est pas passée ; `non` : plus aucun SMS |

3. Appliquer la migration `20261222110000_notifications_push.sql`, rebuild, redémarrer l'appli.
4. Vérifier : « Mon profil » → « Activer les notifications » sur un téléphone ; une notification « Notifications activées » apparaît aussitôt. Dans Équipe, la personne porte la mention « Notifications activées ».

Le fichier `public/sw.js` (le service worker qui affiche les notifications) doit être servi tel quel, sans redirection vers la connexion (déjà exclu dans `src/proxy.ts`).
