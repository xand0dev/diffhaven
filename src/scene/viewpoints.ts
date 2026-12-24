import { poseFrom, type Pose } from '../domain/pose.ts';
import type { CityLayout, Parcel } from '../domain/types.ts';
import { QUAY_Y } from '../layout/metrics.ts';
import type { Route } from '../layout/route.ts';

/** The leading frames of the project. Each is computed from the plan, so every city gets the same direction. */

/** Eye height in the street, close to the entrance, with the façade running away into the distance. */
export function thresholdPose(parcel: Parcel): Pose {
  const { door, facing } = parcel;
  return poseFrom(
    { x: door.x - 8.2, y: QUAY_Y + 1.9, z: door.z + facing * 6.4 },
    { x: door.x + 0.4, y: QUAY_Y + 3.5, z: door.z },
    52,
  );
}

/** From across the water, high enough to read the plan. */
export function cityPose(layout: CityLayout, aspect: number): Pose {
  const { bounds } = layout;
  const [width, depth] = [bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ];
  const reach = Math.max(width / Math.min(aspect, 1.7), depth * 1.1, 60);
  return {
    x: (bounds.minX + bounds.maxX) / 2,
    y: 0,
    z: (bounds.minZ + bounds.maxZ) / 2 + depth * 0.03,
    yaw: -0.5,
    pitch: 0.46,
    distance: reach * 1.02 + 24,
    fov: 40,
  };
}

/** Just above the roofs, with the invited address in the middle distance. */
export function invitationPose(parcel: Parcel): Pose {
  return {
    x: parcel.x + 3,
    y: QUAY_Y + parcel.height * 0.55,
    z: parcel.z,
    yaw: parcel.facing > 0 ? -0.52 : Math.PI + 0.42,
    pitch: 0.24,
    distance: 50,
    fov: 40,
  };
}

/** The first frame: low over dark water, a quay close by, the city in the lower third, empty sky for the title. */
export function landingPose(layout: CityLayout, aspect: number): Pose {
  const { bounds } = layout;
  const front = layout.islands.reduce((a, b) => (b.rect.maxZ > a.rect.maxZ ? b : a));
  const x = (front.rect.minX + front.rect.maxX) / 2;
  const portrait = aspect < 0.8;
  const eye = { x: x - (portrait ? 30 : 62), y: portrait ? 11 : 8.5, z: front.rect.maxZ + (portrait ? 74 : 46) };
  const target = { x: x + (portrait ? 8 : 6), y: portrait ? 19 : 14, z: (bounds.minZ + bounds.maxZ) / 2 + 20 };
  return poseFrom(eye, target, portrait ? 52 : 44);
}

/** The travelled route from above. */
export function routePose(route: Route, aspect: number): Pose {
  let [minX, maxX, minZ, maxZ] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { x, z } of route.points) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const span = Math.max((maxX - minX) / Math.min(aspect, 1.6), maxZ - minZ, 40);
  return { x: (minX + maxX) / 2, y: 0, z: (minZ + maxZ) / 2, yaw: -0.25, pitch: 0.98, distance: span * 1.5 + 45, fov: 40 };
}
