import { CanvasTexture, DoubleSide, Euler, FrontSide, Group, Matrix4, Mesh, ShaderMaterial, Vector3, type BufferGeometry } from 'three';
import type { BoatView } from '../types.ts';
import { createCone } from './beam.ts';
import type { Layer } from './layer.ts';
import { buildPanes, buildRunabout, buildWheel, HEADLIGHT, LANTERN, WHEEL } from './runabout.ts';
import { bakeShade } from './shade.ts';
import type { SharedUniforms } from './shading.ts';
import { BOAT_VERTEX, boatFragment, NORTH } from './varnish.ts';

export interface Launch extends Layer {
  /** The boat without wheel and panes, for whoever wants to know its shape. */
  readonly hull: Mesh<BufferGeometry, ShaderMaterial>;
  set(boat: Readonly<BoatView> | null): void;
}

/** The boat with one person at the wheel. It is scenery that the visitor steers. */
export function createLaunch(shared: SharedUniforms, climate = NORTH): Launch {
  const root = new Group();
  root.visible = false;
  const [geometry, wheel, panes] = [buildRunabout(climate.hat), buildWheel(), buildPanes()];
  for (const item of [geometry, wheel, panes]) bakeShade(item);
  const wheelTurn = { value: 0 };
  const way = { value: 0 };
  const lettering = drawLettering('Diffhaven');
  const fragmentShader = boatFragment(climate);
  const make = (turn: { value: number }, glass = false) =>
    new ShaderMaterial({
      side: glass ? DoubleSide : FrontSide, transparent: glass, depthWrite: !glass,
      uniforms: { ...shared, uTurn: turn, uWay: way, uGlass: { value: glass }, uLettering: { value: lettering } },
      vertexShader: BOAT_VERTEX, fragmentShader,
    });
  const [material, wheelMaterial, glassMaterial] = [make({ value: 0 }), make(wheelTurn), make({ value: 0 }, true)];
  // Pennant and scarf are seen from both sides, and nothing else has a back that shows.
  material.side = DoubleSide;
  const screen = new Mesh(panes, glassMaterial);
  screen.renderOrder = 4;
  const beam = createCone(38, 6.2, 0.12, shared, { value: 0 });
  beam.position.set(...HEADLIGHT);
  beam.rotation.x = 0.045;
  const spokes = new Mesh(wheel, wheelMaterial);
  spokes.position.set(...WHEEL);
  spokes.rotation.set(-0.42, Math.PI, 0, 'YXZ');
  const hull = new Mesh(geometry, material);
  root.add(hull, spokes, screen, beam);
  const turn = new Euler(0, 0, 0, 'YXZ');
  const matrix = new Matrix4();
  const lantern = new Vector3();
  let rudder = 0;

  return {
    object: root,
    hull,
    set(boat) {
      root.visible = boat !== null;
      const light = shared.uBoat.value;
      light.w = boat ? 1 : 0;
      shared.uAboardOn.value = light.w;
      if (!boat) return;
      turn.set(-boat.pitch, boat.heading, boat.roll);
      root.position.set(boat.x, boat.y, boat.z);
      root.setRotationFromEuler(turn);
      root.updateMatrixWorld();
      matrix.copy(root.matrixWorld);
      shared.uAfloat.value.copy(matrix);
      shared.uAboard.value.copy(matrix).invert();
      lantern.set(...LANTERN).applyMatrix4(matrix);
      light.set(lantern.x, lantern.y, lantern.z, 1);
      shared.uBeam.value.set(0, -0.055, 1).transformDirection(matrix);
      rudder += (boat.rudder - rudder) * 0.2;
      wheelTurn.value = rudder * -2.4;
      way.value = Math.abs(boat.speed);
    },
    dispose() {
      root.removeFromParent();
      for (const resource of [lettering, geometry, wheel, panes, material, wheelMaterial, glassMaterial, beam.geometry, beam.material]) resource.dispose();
    },
  };
}

/** The name on the stern, in gold leaf. */
function drawLettering(name: string): CanvasTexture<OffscreenCanvas> {
  const canvas = new OffscreenCanvas(1024, 256);
  const pen = canvas.getContext('2d');
  if (pen) {
    pen.fillStyle = '#fff';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.font = '500 184px "Familjen Grotesk Variable", Georgia, serif';
    pen.fillText(name, 512, 132, 980);
  }
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}
