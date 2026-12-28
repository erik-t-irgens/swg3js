// Minimal GLB writer: one node per mesh, one primitive per shader group,
// optional embedded PNG textures, vertex colours and hardpoint child nodes.
// SWG is left-handed Y-up (Direct3D); SOE's own Maya exporter negates X, so we
// negate X and reverse winding by default to land in right-handed GLTF space.

function align4(n) {
  return (n + 3) & ~3;
}

/**
 * A hardpoint's rotation as a glTF quaternion [x, y, z, w] from its row-major 3x4 matrix, mirrored
 * with the model when X is flipped (R' = M R M for the mirror M), or null for the identity.
 */
function hardpointRotation(m, flipX) {
  if (!m || m.length < 12) return null;
  const sgn = flipX ? [-1, 1, 1] : [1, 1, 1];
  const r = (i, j) => sgn[i] * m[i * 4 + j] * sgn[j];
  const r00 = r(0, 0), r01 = r(0, 1), r02 = r(0, 2), r10 = r(1, 0), r11 = r(1, 1), r12 = r(1, 2), r20 = r(2, 0), r21 = r(2, 1), r22 = r(2, 2);
  if (Math.abs(r00 - 1) < 1e-5 && Math.abs(r11 - 1) < 1e-5 && Math.abs(r22 - 1) < 1e-5) return null;
  const trace = r00 + r11 + r22;
  let x, y, z, w;
  if (trace > 0) {
    const sq = 0.5 / Math.sqrt(trace + 1);
    w = 0.25 / sq;
    x = (r21 - r12) * sq;
    y = (r02 - r20) * sq;
    z = (r10 - r01) * sq;
  } else if (r00 > r11 && r00 > r22) {
    const sq = 2 * Math.sqrt(1 + r00 - r11 - r22);
    w = (r21 - r12) / sq;
    x = 0.25 * sq;
    y = (r01 + r10) / sq;
    z = (r02 + r20) / sq;
  } else if (r11 > r22) {
    const sq = 2 * Math.sqrt(1 + r11 - r00 - r22);
    w = (r02 - r20) / sq;
    x = (r01 + r10) / sq;
    y = 0.25 * sq;
    z = (r12 + r21) / sq;
  } else {
    const sq = 2 * Math.sqrt(1 + r22 - r00 - r11);
    w = (r10 - r01) / sq;
    x = (r02 + r20) / sq;
    y = (r12 + r21) / sq;
    z = 0.25 * sq;
  }
  const len = Math.hypot(x, y, z, w) || 1;
  return [x / len, y / len, z / len, w / len];
}

/** True when every key of a track holds the same values as `ref` (one key's worth), within eps.
 *  Exported because anything that reports what compaction did must use the same tolerances. */
export function everyKeyEquals(values, size, ref, eps) {
  for (let i = 0; i < values.length; i += size) for (let k = 0; k < size; k++) if (Math.abs(values[i + k] - ref[k]) > eps) return false;
  return true;
}

/**
 * The images a material's texture entry puts into a GLB, each as `{ path, png }`: the base colour (the
 * lit half of a glowing texture, the opaque colour of a split or additive one, or the texture itself),
 * the metal-rough image, the glow and the normal map; null for an entry that draws nothing. `buildGlb`
 * reads its images through this and nothing else, so anything worked out from "what the GLB wears" --
 * the wardrobe's dye masks (dye.mjs) -- is worked out from exactly the bytes the file embeds.
 */
export function glbImages(tex) {
  if (!tex || tex.invisible) return null;
  return {
    base: tex.lit ?? tex.rgb ?? tex,
    // Named for the masks it was made from as well as the colour texture: two shaders on one colour
    // texture whose programs read their shine from two places are two images, and one name for both
    // would embed the first and hand it to the second.
    mr: tex.mr ? { path: `${tex.path}#mr${tex.mr.key ? `:${tex.mr.key}` : ''}`, png: tex.mr.png } : null,
    emissive: tex.emissive ?? null,
    normal: tex.normal ? { path: tex.normal.path, png: tex.normal.png } : null,
  };
}

/** A primitive's coordinates by the client's own number of the set (`msh.mjs`: `uvs`, `uvs2` and on), or null where it has no such pair. */
const uvOf = (p, set) => (set === 0 ? p.uvs : p[`uvs${set + 1}`]) ?? null;

