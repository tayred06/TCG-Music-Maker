# Music TCG Maker

Éditeur de cartes à collectionner au format TCG (63 × 88 mm) construites à partir d'un album
musical. Chaque carte est destinée à être imprimée puis équipée d'une puce RFID qui déclenche
la lecture de l'album sur un lecteur physique.

## Fonctionnalités

- **Import iTunes** — recherche avec debounce, remplit titre, artiste, genre, année, label,
  tracklist avec durées et pochette 2000 px.
- **Import YouTube** — pour un concert, un live ou un set qui n'existe pas en album. Coller un
  lien de vidéo ou de playlist suffit ; les chapitres horodatés de la description deviennent la
  tracklist, la miniature devient la pochette.
- **Saisie manuelle** — tous les champs éditables, tracklist réordonnable, collage d'une liste
  au format `01. Titre 3:00`.
- **Cadrage de la pochette** — déplacement et zoom, ce qui est visible à l'écran est ce qui
  s'imprime.
- **Palette 3 couleurs** — extraite automatiquement de la portion visible de la pochette
  (k-means déterministe), réglable au sélecteur ou à la pipette directement sur l'image.
- **Aperçu temps réel** du recto et du verso, avec tilt 3D.
- **Planche d'impression A4** — 9 cartes par page, fond perdu 3 mm, traits de coupe, verso
  en miroir pour le recto/verso bord long.

## Démarrage

```bash
pnpm install
pnpm dev
```

| Commande | Rôle |
| --- | --- |
| `pnpm dev` | serveur de développement |
| `pnpm build` | vérification des types puis build de production |
| `pnpm lint` | oxlint |
| `pnpm preview` | sert le build de production |

## Stack

React 19 · TypeScript · Vite · Tailwind CSS 4 · IndexedDB (`idb-keyval`)

## Structure

| Chemin | Contenu |
| --- | --- |
| `src/components/AlbumCardView.tsx` | rendu de la carte, recto et verso |
| `src/components/card.css` | styles de la carte, toutes les mesures dérivées de `--w` |
| `src/components/PrintSheet.tsx` | planche A4, fond perdu et traits de coupe |
| `src/lib/media.ts` | type de résultat commun aux sources, chargement des pochettes |
| `src/lib/itunes.ts` | recherche et import depuis l'API iTunes |
| `src/lib/youtube.ts` | recherche, lecture de lien et chapitres depuis YouTube |
| `src/lib/palette.ts` | extraction des 3 couleurs dominantes |
| `src/lib/framing.ts` | géométrie du cadrage, partagée par l'éditeur et la carte |
| `design/` | référence de design HTML issue de Claude Design |

## Clé API YouTube

Coller un lien fonctionne sans rien configurer, via oEmbed : titre, chaîne et miniature.

La recherche par mots-clés, l'année, les chapitres et les durées passent par l'API YouTube Data
v3, qui exige une clé. Onglet **YouTube** → bouton **Clé** → coller une clé créée dans la
[console Google](https://console.cloud.google.com/apis/credentials), API « YouTube Data API v3 »
activée. Elle reste dans le `localStorage` du navigateur et n'est jamais commitée — la restreindre
par référent HTTP dans la console.

Le quota gratuit est de 10 000 unités par jour : une recherche par mots-clés en coûte 100, la
résolution d'une vidéo ou d'une playlist entre 1 et 5.

## Impression

La planche s'imprime via `@page` natif du navigateur, sans rasterisation : `clip-path` et
`mix-blend-mode` ne survivraient pas à une capture canvas. Depuis la vue « Planche
d'impression », `Imprimer / PDF`, puis choisir **Enregistrer en PDF**.

Réglages imprimante : format A4, marges nulles, échelle 100 %, impression des fonds activée.
Imprimer une planche de test avant une série — l'alignement recto/verso dépend de la machine.
