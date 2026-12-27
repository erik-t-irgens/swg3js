// A character assembled at run time from parts: one skeleton, a body, a head, and whatever is
// worn over them, each converted as its own GLB against the same joints.
//
// The original client works this way and so does the converter's `parts` mode: nothing is merged
// and nothing is culled ahead of time, so a shirt can come off, a body can grow a slider's worth
// of muscle, and the skin underneath is hidden only while something actually covers it.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Customizer, isRecipeMesh, recipeMeshOf, type RecipeRender, type RenderShare } from './customizer.ts';
import { characterRender } from './recipeWorker.ts';
import type { LookSources } from '../world/mobiles/lookShare.ts';
import { WornPictures, sharedImages } from '../world/sharedImages.ts';
import { markActor } from '../world/portalRender.ts';
import { HeadSplitView, SHADOW_ONLY_MASK, countSet, cullIndex, headBoneFlags, headRule, headTriangleFlags, partitionHead, splitsMesh, type HeadRule, type HeadStatusRow } from './headHide.ts';
import { fitFor, garmentMeshesOf, isHairKey, packPartOf, type ItemFit } from '../core/inventory.ts';
import { garmentMeshesOn, pieceMeshes } from './pieceMeshes.ts';
import { pickMoodClip, type RigVariants } from '../world/mobiles/moodIdle.ts';
import { wardrobeFor } from './items.ts';
import { partsToLoad } from './partsShown.ts';
import { partsFile } from './partsFile.ts';
import { movesPlugin } from '../core/moveTurns.ts';
import { floatSkinIndex, skinnedPlugin } from '../core/skinnedLoad.ts';

/** A mesh's occlusion data, as the converter carried it out of the mesh generator. */
interface PartDef {
  name: string;
  file: string;
  /** Where `file` is relative to; the parts pack's own folder unless it came from the wardrobe. */
  dir?: string;
  triangles: number;
  occlusionLayer: number;
  occludes?: string[];
  zoneNames?: string[];
  zoneCombinations?: string[][];
  fullyOccludedBy?: string[];
  body?: boolean;
  /** The shape sliders this mesh carries (blend targets), by name. */
  morphs?: string[];
}

/** A customization variable the species' skin, hair or eyes take: a palette of colours, or a choice among N textures. */
export interface CustomVariable {
  name: string;
  private: boolean;
  kind: 'palette' | 'index';
  default: number;
  /** A palette's colours, 0..255 each, in the order the variable indexes them. */
  colors?: number[][];
  palette?: string;
  /** An index variable's number of choices. */
  count?: number;
  /** Which files (shaders, texture renderers) read it. */
  sources: string[];
  /** The meshes it was met on (a private variable belongs to each of these separately). */
  meshes?: string[];
}

/** One playable species and gender, as characters/index.json lists it. */
export interface SpeciesEntry {
  id: string;
  species: string;
  gender: string;
  template: string;
  skeleton: string;
  parts: number;
  morphs: string[];
  variables: CustomVariable[];
  jkaClips: number;
  wardrobe: string | null;
}

const speciesIndex = new Map<string, Promise<SpeciesEntry[]>>();

/** The species index, or an empty list when the pack has none (only the one character converted by hand); fetched once. */
export function loadSpeciesIndex(baseUrl: string): Promise<SpeciesEntry[]> {
  let p = speciesIndex.get(baseUrl);
  if (!p) {
    p = (async () => {
      try {
        const res = await fetch(`${baseUrl}assets-private/characters/index.json`);
        if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return [];
        return ((await res.json()) as { species: SpeciesEntry[] }).species ?? [];
      } catch {
        return [];
      }
    })();
    speciesIndex.set(baseUrl, p);
  }
  return p;
}

/**
 * A species' rig file is its animations alone, and hundreds of megabytes of them (twelve
 * hundred clips); parsed once per file and shared, since clips are read-only data any number
 * of mixers can play. Without this every fighter spawned parsed the whole file again.
 */
const rigClips = new Map<string, Promise<THREE.AnimationClip[]>>();
/** The same clips once parsed, by rig URL: what a caller that must not wait (a spawn) may borrow. */
const rigClipsParsed = new Map<string, THREE.AnimationClip[]>();
/**
 * Each parsed rig's selector branches, from its parts manifest, by the same rig URL: what a person
 * standing in a mood is lent its idle from (`parsedRigMood`).
 */
const rigVariantsParsed = new Map<string, RigVariants>();
/** The wardrobes' catalogues, one fetch per folder however many characters dress from it. */
const wardrobes = new Map<string, Promise<(Wardrobe & { skeleton?: string }) | null>>();
/** The ones that have landed, by folder, for a report that must fetch nothing (`Character.wardrobesNow`). */
const wardrobesLanded = new Map<string, Wardrobe & { skeleton?: string }>();

/**
 * The shaders a garment's bare skin wears: the archives' own generic names, which carry no texture
 * because the client filled each in from whoever was wearing the garment.
 *
 * Measured over the whole wardrobe, every textureless material but one is one of exactly three:
 * `skin_body` (154), `skin_leccu` (13) and `skin_skull` (10). The part is what the name says, and
 * the wearer's own material for that part is the one whose name ends the same way -- `twk_f_leccu`
 * for a Twi'lek's head-tails, `hum_m_body` for a human's midriff.
 */
const SKIN_SHADER = /(^|\/)skin_([a-z0-9]+)\.sht$/i;

/**
 * Where a species names a part differently from the garment.
 *
 * One entry, and it is read off the packs rather than guessed: a human's head material is
 * `hum_f_head`, a Twi'lek's is `twk_f_skull`, and a garment asks for `skin_skull` either way.
 */
const SKIN_PART_ALSO: Record<string, string[]> = { skull: ['skull', 'head'] };

/** A mesh's material name, taking the first of a multi-material. */
function materialName(m: THREE.Material | THREE.Material[]): string {
  return (Array.isArray(m) ? m[0]?.name : m.name) ?? '';
}

/** Which part of the body a generic skin material is, or null for a material that is not one. */
function skinPartOf(name: string): string | null {
  return SKIN_SHADER.exec(name)?.[2]?.toLowerCase() ?? null;
}

/** How a character is loaded when it is not a player species as the game ships it. */
export interface CharacterOptions {
  /**
   * The folder parts.json and its meshes live in, under assets-private/ (`mobiles/models/<app>/`,
   * a creature or NPC's own parts); the species folder `characters/<id>/` when left out.
   */
  dir?: string;
  /** Play these clips instead of fetching the manifest's rig (an animation pack's, renamed). */
  clips?: THREE.AnimationClip[] | null;
  /**
   * Do not fetch the rig at all: the skeleton comes from the first part, as it always did, and the
   * clips are `clips` or none. A species rig is two hundred megabytes of Jedi Academy and SWG
   * clips; an NPC that plays its own animation pack must never pay for it.
   */
  skipRig?: boolean;
  /**
   * Built once to be shared with other characters of the same body (a look the mobiles stand, never a
   * player): its renders go through this share, and where each mesh came from is kept so the finished
   * look can be put on the shared pieces (`lookSources`, src/world/mobiles/lookShare.ts).
   */
  share?: RenderShare;
  /**
   * Where the colour recipes render: left out, the worker every character shares (`characterRender`,
   * recipeWorker.ts), so a recolour never stops the frame; null on this thread, between frames. A look built
   * to `share` always renders here, through its share.
   */
  renderOff?: RecipeRender | null;
}