/**
 * The client's coordinate sets a texture entry reads, in the order a GLB carries them: the place in the list is the number of the
 * TEXCOORD, and every number in the file (`texCoord`, `extras.swg.layers`) is that place. The first is always the client's first;
 * the detail map's comes next wherever there is one, since the game reads it at TEXCOORD_1 whichever set the shader keeps it in
 * (eleven shaders keep it in the third or beside the picture itself). `layered`: with the pictures laid over the surface; without
 * them, what every material read before there were any.
 */
function setsRead(tex, layered) {
  const sets = [0];
  const also = (set) => {
    if (set !== undefined && !sets.includes(set)) sets.push(set);
  };
  if (tex?.detail) sets.push(tex.detail.set ?? 1);
  const l = layered ? tex.layers : null;
  if (l) for (const set of [l.base?.set, l.over?.set, l.over?.maskSet, l.decal?.set, l.dirt?.set, l.reliefSet, l.shineSet].filter((s) => s !== undefined).sort((a, b) => a - b)) also(set);
  else if (tex?.normal?.set === 1) also(1);
  return sets;
}

/**
 * How a texture entry is drawn once written: 'BLEND' for an additive, translucent or blended one, 'MASK' for
 * a cut-out with alpha, 'OPAQUE' for the rest. The one rule `buildGlb` writes a material's `alphaMode` by,
 * shared with the flora command's `cards` table so the table and the GLBs can never disagree about which
 * materials are cards.
 */
export function glbAlphaMode(tex) {
  if (!tex || tex.invisible) return tex?.invisible ? 'BLEND' : 'OPAQUE';
  const mode = tex.alphaMode ?? 'OPAQUE';
  if (tex.blend || tex.translucent) return 'BLEND';
  if (mode === 'MASK' && tex.hasAlpha) return 'MASK';
  if (mode === 'BLEND' && (tex.hasAlpha || tex.opacity !== undefined)) return 'BLEND';
  return 'OPAQUE';
}

/**
 * Whether a GLB's JSON says it was written at material format 6 or later: null when it has no textured
 * material to say anything with, else whether any of them carries `extras.swgSpec`, which every textured
 * material written since does (`none` included). This is how `status` tells an old `player`, `parts` or
 * `species` conversion from a new one by a thing only the new one makes, as it already does for the saber
 * clips and the aimed poses, rather than by a stamp alone: read from the JSON chunk, no image decoded.
 */
export function glbSpecStamped(json) {
  const textured = (json?.materials ?? []).filter((m) => m?.pbrMetallicRoughness?.baseColorTexture);
  if (!textured.length) return null;
  return textured.some((m) => m.extras?.swgSpec && typeof m.extras.swgSpec.mode === 'string');
}

/**
 * `lods`: a model's lower detail levels, meshes named `lod:<n>` like any other, whose nodes go into a
 * second scene named `lods` (step 7) rather than the default one. Every loader that reads `gltf.scene`
 * -- the garage, a scene backdrop, the gallery page -- sees exactly the model it always did; only the
 * placed-object pack looks for the second scene. Materials and images are shared by index with the
 * finest level's, as any two meshes of one file share them.
 *
 * `onPlain(shader, sets)`: told of each primitive drawn without its shader's layers, and which of the client's
 * coordinate sets it lacks, so that no surface loses its ivy without a word.
 */
