# Stratégie Mindspace

Document de référence pour les décisions produit, business et organisation.
Lu en premier par tout nouveau chat. Modifié dans **un seul chat à la fois** (le chat stratégie).

## Organisation des chats et du travail

- **Chat stratégie** : décisions produit, rétention, modèle économique, paliers. Seul à éditer ce fichier.
- **Chats de code** : une fonctionnalité par chat (cf. `CLAUDE.md`). Ils ne modifient pas ce fichier.
- **Chat design** : mood board et direction artistique.
- **Branche unique** : `claude/funny-cerf-k5gwzk`. Pas de branche par chat.
- **Règle de chaque chat** : pull au début, push à la fin. Ce qui n'est pas poussé n'existe pas pour les autres chats.

## Phases

**Phase 0 — Organisation (faite en grande partie)**
- Document de stratégie `docs/STRATEGIE.md` (fait).
- Règles des chats et branche unique `claude/funny-cerf-k5gwzk` (fait).
- Trancher le routeur : Expo Router ou pager maison, et mettre `AGENTS.md` en accord (à faire avant la phase 1 si la navigation bouge).
- Valider les paliers de décision (à faire).
- Préciser budget et temps disponibles (à faire).
- Choisir le nom de domaine (à faire avant la phase 2).

**Phase 1 — Partage en story (sans backend)**
Carte 9:16 générée sur l'appareil, partage via la feuille de partage vers Instagram, mention du compte de l'app.

**Phase 2 — Publication d'un cerveau**
Backend Supabase, comptes, cerveau publié à une URL publique, position floue uniquement.

**Phase 3 — Page web du cerveau**
Export web de la scène, consultable sans installer, bouton « Fais le tien ».

**Phase 4 — Invitation et onboarding**
Le lien retient l'inviteur, onboarding en trois écrans, apparition sur le globe de l'inviteur.

**Phase 5 — Vidéo de rotation**
Boucle de 5 s rendue côté serveur, pour les stories.

## Vision (rappel)

« Viens dans ma tête » : un cerveau = un monde à 360° en 2.5D, Frutiger Aero, clean comme Apple.

## Partage en story (étape 1)

- Carte 9:16 générée sur l'appareil : vue du cerveau, pseudo, zone floue (jamais la position exacte), « viens dans ma tête », adresse écrite (`mindspace.app/pseudo`).
- Partage via la feuille de partage (expo-sharing), l'utilisateur choisit Instagram.
- Mention du compte Instagram de l'app en sticker ; lien dans la bio en filet de sécurité.
- **Pas de QR code** (décision explicite).
- Plus tard : vidéo de rotation 5 s (rendu serveur).

## Boucle d'invitation

Story → adresse ou compte de l'app → page web du cerveau (export web de la scène, sans install) → « Fais le tien » → store → onboarding 3 écrans (pseudo, première image, arrivée animée) → le nouvel utilisateur apparaît sur le globe de son inviteur.

Onboarding : pas d'email, pas de tutoriel, pas de connexion obligatoire au départ.

## Hypothèse de rétention

La raison de revenir vient des **autres** (proches qui bougent, notifications concrètes) et d'une **création qui se renouvelle**, pas du cerveau seul (qui se finit une fois).

Mesures à suivre dès les premiers testeurs :
- Visite du cerveau d'un autre pendant la première session.
- Retour dans la semaine pour voir quelqu'un de précis.
- Rétention J+7 et J+30.

## Modèle économique

- Freemium. Abonnement pour les vidéos (prévu).
- Pistes : packs de décors, domaine personnalisé pour la page publique.
- Pas de publicité (abîme l'ambiance).
- Commission stores à prendre en compte (15 % en petit programme, 30 % sinon).

## Paliers de décision (proposition, à valider)

- Palier 1 : des testeurs créent un cerveau et le partagent en story.
- Palier 2 : une part significative revient à J+7 (seuil à fixer).
- Palier 3 : l'invitation génère de nouveaux inscrits.

Si un palier échoue, on change le cœur du produit avant d'ajouter des fonctions.

## Points ouverts

- Routeur : `AGENTS.md` demande Expo Router (`src/app/`), le code utilise un pager maison et `src/screens/`. À trancher.
- Nom de domaine pour les pages de cerveaux : pas encore choisi.
- Budget et temps disponibles : à préciser.
