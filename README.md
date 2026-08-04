# Music TCG Maker

Éditeur de cartes à collectionner au format TCG (63 × 88 mm) construites à partir d'un album
musical. Chaque carte est destinée à être imprimée puis équipée d'une puce RFID qui déclenche
la lecture de l'album sur un lecteur physique.

## Fonctionnalités

- **Import iTunes** — recherche avec debounce, remplit titre, artiste, genre, année, label,
  tracklist avec durées et pochette 2000 px.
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
| `src/lib/itunes.ts` | recherche et import depuis l'API iTunes |
| `src/lib/palette.ts` | extraction des 3 couleurs dominantes |
| `src/lib/framing.ts` | géométrie du cadrage, partagée par l'éditeur et la carte |
| `design/` | référence de design HTML issue de Claude Design |

## Impression

La planche s'imprime via `@page` natif du navigateur, sans rasterisation : `clip-path` et
`mix-blend-mode` ne survivraient pas à une capture canvas. Depuis la vue « Planche
d'impression », `Imprimer / PDF`, puis choisir **Enregistrer en PDF**.

Réglages imprimante : format A4, marges nulles, échelle 100 %, impression des fonds activée.
Imprimer une planche de test avant une série — l'alignement recto/verso dépend de la machine.
