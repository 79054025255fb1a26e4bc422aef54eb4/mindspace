# Mindspace — plan global

> Source de vérité de l'avancement. La vision et les règles sont dans `CLAUDE.md`.
> On coche au fur et à mesure. Chaque session de travail commence par : « lis ROADMAP.md, on attaque la tâche X ».

---

## 0. Le cap

**Une phrase :** un endroit où tu as envie d'inviter quelqu'un pour lui montrer comment tu penses — « viens dans ma tête ».

**Principes qui tranchent les débats**

1. **Plancher bas, plafond haut.** Un débutant publie un beau cerveau en 3 minutes sans réfléchir. Un passionné peut passer 3 heures à le peaufiner. Les deux sont fiers de le poster.
2. **Clean et logique avant tout.** Rétro-futuriste dans l'ambiance, Apple dans l'exécution. Chaque écran a une action évidente.
3. **Ludique, pas compliqué.** Le plaisir vient du geste (coller, glisser, tourner), pas des menus.
4. **Vie privée par défaut.** Jamais de vraie position, jamais de métadonnées cachées dans les photos, on choisit ce qui est public.
5. **Rapide ou rien.** Si ça saccade, ça ne part pas en prod.

**Comment on mesure que ça marche**

| Indicateur | Cible au lancement |
|---|---|
| Nouveaux utilisateurs qui publient un cerveau dès la 1re session | ≥ 60 % |
| Temps pour publier son premier cerveau | < 3 min |
| Fluidité quand on tourne dans un cerveau (iPhone 12 et +) | 60 images/s |
| Démarrage de l'app | < 2 s |
| Utilisateurs revenus à J+7 | ≥ 25 % |

---

## 1. Méthode de travail

- **Une tâche = une branche = une PR.** Petite, testée sur iPhone, puis fusionnée dans `main`.
- **Définition de « fini »** : marche sur iPhone + `npx tsc --noEmit` OK + testé à la main + case cochée ici.
- **Chaque fin de phase** : on fait tester à 5 vraies personnes, on note ce qui bloque, on ajuste la phase suivante.
- **Revue hebdo (30 min)** : on coche, on re-priorise, on ne commence pas plus de 2 chantiers à la fois.
- **Claude** : une session = une tâche précise de cette liste. On ne demande jamais « fais toute la phase ».

---

## 2. Architecture cible

### App (Expo / React Native)

```
src/
  app/                 écrans (Expo Router) : (tabs)/monde, (tabs)/accueil, (tabs)/cerveau,
                       @[pseudo] (visiter un cerveau), auth/, onboarding/, settings/, editor/
  features/
    brain/             moteur 360° (scene.ts), rendu, éditeur, outils
    feed/              feed, classement
    world/             globe, choix du point
    profile/           profil, commentaires, top cerveaux, brouillons
    search/            recherche
    moderation/        signaler, bloquer
  lib/                 supabase, upload d'images, analytics, erreurs
  ui/                  Glass, boutons, sliders, tokens (theme)
```

- **Expo Router** (recommandé par Expo) : donne les liens profonds `mindspace.app/@pseudo` → ouvre directement un cerveau, dans l'app ou sur le web.
- **Version web** gardée : quelqu'un qui reçoit un lien sans avoir l'app peut quand même visiter le cerveau. C'est le moteur de croissance n° 1.

### Backend (Supabase)

