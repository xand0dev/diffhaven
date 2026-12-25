import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry } from 'three';
import type { CityLayout } from '../../../domain/types.ts';
import { QUAY_Y } from '../../../layout/metrics.ts';
import { layer, type Layer } from '../harbour/layer.ts';
import { drawNames } from '../harbour/names.ts';
import { DIGITS, ink, LIGHT, type SharedUniforms } from './light.ts';

/** Nothing, with a little light behind the city, and digits that fall far away. */
export function createVoid(shared: SharedUniforms): Layer {
  const geometry = new SphereGeometry(4600, 24, 16);
  const material = new ShaderMaterial({
    defines: { ALOFT: '' },
    side: BackSide,
    depthWrite: false,
    uniforms: shared,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = (projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0)).xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      ${LIGHT}
      ${DIGITS}
      uniform float uDigits;
      varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        vec3 color = emptiness(dir);
        // The disc is a picture of squares. Its lower half has begun to fall apart.
        vec3 right = normalize(vec3(-uKey.z, 0.0, uKey.x));
        vec3 above = cross(right, uKey);
        above *= sign(above.y);
        float ahead = dot(dir, uKey);
        if (ahead > 0.9) {
          vec2 spot = vec2(dot(dir, right), dot(dir, above)) / ahead / 0.0155;
          vec2 cell = floor(spot) + 0.5;
          vec2 edge = 0.5 - abs(fract(spot) - 0.5);
          float whole = step(length(cell), 7.6);
          float loose = smoothstep(2.0, -7.0, cell.y);
          float there = step(loose * 0.62, hash1(cell + 40.0));
          float strayed = step(length(cell), 11.0) * step(cell.y, -3.0) * step(0.9, hash1(cell + 90.0));
          float tile = smoothstep(0.03, 0.09, min(edge.x, edge.y));
          color += uDisc * max(whole * there, strayed * 0.6) * tile * (0.72 + 0.28 * hash1(cell));
        }
        // Columns of digits on the inside of a drum around the city.
        vec2 at = vec2(atan(dir.z, dir.x) / 6.2831853 * 150.0, dir.y / max(length(dir.xz), 0.05) * 30.0);
        float column = floor(at.x);
        float chance = hash1(vec2(column, 4.0));
        if (chance < uDigits * 0.55 && at.y > 0.4 && at.y < 34.0) {
          float pace = 1.4 + 2.6 * hash1(vec2(column, 9.0));
          float length1 = 7.0 + 9.0 * hash1(vec2(column, 2.0));
          float span = 34.0 + length1;
          float head = 34.0 - mod(uTime * pace + chance * 400.0, span);
          float row = floor(at.y);
          float behind = row - floor(head);
          if (behind >= 0.0 && behind < length1) {
            float turn = floor(uTime * 1.5 + hash1(vec2(column, row)) * 9.0);
            float cut = digit(vec2(fract(at.x), fract(at.y)) * vec2(1.7, 1.35) - vec2(0.35, 0.17), hash1(vec2(column + turn, row)) > 0.5);
            float fade = 1.0 - behind / length1;
            vec3 tint = behind < 1.0 ? ${ink('red')} * 1.3 : behind < 3.0 ? vec3(0.75, 0.3, 0.3) * 0.6 : ${ink('silver')} * 0.3;
            color += tint * cut * fade * fade * smoothstep(0.0, 3.0, at.y);
          }
        }
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return layer(mesh, geometry, material);
}

const COLUMNS = 340;
const [REACH, CEILING] = [120, 46];

/** Digits that rain between the houses. */
export function createDigitRain(shared: SharedUniforms): Layer {
  const quad = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(quad.getIndex());
  geometry.setAttribute('position', quad.getAttribute('position'));
  geometry.instanceCount = COLUMNS;
  const material = new ShaderMaterial({
    uniforms: shared,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uDigits;
      varying vec2 vAt;
      varying float vChance;
      varying float vRows;
      varying float vStrength;
      float chance1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
      void main() {
        float id = float(gl_InstanceID);
        float chance = chance1(id + 1.0);
        // The rain goes with the visitor, but every column stays where it falls.
        vec2 home = vec2(chance1(id + 7.0), chance1(id + 13.0)) * ${(REACH * 2).toFixed(1)};
        vec2 place = mod(home - cameraPosition.xz, ${(REACH * 2).toFixed(1)}) - ${REACH.toFixed(1)} + cameraPosition.xz;
        float rows = 8.0 + floor(chance * 11.0);
        float size = 0.52 + 0.3 * chance1(id + 29.0);
        float tall = rows * size;
        float pace = 5.0 + 8.0 * chance1(id + 3.0);
        float foot = ${CEILING.toFixed(1)} - mod(uTime * pace + chance * 900.0, ${CEILING.toFixed(1)} + tall);
        vec2 off = place - cameraPosition.xz;
        float away = length(off);
        vec2 aside = vec2(-off.y, off.x) / max(away, 0.1);
        vec3 p = vec3(place.x, foot + (position.y + 0.5) * tall, place.y);
        p.xz += aside * position.x * size * 0.72;
        vAt = vec2(0.5 - position.x, (position.y + 0.5) * rows);
        vChance = chance;
        vRows = rows;
        vStrength = step(id, uDigits * ${COLUMNS.toFixed(1)}) * smoothstep(7.0, 16.0, away) * smoothstep(${REACH.toFixed(1)}, ${(REACH * 0.6).toFixed(1)}, away);
        gl_Position = vStrength <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${LIGHT}
      ${DIGITS}
      varying vec2 vAt;
      varying float vChance;
      varying float vRows;
      varying float vStrength;
      void main() {
        float row = floor(vAt.y);
        float turn = floor(uTime * 2.0 + hash1(vec2(row, vChance * 77.0)) * 9.0);
        float cut = digit(vec2(vAt.x, fract(vAt.y)) * vec2(1.25, 1.3) - vec2(0.125, 0.15), hash1(vec2(turn + row * 3.0, vChance * 531.0)) > 0.5);
        float fade = 1.0 - row / vRows;
        vec3 tint = row < 1.0 ? ${ink('red')} * 2.4 : row < 3.0 ? vec3(0.9, 0.42, 0.42) * 0.8 : ${ink('silver')} * 0.42;
        gl_FragColor = vec4(tint * cut * fade * fade * vStrength, 1.0);
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return layer(mesh, geometry, material, quad);
}

/** Black plates with the name of each file over its door, as on a rack of machines. */
export function createSigns({ parcels }: CityLayout, shared: SharedUniforms): Layer {
  const names = drawNames(parcels, '400 1em "Commit Mono", ui-monospace, monospace');
  const geometry = new InstancedBufferGeometry();
  const corners = new BufferGeometry();
  corners.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  geometry.setAttribute('position', corners.getAttribute('position'));
  geometry.setAttribute('aPlace', new InstancedBufferAttribute(new Float32Array(parcels.flatMap(({ x, z, depth, facing }) => [x, QUAY_Y + 3.7, z + (depth / 2 + 0.1) * facing, facing])), 4));
  geometry.setAttribute('aWidth', new InstancedBufferAttribute(new Float32Array(parcels.map(({ width }) => Math.min(width * 0.9, 6.4))), 1));
  geometry.setAttribute('aName', new InstancedBufferAttribute(new Float32Array(parcels.flatMap((parcel) => names.place(parcel).toArray())), 4));
  geometry.instanceCount = parcels.length;
  const material = new ShaderMaterial({
    uniforms: { ...shared, uNames: { value: names.texture } },
    vertexShader: /* glsl */ `
      attribute vec4 aPlace;
      attribute float aWidth;
      attribute vec4 aName;
      varying vec2 vAt;
      varying vec4 vName;
      varying vec3 vWorld;
      varying vec2 vSize;
      void main() {
        vSize = vec2(aWidth, aWidth / 7.2);
        vec2 p = position.xy * vSize * step(0.0001, aName.z);
        vWorld = aPlace.xyz + vec3(p.x * aPlace.w, p.y, 0.0);
        vAt = position.xy + 0.5;
        vName = aName;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${LIGHT}
      uniform sampler2D uNames;
      varying vec2 vAt;
      varying vec4 vName;
      varying vec3 vWorld;
      varying vec2 vSize;
      void main() {
        vec2 edge = (0.5 - abs(vAt - 0.5)) * vSize;
        float pixel = length(fwidth(vAt * vSize)) * 0.6;
        float frame = smoothstep(0.03 + pixel, 0.02, min(edge.x, edge.y));
        vec2 at = clamp((vAt - 0.5) * vec2(1.06, 1.12) + 0.5, 0.0, 1.0);
        float letter = texture2D(uNames, vName.xy + at * vName.zw).r;
        vec3 color = mix(${ink('pit')} * 0.5, ${ink('steel')} * 0.55, frame) + ${ink('paper')} * letter * 0.95;
        gl_FragColor = vec4(sunk(color, vWorld), 1.0);
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return layer(mesh, geometry, material, corners, names.texture);
}
