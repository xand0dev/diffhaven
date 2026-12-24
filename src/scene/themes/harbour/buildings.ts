import { DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, ShaderMaterial } from 'three';
import type { BuildingKind, CityLayout } from '../../../domain/types.ts';
import { QUAY_Y } from '../../../layout/metrics.ts';
import type { SelectionState } from '../types.ts';
import { ARCHITECTURE } from './architecture.ts';
import { layer, type Layer } from './layer.ts';
import { ink } from './palette.ts';
import { AIR, type SharedUniforms } from './shading.ts';

const KIND_INDEX: Readonly<Record<BuildingKind, number>> = { tower: 0, library: 1, workshop: 2, warehouse: 3, group: 4 };

const VERTEX = /* glsl */ `
  attribute float aPart;
  attribute float aAnchor;
  attribute vec3 aSize;
  attribute vec2 aTrait;
  attribute float aFacing;
  /** How much of the seam is drawn, and how far it is open. */
  attribute vec2 aSeam;
  varying vec3 vLocal;
  varying vec3 vFace;
  varying vec3 vNormalW;
  varying vec3 vWorld;
  varying vec3 vSize;
  varying vec2 vTrait;
  varying vec2 vSeam;
  varying float vPart;
  void main() {
    float height = aAnchor < 0.5 ? position.y * aSize.y : aAnchor < 1.5 ? position.y : aSize.y + position.y;
    vec3 local = vec3(position.x * aSize.x, height, position.z * aSize.z);
    vec3 origin = instanceMatrix[3].xyz;
    vLocal = local;
    vFace = normal;
    vNormalW = normalize(vec3(normal.x * aFacing, normal.y, normal.z * aFacing));
    vWorld = origin + vec3(local.x * aFacing, local.y, local.z * aFacing);
    vSize = aSize;
    vTrait = aTrait;
    vSeam = aSeam;
    vPart = aPart;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  ${AIR}
  uniform float uKind;
  varying vec3 vLocal;
  varying vec3 vFace;
  varying vec3 vNormalW;
  varying vec3 vWorld;
  varying vec3 vSize;
  varying vec2 vTrait;
  varying vec2 vSeam;
  varying float vPart;

  struct Rhythm { vec2 cell; vec2 pane; float lit; };

  Rhythm rhythm() {
    if (uKind < 0.5) return Rhythm(vec2(mix(1.0, 1.65, vTrait.y), mix(2.9, 3.5, vTrait.x)), vec2(0.5, 0.74), 0.34);
    if (uKind < 1.5) return Rhythm(vec2(mix(2.6, 3.8, vTrait.y), 2.9), vec2(0.9, 0.46), 0.46);
    if (uKind < 2.5) return Rhythm(vec2(mix(1.2, 1.6, vTrait.y), 2.2), vec2(0.88, 0.86), 0.52);
    if (uKind < 3.5) return Rhythm(vec2(2.2, 2.6), vec2(0.6, 0.3), 0.14);
    return Rhythm(vec2(mix(1.2, 1.7, vTrait.y), 3.0), vec2(0.56, 0.6), 0.3);
  }

  void main() {
    vec3 normal = normalize(vNormalW);
    vec3 view = normalize(vWorld - cameraPosition);
    bool lengthwise = abs(vFace.x) > 0.5;
    float along = lengthwise ? vLocal.z : vLocal.x;
    float height = vLocal.y;
    float front = step(0.5, vFace.z);

    float tone = mix(0.8, 1.12, vTrait.x);
    vec3 stone = mix(${ink('concrete')}, ${ink('concreteDark')}, step(0.62, fract(vTrait.x * 7.3)));
    vec3 metal = mix(${ink('verdigris')}, ${ink('rust')}, step(0.6, fract(vTrait.x * 3.7)));
    vec3 skin = stone * tone;
    vec3 light = domeLight(normal) + streetLight(vWorld) + boatLight(vWorld, normal);
    // Rain has darkened the lower walls and left faint runs under every ledge.
    float runs = noise2(vec2(along * 2.3 + vTrait.x * 40.0, height * 0.12));
    float damp = mix(0.72, 1.0, smoothstep(0.0, 9.0, height + runs * 5.0));
    // Contact shade stands in for the shadows a sunless sky does not cast.
    float ground = mix(0.42, 1.0, smoothstep(-0.2, 4.2, height));
    vec3 color = skin * light * damp * ground;
    vec3 glow = vec3(0.0);
    int part = int(vPart + 0.5);

    if (part == 0) {
      Rhythm beat = rhythm();
      float base = uKind < 0.5 || uKind > 3.5 ? 3.9 : uKind < 1.5 ? 0.6 : uKind < 2.5 ? 0.5 : max(vSize.y - 5.2, 2.6);
      vec2 grid = vec2(along / beat.cell.x + 0.5, (height - base) / beat.cell.y);
      vec2 cell = floor(grid);
      vec2 inside = fract(grid) - 0.5;
      vec2 blur = fwidth(grid) * 0.75 + 0.004;
      vec2 edge = beat.pane * 0.5;
      vec2 cover = smoothstep(edge + blur, edge - blur, abs(inside));
      float pane = cover.x * cover.y * step(0.0, grid.y);
      float side = lengthwise ? sign(vFace.x) * 3.0 : vFace.z * 7.0;
      float key = hash1(cell + vec2(vTrait.x * 173.0 + side, vTrait.x * 61.0));
      float storey = hash1(vec2(cell.y + side, vTrait.x * 311.0));
      float chance = beat.lit * mix(0.35, 1.65, storey);
      float lit = step(key, chance);
      // Far windows shrink below a pixel; there the wall shows its average instead of sparkle.
      float far = smoothstep(0.35, 0.9, max(blur.x, blur.y));
      float mean = beat.pane.x * beat.pane.y;
      pane = mix(pane, mean, far);
      lit = mix(lit, beat.lit, far);
      vec3 glass = ${ink('smokeGlass')} * 0.5 + skyColor(reflect(view, normal)) * (0.2 + 0.5 * pow(1.0 - abs(dot(view, normal)), 3.0));
      float ceiling = mix(0.62, 1.12, smoothstep(-0.5, 0.45, inside.y));
      float warmth = hash1(cell + vTrait.x * 9.0);
      vec3 room = mix(${ink('amber')} * vec3(0.92, 0.62, 0.42), ${ink('amber')}, warmth) * ceiling * mix(0.34, 1.05, warmth * warmth);
      if (uKind > 1.5 && uKind < 2.5) room = mix(room, ${ink('paper')} * 0.5, 0.35) * 0.8;
      color = mix(color, mix(glass * ground, vec3(0.0), lit), pane);
      glow += room * pane * lit;
    } else if (part == 1) {
      color *= mix(1.0, 1.08, step(0.5, fract(height / 1.2)));
    } else if (part == 2) {
      color = metal * light * ground * mix(0.8, 1.1, runs);
    } else if (part == 3) {
      // The threshold: a lit hall seen through a narrow opening.
      float deep = smoothstep(0.02, 0.13, abs(vLocal.x) / vSize.x);
      vec3 hall = ${ink('amber')} * mix(0.6, 0.2, deep) * mix(1.05, 0.55, height / 3.1);
      vec2 frame = abs(fract(vec2(vLocal.x / 0.62, height / 1.55 + 0.5)) - 0.5);
      float bars = smoothstep(0.02, 0.045, min(frame.x, frame.y));
      color = vec3(0.0);
      glow += hall * mix(0.35, 1.0, bars);
    } else if (part == 4) {
      vec3 wet = skyColor(reflect(view, normal));
      color = mix(${ink('asphalt')} * light, wet, 0.18 + 0.35 * pow(1.0 - abs(dot(view, normal)), 4.0));
    } else if (part == 5) {
      color = vec3(0.0);
      glow += mix(${ink('amber')}, ${ink('lamp')}, 0.4) * 0.42;
    }

    // The seam: one line up the façade. Closed it marks an address, open it is the way in.
    if (front > 0.5 && vSeam.x > 0.001 && part != 4) {
      float x = abs(vLocal.x);
      float pixel = fwidth(vLocal.x);
      float open = vSeam.y;
      float width = max(0.05, pixel * 1.1) + open * mix(0.86, 0.07, smoothstep(2.9, 6.5, height));
      float line = smoothstep(width + pixel, width - pixel * 0.5, x);
      float halo = exp(-x * mix(3.2, 1.3, open)) * mix(0.12, 0.2, open);
      float reach = smoothstep(vSize.y * vSeam.x + 0.4, vSize.y * vSeam.x - 0.4, height);
      // Behind the open seam the light is already set in lines, the way the source will be.
      float row = floor(height / 0.17);
      float indent = 0.1 + 0.16 * floor(hash1(vec2(row, vTrait.x * 57.0)) * 3.0);
      float extent = indent + 0.25 + 0.95 * hash1(vec2(row, vTrait.x * 91.0));
      float at = vLocal.x + width;
      float inked = step(indent, at) * step(at, extent) * step(0.2, hash1(vec2(row, 5.0)))
        * smoothstep(0.52, 0.36, abs(fract(height / 0.17) - 0.5) * 1.6) * step(height, 3.1);
      vec3 room = ${ink('amber')} * mix(0.42, 0.74, smoothstep(0.9, 0.0, x)) + ${ink('lamp')} * inked * 0.5;
      vec3 seam = mix(${ink('amber')} * 1.5, mix(${ink('amber')} * 1.25, room, smoothstep(3.6, 3.0, height)), smoothstep(0.1, 0.6, open));
      color = mix(color, vec3(0.0), line * reach);
      glow = mix(glow, seam, line * reach) + ${ink('amber')} * halo * reach * min(1.0, vSeam.x * 1.4);
    }

    glow *= uLamps;
    vec3 through = throughAir(color + glow, vWorld);
    // Lights carry further through haze than walls do.
    gl_FragColor = graded(through + glow * 0.1);
  }
`;

