import { DoubleSide, Group, InstancedBufferAttribute, Matrix4, ShaderMaterial } from 'three';
import type { BuildingKind, CityLayout, Parcel } from '../../../domain/types.ts';
import { QUAY_Y } from '../../../layout/metrics.ts';
import type { Emphasis } from '../../port.ts';
import { layer, type Layer } from '../harbour/layer.ts';
import { drawNames } from '../harbour/names.ts';
import { Flock, type Sight } from '../flock.ts';
import { Seams, type Shown } from '../seams.ts';
import type { SelectionState } from '../types.ts';
import { DESIGNS, designOf, DOOR, SIGN, storeysOf, WALL } from './architecture.ts';
import { DAYLIGHT, type SunUniforms } from './daylight.ts';
import { FACADE } from './facade.ts';
import { balconiesOf } from './homes.ts';
import { ink } from './palette.ts';
import { casting, crowdOf, type Solid } from './shadows.ts';

const KIND_INDEX: Readonly<Record<BuildingKind, number>> = { tower: 0, library: 1, workshop: 2, warehouse: 3, group: 4 };

const VERTEX = /* glsl */ `
  attribute float aPart;
  attribute float aAnchor;
  attribute vec3 aSize;
  /** The colour family of the quarter, and behind the point the number that belongs to the house alone. */
  attribute float aSeed;
  /** How many storeys, how high one is, where a lower part of the house ends, and which windows have a balcony. */
  attribute vec4 aGrid;
  attribute float aFacing;
  attribute vec3 aSeam;
  attribute vec4 aName;
  varying vec4 vName;
  varying vec3 vLocal;
  varying vec3 vFace;
  varying vec3 vNormalW;
  varying vec3 vWorld;
  varying vec3 vSize;
  varying float vSeed;
  varying float vTone;
  varying vec4 vGrid;
  varying vec3 vSeam;
  varying float vPart;
  varying float vFacing;
  void main() {
    float height = aAnchor < 0.5 ? position.y * aSize.y : aAnchor < 1.5 ? position.y : aAnchor < 2.5 ? aSize.y + position.y : aGrid.z + position.y;
    vec3 local = vec3(position.x * aSize.x, height, position.z * aSize.z);
    vec3 turned = normalize(normal / vec3(aSize.x, aAnchor < 0.5 ? aSize.y : 1.0, aSize.z));
    vLocal = local;
    vFace = turned;
    vNormalW = vec3(turned.x * aFacing, turned.y, turned.z * aFacing);
    vWorld = instanceMatrix[3].xyz + vec3(local.x * aFacing, local.y, local.z * aFacing);
    vSize = aSize;
    vSeed = fract(aSeed);
    vTone = floor(aSeed);
    vGrid = aGrid;
    vSeam = aSeam;
    vPart = aPart;
    vName = aName;
    vFacing = aFacing;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  ${DAYLIGHT}
  uniform float uKind;
  uniform int uDesign;
  uniform float uAspect;
  uniform sampler2D uNames;
  varying float vTone;
  varying vec3 vLocal;
  varying vec3 vFace;
  varying vec3 vNormalW;
  varying vec3 vWorld;
  varying vec3 vSize;
  varying float vSeed;
  varying vec4 vGrid;
  varying vec3 vSeam;
  varying float vPart;
  varying float vFacing;
  varying vec4 vName;
  ${FACADE}

  /** Two leaves of an old door. Open, they show a page: the lines behind them are set the way the source will be. */
  Skin doorAt(vec2 at, float seed, float open, vec3 ray, float pixel) {
    Skin skin = Skin(vec3(0.0), 0.0, 1.0, 1.0, 0.0, vec3(0.0));
    float wide = vSize.x * ${DOOR.toFixed(3)};
    float high = 2.42;
    float x = abs(at.x);
    float soft = pixel + 0.003;
    vec3 stone = mix(${ink('limestone')}, ${ink('sandstone')}, 0.2 + 0.4 * noise2(at * 3.0)) * (0.8 + 0.22 * noise2(at * 11.0));
    float leaf = min(wide - 0.17, 1.02);
    float arch = at.y > high ? length(vec2(at.x / leaf, (at.y - high) / 0.52)) - 1.0 : x / leaf - 1.0;
    float hole = 1.0 - smoothstep(-soft / leaf, soft / leaf, arch);
    skin.color = stone;
    skin.height = 0.03;
    vec3 paint = shutterOf(fract(seed * 5.31 + 0.42)) * (0.72 + 0.3 * noise2(vec2(at.x * 30.0, at.y * 1.2)));
    vec2 panel = abs(vec2(abs(x - leaf * 0.5), abs(fract((at.y - 0.12) / 0.78) - 0.5) * 0.78)) - vec2(leaf * 0.5 - 0.12, 0.29);
    float raised = 1.0 - smoothstep(0.0, 0.03 + pixel, abs(max(panel.x, panel.y)));
    float gap = 1.0 - smoothstep(0.006, 0.01 + soft, x);
    vec3 wood = paint * (1.0 - 0.45 * raised) * (1.0 - 0.8 * gap);
    float knob = 1.0 - smoothstep(0.045, 0.05 + soft, length(vec2(x - 0.13, at.y - 1.12)));
    wood = mix(wood, vec3(0.62, 0.42, 0.16), knob);
    vec2 fan = vec2(at.x, at.y - high);
    float bars = min(abs(fan.y), abs(sin(atan(fan.x, fan.y + 0.02) * 3.5)) * length(fan) * 0.28);
    vec3 glass = mix(vec3(0.045, 0.05, 0.055), ${ink('iron')}, 1.0 - smoothstep(0.018, 0.02 + soft, bars));
    vec3 shut = at.y > high ? glass : wood;
    // The page. Its light grows as the door opens.
    float row = floor(at.y / 0.17);
    float indent = 0.12 + 0.17 * floor(hash1(vec2(row, seed * 57.0)) * 3.0);
    float extent = indent + 0.25 + 0.95 * hash1(vec2(row, seed * 91.0));
    float along = at.x * vFacing * vFacing + leaf;
    float inked = step(indent, along) * step(along, extent) * step(0.2, hash1(vec2(row, 5.0))) * smoothstep(0.3, 0.2, abs(fract(at.y / 0.17) - 0.5));
    vec3 page = mix(${ink('linen')} * 0.95, mix(${ink('ink')}, ${ink('bloom')}, step(0.8, hash1(vec2(row, seed * 7.0)))), inked * 0.85);
    float gone = leaf * open * 0.94;
    float apart = smoothstep(-soft, soft, gone - x) * step(0.01, open) * step(at.y, high);
    skin.color = mix(skin.color, shut, hole);
    skin.height = mix(skin.height, -0.05 + 0.012 * raised * step(at.y, high), hole);
    skin.color = mix(skin.color, page, hole * apart);
    skin.glow = page * 0.5 * hole * apart;
    skin.open = mix(1.0, 0.75, hole);
    return skin;
  }

  void main() {
    vec3 normal = normalize(vNormalW);
    vec3 view = normalize(vWorld - cameraPosition);
    bool end = abs(vFace.x) > 0.5;
    float along = end ? vLocal.z : vLocal.x;
    float height = vLocal.y;
    vec2 at = vec2(along, height);
    float pixel = max(fwidth(along), fwidth(height)) * 0.75 + 0.002;
    int part = int(vPart + 0.5);
    float cell = uKind > 3.5 ? floor(clamp((vLocal.x - vFace.x * 0.01) / vSize.x + 0.5, 0.0, 0.9999) * 4.0) : 0.0;
    float seed = fract(vSeed + cell * 0.277);
    float side = end ? 1.0 + step(0.0, vFace.x) : vFace.z > 0.0 ? 0.0 : 3.0;
    bool front = side < 0.5;
    vec3 across = end ? vec3(0.0, 0.0, vFacing) : vec3(vFacing, 0.0, 0.0);
    vec3 ray = vec3(dot(view, across), view.y, -dot(view, normal));
    vec3 sun = vec3(dot(uKey, across), uKey.y, dot(uKey, normal));

    Skin skin = Skin(${ink('limestone')} * 0.8, 0.0, 1.0, 1.0, 0.0, vec3(0.0));
    if (part == ${WALL.wall}) {
      skin = wallAt(at, seed, side, end, front, ray, sun, pixel, heavens(reflect(view, normal)));
    } else if (part == ${WALL.plain}) {
      skin.color = plasterAt(at, seed, pixel, 0.7, skin.height);
    } else if (part == ${WALL.trim}) {
      skin.color = mix(${ink('limestone')}, ${ink('sandstone')}, 0.12 + 0.3 * noise2(at * 2.0 + seed * 9.0)) * (0.82 + 0.2 * layers(at * 6.0));
      if (family() == 1 || (uKind > 2.5 && uKind < 3.5)) skin.color = ${ink('limewash')} * 0.94;
      else if (family() == 4) skin.color = mix(skin.color, ${ink('chalk')} * 0.92, 0.7);
      else if (family() == 3 && height < 1.0) skin.color = ${ink('lava')} * 1.3;
    } else if (part == ${WALL.stone}) {
      skin.color = stoneAt(at, pixel, skin.height);
    } else if (part == ${WALL.door}) {
      skin = doorAt(at, seed, vSeam.y, ray, pixel);
    } else if (part == ${WALL.sign}) {
      // A plate of majolica with the name of the file in cobalt.
      float wide = vSize.x * (uKind < 0.5 ? 0.31 : uKind < 1.5 ? 0.245 : uKind > 3.5 ? 0.235 : 0.29);
      vec2 on = vec2(vLocal.x / wide * 0.5 + 0.5, (height - ${SIGN[0].toFixed(2)}) / ${(SIGN[1] - SIGN[0]).toFixed(2)});
      float tall = 2.0 * wide * vName.w / max(vName.z, 1e-4) * uAspect;
      vec2 text = vec2((on.x - 0.5) * 1.09 + 0.5, (height - ${((SIGN[0] + SIGN[1]) / 2).toFixed(3)}) / tall * 1.09 + 0.5);
      vec2 clear = step(abs(text - 0.5), vec2(0.495));
      float letter = vName.z > 0.0 ? texture2D(uNames, vName.xy + clamp(text, 0.0, 1.0) * vName.zw).r * clear.x * clear.y : 0.0;
      vec2 border = vec2(min(on.x, 1.0 - on.x) * 2.0 * wide, min(on.y, 1.0 - on.y) * ${(SIGN[1] - SIGN[0]).toFixed(2)});
      float line = min(border.x, border.y);
      float rim = smoothstep(0.012, 0.012 + pixel, line) * (1.0 - smoothstep(0.03, 0.03 + pixel, line));
      vec3 glaze = ${ink('majolica')} * (0.88 + 0.1 * noise2(at * 2.0));
      skin.color = mix(glaze, ${ink('cobalt')}, clamp(letter * 1.1 + rim * 0.8, 0.0, 1.0));
      skin.gloss = 0.5;
    } else if (part == ${WALL.floor}) {
      vec2 tile = masonry(vLocal.xz, vec2(0.32, 0.32), 0.012, pixel);
      skin.color = mix(${ink('terracotta')}, ${ink('tilePale')}, 0.25 + 0.5 * tile.y) * (0.7 + 0.24 * layers(vLocal.xz * 0.8)) * (1.0 - 0.4 * tile.x);
    } else if (part == ${WALL.tiles}) {
      vec2 down = normalize(vFace.xz + 1e-5);
      skin = tilesAt(vec2(dot(vLocal.xz, vec2(-down.y, down.x)), dot(vLocal.xz, down) / max(abs(vFace.y), 0.2)), seed, length(fwidth(vLocal)) * 0.5 + 0.002);
    } else if (part == ${WALL.dome}) {
      float worn = layers(vec2(atan(vFace.x, vFace.z) * 3.0, height * 1.4) + seed * 9.0);
      skin.color = mix(${ink('dome')}, ${ink('coral')}, 0.2 + 0.6 * smoothstep(0.35, 0.75, worn)) * (0.8 + 0.24 * noise2(at * 3.0));
      if (family() == 1) skin.color = mix(${ink('chalk')}, ${ink('limewash')}, worn) * 0.94;
      else if (family() > 1) {
        // Glazed tiles like the scales of a fish, in stripes.
        float around = atan(vFace.x, vFace.z) * 5.093;
        vec2 scale = vec2(around * 4.0, height * 3.4);
        scale.x += mod(floor(scale.y), 2.0) * 0.5;
        float lit = 0.72 + 0.36 * smoothstep(0.1, 0.7, fract(scale.y)) * (1.0 - abs(fract(scale.x) - 0.5));
        vec3 light1 = family() == 2 ? ${ink('honey')} : family() == 3 ? ${ink('lemon')} * 0.9 : ${ink('majolica')} * 0.9;
        vec3 deep = family() == 2 ? ${ink('shutterOlive')} : family() == 3 ? ${ink('shutterGreen')} : ${ink('cobalt')};
        skin.color = mix(deep, light1, step(0.5, fract(around * 0.5 + floor(height * 1.7) * 0.25))) * mix(0.92, lit, smoothstep(0.12, 0.03, pixel));
        skin.gloss = 0.3;
      }
    } else if (part == ${WALL.wood}) {
      skin.color = mix(${ink('wood')}, ${ink('bleached')}, 0.4 + 0.4 * noise2(vec2(vLocal.x + vLocal.z, height) * vec2(9.0, 2.0)));
    } else if (part == ${WALL.iron}) {
      skin.color = ${ink('iron')};
      skin.gloss = 0.1;
    } else if (part == ${WALL.eaves}) {
      // Rafters under the edge of the roof.
      float run = abs(vFace.y) > 0.5 ? (abs(vLocal.x) / vSize.x > abs(vLocal.z) / vSize.z ? vLocal.z : vLocal.x) : along;
      float rafter = smoothstep(0.1 + pixel, 0.1, abs(fract(run / 0.52) - 0.5) * 0.52);
      skin.color = mix(${ink('tilePale')} * 0.55, ${ink('wood')} * 0.75, rafter * step(0.5, abs(vFace.y)));
      if (abs(vFace.y) < 0.5) skin.color = mix(${ink('tile')} * 0.8, ${ink('tilePale')} * 0.9, step(0.5, fract(along / 0.22)) * smoothstep(0.1, 0.03, pixel));
    } else if (part == ${WALL.gate}) {
      // The large door of a boat shed, planked and striped by the salt.
      float plank = fract(vLocal.x / 0.21);
      float joint = smoothstep(0.03 + pixel * 3.0, 0.0, min(plank, 1.0 - plank)) * smoothstep(0.06, 0.015, pixel);
      vec3 paint = shutterOf(fract(seed * 5.31 + step(0.0, vLocal.x) * 0.37));
      float brace = 1.0 - smoothstep(0.07, 0.075 + pixel, min(abs(height - 0.5), abs(height - 2.6)));
      skin.color = mix(paint * (0.7 + 0.4 * noise2(vec2(vLocal.x * 30.0, height * 1.1))), ${ink('bleached')} * 0.7, 0.16 + 0.3 * smoothstep(0.5, 0.8, noise2(at * vec2(7.0, 1.5)))) * (1.0 - 0.6 * joint);
      skin.height = -0.012 * joint + brace * 0.03;
      skin.open = 0.9;
    }
    // Under the eaves and close to the ground less of the sky is seen.
    if (abs(vFace.y) < 0.5 && part != ${WALL.sign}) skin.open *= mix(0.62, 1.0, smoothstep(-0.1, 1.1, height));

    vec3 relief = embossed(normal, vWorld, skin.height);
    vec3 color = skin.color * (shade(vWorld, relief) * skin.open + uLight * sunAt(vWorld, relief) * skin.sun);
    vec3 glow = skin.glow;
    if (part == ${WALL.sign} || part == ${WALL.iron} || part == ${WALL.dome}) color += heavens(reflect(view, normal)) * skin.gloss * (0.05 + 0.6 * pow(1.0 - clamp(ray.z, 0.0, 1.0), 4.0));
    // A house that does not answer the question fades, as if the sun had bleached it for a century.
    // An answer is a map. Whoever has come down to the water sees the houses as they are.
    float faded = vSeam.z * smoothstep(45.0, 110.0, distance(cameraPosition, vWorld));
    float grey = dot(color, vec3(0.3, 0.55, 0.15));
    color = mix(color, vec3(grey) * vec3(1.02, 1.0, 0.96) * 0.7 + 0.12, faded * 0.78);
    gl_FragColor = graded(throughAir(color + glow * (1.0 - faded * 0.7), vWorld));
  }
`;

