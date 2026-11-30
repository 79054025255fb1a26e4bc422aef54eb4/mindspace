# Mindspace

Lis aussi `AGENTS.md` (règles Expo : utiliser `npx expo install`, vérifier la doc de la version du SDK).

**Plan global et avancement : `ROADMAP.md`.** Chaque session travaille sur une tâche précise de ce plan et coche la case une fois finie.

## Vision
App mobile d'inspiration visuelle. Slogan : **« viens dans ma tête »**. On construit un endroit où on a envie d'inviter quelqu'un pour lui montrer comment on pense.

**Vibe : un MySpace moderne tel qu'on l'imaginait dans les années 2000 — rétro-futuriste — mais avec la finition d'Apple : futuriste, logique, pertinent, clean, facile à prendre en main.** Frutiger Aero / Y2K = une *inspiration d'ambiance*, **pas des visuels littéraux** (pas de ciel, bulles, herbe, aqua saturé).

Vocabulaire : le **cerveau** = une **salle blanche très lumineuse, presque le paradis**, dans laquelle on se tient au centre et qu'on regarde **à 360°**, rendue en **2.5D** (pas de moteur 3D, choix assumé). Les images sont **collées aux murs comme des affiches** : fixes dans l'espace, en vraie perspective.

Trois écrans côte à côte, navigation par swipe (style Snapchat), ouverture sur l'écran du milieu :
- **Gauche — Le monde** : globe qu'on fait tourner, points = cerveaux des gens. Toucher un point zoome et ouvre son cerveau. Les gens choisissent un point qu'ils aiment dans une zone autour d'eux : **jamais de position exacte**, ne jamais stocker la vraie géoloc côté serveur.
- **Centre — Accueil** : feed vertical (comme Insta) qui montre **uniquement les cerveaux des autres**, chacun comme un post carré avec juste le pseudo et la localisation en haut. Dans le carré on regarde autour de soi à 360° (comme une photo 360° Facebook), au doigt ou en penchant le téléphone. Plus tard : un switch tout en haut pour passer de « cerveaux » à « images » ou « images découpées ».
- **Droite — Mon cerveau** : sa propre salle blanche.
  - Caméra : tour complet à 360°, un peu vers le haut/bas, élan quand on lance, pincer pour avancer (sans traverser les murs), inclinaison du téléphone = petit déplacement (parallaxe).
  - Salle : blanc presque pur, à peine nuancé selon les faces, halo de lumière sur toute la vue, panneau lumineux au plafond, fin liseré nacré en bas des murs.
  - Arrivée animée (« spawn ») : on arrive en regardant le plafond puis on se pose, message « Connexion établie · Bienvenue dans ton cerveau ».
  - Cerveau vide = la salle + une carte d'accueil pour ajouter sa première image.
  - Images : collées sur le mur en face de soi, on les fait glisser le long des murs (elles passent les coins) et monter/descendre, curseur taille, recadrage et découpe (droit/arrondi/rond/arche). Toujours gardées entièrement sur leur mur.
  - Taille de la salle : petite / moyenne / grande. **Pas de choix de couleur** (retiré à la demande).
  - Ludique : apparition avec rebond, retours haptiques, boutons qui rebondissent, élan quand on tourne.

