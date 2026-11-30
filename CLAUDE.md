# Mindspace

Lis aussi `AGENTS.md` (règles Expo : utiliser `npx expo install`, vérifier la doc de la version du SDK).

## Vision
Réseau social mobile (iOS + Android). Slogan : **« viens dans ma tête »**. Chaque utilisateur a un **cerveau** : une pièce 3D qu'il remplit d'images pour montrer ses goûts et sa personnalité. **Le cerveau remplace la page de profil.** On ne fait pas défiler une grille d'images, on visite l'esprit de quelqu'un. (Pinterest pour la curation, Instagram pour le feed et les abonnements, Apple pour le minimalisme.)

Vocabulaire : **cerveau** (jamais « salle » ni « zones »).

Trois écrans côte à côte, navigation par swipe (style Snapchat) ou par un HUD discret en haut, ouverture sur l'écran du milieu :
- **Gauche — Monde** : globe qu'on fait tourner au doigt et qu'on zoome au pincement. Points = cerveaux des gens. Toucher un point zoome dessus et ouvre son cerveau. Chacun place son point où il veut dans une zone autour de chez lui : **jamais de position exacte, jamais de vraie géoloc stockée côté serveur**. Réglage prévu : être invisible sur la carte.
- **Centre — Feed** : feed vertical montrant **uniquement des cerveaux**, chacun en post carré. En haut de chaque post, obligatoire : **photo de profil, pseudo, localisation**. Glisser sur le côté dans le carré tourne la caméra ; toucher le post ouvre le cerveau en plein écran. Plus tard : aimer, commenter, partager, enregistrer, suivre ; switch « cerveaux / images / images découpées ».
- **Droite — Mon cerveau** : voir et modifier son cerveau. Plus tard : brouillons et publication de versions.

## Le cerveau
- Pièce 3D **toujours blanche pour tout le monde** (pas de choix de couleur) : ce sont les images qui personnalisent.
- Trois tailles fixes : petit / moyen / grand.
- Images placées à différentes positions et profondeurs (jeux de profondeur).
- Seule la **caméra** bouge : rotation horizontale + zoom au pincement. Pas de déplacement vertical, pas de marche.
- Vraie 3D (three.js). Le prototype est un test de faisabilité mobile ; on ne passe en 2.5D que si les perfs posent problème.

## L'éditeur
- Import depuis le téléphone. Plus tard : recherche Unsplash/Pexels intégrée ; Pinterest seulement en source optionnelle via connexion officielle (ses propres épingles), jamais de scraping, jamais en dépendre.
- Recadrage/découpe : formats portrait, carré, paysage + **format personnalisé** (on étire le cadre) ; formes droit, arrondi, rond, arche.
- Déplacer une image en la glissant ; curseurs profondeur et taille.
- **L'image d'origine n'est jamais modifiée** : le recadrage est stocké à part en paramètres (zoom, décalage, forme, format) et reste modifiable.
- Plus tard : texte, vidéos (Premium), annuler/rétablir.

## Plus tard (v2+)
- Objets sociaux placés dans la pièce (abonnés, abonnements, bio). La confidentialité reste séparée : un objet ne montre jamais ce qu'elle cache.
- Abonnements à la Instagram (pas d'amitié réciproque). Chacun choisit d'afficher ou non ses compteurs et listes ; masquer n'empêche pas de s'abonner. Partage : lien unique « viens dans mon cerveau » + QR code.
- Brouillons + cerveau principal ; publier est toujours volontaire ; une publication pointe vers une **version figée** du cerveau.
- Empreinte esthétique (recommandations) : transparente, RGPD, suppression possible. Pas prioritaire.
- Freemium ~4,99 €/mois. Gratuit : 1 cerveau principal, quelques brouillons, stockage limité, social essentiel. Premium : plus de brouillons et de stockage, vidéos, options créatives. L'app doit rester intéressante en gratuit.

## Direction artistique
Blanc dominant, minimalisme Apple : fond blanc cassé, typographie élégante, ombres légères, noir pour les actions, très peu de couleur, HUD discret, animations fluides. Pas de glassmorphism partout. Tokens dans `src/theme.ts` — toujours les réutiliser.

## Stack
- Expo (SDK 58) + React Native + TypeScript, doit tourner dans **Expo Go** (pas de module natif hors Expo Go sans en parler d'abord).
- 3D : `three` + `@react-three/fiber` (+ `expo-gl` sur mobile). Scène dans `src/three/`, découpe/UV partagées entre l'aperçu 2D et le mesh 3D dans `src/three/cut.ts`.
- Dans le feed, seuls les posts visibles ont une vue 3D active (limite des contextes GL).
- Globe : `d3-geo` + `react-native-svg` + `world-atlas`.
- Sauvegarde locale : AsyncStorage (`src/store.tsx`). Prévu : Supabase, RevenueCat.
- UI en français.

## Conventions
- Écrans dans `src/screens/`, composants dans `src/components/`, données factices dans `src/data/mock.ts`.
- Avant de dire qu'une tâche est finie : `npx tsc --noEmit` et `npx expo export -p web` doivent passer.
- Avancer par petites étapes, une fonctionnalité à la fois.