/** Re-point a skinned mesh's joint indices from its own skeleton's order to `target`'s, by joint name; a joint the target lacks goes to its root. */
function remapSkin(s: THREE.SkinnedMesh, target: THREE.Skeleton): void {
  const own = s.skeleton?.bones ?? [];
  if (!own.length) return;
  const index = new Map(target.bones.map((b, i) => [b.name, i]));
  const map = own.map((b) => index.get(b.name) ?? -1);
  if (map.every((v, i) => v === i)) return;
  const missing = own.filter((_, i) => map[i] < 0).map((b) => b.name);
  if (missing.length) console.info(`wearable ${s.name}: ${missing.length} joints this skeleton lacks (${missing.slice(0, 4).join(', ')}) ride its root`);
  const attr = s.geometry.getAttribute('skinIndex');
  if (!attr) return;
  const out = new Float32Array(attr.count * attr.itemSize);
  for (let i = 0; i < attr.count; i++) {
    for (let c = 0; c < attr.itemSize; c++) {
      const v = map[attr.getComponent(i, c)] ?? -1;
      out[i * attr.itemSize + c] = v < 0 ? 0 : v;
    }
  }
  // Floats, as every skinned mesh's joints are stored at load (`skinnedLoad.ts`): unsigned shorts here would make
  // Direct3D 11 build a second vertex shader at the piece's first draw, which is what the load's own pass ends.
  s.geometry.setAttribute('skinIndex', floatSkinIndex(out, attr.itemSize));
}

/** The blade's axis in a hand bone's own frame, for each hand. */
export interface GripAxes {
  right?: { bone: string; axis: number[] };
  left?: { bone: string; axis: number[] };
  /** The axes read from the game's own tag geometry, when the importer could, as an alternative to the solved ones. */
  tags?: { right?: { bone: string; axis: number[] }; left?: { bone: string; axis: number[] } };
}

export interface PartsManifest {
  id: string;
  species?: string;
  gender?: string;
  template?: string;
  skeleton: string;
  rig: { file: string; joints: number; clips: number };
  joints: number;
  parts: PartDef[];
  /** What the conversion dressed this character in; worn on load unless told otherwise. */
  defaultWear?: string[];
  /** Animation metadata the GLB cannot hold: which clips hold their last frame, and clip speeds. */
  jkaClips?: Record<string, { loop: boolean }>;
  /** Where the blade points in each hand, solved from Jedi Academy's swings (see the importer). */
  jkaGrip?: GripAxes;
  /** Clips that move only part of the skeleton, with the joints they drive. */
  partialClips?: Record<string, string[]>;
  /** Selector branches by clip: the variable and every value that picks the clip. */
  variants?: Record<string, { variable: string; values: string[] }>;
  clipSpeeds?: Record<string, number>;
  scale?: number;
  customization?: string[];
  /** The customization variables, structured, and the values the pack was baked with. */
  variables?: CustomVariable[];
  values?: Record<string, number>;
}

/** The converted catalogue of everything a species can wear. */
export interface Wardrobe {
  species: string;
  gender: string;
  items: {
    id: string;
    kind: string;
    gender: string;
    /** The item's template; null on an entry of ours (`ours`), which no template names. */
    template: string | null;
    parts: PartDef[];
    /** The game's name and description (null when its string tables lack them); absent on a pack converted before they were read. */
    name?: string | null;
    description?: string | null;
    /** The body slots it takes: alternatives, each a list of slots (the game's arrangement); null when none. */
    slots?: string[][] | null;
    /** Its picture, relative to the wardrobe folder. */
    icon?: string | null;
    /** Species that cannot wear it or wear it unseen (the client's appearance table), by species id. */
    fit?: ItemFit;
    /** The appearance converted; null on a worn-unseen entry (no meshes). */
    sat?: string | null;
    /**
     * What it takes (tools/swg/dye.mjs): a colour of the game's (a palette or a texture choice a recipe reads), a
     * dye of ours (`/private/index_color_dye`, for a piece the game gave no colour), or nothing; absent on a pack
     * converted before the dye.
     */
    colour?: 'palette' | 'dye' | 'none';
    /** For a dyed piece, how much of what is drawn of it the dye reaches, 0..1. */
    dyeCover?: number;
    /**
     * The game's own colour variables its recipes read, with their palettes' colours (the converter's
     * list; our dye is not on it): what the backpack's small swatch reads a palette index by.
     */
    variables?: { name: string; private: boolean; kind?: 'palette' | 'index'; default?: number; palette?: string; colors?: number[][] }[];
    /**
     * An entry of ours (tools/swg/oursEntries.mjs): SOE's art that no template names, stood by a row of our table and
     * marked so in every menu; a hairstyle of ours carries the species and genders it fits (`fits`), having no template.
     */
    ours?: boolean;
    fits?: string[];
    /** For an entry of ours that is another make of one of the game's pieces, that piece's id: worn and given, never drawn at random. */
    like?: string;
    /** The cuts other bodies wear of an entry of ours, by species id: read through `wardrobeFor` (items.ts), never straight. */
    cuts?: { species: string[]; sat: string; parts: PartDef[] }[];
  }[];
  /** The entries of ours this folder was converted with (the wardrobe's own key in the table, how many stood, how many the mount lacked). */
  ours?: { key: string; taken: number; missing: number };
}

/** What first person does with one part, worked out once (Character.prepareHead) from its data and its skin. */
interface PartHead {
  rule: HeadRule;
  why: string;
  triangles: number;
  headTriangles: number;
  /** Each mesh's layers outside first person (the actor layer included). */
  masks: number[];
  /** Per mesh, the triangle in `fullIndices` its head starts at; the triangle count when it has none. */
  headFrom: number[];
  /** The split meshes' draw hooks; null for a mesh that is not split. */
  views: (HeadSplitView | null)[];
}

/** One loaded part: its meshes, bound to the shared skeleton, and what it hides. */
interface Part {
  /**
   * What this is called when putting it on or taking it off: a catalogue item's id, or the mesh
   * name for the body and the pieces the character was converted wearing.
   *
   * It cannot be the mesh name for catalogue items. Hundreds of distinct things in the game share
   * one mesh -- ten necklaces are all `necklace_s02_m_l0`, and a belt is reachable as both a belt
   * and a bandolier -- so keying by mesh made them the same object, and asking for one of them
   * gave back whichever had claimed the mesh last.
   */
  key: string;
  defs: PartDef[];
  meshes: THREE.SkinnedMesh[];
  /** Full index buffer per mesh, to rebuild from when what covers it changes. */
  fullIndices: Uint32Array[];
  worn: boolean;
  /** Layer and zones of the outermost def, which is what decides occlusion for the whole item. */
  layer: number;
  occludes: string[];
  body: boolean;
  /** A catalogue item's kind and template (none for the pack's own parts), for what first person does with it. */
  meta: { kind?: string; template?: string };
  /** What first person does with it, once the character has been prepared (prepareHead); null before. */
  head: PartHead | null;
}

