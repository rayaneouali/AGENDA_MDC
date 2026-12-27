/** Freine les essais de clés au hasard : au-delà de 10 refus en 5 minutes, on ne vérifie plus rien. */
const MAX = 10;
const FENETRE = 5 * 60_000;
let refus: number[] = [];

export function tropDeRefus(maintenant = Date.now()) {
  refus = refus.filter((t) => maintenant - t < FENETRE);
  return refus.length >= MAX;
}

export function noterRefus(maintenant = Date.now()) {
  refus.push(maintenant);
}

export function oublierRefus() {
  refus = [];
}
