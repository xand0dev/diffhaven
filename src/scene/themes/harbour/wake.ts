import {
  ClampToEdgeWrapping, HalfFloatType, LinearFilter, Vector2, Vector3, Vector4, WebGLRenderTarget, type Texture, type WebGLRenderer,
} from 'three';
import { STEP } from '../../../simulation/clock.ts';
import { ScreenPass } from '../../screen.ts';
import type { BoatView } from '../types.ts';
import type { SharedUniforms } from './shading.ts';

/** Side of the water around the boat that remembers it, in metres. */
export const WAKE_REACH = 88;
/** Pace of the waves that the hull sends out. A faster boat leaves a narrower wedge. */
const PACE = 4.4;

/**
 * Waves of the boat on a grid that travels with it. Red is the height, green the speed of that height, blue the foam.
 * The hull presses water aside, quays send it back.
 */
export class Wake {
  /** Centre of the grid, its side in metres, and whether there is one. */
  readonly rect = new Vector4(0, 0, WAKE_REACH, 0);
  private size: number;
  private now: WebGLRenderTarget;
  private then: WebGLRenderTarget;
  private readonly pass: ScreenPass;
  private readonly before = new Vector3();
  private readonly hull = { value: new Vector3() };
  private readonly hullBefore = { value: new Vector3() };
  private readonly shift = { value: new Vector2() };
  private readonly source = { value: null as Texture | null };
  private readonly thrust = { value: new Vector2() };
  private readonly cell = { value: 1 };
  private debt = 0;
  private fresh = true;

  constructor(size: number, shared: SharedUniforms) {
    this.size = size;
    [this.now, this.then] = [make(Math.max(2, size)), make(Math.max(2, size))];
    this.pass = new ScreenPass(FRAGMENT, {
      uSource: this.source, uShift: this.shift, uHull: this.hull, uHullBefore: this.hullBefore, uThrust: this.thrust,
      uCell: this.cell, uRect: { value: this.rect }, uPlan: shared.uPlan, uPlanRect: shared.uPlanRect,
    });
  }

  get texture(): Texture {
    return this.now.texture;
  }

  resize(size: number): void {
    if (size === this.size) return;
    this.size = size;
    for (const target of [this.now, this.then]) target.setSize(Math.max(2, size), Math.max(2, size));
    this.fresh = true;
  }

  advance(renderer: WebGLRenderer, delta: number, boat: Readonly<BoatView> | null): void {
    if (!boat || this.size === 0) {
      this.rect.w = 0;
      this.fresh = true;
      return;
    }
    const jumped = Math.hypot(boat.x - this.before.x, boat.z - this.before.y) > 12;
    if (this.fresh || jumped) {
      this.before.set(boat.x, boat.z, boat.heading);
      for (const target of [this.now, this.then]) {
        renderer.setRenderTarget(target);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
      }
      const metres = WAKE_REACH / this.size;
      this.rect.set(Math.round(boat.x / metres) * metres, Math.round(boat.z / metres) * metres, WAKE_REACH, 1);
      this.fresh = false;
      this.debt = 0;
    }
    this.debt = Math.min(this.debt + delta, STEP * 4);
    const steps = Math.floor(this.debt / STEP);
    this.debt -= steps * STEP;
    const metres = WAKE_REACH / this.size;
    this.cell.value = metres;
    const from = this.before.clone();
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      this.hullBefore.value.copy(this.before);
      this.before.set(from.x + (boat.x - from.x) * t, from.y + (boat.z - from.y) * t, from.z + (boat.heading - from.z) * t);
      this.hull.value.copy(this.before);
      this.thrust.value.set(boat.power, boat.speed);
      // The grid moves in whole cells, so that nothing is blurred by being copied.
      const [x, z] = [Math.round(this.before.x / metres) * metres, Math.round(this.before.y / metres) * metres];
      this.shift.value.set((x - this.rect.x) / WAKE_REACH, (z - this.rect.y) / WAKE_REACH);
      this.rect.x = x;
      this.rect.y = z;
      this.source.value = this.now.texture;
      this.pass.draw(renderer, this.then);
      [this.now, this.then] = [this.then, this.now];
    }
  }

  dispose(): void {
    this.now.dispose();
    this.then.dispose();
    this.pass.dispose();
  }
}