export class Character {
  readonly group = new THREE.Group();
  readonly clips: THREE.AnimationClip[];
  private readonly parts = new Map<string, Part>();
  private readonly morphs = new Map<string, THREE.Mesh[]>();
  /** Shared by every part; taken from the first one loaded, which brings its bones with it. */
  private skeleton: THREE.Skeleton | null = null;
  private dir = '';
  private wardrobe: Wardrobe | null = null;
  /** Live colours and choices, when a pack carries the recipes (customize.json): the parts pack's, and the wardrobe's once an item is worn. */
  customizer: Customizer | null = null;
  private pendingCustomizer: Customizer | null = null;

  /** What its parts wear of the game's one list of pictures (`sharedImages.ts`), a piece taken off among them: it stays loaded. */
  private readonly pictures = new WornPictures();

  /** The normal maps' scale for the live recipes' maps, set from the settings before a character loads. */
  static readonly normalScale = new THREE.Vector2(1, 1);

  private constructor(readonly manifest: PartsManifest, clips: THREE.AnimationClip[]) {
    this.clips = clips;
  }

  /**
   * Load a character's rig and its body and head. Worn items come later through `wear`, so a
   * naked character is cheap and dressing is a small download rather than another whole model.
   */
  static async load(baseUrl: string, id = 'human_male', wear?: string[], opts: CharacterOptions = {}): Promise<Character> {
    const dir = opts.dir ? `${baseUrl}assets-private/${opts.dir.replace(/\/?$/, '/')}` : `${baseUrl}assets-private/characters/${id}/`;
    // Fetched and parsed once a folder for the session (`partsFile.ts`): every dressed person's look of one body reads
    // the same 700 KB, and parsing it again for each was main-thread work for nothing. Nothing writes to it.
    const manifest = (await partsFile(dir)) as PartsManifest | null;
    if (!manifest) throw new Error(`no parts for ${id}`);
    // Its twelve hundred moves by turns in play, so that somebody of a species not seen yet does not stop the game.
    const loader = new GLTFLoader().register(skinnedPlugin).register(movesPlugin);
    // The rig file is animations only -- it has no mesh, so nothing in it builds a skeleton. The
    // skeleton comes from the first part instead, where the loader makes a real one out of that
    // file's own inverse bind matrices. Every part carries the same matrices for the same joints
    // in the same order (the converter writes them from one skeleton), so one of them is the one.
    let clipList: THREE.AnimationClip[];
    if (opts.clips) clipList = opts.clips;
    else if (opts.skipRig) clipList = [];
    else {
      const rigUrl = dir + manifest.rig.file;
      let clips = rigClips.get(rigUrl);
      if (!clips) {
        clips = loader.loadAsync(rigUrl).then((rig) => {
          rigClipsParsed.set(rigUrl, rig.animations);
          rigVariantsParsed.set(rigUrl, manifest.variants ?? {});
          return rig.animations;
        });
        rigClips.set(rigUrl, clips);
        clips.catch(() => rigClips.delete(rigUrl));
      }
      clipList = await clips;
    }
    const character = new Character(manifest, clipList);
    character.dir = dir;
    if (opts.share) character.sources = new WeakMap();
    const dress = new Set(wear ?? manifest.defaultWear ?? []);
    // Every mesh of the appearance itself, whatever its layer (partsShown.ts).
    const wanted = partsToLoad(manifest.parts, dress);
    if (!wanted.length) throw new Error(`${id}: the parts pack has nothing to show`);
    try {
      for (const def of wanted) await character.addPart(def.name, [def], true);
      if (!character.skeleton) throw new Error(`${id}: no part carried a skeleton`);
    } catch (err) {
      character.letGo();
      throw err;
    }
    character.applyOcclusion();
    // A look built to share renders through its share, never the customizer's private branch (`renderOff` stays null
    // for it, or it would hold textures of its own); the share's renders are made in the characters' worker all the
    // same (`shareRender`, the performance pass's second wave). Every other character renders in that worker
    // (`characterRender`), which also hands back the normal map and splits a glowing piece.
    const off = opts.share ? null : opts.renderOff === undefined ? characterRender : opts.renderOff;
    const customizer = new Customizer(off, { putsGlow: !!off });
    customizer.share = opts.share ?? null;
    customizer.shareRender = opts.share ? (opts.renderOff ?? characterRender) : null;
    customizer.normalScale.copy(Character.normalScale);
    customizer.materialsFor = (name, mesh) => character.materialsNamed(name, mesh);
    // The pack's values are the manifest's; ours start there, and the recipes render only when a value moves.
    for (const [k, v] of Object.entries(manifest.values ?? {})) customizer.values.set(k, v);
    if (await customizer.addSource(dir)) character.customizer = customizer;
    else character.pendingCustomizer = customizer;
    return character;
  }

  /**
   * The character is leaving for good: the pictures its parts brought given back to the list, where they go with their last
   * wearer. Whoever drops a character calls it, a window still drawing the figure holding them for itself. Nothing else of it
   * is freed, a piece that lands afterwards keeps nothing, and a second time does nothing.
   */
  letGo(): void {
    this.pictures.give();
  }

  /**
   * A species rig's clips that have already been parsed, without waiting and without starting a
   * fetch: the one whose URL holds `prefer` (a species id) when there is one, else any. The
   * humanoid species share one skeleton, so any of them drives any other. Null when none is in.
   */
  static parsedRigClips(prefer?: string): THREE.AnimationClip[] | null {
    let any: THREE.AnimationClip[] | null = null;
    for (const [url, clips] of rigClipsParsed) {
      if (prefer && url.includes(`/characters/${prefer}/`)) return clips;
      any ??= clips;
    }
    return any;
  }

  /**
   * The idle a mood picks in a species rig that has already been parsed (`moodIdleName`), as a clip to
   * lend a mobile: the rig for `prefer` when it is in, else any, and never a fetch. Null when no rig is
   * in or the rig has no branch for the mood, which leaves the body in its own idle.
   */
  static parsedRigMood(mood: string, prefer?: string): THREE.AnimationClip | null {
    return pickMoodClip(mood, rigClipsParsed, rigVariantsParsed, prefer);
  }

  /**
   * The catalogue of a wardrobe folder (a full URL ending in `/`: a species' `wardrobe/<w>/`, or
   * `mobiles/wearables/<folder>/`), fetched once per folder however many characters dress from
   * it; null when the folder has none. Each item's meshes are marked as living beside it.
   */
  static wardrobeAt(dir: string): Promise<(Wardrobe & { skeleton?: string }) | null> {
    let p = wardrobes.get(dir);
    if (!p) {
      p = fetch(`${dir}wardrobe.json`)
        .then(async (res) => {
          if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
          const w = (await res.json()) as Wardrobe & { skeleton?: string };
          // Each item's meshes live beside the catalogue, not in the character's own folder.
          for (const item of w.items ?? []) {
            for (const part of item.parts ?? []) part.dir ??= dir;
            for (const cut of item.cuts ?? []) for (const part of cut.parts) part.dir ??= dir;
          }
          wardrobesLanded.set(dir, w);
          return w;
        })
        .catch(() => null);
      wardrobes.set(dir, p);
    }
    return p;
  }

