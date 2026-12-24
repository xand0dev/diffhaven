import type { Vec3 } from './types.ts';

/**
 * A viewpoint: what is looked at and from where around it. Flights, following and manual control all end in this one
 * form, so the visitor can take over at any moment without a jump. Angles are radians; yaw 0 looks from +z.
 */
export interface Pose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly distance: number;
  readonly fov: number;
}

export function eyeOf(pose: Pose): Vec3 {
  const flat = Math.cos(pose.pitch) * pose.distance;
  return {
    x: pose.x + Math.sin(pose.yaw) * flat,
    y: pose.y + Math.sin(pose.pitch) * pose.distance,
    z: pose.z + Math.cos(pose.yaw) * flat,
  };
}

export function poseFrom(eye: Vec3, target: Vec3, fov: number): Pose {
  const [dx, dy, dz] = [eye.x - target.x, eye.y - target.y, eye.z - target.z];
  const distance = Math.max(0.01, Math.hypot(dx, dy, dz));
  return { ...target, yaw: Math.atan2(dx, dz), pitch: Math.asin(dy / distance), distance, fov };
}

export function isPose(value: unknown): value is Pose {
  if (typeof value !== 'object' || value === null) return false;
  const pose = value as Record<string, unknown>;
  return ['x', 'y', 'z', 'yaw', 'pitch', 'distance', 'fov'].every((key) => Number.isFinite(pose[key]));
}
