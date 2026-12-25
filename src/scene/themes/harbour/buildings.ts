import { DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, ShaderMaterial } from 'three';
import type { BuildingKind, CityLayout } from '../../../domain/types.ts';
import { QUAY_Y } from '../../../layout/metrics.ts';
import type { Emphasis } from '../../port.ts';
import type { SelectionState } from '../types.ts';
import { ARCHITECTURE } from './architecture.ts';
import { FACADE } from './facade.ts';
import { layer, type Layer } from './layer.ts';
import { drawNames } from './names.ts';
import { ink } from './palette.ts';
import { AIR, type SharedUniforms } from './shading.ts';

const KIND_INDEX: Readonly<Record<BuildingKind, number>> = { tower: 0, library: 1, workshop: 2, warehouse: 3, group: 4 };

const VERTEX = /* glsl */ `
  attribute float aPart;
  attribute float aAnchor;
  attribute vec3 aSize;
  attribute vec2 aTrait;
  attribute float aFacing;
  /** How much of the seam is drawn, how far it is open, and how far the building steps back for others. */
  attribute vec3 aSeam;
  attribute vec4 aName;
  varying vec4 vName;
  varying vec3 vLocal;
  varying vec3 vFace;
  varying vec3 vNormalW;
  varying vec3 vWorld;
  varying vec3 vSize;
  varying vec2 vTrait;
  varying vec3 vSeam;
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
    vName = aName;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  ${AIR}
  uniform float uKind;
  uniform float uAspect;
  uniform float uHushed;
  varying vec3 vLocal;
  varying vec3 vFace;
  varying vec3 vNormalW;
  varying vec3 vWorld;
  varying vec3 vSize;
  varying vec2 vTrait;
  varying vec3 vSeam;
  varying float vPart;

  varying vec4 vName;
  uniform sampler2D uNames;
  ${FACADE}

  void main() {
    vec3 normal = normalize(vNormalW);
    vec3 view = normalize(vWorld - cameraPosition);
    bool lengthwise = abs(vFace.x) > 0.5;
    float along = lengthwise ? vLocal.z : vLocal.x;
    float height = vLocal.y;
    float front = step(0.5, vFace.z);

    // Metres that one pixel covers on this wall.
    float pixel = max(fwidth(along), fwidth(height)) * 0.75 + 0.002;
    int part = int(vPart + 0.5);
    // A terrace is several houses, each with its own paint.
    float house = uKind > 3.5 && height > 3.9 ? step(0.0, vLocal.x) * 0.31 + step(0.0, vLocal.z) * 0.57 : 0.0;
    float seed = fract(vTrait.x + house);
    vec3 stone = mix(${ink('concrete')}, ${ink('concreteDark')}, 0.3 + 0.4 * step(0.62, fract(seed * 7.3))) * mix(0.8, 1.0, seed);
    vec3 metal = mix(${ink('verdigris')}, ${ink('rust')}, step(0.6, fract(vTrait.x * 3.7)));
    vec2 place = vec2(along, height);
    Wall wall = Wall(stone, noise2(place * 7.0) * 0.003 * smoothstep(0.12, 0.02, pixel));
    if (part == 0) wall = wallAt(place, seed, pixel);

    // Openings of this wall: where the nearest one is, how large, and which room lies behind it.
    Rhythm beat = rhythm();
    // Shops face the street only; the other sides have windows down to the ground.
    if (front < 0.5 && (uKind < 0.5 || uKind > 3.5)) beat.base -= beat.cell.y;
    vec2 grid = vec2(along / beat.cell.x + 0.5, (height - beat.base) / beat.cell.y);
    vec2 cell = floor(grid);
    vec2 inside = (fract(grid) - 0.5) * beat.cell;
    vec2 hold = beat.pane * beat.cell * 0.5;
    float blocked = step(grid.y, 0.0);
    float bay = floor(cell.x / beat.bays);
    float side = lengthwise ? sign(vFace.x) * 3.0 : vFace.z * 7.0;
    float key = hash1(vec2(bay, cell.y) + vec2(seed * 173.0 + side, seed * 61.0));
    float storey = hash1(vec2(cell.y + side, seed * 311.0));
    float lit = step(key, beat.lit * mix(0.35, 1.5, storey));
    vec4 room = vec4((cell.x - bay * beat.bays - (beat.bays - 1.0) * 0.5) * beat.cell.x, 0.0, beat.cell.x * beat.bays, beat.cell.y - 0.25);
    bool street = part == 0 && height < 3.9 && front > 0.5 && (uKind < 0.5 || uKind > 3.5);
    if (street) {
      // The ground floor is a shop, a workshop or a hall, one on each side of the door.
      float from = vSize.x * 0.13 + 0.34;
      float to = vSize.x * (uKind < 0.5 ? 0.43 : 0.5) - 0.3;
      float middle = (from + to) * 0.5 * sign(vLocal.x);
      hold = vec2(max((to - from) * 0.5, 0.1), 1.2);
      inside = vec2(vLocal.x - middle, height - 1.85);
      blocked = 0.0;
      key = hash1(vec2(sign(vLocal.x) * 5.0, seed * 211.0));
      lit = step(key, 0.72);
      room = vec4(0.0, 0.0, hold.x * 2.0 + 0.8, 3.0);
    }
    vec2 over = abs(inside) - hold;
    float outside = max(over.x, over.y);
    float opening = part == 0 ? (1.0 - smoothstep(-pixel, pixel, outside)) * (1.0 - blocked) : 0.0;
    // A stone band frames the opening, and a sill throws a small shade under it.
    float band = part == 0 ? (1.0 - smoothstep(0.1 - pixel, 0.1 + pixel, outside)) * (1.0 - blocked) * smoothstep(0.3, 0.06, pixel) : 0.0;
    float sill = part == 0 ? (1.0 - smoothstep(0.0, pixel * 2.0, abs(inside.y + hold.y + 0.1) - 0.05)) * step(abs(inside.x), hold.x + 0.16) * (1.0 - blocked) * smoothstep(0.2, 0.05, pixel) : 0.0;
    vec3 trim = mix(${ink('concrete')} * 0.95, ${ink('coat')}, step(0.74, fract(seed * 41.0)));
    wall.color = mix(wall.color, trim, max(band * 0.85, sill));
    wall.height = mix(wall.height, 0.02, max(band, sill));
    vec3 relief = embossed(normal, vWorld, wall.height);

    vec3 light = domeLight(relief) + streetLight(vWorld) + boatLight(vWorld, relief);
    // Rain has darkened the lower walls and left faint runs under every sill.
    float runs = noise2(vec2(along * 2.3 + vTrait.x * 40.0, height * 0.12));
    float damp = mix(0.68, 1.0, smoothstep(0.0, 7.0, height + runs * 5.0));
    float drip = noise2(vec2(along * 11.0, height * 0.5 + seed * 9.0));
    damp *= 1.0 - 0.34 * smoothstep(0.45, 0.85, drip) * smoothstep(1.1, 0.0, -inside.y - hold.y) * step(inside.y, -hold.y) * (1.0 - blocked) * step(over.x, 0.1);
    damp *= 1.0 - 0.3 * (1.0 - blocked) * smoothstep(0.32, 0.0, -inside.y - hold.y - 0.15) * step(inside.y, -hold.y - 0.15) * step(over.x, 0.16);
    // Contact shade stands in for the shadows a sunless sky does not cast.
    float ground = mix(0.42, 1.0, smoothstep(-0.2, 4.2, height));
    if (part != 0) damp = 1.0;
    vec3 color = wall.color * light * damp * ground;
    vec3 glow = vec3(0.0);

    // The view as the wall sees it: along, up, and into the house.
    float facing = lengthwise ? vNormalW.x * vFace.x : vNormalW.z * vFace.z;
    vec3 turned = vec3(view.x * facing, view.y, view.z * facing);
    vec3 ray = vec3(lengthwise ? turned.z : turned.x, turned.y, -dot(turned, vFace));
    if (part == 0 && opening > 0.001) {
      vec3 sky = skyColor(reflect(view, normal));
      // Far windows shrink below a pixel; there the wall shows its average instead of sparkle, and nobody looks into the rooms.
      float far = street ? 0.0 : smoothstep(0.22, 0.6, pixel / beat.cell.x);
      Opening seen = Opening(vec3(0.0), vec3(0.0), 0.0);
      if (pixel < 0.16) seen = openingAt(inside, ray, hold, room, key, lit, pixel, trim * light * ground, sky);
      else seen.matte = sky * 0.2 + ${ink('smokeGlass')} * 0.14;
      float mean = beat.pane.x * beat.pane.y;
      vec3 average = vec3(0.8, 0.43, 0.17) * 0.62;
      vec3 matte = mix(seen.matte, sky * 0.2, far);
      vec3 emitted = mix(seen.glow, average * mix(lit, beat.lit, far), smoothstep(0.02, 0.16, pixel));
      float cover = mix(opening, mean, far);
      color = mix(color, matte, cover);
      glow += emitted * cover;
    }
    if (part == 1) {
      color *= mix(1.0, 1.08, step(0.5, fract(height / 1.2)));
    } else if (part == 8) {
      // The name over the door is the name of the file.
      float wide = min(4.4, vSize.x * (uKind < 0.5 ? 0.92 : 0.58));
      vec2 at = vec2(vLocal.x / wide, (height - 3.58) / (wide * vName.w / max(vName.z, 1e-4) * uAspect)) + 0.5;
      vec2 clear = step(abs(at - 0.5), vec2(0.495));
      float letter = vName.z > 0.0 ? texture2D(uNames, vName.xy + clamp(at, 0.0, 1.0) * vName.zw).r * clear.x * clear.y : 0.0;
      color = ${ink('smokeGlass')} * 0.7 * light;
      glow += (${ink('paper')} * vec3(1.0, 0.9, 0.76) * letter * 0.8 + ${ink('lamp')} * 0.02);
    } else if (part == 2) {
      color = metal * light * ground * mix(0.8, 1.1, runs);
    } else if (part == 3) {
      // The threshold: two glazed leaves, a light above them, and a lit hall behind.
      float half1 = vSize.x * 0.13;
      float leaf = min(half1, 1.2);
      float x = abs(vLocal.x);
      float seam1 = min(min(x, abs(x - leaf)), min(abs(height - 2.36), half1 - x + 0.02));
      float bars = smoothstep(0.05 + pixel, 0.045, seam1);
      bars = max(bars, smoothstep(0.022 + pixel, 0.018, min(abs(height - 1.62), abs(x - leaf * 0.5) + step(height, 2.36))));
      float board = step(height, 0.82) * step(x, leaf);
      vec2 inset = abs(vec2(x - leaf * 0.5, height - 0.45)) - vec2(leaf * 0.5 - 0.17, 0.24);
      float raised = smoothstep(0.02 + pixel, 0.0, abs(max(inset.x, inset.y)));
      vec3 hall = roomAt(vec2(vLocal.x, height - 1.62), ray, vec2(half1 * 2.0 + 2.4, 3.3), fract(seed * 77.0)) * 1.15 + ${ink('amber')} * 0.16;
      vec3 oak = mix(vec3(0.05, 0.1, 0.11), vec3(0.15, 0.055, 0.035), step(0.5, fract(seed * 13.0)));
      float solid = max(bars, board);
      float brass = smoothstep(0.03 + pixel, 0.02, abs(x - 0.13)) * smoothstep(0.16, 0.14, abs(height - 1.12));
      color = mix(vec3(0.0), oak * (light * 1.2 + ${ink('lamp')} * 0.1 * uLamps) * (1.0 - 0.4 * raised), solid);
      color = mix(color, vec3(0.5, 0.34, 0.14) * (light + 0.25), brass);
      glow += hall * (1.0 - solid) * (1.0 - brass);
    } else if (part == 4) {
      vec3 wet = skyColor(reflect(view, normal));
      color = mix(${ink('asphalt')} * light, wet, 0.18 + 0.35 * pow(1.0 - abs(dot(view, normal)), 4.0));
    } else if (part == 5) {
      color = vec3(0.0);
      glow += mix(${ink('amber')}, ${ink('lamp')}, 0.4) * 0.42;
    }

    // The seam: one line up the façade. Closed it marks an address, open it is the way in.
    if (front > 0.5 && vSeam.x > 0.001 && part != 4 && part != 8 && !(part == 2 && height < 4.0)) {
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

    glow *= uLamps * mix(1.0 / uHushed, 0.3, vSeam.z);
    color *= 1.0 - 0.45 * vSeam.z;
    vec3 through = throughAir(color + glow, vWorld);
    // Lights carry further through haze than walls do.
    gl_FragColor = graded(through + glow * 0.1);
  }
`;