  /** Every wardrobe catalogue already fetched, by folder: what a report reads without fetching one (`__debug.late()`). */
  static wardrobesNow(): ReadonlyMap<string, Wardrobe & { skeleton?: string }> {
    return wardrobesLanded;
  }

  /**
   * Put on one item from a named wardrobe folder (a full URL ending in `/`): another species'
   * wardrobe, or the wearables only NPCs wear. Found by its id, else by the part name it is worn
   * under. The folder's colour recipes join the character's first, so a value set for the item
   * after it is on renders it. False when the folder or the item is not there.
   */
  async wearItemFrom(dir: string, id: string, partName?: string): Promise<boolean> {
    const found = await Character.wardrobeAt(dir);
    if (!found) return false;
    const w = wardrobeFor(found, this.manifest.id);
    const item = w.items.find((i) => i.id === id) ?? (partName ? w.items.find((i) => i.parts.some((p) => p.name === partName)) : undefined);
    if (!item || !item.parts.length) return false;
    const cz = this.customizer ?? this.pendingCustomizer;
    if (cz && (await cz.addSource(dir)) && !this.customizer) this.customizer = cz;
    const key = item.id;
    const existing = this.parts.get(key);
    if (existing) existing.worn = true;
    else await this.addPart(key, item.parts, true, { kind: item.kind, template: item.template ?? undefined });
    this.applyOcclusion();
    return true;
  }

  /** Put on a worn item by part name, loading it the first time. */
  async wear(name: string): Promise<boolean> {
    const existing = this.parts.get(name);
    if (existing) {
      existing.worn = true;
      this.applyOcclusion();
      return true;
    }
    const def = this.manifest.parts.find((p) => p.name === name);
    if (!def) return false;
    await this.addPart(name, [def], true);
    this.applyOcclusion();
    return true;
  }

  /** Take a worn item off. Its meshes stay loaded, so putting it back on costs nothing. */
  remove(key: string): boolean {
    const part = this.parts.get(key);
    // Only the character's own body and head are fixed. Occlusion layer says nothing about
    // whether a thing can come off -- 69 catalogue items sit at layer 0 because they cover
    // nothing, and refusing those made them impossible to take off once worn.
    if (!part || part.body) return false;
    part.worn = false;
    this.applyOcclusion();
    return true;
  }

  /**
   * Load every mesh of one thing -- an item or a base part -- and register it under `key`. `meta` is a
   * catalogue item's kind and template (the pack's own parts have none; hair is known by its key).
   */
  private async addPart(key: string, defs: PartDef[], worn: boolean, meta: { kind?: string; template?: string } = {}): Promise<void> {
    const meshes: THREE.SkinnedMesh[] = [];
    const fullIndices: Uint32Array[] = [];
    const scenes: THREE.Object3D[] = [];
    for (const def of defs) {
      const url = (def.dir ?? this.dir) + def.file;
      // Float32 joints and the morph ladder at load (`skinnedLoad.ts`), before anything draws the piece.
      const gltf = await new GLTFLoader().register(skinnedPlugin).register((p) => sharedImages.plugin(p)).loadAsync(url);
      // A window with a renderer of its own may show any piece (the wardrobe's, the select screen's, the dresser's).
      await this.pictures.land(gltf, true);
      scenes.push(gltf.scene);
      const own: THREE.SkinnedMesh[] = [];
      gltf.scene.traverse((o) => {
        const s = o as THREE.SkinnedMesh;
        if (s.isSkinnedMesh) own.push(s);
      });
      meshes.push(...own);
      own.forEach((s, index) => this.sources?.set(s, { file: url, index }));
    }
    const first = !this.skeleton;
    if (first) {
      const owner = meshes.find((m) => m.skeleton);
      if (owner) this.skeleton = owner.skeleton;
    }
    // Where the shape sliders sit now: a piece put on later takes the same shape, or it would
    // fit the body the pack was converted with rather than the one it is worn on.
    const shape = this.morphValues();
    for (const s of meshes) {
      // Later parts drop their own copy of the bones and drive the shared ones. Their bind matrix
      // is their own: it says where the mesh sits relative to the skeleton, which the shared
      // inverse bind matrices (identical across parts) then undo. A piece made for another
      // species' skeleton (a human's shirt on a Rodian) lists its joints in another order, or
      // has some this skeleton lacks: its skin indices are re-pointed by joint name first, a
      // missing joint going to the root, or the renderer meets an undefined bone and stops.
      if (!first && this.skeleton) {
        remapSkin(s, this.skeleton);
        s.bind(this.skeleton, s.bindMatrix);
      }
      s.castShadow = true;
      s.receiveShadow = true;
      s.frustumCulled = false;
      // A piece loaded to be put on later (loadPiece) must never show before it is prepared.
      s.visible = worn;
      const idx = s.geometry.getIndex();
      fullIndices.push(idx ? Uint32Array.from(idx.array as ArrayLike<number>) : new Uint32Array(0));
      if (s.morphTargetDictionary) {
        for (const [morph, index] of Object.entries(s.morphTargetDictionary)) {
          (this.morphs.get(morph) ?? this.morphs.set(morph, []).get(morph)!).push(s);
          // Where a slider stood as the first mesh carrying it loaded, before anybody moved it (`resetShape`).
          if (!this.restMorphs.has(morph) && s.morphTargetInfluences) this.restMorphs.set(morph, s.morphTargetInfluences[index]);
          if (morph in shape && s.morphTargetInfluences) s.morphTargetInfluences[index] = shape[morph];
        }
      }
    }
    // The first part brings the bone hierarchy the animations drive, so its whole scene goes in.
    // The rest contribute meshes only; their bones would be a second, unanimated skeleton.
    if (first) for (const sc of scenes) this.group.add(sc);
    else for (const m of meshes) this.group.add(m);
    // Actors draw in every pass, inside a building as well as out: a piece put on after the rig
    // was marked would otherwise be left on the world layer, and vanish indoors (leaving the
    // head and hands, which the body's own mesh carries).
    for (const sc of scenes) markActor(sc);
    for (const m of meshes) markActor(m);
    // The outermost def decides how the whole item occludes. No defs is a worn-unseen item: it takes
    // its slots and draws nothing.
    const outer = defs.length ? defs.reduce((a, b) => (b.occlusionLayer > a.occlusionLayer ? b : a)) : null;
    this.parts.set(key, {
      key,
      defs,
      meshes,
      fullIndices,
      worn,
      layer: outer?.occlusionLayer ?? 0,
      occludes: outer?.occludes ?? [],
      body: !!outer?.body,
      meta: { kind: meta.kind ?? (isHairKey(key) ? 'hair' : undefined), template: meta.template },
      head: null,
    });
    // Bare skin a garment leaves showing takes the wearer's own skin, which is the whole of why a
    // bikini, a bustier and the Ithorian trousers came out stark white.
    this.wearSkinOn(meshes);
    // Put on after the character was prepared for first person: worked out now (after markActor
    // above, so the masks it saves carry the actor layer).
    if (this.headPrepared) this.prepareHeadOf(this.parts.get(key)!);
    // A part loaded after a colour changed takes the rendered texture too (once it is registered,
    // so its materials are found), and one that reads a chosen colour is rendered in it.
    this.customizer?.reapply();
  }

