# Mindspace

Lis aussi `AGENTS.md` (règles Expo : utiliser `npx expo install`, vérifier la doc de la version du SDK).

## Vision
App mobile d'inspiration visuelle. Slogan : **« viens dans ma tête »**. On ne construit pas un Pinterest en 3D : on construit un endroit où on a envie d'inviter quelqu'un pour lui montrer comment on pense.

Trois écrans côte à côte, navigation par swipe (style Snapchat), ouverture sur l'écran du milieu :
- **Gauche — Le monde** : globe qu'on fait tourner, points = têtes des gens. Toucher un point zoome et ouvre sa tête. Les gens choisissent un point qu'ils aiment dans une zone autour d'eux : **jamais de position exacte**, ne jamais stocker la vraie géoloc côté serveur.
- **Centre — Accueil** : feed vertical (comme Insta) qui montre **uniquement la tête des autres** pour l'instant. Pas de bouton « Garder ». Plus tard : un switch tout en haut pour passer de « têtes » à « images » ou « images recadrées ».
- **Droite — Ma tête** : cadre stylisé découpé en zones (passions, projets…). Chaque zone est une « salle blanche » où on pose des images qu'on recadre librement (format, zoom, position).

Monétisation prévue : freemium, abonnement pour les vidéos.

## Direction artistique
Clean comme Apple : fond blanc cassé, ombres douces, noir pour les actions, très peu de couleur. Pas de glassmorphism partout. Les proportions et les animations font le travail. Tokens dans `src/theme.ts` — toujours les réutiliser.

## Stack
- Expo (SDK 58) + React Native + TypeScript, doit tourner dans **Expo Go** (pas de module natif hors Expo Go sans en parler d'abord).
- Globe : `d3-geo` + `react-native-svg` + `world-atlas`.
- Sauvegarde locale : AsyncStorage (`src/store.tsx`). Prévu : Supabase, RevenueCat.
- UI en français.

## Conventions
- Écrans dans `src/screens/`, composants dans `src/components/`, données factices dans `src/data/mock.ts`.
- Avant de dire qu'une tâche est finie : `npx tsc --noEmit` et `npx expo export -p web` doivent passer.
- Avancer par petites étapes, une fonctionnalité à la fois.
