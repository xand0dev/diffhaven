import register from '../../data/vessels.json';

export interface Vessel {
  readonly seats: number;
  readonly speedKnots: number;
  /** Metres of water the hull needs below the surface. */
  readonly draught: number;
  /** Share of sailings that left on the minute last winter. */
  readonly punctuality: number;
}

const vessels: Readonly<Record<string, Vessel>> = register;

export function vesselNamed(name: string): Vessel {
  const vessel = vessels[name];
  if (!vessel) throw new Error(`No vessel called ${name} is registered here`);
  return vessel;
}