  /**
   * A garment's bare skin wears the **wearer's** skin, not a blank.
   *
   * A bikini's midriff, a bustier's shoulders and the Ithorian trousers' legs are part of the
   * garment's own mesh, and the client gave those triangles the body shader of whoever was wearing
   * it -- which is how a Twi'lek's lekku pattern and a character's own tone and tattoos reach a
   * piece of clothing. The archives name that material generically, `shader/skin_body.sht`, with no
   * texture of its own; converted as it stands it is a material with no map, which draws as a flat
   * pale grey and reads as a missing texture. Measured over the wardrobe: 178 materials on 4 species
   * folders, every single one of them that shader and nothing else.
   *
   * So a mesh wearing one is given the wearer's own material for that part outright, the one the
   * customizer renders the skin into. One material shared rather than a copy, so a change of skin
   * colour reaches the clothes on the same frame it reaches the body and costs nothing -- and a
   * Twi'lek's lekku pattern reaches a hat's head-tails the same way.
   */
  private wearSkinOn(meshes: THREE.SkinnedMesh[]): void {
    for (const m of meshes) if (skinPartOf(materialName(m.material))) this.bareSkin.add(m);
    if (!this.bareSkin.size) return;
    for (const m of [...this.bareSkin]) {
      const part = skinPartOf(materialName(m.material));
      if (!part) {
        this.bareSkin.delete(m);
        continue;
      }
      const own = this.skinMaterialFor(part);
      // Not yet: the body is put on after some of what it is worn under, which is the ordinary order
      // for a species pack's own dress. It waits, and every wait is tried again on the next piece.
      if (!own) continue;
      m.material = own;
      this.bareSkin.delete(m);
    }
  }

  /** Worn meshes whose bare skin is waiting for a body to take its colour from. */
  private readonly bareSkin = new Set<THREE.SkinnedMesh>();

  /**
   * Where each mesh came from, its part file and its place among that file's meshes, kept only for a
   * character built to share (`CharacterOptions.share`). Null for everyone else.
   */
  private sources: WeakMap<THREE.Mesh, { file: string; index: number }> | null = null;

  /**
   * What a character is made of and, for one built to share, where each mesh came from, for putting it on
   * the shared pieces once it is finished (`shareLook`). The skeleton is named by the folder it came from:
   * every part is fitted to that folder's first part.
   */
  lookSources(): LookSources {
    return { root: this.group, skeleton: this.dir, meshSource: (m) => this.sources?.get(m) ?? null };
  }

  /**
   * The wearer's own material for one part of the body: the one whose name ends the same way the
   * garment's generic one does, and never a generic one itself. Null before that part is on.
   */
  private skinMaterialFor(part: string): THREE.Material | null {
    const names = SKIN_PART_ALSO[part] ?? [part];
    for (const want of names) {
      const suffix = new RegExp(`_${want}\\.sht(@|$)`, 'i');
      for (const p of this.parts.values()) {
        for (const m of p.meshes) {
          const name = materialName(m.material);
          if (skinPartOf(name) || !suffix.test(name)) continue;
          return Array.isArray(m.material) ? m.material[0] : m.material;
        }
      }
    }
    return null;
  }

  /** First person: read by the split meshes' draw hooks, so it is an object they hold, not a field of this. */
  private readonly fp = { hidden: false };
  /** 1 for each bone of the shared skeleton that is the head or below it; set by prepareHead. */
  private headFlags: Uint8Array | null = null;
  private headPrepared = false;

  /**
   * Work out once which triangles are the head (the local player only: Player.attachRig, through the
   * rig). Everything put on afterwards is worked out as it goes on. `head` is the rig's head bone; the
   * skeleton's `Head` when null.
   */
  prepareHead(head: THREE.Bone | null): void {
    if (this.headPrepared || !this.skeleton) return;
    this.headPrepared = true;
    const bone = head ?? this.skeleton.bones.find((b) => /^head$/i.test(b.name)) ?? null;
    this.headFlags = headBoneFlags(this.skeleton.bones, bone);
    for (const part of this.parts.values()) this.prepareHeadOf(part);
    this.applyOcclusion();
  }

  /** What first person does with one part: the rule, and for a split one its index reordered with the head last. */
  private prepareHeadOf(part: Part): void {
    // A worn-unseen item (an empty part) draws nothing, so first person has nothing to hide of it.
    if (part.meshes.length === 0) {
      part.head = { rule: 'none', why: 'no meshes', triangles: 0, headTriangles: 0, masks: [], headFrom: [], views: [] };
      return;
    }
    const inHead = this.headFlags!;
    const perMesh: Uint8Array[] = [];
    let triangles = 0;
    let headTriangles = 0;
    part.meshes.forEach((mesh, i) => {
      const full = part.fullIndices[i];
      const tris = full.length / 3;
      const g = mesh.geometry;
      const si = g.getAttribute('skinIndex');
      const sw = g.getAttribute('skinWeight');
      const flags = tris && si && sw ? headTriangleFlags(full, tris, si, sw, inHead) : new Uint8Array(tris);
      perMesh.push(flags);
      triangles += tris;
      headTriangles += countSet(flags);
    });
    const { rule, why } = headRule({ kind: part.meta.kind, template: part.meta.template, body: part.body, defs: part.defs, triangles, headTriangles });
    const head: PartHead = { rule, why, triangles, headTriangles, masks: part.meshes.map((m) => m.layers.mask), headFrom: [], views: [] };
    part.meshes.forEach((mesh, i) => {
      const full = part.fullIndices[i];
      const flags = perMesh[i];
      if (!splitsMesh(rule, countSet(flags), mesh.geometry.groups.length)) {
        head.headFrom.push(full.length / 3);
        head.views.push(null);
        return;
      }
      const p = partitionHead(full, flags, readZones(mesh));
      part.fullIndices[i] = p.index;
      if (p.zones) mesh.geometry.userData.zones = p.zones;
      mesh.geometry.setIndex(new THREE.BufferAttribute(p.index, 1));
      head.headFrom.push(p.headFrom);
      head.views.push(new HeadSplitView(mesh, this.fp));
    });
    part.head = head;
  }

  /** The whole-hidden parts' layers for the view out of the eyes or not; nothing else changes on a toggle. */
  private applyHeadLayers(): void {
    for (const part of this.parts.values()) {
      const h = part.head;
      if (h?.rule !== 'whole') continue;
      part.meshes.forEach((m, i) => (m.layers.mask = this.fp.hidden ? SHADOW_ONLY_MASK : h.masks[i]));
    }
  }

