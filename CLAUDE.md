# Mindspace

Lis aussi `AGENTS.md` (règles Expo : utiliser `npx expo install`, vérifier la doc de la version du SDK).

## Vision
App mobile d'inspiration visuelle. Slogan : **« viens dans ma tête »**. On construit un endroit où on a envie d'inviter quelqu'un pour lui montrer comment on pense.

**Vibe : un MySpace en 3D, Frutiger Aero, mais aussi clean qu'Apple.**

Vocabulaire : le **cerveau** = le monde de quelqu'un. C'est un monde **à 360° autour de soi**, rendu en **2.5D** (pas de moteur 3D, choix assumé) : ciel bleu, soleil, nuages, collines vertes, bulles de savon. Les images flottent dedans à différentes distances.

Trois écrans côte à côte, navigation par swipe (style Snapchat), ouverture sur l'écran du milieu :
- **Gauche — Le monde** : globe qu'on fait tourner, points = cerveaux des gens. Toucher un point zoome et ouvre son cerveau. Les gens choisissent un point qu'ils aiment dans une zone autour d'eux : **jamais de position exacte**, ne jamais stocker la vraie géoloc côté serveur.
- **Centre — Accueil** : feed vertical (comme Insta) qui montre **uniquement les cerveaux des autres**, chacun comme un post carré avec juste le pseudo et la localisation en haut. Dans le carré on regarde autour de soi à 360° (comme une photo 360° Facebook), au doigt ou en penchant le téléphone. Plus tard : un switch tout en haut pour passer de « cerveaux » à « images » ou « images découpées ».
- **Droite — Mon cerveau** : son propre monde.
  - Caméra : tour complet à 360°, un peu vers le haut/bas, élan quand on lance, pincer pour avancer, inclinaison du téléphone = petit déplacement (parallaxe).
  - Arrivée animée (« spawn ») : on arrive en regardant le ciel puis on redescend vers l'horizon, message « Bienvenue dans ton cerveau ».
  - Cerveau vide = juste le paysage Frutiger Aero + une carte d'accueil pour ajouter sa première image.
  - Images : placées devant soi, à déplacer autour de soi, curseurs distance et taille, recadrage et découpe (droit/arrondi/rond/arche).
  - Ludique : les images flottent doucement, on peut éclater les bulles, retours haptiques, apparition avec rebond.
  - **Plus de choix de couleur ni de taille de pièce** (retirés à la demande).

UI : boutons et panneaux en **verre** façon Apple (flou, reflet, liseré blanc), et boutons **aqua** brillants façon Frutiger Aero pour les actions principales (`src/components/Glass.tsx`).

Monétisation prévue : freemium, abonnement pour les vidéos.

## Stack
- Expo (SDK 58) + React Native + TypeScript, doit tourner dans **Expo Go** (pas de module natif hors Expo Go sans en parler d'abord).
- Moteur 360° 2.5D maison dans `src/scene.ts` : caméra (yaw/pitch/dolly + inclinaison), projection, décor (soleil, nuages, collines périodiques sur 360°, bulles). Le décor est à l'infini (suit seulement la rotation), les images et bulles sont des cartes face caméra, triées de la plus lointaine à la plus proche.
- Décor dessiné dans `src/components/AeroSky.tsx` (react-native-svg, ids de dégradés uniques par instance), bulles dans `Bubble.tsx`, rendu + gestes dans `BrainView.tsx`.
- Découpe des images : `src/cut.ts` (rayons des coins), partagée entre l'éditeur et la scène.
- `expo-sensors` (inclinaison), `expo-blur` + `expo-linear-gradient` (verre), `expo-haptics` (vibrations). Seule la page visible est animée (`page` dans `PagerContext`).
- Globe : `d3-geo` + `react-native-svg` + `world-atlas`.
- Sauvegarde locale : AsyncStorage (`src/store.tsx`). Prévu : Supabase, RevenueCat.
- UI en français.

## Conventions
- Écrans dans `src/screens/`, composants dans `src/components/`, données factices dans `src/data/mock.ts`.
- Avant de dire qu'une tâche est finie : `npx tsc --noEmit` et `npx expo export -p web` doivent passer.
- Avancer par petites étapes, une fonctionnalité à la fois.
