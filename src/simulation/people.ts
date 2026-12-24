/** Layout of one person in a `PeopleBuffer`. The scene uploads the array as it is. */
export const PERSON = { x: 0, y: 1, z: 2, heading: 3, phase: 4, gait: 5, presence: 6, light: 7, stride: 8 } as const;

/** Positions owned by the simulation and read by the scene. */
export interface PeopleBuffer {
  count: number;
  readonly data: Float32Array;
}

export const createPeople = (capacity: number): PeopleBuffer => ({
  count: 0,
  data: new Float32Array(capacity * PERSON.stride),
});