  /** What first person does with each worn part, for `__debug.fpHead()`. */
  headStatus(): HeadStatusRow[] {
    return [...this.parts.values()]
      .filter((p) => p.worn)
      .map((p) => ({
        name: p.key,
        rule: p.head?.rule ?? 'none',
        why: p.head ? p.head.why : 'not prepared',
        triangles: p.head?.triangles ?? 0,
        headTriangles: p.head?.headTriangles ?? 0,
        // A split part hides something only where a mesh of it was split.
        hiddenNow: this.fp.hidden && !!p.head && (p.head.rule === 'whole' || p.head.views.some((v) => v !== null)),
      }));
  }

  /**
   * Out of the eyes: the head, the hair and anything worn on the head draw into the shadows only
   * (headHide.ts). A toggle writes a few layer masks and nothing else: no re-cull, no allocation.
   */
  setHeadHidden(hidden: boolean): void {
    if (this.fp.hidden === hidden) return;
    this.fp.hidden = hidden;
    if (hidden && !this.headPrepared) this.prepareHead(null);
    this.applyHeadLayers();
  }

  /**
   * Hide the skin under whatever is worn. Zones are named across meshes, so a shirt saying it
   * hides "chest" removes exactly the body triangles the mesh marked as chest -- the original
   * client's own scheme, applied per frame's worth of dressing rather than at conversion time.
   */
  private applyOcclusion(): void {
    this.customizer?.invalidate();
    // What is on is visible to start with; culling below may then hide a whole mesh. Visibility is
    // the wardrobe's alone: first person uses layers, so the shadow keeps the head.
    for (const part of this.parts.values()) for (const m of part.meshes) m.visible = part.worn;
    // Outermost layers hide the zones of everything under them, and a layer's hiding only takes
    // effect below it -- two garments on the same layer do not cut holes in each other.
    const byLayer = [...this.parts.values()].filter((p) => p.worn).sort((a, b) => b.layer - a.layer);
    const hidden = new Set<string>();
    const pending = new Set<string>();
    let layer = Number.POSITIVE_INFINITY;
    for (const part of byLayer) {
      if (part.layer < layer) {
        for (const z of pending) hidden.add(z);
        pending.clear();
        layer = part.layer;
      }
      this.cull(part, hidden);
      for (const z of part.occludes) pending.add(z);
    }
    // Last, over every part: what first person keeps on the shadow layer at the moment.
    this.applyHeadLayers();
  }

  /** Drop the triangles of `part` whose zone combination is entirely covered. */
  private cull(part: Part, hidden: Set<string>): void {
    // Each def owns its own zones; a mesh is culled against the def it came from.
    const defFor = (i: number) => part.defs[Math.min(i, part.defs.length - 1)];
    part.meshes.forEach((mesh, i) => {
      const def = defFor(i);
      const combos = def.zoneCombinations ?? [];
      const covered = combos.map((zones) => zones.length > 0 && zones.every((z) => hidden.has(z)));
      const whole = (def.fullyOccludedBy ?? []).length > 0 && def.fullyOccludedBy!.every((z) => hidden.has(z));
      const full = part.fullIndices[i];
      // A mesh first person splits: its head triangles are last in `full`, from `headFrom` on.
      const view = part.head?.views[i] ?? null;
      const headFrom = part.head?.headFrom[i] ?? full.length / 3;
      if (whole) {
        mesh.visible = false;
        return;
      }
      const zones = (mesh.geometry.userData.zones ?? (mesh.geometry.userData.zones = readZones(mesh))) as number[] | null;
      if (!zones || !covered.some(Boolean)) {
        // A split mesh's partitioned index has the loader's count in another order, so only identity
        // says it is in place. Every other mesh keeps the count test: `fullIndices` is always a copy,
        // and an identity test would swap every loader index for the copy on first use.
        const idx = mesh.geometry.getIndex();
        if (view ? idx?.array !== full : idx?.count !== full.length) mesh.geometry.setIndex(new THREE.BufferAttribute(full, 1));
        if (view) view.count = headFrom * 3;
        return;
      }
      // cullIndex keeps the order, so the head triangles still kept are still last.
      const c = cullIndex(full, zones, covered, headFrom);
      mesh.geometry.setIndex(new THREE.BufferAttribute(c.index, 1));
      if (view) view.count = c.body * 3;
    });
  }

  /**
   * The converted catalogue for this species: every wearable and hairstyle, with what each hides.
   * Loaded once and kept, because it is a large file and the whole list is what a wardrobe is for.
   */
  async catalogue(baseUrl: string): Promise<Wardrobe> {
    if (this.wardrobe) return this.wardrobe;
    // The species' own wardrobe, else the human one of the same gender: the humanoid species
    // share a skeleton, and every wearable is weighted to it, so the same meshes fit them all.
    const gender = this.manifest.gender ?? (/female/.test(this.manifest.id) ? 'female' : 'male');
    let dir = '';
    let w: Wardrobe | null = null;
    // The species index says which wardrobe folder each species dresses from (its own, or the
    // human one of its gender), so no folder that is not there is asked for; without an index
    // the folders are tried in that order.
    const listed = (await loadSpeciesIndex(baseUrl)).find((s) => s.id === this.manifest.id)?.wardrobe;
    for (const cand of listed ? [listed] : [this.manifest.id, `human_${gender}`]) {
      const d = `${baseUrl}assets-private/wardrobe/${cand}/`;
      const found = await Character.wardrobeAt(d);
      if (!found) continue;
      if (cand !== this.manifest.id && found.skeleton && found.skeleton.toLowerCase() !== this.manifest.skeleton.toLowerCase()) continue;
      dir = d;
      w = found;
      break;
    }
    if (!w) throw new Error(`no wardrobe for ${this.manifest.id}`);
    // The wardrobe's own colour recipes join the character's.
    const cz = this.customizer ?? this.pendingCustomizer;
    if (cz && (await cz.addSource(dir)) && !this.customizer) this.customizer = cz;
    // Each item's meshes live beside the catalogue, not in the character's own folder.
    for (const item of w.items) for (const part of item.parts) part.dir = dir;
    this.wardrobe = wardrobeFor(w, this.manifest.id);
    this.wardrobeDirUrl = dir;
    return this.wardrobe;
  }

  private wardrobeDirUrl: string | null = null;

  /** The wardrobe folder `catalogue()` settled on (a full URL ending in '/'), which the items' pictures are relative to; null before. */
  get wardrobeDir(): string | null {
    return this.wardrobeDirUrl;
  }

  /** The species pack's own worn pieces: its non-body part names (`shirt_s03_m_l0`, `trn_boot_m_l0`). */
  get packParts(): string[] {
    return this.manifest.parts.filter((p) => !p.body && p.occlusionLayer > 0).map((p) => p.name);
  }

  /** The pack part that is this catalogue item (`shirt_s03` is the pack's `shirt_s03_m_l0`), or null. */
  packPartOf(id: string): string | null {
    return packPartOf(id, this.packParts);
  }

