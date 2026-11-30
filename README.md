# Mindspace — viens dans ma tête 🧠

App d'inspiration visuelle, **un MySpace en 3D Frutiger Aero, clean comme Apple**. Ton **cerveau** est un monde à 360° autour de toi (ciel, nuages, collines, bulles) où tes images flottent à différentes distances. Le feed montre les cerveaux des autres comme des posts, et un globe permet d'aller visiter ceux du monde entier.

```
   ⬅ LE MONDE          |       ACCUEIL         |   MON CERVEAU ➡
 globe qui tourne,     |  feed des cerveaux    |  ton monde à 360° :
 cerveaux des gens     |  des autres (posts)   |  images, bulles, ciel
```

> Prototype : les gens sur le globe et dans le feed sont des données factices. Ton cerveau est sauvegardé sur ton téléphone.

## Lancer l'app sur ton téléphone

1. Installe **Expo Go** sur ton téléphone (App Store / Play Store).
2. Sur ton ordi (avec [Node.js](https://nodejs.org) installé) :

```bash
git clone https://github.com/79054025255fb1a26e4bc422aef54eb4/mindspace.git
```

```bash
cd mindspace
```

```bash
npm install
```

```bash
npx expo start
```

3. Scanne le QR code affiché avec l'appareil photo (iPhone) ou Expo Go (Android).

Pour l'ouvrir dans le navigateur à la place : `npx expo start --web`.

## Ce qui marche déjà

- **Navigation 3 écrans** : swipe gauche/droite, ou les onglets en verre en haut. L'app s'ouvre sur l'accueil.
- **Accueil** : les cerveaux des autres, chacun dans un post carré (pseudo + lieu). Glisse de côté dans le carré ou penche le téléphone pour regarder autour à 360°, touche pour le visiter en plein écran.
- **Mon cerveau** : ton monde Frutiger Aero à 360°.
  - Arrivée animée, et une carte d'accueil quand ton cerveau est vide.
  - Glisse pour tourner (avec de l'élan), un peu vers le haut ou le bas, pince pour avancer, penche le téléphone pour la parallaxe.
  - **+ Image** : choisis une photo, recadre-la et découpe-la (droit, arrondi, rond, arche), elle apparaît devant toi.
  - Touche une image : glisse-la pour la faire tourner autour de toi, curseurs **Distance** et **Taille**, **Découper**, **Retirer**.
  - Les images flottent, les bulles montent, et tu peux les éclater en les touchant.
- **Le monde** : globe qui tourne, touche un point → le globe vole jusqu'à la personne et montre son cerveau.

> Note : dans un cerveau, glisser de côté fait tourner la vue. Pour changer d'écran, utilise les onglets en haut ou swipe en dehors du carré.

## Structure

```
App.tsx                    pager 3 écrans + onglets
src/screens/               WorldScreen, FeedScreen, BrainScreen
src/components/            BrainView (vue 360° + gestes), AeroSky (décor), Bubble, Glass (UI verre/aqua), BrainPost, BrainViewer, ImageEditor, Slider
src/scene.ts               moteur 360° 2.5D : caméra, projection, décor
src/cut.ts                 formes de découpe des images
src/store.tsx              état de « mon cerveau » + sauvegarde locale
src/data/mock.ts           fausses personnes et leurs cerveaux
src/theme.ts               couleurs, typo, ombres
```

## Prochaines étapes

1. Comptes + sauvegarde en ligne (Supabase)
2. Vrai feed des cerveaux publics
3. Switch en haut du feed : « cerveaux » / « images » / « images découpées »
4. Lien de partage public d'un cerveau
5. Choix de son point sur la carte (jamais la position exacte)
6. Signalement / blocage (obligatoire pour l'App Store)
7. Abonnement vidéos (RevenueCat)