const make = (size: number) =>
  new WebGLRenderTarget(size, size, {
    type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, depthBuffer: false,
  });

const FRAGMENT = /* glsl */ `
  uniform sampler2D uSource;
  uniform vec2 uShift;
  uniform vec3 uHull;
  uniform vec3 uHullBefore;
  uniform vec2 uThrust;
  uniform float uCell;
  uniform vec4 uRect;
  uniform sampler2D uPlan;
  uniform vec4 uPlanRect;
  varying vec2 vUv;

  bool wall(vec2 place) {
    vec2 uv = (place - uPlanRect.xy) * uPlanRect.zw;
    return uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0 && texture2D(uPlan, uv).r > 0.012 && texture2D(uPlan, uv).r < 0.03;
  }

  /** Place in the frame of the hull: x to port, y ahead. */
  vec2 aboard(vec2 place, vec3 hull) {
    vec2 off = place - hull.xy;
    float s = sin(hull.z);
    float c = cos(hull.z);
    return vec2(off.x * c - off.y * s, off.x * s + off.y * c);
  }

  /** How deep the hull presses the water at a place. */
  float draught(vec2 place, vec3 hull) {
    vec2 at = aboard(place, hull);
    float along = at.y / 3.6;
    float beam = 1.15 * (1.0 - smoothstep(0.1, 1.0, along) * 0.95);
    return 0.46 * smoothstep(1.0, 0.72, abs(along)) * smoothstep(beam + 0.3, beam - 0.45, abs(at.x));
  }

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  void main() {
    vec2 place = uRect.xy + (vUv - 0.5) * uRect.z;
    vec2 uv = vUv + uShift;
    vec4 here = texture2D(uSource, uv);
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) here = vec4(0.0);
    vec2 texel = vec2(uCell / uRect.z);
    float sum = 0.0;
    float foam = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 side = i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(-1.0, 0.0) : i == 2 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
      vec4 near = texture2D(uSource, uv + side * texel);
      // A quay sends the wave back: next to it the water stands as high as here.
      sum += wall(place + side * uCell) ? here.r : near.r;
      foam += near.b;
    }
    const float DT = ${STEP.toFixed(6)};
    float pull = ${(PACE * PACE).toFixed(3)} / (uCell * uCell);
    float speed = here.g + (sum - 4.0 * here.r) * pull * DT;
    speed *= 0.9935;
    float height = here.r + speed * DT;
    height *= 0.9985;

    // The hull enters new water and leaves old water behind.
    float press = draught(place, uHull);
    height += (draught(place, uHullBefore) - press) * 0.9;

    vec2 at = aboard(place, uHull);
    float way = abs(uThrust.y);
    // Water from the screw, and spray where the bow cuts in.
    float screw = smoothstep(0.95, 0.1, length((at - vec2(0.0, -3.7)) * vec2(1.0, 0.7)));
    float bow = smoothstep(0.55, 0.05, abs(abs(at.x) - (1.25 - smoothstep(0.6, 3.6, at.y) * 1.1))) * smoothstep(-0.5, 1.6, at.y) * smoothstep(4.0, 3.0, at.y);
    float churn = hash(floor(place * 5.0) + fract(uThrust.y));
    speed += screw * (churn - 0.5) * (abs(uThrust.x) * 3.0 + way * 0.25);
    float kept = mix(here.b, foam * 0.25, 0.05) * 0.9935;
    float added = screw * (abs(uThrust.x) * 0.075 + way * 0.008) + bow * smoothstep(4.0, 13.0, way) * 0.15;
    kept = min(1.3, kept + added * (0.4 + churn));

    if (wall(place)) { height = 0.0; speed = 0.0; kept = 0.0; }
    // Nothing comes back from the edge of the grid.
    vec2 edge = smoothstep(vec2(0.5), vec2(0.44), abs(vUv - 0.5));
    float inside = edge.x * edge.y;
    gl_FragColor = vec4(clamp(height, -1.2, 1.2) * mix(0.94, 1.0, inside), clamp(speed, -9.0, 9.0) * mix(0.9, 1.0, inside), kept * mix(0.96, 1.0, inside), 1.0);
  }
`;
