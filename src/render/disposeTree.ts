import * as THREE from 'three';

/**
 * Frees the GPU memory of an object tree that is being thrown away: every geometry and material in it.
 * Removing a mesh from the scene does not do this. A geometry or material marked `userData.shared` is left alone
 * (the caller owns it), and textures are left alone too, because they are usually shared.
 */
export function disposeTree(root: THREE.Object3D): void {
  root.removeFromParent();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !m.geometry.userData.shared && !m.userData.sharedGeometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (!mat) return;
    for (const x of Array.isArray(mat) ? mat : [mat]) if (!x.userData.shared) x.dispose();
  });
}
