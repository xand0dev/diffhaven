export interface Leg {
  readonly to: string;
  readonly miles: number;
}

/** Safe water between the piers, in nautical miles. Both directions are listed. */
const channels: Readonly<Record<string, readonly Leg[]>> = {
  'North Quay': [
    { to: 'Customs Pier', miles: 0.6 },
    { to: 'Skerry', miles: 3.2 },
    { to: 'Outer Mole', miles: 2.4 },
  ],
  'Customs Pier': [
    { to: 'North Quay', miles: 0.6 },
    { to: 'Outer Mole', miles: 2.1 },
  ],
  'Outer Mole': [
    { to: 'North Quay', miles: 2.4 },
    { to: 'Customs Pier', miles: 2.1 },
    { to: 'Skerry', miles: 1.9 },
  ],
  Skerry: [
    { to: 'North Quay', miles: 3.2 },
    { to: 'Outer Mole', miles: 1.9 },
  ],
};

export interface Route {
  readonly piers: readonly string[];
  readonly miles: number;
}

/** The shortest way through marked channels, or `null` for an unknown pier. */
export function shortestRoute(from: string, to: string): Route | null {
  const settled = new Set<string>();
  const open: Route[] = [{ piers: [from], miles: 0 }];

  while (open.length > 0) {
    open.sort((a, b) => a.miles - b.miles);
    const route = open.shift();
    const here = route?.piers.at(-1);
    if (!route || !here || settled.has(here)) continue;
    if (here === to) return route;
    settled.add(here);

    for (const leg of channels[here] ?? []) {
      open.push({ piers: [...route.piers, leg.to], miles: route.miles + leg.miles });
    }
  }
  return null;
}