export interface Buildings extends Layer {
  readonly solids: readonly Solid[];
  setSelection(selection: Readonly<SelectionState>): void;
  setEmphasis(emphasis: Emphasis | null): void;
  /** Every building with a mark of a choice on it. */
  shown(): Iterable<Shown>;
  update(delta: number, time: number): void;
  /** Draws those in view. */
  choose(detail: number): void;
}

/** Letters like those painted on tiles in the streets of Palermo. */
const FACE = '600 1em "Familjen Grotesk Variable", system-ui, sans-serif';

export function createBuildings(layout: CityLayout, sight: Sight, shared: SunUniforms): Buildings {
  const root = new Group();
  const owned: { dispose(): void }[] = [];
  const solids: Solid[] = [];
  const seams = new Seams();
  const flocks: Flock[] = [];
  const matrix = new Matrix4();
  const names = drawNames(layout.parcels, FACE);
  owned.push(names.texture);

  DESIGNS.forEach((design, number) => {
    const parcels = sight.sorted(layout.parcels.filter((parcel) => designOf(parcel) === design));
    const [first] = parcels;
    if (!first) return;
    const geometry = design.build();
    const material = new ShaderMaterial({
      side: DoubleSide, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      uniforms: {
        ...shared, uKind: { value: KIND_INDEX[first.kind] }, uDesign: { value: number }, uNames: { value: names.texture }, uAspect: { value: names.aspect },
      },
    });
    const own: Record<string, InstancedBufferAttribute> = { aSeam: seams.attribute(parcels.map(({ index }) => index)) };
    const give = (name: string, size: number, values: (parcel: Parcel) => readonly number[]) => {
      own[name] = new InstancedBufferAttribute(new Float32Array(parcels.flatMap((parcel) => [...values(parcel)])), size);
    };
    give('aSize', 3, ({ width, height, depth }) => [width, height, depth]);
    give('aSeed', 1, ({ seed, tone }) => [tone + Math.min(seed, 0.9999)]);
    give('aFacing', 1, ({ facing }) => [facing]);
    give('aName', 4, (parcel) => names.place(parcel).toArray());
    give('aGrid', 4, (parcel) => {
      const { count, high, step } = storeysOf(parcel, design);
      return [count, high, step, balconiesOf(parcel).mask];
    });
    const matrices = new Float32Array(parcels.length * 16);
    parcels.forEach((parcel, i) => matrix.makeTranslation(parcel.x, QUAY_Y, parcel.z).toArray(matrices, i * 16));
    const flock = new Flock(sight, { fine: geometry, material, places: parcels, matrices, own });
    root.add(...flock.meshes);
    flocks.push(flock);
    solids.push(crowdOf(flock, casting(material), Math.max(...parcels.map(({ width, height, depth }) => Math.hypot(width, height, depth)))));
    owned.push(flock, material);
  });

  return {
    ...layer(root, ...owned),
    solids,
    setSelection: (selection) => seams.select(selection),
    setEmphasis: (emphasis) => seams.emphasise(emphasis),
    shown: () => seams.shown(),
    update: (delta, time) => seams.update(delta, time),
    choose: (detail) => flocks.forEach((flock) => flock.update(detail)),
  };
}