export function buildGlb(meshes, { flipX = true, textures = new Map(), skin = null, animations = [], keepZones = false, compactTracks = false, lods = [], onPlain = null } = {}) {
  const buffers = [];
  const bufferViews = [];
  const accessors = [];
  const materials = [];
  const images = [];
  const gltfTextures = [];
  const materialIndex = new Map();
  const imageIndex = new Map();
  const gltfMeshes = [];
  const nodes = [];
  const rootNodes = [];
  let byteLength = 0;

  // Which shaders really have a detail coordinate set to sample at, worked out before any material
  // is made. A material that named a detail map with no `TEXCOORD_1` under it would sample one
  // texel of it over the whole surface (an unset attribute reads as zero), which is a flat tint and
  // worse than no detail at all -- so those keep none. It catches the skinned meshes, whose reader
  // has only ever kept one coordinate set, and the 218 retail vertex arrays whose second set is not
  // a pair of coordinates.
  //
  // Decided over the model's own meshes alone, exactly as before any lower level was carried, so a level
  // can never give the finest a detail map it has no second set for (a shader a lower level uses and the
  // model does not is decided over the levels the same way). A primitive with no second set under a
  // shader that is detailed takes a copy of the material with no detail map (`materialFor`'s `plain`),
  // since every primitive under a detail material must have one.
  //
  // `second(shader, p)` is that set: the client's second, or the one the shader keeps its detail map in.
  const second = (shader, p) => uvOf(p, textures.get(shader)?.detail?.set ?? 1);
  const detailed = new Set();
  for (const mesh of meshes) for (const g of mesh.groups) for (const p of g.primitives) if (second(g.shader, p)) detailed.add(g.shader);
  const ownShaders = new Set();
  for (const mesh of meshes) for (const g of mesh.groups) ownShaders.add(g.shader);
  for (const mesh of lods) for (const g of mesh.groups) for (const p of g.primitives) if (second(g.shader, p) && !ownShaders.has(g.shader)) detailed.add(g.shader);
  // What a shader's material reads beyond the first set, dressed as this primitive can wear it:
  //   'layered'  with the pictures the client lays over the surface (`tex.layers`), its relief and its shine each on its own set:
  //              every set they read is there;
  //   'second'   with the detail map and a normal map on the second set (`normal.set`), the set being there;
  //   'plain'    with neither, the normal map read on the first set.
  // A primitive that lacks a set its layers read is dressed as if there were none: the shader's own MAIN picture, as every file
  // before the layers had it.
  const dressOf = (shader, p) => {
    const tex = textures.get(shader);
    if (tex?.layers) {
      const lacks = setsRead(tex, true).filter((set) => !uvOf(p, set));
      if (!lacks.length) return 'layered';
      onPlain?.(shader, lacks);
    }
    return detailed.has(shader) && second(shader, p) && setsRead(tex, false).every((set) => set === 0 || uvOf(p, set)) ? 'second' : 'plain';
  };
  // The lower levels' root nodes, for the `lods` scene.
  const lodRoots = [];
  const lodSet = new Set(lods);

  const pushView = (bytes, target) => {
    const padded = align4(bytes.length);
    const view = { buffer: 0, byteOffset: byteLength, byteLength: bytes.length };
    if (target) view.target = target;
    bufferViews.push(view);
    buffers.push(bytes, Buffer.alloc(padded - bytes.length));
    byteLength += padded;
    return bufferViews.length - 1;
  };

  const pushAccessor = (arr, type, componentType, target, { bounds = false, normalized = false } = {}) => {
    const view = pushView(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), target);
    const n = { MAT4: 16, VEC4: 4, VEC3: 3, VEC2: 2, SCALAR: 1 }[type];
    const acc = { bufferView: view, componentType, count: arr.length / n, type };
    if (normalized) acc.normalized = true;
    if (bounds) {
      const min = Array(n).fill(Infinity);
      const max = Array(n).fill(-Infinity);
      for (let i = 0; i < arr.length; i++) {
        min[i % n] = Math.min(min[i % n], arr[i]);
        max[i % n] = Math.max(max[i % n], arr[i]);
      }
      acc.min = min;
      acc.max = max;
    }
    accessors.push(acc);
    return accessors.length - 1;
  };

  // One image per path; one glTF texture per image and sampler. Sampler 0 is shared; a scrolling
  // surface gets a copy of it, because GLTFLoader makes one Texture per image and sampler and a
  // scroll moves its Texture's offset: two falls on one image would otherwise scroll together.
  const textureSamplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  const textureIndex = new Map();
  const extensionsUsed = new Set();
  const textureOf = (img, own = false) => {
    let image = imageIndex.get(img.path);
    if (image === undefined) {
      const view = pushView(img.png);
      images.push({ name: img.path, mimeType: 'image/png', bufferView: view });
      image = images.length - 1;
      imageIndex.set(img.path, image);
    }
    // A picture laid over a surface that holds its edge, or mirrors, takes a sampler that says so (`wrap`, sht.mjs), shared by
    // all that wrap alike.
    let sampler = 0;
    if (img.wrap) {
      const [wrapS, wrapT] = img.wrap;
      sampler = textureSamplers.findIndex((s) => s.wrapS === wrapS && s.wrapT === wrapT);
      if (sampler < 0) sampler = textureSamplers.push({ ...textureSamplers[0], wrapS, wrapT }) - 1;
    } else if (own) {
      textureSamplers.push({ ...textureSamplers[0] });
      sampler = textureSamplers.length - 1;
    }
    const key = `${image}|${sampler}`;
    if (!textureIndex.has(key)) {
      gltfTextures.push({ source: image, sampler });
      textureIndex.set(key, gltfTextures.length - 1);
    }
    return textureIndex.get(key);
  };
  const imageFor = (tex) => textureOf(tex);
  const round4 = (v) => Math.round(v * 1e4) / 1e4;

  // `dress`: what the primitive can wear of the shader (`dressOf`), each a material of its own. `window`: a window
  // painted on a hull's skin, cut out of it (windowcut.mjs), marked for the game. The same name all, so every rule
  // the game keys on a shader's name still finds it.
  const materialFor = (shader, dress = 'second', window = false) => {
    const layered = dress === 'layered';
    const second = dress === 'second' && detailed.has(shader);
    const own = layered ? `${shader}\u0000layered` : dress === 'plain' && detailed.has(shader) ? `${shader}\u0000plain` : shader;
    const key = window ? `${own}\u0000window` : own;
    if (!materialIndex.has(key)) {
      const mat = { name: shader, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.9 }, doubleSided: false };
      const tex = textures.get(shader);
      if (tex?.invisible) {
        // Drawn as nothing; the runtime may hide the mesh outright, the colliders still see it.
        mat.alphaMode = 'BLEND';
        mat.pbrMetallicRoughness.baseColorFactor = [0, 0, 0, 0];
        mat.extras = { invisible: true };
      } else if (tex) {
        // The base colour: the lit half of a glowing texture, the opaque colour of a split or
        // additive one, or the texture itself (`glbImages`, which the dye masks read too).
        //
        // With layers it is the picture the program lays the others over, read on that picture's own set, where
        // that is not the shader's MAIN (a mix of two, whose MAIN is a flat stand-in no program reads).
        const embedded = glbImages(tex);
        const layers = layered ? tex.layers : null;
        const sets = setsRead(tex, layered);
        const on = (set) => (sets.indexOf(set) > 0 ? { texCoord: sets.indexOf(set) } : {});
        const baseColor = textureOf(layers?.base ?? embedded.base, !!tex.scroll);
        mat.pbrMetallicRoughness.baseColorTexture = { index: baseColor, ...on(layers?.base?.set ?? 0) };
        if (tex.metallic !== undefined) mat.pbrMetallicRoughness.metallicFactor = tex.metallic;
        if (tex.roughness !== undefined) mat.pbrMetallicRoughness.roughnessFactor = tex.roughness;
        // A shader with no reflection cube is no metal, whatever an older rule thought of its name.
        if (tex.cube === false) mat.pbrMetallicRoughness.metallicFactor = 0;
        if (embedded.mr) mat.pbrMetallicRoughness.metallicRoughnessTexture = { index: imageFor(embedded.mr), ...on(layers?.shineSet ?? 0) };
        // On the coordinate set the shader reads it at where this primitive carries it: any of a layered
        // surface's, the second of another's (GLTFLoader makes that the texture's channel: a setting known
        // at load, never on a live frame).
        if (embedded.normal) mat.normalTexture = { index: imageFor(embedded.normal), ...on(layers ? layers.reliefSet ?? 0 : second && tex.normal.set === 1 ? 1 : 0) };
        // The highlight the client drew and whether the shader reflects, read off its own program and MATL,
        // for the runtime: under keys of their own and never under `swg`, since a transparent material with
        // `userData.swg` is drawn after the water and the surfaces plugin walks every material of a model
        // as soon as one carries `extras.swg`. Every textured material says it, `none` included, so `status`
        // can tell a pack converted at format 6 from any one of its materials.
        if (tex.spec) mat.extras = { ...(mat.extras ?? {}), swgSpec: { mode: tex.spec.mode, color: tex.spec.color.map(round4), power: round4(tex.spec.power), mask: tex.spec.mask, ...(tex.spec.squared ? { squared: true } : {}) } };
        if (tex.cube !== undefined) mat.extras = { ...(mat.extras ?? {}), swgCube: !!tex.cube };
        // Unlit screens and additive glows: GLTFLoader makes them MeshBasicMaterial, and
        // `userData.unlit` keeps them out of the shadow cascades.
        if (tex.unlit) {
          mat.extensions = { KHR_materials_unlit: {} };
          extensionsUsed.add('KHR_materials_unlit');
          mat.extras = { ...(mat.extras ?? {}), unlit: true };
        }
        let emissive;
        if (embedded.emissive) {
          emissive = textureOf(embedded.emissive);
          mat.emissiveTexture = { index: emissive };
          mat.emissiveFactor = [1, 1, 1];
        }
        const drawn = glbAlphaMode(tex);
        if (drawn === 'BLEND') {
          // Additive and translucent surfaces blend whatever the effect's alpha mode says (the sky
          // reads alphaMode for its celestial sprites, so the decision lives in its own fields).
          mat.alphaMode = 'BLEND';
          mat.doubleSided = true;
          // Glass with no alpha in its texture: a fixed share of its tint over what is behind.
          if (!tex.blend && !tex.translucent && tex.opacity !== undefined) mat.pbrMetallicRoughness.baseColorFactor[3] = tex.opacity;
        } else if (drawn === 'MASK') {
          mat.alphaMode = 'MASK';
          mat.alphaCutoff = 0.5;
          mat.doubleSided = true;
        }
        // A leaf card's class and emissive, for the runtime's card rule (src/world/cardRule.ts): whether the
        // client blended it (its effect's pass blends and writes no depth) or cut it out, and the MATL's
        // emissive its light adds inside its saturate. Only on a card (a material drawn cut out or blended),
        // only where the flora command asked (`tex.card`), and never under `swg`, as `swgSpec` is not.
        if (tex.card && drawn !== 'OPAQUE') mat.extras = { ...(mat.extras ?? {}), swgCard: { blend: !!tex.card.blend, emissive: tex.card.emissive.map(round4) } };
        // Glass by name is marked for the runtime: it casts no shadow and clears while someone is aboard.
        if (tex.glass) mat.extras = { ...(mat.extras ?? {}), glass: true };
        if (tex.noShadow) mat.extras = { ...(mat.extras ?? {}), noShadow: true };
        if (window) mat.extras = { ...(mat.extras ?? {}), window: true };
        // What the game animates or sets up per material (src/world/surfaces.ts reads it).
        const swg = {};
        if (tex.anim?.frames?.length > 1) {
          const frames = tex.anim.frames;
          swg.anim = {
            mode: tex.anim.mode,
            seconds: tex.anim.seconds.map(round4),
            map: frames.map((f, i) => (i === 0 ? baseColor : textureOf(f.lit ?? f.rgb ?? f))),
          };
          if (emissive !== undefined && frames.every((f, i) => i === 0 || f.emissive)) swg.anim.emissive = frames.map((f, i) => (i === 0 ? emissive : textureOf(f.emissive)));
        }
        // The detail map, which the game multiplies the base colour by at the second coordinate
        // set. It rides in `swg` rather than in a glTF slot of its own because glTF has no such
        // slot: three's aoMap is the only channel-1 texture it knows and that is not this.
        if (tex.detail && (layered || second)) swg.detail = textureOf(tex.detail);
        // The pictures the client lays over the surface, in the order its program takes them: a second picture mixed
        // in (by its own alpha, by a mask's, or by one less a mask's), a decal by its own alpha, and the dirt the
        // colour is multiplied by. A primitive that could not wear them says so (`swgNoLayers`), or its file would
        // read like one written before there were any (surfacePacks.mjs asks that of every pack).
        if (layers) {
          const worn = (l) => ({ map: textureOf(l), set: sets.indexOf(l.set) });
          swg.layers = {
            ...(layers.over ? { over: { ...worn(layers.over), by: layers.over.by, ...(layers.over.mask ? { mask: textureOf(layers.over.mask), maskSet: sets.indexOf(layers.over.maskSet) } : {}) } } : {}),
            ...(layers.decal ? { decal: worn(layers.decal) } : {}),
            ...(layers.dirt ? { dirt: { ...worn(layers.dirt), ...(layers.dirt.gain ? { gain: layers.dirt.gain } : {}) } } : {}),
          };
        } else if (tex.layers) mat.extras = { ...(mat.extras ?? {}), swgNoLayers: true };
        if (tex.scroll) swg.scroll = { map: tex.scroll.map.map(round4), alpha: tex.scroll.alpha ? tex.scroll.alpha.map(round4) : null };
        if (tex.alphaImage) swg.alphaMap = textureOf(tex.alphaImage, !!tex.scroll?.alpha);
        if (tex.alphaTest) swg.alphaTest = round4(tex.alphaTest);
        if (tex.blend) swg.blend = tex.blend;
        if (Object.keys(swg).length) mat.extras = { ...(mat.extras ?? {}), swg };
      } else {
        mat.pbrMetallicRoughness.baseColorFactor = [0.8, 0.8, 0.8, 1];
      }
      materials.push(mat);
      materialIndex.set(key, materials.length - 1);
    }
    return materialIndex.get(key);
  };

  for (const mesh of [...meshes, ...lods]) {
    const primitives = [];
    // glTF requires every primitive of a mesh to carry the same morph targets in the same order,
    // and the mesh's single weights array drives all of them. A target usually moves only some of
    // the mesh's shader groups (a jaw blend does nothing to the eyes), so take the union here and
    // let each primitive fill in zeros for the ones that miss it.
    const targetNames = [];
    for (const g of mesh.groups) {
      for (const prim of g.primitives) {
        for (const t of prim.targets ?? []) if (!targetNames.includes(t.name)) targetNames.push(t.name);
      }
    }
    // One zero block per vertex count, shared by every primitive that needs a no-op target.
    const zeroAccessor = new Map();
    const zerosFor = (count) => {
      let a = zeroAccessor.get(count);
      if (a === undefined) {
        a = pushAccessor(new Float32Array(count * 3), 'VEC3', 5126, 34962, { bounds: true });
        zeroAccessor.set(count, a);
      }
      return a;
    };
    for (const g of mesh.groups) {
      for (const p of g.primitives) {
        const positions = flipX ? negateX(p.positions) : p.positions;
        const normals = p.normals ? (flipX ? negateX(p.normals) : p.normals) : null;
        const indices = flipX ? reverseWinding(p.indices) : p.indices;
        const attributes = { POSITION: pushAccessor(positions, 'VEC3', 5126, 34962, { bounds: true }) };
        if (normals) attributes.NORMAL = pushAccessor(normals, 'VEC3', 5126, 34962);
        if (p.uvs) attributes.TEXCOORD_0 = pushAccessor(p.uvs, 'VEC2', 5126, 34962);
        // The coordinate sets of the detail map and of the pictures laid over the surface, written only
        // where the shader really has one that reads them: each is eight bytes a vertex, and a set nothing
        // samples is a set nobody should pay for. (A lower level's second set under a shader the model left
        // plain is dropped.) A primitive with no second set under a detailed shader takes the plain copy, on
        // a lower level and on the model's own meshes alike: a few dozen of the worlds' own models mix the
        // two under one shader, and those primitives sampled one texel of the detail map over their whole
        // surface.
        const dress = dressOf(g.shader, p);
        if (dress !== 'plain') setsRead(textures.get(g.shader), dress === 'layered').forEach((set, i) => { if (i) attributes[`TEXCOORD_${i}`] = pushAccessor(uvOf(p, set), 'VEC2', 5126, 34962); });
        if (p.colors) attributes.COLOR_0 = pushAccessor(p.colors, 'VEC4', 5121, 34962, { normalized: true });
        if (p.joints) attributes.JOINTS_0 = pushAccessor(p.joints, 'VEC4', 5123, 34962);
        if (p.weights) attributes.WEIGHTS_0 = pushAccessor(p.weights, 'VEC4', 5126, 34962);
        const idx = indices instanceof Uint16Array ? indices : Uint32Array.from(indices);
        const prim = {
          attributes,
          indices: pushAccessor(idx, 'SCALAR', idx instanceof Uint16Array ? 5123 : 5125, 34963),
          material: materialFor(g.shader, dress, g.window),
          mode: 4,
        };
        // Morph targets: the character creator's shape sliders. A target's POSITION accessor
        // needs min/max like any other, and its deltas mirror in X with the mesh they belong to.
        if (targetNames.length) {
          const own = new Map((p.targets ?? []).map((t) => [t.name, t]));
          const count = p.positions.length / 3;
          prim.targets = targetNames.map((name) => {
            const t = own.get(name);
            if (!t) {
              const entry = { POSITION: zerosFor(count) };
              if (normals) entry.NORMAL = zerosFor(count);
              return entry;
            }
            const entry = { POSITION: pushAccessor(flipX ? negateX(t.positions) : t.positions, 'VEC3', 5126, 34962, { bounds: true }) };
            if (normals) entry.NORMAL = t.normals ? pushAccessor(flipX ? negateX(t.normals) : t.normals, 'VEC3', 5126, 34962) : zerosFor(count);
            return entry;
          });
        }
        // Occlusion: which zone combination each triangle belongs to, so the game can hide the
        // skin under a shirt at run time instead of the converter deciding once and for all.
        if (p.zones?.length && keepZones) prim.extras = { zones: Array.from(p.zones) };
        primitives.push(prim);
      }
    }
    const gltfMesh = { name: mesh.name, primitives };
    if (mesh.extras) gltfMesh.extras = { ...mesh.extras };
    if (targetNames.length) {
      // glTF carries morph target names in the mesh's extras, where every loader (three included)
      // looks for them; weights start at zero so a fresh model is the unmorphed shape.
      gltfMesh.weights = targetNames.map(() => 0);
      gltfMesh.extras = { ...(gltfMesh.extras ?? {}), targetNames };
    }
    gltfMeshes.push(gltfMesh);
    const node = { name: mesh.name, mesh: gltfMeshes.length - 1 };
    if (mesh.bounds) node.extras = { bounds: mesh.bounds };
    nodes.push(node);
    const meshNode = nodes.length - 1;
    (lodSet.has(mesh) ? lodRoots : rootNodes).push(meshNode);
    for (const hp of mesh.hardpoints ?? []) {
      const [x, y, z] = hp.position;
      const node = { name: `hp:${hp.name}`, translation: [flipX ? -x : x, y, z] };
      // The hardpoint's own frame, for what hangs on it (a gun points the way its hardpoint does).
      const rotation = hardpointRotation(hp.matrix, flipX);
      if (rotation) node.rotation = rotation;
      nodes.push(node);
      (nodes[meshNode].children ??= []).push(nodes.length - 1);
    }
  }

  // Skinned models: joint nodes (already in GLTF space), one skin shared by every mesh node,
  // and baked animations as per-frame rotation and translation samplers.
  let skins;
  let gltfAnimations;
  if (skin) {
    const jointNodeIndex = [];
    const meshNodeCount = nodes.length;
    skin.joints.forEach((j) => {
      nodes.push({ name: j.name, translation: j.translation, rotation: [j.rotation[1], j.rotation[2], j.rotation[3], j.rotation[0]] });
      jointNodeIndex.push(nodes.length - 1);
    });
    skin.joints.forEach((j, i) => {
      if (j.parent >= 0) (nodes[jointNodeIndex[j.parent]].children ??= []).push(jointNodeIndex[i]);
      else rootNodes.push(jointNodeIndex[i]);
    });
    // The skeleton's hardpoints (a mount's saddle), as hp:<name> nodes under their joints: no
    // skin joint, no scene root, no channel's target, and after the joints so no index shifts.
    for (const hp of skin.hardpoints ?? []) {
      const r = hp.rotation;
      nodes.push({ name: `hp:${hp.name}`, translation: [...hp.translation], rotation: [r[1], r[2], r[3], r[0]] });
      (nodes[jointNodeIndex[hp.joint]].children ??= []).push(nodes.length - 1);
    }
    const ibm = new Float32Array(skin.inverseBind.length * 16);
    skin.inverseBind.forEach((m, i) => ibm.set(m, i * 16));
    const skeletonRoot = skin.joints.findIndex((j) => j.parent < 0);
    skins = [{ joints: jointNodeIndex, inverseBindMatrices: pushAccessor(ibm, 'MAT4', 5126), skeleton: jointNodeIndex[Math.max(0, skeletonRoot)] }];
    for (let i = 0; i < meshNodeCount; i++) if (nodes[i].mesh !== undefined) nodes[i].skin = 0;
    gltfAnimations = [];
    for (const clip of animations) {
      const input = pushAccessor(clip.times, 'SCALAR', 5126, undefined, { bounds: true });
      const n = clip.times.length;
      // With compaction a joint that never leaves its bind translation gets no track at all (three
      // blends a bone with no track toward its own value, which in these models is the bind pose),
      // and a track that never changes becomes two keys over the clip. The additive reference clip
      // keeps every track: makeClipAdditive skips a target track the reference has not got.
      let ends = null;
      const endsInput = () => (ends ??= pushAccessor(Float32Array.of(clip.times[0], clip.times[n - 1]), 'SCALAR', 5126, undefined, { bounds: true }));
      const samplers = [];
      const channels = [];
      const add = (node, path, values, size, type, bind) => {
        if (compactTracks) {
          if (bind && !clip.keepAllTracks && everyKeyEquals(values, size, bind, 1e-5)) return;
          if (n > 2 && everyKeyEquals(values, size, values.subarray(0, size), 1e-6)) {
            const two = new Float32Array(size * 2);
            two.set(values.subarray(0, size), 0);
            two.set(values.subarray(0, size), size);
            samplers.push({ input: endsInput(), output: pushAccessor(two, type, 5126), interpolation: 'LINEAR' });
            channels.push({ sampler: samplers.length - 1, target: { node, path } });
            return;
          }
        }
        samplers.push({ input, output: pushAccessor(values, type, 5126), interpolation: 'LINEAR' });
        channels.push({ sampler: samplers.length - 1, target: { node, path } });
      };
      clip.tracks.forEach((t, i) => {
        add(jointNodeIndex[i], 'rotation', t.rotations, 4, 'VEC4', null);
        add(jointNodeIndex[i], 'translation', t.translations, 3, 'VEC3', skin.joints[i].translation);
      });
      gltfAnimations.push({ name: clip.name, samplers, channels });
    }
  }

  const json = {
    asset: { version: '2.0', generator: 'swg3js converter' },
    scene: 0,
    scenes: lodRoots.length ? [{ nodes: rootNodes }, { name: 'lods', nodes: lodRoots }] : [{ nodes: rootNodes }],
    nodes,
    meshes: gltfMeshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength }],
  };
  if (skins) json.skins = skins;
  if (gltfAnimations && gltfAnimations.length) json.animations = gltfAnimations;
  if (images.length) {
    json.images = images;
    json.textures = gltfTextures;
    json.samplers = textureSamplers;
  }
  if (extensionsUsed.size) json.extensionsUsed = [...extensionsUsed];
  const jsonBytes = Buffer.from(JSON.stringify(json));
  const jsonPadded = align4(jsonBytes.length);
  const bin = Buffer.concat(buffers);
  const total = 12 + 8 + jsonPadded + 8 + bin.length;
  const out = Buffer.alloc(total);
  out.write('glTF', 0, 'latin1');
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(total, 8);
  out.writeUInt32LE(jsonPadded, 12);
  out.write('JSON', 16, 'latin1');
  jsonBytes.copy(out, 20);
  out.fill(0x20, 20 + jsonBytes.length, 20 + jsonPadded);
  const binStart = 20 + jsonPadded;
  out.writeUInt32LE(bin.length, binStart);
  out.write('BIN\0', binStart + 4, 'latin1');
  bin.copy(out, binStart + 8);
  return out;
}

function negateX(arr) {
  const out = new Float32Array(arr.length);
  for (let i = 0; i < arr.length; i += 3) {
    out[i] = -arr[i];
    out[i + 1] = arr[i + 1];
    out[i + 2] = arr[i + 2];
  }
  return out;
}

function reverseWinding(idx) {
  const out = idx.slice();
  for (let i = 0; i + 2 < out.length; i += 3) {
    const t = out[i + 1];
    out[i + 1] = out[i + 2];
    out[i + 2] = t;
  }
  return out;
}
