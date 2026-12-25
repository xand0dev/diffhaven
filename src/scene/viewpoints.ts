import { eyeOf, poseFrom, type Pose } from '../domain/pose.ts';
import type { CityLayout, Parcel, Vec3 } from '../domain/types.ts';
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

/** Narrow screens see the same width of street, not a narrower one. */
export const seenFov = (fov: number, aspect: number): number => (aspect < 1 ? Math.min(74, fov * (1 + (1 - aspect) * 0.55)) : fov);

/** Shares of the half screen that the picture may fill: the head of the page needs more room than its foot. */
const CITY_FRAME = { side: 0.9, top: 0.66, bottom: 0.82 };
/** A route also leaves room for the buildings at its ends and for its caption. */
const ROUTE_FRAME = { side: 0.74, top: 0.6, bottom: 0.52 };

/** Steps back and sideways until every point is in the picture and the picture is in balance. */
function framing(points: readonly Vec3[], yaw: number, pitch: number, aspect: number, frame: typeof CITY_FRAME): Pose {
  const fov = 40;
  const tan = Math.tan((seenFov(fov, aspect) * Math.PI) / 360);
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  let [x, z, distance] = [0, 0, 100];
  for (const point of points) {
    x += point.x / points.length;
    z += point.z / points.length;
  }
  for (let round = 0; round < 24; round++) {
    let [left, right, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const point of points) {
      const [dx, dz] = [point.x - x, point.z - z];
      const near = dx * sin + dz * cos;
      const depth = Math.max(1, distance - near * Math.cos(pitch) - point.y * Math.sin(pitch));
      const across = (dx * cos - dz * sin) / (depth * tan * aspect);
      const up = (point.y * Math.cos(pitch) - near * Math.sin(pitch)) / (depth * tan);
      [left, right, low, high] = [Math.min(left, across), Math.max(right, across), Math.min(low, up), Math.max(high, up)];
    }
    const aside = ((left + right) / 2) * distance * tan * aspect;
    const ahead = ((low + high - frame.top + frame.bottom) / 2) * ((distance * tan) / Math.sin(pitch));
    x += (cos * aside - sin * ahead) * 0.7;
    z += (-sin * aside - cos * ahead) * 0.7;
    const need = Math.max((right - left) / 2 / frame.side, (high - low) / (frame.top + frame.bottom));
    distance = Math.max(60, distance * (1 + (need - 1) * 0.8));
  }
  return { x, y: 0, z, yaw, pitch, distance, fov };
}

/** From across the water, high enough to read the plan. */
export function cityPose(layout: CityLayout, aspect: number): Pose {
  const corners = layout.islands.flatMap(({ rect, parcels }) => {
    const roof = QUAY_Y + Math.max(0, ...parcels.map((index) => layout.parcels[index]?.height ?? 0));
    return [rect.minX, rect.maxX].flatMap((x) => [rect.minZ, rect.maxZ].flatMap((z) => [{ x, y: 0, z }, { x, y: roof, z }]));
  });
  return framing(corners, -0.5, aspect < 0.8 ? 0.66 : 0.5, aspect, CITY_FRAME);
}

/** The buildings of an answer with their light above them, in the part of the screen that no panel covers. */
export function answerPose(parcels: readonly Parcel[], aspect: number, [right, bottom]: readonly [number, number]): Pose {
  const points = parcels.flatMap(({ x, z, height }) => [{ x, y: 0, z }, { x, y: QUAY_Y + height + 14, z }]);
  const frame = { side: 0.8 * (1 - right), top: 0.62 * (1 - bottom), bottom: 0.74 * (1 - bottom) };
  const pose = framing(points, -0.5, aspect < 0.8 ? 0.7 : 0.58, aspect, frame);
  return { ...pose, distance: Math.max(pose.distance, 110) };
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

/** Where the boat lies at anchor in the first frame: to the right, half turned away. */
export function landingAnchor(layout: CityLayout, aspect: number): { x: number; z: number; heading: number } {
  const pose = landingPose(layout, aspect);
  const eye = eyeOf(pose);
  const portrait = aspect < 0.8;
  const [ahead, aside] = portrait ? [33, 3.5] : [31, 8.2];
  const [sin, cos] = [Math.sin(pose.yaw), Math.cos(pose.yaw)];
  return { x: eye.x - sin * ahead + cos * aside, z: eye.z - cos * ahead - sin * aside, heading: pose.yaw + Math.PI + 0.72 };
}

/** The travelled route from above. */
export const routePose = (route: Route, aspect: number): Pose => framing(route.points, -0.25, 0.98, aspect, ROUTE_FRAME);
