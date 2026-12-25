import type { IUniform } from 'three';
import { TOOLS, type SharedUniforms } from '../harbour/shading.ts';
import { HOUR } from './hours.ts';
import { OPEN } from './openness.ts';
import { SUNLIT } from './shadows.ts';

/** What the southern materials share. The names that the harbour knows keep their meaning, so its sea, wake and mirror work here. */
export interface SunUniforms extends SharedUniforms {
  uOpen: IUniform;
  uSunny: IUniform;
}

/** The blue of the air, without clouds. It needs nothing but the hour. */
export const SKY = /* glsl */ `
  vec3 skyColor(vec3 dir) {
    float up = max(dir.y, 0.0);
    float toSun = dot(normalize(dir.xz + 1e-5), normalize(uKey.xz)) * 0.5 + 0.5;
    vec3 low = uLow * mix(0.86, 1.06, toSun * toSun);
    vec3 color = mix(low, uMiddle, smoothstep(0.0, 0.34, sqrt(up) * 0.62 + up * 0.5));
    color = mix(color, uZenith, smoothstep(0.16, 0.86, up));
    float near = max(dot(dir, uKey), 0.0);
    color += uHorizon * (exp(-up * 9.0) * pow(toSun, 5.0) * 0.6 + pow(near, 24.0) * 0.5 + pow(near, 220.0) * 1.4);
    return color;
  }
`;

/**
 * Air, sky and sun. It offers everything that the air of the harbour offers, so a shader can be given one or the other.
 * Materials write linear light; `picture.ts` develops it.
 */
export const DAYLIGHT = /* glsl */ `
  ${TOOLS}
  ${HOUR}
  uniform float uTime;
  uniform float uHaze;
  uniform sampler2D uHeaven;
  uniform vec4 uBoat;
  uniform vec3 uBeam;
  ${OPEN}
  ${SUNLIT}

  ${SKY}

  /** Light of the clouds and how much of the sky they hide. */
  vec4 cloudAt(vec3 dir) {
    return textureLod(uHeaven, vec2(atan(dir.z, dir.x) / 6.2831853, sqrt(max(dir.y, 0.0))), 0.0);
  }

  /** The sky with its clouds, for surfaces that mirror it. */
  vec3 heavens(vec3 dir) {
    vec4 moving = cloudAt(dir);
    return skyColor(dir) * (1.0 - moving.a) + moving.rgb;
  }

  /** Air between the eye and a thing: blue where the view is clear, white with moisture far out. */
  vec3 throughAir(vec3 color, vec3 world) {
    vec3 ray = world - cameraPosition;
    float distance = length(ray);
    vec3 dir = ray / max(distance, 1e-3);
    float amount = 1.0 - exp(-pow(distance * uHaze, 1.25) - uMist * distance);
    vec3 air = skyColor(vec3(dir.x, abs(dir.y) * 0.3 + 0.045, dir.z)) * vec3(0.9, 0.95, 1.0);
    return mix(color, air, clamp(amount, 0.0, 1.0));
  }

  /** Light of the open sky and of the ground, without the sun and without the houses around. */
  vec3 ambient(vec3 normal) {
    return mix(uBelow, uAbove, normal.y * 0.5 + 0.5);
  }

  /** Light without the sun in this very place: cool from the sky, warm from the ground that lies in the sun. */
  vec3 shade(vec3 world, vec3 normal) {
    float open = openness(world, normal);
    float side = 1.0 - abs(normal.y);
    float sky = open * mix(1.0, 1.55, side);
    vec3 light = ambient(normal) * mix(0.24, 1.0, min(sky, 1.0));
    float lift = exp(-max(world.y - 1.4, 0.0) * 0.12);
    float thrown = (0.55 - 0.45 * normal.y) * mix(0.45, 1.0, lift);
    return light + uBounce * sunnyAround(world, normal) * thrown;
  }

  float sunAt(vec3 world, vec3 normal) {
    float facing = dot(normal, uKey);
    return facing <= 0.0 ? 0.0 : facing * sunlit(world, normal);
  }

  /** Everything that falls on a surface. */
  vec3 lightAt(vec3 world, vec3 normal) {
    return shade(world, normal) + uLight * sunAt(world, normal);
  }

  vec3 domeLight(vec3 normal) {
    return ambient(normal) + uLight * max(dot(normal, uKey), 0.0);
  }

  /** By day nobody needs a lamp to see. */
  vec3 streetLight(vec3 world) { return vec3(0.0); }
  vec3 boatLight(vec3 world, vec3 normal) { return vec3(0.0); }
`;
