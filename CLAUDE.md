# Mindspace

Lis aussi `AGENTS.md` (règles Expo : utiliser `npx expo install`, vérifier la doc de la version du SDK).

**Plan global et avancement : `ROADMAP.md`.** Chaque session travaille sur une tâche précise de ce plan et coche la case une fois finie.

## Vision
App mobile d'inspiration visuelle. Slogan : **« viens dans ma tête »**. On construit un endroit où on a envie d'inviter quelqu'un pour lui montrer comment on pense.

**Vibe : un MySpace moderne tel qu'on l'imaginait dans les années 2000 — rétro-futuriste — mais avec la finition d'Apple : futuriste, logique, pertinent, clean, facile à prendre en main.** Frutiger Aero / Y2K = une *inspiration d'ambiance*, **pas des visuels littéraux** (pas de ciel, bulles, herbe, aqua saturé).

Vocabulaire : le **cerveau** = une **salle blanche très lumineuse, presque le paradis**, dans laquelle on se tient au centre et qu'on regarde **à 360°**, rendue en **2.5D** (pas de moteur 3D, choix assumé). Les images sont **collées aux murs comme des affiches** : fixes dans l'espace, en vraie perspective.

Trois écrans côte à côte, navigation par swipe (style Snapchat), ouverture sur l'écran du milieu :
- **Gauche — Le monde** : carte plein écran façon Snap Map (globe qu'on fait tourner et qu'on zoome jusqu'aux rues), bulles = cerveaux des gens. Toucher un point zoome et ouvre son cerveau. Les gens posent un **pin sur un lieu qui leur ressemble** (café, parc, monument) dans une zone autour d'eux : **ne jamais stocker leur vraie géoloc**. Concrètement (`src/place.ts`, `PlacePicker`) : on touche « Mon cerveau » → la position est lue une fois en précision basse, jamais enregistrée → on pose soi-même son pin dans un rayon de **5 km** (≈ Paris) sur une vraie carte avec les lieux (react-native-maps ; « radar » sur le web) ; le pin n'est jamais posé sur sa position à sa place, et un avertissement s'affiche à moins de 300 m (« ne le mets pas chez toi ») → seul le pin est gardé, **exactement où on l'a posé** (décidé : plus d'arrondi à 1 km), avec le nom de la ville ; il reste tant qu'on ne le change pas (en vacances en Corée, le cerveau reste « Corée » au retour) ; une bulle « toi » apparaît sur le globe.
- **Centre — Accueil** : feed vertical (comme Insta) qui montre **uniquement les cerveaux des autres**, chacun comme un post façon Insta : pseudo + localisation en haut, la salle en pleine largeur (4:5), puis j'aime / commenter / partager / enregistrer, la description et un aperçu des commentaires. Dans la salle on regarde autour de soi à 360° (comme une photo 360° Facebook), au doigt ou en penchant le téléphone. Plus tard : un switch tout en haut pour passer de « cerveaux » à « images » ou « images découpées ».
- **Droite — Mon cerveau** : sa propre salle blanche.
  - Caméra : tour complet à 360°, un peu vers le haut/bas, élan quand on lance, pincer pour avancer (sans traverser les murs), inclinaison du téléphone = petit déplacement (parallaxe).
  - Salle : blanc presque pur, à peine nuancé selon les faces, halo de lumière sur toute la vue, panneau lumineux au plafond, fin liseré nacré en bas des murs.
  - Arrivée animée (« spawn ») : on arrive en regardant le plafond puis on se pose (plus de message d'accueil : retiré à la demande).
  - Cerveau vide = la salle + une carte d'accueil pour ajouter sa première image.
  - Ajout d'images : au premier lancement on demande l'accès aux photos (comme Snap) ; « + Image » ouvre un tiroir avec ses photos (récentes d'abord). Le moteur de recherche d'images intégré est **en pause** (sources libres pas assez belles, Pinterest n'ouvre pas sa recherche).
  - Images : **partout dans la boîte** (4 murs, sol, plafond) : une nouvelle image se colle là où on regarde ; on la fait glisser d'une face à l'autre (elle passe les coins et les arêtes) ; on peut regarder jusqu'à ~70° vers le haut / le bas. Puis curseur taille, retouche : **recadrage libre** (4 encoches sur les côtés, poignée de rotation au-dessus du cadre façon Canva, jamais au-delà de la photo) et **gomme** (effacer / restaurer, utilisable en partant de l'extérieur de l'image, zoom à deux doigts pour les détails). Plus de formats ni de formes imposés : si on veut de l'arrondi, on le gomme soi-même. Toujours gardées entièrement sur leur mur.
  - **Pas de poignées de taille / recadrage sur l'image posée** (essayées façon Canva, retirées à la demande : trop compliqué). Taille au curseur ou en pinçant l'image, recadrage dans « Retoucher ». Seule la poignée ⟳ reste, décollée au-dessus de l'image (facile à toucher, pas par erreur).
  - Rotation de l'affiche sur sa face (`angle` de l'`Item`) : **poignée ⟳ au-dessus de l'image sélectionnée** (façon Canva), à deux doigts posés sur l'image sélectionnée (tourner + pincer pour la taille, aimanté à 0/90°), ou curseur « Rotation ». À deux doigts ailleurs, on avance dans la salle.
  - Couches : « Devant » / « Derrière » font passer l'image au-dessus / au-dessous de la prochaine image qu'elle chevauche vraiment (l'ordre de `items` = l'ordre d'affichage, `src/layers.ts`).
  - Taille de la salle : petite / moyenne / grande (réduites : la grande = l'ancienne moyenne, `layout` 2 ; les anciens cerveaux sont mis à l'échelle au chargement). **Pas de choix de couleur** (retiré à la demande).
  - **Annuler / Rétablir** (↶ ↷ sous « Partager ») : chaque action de construction est un pas (`src/history.ts`, appelé par `edit()` dans `src/store.tsx`) ; les réglages d'affilée sur une même image (< 0,8 s) n'en font qu'un ; les copies légères, images figées et le lieu ne sont pas des pas.
  - Ludique : apparition avec rebond, retours haptiques, boutons qui rebondissent, élan quand on tourne.

Bouton **paramètres** rond en haut à gauche (halo gris, pastille graphite, roue blanche) : apparence **Auto / Clair / Sombre**. En **mode sombre** toute l'interface s'inverse (palettes dans `src/theme.ts`, `useTheme()` / `useStyles()` dans `src/ThemeContext.tsx`) mais **l'intérieur des cerveaux reste une salle blanche** (couleurs d'intérieur : plus tard, sans doute avec l'abonnement).

UI (`src/components/Glass.tsx`) : panneaux et boutons en **verre** façon Apple (flou, reflet, liseré blanc), actions principales en **pilule noire brillante** (bouton d'appareil des années 2000, fini Apple). Petites étiquettes techniques en **monospace majuscules** (`label` dans `src/theme.ts`). Une seule couleur d'accent (`accent`, bleu électrique doux), utilisée avec parcimonie.

Règles produit décidées (détails dans `ROADMAP.md` §11) :
- **Un seul cerveau publié** par personne + des **brouillons** en nombre limité ; publier un brouillon remplace le cerveau en ligne. Sans cerveau publié, le profil montre la salle blanche vide.
- **Commentaires** (jamais « livre d'or ») : public par défaut, réglable en abonnés uniquement ou désactivés.
- iPhone et Android au lancement. Âge : minimum légal seulement.

Monétisation prévue : freemium, abonnement pour les vidéos.

## Stack
- Expo (SDK 58) + React Native + TypeScript, doit tourner dans **Expo Go** (pas de module natif hors Expo Go sans en parler d'abord).
- **Expo Router** (`src/app/`) : `_layout.tsx` = fournisseurs (gestes, thème, cerveau, social) + Stack sans en-tête ; `index.tsx` = les 3 pages côte à côte ; `[handle].tsx` = lien `/@pseudo` vers un cerveau. Les pages restent dans un pager horizontal (pas des onglets du routeur) pour garder le swipe.
- Moteur 360° 2.5D maison dans `src/scene.ts` : caméra (yaw/pitch/dolly + inclinaison), projection, faces de la salle découpées contre le plan de la caméra (correct à tous les angles). Images sur les 6 faces : un `Item` a `wall` (`north/east/south/west/floor/ceiling`) + `u`, `v` dans le repère de la face (`wallBasis` : origine, droite, haut, normale ; toujours droite × haut = normale, donc jamais vu en miroir) ; on projette ses 4 coins et on déforme la vue de l'image avec une matrice de perspective (`quadMatrix`, homographie). Sur le web la matrice passe en `matrix3d`, sur iOS/Android en `matrix`.
- Salle dessinée dans `src/components/RoomBackdrop.tsx` (react-native-svg animé par Reanimated), rendu + gestes dans `BrainView.tsx`.
- Retouche des images : un `Item` garde `crop` (zone visible de la photo, en fractions, + `rot`, géométrie dans `src/crop.ts`) et `erase` (traits de gomme en pixels de la photo). Rendu partagé entre l'éditeur et la scène dans `src/components/Poster.tsx` (image simple en cache, ou SVG avec masque dès qu'il y a de la gomme).
- **Fluidité : rien ne passe par React pendant qu'on regarde autour.** La caméra est dans des *shared values* Reanimated (`src/camera.ts`), les gestes de `BrainView` sont des hooks Gesture Handler 3 qui tournent sur le thread UI, les images (`useAnimatedStyle`) et les faces de la salle (`useAnimatedProps` sur des `Path` SVG) se recalculent sur le thread UI. React ne se re-rend que quand le cerveau change. Pas de lissage pendant que le doigt bouge (suivi 1:1) ; ce qui est lissé l'est en fonction du temps (`dt`), jamais « par frame ». Élan = `withDecay`, limites = effet élastique (`rubberBand`) puis ressort.
- Pièges des worklets (fonctions marquées `'worklet'` dans `scene.ts`, `types.ts`, etc.) : un helper doit être défini **avant** les fonctions qui l'utilisent ; une fonction interne ne doit pas modifier les variables de la fonction qui l'entoure (elle n'en a qu'une copie) ; un `useDerivedValue` / `useAnimatedStyle` ne « voit » que les shared values qu'il référence lui-même, pas celles cachées dans une fonction qu'il appelle.
- **Changer de page depuis un cerveau** : un glissement qui part à moins de 32 px d'un bord de l'écran, horizontal et rapide, change de page ; lent, il tourne la salle. Le geste de la salle est en activation manuelle (`manualActivation` + `GestureStateManager` dans `onTouchesMove` de `BrainView`) : il échoue pour laisser la main aux pages ou au feed.
- Inclinaison (`src/tilt.tsx`) : capteur de gravité Reanimated lu et filtré sur le thread UI (filtre One-Euro + recentrage lent + bords doux), monté seulement quand le cerveau est visible, coupé si « Réduire les animations » est activé ; sur le web, événement `deviceorientation`.
- `expo-blur` + `expo-linear-gradient` (verre), `expo-haptics` (vibrations). Seule la page visible est animée (`page` dans `PagerContext`). Une `Modal` qui contient un cerveau a besoin de son propre `GestureHandlerRootView`.
- Globe : sur téléphone, un **shader Skia** (`src/globeShader.ts`, `src/components/GlobeCanvas.tsx`) : la carte du monde est une image à plat livrée avec l'app (`assets/globe-texture.png`, 4096×2048 : terre en rouge, frontières en vert ; refaite par `node scripts/make-globe-texture.js`, jamais calculée sur le téléphone : ça bloquait le démarrage plusieurs secondes) et le GPU calcule chaque pixel du disque (projection orthographique inverse) ; tourner / zoomer ne change que quelques nombres. Sur le web : tracés SVG calculés en worklets (`src/globe.ts`, côtes hors écran ignorées). Bulles placées sur le thread UI ; pas de flou ni d'ombre sur ce qui bouge au-dessus du globe. Le globe a les côtes au 1:50 m et les frontières (canal vert de la texture), et des noms (pays, puis grandes villes, puis villes, `src/data/geoLabels.ts`) dessinés dans une image Skia recalculée sur le thread UI. **Sur téléphone, en zoomant au-delà d'un pays, le globe passe la main à une vraie carte** (`src/components/CityMap.tsx`, react-native-maps : rues, lieux, bulles des gens) ; en dézoomant (ou bouton −), on revient au globe au même endroit. Sur le web, pas de carte des rues : le globe zoome seul.
- Images au mur : copie légère `wallUri` (≤ 1024 px, l'original 2048 px reste pour l'éditeur) ; une image gommée est « figée » en PNG transparent (`baked`, `src/components/Baker.tsx`, react-native-view-shot).
- Sauvegarde locale : AsyncStorage (`src/store.tsx`). Prévu : RevenueCat.
- **Supabase** (en cours, phase 1) : client dans `src/lib/supabase.ts` (`null` sans `.env.local` → l'app reste 100 % locale). Schéma et règles dans `supabase/migrations/` (une nouvelle migration par changement, jamais modifier une migration déjà appliquée) ; chaque règle a son test dans `supabase/tests/rules_test.sql` (`scripts/test-db.sh`, Postgres local). Seules l'URL et la clé publique (`EXPO_PUBLIC_…`) vont dans l'app ; jamais de clé secrète.
- UI en français.

## Textes de l'interface (règle, inspirée du guide d'écriture d'Apple)
Chaque mot doit servir. Avant d'écrire un texte, demande-toi si on peut l'enlever ; sinon, raccourcis-le.
- **Court** : une idée par phrase, une ou deux phrases maximum par écran. Le plus important d'abord. Pas de parenthèses ni d'explications en plus.
- **Simple** : mots de tous les jours, pas de jargon technique (« géolocalisation », « arrondi », « données cachées »…). Lire à voix haute : si ça accroche, réécrire.
- **Boutons = un verbe** qui dit ce qui va se passer : « Choisir ce lieu », « Ajouter une image », « Réessayer ». Pas de formule mignonne (« C'est parti ! »).
- **Tutoiement**, jamais « nous » (« Impossible de charger », pas « Nous n'arrivons pas à… »). Possessifs seulement si utiles (« Photos » plutôt que « Tes photos » quand le contexte suffit).
- **Écran vide** : dire quoi faire + un bouton pour le faire (« Ton cerveau est vide » → « Ajouter une image »).
- **Erreur** : près du problème, sans reproche, avec la solution (« Autorise la localisation… » + « Ouvrir Réglages »). Jamais « Oups ».
- **Indications de geste** : « Touche », « Glisse », « Pince » (jamais « clique »). Format « Action pour résultat. » : « Glisse pour déplacer. »
- **Réglages** : nom simple, et si besoin une phrase sur ce que fait l'option.
- Casse de phrase partout (« Ajouter une image », pas « Ajouter Une Image »). Points de suspension « … » seulement pour un chargement ou un champ.
- Vocabulaire fixe : **cerveau** (la salle), **image** (au mur), **photo** (dans le téléphone), **pin** / **lieu** (sur la carte), **commentaire** (jamais « livre d'or »).

## Conventions
- Écrans dans `src/screens/`, composants dans `src/components/`, données factices dans `src/data/mock.ts`.
- Toute fenêtre qui monte du bas (paramètres, lieu, photos, commentaires, fiche sur la carte) se ferme en la tirant vers le bas : `DragSheet` + `SheetTop` (poignée + titre) dans `src/components/Sheet.tsx`.
- Avant de dire qu'une tâche est finie : `npx tsc --noEmit`, `npm test` et `npx expo export -p web` doivent passer. Toute nouvelle règle du moteur (`scene.ts`, `crop.ts`, `layers.ts`, `place.ts`) a son test dans `src/__tests__/`.
- Avancer par petites étapes, une fonctionnalité à la fois.