UI (`src/components/Glass.tsx`) : panneaux et boutons en **verre** façon Apple (flou, reflet, liseré blanc), actions principales en **pilule noire brillante** (bouton d'appareil des années 2000, fini Apple). Petites étiquettes techniques en **monospace majuscules** (`label` dans `src/theme.ts`). Une seule couleur d'accent (`accent`, bleu électrique doux), utilisée avec parcimonie.

Règles produit décidées (détails dans `ROADMAP.md` §11) :
- **Un seul cerveau publié** par personne + des **brouillons** en nombre limité ; publier un brouillon remplace le cerveau en ligne. Sans cerveau publié, le profil montre la salle blanche vide.
- **Commentaires** (jamais « livre d'or ») : public par défaut, réglable en abonnés uniquement ou désactivés.
- iPhone et Android au lancement. Âge : minimum légal seulement.

Monétisation prévue : freemium, abonnement pour les vidéos.

## Stack
- Expo (SDK 58) + React Native + TypeScript, doit tourner dans **Expo Go** (pas de module natif hors Expo Go sans en parler d'abord).
- Moteur 360° 2.5D maison dans `src/scene.ts` : caméra (yaw/pitch/dolly + inclinaison), projection, faces de la salle découpées contre le plan de la caméra (correct à tous les angles). Images sur les murs : un `Item` a `wall` + `u` (position le long du mur) + `v` (hauteur) ; on projette ses 4 coins et on déforme la vue de l'image avec une matrice de perspective (`quadMatrix`, homographie). Sur le web la matrice passe en `matrix3d`, sur iOS/Android en `matrix`.
- **Deux rendus, même géométrie** (`src/renderer.tsx`) : **Skia** par défaut sur iOS/Android (`src/components/skia/SkiaScene.tsx` : salle + images dans un seul canvas GPU, chemins et matrices recalculés sur le thread UI) ; **vues** par défaut sur le web (`RoomBackdrop.tsx` en SVG animé + images en vues déformées) pour ne pas télécharger CanvasKit (~7 Mo) quand on ouvre un lien. `?rendu=skia` force Skia sur le web (chargé à la demande, `SkiaSceneHost.tsx`). Gestes, caméra et choix du rendu dans `BrainView.tsx`.
- **Panneau caché** : appui long sur « Mon cerveau » → images/s (thread UI et JS) ; toucher le badge bascule Skia ↔ vues, pour mesurer sur un vrai téléphone.
- Skia : ne pas utiliser `usePathValue` (il se redéclenche lui-même et redessine à chaque frame) ; un `useDerivedValue` qui renvoie `builder.detach()` à la place. Les images passent par `useSkiaImage` (erreurs absorbées, petit cache LRU).
- Découpe des images : `src/cut.ts` (rayons des coins), partagée entre l'éditeur et la scène.
- **Fluidité : rien ne passe par React pendant qu'on regarde autour.** La caméra est dans des *shared values* Reanimated (`src/camera.ts`), les gestes sont des hooks Gesture Handler 3 qui tournent sur le thread UI, les posters (`useAnimatedStyle`) et les faces de la salle (`useAnimatedProps` sur des `Path` SVG) se recalculent sur le thread UI. React ne se re-rend que quand le cerveau change. Les fonctions de `scene.ts` marquées `'worklet'` tournent à chaque frame : peu d'allocations, et un helper doit être défini **avant** les fonctions qui l'utilisent (sinon erreur au chargement). Pas de lissage pendant que le doigt bouge (suivi 1:1) ; tout ce qui est lissé l'est en fonction du temps (`dt`), jamais « par frame ».
- Le pager (`App.tsx`) est un geste natif connu de Gesture Handler (`pagerGesture` dans `PagerContext`) : les gestes d'un cerveau le `block`ent. Une `Modal` a besoin de son propre `GestureHandlerRootView`.
- Inclinaison (`src/tilt.tsx`) : capteur de gravité Reanimated lu et filtré sur le thread UI (filtre One-Euro + recentrage lent + bords doux), monté seulement quand le cerveau est visible, coupé si « Réduire les animations » est activé ; sur le web, événement `deviceorientation`.
- `expo-blur` + `expo-linear-gradient` (verre), `expo-haptics` (vibrations). Seule la page visible est animée (`page` dans `PagerContext`).
- Globe : `d3-geo` + `react-native-svg` + `world-atlas`.
- Sauvegarde locale : AsyncStorage (`src/store.tsx`). Prévu : Supabase, RevenueCat.
- UI en français.

## Conventions
- Écrans dans `src/screens/`, composants dans `src/components/`, données factices dans `src/data/mock.ts`.
- Avant de dire qu'une tâche est finie : `npx tsc --noEmit` et `npx expo export -p web` doivent passer.
- Avancer par petites étapes, une fonctionnalité à la fois.
