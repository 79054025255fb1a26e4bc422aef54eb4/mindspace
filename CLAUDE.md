# Mindspace

Lis aussi `AGENTS.md` (règles Expo : utiliser `npx expo install`, vérifier la doc de la version du SDK).

## Vision
App mobile d'inspiration visuelle. Slogan : **« viens dans ma tête »**. On ne construit pas un Pinterest en 3D : on construit un endroit où on a envie d'inviter quelqu'un pour lui montrer comment on pense.

Vocabulaire : le **cerveau** = la pièce de quelqu'un (on ne dit plus « salle » ni « zones »). Rendu en **2.5D**, pas en vraie 3D (choix assumé).

Trois écrans côte à côte, navigation par swipe (style Snapchat), ouverture sur l'écran du milieu :
- **Gauche — Le monde** : globe qu'on fait tourner, points = cerveaux des gens. Toucher un point zoome et ouvre son cerveau. Les gens choisissent un point qu'ils aiment dans une zone autour d'eux : **jamais de position exacte**, ne jamais stocker la vraie géoloc côté serveur.
- **Centre — Accueil** : feed vertical (comme Insta) qui montre **uniquement les cerveaux des autres**, chacun présenté comme un post carré avec juste le pseudo et la localisation en haut. Dans le carré on fait glisser la caméra (doigt ou inclinaison du téléphone). Pas de bouton « Garder ». Plus tard : un switch tout en haut pour passer de « cerveaux » à « images » ou « images découpées ».
- **Droite — Mon cerveau** : l'éditeur de sa propre pièce.
  - On ne bouge que la **caméra** : glissement horizontal, zoom (on avance dans la pièce), petit décalage quand on penche le téléphone (comme l'ancien fond d'écran iPhone). Pas de rotation, pas de déplacement vertical au doigt.
  - On place des images à différentes profondeurs pour faire des jeux de profondeur (glisser l'image, curseurs profondeur et taille).
  - On recadre et on découpe les images (formats portrait/carré/paysage, formes droit/arrondi/rond/arche), esthétique simple.
  - On choisit la couleur de la pièce et sa taille (petit/moyen/grand).

Monétisation prévue : freemium, abonnement pour les vidéos.

## Direction artistique
Clean comme Apple : fond blanc cassé, ombres douces, noir pour les actions, très peu de couleur. Pas de glassmorphism partout. Les proportions et les animations font le travail. Tokens dans `src/theme.ts` — toujours les réutiliser.

## Stack
- Expo (SDK 58) + React Native + TypeScript, doit tourner dans **Expo Go** (pas de module natif hors Expo Go sans en parler d'abord).
- 2.5D sans moteur 3D : `src/scene.ts` fait la projection (caméra qui ne tourne jamais, juste pan/zoom/inclinaison), la pièce est dessinée en polygones `react-native-svg`, les images sont des vues RN positionnées par projection, triées de la plus lointaine à la plus proche.
- Découpe des images : `src/cut.ts` (rayons des coins), partagée entre l'éditeur et la scène.
- Inclinaison : `expo-sensors` (DeviceMotion). Dans le feed, seuls les posts visibles sont animés.
- Globe : `d3-geo` + `react-native-svg` + `world-atlas`.
- Sauvegarde locale : AsyncStorage (`src/store.tsx`). Prévu : Supabase, RevenueCat.
- UI en français.

## Conventions
- Écrans dans `src/screens/`, composants dans `src/components/`, données factices dans `src/data/mock.ts`.
- Avant de dire qu'une tâche est finie : `npx tsc --noEmit` et `npx expo export -p web` doivent passer.
- Avancer par petites étapes, une fonctionnalité à la fois.
