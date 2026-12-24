export interface Crate {
  readonly mark: string;
  readonly kilos: number;
  readonly keepDry: boolean;
}

export interface Manifest {
  readonly vessel: string;
  readonly crates: readonly Crate[];
}

export function totalWeight(manifest: Manifest): number {
  return manifest.crates.reduce((sum, crate) => sum + crate.kilos, 0);
}

/** Dry goods leave the hold first when it rains, heavy ones when it does not. */
export function unloadingOrder(manifest: Manifest, raining: boolean): readonly Crate[] {
  return [...manifest.crates].sort((a, b) => {
    if (raining && a.keepDry !== b.keepDry) return a.keepDry ? -1 : 1;
    return b.kilos - a.kilos;
  });
}
