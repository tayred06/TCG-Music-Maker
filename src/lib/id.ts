/**
 * Identifiant de carte.
 *
 * `crypto.randomUUID` n'existe que dans un contexte sécurisé : ouvrir le serveur de
 * dev depuis un téléphone (http://192.168.x.x) le laisse indéfini sur Safari, et
 * l'appel plantait le premier rendu. `getRandomValues`, lui, est toujours là.
 */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()

  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40 // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80 // variante RFC 4122
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
