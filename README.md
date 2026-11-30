# Mindspace — viens dans ma tête 🧠

App d'inspiration visuelle : un feed façon Insta avec la tête des autres, ta tête découpée en zones remplies d'images, et un globe pour visiter la tête des autres.

```
   ⬅ LE MONDE          |       ACCUEIL         |     MA TÊTE ➡
 globe qui tourne,     |  feed des têtes des   |  cadre stylisé en zones,
 têtes des gens        |  autres               |  images recadrables
```

> Prototype : les gens sur le globe sont des données factices. Ta tête est sauvegardée sur ton téléphone.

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
- **Accueil** : feed vertical des têtes des autres. Touche une zone pour entrer dans sa salle.
- **Ma tête** : cadre découpé en zones. Touche une zone pour entrer dans sa « salle blanche ».
  - Ajout d'images depuis la galerie (avec recadrage natif).
  - Touche une image → **recadrer** : glisser pour déplacer, pincer ou +/− pour zoomer, format portrait / carré / paysage.
  - Renommer, créer, supprimer des zones.
  - Bouton « Viens dans ma tête » (lien de partage factice pour l'instant).
- **Le monde** : globe qui tourne tout seul, à faire tourner au doigt, pincer ou +/− pour zoomer. Touche un point → le globe vole jusqu'à la personne et ouvre sa tête.

## Structure

```
App.tsx                    pager 3 écrans + onglets
src/screens/               WorldScreen, FeedScreen, BrainScreen
src/components/            BrainFrame (cadre), ZoneRoom (salle), TileEditor (recadrage), ...
src/store.tsx              état de « ma tête » + sauvegarde locale
src/data/mock.ts           fausses personnes et leurs têtes
src/theme.ts               couleurs, typo, ombres
```

## Prochaines étapes

1. Comptes + sauvegarde en ligne (Supabase)
2. Vrai feed des têtes publiques
3. Switch en haut du feed : « têtes » / « images » / « images recadrées »
4. Lien de partage public d'une tête
5. Choix de son point sur la carte (jamais la position exacte)
6. Signalement / blocage (obligatoire pour l'App Store)
7. Abonnement vidéos (RevenueCat)