export interface Buildings extends Layer {
  setSelection(selection: Readonly<SelectionState>): void;
  /** Eases every seam towards its wanted state. */
  update(delta: number, time: number): void;
}

export function createBuildings(layout: CityLayout, shared: SharedUniforms): Buildings {
  const root = new Group();
  const owned: { dispose(): void }[] = [];
  const seamOf = new Map<number, { array: Float32Array; at: number; attribute: InstancedBufferAttribute }>();
  const matrix = new Matrix4();

  for (const kind of Object.keys(KIND_INDEX) as BuildingKind[]) {
    const designs = ARCHITECTURE[kind];
    designs.forEach((design, variant) => {
    const parcels = layout.parcels.filter(
      (parcel) => parcel.kind === kind && Math.floor(((parcel.seed * 13) % 1) * designs.length) === variant,
    );
    if (parcels.length === 0) return;
    const geometry = design();
    const material = new ShaderMaterial({
      side: DoubleSide,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { ...shared, uKind: { value: KIND_INDEX[kind] } },
    });
    const mesh = new InstancedMesh(geometry, material, parcels.length);
    const size = new Float32Array(parcels.length * 3);
    const trait = new Float32Array(parcels.length * 2);
    const facing = new Float32Array(parcels.length);
    const seams = new Float32Array(parcels.length * 2);
    const seamAttribute = new InstancedBufferAttribute(seams, 2).setUsage(DynamicDrawUsage);
    parcels.forEach((parcel, i) => {
      mesh.setMatrixAt(i, matrix.makeTranslation(parcel.x, QUAY_Y, parcel.z));
      size.set([parcel.width, parcel.height, parcel.depth], i * 3);
      trait.set([parcel.seed, parcel.rhythm], i * 2);
      facing[i] = parcel.facing;
      seamOf.set(parcel.index, { array: seams, at: i * 2, attribute: seamAttribute });
    });
    geometry.setAttribute('aSize', new InstancedBufferAttribute(size, 3));
    geometry.setAttribute('aTrait', new InstancedBufferAttribute(trait, 2));
    geometry.setAttribute('aFacing', new InstancedBufferAttribute(facing, 1));
    geometry.setAttribute('aSeam', seamAttribute);
    mesh.frustumCulled = false;
    root.add(mesh);
    owned.push(geometry, material);
    });
  }

  let state: Readonly<SelectionState> = { selected: null, hovered: null, invited: null, seam: 0 };
  const active = new Set<number>();
  const wantedReach = (index: number, time: number): number => {
    if (index === state.selected) return 1;
    if (index === state.hovered) return 0.92;
    if (index === state.invited) return 0.86 + 0.08 * Math.sin(time * 1.7);
    return 0;
  };

  return {
    ...layer(root, ...owned),
    setSelection(next) {
      state = next;
      for (const index of [next.selected, next.hovered, next.invited]) if (index !== null) active.add(index);
    },
    update(delta, time) {
      for (const index of active) {
        const seam = seamOf.get(index);
        if (!seam) {
          active.delete(index);
          continue;
        }
        const { array, at, attribute } = seam;
        const reach = wantedReach(index, time);
        const open = index === state.selected ? state.seam : 0;
        const ease = 1 - Math.exp(-delta * 7);
        array[at] = (array[at] ?? 0) + (reach - (array[at] ?? 0)) * ease;
        array[at + 1] = (array[at + 1] ?? 0) + (open - (array[at + 1] ?? 0)) * ease;
        attribute.needsUpdate = true;
        if (reach === 0 && (array[at] ?? 0) < 0.002) {
          array[at] = 0;
          array[at + 1] = 0;
          active.delete(index);
        }
      }
    },
  };
}
