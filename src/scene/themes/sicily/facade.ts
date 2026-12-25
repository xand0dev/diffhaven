import { DESIGNS, GROUND_FLOOR } from './architecture.ts';
import { choices, ink } from './palette.ts';

const named = (build: string): number => DESIGNS.findIndex((design) => design.build.name === build);
const f = (value: number): string => value.toFixed(3);

/**
 * Southern walls: lime, pigment and forty summers. Every opening is as deep as the wall is thick, so the sun draws its edge into
 * it; shutters, frames and sills throw shadows of their own. None of it is geometry.
 */
export const FACADE = /* glsl */ `
  /** The colour family of a quarter: Palermo, the Aeolian islands, Noto, Catania, Procida. */
  int family() { return int(vTone + 0.5); }
  ${choices('paintOf', 'family()', [
    ['ochre', 'cream', 'apricot', 'rose', 'honey', 'terracotta', 'coral', 'ochre'],
    ['chalk', 'limewash', 'chalk', 'limewash', 'chalk', 'primrose', 'limewash', 'chalk'],
    ['honey', 'sandstone', 'honey', 'cream', 'apricot', 'limestone', 'honey', 'sandstone'],
    ['ash', 'dove', 'pumice', 'ash', 'rose', 'dove', 'cream', 'terracotta'],
    ['sky', 'primrose', 'blush', 'mint', 'coral', 'lilac', 'sage', 'primrose'],
  ])}
  ${choices('shutterOf', 'family()', [
    ['shutterGreen', 'shutterOlive', 'shutterGreen', 'shutterWalnut'],
    ['shutterBlue', 'cobalt', 'shutterBlue', 'shutterTeal'],
    ['shutterOlive', 'shutterWalnut', 'shutterGreen', 'shutterTeal'],
    ['shutterGreen', 'shutterWalnut', 'dome', 'shutterGreen'],
    ['shutterTeal', 'shutterBlue', 'shutterGreen', 'shutterWalnut'],
  ])}

  float layers(vec2 p) { return noise2(p) * 0.55 + noise2(p * 2.13 + 7.3) * 0.28 + noise2(p * 4.37 - 3.1) * 0.17; }

  /** How much of a pixel lies in a box around zero, and in a box with a round head. */
  float boxAt(vec2 p, vec2 hold, float soft) {
    vec2 over = abs(p) - hold;
    return 1.0 - smoothstep(-soft, soft, max(over.x, over.y));
  }
  float archAt(vec2 p, vec2 hold, float soft) {
    float spring = hold.y - hold.x;
    float over = p.y > spring ? length(vec2(p.x, p.y - spring)) - hold.x : max(abs(p.x) - hold.x, -p.y - hold.y);
    return 1.0 - smoothstep(-soft, soft, over);
  }

  const int NOTHING = 0;
  const int WINDOW = 1;
  /** A window down to the floor, with a balcony or a terrace in front of it. */
  const int FRENCH = 2;
  const int SHOP = 3;
  const int GRILLE = 4;
  const int SLIT = 5;

  struct Spot { vec2 at; vec2 hold; int kind; float key; };

  /** The opening that is nearest to a place on a wall. \`end\` says that the wall is the end of the house, not its front or back. */
  Spot spotAt(vec2 at, float side, bool end, bool front, float seed) {
    Spot spot = Spot(vec2(0.0, -9.0), vec2(0.4), NOTHING, 0.0);
    float wide = end ? vSize.z : vSize.x;
    float column = step(0.0, at.x);
    float x = (column * 2.0 - 1.0) * wide * (end ? 0.21 : uKind < 0.5 ? 0.285 : 0.31);
    float top = 99.0;
    bool row = uKind > 3.5;
    if (row) {
      const vec4 TOPS = vec4(1.75, 0.95, 1.35, 2.4);
      float house = floor(clamp(vLocal.x / vSize.x + 0.5, 0.0, 0.9999) * 4.0);
      top = vSize.y - TOPS[int(house)];
      if (!end) {
        column = house;
        x = ((house + 0.5) * 0.25 - 0.5) * wide;
      }
    }
    if (uDesign == ${named('campanile')} && at.y > vGrid.z) {
      // One tall slit in the axis of the shaft, on every other storey.
      float level = floor((at.y - vGrid.z) / (vGrid.y * 1.7));
      spot.at = vec2(0.0, vGrid.z + (level + 0.62) * vGrid.y * 1.7);
      spot.hold = vec2(0.24, 0.8);
      spot.key = hash1(vec2(level + side, seed * 71.0));
      if (spot.at.y + 1.4 < vSize.y - 7.6) spot.kind = SLIT;
      return spot;
    }
    float storey = floor((at.y - ${f(GROUND_FLOOR)}) / vGrid.y);
    spot.key = hash1(vec2(column + side * 3.0, storey + 2.0) + vec2(seed * 173.0, seed * 61.0));
    if (storey < 0.0 || vGrid.x < 0.5) {
      if (front && (uKind < 0.5 || row)) {
        spot.at = vec2(x, 1.42);
        spot.hold = vec2(min(0.76, wide * 0.105), 1.42);
        bool taken = row && column > 0.5 && column < 2.5;
        if (!taken) spot.kind = SHOP;
      } else if (uKind > 2.5 && uKind < 3.5) {
        spot.at = vec2(x, 1.95);
        spot.hold = vec2(0.42, 0.6);
        spot.kind = WINDOW;
      } else if (!(front && uKind > 1.5)) {
        spot.at = vec2(x, uKind > 1.5 && !row ? 2.5 : 2.15);
        spot.hold = uKind > 0.5 && uKind < 1.5 ? vec2(0.46, 0.8) : vec2(0.33, 0.44);
        spot.kind = GRILLE;
      }
      if (spot.at.y + spot.hold.y + 0.3 > min(top, vSize.y - 1.4)) spot.kind = NOTHING;
      return spot;
    }
    if (storey >= vGrid.x) return spot;
    float base = ${f(GROUND_FLOOR)} + storey * vGrid.y;
    float lift = row ? (hash1(vec2(column, seed * 19.0)) - 0.5) * 0.5 : 0.0;
    bool balcony = front && storey < 11.5 && mod(floor(vGrid.w / exp2(storey * 2.0 + (row ? step(1.5, column) : column))), 2.0) > 0.5 && !(row && column > 0.5 && column < 2.5);
    bool terrace = (uDesign == ${named('stepped')} || uDesign == ${named('vaulted')}) && front && abs(base + 0.2 - vGrid.z) < 0.3;
    if (balcony || terrace) {
      spot.at = vec2(x, base + 1.24);
      spot.hold = vec2(0.52, 1.12);
      spot.kind = FRENCH;
    } else {
      spot.at = vec2(x, base + 1.66 + lift);
      spot.hold = vec2(0.47, 0.74);
      spot.kind = WINDOW;
    }
    if (spot.at.y + spot.hold.y + 0.42 > top) spot.kind = NOTHING;
    return spot;
  }

  struct Skin {
    vec3 color;
    /** Relief in metres. */
    float height;
    /** Shares of the sun and of the sky that small things leave over. */
    float sun;
    float open;
    float gloss;
    vec3 glow;
  };

  vec3 stoneAt(vec2 at, float pixel, out float height) {
    vec2 stone = masonry(at + vec2(noise2(at * 1.3), noise2(at * 1.3 + 4.0)) * 0.05, vec2(0.64, 0.31), 0.02, pixel);
    float rough = layers(at * 5.0 + stone.y * 17.0);
    height = (-0.018 * stone.x + rough * 0.012 * (1.0 - stone.x)) * smoothstep(0.16, 0.02, pixel);
    return mix(${ink('sandstone')}, ${ink('limestone')}, 0.2 + 0.8 * stone.y) * (0.68 + 0.36 * rough) * (1.0 - 0.45 * stone.x);
  }

  /** Paint over older paint over stone. The sun has bleached it, rain has run down it, and near the ground it falls off. */
  vec3 plasterAt(vec2 at, float seed, float pixel, float poor, out float height) {
    vec3 paint = paintOf(fract(seed * 7.31));
    if (uKind > 2.5 && uKind < 3.5) paint = mix(paint, ${ink('limewash')}, 0.8);
    else if (uKind > 1.5 && uKind < 2.5) paint = mix(paint, mix(${ink('cream')}, ${ink('limewash')}, step(0.5, fract(seed * 9.0))), 0.62);
    float broad = layers(at * 0.36 + seed * 37.0);
    float middle = layers(at * 1.7 + seed * 91.0);
    float fine = noise2(at * 23.0) * smoothstep(0.03, 0.006, pixel);
    vec3 color = paint * (0.8 + 0.32 * broad) * (0.93 + 0.14 * middle);
    float grey = dot(color, vec3(0.3, 0.55, 0.15));
    color = mix(color, vec3(1.08, 1.0, 0.86) * (0.2 + grey * 0.86), 0.1 + 0.34 * smoothstep(0.42, 0.78, middle * 0.6 + broad * 0.4));
    // An older coat looks through.
    vec3 older = mix(paint * vec3(1.05, 0.98, 0.84), ${ink('limewash')}, 0.42) * (0.86 + 0.14 * middle);
    float worn = smoothstep(0.55, 0.74, layers(at * 1.15 + seed * 13.0) + (middle - 0.5) * 0.3 + (noise2(at * 9.0) - 0.5) * 0.12) * poor;
    color = mix(color, older, worn * 0.6);
    // Where the plaster has fallen, the wall is rubble and brick.
    float foot = smoothstep(2.6, 0.2, at.y);
    float fallen = smoothstep(0.735, 0.75, layers(at * 0.7 + seed * 53.0) + foot * 0.15 + (layers(at * 5.0) - 0.5) * 0.13) * poor;
    float bare;
    vec3 rubble = stoneAt(at * 1.2 + seed * 5.0, pixel, bare) * 0.86;
    color = mix(color, rubble, fallen);
    // Rain draws faint runs, and the damp of the ground a grey foot.
    float runs = noise2(vec2(at.x * 5.3 + seed * 40.0, at.y * 0.21)) * noise2(vec2(at.x * 1.7, at.y * 0.1 + seed * 9.0));
    color *= 1.0 - 0.3 * smoothstep(0.34, 0.62, runs) * (1.0 - fallen);
    color *= mix(1.0, 0.8, foot * foot);
    height = mix(0.016 + middle * 0.006 + fine * 0.0014 - worn * 0.003, bare, fallen) * smoothstep(0.2, 0.03, pixel);
    return color;
  }

  /** Slats in a frame: one leaf of a shutter, seen from \`p\` metres off its centre. */
  vec3 leafAt(vec2 p, vec2 hold, vec3 paint, float pixel, out float height) {
    vec2 border = hold - abs(p);
    float stile = 1.0 - smoothstep(0.055 - pixel, 0.055 + pixel, min(min(border.x, border.y), abs(p.y + hold.y * 0.1)));
    float at = fract(p.y / 0.058);
    float fine = smoothstep(0.034, 0.012, pixel);
    float slat = mix(0.72, 0.3 + 0.78 * smoothstep(0.02, 0.4, at), fine);
    height = mix((at - 0.5) * 0.012 * fine, 0.012, stile);
    return paint * mix(slat, 1.0, stile);
  }

  /** Everything on a wall. \`ray\` is the view and \`sun\` the way to the sun, both as along, up, and into or out of the wall. */
  Skin wallAt(vec2 at, float seed, float side, bool end, bool front, vec3 ray, vec3 sun, float pixel, vec3 sky) {
    Skin skin = Skin(vec3(0.0), 0.0, 1.0, 1.0, 0.0, vec3(0.0));
    float poor = uKind > 2.5 && uKind < 3.5 ? 0.35 : 0.62 + 0.38 * step(0.4, fract(seed * 17.0));
    skin.color = plasterAt(at, seed, pixel, poor, skin.height);
    Spot spot = spotAt(at, side, end, front, seed);
    if (spot.kind == NOTHING) return skin;
    vec2 q = at - spot.at;
    vec2 hold = spot.hold;
    bool round1 = spot.kind == SHOP || spot.kind == SLIT;
    vec2 lean = sun.z > 0.02 ? sun.xy / max(sun.z, 0.16) : vec2(0.0);
    float soft = pixel + 0.004;
    vec3 trim = mix(${ink('limestone')}, ${ink('limewash')}, step(0.55, fract(seed * 41.0))) * (0.82 + 0.18 * noise2(at * 6.0));
    // On the pastel walls of the fishermen every frame is white.
    if (family() == 4) trim = ${ink('chalk')} * 0.92;
    float near = smoothstep(0.42, 0.14, pixel);

    // The frame around the opening, a sill or a cornice, and what they shade.
    float band = spot.kind == GRILLE ? 0.08 : 0.13;
    float frame = round1 ? archAt(q, hold + band, soft) : boxAt(q, hold + band, soft);
    vec2 ledge = spot.kind == WINDOW ? vec2(0.0, -hold.y - 0.17) : vec2(0.0, hold.y + 0.24);
    bool ledged = spot.kind == WINDOW || (spot.kind == FRENCH && fract(seed * 29.0) > 0.35);
    float shelf = ledged ? boxAt(q - ledge, vec2(hold.x + 0.24, 0.055), soft) : 0.0;
    float shaded = ledged ? max(boxAt(q + lean * 0.06 - ledge, vec2(hold.x + 0.24, 0.055), soft), boxAt(q + lean * 0.14 - ledge, vec2(hold.x + 0.24, 0.055), soft)) * (1.0 - shelf) : 0.0;
    shaded = max(shaded, (round1 ? archAt(q + lean * 0.025, hold + band, soft) : boxAt(q + lean * 0.025, hold + band, soft)) * (1.0 - frame) * 0.9);
    skin.color = mix(skin.color, trim, max(frame, shelf));
    skin.height = mix(skin.height, 0.028 * near, max(frame, shelf));
    // Under a sill the rain has left its mark.
    if (spot.kind == WINDOW) {
      float under = smoothstep(1.3, 0.0, -hold.y - 0.2 - q.y) * step(q.y, -hold.y - 0.2) * step(abs(q.x), hold.x + 0.26);
      skin.color *= 1.0 - 0.3 * under * smoothstep(0.35, 0.8, noise2(vec2(q.x * 9.0, at.y * 0.4 + seed * 5.0)));
    }

    vec3 paint = shutterOf(fract(seed * 5.31 + 0.17));
    paint *= 0.78 + 0.34 * noise2(at * vec2(2.0, 0.7) + spot.key * 9.0);
    paint = mix(paint, vec3(dot(paint, vec3(0.33))) * 1.5 + 0.04, 0.12 + 0.2 * noise2(at * 4.0));
    bool shuttered = spot.kind == WINDOW || spot.kind == FRENCH;
    float left = 0.0;
    float right = 0.0;
    if (shuttered) {
      // Half of the town sleeps after lunch behind closed shutters.
      left = spot.key < 0.46 || (spot.key > 0.86) ? 1.0 : 0.0;
      right = spot.key < 0.46 || (spot.key > 0.72 && spot.key < 0.86) ? 1.0 : 0.0;
      vec2 leaf = vec2(hold.x * 0.5 - 0.004, hold.y);
      vec2 aside = vec2(hold.x * 1.5 + 0.03, 0.0);
      float body = max(left * boxAt(q + aside, leaf, soft), right * boxAt(q - aside, leaf, soft));
      float thrown = max(left * boxAt(q + lean * 0.05 + aside, leaf, soft), right * boxAt(q + lean * 0.05 - aside, leaf, soft));
      shaded = max(shaded * (1.0 - body), thrown * (1.0 - body));
      if (body > 0.0) {
        float relief;
        vec3 slats = leafAt(vec2(abs(q.x) - aside.x, q.y), leaf, paint, pixel, relief);
        skin.color = mix(skin.color, slats, body);
        skin.height = mix(skin.height, 0.05 * near + relief * near, body);
      }
    }
    skin.sun *= 1.0 - shaded * near;
    skin.open *= 1.0 - 0.3 * shaded * near;

    float hole = round1 ? archAt(q, hold, soft) : boxAt(q, hold, soft);
    if (hole < 0.002) return skin;

    // Into the opening: the ray meets the side of the wall or what closes the opening.
    bool closed = shuttered && (q.x < 0.0 ? left : right) < 0.5;
    float deep = closed ? 0.06 : spot.kind == SHOP ? 0.3 : 0.22;
    vec2 way = vec2(abs(ray.x) < 1e-3 ? 1e-3 : ray.x, abs(ray.y) < 1e-3 ? 1e-3 : ray.y);
    vec2 toSide = (sign(way) * hold - q) / way;
    float toBack = deep / max(ray.z, 0.06);
    float go = min(toBack, min(toSide.x, toSide.y));
    vec2 p = q + way * go;
    float gone = go * ray.z;
    float lit = round1 ? archAt(p + lean * gone, hold, 0.02 + soft) : boxAt(p + lean * gone, hold, 0.02 + soft);
    Skin inner = Skin(vec3(0.0), 0.0, lit, 0.62, 0.0, vec3(0.0));
    bool reveal = go < toBack - 1e-4 || (round1 && archAt(p, hold, 0.003) < 0.5);
    float lamp = uLamps * step(hash1(vec2(spot.key, 3.0)), 0.62);
    if (reveal) {
      inner.color = trim * 0.94;
      vec2 toward = toSide.x < toSide.y ? vec2(-sign(way.x), 0.0) : vec2(0.0, -sign(way.y));
      // The wall shader multiplies by how squarely the sun meets the wall; here it meets the side of the opening.
      inner.sun = lit * clamp(dot(toward, sun.xy) / max(sun.z, 0.12), 0.0, 2.5);
      inner.open = 0.7;
      inner.glow = vec3(1.0, 0.56, 0.24) * 0.1 * lamp;
    } else if (closed) {
      vec2 leaf = vec2(hold.x * 0.5 - 0.004, hold.y);
      float relief;
      inner.color = leafAt(vec2(abs(p.x) - hold.x * 0.5, p.y), leaf, paint, pixel, relief);
      inner.height = relief * near;
      inner.open = 0.85;
      // Light behind the slats.
      inner.glow = vec3(1.0, 0.6, 0.27) * 0.16 * lamp * step(fract(p.y / 0.058), 0.2) * smoothstep(0.03, 0.01, pixel);
    } else if (spot.kind == SHOP) {
      float state = spot.key;
      float plank = fract(p.x / 0.17);
      float seamed = smoothstep(0.03 + pixel * 3.0, 0.0, min(plank, 1.0 - plank)) * smoothstep(0.04, 0.012, pixel);
      float rail = boxAt(vec2(p.x, abs(p.y + 0.3) - 0.78), vec2(hold.x, 0.09), soft);
      vec3 door = paint * (0.75 + 0.34 * noise2(vec2(p.x * 40.0, p.y * 1.3))) * (1.0 - 0.6 * seamed) * (1.0 + 0.15 * rail);
      float fan = step(hold.y - hold.x - 0.06, p.y);
      float bars = min(abs(p.y - (hold.y - hold.x - 0.06)), abs(sin(atan(p.x, p.y - (hold.y - hold.x)) * 3.0)) * length(vec2(p.x, p.y - (hold.y - hold.x))) * 0.33);
      vec3 pane = mix(vec3(0.03, 0.032, 0.035), ${ink('iron')} * 0.6, smoothstep(0.03 + soft, 0.018, bars));
      if (state < 0.3) {
        // Open: a striped curtain keeps the flies out, and behind it lies a cool dark room.
        float hem = -hold.y + 0.16 + 0.05 * sin(p.x * 21.0 + state * 60.0);
        float fold = sin(p.x * 34.0 + noise2(vec2(p.x * 3.0, p.y * 0.6)) * 5.0 + sin(uTime * 0.7 + state * 50.0) * 0.5);
        vec3 cloth = mix(${ink('linen')}, paint * 1.1, step(0.5, fract(p.x / 0.3 + 0.25))) * (0.72 + 0.28 * fold);
        float drawn = step(hem, p.y) * step(p.x * (state < 0.15 ? 1.0 : -1.0), hold.x * 0.45);
        inner.color = mix(vec3(0.05, 0.04, 0.034), cloth, drawn);
        inner.height = 0.012 * fold * drawn;
        inner.open = mix(0.3, 0.8, drawn);
        inner.glow = vec3(1.0, 0.7, 0.4) * (0.02 + 0.3 * uLamps) * mix(exp(-2.0 * length(p - vec2(0.1, 0.5))), 0.12, drawn);
      } else {
        inner.color = mix(door, pane, fan);
        inner.gloss = 0.3 * fan;
        inner.height = -0.012 * seamed + 0.02 * rail;
        inner.glow = vec3(1.0, 0.6, 0.27) * 0.5 * lamp * fan * smoothstep(0.02, 0.04, bars);
      }
    } else {
      // Panes in a painted frame, a curtain behind them, and a dark room.
      vec2 border = hold - abs(p);
      float wood = 1.0 - smoothstep(0.06 - soft, 0.06 + soft, min(border.x, border.y));
      if (spot.kind != SLIT) wood = max(wood, 1.0 - smoothstep(0.035 - soft, 0.035 + soft, abs(p.x)));
      wood = max(wood, (1.0 - smoothstep(0.016, 0.02 + soft, abs(abs(p.y) - hold.y * 0.36))) * near);
      float drawn = fract(spot.key * 37.0);
      float cloth = drawn > 0.35 ? smoothstep(drawn * 0.8, drawn * 0.8 + 0.04, abs(p.x) / hold.x) : step(p.y, hold.y * 0.1);
      float folds = 0.75 + 0.25 * sin(p.x * 60.0 + spot.key * 40.0);
      inner.color = mix(mix(vec3(0.028, 0.03, 0.034), ${ink('linen')} * 0.42 * folds, cloth), ${ink('majolica')} * 0.82, wood);
      inner.gloss = 0.7 * (1.0 - wood);
      inner.glow = vec3(1.0, 0.6, 0.26) * mix(0.62, 0.42 * folds, cloth) * lamp * (1.0 - wood);
      if (spot.kind == GRILLE) {
        float bar = min(abs(fract(q.x / 0.14) - 0.5) * 0.14, abs(abs(q.y) - hold.y * 0.5));
        float iron = 1.0 - smoothstep(0.009, 0.011 + soft, bar);
        inner.color = mix(inner.color, ${ink('iron')}, iron * near);
        inner.gloss *= 1.0 - iron * near;
      }
    }
    if (inner.gloss > 0.0) {
      float grazing = 0.09 + 0.9 * pow(1.0 - clamp(ray.z, 0.0, 1.0), 4.0);
      inner.glow += sky * grazing * inner.gloss * (0.8 + 0.4 * fract(spot.key * 19.0));
    }
    skin.color = mix(skin.color, inner.color, hole);
    skin.height = mix(skin.height, inner.height - deep * 0.2 * near, hole);
    skin.sun = mix(skin.sun, inner.sun, hole);
    skin.open = mix(skin.open, inner.open, hole);
    skin.glow = inner.glow * hole;
    return skin;
  }

  /** Roof tiles, half pipes over half pipes. \`at\` runs along the eaves and down the slope. */
  Skin tilesAt(vec2 at, float seed, float pixel) {
    Skin skin = Skin(vec3(0.0), 0.0, 1.0, 1.0, 0.0, vec3(0.0));
    vec2 size = vec2(0.22, 0.37);
    vec2 grid = at / size;
    vec2 tile = floor(grid);
    vec2 inside = fract(grid);
    float fine = smoothstep(0.12, 0.03, pixel);
    float pick = hash1(tile + seed * 51.0);
    float patchy = layers(at * 0.5 + seed * 23.0);
    vec3 clay = mix(${ink('tile')}, ${ink('tilePale')}, smoothstep(0.3, 1.0, pick * 0.6 + patchy * 0.6));
    clay = mix(clay, ${ink('tileBurnt')}, step(0.86, pick) * 0.75);
    if (family() == 2) clay = mix(clay, ${ink('honey')} * 0.86, 0.42);
    else if (family() == 3) clay = mix(clay, ${ink('tileBurnt')} * 0.8, 0.5);
    clay = mix(mix(${ink('tile')}, ${ink('tilePale')}, 0.45) * (0.86 + 0.3 * patchy), clay, fine);
    // Lichen, yellow and grey.
    float lichen = smoothstep(0.62, 0.72, layers(at * 1.9 + seed * 7.0));
    clay = mix(clay, mix(vec3(0.42, 0.36, 0.2), vec3(0.5, 0.47, 0.42), noise2(at * 3.0)), lichen * 0.45);
    float pipe = sin(inside.x * 3.14159);
    float lip = smoothstep(0.0, 0.16, inside.y);
    skin.color = clay * mix(1.0, (0.42 + 0.66 * pipe) * (0.62 + 0.38 * lip), fine * 0.85) * mix(0.88, 1.0, fine);
    skin.height = (pipe * 0.055 + inside.y * 0.022) * smoothstep(0.1, 0.02, pixel);
    return skin;
  }
`;
