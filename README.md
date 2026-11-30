# Mindspace — viens dans ma tête 🧠

App d'inspiration visuelle. Ton **cerveau** est une pièce en 2.5D où tu poses tes images à différentes profondeurs. Le feed montre les cerveaux des autres comme des posts, et un globe permet d'aller visiter ceux du monde entier.

```
   ⬅ LE MONDE          |       ACCUEIL         |   MON CERVEAU ➡
 globe qui tourne,     |  feed des cerveaux    |  ta pièce 2.5D : images,
 cerveaux des gens     |  des autres (posts)   |  profondeur, couleur
```

> Prototype : les gens sur le globe sont des données factices. Ton cerveau est sauvegardé sur ton téléphone.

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

- **Navigation 3 écrans** : swipe gauche/droite, ou les onglets en haut. L'app s'ouvre sur l'accueil.
- **Accueil** : les cerveaux des autres, chacun dans un post carré (pseudo + lieu). Glisse de côté dans le carré ou penche le téléphone pour bouger la caméra, touche pour le visiter en plein écran.
- **Mon cerveau** : ta pièce en 2.5D (les images proches bougent plus vite que celles du fond).
  - **+ Image** : choisis une photo, recadre-la et découpe-la (droit, arrondi, rond, arche ; portrait, carré, paysage), puis place-la.
  - Touche une image pour la sélectionner : glisse-la pour la déplacer, curseurs **Profondeur** et **Taille**, **Découper** pour la retoucher.
  - **Couleur** de la pièce et **Taille** de la pièce (petit, moyen, grand).
  - Glisse dans le vide pour faire glisser la caméra, penche le téléphone, pince pour avancer dans la pièce.
- **Le monde** : globe qui tourne, touche un point → le globe vole jusqu'à la personne et montre son cerveau.

> Note : dans un cerveau, glisser de côté bouge la caméra. Pour changer d'écran, utilise les onglets en haut ou swipe en dehors du carré.

## Structure

```
App.tsx                    pager 3 écrans + onglets
src/screens/               WorldScreen, FeedScreen, BrainScreen
src/components/            BrainView (vue 2.5D + gestes), BrainPost, BrainViewer, ImageEditor, Slider
src/scene.ts               caméra 2.5D : projection, pièce, couleurs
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
