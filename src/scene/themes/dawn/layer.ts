import type { BufferGeometry, Material, Object3D } from 'three';

/** A visible part of the harbour that owns its GPU resources. */
export interface Layer {
  readonly object: Object3D;
  dispose(): void;
}

export function layer(object: Object3D, ...owned: readonly (BufferGeometry | Material | { dispose(): void })[]): Layer {
  return {
    object,
    dispose() {
      object.removeFromParent();
      for (const resource of owned) resource.dispose();
      object.traverse((child) => {
        if ('isInstancedMesh' in child) (child as unknown as { dispose(): void }).dispose();
      });
    },
  };
}