  /**
   * Whether a catalogue item goes on as an empty part: its species wears it unseen (the appearance
   * table's `:hide`), or it is a worn-unseen entry with no meshes. It takes its slots and draws nothing.
   */
  private wornUnseen(item: Wardrobe['items'][number]): boolean {
    return fitFor(item.fit, this.manifest.id, false) === 'hide' || !item.parts.length;
  }

  /** Put on a catalogue item by its template id, loading its meshes the first time. */
  async wearItem(id: string, baseUrl: string): Promise<boolean> {
    const w = await this.catalogue(baseUrl);
    const item = w.items.find((i) => i.id === id);
    if (!item) return false;
    const existing = this.parts.get(id);
    // One entry per catalogue item, holding every mesh it contributes. Two items that happen to
    // share a mesh stay two items, each with its own copy, and neither can be mistaken for the other.
    // A piece this species wears unseen is an empty part, so every path that dresses agrees on it.
    if (existing) existing.worn = true;
    else await this.addPart(id, this.wornUnseen(item) ? [] : item.parts, true, { kind: item.kind, template: item.template ?? undefined });
    this.applyOcclusion();
    return true;
  }

  /** Pieces being loaded by loadPiece, so two asks for one key load it once. */
  private readonly loading = new Map<string, Promise<void>>();

  /**
   * Make a piece ready without putting it on: loaded, hidden, registered (a pack part by its name, or a
   * catalogue item by its id). An existing part costs nothing. `found` is false when neither the pack
   * nor the wardrobe has it, or there is no wardrobe. The meshes are what the caller prepares (compiles)
   * before `putOn` shows them.
   */
  async loadPiece(key: string, baseUrl: string): Promise<{ found: boolean; meshes: THREE.Object3D[] }> {
    const found = () => ({ found: true, meshes: [...(this.parts.get(key)?.meshes ?? [])] as THREE.Object3D[] });
    const pending = this.loading.get(key);
    if (pending) await pending.catch(() => {});
    if (this.parts.has(key)) return found();
    let make: () => Promise<void>;
    const def = this.manifest.parts.find((p) => p.name === key);
    if (def) make = () => this.addPart(key, [def], false);
    else {
      let w: Wardrobe;
      try {
        w = await this.catalogue(baseUrl);
      } catch {
        return { found: false, meshes: [] };
      }
      const item = w.items.find((i) => i.id === key);
      if (!item) return { found: false, meshes: [] };
      make = () => this.addPart(key, this.wornUnseen(item) ? [] : item.parts, false, { kind: item.kind, template: item.template ?? undefined });
    }
    // Checked again after the catalogue's await: another ask may have loaded it, or be loading it.
    if (this.parts.has(key)) return found();
    let load = this.loading.get(key);
    if (!load) {
      const started = make();
      load = started;
      this.loading.set(key, started);
      const done = () => {
        if (this.loading.get(key) === started) this.loading.delete(key);
      };
      started.then(done, done);
    }
    await load;
    return found();
  }

  /**
   * Take `off` off and put `on` on (each loaded already, by loadPiece or before), in one synchronous
   * step, so what comes off and what goes on change in the same frame. The body never comes off, and
   * an unknown key is skipped. The occlusion is worked out once, ending in first person's head layers.
   */
  putOn(on: readonly string[], off: readonly string[] = []): void {
    for (const key of off) {
      const part = this.parts.get(key);
      if (part && !part.body) part.worn = false;
    }
    for (const key of on) {
      const part = this.parts.get(key);
      if (part) part.worn = true;
    }
    this.applyOcclusion();
  }

  /**
   * The recipe meshes a part is drawn with, by the name it is worn under (`pieceMeshes`): its loaded meshes
   * (less the loader's `_<n>`), else the species pack's own part of that name, else the catalogue item's
   * parts. What a thing's colours are written over (`tintValues`), which works before the part is loaded.
   */
  meshesOf(key: string): string[] {
    return pieceMeshes(this.parts.get(key)?.meshes, this.manifest.parts.find((p) => p.name === key)?.name, this.wardrobe?.items.find((i) => i.id === key)?.parts);
  }

  /**
   * Every mesh a garment is drawn with, loaded or not (`garmentMeshesOn`): every piece of the wardrobe and
   * the species pack that is not a hairstyle, and every loaded part that is neither the body nor hair. A
   * garment's colours are its thing's and are never kept in the look -- a shirt's not yet loaded on this
   * rig included, or a colour of one given away would stay in the look to colour the next one that came.
   */
  garmentMeshes(): Set<string> {
    const parts: { body: boolean; hair: boolean; meshes: readonly { name: string }[] }[] = [];
    for (const p of this.parts.values()) parts.push({ body: p.body, hair: this.isHair(p), meshes: p.meshes });
    return garmentMeshesOn(parts, garmentMeshesOf(this.wardrobe, this.packParts));
  }

  /**
   * Climbing II, Smoothness II, item 3: the body's own skinned meshes (every part the pack marks `body`: the body and the head,
   * none of what is worn), whose rest vertices the figure's spheres are measured from (src/player/bodySpheres.ts).
   */
  bodyMeshes(): THREE.SkinnedMesh[] {
    const out: THREE.SkinnedMesh[] = [];
    for (const p of this.parts.values()) if (p.body) out.push(...p.meshes);
    return out;
  }

  /** The meshes on show: the body's and every worn piece's, so colours are offered only for what is worn. */
  wornMeshes(): Set<string> {
    const out = new Set<string>();
    for (const p of this.parts.values()) {
      if (!p.worn) continue;
      for (const m of p.meshes) {
        out.add(m.name);
        // A mesh with several materials loads as several meshes, suffixed (body_m_l0_1): the recipes
        // name the converter's mesh, without the suffix (`recipeMeshOf`).
        out.add(recipeMeshOf(m.name));
      }
    }
    return out;
  }

  /** The species without its gender, as the hair folders name it (`twilek`); its styles are `hairOfSpecies` over the catalogue. */
  get speciesName(): string {
    return (this.manifest.species ?? this.manifest.id.replace(/_(male|female)$/, '')).toLowerCase();
  }

  /** The gender the parts pack was made for. */
  get genderName(): 'female' | 'male' {
    return (this.manifest.gender ?? (/female/.test(this.manifest.id) ? 'female' : 'male')) === 'female' ? 'female' : 'male';
  }

  /** Whether a part is a hairstyle: what the catalogue said it was, else its name (a hairstyle id). */
  private isHair(p: Part): boolean {
    return !p.body && (p.meta.kind === 'hair' || isHairKey(p.key));
  }

  /** The hair worn now, by catalogue id, or null. */
  hairWorn(): string | null {
    for (const p of this.parts.values()) if (p.worn && this.isHair(p)) return p.key;
    return null;
  }

  /** Every hairstyle on now: one, ordinarily, but whatever is on has to come off when another goes on. */
  hairsWorn(): string[] {
    const out: string[] = [];
    for (const p of this.parts.values()) if (p.worn && this.isHair(p)) out.push(p.key);
    return out;
  }

