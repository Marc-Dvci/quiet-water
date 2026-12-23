// Lens side of Geo: turns a Geo into a MeshBuilder mesh and shows it.
// Materials: Assets/Materials/VertexColorOpaque.mat (pool body, ladder, swimmers) and VertexColorBlend.mat
// (water, lines, hatch, edge light, rings, trail): both Uber Unlit with Vertex Color = Base Color.

import { Geo, LAYOUT, Range, STRIDE } from "./Geo";

function fill(b: MeshBuilder, geo: Geo): void {
  if (geo.count > 0 && geo.indices.length > 0) {
    b.appendVerticesInterleaved(geo.data);
    b.appendIndices(geo.indices);
  } else {
    // An empty mesh is not valid: keep one invisible, zero-area triangle instead.
    const z = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0];
    b.appendVerticesInterleaved([...z, ...z, ...z]);
    b.appendIndices([0, 1, 2]);
  }
  b.updateMesh();
}

/** A new MeshBuilder holding the Geo's triangles. Up to 65535 vertices per Geo. */
export function makeBuilder(geo: Geo): MeshBuilder {
  const b = new MeshBuilder(LAYOUT);
  b.topology = MeshTopology.Triangles;
  b.indexType = MeshIndexType.UInt16;
  fill(b, geo);
  return b;
}

/** Replace the builder's content with the Geo's (meshes that change shape: trail, edge light, water lines, outline). */
export function refill(b: MeshBuilder, geo: Geo): void {
  b.eraseIndices(0, b.getIndicesCount());
  b.eraseVertices(0, b.getVerticesCount());
  fill(b, geo);
}

/** Change the alpha of a range of vertices in place (one hatch cell). Call `b.updateMesh()` once after a batch. */
export function setAlpha(b: MeshBuilder, geo: Geo, r: Range, alpha: number): void {
  for (let i = r.from; i < r.to; i++) {
    const o = i * STRIDE;
    if (geo.data[o + 9] === alpha) continue;
    geo.data[o + 9] = alpha;
    b.setVertexInterleaved(i, geo.data.slice(o, o + STRIDE));
  }
}

/** A child scene object that shows the builder's mesh with the material. Geo points are in `parent`'s local space. */
export function show(parent: SceneObject, name: string, b: MeshBuilder, material: Material): RenderMeshVisual {
  const so = global.scene.createSceneObject(name);
  so.setParent(parent);
  const rmv = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
  rmv.mesh = b.getMesh();
  rmv.mainMaterial = material;
  return rmv;
}
