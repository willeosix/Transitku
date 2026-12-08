import { Corridor, Stop } from '../types/transit';

/** One travel direction of a corridor, named by the terminal it heads to, with its route line. */
export interface Direction {
  toward: string;
  /** Encoded polyline; "" when the backend has no line for this direction. */
  polyline: string;
}

/**
 * The two directions of a corridor. `polyline` runs towards `destination`; `polyline_return`
 * runs back towards `origin` (often on other streets, because of one-way roads).
 */
export function directionsOf(corridor: Corridor): Direction[] {
  const list: Direction[] = [{ toward: corridor.destination, polyline: corridor.polyline ?? '' }];
  if (corridor.origin && corridor.origin !== corridor.destination) {
    list.push({ toward: corridor.origin, polyline: corridor.polyline_return ?? '' });
  }
  return list;
}

/** Direction shown first: the one of the user's own shelter on this corridor, else towards the destination. */
export function defaultDirection(corridor: Corridor, shelter: readonly Stop[]): string {
  const mine = shelter.find((s) => s.corridor === corridor.id && s.toward);
  return mine?.toward ?? corridor.destination;
}