export interface Buildings extends Layer {
  setSelection(selection: Readonly<SelectionState>): void;
  setEmphasis(emphasis: Emphasis | null): void;
  /** Eases every seam towards its wanted state. */
  update(delta: number, time: number): void;
}

export function createBuildings(layout: CityLayout, shared: SharedUniforms): Buildings {
  const root = new Group();
  const owned: { dispose(): void }[] = [];
  const seamOf = new Map<number, { array: Float32Array; at: number; attribute: InstancedBufferAttribute }>();
  const matrix = new Matrix4();
  const names = drawNames(layout.parcels);
  owned.push(names.texture);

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
      uniforms: { ...shared, uKind: { value: KIND_INDEX[kind] }, uNames: { value: names.texture }, uAspect: { value: names.aspect } },
    });
    const mesh = new InstancedMesh(geometry, material, parcels.length);
    const size = new Float32Array(parcels.length * 3);
    const trait = new Float32Array(parcels.length * 2);
    const facing = new Float32Array(parcels.length);
    const plates = new Float32Array(parcels.length * 4);
    const seams = new Float32Array(parcels.length * 3);
    const seamAttribute = new InstancedBufferAttribute(seams, 3).setUsage(DynamicDrawUsage);
    parcels.forEach((parcel, i) => {
      mesh.setMatrixAt(i, matrix.makeTranslation(parcel.x, QUAY_Y, parcel.z));
      size.set([parcel.width, parcel.height, parcel.depth], i * 3);
      trait.set([parcel.seed, parcel.rhythm], i * 2);
      facing[i] = parcel.facing;
      names.place(parcel).toArray(plates, i * 4);
      seamOf.set(parcel.index, { array: seams, at: i * 3, attribute: seamAttribute });
    });
    geometry.setAttribute('aSize', new InstancedBufferAttribute(size, 3));
    geometry.setAttribute('aTrait', new InstancedBufferAttribute(trait, 2));
    geometry.setAttribute('aFacing', new InstancedBufferAttribute(facing, 1));
    geometry.setAttribute('aSeam', seamAttribute);
    geometry.setAttribute('aName', new InstancedBufferAttribute(plates, 4));
    mesh.frustumCulled = false;
    root.add(mesh);
    owned.push(geometry, material);
    });
  }

  let state: Readonly<SelectionState> = { selected: null, hovered: null, invited: null, seam: 0 };
  let answer: Emphasis | null = null;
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
    setEmphasis(next) {
      answer = next;
      for (const index of seamOf.keys()) active.add(index);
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
        const quiet = answer && !answer.focus.has(index) && !answer.around.has(index) && index !== state.selected ? 1 : 0;
        array[at + 2] = (array[at + 2] ?? 0) + (quiet - (array[at + 2] ?? 0)) * (1 - Math.exp(-delta * 3));
        attribute.needsUpdate = true;
        if (reach === 0 && (array[at] ?? 0) < 0.002 && Math.abs((array[at + 2] ?? 0) - quiet) < 0.004) {
          array.set([0, 0, quiet], at);
          active.delete(index);
        }
      }
    },
  };
}
