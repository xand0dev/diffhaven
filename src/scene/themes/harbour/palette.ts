import { Color, Vector3 } from 'three';

/** Northern harbour after rain, before sunrise. Every colour of the scene is named here. */
export const PALETTE = {
  graphite: '#090C10',
  blue: '#263440',
  mist: '#AAB8BC',
  paper: '#F1EEE6',
  amber: '#FFB15B',
  /** Horizon where the sun will come up: warm, but paler than any window. */
  horizon: '#DDBFA6',
  concrete: '#B9BCB8',
  concreteDark: '#7F8787',
  smokeGlass: '#1C262D',
  verdigris: '#5E7A74',
  rust: '#7B6252',
  asphalt: '#4A545B',
  deepWater: '#0A1116',
  foliage: '#2A3A38',
  lamp: '#FFDDB4',
  coat: '#3C4852',
} as const;

/** The sun is still below this direction. */
export const GLOW = new Vector3(0.55, 0, -0.835).normalize();

/** A palette entry as a linear GLSL literal. */
export function ink(name: keyof typeof PALETTE, gain = 1): string {
  const { r, g, b } = new Color(PALETTE[name]);
  return `vec3(${[r, g, b].map((channel) => (channel * gain).toFixed(5)).join(', ')})`;
}
