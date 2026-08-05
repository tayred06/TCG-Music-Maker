/**
 * Gabarits de recto. Le verso (tracklist « 4b ») est commun à tous —
 * seule la face avant change d'un gabarit à l'autre.
 * Référence design : projet Claude Design « Cartes TCG d'albums musicaux ».
 *
 * `coverAspect` = largeur / hauteur de la zone photo, en unités de design
 * (carte 340 × 475, moins deux fois la bordure `--edge` du gabarit).
 * C'est lui qui pilote le cadrage : la pochette étant toujours carrée
 * (cf. `readCoverFile`), une zone paysage ne se recadre pas comme une zone carrée.
 * À garder aligné sur les hauteurs de `card.css`.
 */
export const TEMPLATES = [
  // Pleine carte : 326 × 461.
  { id: 'prisme', label: 'Prisme', hint: 'Full-art, colonne latérale', coverAspect: 326 / 461 },
  // Moitié haute : 328 de large, 54 % de 463.
  {
    id: 'horizon',
    label: 'Horizon or',
    hint: 'Reflet et bandeau incliné',
    coverAspect: 328 / (463 * 0.54),
  },
  // Plaque photo carrée : 308 × 308.
  { id: 'collage', label: 'Collage XL', hint: 'Plaques débordantes', coverAspect: 1 },
  // Bandeau haut : 328 de large, 318 moins les 6 px de filet bas.
  {
    id: 'panorama',
    label: 'Panorama XL',
    hint: 'Bandeau haut arrondi',
    coverAspect: 328 / 312,
  },
] as const

/**
 * Bas d'« Horizon » : le reflet occupe ce qui reste sous la moitié haute.
 * Il est flouté et n'est pas la zone de référence du cadrage, mais il doit
 * quand même couvrir sa boîte — d'où son propre ratio.
 */
export const HORIZON_REFLECT_ASPECT = 328 / (463 * 0.46)

export type TemplateId = (typeof TEMPLATES)[number]['id']

export const DEFAULT_TEMPLATE: TemplateId = 'prisme'

const IDS = new Set<string>(TEMPLATES.map((t) => t.id))

/** Les cartes enregistrées avant l'ajout des gabarits n'ont pas ce champ. */
export const templateOf = (id: string | undefined): TemplateId =>
  IDS.has(id ?? '') ? (id as TemplateId) : DEFAULT_TEMPLATE

/** Ratio de la zone photo du gabarit d'une carte — la boîte que le cadrage doit remplir. */
export const coverAspectOf = (id: string | undefined): number => {
  const wanted = templateOf(id)
  return TEMPLATES.find((t) => t.id === wanted)!.coverAspect
}
