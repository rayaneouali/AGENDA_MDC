# Passation : héberger et déployer TEAMLINK · Rayonnage

Document destiné à la personne (ou à l'agent) qui reprend le projet pour l'héberger sur un serveur (VPS). Le **README.md** reste la référence pour le fonctionnement, les rôles et les tests. Ce document se concentre sur ce qu'il faut savoir **pour déployer sans casser la sécurité**.

---

## 1. En bref

| Élément | Valeur |
| --- | --- |
| Dépôt | `rayaneouali/AGENDA_MDC`, branche `main` |
| Application | Agenda d'équipe pour l'activité rayonnage : 3 sections (Opérationnel, Bureau, Projets parallèles), calendrier par section, calendrier Global, espace admin « Équipe » |
| Front + serveur | Next.js **16.5.1** (App Router, rendu à la demande), React 19.3, TypeScript |
| Données + comptes | Supabase : Postgres, Auth (email + mot de passe, invitations), Realtime, règles **RLS** |
| Autres bibliothèques | FullCalendar 7, Tailwind CSS 4, Framer Motion (`motion`), React Three Fiber + three.js (décor 3D de la connexion et de l'accueil) |
| Node.js | **20.9 ou plus récent** |
| État | Terminé et vérifié : 101 tests pgTAP (règles d'accès), 84 tests Vitest, lint, typecheck et build sans erreur |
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
- **La clé secrète** (`SUPABASE_SECRET_KEY`) n'est lue que dans `src/lib/supabase/admin.ts` (marqué `server-only`). Elle sert à deux choses : envoyer une invitation, bloquer ou débloquer un compte. Elle ne doit **jamais** être exposée au navigateur ni préfixée `NEXT_PUBLIC_`.
- `src/proxy.ts` (l'équivalent du « middleware » dans Next 16) rafraîchit la session et renvoie vers `/connexion` quand on n'est pas connecté.
- Aucun stockage de fichiers, aucune tâche planifiée, aucun service tiers en dehors de Supabase et de l'envoi d'emails (SMTP).

Modèle de données (détail dans `supabase/migrations/`) :

| Table | Rôle |
| --- | --- |
| `sections` | Les sections (slug, nom, couleur, ordre). Une section s'ajoute avec une ligne SQL (README, section 5). |
| `profils` | Une ligne par compte (nom, `est_admin`, `actif`), créée automatiquement à la création du compte Auth. |
| `acces_sections` | Rôle d'une personne dans une section : `employe` ou `responsable`. |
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
```

- Avec **Supabase Cloud** : `npx supabase link --project-ref …` puis `npx supabase db push` (README, section 6a).
- Avec **Supabase auto-hébergé** : appliquer les 4 fichiers dans l'ordre (par exemple avec `psql`) sur la base, ou utiliser `npx supabase db push --db-url postgresql://…`. La dernière migration ajoute `taches` à la publication `supabase_realtime` si elle existe : vérifier que le temps réel est actif.

### Ce qu'il ne faut PAS envoyer en production

- `supabase/seed.sql` : comptes et tâches **de démonstration** (mot de passe connu). Uniquement en local.
- `supabase/config.jsonc` : réglages du Supabase **local** (ports 553xx, URL `localhost:3001`). Ils ne s'appliquent pas à un projet en ligne : voir la section 5.

### Vérifier les règles d'accès

`npm run db:test` lance les 101 tests pgTAP sur un Supabase **local** (Docker). À relancer après toute modification du schéma ou des règles, avant de pousser en production.

---

## 5. Réglages d'authentification à refaire en production

À faire dans le tableau de bord Supabase (Cloud) ou dans la configuration de GoTrue (auto-hébergé : variables `GOTRUE_*` / `.env` du docker-compose Supabase) :

| Réglage | Valeur | Pourquoi |
| --- | --- | --- |
| Inscriptions libres | **désactivées** | Seules les personnes invitées entrent |
| Site URL | `https://<domaine de l'appli>` | Les emails utilisent `{{ .SiteURL }}/auth/confirmer?token_hash=…` |
| Redirect URLs | `https://<domaine de l'appli>/**` | Retour après invitation / mot de passe oublié |
| Durée des liens email (OTP) | `86400` s (24 h) | Une invitation reste valable une journée |
| Modèle « Invite user » | `supabase/templates/invitation.html`, sujet « Vous êtes invité·e sur TEAMLINK » | Email en français |
| Modèle « Reset password » | `supabase/templates/mot-de-passe.html`, sujet « TEAMLINK : réinitialisation de votre mot de passe » | Email en français |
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
  - « Invite user » : `supabase/templates/invitation.html`, sujet « Vous êtes invité·e sur TEAMLINK » ;
  - « Reset password » : `supabase/templates/mot-de-passe.html`, sujet « TEAMLINK : réinitialisation de votre mot de passe ».
- **URL** : Site URL `https://mdc.gleamly.fr`, Redirect URLs `https://mdc.gleamly.fr/**`. `NEXT_PUBLIC_SITE_URL=https://mdc.gleamly.fr` (sans `/` final).
- **systemd** : avec `ProtectSystem=strict`, ajouter `ReadWritePaths=/opt/agenda-mdc/app/.next` (Next écrit dans `.next/cache` à l'exécution). Lancer `next start -H 127.0.0.1 -p 3001` directement (le script `npm start` ne fixe pas l'hôte). Le build demande environ 1,5 à 2 Go de mémoire : ne pas le lancer sous la limite mémoire du service.
- **Caddy** : l'appli envoie déjà `X-Frame-Options: DENY`, `X-Content-Type-Options`, `Referrer-Policy` et `Permissions-Policy`. Ajouter HSTS, sans envoyer d'autres valeurs pour ces quatre en-têtes. Garder le même mode SSL Cloudflare que `maquettes.gleamly.fr` (Full strict).
- **Contrôle de la clé secrète** après chaque build (aucune occurrence dans `.next/static`, aucune variable secrète préfixée `NEXT_PUBLIC_`) : garder tel que prévu.
- **Après les migrations**, vérifier :
  - les 4 tables (`sections`, `profils`, `acces_sections`, `taches`), RLS activée ;
  - 3 lignes dans `sections` ;
  - `taches` dans la publication `supabase_realtime`.
- **Premier admin**, une fois le SMTP en place : `npm run creer-admin -- <adresse de Rayane> "Rayane Ouali"`, en tant que `mdc`, avec l'environnement de production (demander l'adresse à Rayane). Si les e-mails ne partent pas encore, utiliser `--mot-de-passe` et laisser Rayane saisir le mot de passe lui-même.

### Ce que seul Rayane peut faire (à lui présenter en une seule liste, dans l'ordre)

1. Ajouter la clé de déploiement du VPS sur ce dépôt (Settings › Deploy keys, lecture seule, empreinte `SHA256:nJFaXhMvNvyCSP8evr+v09zHjhkXT8Bl7Sr/aOc5xEI`).
2. Créer le projet Supabase Cloud en région Europe.
3. Saisir lui-même, sur le serveur, les clés dans `/etc/agenda-mdc/app.env` et le mot de passe de la base dans son fichier en 600. Ne jamais les coller dans une conversation.
4. Régler l'authentification dans le tableau de bord Supabase (section 5, corrigée ci-dessus).
5. Créer la boîte `agenda@gleamly.fr`, si l'API OVH ne permet pas de le faire depuis le serveur.

Tout le reste se fait sans repasser par lui. Terminer par les vérifications de la section 8, puis par un compte rendu court.