  /**
   * Put a hairstyle on (taking any other off), or none, at once: a style that has not been prepared shows
   * on the frame it loads. The game puts hair on through `App.wearHairPrepared`, which loads it hidden,
   * settles its colours and prepares it first; this is for a character no world draws (the console's
   * `character()` copy).
   */
  async wearHair(id: string | null, baseUrl: string): Promise<boolean> {
    for (const p of [...this.parts.values()]) if (p.worn && this.isHair(p) && p.key !== id) this.remove(p.key);
    if (!id) {
      this.applyOcclusion();
      return true;
    }
    return (await this.wear(id)) || this.wearItem(id, baseUrl);
  }

  /**
   * Every material of the given name across the parts (the recipes name materials by the converter's shader
   * key); with a mesh, only on the meshes of that name, which a recipe whose colour is its mesh's own asks
   * for. A mesh with several materials loads as several meshes, suffixed (`_1`, `_2`), and the recipes name the
   * converter's mesh without the suffix (`isRecipeMesh`); no recipe's mesh ends in one of its own.
   */
  materialsNamed(name: string, mesh?: string): THREE.Material[] {
    const out: THREE.Material[] = [];
    for (const part of this.parts.values()) {
      for (const m of part.meshes) {
        if (mesh !== undefined && !isRecipeMesh(m.name, mesh)) continue;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) if (mat.name === name && !out.includes(mat)) out.push(mat);
      }
    }
    return out;
  }

  /** Whether a customization variable can change live (the pack carries a recipe that reads it). */
  canCustomize(name: string): boolean {
    return !!this.customizer?.affects(name);
  }

  /** Set a colour or choice live: the skin, hair or eye textures that read it are rendered again. Returns how many. */
  setVariable(name: string, value: number): number {
    if (!this.customizer) {
      this.plainValues.set(name, value);
      return 0;
    }
    return this.customizer.set(name, value);
  }

  /** The customization values in force (the pack's, with whatever has been changed). */
  variableValues(): Record<string, number> {
    return Object.fromEntries([...this.plainValues, ...(this.customizer?.values ?? [])]);
  }

  private readonly plainValues = new Map<string, number>();
  private baseScale: number | null = null;
  /** The height slider's setting, 0 to 1; the whole character is scaled by it. */
  height = 0.5;
  /** Every shape slider where the pack loaded it, kept for `resetShape`. */
  private readonly restMorphs = new Map<string, number>();

  /**
   * Every shape slider back where the pack loaded it and the height to the middle of the species' range: the
   * creator's fresh body, since the rig it opens on may be the one the last figure on the select screen wore.
   */
  resetShape(): void {
    for (const [name, v] of this.restMorphs) this.setMorph(name, v);
    this.setHeight(0.5);
  }

  /** Scale the character for a height setting from 0 (shortest) to 1 (tallest) within its species' range, over the size the rig gave it. */
  setHeight(t: number): void {
    this.height = Math.min(1, Math.max(0, t));
    if (this.baseScale === null) this.baseScale = this.group.scale.x || 1;
    const gender = this.manifest.gender ?? (/female/.test(this.manifest.id) ? 'female' : 'male');
    const [lo, hi] = heightRange(this.manifest.species ?? this.manifest.id, gender);
    this.group.scale.setScalar(this.baseScale * (lo + (hi - lo) * this.height));
  }

  /** Every shape slider, and where each sits. */
  morphValues(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [name, meshes] of this.morphs) {
      const m = meshes[0];
      out[name] = m.morphTargetInfluences![m.morphTargetDictionary![name]];
    }
    return out;
  }

  /** Move one slider, on every mesh that carries it: the body's waist and the shirt over it. */
  setMorph(name: string, value: number): boolean {
    const meshes = this.morphs.get(name);
    if (!meshes) return false;
    const v = Math.min(Math.max(value, 0), 1);
    for (const m of meshes) m.morphTargetInfluences![m.morphTargetDictionary![name]] = v;
    return true;
  }

  /** What is on, what is off, and what each part costs. */
  status(): { name: string; meshNames: string[]; worn: boolean; body: boolean; layer: number; triangles: number; drawn: number; fp: HeadRule | null }[] {
    return [...this.parts.values()].map((p) => ({
      name: p.key,
      meshNames: p.meshes.map((m) => m.name),
      worn: p.worn,
      body: p.body,
      layer: p.layer,
      triangles: p.defs.reduce((a, d) => a + (d.triangles ?? 0), 0),
      drawn: p.meshes.reduce((a, m) => a + (m.visible ? (m.geometry.getIndex()?.count ?? 0) / 3 : 0), 0),
      fp: p.head?.rule ?? null,
    }));
  }
}

/**
 * How far a species' height slider reaches, as a scale over its model: the game's own range for each species
 * and gender, the `scale` parameter of `object/creature/player/shared_<species>_<gender>.iff` (a range, its
 * minimum and maximum), copied here as written. Every playable model stands about 1.8 m in its bind pose, so the
 * range does all the work: a Wookiee male 2.04 to 2.35 m, a Bothan female 1.31 to 1.47. The slider is read as
 * running straight from the one to the other, which is an inference. The table before this was keyed by species
 * alone and was nobody's numbers: a Wookiee stood 0.3 m short at the slider's middle and every woman at a man's.
 */
const HEIGHT_RANGES: Record<string, [number, number]> = {
  human_male: [0.89, 1.11],
  human_female: [0.83, 1.08],
  bothan_male: [0.75, 0.83],
  bothan_female: [0.72, 0.81],
  ithorian_male: [0.92, 1.06],
  ithorian_female: [0.89, 1.03],
  moncal_male: [0.89, 1.0],
  moncal_female: [0.86, 0.94],
  rodian_male: [0.81, 0.94],
  rodian_female: [0.78, 0.92],
  sullustan_male: [0.92, 1.06],
  sullustan_female: [0.89, 1.03],
  trandoshan_male: [1.03, 1.25],
  trandoshan_female: [1.0, 1.22],
  twilek_male: [0.92, 1.11],
  twilek_female: [0.89, 1.08],
  wookiee_male: [1.11, 1.28],
  wookiee_female: [1.08, 1.25],
  zabrak_male: [0.92, 1.06],
  zabrak_female: [0.89, 1.03],
};

/** A species and gender's height range (`HEIGHT_RANGES`); a body nobody plays (an NPC's own parts) takes the human's. */
export function heightRange(species: string, gender = 'male'): [number, number] {
  const base = species.toLowerCase().replace(/_(male|female)$/, '').replace(/^mon_calamari$/, 'moncal');
  const own = /_female$/.test(species.toLowerCase()) ? 'female' : /_male$/.test(species.toLowerCase()) ? 'male' : gender;
  return HEIGHT_RANGES[`${base}_${own}`] ?? HEIGHT_RANGES[`human_${own === 'female' ? 'female' : 'male'}`];
}

/** The per-triangle zone combination the converter left on the primitive. */
function readZones(mesh: THREE.SkinnedMesh): number[] | null {
  const z = (mesh.geometry.userData as { zones?: number[] }).zones ?? (mesh.userData as { zones?: number[] }).zones;
  return Array.isArray(z) ? z : null;
}
