import type { Minute } from '../shared/time';
import { formatClock } from '../shared/time';
import { vesselNamed } from '../transit/vessels';
import { assignBerth } from './berth';
import type { Manifest } from './cargo';
import { totalWeight, unloadingOrder } from './cargo';
import { hasDepthFor } from './tide';

const CRANE_LIMIT = 1_800;

export interface WorkOrder {
  readonly berth: string;
  readonly steps: readonly string[];
}

/** One sheet of paper for the people who catch the ropes. */
export function prepareQuay(manifest: Manifest, arrives: Minute, raining: boolean): WorkOrder {
  const { draught } = vesselNamed(manifest.vessel);
  const berth = assignBerth(manifest.vessel);

  if (!hasDepthFor(draught, arrives)) {
    return { berth, steps: [`Hold ${manifest.vessel} in the roads until the water rises.`] };
  }

  const steps = [
    `${formatClock(arrives)} Take the lines at ${berth}: bow, stern, then springs.`,
    ...unloadingOrder(manifest, raining).map((crate) =>
      crate.kilos > CRANE_LIMIT ? `Split ${crate.mark} into two lifts.` : `Lift ${crate.mark}.`,
    ),
    `Sign for ${totalWeight(manifest)} kg and sweep the quay.`,
  ];
  return { berth, steps };
}
