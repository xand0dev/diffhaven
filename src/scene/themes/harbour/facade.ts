import { ink } from './palette.ts';

/**
 * Walls with depth. Every window is an opening in a thick wall: a ray enters it, meets the reveal or the glass, and behind the
 * glass finds a furnished room. None of it is geometry, so a thousand buildings cost as much as one.
 */
export const FACADE = /* glsl */ `
  struct Rhythm { vec2 cell; vec2 pane; float lit; float base; float bays; };

  Rhythm rhythm() {
    if (uKind < 0.5) return Rhythm(vec2(mix(1.0, 1.65, vTrait.y), mix(2.9, 3.5, vTrait.x)), vec2(0.62, 0.68), 0.42, 3.95, 2.0);
    if (uKind < 1.5) return Rhythm(vec2(mix(2.6, 3.8, vTrait.y), 2.9), vec2(0.92, 0.54), 0.5, 0.6, 1.0);
    if (uKind < 2.5) return Rhythm(vec2(mix(1.2, 1.6, vTrait.y), 2.2), vec2(0.88, 0.86), 0.55, 0.5, 3.0);
    if (uKind < 3.5) return Rhythm(vec2(2.2, 2.6), vec2(0.6, 0.3), 0.2, max(vSize.y - 5.2, 2.6), 1.0);
    return Rhythm(vec2(mix(1.2, 1.7, vTrait.y), 3.0), vec2(0.6, 0.6), 0.4, 3.9, 2.0);
  }

  struct Wall { vec3 color; float height; };

  /** Paint and stone. The seed of the building picks them, so the same commit always has the same street. */
  Wall wallAt(vec2 at, float seed, float pixel) {
    // Every quarter has walls of its own: brick, blue slate and timber, warm sandstone, tarred black, pale lime.
    int family = int(vTone + 0.5);
    const vec2 SHARES[5] = vec2[5](vec2(0.72, 0.84), vec2(0.08, 0.3), vec2(0.2, 0.32), vec2(0.4, 0.62), vec2(0.06, 0.24));
    float share = fract(seed * 7.3);
    vec2 cut = SHARES[family];
    float pick = share < cut.x ? 0.33 * share / cut.x : share < cut.y ? 0.34 + 0.27 * (share - cut.x) / (cut.y - cut.x) : 0.62 + 0.38 * (share - cut.y) / (1.0 - cut.y);
    float tone = mix(0.84, 1.12, fract(seed * 23.0));
    float cloudy = noise2(at * 0.7 + seed * 50.0);
    float grain = noise2(at * 9.0) * smoothstep(0.12, 0.02, pixel);
    if (pick < 0.34) {
      // Brick in running bond.
      vec2 brick = masonry(at, vec2(0.27, 0.09), 0.012, pixel);
      vec3 clay = mix(vec3(0.2, 0.082, 0.056), vec3(0.33, 0.15, 0.1), brick.y * 0.7 + cloudy * 0.3) * tone;
      if (family == 3) clay = clay * 0.34 + 0.018;
      else if (family == 2) clay = mix(clay, vec3(0.42, 0.3, 0.17), 0.7);
      return Wall(mix(clay, vec3(0.2, 0.19, 0.175), brick.x), -0.008 * brick.x + grain * 0.002);
    }
    if (pick < 0.62) {
      // Concrete that keeps the print of its boards.
      float board = smoothstep(0.02 + pixel, 0.0, abs(fract(at.y / 0.3) - 0.5) * 0.3 - 0.142) * smoothstep(0.2, 0.05, pixel);
      vec2 tie = abs(fract(at / vec2(1.8, 1.2)) - 0.5) * vec2(1.8, 1.2);
      float hole = smoothstep(0.035 + pixel, 0.03, length(tie)) * smoothstep(0.06, 0.02, pixel);
      float panel = smoothstep(0.02 + pixel, 0.0, 0.6 - tie.y) * 0.5;
      float lap = hash1(vec2(floor(at.y / 0.3), seed * 90.0));
      vec3 poured = mix(${ink('concreteDark')}, ${ink('concrete')}, 0.35 + 0.35 * cloudy) * tone * (0.93 + 0.12 * lap);
      return Wall(poured * (1.0 - 0.5 * hole - 0.28 * panel) * (0.95 + 0.1 * grain), -0.012 * (1.0 - board) * 0.3 - 0.02 * hole - 0.01 * panel + grain * 0.003);
    }
    // Lime plaster in the colours of old harbour houses.
    vec3 lime = pick < 0.72 ? vec3(0.13, 0.215, 0.225) : pick < 0.82 ? vec3(0.44, 0.31, 0.19) : pick < 0.9 ? vec3(0.38, 0.17, 0.13) : vec3(0.52, 0.5, 0.45);
    if (family == 1) lime = pick < 0.76 ? vec3(0.1, 0.17, 0.23) : pick < 0.9 ? vec3(0.2, 0.29, 0.33) : vec3(0.46, 0.49, 0.5);
    else if (family == 2) lime = pick < 0.8 ? vec3(0.5, 0.36, 0.2) : pick < 0.92 ? vec3(0.46, 0.27, 0.15) : vec3(0.55, 0.47, 0.34);
    else if (family == 3) lime = pick < 0.8 ? vec3(0.045, 0.05, 0.055) : pick < 0.92 ? vec3(0.26, 0.07, 0.05) : vec3(0.3, 0.3, 0.29);
    else if (family == 4) lime = pick < 0.74 ? vec3(0.62, 0.6, 0.54) : pick < 0.84 ? vec3(0.58, 0.44, 0.4) : pick < 0.93 ? vec3(0.42, 0.52, 0.5) : vec3(0.62, 0.55, 0.36);
    if (family == 1 || family == 3) {
      // Boards, one over the other.
      float lap = fract(at.y / 0.19);
      float seen = smoothstep(0.09, 0.02, pixel);
      lime *= mix(1.0, 0.62 + 0.46 * smoothstep(0.0, 0.2, lap), seen);
      grain += (lap - 0.5) * 3.0 * seen;
    }
    float worn = smoothstep(0.62, 0.8, noise2(at * 0.45 + seed * 31.0) * 0.7 + noise2(at * 2.1) * 0.3);
    lime = mix(lime * tone * (0.86 + 0.26 * cloudy), ${ink('concreteDark')} * 0.8, worn * 0.55);
    return Wall(lime, grain * 0.004 - worn * 0.004);
  }

  /** The furnished inside of a room, seen along \`ray\` from a point on its window. The box is \`size\` wide and high. */
  vec3 roomAt(vec2 at, vec3 ray, vec2 size, float key) {
    float depth = mix(3.2, 5.2, fract(key * 13.0));
    vec3 low = vec3(-size * 0.5, 0.0);
    vec3 high = vec3(size * 0.5, depth);
    vec3 way = vec3(abs(ray.x) < 1e-3 ? 1e-3 : ray.x, abs(ray.y) < 1e-3 ? 1e-3 : ray.y, max(ray.z, 0.02));
    vec3 far = max((low - vec3(at, 0.0)) / way, (high - vec3(at, 0.0)) / way);
    float go = min(far.x, min(far.y, far.z));
    vec3 hit = vec3(at, 0.0) + way * go;
    float up = hit.y / size.y + 0.5;
    float taste = fract(key * 57.0);
    vec3 paper = taste < 0.4 ? vec3(0.95, 0.62, 0.32) : taste < 0.7 ? vec3(0.98, 0.52, 0.24) : taste < 0.88 ? vec3(0.9, 0.72, 0.46) : vec3(0.72, 0.6, 0.42);
    vec3 color = paper * 0.62;
    if (go == far.y) {
      color = way.y > 0.0 ? vec3(1.0, 0.8, 0.56) * 0.8 : vec3(0.34, 0.16, 0.07) * (0.7 + 0.5 * step(0.5, fract(hit.x * 2.4)));
    } else {
      // The back wall and the side walls are furnished alike; a side is seen along its depth.
      bool back = go == far.z;
      float run = back ? hit.x : hit.z;
      float across = back ? hit.x / size.x + 0.5 : hit.z / depth;
      if (fract(key * (back ? 91.0 : 67.0) + step(0.0, hit.x) * (back ? 0.0 : 0.37)) < 0.5) {
        // Shelves full of books.
        vec2 shelf = vec2(run / 0.09, hit.y / 0.4);
        float book = hash1(floor(shelf) + key * 40.0);
        float standing = step(fract(shelf.y), 0.5 + 0.4 * book) * step(0.1, fract(shelf.y));
        color = mix(vec3(0.2, 0.1, 0.05), mix(vec3(0.5, 0.18, 0.1), vec3(0.75, 0.62, 0.42), hash1(vec2(book, 2.0))), standing) * step(up, 0.86) + paper * 0.62 * step(0.86, up);
      } else {
        // A picture on the wall and a door left ajar.
        vec2 frame = abs(vec2(across - 0.34, up - 0.6)) - vec2(0.12, 0.13);
        float border = max(frame.x, frame.y);
        color = mix(color, border > -0.025 ? vec3(0.16, 0.07, 0.03) : mix(vec3(0.3, 0.36, 0.34), vec3(0.85, 0.7, 0.5), step(0.55, up + 0.1 * sin(across * 40.0))), step(border, 0.0));
        color = mix(color, vec3(0.3, 0.14, 0.06), step(0.68, across) * step(across, 0.9) * step(up, 0.72));
      }
      color *= mix(1.0, 0.55, smoothstep(0.16, 0.15, up));
    }
    // A pendant lamp in the middle; surfaces around it take its light.
    vec3 lamp = vec3((fract(key * 7.0) - 0.5) * size.x * 0.4, size.y * 0.5 - 0.62, depth * 0.42);
    vec3 toLamp = hit - lamp;
    color *= 0.28 + 1.05 / (0.75 + dot(toLamp, toLamp) * 0.55);
    float near = max(dot(lamp - vec3(at, 0.0), normalize(way)), 0.0);
    vec3 closest = vec3(at, 0.0) + normalize(way) * near;
    float shade = length((closest - lamp) * vec3(1.0, 1.35, 1.0));
    color += vec3(1.0, 0.76, 0.44) * (smoothstep(0.2, 0.15, shade) * 2.2 + 0.1 / (0.12 + shade * shade * 5.0));
    // Somebody at home.
    if (fract(key * 131.0) < 0.24) {
      vec3 plane = vec3(at, 0.0) + way * (1.15 / way.z);
      vec2 who = vec2(plane.x - (fract(key * 17.0) - 0.5) * size.x * 0.45 - 0.05 * sin(uTime * 0.35 + key * 60.0), plane.y + size.y * 0.5 - 0.1);
      float body = smoothstep(0.02, -0.02, max(abs(who.x) - mix(0.27, 0.17, smoothstep(0.7, 1.45, who.y)), who.y - 1.42));
      float head = smoothstep(0.02, -0.02, length((who - vec2(0.0, 1.62)) * vec2(1.15, 1.0)) - 0.13);
      color = mix(color, vec3(0.075, 0.034, 0.02), max(body, head));
    }
    return color;
  }

  struct Opening { vec3 matte; vec3 glow; float solid; };

  /**
   * One opening. \`at\` is the place in it in metres from its centre, \`ray\` the view with z into the wall, \`hold\` half its size.
   * \`room\` is where the window sits in its room and how large that room is.
   */
  Opening openingAt(vec2 at, vec3 ray, vec2 hold, vec4 room, float key, float lit, float pixel, vec3 trim, vec3 sky) {
    vec2 slant = ray.xy / max(ray.z, 0.06);
    vec2 glass = at + slant * 0.2;
    vec2 over = abs(glass) - hold;
    float reveal = smoothstep(-pixel, pixel, max(over.x, over.y));
    vec3 glow = vec3(0.0);
    // The side walls and the sill of the opening catch the light of the room.
    float under = step(over.x, over.y) * step(glass.y, 0.0);
    vec3 sides = trim * mix(0.34, 0.75, under);
    vec3 spill = vec3(1.0, 0.56, 0.24) * lit * mix(0.09, 0.26, under);

    vec2 border = hold - abs(glass);
    float frame = smoothstep(0.06 + pixel, 0.05, min(border.x, border.y));
    if (hold.x > 0.34) frame = max(frame, smoothstep(0.024 + pixel, 0.018, abs(glass.x)));
    frame = max(frame, smoothstep(0.024 + pixel, 0.018, abs(glass.y - hold.y * 0.42)));
    vec3 inside = vec3(0.0);
    if (lit > 0.01) {
      inside = roomAt(glass + room.xy, ray, room.zw, key) * mix(0.62, 1.12, fract(key * 29.0));
      // Curtains and blinds are lit from behind.
      float habit = fract(key * 43.0);
      float open = mix(0.35, 0.95, fract(key * 71.0));
      float cloth = habit < 0.46 ? smoothstep(open, open + 0.03, abs(glass.x) / hold.x) : habit < 0.64 ? step(mix(-0.4, 0.7, open), glass.y / hold.y) : 0.0;
      float folds = habit < 0.46 ? 0.68 + 0.32 * sin(glass.x * 46.0 + key * 20.0) : 0.85 + 0.15 * step(0.12, fract(glass.y / 0.12));
      inside = mix(inside, vec3(0.82, 0.46, 0.2) * folds * mix(0.42, 0.75, fract(key * 3.0)), cloth * 0.92);
    }
    float grazing = 0.05 + 0.75 * pow(1.0 - clamp(ray.z, 0.0, 1.0), 3.0);
    // Old panes are never quite flat.
    vec3 matte = ${ink('smokeGlass')} * 0.28 * (1.0 - lit) + sky * mix(0.2, 1.0, grazing) * (0.8 + 0.4 * fract(key * 19.0));
    matte = mix(matte, trim * 0.42, frame);
    glow = inside * lit * (1.0 - frame) + vec3(1.0, 0.56, 0.24) * lit * frame * 0.035;
    return Opening(mix(matte, sides, reveal), mix(glow, spill, reveal), max(frame, reveal));
  }
`;