| Table | Contenu |
|---|---|
| `profiles` | pseudo (unique), nom, avatar, ville affichée, pin choisi sur la carte (posé par l'utilisateur, jamais sa position), statut, privé/public |
| `brains` | propriétaire, titre, taille de salle, statut (**brouillon** / **publié**), date de publication, miniature, réglage des commentaires. **Un seul cerveau publié par personne** (contrainte en base), un nombre limité de brouillons |
| `brain_items` | cerveau, image, mur, position, hauteur, taille, format, découpe, recadrage, ordre, type (image / texte / sticker) |
| `assets` | fichiers uploadés : chemin, dimensions, miniature, blurhash, statut de modération |
| `follows`, `visits`, `comments` | social : abonnements, compteur de visites, commentaires |
| `reports`, `blocks` | modération : signalements, blocages |

- **Stockage images** : l'app redimensionne (max 2048 px) et ré-encode avant l'upload (ça supprime les données EXIF, dont le GPS). Ensuite, une fonction serveur crée la miniature et le blurhash, et lance la modération automatique.
- **Environnements** : `dev` (tests), `prod` (vrais utilisateurs). Jamais de test sur la prod.

---

## 3. Sécurité, vie privée, légal

À traiter **dès** la phase où la fonctionnalité arrive, pas à la fin.

**Comptes**
- [ ] Connexion : Apple (obligatoire sur iOS si on propose Google) + e-mail (lien magique)
- [ ] Suppression du compte **dans l'app** (exigé par Apple) + export de ses données (RGPD)
- [ ] Âge : ouvert à tous les âges **dans la limite de la loi** → 13 ans minimum (règle des stores et loi américaine), et pour les moins de 15 ans en France : accord parental ou version restreinte (pas de commentaires publics, pas sur la carte)

**Données**
- [ ] Row Level Security sur **toutes** les tables : on ne modifie que ses propres données, on ne lit que ce qui est public ou partagé avec soi
- [ ] Buckets de stockage privés + URLs signées pour les cerveaux non publics
- [ ] Les clés secrètes ne sont jamais dans l'app (seulement la clé publique Supabase), le reste dans les fonctions serveur
- [ ] Limitation de débit (uploads, signalements, créations de compte)
- [ ] `npm audit` + mises à jour de dépendances régulières

**Localisation**
- [x] Position lue **une seule fois**, en précision basse, sur le téléphone, **jamais enregistrée** : elle sert seulement à proposer un point dans un rayon de 5 km (≈ Paris) ; l'utilisateur pose lui-même son point (« Mon cerveau » → « Où est ton cerveau ? »), qui reste tant qu'il ne le change pas (même en voyage)
- [x] **Pin exact (décidé)** : le pin reste pile où on le pose (un lieu iconique, un café, un parc), plus d'arrondi à 1 km. Garde-fous : il n'est jamais posé à sa place sur sa position (il faut toucher la carte), et un avertissement s'affiche s'il est à moins de 300 m de là où on est (« ne le mets pas chez toi »)
- [ ] Côté serveur : refuser un pin posé exactement sur la position lue (pas possible tant que la position ne quitte pas le téléphone : à revoir avec Supabase)
- [ ] Option « invisible sur la carte »

**Modération** (obligatoire pour l'App Store dès qu'il y a du contenu public)
- [ ] Signaler un cerveau, une image, un commentaire
- [ ] Bloquer quelqu'un (il disparaît du feed, de la carte, ne peut plus écrire)
- [ ] Modération automatique des images (nudité, violence) avant publication
- [ ] Petit outil d'admin pour traiter les signalements sous 24 h
- [ ] Filtre de mots pour les commentaires

**Légal**
- [ ] CGU, politique de confidentialité, mentions légales
- [ ] Procédure de retrait pour les droits d'auteur (les gens vont coller des images qui ne sont pas à eux)
- [ ] **Vérifier le nom « Mindspace »** (marque déposée, disponibilité sur l'App Store, nom de domaine) avant tout branding

---

## 4. Construire un cerveau : débutants heureux, experts comblés

### Cycle de vie d'un cerveau (décidé)
- **Un seul cerveau actif (publié)** par personne : c'est lui qui apparaît sur ton profil, dans le feed et sur la carte.
- **Brouillons** en nombre limité (ex. 3 en gratuit, plus en Premium) : tu peux préparer un nouveau cerveau de zéro sans toucher à celui en ligne.
- Pour changer ce que les gens voient : soit tu **modifies ton cerveau publié**, soit tu **publies un brouillon**, qui remplace l'ancien.
- Tant que tu n'as rien publié, ton profil montre **juste la salle blanche vide**.
- [ ] Écran « Mes brouillons » : créer, reprendre, supprimer, publier (avec confirmation « il remplace ton cerveau actuel »)

### Pour tout le monde, dès la 1re minute
- [ ] **Premier lancement guidé** (« tes 3 premières minutes ») : tu arrives dans ta salle → « colle une photo » → elle se pose joliment → « tourne-toi » → « publie »
- [ ] **Modèles de départ** : Galerie, Chambre, Musée, Mur de souvenirs, Moodboard
- [ ] **Bouton « Ranger pour moi »** : répartit les images sur les murs à hauteur des yeux, espacement équilibré
- [ ] **Import multiple** : choisis 6 photos → cerveau composé automatiquement en 10 s
- [ ] **Aimantation** : les images s'accrochent à la hauteur des yeux, au centre d'un mur, alignées avec leurs voisines (petite vibration à chaque accroche)
- [x] **Annuler / Rétablir** (phase 0 bis)
- [ ] **Publication qui fait plaisir** : animation, vibration, « ton cerveau est en ligne », lien prêt à partager
- [ ] **Carte de partage** : image (puis courte vidéo qui tourne à 360°) pour les stories Insta / TikTok

### Pour aller plus loin (sans menus compliqués)
- [ ] **Pancartes texte** (quelques polices soignées)
- [ ] **Recherche d'images intégrée** *(en pause)* (Unsplash / Pexels, avec attribution) pour coller sans quitter l'app : l'idée de départ du « moteur de recherche dedans ». *v0 faite avec Openverse (sans clé) ; passer par une fonction serveur pour Unsplash / Pexels avec le backend*
- [ ] **Stickers / objets** simples
- [ ] **Cadres** (passe-partout, bordure fine, sans cadre)
- [ ] **Musique de profil** qui se lance quand on entre (l'esprit MySpace)

### Pour les plus appliqués (« Mode précis »)
- [ ] Valeurs au centimètre, grille, aligner / répartir, dupliquer, verrouiller, ordre des calques
- [ ] Découpe libre au lasso + **détourage automatique** (retirer le fond d'une photo)
- [ ] **Plusieurs salles reliées par des portes** : le cerveau « découpé en zones » de l'idée d'origine
- [x] Images au sol et au plafond (toute la boîte), poignée de rotation sur l'image posée
- [ ] Ambiances lumineuses (toujours blanc, mais lumière du matin / galerie / néon doux)
- [ ] Liens sur une image (vers une musique, un site)
- [ ] Vidéos sur les murs (Premium)
- [ ] **Mode avancé / relief** (idée du test iPhone) : au premier lancement on choisit « mode simple » ou « mode avancé » (changeable dans les paramètres). En mode avancé, les images ne sont plus seulement collées aux murs : on les déplace dans l'espace comme dans un éditeur 3D (style Roblox Studio), avec un outil de profondeur pour les décoller du mur et créer du relief. Demande de faire évoluer le moteur 2.5D (images à une distance du mur, tri par profondeur)

### Rejouer souvent
- [ ] **Thème de la semaine** (« ta chambre à 15 ans », « ton été ») : une raison de revenir créer
- [ ] Badges discrets (premier cerveau, 100 visites, 10 salles…), jamais de pression

---

## 5. Social (le côté MySpace)

- [ ] Profil = ton cerveau (on visite, on ne lit pas une fiche)
- [ ] Statut / humeur du moment
- [ ] **Top cerveaux** : tes cerveaux préférés affichés sur ton profil (le « Top 8 » de MySpace)
- [ ] **Commentaires** sur un cerveau, modérés, que le propriétaire règle : **public** / **abonnés uniquement** / **désactivés**
- [ ] Suivre quelqu'un, compteur de visites, notifications (« quelqu'un est venu dans ta tête »)
- [ ] Feed : d'abord les gens que tu suis + découverte, puis classement (visites, temps passé, nouveauté)
- [ ] Plus tard : bouton en haut du feed pour passer de « cerveaux » à « images » / « images découpées »

---

## 6. Recherche

- **v1 (simple, Postgres)** : par pseudo (recherche approximative), par ville, par thème (tags que l'utilisateur choisit à la publication).
- **v2 (visuelle)** : « des cerveaux qui ressemblent au mien » grâce à des empreintes d'images (CLIP + pgvector).
- **Recherche d'images à coller** : voir section 4.

---

## 7. Interface et performance

### Identité « viens dans ma tête » (idées 2, 9, 10)
Aller plus loin que « une salle avec des images » : on entre vraiment dans la tête de quelqu'un, sans tomber dans le kitsch (pas de cerveau rose ni de neurones dessinés).
- [ ] **Exploration visuelle** avant de coder : 3 pistes en maquettes, choisies ensemble. Pistes : entrée dans la tête (on passe à travers la lumière de son avatar), lumière qui « respire » doucement, apparition des images comme des pensées qui s'allument, sons très légers
- [ ] **Contour des posts** (idée 2) : tester une silhouette de cerveau très épurée autour de la salle dans le feed, à comparer avec un contour simple (risque : moins de place pour la salle, effet gadget)
- [ ] **Avatar** (idée 10) : petit personnage tout blanc (dans l'esprit de la salle) avec sa photo sur le visage. Photo facultative ; pour les moins de 15 ans, pas de photo visible publiquement

- [x] Animation de la caméra sortie de React (Reanimated) → 60 images/s ; Monde aussi sur le thread UI ; images gommées figées ; copies légères pour les murs (Skia : seulement si les mesures le demandent)
  - [ ] Gestes et caméra sur le thread UI (Gesture Handler 3 + Reanimated 4) : suivi 1:1, élan `withDecay`, effet élastique, pincement logarithmique, tour automatique près des bords quand on porte une image (indépendant des Hz), petit retour haptique aux coins — *code fait, à tester sur iPhone*
  - [ ] Inclinaison sur le thread UI (gravité Reanimated + filtre One-Euro + recentrage lent), coupée avec « Réduire les animations » — *code fait, à tester sur iPhone*
  - [ ] Rendu natif en Skia (salle + images dans un canvas GPU), avec recadrage libre et gomme ; le web garde les vues `matrix3d` ; panneau caché avec images/s pour comparer
  - [ ] Images redimensionnées à l'import, captures fixes dans le feed, mesure en `--no-dev`
- [ ] `expo-image` avec cache, miniatures dans le feed, pleine résolution en plein écran (cache + préchargement faits ; miniatures avec le backend)
- [ ] Feed : seul le post centré est animé
- [ ] Squelettes de chargement, états vides soignés, messages d'erreur humains, mode hors-ligne en lecture
- [ ] Règle de gestes claire et unique : **dans un cerveau, glisser = regarder** ; changer d'écran = onglets ou bords de l'écran
- [ ] **Accessibilité** : VoiceOver (descriptions des images), textes agrandissables, option « réduire les animations » (coupe l'inclinaison et l'arrivée animée)
- [ ] Mesures sur vrai iPhone avant / après chaque optimisation

---

## 8. Qualité et outillage

- [x] Branche `main` par défaut
- [x] ESLint + Prettier
- [x] Tests unitaires du moteur : `npm test` (Jest + jest-expo, `src/__tests__/`) : faces de la boîte jamais en miroir, doigt → mur = inverse exact de la projection, images toujours entières sur leur face, aimant des coins, déformation en perspective, caméra qui ne traverse pas les murs, recadrage, couches, lieu (cercle de 5 km, pin exact, nom de ville) ; lancés par la CI (projection, murs, homographie) : c'est là que les bugs seraient invisibles
- [ ] Tests de parcours (Maestro) : créer un compte, coller une image, publier
- [ ] GitHub Actions : typecheck + lint + tests + build web à chaque PR
- [ ] EAS Build → TestFlight pour tester sans câble ni Expo Go
- [ ] Sentry (suivi des crashs), PostHog (statistiques anonymes, sans pub ni pistage)

---

## 9. Monétisation

- **Gratuit, et généreux** : un cerveau complet, publication, partage, social. On ne fait jamais payer le fait de poster.
- **Premium (~3,99–5,99 €/mois, à tester)** : vidéos, plusieurs salles, stockage étendu, mode précis avancé, musique de profil.
- Achats intégrés Apple / Google via **RevenueCat**.
- On n'active le paiement qu'après la bêta, quand on sait ce que les gens adorent.

---

## 10. Les phases

Durées indicatives à quelques heures par semaine avec Claude.

### Phase 0 — Consolider le prototype · ~1–2 semaines
- [ ] Tester sur iPhone : gestes, perspective des affiches, inclinaison, fluidité → liste des bugs
  - [x] Images lentes à charger → `expo-image` (cache), préchargement, photos réduites à l'import, apparition en fondu
  - [x] Posts mal délimités dans le feed → fond du feed gris nacré
  - [x] Caméra pas assez fluide → sortir la caméra de React (Reanimated + Gesture Handler)
  - [x] Slider de taille qui faisait défiler toute l'app → bloque le swipe pendant qu'on le glisse
  - [x] Monde : carte plein écran façon Snap Map (bulles, noms au zoom, zoom jusqu'à la ville)
  - [x] Accueil : posts façon Insta (j'aime, commentaires, partage, enregistrer, description)
  - [x] Cerveau : accès aux photos au premier lancement, tiroir photos + recherche d'images
  - [x] Découpe plus précise : recadrage libre (4 encoches) + gomme (effacer / restaurer, annuler) ; formats et formes retirés
  - [x] Tourner dans un post faisait changer d'onglet → swipe bloqué sauf au bord de l'écran
  - [x] Arêtes des murs plus marquées
  - [x] Recherche « ne répond pas » → pages de 20 (limite Openverse sans compte) + secours Wikimedia Commons
  - [x] Gomme : zoom à deux doigts pour les détails (×6 max, bouton « Vue entière »)
  - [x] Rotation de l'image posée (deux doigts dessus ou curseur), en plus de la rotation du recadrage
  - [x] Salles réduites (la grande = l'ancienne moyenne), anciens cerveaux mis à l'échelle
  - [x] Monde saccadé → animé seulement sur sa page (il tournait en fond 60 fois/s), une seule boucle, côtes simplifiées selon le zoom, élan
  - [x] Couches : Devant / Derrière, une image qui chevauche à la fois
  - [x] Bouton paramètres (haut gauche) + écran Paramètres
  - [x] Mode sombre (Auto / Clair / Sombre), les cerveaux restent blancs à l'intérieur
  - [x] Gomme utilisable en partant de l'extérieur de l'image (pour arrondir les bords)
  - [x] Rotation du cadrage : poignée au-dessus du cadre (façon Canva), aimantée à 0/90/180°, le cadre rétrécit pour rester dans la photo
  - [x] Glitch de page en tournant dans une salle → gestes natifs (react-native-gesture-handler) : la salle bloque le swipe de page au niveau du système
  - [x] Images superposées dans le désordre → dessinées dans l'ordre où elles ont été collées
  - [x] Image sélectionnée qui bougeait au moindre glisser → elle ne bouge que si le doigt part dessus, suit exactement le doigt, et la caméra tourne près des bords
  - [x] Recherche : faux « bug » pendant le chargement (grille qui respire), pages chargées en chaîne puis effacées par une erreur, tiroir qui rouvrait sur le mauvais contenu
  - [x] Moteur de recherche d'images intégré **mis en pause** (Openverse / Wikimedia / Pixabay pas assez beaux, Pexels fermé, Pinterest sans recherche ouverte) : retiré du tiroir. Pistes pour plus tard : coller un lien Pinterest, Unsplash, « Partager vers Mindspace » (build natif)
  - [x] Caméra sur Reanimated (calcul de la vue hors de React) : fait par la session « optimisation fluide », fusionné
  - [x] Retours du test iPhone après Expo Router : double tap sur une publication = j'aime (gros cœur qui apparaît là où on tape, ne retire jamais le j'aime) ; coins de la salle accessibles (aimant qui colle l'image contre les bords à moins de 12 cm, et la caméra ne tourne plus dès qu'on approche le doigt du bord de l'écran : il faut y rester 0,35 s) ; carte plus détaillée (côtes au 1:50 m, frontières des pays qui apparaissent en zoomant, noms des pays puis des grandes villes puis d'autres villes)
  - [x] Zoomer jusqu'aux rues : passé l'échelle d'un pays, le globe laisse la place à une vraie carte (Apple Plans / Google Maps, avec les bulles des gens) ; on dézoome pour retrouver le globe
  - [x] Nom du lieu dans « Mon cerveau » (plus de « Lieu choisi ») : nom du lieu touché sur la carte (« Tour Eiffel ») ou de la ville, retrouvé aussi pour les anciens pins ; règle d'écriture façon Apple dans `CLAUDE.md` et tous les textes raccourcis
- [x] `main` comme branche par défaut
- [x] ESLint/Prettier, CI de base (typecheck, lint, format, build web)
- [x] Tests unitaires du moteur : `npm test` (Jest + jest-expo, `src/__tests__/`) : faces de la boîte jamais en miroir, doigt → mur = inverse exact de la projection, images toujours entières sur leur face, aimant des coins, déformation en perspective, caméra qui ne traverse pas les murs, recadrage, couches, lieu (cercle de 5 km, pin exact, nom de ville) ; lancés par la CI
- [x] Passage à Expo Router : `src/app/_layout.tsx` (fournisseurs), `src/app/index.tsx` (les 3 pages), `src/app/[handle].tsx` (lien `mindspace://@pseudo` ou `/@pseudo` sur le web → ouvre le cerveau ; pseudo inconnu → accueil)
- [x] Décisions ouvertes (section 11)
- **Fini quand** : le prototype tourne sans bug connu sur ton iPhone et la CI est verte.

### Phase 0 bis — Retours de test : construire sans friction · ~2 semaines
*Ajoutée le 2 décembre 2026 après la liste d'idées du test iPhone. Passe avant la suite de la phase 1 (compte en pause : il manque un service d'envoi d'e-mails).*
- [x] **Images qui disparaissent à certains angles** (idée 8) : une image dont un coin passe derrière la caméra n'était plus dessinée du tout. Maintenant, une image à moitié derrière toi mais visible à l'écran est dessinée en 5×5 morceaux et seuls ceux qui sont devant s'affichent (`posterNeedsPieces`, `tileQuad` dans `scene.ts`, `PosterTile` dans `BrainView.tsx`). Première version trop large (toutes les images proches ou derrière soi étaient découpées : lenteur et plantage sur iPhone), corrigée : 3 images découpées au plus dans une salle pleine, et seulement les images à moins de 1,8 m de soi (plafond, sol, mur dont on s'approche) : tourner vite au milieu de la salle ne découpe plus rien, testé
- [ ] **Plafond buggé** (idée 8, suite) : à préciser avec une capture
- [x] **Gomme qui rame quand on zoome** (idée 1) : l'image et son masque étaient redessinés jusqu'à ×6 à chaque mouvement. Maintenant le zoom suit les doigts par une simple transformation et l'image est redessinée nette une seule fois au lâcher ; le rond du pinceau ne fait plus de rendu ; le trait est envoyé au plus une fois par image
- [x] **Annuler / Rétablir** (idée 14) : ↶ ↷ sous « Partager » dès la première modification ; poser, déplacer, taille, rotation, couches, retouche, supprimer, taille de la salle ; les réglages faits d'affilée sur une même image comptent pour un pas ; 50 pas (`src/history.ts`, testé)
- [x] ~~**Poignées façon Canva sur l'image posée** (idée 15)~~ : essayées (coins = taille, côtés = recadrer), **retirées à la demande** (déroutant, l'image semblait s'écraser puis se redimensionner). On garde le curseur Taille, le pincement et « Retoucher » ; seule la poignée ⟳ reste, décollée au-dessus de l'image
- [ ] **Profondeur des couches** (idée 11) : un curseur « Profondeur » décolle l'image du mur (effet livre pop-up), avec parallaxe quand on tourne ou qu'on penche le téléphone
- **Fini quand** : construire un cerveau ne bloque jamais (pas d'image qui disparaît, pas de saccade, toute erreur se rattrape en un tap).

### Phase 1 — Fondations en ligne · ~3–4 semaines
- [ ] Supabase dev + prod, schéma, RLS
  - [x] Schéma + règles de sécurité (`supabase/migrations/`) : profils (pseudo, pin, caché de la carte), cerveaux (un seul publié, 5 brouillons, publier remplace l'ancien, date de publication posée par la base), images rangées par propriétaire, suppression du compte. Décision : les images d'un cerveau sont dans son contenu (jsonb), enregistré d'un coup comme dans l'app
  - [x] Tests des règles sur un Postgres local (`scripts/test-db.sh`, 29 vérifications, lancés par la CI)
  - [x] Client dans l'app (`src/lib/supabase.ts`), éteint tant que `.env.local` n'existe pas
  - [ ] Créer les projets Supabase dev et prod (toi), appliquer la migration, remplir `.env.local`
- [ ] Connexion Apple + e-mail, profil (pseudo, avatar, ville)
  - [x] Connexion par e-mail avec un lien magique (sans mot de passe) qui rouvre l'app, pseudo, déconnexion, suppression du compte : Paramètres → Compte (`src/lib/auth.tsx`, `src/components/AccountCard.tsx`, retour sur `src/app/auth.tsx`)
  - [ ] Code à 6 chiffres à la place du lien : demande notre propre service d'envoi d'e-mails (SMTP, ex. Resend / Brevo) car l'offre gratuite de Supabase interdit de modifier l'e-mail ; ça lèvera aussi la limite de 2 e-mails par heure
  - [ ] Connexion Apple (compte Apple Developer + build de développement)
  - [ ] Avatar
- [ ] Upload d'images (redimension, suppression EXIF, miniatures)
- [ ] Mon cerveau sauvegardé en ligne, retrouvé sur un autre téléphone
- [ ] Lien `@pseudo` qui ouvre le cerveau (app + web)
- [ ] Suppression de compte
- **Fini quand** : je réinstalle l'app, je me reconnecte, mon cerveau est là, et un ami l'ouvre via un lien.

### Phase 2 — Éditeur « débutant heureux » · ~3–4 semaines
- [ ] **Écran d'accueil au premier lancement** (idée 13) : compte (Apple / e-mail), choix **mode simple** ou **mode avancé** (changeable dans les paramètres), accès aux photos. Le compte n'est obligatoire que pour publier
- [ ] Premier lancement guidé, modèles, « Ranger pour moi », import multiple
- [ ] Aimantation + vibrations
- [ ] **Écrire et dessiner** (idée 4) : pancartes texte (quelques polices soignées) + pinceau pour dessiner ou écrire à la main sur les murs
- [ ] **Baguette magique** (idée 3) : toucher une zone de couleur pour l'effacer (fond uni, ciel…), faisable dans Expo Go
- [ ] Publication + carte de partage (image)
- **Fini quand** : 5 personnes qui ne connaissent pas l'app publient un cerveau en moins de 3 minutes et ont envie de le montrer.

### Phase 3 — Social + modération · ~4 semaines
- [ ] Vrai feed (abonnements + découverte), visites, suivre, notifications
- [ ] **Récupérer les images d'un cerveau** (idée 5) : option « Autoriser la copie des images » à la publication (désactivée par défaut), avec le crédit de l'auteur ; signalement pour les droits d'auteur
- [ ] Profil, statut, top cerveaux, commentaires (public / abonnés / désactivés)
- [ ] Recherche v1
- [ ] **Modération complète** (signaler, bloquer, modération auto, outil admin) — livrée en même temps, pas après
- **Fini quand** : 30 bêta-testeurs s'abonnent entre eux et aucun contenu signalé ne reste en ligne plus de 24 h.

### Phase 4 — Le monde · ~2 semaines
- [ ] Choisir son pin (exact, avertissement près de chez soi, option invisible)
- [ ] Vrais cerveaux sur le globe, regroupés quand ils sont nombreux
- **Fini quand** : je trouve des cerveaux près de chez moi sans que personne ne puisse deviner son adresse.

### Phase 5 — Outils avancés · ~4–6 semaines
- [ ] Mode précis, découpe au lasso, **détourage automatique** du sujet d'une photo (idée 3 : vision d'iOS / Android, demande un build de développement, plus Expo Go)
- [ ] **Mode avancé** (idée 12) : déformation libre de l'image (chaque coin), placement dans l'espace et relief (style Roblox Studio)
- [ ] Plusieurs salles + portes, stickers, cadres, recherche d'images intégrée, musique
- [ ] **Cerveau à plusieurs** (idée 6) : un cerveau partagé entre amis ou partenaires, chacun y colle ses images (invitations, droits, modifications en direct)
- **Fini quand** : les testeurs les plus créatifs font des cerveaux qu'on n'avait pas imaginés.

### Phase 6 — Polish et bêta fermée · ~3 semaines
- [ ] Performance (60 images/s), accessibilité, états vides et erreurs
- [ ] TestFlight avec 50–100 personnes, retours, corrections
- [ ] Thème de la semaine, badges
- **Fini quand** : les indicateurs de la section 0 sont atteints en bêta.

### Phase 7 — Lancement · ~2 semaines
- [ ] Fiche App Store (captures, vidéo, textes), page web, CGU / confidentialité en ligne
- [ ] Premium (RevenueCat) activé
- [ ] Vidéo de partage 360° pour les réseaux
- **Fini quand** : l'app est sur l'App Store et les premiers cerveaux partagés font venir de nouveaux utilisateurs.

**Total estimé : ~5 à 7 mois** avant le lancement public.

---

## 10 bis. Après le lancement
- [ ] **Messagerie** (idée 7) : d'abord « envoyer un cerveau à quelqu'un » + messages texte simples, avec la modération (blocage, signalement, filtres) dès le premier jour. **Appels : non**, trop lourd à modérer et hors du cœur de l'app

## 11. Décisions prises

- [x] **Cerveaux** : un seul cerveau actif publié + des brouillons en nombre limité. On modifie le cerveau publié, ou on publie un brouillon qui le remplace.
- [x] **Visibilité** : les brouillons sont privés ; tant que rien n'est publié, le profil montre la salle blanche vide.
- [x] **Commentaires** (on ne dit pas « livre d'or ») : ouverts à tous par défaut, et le propriétaire peut choisir **public**, **abonnés uniquement** ou **désactivés**.
- [x] **Âge** : pas de limite voulue côté produit → on applique le minimum légal (13 ans, accord parental ou version restreinte avant 15 ans en France).
- [x] **Nom** : « Mindspace » pour le moment (vérification de la marque à faire avant le lancement).
- [x] **Plateformes** : iPhone **et** Android au lancement.
