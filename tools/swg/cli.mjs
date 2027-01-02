#!/usr/bin/env node
// SWG asset converter. Reads a locally owned client install; never ships its output.
//
//   node tools/swg/cli.mjs verify <swg-dir>                       classify every archive against retail manifests
//   node tools/swg/cli.mjs headers <swg-dir>                      print the raw header of every archive (diagnostic)
//   node tools/swg/cli.mjs list <swg-dir> [filter]                list files across archives (search priority applied)
//   node tools/swg/cli.mjs extract <swg-dir> <path-in-archive> <out-file>
//   node tools/swg/cli.mjs dump <file.iff> | <swg-dir> <path-in-archive> [--strings] [--hex]   print an IFF tree (--strings lists every readable string in each chunk, --hex every chunk's bytes with the floats they would be)
//   node tools/swg/cli.mjs weapons <swg-dir> <out-dir> [--limit=N] [--no-icons]   every weapon the game can hold, with its class, name, hands and picture, and the weapons of ours (manifests/ours-entries.json), under <out-dir>/weapons;
//                                                                  also the Force's own effects (the pt_force_ particles, the pl_force_ client effects and the beam appearances) as the manifest's `powers` block
//   node tools/swg/cli.mjs ships <swg-dir> <out-dir> [--limit=N] [--match=yacht] [--glass=<regex>]   every ship a player can fly, with its interior when it has one, under <out-dir>/ships (--match redoes those ships only; --glass=<regex> marks more shaders as glass);
//                                                                  also the game's projectile table with every bolt and hit effect as projectiles.json,
//                                                                  every component a hull's slots take and the droids as components.json, and the paint
//                                                                  recipes as customize.json (images in customize/), and the NPC ship types with
//                                                                  their tier fits, formations, taunts and hit effects as combat.json (--verbose lists its notes)
//   node tools/swg/cli.mjs species <swg-dir> <out-dir> [--only=human,twilek_female] [--var=...] [--no-moods]   every playable species and gender as parts, with characters/index.json for the character creator
//   node tools/swg/cli.mjs customization <swg-dir> <out-dir>       the creator's own table: each species' tabs, rows, words, linked colours, bald rule,
//                                                                  hairstyles and creation palettes, as characters/customization.json, and the challenge
//                                                                  table progress reads a fight against, as characters/levels.json (seconds; no model)
//   node tools/swg/cli.mjs ash <swg-dir> <appearance/x.sat | object/.../shared_x.iff> [--find=pistol]   the animation state hierarchy behind a skeletal appearance, with its strings
//   node tools/swg/cli.mjs shader <swg-dir> <shader/x.sht>        list a shader's texture slots
//   node tools/swg/cli.mjs materials <swg-dir> <appearance-path | object/x.iff> | --ship=<id>   every shader an appearance uses, with its effect, alpha and what the converter makes of it (diagnostic)
//   node tools/swg/cli.mjs template <swg-dir> <object/x.iff>       print an object template's parameter chain
//   node tools/swg/cli.mjs texture <swg-dir> <texture/x.dds> <out.png>
//   node tools/swg/cli.mjs msh <swg-dir> <appearance-path> <out.glb>
//   node tools/swg/cli.mjs batch <swg-dir> <out-dir> [filter]     convert every .msh matching filter (default appearance/mesh/)
//   node tools/swg/cli.mjs pack <swg-dir> <spec.json> <out-dir>    build a game asset pack from a spec (see packs/)
//   node tools/swg/cli.mjs planets <swg-dir>                        list the world snapshots in the archives and where each would centre
//   node tools/swg/cli.mjs pois <swg-dir> <planet>|all <out-dir>    (re)write just pois.json and gates.json for packs converted already
//   node tools/swg/cli.mjs creatures <swg-dir> <out-dir>              every planet's creature and every mount, those of ours too, as a skinned GLB under <out-dir>/creatures/
//   node tools/swg/cli.mjs mobiles <swg-dir> <out-dir> [--only=creatures,droids,npcs,dressed,specials] [--match=re] [--limit=N] [--skip-existing] [--core3=<dir>|none] [--max-variants=32] [--plan]
//                                                                  every creature, droid and NPC for the spawner under <out-dir>/mobiles: models, shared animation packs, catalogue.json
//   node tools/swg/cli.mjs sat <swg-dir> <x.sat | object/mobile/shared_x.iff> <out.glb> [--anim=all|idle,walk] [--var=skin_color=3,...] [--wear=object/tangible/wearables/...,...]
//   node tools/swg/cli.mjs trt <swg-dir> <x.trt> <out.png> [--var=name=value,...]   bake a texture renderer blueprint (skin, hair) to a PNG
//   node tools/swg/cli.mjs player <swg-dir> <out-dir> [--template=object/creature/player/shared_human_male.iff] [--wear=...|none] [--var=...] [--no-moods]   the player's character as <out-dir>/player/<id>.glb + manifest.json
//                                                               [--jka=<Jedi Academy GameData or base dir>] [--jka-anims=BOTH_A1_T__B_,...]  adds Jedi Academy's saber attacks, jumps and rolls, retargeted
//   node tools/swg/cli.mjs loading <swg-dir> <out-dir> [--match=ui_load] [--list]   the game's loading-screen pictures, one per planet, as <out-dir>/loading/<planet>.png
//   node tools/swg/cli.mjs wardrobe <swg-dir> <out-dir> [--gender=male|female] [--kind=wearables,hair] [--match=...] [--limit=N] [--no-icons] [--no-dye]   every wearable and hairstyle as parts, with names, slots, species rules, pictures and colours, and the garments and hairstyles of ours (manifests/ours-entries.json)
//   node tools/swg/cli.mjs parts <swg-dir> <out-dir> [--template=...] [--wear=...] [--no-moods]   body, head and worn items as separate GLBs on one shared skeleton
//   node tools/swg/cli.mjs clips-save <model.glb> <out.clips> [--only=BOTH_]   lift a model's animations into a bundle that survives re-conversion
//   node tools/swg/cli.mjs clips-apply <model.glb> <in.clips> [--drop=BOTH_]   put a bundle's animations back onto a model, joints matched by name
//   node tools/swg/cli.mjs jka-clips <player.glb> <jka-dir> [--jka-anims=...]   re-import Jedi Academy's clips into a converted player GLB (no SWG archives needed)
//   node tools/swg/cli.mjs jka-extract <jka-dir> <out-dir>                 copy the humanoid skeleton and animation.cfg out of the pk3 archives
//   node tools/swg/cli.mjs gallery <swg-dir> <out-dir> [--jka=<dir>] [--only=houses,vehicles,weapons,anims,interiors,ours] [--limit=N]
//                                                                  a flat development world under <out-dir>/gallery: every player house, vehicle and
//                                                                  weapon in rows, and every animation from both games on a grid of player models
//                                                                  (dressed in a shirt, trousers and shoes unless --wear says otherwise); a vehicle
//                                                                  whose shaders take colours is painted as a ship is (customize.json, its `paint`)
//                                                                  convert a skeletal appearance (creature, character) with skeleton and animations
//   node tools/swg/cli.mjs flora <swg-dir> <planet>|all <out-dir>   (re)convert just the flora models for packs converted already
//   node tools/swg/cli.mjs snapshot <swg-dir> <planet>|all <out-dir> [--center=x,z|auto] --radius=r|all [--max=n]
//                                                                  convert the world snapshot's objects around a point into a layout,
//                                                                  and copy the planet's terrain (.trn) plus building terrain layers (.lay);
//                                                                  the centre defaults to the planet's starport (else its busiest spot);
//                                                                  "all" converts every planet the game knows into <out-dir>/<planet>;
//                                                                  Rori's carries Restuss's launch city and its ruins, each tagged with
//                                                                  the world state it stands in (restuss.mjs)
//   node tools/swg/cli.mjs stat <swg-dir> <file>                   which archive provides a file (after load order and deletions)
//   node tools/swg/cli.mjs final-names <final-index-dir> <swg-dir> [--to=<file>]   the maintainer's, never asked by status: write SOE's final names
//                                                                  list (manifests/final-names.json) from the folder holding SOE's own final
//                                                                  sku0..3_client.toc (only those four are read) and the install's own indexes:
//                                                                  names and places only, the owner's one exception to the hard rule (finalnames.mjs)
//   node tools/swg/cli.mjs final-names --verify <swg-dir>           read every set row of the list back from an install, held to its length and SHA-1
//   node tools/swg/cli.mjs final-names --inventory <out-dir> --to=<file>   every file under the packs with its size and time, for --rewritten
//   node tools/swg/cli.mjs final-names --rewritten <out-dir> --since=<time> --before=<inventory>   every model, picture or buffer a run
//                                                                  left unwritten in a stamped command's folder (exit 1), and what no JSON names
//   node tools/swg/cli.mjs why <swg-dir> <planet> <pattern>         why snapshot objects matching a name do or do not convert
//   node tools/swg/cli.mjs pob <swg-dir> <file.pob>                 print a portal building's cells, portals, links and each cell's walkable floor (diagnostic)
//
//   Every command that converts a portal building (snapshot, ships, gallery, space; no other
//   command reads a floor at all) also writes the cells' walkable floors and path graphs as
//   <out-dir>/floors.json, which says in a `mesh` field which of the two shapes it is.
//   --no-floors writes none and removes one an earlier run left, so the pack really has none;
//   --floors-graph-only writes the node graphs without the triangle meshes (about a twentieth of
//   the bytes), which `status` reports as GRAPHS ONLY and asks to be run again in full, since
//   nothing can funnel a body through a doorway without the mesh. A building this run redid never
//   keeps the last run's floors, and one the pack no longer carries is dropped. A pack with no
//   floors.json plays exactly as it did before they existed.
//   node tools/swg/cli.mjs terrain <swg-dir> <planet>|all <out-dir>  copy just the terrain template and ground textures into a pack
//                                                                  ("all": into every planet pack already under <out-dir>): every
//                                                                  alternate of every ground family, the border masks, the cloud
//                                                                  tile and the colour ramps (terrainShaders.mjs)
//   node tools/swg/cli.mjs sky <swg-dir> <planet>|all <out-dir>      the planet's sky (sun, moons, colour ramps, skybox, reflection maps) into a pack
//                                                                  (snapshot and terrain do this too)
//   node tools/swg/cli.mjs water <swg-dir> <planet>|all <out-dir>   each planet's water shaders: colour, opacity, ripple, drift and cube map (terrain does this too)
//   node tools/swg/cli.mjs space <swg-dir> <zone>|all <out-dir>     a space zone (space_tatooine, ..., space_light1 Kessel, space_heavy1 Deep Space,
//                                                                  space_ord_mantell): its stations, asteroid fields, planets, sky and hyperspace points
//   node tools/swg/cli.mjs maps <swg-dir> <out-dir>                 the client's planet map image into every converted planet pack (map.png, map.json),
//                                                                  with the ground it covers: the buildout area's composite rectangle on the
//                                                                  expansion zones, the terrain's width about the origin elsewhere (mapframe.mjs)
//   node tools/swg/cli.mjs floracollision <swg-dir> <out-dir>       the collision shapes the client authored for every tree, rock and plant each
//                                                                  converted world plants (a trunk, a few cylinders round a rock, nothing at all
//                                                                  for a bush), into flora-collision.json beside its manifest (extent.mjs). It
//                                                                  converts no model; snapshot and flora write the same file as they convert
//   node tools/swg/cli.mjs radial <swg-dir> <out-dir> [--only=naboo,tatooine]   the pictures of every converted world's grass, flowers, reeds,
//                                                                  ferns and far tree cards (the terrain's radial flora), as terrain/radial.json
//                                                                  and terrain/radial.rgba beside its terrain file (radial.mjs). It converts no
//                                                                  model and writes only those two files, each beside itself and renamed over its name
//   node tools/swg/cli.mjs doors <swg-dir> <out-dir>                the doors standing in every converted portal building's doorways (each portal's
//                                                                  door style and hardpoint, the client's door style table and the sounds its
//                                                                  effects name), into doors.json beside each pack's manifest, and the door
//                                                                  models once into <out-dir>/doors (doors.mjs). It converts no building, so it
//                                                                  runs after snapshot and gallery and takes seconds
//   node tools/swg/cli.mjs pack-pictures <swg-dir> <out-dir> [--world=<world>,...] [--cores=<n>] [--retail-only]
//                                                                  the pictures every converted model wears made ready for the graphics card, in
//                                                                  place (packpictures.mjs), or those of the models one world wears. The last
//                                                                  step of a conversion; it may be stopped and run again, and does what is left
//   node tools/swg/cli.mjs surfaces <swg-dir> <out-dir> [--only=<pack>,...] [--again] [--dry-run] [--retail-only]
//                                                                  the models that hold a surface with other pictures laid over it (ivy, moss,
//                                                                  dirt), a cut-out pane of glass or a detail map of another set the way an
//                                                                  older reading left them, and those alone, converted again in place
//                                                                  (surfacePacks.mjs). For packs converted before those were read; pack-pictures
//                                                                  and scenes come after it, and `status` asks for all three. Stop the dev server
//                                                                  first
//   node tools/swg/cli.mjs lods <out-dir> [--only=<pack>,...] [--dry-run]
//                                                                  lower levels of detail for every placed model and plant the client gave
//                                                                  none, made by meshoptimizer at about a half, a quarter and an eighth of the
//                                                                  triangles and written as the client's own levels are (madelods.mjs). It reads
//                                                                  no archive, so it takes no <swg-dir>; it writes the packs' models and
//                                                                  manifests in place, so stop the dev server first. A second run changes nothing
//   node tools/swg/cli.mjs shapes <out-dir> [--only=<text>]
//                                                                  the simple outlines ships, speeders and pods meet walls and one another with:
//                                                                  a few convex parts for each of their models, and a shell for a hull so big that
//                                                                  others fly in its hollows, a space zone's own Star Destroyer with them,
//                                                                  into hull-shapes.json at the top of the folder (hullshapes.mjs). It reads
//                                                                  no archive and converts no model; a second run works out only the models
//                                                                  that have changed
//   node tools/swg/cli.mjs navgrid <planet>|all <out-dir> [--cell=2] [--slope=47] [--skip-existing]
//                                                                  bake a world's outdoor walkability grid (nav.json, nav.bin) from the pack
//                                                                  it already has: the terrain, the placements and the models' own triangles.
//                                                                  It reads no archive, so it takes no <swg-dir>. About two minutes and three
//                                                                  megabytes for a 16 km world; without it every body outdoors steers as it
//                                                                  always did
//   node tools/swg/cli.mjs scenes <out-dir> [--places=a,b] [--quality=0.35] [--aspect=3.8] [--cull=6]
//                                                                  the small worlds the creation and selection screens stand a character in, built
//                                                                  from the planet packs already converted: only what the shot's fixed camera can
//                                                                  see, with every texture taken down to the pixels it really covers. It opens no
//                                                                  archive, so it takes no <swg-dir>, and it must run after the worlds it draws
//                                                                  from. It writes only under <out-dir>/scenes and never touches a pack
//   node tools/swg/cli.mjs library <out-dir>                       the world editor's library (the dev server's alone): an index of everything it
//                                                                  can put down and a picture of every model that has none, drawn from the converted
//                                                                  GLBs. It opens no archive and writes only under <out-dir>/library; status lists
//                                                                  it and never asks for it
//   node tools/swg/cli.mjs import <in> [<out>] [--ship] [--drop=<id>] [--collision-budget=10000] [--tex-max=2048] [--model-max=16] [--ship-note=200] [--glass-alpha=0.25] [--lods=40,120,300] [--spec-power=128]
//                                                                  a model of your own (a Blender .glb, or a .gltf with its files; or a folder of
//                                                                  them) made into the pack format the game reads: every node baked, materials made
//                                                                  the game's, its record beside it (<stem>.import.json: id, kind, levels, collision,
//                                                                  look, borrowed pictures, whether it may ship), into imports-private/ (git-ignored,
//                                                                  the dev server's alone) or with --ship public/imports/ (every build carries it).
//                                                                  It reads no archive; status lists it and never asks for it. tools/swg/README.md
//                                                                  has the names Blender's objects take
//   node tools/swg/cli.mjs clouds <out-dir> [--no-noise]           what each converted world's sky is really like, measured off the cloud sheets
//                                                                  the client drew it with (<pack>/clouds.json: how much of the sky each weather
//                                                                  row covers and how dark that cover is), and the two noise volumes the
//                                                                  volumetric march reads (<out-dir>/clouds/, 8 MB, invented and the same on
//                                                                  every world). It reads converted packs and no archive, so it takes no
//                                                                  <swg-dir>, and it must run after sky
//   node tools/swg/cli.mjs props <swg-dir> <out-dir> [--limit=N] [--no-icons] [--skeletal-pose=bind|idle]   every prop and every piece of furniture in the game as one pack a
//                                                                  player can put down: 8,596 things in 2,894 models (about 900 MB), keyed on what
//                                                                  a thing is rather than on where one happens to stand. The space stations are
//                                                                  left out, since the space command already converts every one of them. A skeletal
//                                                                  prop stands still at its own idle's first frame (--skeletal-pose=bind: its bind pose,
//                                                                  kept by every later run that names no pose), and the props of ours
//                                                                  (manifests/ours-entries.json) stand in a group of their own
//   node tools/swg/cli.mjs travel <swg-dir> <out-dir> [--core3=<dir>]   where each world's travel terminals, ticket collectors and shuttles really
//                                                                  stood, as <pack>/travel.json with the models that draw them; none of it is in a
//                                                                  snapshot, because travel was the server's, so it reads the emulator's scripts
//                                                                  out of the Core3 reference in the checkout, and must run after the worlds
//   node tools/swg/cli.mjs fittings <swg-dir> <out-dir> [--core3=<dir>]   the other children of a building: the elevator panel by a lift's doorway,
//                                                                  the bank terminal outside a bank, the cloning and insurance terminals in a
//                                                                  cloning facility, the sign over a cantina's door. Same source and same rule as
//                                                                  travel, keeping everything travel does not, as <pack>/fittings.json
//   node tools/swg/cli.mjs deeds <swg-dir> <out-dir> [--core3=<dir>]   the deeds a player buys a building with: what each makes, its name, its model,
//                                                                  the footprint grid, its lots and its upkeep, and a deed for each house of ours, as <out-dir>/deeds.json
//   node tools/swg/cli.mjs music <swg-dir> <out-dir>               the player music: one track per instrument per song, as <out-dir>/music
//                                                                  (about 100 MB). The background score is deliberately left out
//   node tools/swg/cli.mjs conversations <swg-dir> <out-dir> [--core3=<dir>]   what the game's own people say: the server's conversations
//                                                                  as structure (out of the Core3 reference) for the people the packs stand, the
//                                                                  heralds stood beside them, who greets in which of the client's reaction tables,
//                                                                  and the client's own string tables all of it is in, as <out-dir>/conversations;
//                                                                  it must run after spawns
//   node tools/swg/cli.mjs spawns <out-dir> [--core3=<dir>]        where the world's creatures and its standing people really were, and every
//                                                                  creature's own level, health and damage, read out of the Core3 reference
//                                                                  in the checkout. It opens no game archive, so it takes no <swg-dir>,
//                                                                  and it must run after the worlds and after mobiles. Writes <pack>/spawns.json
//                                                                  per world and <out-dir>/spawns/manifest.json for the fleet; with --swg, the
//                                                                  instances zone's too (the corvette's crews in every copy, our Star Destroyer crew);
//                                                                  then SOE's own people for Kashyyyk and Mustafar into <out-dir>/nge, from the
//                                                                  reference kept as tools/swg/ngeref/ (every converter reads it; no flag);
//                                                                  --nge=<folder> reads a live copy of SOE's server data instead (never from
//                                                                  .env, never passed by a launcher), --nge=none leaves those people out
//   node tools/swg/cli.mjs sandbox <swg-dir> <out-dir> [--seed=N]   a made-up system to fly in, 250 km across, as <out-dir>/space_sandbox:
//                                                                  a sun and a sky borrowed from a converted zone, four to six planets with real
//                                                                  places you can fly to, asteroid fields and three jump points; nothing in it
//                                                                  is the game's, and the pack says so
//                                                                  as <out-dir>/<zone>, a pack the game flies through
//   node tools/swg/cli.mjs audit <swg-dir> <out-dir> [planet] [--limit=n]   every object the archives place on each converted planet against its pack:
//                                                                  what is missing, why (skipped kind, creature, older conversion), and where;
//                                                                  also written to <out-dir>/audit.txt
//   node tools/swg/cli.mjs extras <swg-dir>                       what the archives outside the retail manifests add or replace, by category
//                                                                  (a listing only; nothing from them is converted)
//   node tools/swg/cli.mjs sounds <swg-dir> <out-dir> [planet|all] [--only=<text>] [--no-samples] [--jka=<dir>]
//                                                                  every sound the game can play, the samples they name, and where each one is
//                                                                  used, as <out-dir>/sounds; a planet (or all) also writes that planet's own
//                                                                  placed emitters, room beds and surfaces as <out-dir>/<planet>/sounds.json;
//                                                                  --jka also takes Jedi Academy's saber sounds and the frames its animations
//                                                                  mark, from its GameData folder; the ships pack, where it is converted, also
//                                                                  gets its hulls', parts' and vehicles' own sounds as <out-dir>/sounds/ships.json
//   node tools/swg/cli.mjs convert [out-dir] [--swg=<dir>] [--jka=<dir>] [--only=<command>,...] [--jobs=N] [--dry-run] [--yes]
//                                                                  the whole conversion in one command: it asks status what is missing, runs
//                                                                  exactly that in the order the converter needs, several steps at once, and
//                                                                  asks again until nothing is; stop it and run it again to carry on.
//                                                                  <out-dir> is assets-private unless another is named, the two installs are
//                                                                  found without a .env, and every step runs with --retail-only
//   node tools/swg/cli.mjs core3-reference <core3-dir>             what travel, fittings, deeds, spawns, snapshot and mobiles read from SWGEmu's
//                                                                  scripts (MMOCoreORB/bin/scripts), kept as tools/swg/core3ref/ in the checkout
//                                                                  and shipped with the converter, so nobody needs the emulator; every answer is
//                                                                  compared with a fresh read of the folder before it is kept
//   node tools/swg/cli.mjs nge-reference <copy> <out-dir> [--swg=<dir>]   SOE's own people for Kashyyyk and Mustafar (spawners, people who stand in
//                                                                  one place, corpses, dungeon crews, Mustafar's wild regions) read off a copy of
//                                                                  SOE's server data, kept as tools/swg/ngeref/ in the checkout and shipped with
//                                                                  the converter; the overlay is built over <out-dir>'s converted packs from a
//                                                                  fresh read of the copy and from the reference, which is kept only if the two
//                                                                  agree (--swg checks the dungeon crews too). The copy is never named from .env;
//                                                                  <copy> --hatches reads only the escape hatches of the ships with rooms
//   node tools/swg/cli.mjs status <out-dir> [--json]               what the packs under <out-dir> hold and which commands would fill the gaps
//                                                                  (--json: the same as steps in order, arguments split, for the launcher)
//   node tools/swg/cli.mjs terrain-check <out-dir> [--limit=n] [--layers] [--at=x,z]
//                                                                  generate terrain at every snapshot object and compare with its height;
//                                                                  --layers lists every layer, --at prints the height at one point
//
// Paths: a .env file beside package.json can name the folders once (SWG=..., JKA=..., CORE3=...); any
//        argument or flag value written @SWG, @JKA, @CORE3 (any @NAME) is replaced by that value, from
//        .env or the environment, so paths with spaces need no quoting in any shell.
// Flags: --retail-only (mount only archives named in the retail manifests)
//        --events (place buildout areas that the game only shows during an event; planets lists them)
//        --areas (why: list every buildout area with its rows, unknown templates and extent)
//        --ws-add=<archive>@x1,z1,x2,z2 (snapshot, why, audit: also place what an older publish's world snapshot in that
//                       archive put inside the rectangle; stat <file> --all lists every archive carrying a file)
//        --near=x,z,r (why: only objects within r metres of x,z; the pattern "." matches everything)
//        --core3=<dir> (travel, fittings, deeds, spawns, snapshot, mobiles, conversations: read SWGEmu's MMOCoreORB/bin/scripts
//                       live instead of the Core3 reference in tools/swg/core3ref/; --core3=none reads neither)
//        --no-flip (keep left-handed coordinates)  --no-textures (skip DDS decoding)
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
// basename by the Windows rules, which split on both slashes on every machine: an archive's paths name their folders
// with a backslash, which node's own basename keeps on a Mac (see particle.mjs).
import { dirname, join, relative, resolve, sep, win32 } from 'node:path';
const { basename } = win32;
import { fileURLToPath } from 'node:url';
import { detailLevels, exteriorAppearance, resolveParts } from './appearance.mjs';
import { PAINTED_WINDOWS, cutPaintedWindows } from './windowcut.mjs';
import { LOD_FORMAT, lodMeshesFor as lodMeshesForDeps } from './lodlevels.mjs';
import { madeLodsAsk } from './madelods.mjs';
import { SURFACE_FORMAT, SURFACE_PACKS, redoSurfaces, surfacesBehind } from './surfacePacks.mjs';
import { convertedSizes, isHeld, picturesStatus, readGlbHead } from './pictureRecord.mjs';
import { decodeDds } from './dds.mjs';
import { FLOOR_PACK_VERSION, floorBlock, floorSize, parseFloor } from './flr.mjs';
import { GOAL_SNAP, NAV_BAKE_RULES, NAV_GRID_VERSION, SLOPE_CLIMB_DEGREES, buildNavGrid, gridCopies, gridEditsOf, walkThroughTemplates, writeNavGrid } from './navgrid.mjs';
import { buildGlb, glbAlphaMode, glbImages, glbSpecStamped } from './glb.mjs';
import { dump, find, isForm, parseIff, readCString } from './iff.mjs';
import { classifyDirectory, isRetailByName } from './manifest.mjs';
import { parseMesh } from './msh.mjs';
import { buildPack, familyOf } from './pack.mjs';
import { parseSnapshot, flattenWithWorldTransforms } from './ws.mjs';
import { loadBuildouts, mergeBuildouts } from './buildout.mjs';
import { R, bakePose, composeMeshes, hardpointsKept, keptHardpoints, mergeSkeletons, parseAnimation, parseLat, parseLmg, parseMgn, parseSat, parseSkeleton, poseAtFrame, readIff, skinData, skinnedPrimitives } from './skeletal.mjs';
import { resolveAppearanceToMesh, resolveTemplateMesh, resolveTemplateString } from './objtemplate.mjs';
import { exportParticle, parseParticleEffect } from './particle.mjs';
import { exportSwoosh, swooshStatus } from './swoosh.mjs';
import { defaultJkaClips, importJkaClips } from './jka.mjs';
import { extractClips, readGlb, replaceClips, skinJoints } from './glbclips.mjs';
import { packClips, retargetClips, unpackClips } from './clipbundle.mjs';
import { decodePng, encodePng } from './png.mjs';
import { CUTS_FORMAT, arrangementSlots, columnSpecies, coverShare, cutToWear, describeItem, dressesFrom, fitFrom, itemPackStatus, newItemCaches, parseSlotDescriptor, readAppearanceTable, setStrayPoints, speciesColumn, tableCuts, wardrobeChoice, wardrobeCutStatus, wardrobeFolder, PLAYER_SLOTS } from './items.mjs';
import { OURS_COMMANDS, oursAsk, oursCommandKey, oursLine, oursMounts, oursPassedOver, oursRows, oursRowsOf, oursStamp, oursTable, oursWardrobePlan } from './oursEntries.mjs';
import { iconMeshes, renderThumbnail, thumbTexture } from './thumbnail.mjs';
import { effectAlphaMode, shaderTextures } from './sht.mjs';
import { bakeShader, describeShader, describeVariables, loadImage, loadShader, parseBlueprint, parsePalette, preparedShaders, renderBlueprint, renderContext, shaderNeedsBake } from './texrender.mjs';
import { ImageRegistry, exportBlueprint, exportPalettes, exportShader, palettesOf } from './customize.mjs';
import { DYE_FORMAT, DYE_PALETTE, DYE_PALETTE_COLOURS, DYE_TUNE, EXTRA_GARMENT_PALETTES, colourOf, dyeBlock, dyeMesh, dyeSkip, readsVariable, wardrobeColourStatus } from './dye.mjs';
import { effectAlpha, alphaModeFor } from './eff.mjs';
import { EYE_FILM, GLASS_WORDS, MATERIAL_FORMAT, describeLines, describeSurface, isPlainCutOut, maskOf, shineLine, splitGlow, surfaceCounts, surfaceCountsLine, surfaceLine, surfaceReaders, surfaceTexture } from './surface.mjs';
import { bleedCard } from './cardBleed.mjs';
import { localize, parseDatatable, parseStringTable } from './datatable.mjs';
import { galaxyData, galaxyStatus, SPACE_PACK_VERSION, SPACE_ZONES, spaceZoneStatus } from './space.mjs';
import { SANDBOX_ZONE, buildSandbox, pickSkyZone, sandboxStatus } from './sandbox.mjs';
import { buildLibrary, libraryStatus } from './library.mjs';
import { importsStatus } from './imports.mjs';
import { MOUNTS_FORMAT, mountCreatures, riderPoseFor } from './mounts.mjs';
import { GALLERY_BODY_FORMAT, galleryBodyStatus, inTheCoatOf, vehicleBody } from './vehicleBody.mjs';
import { borrowedHardpoint, engineRearPoint, gallerySatOptions, galleryPaintStatus, podSeatStatus, sebulbaStatus, skeletalModelEntry } from './gallery.mjs';
import { pickSaddleHardpoint, saddleEntry, saddleStatus, satHardpoints } from './saddles.mjs';
import { assembleShip, assemblyStatus, clientChildren, expandPart, partFamilyOf, SHIP_ASSEMBLY_FORMAT } from './shipparts.mjs';
import {
  buildDroids, buildSlots, chassisNameFor, componentKey, componentList, droidHeadRows, fitStatus, hullTokens, isPaintShader, loadoutsLine, mergePaintVariables,
  mergeRecipes, modalLooks, paintedMainImage, paintGlow, pickStock, recipeImages, SHIP_FIT_FORMAT, stockPairs, stockWeapon, trimPaintShader, wingOpenSpeedFactorOf,
} from './shipfit.mjs';
import { buildCombat, combatCounts, combatLine, combatStatus, END_OF_WAR, FORMATIONS, NPC_HULLS_FORMAT, npcOnlyHullPicks, TAUNT_TABLES } from './npcships.mjs';
import { resolveTemplateParam } from './objtemplate.mjs';
import { setStringId } from './items.mjs';
import * as M from './mobiles.mjs';
import * as MS from './mobilescan.mjs';
import { finestLevelWithGeometry, satMeshFile } from './lmglevel.mjs';
import { createRequire } from 'node:module';

/** Named places per planet (see regions/build.mjs). */
const REGIONS = createRequire(import.meta.url)('./regions/regions.json');
import { autoCenter, frameCheck, mergePlaceLists, namePorts, noBuildOf, placeKey, portKindListed, portLabel, portsWithoutRow, readClientPlaces, servicesOf, title } from './places.mjs';
import { isZoneGate, writeZoneGates } from './gates.mjs';
import { COLOR_RAMPS, downscaleRgba, groundStatus, writeColorRamps, writeGroundTextures, writeTerrainBitmaps } from './terrainShaders.mjs';
import { radialStatusOf } from './radial.mjs';
import { HORIZON_STATUS_ASKS, horizonStatusOf } from './horizon.mjs';
import { snapshotCategories, strayCategories } from './worldManifest.mjs';
import { exportSky, exportSkyPictures, SKY_PICTURES_VERSION } from './sky.mjs';
import { exportWater, readWaterHarm, waterHarmLines, waterPackNeedsHarm } from './water.mjs';
import { convertSounds, soundStatus } from './sound.mjs';
import { convertSoundPlaces, placesStatus } from './soundplaces.mjs';
import { clipEventStatus, clipTiming, convertClipEvents, parseClipMessages } from './clipevents.mjs';
import { convertJkaSounds, jkaSoundStatus } from './jkasound.mjs';
import { convertShipSounds, shipSoundStatus } from './shipsounds.mjs';
import { HUNG_EFFECTS_FORMAT, extraEffectsStatus, forcePowersStatus } from './weapons.mjs';
import { nameLocomotion } from './clipnames.mjs';
import { moodEntries } from './moods.mjs';
import { CORE3_REF_DIR, core3SourceFor, writeCore3Reference } from './core3ref.mjs';
import { conversationsStatus } from './conversations.mjs';
import { CUSTOMIZATION_FILE, buildCustomization, customizationStatus } from './customization.mjs';
import { LEVELS_FILE, LEVELS_SOURCE, conRows, levelsStatus } from './conTable.mjs';
import { instanceSpawnsWhy } from './instances.mjs';
import { SPAWNS_FORMAT, spawnsStale } from './spawnpack.mjs';
import { NGE_ZONES, ngeArg, ngeStatus, noneIndex, overlayTarget, sourceInside, stampOf } from './ngepack.mjs';
import { ngePortsUnstood } from './ngeways.mjs';
import { NGE_REF_DIR, readReferenceIndex } from './ngeref.mjs';
import { chairNodes, hatchNodes, readChairs, readHatches, shipsWithoutChairs, shipsWithoutHatches, writeHatches } from './shiphatches.mjs';
import { gitPlace } from './nge.mjs';
import { OBJECT_EFFECTS_VERSION, readClientChildren } from './clientfx.mjs';
import { paintRecipeMaker } from './paintrecipes.mjs';
import { instanceFramesOf, mapFrameOf } from './mapframe.mjs';
import { floraCollisionFile, floraCollisionStatus } from './extent.mjs';
import { FIT, hullShapesWant, makeHullShapes } from './hullshapes.mjs';
import { DOORS_PACK_VERSION, doorModelId, doorsStale, packDoorTable, pobDoorReader, readDoorStyles } from './doors.mjs';
import { CORE3_WORLDS } from './core3.mjs';
import { loadEffect } from './texrender.mjs';
import { readTemplate, stringParam } from './objtemplate.mjs';
import { statusJson } from './statusplan.mjs';
// Only `status` needs these two here; the `travel` command itself loads the whole module when it runs.
import { rowsLost, TRAVEL_OWN_MODELS } from './travel.mjs';
import { PROPS_INTERIOR_FORMAT, PROPS_LOOKS_FORMAT, PROPS_PACK_VERSION, PROPS_SKELETAL_FORMAT, propCounts as propCountsOf } from './props.mjs';
import { INTERIORS_PACK_VERSION, readIlf } from './ilf.mjs';
import { placementPackLines, placementRows, placementsFolder } from './placementsStatus.mjs';
/** The shape of deeds.json. A pack written by an older run is asked for again rather than read. */
const DEED_PACK_VERSION = 1;
/** The shape of a world's travel.json. A pack written by an older run is asked for again. */
// 2: every row carries the model it is drawn with, and the shuttleports' own shuttles are in it.
// 3: every shuttle names the rig it lands and lifts off with (the file carries the rigs), and a
//    child's turn is read from a quaternion of any length (Theed's transport was 26.6 degrees out).
// 4: every rig carries what it sounds and shows as it comes and goes (its idle loop, its events'
//    sounds, flames and shake, and when its clips mark each), and Theed's transport stands square in
//    its hangar by our own correction of the emulator's turn.
const TRAVEL_PACK_VERSION = 4;
/**
 * The shape of a world's fittings.json: the other things the server stood on its buildings. 2: each cloning facility's
 * tubes (`cloning`, Core3's `spawningPoints`) and the old tutorial's things in its hall's rooms.
 */
const FITTINGS_PACK_VERSION = 2;
// The ground's textures and what goes with them are terrainShaders.mjs's (TERRAIN_SHADERS_VERSION there).
/** The shape of music/music.json. A pack written by an older run is asked for again. */
const MUSIC_PACK_VERSION = 1;
import { archiveRank, openTre, openVfs, readHeader } from './tre.mjs';
import { openToc, tocRank } from './toc.mjs';
import {
  FINAL_NAMES_HELD, FINAL_NAMES_URL, LATE_STAMPED, LATE_STAMP_VERSION, finalNamesKey, finalNamesList, gridLayoutStale, inventoryOf, keptStale, lateAsk, lateMountLine, lateStampOf, lateWorld, layoutKeyOf, probeInstall,
  rewrittenCheck, verifyFinalNames, withLate,
} from './finalnames.mjs';
import { buildFinalNames, finalNamesText } from './finalnamesBuild.mjs';
import { RESTUSS_KEY, RESTUSS_STATES_VERSION, addToSnapshot, layoutObject, namePortsInStates, portTag, restussAddition, restussLast, restussSoundsStatus, restussStatus, statesBlock, tagServerObjects } from './restuss.mjs';
import { EARLIER_KEY, OverlapJudge, STATE_OBJECTS_VERSION, STATE_OBJECT_KEYS, addStateObjects, boxOf, droppedOf, hasStateObjects, laterJoined, stateObjectBlocks, stateObjectsFor, stateObjectsMark, stateObjectsStatus } from './stateObjects.mjs';

// A .env beside package.json names the folders once; @NAME anywhere in the arguments becomes that
// variable's value (from .env or the environment), whichever shell is running.
const envFile = new URL('../../.env', import.meta.url);
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || line.trim().startsWith('#')) continue;
    let value = m[2];
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}
const expandEnv = (a) =>
  a.replace(/(^|=)@([A-Za-z_][A-Za-z0-9_]*)$/g, (whole, before, name) => {
    const value = process.env[name];
    if (value === undefined) {
      console.error(`@${name}: not set; put ${name}=<path> in .env beside package.json (see .env.example), or in the environment`);
      process.exit(1);
    }
    return before + value;
  });
// The NGE copy is named outright on the command line and never from .env (`ngeArg` in ngepack.mjs says why), so
// its word is read off the raw command line before any `@NAME` is put in place, and refused if it is one.
const NGE_WORD = ngeArg(process.argv.slice(2));
if (NGE_WORD?.refuse) {
  console.error(`spawns: ${NGE_WORD.refuse}`);
  process.exit(1);
}
const args = process.argv.slice(2).map(expandEnv);
const flags = new Set(args.filter((a) => a.startsWith('--')).map((a) => a.split('=')[0]));
const options = Object.fromEntries(args.filter((a) => a.startsWith('--') && a.includes('=')).map((a) => a.slice(2).split('=')));
const pos = args.filter((a) => !a.startsWith('--'));
const cmd = pos[0];

function usage() {
  const src = readFileSync(new URL(import.meta.url)).toString().split('\n');
  console.log(src.filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
  process.exit(1);
}

/** This checkout's own folder: what `--nge` may never name. */
const REPO_DIR = resolve(fileURLToPath(new URL('../../', import.meta.url)));

/**
 * `spawns --nge=none`: SOE's people for Kashyyyk and Mustafar left out, by choice. Whatever overlay was there is
 * taken away and said in words, and an index saying so is left in its place (`noneIndex`), which the game reads as
 * no world listed and `status` as a choice it does not ask about again; nothing else is touched.
 */
function leaveNgeOut(out) {
  const dir = join(out, 'nge');
  let files = 0;
  if (existsSync(dir)) {
    const count = (d) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        if (e.isDirectory()) count(join(d, e.name));
        else files++;
      }
    };
    count(dir);
    rmSync(dir, { recursive: true, force: true });
  }
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.json'), JSON.stringify(noneIndex(new Date().toISOString()), null, 1));
  console.log(`spawns: --nge=none: ${files ? `removed ${dir} (${files} files: the overlay's index, its fleet manifest and its zones' packs)` : `there was no overlay at ${dir}`}; SOE's people for Kashyyyk and Mustafar are left out, which ${join(dir, 'index.json')} says, until spawns runs without --nge`);
}

/**
 * A converted pack's own ground as a function of x and z, through the terrain module handed in (`trn`): the client's
 * own terrain rules with the buildings' own flattening layers on top, which is what `navgrid` walks a world with, in
 * the snapshot's space. That is exactly what makes it the right witness for the frame checks: it has nothing
 * whatever to do with the scripts or tables being read. A world whose terrain is not converted answers NaN and is
 * simply not measured.
 */
function packGroundWith(trn, dir) {
  try {
    const layout = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8'));
    const trnPath = join(dir, layout.terrain ?? 'terrain.trn');
    if (!existsSync(trnPath)) return () => NaN;
    const template = trn.parseTerrainTemplate(new Uint8Array(readFileSync(trnPath)));
    for (const b of trn.bitmapFiles(template)) {
      const f = join(dir, b.file);
      if (existsSync(f)) trn.attachBitmap(template, b.familyId, new Uint8Array(readFileSync(f)));
    }
    const sampler = new trn.TerrainSampler(template);
    for (const o of layout.objects ?? []) {
      if (!o.layer) continue;
      const f = join(dir, o.layer);
      if (!existsSync(f)) continue;
      const L = trn.parseLayerFile(new Uint8Array(readFileSync(f)), template.generator);
      if (L) sampler.addBuildingLayer(L, o.x, o.z, o.q ? Math.atan2(2 * (o.q[3] * o.q[1] + o.q[0] * o.q[2]), 1 - 2 * (o.q[1] * o.q[1] + o.q[2] * o.q[2])) : 0);
    }
    return (x, z) => sampler.heightAt(x, z);
  } catch {
    return () => NaN;
  }
}

/**
 * What the NGE overlay is built over on this machine: the mobiles catalogue, the Kashyyyk and Mustafar packs that are
 * converted (`zones`, the rest `missing`), and `build(reader, archives)`, which builds the overlay from a reader (a
 * live copy's, or the reference's) over them, with the archives (`vfs`: the zones' own area tables and the buildouts
 * the crews' copies and rooms are found in) or without them (then the crews are left out). Null, and said, where
 * there is no catalogue to join the bodies to.
 */
function ngeContext({ out, vfs, groundOf, P }) {
  const catFile = join(out, 'mobiles', 'catalogue.json');
  if (!existsSync(catFile)) {
    console.log(`spawns: nge: no mobiles catalogue at ${catFile}; run mobiles first, since every body here has to reach a model`);
    return null;
  }
  const catalogue = JSON.parse(readFileSync(catFile, 'utf8'));
  const zones = NGE_ZONES.filter((z) => existsSync(join(out, z, 'manifest.json')) && existsSync(join(out, z, 'layout.json')));
  const missing = NGE_ZONES.filter((z) => !zones.includes(z));
  const packOf = (zone) => {
    try {
      const layoutBytes = readFileSync(join(out, zone, 'layout.json'));
      return { layout: JSON.parse(layoutBytes.toString('utf8')), manifest: JSON.parse(readFileSync(join(out, zone, 'manifest.json'), 'utf8')), stamp: stampOf(layoutBytes) };
    } catch {
      return null;
    }
  };
  const read = (path) => {
    try {
      return vfs?.has(path) ? parseDatatable(parseIff(vfs.read(path))).rows : null;
    } catch {
      return null;
    }
  };
  // Each zone's ground worked out once, however many times the overlay is built over it.
  const grounds = new Map();
  const groundFor = (zone) => {
    if (!grounds.has(zone)) grounds.set(zone, groundOf(zone));
    return grounds.get(zone);
  };
  const build = (reader, archives = !!vfs) =>
    P.buildNgeOverlay({
      reader,
      zones,
      packOf,
      groundOf: groundFor,
      snapOf: archives && vfs ? (zone) => mergeBuildouts({ templates: [], nodes: [] }, loadBuildouts(vfs, zone)) : null,
      clientAreas: archives && vfs ? (zone) => read(`datatables/buildout/areas_${zone}.iff`) : null,
      catalogue,
      converted: new Date().toISOString(),
    });
  return { zones, missing, catalogue, build };
}

/**
 * The children of the starports SOE's own table stands on Kashyyyk and Mustafar (Kachirho's and Mensix's terminal,
 * collector and transport), for `travel`, by the very function the reference is checked with (`buildNgeWays`): read from
 * the reference beside the converter, from a live copy with --nge=<folder>, and none with --nge=none. Empty, and said,
 * where there is no reference to read.
 */
async function ngePortChildren(T) {
  if (NGE_WORD?.value === 'none') return new Map();
  let reader = null;
  if (NGE_WORD?.value) {
    const from = resolve(NGE_WORD.value);
    if (!sourceInside(from, REPO_DIR)) reader = (await import('./nge.mjs')).makeNgeReader(from);
  } else reader = (await import('./ngeref.mjs')).ngeRefReader(NGE_REF_DIR);
  if (!reader) {
    console.log('travel: no NGE reference to read the Kashyyyk and Mustafar starports from, so they stand none');
    return new Map();
  }
  const W = await import('./ngeways.mjs');
  const { kindOf } = await import('./ngepack.mjs');
  const ways = W.buildNgeWays({ reader, zones: W.WAY_ZONES, areasOf: (z) => reader.areas(z) ?? [], kindOf });
  return W.waysPortChildren(ways.ports, T.kindOfChild, T.modelOfKind);
}

/**
 * The NGE half of `spawns`: SOE's own placements for Kashyyyk's seven zones and Mustafar, read off the reference
 * beside the converter (`ngeref.mjs`, by default) or a live copy (`--nge=<folder>`, `nge.mjs`), and turned into
 * packs the game already reads (`ngepack.mjs`), written under `<out>/nge/` alone: `index.json`,
 * `spawns/manifest.json` and `spawns/<zone>.json`. A zone whose pack is not converted is left out and said; without
 * the archives the crews are left out and said.
 */
async function spawnsNge({ out, outDir, reader, vfs, groundOf }) {
  const t0 = Date.now();
  const P = await import('./ngepack.mjs');
  const ctx = ngeContext({ out, vfs, groundOf, P });
  if (!ctx) return;
  const { missing } = ctx;
  const built = ctx.build(reader);
  // What the last run wrote goes first, so a zone this run no longer writes leaves no pack behind it.
  rmSync(join(outDir, 'spawns'), { recursive: true, force: true });
  mkdirSync(join(outDir, 'spawns'), { recursive: true });
  writeFileSync(join(outDir, 'spawns', 'manifest.json'), JSON.stringify(built.manifest, null, 1));
  for (const [zone, pack] of Object.entries(built.packs)) writeFileSync(join(outDir, 'spawns', `${zone}.json`), JSON.stringify(pack, null, 1));
  // The ways about Kashyyyk and Mustafar (`ngeways.mjs`): the gates' landings, the copies, the lifts, the guides, the
  // clone droids and the starports' rows, which the game reads (`src/world/ngeWays.ts`) and `travel` stands the ports from.
  writeFileSync(join(outDir, 'ways.json'), JSON.stringify(built.ways));
  writeFileSync(join(outDir, 'index.json'), JSON.stringify(built.index, null, 1));
  const c = built.index.counts;
  const wc = built.ways.counts;
  console.log(`spawns: nge ways — ${wc.gates} gates, ${wc.lifts} lift${wc.lifts === 1 ? '' : 's'} of ${wc.liftDoors} doors, ${wc.guides} guides with ${wc.moves} moves, ${wc.launchers} launchers, ${wc.dungeons} dungeons over ${wc.copies} copies, ${wc.droids} clone droids, ${wc.ports} starports${wc.lost ? `, ${wc.lost} named nothing this game reaches` : ''} -> ${join(outDir, 'ways.json')}`);
  for (const [zone, z] of Object.entries(built.index.zones)) {
    const f = z.frame;
    console.log(`spawns: nge ${zone} — ${z.rows} people (${z.statics} standing in one place, ${z.corpses} corpses, ${z.crew} crew, ${z.spawners + z.patrols} from ${z.sites} spawners over ${z.copies} area copies), ${z.areas} wild areas${z.dropped ? ` (${z.dropped} no-spawn region holding them whole dropped)` : ''}; frame: objects median ${f.objects.median ?? '-'} m over ${f.objects.matched}, ground ${f.ground.reading} (${f.ground.asIs} m as written, ${f.ground.mirrored} m mirrored)${z.routeLost ? `; ${z.routeLost} routes with a point missing` : ''}${z.crewLost ? `; ${z.crewLost} crew rows in no room` : ''}${z.inCell ? `; ${z.inCell} spawners in a room, left out` : ''}`);
  }
  console.log(`spawns: nge — ${c.rows} people over ${Object.keys(built.packs).length} zones (${c.statics} standing in one place, ${c.corpses} corpses, ${c.crew} crew), ${c.areas} wild areas, ${c.creatures} creatures (${c.withGame} with their own numbers), ${c.gated} quest-gated spawners left out, ${c.unresolved} unresolved, from ${reader.roots.kind === 'reference' ? `the reference beside the converter (${built.index.copy.sha1})` : `${reader.roots.root} (${built.index.copy.files} files)`} into ${outDir}, in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (c.crewTablesLeft) console.log(`spawns: nge — ${c.crewTablesLeft} room crews left out: their copies and rooms are found in the archives, so run with --swg=<swg-dir>`);
  if (missing.length) console.log(`spawns: nge — not converted yet, so left out: ${missing.join(', ')}`);
  if (built.index.unresolved.length || built.index.bodiless.length) console.log(`spawns: nge — unresolved: ${[...built.index.unresolved, ...built.index.bodiless].slice(0, 20).join(', ')}`);
}

/** Every template any of the client's interior layout files names (`ilf.mjs`): a file that will not read names none. */
function ilfTemplatesOf(vfs) {
  const out = new Set();
  for (const f of vfs.list('interiorlayout/').filter((p) => p.toLowerCase().endsWith('.ilf'))) {
    try {
      for (const n of readIlf(vfs.read(f)).nodes) out.add(n.template);
    } catch {
      /* the interiors command lists a file that will not read */
    }
  }
  return out;
}

/** A pack's `interiors.json` (the `interiors` pass's), or null for none or one of another shape. */
function interiorsOf(packDir) {
  try {
    const j = JSON.parse(readFileSync(join(packDir, 'interiors.json'), 'utf8'));
    return j && j.version === INTERIORS_PACK_VERSION && j.templates ? j : null;
  } catch {
    return null;
  }
}

/** The templates a pack's buildings' interior layout files stand as things (not sound objects), for `objeffects`. */
function interiorTemplatesOf(packDir) {
  const out = new Set();
  const f = interiorsOf(packDir);
  for (const t of Object.values(f?.templates ?? {})) for (const p of t.pieces ?? []) if (p[3] !== 'snd') out.add(p[1]);
  return out;
}

function mount(dir) {
  const retailOnly = flags.has('--retail-only');
  const vfs = openVfs(dir, {
    filter: retailOnly ? (f) => isRetailByName(f, statSync(join(dir, f)).size) !== null : undefined,
  });
  console.error(`mounted ${vfs.summary}${retailOnly ? ' (retail only)' : ''}`);
  // What SOE's final names list made of this install (finalnames.mjs): the conversion carries on whatever it says.
  const late = lateMountLine(vfs.late);
  if (late) console.error(late);
  return vfs;
}

/**
 * The late stamp a command writes (finalnames.mjs): this mount's, or, for a run that keeps part of an older
 * conversion (a match, a limit, an --only), the stamp the record it keeps carried, by the rule its material format
 * already follows: what was kept stands for whatever world it was converted from, so the whole stands for no newer.
 */
function lateFor(vfs, command, { partial = false, old = null } = {}) {
  if (!partial) return lateStampOf(vfs, command);
  return old?.late ?? null;
}

const textureCache = new Map();
const effectCache = new Map();
const effectUse = new Map();

/**
 * Whether texture entries carry a reduced copy of their picture for the item icons (`thumb`, not
 * enumerable, so no JSON or GLB writer sees it; tools/swg/thumbnail.mjs). Only the weapons and
 * wardrobe commands draw icons and set it, so the snapshot, gallery and ships runs make none.
 */
let wantThumbs = false;

/** Alpha mode from the effect file's first pass; falls back to the name heuristic. */
function alphaFromEffect(vfs, effect, fallback) {
  if (!effect) return fallback;
  if (!effectCache.has(effect)) {
    let mode = fallback;
    try {
      if (vfs.has(effect)) mode = alphaModeFor(effectAlpha(parseIff(vfs.read(effect))), effect);
    } catch (err) {
      console.error(`  effect ${effect} unreadable: ${err.message}`);
    }
    effectCache.set(effect, mode);
  }
  const mode = effectCache.get(effect);
  const key = `${effect} -> ${mode}`;
  effectUse.set(key, (effectUse.get(key) ?? 0) + 1);
  return mode;
}

function printEffectSummary() {
  if (!effectUse.size) return;
  console.log('effects used:');
  for (const [k, n] of [...effectUse.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(4)}  ${k}`);
}

/**
 * What names a glass shader (its own name or its texture's): a window, a canopy, a viewport.
 * The game draws these as their effect says, opaque and reflective for a hull's windows (the
 * outside shows through a room's invisible pane and the hull's single-sided window seen from
 * behind), so they are only marked: the runtime lets the sun through them and clears them while
 * someone is aboard. "cockpit" is not glass: it names the panels around the pilot as often as
 * the canopy. --glass=<regex> marks more shaders for a ship whose windows are named otherwise.
 */
// `goggle`, `visor` and `lens` are here for the same reason the rest are: a lens is glass. The
// goggles were the witness -- their own texture's alpha runs 0 to 165 and averages 72, which is a
// tinted visor and nothing like a cut-out, and drawn as one at a half threshold most of it was
// discarded and the wearer looked out through two holes. `canopy` is not (surface.mjs `GLASS_WORDS`
// says why): every flora canopy it caught was a leaf drawn as a pane of glass.
const GLASS_NAMED = new RegExp(options.glass ? `${GLASS_WORDS}|${options.glass}` : GLASS_WORDS, 'i');

/** What surface.mjs has read of each shader (and its effects' passes and programs), for this run. */
const surfaceCache = new Map();
/** The texture entries of the pack a snapshot is converting, for its `surfaces:` line; null otherwise. */
let surfaceUse = null;

/** What surfaceTexture needs from this file: the effect and gloss readers, the normal maps, the log. */
function surfaceDeps(vfs) {
  return {
    cache: surfaceCache,
    decodeDds,
    encodePng,
    alphaFromEffect: (effect, fallback) => alphaFromEffect(vfs, effect, fallback),
    surfaceFor: (effect, slots, dds, alphaMode, opts) => surfaceFor(vfs, effect, slots, dds, alphaMode, opts),
    normalFor: (path, slot) => normalFor(vfs, path, slot),
    detailFor: (slots) => detailFor(vfs, slots),
    // Glass by name is drawn as its effect says (a name told nothing about transparency: a
    // fuselage texture called cockpit blended at a fixed share looked like a ghost ship), only
    // marked so the runtime lets the sun through it and clears it while someone is aboard.
    glassNamed: GLASS_NAMED,
    byName: effectAlphaMode,
    log: (message) => console.error(`  ${message}`),
  };
}

/**
 * What the paint shaders load through: their static shaders, effects, palettes and the images their
 * default patterns bind, with no customization values, so each is read at the shader's own defaults.
 * The ships command's recipes load through it too.
 */
const paintContext = renderContext();

const customizableCache = new Map();
/**
 * Whether a shader file is a customizable one (FORM CSHD), read from its top form alone, so that only
 * those are loaded into paintContext, which keeps every image it loads for the whole run.
 */
function isCustomizableShader(vfs, shaderPath) {
  const file = shaderPath.replace(/\\/g, '/');
  if (!customizableCache.has(file)) {
    let yes = false;
    try {
      yes = vfs.has(file) && parseIff(vfs.read(file)).type === 'CSHD';
    } catch {
      yes = false;
    }
    customizableCache.set(file, yes);
  }
  return customizableCache.get(file);
}

/**
 * A ship paint shader (a customizable shader, shipfit.mjs isPaintShader) baked at its defaults, every
 * pass (the colours are passes two and three, which a first-pass check misses), as the main image
 * surfaceTexture takes in place of the shader's own texture: the bake's colour with the chosen pattern's
 * own alpha (its gloss mask, and a MAIN-alpha glow's mask, as the game's repaint reads them; the bake's
 * alpha is the first pass's, opaque), named for the chosen pattern's MAIN and the shader, since two
 * paint shaders on one pattern differ by their colours (shipfit.mjs paintedMainImage). Null for anything else.
 */
function paintedMain(vfs, shaderPath) {
  if (!isCustomizableShader(vfs, shaderPath)) return null;
  let shader = null;
  try {
    shader = loadShader(vfs, shaderPath, paintContext);
  } catch (err) {
    console.error(`  paint ${shaderPath} unreadable: ${err.message}`);
    return null;
  }
  return paintedMainImage(shader, shaderPath, bakeShader);
}

/**
 * A shader's texture entry (surface.mjs `surfaceTexture`): the main image and its alpha mode as
 * before, plus flip-book frames, scroll rates, split alpha, the unlit and additive flags and the
 * lit and glow images of a glowing texture. An invisible collidable surface (the pane in a room's
 * window opening, a rail you cannot cross) is drawn as nothing and kept for its colliders.
 * With `opts.paint` (the ships command), a paint shader's main image is its bake at its defaults.
 * With `opts.cards` (the flora command), a leaf card's entry says what the client drew it as (`card`) and a
 * cut-out's base picture has the colour under its clear texels bled from the leaf (`cardBleed.mjs`); cached
 * apart, since a snapshot run converts the same shaders on its placed models first and those are never bled.
 */
function textureFor(vfs, shaderPath, opts = {}) {
  if (flags.has('--no-textures')) return null;
  const key = `${shaderPath}${opts.paint ? '|paint' : ''}${opts.cards ? '|cards' : ''}`;
  let result = null;
  if (textureCache.has(key)) result = textureCache.get(key);
  else {
    try {
      result = surfaceTexture(vfs, shaderPath, { ...surfaceDeps(vfs), thumb: wantThumbs ? thumbTexture : undefined, mainImage: opts.paint ? (p) => paintedMain(vfs, p) : undefined, bleed: opts.cards ? (img) => bleedCard(img) : undefined });
      if (result && opts.cards) {
        const card = cardOf(vfs, shaderPath, result);
        if (card) result.card = card;
      }
    } catch (err) {
      console.error(`  texture for ${shaderPath} skipped: ${err.message}`);
    }
    textureCache.set(key, result);
  }
  return result;
}

/**
 * What the client drew a leaf card as, for the runtime's card rule: `blend` when its effect's pass blends and
 * writes no depth (`a_alpha`, which our runtime cuts at half and scales by the mip level), else a cut-out
 * (`a_punchout`, which the client clipped at half); and the MATL's emissive, which its light adds inside its
 * saturate. Null for anything the GLB writes opaque or invisible: a card is a material drawn cut out or blended.
 */
function cardOf(vfs, shaderPath, entry) {
  if (!entry || entry.invisible || glbAlphaMode(entry) === 'OPAQUE') return null;
  const d = describeSurface(vfs, shaderPath, surfaceCache);
  const pass = d.pass;
  return { blend: !!(pass?.alphaBlend && !pass.zWrite), emissive: d.material?.emissive ? [...d.material.emissive] : [0, 0, 0] };
}

/**
 * The run's readers of a shader's normal map and shine (surface.mjs `surfaceReaders`), one per mounted
 * archive set: what each reads is cached for the run, and the node tests make the very same readers.
 */
const surfaceReaderSets = new WeakMap();
function readersOf(vfs) {
  let r = surfaceReaderSets.get(vfs);
  if (!r) {
    r = surfaceReaders(vfs, { decodeDds, encodePng, loadEffect, log: (message) => console.error(`  ${message}`) });
    surfaceReaderSets.set(vfs, r);
  }
  return r;
}

/**
 * A shader's normal map as tangent-space RGB, decoded by the slot it sits in: CNRM is the game's
 * compressed layout (x in the alpha, y in the green, z rebuilt), NRML plain signed RGB, which is how
 * every one of the client's own programs reads them (`src/swg/normalDecode.ts`). It used to be guessed
 * from the picture -- an alpha that varied far more than the red was taken for x -- and a plain map
 * keeps the height it was made from in its alpha, so 1,157 of the shaders the game uses were lit about
 * 33 degrees off. The channels go into the GLB as the game reads them; which way up the green is read is
 * the game's own business and not the converter's (`__debug.normals`), so nothing here changes with it.
 */
function normalFor(vfs, file, slot) {
  return readersOf(vfs).normalFor(file, slot);
}

/** A JSON record a command wrote last time (a manifest, a travel.json), read back; null when absent or unreadable. */
function recordAt(file) {
  try {
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  } catch {
    return null;
  }
}

/** Detail maps already read this run, by path: 281 images are shared by 1,369 shaders. */
const detailCache = new Map();

/**
 * A shader's detail map, which the client multiplies its diffuse texture by.
 *
 * Three things about it were measured off the archives rather than assumed, and each one decides
 * how it is written:
 *
 *  - **The combination is a plain multiply, before lighting.** Every detail pixel program in the
 *    game is one line -- `result.rgb = diffuseColor * detailColor * light`, or with a specular map
 *    `diffuseColor * allDiffuseLight * detailColor + allSpecularLight`. So it multiplies the diffuse
 *    term and never the specular, which is what multiplying the base colour does in three.
 *  - **It reads a texture coordinate set of its own**, set 1 on all but eleven shaders, and each shader says
 *    which in its own TCSS, which `surfaceTexture` puts beside the picture (`detail.set`) where it is another.
 *    (The leading byte of a pass's PTXM is the sampler's register, and tells no set.)
 *  - **That set is not the main one scaled.** Over the 12,632 retail vertex arrays belonging to a
 *    detail shader, only 60.7% fit `u1 = a*u0 + b` at all and the rest miss by up to 137 texture
 *    units, so a per-material tiling factor would have been wrong on four surfaces in ten and the
 *    set has to be carried (`msh.mjs`, `TEXCOORD_1` in `glb.mjs`).
 *
 * Written as an ordinary colour image; nothing is split out of it and its alpha is not read, since
 * the programs take `.rgb` and nothing else.
 */
function detailFor(vfs, slots) {
  if (flags.has('--no-textures')) return null;
  const slot = (slots ?? []).find((s) => s.slot === 'DETA');
  if (!slot?.path) return null;
  const path = String(slot.path).replace(/\\/g, '/').toLowerCase();
  const had = detailCache.get(path);
  if (had !== undefined) return had;
  let out = null;
  try {
    if (vfs.has(path)) {
      const img = decodeDds(vfs.read(path));
      out = { path, png: encodePng(img.width, img.height, img.rgba) };
    }
  } catch (err) {
    console.error(`  detail map ${path} skipped: ${err.message}`);
  }
  detailCache.set(path, out);
  return out;
}

/**
 * How shiny a shader's surface is: the mask its own pixel program multiplies its specular by, the
 * highlight its MATL says it drew, and how much of it is a mirror (surface.mjs `surfaceReaders`, where
 * the reading lives so a node test runs the converter's very code).
 *
 * The mask is read off the program (`specMaskOf`) and no longer guessed: the effect's name decided
 * whether a surface shone at all, a gloss file was read as its luminance where the program reads its
 * alpha (815 shaders), and the two-tone cloth read the colour texture's alpha -- the hue mask -- where
 * its program reads the normal map's (445), which is why shirts glinted in stripes. It goes into the
 * metal-rough image's red, which three never reads; green is still the roughness worked out from it by
 * the slope this converter always used, because reflections and the rain's wet look still read green;
 * blue is the mirror mask, which `envMaskOf` reads out of the same program (981 of the 1,400 cube
 * shaders use the main's alpha, 378 the MASK slot's, 25 the SPEC slot's). A program that cannot be read
 * keeps the old rule, and is logged and counted.
 */
function surfaceFor(vfs, effect, slots, dds, alphaMode, opts = {}) {
  return readersOf(vfs).surfaceFor(effect, slots, dds, alphaMode, opts);
}

/** Apply a row-major 3x4 transform to a parsed mesh's positions and normals in place. */
function transformMesh(mesh, m) {
  for (const g of mesh.groups) {
    for (const p of g.primitives) {
      const pos = p.positions;
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i], y = pos[i + 1], z = pos[i + 2];
        pos[i] = m[0] * x + m[1] * y + m[2] * z + m[3];
        pos[i + 1] = m[4] * x + m[5] * y + m[6] * z + m[7];
        pos[i + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
      }
      const nrm = p.normals;
      if (nrm) {
        for (let i = 0; i < nrm.length; i += 3) {
          const x = nrm[i], y = nrm[i + 1], z = nrm[i + 2];
          nrm[i] = m[0] * x + m[1] * y + m[2] * z;
          nrm[i + 1] = m[4] * x + m[5] * y + m[6] * z;
          nrm[i + 2] = m[8] * x + m[9] * y + m[10] * z;
        }
      }
    }
  }
  mesh.bounds = null;
  for (const hp of mesh.hardpoints) {
    const [x, y, z] = hp.position;
    hp.position = [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]];
  }
}

function boundsFromPositions(mesh) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const g of mesh.groups) for (const p of g.primitives) {
    for (let i = 0; i < p.positions.length; i += 3) for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], p.positions[i + k]);
      max[k] = Math.max(max[k], p.positions[i + k]);
    }
  }
  return { min, max };
}

/** Bring a parsed mesh to `size` metres along its longest side, about its own origin; its normals are as they were. */
function sizeMesh(mesh, size) {
  const b = boundsFromPositions(mesh);
  const k = size / Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);
  for (const g of mesh.groups) for (const p of g.primitives) for (let i = 0; i < p.positions.length; i++) p.positions[i] *= k;
  for (const hp of mesh.hardpoints) hp.position = hp.position.map((v) => v * k);
  mesh.bounds = boundsFromPositions(mesh);
}

/** Load an appearance as one merged mesh: component parts are baked by their transforms. */
/**
 * Load every mesh part of an appearance into one merged mesh. Portal buildings keep their
 * cells apart in `cells` (exterior first) so the game can hide the shell from inside.
 */
function loadAppearanceMesh(vfs, appearancePath) {
  const parts = resolveParts(vfs, appearancePath);
  const merged = { version: '', groups: [], hardpoints: [], bounds: null, warnings: [] };
  const cells = new Map();
  const effects = [];
  let portalGeometry = null;
  for (const part of parts) {
    if (part.particle) {
      // A particle effect among the parts (a lamp's flame, a fountain's spray): kept with its
      // transform for the runtime to play at every placed copy of the model.
      effects.push({ particle: part.particle, transform: part.transform ?? null, ...(part.cell !== undefined ? { cell: part.cell } : {}) });
      continue;
    }
    const mesh = parseMesh(parseIff(vfs.read(part.mesh)));
    if (part.transform) transformMesh(mesh, part.transform);
    // The appearance chain's own hardpoints (a .lod's, a .cmp's) ride on the part, already in its frame.
    if (part.hardpoints?.length) mesh.hardpoints.push(...part.hardpoints);
    merged.groups.push(...mesh.groups);
    merged.hardpoints.push(...mesh.hardpoints);
    merged.warnings.push(...mesh.warnings);
    if (parts.length === 1) merged.bounds = mesh.bounds;
    if (part.cell !== undefined) {
      const cell = cells.get(part.cell) ?? cells.set(part.cell, { index: part.cell, name: part.cellName, groups: [], hardpoints: [], warnings: [], portals: part.cellPortals ?? [], lights: part.cellLights ?? [], floor: part.cellFloor ?? '' }).get(part.cell);
      cell.groups.push(...mesh.groups);
      cell.hardpoints.push(...mesh.hardpoints);
      portalGeometry ??= part.portalGeometry ?? null;
    }
  }
  if (!merged.groups.length) throw new Error(`${appearancePath}: no mesh parts (${effects.length} particle effects only)`);
  if (!merged.bounds) merged.bounds = boundsFromPositions(merged);
  const cellList = [...cells.values()].sort((a, b) => a.index - b.index);
  for (const c of cellList) c.bounds = boundsFromPositions(c);
  const meshParts = parts.length - effects.length;
  return { mesh: merged, meshPath: meshParts === 1 ? parts.find((p) => p.mesh).mesh : appearancePath, partCount: meshParts, cells: cellList.length > 1 ? cellList : null, portalGeometry, effects };
}

/** What a pack's models came to with their levels: how many carry any, and primitives and triangles finest against lowest. */
function lodSummaryLine(label, defs) {
  let withLods = 0;
  let p0 = 0;
  let pLow = 0;
  let t0 = 0;
  let tLow = 0;
  let empty = 0;
  for (const d of defs) {
    if (!d.lods?.length) continue;
    withLods++;
    const low = d.lods[d.lods.length - 1];
    p0 += d.lods[0].prims;
    t0 += d.lods[0].tris;
    pLow += low.prims;
    tLow += low.tris;
    if (!low.prims) empty++;
  }
  return `levels (${label}): ${withLods} of ${defs.length} models carry lower levels; over those, primitives ${p0} -> ${pLow} and triangles ${t0} -> ${tLow} at the lowest${empty ? `, ${empty} of which draw nothing there (the artists' no_render)` : ''}`;
}

/**
 * A model's lower detail levels (step 7, `lodMeshesFor` in lodlevels.mjs), read with this converter's own
 * mesh reader: each level's resolved parts parsed and put in the part's frame.
 */
const LOD_DEPS = {
  exteriorAppearance,
  detailLevels,
  resolveParts,
  meshGroups: (part) => {
    const m = parseMesh(parseIff(activeVfs.read(part.mesh)));
    if (part.transform) transformMesh(m, part.transform);
    return m.groups;
  },
};
/** The pieces of this run's models drawn without the pictures their shader lays over them, by the shader: how many, which coordinate sets they lack, on which models. */
const plainLayers = new Map();
/**
 * A piece whose corners carry fewer coordinate sets than its shader's pictures read (a hundred of the client's own, most of them
 * one wall of the player association halls): drawn with the first picture alone, and said at the end of the run.
 */
function notePlainLayers(shader, sets, model) {
  if (!plainLayers.size) process.once('exit', printPlainLayers);
  if (!plainLayers.has(shader)) plainLayers.set(shader, { pieces: 0, sets: new Set(), models: new Set() });
  const p = plainLayers.get(shader);
  p.pieces++;
  for (const s of sets) p.sets.add(s);
  p.models.add(model);
}
function printPlainLayers() {
  const all = [...plainLayers].sort((a, b) => b[1].pieces - a[1].pieces);
  console.log(`layers: ${all.reduce((n, [, p]) => n + p.pieces, 0)} pieces are drawn without the pictures laid over their surface, their corners having no coordinates for them:`);
  for (const [shader, p] of all) console.log(`  ${String(p.pieces).padStart(4)}  ${shader}, no set ${[...p.sets].sort().join(' or ')} (${[...p.models].slice(0, 3).join(', ')}${p.models.size > 3 ? `, and ${p.models.size - 3} more` : ''})`);
}

/** The archives `LOD_DEPS.meshGroups` reads from, set by `lodMeshesFor`'s one caller. */
let activeVfs = null;
function lodMeshesFor(vfs, source, finestGroups) {
  activeVfs = vfs;
  return lodMeshesForDeps(vfs, source, finestGroups, LOD_DEPS);
}

/**
 * `opts.paint`: paint shaders are baked at their defaults (textureFor), for the ships command.
 * `opts.lods`: carry the model's lower detail levels (step 7) -- `true` from this appearance, or the
 * appearance to take them from (the snapshot converts a one-mesh model from its `.msh`, whose chain is
 * the template's appearance). Only the packs the streamer instances ask for them: the placed objects,
 * the flora and the gallery.
 * `opts.windows`: a row of PAINTED_WINDOWS (windowcut.mjs), the window painted on this hull's skin to be cut out of it.
 * `opts.size`: the metres its longest side is to be, for a thing that has no rooms, levels or effects (a ship's model).
 */
/** A texture entry's base picture as texels, or null: read back out of the very image the model embeds. */
const baseTexels = (tex) => {
  const base = glbImages(tex)?.base;
  return base ? decodePng(base.png) : null;
};
function convertOne(vfs, appearancePath, outFile, opts = {}) {
  const { mesh, meshPath, partCount, cells, portalGeometry, effects } = loadAppearanceMesh(vfs, appearancePath);
  if (opts.size) sizeMesh(mesh, opts.size);
  const textures = new Map();
  for (const g of mesh.groups) {
    const t = textureFor(vfs, g.shader, opts);
    if (t) textures.set(g.shader, t);
    if (t && surfaceUse) surfaceUse.add(t);
  }
  const flipX = !flags.has('--no-flip');
  if (opts.windows && !cells) mesh.groups = cutPaintedWindows(mesh.groups, opts.windows, (shader) => baseTexels(textures.get(shader)), { flipX });
  const baseName = basename(meshPath).replace(/\.[^.]+$/, '');
  // One GLB node per portal cell ("cell:<index>:<name>"), or a single node for plain appearances.
  const meshes = cells ? cells.map((c) => ({ name: `cell:${c.index}:${c.name}`, groups: c.groups, hardpoints: c.hardpoints, bounds: c.bounds })) : [{ name: baseName, ...mesh }];
  // What the model's own shaders came to, before any lower level's are added beside them.
  const textured = textures.size;
  let lodInfo = null;
  if (opts.lods) {
    try {
      lodInfo = lodMeshesFor(vfs, opts.lods === true ? appearancePath : opts.lods, cells ? (cells.find((c) => c.index === 0)?.groups ?? []) : mesh.groups);
    } catch (err) {
      console.error(`  ${appearancePath}: its lower detail levels were left out (${err.message})`);
      lodInfo = null;
    }
    for (const lm of lodInfo?.meshes ?? []) {
      for (const g of lm.groups) {
        if (textures.has(g.shader)) continue;
        const t = textureFor(vfs, g.shader, opts);
        if (t) textures.set(g.shader, t);
        if (t && surfaceUse) surfaceUse.add(t);
      }
    }
  }
  const glb = buildGlb(meshes, { flipX, textures, lods: lodInfo?.meshes ?? [], onPlain: (shader, sets) => notePlainLayers(shader, sets, basename(outFile).replace(/\.glb(\.part)?$/i, '')) });
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, glb);
  const trisOf = (groups) => groups.reduce((n, g) => n + g.primitives.reduce((m, p) => m + p.indices.length / 3, 0), 0);
  const tris = trisOf(mesh.groups);
  const windows = trisOf(mesh.groups.filter((g) => g.window));
  const shaders = [...new Set(mesh.groups.map((g) => g.shader))];
  const flipBounds = (b) => (flipX && b ? { min: [-b.max[0], b.min[1], b.min[2]], max: [-b.min[0], b.max[1], b.max[2]] } : b);
  const flipVec = (v) => (flipX ? [-v[0], v[1], v[2]] : v);
  const cellInfo = cells
    ? cells.map((c) => ({
        index: c.index,
        name: c.name,
        bounds: flipBounds(c.bounds),
        portals: c.portals.map((p) => ({ geometry: p.geometry, target: p.target, passable: p.passable && !p.disabled })),
        ...(c.lights?.length ? { lights: c.lights.map((l) => ({ type: l.type, color: l.color.map((v) => Math.round(v * 1000) / 1000), position: flipVec(l.position).map((v) => Math.round(v * 100) / 100), direction: flipVec(l.direction).map((v) => Math.round(v * 1000) / 1000), attenuation: l.attenuation.map((v) => Math.round(v * 10000) / 10000) })) } : {}),
      }))
    : undefined;
  // Portal polygons in model space (X flipped with the meshes) so the game can tell which cell the player is in.
  const portals = portalGeometry ? portalGeometry.map((p) => ({ v: p.verts.map(([x, y, z]) => [flipX ? -x : x, y, z]), i: p.indices })) : undefined;
  // The cells' walkable floors, into the pack's floors.json rather than the manifest: the manifests
  // are written indented, and a floor is thousands of plain numbers.
  if (cells) noteFloors(vfs, dirname(outFile), basename(outFile).replace(/\.glb$/i, ''), cells, flipX);
  return { meshPath, mesh, flipX, tris, windows, shaders, textured, warnings: mesh.warnings, partCount, cells: cellInfo, portals, effects, lods: lodInfo?.lods ?? null, textures };
}

// The floors a portal building's cells walk on, gathered per pack and written beside the manifest
// as floors.json rather than into it: the manifests are written indented, and one number a line
// would turn a planet's floors from three megabytes into thirty. Keyed by pack for the same reason
// the particle caches are: a run over several planets must not leave one planet's floors in
// another planet's file. `--no-floors` leaves the file out altogether and `--floors-graph-only`
// writes the node graphs without the triangle meshes, which is about a twentieth of the bytes.
const packFloors = new Map(); // resolve(outDir) -> { stats, seen: Set(id), models: Map(id -> { cellIndex: block }) }

// The commands that carry floors into a pack, which is exactly the four that write floors.json.
// Anything else converting a portal building -- `why` and `msh` into a temporary file, `pack` and
// `sandbox`, whose manifests keep no cells at all -- would otherwise fetch and parse every cell's
// floor out of the archives and drop the lot without a word.
const FLOOR_COMMANDS = new Set(['snapshot', 'ships', 'gallery', 'space']);

function floorsFor(outDir) {
  const key = resolve(outDir);
  let rec = packFloors.get(key);
  if (!rec) packFloors.set(key, (rec = { models: new Map(), seen: new Set(), stats: { cells: 0, named: 0, read: 0, missing: 0, failed: 0, older: 0, meshes: 0, graphs: 0, vertices: 0, triangles: 0, nodes: 0, edges: 0, notes: [] } }));
  return rec;
}

/**
 * One cell's floor. Deliberately not cached: the whole game holds 3,332 cell floors in 3,266
 * distinct files, so a cache would save 66 reads and hold a few hundred megabytes of parsed
 * triangles for the length of a run over every planet. Reading and converting every floor in the
 * archives takes 423 ms measured, so there is nothing to save.
 */
function readFloor(vfs, path) {
  if (!vfs.has(path)) return { missing: true };
  try {
    return parseFloor(parseIff(vfs.read(path)));
  } catch (err) {
    return { failed: err.message };
  }
}

/**
 * The floors of one converted portal building, into the pack's record. `cells` is what convertOne
 * built for the manifest, each carrying the .flr its cell named.
 */
function noteFloors(vfs, outDir, id, cells, flipX) {
  if (flags.has('--no-floors') || !cells || !FLOOR_COMMANDS.has(cmd)) return;
  const rec = floorsFor(outDir);
  // Recorded whether or not a floor comes of it, for two reasons: a building this run redid must
  // never keep the floors of the run before it (its cells and their indices may have moved), and a
  // building whose cells name no floor, or name one the archives have not got, is a building that
  // was read and has none -- which is not the same as one nobody has looked at, and is what the
  // pack and `status` would otherwise have no way of saying.
  rec.seen.add(id);
  const mesh = !flags.has('--floors-graph-only');
  const out = {};
  for (const c of cells) {
    rec.stats.cells++;
    if (!c.floor) continue;
    rec.stats.named++;
    const floor = readFloor(vfs, c.floor);
    if (floor.missing) {
      rec.stats.missing++;
      continue;
    }
    if (floor.failed) {
      rec.stats.failed++;
      if (rec.stats.notes.length < 8) rec.stats.notes.push(`cell ${c.index} of ${id}: ${floor.failed}`);
      continue;
    }
    rec.stats.read++;
    if (floor.version !== '0006') rec.stats.older++;
    for (const w of floor.warnings) if (rec.stats.notes.length < 8) rec.stats.notes.push(`cell ${c.index} of ${id}: ${w}`);
    const { block, notes } = floorBlock(floor, { flipX, links: c.portals ?? [], mesh });
    for (const nte of notes) if (rec.stats.notes.length < 8) rec.stats.notes.push(`cell ${c.index} of ${id}: ${nte}`);
    if (!block.floor && !block.graph) continue;
    const size = floorSize(floor);
    if (block.floor) {
      rec.stats.meshes++;
      rec.stats.vertices += size.vertices;
      rec.stats.triangles += size.triangles;
    }
    if (block.graph) {
      rec.stats.graphs++;
      rec.stats.nodes += size.nodes;
      rec.stats.edges += size.edges;
    }
    out[c.index] = block;
  }
  rec.models.set(id, out);
}

/**
 * Write the pack's floors.json and say what went in.
 *
 * `keep` is the ids the pack's manifest now carries, which the caller has just written. Only three
 * kinds of entry survive from the file already on disk: one for a building this run did not touch,
 * that the pack still carries, and that the last run wrote in the same shape. That matters because
 * floors.json is the one snapshot artefact that is not rewritten outright: without the first test a
 * building whose floors came back missing this run would go on publishing the last run's, cell
 * indices and all; without the second a `--retail-only` run would leave the floors a non-retail run
 * read for buildings the retail archives do not hold; and without the third a `--floors-graph-only`
 * run would leave a file that is half meshes and half not, which no line of the run could describe.
 *
 * `--no-floors` means the pack is to have none, so a file an earlier run left is removed rather
 * than left to be served. A run that converted no portal building at all makes no claim and leaves
 * the file exactly as it found it.
 */
function writeFloors(outDir, keep = null) {
  const key = resolve(outDir);
  const rec = packFloors.get(key);
  packFloors.delete(key);
  const file = join(outDir, 'floors.json');
  if (flags.has('--no-floors')) {
    if (existsSync(file)) {
      rmSync(file);
      console.log(`floors: --no-floors, so the floors.json an earlier run left was removed (${file})`);
    }
    return;
  }
  if (!rec) return;
  const mesh = !flags.has('--floors-graph-only');
  const keepIds = keep ? new Set(keep) : null;
  let models = {};
  let kept = 0;
  let gone = 0;
  let reshaped = 0;
  try {
    if (existsSync(file)) {
      const old = JSON.parse(readFileSync(file, 'utf8'));
      if (old && old.version === FLOOR_PACK_VERSION && old.models) {
        const sameShape = (old.mesh ?? true) === mesh;
        for (const [id, cells] of Object.entries(old.models)) {
          if (rec.seen.has(id)) continue;
          if (keepIds && !keepIds.has(id)) {
            gone++;
            continue;
          }
          if (!sameShape) {
            reshaped++;
            continue;
          }
          models[id] = cells;
          kept++;
        }
      }
    }
  } catch (err) {
    console.log(`   the last floors.json could not be read (${err.message}); writing only this run's`);
    models = {};
    kept = 0;
  }
  for (const [id, cells] of rec.models) models[id] = cells;
  const s = rec.stats;
  if (!Object.keys(models).length) {
    if (existsSync(file)) rmSync(file);
    console.log(`floors: none written (${s.cells} cells, ${s.named} naming a floor, ${s.missing} not in the archives, ${s.failed} unreadable)`);
    return;
  }
  // `mesh` says which shape the file is, since a graph without the mesh it funnels over is a pack
  // that looks complete and cannot path: `status` reads it and asks for the full run.
  writeFileSync(file, JSON.stringify({ version: FLOOR_PACK_VERSION, mesh, models }));
  const empty = [...rec.models.values()].filter((m) => !Object.keys(m).length).length;
  const kb = (statSync(file).size / 1024).toFixed(0);
  const asides = [
    s.missing ? `${s.missing} named but not in the archives` : '',
    s.failed ? `${s.failed} unreadable` : '',
    s.older ? `${s.older} in an older version of the format` : '',
    empty ? `${empty} building(s) with no cell floor at all` : '',
    kept ? `${kept} building(s) kept from the last run` : '',
    gone ? `${gone} dropped as no longer in the pack` : '',
    reshaped ? `${reshaped} dropped: the last run wrote ${mesh ? 'graphs only' : 'meshes'}` : '',
  ].filter(Boolean);
  console.log(`floors: ${s.read} of ${s.named} cell floors read over ${rec.models.size} buildings (${s.cells} cells in all${asides.length ? `; ${asides.join(', ')}` : ''})`);
  console.log(`   ${mesh ? `${s.meshes} walkable meshes (${s.vertices} vertices, ${s.triangles} triangles), ` : 'GRAPHS ONLY (--floors-graph-only: no walkable meshes, so nothing can funnel through a doorway), '}${s.graphs} path graphs (${s.nodes} nodes, ${s.edges} edges) -> ${file}, ${kb} KB`);
  for (const n of s.notes) console.log(`   note: ${n}`);
}

// Particle effects: converted once per .prt into <out-dir>/particles/, textures shared within one
// pack. Keying by pack matters: a run over several planets used to write a later planet's manifest
// entries without its files, because the first planet's conversion had already cached the effect.
const particleTextures = new Map(); // resolve(outDir) -> Map(shader -> entry)
const particleEffects = new Map(); // `${resolve(outDir)}|${prt}` -> entry

/** How many particle effects this run converted (or failed) into one pack. */
function particleCountFor(outDir) {
  const prefix = `${resolve(outDir)}|`;
  let n = 0;
  for (const k of particleEffects.keys()) if (k.startsWith(prefix)) n++;
  return n;
}

/** The first fixed-function pass of a shader's effect, for its blend mode. */
function passFor(vfs, shaderPath) {
  try {
    const { effect } = shaderTextures(parseIff(vfs.read(shaderPath)));
    const eff = effect ? loadEffect(vfs, effect.replace(/\\/g, '/')) : null;
    return eff?.passes?.[0] ?? null;
  } catch {
    return null;
  }
}

/** resolve(outDir) -> Map(appearance -> { file } | null): the models the pack's mesh particles draw. */
const particleMeshes = new Map();

/**
 * The model a mesh particle draws, converted into the pack beside the effect that names it.
 *
 * One GLB per appearance per pack, shared by every effect that names it -- the glow torch alone is
 * named by 61 of them. The path goes through the same `convertOne` every other static model does, so
 * a mesh particle's model is textured, glow-split and gloss-mapped exactly as the world's are.
 */
function particleMesh(vfs, appearance, outDir) {
  const pack = resolve(outDir);
  if (!particleMeshes.has(pack)) particleMeshes.set(pack, new Map());
  const cache = particleMeshes.get(pack);
  const key = appearance.toLowerCase();
  const had = cache.get(key);
  if (had !== undefined) return had;
  let out = null;
  try {
    const id = `pm_${familyOf(appearance)}`;
    const file = `particles/${id}.glb`;
    mkdirSync(join(outDir, 'particles'), { recursive: true });
    const conv = convertOne(vfs, appearance, join(outDir, file));
    out = conv.tris ? { file, id, triangles: conv.tris } : null;
    if (!conv.tris) console.error(`  particle mesh ${appearance}: converted with no triangles`);
  } catch (err) {
    console.error(`  particle mesh ${appearance} skipped: ${err.message}`);
  }
  cache.set(key, out);
  return out;
}

/** Convert a particle effect into the pack (cached per file); returns its manifest entry or { failed }. */
function convertParticle(vfs, prtPath, outDir) {
  const pack = resolve(outDir);
  const key = `${pack}|${prtPath.toLowerCase()}`;
  let entry = particleEffects.get(key);
  if (entry) return entry;
  if (!particleTextures.has(pack)) particleTextures.set(pack, new Map());
  if (!particleMeshes.has(pack)) particleMeshes.set(pack, new Map());
  // A placeholder while this one converts: an effect that carries itself, however far down its
  // attachments, gets the placeholder back instead of recursing for ever.
  particleEffects.set(key, { pending: true });
  try {
    entry = exportParticle(vfs, prtPath, outDir, {
      textureFor: (shader) => textureFor(vfs, shader),
      passFor: (shader) => passFor(vfs, shader),
      textures: particleTextures.get(pack),
      // The effects its particles carry, converted into the same pack and cached like any other. A
      // carried `.swh` is a ribbon, not a particle effect (swoosh.mjs): told apart by its extension,
      // never by its root tag, since a flip-book shader (.sht) is a FORM SWSH too.
      attach: (p) => (/\.swh$/i.test(p) ? convertSwoosh(vfs, p.replace(/\\/g, '/'), outDir) : convertParticle(vfs, p.replace(/\\/g, '/'), outDir)),
      // And the model a mesh particle draws, likewise: one GLB per appearance per pack, shared by
      // every effect that names it (the glow torch is named by 61 of them).
      meshFor: (appearance) => particleMesh(vfs, appearance, outDir),
      meshes: particleMeshes.get(pack),
      write: (file, bytes) => {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, bytes);
      },
      log: (m) => console.error(m),
    });
    console.error(`  ${entry.id}: particle effect, ${entry.quads} quad emitter(s)${entry.meshes ? `, ${entry.meshes} mesh emitter(s)${entry.meshFiles ? ` (${entry.meshFiles} model(s))` : ''}` : ''}${entry.attached ? `, ${entry.attached} carried effect(s)` : ''}${entry.missingTextures.length ? `, missing: ${entry.missingTextures.join(', ')}` : ''}`);
  } catch (err) {
    entry = { failed: err.message };
  }
  particleEffects.set(key, entry);
  return entry;
}

/**
 * One of the shuttles' rigs, into <out>/travel/: the skeleton and its clips with no mesh (its own mesh
 * is a placeholder), and every static piece its client data hangs on one of its joints, each an
 * ordinary model. Returns what travel.json carries for it, with every path from the root of the packs:
 * the rig, the pieces and the joint each rides, the clips by role and branch, and each clip's seconds,
 * and what it sounds and shows as it comes and goes (`travelRigEffects`).
 */
function convertTravelRig(vfs, out, id, T, clientDataSounds) {
  const src = T.TRAVEL_RIGS[id];
  if (!src) throw new Error(`no rig called ${id}`);
  mkdirSync(join(out, 'travel'), { recursive: true });
  const file = `travel/rig_${id}.glb`;
  const info = convertSat(vfs, src.sat, join(out, file), { animations: 'all', maxAnimations: 40, rigOnly: true });
  const moods = T.rigClipTable(info.animations);
  if (!Object.keys(moods).length) throw new Error(`${info.animationTable ?? src.sat} has no landing and lift-off`);
  if (!vfs.has(src.clientData)) throw new Error(`${src.clientData} is not in the archives`);
  const parts = [];
  for (const c of readClientChildren(parseIff(vfs.read(src.clientData)))) {
    // The pieces a skeletal thing's client data hangs on its joints; an effect hung the same way is
    // not a piece of it (neither shuttle hangs one).
    if ((c.tag !== 'HOBJ' && c.tag !== 'IHOB') || !c.hardpoint || /\.prt$/i.test(c.name)) continue;
    const part = `travel/${familyOf(c.name)}.glb`;
    const conv = convertOne(vfs, c.name, join(out, part));
    const b = conv.mesh.bounds ?? { min: [0, 0, 0], max: [0, 0, 0] };
    const bounds = conv.flipX ? { min: [-b.max[0], b.min[1], b.min[2]], max: [-b.min[0], b.max[1], b.max[2]] } : b;
    parts.push({ joint: c.hardpoint, file: part, appearance: c.name, triangles: conv.tris, bounds });
  }
  if (!parts.length) throw new Error(`${src.clientData} hangs nothing on the rig`);
  const seconds = {};
  for (const row of Object.values(moods)) for (const clip of Object.values(row)) seconds[clip] = info.clipSeconds?.[clip] ?? 0;
  const fx = travelRigEffects(vfs, out, src, moods, T, clientDataSounds);
  return { file, sat: src.sat, joints: info.joints, parts, moods, seconds, ambient: fx.ambient, events: fx.events, marks: fx.marks, fxNotes: fx.notes };
}

/**
 * What a shuttle sounds and shows as it comes and goes, all of it the game's own and none of it timed
 * by us: the loop its client data plays while it is there (`ASND`), every event its client data
 * answers (`CEFT`/`CSND`, a sound or a client effect that `readShuttleEffect` reads), and when in each
 * landing and lift-off clip each of those events happens, which the clips mark themselves as
 * `hpevent_<joint>_<event>` (the clip-event pack drops every one of those, so they are read here).
 *
 * A client effect's particle effects are converted once for every world into `<out>/travel/particles/`,
 * beside the rigs, and written from the root of the packs. Returns `{ ambient, events, marks, notes }`,
 * `events` keyed by the event's name in lower case and `marks` by the clip's name.
 */
function travelRigEffects(vfs, out, src, moods, T, clientDataSounds) {
  const notes = [];
  const cd = clientDataSounds ? clientDataSounds(parseIff(vfs.read(src.clientData))) : null;
  const events = {};
  for (const [raw, path] of Object.entries(cd?.events ?? {})) {
    const name = raw.toLowerCase();
    const ev = {};
    if (/\.snd$/i.test(path)) ev.sounds = [path];
    else if (/\.cef$/i.test(path)) {
      if (!vfs.has(path)) {
        notes.push(`${name}: ${path} is not in the archives`);
        continue;
      }
      const cef = T.readShuttleEffect(parseIff(vfs.read(path)));
      if (cef.sounds.length) ev.sounds = cef.sounds;
      const particles = [];
      for (const p of cef.particles) {
        if (!(p.seconds > 0)) {
          notes.push(`${name}: ${p.prt} says nothing of how long it plays`);
          continue;
        }
        const conv = convertParticle(vfs, p.prt, join(out, 'travel'));
        if (conv.failed || !conv.file) {
          notes.push(`${name}: ${p.prt} would not convert${conv.failed ? ` (${conv.failed})` : ''}`);
          continue;
        }
        particles.push({ file: `travel/${conv.file}`, seconds: p.seconds });
      }
      if (particles.length) ev.particles = particles;
      if (cef.shake) ev.shake = cef.shake;
    }
    if (Object.keys(ev).length) events[name] = ev;
  }
  // The marks: out of the very clips the rig's table plays for its landing and its lift-off.
  const marks = {};
  const sat = parseSat(readIff(vfs, src.sat));
  const skeletonFile = sat.skeletons[0]?.file;
  const latFile = (skeletonFile && sat.animationTables.get(skeletonFile.toLowerCase())) ?? [...sat.animationTables.values()][0];
  if (!skeletonFile || !latFile || !vfs.has(latFile)) {
    notes.push(`no animation table to read the marks from`);
    return { ambient: cd?.ambient ?? null, events, marks, notes };
  }
  const joints = parseSkeleton(readIff(vfs, skeletonFile), (f) => (vfs.has(f) ? readIff(vfs, f) : null)).joints.map((j) => j.name);
  const entries = parseLat(readIff(vfs, latFile)).entries;
  const known = new Set(Object.keys(events));
  const dropped = { end: 0, unnamed: 0, joint: 0, other: 0 };
  const clips = new Set();
  for (const row of Object.values(moods)) for (const role of T.RIG_FX_ROLES) if (row[role]) clips.add(row[role]);
  for (const clip of clips) {
    const e = entries.find((x) => x.name === clip);
    const root = !e ? null : e.kind === 'inline' ? e.form : e.kind === 'file' && vfs.has(e.file) ? readIff(vfs, e.file) : null;
    if (!root) {
      notes.push(`${clip}: its animation is not in the archives`);
      continue;
    }
    const got = T.rigMarks(parseClipMessages(root)?.events ?? [], clipTiming(root), { timeScale: e.timeScale || 1, events: known, joints });
    for (const k of Object.keys(dropped)) dropped[k] += got.dropped[k];
    if (got.marks.length) marks[clip] = got.marks;
  }
  if (dropped.end) notes.push(`${dropped.end} mark(s) on the frame after a clip's last left out`);
  if (dropped.unnamed) notes.push(`${dropped.unnamed} mark(s) whose event the client data does not name left out`);
  if (dropped.joint) notes.push(`${dropped.joint} mark(s) at a joint the skeleton lacks left out`);
  if (dropped.other) notes.push(`${dropped.other} mark(s) that are not a hardpoint event left out`);
  return { ambient: cd?.ambient ?? null, events, marks, notes };
}

/**
 * Convert a ribbon a particle carries into the pack (cached with the particle effects, per file per
 * pack): particles/swh_<name>.json, its texture shared with the pack's quad particles, and the effect
 * it names converted as any carried effect is. Returns its manifest entry or { failed }.
 */
function convertSwoosh(vfs, swhPath, outDir) {
  const pack = resolve(outDir);
  const key = `${pack}|${swhPath.toLowerCase()}`;
  let entry = particleEffects.get(key);
  if (entry) return entry;
  if (!particleTextures.has(pack)) particleTextures.set(pack, new Map());
  particleEffects.set(key, { pending: true });
  try {
    entry = exportSwoosh(vfs, swhPath, outDir, {
      textureFor: (shader) => textureFor(vfs, shader),
      passFor: (shader) => passFor(vfs, shader),
      textures: particleTextures.get(pack),
      attach: (p) => convertParticle(vfs, p.replace(/\\/g, '/'), outDir),
      write: (file, bytes) => {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, bytes);
      },
      log: (m) => console.error(m),
    });
    console.error(`  ${entry.id}: a ribbon${entry.attached ? ' and the effect it carries' : ''}${entry.missingTextures.length ? `, missing: ${entry.missingTextures.join(', ')}` : ''}`);
  } catch (err) {
    entry = { failed: err.message };
  }
  particleEffects.set(key, entry);
  return entry;
}

/**
 * Attached effects of a converted model, as the manifest stores them (transforms in the model's
 * unflipped space).
 *
 * `prefix` is for a pack that is not a world's own: the game loads an effect relative to the pack of
 * the world it is standing in, so one out of the props pack has to name its way out of that folder
 * (`../props/`). Everything a world converts leaves it empty and nothing about those changes.
 */
function attachedEffects(vfs, effects, outDir, prefix = '') {
  const out = [];
  for (const e of effects ?? []) {
    const p = convertParticle(vfs, e.particle, outDir);
    if (p.failed) {
      console.error(`  attached effect ${e.particle} skipped: ${p.failed}`);
      continue;
    }
    out.push({ file: prefix + p.file, id: p.id, ...(e.transform ? { transform: e.transform.map((v) => Math.round(v * 10000) / 10000) } : {}), ...(e.cell !== undefined ? { cell: e.cell } : {}) });
  }
  return out;
}

/**
 * Copy terrain/<planet>.trn into the pack as terrain.trn, plus every bitmap its bitmap filters
 * reference (TGA decoded to "HMAP" greyscale files under terrain/), the ground's textures, border
 * masks and cloud tile, and its colour ramps with the world's brightness reference
 * (`terrainShaders.mjs`, terrain shaders version 4). Returns the terrain file name or null. Needs
 * Node 22.18+ (runs the game's TypeScript).
 */
async function copyTerrain(vfs, planet, outDir) {
  const path = `terrain/${planet}.trn`;
  if (!vfs.has(path)) return null;
  const bytes = vfs.read(path);
  writeFileSync(join(outDir, 'terrain.trn'), bytes);
  // Reset first: under "terrain all" a planet whose parse throws would otherwise inherit the
  // previous planet's template for its ground textures, its flora and its water.
  lastTemplate = null;
  let planetTemplate = null;
  try {
    const { parseTerrainTemplate } = await import('../../src/swg/terrain/trn.ts');
    const template = parseTerrainTemplate(new Uint8Array(bytes));
    lastTemplate = template;
    planetTemplate = template;
    writeTerrainBitmaps(vfs, template, outDir);
  } catch (err) {
    console.warn(`terrain bitmaps not converted: ${err.message}`);
  }
  // Each its own try, so the textures failing never costs the planet its colour ramps or the other way.
  if (planetTemplate) {
    try {
      // An extra world draws a ground shader the archives have not got in the stand-in picture (terrainShaders.mjs).
      writeGroundTextures(vfs, planetTemplate, outDir, { late: lateStampOf(vfs, 'terrain'), standIn: EXTRA_WORLDS.includes(planet) });
    } catch (err) {
      console.warn(`ground textures not converted: ${err.message}`);
    }
    try {
      writeColorRamps(vfs, planetTemplate, outDir);
    } catch (err) {
      console.warn(`colour ramps not converted: ${err.message}`);
    }
  }
  // Its own try: a water shader that will not read must not be reported as the bitmaps failing,
  // and must not cost the planet its heightmaps. A planet whose terrain does not parse gets no
  // water.json at all, so `status` keeps asking for it; an empty file would hide the failure.
  if (planetTemplate) {
    try {
      const { waterShaderUses } = await import('../../src/swg/terrain/trn.ts');
      exportWater(vfs, planet, waterShaderUses(planetTemplate), planetTemplate, outDir, { late: lateStampOf(vfs, 'water') });
    } catch (err) {
      console.warn(`water look not converted: ${err.message}`);
    }
  }
  exportSky(vfs, planet, outDir, { textureFor: (p) => textureFor(vfs, p), particleFor: (p) => convertParticle(vfs, p, outDir), late: lateStampOf(vfs, 'sky'), lent: SKY_LENT[planet] ?? null });
  return 'terrain.trn';
}

/** The terrain template copyTerrain parsed last (for the flora conversion that follows it). */
let lastTemplate = null;

/**
 * Convert the appearances the terrain's flora families name (trees, rocks, plants) into
 * <out>/flora/ and record them as the pack's `flora` category, keyed by appearance file.
 */
function convertFlora(vfs, template, outDir, manifest) {
  const families = [...template.generator.floraGroup.families.values()];
  if (!families.length) return { models: 0, missing: 0, families: 0 };
  mkdirSync(join(outDir, 'flora'), { recursive: true });
  const defs = new Map();
  let missing = 0;
  let particles = 0;
  // The leaf cards the flora draws, by shader: what the client drew each as (blended or cut out) and the
  // emissive its light adds, from the very entries the GLBs are written from (`textureFor`'s `cards`), so
  // the manifest's table and the GLBs' own `extras.swgCard` are one answer. The game reads the table with the
  // pack, before anything stands, and finds by it the placed objects that wear one of these shaders too.
  const cards = {};
  let bled = 0;
  for (const family of families) {
    for (const child of family.children) {
      const appearance = child.appearance;
      const key = appearance.toLowerCase();
      if (defs.has(key)) continue;
      if (/\.prt$/i.test(appearance)) {
        // Particle systems (insects, dust): not meshes.
        particles++;
        continue;
      }
      if (!vfs.has(appearance)) {
        missing++;
        console.warn(`flora appearance missing: ${appearance} (family ${family.name})`);
        continue;
      }
      const id = familyOf(appearance);
      try {
        // With the client's own lower levels (step 7): the lowest is the plant's own sprite card on 58 of them.
        // And with its leaf cards' class and emissive, their cut-out pictures bled (`cards`).
        const conv = convertOne(vfs, appearance, join(outDir, 'flora', `${id}.glb`), { lods: true, cards: true });
        for (const [shader, t] of conv.textures) {
          if (!t?.card || cards[shader]) continue;
          cards[shader] = { blend: t.card.blend, emissive: t.card.emissive.map((v) => Math.round(v * 1e4) / 1e4) };
          if (isPlainCutOut(t)) bled++;
        }
        const b = conv.mesh.bounds ?? { min: [0, 0, 0], max: [0, 0, 0] };
        const bounds = conv.flipX ? { min: [-b.max[0], b.min[1], b.min[2]], max: [-b.min[0], b.max[1], b.max[2]] } : b;
        defs.set(key, { id, file: `flora/${id}.glb`, bounds, triangles: conv.tris, textured: conv.textured, shaders: conv.shaders.length, appearance, family: family.id, familyName: family.name, ...(conv.lods ? { lods: conv.lods } : {}) });
      } catch (err) {
        missing++;
        console.warn(`flora ${appearance}: ${err.message}`);
      }
    }
  }
  manifest.categories.flora = [...defs.values()];
  manifest.cards = cards;
  writeSharedCards(dirname(outDir), cards, lateStampOf(vfs, 'flora'));
  const kinds = Object.values(cards);
  console.log(`flora cards: ${kinds.length} card shaders, by the client's own pass ${kinds.filter((c) => c.blend).length} blended and ${kinds.filter((c) => !c.blend).length} cut out, ${kinds.filter((c) => c.emissive.some((v) => v > 0)).length} with an emissive; the pictures of the ${bled} the GLB draws as cut-outs bled`);
  // The shapes the client collided with, beside the manifest rather than in it (a mesh shape is a
  // few hundred numbers): what the `floracollision` command writes into a pack converted already.
  const collision = writeFloraCollision(vfs, outDir, manifest.categories.flora);
  return { models: defs.size, missing, particles, families: families.length, collision, cards: kinds.length };
}

/** The shape of `flora-cards.json` (`SHARED_CARDS_VERSION` in src/world/cardRule.ts, which reads it). */
const SHARED_CARDS_VERSION = 1;

/**
 * Every world's leaf card shaders in one table beside the packs (`<root>/flora-cards.json`, the root being the
 * folder that holds each world's pack): a world's placed trees can wear a shader only another world plants, and
 * the game reads this once a session so each is ruled whatever world was visited first. Merged into what is
 * there, so converting one world's flora keeps every other world's rows; the rows are each world's own `cards`,
 * the same entries for the same shader wherever it is converted. It carries the late stamp of the run that wrote
 * it last (`late`), which is the flora's stamp for `status`.
 */
function writeSharedCards(root, cards, late = null) {
  const file = join(root, 'flora-cards.json');
  let all = {};
  if (existsSync(file)) {
    try {
      const was = JSON.parse(readFileSync(file, 'utf8'));
      if (was?.version === SHARED_CARDS_VERSION && was.cards && typeof was.cards === 'object') all = was.cards;
    } catch {
      /* a file cut short is written again whole from what this run knows */
    }
  }
  Object.assign(all, cards);
  const sorted = Object.fromEntries(Object.keys(all).sort().map((k) => [k, all[k]]));
  writeFileSync(file, JSON.stringify({ version: SHARED_CARDS_VERSION, cards: sorted, ...(late ? { late } : {}) }));
  return Object.keys(sorted).length;
}

/**
 * Write a pack's flora-collision.json from the appearances its flora defs name, and say what went in.
 * It converts nothing: it reads each appearance's chain for the collision extent the client authored.
 */
function writeFloraCollision(vfs, outDir, defs) {
  const file = withLate(floraCollisionFile(vfs, defs.map((d) => d.appearance).filter(Boolean), { flipX: !flags.has('--no-flip') }), vfs, 'floracollision');
  writeFileSync(join(outDir, 'flora-collision.json'), JSON.stringify(file));
  const c = file.counts;
  console.log(`flora collision: ${c.appearances} appearances (${Object.entries(c.byKind).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join(', ')}), ${Object.entries(c.shapes).map(([k, n]) => `${n} ${k}`).join(', ') || 'no shapes'}${c.unreadable ? `, ${c.unreadable} unreadable (guessed in the game)` : ''}${c.unreadParts ? `, ${c.unreadParts} parts of a kind not read` : ''}`);
  return file;
}

/**
 * Convert a skeletal appearance (.sat, or an object template that names one) into a skinned
 * GLB with its skeleton and the animations its logical animation table lists.
 * `animations` filters logical names by substring ('all' keeps every one).
 */
/**
 * A character as parts (body, head and each worn item as its own GLB against one shared skeleton)
 * under <outRoot>/characters/<id>/, keeping the Jedi Academy clips an old rig there carried. `command` is the one
 * whose late stamp parts.json carries (`parts` for the player's pack, `species` for each the species run writes).
 */
function convertParts(vfs, outRoot, template, { wear = DEFAULT_WEAR, variables = new Map(), anim = undefined, maxAnims = undefined, command = 'parts' } = {}) {
  const id = basename(template).replace(/^shared_/, '').replace(/\.[^.]+$/, '');
  const outDir = join(outRoot, 'characters', id);
  const rigFile = join(outDir, 'rig.glb');
  const oldParts = existsSync(join(outDir, 'parts.json')) ? JSON.parse(readFileSync(join(outDir, 'parts.json'), 'utf8')) : null;
  let carried = null;
  if (existsSync(rigFile)) {
    try {
      const bundle = extractClips(readFileSync(rigFile), (name) => /^BOTH_/i.test(name));
      if (bundle.clips.length) carried = { bundle, jkaClips: oldParts?.jkaClips ?? {}, jkaGrip: oldParts?.jkaGrip, scale: oldParts?.scale };
    } catch (err) {
      console.log(`  (the old rig's Jedi Academy clips could not be read: ${err.message})`);
    }
  }
  const gender = /female/i.test(id) ? 'f' : 'm';
  const info = convertSat(vfs, template, null, {
    animations: anim ?? PLAYER_CLIPS,
    maxAnimations: maxAnims ? Number(maxAnims) : PLAYER_MAX_CLIPS,
    variables,
    wear,
    parts: { dir: outDir, rig: 'rig' },
    gender,
    // The parts rig is the one the game plays, so the moods have to reach it and not only the
    // single-model player pack; --no-moods leaves them out for a size baseline.
    moods: !flags.has('--no-moods'),
  });
  let kept = null;
  if (carried) {
    const buf = readFileSync(rigFile);
    const { json } = readGlb(buf);
    if (!(json.animations ?? []).some((a) => /^BOTH_/i.test(a.name))) {
      const { clips } = retargetClips(carried.bundle, skinJoints(json));
      writeFileSync(rigFile, replaceClips(buf, clips, (name) => clips.some((c) => c.name === name)));
      info.rig.clips = (info.rig.clips ?? 0) + clips.length;
      kept = { count: clips.length, jkaClips: Object.fromEntries(Object.entries(carried.jkaClips).filter(([n]) => clips.some((c) => c.name === n))) };
    }
  }
  const manifest = {
    id,
    species: id.replace(/_(male|female)$/, ''),
    gender: gender === 'f' ? 'female' : 'male',
    template,
    // The stamp a parts pack never had (`clips-apply` rewrites this file and keeps it).
    materialFormat: MATERIAL_FORMAT,
    // And the late world it was converted from (finalnames.mjs), which `clips-apply` keeps the same way.
    ...withLate({}, vfs, command),
    skeleton: info.skeleton,
    rig: info.rig,
    joints: info.joints,
    defaultWear: info.parts.filter((p) => p.occlusionLayer > 0).map((p) => p.name),
    clips: info.animations,
    clipSpeeds: info.clipSpeeds ?? {},
    // Whether this run was asked for the standing loop's mood branches at all; false is
    // --no-moods, which is a choice rather than a gap, and `status` reads it as one.
    moods: info.moodsAsked === true,
    ...(info.partialClips ? { partialClips: info.partialClips } : {}),
    ...(info.variants ? { variants: info.variants } : {}),
    parts: info.parts,
    customization: [...info.customization],
    variables: customizationList(vfs, info),
    values: Object.fromEntries(variables),
    ...(kept ? { jkaClips: kept.jkaClips, ...(carried.jkaGrip ? { jkaGrip: carried.jkaGrip } : {}), ...(carried.scale !== undefined ? { scale: carried.scale } : {}) } : {}),
  };
  writeFileSync(join(outDir, 'parts.json'), JSON.stringify(manifest, null, 2));
  const total = info.parts.reduce((a, p) => a + p.bytes, 0);
  console.log(`-> ${outDir}`);
  console.log(`   rig ${info.rig.file}: ${info.rig.joints} joints, ${info.rig.clips} clips${kept ? ` (${kept.count} Jedi Academy clips carried over from the old rig)` : ''}`);
  if (info.moodClips) console.log(`   moods: ${info.moodClips.length} branches (${info.moodClips.join(', ') || 'none'})`);
  for (const m of info.moodNotes ?? []) console.log(`   mood ${m}`);
  for (const p of info.parts) {
    console.log(`   ${p.name.padEnd(22)} ${String(p.triangles).padStart(5)} tris  ${(p.bytes / 1024).toFixed(0).padStart(5)} KB  layer ${p.occlusionLayer}${p.occludes?.length ? `  hides ${p.occludes.join(' ')}` : ''}${p.morphs?.length ? `  ${p.morphs.length} morphs` : ''}`);
  }
  console.log(`   ${info.parts.length} parts, ${(total / 1e6).toFixed(1)} MB of meshes (the rig and its clips are shared)`);
  if (info.recipes) console.log(`   live customization: ${info.recipes} texture recipes over ${info.images} images in customize/ (the game renders skin, hair and eyes itself)`);
  const palettes = manifest.variables.filter((v) => v.kind === 'palette');
  if (manifest.variables.length) console.log(`   customization: ${palettes.length} colour palettes (${palettes.map((v) => `${v.name} ${v.colors.length}`).join(', ')}), ${manifest.variables.length - palettes.length} choices; set with --var=name=value`);
  if (info.skipped.length) console.log(`   skipped: ${info.skipped.slice(0, 5).join('; ')}`);
  return { id, outDir, manifest };
}

/** Put a saved clip bundle onto a parts rig that lacks its clips, with the loop flags into parts.json; returns how many clips went on. */
function applyBundleToRig(rigFile, bundleFile) {
  const buf = readFileSync(rigFile);
  const { json } = readGlb(buf);
  if ((json.animations ?? []).some((a) => /^BOTH_/i.test(a.name))) return 0;
  const bundle = unpackClips(readFileSync(bundleFile));
  const { clips } = retargetClips(bundle, skinJoints(json));
  if (!clips.length) return 0;
  writeFileSync(rigFile, replaceClips(buf, clips, (name) => clips.some((c) => c.name === name)));
  const partsManifest = join(dirname(rigFile), 'parts.json');
  if (existsSync(partsManifest)) {
    const m = JSON.parse(readFileSync(partsManifest, 'utf8'));
    const present = new Set(clips.map((c) => c.name));
    m.rig = { ...(m.rig ?? {}), clips: (m.rig?.clips ?? 0) + clips.length };
    m.jkaClips = Object.fromEntries(Object.entries(bundle.meta?.jkaClips ?? {}).filter(([n]) => present.has(n)));
    m.clipSpeeds = { ...(m.clipSpeeds ?? {}), ...(bundle.meta?.clipSpeeds ?? {}) };
    if (bundle.meta?.scale !== undefined) m.scale = bundle.meta.scale;
    if (bundle.meta?.grip) m.jkaGrip = bundle.meta.grip;
    writeFileSync(partsManifest, JSON.stringify(m, null, 2));
  }
  return clips.length;
}

/** characters/index.json: every parts pack under <outRoot>/characters, with what each offers the character creator. */
function writeSpeciesIndex(outRoot) {
  const dir = join(outRoot, 'characters');
  const species = [];
  const lateOfPack = new Map();
  if (existsSync(dir)) {
    for (const id of readdirSync(dir).sort()) {
      const file = join(dir, id, 'parts.json');
      if (!existsSync(file)) continue;
      let m;
      try {
        m = JSON.parse(readFileSync(file, 'utf8'));
      } catch {
        continue;
      }
      lateOfPack.set(id, m.late ?? null);
      const gender = m.gender ?? (/female/i.test(id) ? 'female' : 'male');
      const wardrobeDir = wardrobeFolder(id, gender, (w) => existsSync(join(outRoot, 'wardrobe', w, 'wardrobe.json')));
      species.push({
        id,
        species: m.species ?? id.replace(/_(male|female)$/, ''),
        gender,
        template: m.template,
        materialFormat: m.materialFormat ?? 1,
        skeleton: m.skeleton,
        parts: m.parts?.length ?? 0,
        morphs: [...new Set((m.parts ?? []).flatMap((p) => p.morphs ?? []))],
        variables: m.variables ?? [],
        jkaClips: Object.keys(m.jkaClips ?? {}).length,
        wardrobe: wardrobeDir,
      });
    }
  }
  // The index's own stamp is its oldest pack's: it is written by `parts` as well as `species`, and a
  // run over one species must not make the rest read as new.
  const index = { materialFormat: species.length ? Math.min(...species.map((s) => s.materialFormat)) : MATERIAL_FORMAT, species };
  // Its late stamp the same way: one every pack shares, else none, so a run over one species never makes the rest
  // read as converted from SOE's final files.
  const lates = species.map((s) => lateOfPack.get(s.id) ?? null);
  if (lates.length && lates.every((l) => l && lateWorld(l) === lateWorld(lates[0]) && l.key === lates[0].key && l.v === lates[0].v)) index.late = lates[0];
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.json'), JSON.stringify(index, null, 2));
  return index;
}

/**
 * A worn mesh read out of the archives, `{ file, mgn }`: a .mgn, or a .lmg's finest level with geometry (a level the game's
 * own archives hold stripped is passed over); null when the archives have it not.
 */
function wornMesh(vfs, path) {
  if (!vfs.has(path)) return null;
  const load = (file) => parseMgn(readIff(vfs, file));
  if (!/\.lmg$/i.test(path)) return { file: path, mgn: load(path) };
  const { file, mgn } = finestLevelWithGeometry(parseLmg(readIff(vfs, path)), { has: (l) => vfs.has(l), load });
  return file && vfs.has(file) ? { file, mgn: mgn ?? load(file) } : null;
}

/**
 * One worn mesh (`wornMesh`) as a wardrobe part GLB in outDir, with
 * the live colour recipe for a shader whose look a colour changes; null when the mesh is missing
 * or draws nothing.
 */
function convertWearableMesh(vfs, meshPath, { skeleton, skin, outDir, ctx, info, recipes, recipeKeys, registry, onMesh }) {
  const worn = wornMesh(vfs, meshPath);
  if (!worn) return null;
  const { file: name, mgn } = worn;
  const { groups } = skinnedPrimitives(mgn, skeleton);
  const meshName = basename(name).replace(/\.[^.]+$/, '');
  const textures = new Map();
  const kept = [];
  for (const g of groups) {
    if (!g.primitives[0].indices.length) continue;
    const t = skinnedTexture(vfs, g.shader, null, ctx, info, meshName);
    if (t) textures.set(g.shader, t);
    if (t && surfaceUse) surfaceUse.add(t);
    kept.push(g);
    const rkey = `${g.shader}|${meshName}`;
    if (!recipeKeys.has(rkey)) {
      try {
        const shader = loadShader(vfs, g.shader, ctx);
        // The same rule as the GLB's own bake (`skinnedTexture`), so the recipe and the picture agree.
        if (shader?.effect && shaderNeedsBake(shader, 'MAIN', { allPasses: !!ctx.everyPass })) {
          recipeKeys.add(rkey);
          if (ctx.lateBakes && !shaderNeedsBake(shader)) ctx.lateBakes.add(rkey);
          // A bake whose GLB carries its glow split out (skinnedTexture's `recipeGlow`) says how, in a ship paint
          // recipe's shape, so a recolour is split the same way (src/vehicles/paintJob.ts); the mask's texture is
          // among the shader's textures already, since every one of them is exported.
          const glow = t?.recipeGlow ?? null;
          recipes.push({ mesh: meshName, material: g.shader, kind: 'bake', baseTag: 'MAIN', shader: exportShader(shader, registry, (f) => loadImage(vfs, f, ctx.images)), slots: [], ...(glow ? { glow } : {}) });
        }
      } catch (err) {
        info.skipped.push(`${g.shader}: no live recipe (${err.message})`);
      }
    }
  }
  if (!kept.length) return null;
  const file = `${meshName}.glb`;
  // The wardrobe's icon draws every mesh of the item: the groups kept and their textures.
  onMesh?.(meshName, kept, textures);
  writeFileSync(join(outDir, file), buildGlb([{ name: meshName, groups: kept, extras: { occlusionLayer: mgn.occlusionLayer, occludes: mgn.occludes, zoneNames: mgn.occlusionZones, zoneCombinations: mgn.zoneCombinations, fullyOccludedBy: mgn.fullyOccludedBy } }], { flipX: true, textures, skin, keepZones: true }));
  return {
    name: meshName,
    file,
    bytes: statSync(join(outDir, file)).size,
    triangles: kept.reduce((a, g) => a + g.primitives[0].indices.length / 3, 0),
    occlusionLayer: mgn.occlusionLayer,
    occludes: mgn.occludes,
    zoneNames: mgn.occlusionZones,
    zoneCombinations: mgn.zoneCombinations,
    fullyOccludedBy: mgn.fullyOccludedBy,
    morphs: mgn.blendTargets.map((b) => b.name),
  };
}

/** Remember a customization variable by name, with where it was met, for the structured manifest. */
function noteVariables(info, list, source, mesh = null) {
  if (!info.variables) return;
  for (const v of list) {
    // A private variable is the object's own (a shirt's colour 1 is not the body's colour 1), so
    // it is kept per mesh; a shared one (the owner's skin colour) is one for the whole character.
    const key = `${v.private ? 'private:' : ''}${v.name}`;
    const entry = info.variables.get(key) ?? info.variables.set(key, { name: v.name, private: !!v.private, kind: v.kind, sources: [], meshes: [] }).get(key);
    if (v.kind === 'palette') entry.palette = v.palette;
    else entry.max = Math.max(entry.max ?? 0, v.max ?? 0);
    if (entry.default === undefined) entry.default = v.default ?? 0;
    if (!entry.sources.includes(source)) entry.sources.push(source);
    if (mesh && !entry.meshes.includes(mesh)) entry.meshes.push(mesh);
  }
}

/** The structured customization list a manifest carries: each variable with its palette's colours or its range. */
function customizationList(vfs, info) {
  const out = [];
  for (const v of info.variables?.values() ?? []) {
    const entry = { name: v.name, private: v.private, kind: v.kind === 'palette' ? 'palette' : 'index', default: v.default, sources: v.sources.map((f) => basename(f)), meshes: v.meshes ?? [] };
    if (v.kind === 'palette') {
      entry.palette = v.palette;
      try {
        entry.colors = vfs.has(v.palette) ? parsePalette(vfs.read(v.palette)).map(([r, g, b]) => [r, g, b]) : [];
      } catch {
        entry.colors = [];
      }
    } else entry.count = v.max ?? 0;
    out.push(entry);
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** --var=a=1,b=2 → Map of customization variable values (matched by full or short name). */
function customizationValues(spec) {
  const values = new Map();
  for (const part of (spec ?? '').split(',')) {
    const m = part.match(/^\s*([^=]+?)\s*=\s*(-?\d+)\s*$/);
    if (m) values.set(m[1], Number(m[2]));
  }
  return values;
}

/**
 * The texture for one skinned mesh's shader: a texture-renderer blueprint's output when the mesh
 * names one for it (skin, hair, eyes), the shader baked with its default palette colours when its
 * look depends on them, otherwise the shader's main texture as for any other mesh.
 */
function skinnedTexture(vfs, shaderPath, slots, ctx, info, mesh = null) {
  let shader = null;
  try {
    shader = loadShader(vfs, shaderPath, ctx);
  } catch (err) {
    info.skipped.push(`${shaderPath}: ${err.message}`);
  }
  if (shader && shader.variables?.length) {
    for (const line of describeVariables(shader.variables)) info.customization.add(`${shaderPath}: ${line}`);
    noteVariables(info, shader.variables, shaderPath, mesh);
  }
  info.shaderNotes.add(`${shaderPath}: ${describeShader(shader)}`);
  // `ctx.paint` (the gallery's skinned vehicles: the walkers, the basilisk): a paint shader's texture is a
  // ship's, baked at its defaults through every pass with its pattern's own alpha (`textureFor`'s `paint`), so
  // a walker is painted exactly as a static speeder is and its recipe renders back to the same picture.
  if (ctx.paint && !slots?.length && shader && isPaintShader(shader)) return textureFor(vfs, shaderPath, { paint: true });
  const rendered = slots?.find((s) => s.tag === 'MAIN') ?? slots?.[0];
  // `ctx.everyPass` (the wardrobe's) also bakes a shader whose palette is laid on after its first pass.
  const allPasses = !!ctx.everyPass;
  if (!rendered && !(shader && shaderNeedsBake(shader, 'MAIN', { allPasses }))) return textureFor(vfs, shaderPath);
  let image = rendered ? rendered.image : null;
  if (shader && shader.effect) {
    const s = { ...shader, textures: new Map(shader.textures) };
    for (const slot of slots ?? []) s.textures.set(slot.tag, slot.image);
    if (!rendered || shaderNeedsBake(s, rendered.tag, { allPasses })) image = bakeShader(s, rendered ? rendered.tag : 'MAIN') ?? image;
  }
  if (!image) return textureFor(vfs, shaderPath);
  const pass = shader?.effect?.passes[0];
  const alphaMode = pass?.alphaTest ? 'MASK' : pass?.alphaBlend ? 'BLEND' : 'OPAQUE';
  let hasAlpha = image.hasAlpha ?? false;
  if (image.hasAlpha === undefined) for (let i = 3; i < image.rgba.length; i += 4) if (image.rgba[i] !== 255) { hasAlpha = true; break; }
  // Everything about the surface that is not the picture -- whether it is glass, whether it blends
  // rather than being cut out, its gloss map, its normal map and the highlight it draws -- is
  // `surfaceTexture`'s to read, and a shader that is **baked** was getting none of it: this path built
  // its own entry from the baked image and stopped there. That is why the goggles' lens came out as a
  // cut-out at a half threshold with most of itself discarded, and why no customizable wearable had a
  // specular map at all. The image here is the bake's; the rest is taken from the shader as it stands.
  const plain = textureFor(vfs, shaderPath);
  // The normal map the program reads: **which slot** is the plain path's to say (none where the program
  // reads none, the second coordinate set where the shader puts it there), but **which file** is the one
  // this run's values chose, since a customizable face picks its bump with its colour (22 retail shaders
  // choose their CNRM or NRML by a variable, `hum_m_face` and the other species' faces among them) and the
  // plain path describes the shader at its defaults. A shader the plain path could not describe at all
  // takes the first one it names, in that slot's own layout.
  let normal = null;
  if (plain?.normal) {
    const chosen = shader?.textureFiles?.get(plain.normal.slot) ?? null;
    const own = chosen ? normalFor(vfs, chosen, plain.normal.slot) : null;
    normal = own ? { ...own, ...(plain.normal.set === 1 ? { set: 1 } : {}) } : plain.normal;
  } else if (!plain) {
    const slot = ['CNRM', 'NRML', 'DOT3'].find((tag) => shader?.textureFiles?.get(tag)) ?? null;
    normal = slot ? normalFor(vfs, shader.textureFiles.get(slot), slot) : null;
  }
  // A shader baked only for a palette laid on after its first pass (the every-pass rule) was drawn by the
  // plain path until now, its glow split out of its picture, and keeps that glow (two Ithorian helmets light
  // their visors through a mask). Split out of the **bake**, by the same mask, so the base is the lit half:
  // the plain path's glow laid over the whole bake lit the visor twice over by day, the fault the emismap
  // lesson records. The recipe carries how it glows, so a recolour is split the same way. Every other bake
  // stays as it was.
  const late = allPasses && !rendered && plain?.emissive && !shaderNeedsBake(shader) ? bakeGlowSplit(vfs, shaderPath, shader, image, ctx) : null;
  const result = {
    path: `${shaderPath}#${rendered ? basename(rendered.file) : 'baked'}`,
    png: encodePng(image.width, image.height, image.rgba),
    hasAlpha,
    alphaMode,
    ...(normal ? { normal } : {}),
    ...(plain?.glass ? { glass: true } : {}),
    ...(plain?.translucent ? { translucent: true, ...(plain.alphaTest !== undefined ? { alphaTest: plain.alphaTest } : {}) } : {}),
    ...(plain?.noShadow ? { noShadow: true } : {}),
    ...(plain?.mr ? { mr: plain.mr, ...(plain.glossFrom ? { glossFrom: plain.glossFrom } : {}) } : {}),
    // The factors as the plain path worked them out from the program's own mask (a flat shine where the
    // mask is one all over), and what highlight the client drew and whether there is a cube.
    ...(plain?.metallic !== undefined ? { metallic: plain.metallic } : {}),
    ...(plain?.roughness !== undefined ? { roughness: plain.roughness } : {}),
    ...(plain?.envFrom ? { envFrom: plain.envFrom } : {}),
    ...(plain?.spec ? { spec: plain.spec } : {}),
    ...(plain?.cube !== undefined ? { cube: plain.cube } : {}),
    ...(plain?.sets ? { sets: plain.sets } : {}),
  };
  if (late) {
    const mask = `${late.glow.maskTag}.${late.glow.channel}`;
    result.lit = { path: `${result.path}#lit:${mask}`, png: encodePng(late.lit.width, late.lit.height, late.lit.rgba) };
    result.emissive = { path: `${result.path}#emis:${mask}`, png: encodePng(late.emis.width, late.emis.height, late.emis.rgba) };
    // For the recipe (convertWearableMesh), not the GLB: kept off the entry's own fields.
    Object.defineProperty(result, 'recipeGlow', { value: late.glow, enumerable: false });
  }
  // The icon's copy of the baked texture, reduced (the item pictures never decode a PNG just encoded); the
  // whole bake, glow and all, as the plain path's thumbnail is its unsplit picture.
  if (wantThumbs) Object.defineProperty(result, 'thumb', { value: thumbTexture(image.width, image.height, image.rgba), enumerable: false });
  return result;
}

/**
 * The glow of a shader the wardrobe bakes only for a palette laid on after its first pass, split out of the
 * bake: the mask is the texture the shader's glow names (describeSurface, read as a paint shader's is,
 * `paintGlow`), sampled nearest at the bake's size, and the split is surface.mjs's own `splitGlow`, in linear
 * light, so the lit half and the glow add up to the bake. The run's own recipe for the shader is split at run
 * time by src/vehicles/paintJob.ts, which reads the mask from the recipe's texture of that tag and splits by
 * the same arithmetic byte for byte; so the split is made at the bake's own size, not capped at `GLOW_MAX` as a
 * plain texture's is, or the two would differ texel for texel. Null when the shader does not glow by a mask or
 * the mask glows nowhere (under 8/255, as the plain path decides).
 *  -> { lit, emis, glow: { maskTag, channel, keepAlpha } } | null
 */
function bakeGlowSplit(vfs, shaderPath, shader, image, ctx) {
  const glow = paintGlow(describeSurface(vfs, shaderPath, surfaceCache));
  if (!glow) return null;
  const file = shader.textureFiles?.get(glow.maskTag) ?? null;
  const mask = shader.textures?.get(glow.maskTag) ?? (file ? loadImage(vfs, file, ctx.images) : null);
  const m = mask ? maskOf(image, mask, glow.channel) : null;
  if (!m) return null;
  const { lit, emis } = splitGlow(image, m, glow.keepAlpha);
  return { lit, emis, glow };
}

/**
 * Convert a skeletal appearance.
 *
 * By default everything -- body, head and whatever is worn -- is merged into one GLB, with the
 * skin under the clothing culled away for good. `parts` instead writes each mesh as its own GLB
 * against the same skeleton, keeps every triangle, and carries the occlusion zones through, so
 * the game can dress and undress a character at run time rather than the converter deciding once.
 * `animations: false` reads no animation table at all, for a model whose clips live in a shared pack.
 * `paint` (the gallery's skinned vehicles) bakes a paint shader as a ship's is (skinnedTexture), and
 * `info.shaders` names every shader the model kept, for the paint's recipes.
 */
function convertSat(vfs, path, outFile, { animations = 'all', maxAnimations = 80, variables = new Map(), wear = [], extraClips = null, parts = null, gender = null, hardpoints = false, extraHardpoints = [], moreHardpoints = null, moods = false, rigOnly = false, paint = false, bake = false } = {}) {
  let satPath = path.replace(/\\/g, '/');
  if (/\.iff$/i.test(satPath)) {
    const cache = new Map();
    const a = resolveTemplateString(vfs, satPath, ['appearanceFilename'], cache);
    if (!a) throw new Error(`${satPath}: no appearanceFilename in its template chain`);
    satPath = a.replace(/\\/g, '/').replace(/^\//, '');
  }
  const sat = parseSat(readIff(vfs, satPath));
  if (!sat.skeletons.length) throw new Error(`${satPath}: no skeleton`);
  const skeletonFile = sat.skeletons[0].file;
  const loadSkeleton = (file) => parseSkeleton(readIff(vfs, file), (f) => (vfs.has(f) ? readIff(vfs, f) : null));
  // `moodsAsked` goes into the manifest so that `status` can tell a pack converted with
  // --no-moods, which is a choice the owner made, from one converted before the moods existed,
  // which is work still to do. Without it the two look the same and status asks for ever.
  const info = { sat: satPath, skeleton: skeletonFile, joints: 0, meshes: [], animations: [], missing: [], unknownTransforms: 0, skipped: [], textureRenderers: [], customization: new Set(), variables: new Map(), attached: [], shaderNotes: new Set(), shaders: new Set(), moodsAsked: moods === true };
  // Extra skeletons (the face rig) hang from a joint of the first.
  const extras = [];
  for (const k of sat.skeletons.slice(1)) {
    if (!vfs.has(k.file)) {
      info.missing.push(k.file);
      continue;
    }
    try {
      extras.push({ skeleton: loadSkeleton(k.file), attachTo: k.attachTo, file: k.file });
    } catch (err) {
      info.skipped.push(`${k.file}: ${err.message}`);
    }
  }
  const skeleton = mergeSkeletons(loadSkeleton(skeletonFile), extras);
  info.joints = skeleton.joints.length;
  {
    const ext = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (const j of skeleton.joints) for (let k = 0; k < 3; k++) {
      ext.min[k] = Math.min(ext.min[k], j.bindT[k]);
      ext.max[k] = Math.max(ext.max[k], j.bindT[k]);
    }
    info.jointExtent = ext;
    info.rootJoint = skeleton.joints.find((j) => j.parent < 0)?.name ?? '?';
  }
  info.attached = skeleton.attached.map((a, i) => `${extras[i].file} (${a.joints} joints) at ${a.attachTo}`);
  const meshes = [];
  const recipes = parts ? [] : null;
  const registry = parts ? new ImageRegistry((id, bytes) => {
    mkdirSync(join(parts.dir, 'customize'), { recursive: true });
    writeFileSync(join(parts.dir, 'customize', id), bytes);
  }) : null;
  const textures = new Map();
  const ctx = renderContext(variables);
  if (paint) ctx.paint = true;
  // Mesh generators of the body and of everything worn over it, composed the way the game does:
  // outer layers hide the zones of inner ones (a shirt hides the torso skin beneath it).
  const loaded = [];
  const sources = [{ sat, label: satPath, body: true }];
  for (const item of wear) {
    try {
      let file = item.replace(/\\/g, '/').replace(/^\//, '');
      if (/\.iff$/i.test(file)) {
        const a = resolveTemplateString(vfs, file, ['appearanceFilename'], new Map());
        if (!a) throw new Error('no appearanceFilename in its template chain');
        file = a.replace(/\\/g, '/').replace(/^\//, '');
      }
      // A wearable's template names one gender's appearance and the client swaps the suffix for
      // the other, so a male character given shirt_s03_f.sat should wear shirt_s03_m.sat.
      if (gender) {
        const swapped = file.replace(/_[fm](\.sat)$/i, `_${gender}$1`);
        if (swapped !== file && vfs.has(swapped)) file = swapped;
      }
      if (!vfs.has(file)) throw new Error('not in archives');
      const worn = parseSat(readIff(vfs, file));
      const skeletons = worn.skeletons.map((k) => k.file.toLowerCase());
      if (!skeletons.includes(skeletonFile.toLowerCase())) throw new Error(`built for skeleton ${worn.skeletons.map((k) => k.file).join(', ') || 'none'}, not ${skeletonFile}`);
      sources.push({ sat: worn, label: file, body: false });
    } catch (err) {
      info.skipped.push(`wearable ${item}: ${err.message}`);
    }
  }
  for (const source of sources) {
    for (const name of source.sat.meshes) {
      // A named mesh the archives lack is read from the level list beside it, where there is one (Sebulba's pod).
      let file = satMeshFile(name, (f) => vfs.has(f));
      let parsed = null;
      if (/\.lmg$/i.test(file)) {
        if (!vfs.has(file)) {
          info.missing.push(file);
          continue;
        }
        // The finest level with geometry: a level the game's own archives hold stripped is passed over.
        ({ file, mgn: parsed } = finestLevelWithGeometry(parseLmg(readIff(vfs, file)), { has: (l) => vfs.has(l), load: (l) => parseMgn(readIff(vfs, l)) }));
      }
      if (!file || !vfs.has(file)) {
        info.missing.push(file ?? name);
        continue;
      }
      try {
        loaded.push({ mgn: parsed ?? parseMgn(readIff(vfs, file)), file, body: source.body });
      } catch (err) {
        info.skipped.push(`${file}: ${err.message}`);
      }
    }
  }
  // In parts mode nothing is hidden at conversion time: the zones travel with the mesh instead.
  const composed = parts ? loaded.map((l) => ({ ...l, hiddenTriangles: 0 })) : composeMeshes(loaded);
  for (const { mgn, file, body, hiddenTriangles } of composed) {
    const { groups, unknownTransforms, unknownNames } = skinnedPrimitives(mgn, skeleton);
    info.unknownTransforms += unknownTransforms;
    for (const n of unknownNames) (info.unknownJoints ??= new Set()).add(n);
    // Each mesh's own extent, for telling a tiny model from a wrong one.
    const ext = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (let i = 0; i < mgn.positions.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        ext.min[k] = Math.min(ext.min[k], mgn.positions[i + k]);
        ext.max[k] = Math.max(ext.max[k], mgn.positions[i + k]);
      }
    }
    (info.meshExtents ??= []).push({ file, vertices: mgn.positions.length / 3, min: ext.min, max: ext.max });
    if (body) {
      for (let i = 0; i < mgn.positions.length; i += 3) {
        const b = (info.bounds ??= { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
        const p = [-mgn.positions[i], mgn.positions[i + 1], mgn.positions[i + 2]];
        for (let k = 0; k < 3; k++) {
          b.min[k] = Math.min(b.min[k], p[k]);
          b.max[k] = Math.max(b.max[k], p[k]);
        }
      }
    }
    // Run the mesh's texture renderers (skin, hair, eyes) and hand their output to the shaders they fill.
    const meshName = basename(file).replace(/\.[^.]+$/, '');
    const slotsByShader = new Map();
    for (const trt of mgn.textureRenderers) {
      if (!vfs.has(trt.file)) {
        info.missing.push(trt.file);
        continue;
      }
      try {
        const bp = parseBlueprint(readIff(vfs, trt.file));
        const image = renderBlueprint(vfs, bp, ctx);
        info.textureRenderers.push(`${trt.file}: ${bp.width}x${bp.height} for ${trt.slots.map((sl) => `${mgn.shaders[sl.shaderIndex]?.shader ?? sl.shaderIndex}:${sl.tag}`).join(', ')}${image.missing.length ? `; missing textures ${image.missing.join(', ')}` : ''}${image.unsupported.length ? `; effects without fixed-function passes ${image.unsupported.join(', ')}` : ''}`);
        for (const line of describeVariables(bp.variables)) info.customization.add(`${trt.file}: ${line}`);
        noteVariables(info, bp.variables, trt.file, meshName);
        for (const sl of trt.slots) (slotsByShader.get(sl.shaderIndex) ?? slotsByShader.set(sl.shaderIndex, []).get(sl.shaderIndex)).push({ tag: sl.tag, image, file: trt.file, bp });
      } catch (err) {
        info.skipped.push(`${trt.file}: ${err.message}`);
      }
    }
    const kept = [];
    groups.forEach((g, i) => {
      if (!g.primitives[0].indices.length) return; // everything this shader drew is under clothing
      const slots = slotsByShader.get(i);
      const shaderPath = g.shader;
      info.shaders.add(shaderPath);
      const t = skinnedTexture(vfs, g.shader, slots, ctx, info, meshName);
      if (slots) g.shader = `${g.shader}@${meshName}`; // its own material: the rendered texture is this mesh's
      if (t) textures.set(g.shader, t);
      if (t && surfaceUse) surfaceUse.add(t);
      kept.push(g);
      // For a parts pack: how this material's texture is made, so the game can make it again with
      // other colours and choices (a rendered blueprint, a shader baked over one, or a shader
      // baked from its own textures and palette factors). A plain texture needs nothing.
      if (parts && recipes) {
        try {
          const shader = loadShader(vfs, shaderPath, ctx);
          const rendered = slots?.find((sl) => sl.tag === 'MAIN') ?? slots?.[0];
          let bake = false;
          if (shader?.effect) {
            const s = { ...shader, textures: new Map(shader.textures) };
            for (const slot of slots ?? []) s.textures.set(slot.tag, slot.image);
            bake = !rendered || shaderNeedsBake(s, rendered.tag);
          }
          if (rendered || bake) {
            const load = (file) => loadImage(vfs, file, ctx.images);
            recipes.push({
              mesh: meshName,
              material: g.shader,
              kind: bake ? 'bake' : 'render',
              baseTag: rendered ? rendered.tag : 'MAIN',
              shader: exportShader(shader, registry, load),
              slots: (slots ?? []).map((sl) => ({ tag: sl.tag, file: sl.file, blueprint: exportBlueprint(vfs, sl.bp, ctx, registry, loadImage) })),
            });
          }
        } catch (err) {
          info.skipped.push(`${shaderPath}: no live recipe (${err.message})`);
        }
      }
    });
    if (kept.length) {
      const entry = { name: meshName, groups: kept, blendTargets: mgn.blendTargets };
      if (parts) {
        // What this mesh hides on the layers beneath it, and the zone names its triangles index.
        entry.extras = {
          occlusionLayer: mgn.occlusionLayer,
          occludes: mgn.occludes,
          zoneNames: mgn.occlusionZones,
          zoneCombinations: mgn.zoneCombinations,
          fullyOccludedBy: mgn.fullyOccludedBy,
          body: !!body,
        };
      }
      meshes.push(entry);
    }
    info.meshes.push({ file, shaders: kept.length, triangles: kept.reduce((a, g) => a + g.primitives[0].indices.length / 3, 0), hidden: hiddenTriangles, layer: mgn.occlusionLayer, occludes: mgn.occludes });
  }
  const clips = [];
  // `animations: false` leaves the table unread altogether: a mobile's model carries no clips of
  // its own, because its pack is baked once for every appearance that shares its table.
  const tableFile = sat.animationTables.get(skeletonFile.toLowerCase()) ?? [...sat.animationTables.values()][0];
  if (animations === false && tableFile) info.animationTable = tableFile;
  const latFile = animations === false ? null : tableFile;
  if (latFile && vfs.has(latFile)) {
    const latRoot = readIff(vfs, latFile);
    const lat = parseLat(latRoot);
    info.animationTable = latFile;
    const wanted = animations === 'all' || animations === 'list' ? null : animations.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const parsed = new Map();
    const loadAnimation = (e) => {
      const key = e.kind === 'file' ? e.file : e.form;
      if (parsed.has(key)) return parsed.get(key);
      let a = null;
      if (e.kind === 'inline') a = parseAnimation(e.form);
      else if (e.kind === 'file' && vfs.has(e.file)) a = parseAnimation(readIff(vfs, e.file));
      parsed.set(key, a);
      return a;
    };
    const named = nameLocomotion(lat.entries, loadAnimation);
    // The mood branches of the named locomotion clips. They are asked for outright rather than
    // matched by name, because the table's own name for one carries the gender branch and the
    // speed index (the shipped flattener's naming) and the game asks for the friendly name.
    if (moods) {
      // A table the mood readers cannot walk (one with no INFO chunk where they expect one) must
      // cost this species its moods and not its whole conversion: the rule of this pass is that a
      // missing mood reads as "not yet" and never as an error.
      try {
        const found = moodEntries(latRoot, named);
        named.push(...found.entries);
        info.moodNotes = found.notes;
        info.moodClips = found.entries.map((e) => e.clip);
      } catch (err) {
        info.moodNotes = [`branches could not be read from ${latFile}: ${err.message}`];
        info.moodClips = [];
      }
    }
    info.available = named.map((e) => `${e.clip}${e.clip !== e.name ? ` (${e.name}${e.speed ? ` ${e.speed.toFixed(1)} m/s` : ''})` : ''}${e.kind === 'file' || e.kind === 'inline' ? '' : ` [${e.kind}]`}${e.variable ? ` (${e.variable}${e.isDefault ? ', default' : ''})` : ''}${e.timeScale && e.timeScale !== 1 ? ` x${e.timeScale.toFixed(2)}` : ''}`);
    if (animations === 'list') return info;
    const used = new Set();
    const cut = [];
    for (const e of named) {
      // A mood branch was asked for outright by the mood pass: the name filters are written
      // against the table's own names and would never match the friendly name it carries.
      if (!e.mood && wanted && !wanted.some((w) => (w.startsWith('=') ? e.clip.toLowerCase() === w.slice(1) || e.name.toLowerCase() === w.slice(1) : e.clip.toLowerCase().includes(w) || e.name.toLowerCase().includes(w)))) continue;
      if (used.has(e.clip)) continue;
      if (clips.length >= maxAnimations) {
        // Past the cap: say which wanted clips were left out rather than dropping them quietly.
        if (!used.has(e.clip)) cut.push(e.clip);
        used.add(e.clip);
        continue;
      }
      try {
        if (e.kind !== 'inline' && e.kind !== 'file') {
          info.skipped.push(`${e.name}: ${e.kind} animation templates are not converted`);
          continue;
        }
        if (e.kind === 'file' && !vfs.has(e.file)) {
          info.missing.push(e.file);
          continue;
        }
        const animation = { ...loadAnimation(e) };
        if (e.timeScale && e.timeScale !== 1 && e.timeScale > 0) animation.fps *= e.timeScale;
        used.add(e.clip);
        clips.push({ name: e.clip, animation });
        info.animations.push(e.clip);
        (info.clipSpeeds ??= {})[e.clip] = Number(((animation.locomotionSpeed ?? 0) * (e.timeScale || 1)).toFixed(3));
        // A selector branch and every value that picks it (a flourish shared by two dances, the
        // saddle pose two mounts share), so the game can ask for a clip by the value it knows.
        if (e.variable && e.values?.length) (info.variants ??= {})[e.clip] = { variable: e.variable, values: e.values };
        // How much of the skeleton this clip actually moves, for spotting name mismatches.
        const jointNames = new Set(skeleton.joints.map((j) => j.name.toLowerCase()));
        const matched = animation.transforms.filter((t) => jointNames.has(t.name.toLowerCase())).length;
        // A clip that moves only part of the skeleton (a fire on the arms, an emote on the face) is
        // noted with the joints it drives, so it can be layered over a full pose instead of T-posing the rest.
        if (matched < jointNames.size) {
          // The joints by the skeleton's own spelling, which is what the model's nodes are named.
          const canonical = new Map(skeleton.joints.map((j) => [j.name.toLowerCase(), j.name]));
          (info.partialClips ??= {})[e.clip] = animation.transforms.map((t) => canonical.get(t.name.toLowerCase())).filter((n) => n !== undefined);
        }
        const first = poseAtFrame(skeleton, animation, 0);
        const mid = poseAtFrame(skeleton, animation, Math.floor(animation.frameCount / 2));
        let moving = 0;
        first.forEach((a, i) => {
          const b = mid[i];
          const dq = Math.abs(a.rotation[0] - b.rotation[0]) + Math.abs(a.rotation[1] - b.rotation[1]) + Math.abs(a.rotation[2] - b.rotation[2]) + Math.abs(a.rotation[3] - b.rotation[3]);
          const dt = Math.abs(a.translation[0] - b.translation[0]) + Math.abs(a.translation[1] - b.translation[1]) + Math.abs(a.translation[2] - b.translation[2]);
          if (dq > 1e-3 || dt > 1e-3) moving++;
        });
        (info.clipStats ??= []).push(`${e.clip}: ${animation.frameCount} frames at ${animation.fps.toFixed(1)} fps, ${animation.transforms.length} transforms (${matched} match skeleton joints, ${animation.rotationChannels.length} rotation channels), ${moving} joints move by mid-clip${matched === 0 && animation.transforms.length ? `; e.g. animation "${animation.transforms[0].name}" vs skeleton "${skeleton.joints[0].name}", "${skeleton.joints[1]?.name}"` : ''}`);
      } catch (err) {
        info.skipped.push(`${e.name}: ${err.message}`);
      }
    }
    if (cut.length) {
      info.cut = cut;
      console.warn(`   ${cut.length} wanted clips left out by the --max-anims cap of ${maxAnimations}: ${cut.slice(0, 8).join(', ')}${cut.length > 8 ? ', ...' : ''}; raise --max-anims to keep them`);
    }
  } else if (latFile) info.missing.push(latFile);
  // The body's hardpoints (a mount's saddle, the basilisk's rider point, a pod racer's seat) ride their
  // joints as hp:<name> nodes; the mount tables' own appearance adds its saddle when this one lacks it
  // (`extraHardpoints`). The first of a name wins. `moreHardpoints` works points out of the body's own meshes and the
  // skeleton (the gallery's exhibit of Sebulba's pod: its engine points, gallery.mjs), after anything the meshes carry.
  if (moreHardpoints) extraHardpoints = [...extraHardpoints, ...moreHardpoints(composed.filter((c) => c.body).map((c) => c.mgn), skeleton)];
  const skin = skinData(skeleton, clips, { flipX: true, hardpoints: keptHardpoints(composed, extraHardpoints, hardpoints) });
  // A one-frame pose is written twice a frame apart. `skinData` gives such a clip a duration of
  // zero, three finishes a zero-length action on its first update, and a repeating one divides by
  // that length and poses the bones at NaN — which is what a still pose played as a state does.
  // The mobiles packs have padded theirs since they were written; these rigs now do the same, and
  // the call is a no-op on every clip of more than one key.
  skin.clips.forEach((clip, i) => M.padSingleFrame(clip, clips[i]?.animation?.fps || 30));
  // Each clip's own length in seconds, as the game will play it: a landing is timed by it.
  info.clipSeconds = Object.fromEntries(skin.clips.map((c) => [c.name, Math.round((c.times[c.times.length - 1] ?? 0) * 1e4) / 1e4]));
  if (hardpoints) {
    info.hardpoints = hardpointsKept(skin);
    for (const name of skin.droppedHardpoints) info.skipped.push(`hardpoint ${name}: its joint is not in the skeleton`);
  }
  if (extraClips) {
    // Clips from elsewhere (Jedi Academy's), already retargeted onto this skeleton's joints.
    const extra = extraClips(skin.joints, info);
    for (const c of extra) {
      // One key from elsewhere is as zero-length as one from the table; the pad is a no-op above one.
      skin.clips.push(M.padSingleFrame(c, 30));
      info.animations.push(c.name);
    }
  }
  if (parts) {
    // One GLB per mesh, each carrying the same skeleton so they can be bound to one at run time,
    // plus a rig of skeleton and animations alone that every part and every species shares.
    mkdirSync(parts.dir, { recursive: true });
    info.parts = [];
    // The live customization recipes and the images they draw from.
    if (recipes.length) {
      const palettes = exportPalettes(vfs, recipes.flatMap((r) => palettesOf(r)));
      writeFileSync(join(parts.dir, 'customize.json'), JSON.stringify({ images: 'customize/', recipes, palettes }, null, 1));
      info.recipes = recipes.length;
      info.images = registry.ids.size;
    }
    const rigFile = join(parts.dir, `${parts.rig ?? 'rig'}.glb`);
    writeFileSync(rigFile, buildGlb([], { flipX: true, skin, animations: skin.clips }));
    info.rig = { file: relative(parts.dir, rigFile), joints: skin.joints.length, clips: skin.clips.length };
    for (const mesh of meshes) {
      const file = join(parts.dir, `${mesh.name}.glb`);
      const own = new Map();
      for (const g of mesh.groups) if (textures.has(g.shader)) own.set(g.shader, textures.get(g.shader));
      writeFileSync(file, buildGlb([mesh], { flipX: true, textures: own, skin, keepZones: true }));
      info.parts.push({
        name: mesh.name,
        file: relative(parts.dir, file),
        bytes: statSync(file).size,
        triangles: mesh.groups.reduce((a, g) => a + g.primitives[0].indices.length / 3, 0),
        ...(mesh.blendTargets?.length ? { morphs: mesh.blendTargets.map((b) => b.name) } : {}),
        ...(mesh.extras ?? {}),
      });
    }
    return info;
  }
  mkdirSync(dirname(outFile), { recursive: true });
  // Stood still (`bake`, the props tab's skeletal props): the meshes carried into the first frame of the table's own
  // idle where the table has one, else left at the bind pose, and set down on their lowest point (`bakePose`), then
  // written as a model with no skin, which the streamer draws, casts and culls as any other prop's.
  if (bake) {
    // `bake: 'bind'` stands every one at its bind pose, whatever its table holds (the props command's --skeletal-pose).
    const idle = bake === 'bind' ? null : (clips.find((c) => c.name === 'idle') ?? null);
    const baked = bakePose(meshes, skeleton, idle ? poseAtFrame(skeleton, idle.animation, 0) : null);
    info.baked = { pose: idle ? 'idle' : 'bind', lift: Number(baked.lift.toFixed(4)), meshes: baked.meshes, textures };
    info.bounds = baked.bounds ?? info.bounds;
    writeFileSync(outFile, buildGlb(baked.meshes, { flipX: true, textures }));
    return info;
  }
  // A rig alone -- its joints and its clips, and none of its meshes -- for an appearance whose own
  // mesh is a placeholder and whose look hangs on its joints (the shuttles: travel.mjs).
  if (rigOnly) writeFileSync(outFile, buildGlb([], { flipX: true, skin, animations: skin.clips }));
  else writeFileSync(outFile, buildGlb(meshes, { flipX: true, textures, skin, animations: skin.clips }));
  return info;
}

/**
 * A gallery exhibit's points (gallery.mjs `GALLERY_EXHIBITS`), for `convertSat`: `borrowed`, the hardpoints taken from
 * another appearance's own meshes (`seatFrom`'s `player`, in its joint's frame), `worked`, a function of the exhibit's own
 * body meshes and skeleton that makes its engine points (`engineRearPoint`), and `from`, each name's provenance for the
 * manifest entry. Everything is read from the archives here; nothing is carried in from elsewhere.
 */
function exhibitHardpoints(vfs, exhibit) {
  const borrowed = [];
  const from = {};
  if (exhibit.seatFrom) {
    try {
      const sat = parseSat(readIff(vfs, exhibit.seatFrom));
      const mgns = [];
      for (const name of sat.meshes) {
        let file = satMeshFile(name, (f) => vfs.has(f));
        let parsed = null;
        if (/\.lmg$/i.test(file) && vfs.has(file)) ({ file, mgn: parsed } = finestLevelWithGeometry(parseLmg(readIff(vfs, file)), { has: (l) => vfs.has(l), load: (l) => parseMgn(readIff(vfs, l)) }));
        if (!parsed && file && vfs.has(file)) parsed = parseMgn(readIff(vfs, file));
        if (parsed) mgns.push(parsed);
      }
      const seat = borrowedHardpoint(mgns, 'player');
      if (seat) {
        borrowed.push(seat);
        from[seat.name] = `borrowed from ${exhibit.seatFrom}`;
      } else console.log(`  ${exhibit.label}: ${exhibit.seatFrom} carries no player point to borrow; its pilot sits by the pod rule's next choice`);
    } catch (err) {
      console.log(`  ${exhibit.label}: its seat could not be borrowed from ${exhibit.seatFrom} (${err.message})`);
    }
  }
  const worked = (mgns, skeleton) => {
    const rest = poseAtFrame(skeleton, null, 0);
    const out = [];
    for (const e of exhibit.engines ?? []) {
      const hp = engineRearPoint(mgns, skeleton.joints, rest, e.joint, e.name);
      if (hp) out.push(hp);
      else console.log(`  ${exhibit.label}: no vertex is ${e.joint}'s, so no ${e.name}`);
    }
    return out;
  };
  for (const e of exhibit.engines ?? []) from[e.name] = `ours, at ${e.joint}'s rear middle`;
  return { borrowed, worked, from };
}

/** Copy a building template's terrain modification layer (.lay) into <out>/terrain/. Returns the pack-relative file or null. */
function copyTerrainLayer(vfs, template, outDir, cache) {
  const raw = resolveTemplateString(vfs, template, ['terrainModificationFileName'], cache);
  if (!raw) return null;
  const path = raw.replace(/\\/g, '/').replace(/^\//, '');
  const rel = `terrain/${basename(path)}`;
  const target = join(outDir, rel);
  if (!existsSync(target)) {
    if (!vfs.has(path)) {
      console.warn(`terrain layer missing: ${path} (for ${template})`);
      return null;
    }
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, vfs.read(path));
  }
  return rel;
}

/** Yaw (rotation about Y) of a w,x,y,z quaternion: the heading of its forward vector. */
function yawOf(q) {
  const [w, x, y, z] = q;
  return Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
}

/** Compare generated terrain heights with the snapshot's object heights. Needs Node 22.18+ (runs the game's TypeScript directly). */
async function terrainCheck(dir, limit, opts = {}) {
  const { parseTerrainTemplate, parseLayerFile, TerrainSampler, bitmapFiles, attachBitmap } = await import('../../src/swg/terrain/trn.ts');
  const trnPath = join(dir, 'terrain.trn');
  if (!existsSync(trnPath)) throw new Error(`${trnPath} missing; run the snapshot (or terrain) command first`);
  const t0 = Date.now();
  const template = parseTerrainTemplate(new Uint8Array(readFileSync(trnPath)));
  const gen = template.generator;
  console.log(`terrain ${template.name}: map ${template.mapWidthInMeters} m, chunk ${template.chunkWidthInMeters} m, ${template.numberOfTilesPerChunk} tiles/chunk (${template.tileWidthInMeters} m tiles), version ${template.version}, water ${template.useGlobalWaterTable ? template.globalWaterTableHeight : 'none'}, loaded in ${Date.now() - t0} ms`);
  console.log(`  layer items: ${Object.entries(gen.summary()).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  console.log(`  fractal families: ${gen.fractalGroup.families.size}, shader families: ${gen.shaderGroup.families.size}`);
  for (const b of bitmapFiles(template)) {
    const file = join(dir, b.file);
    const ok = existsSync(file) && attachBitmap(template, b.familyId, new Uint8Array(readFileSync(file)));
    console.log(`  bitmap family ${b.familyId} ${b.name}: ${ok ? `loaded from ${b.file}` : `${b.file} missing (re-run snapshot or terrain to convert it); filter passes everywhere`}`);
  }
  if (opts.layers) {
    console.log('  fractals:');
    for (const [id, f] of gen.fractalGroup.families) {
      const m = f.fractal;
      console.log(`    ${id} ${f.name}: seed ${m.seed} rule ${m.combinationRule} octaves ${m.numberOfOctaves} freq ${m.frequency} amp ${m.amplitude} scale ${m.scaleX},${m.scaleY} offset ${m.offsetX},${m.offsetY}${m.useBias ? ` bias ${m.bias}` : ''}${m.useGain ? ` gain ${m.gain}` : ''}`);
    }
    console.log('  layers:');
    for (const line of gen.describe()) console.log(`    ${line}`);
  }
  const sampler = new TerrainSampler(template);
  if (opts.at) {
    const [ax, az] = opts.at.split(',').map(Number);
    console.log(`  height at ${ax},${az}: ${sampler.heightAt(ax, az).toFixed(3)} (base terrain, before building layers)`);
    for (const line of sampler.trace(ax, az)) console.log(`    ${line}`);
  }
  const layoutPath = join(dir, 'layout.json');
  if (!existsSync(layoutPath)) {
    console.log('no layout.json: nothing to compare');
    return;
  }
  const layout = JSON.parse(readFileSync(layoutPath, 'utf8'));
  const objects = layout.objects.filter((o) => !o.contained);
  // Buildings first: their modification layers flatten the ground for everything else.
  let layers = 0;
  const t1 = Date.now();
  for (const o of objects) {
    if (!o.layer) continue;
    const file = join(dir, o.layer);
    if (!existsSync(file)) continue;
    const layer = parseLayerFile(new Uint8Array(readFileSync(file)), gen);
    if (!layer) continue;
    sampler.addBuildingLayer(layer, o.x, o.z, yawOf(o.q));
    layers++;
  }
  console.log(`  ${layers} building terrain layers applied in ${Date.now() - t1} ms`);
  if (opts.at) {
    const [ax, az] = opts.at.split(',').map(Number);
    sampler.invalidateAll();
    console.log(`  height at ${ax},${az} with building layers: ${sampler.heightAt(ax, az).toFixed(3)}`);
    for (const line of sampler.trace(ax, az)) console.log(`    ${line}`);
  }
  const t2 = Date.now();
  const rows = [];
  for (const o of objects) {
    const h = sampler.heightAt(o.x, o.z);
    rows.push({ o, h, err: h - o.y });
  }
  const ms = Date.now() - t2;
  const signed = rows.map((r) => r.err).sort((a, b) => a - b);
  const q = (p) => signed[Math.min(signed.length - 1, Math.floor(signed.length * p))];
  if (!rows.length) {
    console.log('  no snapshot objects to compare against');
    return;
  }
  console.log(`  signed error (generated - object): 10% ${q(0.1).toFixed(2)}, 25% ${q(0.25).toFixed(2)}, median ${q(0.5).toFixed(2)}, 75% ${q(0.75).toFixed(2)}, 90% ${q(0.9).toFixed(2)} m`);
  const bins = new Map();
  for (const e of signed) {
    const b = Math.max(-10, Math.min(10, Math.round(e)));
    bins.set(b, (bins.get(b) ?? 0) + 1);
  }
  console.log(`  histogram (m -> objects): ${[...bins.entries()].sort((a, b) => a[0] - b[0]).map(([b, n]) => `${b}:${n}`).join(' ')}`);
  const abs = rows.map((r) => Math.abs(r.err)).sort((a, b) => a - b);
  const pct = (p) => abs[Math.min(abs.length - 1, Math.floor(abs.length * p))];
  console.log(`  ${rows.length} objects sampled in ${ms} ms (${sampler.blockWidth} m blocks of ${sampler.numberOfPoles}x${sampler.numberOfPoles} poles)`);
  console.log(`  |height error| median ${pct(0.5).toFixed(2)} m, 90% ${pct(0.9).toFixed(2)} m, max ${abs[abs.length - 1].toFixed(2)} m; within 0.5 m: ${((abs.filter((a) => a <= 0.5).length / abs.length) * 100).toFixed(1)}%`);
  const nan = rows.filter((r) => !Number.isFinite(r.h)).length;
  if (nan) console.log(`  WARNING: ${nan} non-finite heights`);
  rows.sort((a, b) => Math.abs(b.err) - Math.abs(a.err));
  console.log(`  worst ${Math.min(limit, rows.length)}:`);
  for (const r of rows.slice(0, limit)) console.log(`    ${r.err >= 0 ? '+' : ''}${r.err.toFixed(2)} m  at ${r.o.x.toFixed(1)},${r.o.z.toFixed(1)} object y ${r.o.y.toFixed(2)} generated ${r.h.toFixed(2)}  ${r.o.template}${r.o.layer ? ` [${r.o.layer}]` : ''}`);
  const withLayer = rows.filter((r) => r.o.layer);
  if (withLayer.length) {
    const la = withLayer.map((r) => Math.abs(r.err)).sort((a, b) => a - b);
    console.log(`  buildings with layers: ${withLayer.length}, median |error| ${la[Math.floor(la.length / 2)].toFixed(2)} m`);
  }
}

/** A planet's objects from both placement sources: the world snapshot and the buildout areas. */
/**
 * Every cell object in a world's snapshot, by the client's own object id, with the building it
 * belongs to and where that building stands.
 *
 * This is the join that lets the emulator's in-cell props be placed at all: a screenplay names a
 * cell by that id, not by a room number, and the id means nothing without the snapshot in hand.
 * Cached per world, since the `fittings` command asks once per pack.
 */
const cellIdCache = new Map();
function cellIndexById(vfs, planet, layout = null) {
  const had = cellIdCache.get(planet);
  if (had) return had;
  const out = new Map();
  cellIdCache.set(planet, out);
  const wsPath = `snapshot/${planet}.ws`;
  if (!vfs.has(wsPath)) return out;
  let snap;
  try {
    snap = parseSnapshot(parseIff(vfs.read(wsPath)));
  } catch {
    return out;
  }
  // Restuss's launch city, whose rooms Core3's screenplays name by the launch snapshot's own cell ids (restuss.mjs):
  // a fitting stood in one belongs to the living city and carries its state.
  addToSnapshot(snap, restussAddition(vfs, planet, snap.nodes.slice()));
  // SOE's earlier objects and the holidays' rows after it (stateObjects.mjs), as the world's layout left them, so a
  // fitting in one of their rooms finds it and carries their state.
  if (hasStateObjects(layout)) addStateObjects(snap, stateObjectsFor(vfs, planet), { dropped: droppedOf(layout) });
  const walk = (node, building) => {
    const t = snap.templates[node.templateIndex] ?? '';
    const isCell = /shared_cell\.iff$/.test(t);
    if (isCell && building) {
      out.set(node.id, {
        building: snap.templates[building.templateIndex] ?? '',
        cellIndex: node.cellIndex,
        bx: building.pos[0],
        by: building.pos[1],
        bz: building.pos[2],
        byaw: Math.round(yawOfLayoutQuat(building.q) * 1e4) / 1e4,
        ...(building.state ? { state: building.state } : {}),
      });
    }
    for (const c of node.children ?? []) walk(c, isCell ? building : node);
  };
  for (const n of snap.nodes) walk(n, null);
  return out;
}

/** A snapshot node's yaw. Its quaternion is [w, x, y, z] exactly as a layout's is. */
function yawOfLayoutQuat(q) {
  if (!Array.isArray(q) || q.length < 4) return 0;
  const [w, x, y, z] = q.map(Number);
  return Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
}

/**
 * `stateObjects`: SOE's earlier objects and the holidays' dressing (stateObjects.mjs), appended after Restuss's city:
 * `'all'` every one the archives give (the snapshot, which decides which stand), a world's layout to take them as its
 * own mark left them (`pois`), or `'none'` (every diagnostic, which reads the world as the plain snapshot places it).
 */
function loadPlanetObjects(vfs, planet, { stateObjects = 'none' } = {}) {
  // The launch planets ship a world snapshot; the expansions' planets place everything through
  // buildout tables and have none, so an empty snapshot is fine as long as buildouts exist.
  const wsPath = `snapshot/${planet}.ws`;
  const hasBuildouts = vfs.has(`datatables/buildout/areas_${planet}.iff`);
  // A world that places nothing (`GROUND_ONLY_WORLDS`) is read as an empty snapshot over its terrain.
  if (!vfs.has(wsPath) && !hasBuildouts && !(GROUND_ONLY_WORLDS.has(planet) && vfs.has(`terrain/${planet}.trn`))) throw new Error(`no ${wsPath} and no datatables/buildout/areas_${planet}.iff in archives`);
  const snap = vfs.has(wsPath) ? parseSnapshot(parseIff(vfs.read(wsPath))) : { version: 'none', templates: [], nodes: [] };
  // --ws-add=<archive>@x1,z1,x2,z2 brings back objects an older publish's snapshot placed inside a
  // rectangle (a city the final client no longer carries, such as pre-battle Restuss).
  if (options['ws-add']) {
    const [archive, rect] = options['ws-add'].split('@');
    const [x1, z1, x2, z2] = (rect ?? '').split(',').map(Number);
    if (![x1, z1, x2, z2].every(Number.isFinite)) throw new Error('--ws-add needs <archive>@x1,z1,x2,z2');
    const old = parseSnapshot(parseIff(vfs.readFrom(wsPath, archive)));
    const templateIndex = new Map(snap.templates.map((t, i) => [t, i]));
    let added = 0;
    const remap = (n) => {
      const template = old.templates[n.templateIndex];
      let ti = templateIndex.get(template);
      if (ti === undefined) {
        ti = snap.templates.length;
        snap.templates.push(template);
        templateIndex.set(template, ti);
      }
      added++;
      return { ...n, id: n.id + (1 << 28), containedBy: n.containedBy ? n.containedBy + (1 << 28) : 0, templateIndex: ti, children: (n.children ?? []).map(remap), wsAdd: true };
    };
    for (const n of old.nodes) {
      const [x, , z] = n.pos;
      if (x >= Math.min(x1, x2) && x <= Math.max(x1, x2) && z >= Math.min(z1, z2) && z <= Math.max(z1, z2)) snap.nodes.push(remap(n));
    }
    console.error(`snapshot from ${archive}: ${added} objects added inside ${x1},${z1} to ${x2},${z2}`);
  }
  const snapshotCount = snap.nodes.length;
  const buildout = loadBuildouts(vfs, planet, { events: flags.has('--events') });
  mergeBuildouts(snap, buildout);
  // Server placements (SWGEmu's scripts) are a third source: the reference kept in the checkout
  // (`core3ref.mjs`), or a folder named outright with --core3=<dir>, and none with --core3=none.
  const c3 = core3SourceFor(options);
  const core3 = c3 && !c3.missing ? c3.where : null;
  let spawns = null;
  if (core3) {
    spawns = c3.scanServerSpawns(planet);
    let nextId = 1 << 29;
    const extra = spawns.objects.map((o) => ({ id: nextId++, containedBy: 0, template: o.template, cellIndex: 0, q: o.q, pos: o.pos, radius: 4, portalLayoutCrc: 0, children: [], area: `server:${o.file}` }));
    mergeBuildouts(snap, { nodes: extra });
  }
  // Restuss's launch city and its ruins (restuss.mjs), after everything else, so nothing of today's world moves in the
  // layout and the auto centre is the Rebel outpost's still; and Core3's own objects in the city's circle with it.
  const restuss = restussAddition(vfs, planet, snap.nodes.slice(0, snapshotCount), buildout.nodes);
  if (restuss) {
    addToSnapshot(snap, restuss);
    const server = tagServerObjects(snap, restuss.centre);
    const c = restuss.counts;
    console.error(`restuss: the launch city from ${restuss.archive} inside ${restuss.rect.join(',')}: ${c.top} top-level objects, ${c.all} with their children, ${c.buildings} buildings, ${c.ruins} with a ruin of their kind${c.offset ? `, ${c.offset} ids moved clear of today's` : ', every raw id kept'}; middle ${restuss.centre.x},${restuss.centre.z} (${restuss.centre.from === 'clientregion' ? "the client's own region" : 'the rectangle'})${server ? `; ${server} of Core3's objects in its circle belong to it` : ''}`);
  }
  // SOE's earlier objects and the holidays' dressing (stateObjects.mjs), after Restuss's city and everything else, so no
  // index of today's world or the city's moves; the legacy `--events` run already stood the holidays all year above.
  if (stateObjects !== 'none') {
    const added = stateObjectsFor(vfs, planet);
    addStateObjects(snap, added, { dropped: stateObjects === 'all' ? null : droppedOf(stateObjects), holidays: !flags.has('--events') });
    const e = added.earlier;
    if (e?.nodes.length) console.error(`earlier: ${e.nodes.length} of SOE's earlier objects from ${e.counts.copies} older copies (${e.counts.top} standing alone, ${e.counts.inside} in a room of today's world, ${e.counts.all} with what they hold)${e.counts.restuss ? `, ${e.counts.restuss} in Restuss's rectangle left to the city` : ''}${e.counts.offset ? `, ${e.counts.offset} ids moved clear of today's` : ', every raw id kept'}`);
    const h = added.holidays;
    if (h && Object.keys(h.counts).length) console.error(`holidays: ${Object.entries(h.counts).map(([k, n]) => `${k} ${n} rows (${h.areas[k].join(', ')})`).join('; ')}${h.unknown ? `; ${h.unknown} rows of an event no switch stands` : ''}`);
  }
  const entries = flattenWithWorldTransforms(snap);
  return { snap, entries, snapshotCount, buildout: buildout.stats, spawns, core3 };
}

/** The creature each planet spawns (src/data/planets.ts) and the mobile template that draws it. */
const CREATURES = {
  bantha: 'object/mobile/shared_bantha.iff',
  kaadu: 'object/mobile/shared_kaadu.iff',
  durni: 'object/mobile/shared_durni.iff',
  bol: 'object/mobile/shared_bol.iff',
  kimogila: 'object/mobile/shared_kimogila.iff',
  boar_wolf: 'object/mobile/shared_boar_wolf.iff',
  rancor: 'object/mobile/shared_rancor.iff',
  mawgax: 'object/mobile/shared_mawgax.iff',
  kahmurra: 'object/mobile/shared_kahmurra.iff',
  torton: 'object/mobile/shared_torton.iff',
  lava_flea: 'object/mobile/som/shared_lava_flea.iff',
  webweaver: 'object/mobile/shared_webweaver.iff',
};
/** Logical animations (substrings) the game drives creatures with. */
const CREATURE_CLIPS = 'idle,walk,run,cbt_stand_combat_attack_light,rea_stand_get_hit_light,trn_stand_to_incapacitated,loop_incapacitated';

/** The player's clips: locomotion and posture by exact name (=), reactions by substring. */
/** What the player wears when --wear is not given: a plain shirt, trousers and shoes. */
const DEFAULT_WEAR = ['object/tangible/wearables/shirt/shared_shirt_s03.iff', 'object/tangible/wearables/pants/shared_pants_s01.iff', 'object/tangible/wearables/shoes/shared_shoes_s01.iff'];
const PLAYER_CLIPS = '=idle,=walk,=run,=idle_combat,=walk_combat,=run_combat,=jump,strafe,backward,walk_back,run_back,loop_crouched,loop_kneeling,loop_prone,trn_standing_to_crouched,trn_crouched_to_standing,trn_standing_to_kneeling,trn_kneeling_to_standing,trn_crouched_to_kneeling,trn_kneeling_to_prone,trn_prone_to_kneeling,trn_standing_to_prone,trn_prone_to_standing,loop_pistol_standing,loop_rifle:,loop_pistol_riding,loop_rifle_riding,loop_riding,loop_ride,loop_combat_standing,loop_pistol_kneeling,loop_rifle_kneeling,loop_pistol_prone,loop_rifle_prone,loop_pistol_combat_prone,loop_rifle_combat_prone,add_pistol_fire,add_rifle_fire,pistol_combat_prone_fire,rifle_combat_prone_fire,pistol_reload,rifle_reload,loop_pistol_combat_standing,loop_rifle_combat_standing,loop_rifle_a_combat,loop_pistol_combat_kneeling,loop_rifle_combat_kneeling,loop_rifle_kneeling_combat,loop_pistol_kneeling_combat,pistol_combat_standing_fire,rifle_combat_standing_fire,rifle_standing_aimed_fire,pistol_standing_aimed_fire,pistol_combat_kneeling_fire,rifle_combat_kneeling_fire,pistol_kneeling_fire,rifle_kneeling_fire,trn_pistol_standing_to_pistol_combat,trn_rifle_a_standing,trn_pistol_combat_to_pistol_combat_aimed,trn_pistol_combat_standing_aimed_to,trn_pistol_combat_standing_to,trn_rifle_combat_standing_to,trn_rifle_combat_standing_aimed_to,trn_pistol_combat_kneeling,trn_rifle_combat_kneeling,trn_pistol_combat_prone_to,trn_rifle_combat_prone_to,trn_pistol_combat_prone_aimed_to,trn_rifle_combat_prone_aimed_to,loop_sitting_chair,loop_sitting_ground,trn_sitting_chair_to_standing,trn_standing_to_sitting_ground,=loop_swimming:speed0,=loop_swimming:speed1,unarmed_standing_ready_,unarmed_combo_,trn_unarmed_standing_ready_to_standing,=sword_1h_standing_ready_hrz_slash_middle_r,=rea_get_hit_medium_mid_center,=trn_combat_standing_hit_to_incapacitated_face_up,=loop_incapacitated_face_up,=cbt_stand_combat_attack_light,=rea_stand_get_hit_light,=trn_stand_to_incapacitated,=loop_incapacitated' +
  // The emotes (every emt_ clip), the dances (loop_skill's speed2 branch is the dance and music
  // loops, one per style; skill_action_1..8 the flourishes, one per style each) and the sits.
  ',emt_,loop_skill:speed2,skill_action_,dance_';
/** Clips a player rig keeps at most: the locomotion, carries, emotes, dances and flourishes come to about a thousand. */
const PLAYER_MAX_CLIPS = 1400;
const PLAYER_TEMPLATE = 'object/creature/player/shared_human_male.iff';
/** A mood branch of a locomotion clip, as the mood pass names one: `idle:calm`, `walk:angry`. */
const MOOD_CLIP = /^(idle|walk|run)(_combat)?:[a-z0-9_]+$/i;
/** How many mood values a pack's mood clips carry between them, out of its own `variants`. */
function moodValues(variants, clips) {
  let n = 0;
  for (const c of clips) {
    const v = (variants ?? {})[c];
    if (v?.variable === 'mood') n += v.values?.length ?? 0;
  }
  return n;
}

/**
 * The ground terrains the archives hold beyond the worlds the game always converted, each converted as a world of
 * its own and kept off the galaxy map (src/data/planets.ts): Hoth's Echo Base heroic (`adventure2`) and the heroic
 * Tusken army (`adventure1`), each placed by its buildout table as copies standing side by side; and the terrains with
 * neither a snapshot nor a buildout table (`GROUND_ONLY_WORLDS`), converted as ground, sky, water and flora with no
 * object on them: the early single-world Kashyyyk (`kashyyyk`, which the game knows as `kashyyyk_early`), the Tusken raid
 * encounter, Taanab, and the developers' own test terrains, `simple` among them with its buildout table.
 *
 * The owner's call (2026-10-31) is every map, with a stand-in of ours where the archives lack something rather than a
 * refusal: `otoh_gunga` (its six ground shaders, ten grass shaders and environment are named and not in the archives),
 * `10`, `11`, `test_wearables` and `character_farm` (flat ground of one family with nothing on it), `tutorial` (the old
 * newbie tutorial's terrain, flat, whose hall the server stood in code and a placement row of ours stands) and
 * `runtimerules` (the engine's file of run-time terrain rules, with no ground family at all).
 */
const EXTRA_WORLDS = ['adventure2', 'adventure1', 'kashyyyk', 'tuskan_raid_encounter', 'taanab', '09', 'simple', 'floratest', 'rivertest', 'terrain_test', 'watertabletest', 'creature_test', 'godclient_test', 'cinco_city_test_m5', 'endor_asommers', 'umbra', 'otoh_gunga', '10', '11', 'test_wearables', 'tutorial', 'character_farm', 'runtimerules'];
/**
 * The extra worlds that place nothing: a pack of them has a layout with no object in it, which `status` takes as done
 * rather than as a snapshot stopped half way, and every command that reads placements reads none for them.
 */
const GROUND_ONLY_WORLDS = new Set(['kashyyyk', 'tuskan_raid_encounter', 'taanab', '09', 'floratest', 'rivertest', 'terrain_test', 'watertabletest', 'creature_test', 'godclient_test', 'cinco_city_test_m5', 'endor_asommers', 'umbra', 'otoh_gunga', '10', '11', 'test_wearables', 'tutorial', 'character_farm', 'runtimerules']);
/**
 * The extra worlds the archives hold no environment for (no `terrain/environment/<id>.iff` and no
 * `datatables/environment/<id>.iff`), each given the sky, sun and weather of the world named here (`exportSky`'s
 * `lent`, said in its sky.json; which world lends is ours); without one the converter writes no sky and `status` asks
 * for it for ever.
 */
const SKY_LENT = { simple: 'corellia', floratest: 'corellia', rivertest: 'corellia', watertabletest: 'corellia', creature_test: 'corellia', godclient_test: 'corellia', cinco_city_test_m5: 'corellia', endor_asommers: 'endor', umbra: 'corellia', otoh_gunga: 'naboo', 10: 'corellia', 11: 'corellia', test_wearables: 'corellia', character_farm: 'corellia', runtimerules: 'corellia' };

/**
 * Planet ids the game can load a pack for (see src/data/planets.ts). `dungeon1` is the instances zone,
 * a box of the copies the server stood one of per group (the Corellian corvette, the heroic Star
 * Destroyer and the other heroics): converted as an ordinary zone, as the tree world's pob zone is, and
 * never on the travel or galaxy lists.
 */
const GAME_PLANETS = ['tatooine', 'naboo', 'corellia', 'dantooine', 'lok', 'endor', 'dathomir', 'yavin4', 'talus', 'rori', 'mustafar', 'kashyyyk_main', 'kashyyyk_hunting', 'kashyyyk_dead_forest', 'kashyyyk_rryatt_trail', 'kashyyyk_north_dungeons', 'kashyyyk_south_dungeons', 'kashyyyk_pob_dungeons', 'dungeon1', ...EXTRA_WORLDS];

/** The zones of copies a map picture is drawn over one copy of (`instanceFramesOf`), which `status` names since it reads no table. */
const COPY_MAP_ZONES = ['kashyyyk_rryatt_trail', 'kashyyyk_north_dungeons', 'kashyyyk_south_dungeons'];

/**
 * Report what the packs under <dir> hold (planets, creatures, player) and which command
 * would fill each gap, so a fresh checkout or a second machine knows what to run.
 */
/**
 * Pass 2, wave 4b: whether a world's sky.json was written before the converter read its held bodies (`held`, written always
 * since, empty where the environment has no `GSCL`) and gave each ground distant appearance its converted effect (`file`).
 */
function skyHeldMissing(sky) {
  if (!sky || typeof sky !== 'object') return false;
  if (!Array.isArray(sky.held)) return true;
  return (sky.distant ?? []).some((d) => d && !d.planet && !('file' in d));
}

/** Pass 2, wave 4b: whether the shared sky pack's list (`<dir>/sky/pictures.json`, read) is missing or of another version. */
function skyPicturesMissing(file) {
  return !file || file.version !== SKY_PICTURES_VERSION || !file.pictures || Object.keys(file.pictures).length === 0;
}

/**
 * How many of a sky's effects (its weather and its blocks' camera effects) carry an effect the pack
 * has nothing to play for: an attachment with neither a converted `file` nor a reason it `failed`,
 * and no converted effect of that name in the pack. That is a sky converted before the converter
 * converted what particles carry (a light dust storm, falling leaves, Mustafar's lightning).
 */
function skyEffectsUncarried(packDir, sky) {
  const files = new Set();
  for (const list of Object.values(sky.weather?.effects ?? {})) for (const f of list ?? []) if (f) files.add(f);
  for (const b of sky.blocks ?? []) if (b.cameraEffect?.file) files.add(b.cameraEffect.file);
  let n = 0;
  for (const f of files) {
    let effect;
    try {
      effect = JSON.parse(readFileSync(join(packDir, f), 'utf8'));
    } catch {
      continue;
    }
    const bare = (a) => a?.path && !a.file && !a.failed && !existsSync(join(packDir, 'particles', `fx_${basename(a.path.replace(/\\/g, '/')).replace(/\.prt$/i, '')}.json`));
    if ((effect.groups ?? []).some((g) => (g.emitters ?? []).some((e) => (e.particle?.attachments ?? []).some(bare)))) n++;
  }
  return n;
}

/**
 * Why a pack's object-effects table (`objeffects.json`) wants writing again, or null: there is none, it is
 * an older shape or will not parse, or one of the files it was built from is newer than it (a world or
 * its fittings converted again since, or the props pack).
 */
function objEffectsStale(packDir, sources) {
  const file = join(packDir, 'objeffects.json');
  if (!existsSync(file)) return 'none';
  let table = null;
  try {
    table = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return 'unreadable';
  }
  if (table?.version !== OBJECT_EFFECTS_VERSION) return 'older';
  const at = statSync(file).mtimeMs;
  for (const source of sources) {
    const f = join(packDir, source);
    if (existsSync(f) && statSync(f).mtimeMs > at) return 'stale';
  }
  return null;
}

/**
 * Why a pack's `interiors.json` wants writing again, or null: there is none, it is of another shape or will not read, or one
 * of what it reads is newer than it (the pack's layout and manifest, its fittings, the props pack). A pack with a layout
 * always gets one, even with no building naming a file, so "none here" and "never run" are told apart.
 */
function interiorsStale(packDir, dir) {
  const file = join(packDir, 'interiors.json');
  if (!existsSync(file)) return 'none';
  let j = null;
  try {
    j = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return 'unreadable';
  }
  if (j?.version !== INTERIORS_PACK_VERSION) return 'older';
  const at = statSync(file).mtimeMs;
  // The gallery reads its own list (`gallery.json`) where a world reads its layout.
  for (const f of [join(packDir, 'layout.json'), join(packDir, 'gallery.json'), join(packDir, 'manifest.json'), join(packDir, 'fittings.json'), join(dir, 'props', 'manifest.json')]) {
    if (existsSync(f) && statSync(f).mtimeMs > at) return `older than ${relative(dir, f).replace(/\\/g, '/')}`;
  }
  return null;
}

/** Whether a world's placed sounds were written before its interiors (no mark, or older than the file) where the file stands a sound. */
function soundsBeforeInteriors(packDir, sounds) {
  const file = join(packDir, 'interiors.json');
  if (!existsSync(file)) return false;
  let j = null;
  try {
    j = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return false;
  }
  if (!Object.values(j?.templates ?? {}).some((t) => (t.pieces ?? []).length)) return false;
  if (sounds.interiors !== j.version) return true;
  return statSync(file).mtimeMs > statSync(join(packDir, 'sounds.json')).mtimeMs;
}

/** Why a pack whose models are older than the material format is asked for again: what the format last changed. */
const MATERIAL_WHY = `converted before material format ${MATERIAL_FORMAT}: their normal maps decoded by the slot they sit in, their shine read from each shader's own program, and the highlight each draws`;

/** A GLB file's JSON chunk, read without the rest of the file (no buffer, no image); null when it is not a GLB. A slip of this code's own is no broken file, and is thrown: taken for one, `status` would quietly ask one thing less. */
function glbJsonOnly(file) {
  try {
    return readGlbHead(file).json;
  } catch (err) {
    if (err instanceof ReferenceError || err instanceof TypeError) throw err;
    return null;
  }
}

/**
 * Whether the GLBs a pack lists were written at the current material format, by a thing only that format
 * writes (`glbSpecStamped`, every textured material's `extras.swgSpec`): the first of them that has a
 * textured material decides; null when none of the first few can be read or has one. `player`, `parts`
 * and `species` stamped nothing for years, so a stamp alone could be one a later command copied forward;
 * a named product cannot.
 */
function glbsCurrent(files) {
  for (const f of files.slice(0, 6)) {
    if (!existsSync(f)) continue;
    const said = glbSpecStamped(glbJsonOnly(f));
    if (said !== null) return said;
  }
  return null;
}

/**
 * Whether a world's flora was converted with its leaf cards' class (`extras.swgCard`, which the flora command
 * writes on every card material from the leaf pass on): read off the first flora GLB that has a card material
 * at all, from its own JSON and never from a manifest stamp a later command could copy forward. Null when no
 * flora GLB of the first dozen can be read or has a card.
 */
function floraCardsCurrent(packDir, defs) {
  for (const d of (defs ?? []).slice(0, 12)) {
    const f = join(packDir, d.file);
    if (!existsSync(f)) continue;
    const json = glbJsonOnly(f);
    const cards = (json?.materials ?? []).filter((m) => m && (m.alphaMode === 'MASK' || m.alphaMode === 'BLEND') && !m.extras?.invisible);
    if (cards.length) return cards.every((m) => !!m.extras?.swgCard);
  }
  return null;
}

/** The clips a rig's manifest names (its clip list and its speeds), for a named product. */
const clipNamesOf = (m) => [...(m?.clips ?? []), ...Object.keys(m?.clipSpeeds ?? {})];
/** The dances only SOE's final body table names (`appearance/lat/all_m.lat`, re-issued in publish 58): the named product of a rig converted from it. */
const LATE_DANCES = /(^|:)dance_3[3-6]$/;

/**
 * What `status` asks of SOE's final files (finalnames.mjs): one loop over every command that stamps what it writes,
 * each file its own `if`, so nothing here can sit between another check's `if` and its `else if`. The install comes
 * from `--swg`, else `SWG` from the environment or `.env`; with none named, the late layer asks nothing and the line
 * says so. `player`, `parts`, `species` and `customization`, stamped `applied`, are held to a thing only SOE's final
 * files make, since a stamp alone could be one a later command copied forward. Answers the report's line.
 */
function lateStatus(dir, readJson, need) {
  const list = finalNamesList();
  const ours = oursTable();
  // The paths SOE's final names list brings: an entry of ours on one of them is there only where those files are mounted.
  const lateNames = new Set((list.rows ?? []).filter((r) => r[0] === 'set').map((r) => String(r[2]).toLowerCase()));
  const swg = options.swg || process.env.SWG || '';
  const probe = list.broken || !swg ? null : probeInstall(swg, list);
  const current = (command) => ({ key: list.broken ? null : list.key, v: LATE_STAMP_VERSION[command] ?? 1 });
  const at = (json, field) => (field ? field.split('.').reduce((v, k) => (v == null ? v : v[k]), json) : json);
  const player = readJson(join(dir, 'player/manifest.json'))?.players?.[0] ?? null;
  const species = (readJson(join(dir, 'characters/index.json'))?.species ?? []).map((s) => s.id);
  const wardrobes = existsSync(join(dir, 'wardrobe')) ? readdirSync(join(dir, 'wardrobe')).filter((w) => w in M.WARDROBE_RUNS && existsSync(join(dir, 'wardrobe', w, 'wardrobe.json'))) : [];
  const worlds = GAME_PLANETS.filter((p) => existsSync(join(dir, p, 'manifest.json')));
  const counts = { files: 0, current: 0, refused: null };
  for (const entry of LATE_STAMPED) {
    // Every file the entry names on this disk, with what fills the ask's tokens for it.
    const files = [];
    for (const pattern of entry.files) {
      const [path, field] = pattern.split('#');
      const expand = path.includes('<world>') ? worlds.map((w) => [path.replace('<world>', w), w])
        : path.includes('<zone>') ? Object.keys(SPACE_ZONES).map((z) => [path.replace('<zone>', z), z])
        : path.includes('<wardrobe>') ? wardrobes.map((w) => [path.replace('<wardrobe>', w), w])
        : path.includes('<species>') ? species.map((s) => [path.replace('<species>', s), s])
        : path.includes('<player>') ? [[path.replace('<player>', player?.id ?? 'human_male'), null]]
        : [[path, null]];
      for (const [rel, what] of expand) {
        const json = readJson(join(dir, rel));
        if (!json) continue;
        files.push({ rel, what, json, stamp: at(json, field)?.late ?? null, field });
      }
    }
    const asks = new Map();
    // The player and the sounds are steps a caller with Jedi Academy's folder adds it to (statusplan.mjs `TAKES_JKA`),
    // so the ask names none and a machine without it is never held back by one.
    const ask = (what, why, label) => {
      const run = entry.command === 'wardrobe' ? M.WARDROBE_RUNS[what] ?? '' : '';
      const command = entry.ask.replace('<out>', dir).replace('<run>', run);
      const by = asks.get(command) ?? new Map();
      by.set(why, (by.get(why) ?? []).concat(label));
      asks.set(command, by);
    };
    for (const f of files) {
      counts.files++;
      const why = lateAsk(f.stamp, current(entry.command), probe);
      if (why) ask(f.what, why, f.rel);
      else if (f.stamp && lateWorld(f.stamp) !== 'publish54' && f.stamp.key === current(entry.command).key) counts.current++;
      // A refusal the probe cannot see (its archives unmoved since) is what the line says, since the probe says serves.
      else if (f.stamp?.state === 'refused' && f.stamp.key === current(entry.command).key && f.stamp.why) counts.refused ??= f.stamp.why;
      // The entries of ours (oursEntries.mjs), by the command's own key in the file: where its every row is one of SOE's
      // late files, `oursAsk` asks only where the stamp says those were mounted, by the names list (`applied`) or by an
      // install's own final indexes (`final`). A catalogue never planned with a table of ours was made by other code (the
      // reading of it is part of the mobiles' code stamp), so it is asked for the mobiles' plain run, which makes every
      // unit again. One planned with another table only needs planning again (`--skip-existing`, the entry's own ask):
      // a renamed row moves no unit's signature, and a body or garment that changed redoes only its own unit. The
      // gallery's section of them and the deeds read off it are asked for one after the other in `packStatus`.
      if (entry.command in OURS_COMMANDS && entry.command !== 'gallery' && entry.command !== 'deeds') {
        const why = oursAsk(f.json.ours ?? null, f.stamp, ours, entry.command, (p) => lateNames.has(p));
        if (why && entry.command === 'mobiles' && !f.json.ours) need(`mobiles <swg-dir> ${dir} --retail-only`, `${f.rel} was ${why}`);
        else if (why) ask(f.what, why, f.rel);
      }
      // The named products, only while the stamp says SOE's final files were mounted by the names list.
      if (f.stamp?.state !== 'applied') continue;
      if (entry.command === 'player' && !clipNamesOf(f.json.players?.[0]).some((c) => LATE_DANCES.test(c))) ask(f.what, "its clips lack the dances only SOE's final body table names (dance_33 to dance_36)", f.rel);
      if ((entry.command === 'parts' || entry.command === 'species') && f.rel.endsWith('parts.json') && !clipNamesOf(f.json).some((c) => LATE_DANCES.test(c))) ask(f.what, "its clips lack the dances only SOE's final body table names (dance_33 to dance_36)", f.rel);
      if (entry.command === 'customization' && !(f.json.species?.wookiee_male?.hair?.length > 0)) ask(f.what, "it gives the Wookiees no hairstyles, which SOE's final table does", f.rel);
    }
    for (const [command, byWhy] of asks) {
      for (const [why, labels] of byWhy) need(command, `${labels.length === 1 ? labels[0] : `${labels.length} files (${labels.slice(0, 3).join(', ')}${labels.length > 3 ? ', ...' : ''})`} ${labels.length === 1 ? 'was' : 'were'} ${why}`);
    }
  }
  const n = (x) => x.toLocaleString('en-US');
  if (list.broken) return `  SOE's final files: the names list cannot be used (${list.broken}); every pack is the publish 54 world`;
  if (!swg) return "  SOE's final files: no SWG folder named (set SWG or pass --swg), so not checked";
  if (probe.state === 'no') return `  SOE's final files: not mounted on this install: ${probe.why}; the world is publish 54's`;
  const held = Object.keys(FINAL_NAMES_HELD).length;
  // A folder with no stamped file in it has nothing mounted yet, whatever the two counts' equality says.
  if (!counts.files) return `  SOE's final files: this install can mount them (names list ${n(list.rows.length)} rows, ${list.key}); no pack is converted here yet`;
  if (counts.current === counts.files) return `  SOE's final files: mounted in every pack (${n(list.rows.length - held)} rows of names list ${list.key}${held ? `; ${held} held back: Life Day snow` : ''})${probe.state === 'final' ? " (this folder has SOE's own final indexes, so Tatooine and Talus carry Life Day's snow)" : ''}`;
  if (!counts.current && counts.refused) return `  SOE's final files: not mounted on this install: ${counts.refused}; the world is publish 54's`;
  return `  SOE's final files: this install can mount them (names list ${n(list.rows.length)} rows, ${list.key}); ${counts.current} of ${counts.files} packs carry them yet`;
}

function packStatus(dir) {
  // A file that is there but will not parse (a conversion stopped or a machine that lost power in
  // the middle of writing it) is taken as missing, so the step that writes it is asked for again,
  // and is named once, so the report says why: a stack trace here would leave nothing to resume by.
  const unreadable = new Set();
  const readJson = (file) => {
    if (!existsSync(file)) return null;
    try {
      return JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      if (!unreadable.has(file)) {
        unreadable.add(file);
        console.log(`  ${relative(dir, file).split(sep).join('/')}: cannot be read (cut short while it was written?); taken as missing`);
      }
      return null;
    }
  };
  const todo = new Map();
  // Carried beside the to-do for `status --json`, whose caller sets those files aside before it runs anything.
  todo.unreadable = unreadable;
  const need = (cmd, why) => {
    if (!todo.has(cmd)) todo.set(cmd, []);
    todo.get(cmd).push(why);
  };
  console.log(`packs under ${dir}:`);
  // SOE's final files first, which every stamped pack answers to (finalnames.mjs): one loop of `if`s of its own.
  console.log(lateStatus(dir, readJson, need));
  let planets = 0;
  /** What the worlds' own counts say the reading of the programs could not do (`surfaceCounts` in each manifest). */
  const surfaceNotes = { worlds: 0, otherSets: 0, unread: 0, second: 0 };
  let wantTravel = false;
  /** The worlds whose travel terminals and shuttles are models older than the material format. */
  const travelMaterials = [];
  // The starports SOE's own table stands the travel things of on Kashyyyk and Mustafar (the NGE ways): a world that places
  // one with no row of its own in its travel.json was written before the ways were read, and is asked for again.
  const ngePortBuildings = new Set();
  try {
    const t = JSON.parse(readFileSync(join(NGE_REF_DIR, 'tables.json'), 'utf8'));
    for (const k of Object.keys(t.ports ?? {})) for (const s of [k, k.replace(/\/([^/]+)$/, '/shared_$1')]) ngePortBuildings.add(s);
  } catch {
    // No reference, or one from before the ways: nothing to ask about.
  }
  let wantFittings = false;
  let wantObjEffects = false;
  /** The worlds whose buildings' interior layout files are not written, or were written before what they read (each with why). */
  const wantInteriors = [];
  /** The worlds whose placed sounds were written before their interior layout files were (`interiors` in sounds.json). */
  const interiorSounds = [];
  /** The owner's shared walk-through file's templates, which a world's grid key folds in (navgrid.mjs, finalnames.mjs). */
  const statusWalkThrough = walkThroughTemplates();
  /**
   * The worlds whose placed sounds were written before their earlier objects and holidays (stateObjects.mjs), each with
   * why: one `sounds` run for one, one run over every planet for several, since the bank each run converts is one.
   */
  const stateSounds = [];
  /** The worlds whose trees and rocks still stand on guessed cylinders, each with why. */
  const wantFloraCollision = [];
  /** The worlds whose flora GLBs carry no leaf card class (`extras.swgCard`). */
  const wantFloraCards = [];
  /** Every leaf card shader the worlds' own tables name, which the table beside the packs must hold too. */
  const cardShaders = new Set();
  /** The worlds whose radial flora (grass and the far tree cards) has no pictures, or pictures from another terrain, each with why. */
  const wantRadial = [];
  const wantHorizon = [];
  /** The packs whose models with no levels of their own have none made, or have changed since (`lods`, madelods.mjs), each with why. */
  const wantMadeLods = [];
  /** The packs that do not say their layered surfaces, their glass and their detail maps are read as they are now (`surfaces`). */
  const wantSurfaces = [];
  // A folder with some worlds converted asks for a missing one alone (a world added to the list since, Hoth among
  // them), since `snapshot all` would convert every world again; a folder with none asks for them all in one run.
  const anyPacked = GAME_PLANETS.some((p) => existsSync(join(dir, p, 'manifest.json')));
  for (const planet of GAME_PLANETS) {
    const packDir = join(dir, planet);
    const manifest = readJson(join(packDir, 'manifest.json'));
    if (!manifest) {
      console.log(`  ${planet}: no pack`);
      need(anyPacked ? `snapshot <swg-dir> ${planet} ${packDir} --center=auto --radius=all --retail-only` : `snapshot <swg-dir> all ${dir} --radius=all --retail-only`, `${planet} has no pack`);
      continue;
    }
    planets++;
    const layout = readJson(join(packDir, 'layout.json'));
    const objects = layout ? layout.objects.length : 0;
    // Placed as the archives place it: some objects, or a world that places nothing (`GROUND_ONLY_WORLDS`) once its
    // layout is written. For every world the game always had this is `objects` and nothing else.
    const placed = objects > 0 || (!!layout && GROUND_ONLY_WORLDS.has(planet));
    const flora = Object.keys(manifest.categories?.flora ?? {}).length;
    const pois = readJson(join(packDir, 'pois.json'));
    const gates = readJson(join(packDir, 'gates.json'));
    const terrain = existsSync(join(packDir, 'terrain.trn'));
    // The ground's pictures, border masks and colour ramps (terrainShaders.mjs), each older shape asked for again.
    const ground = groundStatus(planet, readJson(join(packDir, 'terrain/shaders.json')), readJson(join(packDir, COLOR_RAMPS)));
    // The grass and the far tree cards (the terrain's radial flora): their pictures, beside the terrain file (radial.mjs).
    const radial = radialStatusOf(planet, packDir);
    // The far ground's bake (horizon.mjs): listed with the command that makes it, and never asked for until the rings
    // ship on (the horizon design's §2.0 item 6); the world of copies draws no ground.
    const horizon = planet === 'dungeon1' ? { line: null } : horizonStatusOf(planet, packDir);
    // The ask itself, after `radial` (the fifth wave, §7), for the worlds a player is offered alone, behind its one word.
    if (HORIZON_STATUS_ASKS && !EXTRA_WORLDS.includes(planet) && (horizon.stale || horizon.cards)) wantHorizon.push(planet);
    const layers = existsSync(join(packDir, 'terrain')) ? readdirSync(join(packDir, 'terrain')).filter((f) => f.endsWith('.lay')).length : 0;
    const sky = readJson(join(packDir, 'sky.json'));
    const water = readJson(join(packDir, 'water.json'));
    // The two things the server stood on a world's buildings and no snapshot carries: travel, and
    // everything else. Both read the Core3 reference the converter carries, so they are reported as
    // they stand and asked for once each rather than shouted about.
    const travel = readJson(join(packDir, 'travel.json'));
    const fittings = readJson(join(packDir, 'fittings.json'));
    // What the trees and rocks are solid at: the client's own collision shapes, or, with no file, a
    // cylinder guessed from each model's box (a wide-canopied tree blocked at 80% of its canopy).
    const floraCollision = floraCollisionStatus(readJson(join(packDir, 'flora-collision.json')), manifest.categories?.flora);
    // The cells' walkable floors, which a pack converted before they were read simply has not got:
    // the game falls back to walking straight at what it wants, so this asks rather than warns.
    const withCells = (manifest.categories?.layout ?? []).filter((m) => m.cells && m.cells.length);
    // Gated on the version the game reads, or a file written in an older shape would be counted
    // here and passed over there: the pack would read as floored and the game would have none.
    const floors = readJson(join(packDir, 'floors.json'));
    const floorsRead = floors?.models && floors.version === FLOOR_PACK_VERSION ? floors : null;
    const floored = floorsRead ? withCells.filter((m) => floorsRead.models[m.id]).length : 0;
    // An entry with no cells in it is a building that was read and has no floor in the archives,
    // which is not the same as one nobody has looked at and must not read as a gap forever.
    const floorless = floorsRead ? withCells.filter((m) => floorsRead.models[m.id] && !Object.keys(floorsRead.models[m.id]).length).length : 0;
    const graphOnly = !!floorsRead && floorsRead.mesh === false;
    // The ground this world can be walked on. Gated on the version the game reads, as the floors
    // are, or a file written in an older shape would read as done here and be passed over there.
    const navRead = readJson(join(packDir, 'nav.json'));
    const navGrid = navRead && navRead.version === NAV_GRID_VERSION && navRead.nx ? navRead : null;
    // Two things a grid can be wrong about in a way nothing else would ever notice.
    //
    // Its frame: every cell's place is derived from the pack's centre at the moment it was baked,
    // so a world re-snapshotted around a different centre leaves a grid that loads, reports its
    // size cheerfully and stands the whole difference away from the ground it describes. A grid
    // baked before the centre was written down cannot be checked and is not complained about.
    //
    // Its buildings: a bake whose manifest entries carried no `cells` marks not one indoor cell,
    // so every building's inside is open ground and a route may cut through one. The bake says so
    // at the time; this is the half that is still there tomorrow.
    const navMoved = navGrid && navGrid.center && layout?.center
      && (Math.abs(navGrid.center.x - layout.center.x) > 0.5 || Math.abs(navGrid.center.z - layout.center.z) > 0.5);
    const navNoIndoor = navGrid && navGrid.stats && navGrid.stats.buildings > 0 && !navGrid.stats.indoor;
    // Its towns: a town whose ground is not the main walkable region and which the main region does
    // not reach within `GOAL_SNAP` is a town every errand to is answered 'unreachable', and the one
    // thing the slope angle can do that nothing else would notice. It is said here and not asked
    // for, because re-running the same bake will not mend it -- only another angle will, which is
    // the owner's choice and not a job. A grid baked before towns were recorded has no list and is
    // not complained about, as a pack with no floors is not.
    const navCut = Array.isArray(navGrid?.towns)
      ? navGrid.towns.filter((t) => t.region !== 1 && (t.rank1 === null || t.rank1 > GOAL_SNAP))
      : [];
    const parts = [
      `${objects} objects`,
      `${flora} flora models`,
      floraCollision.line,
      // A pack written before the client's table was read carries no count of it at all, which is
      // not the same thing as having read it and found none: say which, and say how many when known.
      pois ? `${(pois.pois ?? pois).length ?? 0} places${pois.clientPlaces === undefined ? ' (the client\'s own not read yet)' : `, ${pois.clientPlaces} the client's own`}` : 'no pois.json',
      // Only worth a word where there are any: every world but one has none, and saying "0 gates"
      // on ten planets would bury the one line that matters.
      gates ? `${gates.gates.length} zone gates${gates.gates.filter((g) => !g.to).length ? `, ${gates.gates.filter((g) => !g.to).length} leading nowhere named` : ''}` : null,
      terrain ? `terrain${layers ? ` + ${layers} building layers` : ''}` : 'NO TERRAIN',
      ground.line,
      radial.line,
      horizon.line,
      sky ? `sky (${sky.blocks.length} blocks${sky.weather ? `, weather ${new Set(sky.blocks.map((b) => b.cameraEffect?.file).filter(Boolean)).size} effects` : ', NO WEATHER'})` : 'NO SKY',
      water ? `water (${Object.keys(water.shaders ?? {}).length} shaders, ${Object.values(water.shaders ?? {}).filter((s) => s.kind === 'lava').length} lava${waterPackNeedsHarm(water) ? ', NO WATER VALUES' : ''})` : terrain ? 'NO WATER LOOK' : null,
      withCells.length ? (floored ? `floors ${floored}/${withCells.length} buildings${graphOnly ? ', GRAPHS ONLY (no walkable meshes)' : ''}${floorless ? `, ${floorless} with none in the archives` : ''}` : 'NO FLOORS') : null,
      // The outdoor walkability grid. A world without one plays exactly as it always did, so this
      // says what is there rather than shouting, and asks for it once below.
      // The angle is in the line because it is the owner's own choice and moves what the grid
      // says: a world baked at one and its neighbour at another would steer two different ways
      // with nothing anywhere to show it.
      navGrid ? `nav grid ${navGrid.nx}x${navGrid.nz} at ${navGrid.cell} m, ${navGrid.slopeDegrees ?? '?'} deg${navMoved ? ', BAKED AROUND ANOTHER CENTRE' : ''}${navNoIndoor ? ', NO BUILDING FOOTPRINTS' : ''}${navCut.length ? `, ${navCut.length} TOWN${navCut.length === 1 ? '' : 'S'} OFF THE MAIN REGION` : ''}` : 'no nav grid',
      travel ? `travel ${travel.counts?.terminals ?? 0} terminals, ${travel.counts?.collectors ?? 0} collectors, ${travel.counts?.shuttles ?? 0} shuttles${(travel.version ?? 1) < 2 ? ' (UNDRAWN: no models)' : travel.version < 3 ? ' (THE SHUTTLES STAND STILL: no rigs)' : travel.version !== TRAVEL_PACK_VERSION ? " (SILENT SHUTTLES: no engine sounds, flames or shake, and Theed's transport a quarter turn out)" : ''}` : 'no travel',
      fittings ? `${fittings.counts?.things ?? 0} fittings` : 'no fittings',
    ].filter(Boolean);
    console.log(`  ${planet}: ${parts.join(', ')}`);
    if (navCut.length) {
      console.log(`    at ${navGrid.slopeDegrees} degrees the largest walkable region does not reach within ${GOAL_SNAP} m of ${navCut.map((t) => `${t.name} (${t.rank1 === null ? 'over 400' : t.rank1} m)`).join(', ')}: a body sent to one is told it cannot get there and steers the whole way, as it did before there was a grid. Only the angle moves this -- re-bake with --slope=<higher> to see what it costs.`);
    }
    if (!placed) need(`snapshot <swg-dir> ${planet} ${packDir} --center=auto --radius=all --retail-only`, `${planet} has no objects`);
    if (!terrain) need(`snapshot <swg-dir> ${planet} ${packDir} --center=auto --radius=all --retail-only`, `${planet} has no terrain`);
    // A pack written before the bump maps were read draws the ground perfectly flat below the
    // terrain's own step, and one written before the alternates draws one picture a family on a 4 m
    // repeat, and nothing in the game can tell: it has textures and they are right.
    else if (ground.why) need(`terrain <swg-dir> all ${dir} --retail-only`, ground.why);
    else if (!sky) need(`sky <swg-dir> all ${dir} --retail-only`, `${planet} has no sky`);
    else if (!sky.weather) need(`sky <swg-dir> all ${dir} --retail-only`, `${planet} sky has no weather effects`);
    else if (skyEffectsUncarried(packDir, sky)) need(`sky <swg-dir> all ${dir} --retail-only`, `${planet} sky's effects were converted before the effects their particles carry`);
    // Pass 2, wave 4b: a sky converted before the held bodies (`GSCL`) and the ground's distant effects were read.
    else if (skyHeldMissing(sky)) need(`sky <swg-dir> all ${dir} --retail-only`, `${planet} sky was converted before its held bodies and distant effects were read`);
    if (withCells.length && floored < withCells.length) need(`snapshot <swg-dir> ${planet} ${packDir} --center=auto --radius=all --retail-only`, `${planet}'s buildings have no walkable floors (${withCells.length - floored} of ${withCells.length})`);
    // A graph with no mesh under it looks complete and cannot funnel a body through a doorway, so
    // it is asked for again rather than counted as done. Drop --floors-graph-only to mend it.
    else if (withCells.length && graphOnly) need(`snapshot <swg-dir> ${planet} ${packDir} --center=auto --radius=all --retail-only`, `${planet}'s buildings were converted with --floors-graph-only: path graphs, no walkable meshes`);
    // Its own `if`, because it needs no archives at all and nothing above it can fill it.
    if (terrain && placed && !navGrid) need(`navgrid ${planet} ${dir}`, `${planet} has no outdoor walkability grid: bodies outdoors steer straight at their goal`);
    else if (navMoved) need(`navgrid ${planet} ${dir}`, `${planet}'s nav grid was baked around the centre ${navGrid.center.x},${navGrid.center.z} and the pack's is now ${layout.center.x},${layout.center.z}: every cell in it is that far from the ground it describes`);
    else if (navNoIndoor) need(`navgrid ${planet} ${dir}`, `${planet}'s nav grid has ${navGrid.stats.buildings} portal buildings and no footprints for any of them: a route may cut straight through one`);
    // The angle it was baked at, which is the grid's own stamp: one baked steeper than the bodies
    // that walk it can climb promises them faces they stall on, and the game hands such a grid to
    // its fighters alone (`MOBILE_CLIMB_DEGREES`), so its people and creatures outdoors steer
    // straight until it is baked again. A grid baked gentler than asked is only more careful, and
    // is left alone rather than asked for for ever.
    // Only of a grid that is there: with no terrain or no objects and no grid, every branch above
    // falls through to here, and a pack stopped half way through its first snapshot is exactly that.
    else if (navGrid && !(Number(navGrid.slopeDegrees) <= SLOPE_CLIMB_DEGREES)) need(`navgrid ${planet} ${dir}`, `${planet}'s nav grid calls ${navGrid.slopeDegrees ?? 'an unrecorded number of'} degrees climbable, steeper than the ${SLOPE_CLIMB_DEGREES} the world's people and creatures can walk up: only its fighters take it until it is baked again`);
    // The rules it was baked by, which nothing in the grid itself would show: one baked by the older
    // ones calls a courtyard over a cellar a building's floor and closes every lane narrower than six
    // metres, and routes perfectly happily round both.
    else if (navGrid && !(Number(navGrid.rules ?? 1) >= NAV_BAKE_RULES)) need(`navgrid ${planet} ${dir}`, `${planet}'s nav grid was baked by older rules: a courtyard over rooms under the ground is walled off as a floor, and lanes a body walks down are closed`);
    // What the grid was baked from (`layoutKey`, finalnames.mjs `gridLayoutStale`): its own `if`, after the chain above.
    // A grid that names a layout other than the pack's is baked again; one that names none is asked only beside a
    // world converted with SOE's final files, so an install the names list cannot serve is never asked for its grids.
    // `navgrid --skip-existing` asks the very same function, so a resumed bake keeps nothing this asks for.
    const navStale = gridLayoutStale(navGrid, packDir, manifest, statusWalkThrough, gridEditsOf(planet, undefined, packDir));
    if (navStale) need(`navgrid ${planet} ${dir}`, `${planet}'s nav grid ${navStale}`);
    // Its own `if`: exportWater always writes the file, so its existence is the whole test.
    if (terrain && !water) need(`water <swg-dir> all ${dir} --retail-only`, `${planet} has no water.json`);
    // A lava entry written before the lava look has no `lava` block: the game draws it in a stand-in look.
    else if (water && Object.values(water.shaders ?? {}).some((s) => s.kind === 'lava' && !s.missing && s.lava === undefined && /lava/i.test(s.effect ?? ''))) need(`water <swg-dir> all ${dir} --retail-only`, `${planet}'s water.json has no lava look`);
    // And a pack with lava in it but no harm block was converted before the client's water values
    // were read; a pack with no lava is never asked, since nothing there could burn anyone.
    else if (waterPackNeedsHarm(water)) need(`water <swg-dir> all ${dir} --retail-only`, `${planet}'s water.json has lava but none of the client's water values`);
    if (!pois) need(`pois <swg-dir> all ${dir} --retail-only`, `${planet} has no pois.json`);
    // A file written before the client's own table was read carries no count of it at all; one that
    // read the table and found nothing there (the tree world's trail and dungeon zones) carries 0.
    else if (pois.clientPlaces === undefined) need(`pois <swg-dir> all ${dir} --retail-only`, `${planet}'s places were written before the client's own named places were read`);
    // A port building with no row of its own at its origin has terminals that name no port, or the
    // wrong one: a pack written before `portKindOf` has none for Theed's hangar, none for a town's
    // second and third shuttleport, and Mos Entha's starport row on a sign 85 m off.
    else if (layout && portsWithoutRow(layout.objects, pois.pois ?? []).length) {
      const lost = portsWithoutRow(layout.objects, pois.pois ?? []);
      need(`pois <swg-dir> all ${dir} --retail-only`, `${planet} has ${lost.length} port building${lost.length === 1 ? '' : 's'} with no row of ${lost.length === 1 ? 'its' : 'their'} own in its places (${lost.slice(0, 3).map((o) => `${o.template.split('/').pop()} at ${Math.round(o.x)},${Math.round(o.z)}`).join(', ')}${lost.length > 3 ? ', ...' : ''}), so their terminals name no port or the wrong one`);
    }
    // The game's own services and no-build data (Map-maker II's eighth wave) beside the places: a file written before them
    // has neither list, so the map shows no cantina and the no-build switch keeps players off only the cities.
    else if (!Array.isArray(pois.services) || !Array.isArray(pois.noBuild)) need(`pois <swg-dir> all ${dir} --retail-only`, `${planet}'s places were written before the game's own services and no-build areas were read`);
    // A world whose layout carries gates between its zones but no gates.json was converted before the
    // join was written: those gates stand there doing nothing and nothing else would say so.
    if (!gates && layout && layout.objects.some((o) => isZoneGate(o.template))) need(`pois <swg-dir> all ${dir} --retail-only`, `${planet}'s zone gates have no destinations`);
    // Restuss in both of its states (restuss.mjs): Rori's snapshot until its layout carries the launch city and its
    // ruins, its places until its ports are named by state, and its people until Core3's indoor rows there join the
    // city's rooms. An `if` of its own, with its own `else if`s, after every chain above.
    const restussAsk = planet === 'rori' ? restussStatus(layout, pois, readJson(join(packDir, 'spawns.json'))) : null;
    if (restussAsk?.ask === 'snapshot') need(`snapshot <swg-dir> ${planet} ${packDir} --center=auto --radius=all --retail-only`, restussAsk.why);
    else if (restussAsk?.ask === 'pois') need(`pois <swg-dir> ${planet} ${packDir} --retail-only`, restussAsk.why);
    else if (restussAsk?.ask === 'spawns') need(`spawns ${dir} --swg=<swg-dir> --retail-only`, restussAsk.why);
    // And its placed sounds, read from the archives with the city in them (soundplaces.mjs): an `if` of its own.
    const restussSounds = planet === 'rori' ? restussSoundsStatus(layout, readJson(join(packDir, 'sounds.json'))) : null;
    if (restussSounds) need(`sounds <swg-dir> ${dir} ${planet} --retail-only`, restussSounds.why);
    // SOE's earlier objects and the holidays' dressing (stateObjects.mjs): the snapshot of a world that has them until its
    // layout carries them, then every reader after it whose file was written before, together. A loop of its own.
    const stateAsks = stateObjectsStatus(planet, layout, { pois, sounds: readJson(join(packDir, 'sounds.json')), travel, fittings, spawns: readJson(join(packDir, 'spawns.json')) });
    for (const stateAsk of stateAsks) {
      if (stateAsk.ask === 'snapshot') need(`snapshot <swg-dir> ${planet} ${packDir} --center=auto --radius=all --retail-only`, stateAsk.why);
      else if (stateAsk.ask === 'pois') need(`pois <swg-dir> ${planet} ${packDir} --retail-only`, stateAsk.why);
      else if (stateAsk.ask === 'sounds') stateSounds.push([planet, stateAsk.why]);
      else if (stateAsk.ask === 'travel') wantTravel = true;
      else if (stateAsk.ask === 'fittings') wantFittings = true;
      else if (stateAsk.ask === 'spawns') need(`spawns ${dir} --swg=<swg-dir> --retail-only`, stateAsk.why);
    }
    // What the reading of the programs could not do on this world, summed below (a pack from before
    // format 6 carries no count). Tallied here, ahead of the snapshot's own chain of asks and never
    // inside it: an `if` of its own between the material format's ask and the `else if` after it would
    // take that `else` for itself, and every world converted from format 6 on would then never be asked
    // for its detail levels again.
    if (manifest.surfaceCounts) {
      surfaceNotes.worlds++;
      surfaceNotes.otherSets += manifest.surfaceCounts.otherSets ?? 0;
      surfaceNotes.unread += manifest.surfaceCounts.shineUnread ?? 0;
      surfaceNotes.second += manifest.surfaceCounts.normalSecondSet ?? 0;
    }
    if (placed && (manifest.materialFormat ?? 1) < MATERIAL_FORMAT) need(`snapshot <swg-dir> all ${dir} --radius=all --retail-only`, `${planet}'s models were ${MATERIAL_WHY}`);
    // The client's own lower detail levels and each indoor object's room (step 7): a pack without them draws
    // every placed thing and plant at its finest at every distance, and finds a room's furniture by its boxes.
    else if (placed && (manifest.lodFormat ?? 0) < LOD_FORMAT) need(`snapshot <swg-dir> all ${dir} --radius=all --retail-only`, (manifest.lodFormat ?? 0) < 1 ? `${planet}'s placed models and flora were converted before the client's own detail levels (every one drawn at its finest at any distance)` : `${planet}'s placed models and flora carry detail levels the game can never draw or that stand somewhere else than the model, and a few surfaces a detail map with no coordinates for it`);
    // Categories an older command left that no snapshot writes (worldManifest.mjs): their models carry the stamp
    // the manifest says and were never converted at it. A snapshot takes them out.
    else if (placed && strayCategories(manifest).length) need(`snapshot <swg-dir> ${planet} ${packDir} --center=auto --radius=all --retail-only`, `${planet}'s manifest still carries ${strayCategories(manifest).join(', ')}, which no snapshot writes any more: their models were never converted at the material format the manifest is stamped with`);
    // Travel and the fittings both hang off the same blocks of the emulator's scripts (the Core3 reference),
    // and both must run after the world they join to. A world the scripts really say nothing about
    // writes no file at all, so "none" and "not run yet" cannot be told apart here and the ask is
    // made once rather than repeated at every planet -- which is what the two flags below are for.
    if (placed && !travel) wantTravel = true;
    else if (travel && travel.version !== TRAVEL_PACK_VERSION) wantTravel = true;
    // The rigs live in one folder every world shares, so a world's file can be current while the
    // pieces it names have gone.
    else if (travel && Object.values(travel.rigs ?? {}).some((r) => !existsSync(join(dir, r.file)) || (r.parts ?? []).some((p) => !existsSync(join(dir, p.file))) || Object.values(r.events ?? {}).some((e) => (e.particles ?? []).some((p) => !existsSync(join(dir, p.file)))))) wantTravel = true;
    // Its terminals and shuttles are models it converts, which carried no material stamp before 6: asked for
    // with a reason of its own, since none of the others is true of such a world. A run converts them again
    // (`travelModelsToConvert` in travel.mjs) rather than keeping them because their files are there.
    if (travel && keptStale(travel, null, 'travel')) travelMaterials.push(planet);
    // The fires, sprays, flames and glows the objects' client data hangs on them (`objeffects`),
    // keyed by template: wanted again whenever what the table was built from is newer than it.
    if (placed && objEffectsStale(packDir, ['layout.json', 'fittings.json', 'travel.json', 'interiors.json'])) wantObjEffects = true;
    // The furniture the client stood in its buildings' rooms (`interiors`, ilf.mjs): wanted again whenever what it was built
    // from is newer than it -- the world, its fittings (a double left out), the props pack (a piece's model) -- or it is of
    // another shape. Its own `if`, and its placed sounds after it: a pack whose sounds were written before its interiors (no
    // `interiors` mark, or older than the file) has no band in a cantina.
    const interiorsWhy = placed ? interiorsStale(packDir, dir) : null;
    if (interiorsWhy) wantInteriors.push(`${planet} (${interiorsWhy})`);
    const soundsFile = readJson(join(packDir, 'sounds.json'));
    if (placed && !interiorsWhy && soundsFile && soundsBeforeInteriors(packDir, soundsFile)) interiorSounds.push(planet);
    if (floraCollision.stale) wantFloraCollision.push(`${planet} (${floraCollision.why})`);
    if (terrain && radial.why) wantRadial.push(radial.why);
    // The leaf cards' class and their bled pictures come with the flora command alone; a world's flora from
    // before carries neither, and the game stands its cards on the names until it does.
    if (floraCardsCurrent(packDir, manifest.categories?.flora) === false) wantFloraCards.push(planet);
    if (manifest.cards && typeof manifest.cards === 'object') for (const k of Object.keys(manifest.cards)) cardShaders.add(k);
    if (placed && !fittings) wantFittings = true;
    else if (fittings && fittings.version !== FITTINGS_PACK_VERSION) wantFittings = true;
    // Both commands **append** their models to the manifest's layout category, and a later
    // `snapshot` writes that category outright -- so a reconversion of a world silently takes the
    // travel terminals and every fitting out of it, leaving rows that name a model the pack no
    // longer has. Nothing else would notice: the files are there and their versions are current.
    // So the models are checked, not merely the file.
    const layoutIds = new Set((manifest.categories?.layout ?? []).map((d) => d.id));
    // Only the models each command is answerable for: `rowsLost` in travel.mjs says why, and it is
    // the difference between this check and a `status` line that asks for travel for ever.
    if (travel && rowsLost(travel.rows, layoutIds, TRAVEL_OWN_MODELS)) wantTravel = true;
    if (travel && layout && ngePortsUnstood(layout.objects, travel.rows, ngePortBuildings, travel.nge === 'none')) wantTravel = true;
    if (fittings && rowsLost(fittings.rows, layoutIds)) wantFittings = true;
    // The levels made for the models the client gave none (`lods`, madelods.mjs), by the pack's own stamp: an `if` of its
    // own, gathered into one run over every pack below.
    const madeLodsWhy = placed ? madeLodsAsk(packDir, manifest, planet) : null;
    if (madeLodsWhy) wantMadeLods.push(madeLodsWhy);
    // The few models that hold a layered surface, a cut-out pane or a detail map as an older reading left them (`surfaces`,
    // surfacePacks.mjs): an `if` of its own, gathered into one run over every pack below.
    if (placed && surfacesBehind(manifest, MATERIAL_FORMAT)) wantSurfaces.push(planet);
  }
  // The copies of yours (the race drawer's fourth wave): each one's own walk grid, baked from its source's pack under its own
  // key (`gridCopies`), asked for while it has none or one its source's layout or its own edit files have moved past. A
  // source not converted here is the source's own line's to ask for.
  for (const c of gridCopies(dir)) {
    const srcManifest = readJson(join(c.packDir, 'manifest.json'));
    if (!srcManifest || !existsSync(join(c.packDir, 'layout.json'))) continue;
    const grid = readJson(join(c.outDir, 'nav.json'));
    if (!grid) {
      need(`navgrid ${c.id} ${dir}`, `${c.id} (a copy of ${c.pack}) has no walk grid of its own: bodies outdoors steer straight at their goal`);
      continue;
    }
    const stale = gridLayoutStale(grid, c.packDir, srcManifest, statusWalkThrough, gridEditsOf(c.id, undefined, c.packDir));
    if (stale) need(`navgrid ${c.id} ${dir}`, `${c.id}'s walk grid ${stale}`);
  }
  // Counted, not asked for: a rerun cannot change either. A mask or a normal map on a coordinate set the
  // models do not carry is drawn on the main's set, and a shader whose program could not be read keeps
  // the old guess at its shine (`materials` and `shader` name each one).
  if (surfaceNotes.worlds) console.log(`  materials on ${surfaceNotes.worlds} world${surfaceNotes.worlds === 1 ? '' : 's'}: ${surfaceNotes.second} surfaces with a normal map on the second coordinate set (drawn on it), ${surfaceNotes.otherSets} reading a mask or a normal map on a set the models do not carry (drawn on the main's), ${surfaceNotes.unread} whose program could not be read (shine by the old rule)`);
  // Both must run **after** any snapshot, since a snapshot rewrites the layout category they append
  // to; `convert` reads the order from here, so naming them after the worlds is what keeps it right.
  if (wantTravel) need(`travel <swg-dir> ${dir} --retail-only`, 'no world has its travel terminals, ticket collectors or shuttles, or a world was converted again after they were written: a starport is a building with nothing in it');
  if (travelMaterials.length) need(`travel <swg-dir> ${dir} --retail-only`, `the travel terminals and shuttles on ${travelMaterials.slice(0, 4).join(', ')}${travelMaterials.length > 4 ? ', ...' : ''} were ${MATERIAL_WHY}`);
  // The client's own furniture in its buildings' rooms (ilf.mjs): one run writes every pack's, after the props and the
  // fittings it reads; and the placed sounds after it, since its cantinas' bands are sound objects in those files.
  if (wantInteriors.length) need(`interiors <swg-dir> ${dir} --retail-only`, `the furniture the client stood in its buildings' rooms is not written, or was written before what it reads, on ${wantInteriors.length} world${wantInteriors.length === 1 ? '' : 's'} (${wantInteriors.slice(0, 3).join(', ')}${wantInteriors.length > 3 ? ', ...' : ''}): the cantinas, starports and guild halls stand empty`);
  if (wantObjEffects) need(`objeffects <swg-dir> ${dir} --retail-only`, "a world's braziers, fountains, torches and lamps have no fire, spray or glow: the effects their client data hangs on them are not written (objeffects.json), or were written before the world, its fittings or its interiors");
  if (interiorSounds.length === 1) need(`sounds <swg-dir> ${dir} ${interiorSounds[0]} --retail-only`, `${interiorSounds[0]}'s placed sounds were written before its buildings' interior layout files: no band plays in its cantinas`);
  else if (interiorSounds.length) need(`sounds <swg-dir> ${dir} all --retail-only`, `${interiorSounds.length} worlds' placed sounds were written before their buildings' interior layout files (${interiorSounds.slice(0, 4).join(', ')}${interiorSounds.length > 4 ? ', ...' : ''}): no band plays in their cantinas`);
  // The placed sounds of worlds with earlier objects or holidays written before them (stateObjects.mjs): one run over every
  // planet where more than one asks, which converts the bank once.
  if (stateSounds.length === 1) need(`sounds <swg-dir> ${dir} ${stateSounds[0][0]} --retail-only`, stateSounds[0][1]);
  else if (stateSounds.length) need(`sounds <swg-dir> ${dir} all --retail-only`, `${stateSounds.length} worlds' placed sounds were written before their earlier objects and holidays were read in (${stateSounds.slice(0, 4).map(([w]) => w).join(', ')}${stateSounds.length > 4 ? ', ...' : ''})`);
  // One run converts every world's flora again (about two minutes for the lot).
  if (wantFloraCards.length) need(`flora <swg-dir> all ${dir} --retail-only`, `the flora on ${wantFloraCards.length} world${wantFloraCards.length === 1 ? '' : 's'} was converted before the leaf cards said what the client drew them as (blended or cut out, and their emissive) and before their pictures had the colour under their clear texels bled from the leaf, so far crowns thin and darken and the game guesses each card's class from its name (${wantFloraCards.slice(0, 3).join(', ')}${wantFloraCards.length > 3 ? ', ...' : ''})`);
  // The table every world reads its leaf card shaders from, beside the packs: written by the same run, so it is
  // asked for only once every world's flora is current and names a shader the table does not hold.
  if (!wantFloraCards.length && cardShaders.size) {
    const shared = readJson(join(dir, 'flora-cards.json'));
    const held = shared?.version === SHARED_CARDS_VERSION && shared.cards && typeof shared.cards === 'object' ? shared.cards : {};
    const lacking = [...cardShaders].filter((k) => !Object.prototype.hasOwnProperty.call(held, k));
    if (lacking.length) need(`flora <swg-dir> all ${dir} --retail-only`, `the table of every world's leaf card shaders (flora-cards.json) ${shared ? `lacks ${lacking.length} of them` : 'is not there'}, so a world's placed trees that wear a shader only another world plants are drawn as converted until a world that plants it has been visited`);
  }
  // One run writes every world's grass pictures, and converts no model (radial.mjs).
  if (wantRadial.length) need(`radial <swg-dir> ${dir} --retail-only`, wantRadial.length === 1 ? wantRadial[0] : `${wantRadial.length} worlds have no pictures for their grass and far tree cards, or pictures from another terrain (${wantRadial[0]}; ...)`);
  // The far ground's bakes (horizon.mjs), asked only once `HORIZON_STATUS_ASKS` is on (the wave that turns the rings on by
  // default): every offered world missing one, stale, or without the far tree cards' file, in one run.
  if (wantHorizon.length) need(`horizon ${dir} --only=${wantHorizon.join(',')}`, `${wantHorizon.length} world${wantHorizon.length === 1 ? ' has' : 's have'} no far-ground bake, a stale one, or none of its far tree cards (${wantHorizon.slice(0, 3).join(', ')}${wantHorizon.length > 3 ? ', ...' : ''})`);
  // One run writes every world's file, and needs no model converted again.
  if (wantFloraCollision.length) need(`floracollision <swg-dir> ${dir} --retail-only`, `the trees and rocks on ${wantFloraCollision.length} world${wantFloraCollision.length === 1 ? '' : 's'} are guessed cylinders, a wide tree solid across most of its canopy, instead of the trunks and rocks the client collided with (${wantFloraCollision.slice(0, 3).join(', ')}${wantFloraCollision.length > 3 ? ', ...' : ''})`);
  if (wantFittings) need(`fittings <swg-dir> ${dir} --retail-only`, "no world has the fittings the server stood on its buildings, or a world was converted again after they were written: no elevator panel by a lift, no bank terminal outside a bank, no sign over a cantina's door");
  const creatures = readJson(join(dir, 'creatures/manifest.json'));
  if (!creatures) {
    console.log('  creatures: none');
    need(`creatures <swg-dir> ${dir} --retail-only`, 'no creatures converted');
  } else {
    const have = new Set(creatures.creatures.map((c) => c.id));
    const missing = Object.keys(CREATURES).filter((id) => !have.has(id));
    console.log(`  creatures: ${have.size} (${[...have].join(', ')})${missing.length ? `; missing ${missing.join(', ')}` : ''}`);
    if (missing.length) need(`creatures <swg-dir> ${dir} --retail-only`, `creatures missing: ${missing.join(', ')}`);
    // Its own `if`: the creatures carried no material stamp before format 6, so an absent one reads as old.
    if ((creatures.materialFormat ?? 1) < MATERIAL_FORMAT) need(`creatures <swg-dir> ${dir} --retail-only`, `the creatures' models were ${MATERIAL_WHY}`);
    if ((creatures.mountsFormat ?? 0) < MOUNTS_FORMAT) need(`creatures <swg-dir> ${dir} --retail-only`, "a mount of the client's tables is not among them (the tulrus): converted before its template was told from another of the same name that draws nothing");
    // The mounts' saddles: hung on the creature's own saddle hardpoint, on the back where it is guessed, on its own rider point, or none in the tables.
    const saddles = saddleStatus(creatures.creatures, (f) => existsSync(join(dir, f)));
    console.log(`  saddles: ${saddles.onHardpoint} on the creature's own hardpoint, ${saddles.guessed} where the back is guessed, ${saddles.rider} on its own rider point, ${saddles.none} with none in the tables`);
    if (saddles.stale.length) need(`creatures <swg-dir> ${dir} --retail-only`, 'the mounts carry no saddles: converted before saddles were');
    if (saddles.missingFiles.length) need(`creatures <swg-dir> ${dir} --retail-only`, `saddle models missing: ${saddles.missingFiles.join(', ')}`);
  }
  const player = readJson(join(dir, 'player/manifest.json'));
  if (!player || !player.players?.length) {
    console.log('  player: none (the placeholder rig is used)');
    need(`player <swg-dir> ${dir} --retail-only`, 'no player character converted');
  } else {
    const p = player.players[0];
    const wear = p.wear?.length ? `${p.wear.length} wearables` : 'NO CLOTHES';
    const swims = p.clips.some((c) => /swim/i.test(c));
    console.log(`  player: ${p.id} (${p.template}), ${wear}, ${p.clips.length} clips${swims ? '' : ', NO SWIMMING CLIPS'}`);
    // The clips each posture and carry the game plays needs; a rig converted before they were listed lacks them.
    const POSTURE_CLIPS = [
      ['crouch', /^loop_crouched:speed[01]/],
      ['prone', /^loop_prone:speed[01]/],
      ['pistol', /^loop_pistol_(standing|combat)/],
      ['rifle', /^loop_rifle(_combat)?:speed/],
      ['prone blaster', /^loop_(pistol|rifle)_combat_prone/],
      ['combat stance', /^loop_combat_standing:speed/],
      ['kneel', /^loop_kneeling/],
      ['blaster shots', /^add_(pistol|rifle)_fire/],
    ];
    const lacking = (names) => POSTURE_CLIPS.filter(([, re]) => !names.some((c) => re.test(c))).map(([what]) => what);
    const playerLacks = lacking(p.clips);
    if (playerLacks.length) console.log(`  player clips missing: ${playerLacks.join(', ')}`);
    if (!Object.keys(p.jkaClips ?? {}).length) console.log('  player: no Jedi Academy clips (saber swings, jumps, rolls): add --jka=<jka-dir> to the player command, then re-run parts, clips-save and clips-apply');
    // The mood branches of the standing loop: `idle:<mood>` clips, with the values each carries in
    // `variants`. A pack converted before them has none and the body stands the same whatever
    // mood is set, which is a thing to say rather than a thing to leave the owner to notice.
    // `moods: false` in the manifest is --no-moods: the owner weighed the 5 MB against the pose
    // and left them out, which is an answer and not a gap, so nothing is asked for again.
    const moodClips = (names) => names.filter((c) => MOOD_CLIP.test(c));
    const playerMoods = moodClips(p.clips);
    const playerNoMoods = p.moods === false;
    if (playerNoMoods) console.log('  player: moods left out on purpose (--no-moods); the body stands the same whatever mood is set');
    else if (!playerMoods.length) console.log('  player: no mood branches (the body stands the same whatever mood is set)');
    else console.log(`  player moods: ${playerMoods.length} branches over ${moodValues(p.variants, playerMoods)} values`);
    // The bundle itself, which is what carries the Jedi Academy clips onto every rig the conversion
    // writes: the parts rig through clips-apply, and each playable species through the species
    // command, which reads it directly. It is asked for here rather than only beside the parts rig
    // (below), because `status` cannot see the parts rig on the round the player pack first appears
    // and the bundle is what everything downstream waits on.
    const jkaBundle = join(dir, 'player', 'jka.clips');
    if (Object.keys(p.jkaClips ?? {}).length && !existsSync(jkaBundle)) {
      need(`clips-save ${join(dir, p.file)} ${jkaBundle} --only=BOTH_`, 'the player pack has Jedi Academy clips and no bundle to carry them to the rigs');
    }
    if (!p.wear?.length) need(`player <swg-dir> ${dir} --retail-only`, 'the player has no clothes');
    else if (!swims) need(`player <swg-dir> ${dir} --retail-only`, 'the player lacks the swimming clips');
    else if (playerLacks.length) need(`player <swg-dir> ${dir} --retail-only${p.jkaClips ? ' --jka=<jka-dir>' : ''}`, `the player lacks the ${playerLacks.join(', ')} clips`);
    else if (!playerMoods.length && !playerNoMoods) need(`player <swg-dir> ${dir} --retail-only${p.jkaClips ? ' --jka=<jka-dir>' : ''}`, 'the player has no mood branches: converted before the moods');
    // Its own `if`, and two ways: the entry's stamp, which `player` never wrote before format 6 (so an
    // absent one reads as old), and a thing only the new conversion makes, read off the model itself --
    // the hole that left the saber clips and the aimed poses unconverted for months.
    if ((p.materialFormat ?? 1) < MATERIAL_FORMAT || glbsCurrent([join(dir, p.file)]) === false) need(`player <swg-dir> ${dir} --retail-only${p.jkaClips ? ' --jka=<jka-dir>' : ''}`, `the player's model was ${MATERIAL_WHY}`);
    // The parts pack the game prefers: it must carry the named locomotion clips, and the Jedi Academy clips travel to it by bundle.
    const partsFile = join(dir, 'characters', p.id, 'parts.json');
    const partsManifest = readJson(partsFile);
    if (partsManifest) {
      const clipNames = new Set([...(partsManifest.clips ?? []), ...Object.keys(partsManifest.clipSpeeds ?? {}), ...Object.keys(partsManifest.jkaClips ?? {})]);
      const walks = clipNames.has('walk') && clipNames.has('run') && clipNames.has('idle');
      const jkaCount = Object.keys(partsManifest.jkaClips ?? {}).length;
      const playerJka = Object.keys(p.jkaClips ?? {}).length;
      console.log(`  parts: ${partsManifest.parts?.length ?? 0} parts, rig ${partsManifest.rig?.clips ?? '?'} clips${walks ? '' : ', NO WALK/RUN/IDLE CLIPS (the game falls back to the single model)'}${jkaCount ? `, ${jkaCount} Jedi Academy clips` : ''}`);
      if (!walks && !partsManifest.clips) console.log('  (an older parts.json does not list its clips; re-run parts to be sure)');
      if (!walks) need(`parts <swg-dir> ${dir} --retail-only`, 'the parts rig lacks the named idle, walk and run clips');
      // The stamp parts.json never had, and the thing only the new conversion makes, as for the player.
      const partFiles = (partsManifest.parts ?? []).map((x) => join(dir, 'characters', p.id, x.file));
      if ((partsManifest.materialFormat ?? 1) < MATERIAL_FORMAT || glbsCurrent(partFiles) === false) need(`parts <swg-dir> ${dir} --retail-only`, `the parts pack's models were ${MATERIAL_WHY}`);
      const partsLacks = lacking([...clipNames]);
      if (partsLacks.length) {
        console.log(`  parts clips missing: ${partsLacks.join(', ')} (the game plays the parts rig, so the player's clips do not reach it until parts is rerun)`);
        need(`parts <swg-dir> ${dir} --retail-only`, `the parts rig lacks the ${partsLacks.join(', ')} clips`);
      }
      if (playerJka && jkaCount < playerJka) need(`clips-save ${join(dir, p.file)} ${join(dir, 'player', 'jka.clips')} --only=BOTH_ && clips-apply ${join(dir, 'characters', p.id, 'rig.glb')} ${join(dir, 'player', 'jka.clips')}`, `the parts rig has ${jkaCount} of the player's ${playerJka} Jedi Academy clips`);
      // The parts rig is what the game plays, so a mood the player pack has and it has not is a
      // mood nobody ever sees.
      const partsMoods = moodClips([...clipNames]);
      if (partsManifest.moods === false) console.log('  parts: moods left out on purpose (--no-moods)');
      else if (!partsMoods.length) {
        console.log('  parts: no mood branches (the game plays the parts rig, so the player pack\'s moods do not reach it until parts is rerun)');
        need(`parts <swg-dir> ${dir} --retail-only`, 'the parts rig has no mood branches');
      } else console.log(`  parts moods: ${partsMoods.length} branches over ${moodValues(partsManifest.variants, partsMoods)} values`);
    }
  }
  // Every prop and every piece of furniture in the game, which is what a player puts down.
  const propsPack = readJson(join(dir, 'props/manifest.json'));
  if (!propsPack) {
    console.log('  props: none (nothing can be placed but a building from a deed)');
    need(`props <swg-dir> ${dir} --retail-only`, 'no props converted: the Props tab has nothing in it');
  } else {
    const P = propCountsOf(propsPack);
    console.log(`  props: ${P.props} in ${P.models} models over ${P.groups} groups (${P.named} named, ${P.iconed} with a picture, ${P.skeletal} skeletal stood still, ${P.ours} of ours)`);
    if ((propsPack.version ?? 0) !== PROPS_PACK_VERSION) need(`props <swg-dir> ${dir} --retail-only`, 'the props pack is an older shape than this build reads');
    else if ((propsPack.materialFormat ?? 1) < MATERIAL_FORMAT) need(`props <swg-dir> ${dir} --retail-only`, `the props' models were ${MATERIAL_WHY}`);
    // The skeletal props (props.mjs `PROPS_SKELETAL_FORMAT`): a pack without the mark left every skeletal template out.
    if ((propsPack.skeletalFormat ?? 0) < PROPS_SKELETAL_FORMAT) need(`props <swg-dir> ${dir} --retail-only`, 'the skeletal props (creature statues, armour lying about, beast trophies) were left out: converted before they could be stood still');
    // The things the client's interior layout files stand outside the three roots (props.mjs `PROPS_INTERIOR_FORMAT`): its
    // own `if`, since a pack without the mark leaves a building's furniture with no model for them.
    if ((propsPack.interiorFormat ?? 0) < PROPS_INTERIOR_FORMAT) need(`props <swg-dir> ${dir} --retail-only`, "the things the client's interior layout files stand outside the props' own folders (Kashyyyk's cave columns, Endor's lake rails, armour on display) have no models: converted before the buildings' own furniture was read");
    if ((propsPack.looksFormat ?? 0) < PROPS_LOOKS_FORMAT) need(`props <swg-dir> ${dir} --retail-only`, 'the ship models for a hangar stand in bare grey without their paint, or six of them are still drawn as other ships (the TIE advanced as the aggressor)');
    if (objEffectsStale(join(dir, 'props'), ['manifest.json'])) need(`objeffects <swg-dir> ${dir} --retail-only`, 'a brazier or a fountain put down from the Props tab has no fire or spray (props/objeffects.json)');
  }
  // The only music in this game is the music players make, and it is the one pack that was reported
  // nowhere: without it an instrument offers its songs and plays nothing at all, and nothing ever
  // said so, so a machine converted from the launcher had silent bands for as long as it existed.
  const musicPack = readJson(join(dir, 'music/music.json'));
  if (!musicPack) {
    console.log('  music: none (an instrument in hand offers its songs and plays nothing)');
    need(`music <swg-dir> ${dir} --retail-only`, 'no player music converted: holding an instrument plays nothing');
  } else {
    const c = musicPack.counts ?? {};
    console.log(`  music: ${c.songs ?? musicPack.songs?.length ?? 0} songs over ${c.stems ?? 0} instrument tracks, ${c.parts ?? 0} parts, ${c.full ?? 0} with every track; ${Object.keys(musicPack.instruments ?? {}).length} instruments placed`);
    if ((musicPack.version ?? 0) !== MUSIC_PACK_VERSION) need(`music <swg-dir> ${dir} --retail-only`, 'the music pack is an older shape than this build reads');
  }
  const weapons = readJson(join(dir, 'weapons/manifest.json'));
  if (!weapons) {
    console.log('  weapons: none (the placeholder saber and rifle are used)');
    need(`weapons <swg-dir> ${dir} --retail-only`, 'no weapons converted for the rack (I in game, the Weapons tab)');
  } else {
    if ((weapons.materialFormat ?? 1) < MATERIAL_FORMAT) need(`weapons <swg-dir> ${dir} --retail-only`, `the rack's models were ${MATERIAL_WHY}`);
    const items = itemPackStatus(weapons.weapons);
    // A weapon effect's sounds: the older packs kept one sound for the muzzle and one for a hit on a
    // creature, and nothing for the other four surfaces, the eight misses or the ricochet. A pack that
    // kept them all writes `hit` as the five columns rather than as one name.
    const withFx = (weapons.weapons ?? []).filter((w) => w.fx?.sounds);
    const perSurface = withFx.filter((w) => w.fx.sounds.hit && typeof w.fx.sounds.hit === 'object' && !Array.isArray(w.fx.sounds.hit)).length;
    console.log(`  weapons: ${weapons.weapons?.length ?? 0} on the rack, ${weapons.skipped?.length ?? 0} left out; ${items.named} named, ${items.slotted} with slots, ${items.iconed} icons, ${perSurface} of ${withFx.length} with every sound their effect names`);
    if (items.missingKeys) need(`weapons <swg-dir> ${dir} --retail-only`, 'the weapons carry no names, slots or icons (the backpack needs them)');
    else if (withFx.length && !perSurface) need(`weapons <swg-dir> ${dir} --retail-only`, 'the weapons keep one sound per effect (a bolt into water, into the ground or into nothing falls back on the plain blaster)');
    // The effects beyond the guns' own rows: the held triggers' beams and the burn a body wears when
    // it has been set alight. Every one of them is in the retail archives, so anything missing is a
    // rerun away and this asks rather than fails. One ask names all of them: the burn used to have a
    // branch of its own that swallowed the others, so a pack short of the ice beam as well was never
    // told about it until the burn was mended.
    const fx = extraEffectsStatus(weapons.effects);
    console.log(`  weapon effects: ${fx.line}`);
    if (fx.missing.length) {
      const alight = fx.missing.includes('onfire') ? '; a body set alight is drawn with no fire at all until it is there' : '';
      need(`weapons <swg-dir> ${dir} --retail-only`, `the pack has no ${fx.missing.join(', ')} effect${fx.missing.length > 1 ? 's' : ''}${alight}`);
    }
    if ((weapons.hungFormat ?? 0) < HUNG_EFFECTS_FORMAT) need(`weapons <swg-dir> ${dir} --retail-only`, "a weapon's model was converted without the effect it hangs on itself (the sparks round the MagnaGuard's electrostaff)");
    // The Force's own effects travel in the same pack. A pack converted before them has no `powers`
    // block at all and every power throws the same spark; an older block is asked for again too.
    const force = forcePowersStatus(weapons.powers);
    console.log(`  the Force: ${force.line}`);
    if (!force.has) need(`weapons <swg-dir> ${dir} --retail-only`, 'the Force powers have none of the game\'s own effects (every power throws the same spark)');
    else if (force.old) need(`weapons <swg-dir> ${dir} --retail-only`, 'the Force powers were converted before the beams and the sounds were written');
    // The ribbons the entertainers' sticks and the glow sticks trail: carried by their particles and
    // failed as particle effects until swoosh.mjs read them, so a pack from before has the stick and no
    // ribbon on it.
    const ribbons = swooshStatus(join(dir, 'weapons', 'particles'), { readdirSync, readFileSync, existsSync });
    if (ribbons.ribbons) console.log(`  ribbons: ${ribbons.ribbons - ribbons.missing} of the ${ribbons.ribbons} that ${ribbons.carriers} held effects trail`);
    if (ribbons.missing) need(`weapons <swg-dir> ${dir} --retail-only`, `${ribbons.missing} ribbons the entertainers' sticks trail were never converted (the stick shows, the ribbon does not)`);
  }
  // The wardrobe folders (optional, as the README says): what the backpack can show of each; the to-do comes from
  // the same table the mobiles block uses, so the two can never ask for different commands.
  const wardrobeRoot = join(dir, 'wardrobe');
  if (existsSync(wardrobeRoot)) {
    for (const folder of readdirSync(wardrobeRoot).sort()) {
      let wardrobe = null;
      try {
        wardrobe = readJson(join(wardrobeRoot, folder, 'wardrobe.json'));
      } catch {
        wardrobe = null;
      }
      if (!wardrobe) continue;
      const items = itemPackStatus(wardrobe.items);
      const list = Array.isArray(wardrobe.items) ? wardrobe.items : [];
      const dyedPieces = list.filter((i) => i?.colour === 'dye').length;
      const hairPictured = list.filter((i) => i?.kind === 'hair' && i.icon).length;
      console.log(`  wardrobe ${folder}: ${items.items} items (${items.named} named, ${items.slotted} with slots, ${items.iconed} icons, ${items.fitted} with species rules, ${items.cut} with cuts for other species, ${items.unseen} worn unseen, ${dyedPieces} dyed, ${hairPictured} hairstyles pictured)`);
      if (items.missingKeys && folder in M.WARDROBE_RUNS) need(`wardrobe <swg-dir> ${dir} --retail-only${M.WARDROBE_RUNS[folder]}`, `wardrobe/${folder} has no item names, slots or icons (the backpack needs them)`);
      // A wardrobe converted before a baked shader carried its surface fields has no gloss maps and
      // draws its glass as a cut-out. It stamped nothing at all until now, so an old one reads as
      // format 1 and is asked for once.
      else if ((wardrobe.materialFormat ?? 1) < MATERIAL_FORMAT && folder in M.WARDROBE_RUNS) need(`wardrobe <swg-dir> ${dir} --retail-only${M.WARDROBE_RUNS[folder]}`, `wardrobe/${folder} was ${MATERIAL_WHY}`);
      // The colours and the hair pictures (dye.mjs), each reason its own ask and none chained to the ones
      // above, so a stamp an earlier check is satisfied by can never hide them: the dye's stamp, a dyed
      // garment the run must have made (a stamp from a broken run cannot pass for one), and the hairstyles'
      // pictures. `need` gathers every reason under the folder's one command.
      // The other species' own cuts (items.mjs) are asked for in the same way.
      if (folder in M.WARDROBE_RUNS) for (const why of [...wardrobeColourStatus(wardrobe), wardrobeCutStatus(wardrobe, folder)]) if (why) need(`wardrobe <swg-dir> ${dir} --retail-only${M.WARDROBE_RUNS[folder]}`, `wardrobe/${folder} ${why}`);
    }
  }
  const speciesIndex = readJson(join(dir, 'characters/index.json'));
  if (speciesIndex?.species?.length) {
    console.log(`  species: ${speciesIndex.species.map((sp) => `${sp.id} (${sp.morphs.length} sliders, ${sp.variables.length} variables${sp.jkaClips ? '' : ', NO Jedi Academy clips'})`).join(', ')}`);
    // A species rig takes its saber swings, jumps and rolls from the bundle, and the species command
    // carries on with a word when the bundle is not there yet -- which is what a first conversion
    // does, since the bundle is made after the player pack. Nothing ever asked for the species
    // again, so a conversion could report itself complete with the saber moves on the one rig
    // clips-apply writes and on no other, which is how a whole install can end up silently unable
    // to swing. The bundle on disk is the question and not the player pack's own count: a player
    // pack re-run without --jka carries none of its own while the rigs already have theirs.
    // Each rig's own parts.json and not the index's copy of the count: the index is written by the
    // species run and never again, so a rig that got its clips afterwards (which is exactly what
    // clips-apply does to the parts rig) still reads as having none there.
    const withoutJka = existsSync(join(dir, 'player', 'jka.clips'))
      ? speciesIndex.species.filter((sp) => !Object.keys(readJson(join(dir, 'characters', sp.id, 'parts.json'))?.jkaClips ?? {}).length)
      : [];
    if (withoutJka.length) {
      const names = withoutJka.slice(0, 4).map((sp) => sp.id).join(', ');
      need(`species <swg-dir> ${dir} --retail-only`, `${withoutJka.length} of the ${speciesIndex.species.length} playable species have no Jedi Academy clips (no saber swings, jumps or rolls): ${names}${withoutJka.length > 4 ? ' and more' : ''}`);
    }
    // And the aimed blaster poses, which are the same shape of hole from the other end. The
    // direction selector's tag was read wrong for years, so every standing and kneeling *aimed*
    // stance was dropped on the way out of the archives; the prone ones survived, because no
    // direction selector stands over them, which is why looking for "aimed" alone finds twelve
    // clips and proves nothing. `player`, `parts` and `species` keep **no format stamp at all**,
    // so unlike the mobiles pack there is nothing for `status` to compare and nothing would ever
    // ask for these again. And the game does not complain: it asks for the pose by pattern and
    // falls back on the last frame of a transition, which reads as a body that freezes rather
    // than one that is missing an animation.
    const aimedStanding = (m) => {
      const names = [...(m?.clips ?? []), ...Object.keys(m?.clipSpeeds ?? {})];
      return names.some((c) => /^loop_\w*combat_standing_aimed(:|$)/.test(c));
    };
    // And the material format, which `species` never stamped either: every rig's own parts.json and the
    // first of its models with a textured material, each read off the pack itself, plus the index.
    const oldMaterials = speciesIndex.species.filter((sp) => {
      const m = readJson(join(dir, 'characters', sp.id, 'parts.json'));
      return !m || (m.materialFormat ?? 1) < MATERIAL_FORMAT || glbsCurrent((m.parts ?? []).map((x) => join(dir, 'characters', sp.id, x.file))) === false;
    });
    if (oldMaterials.length || (speciesIndex.materialFormat ?? 1) < MATERIAL_FORMAT) {
      const names = oldMaterials.slice(0, 4).map((sp) => sp.id).join(', ');
      need(`species <swg-dir> ${dir} --retail-only`, `${oldMaterials.length || speciesIndex.species.length} of the ${speciesIndex.species.length} species packs' models were ${MATERIAL_WHY}${names ? ` (${names}${oldMaterials.length > 4 ? ' and more' : ''})` : ''}`);
    }
    const withoutAimed = speciesIndex.species.filter((sp) => !aimedStanding(readJson(join(dir, 'characters', sp.id, 'parts.json'))));
    if (withoutAimed.length) {
      const names = withoutAimed.slice(0, 4).map((sp) => sp.id).join(', ');
      need(`player <swg-dir> ${dir} --retail-only --jka=<jka-dir> && parts <swg-dir> ${dir} --retail-only && clips-save ${join(dir, 'player', 'human_male.glb')} ${join(dir, 'player', 'jka.clips')} --only=BOTH_ && clips-apply ${join(dir, 'characters', 'human_male', 'rig.glb')} ${join(dir, 'player', 'jka.clips')} && species <swg-dir> ${dir} --retail-only`, `${withoutAimed.length} of the ${speciesIndex.species.length} species rigs have no aimed blaster pose (a body with a gun up freezes on a transition instead): ${names}${withoutAimed.length > 4 ? ' and more' : ''}`);
    }
    // And the eye films (`EYE_FILM` in surface.mjs), the same hole a third time: a Trandoshan's eyelid or a Mon
    // Calamari's eye shine written as a cut-out drew a pale opaque cap over the eye or nothing at all. Read off
    // each rig's own models, by the material the converter names for its shader.
    const filmCut = speciesIndex.species.filter((sp) => {
      const m = readJson(join(dir, 'characters', sp.id, 'parts.json'));
      return (m?.parts ?? []).some((x) => (glbJsonOnly(join(dir, 'characters', sp.id, x.file))?.materials ?? []).some((mat) => EYE_FILM.test(mat.name ?? '') && mat.alphaMode !== 'BLEND'));
    });
    if (filmCut.length) {
      const only = [...new Set(filmCut.map((sp) => sp.id.replace(/_(male|female)$/, '')))].join(',');
      need(`species <swg-dir> ${dir} --retail-only --only=${only}`, `${filmCut.map((sp) => sp.id).join(', ')}: the film over the eyes is drawn as a cut-out (converted before eye films were blended)`);
    }
  } else need(`species <swg-dir> ${dir} --retail-only`, 'no species index: only the one character can be played');
  // The creator's own table, beside the index: its own `if`, so nothing above can hide it. It carries a
  // format stamp and a named row, which is the check `player`, `parts` and `species` never had.
  if (speciesIndex?.species?.length) {
    const creator = customizationStatus(readJson(join(dir, ...CUSTOMIZATION_FILE.split('/'))));
    console.log(`  ${creator.line}`);
    if (creator.why) need(`customization <swg-dir> ${dir} --retail-only`, creator.why);
  }
  // Progress's challenge table, which the same command writes beside the creator's: an `if` of its own, outside
  // the species gate, since a fight is read against it whatever has been converted. It is asked for when it is
  // missing or not of its format, and never when it says the archives had none.
  const levels = levelsStatus(readJson(join(dir, ...LEVELS_FILE.split('/'))));
  console.log(`  ${levels.line}`);
  if (levels.why) need(`customization <swg-dir> ${dir} --retail-only`, levels.why);
  const ships = readJson(join(dir, 'ships/manifest.json'));
  if (!ships) need(`ships <swg-dir> ${dir} --retail-only`, 'no ships converted for the garage (B in game, at the bottom)');
  else {
    // What hangs on the ships, decided per ship (a ship converted before has no `chassis`), so neither a
    // --match run nor a hand-merged manifest can hide an old one.
    const parts = assemblyStatus(ships);
    // The loadouts and paint (components.json, customize.json and each ship's `fit`), and the astromechs
    // the ships command links from the mobiles pack.
    let comps = null;
    try {
      comps = readJson(join(dir, 'ships/components.json'));
    } catch {
      comps = null;
    }
    const fits = fitStatus(ships, comps);
    const astromechModels = existsSync(join(dir, 'mobiles/models/astromech_r2.glb'));
    const droidNote = !fits.astromechs && comps && !astromechModels ? ' (the mobiles pack has no astromech models: run this command again after the mobiles)' : '';
    // The NPC ships and space combat (combat.json, written by the same command).
    let combatFile = null;
    try {
      combatFile = readJson(join(dir, 'ships/combat.json'));
    } catch {
      combatFile = null;
    }
    const combat = combatStatus(combatFile);
    console.log(`  ships: ${ships.ships.length} ships, ${ships.ships.filter((sh) => sh.interior && !sh.interior.failed).length} with an interior, ${ships.skipped.length} left out; ${parts.hung} parts hung, ${parts.winged} with wings that open; loadouts for ${fits.fitted}, paint on ${fits.painted}, ${fits.astromechs} astromechs${droidNote}; ${combat.clause}`);
    if (parts.old) need(`ships <swg-dir> ${dir} --retail-only`, `${parts.old} ships' parts do not ride their wings (converted before wings and attachments were assembled)`);
    if (fits.old || !comps || !existsSync(join(dir, 'ships/customize.json'))) need(`ships <swg-dir> ${dir} --retail-only`, 'the ships have no loadouts or paint (converted before ship customization)');
    else if (!fits.astromechs && astromechModels) need(`ships <swg-dir> ${dir} --retail-only`, 'the astromechs were converted after the ships; the ships command links them');
    if (combat.stale) need(`ships <swg-dir> ${dir} --retail-only`, combat.why);
    // The NPC-only hulls and the End of War's ships (npcships.mjs `NPC_HULLS_FORMAT`): a pack without the mark has none.
    if ((ships.npcHulls ?? 0) < NPC_HULLS_FORMAT) need(`ships <swg-dir> ${dir} --retail-only`, 'the NPC types with no player hull (the gunboats, freighters, transports, pods) and the End of War ships have no hulls: converted before the NPC-only hulls');
    // A hull whose interior layout file was read as an appearance (`interiorLayoutFileName` naming an `.ilf`): its rooms
    // stood empty and its interior said it failed. Its own `if`.
    const unfurnished = ships.ships.filter((sh) => sh.interior?.failed && /\.ilf$/i.test(String(sh.interior.pob ?? '')));
    if (unfurnished.length) need(`ships <swg-dir> ${dir} --retail-only`, `${unfurnished.map((sh) => sh.id).join(', ')} read ${unfurnished.length === 1 ? 'its' : 'their'} interior layout file as an appearance: the rooms stand without the passenger chairs the client stood in them`);
    const hatchless = shipsWithoutHatches(ships.ships, readHatches());
    if (hatchless.length) need(`ships <swg-dir> ${dir} --retail-only`, `${hatchless.join(', ')} ${hatchless.length === 1 ? 'has' : 'have'} no escape hatch in the rooms: converted before the hatches were read`);
    const chairless = shipsWithoutChairs(ships.ships, readChairs());
    if (chairless.length) need(`ships <swg-dir> ${dir} --retail-only`, `${chairless.join(', ')} ${chairless.length === 1 ? 'has' : 'have'} no pilot's chair in the rooms, and the pilot stands where the game guesses: converted before the chairs were read`);
    // The rooms' walkable floors, on the hulls that have rooms at all.
    const roomy = (ships.models ?? []).filter((m) => m.cells && m.cells.length);
    const shipFloors = readJson(join(dir, 'ships/floors.json'));
    const shipFloorsRead = shipFloors?.models && shipFloors.version === FLOOR_PACK_VERSION ? shipFloors : null;
    const floored = shipFloorsRead ? roomy.filter((m) => shipFloorsRead.models[m.id]).length : 0;
    const floorless = shipFloorsRead ? roomy.filter((m) => shipFloorsRead.models[m.id] && !Object.keys(shipFloorsRead.models[m.id]).length).length : 0;
    const shipGraphOnly = !!shipFloorsRead && shipFloorsRead.mesh === false;
    if (roomy.length) console.log(`     rooms' floors: ${floored}/${roomy.length} hulls${shipGraphOnly ? ', GRAPHS ONLY (no walkable meshes)' : ''}${floorless ? `, ${floorless} with none in the archives` : ''}`);
    if (roomy.length && floored < roomy.length) need(`ships <swg-dir> ${dir} --retail-only`, `${roomy.length - floored} hull(s) with rooms have no walkable floors`);
    else if (roomy.length && shipGraphOnly) need(`ships <swg-dir> ${dir} --retail-only`, "the ships' rooms were converted with --floors-graph-only: path graphs, no walkable meshes");
  }
  if (ships && (ships.materialFormat ?? 1) < MATERIAL_FORMAT) need(`ships <swg-dir> ${dir} --retail-only`, `ships' models were ${MATERIAL_WHY}`);
  const gallery = readJson(join(dir, 'gallery/manifest.json'));
  // The gallery was the development world and was never asked for, which left every launcher with an
  // empty Housing tab: the buildings a player puts down are the gallery's models, and the deeds below
  // are asked for only once it exists. So it is asked for like any other pack now (the owner's call).
  // The gallery's own buildings' furniture (`interiors`), which a building of the gallery the world editor puts down
  // stands by its template: an `if` of its own.
  const galleryInteriors = gallery && existsSync(join(dir, 'gallery', 'gallery.json')) ? interiorsStale(join(dir, 'gallery'), dir) : null;
  if (galleryInteriors) need(`interiors <swg-dir> ${dir} --retail-only`, `the gallery's buildings' furniture is not written, or was written before what it reads (${galleryInteriors}): a building of the gallery put down by the world editor stands empty`);
  // The models that hold a surface the way an older reading left it: the packs that are no world beside every world, one run
  // for all of them, and before the made levels', which it writes into.
  for (const p of SURFACE_PACKS) if (surfacesBehind(p === 'gallery' ? gallery : p === 'props' ? propsPack : p === 'weapons' ? weapons : readJson(join(dir, p, 'manifest.json')), MATERIAL_FORMAT)) wantSurfaces.push(p);
  if (wantSurfaces.length) need(`surfaces <swg-dir> ${dir} --retail-only`, `${wantSurfaces.length} pack${wantSurfaces.length === 1 ? ' was' : 's were'} converted before the ivy, moss and dirt laid over a surface were drawn, and may hold table tops and windscreens cut out of their glass (${wantSurfaces.slice(0, 4).join(', ')}${wantSurfaces.length > 4 ? ', ...' : ''}): only the models that wear one are converted again`);
  // The levels made for the models the client gave none (`lods`): the gallery's beside every world's, one run for all of
  // them, which reads no archive and so takes no <swg-dir>.
  const galleryMadeLods = gallery ? madeLodsAsk(join(dir, 'gallery'), gallery, 'the gallery') : null;
  if (galleryMadeLods) wantMadeLods.push(galleryMadeLods);
  if (wantMadeLods.length) need(`lods ${dir}`, wantMadeLods.length === 1 ? wantMadeLods[0] : `${wantMadeLods.length} packs' models with no levels of their own have none made, or have changed since (${wantMadeLods.slice(0, 2).join('; ')}${wantMadeLods.length > 2 ? '; ...' : ''})`);
  if (!gallery) need(`gallery <swg-dir> ${dir} --retail-only`, 'no gallery pack: the Housing tab has no buildings to put down, since every house is one of its models');
  else if ((gallery.materialFormat ?? 1) < MATERIAL_FORMAT) need(`gallery <swg-dir> ${dir} --retail-only`, `the gallery's models were ${MATERIAL_WHY}`);
  else if ((gallery.lodFormat ?? 0) < LOD_FORMAT) need(`gallery <swg-dir> ${dir} --retail-only`, (gallery.lodFormat ?? 0) < 1 ? "the gallery's models were converted before the client's own detail levels" : "the gallery's models carry detail levels the game can never draw or that stand somewhere else than the model");
  else {
    // A named product rather than a format: every skinned pod racer's mesh carries the game's own seat point, so a
    // gallery whose pods list none was converted before the hardpoints were kept, and each pilot sits on the joint.
    const pods = podSeatStatus(gallery.categories?.layout);
    const podsStale = pods.pods && !pods.seated;
    if (podsStale) need(`gallery <swg-dir> ${dir} --retail-only`, `the gallery's ${pods.pods} skinned pod racers were converted without the game's own seat point (player, on the cockpit's joint), so each pilot sits on the cockpit's joint instead`);
    // The vehicles' paint (a speeder's colours): its own `if`, asking for the vehicles alone unless the whole
    // gallery is asked for above, which builds them too.
    const vehiclePaint = galleryPaintStatus(gallery, readJson(join(dir, 'gallery/gallery.json')));
    console.log(`  gallery: ${vehiclePaint.vehicles} vehicles, ${vehiclePaint.painted} models whose colours a player can change${vehiclePaint.stale ? ' (converted before a speeder could be painted)' : ''}`);
    if (vehiclePaint.stale) need(podsStale ? `gallery <swg-dir> ${dir} --retail-only` : `gallery <swg-dir> ${dir} --only=vehicles --retail-only`, vehiclePaint.why);
    // Sebulba's pod, a named product looked for and never a stamp: its own `if`, asked for while the gallery lists
    // Anakin's pod (which lives in the same archive) and not Sebulba's (gallery.mjs `sebulbaStatus`).
    const sebulba = sebulbaStatus(readJson(join(dir, 'gallery/gallery.json')));
    if (sebulba.stale && !podsStale && !vehiclePaint.stale) need(`gallery <swg-dir> ${dir} --only=vehicles --retail-only`, sebulba.why);
    // The bodies the client's own table names (vehicleBody.mjs), its own `if` in the same way.
    const bodies = galleryBodyStatus(gallery, readJson(join(dir, 'gallery/gallery.json')));
    if (bodies.stale) need(podsStale ? `gallery <swg-dir> ${dir} --retail-only` : `gallery <swg-dir> ${dir} --only=vehicles --retail-only`, bodies.why);
    // The houses and buildings of ours (oursEntries.mjs), a section of their own, its own `if` in the same way. The
    // buildings lie in the older archives, so it is asked whatever the late stamp says.
    const oursWhy = oursAsk(gallery.ours ?? null, null, oursTable(), 'gallery', () => false);
    if (oursWhy) need(podsStale ? `gallery <swg-dir> ${dir} --retail-only` : `gallery <swg-dir> ${dir} --only=ours --retail-only`, `gallery/manifest.json was ${oursWhy}`);
  }
  // The deeds a player buys a building with, which was the other pack nothing reported: without it
  // the Housing tab is empty and no building can be put down at all. It checks each deed against the
  // gallery's models, so it is asked for after the gallery and never before one exists. What each
  // deed makes comes from the Core3 reference the converter carries, so nobody needs the emulator.
  if (gallery) {
    const deedPack = readJson(join(dir, 'deeds.json'));
    if (!deedPack) {
      console.log('  deeds: none (the Housing tab is empty and no building can be put down)');
      need(`deeds <swg-dir> ${dir} --retail-only`, 'no deeds converted: the Housing tab is empty');
    } else {
      const rows = deedPack.deeds ?? [];
      const withModel = rows.filter((d) => d.model).length;
      console.log(`  deeds: ${rows.length} buildings a player can buy, ${withModel} with a model this game draws`);
      if ((deedPack.version ?? 0) !== DEED_PACK_VERSION) need(`deeds <swg-dir> ${dir} --retail-only`, 'the deeds were written in an older shape than this build reads');
      // The houses of ours (oursEntries.mjs), each a deed over the gallery's model of it. Asked once whatever the late
      // stamp says: a run stamps what it found, so an install without the house's file is not asked again.
      const oursWhy = oursAsk(deedPack.ours ?? null, null, oursTable(), 'deeds', () => false);
      if (oursWhy) need(`deeds <swg-dir> ${dir} --retail-only`, `deeds.json was ${oursWhy}`);
    }
  }
  // The permanent placements this build ships (`public/placements/`): which packs their rows need that this
  // install has not got. Said, never asked for: nothing about a file somebody wrote is a reason to convert.
  for (const line of placementPackLines(placementRows(placementsFolder()), dir, readJson)) console.log(line);
  // The doors in the buildings' doorways (`doors`): a table per pack beside its manifest and the door
  // models in one shared folder. Asked for again whenever a world or the gallery was converted after
  // its table was written (the table is built from that layout's models), or a table names a door
  // model the shared folder has not got. One run writes every pack, after the snapshot and the gallery.
  {
    const doorModels = readJson(join(dir, 'doors', 'manifest.json'));
    const doorIds = doorModels?.version === DOORS_PACK_VERSION ? new Set((doorModels.categories?.doors ?? []).map((d) => d.id)) : new Set();
    const stale = [];
    let doorCount = 0;
    let doorPacks = 0;
    for (const name of [...GAME_PLANETS, 'gallery']) {
      const packDir = join(dir, name);
      const manifest = readJson(join(packDir, 'manifest.json'));
      if (!manifest || !Object.values(manifest.categories ?? {}).flat().some((d) => d?.cells && /\.pob$/i.test(d.source ?? ''))) continue;
      const file = join(packDir, 'doors.json');
      const table = readJson(file);
      const layoutFile = join(packDir, 'layout.json');
      const why = doorsStale(table, { tableMtime: existsSync(file) ? statSync(file).mtimeMs : 0, manifestMtime: existsSync(layoutFile) ? statSync(layoutFile).mtimeMs : 0, models: doorIds });
      if (why) stale.push(`${name} (${why})`);
      else {
        doorPacks++;
        for (const rows of Object.values(table.models)) doorCount += rows.length;
      }
    }
    if (doorPacks) console.log(`  doors: ${doorCount} over ${doorPacks} packs, ${doorIds.size} door models`);
    // The door models are models like any other: converted before the current material format, they are
    // asked for again, as the snapshot's, the props', the weapons' and the ships' are.
    if (doorModels && (doorModels.materialFormat ?? 1) < MATERIAL_FORMAT) need(`doors <swg-dir> ${dir} --retail-only`, `the door models were ${MATERIAL_WHY}`);
    else if (stale.length) need(`doors <swg-dir> ${dir} --retail-only`, `the buildings on ${stale.length} pack${stale.length === 1 ? '' : 's'} have no doors in their doorways, or were converted again after their doors were written (${stale.slice(0, 3).join(', ')}${stale.length > 3 ? ', ...' : ''})`);
  }
  // The simple outlines ships and speeders meet walls with (`shapes`), over the ships, the gallery's own vehicles and what is as
  // big in a space zone.
  {
    const why = hullShapesWant(dir);
    if (why) need(`shapes ${dir}`, why);
  }
  const readQuiet = (file) => {
    try {
      return readJson(file);
    } catch {
      return null;
    }
  };
  // The space zones, one line each (stations, scenery, objects, hyperspace points, arrival), and one to-do for
  // every zone missing or converted before hyperspace.
  const staleSpace = [];
  /** The zones whose only fault is that their models are older than the material format, said apart. */
  const materialSpace = [];
  for (const zone of Object.keys(SPACE_ZONES)) {
    const s = spaceZoneStatus(zone, readQuiet(join(dir, zone, 'space.json')), readQuiet(join(dir, zone, 'layout.json'))?.objects?.length ?? 0);
    console.log(`  ${s.line}`);
    if (s.stale) (/material format/.test(s.line) ? materialSpace : staleSpace).push(zone);
  }
  if (staleSpace.length) need(`space <swg-dir> all ${dir} --retail-only`, `space zones missing, or converted before the nebulae, the fields and the docking lanes (${staleSpace.join(', ')})`);
  if (materialSpace.length) need(`space <swg-dir> all ${dir} --retail-only`, `the space zones' models were ${MATERIAL_WHY} (${materialSpace.join(', ')})`);
  // The made-up system, if there is one: it is optional, so it is listed rather than asked for.
  const sandboxLine = sandboxStatus(readQuiet(join(dir, SANDBOX_ZONE, 'space.json')));
  console.log(`  ${sandboxLine.line}${sandboxLine.stale ? ` (sandbox <swg-dir> ${dir} --retail-only builds one)` : ''}`);
  // The world editor's library (the dev server's alone): listed, with its command when it is missing or older than a pack
  // it read, and never asked for, since a player's launcher has no use for it.
  console.log(`  ${libraryStatus(dir, placementsFolder()).line}`);
  // The owner's own models (Map-maker II's tenth wave), beside the checkout: listed, never asked for.
  console.log(`  ${importsStatus(REPO_DIR).line}`);
  // The creation and selection places. Asked for rather than merely listed, because with none of
  // them those two screens fall back to a doll on a dark stage and nothing says why. A scene is
  // built from a planet pack, so one built before its world was last converted is stale: the models
  // it shrank may no longer be the models that world places.
  {
    const sceneMan = readQuiet(join(dir, 'scenes', 'manifest.json'));
    const manPath = join(dir, 'scenes', 'manifest.json');
    const builtAt = existsSync(manPath) ? statSync(manPath).mtimeMs : 0;
    const stalePacks = (sceneMan?.packs ?? []).filter((p) => {
      const layout = join(dir, p, 'layout.json');
      return existsSync(layout) && statSync(layout).mtimeMs > builtAt;
    });
    // Not asked for before there is a world to build one from: a scene is made out of a planet
    // pack, so on a fresh folder the thing to do is convert a planet, and saying otherwise would
    // send somebody to a command that can only answer that none of those worlds is converted yet.
    const anyWorld = GAME_PLANETS.some((p) => existsSync(join(dir, p, 'layout.json')));
    if (!anyWorld) console.log('  places: none yet, and none asked for until a world is converted');
    else if (!sceneMan) need(`scenes ${dir}`, 'the creation and selection screens have no places to stand a character in (scenes/)');
    else if (sceneMan.format !== 1) need(`scenes ${dir}`, `the places were built in an older format (${sceneMan.format})`);
    else if (stalePacks.length) need(`scenes ${dir}`, `worlds converted since their places were built (${stalePacks.join(', ')})`);
    // Copies of the worlds' models, so one made of a pack whose surfaces were converted again since is as old as that was.
    else if ((sceneMan.surfaceFormat ?? 0) < SURFACE_FORMAT && (sceneMan.packs ?? []).every((p) => (readQuiet(join(dir, p, 'manifest.json'))?.surfaceFormat ?? 0) >= SURFACE_FORMAT)) need(`scenes ${dir}`, 'the places were built before the ivy, moss and dirt laid over a surface were drawn');
    else console.log(`  places: ${sceneMan.places.length} for the creation and selection screens, ${sceneMan.models} models, ${(sceneMan.bytes / 1048576).toFixed(0)} MB`);
  }
  // The volumetric clouds. Asked for, although the setting itself is off by default, because with
  // them missing the switch in the menu is one that turns nothing on and says nothing about why.
  // Both halves are needed: the per-world measurement (what a sky covers and how dark it is, which
  // is in the client's art) and the noise volumes (which are ours and the same on every world).
  {
    const skyWorlds = GAME_PLANETS.filter((p) => existsSync(join(dir, p, 'sky.json')));
    const measured = skyWorlds.filter((p) => existsSync(join(dir, p, 'clouds.json')));
    const noise = readQuiet(join(dir, 'clouds', 'manifest.json'));
    const files = !!noise && existsSync(join(dir, 'clouds', noise.base?.file ?? '')) && existsSync(join(dir, 'clouds', noise.detail?.file ?? ''));
    // Version 2 is the one that carries the measured cover curve. The bytes of a version 1 volume
    // are the same, but the calibration that went with it gave a world asking for a quarter of the
    // sky about a twentieth, so it is asked for again rather than read.
    const volumes = files && noise.format === 2 && Array.isArray(noise.cover) && noise.cover.length > 1;
    // Pass 2, wave 4b: the shared sky pack (SWG's sky pictures no environment names), written by the same command as the worlds' skies.
    if (skyWorlds.length && skyPicturesMissing(readQuiet(join(dir, 'sky', 'pictures.json')))) need(`sky <swg-dir> all ${dir} --retail-only`, 'the shared sky pack (sky/pictures.json: the Death Star, the sky ships and the viewer\'s fallbacks) is not written');
    if (!skyWorlds.length) console.log('  clouds: none yet, and none asked for until a world has a sky');
    else if (!volumes) need(`clouds ${dir}`, files ? `the noise the volumetric clouds march through was calibrated before the coverage was measured (format ${noise.format})` : 'the volumetric clouds have no noise to march through (clouds/)');
    else if (measured.length < skyWorlds.length) need(`clouds ${dir}`, `worlds whose sky has not been measured (${skyWorlds.filter((p) => !measured.includes(p)).join(', ')})`);
    else {
      // The volumetrics' clouds (the seventh wave) read each picture's own numbers beside the September's (`pictures`
      // 2, `clouds.mjs`): seconds, no archive, and the noise volumes left as they are.
      const unpictured = measured.filter((p) => readQuiet(join(dir, p, 'clouds.json'))?.pictures !== 2);
      if (unpictured.length) need(`clouds ${dir} --no-noise`, `worlds whose cloud pictures the volumetrics' clouds have no numbers for (${unpictured.slice(0, 4).join(', ')}${unpictured.length > 4 ? ', ...' : ''}): they are drawn as heaps at the September's coverage`);
      else console.log(`  clouds: ${measured.length} worlds measured, each picture's numbers read, and the volumes the march reads`);
    }
  }
  const galaxyLine = galaxyStatus(readQuiet(join(dir, 'galaxy.json')));
  console.log(`  ${galaxyLine.line}`);
  if (galaxyLine.stale) need(`maps <swg-dir> ${dir} --retail-only`, 'the galaxy map has no shuttle routes (galaxy.json)');
  // Where each map picture lies on its ground. A map.json written before the frame was read says
  // nothing about it, and the expansion zones' pictures were then drawn over the terrain's whole
  // width about the origin: Kachirho's twice too big, Mustafar's at twice its size and 4 km off, with
  // every place huddled in the middle of the picture. `status` reads no archive, so it cannot tell a
  // composite world from a launch world by the tables; it asks of any map.json that carries no
  // `frame`, which one run of `maps` writes on every one of them.
  const unframed = GAME_PLANETS.filter((p) => {
    const m = readQuiet(join(dir, p, 'map.json'));
    return m && m.image && !m.frame;
  });
  if (unframed.length) need(`maps <swg-dir> ${dir} --retail-only`, `${unframed.length} world map${unframed.length === 1 ? ' was' : 's were'} written before the map frame was read (${unframed.slice(0, 4).join(', ')}${unframed.length > 4 ? ', ...' : ''}): Kashyyyk's and Mustafar's pictures are drawn over the wrong ground and their places look shrunk toward the middle`);
  // And a zone of copies whose picture is drawn over the whole terrain rather than over the copy the player stands in
  // (`instanceFramesOf`, written by `maps` from the tables, which `status` does not read: so the three zones by name).
  else {
    const whole = COPY_MAP_ZONES.filter((p) => {
      const m = readQuiet(join(dir, p, 'map.json'));
      return m && m.image && m.frame === 'terrain' && !Array.isArray(m.instances);
    });
    if (whole.length) need(`maps <swg-dir> ${dir} --retail-only`, `the map of ${whole.join(', ')} draws one copy's picture over the whole ${whole.length === 1 ? 'zone' : 'zones'} rather than over the copy you stand in`);
  }
  const mobiles = readQuiet(join(dir, 'mobiles/catalogue.json'));
  if (!mobiles) {
    console.log('  mobiles: none (the spawner has only the planet creatures)');
    need(`mobiles <swg-dir> ${dir} --retail-only`, 'no creature, droid or NPC catalogue for the spawner');
  } else {
    const sizeOf = convertedSizes(dir);
    const code = mobilesCodeStamp();
    const units = M.unitList(mobiles).map((u) => {
      const record = readQuiet(join(dir, u.record));
      return { ...u, record, state: M.unitState(record, { sig: u.sig, source: mobiles.options.source }, sizeOf) };
    });
    const usable = (u) => u.state === 'current' || u.state === 'stale';
    const of = (kind) => {
      const us = units.filter((u) => u.kind === kind);
      return `${us.filter(usable).length}/${us.length}`;
    };
    const byKind = M.KINDS.map((k) => `${mobiles.entries.filter((e) => e.kind === k).length} ${k}`).join(', ');
    const ready = mobiles.entries.filter((e) => e.ready).length;
    const dressedWell = mobiles.entries.filter((e) => e.outfitReady).length;
    const stale = units.filter((u) => u.state === 'stale').length;
    console.log(`  mobiles: ${mobiles.entries.length} entries (${byKind}), ${ready} ready, ${dressedWell} with every outfit piece; models ${of('model')}, anims ${of('pack')}, wearables ${of('wearables')}${stale ? `, ${stale} out of date` : ''}${mobiles.failed.length ? `, ${mobiles.failed.length} failed` : ''}`);
    const nonRetail = units.filter((u) => u.record?.source && !u.record.source.retailOnly).length;
    const otherCode = units.filter((u) => u.record && u.record.code !== code).length;
    if (nonRetail) console.log(`  mobiles: ${nonRetail} units were converted without --retail-only`);
    if (otherCode) console.log(`  mobiles: ${otherCode} units were converted by other converter code of the same format (--skip-existing keeps them; run without it to redo them)`);
    if (mobiles.format !== M.MOBILES_FORMAT) need(`mobiles <swg-dir> ${dir} --retail-only`, 'the mobile catalogue is from an older converter');
    // The wardrobes the outfits wear from, each its own run; the Ithorian ones need species again after.
    const absent = Object.entries(mobiles.wardrobes ?? {}).filter(([w, x]) => x.references && !existsSync(join(dir, 'wardrobe', w, 'wardrobe.json')));
    for (const [w, x] of absent) if (w in M.WARDROBE_RUNS) need(`wardrobe <swg-dir> ${dir} --retail-only${M.WARDROBE_RUNS[w]}`, `${x.references} NPC outfit pieces wear from wardrobe/${w}`);
    if (absent.some(([w]) => w.startsWith('ithorian'))) need(`species <swg-dir> ${dir} --retail-only`, 'after the Ithorian wardrobes, so the species index names them');
    const noSpecies = [...new Set(mobiles.entries.filter((e) => e.kind === 'dressed' && !existsSync(join(dir, 'characters', e.species, 'parts.json'))).map((e) => e.species))];
    if (noSpecies.length) need(`species <swg-dir> ${dir} --retail-only`, `dressed NPCs need the species ${noSpecies.join(', ')}`);
    // Then the mobiles run that fills the rest; one command, with every reason it is needed.
    const rerun = `mobiles <swg-dir> ${dir} --retail-only --skip-existing`;
    // A model the game's own archives cannot give fails again on every rerun: listed, never counted as work.
    const permanent = M.permanentFailures(mobiles);
    if (permanent.size) console.log(`  mobiles: ${permanent.size} model${permanent.size === 1 ? '' : 's'} the game's own archives cannot give, not counted as work: ${[...permanent.values()].map((f) => `${f.id} (${f.why})`).join(', ')}`);
    const toDo = M.unitsToDo(units, permanent).length;
    const o = mobiles.options;
    const partial = [o.only && `--only=${o.only.join(',')}`, o.match && `--match=${o.match}`, o.limit && `--limit=${o.limit}`].filter(Boolean).join(' ');
    if (absent.length) need(rerun, 'after the wardrobes, so the NPC outfits are matched to them');
    if (nonRetail) need(rerun, `${nonRetail} mobile units came from archives outside the retail set`);
    if (toDo && partial) need(rerun, `the last mobiles run converted only ${partial}; this converts the other ${toDo} units and keeps the rest`);
    else if (toDo) need(rerun, `${toDo} mobile models, packs or wearable folders missing or out of date`);
    // Its own `if`: a catalogue planned before the material format holds signatures its units still match, so
    // nothing above can see it. A run plans them again and redoes the models, variants and wearables alone.
    if ((mobiles.materialFormat ?? 1) < MATERIAL_FORMAT) need(rerun, `the mobile models, their colour variants and the NPCs' own wearables were ${MATERIAL_WHY}`);
    // A humanoid pack baked before the two-handed sword, the polearm and the standing dodges were asked
    // for, which its own record cannot show (`bakedBefore` says why): named by a clip it must carry.
    const unasked = M.packsBakedBefore(units, M.CURATED_WITNESS);
    if (unasked) need(rerun, `${unasked} humanoid animation packs were baked before they were asked for the two-handed sword, the polearm and the standing dodges (they carry no ${M.CURATED_WITNESS} and do not say their table has none)`);
    // A catalogue whose tempers were worked out while KILLER and STALKER still counted as picking a
    // fight (`core3Temper` says why they do not): nothing in its format or signatures moves with the
    // rule, and a run rewrites the catalogue without converting anything.
    const oldTemper = M.oldTempers(mobiles);
    if (oldTemper) need(rerun, `${oldTemper} catalogue entries attack on sight for a reason the server never did (KILLER or STALKER read as a temper); a run rewrites every entry's stats, even one with nothing to convert`);
    // Where the world's creatures and its standing people were: `spawns`, out of the Core3 reference
    // the converter carries, joined to this catalogue. It was never asked for while it needed the
    // owner's own emulator checkout, so no launcher ever had any of it; it is asked for now whenever a
    // world the server populated has a pack and no `spawns.json`.
    const spawnWorlds = CORE3_WORLDS.filter((w) => existsSync(join(dir, w, 'manifest.json')));
    const unspawned = spawnWorlds.filter((w) => !existsSync(join(dir, w, 'spawns.json')));
    const spawnManifest = readQuiet(join(dir, 'spawns', 'manifest.json'));
    if (spawnWorlds.length && (unspawned.length || !spawnManifest)) {
      need(`spawns ${dir} --swg=<swg-dir> --retail-only`, unspawned.length ? `the creatures and standing people the server placed on ${unspawned.join(', ')} are not there (spawns.json)` : "the creatures the worlds place have no level, health or damage of the server's (spawns/manifest.json)");
    } else if (spawnWorlds.length) {
      // Format 2 is the one that reads the towns (their people, their guards, their patrols), gives
      // every row a key, draws the scatter the data writes instead of stacking it on one point, faces
      // a person indoors through their building's own turn (`intoRoom` in core3.mjs), and carries each
      // creature's own numbers and every camp's pieces. A pack written before any of that is told
      // apart by its format, the pack and the manifest both.
      const stale = spawnsStale(Object.fromEntries(spawnWorlds.map((w) => [w, readQuiet(join(dir, w, 'spawns.json'))?.format])), spawnManifest.format);
      if (stale.stale) {
        need(`spawns ${dir} --swg=<swg-dir> --retail-only`, `the standing people on ${stale.older.length ? stale.older.join(', ') : 'every world'} are from an older converter (format ${SPAWNS_FORMAT} reads the towns' people, guards and patrols, stands the people the data stacks on one spot apart, faces people indoors through their building's turn, and gives every creature its own numbers and every camp its pieces)`);
      } else console.log(`  spawns: ${spawnWorlds.length} worlds with the creatures and standing people the server placed`);
      // The camps' and nests' pieces are models, which the fleet's manifest never stamped before format 6.
      if ((spawnManifest.materialFormat ?? 1) < MATERIAL_FORMAT) need(`spawns ${dir} --swg=<swg-dir> --retail-only`, `the camps' and nests' pieces were ${MATERIAL_WHY}`);
    }
    // The instances: the corvette's crew in every copy of the ship, the crew of ours on the Star
    // Destroyer, and the ticket takers' word for which copy they send a player to (`instances.mjs`).
    if (spawnWorlds.length && spawnManifest) {
      let takers = [];
      try {
        takers = core3SourceFor({}).readCorvette().takers ?? [];
      } catch {
        takers = [];
      }
      const zone = existsSync(join(dir, 'dungeon1', 'manifest.json'));
      const why = instanceSpawnsWhy(zone, readQuiet(join(dir, 'dungeon1', 'spawns.json')), takers, (w) => (existsSync(join(dir, w, 'spawns.json')) ? (readQuiet(join(dir, w, 'spawns.json'))?.statics ?? []) : null));
      if (why) need(`spawns ${dir} --swg=<swg-dir> --retail-only`, why);
      // The old tutorial's people in its hall's rooms (`tutorial.mjs`), once the tutorial and the gallery's hall are converted.
      if (existsSync(join(dir, 'tutorial', 'manifest.json')) && existsSync(join(dir, 'gallery', 'manifest.json')) && !existsSync(join(dir, 'tutorial', 'spawns.json'))) {
        need(`spawns ${dir} --swg=<swg-dir> --retail-only`, "the old tutorial's people are not in its hall's rooms (tutorial/spawns.json)");
      }
    }
    // What the game's own people say (`conversations`): the server's conversations they speak, the client's
    // reaction lines they greet in and the client's string tables both are in. Asked for once there are
    // people to speak, and again when the reference or a world's people changed under it.
    if (spawnWorlds.length && spawnManifest) {
      const talk = conversationsStatus(dir, CORE3_REF_DIR, readdirSync(dir).filter((w) => existsSync(join(dir, w, 'spawns.json'))));
      console.log(talk.line);
      if (talk.why) need(`conversations <swg-dir> ${dir} --retail-only`, talk.why);
    }
    // SOE's own people for Kashyyyk and Mustafar (`spawns`, ngepack.mjs): every converter reads them from the
    // reference beside it (`ngeref.mjs`), so a world of theirs converted without them -- told by the index the last
    // run wrote, its reference's identity, the catalogue and the layouts it was made over, never by a file's being
    // there alone -- asks for spawns again on the to-do list a launcher runs, which names no --nge. An overlay the
    // owner read from a live copy is asked again by hand only, and one left out by --nge=none not at all.
    const ngeIndex = readQuiet(join(dir, 'nge', 'index.json'));
    const ngeLayouts = {};
    for (const z of new Set([...NGE_ZONES, ...Object.keys(ngeIndex?.zones ?? {})])) {
      try {
        ngeLayouts[z] = existsSync(join(dir, z, 'manifest.json')) ? stampOf(readFileSync(join(dir, z, 'layout.json'))) : null;
      } catch {
        ngeLayouts[z] = null;
      }
    }
    const ngeRef = readReferenceIndex(NGE_REF_DIR);
    const ngeSaid = ngeStatus(ngeIndex, { catalogue: mobiles.converted ?? null, layouts: ngeLayouts, reference: ngeRef?.sha1 ? { sha1: ngeRef.sha1 } : null });
    if (ngeSaid) {
      console.log(ngeSaid.line);
      if (ngeSaid.ask?.need) need(ngeSaid.ask.command.replace('<out-dir>', dir), ngeSaid.ask.why);
      else if (ngeSaid.ask) console.log(`  nge: run again by hand (no launcher ever does): npm run swg -- ${ngeSaid.ask.command.replace('<out-dir>', dir)}  -- ${ngeSaid.ask.why}`);
    }
  }
  // The sound bank: every sound the game may play, the samples, and where each one is used.
  const sound = soundStatus(dir, readJson);
  console.log(sound.line);
  if (sound.need) need(`sounds <swg-dir> ${dir} --retail-only`, sound.need);
  // Where each planet's sounds are: its placed emitters, its buildings' room beds and its surfaces.
  const places = placesStatus(dir, GAME_PLANETS, readJson);
  if (places.line) console.log(places.line);
  if (places.need) need(`sounds <swg-dir> ${dir} all --retail-only`, places.need);
  // When each animation marks a foot landing or a voice, which animation each species' clips play
  // (compared with the species packs, so a drift shows as a line rather than as silent feet), and
  // Jedi Academy's own marks and saber sounds.
  const clipEvents = clipEventStatus(dir, readJson, { packs: (id) => readJson(join(dir, 'characters', id, 'parts.json')) });
  console.log(clipEvents.line);
  // One line, not two. This used to ask for the species as well, on the reading that a pack whose
  // clips the sound table does not know must itself be the old one. It is the other way round every
  // time (the reasoning is in `clipEventStatus`), so that ask could never be satisfied: the two
  // lines contradicted each other in the same to-do list and the species one would have been asked
  // for again after every run of it, for ever.
  if (clipEvents.need) need(`sounds <swg-dir> ${dir} --retail-only --jka=<jedi-academy-gamedata>`, clipEvents.need);
  const jkaSounds = jkaSoundStatus(dir, readJson);
  if (jkaSounds.line) console.log(jkaSounds.line);
  if (jkaSounds.need) need(`sounds <swg-dir> ${dir} --retail-only --jka=<jedi-academy-gamedata>`, jkaSounds.need);
  // What each ship, ship part and vehicle sounds like, joined to the client data that speaks for it.
  // The ships manifest goes with it, since the hull half is keyed by the ids that manifest gives and
  // a ships pack converted since would otherwise leave these behind in silence.
  const shipSounds = shipSoundStatus(dir, readJson, { ships });
  if (shipSounds.line) console.log(shipSounds.line);
  if (shipSounds.need) need(`sounds <swg-dir> ${dir} --retail-only`, shipSounds.need);
  // The pictures of everything above packed for the card (`pack-pictures`), last: every step before it writes models, and what
  // one of them writes again is packed again. Wanted and not needed: a model with its plain pictures plays as it is.
  const pictures = picturesStatus(dir);
  if (pictures.files) {
    const waiting = pictures.files - pictures.packed;
    console.log(`  pictures: ready for the graphics card in ${pictures.packed} of ${pictures.files} models${pictures.left ? `; ${pictures.left} pictures in them stay as they were, being none the step can pack` : ''}`);
    if (waiting) need(`pack-pictures <swg-dir> ${dir} --retail-only`, `${waiting} of ${pictures.files} models have not been through this step (${pictures.packs.slice(0, 3).map(([p, n]) => `${n} in ${p}`).join(', ')}${pictures.packs.length > 3 ? `, and in ${pictures.packs.length - 3} packs more` : ''}). The game runs without this; with it, the pictures take about a quarter of the room in the graphics card's memory`);
  }
  if (!todo.size) {
    console.log(`everything is in place: ${planets} planet packs, creatures and player`);
    return todo;
  }

  console.log('\nto fill the gaps (replace <swg-dir> with your SWG folder):');
  for (const [cmd, whys] of todo) console.log(`  npm run swg -- ${cmd}\n      ${whys.length > 4 ? `${whys.slice(0, 3).join('; ')}; and ${whys.length - 3} more` : whys.join('; ')}`);
  return todo;
}

/** Names of the world snapshots the archives hold (snapshot/<name>.ws). */
function snapshotPlanets(vfs) {
  const names = new Set(vfs.list('snapshot/').filter((n) => n.endsWith('.ws')).map((n) => basename(n, '.ws')));
  // Expansion planets have no snapshot, only buildout tables (and a terrain).
  for (const n of vfs.list('datatables/buildout/areas_')) {
    const planet = basename(n, '.iff').replace(/^areas_/, '');
    if (vfs.has(`terrain/${planet}.trn`)) names.add(planet);
  }
  // And the worlds that place nothing at all, by their terrain alone.
  for (const planet of GROUND_ONLY_WORLDS) if (vfs.has(`terrain/${planet}.trn`)) names.add(planet);
  return [...names].sort();
}

// Where to centre a planet when no centre is given is `autoCenter` in places.mjs: its port building, else its busiest square.

/**
 * Points of interest for the in-game map, in SWG coordinates: the client's own named places
 * (`places.mjs`), the planet's named places from the emulator's region scripts
 * (regions/regions.json: cities, landmarks and areas, with names from the client's string
 * tables), the client's own region table when it has one, and every starport and shuttleport
 * in the snapshot (`portKindOf`) named after the city it stands in, one row each at the building's
 * own origin, which is what ties a travel terminal, collector and shuttle to their own port.
 *
 * The client's table wins a name clash and the names only we have are kept (`mergePlaceLists`).
 * `travelPoints` is the server's own list of this world's travel points (the Core3 reference), which
 * names the ports of a town that has more than one of a kind (`namePorts`).
 */
function pointsOfInterest(vfs, planet, snap, entries, { regions: wantRegions = true, archive: wantArchive = true, travelPoints = [] } = {}) {
  const strings = new Map();
  const ours = [];
  for (const r of REGIONS[planet] ?? []) {
    const name = (r.stringId && localize(vfs, r.stringId, strings)) || r.name;
    ours.push({ name, x: r.x, z: r.z, r: r.r, kind: r.kind });
  }
  const table = `datatables/clientregion/${planet}.iff`;
  if (wantRegions && vfs.has(table)) {
    const dt = parseDatatable(parseIff(vfs.read(table)));
    for (const row of dt.rows) {
      const [id, x, z, r] = dt.columns.map((c) => row[c]);
      if (typeof id !== 'string' || typeof x !== 'number') continue;
      ours.push({ name: localize(vfs, id, strings) ?? title(id.split(':').pop()), x, z, r, kind: r > 1000 ? 'area' : 'landmark' });
    }
  }
  const archive = wantArchive ? readClientPlaces(vfs, planet, strings) : { rows: [], unnamed: 0, missing: 0 };
  const merged = mergePlaceLists(archive.rows, ours);
  const places = merged.places;
  const seen = new Set(places.map((p) => placeKey(p.name)));
  // Whether the client's table is in the snapshot's own frame is measured, never assumed: the run
  // says how far its places are from the nearest thing the snapshot builds, as they stand and with
  // X mirrored, and the answer goes into the pack beside them.
  const frame = frameCheck(archive.rows, entries.filter((e) => e.world && e.parentId === 0).map((e) => ({ x: e.world.pos[0], z: e.world.pos[2] })));
  let namedAfterPlace = 0;
  let sameSpot = 0;
  // Every port building its own row. Where two or three share a label (a town's second and third
  // shuttleport), the second and third used to be dropped, and their terminals belonged to no port or
  // to the starport down the street; `namePorts` names each of them apart instead.
  const found = [];
  for (const e of entries) {
    if (!e.world || e.parentId !== 0) continue;
    const template = snap.templates[e.node.templateIndex];
    // A port for the places list, SOE's starports table's included (`portKindListed`; never a world's centre).
    const kind = portKindListed(template);
    if (!kind) continue;
    const [x, , z] = e.world.pos;
    // One building placed twice (a snapshot and a buildout both carrying it) is one port.
    if (found.some((f) => f.kind === kind && Math.hypot(f.x - x, f.z - z) < 1)) {
      sameSpot++;
      continue;
    }
    const label = portLabel(x, z, places, kind === 'starport' ? 'Starport' : 'Shuttleport');
    if (label.from === 'place') namedAfterPlace++;
    // The world state a port belongs to (restuss.mjs): the launch city's own ports the living state's, the late
    // camp's pads in the city's circle the ruins', every other port both.
    const state = portTag(e.node.state, x, z, snap.restuss?.centre);
    found.push({ x, z, kind, label: label.name, template, ...(state ? { state } : {}) });
  }
  // Named once per state over that state's ports and the untagged, so each state holds one port of each name.
  const named = namePortsInStates(found, (list) => namePorts(list, travelPoints, seen));
  found.forEach((f, i) => places.push({ name: named.names[i], x: f.x, z: f.z, r: 0, kind: f.kind, ...(f.state ? { state: f.state } : {}) }));
  const ports = {
    found: found.length,
    fromServer: named.fromServer,
    lettered: named.lettered,
    sameSpot,
    renamed: found.map((f, i) => (named.names[i] !== f.label ? `${f.label} -> ${named.names[i]}` : null)).filter(Boolean),
    byException: found.filter((f) => !f.template.includes('starport') && !f.template.includes('shuttleport')).map((f) => f.template.split('/').pop()),
  };
  const order = { city: 0, starport: 1, shuttleport: 2, place: 3, landmark: 4, area: 5 };
  places.sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9) || a.name.localeCompare(b.name));
  return { places, stats: { ...merged, archive: archive.rows.length, unnamed: archive.unnamed, missing: archive.missing, ours: ours.length, namedAfterPlace, frame, ports } };
}

/** Every world's travel points as the server listed them, read once a run; see `serverTravelPoints`. */
let travelPointsRead = null;
/** Why there are none, when there are none: no reference, `--core3=none`, a reference written before they were kept. */
let travelPointsWhy = '';

/**
 * One world's travel points as the emulator's server listed them (`readTravelPoints`, read from the
 * Core3 reference like everything else the converter takes from it, or from `--core3=<dir>`): what
 * names a town's second and third shuttleport the way the game named them. None is not an error:
 * the ports are then named apart by a letter of ours, and the run says so.
 */
function serverTravelPoints(planet) {
  if (!travelPointsRead) {
    travelPointsRead = new Map();
    try {
      const src = core3SourceFor(options);
      if (!src) travelPointsWhy = '--core3=none';
      else if (src.missing) travelPointsWhy = src.missing;
      else travelPointsRead = src.readTravelPoints();
    } catch (err) {
      travelPointsWhy = err.message;
    }
  }
  return travelPointsRead.get(planet) ?? [];
}

/** Every world's Core3 map categories and no-build areas, read once a run; see `serverMapData`. */
let mapDataRead = null;
/** Why there are none, when there are none: no reference, `--core3=none`, a reference written before they were kept. */
let mapDataWhy = '';

/**
 * The server's planetary map categories (`readMapCategories`) and every world's no-build areas (`readRegions`' `noBuild`), read
 * from the Core3 reference like everything else the converter takes from it, or from `--core3=<dir>`. None is not an error: a
 * world's places are then written with no services and none of Core3's no-build areas, and the run says why.
 */
function serverMapData() {
  if (!mapDataRead) {
    mapDataRead = { categories: null, regions: new Map() };
    try {
      const src = core3SourceFor(options);
      if (!src) mapDataWhy = '--core3=none';
      else if (src.missing) mapDataWhy = src.missing;
      else {
        mapDataRead.regions = src.readRegions();
        mapDataRead.categories = src.readMapCategories();
      }
    } catch (err) {
      mapDataWhy = err.message;
    }
  }
  return mapDataRead;
}

/** A template's float parameter (the template's `noBuildRadius`): its value, or null. Named, since the parameter cache keys on it. */
function noBuildFloat(buf) {
  return buf && buf.length >= 6 && buf[0] === 1 ? buf.readFloatLE(2) : null;
}

/** Write <out>/pois.json for a planet; a broken table costs that table's places, never the snapshot. */
function writePois(vfs, planet, snap, entries, cx, cz, outDir) {
  let result = null;
  const travelPoints = serverTravelPoints(planet);
  // The game's own services and no-build data (Map-maker II's eighth wave): every top-level thing of the world as its layout
  // left it, joined to the server's map categories, its template's own no-build radius, and Core3's no-build areas.
  const mapData = serverMapData();
  const topLevel = [];
  for (const e of entries) {
    if (!e.world || e.parentId !== 0) continue;
    topLevel.push({ template: snap.templates[e.node.templateIndex], x: e.world.pos[0], z: e.world.pos[2], state: e.node.state });
  }
  const radiusCache = new Map();
  const services = servicesOf(topLevel, mapData.categories);
  const noBuild = noBuildOf(topLevel, mapData.regions.get(planet)?.noBuild ?? [], (t) => resolveTemplateParam(vfs, t, 'noBuildRadius', noBuildFloat, radiusCache));
  // Each step sheds one source, so one unreadable table never costs the others.
  for (const opts of [{}, { archive: false }, { regions: false }, { regions: false, archive: false }]) {
    try {
      result = pointsOfInterest(vfs, planet, snap, entries, { ...opts, travelPoints });
      break;
    } catch (err) {
      console.warn(`points of interest: ${err.message}`);
    }
  }
  const pois = result ? result.places : [];
  const s = result ? result.stats : null;
  // `states`: its ports were named once per world state (restuss.mjs), which `status` asks of Rori's; `stateObjects`: with
  // SOE's earlier objects and the holidays read in (stateObjects.mjs), which `status` asks of every world that has them.
  const file = withLate({ planet, center: { x: cx, z: cz }, clientPlaces: s ? s.archive : 0, ...(s && s.frame.rows ? { frameCheck: s.frame } : {}), ...(snap.stateObjects ? { stateObjects: STATE_OBJECTS_VERSION } : {}), ...(snap.restuss ? { states: { [RESTUSS_KEY]: RESTUSS_STATES_VERSION } } : {}), pois, services, noBuild }, vfs, 'pois');
  writeFileSync(join(outDir, 'pois.json'), JSON.stringify(file));
  const counts = `${pois.length} (${pois.filter((p) => p.kind === 'place').length} the client's own named places, ${pois.filter((p) => p.kind === 'city' || p.kind === 'landmark' || p.kind === 'area').length} regions, ${pois.filter((p) => p.kind === 'starport' || p.kind === 'shuttleport').length} travel points)`;
  console.log(`points of interest: ${counts} -> ${join(outDir, 'pois.json')}`);
  const byKind = {};
  for (const sv of services) byKind[sv.kind] = (byKind[sv.kind] ?? 0) + 1;
  const regionRows = noBuild.filter((n) => n.from === 'region').length;
  console.log(`  services: ${services.length}${services.length ? ` (${Object.entries(byKind).map(([k, n]) => `${k} ${n}`).join(', ')})` : ''}; no-build: ${regionRows} of Core3's areas, ${noBuild.length - regionRows} placed things' own radius${mapDataWhy ? ` (no Core3 map data: ${mapDataWhy})` : ''}`);
  if (s) {
    console.log(`  places: the client's table gave ${s.archive}${s.unnamed ? ` (${s.unnamed} whose Name column names the wrong table, named by its own key instead)` : ''}${s.missing ? ` (${s.missing} whose name string the table is missing, labelled from its key)` : ''}, ours gave ${s.ours}, ${s.clashed} names were in both (the client's won${s.ringsKept ? `, except ${s.ringsKept} where ours is a ring with a reach and keeps its row` : ''})${s.repeats ? `, ${s.repeats} names the client's table itself repeats elsewhere` : ''}${s.sameSpot ? `, ${s.sameSpot} repeated in the same spot and dropped` : ''}${s.namedAfterPlace ? `, ${s.namedAfterPlace} port(s) named after a place rather than a city` : ''}`);
    const p = s.ports;
    if (p.found) {
      console.log(`  ports: ${p.found} buildings, a row each${p.fromServer ? `, ${p.fromServer} named apart from a neighbour of the same name by the server's own travel points` : ''}${p.lettered ? `, ${p.lettered} named apart by a letter of ours (the server names nothing near them)` : ''}${p.sameSpot ? `, ${p.sameSpot} placed twice on one spot and kept once` : ''}${p.byException.length ? `; by name as well as by word: ${p.byException.join(', ')}` : ''}`);
      if (p.renamed.length) console.log(`    ${p.renamed.join('; ')}`);
      if (!travelPoints.length && p.lettered) console.log(`    (no travel points of the server's for ${planet}${travelPointsWhy ? `: ${travelPointsWhy}` : ''})`);
    }
    if (s.frame.rows) {
      console.log(`  frame: ${s.frame.rows} places, nearest built thing ${s.frame.asIs} m away as they stand against ${s.frame.mirrored} m with X mirrored; worst ${s.frame.worst.m} m (${s.frame.worst.name})`);
      if (s.frame.mirrored < s.frame.asIs) console.warn(`  WARNING: ${planet}'s named places sit closer to the snapshot with X mirrored; the table may not be in the snapshot's frame`);
    }
  }
}

/** Convert one planet's snapshot (see the snapshot command). */
async function snapshotPlanet(vfs, planet, outDir) {
    surfaceUse = new Set();
    const radius = options.radius === 'all' ? Infinity : Number(options.radius ?? 400);
    const max = Number(options.max ?? Infinity);
    const wsPath = `snapshot/${planet}.ws`;
    // Every one of SOE's earlier objects and the holidays' rows the archives give: this run decides which stand.
    const { snap, entries, snapshotCount, buildout, spawns, core3 } = loadPlanetObjects(vfs, planet, { stateObjects: 'all' });
    console.error(`${wsPath}: ${snapshotCount} top-level objects, ${entries.length} including contained and buildouts, ${snap.templates.length} templates`);
    if (spawns) {
      const st = spawns.stats;
      console.error(`server spawns (${core3}): ${st.objects} static objects placed, ${st.mobiles} creature and NPC spawns noted for spawns.json (${st.inCells + st.mobilesInCells} inside building cells skipped) from ${st.files} scripts`);
      // The static objects this placed are kept; the people it noted are not written here any more.
      // `spawns.json` has one owner, the `spawns` command, which reads the same scripts with a real
      // parser instead of a pattern: it finds 5,257 standing people to this reader's 3,094 (it takes
      // the whole screenplay tree, not the folder named for them), it keeps the 2,607 who stand
      // inside a building cell that this one counts and drops, and it carries the wildlife chain as
      // well. Both wrote the same path in different shapes, so whichever ran second won and nothing
      // said so.
    }
    console.error(`buildouts: ${buildout.objects} objects in ${buildout.areas} areas${buildout.eventAreas ? `, ${buildout.eventAreas} event-only areas skipped` : ''}${buildout.computedTemplates ? `, ${buildout.computedTemplates} rows named by hashing the archives' templates (the string table lacks them)` : ''}${buildout.unknownTemplates ? `, WARNING: ${buildout.unknownTemplates} rows with unknown templates (their objects are missing)` : ''}${buildout.missingTables ? `, ${buildout.missingTables} area tables missing` : ''}`);
    let cx;
    let cz;
    if (options.center && options.center !== 'auto') {
      [cx, cz] = options.center.split(',').map(Number);
    } else {
      const c = autoCenter(snap, entries);
      cx = Math.round(c.x);
      cz = Math.round(c.z);
      console.error(`centre ${cx},${cz}: ${c.why}`);
    }
    const inRegion = entries.filter((e) => e.world && Math.hypot(e.world.pos[0] - cx, e.world.pos[2] - cz) <= radius);
    console.error(`${inRegion.length} within ${radius} m of ${cx},${cz}`);
    // Which building and which room each indoor object stands in (step 7, for 2b's room mask): its
    // nearest container that is a cell object is the room (`cellIndex`), and that cell's own container
    // is the building. Written as the index of the building's own row in `objects` (`in`) and the room
    // (`cell`); a building this run did not place (a failed model) leaves `in` out and the game finds
    // the host from the rooms' boxes, as it did before.
    const entryById = new Map(entries.map((e) => [e.node.id, e]));
    const objectRow = new Map();
    const indoorRows = [];
    const roomOf = (e) => {
      let id = e.parentId;
      for (let guard = 0; id && guard < 16; guard++) {
        const p = entryById.get(id);
        if (!p) return null;
        if (/shared_cell\.iff$/i.test(snap.templates[p.node.templateIndex] ?? '')) return { cell: p.node.cellIndex, building: p.parentId };
        id = p.parentId;
      }
      return null;
    };
    // Which of SOE's earlier objects stand (stateObjects.mjs): every object of today's world is handed to the judge as it
    // is placed, and each earlier root asked as it comes, by its model's box; one left out takes what it holds with it.
    const judge = new OverlapJudge();
    const droppedIds = new Set();
    const droppedRoots = [];
    const leftOut = { today: 0, earlier: 0, inside: 0 };
    let layersLeft = 0;
    const addedKeyOf = (node) => {
      const key = typeof node.state === 'string' ? node.state.split('=')[0] : '';
      return STATE_OBJECT_KEYS.includes(key) ? key : '';
    };
    const buildingOf = (e) => {
      const r = roomOf(e);
      return r ? r.building : null;
    };
    const pushObject = (e, obj) => {
      // The world state it stands in (`restuss=living`, `restuss=ruins`), where it stands in only one (restuss.mjs).
      if (e.node.state) obj.state = e.node.state;
      const added = addedKeyOf(e.node);
      const def = models.get(obj.model);
      const box = def && !def.particle && !def.failed ? boxOf(def.bounds, e.world.q, e.world.pos) : null;
      if (added === EARLIER_KEY && e.node.root) {
        const why = judge.judge(box, e.node.root === 'inside' ? buildingOf(e) : null);
        if (why) {
          droppedIds.add(e.node.id);
          droppedRoots.push(e.node.id);
          leftOut[e.node.root === 'inside' ? 'inside' : why]++;
          return;
        }
      } else if (!added) judge.placed(box, obj.contained ? buildingOf(e) : null);
      objectRow.set(e.node.id, objects.length);
      if (obj.contained) indoorRows.push([objects.length, e]);
      objects.push(obj);
    };
    const cache = new Map();
    const skipped = {};
    const examples = {};
    const skip = (reason, template) => {
      skipped[reason] = (skipped[reason] ?? 0) + 1;
      (examples[reason] ??= new Set()).add(template);
    };
    const models = new Map();
    const objects = [];
    const layerCache = new Map();
    mkdirSync(outDir, { recursive: true });
    for (const e of inRegion) {
      const n = e.node;
      const template = snap.templates[n.templateIndex];
      // Whatever an earlier root the judge left out held goes with it (stateObjects.mjs).
      if (droppedIds.has(e.parentId)) {
        droppedIds.add(n.id);
        continue;
      }
      const r = resolveTemplateMesh(vfs, template, cache);
      if (r.skip) {
        skip(r.skip, template);
        continue;
      }
      if (r.skeletal) {
        // Creatures and NPCs are the server's to spawn and animate; other skeletal things (the
        // Sarlacc, animated banners) are baked at their bind pose as static props.
        if (/^object\/(mobile|creature)\//i.test(template)) {
          skip('creature or NPC (skeletal, spawned by the server)', template);
          continue;
        }
        const sid = familyOf(r.skeletal);
        if (!models.has(sid)) {
          if (models.size >= max) break;
          try {
            const info = convertSat(vfs, r.skeletal, join(outDir, `${sid}.glb`), { animations: 'none' });
            const tris = info.meshes.reduce((a, m) => a + m.triangles, 0);
            models.set(sid, { id: sid, source: r.skeletal, file: `${sid}.glb`, bounds: info.bounds ?? { min: [-1, 0, -1], max: [1, 2, 1] }, triangles: tris, textured: info.meshes.length, shaders: info.meshes.reduce((a, m) => a + m.shaders, 0), parts: 1, skeletal: true });
            console.error(`  ${sid}: ${tris} tris, skeletal appearance baked at its bind pose`);
          } catch (err) {
            models.set(sid, { failed: err.message });
          }
        }
        const model = models.get(sid);
        if (!model || model.failed) {
          skip(`skeletal convert failed: ${model?.failed ?? 'unknown'}`, template);
          continue;
        }
        pushObject(e, { template, model: sid, x: e.world.pos[0], y: e.world.pos[1], z: e.world.pos[2], q: e.world.q, radius: n.radius, contained: e.parentId !== 0 });
        continue;
      }
      if (r.particle) {
        // A particle effect on its own (smoke, sparks, a campfire's flames): the pack keeps its
        // description and textures, and the game plays it where the snapshot places it.
        const p = convertParticle(vfs, r.particle, outDir);
        if (p.failed) {
          skip(`particle convert failed: ${p.failed}`, template);
          continue;
        }
        if (!models.has(p.id)) models.set(p.id, { ...p, source: r.source ?? r.appearance });
        pushObject(e, { template, model: p.id, x: e.world.pos[0], y: e.world.pos[1], z: e.world.pos[2], q: e.world.q, radius: Math.max(n.radius, p.bounds.max[0]), contained: e.parentId !== 0 });
        continue;
      }
      const single = r.parts.length === 1 && !r.parts[0].transform && !r.effects?.length && !r.parts[0].hardpoints?.length;
      const id = familyOf(single ? r.parts[0].mesh : r.appearance);
      if (!models.has(id)) {
        if (models.size >= max) break;
        try {
          // With the client's own lower detail levels (step 7), taken from the appearance chain even where
          // the model itself is converted from its one finest mesh.
          const conv = convertOne(vfs, single ? r.parts[0].mesh : r.appearance, join(outDir, `${id}.glb`), { lods: r.appearance });
          const b = conv.mesh.bounds ?? { min: [0, 0, 0], max: [0, 0, 0] };
          const bounds = conv.flipX ? { min: [-b.max[0], b.min[1], b.min[2]], max: [-b.min[0], b.max[1], b.max[2]] } : b;
          const effects = attachedEffects(vfs, conv.effects, outDir);
          models.set(id, { id, source: r.source ?? r.appearance, file: `${id}.glb`, bounds, triangles: conv.tris, textured: conv.textured, shaders: conv.shaders.length, parts: conv.partCount, ...(conv.cells ? { cells: conv.cells, portals: conv.portals ?? [] } : {}), ...(effects.length ? { effects } : {}), ...(conv.lods ? { lods: conv.lods } : {}) });
          console.error(`  ${id}: ${conv.tris} tris, ${conv.textured}/${conv.shaders.length} textured${conv.partCount > 1 ? `, ${conv.partCount} parts` : ''}${effects.length ? `, ${effects.length} attached particle effect(s)` : ''}${conv.lods ? `, levels ${conv.lods.map((l) => `${l.level}@${l.near}m ${l.tris}t/${l.prims}p`).join(' ')}` : ''}`);
        } catch (err) {
          models.set(id, { failed: err.message });
        }
      }
      const model = models.get(id);
      if (!model || model.failed) {
        skip(`convert failed: ${model?.failed ?? 'unknown'}`, template);
        continue;
      }
      const obj = { template, model: id, x: e.world.pos[0], y: e.world.pos[1], z: e.world.pos[2], q: e.world.q, radius: n.radius, contained: e.parentId !== 0 };
      // An earlier object or a holiday's row stands on the final world's ground and lays none of its own (stateObjects.mjs):
      // a layer is applied whatever state the world stands in, and would move the ground of the world as SOE left it.
      if (!obj.contained && addedKeyOf(n)) {
        if (resolveTemplateString(vfs, template, ['terrainModificationFileName'], layerCache)) layersLeft++;
      } else if (!obj.contained) {
        const layer = copyTerrainLayer(vfs, template, outDir, layerCache);
        if (layer) obj.layer = layer;
      }
      pushObject(e, obj);
    }
    // The rooms, once every building's row exists.
    let roomsWritten = 0;
    let hostsWritten = 0;
    for (const [row, e] of indoorRows) {
      const r = roomOf(e);
      if (!r || !(r.cell > 0)) continue;
      objects[row].cell = r.cell;
      roomsWritten++;
      const b = objectRow.get(r.building);
      if (b !== undefined && !objects[b].contained) {
        objects[row].in = b;
        hostsWritten++;
      }
    }
    console.log(`rooms: ${indoorRows.length} objects inside buildings, ${roomsWritten} with their room from the cell that holds them, ${hostsWritten} with the building's own row`);
    const terrainFile = await copyTerrain(vfs, planet, outDir);
    // SOE's earlier objects and the holidays' rows (stateObjects.mjs): each added state's block beside Restuss's, for an
    // arrival to take, and the mark at the layout's end that says this run read them in and which earlier roots it left
    // out, which every reader of the snapshot after it reads back.
    const stateObjectsOfLayout = () => {
      if (!snap.stateObjects) return {};
      const added = stateObjectsFor(vfs, planet);
      const addedStates = stateObjectBlocks(objects, added.holidays?.areas ?? {});
      const standing = {};
      for (const [key, block] of Object.entries(addedStates)) standing[key] = block.earlier ?? block.on;
      const mark = stateObjectsMark({ earlier: added.earlier, holidays: added.holidays, dropped: droppedRoots, reasons: leftOut, standing });
      const e = added.earlier;
      if (e?.nodes.length) console.log(`earlier: ${standing[EARLIER_KEY] ?? 0} layout objects of SOE's earlier objects stand in the state of their own; ${droppedRoots.length} of ${e.nodes.length} roots left out (${leftOut.today} standing in or on today's world, ${leftOut.inside} in a room on today's furniture, ${leftOut.earlier} on a newer earlier one)`);
      for (const [key, block] of Object.entries(addedStates)) if (key !== EARLIER_KEY) console.log(`holidays: ${key} ${block.on} layout objects (${block.areas.join(', ')})`);
      if (layersLeft) console.log(`  ${layersLeft} of them name a terrain layer, left out: they stand on the final world's ground`);
      return { addedStates, stateObjects: mark };
    };
    // A world with states (Restuss) says so after its centre, which a reader takes from the head of the file as its
    // second key (`poisCentre.test.ts`).
    const states = snap.restuss ? statesBlock(snap.restuss, objects) : null;
    const layout = layoutObject({ planet, center: { x: cx, z: cz }, states, radius: Number.isFinite(radius) ? radius : null, terrain: terrainFile, objects, skipped, ...stateObjectsOfLayout() });
    if (states) console.log(`restuss: ${states[RESTUSS_KEY].living} objects stand in the living city and ${states[RESTUSS_KEY].ruins} ruins in its place`);
    writeFileSync(join(outDir, 'layout.json'), JSON.stringify(layout));
    const manifestPath = join(outDir, 'manifest.json');
    const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { planet, categories: {} };
    // Only the categories a snapshot makes (worldManifest.mjs): one an older command left is dropped rather than
    // carried forward under a stamp this run never made true of it.
    const stray = strayCategories(manifest);
    if (stray.length) console.log(`manifest: ${stray.join(', ')} left out (no snapshot writes ${stray.length === 1 ? 'it' : 'them'} and nothing with a layout draws ${stray.length === 1 ? 'it' : 'them'})`);
    manifest.categories = snapshotCategories(manifest.categories);
    manifest.categories.layout = [...models.values()].filter((m) => m && !m.failed);
    manifest.materialFormat = MATERIAL_FORMAT;
    manifest.surfaceFormat = SURFACE_FORMAT;
    // The placed models and the flora carry their lower detail levels from this run on (step 7).
    manifest.lodFormat = LOD_FORMAT;
    const flora = lastTemplate ? convertFlora(vfs, lastTemplate, outDir, manifest) : { models: 0, missing: 0, families: 0 };
    console.log(lodSummaryLine('layout', manifest.categories.layout));
    console.log(lodSummaryLine('flora', manifest.categories.flora ?? []));
    // The `surfaces:` counts kept with the pack, so `status` can say what the reading of the programs could
    // not do (a normal map or a mask on a set the models do not carry, a program it could not read).
    manifest.surfaceCounts = surfaceCounts(surfaceUse);
    // Which late world the layout and its models were converted from (finalnames.mjs), which `status` and the
    // walk grid's ask read.
    withLate(manifest, vfs, 'snapshot');
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    console.log(`flora: ${flora.models} models for ${flora.families} families${flora.missing ? `, ${flora.missing} appearances missing` : ''}${flora.particles ? `, ${flora.particles} particle effects skipped` : ''}`);
    // Its places from what stands: an earlier port the judge left out is no port of any state.
    writePois(vfs, planet, snap, droppedIds.size ? entries.filter((e) => !droppedIds.has(e.node.id)) : entries, cx, cz, outDir);
    // The gates one world's zones are walked between, joined to the places beside them. It reads the
    // layout.json written a few lines above, so it needs nothing from the snapshot, and a world with
    // no gates in its layout writes no file and prints nothing at all.
    writeZoneGates(vfs, planet, outDir);
    const fx = manifest.categories.layout.filter((m) => m.particle);
    const attached = manifest.categories.layout.reduce((n, m) => n + (m.effects?.length ?? 0), 0);
    console.log(`layout: ${objects.length} objects, ${manifest.categories.layout.length} models -> ${join(outDir, 'layout.json')}`);
    console.log(surfaceCountsLine(surfaceCounts(surfaceUse)));
    surfaceUse = null;
    if (fx.length || attached) console.log(`particles: ${fx.length} effects placed on their own (${objects.filter((o) => fx.some((m) => m.id === o.model)).length} placements), ${attached} attached to models, ${particleTextures.get(resolve(outDir))?.size ?? 0} textures`);
    const withCells = manifest.categories.layout.filter((m) => m.cells);
    console.log(`buildings: ${withCells.length} models with cells, ${withCells.filter((m) => m.portals && m.portals.length).length} with portals`);
    writeFloors(outDir, manifest.categories.layout.map((m) => m.id));
    console.log(`terrain: ${terrainFile ?? 'not found'}, ${objects.filter((o) => o.layer).length} objects with terrain modification layers (${new Set(objects.map((o) => o.layer).filter(Boolean)).size} files)`);
    for (const [reason, count] of Object.entries(skipped).sort((a, b) => b[1] - a[1])) {
      console.log(`  skipped ${count}: ${reason}`);
      for (const ex of [...(examples[reason] ?? [])].slice(0, 3)) console.log(`      e.g. ${ex}`);
    }
    printEffectSummary();
}

/** What the mobiles units' conversion code is, so a record written by other code is noticed. */
function mobilesCodeStamp() {
  const modules = ['mobiles.mjs', 'mobilescan.mjs', 'skeletal.mjs', 'glb.mjs', 'texrender.mjs', 'customize.mjs', 'sht.mjs', 'dds.mjs', 'tga.mjs', 'png.mjs', 'eff.mjs', 'iff.mjs', 'objtemplate.mjs', 'mounts.mjs', 'surface.mjs', 'layers.mjs', '../../src/swg/normalDecode.ts'];
  const texts = modules.map((f) => readFileSync(new URL(`./${f}`, import.meta.url), 'utf8'));
  // cli.mjs changes for every command, so only the functions a unit runs are taken from it.
  for (const fn of [convertSat, skinnedTexture, textureFor, normalFor, surfaceFor, alphaFromEffect, noteVariables, customizationList, convertWearableMesh]) texts.push(String(fn));
  return M.codeStampOf(texts);
}

/** The disk a mobiles run writes to, as paths relative to <out-dir>. Writes are atomic. */
function mobilesIo(outRoot) {
  const at = (rel) => join(outRoot, rel);
  const walk = (rel, out = []) => {
    let names;
    try {
      names = readdirSync(at(rel), { withFileTypes: true });
    } catch {
      return out;
    }
    for (const e of names) {
      const child = `${rel}/${e.name}`;
      if (e.isDirectory()) walk(child, out);
      else out.push(child);
    }
    return out;
  };
  const io = {
    exists: (rel) => existsSync(at(rel)),
    // As its converter wrote it: a unit whose pictures were packed since is the unit it was.
    size: convertedSizes(outRoot),
    readFile: (rel) => readFileSync(at(rel)),
    readJson: (rel) => {
      try {
        return JSON.parse(readFileSync(at(rel), 'utf8'));
      } catch {
        return null;
      }
    },
    writeFileAtomic: (rel, bytes) => {
      mkdirSync(dirname(at(rel)), { recursive: true });
      writeFileSync(`${at(rel)}.write`, bytes);
      renameSync(`${at(rel)}.write`, at(rel));
    },
    writeJsonAtomic: (rel, value, indent = 1) => io.writeFileAtomic(rel, JSON.stringify(value, null, indent || undefined)),
    remove: (rel) => rmSync(at(rel), { recursive: true, force: true }),
    rename: (from, to) => {
      mkdirSync(dirname(at(to)), { recursive: true });
      rmSync(at(to), { recursive: true, force: true });
      try {
        renameSync(at(from), at(to));
      } catch (err) {
        if (err.code !== 'EPERM') throw err;
        // Windows: something held it open for a moment (a file viewer, an unzip). One retry, then say so.
        const until = Date.now() + 200;
        while (Date.now() < until);
        try {
          renameSync(at(from), at(to));
        } catch {
          throw new Error(`could not replace ${to}: close anything holding it open (a file viewer, an unzip), then run again with --skip-existing`);
        }
      }
    },
    listFiles: (rel) => walk(rel),
  };
  return io;
}

/** The conversions a mobiles run needs: a plain model, a parts character, a wearable folder. */
function mobilesConvert(vfs, outRoot) {
  const at = (rel) => join(outRoot, rel);
  const warningsOf = (info) => [...info.missing.map((m) => `missing ${m}`), ...info.skipped];
  return {
    // `wear`: what a body of ours is dressed in at conversion (a garment of ours on the body its fits name).
    model(sat, outRel, values, wear = []) {
      const info = convertSat(vfs, sat, at(outRel), { animations: false, variables: new Map(Object.entries(values)), wear });
      if (!info.meshes.some((m) => m.shaders > 0)) throw new Error('no mesh survived');
      return {
        joints: info.joints,
        triangles: info.meshes.reduce((a, m) => a + m.triangles, 0),
        meshes: info.meshes.filter((m) => m.shaders > 0).map((m) => basename(m.file).replace(/\.[^.]+$/, '')),
        bounds: info.bounds ?? null,
        warnings: warningsOf(info),
      };
    },
    parts(sat, dirRel, values, { id, anims, gender }) {
      const info = convertSat(vfs, sat, null, { animations: false, variables: new Map(Object.entries(values)), parts: { dir: at(dirRel), rig: 'rig' } });
      writeFileSync(join(at(dirRel), 'parts.json'), JSON.stringify({
        id, species: null, gender, template: null, skeleton: info.skeleton, rig: info.rig, anims, joints: info.joints,
        defaultWear: info.parts.filter((p) => p.occlusionLayer > 0).map((p) => p.name),
        clips: [], clipSpeeds: {}, parts: info.parts,
        customization: [...info.customization], variables: customizationList(vfs, info), values,
      }, null, 2));
      return {
        joints: info.joints,
        triangles: info.parts.reduce((a, p) => a + p.triangles, 0),
        meshes: info.parts.map((p) => p.name),
        bounds: info.bounds ?? null,
        recipes: info.recipes ?? 0,
        images: info.images ?? 0,
        warnings: warningsOf(info),
      };
    },
    wearables(dirRel, plan) {
      const dir = at(dirRel);
      mkdirSync(dir, { recursive: true });
      const skeleton = MS.loadSkeletonSet(vfs, plan.skeletons);
      const skin = skinData(skeleton, [], { flipX: true });
      const recipes = [];
      const recipeKeys = new Set();
      const registry = new ImageRegistry((id, bytes) => {
        mkdirSync(join(dir, 'customize'), { recursive: true });
        writeFileSync(join(dir, 'customize', id), bytes);
      });
      const items = [];
      const failed = [];
      for (const { lmg, part } of plan.meshes) {
        // A fresh render context per mesh, so the images one piece decoded are released before the next.
        const info = { missing: [], skipped: [], customization: new Set(), variables: new Map(), textureRenderers: [], shaderNotes: new Set() };
        const entry = convertWearableMesh(vfs, lmg, { skeleton, skin, outDir: dir, ctx: renderContext(), info, recipes, recipeKeys, registry });
        if (!entry) {
          failed.push(part);
          continue;
        }
        items.push({ id: `npc_${entry.name.replace(/_l\d+$/, '')}`, template: '', kind: /hair/.test(lmg) ? 'hair' : 'wearables', sat: '', gender: plan.gender, parts: [entry], variables: customizationList(vfs, info) });
      }
      // Stamped, so `status` can tell a pack converted before a change to how a surface is read from one
  // converted after it. The wardrobe, the weapons, the player and the mobiles carried no stamp at
  // all, which is the hole CLAUDE.md has been warning about: nothing would ever ask for them again.
  writeFileSync(join(dir, 'wardrobe.json'), JSON.stringify({ species: plan.folder, gender: plan.gender, skeleton: plan.skeleton, materialFormat: MATERIAL_FORMAT, items }, null, 2));
      if (recipes.length) writeFileSync(join(dir, 'customize.json'), JSON.stringify({ images: 'customize/', recipes, palettes: exportPalettes(vfs, recipes.flatMap((r) => palettesOf(r))) }, null, 1));
      return { items: items.map((i) => i.id), failed };
    },
    clearCaches() {
      textureCache.clear();
      surfaceCache.clear();
      // The normal maps and masks read so far go with the readers that hold them.
      surfaceReaderSets.delete(vfs);
    },
  };
}

switch (cmd) {
  case 'verify': {
    if (!pos[1]) usage();
    console.error('hashing every archive; large installs take a few minutes');
    const results = await classifyDirectory(pos[1], (r, done, total) => {
      console.log(`[${String(done).padStart(3)}/${total}] ${r.file.padEnd(34)} ${String(r.size).padStart(12)}  ${r.verdict}`);
    });
    const retail = results.filter((r) => r.set).length;
    console.log(`\n${retail} retail archives, ${results.length - retail} unknown or modified, of ${results.length}`);
    break;
  }
  case 'headers': {
    if (!pos[1]) usage();
    for (const f of readdirSync(pos[1]).filter((x) => x.toLowerCase().endsWith('.tre')).sort()) {
      const h = readHeader(join(pos[1], f));
      let status = 'ok';
      try {
        const t = openTre(join(pos[1], f));
        if (t.dataOnly) status = 'data-only (6000), read through the .toc index';
        t.close();
      } catch (err) {
        status = `FAIL ${err.message}`;
      }
      console.log(`${f.padEnd(34)} ${JSON.stringify(h.magic)} ${h.fields.join(' ')}  ${status}`);
    }
    break;
  }
  case 'list': {
    // <swg-dir> <text>: every mounted file whose name contains the text, with the archive it comes from.
    const vfs = mount(pos[1]);
    for (const name of vfs.list(pos[2])) {
      const held = vfs.versions(name);
      console.log(`${name}${held.length ? `  (${held[held.length - 1].archive})` : ''}`);
    }
    break;
  }
  case 'extract': {
    const vfs = mount(pos[1]);
    mkdirSync(dirname(pos[3]), { recursive: true });
    writeFileSync(pos[3], vfs.read(pos[2]));
    console.log(`wrote ${pos[3]}`);
    break;
  }
  case 'dump': {
    let buf;
    if (pos[2]) buf = mount(pos[1]).read(pos[2]);
    else if (existsSync(pos[1]) && statSync(pos[1]).isFile()) buf = readFileSync(pos[1]);
    else usage();
    console.log(dump(parseIff(buf), 0, [], flags.has('--strings')).join('\n'));
    if (flags.has('--hex')) {
      // Every chunk's bytes as hex, the text they spell, and the floats each aligned four would be:
      // the way to decode a chunk whose layout is unknown (a client data file's, a cockpit's).
      const hex = (node, depth) => {
        const pad = '  '.repeat(depth);
        if (isForm(node)) {
          console.log(`${pad}FORM ${node.type}`);
          for (const c of node.children) hex(c, depth + 1);
          return;
        }
        const d = node.data;
        console.log(`${pad}${node.tag} ${d.length} bytes`);
        for (let o = 0; o < d.length; o += 16) {
          const slice = d.subarray(o, Math.min(o + 16, d.length));
          const bytes = [...slice].map((b) => b.toString(16).padStart(2, '0')).join(' ');
          const text = [...slice].map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.')).join('');
          const floats = [];
          for (let i = 0; i + 4 <= slice.length; i += 4) floats.push(slice.readFloatLE(i).toPrecision(4));
          console.log(`${pad}  ${o.toString(16).padStart(4, '0')}  ${bytes.padEnd(48)} |${text.padEnd(16)}| ${floats.join(' ')}`);
        }
      };
      console.log('');
      hex(parseIff(buf), 0);
    }
    break;
  }
  case 'ash': {
    // <swg-dir> <appearance/x.sat | object/.../shared_x.iff | appearance/ash/x.ash>: the animation state
    // hierarchy behind a skeletal appearance, every state with the strings it carries, for reading how
    // the game picks its loops (a pistol's combat stance) from names the logical table alone does not show.
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    let file = pos[2].replace(/\\/g, '/');
    if (/\.iff$/i.test(file)) {
      const a = resolveTemplateString(vfs, file, ['appearanceFilename'], new Map());
      if (!a) throw new Error(`${file}: no appearanceFilename in its template chain`);
      file = a.replace(/\\/g, '/').replace(/^\//, '');
    }
    let latNames = null;
    if (/\.sat$/i.test(file)) {
      const sat = parseSat(readIff(vfs, file));
      const latFile = sat.animationTables.get(sat.skeletons[0]?.file.toLowerCase()) ?? [...sat.animationTables.values()][0];
      const lat = parseLat(readIff(vfs, latFile));
      latNames = new Set(lat.logical.map((n) => n.toLowerCase()));
      console.log(`${file}: logical table ${latFile} (${lat.logical.length} logical names read of the ${lat.count} it declares, ${lat.entries.length} clips once the selectors are unwrapped), hierarchy ${lat.hierarchy}`);
      file = lat.hierarchy.replace(/\\/g, '/').replace(/^\//, '');
    }
    if (!vfs.has(file)) throw new Error(`${file}: not in the archives`);
    const strings = (data) => {
      const out = [];
      let cur = '';
      for (const b of data) {
        if (b >= 0x20 && b < 0x7f) cur += String.fromCharCode(b);
        else {
          if (cur.length >= 3) out.push(cur);
          cur = '';
        }
      }
      if (cur.length >= 3) out.push(cur);
      return out;
    };
    const walk = (node, depth, lines) => {
      const pad = '  '.repeat(depth);
      if (isForm(node)) {
        lines.push(`${pad}FORM ${node.type}`);
        for (const c of node.children) walk(c, depth + 1, lines);
      } else {
        const str = strings(node.data);
        const nums = node.data.length <= 16 ? ` [${[...node.data].map((b) => b.toString(16).padStart(2, '0')).join(' ')}]` : '';
        lines.push(`${pad}${node.tag} (${node.data.length} bytes)${str.length ? ` ${str.join(' | ')}` : nums}`);
      }
      return lines;
    };
    const root = parseIff(vfs.read(file));
    // The states, each with its idle's logical name, its actions and its links, and which of the
    // logical names the table lacks: those the game cannot play from this table.
    if (latNames) {
      const states = [];
      const missing = new Map();
      const known = (n) => latNames.has(n.toLowerCase());
      const note = (n, where) => { if (!known(n)) missing.set(n, (missing.get(n) ?? []).concat(where)); };
      const visit = (node, path) => {
        if (!isForm(node)) return;
        if (node.type === 'STAT') {
          const info = node.children.find((c) => !isForm(c) && c.tag === 'INFO');
          const [name, idle] = info ? strings(info.data) : ['?'];
          const here = [...path, name ?? '?'];
          const state = { path: here.join('/'), idle: idle ?? null, actions: [], links: [] };
          for (const c of node.children) {
            if (!isForm(c)) continue;
            if (c.type === 'ACTS') {
              const acts = (f) => { for (const a of f.children) { if (isForm(a)) acts(a); else if (a.tag === 'ACTN') { const [act, logical] = strings(a.data); state.actions.push(`${act}=${logical ?? '?'}`); if (logical) note(logical, `${state.path} action ${act}`); } } };
              acts(c);
            } else if (c.type === 'LNKS') {
              for (const l of c.children) if (!isForm(l) && l.tag === 'LINK') { const parts = strings(l.data); const last = parts[parts.length - 1]; const trn = parts.length > 1 && /^(trn_|rea_|add_|loop_)|_to_/.test(last) ? last : null; state.links.push(`${(trn ? parts.slice(0, -1) : parts).join('/')}${trn ? ` via ${trn}` : ''}`); if (trn) note(trn, `${state.path} link`); }
            } else if (c.type === 'CHLD') for (const child of c.children) visit(child, here);
          }
          if (idle) note(idle, `${state.path} idle`);
          states.push(state);
          return;
        }
        for (const c of node.children) visit(c, path);
      };
      visit(root, []);
      const find = options.find ? String(options.find).toLowerCase() : null;
      const shown = find ? states.filter((st) => st.path.toLowerCase().includes(find)) : states;
      console.log(`${file}: ${states.length} states${find ? `, ${shown.length} under "${find}"` : ''}`);
      for (const st of shown) {
        console.log(`${st.path}: idle ${st.idle ?? '(none)'}${st.idle && !known(st.idle) ? ' [NOT IN TABLE]' : ''}`);
        if (st.actions.length) console.log(`    actions: ${st.actions.map((a) => (known(a.split('=')[1]) ? a : `${a} [NOT IN TABLE]`)).join(', ')}`);
        if (st.links.length) console.log(`    links: ${st.links.join(', ')}`);
      }
      const relevant = [...missing.entries()].filter(([, w]) => !find || w.some((x) => x.toLowerCase().includes(find)));
      console.log(`\n${relevant.length} logical names the hierarchy uses that the table lacks${find ? ` (under "${find}")` : ''}:`);
      for (const [n, w] of relevant) console.log(`  ${n}  (${w.length} uses, e.g. ${w[0]})`);
      break;
    }
    const lines = walk(root, 0, []);
    const find = options.find ? String(options.find).toLowerCase() : null;
    console.log(`${file}: ${lines.length} lines${find ? `, those with "${find}" and their forms` : ''}`);
    if (!find) console.log(lines.join('\n'));
    else {
      const stack = [];
      for (const line of lines) {
        const depth = line.search(/\S/) / 2;
        stack.length = depth;
        stack[depth] = line;
        if (line.toLowerCase().includes(find)) {
          for (let d = 0; d <= depth; d++) if (stack[d] && !stack[d].printed) { console.log(stack[d]); stack[d] = Object.assign(new String(stack[d]), { printed: true }); }
        }
      }
    }
    break;
  }
  case 'template': {
    const vfs = mount(pos[1]);
    let path = pos[2];
    for (let depth = 0; depth < 8 && path; depth++) {
      if (!vfs.has(path)) {
        console.log(`${path}: missing`);
        break;
      }
      const t = readTemplate(parseIff(vfs.read(path)));
      console.log(`${path}  [${t.type}]  base: ${t.base ?? '(none)'}`);
      for (const [name, buf] of t.params) console.log(`  ${name} = ${stringParam(buf) ?? `<${buf.length} bytes, type ${buf[0]}>`}`);
      path = stringParam(t.params.get('sharedTemplate')) ?? t.base;
    }
    break;
  }
  case 'materials': {
    // Every shader an appearance uses, cell by cell for a portal building, with what the converter
    // makes of it: its effect, its alpha mode and whether it is glass by name. A window the runtime
    // does not clear is a shader without the mark: name it with --glass= and convert the ship again.
    if (!pos[2] && !options.ship) usage();
    const vfs = mount(pos[1]);
    let appearance = pos[2];
    if (options.ship || /\.iff$/i.test(appearance ?? '')) {
      // A ship by its garage id (--ship=yt2400) or any object template: its appearance is resolved as the ships command does.
      let template = appearance;
      if (options.ship) {
        const { shipLabelOf } = await import('./ships.mjs');
        const { galleryTemplates } = await import('./gallery.mjs');
        template = galleryTemplates(vfs, 'object/ship/player/').find((t) => shipLabelOf(t) === options.ship);
        if (!template) throw new Error(`no player ship is called ${options.ship} (the ids are the ships command's)`);
      }
      const r = resolveTemplateMesh(vfs, template, new Map());
      if (r.skip) throw new Error(`${template}: ${r.skip}`);
      const single = r.parts.length === 1 && !r.parts[0].transform && !r.effects?.length && !r.parts[0].hardpoints?.length;
      appearance = single ? r.parts[0].mesh : r.appearance;
      console.log(`${template} -> ${appearance}`);
    }
    const { mesh, cells } = loadAppearanceMesh(vfs, appearance);
    const use = new Map();
    const note = (g, where) => {
      const u = use.get(g.shader) ?? use.set(g.shader, { tris: 0, cells: new Set() }).get(g.shader);
      u.tris += g.primitives.reduce((m, p) => m + p.indices.length / 3, 0);
      u.cells.add(where);
    };
    if (cells) for (const c of cells) for (const g of c.groups) note(g, `${c.index}:${c.name}`);
    else for (const g of mesh.groups) note(g, '-');
    console.log(`${appearance}: ${use.size} shaders${cells ? `, ${cells.length} cells` : ''}`);
    for (const [shader, u] of [...use.entries()].sort((a, b) => b[1].tris - a[1].tris)) {
      let line = `  ${shader}  ${u.tris} tris`;
      try {
        // A flip-book's texture is its first frame and its effect its base's; an inline effect is read too.
        const described = describeSurface(vfs, shader, surfaceCache);
        const main = described.main;
        const effect = described.effect;
        const hasAlpha = main && vfs.has(main) ? decodeDds(vfs.read(main)).hasAlpha : null;
        const byEffect = described.inline ? alphaModeFor({ alphaBlend: !!described.pass?.anyBlend, alphaTest: !!described.pass?.anyTest }) : alphaFromEffect(vfs, effect, effectAlphaMode(effect));
        const invisible = /invisible/i.test(effect ?? '');
        const decided = invisible ? 'invisible (collision only)' : `${byEffect}${GLASS_NAMED.test(`${shader} ${main ?? ''}`) ? ' (glass by name: casts no shadow, clears while someone is aboard)' : ''}`;
        line += `\n      effect ${effect ?? (described.inline ? '(inline)' : '(none)')}  texture ${main ?? '(none)'}${hasAlpha === null ? '' : hasAlpha ? ' with alpha' : ' no alpha'}  -> ${decided}`;
        // A ship's paint shaders are drawn as the ships command bakes them: every pass at the shader's defaults.
        if (!invisible) {
          const entry = textureFor(vfs, shader, { paint: !!options.ship });
          line += `\n      surface: ${surfaceLine(entry, described)}`;
          // The normal map's decode by slot, the shine's source, the MATL's colour and power, and the cube.
          const shine = shineLine(entry, described);
          if (shine) line += `\n      ${shine}`;
        }
        const painted = options.ship && isCustomizableShader(vfs, shader) ? loadShader(vfs, shader, paintContext) : null;
        // One line per variable: a pattern's TX1D operations (MAIN and HUEB) each name the same one.
        if (isPaintShader(painted)) line += `\n      paint: baked at its defaults (${painted.textureFiles.get('MAIN')}), ${[...new Set(describeVariables(painted.variables))].join('; ')}`;
      } catch (err) {
        line += `\n      unreadable: ${err.message}`;
      }
      if (cells) line += `\n      in cells ${[...u.cells].join(', ')}`;
      console.log(line);
    }
    // The hardpoints, cell by cell: the seats, the engines, and whatever names the way in.
    const hps = cells ? cells.map((c) => ({ where: `${c.index}:${c.name}`, hardpoints: c.hardpoints })) : [{ where: '-', hardpoints: mesh.hardpoints }];
    const count = hps.reduce((n, h) => n + h.hardpoints.length, 0);
    console.log(`${count} hardpoints`);
    for (const h of hps) if (h.hardpoints.length) console.log(`  ${h.where}: ${h.hardpoints.map((hp) => `${hp.name} (${hp.position.map((v) => v.toFixed(1)).join(',')})`).join('  ')}`);
    break;
  }
  case 'shader': {
    const vfs = mount(pos[1]);
    const { main, slots, effect, alphaMode } = shaderTextures(parseIff(vfs.read(pos[2])));
    console.log(`effect: ${effect ?? '(none)'}  alpha by name: ${alphaMode}  alpha by effect file: ${alphaFromEffect(vfs, effect, alphaMode)}`);
    for (const s of slots) console.log(`${s.slot}  ${s.path}${s.path === main ? '  (main)' : ''}`);
    // What the shader's forms and its effect's first pass say (flip-books, scroll, split alpha,
    // glow), and what the converter makes of it.
    const described = describeSurface(vfs, pos[2], surfaceCache);
    for (const l of describeLines(described)) console.log(l);
    const entry = textureFor(vfs, pos[2]);
    console.log(`decision: ${entry ? `${entry.alphaMode}; ${surfaceLine(entry, described)}` : 'no texture: drawn untextured'}`);
    const shine = shineLine(entry, described);
    if (shine) console.log(`          ${shine}`);
    break;
  }
  case 'loading': {
    // <swg-dir> <out-dir> [--match=...] [--list]: the client's loading-screen pictures, one per
    // planet, found by name among the UI textures (the archives name them after the planet), as
    // PNGs the game's loading screen colours in as the world arrives.
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    const match = options.match ? new RegExp(options.match, 'i') : /ui_(load|loading)|load(ing)?_?screen|loadscreen/i;
    const candidates = vfs.list('texture/').filter((n) => /\.dds$/i.test(n) && match.test(n));
    if (options.list || !candidates.length) {
      console.log(candidates.length ? `${candidates.length} loading-screen textures:` : `no texture matches ${match}; every UI texture with "load" in its name:`);
      for (const n of candidates.length ? candidates : vfs.list('texture/').filter((n) => /load/i.test(n))) console.log(`  ${n}`);
      if (!candidates.length) console.log('pick a pattern from these and run again with --match=<pattern>');
      if (options.list) break;
    }
    const outDir = join(pos[2], 'loading');
    mkdirSync(outDir, { recursive: true });
    const planets = [['tatooine', /tatooine|tat\b/], ['naboo', /naboo/], ['corellia', /corellia|corel/], ['dantooine', /dantooine|dant/], ['lok', /\blok|_lok/], ['endor', /endor/], ['dathomir', /dathomir|dath/], ['yavin4', /yavin/], ['talus', /talus/], ['rori', /rori/], ['mustafar', /mustafar|must/], ['kashyyyk', /kashyyyk|kash/]];
    const index = {};
    for (const [id, re] of planets) {
      // The largest matching texture: the client keeps a small and a large of some.
      const hits = candidates.filter((n) => re.test(basename(n)));
      if (!hits.length) continue;
      let best = null;
      for (const n of hits) {
        try {
          const dds = decodeDds(vfs.read(n));
          if (!best || dds.width * dds.height > best.dds.width * best.dds.height) best = { name: n, dds };
        } catch (err) {
          console.log(`  ${n}: ${err.message}`);
        }
      }
      if (!best) continue;
      const img = downscaleRgba(best.dds, 2048);
      // Loading screens have no transparency: whatever the alpha holds is not for the picture.
      for (let i = 3; i < img.rgba.length; i += 4) img.rgba[i] = 255;
      writeFileSync(join(outDir, `${id}.png`), encodePng(img.width, img.height, img.rgba));
      index[id] = { file: `${id}.png`, source: best.name, width: img.width, height: img.height };
      console.log(`  ${id.padEnd(10)} <- ${best.name} (${best.dds.width}x${best.dds.height}${hits.length > 1 ? `, of ${hits.length}` : ''})`);
    }
    const pictured = Object.keys(index).length;
    // Keyed by planet id, each row `{ file }` with the rest beside it, and its late stamp under `late`, which no planet is
    // called. The game reads it (`loadingPicture` in src/world/packFiles.ts) to know which worlds have a picture: it asks
    // for `row.file` only where the index lists the world, and draws its own for every other, so re-keying this file or
    // writing a picture it does not list takes that world's loading picture away. `status` and the converter's driver
    // read it too.
    writeFileSync(join(outDir, 'index.json'), JSON.stringify(withLate(index, vfs, 'loading'), null, 2));
    const missing = planets.map(([id]) => id).filter((id) => !index[id]);
    console.log(`-> ${outDir}: ${pictured} planets${missing.length ? `; none found for ${missing.join(', ')} (the game draws its own)` : ''}`);
    break;
  }
  case 'texture': {
    const vfs = mount(pos[1]);
    const dds = decodeDds(vfs.read(pos[2]));
    mkdirSync(dirname(pos[3]), { recursive: true });
    writeFileSync(pos[3], encodePng(dds.width, dds.height, dds.rgba));
    console.log(`${pos[2]} ${dds.width}x${dds.height} ${dds.format}${dds.hasAlpha ? ' with alpha' : ''} -> ${pos[3]}`);
    break;
  }
  case 'msh': {
    const vfs = mount(pos[1]);
    const r = convertOne(vfs, pos[2], pos[3]);
    console.log(`${r.meshPath} -> ${pos[3]} (${r.tris} triangles, ${r.textured}/${r.shaders.length} shaders textured: ${r.shaders.join(', ')})`);
    for (const w of r.warnings) console.log(`  warning: ${w}`);
    break;
  }
  case 'pack': {
    if (!pos[3]) usage();
    const vfs = mount(pos[1]);
    const spec = JSON.parse(readFileSync(pos[2], 'utf8'));
    buildPack(vfs, spec, pos[3], (meshPath, out) => convertOne(vfs, meshPath, out));
    printEffectSummary();
    break;
  }
  case 'planets': {
    if (!pos[1]) usage();
    const vfs = mount(pos[1]);
    for (const planet of snapshotPlanets(vfs)) {
      const { snap, entries, buildout } = loadPlanetObjects(vfs, planet);
      const centre = autoCenter(snap, entries);
      const known = GAME_PLANETS.includes(planet);
      const events = buildout.eventList?.length ? `; event-only areas: ${buildout.eventList.map((e) => `${e.area} (${e.rows} rows, "${e.event}")`).join(', ')}` : '';
      console.log(`${planet.padEnd(12)} ${String(snap.nodes.length).padStart(6)} objects (${buildout.objects} from buildouts), terrain ${vfs.has(`terrain/${planet}.trn`) ? 'yes' : 'no '}, centre ${centre.x.toFixed(0)},${centre.z.toFixed(0)} (${centre.why})${known ? '' : '  [not a planet in the game]'}${events}`);
    }
    break;
  }

  case 'flora': {
    // Only the flora models, for packs converted already: <swg-dir> <planet>|all <out-dir>
    if (!pos[3]) usage();
    const vfs = mount(pos[1]);
    const { parseTerrainTemplate } = await import('../../src/swg/terrain/trn.ts');
    const planets = pos[2] === 'all' ? snapshotPlanets(vfs).filter((p) => GAME_PLANETS.includes(p)) : [pos[2]];
    for (const planet of planets) {
      const outDir = pos[2] === 'all' ? join(pos[3], planet) : pos[3];
      const trnPath = `terrain/${planet}.trn`;
      if (!vfs.has(trnPath)) {
        console.warn(`no ${trnPath} in archives`);
        continue;
      }
      const manifestPath = join(outDir, 'manifest.json');
      const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { planet, categories: {} };
      mkdirSync(outDir, { recursive: true });
      console.log(`=== ${planet} ===`);
      const flora = convertFlora(vfs, parseTerrainTemplate(new Uint8Array(vfs.read(trnPath))), outDir, manifest);
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
      console.log(`flora: ${flora.models} models for ${flora.families} families${flora.missing ? `, ${flora.missing} appearances missing` : ''}${flora.particles ? `, ${flora.particles} particle effects skipped` : ''}`);
    }
    printEffectSummary();
    break;
  }

  case 'creatures': {
    // <swg-dir> <out-dir>: the creature of every planet the game spawns, as skinned GLBs under <out-dir>/creatures/
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    // <swg-dir> <out-dir> [--no-mounts] [--match=bantha]: the planets' creatures, then every
    // creature the game's saddle map lists as mountable (the banthas, dewbacks, kaadu, cu pa,
    // varactyls, tauntauns and the rest), each converted with the clips the game drives and the
    // hardpoints its body carries (a mount's saddle point, under its joint), and every saddle the
    // mount tables name into <out-dir>/creatures/saddles/, once each.
    const outDir = join(pos[2], 'creatures');
    const saddlesDone = new Map(); // saddle appearance (lower-cased) -> { file, player }
    mkdirSync(outDir, { recursive: true });
    const wanted = Object.entries(CREATURES).map(([id, template]) => ({ id, template, mount: false }));
    const mounts = flags.has('--no-mounts') ? [] : mountCreatures(vfs);
    for (const m of mounts) {
      const have = wanted.find((w) => w.id === m.id);
      if (have) have.mount = true;
      else wanted.push({ id: m.id, template: m.template, mount: true });
    }
    // The mounts of ours (oursEntries.mjs), after every template's: a saddled body no template names, ridden as the mount
    // it is another make of is ridden (its row of the mount tables, by that mount's own appearance).
    const ours = oursTable();
    const oursPlan = flags.has('--no-mounts') ? { take: [], missing: 0 } : oursMounts(ours, wanted, (p) => vfs.has(p));
    const oursCount = { taken: 0, missing: oursPlan.missing };
    wanted.push(...oursPlan.take);
    const match = options.match ? new RegExp(options.match, 'i') : null;
    const list = [];
    // A matched run redoes some creatures and keeps the rest of the manifest as it was.
    const old = match && existsSync(join(outDir, 'manifest.json')) ? JSON.parse(readFileSync(join(outDir, 'manifest.json'), 'utf8')).creatures ?? [] : [];
    const satOf = (template) => {
      const raw = resolveTemplateString(vfs, template, ['appearanceFilename'], new Map());
      return raw ? raw.replace(/\\/g, '/').replace(/^\//, '') : null;
    };
    for (const { id, template, mount, ours: row, like } of wanted) {
      if (match && !match.test(id)) {
        const kept = old.find((c) => c.id === id);
        if (kept) list.push(kept);
        continue;
      }
      const out = join(outDir, `${id}.glb`);
      try {
        // How a rider sits on it, from the mount tables: the saddle its body takes, the riding clip's pose.
        const satPath = row ? row.appearance : satOf(template);
        const ridden = row ? satOf(like) : satPath;
        const ride = ridden ? riderPoseFor(vfs, ridden) : null;
        // Where its saddle hangs: its own mesh's saddle hardpoint, else the one the appearance the
        // tables list carries (bantha_hue.sat for bantha.sat) when both are built on one skeleton.
        let pick = null;
        if (satPath && vfs.has(satPath)) {
          const own = satHardpoints(vfs, satPath);
          const listedSat = ride?.sat ? String(ride.sat).replace(/\\/g, '/').replace(/^\//, '') : null;
          const listed = !own.hardpoints.some((h) => h.name.toLowerCase() === 'saddle') && listedSat && listedSat.toLowerCase() !== satPath.toLowerCase() && vfs.has(listedSat) ? satHardpoints(vfs, listedSat) : null;
          pick = pickSaddleHardpoint({ own: own.hardpoints, ownSkeleton: own.skeleton, ownSat: satPath, listed: listed?.hardpoints ?? [], listedSkeleton: listed?.skeleton ?? '', listedSat });
        }
        const info = convertSat(vfs, template, out, { animations: CREATURE_CLIPS, hardpoints: true, extraHardpoints: pick && pick.from !== satPath ? [pick.hardpoint] : [] });
        const hardpointNames = (info.hardpoints ?? []).map((h) => h.name);
        const onJoint = (info.hardpoints ?? []).find((h) => h.name.toLowerCase() === 'saddle') ?? null;
        // The saddle the tables name (an .apt; the basilisk's is its own .sat), converted once per run.
        let saddle = null;
        if (ride?.saddle && /\.apt$/i.test(ride.saddle)) {
          const appearance = String(ride.saddle).replace(/\\/g, '/').replace(/^\//, '');
          let conv = saddlesDone.get(appearance.toLowerCase());
          if (!conv) {
            conv = { file: null, player: null };
            const name = basename(appearance).replace(/\.[^.]+$/, '');
            if (!vfs.has(appearance)) console.warn(`${id}: its saddle ${appearance} is not in the archives`);
            else {
              try {
                const r = convertOne(vfs, appearance, join(outDir, 'saddles', `${name}.glb`));
                // Where the rider's pelvis goes, in the saddle's own frame (the game's space; saddleEntry mirrors it).
                conv = { file: `creatures/saddles/${name}.glb`, player: r.mesh.hardpoints.find((h) => String(h.name).toLowerCase() === 'player')?.position ?? null };
                console.log(`  saddle ${appearance}: ${r.tris} tris, ${conv.player ? `rider point ${conv.player.map((n) => n.toFixed(3)).join(', ')}` : 'NO RIDER POINT'}`);
              } catch (err) {
                console.warn(`${id}: its saddle ${appearance} did not convert: ${err.message}`);
              }
            }
            saddlesDone.set(appearance.toLowerCase(), conv);
          }
          saddle = saddleEntry({ appearance, file: conv.file, player: conv.player, joint: onJoint?.joint ?? null, from: onJoint ? (pick?.from ?? info.sat) : null });
        }
        if (row) oursCount.taken++;
        list.push({ id, file: `creatures/${id}.glb`, template: row ? null : template, ...(row ? { name: row.name, ours: true, like: row.like } : {}), clips: info.animations, clipSpeeds: info.clipSpeeds ?? {}, bounds: info.bounds, ...(ride ? { riderPose: ride.pose } : {}), ...(mount ? { mount: true } : {}), hardpoints: hardpointNames, ...(saddle ? { saddle } : {}) });
        const seated = saddle?.joint ? `, saddle on its ${saddle.joint} joint` : saddle ? ', saddle where the back is guessed' : hardpointNames.some((n) => n.toLowerCase() === 'player') ? ', rides its own player point' : '';
        console.log(`${id}: ${info.joints} joints, ${info.meshes.reduce((a, m) => a + m.triangles, 0)} tris, clips ${info.animations.join(', ')}${info.missing.length ? `, missing ${info.missing.length}` : ''}${ride ? `, ridden as ${ride.pose}` : ', not in the mount tables'}${mount ? ' (a mount)' : ''}${seated}`);
      } catch (err) {
        console.warn(`${id}: ${err.message}`);
      }
    }
    // Stamped, so `status` can tell creatures converted before a change to how a surface is read: they
    // carried none, and nothing would ever have asked for them again. A matched run keeps the rest of the
    // list as it was converted, so it keeps the stamp the list had.
    const oldCreatures = match && existsSync(join(outDir, 'manifest.json')) ? JSON.parse(readFileSync(join(outDir, 'manifest.json'), 'utf8')) : null;
    const creaturesFormat = match ? Math.min(MATERIAL_FORMAT, oldCreatures?.materialFormat ?? 1) : MATERIAL_FORMAT;
    // And its late stamp the same way: a matched run keeps the one the list had (`lateFor`).
    const creaturesLate = lateFor(vfs, 'creatures', { partial: !!match, old: oldCreatures });
    // And that the mounts were looked for as they are now (`mountCreatures`), by any whole run: one that left them out on
    // purpose (--no-mounts) is not asked for them again.
    const creaturesMounts = match ? oldCreatures?.mountsFormat : MOUNTS_FORMAT;
    // And the entries of ours it stood, by its own key in the table: a matched run keeps the one the list had.
    const creaturesOurs = match || flags.has('--no-mounts') ? (oldCreatures?.ours ?? null) : oursStamp(ours, 'creatures', oursCount.taken, oursCount.missing);
    writeFileSync(join(outDir, 'manifest.json'), JSON.stringify({ materialFormat: creaturesFormat, ...(creaturesMounts ? { mountsFormat: creaturesMounts } : {}), ...(creaturesLate ? { late: creaturesLate } : {}), ...(creaturesOurs ? { ours: creaturesOurs } : {}), creatures: list }, null, 2));
    console.log(`creatures: ${list.length} (${list.filter((c) => c.mount).length} mounts) -> ${join(outDir, 'manifest.json')}`);
    console.log(`   ${oursLine(ours, oursCount.taken, oursCount.missing)}`);
    printEffectSummary();
    break;
  }

  case 'mobiles': {
    // <swg-dir> <out-dir> [--only=...] [--match=re] [--limit=N] [--skip-existing] [--core3=<dir>|none] [--max-variants=32] [--plan]
    // Every creature, droid and person the mobile templates describe, into <out-dir>/mobiles/.
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    const outRoot = pos[2];
    const ours = oursTable();
    // SOE's final names list joins the key only when it applied, so every unit is made again from SOE's final files
    // where it did and kept where it could not; its stamp rides in the catalogue's `options.source.late`.
    const source = M.sourceStampOf({ retailOnly: flags.has('--retail-only'), archives: vfs.archives.map((a) => [basename(a.path).toLowerCase(), statSync(a.path).size]), late: lateStampOf(vfs, 'mobiles') });
    // Each mobile's health and damage from the emulator's own numbers: the Core3 reference kept in the
    // checkout (`core3ref.mjs`), a folder named outright with --core3=<dir>, or none with --core3=none.
    const c3 = core3SourceFor(options);
    let core3Stats = null;
    if (c3 && !c3.missing) {
      core3Stats = c3.core3MobileStats();
      if (!core3Stats.size) {
        console.log(`core3: no mobile stats in ${c3.where}; stats stay heuristic`);
        core3Stats = null;
      }
    } else if (c3?.missing) {
      console.log(`core3: ${c3.missing}; stats stay heuristic`);
    }
    M.runMobiles({
      vfs,
      scan: MS,
      io: mobilesIo(outRoot),
      convert: mobilesConvert(vfs, outRoot),
      source,
      code: mobilesCodeStamp(),
      core3Stats,
      // The bodies of ours (oursEntries.mjs): its NPC rows planned beside the templates. The run stamps its catalogue with
      // the table's `key` itself, and its own text is part of what every mobile is kept by, so the key is changed here.
      ours: { ...ours, key: oursCommandKey(ours, 'mobiles') },
      options: {
        plan: flags.has('--plan'),
        skipExisting: flags.has('--skip-existing'),
        only: options.only ? options.only.split(',').map((k) => k.trim()).filter(Boolean) : null,
        match: options.match ?? null,
        limit: options.limit ? Number(options.limit) : null,
        maxVariants: options['max-variants'] ? Number(options['max-variants']) : 32,
        core3: options.core3 === 'none' ? 'none' : core3Stats ? 'read' : null,
      },
    });
    printEffectSummary();
    break;
  }

  case 'sat': {
    // <swg-dir> <appearance/x.sat | object/mobile/shared_x.iff> <out.glb> [--anim=all|idle,walk,run]
    if (!pos[3]) usage();
    const vfs = mount(pos[1]);
    const info = convertSat(vfs, pos[2], pos[3], { animations: options.anim ?? 'all', variables: customizationValues(options.var), wear: (options.wear ?? '').split(',').map((w) => w.trim()).filter(Boolean) });
    console.log(`${info.sat}: skeleton ${info.skeleton} (${info.joints} joints${info.attached.length ? `, with ${info.attached.join('; ')}` : ''})`);
    for (const m of info.meshes) console.log(`  mesh ${m.file}: ${m.triangles} tris, ${m.shaders} shaders, layer ${m.layer}${m.hidden ? `, ${m.hidden} tris under clothing` : ''}${m.occludes.length ? `, hides ${m.occludes.join(' ')}` : ''}`);
    for (const t of info.textureRenderers) console.log(`  texture renderer ${t}`);
    const fmt = (v) => v.map((x) => (Number.isFinite(x) ? x.toFixed(2) : String(x))).join(' ');
    if (info.bounds) console.log(`  bounds (x mirrored): min ${fmt(info.bounds.min)}, max ${fmt(info.bounds.max)}`);
    for (const e of info.meshExtents ?? []) console.log(`  extent ${e.file}: ${e.vertices} vertices, min ${fmt(e.min)}, max ${fmt(e.max)}`);
    if (info.jointExtent) console.log(`  joints: bind translations within ${fmt(info.jointExtent.min)} to ${fmt(info.jointExtent.max)}; root ${info.rootJoint}`);
    if (info.customization.size) console.log(`  customization (set with --var=name=value,...):\n    ${[...info.customization].join('\n    ')}`);
    console.log(`  animations (${info.animations.length})${info.animationTable ? ` from ${info.animationTable}` : ''}: ${info.animations.join(', ') || 'none'}`);
    if (info.available && (!info.animations.length || options.anim === 'list')) console.log(`  available (${info.available.length}): ${info.available.join(', ')}`);
    if (info.unknownTransforms) console.log(`  ${info.unknownTransforms} vertex weights named joints the skeleton lacks: ${[...info.unknownJoints ?? []].join(', ')}`);
    for (const c of info.clipStats ?? []) console.log(`  clip ${c}`);
    for (const m of info.missing) console.log(`  missing: ${m}`);
    for (const m of info.skipped) console.log(`  skipped: ${m}`);
    console.log(`-> ${pos[3]}`);
    printEffectSummary();
    break;
  }

  case 'player': {
    // <swg-dir> <out-dir> [--template=object/creature/player/shared_human_male.iff] [--wear=...] [--var=...] [--anim=...]
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    const template = (options.template ?? PLAYER_TEMPLATE).replace(/\\/g, '/');
    const id = basename(template).replace(/^shared_/, '').replace(/\.[^.]+$/, '');
    const outDir = join(pos[2], 'player');
    const wear = options.wear === undefined ? DEFAULT_WEAR : options.wear === 'none' ? [] : options.wear.split(',').map((w) => w.trim()).filter(Boolean);
    // --jka=<Jedi Academy GameData or base folder>: its saber attacks, jumps and rolls retargeted onto this skeleton.
    let jka = null;
    const extraClips = options.jka
      ? (joints, info) => {
          const wanted = options['jka-anims'] ? options['jka-anims'].split(',').map((a) => a.trim().toUpperCase()).filter(Boolean) : defaultJkaClips();
          const r = importJkaClips(options.jka, joints, wanted, { log: (m) => console.log(`  jka: ${m}`) });
          jka = r.info;
          info.jkaClips = Object.fromEntries(r.clips.map((c) => [c.name, { loop: c.loop, fps: c.fps, frames: c.frames, ...(c.speed ? { speed: c.speed } : {}) }]));
          for (const c of r.clips) if (c.speed) (info.clipSpeeds ??= {})[c.name] = c.speed;
          if (r.info.grip) info.jkaGrip = r.info.grip;
          return r.clips;
        }
      : null;
    const info = convertSat(vfs, template, join(outDir, `${id}.glb`), { animations: options.anim ?? PLAYER_CLIPS, variables: customizationValues(options.var), wear, maxAnimations: options['max-anims'] ? Number(options['max-anims']) : PLAYER_MAX_CLIPS, extraClips, moods: !flags.has('--no-moods') });
    console.log(`${info.sat}: skeleton ${info.skeleton} (${info.joints} joints${info.attached.length ? `, with ${info.attached.join('; ')}` : ''})`);
    if (jka) console.log(`  jka: ${Object.keys(info.jkaClips).length} clips retargeted${jka.missing.length ? `; not in animation.cfg: ${jka.missing.join(', ')}` : ''}`);
    if (jka) console.log(`  jka: locomotion speeds from the feet: ${Object.entries(info.jkaClips).filter(([, c]) => c.speed).map(([n, c]) => `${n} ${c.speed.toFixed(2)} m/s`).join(', ') || 'none'}`);
    for (const m of info.meshes) console.log(`  mesh ${m.file}: ${m.triangles} tris, ${m.shaders} shaders, layer ${m.layer}${m.hidden ? `, ${m.hidden} tris under clothing` : ''}`);
    for (const t of info.textureRenderers) console.log(`  texture renderer ${t}`);
    if (info.customization.size) console.log(`  customization (set with --var=name=value,...):\n    ${[...info.customization].join('\n    ')}`);
    if (info.shaderNotes.size) console.log(`  shaders:\n    ${[...info.shaderNotes].join('\n    ')}`);
    console.log(`  animations (${info.animations.length}): ${info.animations.join(', ') || 'none'}`);
    for (const m of info.moodNotes ?? []) console.log(`  mood ${m}`);
    if (info.moodClips) console.log(`  moods (${info.moodClips.length}): ${info.moodClips.join(', ') || 'none'}`);
    if (!info.animations.length && info.available) console.log(`  available (${info.available.length}): ${info.available.join(', ')}`);
    for (const c of info.clipStats ?? []) console.log(`  clip ${c}`);
    if (info.unknownTransforms) console.log(`  ${info.unknownTransforms} vertex weights named joints the skeleton lacks: ${[...info.unknownJoints ?? []].join(', ')}`);
    for (const m of info.missing) console.log(`  missing: ${m}`);
    for (const m of info.skipped) console.log(`  skipped: ${m}`);
    const manifestFile = join(outDir, 'manifest.json');
    const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : { players: [] };
    {
      const wantedGun = ['loop_pistol_combat_standing_aimed', 'pistol_combat_standing_fire_1', 'loop_pistol_combat_kneeling_aimed', 'loop_rifle_a_combat_standing_aimed', 'rifle_standing_aimed_fire_1', 'loop_rifle_kneeling_combat_aimed'];
      const have = new Set(info.animations.map((n) => n.split(':')[0]));
      const lacking = wantedGun.filter((n) => !have.has(n));
      // This used to say the retail table was the smaller one -- "870 logical names, the Legends
      // one 908; convert without --retail-only" -- and it was blaming the archives for a reader
      // bug of ours. The table in the retail archives declares 908 names, 4 of them duplicated;
      // the reader could not follow 34 of them because it matched the direction selector's tag as
      // three characters instead of four, and 908 - 4 - 34 is 870 exactly. There is no smaller
      // retail table and there never was. If these names are still missing, the archives really
      // have not got them, so say only that.
      if (lacking.length) console.log(`  the animation table in these archives lacks ${lacking.join(', ')}: the blaster's combat stances and aimed shots the state hierarchy names. Without them the player and the fighters hold the last frame of a transition instead of a real aimed pose.`);
    }
    // `moods: false` is --no-moods, a size baseline the owner chose; status must not ask again for it.
    // `materialFormat`: the stamp `player`, `parts` and `species` never had, so that `status` can ask for
    // them again when what a surface carries changes (the clip-carrying commands that rewrite this entry
    // keep it, since they change only the fields they name).
    const entry = { id, file: `player/${id}.glb`, template, materialFormat: MATERIAL_FORMAT, ...withLate({}, vfs, 'player'), wear, variables: Object.fromEntries(customizationValues(options.var)), clips: info.animations, clipSpeeds: info.clipSpeeds ?? {}, moods: info.moodsAsked === true,...(info.partialClips ? { partialClips: info.partialClips } : {}), ...(info.variants ? { variants: info.variants } : {}), bounds: info.bounds, scale: 1, ...(info.jkaClips ? { jkaClips: info.jkaClips } : {}), ...(info.jkaGrip ? { jkaGrip: info.jkaGrip } : {}) };
    if (!info.jkaClips && existsSync(join(outDir, 'manifest.json'))) {
      const before = (JSON.parse(readFileSync(join(outDir, 'manifest.json'), 'utf8')).players ?? []).find((e) => e.id === id);
      const had = Object.keys(before?.jkaClips ?? {}).length;
      if (had) console.log(`\n  WARNING: the previous conversion carried ${had} Jedi Academy clips (saber swings, jumps, rolls) and this one has none.\n  Re-run with --jka=<Jedi Academy GameData or base folder> (@JKA), then parts, clips-save and clips-apply, or the game loses them.\n`);
    }
    manifest.players = [entry, ...(manifest.players ?? []).filter((p) => p.id !== id)];
    writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
    console.log(`-> ${join(outDir, `${id}.glb`)} and ${manifestFile}; the game uses the first entry`);
    printEffectSummary();
    break;
  }

  case 'wardrobe': {
    // <swg-dir> <out-dir> [--gender=male|female] [--kind=wearables,hair] [--match=armor] [--limit=N]
    // Every wearable and hairstyle built for the humanoid skeleton, as parts a character can put on.
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    const gender = (options.gender ?? 'male').toLowerCase().startsWith('f') ? 'f' : 'm';
    const kinds = (options.kind ?? 'wearables,hair').split(',').map((k) => k.trim()).filter(Boolean);
    const match = options.match ? new RegExp(options.match, 'i') : null;
    const limit = options.limit ? Number(options.limit) : Infinity;
    const template = (options.template ?? PLAYER_TEMPLATE).replace(/\\/g, '/');
    // The wardrobe is per gender: human_male, human_female (the --gender wins over the template's own).
    const speciesId = basename(template).replace(/^shared_/, '').replace(/\.[^.]+$/, '').replace(/_(male|female)$/, gender === 'f' ? '_female' : '_male');
    const outDir = join(pos[2], 'wardrobe', speciesId);
    mkdirSync(outDir, { recursive: true });

    // The species' merged skeleton: everything worn has to be weighted to these joints.
    const speciesSat = parseSat(readIff(vfs, resolveTemplateString(vfs, template, ['appearanceFilename'], new Map()).replace(/\\/g, '/').replace(/^\//, '')));
    const loadSkeleton = (file) => parseSkeleton(readIff(vfs, file), (f) => (vfs.has(f) ? readIff(vfs, f) : null));
    const baseSkeletonFile = speciesSat.skeletons[0].file;
    const extraSkeletons = speciesSat.skeletons.slice(1).filter((k) => vfs.has(k.file)).map((k) => ({ skeleton: loadSkeleton(k.file), attachTo: k.attachTo, file: k.file }));
    const skeleton = mergeSkeletons(loadSkeleton(baseSkeletonFile), extraSkeletons);
    const skin = skinData(skeleton, [], { flipX: true });
    const allowed = new Set([baseSkeletonFile.toLowerCase(), ...extraSkeletons.map((e) => e.file.toLowerCase())]);

    const templates = [...vfs.list()].filter((n) => kinds.some((k) => new RegExp(`^object/tangible/${k}/.*/shared_.*\\.iff$`).test(n))).sort();
    const ctx = renderContext(customizationValues(options.var));
    // A palette laid on in any pass makes a live recipe, not one in the first pass alone (shaderNeedsBake's
    // `allPasses`): the GLB's own bake and the recipe's test both read this, so a piece's picture and its
    // recipe agree. The mobiles' wearables share convertWearableMesh and leave it unset.
    ctx.everyPass = true;
    // The recipes made by that rule alone, for the summary.
    ctx.lateBakes = new Set();
    // The dye of ours for the pieces that carry no colour of the game's (dye.mjs); --no-dye leaves it out.
    const dyeOn = !flags.has('--no-dye');
    const dyed = { recipes: 0, materials: new Set(), capped: [], skipped: new Map() };
    // Each mesh once dyed, with how much of it the dye covers: a mesh two items share is dyed once.
    const dyedMeshes = new Map();
    const catalogue = [];
    const failed = [];
    // The live recipes for the items whose look a colour changes (a shirt's palette factors, a
    // hairstyle's colour), one per material and mesh, with their images beside them.
    const recipes = [];
    const recipeKeys = new Set();
    const registry = new ImageRegistry((id, bytes) => {
      mkdirSync(join(outDir, 'customize'), { recursive: true });
      writeFileSync(join(outDir, 'customize', id), bytes);
    });
    // What the backpack shows of each item (its name, description, body slots and picture) and who may wear it:
    // the client's appearance table, a column per species and gender, read for this folder's own column (a
    // species' own cut of an item is converted for it) and for the other species that dress from the folder: who
    // cannot wear it or wears it unseen is its `fit`, and who has a cut of their own finds it among its `cuts`.
    const itemCaches = newItemCaches();
    const appearanceTable = readAppearanceTable(vfs);
    const column = speciesColumn(Object.keys(appearanceTable.values().next().value ?? {}), speciesId);
    if (appearanceTable.size && !column) console.log(`   the appearance table has no column for ${speciesId}: every item is worn as its template says`);
    const has = (p) => vfs.has(p);
    const icons = !flags.has('--no-icons');
    // How each picture is drawn (thumbnail.mjs): a garment a little turned from the front, as it always was;
    // a hairstyle, the wig alone, turned further (ours: 40 degrees, since front on hides a braid and from
    // behind hides the face it frames).
    const WEAR_ICON = { view: 'wear' };
    const HAIR_ICON = { view: 'wear', yawDeg: 40 };
    // The texture entries carry a reduced copy of their picture only while pictures are drawn.
    wantThumbs = icons;
    if (icons) mkdirSync(join(outDir, 'icons'), { recursive: true });
    const seenIds = new Set();
    const slotNamesSeen = new Set();
    let took = 0, tableMissing = 0, unconverted = 0, unseen = 0, duplicates = 0;
    let done = 0;
    const openSat = (path) => {
      const sat = parseSat(readIff(vfs, path));
      if (!sat.skeletons.some((k) => allowed.has(k.file.toLowerCase()))) throw new Error(`built for ${sat.skeletons.map((k) => basename(k.file)).join(', ') || 'no skeleton'}`);
      return sat;
    };
    // One appearance converted for this folder: the gender swap, the skeleton test, every mesh. `draw` keeps its groups and
    // textures for the picture, and `mend(name, groups)` may set a mesh right before it is written.
    const wearFrom = (path, draw = false, mend = null) => {
      let satPath = path;
      // A template names one gender's appearance; the client swaps the suffix for the other.
      // Take the wearer's if it exists, and note when only the other was authored.
      const wanted = satPath.replace(/_[fm](\.sat)$/i, `_${gender}$1`);
      let usedOtherGender = false;
      if (wanted !== satPath && vfs.has(wanted)) satPath = wanted;
      else if (/_[fm]\.sat$/i.test(satPath) && !satPath.toLowerCase().endsWith(`_${gender}.sat`)) usedOtherGender = true;
      if (!vfs.has(satPath)) throw new Error(`${satPath} not in archives`);
      const sat = openSat(satPath);
      const entries = [];
      // The item's variables (a shirt's colour 1 and 2), noted per mesh as its shaders are read.
      const info = { missing: [], skipped: [], customization: new Set(), variables: new Map(), textureRenderers: [], shaderNotes: new Set() };
      // Every mesh's groups and textures, for the picture (hair's as much as a garment's), and each mesh's
      // own with the texture entries its GLB was built from, for the dye.
      const drawn = { groups: [], textures: new Map() };
      const meshes = [];
      const onMesh = (name, kept, textures) => {
        meshes.push({ name, kept, textures });
        mend?.(name, kept);
        if (!draw) return;
        drawn.groups.push(...kept);
        for (const [shader, t] of textures) drawn.textures.set(shader, t);
      };
      for (const name of sat.meshes) {
        const entry = convertWearableMesh(vfs, name, { skeleton, skin, outDir, ctx, info, recipes, recipeKeys, registry, onMesh });
        if (entry) entries.push(entry);
      }
      if (!entries.length) throw new Error('no mesh survived');
      return { satPath, usedOtherGender, entries, info, drawn, meshes };
    };
    // What a converted appearance takes: a colour of the game's wherever a recipe on it reads one; failing that, a dye of
    // ours on every material that can take one (dye.mjs), worked out from the images its GLBs embed. Hair
    // takes none: the four styles the game gave no colour (the Singing Mountain Clan's) are left as they are.
    // `leave` names meshes that are not to be touched.
    const dyeMeshes = (id, kind, made, leave = null) => {
      const meshNames = new Set(made.entries.map((e) => e.name));
      if (!dyeOn || kind === 'hair' || recipes.some((r) => meshNames.has(r.mesh) && readsVariable(r))) return;
      for (const m of made.meshes) {
        if (dyedMeshes.has(m.name) || leave?.has(m.name)) continue;
        const targets = [];
        for (const material of new Set(m.kept.map((g) => g.shader))) {
          const tex = m.textures.get(material) ?? null;
          const skip = dyeSkip(material, tex);
          if (skip) {
            dyed.skipped.set(skip, (dyed.skipped.get(skip) ?? 0) + 1);
            continue;
          }
          targets.push({ material, tex, recipe: recipes.find((r) => r.mesh === m.name && r.material === material) ?? null });
        }
        const result = targets.length ? dyeMesh(m.name, targets, registry, DYE_TUNE) : null;
        let shown = 0, covered = 0;
        for (const x of result?.made ?? []) {
          if (x.replaces) recipes[recipes.indexOf(x.replaces)] = x.recipe;
          else recipes.push(x.recipe);
          dyed.recipes++;
          dyed.materials.add(x.material.toLowerCase());
          shown += x.shown;
          covered += x.covered;
        }
        if (result?.capped) dyed.capped.push(`${id} ${m.name} (wanted ${result.wanted.toFixed(1)})`);
        dyedMeshes.set(m.name, { shown, covered });
      }
    };
    // The pieces with cuts other species wear, met as their entries are made and converted after every one of them.
    const cutWork = [];
    const folders = Object.keys(M.WARDROBE_RUNS);
    const lacking = [];
    // The garments and hairstyles of ours (oursEntries.mjs `oursWardrobePlan`), after every template: appearance files no
    // template names, each stood as a template's entry is and marked ours. A row is taken in a folder of a gender its fits
    // name, or that the piece it is like is worn by; a row built for another skeleton (an Ithorian's halo in a human
    // folder) is passed over quietly (`oursPassedOver`), and one whose appearance the mount has not got is counted and
    // left out.
    const ours = oursTable();
    const speciesOfGender = [...new Set(Object.keys(appearanceTable.values().next().value ?? {}).map(columnSpecies).filter(Boolean))];
    // One of the game's own pieces, by its id, as a row that is another make of it reads it (`oursLike`): its template's
    // appearance and arrangement, and its row of the appearance table by species.
    const likeOf = (id) => {
      const tpl = templates.find((t) => t.endsWith(`/shared_${id}.iff`));
      const sat = tpl ? resolveTemplateString(vfs, tpl, ['appearanceFilename'], new Map()) : null;
      if (!sat) return null;
      const row = appearanceTable.get(`shared_${id}`) ?? null;
      const clean = (p) => String(p ?? '').replace(/\\/g, '/').replace(/^\//, '');
      return { sat: clean(sat), arrangement: clean(resolveTemplateString(vfs, tpl, ['arrangementDescriptorFilename'], new Map())), row: row && Object.fromEntries(Object.entries(row).map(([c, v]) => [columnSpecies(c), v]).filter(([s]) => s)) };
    };
    // Which other species dress from this folder, whose cuts it holds.
    const dresses = (species) => dressesFrom(species, speciesId, folders);
    const oursPlan = oursWardrobePlan(ours, { gender, kinds, has, match, speciesOfGender, speciesId, likeOf, dresses });
    const sources = [...templates.map((tpl) => ({ tpl, oursItem: null, kind: tpl.split('/')[2] })), ...oursPlan.take.map((o) => ({ tpl: null, oursItem: o, kind: o.kind }))];
    const oursCount = { taken: 0, missing: oursPlan.missing, otherSkeleton: 0 };
    for (const { tpl, oursItem, kind } of sources) {
      if (done >= limit) break;
      const oursRow = oursItem?.row ?? null;
      const id = oursItem ? oursItem.id : basename(tpl).replace(/^shared_/, '').replace(/\.[^.]+$/, '');
      if (match && tpl && !match.test(tpl)) continue;
      // A row of ours takes the client arrangement it names (a hairstyle the hair slot, as every hair template does).
      const desc = oursItem ? { name: oursItem.name, description: null, slots: arrangementSlots(vfs, oursItem.arrangement, itemCaches) } : describeItem(vfs, tpl, id, itemCaches);
      for (const alt of desc.slots ?? []) for (const slot of alt) slotNamesSeen.add(slot);
      const row = oursRow ? null : (appearanceTable.get(`shared_${id}`) ?? null);
      try {
        let satPath = oursRow ? oursItem.sat : resolveTemplateString(vfs, tpl, ['appearanceFilename'], new Map());
        if (!satPath) throw new Error('no appearance in its template chain');
        satPath = satPath.replace(/\\/g, '/').replace(/^\//, '');
        // The gender swap below, as the template alone would have had it: what "took the table's appearance" counts against.
        const ownWanted = satPath.replace(/_[fm](\.sat)$/i, `_${gender}$1`);
        const ownChoice = ownWanted !== satPath && vfs.has(ownWanted) ? ownWanted : satPath;
        // Hair has its picture too now: the Appearance tab lays the styles out as a grid of them.
        const wantIcon = icons && !seenIds.has(id);
        // The table's verdict for this folder's own column (items.mjs wardrobeChoice): a species' own cut wins over the
        // template (the men's bracelets, the Ithorian pieces); a path the archives lack, or misspelt, is the template's
        // own; a cut that will not convert (six Ithorian camouflage pieces whose meshes the archives hold stripped) is
        // worn as the template names it; an item that cannot be built where the column says ':hide' is worn unseen.
        const choice = wardrobeChoice(column ? row?.[column] : undefined, satPath, ownChoice, has, (path) => wearFrom(path, wantIcon));
        if (choice.missing) tableMissing++;
        if (choice.unseen) {
          // Worn unseen: this species takes the item's slots and nothing is drawn (the Ithorians' 172, built for the
          // humanoid skeleton), so the entry is written with no meshes rather than left out.
          catalogue.push({ id, template: tpl, kind, sat: null, gender, name: desc.name, description: desc.description, slots: desc.slots, icon: null, fit: { hide: [speciesId] }, parts: [], variables: [], colour: 'none' });
          if (seenIds.has(id)) duplicates++;
          seenIds.add(id);
          unseen++;
          done++;
          continue;
        }
        if (choice.error) throw choice.error;
        const made = choice.made;
        if (choice.fellBack) unconverted++;
        // Counted against what the template alone gave: the table took over only where the mesh changed.
        if (choice.took) took++;
        const { entries, info, drawn, usedOtherGender } = made;
        satPath = made.satPath;
        dyeMeshes(id, kind, made);
        // One picture per id: a repeated id (five templates are appearance_invisible_s01) keeps the first entry's.
        let icon = null;
        if (seenIds.has(id)) duplicates++;
        else if (wantIcon) {
          try {
            const pic = renderThumbnail(iconMeshes(drawn.groups, drawn.textures), kind === 'hair' ? HAIR_ICON : WEAR_ICON);
            if (pic) {
              writeFileSync(join(outDir, 'icons', `${id}.png`), encodePng(pic.width, pic.height, pic.rgba));
              icon = `icons/${id}.png`;
            }
          } catch (err) {
            console.log(`   ${id}: no picture (${err.message})`);
          }
        }
        seenIds.add(id);
        // Who of the gender's species cannot wear it. A row of ours carries what its plan marks it with instead
        // (`oursWardrobePlan`'s `mark`): `ours`, the `fit` that blocks the gender's bodies its fits leave out, and a
        // hairstyle's own fits (`hairOfSpecies`).
        const fit = oursItem ? undefined : fitFrom(row, gender);
        // The cuts of it other species wear: a row of ours has its own list (`oursLike`), a piece of the game's the table's.
        const others = oursItem ? { cuts: oursItem.cuts, lacking: [] } : tableCuts(row, gender, satPath, has, speciesId, dresses);
        // `colour` (and `dyeCover`) are written once every piece is converted, from the recipes the run ends with.
        const mark = oursItem?.mark ?? {};
        catalogue.push({ id, template: tpl, kind, sat: satPath, gender: usedOtherGender ? (gender === 'm' ? 'f' : 'm') : gender, name: desc.name, description: desc.description, slots: desc.slots, icon, ...(fit ? { fit } : {}), parts: entries, variables: customizationList(vfs, info), ...mark });
        if (others.cuts.length) cutWork.push({ entry: catalogue[catalogue.length - 1], cuts: others.cuts });
        for (const l of others.lacking) lacking.push({ id, ...l });
        if (oursItem) oursCount.taken++;
        done++;
        if (done % 50 === 0) console.log(`  ${done} converted...`);
      } catch (err) {
        if (oursItem && oursPassedOver(err)) oursCount.otherSkeleton++;
        else failed.push(`${id}: ${err.message}`);
      }
    }
    // The cuts other species wear, each converted by the very path its piece took and named on the piece's entry (`cuts`):
    // one item whatever body wears it. After every piece, so a piece and its pictures are what they would be with no cuts
    // at all; a file several pieces name is converted once. What the archives lack, what is not the piece at all
    // (`cutToWear`) and what will not convert leaves its species the piece as it is, and each is named below.
    const cutFiles = new Map();
    const turned = [];
    const swapped = [];
    const cutFailed = [];
    const strays = [];
    // No picture is drawn of a cut, so none of its textures keeps the reduced copy one is drawn from.
    wantThumbs = false;
    {
      const pointsOf = (path) => openSat(path).meshes.flatMap((name) => [...(wornMesh(vfs, name)?.mgn.positions ?? [])]);
      const pieceMeshes = new Set(catalogue.flatMap((c) => c.parts.map((p) => p.name)));
      const joints = skeleton.joints.map((j) => j.name);
      const mend = (name, groups) => {
        const n = pieceMeshes.has(name) ? 0 : setStrayPoints(groups, joints);
        if (n) strays.push(`${name}${n > 1 ? ` (${n})` : ''}`);
      };
      const convertCut = (sat, entry) => {
        let cut = cutFiles.get(sat);
        if (!cut) {
          const made = wearFrom(sat, false, mend);
          // A mesh a piece wears too is coloured as that piece is.
          dyeMeshes(entry.id, entry.kind, made, pieceMeshes);
          cut = { sat: made.satPath, parts: made.entries, variables: customizationList(vfs, made.info) };
          cutFiles.set(sat, cut);
          if (cutFiles.size % 50 === 0) console.log(`  ${cutFiles.size} cuts converted...`);
        }
        return cut;
      };
      for (const { entry, cuts } of cutWork) {
        const made = [];
        let piece = null;
        for (const { sat, species } of cuts) {
          try {
            const wear = cutToWear(sat, has, (path) => coverShare((piece ??= pointsOf(entry.sat)), pointsOf(path)));
            if (!wear) {
              turned.push(`${entry.id} names ${basename(sat)} (${species.join(', ')})`);
              continue;
            }
            if (wear !== sat) swapped.push(`${entry.id} names ${basename(sat)} (${species.join(', ')})`);
            made.push({ species, ...convertCut(wear, entry) });
          } catch (err) {
            cutFailed.push(`${entry.id} ${basename(sat)} (${species.join(', ')}): ${err.message}`);
          }
        }
        if (made.length) entry.cuts = made;
      }
    }
    const cutParts = [...new Set([...cutFiles.values()].flatMap((c) => c.parts))];
    const bytes = [...catalogue.flatMap((c) => c.parts), ...cutParts].reduce((a, p) => a + p.bytes, 0);
    // What each piece takes (dye.mjs colourOf), from the recipes the run ends with rather than the ones there were
    // when the piece was met: a mesh two templates wear is dyed by whichever reaches it first (the two
    // `appearance_invisible` bracelets wear the bracelets' own meshes). `dyeCover`, for a dyed piece, is how much
    // of what is drawn of it the dye reaches, counted from the dye images as written. Each cut says it of itself, since a
    // species' cut of a piece may take other colours than the piece does.
    {
      const byMesh = new Map();
      for (const r of recipes) (byMesh.get(r.mesh) ?? byMesh.set(r.mesh, []).get(r.mesh)).push(r);
      for (const c of catalogue.flatMap((x) => [x, ...(x.cuts ?? [])])) {
        if (!c.parts.length) continue;
        c.colour = colourOf(c.parts.flatMap((p) => byMesh.get(p.name) ?? []));
        if (c.colour !== 'dye') continue;
        const share = c.parts.reduce((a, p) => ({ shown: a.shown + (dyedMeshes.get(p.name)?.shown ?? 0), covered: a.covered + (dyedMeshes.get(p.name)?.covered ?? 0) }), { shown: 0, covered: 0 });
        if (share.shown) c.dyeCover = Math.round((share.covered / share.shown) * 1e4) / 1e4;
      }
      // A garment of ours, and a cut, names only the palettes a recipe of it reads: the Kubaz goggles' lens shader carries a
      // palette its passes lay on no picture a recipe can render, so a colour row for it would move nothing. Every
      // piece of the game's own already holds to this (dyeConvert.test.ts).
      const readOnes = (variables) => variables.flatMap((v) => {
        if (v.kind !== 'palette' || !v.meshes?.length) return [v];
        const meshes = v.meshes.filter((m) => (byMesh.get(m) ?? []).some((r) => (r.shader?.palettes ?? []).some((p) => p.variable.replace(/^.*\//, '') === v.name)));
        return meshes.length ? [{ ...v, meshes }] : [];
      });
      // And a cut lists its colours only where they are others than the piece's, palettes' colours and all.
      const said = (variables) => JSON.stringify(variables.map(({ sources, meshes, ...v }) => v));
      for (const c of catalogue) {
        if (c.ours) c.variables = readOnes(c.variables);
        for (const cut of c.cuts ?? []) {
          cut.variables = readOnes(cut.variables);
          if (said(cut.variables) === said(c.variables)) delete cut.variables;
        }
      }
    }
    // Stamped, so `status` can tell a wardrobe converted before a change to how a surface is read
    // from one converted after it. **This is the write the `wardrobe` command makes**; the other
    // one, in the parts path, writes a folder of its own, and stamping only that one left the owner
    // running the wardrobe four times over and being asked for it again each time.
    // `dyeFormat` says the dye ran (dye.mjs, which `status` asks for again below it); `noDye` that it was left
    // out on purpose with --no-dye, which is the owner's choice and not asked for again.
    // The late world it was converted from (finalnames.mjs): a run of part of the wardrobe writes none, since its
    // file then lists only what it converted and the folder must be converted whole to stand for one world.
    const wardrobePartial = !!match || Number.isFinite(limit) || !['wearables', 'hair'].every((k) => kinds.includes(k));
    const wardrobeLate = lateFor(vfs, 'wardrobe', { partial: wardrobePartial });
    // The entries of ours it stood (oursEntries.mjs), by the wardrobe's own key in the table: written by a whole run only, as the late stamp is.
    const wardrobeOurs = wardrobePartial ? null : oursStamp(ours, 'wardrobe', oursCount.taken, oursCount.missing);
    writeFileSync(join(outDir, 'wardrobe.json'), JSON.stringify({ species: speciesId, gender, skeleton: baseSkeletonFile, materialFormat: MATERIAL_FORMAT, ...(wardrobeLate ? { late: wardrobeLate } : {}), ...(wardrobeOurs ? { ours: wardrobeOurs } : {}), ...(dyeOn ? { dyeFormat: DYE_FORMAT } : { noDye: true }), cutsFormat: CUTS_FORMAT, items: catalogue }, null, 2));
    if (recipes.length) {
      // The palettes the recipes name, and the three garment palettes no piece names, kept for a picker. Ours is
      // set after: `exportPalettes` writes `[]` for a palette the archives have not got, and an empty palette
      // decodes as opaque white, which would dye every dyed piece white.
      const palettes = exportPalettes(vfs, [...recipes.flatMap((r) => palettesOf(r)), ...EXTRA_GARMENT_PALETTES]);
      for (const p of EXTRA_GARMENT_PALETTES) if (!palettes[p]?.length) console.log(`   the archives have no ${p}`);
      if (dyed.recipes) palettes[DYE_PALETTE] = DYE_PALETTE_COLOURS.map((c) => [...c]);
      writeFileSync(join(outDir, 'customize.json'), JSON.stringify({ images: 'customize/', recipes, palettes, ...(dyeOn ? { dye: dyeBlock(DYE_TUNE) } : {}) }, null, 1));
      // The folder keeps only the images this customize.json names. The registry numbers its files in the order it
      // meets them, so a run that meets one image more early on renames every file after it, and every earlier
      // run's copies stayed on disk unread: 1,839 files and about 165 MB in one human folder when this first ran.
      const named = new Set(registry.ids.values());
      let stale = 0;
      for (const f of readdirSync(join(outDir, 'customize'))) {
        if (!f.endsWith('.png') || named.has(f)) continue;
        rmSync(join(outDir, 'customize', f), { force: true });
        stale++;
      }
      if (stale) console.log(`   ${stale} images an earlier run left in customize/ removed`);
    }
    console.log(`-> ${outDir}: ${catalogue.length} items, ${catalogue.reduce((a, c) => a + c.parts.length, 0) + cutParts.length} meshes, ${(bytes / 1e6).toFixed(1)} MB${recipes.length ? `; ${recipes.length} live colour recipes over ${registry.ids.size} images` : ''}`);
    {
      // The colours: the dye of ours, the palettes the every-pass rule kept, and the hairstyles' pictures.
      const covers = catalogue.filter((c) => c.colour === 'dye').map((c) => c.dyeCover ?? 0);
      const cutsDyed = new Set(catalogue.flatMap((c) => c.cuts ?? []).filter((c) => c.colour === 'dye').map((c) => c.sat)).size;
      const pct = (x) => `${Math.round(x * 100)}%`;
      const late = catalogue.filter((c) => c.parts.some((p) => [...ctx.lateBakes].some((k) => k.endsWith(`|${p.name}`)))).length;
      const hairPictures = catalogue.filter((c) => c.kind === 'hair' && c.icon).length;
      const dyeLine = dyeOn ? `${dyed.recipes} recipes over ${dyed.materials.size} materials on ${covers.length} pieces${cutsDyed ? ` and ${cutsDyed} cuts` : ''}, the pieces' coverage mean ${covers.length ? pct(covers.reduce((a, b) => a + b, 0) / covers.length) : '-'}, min ${covers.length ? pct(Math.min(...covers)) : '-'}` : 'left out (--no-dye)';
      console.log(`   dye: ${dyeLine}; every-pass palettes: ${late} pieces (${ctx.lateBakes.size} recipes); hair pictures: ${hairPictures}`);
      if (dyed.skipped.size) console.log(`   left undyed: ${[...dyed.skipped].map(([why, n]) => `${n} ${why}`).join(', ')}`);
      if (dyed.capped.length) console.log(`   dye brightness capped at ${DYE_TUNE.gainMax}x on ${dyed.capped.length}: ${dyed.capped.join('; ')}`);
    }
    const withMorphs = catalogue.filter((c) => c.parts.some((p) => p.morphs.length)).length;
    const otherGender = catalogue.filter((c) => c.gender !== gender).length;
    console.log(`   ${withMorphs} carry body-shape morphs; ${otherGender} exist only in the other gender's mesh`);
    const counted = itemPackStatus(catalogue);
    console.log(`   ${counted.named} named, ${counted.slotted} with slots, ${counted.iconed} icons, ${counted.fitted} with species rules, ${unseen} worn unseen, ${took} took the table's appearance (${tableMissing} of its paths missing, ${unconverted} would not convert), ${duplicates} repeated ids`);
    {
      // The cuts: how many each species has, and every cell of the table that gives none, by name.
      const bySpecies = new Map();
      for (const c of catalogue) for (const cut of c.cuts ?? []) for (const s of cut.species) bySpecies.set(s, (bySpecies.get(s) ?? 0) + 1);
      if (cutFiles.size) console.log(`   ${counted.cut} pieces with cuts for other species: ${cutFiles.size} files, ${cutParts.length} meshes, ${(cutParts.reduce((a, p) => a + p.bytes, 0) / 1e6).toFixed(1)} MB; ${[...bySpecies].sort().map(([s, n]) => `${s} ${n}`).join(', ')}`);
      const lacks = new Map();
      for (const { id, species } of lacking) (lacks.get(id) ?? lacks.set(id, []).get(id)).push(species);
      const tell = (list, words) => list.length && console.log(`   ${words}: ${list.join('; ')}`);
      tell([...lacks].map(([id, s]) => `${id} (${s.join(', ')})`), `${lacking.length} cuts not in the archives, the piece worn as it is`);
      tell(turned, 'cuts that are not the piece at all, turned away');
      tell(swapped, "cuts of the other side, the piece's own side taken");
      tell(strays, 'cuts with a point hung on the other side of the body, set on its own');
      tell(cutFailed, 'cuts that would not convert, the piece worn as it is');
    }
    console.log(`   ${oursLine(ours, oursCount.taken, oursCount.missing, [[oursCount.otherSkeleton, 'built for another skeleton passed over']])}`);
    // Slots the arrangements name that the player has not (a door or a strut in a file that is no garment).
    try {
      if (vfs.has(PLAYER_SLOTS)) {
        const playerSlots = new Set(parseSlotDescriptor(parseIff(vfs.read(PLAYER_SLOTS))));
        const foreign = [...slotNamesSeen].filter((s) => !playerSlots.has(s)).sort();
        if (foreign.length) console.log(`   slots the arrangements name that the player has not: ${foreign.join(', ')}`);
      }
    } catch (err) {
      console.log(`   the player's slot descriptor did not read: ${err.message}`);
    }
    if (failed.length) {
      // The reasons, most common first, so a bug that fails every item shows as one line rather than hiding behind the usual few.
      const reasons = new Map();
      for (const f of failed) {
        const why = f.replace(/^[^:]*: /, '').replace(/[a-z0-9_/.]+\.(sat|iff|mgn|lmg|sht)/gi, '…');
        reasons.set(why, (reasons.get(why) ?? 0) + 1);
      }
      console.log(`   ${failed.length} skipped: ${[...reasons].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([why, n]) => `${n} × ${why}`).join('; ')}`);
    }
    break;
  }

  case 'parts': {
    // <swg-dir> <out-dir> [--template=...] [--wear=...]: body, head and each worn item as its own
    // GLB against one shared skeleton, with the occlusion zones left for the game to apply.
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    const template = (options.template ?? PLAYER_TEMPLATE).replace(/\\/g, '/');
    const wear = options.wear === undefined ? DEFAULT_WEAR : options.wear === 'none' ? [] : options.wear.split(',').map((w) => w.trim()).filter(Boolean);
    convertParts(vfs, pos[2], template, { wear, variables: customizationValues(options.var), anim: options.anim, maxAnims: options['max-anims'] });
    writeSpeciesIndex(pos[2]);
    break;
  }

  case 'species': {
    // <swg-dir> <out-dir> [--only=human,twilek_female] [--wear=...] [--var=...]: every playable species and
    // gender (object/creature/player/shared_<species>_<gender>.iff) as a parts pack, the Jedi Academy
    // clip bundle applied to each rig when the player has one, and characters/index.json listing them
    // with their customization variables (palette colours, index ranges) and shape sliders.
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    const only = options.only ? options.only.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean) : null;
    const templates = [...vfs.list('object/creature/player/')].filter((n) => /\/shared_[a-z_]+_(male|female)\.iff$/i.test(n)).sort();
    const picked = templates.filter((t) => !only || only.some((o) => basename(t).toLowerCase().includes(o)));
    if (!picked.length) {
      console.log(`no player species templates${only ? ` matching ${only.join(', ')}` : ''}; the archives hold: ${templates.map((t) => basename(t)).join(', ') || 'none'}`);
      break;
    }
    const wear = options.wear === undefined ? DEFAULT_WEAR : options.wear === 'none' ? [] : options.wear.split(',').map((w) => w.trim()).filter(Boolean);
    const bundle = join(pos[2], 'player', 'jka.clips');
    const done = [];
    const failed = [];
    for (const template of picked) {
      const id = basename(template).replace(/^shared_/, '').replace(/\.[^.]+$/, '');
      console.log(`\n${id} (${template})`);
      try {
        const r = convertParts(vfs, pos[2], template, { wear, variables: customizationValues(options.var), anim: options.anim, maxAnims: options['max-anims'], command: 'species' });
        if (existsSync(bundle)) {
          const n = applyBundleToRig(join(r.outDir, 'rig.glb'), bundle);
          if (n) console.log(`   ${n} Jedi Academy clips applied from ${bundle}`);
        } else console.log('   no player/jka.clips bundle to apply: run the player command with --jka and clips-save first for the saber, jump and roll clips');
        done.push(id);
      } catch (err) {
        failed.push(`${id}: ${err.message}`);
        console.log(`   failed: ${err.message}`);
      }
    }
    const index = writeSpeciesIndex(pos[2]);
    console.log(`\n-> ${join(pos[2], 'characters', 'index.json')}: ${index.species.length} characters (${done.length} converted now${failed.length ? `, ${failed.length} failed: ${failed.join('; ')}` : ''})`);
    for (const sp of index.species) console.log(`   ${sp.id.padEnd(22)} ${sp.parts} parts, ${sp.morphs.length} shape sliders, ${sp.variables.filter((v) => v.kind === 'palette').length} colour palettes, ${sp.variables.filter((v) => v.kind === 'index').length} choices, ${sp.jkaClips} Jedi Academy clips${sp.wardrobe ? `, wardrobe ${sp.wardrobe}` : ''}`);
    break;
  }

  case 'customization': {
    // <swg-dir> <out-dir>: the character creator's own table (tools/swg/customization.mjs), as one small
    // file beside the species index. It reads six retail files and converts no model, so it takes
    // seconds and needs nothing else converted first; the appearance page falls back on the packs' own
    // variables, as it always did, while the file is not there.
    if (!pos[2]) usage();
    const t0 = Date.now();
    const vfs = mount(pos[1]);
    const read = {
      table: (p) => (vfs.has(p) ? parseDatatable(parseIff(vfs.read(p))) : null),
      strings: (p) => (vfs.has(p) ? parseStringTable(vfs.read(p)) : null),
      palette: (p) => {
        if (!vfs.has(p)) return null;
        try {
          return parsePalette(vfs.read(p));
        } catch {
          return null;
        }
      },
      has: (p) => vfs.has(p),
    };
    let built;
    const ours = oursTable();
    try {
      built = buildCustomization(read, { ours });
    } catch (err) {
      console.error(`customization: ${err.message}`);
      process.exitCode = 1;
      break;
    }
    const { file, counts } = built;
    const target = join(pos[2], ...CUSTOMIZATION_FILE.split('/'));
    mkdirSync(dirname(target), { recursive: true });
    // The hairstyles of ours it laid out (oursEntries.mjs), by its own key in the table, which `status` asks after.
    const customOurs = oursStamp(ours, 'customization', counts.ours, counts.oursMissing);
    if (customOurs) file.ours = customOurs;
    const text = JSON.stringify(withLate(file, vfs, 'customization'));
    writeFileSync(target, text);
    // And progress's challenge table beside it (tools/swg/conTable.mjs): one more small retail table, written
    // `rows: null` with the reason when the archives have not got it or it does not read as the table.
    let con;
    try {
      con = conRows(read.table(LEVELS_SOURCE));
    } catch (err) {
      con = { format: 1, source: LEVELS_SOURCE, rows: null, why: `could not be read (${err.message})` };
    }
    const levelsTarget = join(pos[2], ...LEVELS_FILE.split('/'));
    writeFileSync(levelsTarget, JSON.stringify(con));
    console.log(`customization: ${Object.keys(file.species).length} species, ${counts.rows} rows (${counts.words} with the client's words), ${counts.hair} hairstyles (${counts.hairMissing} the archives have not got) and ${counts.ours} of ours${counts.oursMissing ? ` (${counts.oursMissing} left out: not in this mount)` : ''}, ${counts.palettes} palettes (${counts.colours} creator colours)${counts.skipped.length ? `, ${counts.skipped.length} interface palette${counts.skipped.length === 1 ? '' : 's'} left unread by rule` : ''}, the challenge table, ${con.rows ? `${con.rows.length} levels` : `none (${con.why})`}`);
    console.log(`  ${(text.length / 1024).toFixed(0)} KB in ${((Date.now() - t0) / 1000).toFixed(1)} s -> ${target}`);
    console.log(`  -> ${levelsTarget}`);
    break;
  }

  case 'clips-save': {
    // <model.glb> <out.clips> [--only=BOTH_,TORSO_]: lift a model's animations out into a bundle
    if (!pos[2]) usage();
    const buf = readFileSync(pos[1]);
    const prefixes = options.only ? options.only.split(',').map((x) => x.trim()).filter(Boolean) : null;
    const keep = prefixes ? (name) => prefixes.some((p) => name.toUpperCase().startsWith(p.toUpperCase())) : () => true;
    const bundle = extractClips(buf, keep);
    if (!bundle.clips.length) throw new Error(`${pos[1]} has no animations matching ${prefixes ? prefixes.join(', ') : 'anything'}`);
    // A GLB cannot say whether a clip loops or how fast it plays; the manifest beside it can,
    // and that is exactly the part a re-conversion would otherwise throw away.
    const srcManifest = join(dirname(pos[1]), 'manifest.json');
    if (existsSync(srcManifest)) {
      const m = JSON.parse(readFileSync(srcManifest, 'utf8'));
      const entry = (m.players ?? []).find((e) => basename(e.file) === basename(pos[1]));
      if (entry) {
        const names = new Set(bundle.clips.map((c) => c.name));
        bundle.meta = {
          jkaClips: Object.fromEntries(Object.entries(entry.jkaClips ?? {}).filter(([n]) => names.has(n))),
          clipSpeeds: Object.fromEntries(Object.entries(entry.clipSpeeds ?? {}).filter(([n]) => names.has(n))),
          scale: entry.scale,
          ...(entry.jkaGrip ? { grip: entry.jkaGrip } : {}),
        };
      }
    }
    const packed = packClips(bundle);
    writeFileSync(pos[2], packed);
    if (bundle.meta) console.log(`   carrying ${Object.keys(bundle.meta.jkaClips).length} Jedi Academy loop flags and ${Object.keys(bundle.meta.clipSpeeds).length} clip speeds`);
    const frames = bundle.clips.reduce((n, c) => n + c.times.length, 0);
    console.log(`-> ${pos[2]}: ${bundle.clips.length} clips, ${frames} frames, ${bundle.joints.length} joints, ${(packed.length / 1e6).toFixed(1)} MB`);
    console.log(`   ${bundle.clips.slice(0, 6).map((c) => c.name).join(', ')}${bundle.clips.length > 6 ? ', ...' : ''}`);
    break;
  }

  case 'clips-apply': {
    // <model.glb> <in.clips> [--drop=BOTH_]: put a bundle's animations onto a model, matching joints by name
    if (!pos[2]) usage();
    const glbFile = pos[1];
    const buf = readFileSync(glbFile);
    const { json } = readGlb(buf);
    const joints = skinJoints(json);
    const bundle = unpackClips(readFileSync(pos[2]));
    const { clips, missing } = retargetClips(bundle, joints);
    const prefixes = options.drop ? options.drop.split(',').map((x) => x.trim()).filter(Boolean) : null;
    const incoming = new Set(clips.map((c) => c.name));
    // Replace clips of the same name, and anything the caller names by prefix.
    const drop = (name) => incoming.has(name) || (prefixes ? prefixes.some((p) => name.toUpperCase().startsWith(p.toUpperCase())) : false);
    const backup = `${glbFile}.bak`;
    if (!existsSync(backup)) writeFileSync(backup, buf);
    writeFileSync(glbFile, replaceClips(buf, clips, drop));
    // Put the loop flags and speeds back on the manifest the game reads.
    let restored = '';
    // A parts rig keeps the same animation metadata, in its own manifest.
    const partsManifest = join(dirname(glbFile), 'parts.json');
    if (bundle.meta && existsSync(partsManifest)) {
      const m = JSON.parse(readFileSync(partsManifest, 'utf8'));
      const { json: after } = readGlb(readFileSync(glbFile));
      const present = new Set((after.animations ?? []).map((a) => a.name));
      m.rig = { ...(m.rig ?? {}), clips: present.size };
      m.jkaClips = Object.fromEntries(Object.entries(bundle.meta.jkaClips ?? {}).filter(([n]) => present.has(n)));
      m.clipSpeeds = { ...(m.clipSpeeds ?? {}), ...(bundle.meta.clipSpeeds ?? {}) };
      if (bundle.meta.scale !== undefined) m.scale = bundle.meta.scale;
      if (bundle.meta.grip) m.jkaGrip = bundle.meta.grip;
      writeFileSync(partsManifest, JSON.stringify(m, null, 2));
      restored = `; parts.json updated with ${Object.keys(m.jkaClips).length} loop flags`;
    }
    const outManifest = join(dirname(glbFile), 'manifest.json');
    if (bundle.meta && existsSync(outManifest)) {
      const m = JSON.parse(readFileSync(outManifest, 'utf8'));
      const entry = (m.players ?? []).find((e) => basename(e.file) === basename(glbFile));
      if (entry) {
        const { json: after } = readGlb(readFileSync(glbFile));
        const present = new Set((after.animations ?? []).map((a) => a.name));
        entry.clips = [...present];
        entry.jkaClips = { ...(entry.jkaClips ?? {}), ...Object.fromEntries(Object.entries(bundle.meta.jkaClips ?? {}).filter(([n]) => present.has(n))) };
        entry.clipSpeeds = { ...(entry.clipSpeeds ?? {}), ...(bundle.meta.clipSpeeds ?? {}) };
        if (bundle.meta.scale !== undefined) entry.scale = bundle.meta.scale;
        if (bundle.meta.grip) entry.jkaGrip = bundle.meta.grip;
        writeFileSync(outManifest, JSON.stringify(m, null, 2));
        restored = `; manifest updated with ${Object.keys(entry.jkaClips).length} loop flags`;
      }
    }
    console.log(`-> ${glbFile}: ${clips.length} clips applied${restored}${missing.length ? `; the bundle had no track for ${missing.length} joints (${missing.slice(0, 6).join(', ')}${missing.length > 6 ? ', ...' : ''}), which hold their bind pose` : ''}`);
    break;
  }

  case 'jka-clips': {
    // <player.glb> <jka-dir|folder with _humanoid.gla + animation.cfg> [--jka-anims=...]: swap the GLB's Jedi Academy clips for freshly retargeted ones
    if (!pos[2]) usage();
    const glbFile = pos[1];
    const buf = readFileSync(glbFile);
    const { json } = readGlb(buf);
    const joints = skinJoints(json);
    const wanted = options['jka-anims'] ? options['jka-anims'].split(',').map((a) => a.trim().toUpperCase()).filter(Boolean) : defaultJkaClips();
    const r = importJkaClips(pos[2], joints, wanted, { log: (m) => console.log(`  jka: ${m}`) });
    const backup = `${glbFile}.bak`;
    if (!existsSync(backup)) writeFileSync(backup, buf);
    writeFileSync(glbFile, replaceClips(buf, r.clips, (name) => /^BOTH_/i.test(name)));
    const manifestFile = join(dirname(glbFile), 'manifest.json');
    if (existsSync(manifestFile)) {
      const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
      const entry = (manifest.players ?? []).find((p) => basename(p.file) === basename(glbFile));
      if (entry) {
        entry.clips = [...(entry.clips ?? []).filter((c) => !/^BOTH_/i.test(c)), ...r.clips.map((c) => c.name)];
        entry.jkaClips = Object.fromEntries(r.clips.map((c) => [c.name, { loop: c.loop, fps: c.fps, frames: c.frames, ...(c.speed ? { speed: c.speed } : {}) }]));
        entry.clipSpeeds = { ...(entry.clipSpeeds ?? {}), ...Object.fromEntries(r.clips.filter((c) => c.speed).map((c) => [c.name, c.speed])) };
        if (r.info.grip) entry.jkaGrip = r.info.grip;
        writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
      }
    }
    console.log(`-> ${glbFile}: ${r.clips.length} Jedi Academy clips${r.info.missing.length ? `; not in animation.cfg: ${r.info.missing.join(', ')}` : ''} (the previous file is kept as ${basename(backup)})`);
    break;
  }

  case 'weapons': {
    // <swg-dir> <out-dir> [--limit=N]: every weapon the game can hold, as models under <out-dir>/weapons
    // with a manifest naming each one's class (pistol, carbine, rifle, heavy, one-hand sword, knife,
    // two-hand sword, polearm, lightsaber); the kinds the game does not play yet are listed with why.
    // The same manifest carries the Force's own effects as its `powers` block (weapons.mjs).
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    const outDir = join(pos[2], 'weapons');
    mkdirSync(outDir, { recursive: true });
    const { buildForcePowers, buildOursWeapons, buildWeapons, forceBeamImage, EXTRA_EFFECTS, WEAPON_CLASSES, wornOnABody } = await import('./weapons.mjs');
    // The backpack's names, descriptions, hands and pictures (items.mjs, thumbnail.mjs); --no-icons draws none, and
    // then no texture entry carries the reduced copy the pictures are drawn from.
    const itemCaches = newItemCaches();
    const icons = !flags.has('--no-icons');
    wantThumbs = icons;
    if (icons) mkdirSync(join(outDir, 'icons'), { recursive: true });
    const { galleryTemplates } = await import('./gallery.mjs');
    const models = new Map();
    const cache = new Map();
    const convert = (r) => {
      if (r.skip) return { skip: r.skip };
      // **A thing whose whole appearance is a particle effect.** Every other rack item is a model
      // and this was a skip; the dancer's props are the exception and they are most of their own
      // family -- 89 of the 107 name a `.prt` and nothing else, because a sparkler with the sparks
      // taken out is not a smaller sparkler, it is nothing. It is written as an effect with no
      // model, and the game plays it at the hand instead of hanging a mesh there.
      if (r.particle) {
        // `particleFile` is declared below and is initialised before `buildWeapons` ever calls this.
        const file = particleFile(r.particle);
        return file ? { model: null, file: null, bounds: null, effect: file, blade: null, icon: null } : { skip: 'particle effect' };
      }
      if (r.skeletal) return { skip: 'skeletal appearance' };
      const single = r.parts.length === 1 && !r.parts[0].transform && !r.effects?.length && !r.parts[0].hardpoints?.length;
      const id = familyOf(single ? r.parts[0].mesh : r.appearance);
      if (!models.has(id)) {
        try {
          const conv = convertOne(vfs, single ? r.parts[0].mesh : r.appearance, join(outDir, `${id}.glb`));
          const b = conv.mesh.bounds ?? { min: [0, 0, 0], max: [0, 0, 0] };
          const bounds = conv.flipX ? { min: [-b.max[0], b.min[1], b.min[2]], max: [-b.min[0], b.max[1], b.max[2]] } : b;
          // The backpack's picture of the model, side on with its far end up and to the right.
          let icon = null;
          if (icons && conv.tris) {
            try {
              const textures = new Map();
              for (const g of conv.mesh.groups) {
                const t = textureFor(vfs, g.shader);
                if (t) textures.set(g.shader, t);
              }
              // Drawn in the frame the GLB was written in (--no-flip keeps the client's own), never its mirror.
              const pic = renderThumbnail(iconMeshes(conv.mesh.groups, textures), { view: 'weapon', flipX: conv.flipX });
              if (pic) {
                writeFileSync(join(outDir, 'icons', `${id}.png`), encodePng(pic.width, pic.height, pic.rgba));
                icon = `icons/${id}.png`;
              }
            } catch (err) {
              console.log(`   ${id}: no picture (${err.message})`);
            }
          }
          models.set(id, { id, file: `${id}.glb`, bounds, triangles: conv.tris, textured: conv.textured, shaders: conv.shaders.length, icon, ...(conv.tris ? {} : { failed: 'no triangles' }) });
        } catch (err) {
          models.set(id, { id, failed: err.message });
        }
      }
      const def = models.get(id);
      if (!def || def.failed) return { skip: def?.failed ?? 'failed' };
      // The effect the model hangs on itself (the MagnaGuard's electrostaff, sparks round its shaft) is written beside it, and
      // the game plays it at the hand as it plays a prop's: where the model is held, which is where the model's own origin is.
      const hung = r.effects?.length ? particleFile(r.effects[0].particle) : null;
      // One effect a weapon, at that origin: a second, or one the model hangs elsewhere on itself, is said rather than drawn wrong unsaid.
      if (r.effects?.length > 1 || r.effects?.some((e) => e.transform?.some((v, i) => v !== (i % 5 ? 0 : 1)))) console.log(`   ${id}: hangs ${r.effects.length} effects on itself, not all at its own origin; the game plays the first, there`);
      return { model: id, file: def.file, bounds: def.bounds, blade: r.saber ?? null, icon: def.icon ?? null, ...(hung ? { effect: hung } : {}) };
    };
    // The client's weapon effects: each gun's template names a family (bolt, rocket, projectile_rifle,
    // ...) and an index into datatables/weapon/weapon.iff, whose row names the shot's particle
    // effect, the muzzle flash and the hit and miss effects (client effect files naming a particle
    // and a sound). The shot, the flash and the hit on a creature are converted into the pack.
    const { resolveTemplateParam, intParam: readInt } = await import('./objtemplate.mjs');
    const { boltReach } = await import('./ships.mjs');
    const { parseClientEffect } = await import('./shipdata.mjs');
    const fxCache = new Map();
    let fxTable = null;
    try {
      fxTable = parseDatatable(parseIff(vfs.read('datatables/weapon/weapon.iff')));
    } catch (err) {
      console.warn(`weapons: the weapon effect table did not read: ${err.message}`);
    }
    const cefParts = (cef) => {
      const path = (cef ?? '').replace(/\\/g, '/').replace(/^\//, '');
      if (!path || !vfs.has(path)) return { particle: null, sound: null, sounds: [] };
      try {
        const fx = parseClientEffect(parseIff(vfs.read(path)));
        // Every sound the effect names, not only its first: the game plays one of them, and which
        // it is is the effect's business, not ours.
        return { particle: fx.particles[0] ?? null, sound: fx.sounds[0] ?? null, sounds: fx.sounds };
      } catch {
        return { particle: null, sound: null, sounds: [] };
      }
    };
    const particleFile = (prt) => {
      if (!prt) return null;
      const p = convertParticle(vfs, prt.replace(/\\/g, '/'), outDir);
      return p.failed ? null : p.file;
    };
    const paramCache = new Map();
    const fxFor = (template) => {
      if (!fxTable) return null;
      const id = resolveTemplateParam(vfs, template, 'weaponEffect', stringParam, paramCache) ?? 'bolt';
      const index = resolveTemplateParam(vfs, template, 'weaponEffectIndex', readInt, paramCache) ?? 0;
      const key = `${id}|${index}`;
      if (fxCache.has(key)) return fxCache.get(key);
      const row = fxTable.rows.find((r) => r['Weapon Effect Id'] === id && r['Weapon Effect Index'] === index);
      let out = { id, index };
      if (row) {
        const shot = (row['Projectile Appearance Template'] ?? '').replace(/\\/g, '/');
        const fire = cefParts(row['Fire Client Effect']);
        const hit = cefParts(row['Hit (Creature) Client Effect']);
        const miss = cefParts(row['Miss (Hit Nothing) Client Effect']);
        // What the shot sounds like striking each of the five surfaces the table has a column for,
        // and coming to nothing in each of the eight ways it can: the particles drawn are still the
        // creature's hit and the plain miss, which are the two the game draws. Several columns
        // often name one effect (the light blaster's metal, stone, wood and other are all its
        // "other" effect), which is the table as the game shipped it.
        const hitSound = (what) => cefParts(row[`Hit (${what}) Client Effect`]).sounds;
        const missSound = (what) => cefParts(row[`Miss (Hit ${what}) Client Effect`]).sounds;
        let reach = 0;
        if (/\.prt$/i.test(shot) && vfs.has(shot)) {
          try {
            reach = boltReach(parseParticleEffect(parseIff(vfs.read(shot))));
          } catch {
            reach = 0;
          }
        }
        out = {
          id,
          index,
          shot: /\.prt$/i.test(shot) ? particleFile(shot) : null,
          reach: Number(reach.toFixed(2)),
          fire: particleFile(fire.particle),
          hit: particleFile(hit.particle),
          miss: particleFile(miss.particle),
          sounds: {
            fire: fire.sounds,
            hit: { creature: hitSound('Creature'), metal: hitSound('Metal'), stone: hitSound('Stone'), wood: hitSound('Wood'), other: hitSound('Other') },
            miss: { water: missSound('Water'), terrain: missSound('Terrain'), creature: missSound('Creature'), metal: missSound('Metal'), stone: missSound('Stone'), wood: missSound('Wood'), other: missSound('Other'), nothing: missSound('Nothing') },
            ricochet: cefParts(row['Ricochet Client Effect']).sounds,
          },
        };
      }
      fxCache.set(key, out);
      return out;
    };
    const limit = options.limit ? Number(options.limit) : Infinity;
    // The instruments and the dancer's props come through with the weapons: they are held, named and
    // racked exactly as a weapon is and they fight with nothing, which is the owner's call and the
    // reason the pack has an instrument and an entertainer class. Neither is under object/weapon/,
    // so their folders are scanned beside it.
    const weaponTemplates = [...galleryTemplates(vfs, 'object/weapon/'), ...galleryTemplates(vfs, 'object/tangible/instrument/'), ...galleryTemplates(vfs, 'object/tangible/dance_prop/')];
    const { weapons, skipped } = buildWeapons(weaponTemplates, { convert: (template) => convert(resolveTemplateMesh(vfs, template, cache)), fxFor, describe: (template, id) => describeItem(vfs, template, id, itemCaches) }, { log: console.log, limit });
    // The weapons of ours (oursEntries.mjs), after every template's: models no template names, each fired, held and heard
    // as the weapon it is another make of.
    const ours = oursTable();
    const oursBuilt = buildOursWeapons(Number.isFinite(limit) ? [] : oursRows(ours, 'weapon'), weapons, { convert: (row) => convert(resolveAppearanceToMesh(vfs, row.appearance)), has: (p) => vfs.has(p) });
    weapons.push(...oursBuilt.weapons);
    skipped.push(...oursBuilt.skipped);
    console.log(oursLine(ours, oursBuilt.weapons.length, oursBuilt.missing, [[oursBuilt.skipped.length, 'would not convert']]));
    // Effects beyond the guns' own rows (EXTRA_EFFECTS in weapons.mjs): the held triggers' beams,
    // the lightning's muzzle, and the burn a body that has been set alight wears.
    const effects = {};
    for (const { name, path: prt, worn } of EXTRA_EFFECTS) {
      if (!vfs.has(prt)) continue;
      const file = particleFile(prt);
      if (!file) continue;
      effects[name] = file;
      // An effect that is hung on a living body has to be one a body at rest can be seen wearing.
      // Read back what was just written and say so plainly if it is not: the fault is invisible by
      // eye (an effect that draws nothing looks exactly like a burn that is not working at all), so
      // it is worth one small file read per entry on a command that writes hundreds.
      if (!worn) continue;
      try {
        const check = wornOnABody(JSON.parse(readFileSync(join(outDir, file), 'utf8')));
        if (!check.ok) console.warn(`  ${name}: WARNING — this effect cannot be worn by a body: ${check.why}. A body set alight will not be drawn with it properly; the game will need another.`);
      } catch (err) {
        console.warn(`  ${name}: could not be checked as a body's effect: ${err.message}`);
      }
    }
    // The blade colours the game offers (palette/wp_lightsaber.pal), as hex.
    let saberColors = [];
    try {
      const { parsePalette } = await import('./texrender.mjs');
      if (vfs.has('palette/wp_lightsaber.pal')) saberColors = parsePalette(vfs.read('palette/wp_lightsaber.pal')).map(([r, g, b]) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
    } catch (err) {
      console.warn('weapons: the saber palette did not read', err);
    }
    // The Force's own effects, which are in the archives: every `appearance/pt_force_*.prt`
    // converted, every `clienteffect/pl_force_*.cef` read for the particle and sound it names
    // together, and the beam appearances through the nebulae's own LEFX reader. Which effect goes
    // with which power is ours, because the game's power table was its server's; every row of the
    // block says whether its pairing is the game's, ours, or missing from the archives entirely.
    const { parseLightning } = await import('./nebula.mjs');
    const beamRead = (path) => {
      try {
        return vfs.has(path) ? parseLightning(parseIff(vfs.read(path))) : null;
      } catch (err) {
        console.log(`  beam ${path}: ${err.message}`);
        return null;
      }
    };
    const beamImage = (shader) => {
      const t = textureFor(vfs, shader);
      if (!t?.png) return null;
      const file = forceBeamImage(shader);
      mkdirSync(join(outDir, dirname(file)), { recursive: true });
      writeFileSync(join(outDir, file), t.png);
      return file;
    };
    const powers = buildForcePowers(
      {
        list: (prefix) => vfs.list(prefix),
        has: (path) => vfs.has(path),
        particle: (path) => convertParticle(vfs, path, outDir),
        clientEffect: (path) => (vfs.has(path) ? parseClientEffect(parseIff(vfs.read(path))) : null),
        beam: beamRead,
        image: beamImage,
      },
      { log: console.log },
    );
    const weaponsOurs = Number.isFinite(limit) ? null : oursStamp(ours, 'weapons', oursBuilt.weapons.length, oursBuilt.missing);
    const manifest = withLate({ classes: WEAPON_CLASSES, weapons, skipped, saberColors, effects, powers, materialFormat: MATERIAL_FORMAT, surfaceFormat: SURFACE_FORMAT, hungFormat: HUNG_EFFECTS_FORMAT, ...(weaponsOurs ? { ours: weaponsOurs } : {}) }, vfs, 'weapons');
    writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
    console.log(`-> ${outDir}: ${weapons.length} weapons in ${models.size} models, ${skipped.length} left out (listed in manifest.json; I in game opens the rack, the Weapons tab); ${fxCache.size} weapon effect rows, ${particleCountFor(outDir)} particle effects; ${weapons.filter((w) => w.name).length} named, ${weapons.filter((w) => w.icon).length} with icons`);
    if (powers.skipped.length) console.log(`   the Force's files left out:\n${powers.skipped.map((s) => `     ${s.file}  (${s.why})`).join('\n')}`);
    const unknown = skipped.filter((s) => /unknown|melee kind/.test(s.why));
    if (unknown.length) console.log(`   kinds without a style yet:\n${unknown.map((s) => `     ${s.template}  (${s.why})`).join('\n')}`);
    printEffectSummary();
    break;
  }
  case 'ships': {
    // <swg-dir> <out-dir> [--limit=N]: every ship a player can fly (object/ship/player/), as models under
    // <out-dir>/ships with a manifest naming each one's class and, for the multi-crew ships, its interior
    // (the ship template's interiorLayoutFileName, a portal building converted alongside with its cells).
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    const outDir = join(pos[2], 'ships');
    mkdirSync(outDir, { recursive: true });
    const shipsModule = await import('./ships.mjs');
    const { buildShips, SHIP_CLASSES } = shipsModule;
    const { galleryTemplates } = await import('./gallery.mjs');
    const models = new Map();
    const cache = new Map();
    // Every model's shaders (the GLB's material names), for the paint: which of them a customization repaints.
    const modelShaders = new Map();
    const convert = (template) => {
      const r = resolveTemplateMesh(vfs, template, cache);
      if (r.skip) return { skip: r.skip };
      if (r.particle) return { skip: 'particle effect' };
      if (r.skeletal) return { skip: 'skeletal appearance' };
      const single = r.parts.length === 1 && !r.parts[0].transform && !r.effects?.length && !r.parts[0].hardpoints?.length;
      const id = familyOf(single ? r.parts[0].mesh : r.appearance);
      if (!models.has(id)) {
        try {
          // Paint shaders are baked at their defaults (every pass), as the client draws a ship nobody painted.
          const conv = convertOne(vfs, single ? r.parts[0].mesh : r.appearance, join(outDir, `${id}.glb`), { paint: true, windows: PAINTED_WINDOWS[id] });
          if (PAINTED_WINDOWS[id]) console.log(`  ${id}: ${conv.windows ? `the window painted on its skin cut out, ${conv.windows} triangles` : 'NO painted window found where one is listed (windowcut.mjs)'}`);
          modelShaders.set(`${id}.glb`, conv.shaders);
          const b = conv.mesh.bounds ?? { min: [0, 0, 0], max: [0, 0, 0] };
          const bounds = conv.flipX ? { min: [-b.max[0], b.min[1], b.min[2]], max: [-b.min[0], b.max[1], b.max[2]] } : b;
          const effects = attachedEffects(vfs, conv.effects, outDir);
          // A hull that is a portal building (the yacht) carries its rooms as cells; the game boards them.
          models.set(id, { id, file: `${id}.glb`, bounds, triangles: conv.tris, textured: conv.textured, shaders: conv.shaders.length, parts: conv.partCount, hardpoints: conv.mesh.hardpoints.map((h) => h.name), ...(conv.cells ? { cells: conv.cells, portals: conv.portals ?? [] } : {}), ...(effects.length ? { effects } : {}), ...(conv.tris ? {} : { failed: 'no triangles' }) });
        } catch (err) {
          models.set(id, { id, failed: err.message });
        }
      }
      const def = models.get(id);
      if (!def || def.failed) return { skip: def?.failed ?? 'failed' };
      return { model: id, file: def.file, bounds: def.bounds, cells: def.cells ? def.cells.filter((c) => c.index > 0).length : 0, hardpoints: def.hardpoints ?? [] };
    };
    // The interior the template names, whether or not the archives hold it: a missing one is
    // reported as such rather than passed over as if the ship had none. Only a portal layout (`.pob`) is a ship's rooms:
    // an `interiorLayoutFileName` naming an `.ilf` is the furniture the client stood in rooms the hull itself carries
    // (`furnitureOf`, below), and read as an appearance it failed as "Not in archives: appearance/interiorlayout/space/...".
    const interiorOf = (template) => {
      const pob = resolveTemplateString(vfs, template, ['interiorLayoutFileName', 'interiorLayoutFilename'], cache);
      if (!pob || !/\.pob$/i.test(pob)) return null;
      return pob.replace(/\\/g, '/').replace(/^\//, '');
    };
    // The furniture the hull's interior layout file stands (`ilf.mjs`): each piece's model converted into this pack, hung by
    // the game under the room (cell) it stands in, at its place and turn mirrored into the hull model's frame (X across, as
    // the GLBs are). A piece with no static model (a particle, a sound, a skeletal thing) is left out and said.
    const IL = await import('./ilf.mjs');
    const hatches = readHatches();
    const chairs = readChairs();
    const furnitureOf = (template, r) => {
      let name = null;
      try {
        name = IL.ilfPath(resolveTemplateString(vfs, template, ['interiorLayoutFileName', 'interiorLayoutFilename'], cache));
      } catch {
        name = null;
      }
      const layout = name && /\.ilf$/.test(name) && vfs.has(name) ? IL.readIlf(vfs.read(name)).nodes : null;
      // The escape hatches and the pilot's chair SOE's server stood in the same rooms (`shiphatches.mjs`), hung as the client's own pieces are.
      const label = shipsModule.shipLabelOf(template);
      const nodes = [...(layout ?? []), ...hatchNodes(label, hatches), ...chairNodes(label, chairs)];
      if (!layout && !nodes.length) return null;
      const hull = models.get(r.model);
      const cells = new Map((hull?.cells ?? []).map((c) => [c.name, c.index]));
      const out = [];
      const left = [];
      for (const n of nodes) {
        const cell = cells.get(n.cell);
        if (cell === undefined || cell <= 0) {
          left.push(`${n.template} (no room ${n.cell})`);
          continue;
        }
        const m = resolveTemplateMesh(vfs, n.template, cache);
        if (m.skip || m.particle || m.skeletal) {
          left.push(`${n.template} (${m.skip ? 'no model' : m.particle ? 'an effect' : 'skeletal'})`);
          continue;
        }
        const single = m.parts.length === 1 && !m.parts[0].transform && !m.effects?.length && !m.parts[0].hardpoints?.length;
        const got = convertAppearance(single ? m.parts[0].mesh : m.appearance);
        if (got.skip) {
          left.push(`${n.template} (${got.skip})`);
          continue;
        }
        // Into the GLB's frame: X mirrored, the turn's y and z with it ([w, x, y, z] -> [w, x, -y, -z]).
        out.push({ file: got.file, template: n.template, cell, ...IL.hullFurniturePlace(n.m) });
      }
      if (left.length) console.log(`  ${template}: of the things in its rooms, ${left.length} left out: ${left.slice(0, 4).join(', ')}${left.length > 4 ? ', ...' : ''}`);
      return out;
    };
    const convertInterior = (template, pob) => {
      const id = `${familyOf(pob)}_interior`;
      if (!vfs.has(pob)) {
        // Which archive the file is in, or would be: the retail filter can leave one out.
        const held = vfs.versions(pob);
        return { skip: `${pob} not in the mounted archives${held.length ? ` (held by ${held.map((v) => v.archive).join(', ')})` : ''}` };
      }
      if (!models.has(id)) {
        try {
          const conv = convertOne(vfs, pob, join(outDir, `${id}.glb`), { paint: true });
          models.set(id, { id, file: `${id}.glb`, triangles: conv.tris, textured: conv.textured, shaders: conv.shaders.length, cells: conv.cells, portals: conv.portals ?? [], interior: true, ...(conv.tris ? {} : { failed: 'no triangles' }) });
        } catch (err) {
          models.set(id, { id, failed: err.message });
        }
      }
      const def = models.get(id);
      if (!def || def.failed) return { skip: def?.failed ?? 'failed' };
      return { file: def.file, cells: def.cells?.length ?? 0 };
    };
    // A model of an appearance for something that hangs on a hull (a wing, an engine, a cockpit frame).
    const { parseClientData, parseCockpit, parseClientEffect } = await import('./shipdata.mjs');
    // What hangs on a hull and on what (shipparts.mjs): the ship's own client data, each part's own in
    // turn, and the stock parts from the hull's chassis looks table (shipfit.mjs).
    let chassisRows = new Map();
    let slotNames = [];
    try {
      const chassisTable = parseDatatable(parseIff(vfs.read('datatables/space/ship_chassis.iff')));
      chassisRows = new Map(chassisTable.rows.map((r) => [r.name, r]));
      // name, flyby_sound, hit_sound_group, wing_open_speed_factor, then each slot with its hit weight and whether it is targetable.
      slotNames = chassisTable.columns.slice(4).filter((c) => !/_hitweight$|_targetable$/.test(c));
    } catch (err) {
      console.error(`chassis table not read (${err.message}): parts are found by name as before`);
    }
    // The customization tables (shipfit.mjs): every component with its type, class and name
    // (ship_components; the name is space/space_item:<name>_n, else the template's objectName, else made
    // from the key) and each gun's bolt (ship_weapon_components). Without them no ship gets a fit, and
    // the stock parts are each slot's most common look as before.
    const labelCache = new Map();
    const paramCache = new Map();
    let weaponRows = new Map();
    let components = null;
    try {
      weaponRows = new Map(parseDatatable(parseIff(vfs.read('datatables/space/ship_weapon_components.iff'))).rows.map((r) => [componentKey(r.name), r]));
      const labelOf = (name, row) => {
        const own = localize(vfs, `space/space_item:${name}_n`, labelCache);
        if (own) return own;
        const template = String(row.shared_object_template ?? '').trim().replace(/\\/g, '/');
        const sid = template ? resolveTemplateParam(vfs, template, 'objectName', setStringId, paramCache) : null;
        return sid ? localize(vfs, `${sid.table}:${sid.key}`, labelCache) : null;
      };
      components = componentList(parseDatatable(parseIff(vfs.read('datatables/space/ship_components.iff'))).rows, { labelOf, weaponRow: (n) => weaponRows.get(n) ?? null });
    } catch (err) {
      console.error(`ship component tables not read (${err.message}): no loadouts or paint, stock parts by the most common look`);
      components = null;
    }
    const weaponNames = [...weaponRows.keys()];
    const projectileOf = (name) => weaponRows.get(name)?.projectile_index;
    const attachmentTemplates = new Map(vfs.list('object/tangible/ship/attachment/').filter((f) => f.startsWith('object/tangible/ship/attachment/') && f.endsWith('.iff')).map((f) => [f.replace(/^.*\/shared_/, '').replace(/\.iff$/, ''), f]));
    const childrenCache = new Map();
    /**
     * A template's client data as assembly children: wings, then carriers in file order, then on/off
     * appearances. `quiet`: a missing file is not printed (a hull's, which extrasOf notes in the ship's notes).
     */
    const childrenOf = (template, quiet = false) => {
      const cdf = resolveTemplateString(vfs, template, ['clientDataFile'], cache);
      if (!cdf) return [];
      const path = cdf.replace(/\\/g, '/').replace(/^\//, '');
      if (!childrenCache.has(path)) {
        let kids = [];
        if (!vfs.has(path)) {
          if (!quiet) console.error(`  client data ${path} (of ${template}) not in the archives`);
        }
        else {
          try {
            kids = clientChildren(parseClientData(parseIff(vfs.read(path))));
          } catch (err) {
            console.error(`  client data ${path}: ${err.message}`);
          }
        }
        childrenCache.set(path, kids);
      }
      return childrenCache.get(path);
    };
    /** A part's model in the pack, from its appearance or its template's (convertAppearance, below, at call time). */
    const modelOf = (desc) => {
      let app = desc.appearance ?? null;
      if (!app && desc.template) {
        const r = resolveTemplateMesh(vfs, desc.template, cache);
        if (r.skip) return { skip: String(r.skip).replace(/ \(params: .*$/, '') };
        if (r.particle) return { skip: 'particle effect' };
        app = r.appearance ?? null;
      }
      if (!app) return { skip: 'no appearance' };
      if (/\.prt$/i.test(app)) return { skip: 'particle effect' };
      const m = convertAppearance(app);
      return m.skip ? m : { file: m.file, hardpoints: m.hardpoints, appearance: app.replace(/\\/g, '/').replace(/^\//, '') };
    };
    const convertAppearance = (appearance, suffix = '') => {
      const path = appearance.replace(/\\/g, '/').replace(/^\//, '');
      const id = `${familyOf(path)}${suffix}`;
      if (!models.has(id)) {
        try {
          if (!vfs.has(path)) throw new Error(`Not in archives: ${path}`);
          const conv = convertOne(vfs, path, join(outDir, `${id}.glb`), { paint: true });
          modelShaders.set(`${id}.glb`, conv.shaders);
          models.set(id, { id, file: `${id}.glb`, triangles: conv.tris, textured: conv.textured, shaders: conv.shaders.length, parts: conv.partCount, hardpoints: conv.mesh.hardpoints.map((h) => h.name), ...(conv.tris ? {} : { failed: 'no triangles' }) });
        } catch (err) {
          models.set(id, { id, failed: err.message });
        }
      }
      const def = models.get(id);
      return !def || def.failed ? { skip: def?.failed ?? 'failed' } : { file: def.file, hardpoints: def.hardpoints ?? [] };
    };
    // Only for a hull with no chassis looks table (none of the retail ships), the old guess by name.
    // The components a ship is fitted with: the game's engines, guns and boosters are objects of
    // their own (object/tangible/ship/components/), hung on the hull's and wings' hardpoints named
    // for them (engine_pos1, weapon1_neg1, booster_pos1). The first of the components made for
    // the ship's family and side is taken, its hardpoint's index picking among the guns.
    // Wherever the archives keep them and however they are named (the wings are
    // attachment/wing/shared_xwing_wing_pos_s01, so an engine is likely shared_xwing_engine_pos_s01
    // beside them): every template under object/tangible/ship/ that names the ship's family and the kind.
    const componentTemplates = galleryTemplates(vfs, 'object/tangible/ship/').filter((t) => !/\/shared_.*wing(_|$)/i.test(t) || /engine|weapon|booster|gun/i.test(t));
    const componentKinds = { engine: /(^|_)(eng|engine|engines)(_|$|\d)/i, weapon: /(^|_)(wpn|weapon|weapons|gun|guns|cannon|blaster)(_|$|\d)/i, booster: /(^|_)(bst|booster|boosters)(_|$|\d)/i };
    const componentsFor = (id, hardpoints, notes) => {
      const out = [];
      const family = partFamilyOf(id);
      for (const hp of hardpoints) {
        const m = /^(engine|weapon|booster)(\d*)_?([a-z]+)?_?(\d*)$/i.exec(hp);
        if (!m) continue;
        const [, kind, slot, side] = m;
        const kindRe = componentKinds[kind.toLowerCase()];
        let candidates = componentTemplates.filter((t) => {
          const base = t.replace(/^.*\/shared_/, '').replace(/\.iff$/, '');
          return base.includes(family) && kindRe.test(base) && !/(^|_)wing(_|$)/.test(base);
        });
        if (side) {
          const sided = candidates.filter((t) => t.includes(`_${side.toLowerCase()}`));
          if (sided.length) candidates = sided;
          else candidates = candidates.filter((t) => !/_(pos|neg)(_|$|\d)/.test(t));
        }
        if (!candidates.length) {
          notes.push(`no ${kind} component for ${hp} (none named for ${family} under object/tangible/ship/)`);
          continue;
        }
        // The hardpoint's own slot (weapon1 for weapon1_pos1) when the names carry one, else the
        // unnumbered ones; the lowest style (s01) of those; and every part of that style, since a
        // gun comes as its parts (…_0, …_1) on the one hardpoint.
        const base = (t) => t.replace(/^.*\/shared_/, '').replace(/\.iff$/, '');
        const numbered = slot ? candidates.filter((t) => new RegExp(`${kind}${slot}(_|$)`, 'i').test(base(t))) : [];
        const pool = numbered.length ? numbered : candidates.filter((t) => !new RegExp(`${kind}\\d`, 'i').test(base(t)));
        const chosen = pool.length ? pool : candidates;
        const styleOf = (t) => {
          const m2 = /_s(\d+)/.exec(base(t));
          return m2 ? Number(m2[1]) : 0;
        };
        const lowest = Math.min(...chosen.map(styleOf));
        const parts = chosen.filter((t) => styleOf(t) === lowest).sort();
        for (const template of parts) {
          const r = resolveTemplateMesh(vfs, template, cache);
          if (r.skip || !r.appearance) {
            notes.push(`${kind} ${template}: ${r.skip ?? 'no appearance'}`);
            continue;
          }
          const conv = convertAppearance(r.appearance);
          if (conv.skip) notes.push(`${kind} ${template}: ${conv.skip}`);
          else out.push({ kind: 'component', slot: kind.toLowerCase(), file: conv.file, template, hardpoint: hp });
        }
      }
      return out;
    };
    // Ship customization (shipfit.mjs): each hull's chassis slots with the components the game lets
    // each take, grouped by the model each shows on this hull; the stock component per slot; the droid
    // socket; and the paint, a recipe per customizable hull shader for the game to render again with
    // other values. The fits by ship id, for the gun each fires as sold.
    const fits = new Map();
    /** A hull's slots with their stock: the bolt it was always given (defaultWeaponFor) preferred in the gun slots. */
    const slotsOf = (id, chassis, hullTable) => {
      const slots = buildSlots(chassisRows.get(chassis), slotNames, hullTable, components);
      const tokens = hullTokens(chassis);
      const preferName = shipsModule.defaultWeaponFor(id, weaponNames);
      const preferProjectile = preferName ? projectileOf(preferName) ?? null : null;
      for (const s of slots) s.stock = pickStock(s, components, /^weapon_/.test(s.slot) ? { tokens, preferName, preferProjectile, weaponOf: projectileOf } : { tokens });
      return slots;
    };
    // The paint recipes (customize.json), one per paint shader, with their images under customize/
    // (paintrecipes.mjs, which the gallery's speeders share). A glow is written only when the converted
    // material glows (its mask is not too faint to split): the game puts a repaint's glow on the
    // material's own emissive map, and a material without one would need a new program.
    const paintMaker = paintRecipeMaker(vfs, outDir, {
      ctx: paintContext,
      isCustomizable: (p) => isCustomizableShader(vfs, p),
      glowOf: (p) => (textureFor(vfs, p, { paint: true })?.emissive ? paintGlow(describeSurface(vfs, p, surfaceCache)) : null),
      match: !!options.match,
    });
    const { isPaint, recipes } = paintMaker;
    const paint = paintMaker.stats;
    /**
     * A fit's slots from buildSlots' slots (with their stock): each look's parts converted with
     * `children`, the part's own subtree (expandPart: parents relative to the part, and by name what the
     * part does not carry, hung over the whole ship once the ship's parts are on). `carriedBy` is every
     * hardpoint the stock assembly carries, which bounds where a by-name child may go; `note` records a
     * note once. A player hull's fit (fitOf) and an NPC tier chassis's fit (combat.json) are both made here.
     */
    const looksToParts = (slots, carriedBy, deps, note) => {
      const partHardpoints = new Map();
      // Every look's pairs as parts; a pair whose template names no model (the TIE engines) is left out.
      const resolved = slots.map((s) =>
        s.looks.map((l) => {
          const parts = [];
          for (const p of l.pairs) {
            const template = attachmentTemplates.get(p.attachment);
            if (!template) {
              note(`look ${s.slot}: ${p.attachment} has no template`);
              continue;
            }
            const m = modelOf({ template });
            if (m.skip) {
              note(`look ${s.slot}: ${p.attachment}: ${m.skip}`);
              continue;
            }
            partHardpoints.set(m.file, m.hardpoints ?? []);
            parts.push({ file: m.file, hardpoint: p.hardpoint, template });
          }
          return parts;
        }),
      );
      const expand = (part, slot, shipHardpoints) => expandPart(part.template, partHardpoints.get(part.file) ?? [], deps, { slot, hardpoint: part.hardpoint || null, shipHardpoints });
      // Every hardpoint the ship can carry: the hull and what the stock assembly hung, every look's
      // parts, and what each of those carries in turn.
      const carried = new Set(carriedBy);
      for (const hps of partHardpoints.values()) for (const h of hps) carried.add(h);
      slots.forEach((s, i) => resolved[i].forEach((parts) => parts.forEach((part) => expand(part, s.slot, null).carried.forEach((h) => carried.add(h)))));
      const shipHardpoints = [...carried];
      return slots.map((s, i) => ({
        slot: s.slot,
        compat: s.compat,
        looks: s.looks.map((l, j) => {
          const parts = resolved[i][j].map((part) => {
            const kids = expand(part, s.slot, shipHardpoints);
            for (const n of kids.notes) if (!/hung by name$/.test(n)) note(`look part ${part.file}: ${n}`);
            return kids.attachments.length ? { ...part, children: kids.attachments } : part;
          });
          return { parts, components: l.components, ...(parts.length ? {} : { noModel: true }) };
        }),
        stock: s.stock ?? null,
        ...(s.fixed ? { fixed: true } : {}),
      }));
    };
    /**
     * A ship's fit (the manifest's `fit`): its slots (looksToParts); the droid socket (an astromech on a
     * hull with `hp:astromech`, else a flight computer); and the paint (every paint shader on the hull,
     * what the assembly hung and every look's parts, with one variable list). `built` is the stock
     * assembly, whose `carried` hardpoints bound where a by-name child may go.
     */
    const fitOf = (chassis, slots, hull, built, deps, notes) => {
      const seen = new Set();
      const note = (n) => {
        if (!seen.has(n)) {
          seen.add(n);
          notes.push(n);
        }
      };
      const fitSlots = looksToParts(slots, built.carried, deps, note);
      const files = new Set([hull?.file, ...built.attachments.map((a) => a.file)]);
      for (const s of fitSlots) for (const l of s.looks) for (const p of l.parts) for (const f of [p.file, ...(p.children ?? []).map((c) => c.file)]) files.add(f);
      const shaders = [];
      for (const f of files) for (const sh of modelShaders.get(f) ?? []) if (!shaders.includes(sh) && isPaint(sh)) shaders.push(sh);
      let painted = null;
      if (shaders.length) {
        const merged = paintMaker.variablesOf(shaders);
        for (const n of merged.notes) note(`paint: ${n}`);
        painted = { shaders, variables: merged.variables };
      }
      // Every bake and recipe of this ship's paint is done (textureFor and isPaint keep their answers),
      // so the images paintContext decoded for them are let go rather than held to the end of the run.
      paintContext.images.clear();
      paintContext.shaders.clear();
      return { chassis, openSpeedFactor: wingOpenSpeedFactorOf(chassisRows.get(chassis)), droid: (hull?.hardpoints ?? []).includes('astromech') ? 'astromech' : 'computer', slots: fitSlots, paint: painted };
    };
    // What the ship's client data hangs on the hull, and its cockpit frame: the wings (templates
    // of their own, their appearances converted like the hull), an appearance shown while the
    // drive runs, the thruster and contrail hardpoints, and the cockpit's frame with its offsets.
    const extrasOf = (template, hull) => {
      const out = { attachments: [], thrusters: [], contrails: [], cockpit: null, notes: [] };
      const cdf = resolveTemplateString(vfs, template, ['clientDataFile'], cache);
      if (cdf) {
        const cdfPath = cdf.replace(/\\/g, '/').replace(/^\//, '');
        if (!vfs.has(cdfPath)) out.notes.push(`client data ${cdfPath} not in archives`);
        else {
          try {
            // The wings, carriers and on/off appearances are assembled below with the stock parts; the
            // hull's own client data gives the thrusters, contrails, damage and destruction here.
            const data = parseClientData(parseIff(vfs.read(cdfPath)));
            out.thrusters = data.thrusters.map((t) => t.hardpoint).filter(Boolean);
            out.contrails = data.contrails.map((c) => c.hardpoint).filter(Boolean);
            if (data.damage.length) out.damage = data.damage.map((d) => ({ from: d.from, to: d.to, hardpoint: d.hardpoint, position: d.transform ? d.transform.slice(0, 3) : null, particle: d.appearance || null }));
            if (data.destroyed) out.destroyed = data.destroyed;
          } catch (err) {
            out.notes.push(`client data ${cdfPath}: ${err.message}`);
          }
        }
      }
      // Everything the game hangs on the hull, as a tree (shipparts.mjs): the ship's own client data,
      // each part's own in turn, and the stock parts. With the component tables those are the fit's
      // stock (each slot's pickStock, whose look is the one the most compatible components show; a
      // modification slot starts empty, its one reward look never the ship as sold); without them, each
      // slot's most common look in the hull's chassis looks table, modifications left out.
      const { shipLabelOf } = shipsModule;
      const id = shipLabelOf(template);
      const base = template.replace(/^.*\/shared_/, '').replace(/\.iff$/, '');
      const chassis = chassisNameFor(base, (n) => chassisRows.has(n));
      const looksPath = chassis ? `datatables/space/ship_chassis_${chassis}.iff` : null;
      let hullTable = null;
      if (looksPath && vfs.has(looksPath)) {
        try {
          hullTable = parseDatatable(parseIff(vfs.read(looksPath)));
        } catch (err) {
          out.notes.push(`chassis looks ${looksPath}: ${err.message}`);
        }
      }
      let slots = null;
      if (chassis && components) {
        try {
          slots = slotsOf(id, chassis, hullTable);
        } catch (err) {
          out.notes.push(`chassis slots ${chassis}: ${err.message}`);
        }
      }
      let stock = null;
      if (hullTable) stock = slots ? stockPairs(slots, components, hullTable.columns) : modalLooks(hullTable).flatMap((l) => l.pairs.map((p) => ({ slot: l.slot, ...p })));
      const partDeps = { childrenOf: (t) => childrenOf(t), model: modelOf, templateOf: (n) => attachmentTemplates.get(n) ?? null };
      const built = assembleShip({ hardpoints: hull?.hardpoints ?? [] }, childrenOf(template, true), stock ?? [], partDeps);
      out.attachments.push(...built.attachments);
      out.notes.push(...built.notes);
      // No looks table: the old guess by name, written without `parent`, so the game hangs these by
      // name. None of the 63 retail ships takes this path.
      if (!stock) out.attachments.push(...componentsFor(shipLabelOf(template), built.carried, out.notes));
      out.chassis = chassis;
      out.wingOpenSpeedFactor = chassis ? wingOpenSpeedFactorOf(chassisRows.get(chassis)) : 1;
      // The loadout and paint the Edit page offers (null for a hull with no chassis row); none at all
      // when the component tables could not be read.
      if (components) {
        out.fit = null;
        if (slots) {
          try {
            out.fit = fitOf(chassis, slots, hull, built, partDeps, out.notes);
          } catch (err) {
            out.notes.push(`fit ${chassis}: ${err.message}`);
            console.error(`  fit of ${id} not written: ${err.stack ?? err.message}`);
          }
        }
        fits.set(id, out.fit);
      }
      const cockpit = resolveTemplateString(vfs, template, ['cockpitFilename'], cache);
      if (cockpit && !/noframe/i.test(cockpit)) {
        const cpPath = cockpit.replace(/\\/g, '/').replace(/^\//, '');
        if (!vfs.has(cpPath)) out.notes.push(`cockpit ${cpPath} not in archives`);
        else {
          try {
            const cp = parseCockpit(parseIff(vfs.read(cpPath)));
            if (cp.appearance) {
              const m = convertAppearance(cp.appearance, '_cockpit');
              if (m.skip) out.notes.push(`cockpit ${cp.appearance}: ${m.skip}`);
              else out.cockpit = { file: m.file, zoom: cp.zoom, first: cp.first, firstOffset: cp.firstOffset, thirdOffset: cp.thirdOffset };
            }
          } catch (err) {
            out.notes.push(`cockpit ${cpPath}: ${err.message}`);
          }
        }
      }
      return out;
    };
    // The game's projectiles (datatables/projectile/projectile.iff): each index names the bolt's
    // particle effect, the effect played when it fires (a sound) and the one played where it
    // strikes, per surface (a particle effect and a sound, through a client effect file). The
    // weapon table (datatables/space/ship_weapon_components.iff) gives each gun its projectile,
    // speed and range. The bolt and hit effects are converted into the pack's particles/, and the
    // tables written as projectiles.json; each ship's manifest entry names the gun it fires.
    const { defaultWeaponFor, boltReach } = shipsModule;
    const projectiles = [];
    const weapons = [];
    const effectOf = (cef) => {
      const path = (cef ?? '').replace(/\\/g, '/').replace(/^\//, '');
      if (!path || !vfs.has(path)) return { particle: null, sound: null };
      try {
        const fx = parseClientEffect(parseIff(vfs.read(path)));
        return { particle: fx.particles[0] ?? null, sound: fx.sounds[0] ?? null };
      } catch (err) {
        console.error(`  client effect ${path}: ${err.message}`);
        return { particle: null, sound: null };
      }
    };
    const particleFile = (prt) => {
      if (!prt) return null;
      const p = convertParticle(vfs, prt, outDir);
      return p.failed ? null : p.file;
    };
    try {
      const table = parseDatatable(parseIff(vfs.read('datatables/projectile/projectile.iff')));
      for (const row of table.rows) {
        const bolt = (row.appearanceTemplateName ?? '').replace(/\\/g, '/');
        if (!/\.prt$/i.test(bolt)) continue; // the tractor and lightning beams are not bolts
        const file = particleFile(bolt);
        if (!file) continue;
        const reach = boltReach(parseParticleEffect(parseIff(vfs.read(bolt))));
        const fire = effectOf(row.fireClientEffectTemplateName);
        const metal = effectOf(row.hitMetalClientEffectTemplateName);
        const other = effectOf(row.hitOtherClientEffectTemplateName);
        const shield = effectOf(row.hitShieldClientEffectTemplateName);
        projectiles.push({
          index: row.index,
          effect: file,
          reach: Number(reach.toFixed(2)),
          hit: { metal: particleFile(metal.particle), other: particleFile(other.particle), shield: particleFile(shield.particle) },
          sounds: { fire: fire.sound, hitMetal: metal.sound, hitOther: other.sound },
        });
      }
      const wt = parseDatatable(parseIff(vfs.read('datatables/space/ship_weapon_components.iff')));
      for (const row of wt.rows) weapons.push({ name: row.name, projectile: row.projectile_index, speed: row.speed, range: row.range, missile: !!row.missile });
      console.log(`projectiles: ${projectiles.length} bolts with their hit effects, ${weapons.length} weapons`);
    } catch (err) {
      console.error(`projectiles not converted: ${err.message}`);
    }
    // The gun a ship fires as sold: its fit's first stock bolt, else the old guess by name.
    const weaponOf = (id) => {
      const stock = fits.get(id) ? stockWeapon(fits.get(id), components) : null;
      if (stock) return stock;
      const name = defaultWeaponFor(id, weapons.map((w) => w.name));
      const w = weapons.find((x) => x.name === name);
      return w ? { name: w.name, projectile: w.projectile, speed: w.speed, range: w.range } : null;
    };
    const limit = options.limit ? Number(options.limit) : Infinity;
    const match = options.match ? new RegExp(options.match, 'i') : null;
    const allTemplates = galleryTemplates(vfs, 'object/ship/player/');
    const templates = allTemplates.filter((t) => !match || match.test(t));
    // With the chassis table read, a player template with no chassis row is a placeholder and is left out (ships.mjs).
    const chassisOf = chassisRows.size ? (t) => chassisNameFor(t.replace(/^.*\/shared_/, '').replace(/\.iff$/, ''), (n) => chassisRows.has(n)) : undefined;
    const { ships, skipped } = buildShips(templates, { convert, interiorOf, convertInterior, furnitureOf, extrasOf, weaponOf, chassisOf }, { log: console.log, limit });
    // The NPC-only hulls (npcships.mjs `npcOnlyHullPicks`): a hull for every appearance an NPC type flies that no player
    // hull shares, and for the End of War's ships that name no garage hull, converted as a player hull is but with no
    // rooms, marked `npc` (the garage offers those of them `garageShips.ts` names), and given to the NPC types and the NPC tab. Not with --limit,
    // whose manifest is part of the pack; a --match run takes the ones it matches and keeps the rest.
    const npcTemplates = vfs.list('object/ship/shared_').filter((p) => /^object\/ship\/shared_[^/]+\.iff$/.test(p) && (/_tier\d+\.iff$/.test(p) || Object.hasOwn(END_OF_WAR, p.replace(/^.*\/shared_/, '').replace(/\.iff$/, ''))));
    const appearanceAt = (t) => resolveTemplateString(vfs, t, ['appearanceFilename'], cache);
    let npcHulls = null;
    if (!Number.isFinite(limit)) {
      const t0 = Date.now();
      const playerAppearances = new Set(ships.map((sh) => String(appearanceAt(sh.template) ?? '').replace(/\\/g, '/').replace(/^\//, '').toLowerCase()).filter(Boolean));
      const picks = npcOnlyHullPicks({ templates: npcTemplates, appearanceOf: appearanceAt, playerAppearances }).filter((p) => !match || match.test(p.template));
      const before = new Set(models.keys());
      const built = buildShips(picks.map((p) => p.template), { convert, interiorOf: () => null, convertInterior, extrasOf, weaponOf }, { log: () => {} });
      const pickOf = new Map(picks.map((p) => [p.template, p]));
      for (const sh of built.ships) {
        const p = pickOf.get(sh.template);
        sh.id = p.id;
        sh.label = p.id.replace(/^npc_/, '').replace(/_/g, ' ');
        sh.npc = true;
      }
      ships.push(...built.ships);
      ships.sort((a, b) => a.class.localeCompare(b.class) || a.id.localeCompare(b.id));
      skipped.push(...built.skipped.map((s) => ({ ...s, npc: true })));
      const bytes = [...models.keys()].filter((id) => !before.has(id)).reduce((a, id) => a + (existsSync(join(outDir, `${id}.glb`)) ? statSync(join(outDir, `${id}.glb`)).size : 0), 0);
      npcHulls = { hulls: built.ships.length, left: built.skipped.length, bytes, seconds: (Date.now() - t0) / 1000 };
      console.log(`npc-only hulls: ${built.ships.length} of ${picks.length} converted (${built.ships.map((sh) => sh.id).join(', ')}), ${(bytes / 1e6).toFixed(1)} MB in ${npcHulls.seconds.toFixed(1)} s${built.skipped.length ? `; left out: ${built.skipped.map((s) => `${s.template} (${s.why})`).join('; ')}` : ''}`);
    }
    // components.json: every component a slot can take (with its name and, for a gun, its bolt), and the
    // droids: the flight computers, and each astromech the mobiles pack holds, with the heads a hull draws
    // it as instead (the N-1's), converted here with the ships (so before the manifest's models are listed).
    let droids = [];
    if (components) {
      let droidTemplates = [];
      let headRows = [];
      try {
        droidTemplates = parseDatatable(parseIff(vfs.read('datatables/space_command/programmable_droids.iff'))).rows.map((r) => r.object_template);
      } catch (err) {
        console.error(`droid table not read (${err.message}): no droids or flight computers`);
      }
      try {
        headRows = parseDatatable(parseIff(vfs.read('datatables/space/ship_droid_appearance_override.iff'))).rows;
      } catch (err) {
        console.error(`droid appearance table not read (${err.message}): astromechs keep their own look on every hull`);
      }
      const heads = droidHeadRows(headRows, allTemplates, shipsModule.shipLabelOf);
      const built = buildDroids(droidTemplates, {
        appearanceOf: (t) => resolveTemplateString(vfs, t, ['appearanceFilename'], cache),
        localize: (sid) => localize(vfs, sid, labelCache),
        hasModel: (p) => existsSync(join(pos[2], p)),
        headsFor: (appearance) => {
          const out = {};
          for (const h of heads.get(appearance) ?? []) {
            const m = convertAppearance(h.appearance);
            if (m.skip) console.error(`  droid head ${h.appearance}: ${m.skip}`);
            else out[h.ship] = `ships/${m.file}`;
          }
          return out;
        },
      });
      droids = built.droids;
      for (const n of built.notes) console.log(`   droids: ${n}`);
      writeFileSync(join(outDir, 'components.json'), JSON.stringify({ format: SHIP_FIT_FORMAT, components, droids }, null, 1));
      // The paint recipes; a --match run keeps the other materials' recipes already there.
      let list = [...recipes.values()];
      if (match) {
        try {
          list = mergeRecipes(JSON.parse(readFileSync(join(outDir, 'customize.json'), 'utf8')).recipes, list);
        } catch {
          /* no recipes yet */
        }
      }
      paintMaker.write(list);
    }
    const manifest = withLate({ classes: SHIP_CLASSES, ships, skipped, models: [...models.values()].filter((m) => !m.failed), materialFormat: MATERIAL_FORMAT, assembly: SHIP_ASSEMBLY_FORMAT, ...(components ? { fitFormat: SHIP_FIT_FORMAT } : {}), ...(npcHulls ? { npcHulls: NPC_HULLS_FORMAT } : {}) }, vfs, 'ships');
    if (projectiles.length) writeFileSync(join(outDir, 'projectiles.json'), JSON.stringify({ projectiles, weapons }, null, 2));
    if (match) {
      // A matched run redoes some ships: the rest keep their place in the manifest.
      try {
        const old = JSON.parse(readFileSync(join(outDir, 'manifest.json'), 'utf8'));
        // The ships this run did not redo keep the material format they were converted with.
        manifest.materialFormat = old.materialFormat ?? 1;
        // And the late stamp, the same way (finalnames.mjs).
        const late = lateFor(vfs, 'ships', { partial: true, old });
        if (late) manifest.late = late;
        else delete manifest.late;
        // The NPC-only hulls this run did not match are the old manifest's: it stands for them only if that one did.
        if (old.npcHulls) manifest.npcHulls = old.npcHulls;
        else delete manifest.npcHulls;
        const done = new Set(ships.map((sh) => sh.id));
        const files = new Set(manifest.models.map((m) => m.file));
        manifest.ships = [...(old.ships ?? []).filter((sh) => !done.has(sh.id) && !match.test(sh.template)), ...ships].sort((a, b) => a.class.localeCompare(b.class) || a.id.localeCompare(b.id));
        manifest.skipped = [...(old.skipped ?? []).filter((sk) => !match.test(sk.template)), ...skipped];
        manifest.models = [...(old.models ?? []).filter((m) => !files.has(m.file)), ...manifest.models];
        // Ships kept from an older manifest keep its format: a partial run never marks them current.
        const kept = manifest.ships.length - ships.length;
        manifest.assembly = kept === 0 || old.assembly === SHIP_ASSEMBLY_FORMAT ? SHIP_ASSEMBLY_FORMAT : (old.assembly ?? 1);
        // Likewise the loadouts: the ships kept keep whatever fit (or none) they were converted with.
        if (manifest.fitFormat !== undefined && kept && old.fitFormat !== SHIP_FIT_FORMAT) {
          if (old.fitFormat === undefined) delete manifest.fitFormat;
          else manifest.fitFormat = old.fitFormat;
        }
        console.log(`(--match: ${ships.length} ships redone, ${manifest.ships.length - ships.length} kept from the manifest as they were)`);
      } catch {
        /* no manifest yet: this run's ships are all of it */
      }
    }
    writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
    const withInterior = ships.filter((sh) => sh.interior && !sh.interior.failed).length;
    console.log(`-> ${outDir}: ${ships.length} ships in ${models.size} models, ${withInterior} with an interior, ${skipped.length} left out (listed in manifest.json; B in game opens the garage, ships at the bottom)`);
    writeFloors(outDir, (manifest.models ?? []).map((m) => m.id));
    if (skipped.length) console.log(`   left out:\n${skipped.map((sk) => `     ${sk.template}  (${sk.why})`).join('\n')}`);
    if (components) console.log(loadoutsLine([...fits.values()], droids, { shaders: recipes.size, images: paint.images, bytes: paint.bytes }));
    // NPC ships and space combat (combat.json, npcships.mjs): every tiered NPC ship type a garage hull
    // draws (its template has the hull's appearance) with its name and faction; a fit per tier chassis,
    // made as a player hull's is (buildSlots, pickStock with the gun the hull fires as sold, looksToParts)
    // but with no paint, since an NPC wears the stock paint baked into the models; the formation and
    // taunt tables; the hit, target, damage and explosion effects, converted. It reads the manifest as
    // written (a --match run's merged one). A --limit run's manifest has only some hulls, so it writes none
    // and keeps the file there; a failure leaves the ships as they are and removes combat.json, which would
    // index the components.json this run wrote (the pack then has no NPC ships and status asks for this command).
    if (Number.isFinite(limit) && !match) {
      console.log('combat: not written with --limit (every NPC type needs its hull in the manifest); the combat.json there is kept');
    } else {
      try {
        const npcNotes = [];
        const tableRows = (path) => {
          try {
            return vfs.has(path) ? parseDatatable(parseIff(vfs.read(path))).rows : null;
          } catch (err) {
            npcNotes.push(`${path}: ${err.message}`);
            return null;
          }
        };
        const tauntTables = {};
        for (const t of TAUNT_TABLES) {
          const path = `string/en/space/taunts/${t}.stf`;
          try {
            if (vfs.has(path)) tauntTables[t] = parseStringTable(vfs.read(path));
          } catch (err) {
            npcNotes.push(`${path}: ${err.message}`);
          }
        }
        const combat = buildCombat({
          templates: vfs.list('object/ship/shared_').filter((p) => /^object\/ship\/shared_[^/]+_tier\d+\.iff$/.test(p)),
          // The End of War's untiered ships (npcships.mjs `END_OF_WAR`), listed by their own names.
          endOfWar: npcTemplates.filter((p) => !/_tier\d+\.iff$/.test(p)),
          appearanceOf: (t) => resolveTemplateString(vfs, t, ['appearanceFilename'], cache),
          ships: manifest.ships,
          chassisRows,
          slotNames,
          nameOf: (id) => localize(vfs, `space/space_mobile_type:${id}`, labelCache),
          objectNameOf: (t) => {
            const sid = resolveTemplateParam(vfs, t, 'objectName', setStringId, paramCache);
            return sid ? localize(vfs, `${sid.table}:${sid.key}`, labelCache) : null;
          },
          formations: Object.fromEntries(FORMATIONS.map((n) => [n, tableRows(`datatables/space/formation/${n}.iff`)])),
          taunts: tauntTables,
          hitEffectRows: tableRows('datatables/space/ship_hit_effects.iff'),
          hitSoundRows: tableRows('datatables/space/ship_hit_sounds.iff'),
          targetRows: tableRows('datatables/space/ship_target_appearance.iff'),
          particle: (prt) => particleFile(prt),
          effect: (cef) => particleFile(effectOf(cef).particle),
        });
        npcNotes.push(...combat.notes);
        // The tier fits. A tier chassis's looks table is the same at every tier and lists every component
        // that shows a model; which ones an NPC carries is the game's pick at run time, so the fit is the
        // whole table, with each slot's stock as the fallback. By-name children are bounded by what every
        // hull flying the chassis carries (the Black Sun styles share one chassis).
        if (components) {
          const shipById = new Map(manifest.ships.map((sh) => [sh.id, sh]));
          const modelByFile = new Map(manifest.models.map((m) => [m.file, m]));
          const npcDeps = { childrenOf: (t) => childrenOf(t), model: modelOf, templateOf: (n) => attachmentTemplates.get(n) ?? null };
          for (const [name, hullIds] of combat.chassisWanted) {
            const record = combat.file.chassis[name];
            const hullShips = hullIds.map((id) => shipById.get(id)).filter(Boolean);
            if (!record || !hullShips.length) continue;
            const seen = new Set();
            const note = (n) => {
              if (!seen.has(n)) {
                seen.add(n);
                npcNotes.push(`${name}: ${n}`);
              }
            };
            try {
              const looksPath = `datatables/space/ship_chassis_${name}.iff`;
              const table = vfs.has(looksPath) ? parseDatatable(parseIff(vfs.read(looksPath))) : null;
              const row = chassisRows.get(name);
              const slots = buildSlots(row, slotNames, table, components);
              const gun = hullShips[0].weapon ?? null;
              const tokens = hullTokens(name);
              for (const s of slots) s.stock = pickStock(s, components, /^weapon_/.test(s.slot) ? { tokens, preferName: gun?.name ?? null, preferProjectile: gun?.projectile ?? null, weaponOf: projectileOf } : { tokens });
              const stock = table ? stockPairs(slots, components, table.columns) : [];
              const carried = new Set();
              for (const sh of hullShips) {
                const b = assembleShip({ hardpoints: modelByFile.get(sh.file)?.hardpoints ?? [] }, childrenOf(sh.template, true), stock, npcDeps);
                for (const h of b.carried) carried.add(h);
              }
              const droid = (modelByFile.get(hullShips[0].file)?.hardpoints ?? []).includes('astromech') ? 'astromech' : 'computer';
              record.fit = { chassis: name, openSpeedFactor: wingOpenSpeedFactorOf(row), droid, slots: looksToParts(slots, [...carried], npcDeps, note), paint: null };
            } catch (err) {
              npcNotes.push(`${name}: fit not built (${err.message})`);
            }
            // As after a player hull's fit: the images the bakes decoded are let go.
            paintContext.images.clear();
            paintContext.shaders.clear();
          }
        }
        combat.file.counts = combatCounts(combat.file);
        // The NPC types and their tier fits come out of the archives as the hulls do: stamped with the manifest's world.
        if (manifest.late) combat.file.late = manifest.late;
        writeFileSync(join(outDir, 'combat.json'), JSON.stringify(combat.file));
        console.log(combatLine(combat.file));
        if (args.includes('--verbose')) for (const n of [...npcNotes, ...combat.skipped.map((s) => `left out ${s.id}: ${s.why}`)]) console.log(`   ${n}`);
        else if (npcNotes.length) console.log(`   ${npcNotes.length} notes on the NPC ships (--verbose lists them, and the types left out)`);
      } catch (err) {
        rmSync(join(outDir, 'combat.json'), { force: true });
        console.error(`combat: not written (${err.stack ?? err.message})`);
      }
    }
    printEffectSummary();
    break;
  }

  case 'gallery': {
    // <swg-dir> <out-dir> [--jka=<dir>] [--only=houses,vehicles,weapons,anims,interiors,ours] [--limit=N]
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    const outDir = join(pos[2], 'gallery');
    mkdirSync(outDir, { recursive: true });
    const { buildGallery, galleryTemplates, interiorLayouts, labelOf, oursExhibits, vehiclePaint, GALLERY_PAINT_FORMAT, GALLERY_SECTIONS } = await import('./gallery.mjs');
    const { parsePob } = await import('./pob.mjs');
    const models = new Map();
    const cache = new Map();
    const only = options.only ? options.only.split(',').map((s) => s.trim()) : GALLERY_SECTIONS;
    const limit = options.limit ? Number(options.limit) : Infinity;
    // A vehicle whose shaders take colours (a speeder's or a walker's paint) is baked at its defaults through every
    // pass, as a ship is, its recipes go into the gallery's own customize.json and its paint onto its model's entry
    // (`paint: { shaders, variables }`, the ships pack's shape), so the game paints it as it paints a ship. Only
    // when this run builds the vehicles: a run of other sections keeps the last run's recipes and stamp.
    const paintMaker = only.includes('vehicles')
      ? paintRecipeMaker(vfs, outDir, {
          ctx: paintContext,
          isCustomizable: (p) => isCustomizableShader(vfs, p),
          glowOf: (p) => (textureFor(vfs, p, { paint: true })?.emissive ? paintGlow(describeSurface(vfs, p, surfaceCache)) : null),
        })
      : null;
    const paintNotes = new Set();
    const ownAppearances = new Map();
    /** A vehicle model's paint from the shaders it kept, or null (gallery.mjs vehiclePaint); the bakes' images let go after each. */
    const paintOf = (shaders) => {
      const r = vehiclePaint(shaders, paintMaker);
      for (const n of r.notes) paintNotes.add(n);
      paintContext.images.clear();
      paintContext.shaders.clear();
      return r.paint;
    };
    // One template into the pack's models, as the snapshot does it (static, portal building, or a skeletal thing at its bind pose).
    // With `appearance`, that file rather than the template's own: a station's portal layout, where the template names the hull.
    const convert = (template, appearance = null, exhibit = null) => {
      const ofVehicles = /^object\/mobile\/vehicle\//.test(template ?? '');
      const vehicle = !!paintMaker && ofVehicles;
      // A vehicle is shown by the body the client's mount tables name for the appearance its template names, which for
      // most is a stand-in nobody sees (vehicleBody.mjs); the tables key the rider's pose on that same appearance.
      const own = ofVehicles && !appearance ? resolveTemplateString(vfs, template, ['appearanceFilename'], ownAppearances) : null;
      const body = own ? vehicleBody(vfs, own) : null;
      if (own && !body) return { skip: `vehicle body missing: ${own}` };
      let r = appearance ? resolveAppearanceToMesh(vfs, appearance) : body ? resolveAppearanceToMesh(vfs, body.appearance) : resolveTemplateMesh(vfs, template, cache);
      if (r.skip) return { skip: r.skip };
      if (body && !r.skeletal) r = { ...r, source: `${body.appearance} (the body of ${own})` };
      // A body with no animation table walks as its twin does: read as the twin, with its own meshes in the twin's place.
      const coat = body?.walksAs ? inTheCoatOf(vfs, r.skeletal, body.walksAs) : null;
      const sat = coat ? body.walksAs : r.skeletal;
      // Its rider sits as the twin's too: the plain AT-RT's row names the riding clip's file where a pose belongs.
      const ridden = coat ? body.walksAs : (own ?? r.skeletal);
      // A skeletal vehicle with an animation table of its own (the walkers, the basilisk) walks
      // with its clips; one on the shared placeholder table (monstrosity.lat: some of the pod
      // racers) is kept with its joints and no clip.
      let animated = false;
      if (r.skeletal) {
        try {
          const lat = [...parseSat(readIff(vfs, sat)).animationTables.values()][0] ?? '';
          animated = !!lat && !/monstrosity\.lat$/i.test(lat);
        } catch {
          animated = false;
        }
      }
      if (r.particle) return { skip: 'particle effect' };
      let id;
      try {
        if (r.skeletal) {
          id = familyOf(r.skeletal);
          if (!models.has(id)) {
            // An exhibit of ours (Sebulba's pod, gallery.mjs `GALLERY_EXHIBITS`): its seat borrowed from the pod it shares a
            // skeleton with, and engine points of ours at its engine joints' rear middles, all worked out here from the archives.
            const extra = exhibit?.seatFrom || exhibit?.engines ? exhibitHardpoints(vfs, exhibit) : null;
            // Its hardpoints kept under their joints: a pod racer's pilot sits on its own `player` point.
            const info = convertSat(coat ?? vfs, sat, join(outDir, `${id}.glb`), { ...gallerySatOptions(animated, CREATURE_CLIPS, vehicle), ...(extra ? { extraHardpoints: extra.borrowed, moreHardpoints: extra.worked } : {}) });
            if (extra) {
              const kept = new Set((info.hardpoints ?? []).map((h) => h.name));
              info.hardpointsFrom = Object.fromEntries(Object.entries(extra.from).filter(([n]) => kept.has(n)));
              console.log(`  ${template}: an exhibit of ours (${r.skeletal}): ${Object.entries(info.hardpointsFrom).map(([n, f]) => `${n} ${f}`).join(', ') || 'no point borrowed or made'}`);
            }
            // The names it kept go in its entry, which is how `status` tells a gallery converted before they were kept.
            const entry = skeletalModelEntry(id, r.skeletal, info, animated);
            const tris = entry.triangles;
            models.set(id, entry);
            // Its paint, when its shaders take colours (gallery.mjs vehiclePaint).
            const paint = vehicle ? paintOf([...info.shaders]) : null;
            if (paint) entry.paint = paint;
            if (!tris) console.log(`  ${template}: ${r.skeletal} converted with no triangles: ${[...info.missing, ...info.skipped].slice(0, 3).join('; ') || 'no meshes in it'}`);
            else if (animated) console.log(`  ${template}: walks with its own clips (${info.animations.join(', ')})`);
          }
        } else {
          const single = r.parts.length === 1 && !r.parts[0].transform && !r.effects?.length && !r.parts[0].hardpoints?.length;
          id = exhibit?.id ?? familyOf(single ? r.parts[0].mesh : r.appearance);
          if (!models.has(id)) {
            // With the client's own lower detail levels (step 7): the gallery is a world the streamer places too.
            const conv = convertOne(vfs, single ? r.parts[0].mesh : r.appearance, join(outDir, `${id}.glb`), { lods: r.appearance ?? true, ...(vehicle ? { paint: true } : {}), windows: PAINTED_WINDOWS[id] });
            if (PAINTED_WINDOWS[id]) console.log(`  ${id}: ${conv.windows ? `the windows painted on its skin cut out, ${conv.windows} triangles` : 'NO painted window found where one is listed (windowcut.mjs)'}`);
            const b = conv.mesh.bounds ?? { min: [0, 0, 0], max: [0, 0, 0] };
            const bounds = conv.flipX ? { min: [-b.max[0], b.min[1], b.min[2]], max: [-b.min[0], b.max[1], b.max[2]] } : b;
            const effects = attachedEffects(vfs, conv.effects, outDir);
            const paint = vehicle ? paintOf(conv.shaders) : null;
            models.set(id, { id, source: r.source ?? r.appearance, file: `${id}.glb`, bounds, triangles: conv.tris, textured: conv.textured, shaders: conv.shaders.length, parts: conv.partCount, ...(conv.cells ? { cells: conv.cells, portals: conv.portals ?? [] } : {}), ...(effects.length ? { effects } : {}), ...(conv.lods ? { lods: conv.lods } : {}), ...(paint ? { paint } : {}), ...(exhibit?.lookOnly ? { lookOnly: true } : {}), ...(exhibit?.looseDoorways ? { looseDoorways: true } : {}), ...(conv.tris ? {} : { failed: 'no triangles' }) });
            if (!conv.tris) console.log(`  ${template}: converted with no triangles`);
          }
        }
      } catch (err) {
        console.log(`  ${template}: ${err.message}`);
        return { skip: err.message };
      }
      const def = models.get(id);
      if (!def || def.failed) return { skip: def?.failed ?? 'failed' };
      const b = def.bounds;
      // A vehicle's rider pose from the mount tables, by its skeletal appearance, for the riding clip.
      const ride = ridden ? riderPoseFor(vfs, ridden) : null;
      return { model: id, radius: Math.max(0.5, Math.abs(b.min[0]), Math.abs(b.max[0]), Math.abs(b.min[2]), Math.abs(b.max[2])), height: b.max[1], ...(ride ? { riderPose: ride.pose, seats: ride.seats } : {}) };
    };
    const convertAnims = (source) => {
      const file = `anims_${source}.glb`;
      if (source === 'swg') {
        const info = convertSat(vfs, PLAYER_TEMPLATE, join(outDir, file), { animations: 'all', maxAnimations: 5000, wear: DEFAULT_WEAR });
        return { file, clips: info.animations.map((n) => ({ name: n, speed: info.clipSpeeds?.[n] || undefined, joints: info.partialClips?.[n] })) };
      }
      if (!options.jka) {
        console.log('  no --jka=<dir>: the Jedi Academy animations are left out');
        return null;
      }
      let jkaInfo = null;
      const extraClips = (joints) => {
        const r = importJkaClips(options.jka, joints, 'all', { log: (m) => console.log(`  jka: ${m}`) });
        jkaInfo = r.clips.map((c) => ({ name: c.name, loop: c.loop, fps: c.fps, frames: c.frames, speed: c.speed || undefined }));
        return r.clips;
      };
      convertSat(vfs, PLAYER_TEMPLATE, join(outDir, file), { animations: '=idle', maxAnimations: 1, wear: DEFAULT_WEAR, extraClips });
      return { file, clips: jkaInfo ?? [] };
    };
    // What the pack already holds, so a partial build keeps the other sections.
    let existing = null;
    try {
      if (existsSync(join(outDir, 'gallery.json')) && existsSync(join(outDir, 'manifest.json'))) {
        existing = JSON.parse(readFileSync(join(outDir, 'gallery.json'), 'utf8'));
        existing.models = new Map((JSON.parse(readFileSync(join(outDir, 'manifest.json'), 'utf8')).categories?.layout ?? []).map((m) => [m.id, m]));
      }
    } catch (err) {
      console.log(`  the last build could not be read (${err.message}); building only what --only names`);
      existing = null;
    }
    const ours = oursTable();
    const oursHere = oursRowsOf(ours, 'gallery').filter((row) => vfs.has(row.appearance));
    const g = buildGallery({ log: console.log, only, limit, existing }, {
      convert,
      convertAnims,
      ours: () => oursExhibits(oursHere),
      keepModels: (ids) => {
        for (const id of ids) if (!models.has(id) && existing?.models?.has(id)) models.set(id, existing.models.get(id));
      },
      templates: (prefix) => galleryTemplates(vfs, prefix),
      // The structures with rooms: every building and ship template whose chain names a portal layout, one per layout.
      interiors: () => {
        const stringCache = new Map();
        const list = [...galleryTemplates(vfs, 'object/building/'), ...galleryTemplates(vfs, 'object/ship/')];
        const found = interiorLayouts(list, {
          pobOf: (t) => resolveTemplateString(vfs, t, ['portalLayoutFilename'], stringCache),
          cellsOf: (pob) => parsePob(parseIff(vfs.read(pob))).cells.map((c) => c.name),
        });
        console.log(`  interiors: ${found.length} layouts among ${list.length} templates, ${found.filter((f) => f.lifts.length).length} with lift cells (${found.filter((f) => f.lifts.length).map((f) => labelOf(f.template)).join(', ')})`);
        return found;
      },
      copySky: () => {
        try {
          exportSky(vfs, 'tatooine', outDir, { textureFor: (p) => textureFor(vfs, p), log: () => {} });
        } catch (err) {
          console.log(`  sky: ${err.message}`);
        }
      },
    });
    writeFileSync(join(outDir, 'layout.json'), JSON.stringify({ planet: 'gallery', center: { x: 0, z: 0 }, radius: null, objects: g.objects }));
    // A run of some sections keeps the others' models as they were, so it keeps their material format too.
    let galleryFormat = MATERIAL_FORMAT;
    // And what says their layered pictures, their glass and their detail maps are read as they are now (surfacePacks.mjs).
    let gallerySurfaces = SURFACE_FORMAT;
    // And its detail levels' stamp, the same way (step 7).
    let galleryLods = LOD_FORMAT;
    // And the vehicles' paint stamp, which only a run that built the vehicles writes.
    let galleryPaint = paintMaker ? GALLERY_PAINT_FORMAT : 0;
    // And the stamp of the bodies they are shown by, the same way.
    let galleryBody = paintMaker ? GALLERY_BODY_FORMAT : 0;
    // And the stamp of the houses and buildings of ours, the same way.
    const oursGone = oursRowsOf(ours, 'gallery').length - oursHere.length;
    let galleryOurs = only.includes('ours') && !Number.isFinite(limit) ? oursStamp(ours, 'gallery', oursHere.length, oursGone) : null;
    // And its late stamp (finalnames.mjs): the sections a partial run keeps stand for the world they were converted
    // from, so a run of some sections keeps the stamp the last whole run wrote.
    let galleryLate = lateStampOf(vfs, 'gallery');
    if (options.only) {
      try {
        const was = JSON.parse(readFileSync(join(outDir, 'manifest.json'), 'utf8'));
        galleryFormat = was.materialFormat ?? 1;
        gallerySurfaces = was.surfaceFormat ?? 0;
        galleryLods = was.lodFormat ?? 0;
        if (!paintMaker) {
          galleryPaint = was.paintFormat ?? 0;
          galleryBody = was.bodyFormat ?? 0;
        }
        if (!only.includes('ours')) galleryOurs = was.ours ?? null;
        galleryLate = lateFor(vfs, 'gallery', { partial: true, old: was });
      } catch {
        galleryFormat = 1;
        gallerySurfaces = 0;
        galleryLods = 0;
        galleryLate = null;
      }
    }
    // The vehicles' paint recipes beside the manifest, and only the images they name left in customize/.
    if (paintMaker) {
      const list = [...paintMaker.recipes.values()];
      paintMaker.write(list);
      const stale = paintMaker.sweep();
      const painted = [...models.values()].filter((m) => m?.paint);
      console.log(`  paint: ${painted.length} vehicle models take colours (${painted.map((m) => m.id).join(', ') || 'none'}), ${list.length} recipes, ${paintMaker.stats.images} images (${(paintMaker.stats.bytes / 1e6).toFixed(1)} MB)${stale ? `; ${stale} images an earlier run left removed` : ''}`);
      for (const n of paintNotes) console.log(`   paint: ${n}`);
    }
    const galleryModels = [...models.values()].filter((m) => m && !m.failed);
    writeFileSync(join(outDir, 'manifest.json'), JSON.stringify({ planet: 'gallery', materialFormat: galleryFormat, ...(gallerySurfaces ? { surfaceFormat: gallerySurfaces } : {}), lodFormat: galleryLods, ...(galleryPaint ? { paintFormat: galleryPaint } : {}), ...(galleryBody ? { bodyFormat: galleryBody } : {}), ...(galleryOurs ? { ours: galleryOurs } : {}), ...(galleryLate ? { late: galleryLate } : {}), categories: { layout: galleryModels } }, null, 2));
    console.log(lodSummaryLine('gallery', galleryModels));
    writeFileSync(join(outDir, 'gallery.json'), JSON.stringify({ sections: g.sections, anims: g.anims }));
    writeFloors(outDir, galleryModels.map((m) => m.id));
    console.log(`-> ${outDir}: ${g.objects.length} exhibits, ${models.size} models; go there in the game with __debug.travel('gallery')`);
    if (only.includes('ours')) console.log(`   ${oursLine(ours, oursHere.length, oursGone)}`);
    printEffectSummary();
    break;
  }

  case 'jka-extract': {
    // <jka-dir> <out-dir>: the humanoid skeleton and animation.cfg as loose files, for sharing a retarget problem
    if (!pos[2]) usage();
    const { openJkaBase } = await import('./jka.mjs');
    const base = openJkaBase(pos[1]);
    mkdirSync(pos[2], { recursive: true });
    for (const name of ['models/players/_humanoid/_humanoid.gla', 'models/players/_humanoid/animation.cfg']) {
      const out = join(pos[2], basename(name));
      writeFileSync(out, base.read(name));
      console.log(`${name} (${base.where(name)}) -> ${out}`);
    }
    base.close();
    break;
  }

  case 'trt': {
    // <swg-dir> <x.trt> <out.png> [--var=name=value,...]: bake a texture renderer blueprint with default (or given) customization values
    if (!pos[3]) usage();
    const vfs = mount(pos[1]);
    const file = pos[2].replace(/\\/g, '/');
    if (!vfs.has(file)) throw new Error(`${file}: not in archives`);
    const bp = parseBlueprint(readIff(vfs, file));
    const ctx = renderContext(customizationValues(options.var));
    console.log(`${file}: ${bp.width}x${bp.height}, ${bp.shaders.length} shaders, ${bp.textures.length} textures, ${bp.commands.length} commands, ${bp.prepare.length} prepare operations`);
    let prepared = [];
    try {
      prepared = preparedShaders(vfs, bp, ctx);
    } catch (err) {
      console.log(`  shaders unreadable: ${err.message}`);
    }
    prepared.forEach((sh, i) => console.log(`  shader ${i} ${bp.shaders[i].file ?? '(inline)'}: ${describeShader(sh)}`));
    for (const line of describeVariables(bp.variables)) console.log(`  variable ${line}`);
    bp.prepare.forEach((op) => console.log(`  prepare: ${op.kind} shader ${op.shader} ${op.tag}${op.palette ? ` from ${op.palette} via ${bp.variables[op.variable]?.name}` : ''}${op.kind === 'texture' ? ` = ${bp.textures[op.texture]}` : ''}${op.kind === 'texture1d' ? ` = ${bp.textures[op.base]}.. (${op.count}) via ${bp.variables[op.variable]?.name}` : ''}`));
    bp.commands.forEach((c) => console.log(`  draw: ${c.kind === 'clear' ? `clear ${c.clearColor ? (c.color >>> 0).toString(16) : '(colour kept)'}` : `shader ${c.shader}, ${c.primitives.map((pr) => (pr.kind === 'fan' ? `fan vb${pr.vb}` : `${pr.triangles} tris vb${pr.vb}`)).join(' + ')}`}`));
    const image = renderBlueprint(vfs, bp, ctx);
    for (const m of image.missing) console.log(`  missing texture: ${m}`);
    for (const u of image.unsupported) console.log(`  not drawn (no fixed-function effect): ${u}`);
    mkdirSync(dirname(pos[3]), { recursive: true });
    writeFileSync(pos[3], encodePng(image.width, image.height, image.rgba));
    console.log(`-> ${pos[3]}`);
    break;
  }

  case 'pois': {
    // Only the points of interest, for packs converted already: <swg-dir> <planet>|all <out-dir>
    if (!pos[3]) usage();
    const vfs = mount(pos[1]);
    const planets = pos[2] === 'all' ? snapshotPlanets(vfs).filter((p) => GAME_PLANETS.includes(p)) : [pos[2]];
    for (const planet of planets) {
      const outDir = pos[2] === 'all' ? join(pos[3], planet) : pos[3];
      // Not every planet ships a world snapshot: the expansions place everything through buildout
      // tables, which is why the lava world and the tree world's zones were skipped here (and so
      // never got the places their packs' own snapshot runs had written).
      if (!vfs.has(`snapshot/${planet}.ws`) && !vfs.has(`datatables/buildout/areas_${planet}.iff`) && !GROUND_ONLY_WORLDS.has(planet)) {
        console.warn(`no snapshot/${planet}.ws and no buildout table in archives`);
        continue;
      }
      const layoutPath = join(outDir, 'layout.json');
      const had = existsSync(layoutPath) ? JSON.parse(readFileSync(layoutPath, 'utf8')) : null;
      // SOE's earlier objects and the holidays' rows as the world's own layout left them (stateObjects.mjs).
      const { snap, entries } = loadPlanetObjects(vfs, planet, { stateObjects: hasStateObjects(had) ? had : 'none' });
      let cx;
      let cz;
      if (options.center && options.center !== 'auto') [cx, cz] = options.center.split(',').map(Number);
      else if (had) ({ x: cx, z: cz } = had.center);
      else {
        const c = autoCenter(snap, entries);
        cx = Math.round(c.x);
        cz = Math.round(c.z);
      }
      mkdirSync(outDir, { recursive: true });
      console.log(`=== ${planet} (centre ${cx},${cz}) ===`);
      writePois(vfs, planet, snap, entries, cx, cz, outDir);
      // And the zone gates, off the pack's own layout.json: this is the one rerun that gives a pack
      // converted before the join its gates' destinations.
      writeZoneGates(vfs, planet, outDir);
    }
    break;
  }

  case 'snapshot': {
    if (!pos[3]) usage();
    const vfs = mount(pos[1]);
    if (pos[2] === 'all') {
      const planets = snapshotPlanets(vfs).filter((p) => GAME_PLANETS.includes(p));
      console.log(`converting ${planets.length} planets: ${planets.join(', ')}`);
      for (const planet of planets) {
        console.log(`\n=== ${planet} ===`);
        await snapshotPlanet(vfs, planet, join(pos[3], planet));
      }
    } else {
      await snapshotPlanet(vfs, pos[2], pos[3]);
    }
    break;
  }

  case 'pob': {
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    const root = parseIff(vfs.read(pos[2]));
    console.log(dump(root).slice(0, 60).join('\n'));
    const { parsePob } = await import('./pob.mjs');
    const pob = parsePob(root);
    console.log(`${pob.cells.length} cells, ${pob.portals.length} portal polygons`);
    pob.portals.forEach(({ verts, indices }, i) => console.log(`  portal ${i}: ${verts.length} verts, ${indices.length / 3} triangles, centre ${verts.reduce((a, v) => a.map((c, k) => c + v[k] / verts.length), [0, 0, 0]).map((v) => v.toFixed(2)).join(',')}`));
    pob.cells.forEach((c, i) => {
      console.log(`  cell ${i} "${c.name}" ${c.appearance} floor ${c.floor || '-'}: ${c.portals.map((p) => `#${p.geometry}->${p.target}${p.passable ? '' : ' closed'}${p.disabled ? ' disabled' : ''}${p.doorStyle ? ` door ${p.doorStyle}${p.doorHardpoint ? '' : ' (no hardpoint)'}` : ''}`).join(' ') || 'no portals'}`);
      // The walkable floor the cell names, as the pack would read it.
      if (!c.floor) return;
      if (!vfs.has(c.floor)) {
        console.log(`     floor: not in the archives`);
        return;
      }
      try {
        const fl = parseFloor(parseIff(vfs.read(c.floor)));
        const doors = fl.triangles.reduce((n, t) => n + t.portals.filter((p) => p >= 0).length, 0);
        const cross = fl.triangles.reduce((n, t) => n + t.crossable.filter(Boolean).length, 0);
        let lo = Infinity;
        let hi = -Infinity;
        for (const v of fl.vertices) {
          lo = Math.min(lo, v[1]);
          hi = Math.max(hi, v[1]);
        }
        console.log(`     floor: FLOR ${fl.version}, ${fl.vertices.length} vertices, ${fl.triangles.length} triangles, ${cross} crossable edges, ${doors} leading through a portal, y ${lo.toFixed(2)}..${hi.toFixed(2)}${fl.graph ? `, graph ${fl.graph.nodes.length} nodes (${fl.graph.nodes.filter((n) => n.type === 0).length} in a doorway) ${fl.graph.edges.length} edges` : ', no path graph'}${fl.warnings.length ? `; ${fl.warnings.join('; ')}` : ''}`);
      } catch (err) {
        console.log(`     floor: unreadable (${err.message})`);
      }
    });
    break;
  }

  case 'why': {
    // Why a snapshot object does or does not make it into a pack: <swg-dir> <planet> <pattern>
    if (!pos[3]) usage();
    const vfs = mount(pos[1]);
    const planet = pos[2];
    const pattern = new RegExp(pos[3], 'i');
    const { snap, entries, buildout, spawns } = loadPlanetObjects(vfs, planet);
    console.log(`${entries.length} objects (${buildout.objects} from ${buildout.areas} buildout areas)`);
    if (spawns) console.log(`server spawns: ${spawns.stats.objects} static objects, ${spawns.stats.mobiles} creature and NPC spawns (${spawns.stats.inCells + spawns.stats.mobilesInCells} inside cells skipped)`);
    if (flags.has('--areas')) {
      console.log('buildout areas (rows placed / rows in the table, unknown templates, extent in metres):');
      for (const a of buildout.areaList ?? []) console.log(`  ${a.area}: ${a.placed}/${a.rows}${a.unknown ? `, ${a.unknown} UNKNOWN` : ''}, ${a.x.toFixed(0)},${a.z.toFixed(0)} to ${a.x2.toFixed(0)},${a.z2.toFixed(0)}${a.event ? `, event "${a.event}"` : ''}`);
    }
    if (buildout.eventList?.length) {
      console.log(`event-only buildout areas (${flags.has('--events') ? 'included with --events' : 'left out; add --events to include them'}):`);
      for (const e of buildout.eventList) console.log(`  ${e.area}: ${e.rows} rows, event "${e.event}"`);
    }
    const cache = new Map();
    const hits = new Map();
    // --near=x,z,r narrows the search to objects within r metres of a point.
    const near = options.near ? options.near.split(',').map(Number) : null;
    for (const e of entries) {
      const template = snap.templates[e.node.templateIndex];
      if (!pattern.test(template)) continue;
      if (near && (!e.world || Math.hypot(e.world.pos[0] - near[0], e.world.pos[2] - near[1]) > (near[2] ?? 500))) continue;
      const h = hits.get(template) ?? { count: 0, contained: 0, buildout: 0, radius: e.node.radius, example: e };
      h.count++;
      if (e.node.buildout) h.buildout++;
      if (e.parentId !== 0) h.contained++;
      hits.set(template, h);
    }
    if (!hits.size) {
      console.log(`no objects on ${planet} match /${pos[3]}/i; templates containing "${pos[3].slice(0, 4)}":`);
      for (const t of snap.templates.filter((t) => t.toLowerCase().includes(pos[3].slice(0, 4).toLowerCase())).slice(0, 20)) console.log(`  ${t}`);
      break;
    }
    const tmpDir = join(pos[4] ?? '.', '.why');
    mkdirSync(tmpDir, { recursive: true });
    for (const [template, h] of hits) {
      const p = h.example.world?.pos ?? [0, 0, 0];
      console.log(`\n${template}`);
      console.log(`  ${h.count} placed (${h.buildout} by buildouts, ${h.contained} inside buildings), radius ${h.radius}, e.g. at ${p[0].toFixed(0)}, ${p[2].toFixed(0)}`);
      const r = resolveTemplateMesh(vfs, template, cache);
      if (r.skeletal) {
        console.log(`  skeletal appearance: ${r.skeletal}${/^object\/(mobile|creature)\//i.test(template) ? ' (a creature or NPC: the server spawns these, snapshot leaves them out)' : ' (baked at its bind pose as a static prop)'}`);
        continue;
      }
      if (r.skip) {
        console.log(`  SKIPPED: ${r.skip}`);
        continue;
      }
      if (r.particle) {
        console.log(`  appearance: ${r.appearance}${r.source ? ` (via ${r.source})` : ''}: a particle effect`);
        try {
          const p = exportParticle(vfs, r.particle, tmpDir, { textureFor: (sh) => textureFor(vfs, sh), passFor: (sh) => passFor(vfs, sh), write: () => {}, log: (m) => console.log(m) });
          console.log(`  converts: ${p.quads} quad emitter(s), ${p.meshes} mesh emitter(s), reach ${p.bounds.max[0]} m${p.missingTextures.length ? `, textures missing: ${p.missingTextures.join(', ')}` : ''}`);
        } catch (err) {
          console.log(`  CONVERSION FAILED: ${err.message}`);
        }
        continue;
      }
      const appearance = r.parts.length === 1 && !r.parts[0].transform && !r.effects?.length ? r.parts[0].mesh : r.appearance;
      console.log(`  appearance: ${r.appearance ?? '-'}${r.source ? ` (via ${r.source})` : ''}, ${r.parts.length} part(s)${r.effects?.length ? `, ${r.effects.length} attached particle effect(s)` : ''}`);
      const st = vfs.stat(appearance);
      console.log(`  ${appearance}: ${st ? `${st.size} bytes from ${basename(st.archive)}` : 'NOT IN ARCHIVES'}`);
      try {
        const conv = convertOne(vfs, appearance, join(tmpDir, `${familyOf(appearance)}.glb`));
        console.log(`  converts: ${conv.tris} tris, ${conv.textured}/${conv.shaders.length} textured${conv.partCount > 1 ? `, ${conv.partCount} parts` : ''}${conv.cells ? `, ${conv.cells.length} cells, ${conv.portals?.length ?? 0} portal polygons` : ''}`);
      } catch (err) {
        console.log(`  CONVERSION FAILED: ${err.message}`);
      }
    }
    break;
  }

  case 'stat': {
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    const st = vfs.stat(pos[2]);
    console.log(st ? `${pos[2]}: ${st.size} bytes from ${st.archive}` : `${pos[2]}: not in archives`);
    if (flags.has('--all')) {
      const versions = vfs.versions(pos[2]);
      console.log(`every copy, oldest first (the last one wins):`);
      for (const v of versions) console.log(`  ${basename(v.archive)}: ${v.deleted ? 'deletion marker' : `${v.size} bytes`}${v.late ? " (SOE's final names list)" : ''}`);
    }
    break;
  }

  case 'final-names': {
    // The maintainer's: write the names list, check it against an install, take an inventory of the packs, or
    // say what a run left unwritten. `status` never asks for any of it.
    if (flags.has('--verify')) {
      if (!pos[1]) usage();
      const list = finalNamesList();
      if (list.broken) {
        console.log(`the names list cannot be used: ${list.broken}`);
        process.exit(1);
      }
      const set = list.rows.filter((r) => r[0] === 'set').length;
      const t0 = Date.now();
      const bad = verifyFinalNames(pos[1], list, { openTre });
      if (!bad.length) console.log(`every row good: ${set.toLocaleString('en-US')} set rows of ${list.rows.length.toLocaleString('en-US')} read from ${pos[1]} at their lengths and SHA-1s (${Date.now() - t0} ms); list ${list.key}`);
      else {
        console.log(`${bad.length} of ${set} set rows do not hold:`);
        for (const b of bad.slice(0, 40)) console.log(`  ${b.path}: ${b.why}`);
        if (bad.length > 40) console.log(`  ... and ${bad.length - 40} more`);
        process.exit(1);
      }
      break;
    }
    if (flags.has('--inventory')) {
      // Every file under <out-dir> with its size and time, which --rewritten compares a run against.
      if (!pos[1] || !options.to) usage();
      const files = inventoryOf(pos[1]);
      writeFileSync(options.to, JSON.stringify({ root: resolve(pos[1]), at: Date.now(), files }));
      console.log(`${files.length.toLocaleString('en-US')} files under ${pos[1]} written to ${options.to}`);
      break;
    }
    if (flags.has('--rewritten')) {
      if (!pos[1] || !options.since || !options.before) usage();
      const since = /^\d+$/.test(options.since) ? Number(options.since) : Date.parse(options.since);
      if (!Number.isFinite(since)) {
        console.log(`--since=${options.since} is not a time (an epoch in milliseconds or a date the computer reads)`);
        process.exit(1);
      }
      const before = JSON.parse(readFileSync(options.before, 'utf8'));
      const result = rewrittenCheck(pos[1], { since, before: before.files ?? before, worlds: GAME_PLANETS, zones: [...Object.keys(SPACE_ZONES)] });
      const group = (m) => [...m].sort((a, b) => (a[0] < b[0] ? -1 : 1));
      console.log(`files under ${pos[1]} that were there before ${new Date(since).toISOString()} and were not written since:`);
      for (const [g, n] of group(result.kept)) console.log(`  kept, not a model or picture: ${g}: ${n}`);
      for (const [g, files] of group(result.leftOver)) console.log(`  left over from an older run (no JSON in its folder names it): ${g}: ${files.length}${files.length <= 3 ? ` (${files.join(', ')})` : ` (${files.slice(0, 3).join(', ')}, ...)`}`);
      for (const [g, f] of group(result.faults)) console.log(`  NOT WRITTEN AGAIN, owned by ${f.owner}: ${g}: ${f.files.length} (${f.files.slice(0, 5).join(', ')}${f.files.length > 5 ? ', ...' : ''})`);
      console.log(result.ok ? 'nothing a stamped command owns was left unwritten' : `${result.faults.size} group(s) a stamped command left unwritten: mend the command that owns each, raise its LATE_STAMP_VERSION, and convert again`);
      if (!result.ok) process.exit(1);
      break;
    }
    // <folder holding SOE's final sku0..3_client.toc> <swg-dir> [--to=<file>]
    if (!pos[2]) usage();
    const retail = JSON.parse(readFileSync(new URL('./manifests/retail.json', import.meta.url), 'utf8'));
    const t0 = Date.now();
    const { list, stats } = buildFinalNames(pos[1], pos[2], { openToc, tocRank, openTre, archiveRank, ngeFinal: retail.nge_final, log: (m) => console.log(m) });
    const to = options.to ?? FINAL_NAMES_URL;
    writeFileSync(to, finalNamesText(list));
    const n = (x) => x.toLocaleString('en-US');
    console.log(`${n(stats.newPaths)} new paths and ${n(stats.newer)} newer copies against the install's own indexes; ${(stats.stored / 1048576).toFixed(0)} MB stored read and hashed in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    console.log(`written to ${to instanceof URL ? (await import('node:url')).fileURLToPath(to) : to}; list ${finalNamesKey(finalNamesText(list))}`);
    break;
  }

  case 'terrain': {
    if (!pos[3]) usage();
    const vfs = mount(pos[1]);
    // "all" refreshes the terrain of every planet pack that exists under <out-dir> already.
    const targets = pos[2] === 'all' ? GAME_PLANETS.filter((p) => existsSync(join(pos[3], p, 'manifest.json'))).map((p) => [p, join(pos[3], p)]) : [[pos[2], pos[3]]];
    if (!targets.length) console.log(`no planet packs under ${pos[3]} yet; run snapshot first`);
    for (const [planet, outDir] of targets) {
      mkdirSync(outDir, { recursive: true });
      const file = await copyTerrain(vfs, planet, outDir);
      console.log(file ? `${planet}: terrain -> ${join(outDir, file)}` : `${planet}: no terrain/${planet}.trn in archives`);
    }
    break;
  }

  case 'sky': {
    if (!pos[3]) usage();
    const vfs = mount(pos[1]);
    const targets = pos[2] === 'all' ? GAME_PLANETS.filter((p) => existsSync(join(pos[3], p, 'manifest.json'))).map((p) => [p, join(pos[3], p)]) : [[pos[2], pos[3]]];
    if (!targets.length) console.log(`no planet packs under ${pos[3]} yet; run snapshot first`);
    for (const [planet, outDir] of targets) {
      mkdirSync(outDir, { recursive: true });
      console.log(`${planet}:`);
      exportSky(vfs, planet, outDir, { textureFor: (p) => textureFor(vfs, p), particleFor: (p) => convertParticle(vfs, p, outDir), log: console.log, late: lateStampOf(vfs, 'sky'), lent: SKY_LENT[planet] ?? null });
    }
    // Pass 2, wave 4b: the shared sky pack beside the worlds' (`<out>/sky/`): SWG's sky pictures no environment names (the
    // Death Star's four, the Mon Cal cruiser and the Star Destroyer a world may hold, and the space body viewer's fallbacks).
    exportSkyPictures(vfs, pos[2] === 'all' ? pos[3] : dirname(resolve(pos[3])), { log: console.log, late: lateStampOf(vfs, 'sky') });
    printEffectSummary();
    break;
  }

  case 'water': {
    // <swg-dir> <planet>|all <out-dir>: each planet's water shaders (colour, opacity, ripple,
    // drift and cube map) as water.json, plus the cube faces under water/; each lava shader's look
    // (flow, colour ramp, bloom factor) goes in its entry, its crust and noise volume under water/.
    // The client's own water value tables (what being in each kind of water does, and who takes
    // none of it) are read once and written into every planet's water.json as its `harm` block.
    if (!pos[3]) usage();
    const vfs = mount(pos[1]);
    const targets = pos[2] === 'all' ? GAME_PLANETS.filter((p) => existsSync(join(pos[3], p, 'manifest.json'))).map((p) => [p, join(pos[3], p)]) : [[pos[2], pos[3]]];
    if (!targets.length) console.log(`no planet packs under ${pos[3]} yet; run snapshot first`);
    const harmNotes = [];
    const harm = readWaterHarm(vfs, harmNotes);
    for (const line of waterHarmLines(harm)) console.log(line);
    for (const n of harmNotes) console.log(`  ${n}`);
    const { parseTerrainTemplate, waterShaderUses } = await import('../../src/swg/terrain/trn.ts');
    for (const [planet, outDir] of targets) {
      const path = `terrain/${planet}.trn`;
      if (!vfs.has(path)) {
        console.log(`${planet}: no ${path}`);
        continue;
      }
      let t;
      try {
        t = parseTerrainTemplate(new Uint8Array(vfs.read(path)));
      } catch (err) {
        console.log(`${planet}: terrain does not parse (${err.message}); no water.json`);
        continue;
      }
      mkdirSync(outDir, { recursive: true });
      console.log(`${planet}:`);
      exportWater(vfs, planet, waterShaderUses(t), t, outDir, { log: console.log, harm, late: lateStampOf(vfs, 'water') });
    }
    break;
  }

  case 'space': {
    // <swg-dir> <zone>|all <out-dir>: a space zone as a pack: the stations its station table
    // places (drawn as the faction stations the client has), every asteroid of its fields
    // (scattered from each field's seed through its style table), the planets and moons its
    // terrain file hangs in the sky (as space.json, with each one's surface texture), and its
    // sky from the same file (the six-sided nebula skybox, the lights, the star field, the dust
    // and the star sprites) into sky.json with the environment tables' blocks. space.json (version
    // 2) also carries the system's title, its hyperspace points with their names and descriptions,
    // the stations' titles, the zone's arrival and the jump scene with its warp effects' timings,
    // and the frame check of the points against the stations. Kessel (space_light1), Deep Space
    // (space_heavy1) and Ord Mantell are systems of their own; what the client never had (Kessel's
    // and Deep Space's point positions, Deep Space's fields and its Star Destroyer) is made up in
    // space.mjs's INVENTED_* tables and marked as such in the pack.
    if (!pos[3]) usage();
    const vfs = mount(pos[1]);
    const {
      stationTemplate, parseSpacePlanets, parsePlanetAppearance, spaceBody, parseSpaceEnvironment, scatterField, parseHyperspaceScene, warpTimings, cleanText, cleanZoneTitle, stationStrings,
      INVENTED_FIELDS, INVENTED_SCENERY, hyperspacePoints, placeScenery, arrivalOf, stationApproachEnd, checkPointFrame, nearestObject,
      dockEffects, fieldShapes, laneNodes, ZONE_MAP_ICONS, zoneIconPaths, launchArrival, landingsFor, parseSpaceDistant, distantEntry,
    } = await import('./space.mjs');
    // The emulator's launch and landing points (`core3ref`), read once for every zone; none with `--core3=none`.
    const c3space = core3SourceFor(options);
    const launchPoints = c3space && !c3space.missing ? c3space.readLaunchPoints() : new Map();
    const landingRows = c3space && !c3space.missing ? c3space.readLandingPoints() : [];
    const { LIGHTNING_IMAGE, NEBULA_SHADERS, lightningFilesOf, nebulaLook, nebulaSummary, nebulaTableFor, parseLightning, parseNebulaTable } = await import('./nebula.mjs');
    const { parseClientEffect } = await import('./shipdata.mjs');
    const zones = pos[2] === 'all' ? Object.keys(SPACE_ZONES).filter((z) => vfs.has(`terrain/${z}.trn`)) : [pos[2]];
    // What every zone shares: the hyperspace table, the point and zone names, the jump scene and its warp effects.
    const shared = (p) => (vfs.has(p) ? parseDatatable(parseIff(vfs.read(p))).rows : []);
    const stf = (name) => (vfs.has(`string/en/${name}.stf`) ? parseStringTable(vfs.read(`string/en/${name}.stf`)) : new Map());
    const hsRows = shared('datatables/space/hyperspace/hyperspace_locations.iff');
    const pointNames = stf('hyperspace_points_n');
    const pointDescs = stf('hyperspace_points_d');
    const zoneNames = stf('planet_n');
    const refusals = stf('shared_hyperspace');
    const hsScene = vfs.has('scene/hyperspace.iff') ? parseHyperspaceScene(parseIff(vfs.read('scene/hyperspace.iff'))) : null;
    const warpFx = (p) => {
      try {
        return p && vfs.has(p) ? parseParticleEffect(parseIff(vfs.read(p))) : null;
      } catch (err) {
        console.log(`hyperspace: ${p}: ${err.message}`);
        return null;
      }
    };
    const timing = hsScene ? warpTimings(warpFx(hsScene.enter.particle), warpFx(hsScene.exit.particle)) : null;
    console.log(`hyperspace: ${hsRows.length} table points, ${pointNames.size} point names; ${hsScene ? `the jump scene: enter ${hsScene.enter.seconds} s, exit ${hsScene.exit.seconds} s, leaving at ${hsScene.transit.speed} m/s` : 'no jump scene (scene/hyperspace.iff)'}${timing ? `; warp timings: peak ${timing.enterPeak} s, tunnel ${timing.tunnelAt} s, burst ${timing.exitBurstAt} s, clear ${timing.exitClearAt} s` : ''}`);
    // The zone map's own icons, once for the whole run: every zone's map shows the same six.
    let icons = 0;
    for (const name of ZONE_MAP_ICONS) {
      const { texture, file } = zoneIconPaths(name);
      if (!vfs.has(texture)) {
        console.log(`zone map icon ${name}: no ${texture} in the archives`);
        continue;
      }
      const img = decodeDds(vfs.read(texture));
      mkdirSync(join(pos[3], dirname(file)), { recursive: true });
      writeFileSync(join(pos[3], file), encodePng(img.width, img.height, img.rgba));
      icons++;
    }
    console.log(`zone map icons: ${icons} of ${ZONE_MAP_ICONS.length} into ${join(pos[3], 'space_ui')}`);
    // What every dock plays. Each of these client effects names a sound and no particle at all.
    const dockFx = dockEffects((p) => {
      if (!vfs.has(p)) return null;
      try {
        return parseClientEffect(parseIff(vfs.read(p)));
      } catch (err) {
        console.log(`dock effect ${p}: ${err.message}`);
        return null;
      }
    });
    console.log(`dock effects: ${Object.entries(dockFx).map(([part, fx]) => `${part} ${fx.sound ?? 'no sound'}`).join(', ')}`);
    for (const zone of zones) {
      if (!vfs.has(`terrain/${zone}.trn`)) {
        console.log(`${zone}: no terrain/${zone}.trn in the archives`);
        continue;
      }
      const outDir = join(pos[3], zone);
      mkdirSync(join(outDir, 'space'), { recursive: true });
      console.log(`${zone}:`);
      const models = new Map();
      // The docking lanes, drydocks and hangar mouths each converted model carries, by model id: a
      // placed object is drawn as an instanced mesh with no hardpoint nodes, so they have to be in
      // the pack.
      const lanes = {};
      const cache = new Map();
      const convert = (template) => {
        const r = resolveTemplateMesh(vfs, template, cache);
        if (r.skip) return { skip: r.skip };
        if (r.particle || r.skeletal) return { skip: r.particle ? 'particle effect' : 'skeletal appearance' };
        const single = r.parts.length === 1 && !r.parts[0].transform && !r.effects?.length && !r.parts[0].hardpoints?.length;
        const id = familyOf(single ? r.parts[0].mesh : r.appearance);
        if (!models.has(id)) {
          try {
            const conv = convertOne(vfs, single ? r.parts[0].mesh : r.appearance, join(outDir, `${id}.glb`));
            const b = conv.mesh.bounds ?? { min: [0, 0, 0], max: [0, 0, 0] };
            const bounds = conv.flipX ? { min: [-b.max[0], b.min[1], b.min[2]], max: [-b.min[0], b.max[1], b.max[2]] } : b;
            models.set(id, { id, file: `${id}.glb`, bounds, triangles: conv.tris, ...(conv.cells ? { cells: conv.cells, portals: conv.portals ?? [] } : {}), ...(conv.tris ? {} : { failed: 'no triangles' }) });
            const lane = laneNodes(conv.mesh.hardpoints, conv.flipX);
            if (lane) {
              lanes[id] = lane;
              const bays = lane.bays.length ? `, ${lane.bays.length} hangar mouth${lane.bays.length === 1 ? '' : 's'}` : '';
              const dry = lane.drydocks.length ? `, ${lane.drydocks.length} drydocks` : '';
              console.log(`  ${id}: ${lane.lanes.length} docking lane${lane.lanes.length === 1 ? '' : 's'}${lane.lanes.length ? ` (${lane.lanes.map((l) => `${l.lane}: ${l.approach.length} in, ${l.exit.length} out${l.dock ? '' : ', no dock'}`).join('; ')})` : ''}${dry}${bays}`);
            }
          } catch (err) {
            models.set(id, { id, failed: err.message });
          }
        }
        const def = models.get(id);
        if (!def || def.failed) return { skip: def?.failed ?? 'failed' };
        const bb = def.bounds;
        // In space an object is met from every side: its radius is its whole extent.
        return { model: id, radius: Math.max(0.5, ...bb.min.map(Math.abs), ...bb.max.map(Math.abs)) };
      };
      const table = (path) => {
        const p = String(path ?? '').replace(/\\/g, '/');
        return p && vfs.has(p) ? parseDatatable(parseIff(vfs.read(p))).rows : null;
      };
      const objects = [];
      const stations = [];
      // Each station's own object, so its approach's clearance leaves the station itself out.
      const stationObjects = new Map();
      for (const row of table(`datatables/space/spacestation/${zone}.iff`) ?? []) {
        const template = stationTemplate(row.Name);
        const r = convert(template);
        if (r.skip) {
          console.log(`  station ${row.Name}: ${template}: ${r.skip}`);
          continue;
        }
        const o = { template, model: r.model, x: row.LocationX, y: row.LocationY, z: row.LocationZ, q: [1, 0, 0, 0], radius: r.radius };
        objects.push(o);
        const s = { name: row.Name, ...stationStrings(row.Name, pointNames, pointDescs), model: r.model, x: row.LocationX, y: row.LocationY, z: row.LocationZ, radius: r.radius, approachClearance: null };
        stations.push(s);
        stationObjects.set(s, o);
        console.log(`  station ${row.Name} ("${s.title}"): ${template.replace(/^.*\//, '')} at ${row.LocationX}, ${row.LocationY}, ${row.LocationZ} (${Math.round(r.radius)} m across)`);
      }
      // The zone's own fields, then any made up for it (Deep Space has no field table).
      const fieldRows = [...(table(`datatables/space/asteroidfield/${zone}.iff`) ?? []).map((row) => [row, false]), ...(INVENTED_FIELDS[zone] ?? []).map((row) => [row, true])];
      let asteroids = 0;
      for (const [row, invented] of fieldRows) {
        const styles = table(row.FieldStyleTable) ?? [];
        let kept = 0;
        for (const a of scatterField(row, styles)) {
          const r = convert(a.template);
          if (r.skip) continue;
          objects.push({ template: a.template, model: r.model, x: a.x, y: a.y, z: a.z, q: a.q, radius: r.radius });
          kept++;
        }
        asteroids += kept;
        console.log(`  field "${row.Name}"${invented ? ' (invented)' : ''}: ${kept} of ${row.NumAsteroids} asteroids${styles.length ? '' : ` (no style table ${row.FieldStyleTable})`}${Number(row.Type) === 2 ? ', along a spline' : ''}, radius ${row.Radius} m at ${row.CenterLocationX}, ${row.CenterLocationY}, ${row.CenterLocationZ}`);
      }
      // The hyperspace points: the table's, any borrowed from a sister scene, any made up.
      const points = hyperspacePoints(zone, hsRows, pointNames, pointDescs);
      const pointById = new Map(points.map((p) => [p.id, p]));
      // Scenery (made up): a model near a point, broadside to a ship arriving there.
      const scenery = [];
      for (const s of INVENTED_SCENERY[zone] ?? []) {
        const p = pointById.get(s.near);
        const r = p ? convert(s.template) : { skip: `no point ${s.near}` };
        if (r.skip) {
          console.log(`  scenery ${s.name}: ${s.template}: ${r.skip}`);
          continue;
        }
        const at = placeScenery(p, s, r.radius);
        objects.push({ template: s.template, model: r.model, x: at.x, y: at.y, z: at.z, q: at.q, radius: r.radius });
        scenery.push({ name: s.name, template: s.template, model: r.model, x: at.x, y: at.y, z: at.z, q: at.q, radius: Math.round(r.radius), near: s.near, invented: true });
        console.log(`  scenery ${s.name} (invented): ${s.template.replace(/^.*\//, '')} at ${at.x}, ${at.y}, ${at.z}, ${Math.round(r.radius)} m round, near ${s.near}`);
      }
      // The jump's two warp effects, converted into the pack (cached per pack) for the game to play.
      const warpFile = (p) => {
        if (!p) return null;
        const e = convertParticle(vfs, p, outDir);
        if (e.failed) console.log(`  warp effect ${p}: ${e.failed}`);
        return e.file ?? null;
      };
      const effects = { enter: warpFile(hsScene?.enter.particle), exit: warpFile(hsScene?.exit.particle), timing };
      // Where each world that launches into this zone brings its ships out (the emulator's `jtlLaunchPoint`, fitted against
      // the zone's stations first: `launchArrival`), and where a station lands them on each (its `travelPoints`, named by
      // the world's own places: `landingsFor`). The zone's own planet's launch is its arrival.
      const launches = [];
      for (const [world, l] of launchPoints) {
        if (l.zone !== zone) continue;
        const at = launchArrival(l, stations, world);
        console.log(`  launch from ${world}: the emulator's point ${l.at.join(', ')}${at ? ` lies ${at.fit.asIs} m from ${at.station} (${at.fit.mirrored} m with x mirrored), so ships come out at ${at.x}, ${at.y}, ${at.z}` : ' fits no station of this zone and is left out'}`);
        if (at) launches.push(at);
      }
      const ownPlanet = SPACE_ZONES[zone] ?? null;
      const landings = landingsFor(landingRows, launches.map((l) => l.planet), (world) => {
        const f = join(pos[3], world, 'pois.json');
        return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null;
      });
      for (const [world, list] of Object.entries(landings)) console.log(`  landings on ${world}: ${list.map((l) => l.name).join(', ')}`);
      const arrival = arrivalOf(zone, ownPlanet, points, launches.find((l) => l.planet === ownPlanet) ?? null);
      // Clearances: how far each point, the arrival and each station's approach end are from anything placed.
      const clear = (label, at, except = null) => {
        const { object, clearance } = nearestObject(at, objects, except);
        if (object && clearance < 300) console.log(`  warning: ${label} is ${Math.round(clearance)} m from ${object.template}`);
        return Number.isFinite(clearance) ? Math.round(clearance) : null;
      };
      for (const p of points) p.clearance = clear(p.id, p);
      if (arrival.kind === 'launch') clear('the arrival (launch point)', arrival);
      for (const s of stations) s.approachClearance = clear(`${s.name}'s approach end`, stationApproachEnd(s, arrival), stationObjects.get(s));
      // The frame check: the table's points against the stations, by the distances their descriptions give.
      const frameCheck = checkPointFrame(points.filter((p) => p.source === 'table'), stations);
      if (frameCheck.checked) console.log(`  hyperspace frame: ${frameCheck.sameCloser} of ${frameCheck.checked} distances fit the unmirrored pairing (mean ${frameCheck.meanErrorSame} m; mirrored ${frameCheck.meanErrorMirrored} m)`);
      if (frameCheck.mirroredCloser > frameCheck.sameCloser) console.log(`  warning: ${frameCheck.mirroredCloser} of ${frameCheck.checked} described distances fit the points with X mirrored: the hyperspace table is not in the stations' frame here`);
      const title = cleanZoneTitle(zoneNames.get(zone) ?? '') || zone;
      const planets = [];
      const trnRoot = parseIff(vfs.read(`terrain/${zone}.trn`));
      for (const p of parseSpacePlanets(trnRoot)) {
        let texture = null;
        let look = null;
        try {
          if (vfs.has(p.appearance)) {
            // A planet appearance: its surface shader and its radius, the body's size (parsePlanetAppearance).
            look = parsePlanetAppearance(parseIff(vfs.read(p.appearance)));
            const t = look ? textureFor(vfs, look.shader) : null;
            if (t?.png) {
              texture = `space/${basename(p.appearance).replace(/\.pln$/i, '')}.png`;
              writeFileSync(join(outDir, texture), t.png);
            }
          }
        } catch (err) {
          console.log(`  planet ${p.appearance}: ${err.message}`);
        }
        const body = spaceBody(p, look, texture);
        planets.push(body);
        const inside = body.radius !== null && body.radius >= body.distance ? ', WARNING: the camera is inside it' : '';
        console.log(`  planet ${basename(p.appearance)}: toward ${body.direction.map((v) => v.toFixed(0)).join(', ')}, ${body.radius === null ? 'no radius in its appearance' : `radius ${body.radius} at ${body.distance}`}, size ${body.size}${body.sizeFrom === 'invented' ? ' (invented)' : ''}${body.halo ? `, halo ${body.halo.scale}` : ''}${texture ? '' : ', no surface texture'}${inside}`);
      }
      // The zone's nebulae, the one lightning appearance they name, and the look the two kinds of
      // sheet are drawn with. Both `_no_z` shell shaders name the same texture as their sheet
      // shader, so a pack writes one image per kind and the shell points at it.
      const nebulae = parseNebulaTable(table(nebulaTableFor(zone)) ?? []);
      const nebulaImage = (kind) => {
        const s = NEBULA_SHADERS[kind];
        const t = textureFor(vfs, s.sheet);
        if (!t?.png) return null;
        mkdirSync(join(outDir, 'nebula'), { recursive: true });
        writeFileSync(join(outDir, s.image), t.png);
        return s.image;
      };
      const shaderEffect = (path) => {
        try {
          return shaderTextures(parseIff(vfs.read(path))).effect?.replace(/\\/g, '/') ?? null;
        } catch {
          return null;
        }
      };
      const look = nebulae.length ? nebulaLook({ image: nebulaImage, effect: shaderEffect }) : null;
      let lightning = null;
      const ltnFiles = lightningFilesOf(nebulae);
      if (ltnFiles.length) {
        const first = ltnFiles[0];
        const ltn = vfs.has(first) ? parseLightning(parseIff(vfs.read(first))) : null;
        if (!ltn) console.log(`  lightning ${first}: not read`);
        else {
          let image = null;
          const t = ltn.texture ? textureFor(vfs, ltn.texture.shader) : null;
          if (t?.png) {
            mkdirSync(join(outDir, 'nebula'), { recursive: true });
            writeFileSync(join(outDir, LIGHTNING_IMAGE), t.png);
            image = LIGHTNING_IMAGE;
          }
          const prt = (p) => {
            if (!p) return null;
            const e = convertParticle(vfs, p, outDir);
            if (e.failed) console.log(`  lightning effect ${p}: ${e.failed}`);
            return e.file ?? null;
          };
          lightning = { source: first, flipbook: ltn.texture, texture: image, waveforms: ltn.waveforms, value: ltn.value, start: prt(ltn.start), end: prt(ltn.end), trailingBytes: ltn.trailingBytes };
          if (ltnFiles.length > 1) console.log(`  lightning: ${ltnFiles.length} appearances named; ${first} converted, the rest share it`);
        }
      }
      const nsum = nebulaSummary(nebulae);
      console.log(`  nebulae: ${nsum.count} (${nsum.glow} glow, ${nsum.mist} mist), ${nsum.striking} with lightning, shake up to ${nsum.jitter}, farthest edge ${(nsum.farthest / 1000).toFixed(1)} km${lightning ? `; lightning ${lightning.flipbook?.frames ?? '?'} frames at ${lightning.flipbook?.fps ?? '?'}/s` : ''}`);
      // The terrain's distant particle systems (the GPU port's pass 2, wave 3): Kessel's Maw, Kashyyyk's exploding asteroid
      // and the star fields, each effect converted into the pack (cached per pack) and its place and turn in the game's frame.
      const distant = [];
      for (const d of parseSpaceDistant(trnRoot)) {
        const e = vfs.has(d.appearance) ? convertParticle(vfs, d.appearance, outDir) : { failed: 'not in the archives' };
        if (e.failed) console.log(`  distant ${d.appearance}: ${e.failed}`);
        const entry = distantEntry(d, e.failed ? null : (e.file ?? null), e.bounds?.max?.[0] ?? null);
        distant.push(entry);
        console.log(`  distant ${d.appearance.replace(/^.*\//, '')} (${entry.kind}): ${entry.infinite ? 'riding with the camera' : 'standing'} at ${entry.at.join(', ')}, turned ${d.yaw}, ${d.pitch}, ${d.roll}${entry.radius !== null ? `, ${Math.round(entry.radius)} m round` : ''}`);
      }
      // The fields' shapes (the map draws these; the asteroids themselves are in layout.json).
      const fields = fieldShapes(fieldRows);
      const hyperspace = {
        points,
        scene: hsScene ? { source: 'scene/hyperspace.iff', ...hsScene } : null,
        effects,
        messages: { alreadyAtPoint: cleanText(refusals.get('already_at_point') ?? '') || null },
        frameCheck,
      };
      // `materialFormat`: the zone's models (stations, asteroids) are converted here, and carried no stamp.
      writeFileSync(join(outDir, 'space.json'), JSON.stringify(withLate({ version: SPACE_PACK_VERSION, materialFormat: MATERIAL_FORMAT, zone, planet: SPACE_ZONES[zone] ?? null, title, stations, scenery, planets, arrival, launches, landings, hyperspace, nebulae, nebulaLook: look, lightning, fields, lanes, dockEffects: dockFx, distant }, vfs, 'space'), null, 2));
      const zoneModels = [...models.values()].filter((m) => !m.failed);
      writeFileSync(join(outDir, 'manifest.json'), JSON.stringify({ planet: zone, categories: { layout: zoneModels } }, null, 2));
      writeFileSync(join(outDir, 'layout.json'), JSON.stringify({ planet: zone, center: { x: 0, z: 0 }, radius: null, objects, skipped: [] }));
      writeFloors(outDir, zoneModels.map((m) => m.id));
      const env = parseSpaceEnvironment(trnRoot);
      exportSky(vfs, zone, outDir, { textureFor: (p) => textureFor(vfs, p), particleFor: (p) => convertParticle(vfs, p, outDir), log: console.log, space: env });
      const made = points.filter((p) => p.source === 'invented').length;
      const borrowed = points.filter((p) => p.source === 'borrowed').length;
      const pointNotes = [made && `${made} invented`, borrowed && `${borrowed} borrowed`].filter(Boolean).join(', ');
      console.log(`-> ${outDir}: ${title}, ${stations.length} station${stations.length === 1 ? '' : 's'}, ${asteroids} asteroids in ${models.size} models, ${planets.length} planets and moons${env.skybox ? `, skybox ${env.skybox}` : ', no skybox named'}, ${env.lights.length} lights, ${env.celestials.length} star sprites, ${env.stars?.count ?? 0} stars, ${env.dust?.count ?? 0} dust${scenery.length ? `, ${scenery.length} scenery` : ''}, ${nebulae.length} nebulae, ${distant.length} distant system${distant.length === 1 ? '' : 's'}, ${fields.length} fields, ${Object.values(lanes).reduce((n, l) => n + l.lanes.length, 0)} docking lanes, ${points.length} hyperspace points${pointNotes ? ` (${pointNotes})` : ''}, arrival at ${arrival.kind === 'launch' ? 'launch point' : `point ${arrival.point ?? 'the origin'}`}`);
    }
    printEffectSummary();
    break;
  }

  case 'sandbox': {
    // <swg-dir> <out-dir> [--seed=N]: a made-up system to fly in, written from a seed out of what
    // is already in the archives: one space zone's sky, that zone's own planet appearances, and the
    // asteroid field styles the real fields are scattered from. Nothing in it is the game's. Every
    // place, size, distance and count is ours, and the pack says so: its jump points carry
    // `source: 'invented'`, its fields `invented: true`, and a `sandbox` block names the seed it was
    // drawn from, how far the system reaches and whose sky it borrowed.
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    const { cleanText, parseHyperspaceScene, parsePlanetAppearance, parseSpaceEnvironment, parseSpacePlanets, scatterField, warpTimings } = await import('./space.mjs');
    const skyZone = pickSkyZone((p) => vfs.has(p));
    if (!skyZone) {
      console.log('sandbox: there is no space zone in the archives to borrow a sky from');
      break;
    }
    const outDir = join(pos[2], SANDBOX_ZONE);
    mkdirSync(join(outDir, 'space'), { recursive: true });
    const table = (path) => {
      const p = String(path ?? '').replace(/\\/g, '/');
      return p && vfs.has(p) ? parseDatatable(parseIff(vfs.read(p))).rows : null;
    };
    // The jump scene and its warp effects, which every zone shares.
    const hsScene = vfs.has('scene/hyperspace.iff') ? parseHyperspaceScene(parseIff(vfs.read('scene/hyperspace.iff'))) : null;
    const warpFx = (p) => {
      try {
        return p && vfs.has(p) ? parseParticleEffect(parseIff(vfs.read(p))) : null;
      } catch (err) {
        console.log(`  warp effect ${p}: ${err.message}`);
        return null;
      }
    };
    const warpFile = (p) => {
      if (!p) return null;
      const e = convertParticle(vfs, p, outDir);
      return e.failed ? null : (e.file ?? null);
    };
    const refusals = vfs.has('string/en/shared_hyperspace.stf') ? parseStringTable(vfs.read('string/en/shared_hyperspace.stf')) : new Map();
    // The pictures the system's bodies may wear: the borrowed zone's own planet appearances. Only
    // the surface image is taken; how big a body is and where it stands are the generator's, so the
    // appearance's own radius is neither read nor wanted.
    const trnRoot = parseIff(vfs.read(`terrain/${skyZone}.trn`));
    const looks = [];
    for (const p of parseSpacePlanets(trnRoot)) {
      let look = null;
      try {
        if (vfs.has(p.appearance)) look = parsePlanetAppearance(parseIff(vfs.read(p.appearance)));
      } catch (err) {
        console.log(`  ${p.appearance}: ${err.message}`);
      }
      let texture = null;
      const t = look ? textureFor(vfs, look.shader) : null;
      if (t?.png) {
        texture = `space/${basename(p.appearance).replace(/\.pln$/i, '')}.png`;
        writeFileSync(join(outDir, texture), t.png);
      }
      looks.push({ appearance: p.appearance, texture });
    }
    // The asteroid styles the real fields use, from whichever zones the archives have.
    const styleTables = [];
    for (const z of Object.keys(SPACE_ZONES)) {
      for (const row of table(`datatables/space/asteroidfield/${z}.iff`) ?? []) {
        const p = String(row.FieldStyleTable ?? '').replace(/\\/g, '/');
        if (p && vfs.has(p) && !styleTables.includes(p)) styleTables.push(p);
      }
    }
    const models = new Map();
    const cache = new Map();
    const convert = (template) => {
      const r = resolveTemplateMesh(vfs, template, cache);
      if (r.skip || r.particle || r.skeletal) return { skip: r.skip ?? 'not a mesh' };
      const single = r.parts.length === 1 && !r.parts[0].transform && !r.effects?.length && !r.parts[0].hardpoints?.length;
      const id = familyOf(single ? r.parts[0].mesh : r.appearance);
      if (!models.has(id)) {
        try {
          const conv = convertOne(vfs, single ? r.parts[0].mesh : r.appearance, join(outDir, `${id}.glb`));
          const b = conv.mesh.bounds ?? { min: [0, 0, 0], max: [0, 0, 0] };
          const bounds = conv.flipX ? { min: [-b.max[0], b.min[1], b.min[2]], max: [-b.min[0], b.max[1], b.max[2]] } : b;
          models.set(id, { id, file: `${id}.glb`, bounds, triangles: conv.tris, ...(conv.tris ? {} : { failed: 'no triangles' }) });
        } catch (err) {
          models.set(id, { id, failed: err.message });
        }
      }
      const def = models.get(id);
      if (!def || def.failed) return { skip: def?.failed ?? 'failed' };
      const bb = def.bounds;
      // In space an object is met from every side: its radius is its whole extent.
      return { model: id, radius: Math.max(0.5, ...bb.min.map(Math.abs), ...bb.max.map(Math.abs)) };
    };
    console.log(`sandbox: sky borrowed from ${skyZone}, ${looks.length} bodies to wear, ${styleTables.length} asteroid styles`);
    const built = buildSandbox({
      seed: options.seed ? Number(options.seed) >>> 0 : undefined,
      skyZone,
      planetLooks: () => looks,
      styleTables: () => styleTables,
      styleRows: (p) => table(p) ?? [],
      scatter: (row, styles) => scatterField(row, styles),
      convert,
      models: () => [...models.values()],
      hyperspace: () => ({
        scene: hsScene ? { source: 'scene/hyperspace.iff', ...hsScene } : null,
        effects: {
          enter: warpFile(hsScene?.enter.particle),
          exit: warpFile(hsScene?.exit.particle),
          timing: hsScene ? warpTimings(warpFx(hsScene.enter.particle), warpFx(hsScene.exit.particle)) : null,
        },
        messages: { alreadyAtPoint: cleanText(refusals.get('already_at_point') ?? '') || null },
        frameCheck: { checked: 0, sameCloser: 0, mirroredCloser: 0, meanErrorSame: 0, meanErrorMirrored: 0 },
      }),
      sky: (zone) => exportSky(vfs, zone, outDir, { textureFor: (p) => textureFor(vfs, p), particleFor: (p) => convertParticle(vfs, p, outDir), log: console.log, space: parseSpaceEnvironment(trnRoot) }),
      write: (rel, text) => writeFileSync(join(outDir, rel), text),
      log: console.log,
    });
    console.log(`-> ${outDir}: ${built.planets.length} planets, ${built.asteroids} asteroids in ${models.size} models, ${built.fields.length} fields, ${built.points.length} jump points, ${Math.round((built.pack.sandbox?.edge ?? 0) / 1000)} km across, drawn from seed ${built.seed} (everything in it invented)`);
    printEffectSummary();
    break;
  }

  case 'maps': {
    // <swg-dir> <out-dir>: the client's own planet map (texture/ui_map_<planet>.dds) as map.png in
    // every converted planet pack under <out-dir>, with map.json saying how wide a ground it covers
    // and about which point (`mapframe.mjs`): the buildout area's composite rectangle where the
    // client draws the map over one (the expansion zones), moved by the map adjustments' offset, and
    // the terrain's whole width about the origin everywhere else (the ten launch worlds).
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    const { parseTerrainTemplate } = await import('../../src/swg/terrain/trn.ts');
    // The zones whose map is not named for the pack.
    const MAP_NAMES = { kashyyyk_north_dungeons: 'ui_map_kashyyyk_north_dungeons_slaver', kashyyyk_south_dungeons: 'ui_map_kashyyyk_south_dungeons_hracca' };
    const mapTable = (p) => (vfs.has(p) ? parseDatatable(parseIff(vfs.read(p))).rows : []);
    const adjustments = mapTable('datatables/planetary_map/map_adjustments.iff');
    // The sizes the client gives the copies its zones of copies draw a picture over (`instanceFramesOf`).
    const instanceAreas = mapTable('datatables/instance/instance_areas.iff');
    let done = 0;
    for (const planet of GAME_PLANETS) {
      const outDir = join(pos[2], planet);
      if (!existsSync(join(outDir, 'layout.json'))) continue;
      const texture = `texture/${MAP_NAMES[planet] ?? `ui_map_${planet}`}.dds`;
      if (!vfs.has(texture)) {
        console.log(`${planet}: no ${texture} in the archives`);
        continue;
      }
      let width = 16384;
      const trn = join(outDir, 'terrain.trn');
      if (existsSync(trn)) {
        try {
          width = parseTerrainTemplate(new Uint8Array(readFileSync(trn))).mapWidthInMeters || width;
        } catch (err) {
          console.log(`${planet}: terrain.trn not read (${err.message}); the map is taken as ${width} m wide`);
        }
      }
      const img = decodeDds(vfs.read(texture));
      const areaRows = mapTable(`datatables/buildout/areas_${planet}.iff`);
      const frame = mapFrameOf({ planet, areas: areaRows, adjustments, image: img, terrainWidth: width });
      writeFileSync(join(outDir, 'map.png'), encodePng(img.width, img.height, img.rgba));
      // `centre` is in the map's own frame, the snapshot's (X not mirrored), as the places are; a
      // map.json without it is one written before the frame was read, and the game draws it about
      // the origin, which is what it always did.
      const meta = { image: 'map.png', width: frame.width, centre: frame.centre, frame: frame.frame, texture };
      if (frame.frame === 'composite') Object.assign(meta, { composite: frame.composite, terrainWidth: width }, frame.height ? { height: frame.height } : {}, frame.offset ? { offset: frame.offset } : {});
      // A zone of copies draws one copy's picture over the copy the player stands in (`instanceFramesOf`): each kind's
      // picture written once, the zone's own picture being `map.png`, and every copy listed with the ground it covers.
      const copies = instanceFramesOf({ planet, areas: areaRows, instanceAreas, hasPicture: (n) => vfs.has(`texture/${n}.dds`) });
      if (copies.length) {
        const files = new Map([[texture, 'map.png']]);
        for (const c of copies) {
          if (files.has(c.texture)) continue;
          const name = `map_${c.area}.png`;
          const pic = decodeDds(vfs.read(c.texture));
          writeFileSync(join(outDir, name), encodePng(pic.width, pic.height, pic.rgba));
          files.set(c.texture, name);
        }
        meta.instances = copies.map((c) => ({ area: c.area, box: c.box, width: c.width, centre: c.centre, image: files.get(c.texture), texture: c.texture }));
      }
      writeFileSync(join(outDir, 'map.json'), JSON.stringify(meta, null, 2));
      if (copies.length) console.log(`${planet}: ${copies.length} copies drawn with ${new Set(copies.map((c) => c.texture)).size} pictures, each over its own copy (${[...new Set(copies.map((c) => c.area))].join(', ')})`);
      const where = frame.frame === 'composite' ? `the composite ${frame.composite}, ${frame.width} m about ${frame.centre.x},${frame.centre.z}${frame.offset ? ` (moved ${frame.offset.x},${frame.offset.y} px by the map adjustments)` : ''}` : `the terrain's ${frame.width} m`;
      console.log(`${planet}: ${texture} ${img.width}x${img.height} over ${where} -> ${join(outDir, 'map.png')}${frame.others ? ` (other composites allowed a map, not drawn: ${frame.others.join(', ')})` : ''}`);
      done++;
    }
    // galaxy.json: the game's own shuttle routes and each planet's ground width, for the galaxy map.
    // Where a system hangs in the galaxy is not in the archives and is not written here.
    const travelTable = (p) => (vfs.has(p) ? parseDatatable(parseIff(vfs.read(p))).rows : []);
    const galaxy = galaxyData(travelTable('datatables/travel/travel.iff'), travelTable('datatables/travel/planet_width.iff'));
    writeFileSync(join(pos[2], 'galaxy.json'), JSON.stringify(galaxy, null, 2));
    console.log(`galaxy.json: ${galaxy.planets.length} planets, ${galaxy.routes.length} shuttle routes -> ${join(pos[2], 'galaxy.json')}`);
    console.log(`${done} planet maps written`);
    break;
  }

  case 'floracollision': {
    // <swg-dir> <out-dir>: the collision the client authored for every tree, rock and plant each
    // converted world plants, into flora-collision.json beside its manifest (extent.mjs). It reads
    // the appearances the manifests' flora categories already name and converts no model, so a world
    // gets the client's own trunks and rocks without being converted again.
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    let worlds = 0;
    const kinds = {};
    let blocking = 0;
    let appearances = 0;
    for (const planet of GAME_PLANETS) {
      const outDir = join(pos[2], planet);
      const manifestPath = join(outDir, 'manifest.json');
      if (!existsSync(manifestPath)) continue;
      let manifest;
      try {
        manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
      } catch (err) {
        console.log(`${planet}: manifest.json not read (${err.message})`);
        continue;
      }
      const defs = (manifest.categories?.flora ?? []).filter((d) => d.appearance);
      if (!defs.length) continue;
      process.stdout.write(`${planet}: `);
      const file = writeFloraCollision(vfs, outDir, defs);
      worlds++;
      for (const [k, n] of Object.entries(file.counts.byKind)) kinds[k] = (kinds[k] ?? 0) + n;
      appearances += file.counts.appearances;
      blocking += Object.values(file.appearances).filter((a) => a.shapes.length).length;
    }
    console.log(`${worlds} worlds: ${appearances} planted appearances read (one a world plants, so one planted on two worlds is counted on each), ${blocking} with a shape the client collided with and ${appearances - blocking} walked through (${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join(', ')})`);
    break;
  }

  case 'radial': {
    // <swg-dir> <out-dir> [--only=naboo,tatooine]: the pictures of every converted world's radial flora -- its
    // grass, flowers, reeds and ferns and the far hills' tree cards -- into terrain/radial.json and
    // terrain/radial.rgba beside its terrain file (radial.mjs). It reads the terrain file the pack carries and the
    // shaders its live radial affectors place, converts no model, and writes only those two files, each beside
    // itself and renamed over its own name.
    if (!pos[2]) usage();
    const { writeRadial } = await import('./radial.mjs');
    const vfs = mount(pos[1]);
    const only = options.only ? new Set(options.only.split(',')) : null;
    let worlds = 0;
    let layers = 0;
    let bytes = 0;
    let missing = 0;
    const t0 = performance.now();
    for (const planet of GAME_PLANETS) {
      if (only && !only.has(planet)) continue;
      const outDir = join(pos[2], planet);
      const trnPath = join(outDir, 'terrain.trn');
      if (!existsSync(trnPath)) continue;
      const trn = readFileSync(trnPath);
      const { parseTerrainTemplate } = await import('../../src/swg/terrain/trn.ts');
      let template;
      try {
        template = parseTerrainTemplate(new Uint8Array(trn));
      } catch (err) {
        console.log(`${planet}: terrain.trn not read (${err.message})`);
        continue;
      }
      if (!template.generator.radialGroup.childCount) {
        console.log(`${planet}: no radial flora in its terrain`);
        continue;
      }
      process.stdout.write(`${planet}:`);
      const r = writeRadial(vfs, template, trn, outDir, { log: (m) => console.log(m), warn: (m) => console.log(`  ${m}`), late: lateStampOf(vfs, 'radial') });
      worlds++;
      layers += r.layers;
      bytes += r.bytes;
      missing += r.missing;
    }
    console.log(`radial: ${worlds} worlds, ${layers} pictures, ${(bytes / 1048576).toFixed(1)} MB${missing ? `, ${missing} shaders missing` : ''} in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    break;
  }

  case 'horizon': {
    // <out-dir> [--only=tatooine,naboo] [--threads=N] [--margin=1024] [--far-margin=16384] [--fine-most=2305] [--step=4]: the far
    // ground's bake (horizon.mjs) of every converted world the rings can draw, into terrain/horizon.json and
    // terrain/horizon.bin beside its terrain file: its raw heights, families and colour means from the near ground's own
    // 2 m poles. It reads only each pack's own files (no archive), lays nothing of the owner's, and writes those two
    // files and nothing else. By hand until the rings ship on: `status` lists every bake and asks for none.
    // `--cards-only` (the fifth wave, §1b Q11) writes the far tree cards' own two files (terrain/horizon-cards.json and
    // .bin, the game's far grids' own 16 m generation a 512 m tile at a time) beside a bake made before them and leaves the
    // bake as it is, in seconds; every bake writes them too.
    if (!pos[1]) usage();
    const { bakeHorizon } = await import('./horizon.mjs');
    const only = options.only ? new Set(options.only.split(',')) : null;
    const num = (k) => (options[k] !== undefined ? Number(options[k]) : undefined);
    // `--step=4` (wave h6a, the owner's "finer shape far out"): the heights every 4 m over the same extent (every other
    // sample the 8 m bake's own; the families and colours as at 8 m), which the rings' 4 m level reads past the shape
    // window; about four times the heights' bytes on disk, on the CPU and on the card. 8 is the default.
    const o = { threads: num('threads'), margin: num('margin'), farMargin: num('far-margin'), fineMost: num('fine-most'), step: num('step') };
    for (const k of Object.keys(o)) if (o[k] === undefined || !Number.isFinite(o[k])) delete o[k];
    if (o.step !== undefined && o.step !== 4 && o.step !== 8) {
      console.error(`horizon: --step takes 4 or 8 (a world too wide for 8 m is baked at 16 m by itself), not ${options.step}`);
      process.exit(1);
    }
    if (flags.has('--cards-only')) o.cardsOnly = true;
    let baked = 0;
    let mb = 0;
    const t0 = performance.now();
    for (const planet of GAME_PLANETS) {
      if (only && !only.has(planet)) continue;
      const dir = join(pos[1], planet);
      if (!existsSync(join(dir, 'terrain.trn'))) continue;
      if (planet === 'dungeon1') {
        if (only) console.log(`${planet}: the world of copies draws no ground; not baked`);
        continue;
      }
      process.stdout.write(`${planet}: `);
      const r = await bakeHorizon(dir, planet, { ...o, progress: (n, of) => process.stdout.write(`\r${planet}: ${n}/${of} jobs   `) });
      if (r.skipped) {
        console.log(`\r${planet}: not baked (${r.skipped})`);
        continue;
      }
      baked++;
      mb += r.mb + r.cardsMb;
      const cardsWords = `far tree cards ${r.cards.nx} x ${r.cards.nz} (${r.cardsWithFamily} with a far family), ${r.cardsMb.toFixed(2)} MB`;
      if (r.cardsOnly) console.log(`\r${planet}: ${cardsWords} in ${(r.wall / 1000).toFixed(1)} s on ${r.threads} threads (the bake left as it was)`);
      else console.log(`\r${planet}: ${r.fine.nx} x ${r.fine.nz} at ${r.fine.step} m, coarse ${r.coarse.nx} x ${r.coarse.nz}, ${r.mb.toFixed(1)} MB and ${cardsWords} in ${(r.wall / 1000).toFixed(1)} s on ${r.threads} threads (${(r.cpu / 1000).toFixed(0)} s of generator)${r.wideFamilies ? `, ${r.wideFamilies} samples of a family past a byte drawn as none` : ''}`);
    }
    console.log(`horizon: ${baked} worlds baked, ${mb.toFixed(1)} MB in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    break;
  }

  case 'clouds': {
    // <out-dir>: measure every converted world's own cloud sheets and write what they say about
    // its sky into <pack>/clouds.json -- how much of the sky each row covers and how dark that
    // cover is, both of which are in the client's art and neither of which is anywhere as a number.
    // It reads converted packs and no archive, so it takes no <swg-dir>.
    if (!pos[1]) usage();
    const { bakeClouds } = await import('./clouds.mjs');
    const packs = GAME_PLANETS.filter((p) => existsSync(join(pos[1], p, 'sky.json')));
    if (!packs.length) {
      console.log(`no converted world under ${pos[1]} has a sky yet; run snapshot and sky first`);
      break;
    }
    const out = bakeClouds(pos[1], packs, (line) => console.log(line));
    console.log(`clouds: ${out.done.length} worlds measured${out.skipped.length ? `, ${out.skipped.length} with no sky` : ''}`);
    // And the two noise volumes the march reads. Nothing in them comes out of the archives -- they
    // are generic cloud noise, the same on every world, and the client drew its sky as flat sheets
    // and had none -- so the pack says `invented` on the made-up system's own precedent.
    // `--no-noise` is a bare flag (`flags`): `options` holds only a `--key=value`, so read there alone it was never true
    // and every run built the volumes again (the seventh wave found it running the pictures' numbers alone).
    if (!flags.has('--no-noise') && !options['no-noise']) {
      const { billowRange, buildBase, buildDetail, coverCurve, CLOUD_NOISE } = await import('./cloudnoise.mjs');
      const rule = await import('../../src/core/fx/cloudMath.ts');
      const dir = join(pos[1], 'clouds');
      mkdirSync(dir, { recursive: true });
      const say = (what) => (n, of) => {
        if (n === of || n % 32 === 0) process.stdout.write(`\rclouds: ${what} ${n}/${of}   `);
      };
      const t0 = Date.now();
      const base = buildBase(CLOUD_NOISE.baseSize, CLOUD_NOISE, say('base volume'));
      const detail = buildDetail(CLOUD_NOISE.detailSize, CLOUD_NOISE, say('detail volume'));
      process.stdout.write('\r');
      writeFileSync(join(dir, 'noise_base.rgba'), base);
      writeFileSync(join(dir, 'noise_detail.rgba'), detail);
      // The calibration, measured off the volumes just written: coverage is a share of sky, and
      // what a share of sky costs in threshold is three things at once that none of them is
      // arithmetic. `coverCurve` says why it is marched rather than reasoned about.
      const billow = billowRange(base, CLOUD_NOISE.baseSize);
      process.stdout.write('clouds: measuring what each threshold really covers   ');
      const cover = coverCurve(base, detail, CLOUD_NOISE.baseSize, CLOUD_NOISE.detailSize, rule.CLOUD_MARCH, rule);
      process.stdout.write('\r');
      writeFileSync(
        join(dir, 'manifest.json'),
        JSON.stringify({ format: 2, source: 'invented', base: { size: CLOUD_NOISE.baseSize, channels: 4, file: 'noise_base.rgba' }, detail: { size: CLOUD_NOISE.detailSize, channels: 4, file: 'noise_detail.rgba' }, billow, cover, frequencies: { base: CLOUD_NOISE.baseFrequencies, detail: CLOUD_NOISE.detailFrequencies } }, null, 1),
      );
      const reach = cover.filter((c) => c.sky > 0);
      console.log(`clouds: noise volumes written (${(base.length / 1048576).toFixed(1)} MB + ${(detail.length / 1024).toFixed(0)} KB) in ${((Date.now() - t0) / 1000).toFixed(0)}s; the billow lies between ${billow.lo} and ${billow.hi}, and a cut of ${reach.length ? reach[0].cut : '-'} to ${reach.length ? reach[reach.length - 1].cut : '-'} covers ${reach.length ? `${Math.round(reach[0].sky * 100)}% down to ${Math.round(reach[reach.length - 1].sky * 100)}%` : 'nothing'} of the sky`);
    }
    break;
  }
  case 'music': {
    // <swg-dir> <out-dir> [--no-samples]: the music players make, and nothing else.
    //
    // There is no world music in this game and there is not meant to be: the owner's decision is
    // that the only music is diegetic, so the background score in `music/` is left where it is and
    // this reads `player_music/`, which the game wrote as **one track per instrument per song** --
    // exactly what a band layering up sounds like. `tools/swg/music.mjs` says what the names mean
    // and what the one thing not in the archives is.
    if (!pos[2]) usage();
    const M = await import('./music.mjs');
    const vfs = mount(pos[1]);
    const out = join(pos[2], 'music');
    const samples = [...vfs.list()].filter((n) => n.startsWith('player_music/sample/'));
    const { songs, odd } = M.readSongs(samples);
    const counts = M.musicCounts(songs);
    mkdirSync(out, { recursive: true });
    // Every instrument the weapons pack carries, and which stem each plays. Which instruments exist
    // is read from that pack, so this never has a second opinion about it; which stem each one plays
    // is read from the game's own performance table, which states it outright on twenty rows apiece.
    let instruments = { placed: [], unplaced: [] };
    const byName = M.readStems(vfs);
    console.log(`music: the performance table names ${byName.size} instruments and which part each plays`);
    const weaponsFile = join(pos[2], 'weapons', 'manifest.json');
    if (existsSync(weaponsFile)) {
      try {
        const w = JSON.parse(readFileSync(weaponsFile, 'utf8'));
        instruments = M.instrumentStems(
          (w.weapons ?? []).filter((e) => e.class === 'instrument').map((e) => e.id),
          byName,
        );
      } catch {
        /* an unreadable weapons pack leaves the instruments unplaced, which the line below says */
      }
    }
    // The samples themselves, copied as they are, as the sound bank copies its own.
    let copied = 0;
    let missing = 0;
    if (!flags.has('--no-samples')) {
      mkdirSync(join(out, 'samples'), { recursive: true });
      for (const s of songs) {
        for (const stem of Object.values(s.stems)) {
          for (const file of [stem.intro, stem.main, stem.outro, ...stem.flourishes]) {
            if (!file) continue;
            const to = join(out, 'samples', basename(file));
            if (existsSync(to)) continue;
            if (!vfs.has(file)) {
              missing++;
              continue;
            }
            writeFileSync(to, vfs.read(file));
            copied++;
          }
        }
      }
    }
    const strip = (f) => (f ? `samples/${basename(f)}` : null);
    writeFileSync(
      join(out, 'music.json'),
      JSON.stringify(
        {
          version: MUSIC_PACK_VERSION,
          source: { note: "the game's own player_music stems; there is no world music in this pack and none is wanted" },
          counts,
          stems: M.STEMS,
          stemNames: M.STEM_NAMES,
          // A stem an instrument plays, and where the table says otherwise for a particular song
          // (the xantha takes the mandoviol's part for the first ten), the songs that differ.
          instruments: Object.fromEntries(instruments.placed.map((i) => [i.id, i.songs ? { stem: i.stem, songs: i.songs } : i.stem])),
          songs: songs.map((s) => ({
            song: s.song,
            stems: Object.fromEntries(Object.entries(s.stems).map(([k, v]) => [k, { intro: strip(v.intro), main: strip(v.main), outro: strip(v.outro), flourishes: v.flourishes.map(strip) }])),
          })),
        },
        null,
        1,
      ),
    );
    console.log(`music: ${counts.songs} songs over ${counts.stems} instrument tracks, ${counts.parts} parts, ${counts.full} of them with every track`);
    console.log(`  ${instruments.placed.length} instruments play a track, ${instruments.unplaced.length} are not placed${instruments.unplaced.length ? `: ${instruments.unplaced.join(', ')}` : ''}`);
    if (!existsSync(weaponsFile)) console.log('  the weapons pack is not converted, so no instrument is placed: run `weapons` first');
    if (copied || missing) console.log(`  ${copied} samples copied${missing ? `, ${missing} the archives do not hold` : ''}`);
    if (odd.length) console.log(`  ${odd.length} samples under player_music this does not read, e.g. ${odd.slice(0, 3).map((o) => basename(o)).join(', ')}`);
    break;
  }

  case 'travel': {
    // <swg-dir> <out-dir> [--core3=<dir>]: where the travel terminals, the ticket collectors and the
    // shuttles really stood, written into each converted world's own pack as `travel.json`, with the
    // two models that draw them converted into that world's own folder.
    //
    // None of the three is in a world snapshot -- Corellia's places 413 terminals and not one
    // travel terminal, because travel was the server's -- so this reads the `childObjects` each
    // starport and shuttleport building carries in the emulator's scripts, out of the Core3
    // reference kept in the checkout (`core3ref.mjs`; --core3=<dir> reads a folder instead), and
    // joins them to where this game's own packs place those buildings. It must run after the worlds.
    // `tools/swg/travel.mjs` says what the surprises in the numbers are. What it writes goes into the
    // converted packs, which never reach the repository.
    //
    // It takes a <swg-dir> now and did not before: the terminal and the shuttle are ordinary static
    // appearances the archives hold, and no world snapshot places either of them, so the only way to
    // draw the thing the player presses is to convert it here beside the rows that say where it
    // stands. The collector needs nothing: it is a droid the mobiles pack already carries.
    if (!pos[2]) usage();
    const c3 = core3SourceFor(options);
    if (!c3 || c3.missing) {
      console.log(`travel: ${c3 ? c3.missing : '--core3=none: no emulator data, so no terminals, collectors or shuttles'}`);
      break;
    }
    const T = await import('./travel.mjs');
    const { parseClientDataSounds } = await import('./soundsources.mjs');
    const vfs = mount(pos[1]);
    const out = pos[2];
    const byTemplate = c3.readTravelBuildings();
    // And the two starports Core3 stands nothing at, Kachirho's and Mensix's, from SOE's own starports table through the
    // NGE ways (the owner's ruling of 2026-10-31): a building the emulator carries children for keeps its own.
    const ngePorts = await ngePortChildren(T);
    for (const [t, kids] of ngePorts) if (!byTemplate.has(t)) byTemplate.set(t, kids);
    const ngeLeftOut = NGE_WORD?.value === 'none';
    console.log(`travel: ${byTemplate.size / 2} building templates carry travel children${ngePorts.size ? ` (${ngePorts.size / 2} of them from SOE's starports table)` : ''}`);
    let worlds = 0;
    let things = 0;
    let drawn = 0;
    // The shuttles' rigs, converted once for every world into <out>/travel/ the first time a world's
    // rows need one (travel.mjs says what a rig is). A rig that will not convert leaves its rows with
    // none, and the game draws those as it always did.
    const rigs = {};
    const rigFor = (id) => {
      if (id in rigs) return rigs[id];
      rigs[id] = null;
      try {
        rigs[id] = convertTravelRig(vfs, out, id, T, parseClientDataSounds);
        const r = rigs[id];
        console.log(`  the ${id}: ${r.parts.length} piece${r.parts.length === 1 ? '' : 's'} on ${new Set(r.parts.map((p) => p.joint)).size} joint${r.parts.length === 1 ? '' : 's'}, ${Object.entries(r.moods).map(([m, c]) => `${m || 'one branch'} landing in ${r.seconds[c.land]} s and lifting off in ${r.seconds[c.lift]} s`).join('; ')}`);
        // What it sounds and shows as it comes and goes, and whatever of its own marks was left out.
        const effects = Object.values(r.events).reduce((n, e) => n + (e.particles?.length ?? 0), 0);
        console.log(`    ${Object.keys(r.events).length} events (${Object.keys(r.events).join(', ') || 'none'}), ${effects} particle effect${effects === 1 ? '' : 's'}, ${Object.values(r.marks).reduce((n, m) => n + m.length, 0)} marks over ${Object.keys(r.marks).length} clips${r.ambient ? `, idling on ${r.ambient}` : ''}`);
        for (const n of r.fxNotes) console.log(`    ${n}`);
        delete r.fxNotes;
      } catch (err) {
        console.warn(`  the ${id} would not convert, so it is drawn as it was: ${err.message}`);
      }
      return rigs[id];
    };
    for (const dir of readdirSync(out, { withFileTypes: true })) {
      if (!dir.isDirectory()) continue;
      const layoutFile = join(out, dir.name, 'layout.json');
      if (!existsSync(layoutFile)) continue;
      let layout;
      try {
        layout = JSON.parse(readFileSync(layoutFile, 'utf8'));
      } catch {
        continue;
      }
      const manifestPath = join(out, dir.name, 'manifest.json');
      const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { planet: layout.planet ?? dir.name, categories: {} };
      manifest.categories ??= {};
      manifest.categories.layout ??= [];
      // A child the starports table stands in a named room takes that room's index from the building's own cells here.
      const { childCellsFor } = await import('./ngeways.mjs');
      const kids = childCellsFor(byTemplate, (template) => {
        const o = (layout.objects ?? []).find((x) => !x.contained && x.template === template);
        if (!o) return null;
        return manifest.categories.layout.find((d) => d.id === o.model)?.cells ?? [];
      });
      if (kids.lost) console.log(`  ${dir.name}: ${kids.lost} children of SOE's starports table name a room this world's building has not got, left out`);
      const rows = T.placeChildren(layout.objects ?? [], kids.byTemplate);
      const counts = T.travelCounts(rows);
      // Whatever this world's rows really name, converted into its own pack and merged into its
      // `layout` category, which is the one the streamer reads a model out of. A world that already
      // has the model (one of them places a travel terminal of its own) keeps the entry it has.
      // A model this command wrote under a file from before the current material format (or with no file
      // to say) was converted then too, so it is converted again rather than kept because it is there; and one
      // written from another late world than this mount's the same (`keptStale`, finalnames.mjs).
      // Only its own (the snapshot's entries carry a `source`, these an `appearance`): a world's own
      // terminal is the snapshot's to redo. `travelModelsToConvert` in travel.mjs is the rule, node-tested.
      const oldTravel = recordAt(join(out, dir.name, 'travel.json'));
      const plan = T.travelModelsToConvert(manifest.categories.layout, new Set(rows.map((r) => r.model)), keptStale(oldTravel, vfs, 'travel'));
      manifest.categories.layout = plan.layout;
      for (const [id, appearance] of plan.convert) {
        if (!vfs.has(appearance)) {
          console.warn(`  ${dir.name}: ${id} has no appearance in the archives`);
          continue;
        }
        try {
          const conv = convertOne(vfs, appearance, join(out, dir.name, `${id}.glb`));
          const b = conv.mesh.bounds ?? { min: [0, 0, 0], max: [0, 0, 0] };
          const bounds = conv.flipX ? { min: [-b.max[0], b.min[1], b.min[2]], max: [-b.min[0], b.max[1], b.max[2]] } : b;
          manifest.categories.layout.push({ id, file: `${id}.glb`, bounds, triangles: conv.tris, textured: conv.textured, shaders: conv.shaders.length, appearance });
          drawn++;
        } catch (err) {
          console.warn(`  ${dir.name}: ${id} would not convert: ${err.message}`);
        }
      }
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
      // Each shuttle names the rig it lands with and the branch of that rig's clips it plays, and the
      // file carries the rigs its rows name, with paths from the root of the packs.
      const used = {};
      let turned = 0;
      for (const r of rows) {
        // Our correction to a shuttle's turn, set on the row rather than added to the children the
        // row came from: the live read and the reference share those lists differently, and an
        // addition would land twice on one of them (travel.mjs, `correctShuttleTurn`).
        const was = r.yaw;
        T.correctShuttleTurn(r);
        if (r.yaw !== was) turned++;
        const rig = T.rigOfRow(r);
        const def = rig ? rigFor(rig) : null;
        if (!def) continue;
        const mood = T.moodOfRow(r, rig);
        r.rig = rig;
        r.mood = def.moods[mood] ? mood : Object.keys(def.moods)[0];
        used[rig] = def;
      }
      writeFileSync(
        join(out, dir.name, 'travel.json'),
        // `materialFormat`: the terminals and the shuttles' pieces are models converted here, unstamped before 6.
        // `nge: 'none'`: the starports SOE's own table stands on Kashyyyk and Mustafar left out by choice (`--nge=none`), so
        // `status` does not ask for them again (`ngePortsUnstood`), as it does not ask `spawns` for the people.
        // `stateObjects`: written from a layout with SOE's earlier objects and the holidays in it (stateObjects.mjs), which
        // `status` asks of every world that has them.
        JSON.stringify(withLate({ version: TRAVEL_PACK_VERSION, materialFormat: MATERIAL_FORMAT, planet: layout.planet ?? dir.name, source: { core3: true, note: "the children of each starport and shuttleport building, joined to where this world's own snapshot places them" }, ...(hasStateObjects(layout) ? { stateObjects: STATE_OBJECTS_VERSION } : {}), ...(ngeLeftOut ? { nge: 'none' } : {}), counts, rigs: used, rows }, vfs, 'travel'), null, 1),
      );
      worlds++;
      things += rows.length;
      // A world with no starport at all is written too, with no rows in it: without the file there
      // is no way to tell "this world has none" from "this command has never been run", and status
      // would ask for it again for ever on an install where it has.
      if (rows.length) console.log(`  ${dir.name}: ${counts.terminals} terminals, ${counts.collectors} collectors, ${counts.shuttles} shuttles over ${counts.buildings} kinds of building${turned ? `, ${turned} shuttle${turned === 1 ? '' : 's'} turned by our own correction` : ''}`);
    }
    console.log(`travel: ${things} things over ${worlds} worlds, ${drawn} models converted`);
    console.log('  the ticket collector is the mobiles pack\'s own droid and needs no conversion here');
    break;
  }

  case 'props': {
    // <swg-dir> <out-dir> [--limit=N] [--no-icons] [--skeletal-pose=bind|idle]: every prop and every piece of furniture in
    // the game as one pack, so a player can put any of it down anywhere. A skeletal appearance stands still at its own
    // idle's first frame, or with --skeletal-pose=bind at its bind pose; a run that names no pose keeps the pack's last.
    //
    // The worlds' packs already carry whatever their own snapshots place; this is the catalogue,
    // keyed on what a thing is rather than on where one happens to stand. `tools/swg/props.mjs` says
    // what counts as a prop and why it is a pattern rather than a list.
    //
    // It is written **once per appearance**: 8,967 templates resolve to 3,002 models, because every
    // colour of a chair and every world's copy of a crate is one model, and converting a model per
    // template would be three times the disk for nothing.
    if (!pos[2]) usage();
    const P = await import('./props.mjs');
    const vfs = mount(pos[1]);
    const outDir = join(pos[2], 'props');
    mkdirSync(outDir, { recursive: true });
    const icons = !flags.has('--no-icons');
    wantThumbs = icons;
    if (icons) mkdirSync(join(outDir, 'icons'), { recursive: true });
    const { galleryTemplates } = await import('./gallery.mjs');
    const itemCaches = newItemCaches();
    const models = new Map();
    const cache = new Map();
    let converted = 0;
    // The skeletal props' cost, said at the end: how many stood at their idle's first frame and how many at the bind
    // pose, and the bytes and seconds they took. `--skeletal-pose=bind` stands every one at its bind pose (how a skeletal
    // prop stands is the owner's to judge; the default takes its own idle where its table has one). The choice is written
    // into the manifest (`skeletalPose`) and a run that names none keeps the one the pack was last converted at, as a
    // `--no-dye` is kept, so a run `status` asks for another reason never stands them back at their idle;
    // `--skeletal-pose=idle` puts each one's own idle back.
    const skeletal = { idle: 0, bind: 0, bytes: 0, ms: 0 };
    let poseKept = null;
    if (options['skeletal-pose'] === undefined && existsSync(join(outDir, 'manifest.json'))) {
      try {
        poseKept = JSON.parse(readFileSync(join(outDir, 'manifest.json'), 'utf8')).skeletalPose ?? null;
      } catch {
        poseKept = null; // a manifest cut short keeps nothing
      }
    }
    const skeletalPose = (options['skeletal-pose'] ?? poseKept) === 'bind' ? 'bind' : 'idle';
    // A model's id is its source's family, a skeleton's with `_still` after it: a family drops the extension, so a
    // skeletal `at_st.sat` and a static `at_st.apt` were one model, and the Hoth AT-ST display (a `.apt`) wore the
    // walker stood still. Should a clash be left even so (a static family that itself ends `_still`, or one appearance
    // stood both at its own size and at a size of ours), the later takes a number.
    const kindOfId = new Map();
    const modelIdOf = (source, skinned, size) => {
      const kind = skinned ? 'still' : (size ?? 0);
      const base = skinned ? `${familyOf(source)}_still` : familyOf(source);
      let id = base;
      for (let n = 2; kindOfId.has(id) && kindOfId.get(id) !== kind; n++) id = `${base}_${n}`;
      kindOfId.set(id, kind);
      return id;
    };
    // Three-quarters and a little from above, which is how a chair, a crate or a table reads: the weapon view is
    // side-on and would draw a cabinet as a rectangle. Mirrored as its model is.
    const PROP_ICON = { view: 'wear', yawDeg: 32, pitchDeg: 22 };
    const iconOf = (id, groups, textures, flipX) => {
      if (!icons) return null;
      try {
        const pic = renderThumbnail(iconMeshes(groups, textures), { ...PROP_ICON, flipX });
        if (!pic) return null;
        writeFileSync(join(outDir, 'icons', `${id}.png`), encodePng(pic.width, pic.height, pic.rgba));
        return `icons/${id}.png`;
      } catch {
        return null; // a prop with no picture is still a prop
      }
    };
    /**
     * One model of the pack, once per source: a mesh or composite appearance as it always was, or a skeletal one
     * (`skinned`) stood still by `convertSat`'s `bake` -- at the first frame of its own table's idle where it has one,
     * at its bind pose otherwise, set down on its lowest point -- and written with no skin, so the streamer stands,
     * casts and culls it as it does every other prop and nothing compiles for it in play. `size` is a row of ours' own
     * (a ship's model, brought to the size of a table and painted as the ships command paints the ship); `paint` paints one
     * at its own size the same way (a hangar's ship: no other template wears its model).
     */
    const modelOf = (source, skinned, size, paint = !!size) => {
      const id = modelIdOf(source, skinned, size);
      if (!models.has(id)) {
        try {
          if (skinned) {
            const t0 = Date.now();
            const file = join(outDir, `${id}.glb`);
            const info = convertSat(vfs, source, file, { animations: skeletalPose === 'bind' ? false : '=idle', maxAnimations: 1, bake: skeletalPose === 'bind' ? 'bind' : true });
            const tris = info.meshes.reduce((a, m) => a + m.triangles, 0);
            const groups = info.baked.meshes.flatMap((m) => m.groups);
            const icon = tris ? iconOf(id, groups, info.baked.textures, true) : null;
            skeletal[info.baked.pose]++;
            skeletal.bytes += statSync(file).size;
            skeletal.ms += Date.now() - t0;
            // `lift`: the metres it was raised to stand on its lowest point, which a piece of a building's interior layout
            // file stood at the client's own place takes back off (`interiors`), since the client drew it where its file put it.
            models.set(id, { id, file: `${id}.glb`, bounds: info.bounds ?? { min: [0, 0, 0], max: [0, 0, 0] }, triangles: tris, icon, appearance: source, skeletal: info.baked.pose, lift: info.baked.lift, ...(tris ? {} : { failed: 'no triangles' }) });
          } else {
            const conv = convertOne(vfs, source, join(outDir, `${id}.glb`), { ...(size ? { size } : {}), ...(paint ? { paint: true } : {}) });
            const b = conv.mesh.bounds ?? { min: [0, 0, 0], max: [0, 0, 0] };
            const bounds = conv.flipX ? { min: [-b.max[0], b.min[1], b.min[2]], max: [-b.min[0], b.max[1], b.max[2]] } : b;
            const icon = icons && conv.tris ? iconOf(id, conv.mesh.groups, conv.textures, conv.flipX) : null;
            // The effects a composite appearance lists beside its mesh (a `.cmp` PART naming a `.prt`: a
            // candle's flame, some lamps). That route is small -- 85 prop templates over 44 appearances,
            // and not one brazier. The fire, spray and glow nearly everything else carries hangs from the
            // template's client data instead and is written per template by the `objeffects` pass
            // (`clientfx.mjs`); the streamer places both.
            const effects = attachedEffects(vfs, conv.effects, outDir, '../props/');
            models.set(id, { id, file: `${id}.glb`, bounds, triangles: conv.tris, icon, appearance: source, ...(effects.length ? { effects } : {}), ...(conv.tris ? {} : { failed: 'no triangles' }) });
          }
          converted++;
          if (converted % 250 === 0) console.log(`  ${converted} models so far`);
        } catch (err) {
          models.set(id, { id, failed: err.message });
        }
      }
      const def = models.get(id);
      if (!def || def.failed) return { skip: def?.failed ?? 'failed' };
      return { model: id, file: def.file, bounds: def.bounds, icon: def.icon ?? null };
    };
    /** What an appearance (a template's, or a row of ours) stands as: its one mesh, its composite, or its skeleton. */
    const fromResolved = (r, size, paint) => {
      if (r.skip) return { skip: r.skip };
      if (r.particle) return { skip: 'particle effect' };
      if (r.skeletal) return modelOf(r.skeletal, true);
      const single = r.parts.length === 1 && !r.parts[0].transform && !r.effects?.length && !r.parts[0].hardpoints?.length;
      return modelOf(single ? r.parts[0].mesh : r.appearance, false, size, paint);
    };
    // A template's own appearance, or the right one of the few whose templates name another thing's (`PROP_LOOKS`).
    const convert = (template) => {
      const right = P.PROP_LOOKS[template]?.appearance;
      return fromResolved(right && vfs.has(right) ? resolveAppearanceToMesh(vfs, right) : resolveTemplateMesh(vfs, template, cache), undefined, P.isHangarShip(template) || undefined);
    };
    const templates = [...galleryTemplates(vfs, 'object/tangible/'), ...galleryTemplates(vfs, 'object/static/'), ...galleryTemplates(vfs, 'object/installation/')];
    console.log(`props: ${templates.length} templates under the three roots`);
    const appearanceCache = new Map();
    const appearanceOf = (template) => {
      try {
        return resolveTemplateString(vfs, template, ['appearanceFilename'], appearanceCache);
      } catch {
        return null;
      }
    };
    const limit = options.limit ? Number(options.limit) : Infinity;
    const { props, skipped } = P.buildProps(templates, { convert, describe: (template, id) => describeItem(vfs, template, id, itemCaches), appearanceOf }, { log: console.log, limit });
    // The props of ours (oursEntries.mjs): appearance files no template names, each stood as a template's prop is and
    // marked ours, in a group of their own. One whose appearance this mount has not got is left out and counted.
    const ours = oursTable();
    const oursBuilt = P.buildOursProps(oursRows(ours, 'props'), { convert: (row) => fromResolved(resolveAppearanceToMesh(vfs, row.appearance), row.size), has: (p) => vfs.has(p) });
    props.push(...oursBuilt.props);
    skipped.push(...oursBuilt.skipped);
    // The things the client's interior layout files stand that the three roots leave out (a building folder's statics, a
    // worn piece on display, a crafting component on a shelf: `ilf.mjs`), each stood as a template's prop is and marked
    // `interior`, so a building's furniture is the props pack's wherever its world's own pack does not carry the model.
    const whole = !Number.isFinite(limit);
    const interiorBuilt = whole ? P.buildInteriorProps(ilfTemplatesOf(vfs), { convert, describe: (template, id) => describeItem(vfs, template, id, itemCaches), appearanceOf }) : { props: [], skipped: [], worn: 0 };
    props.push(...interiorBuilt.props);
    skipped.push(...interiorBuilt.skipped);
    const manifest = withLate({ version: P.PROPS_PACK_VERSION, materialFormat: MATERIAL_FORMAT, surfaceFormat: SURFACE_FORMAT, skeletalFormat: P.PROPS_SKELETAL_FORMAT, looksFormat: P.PROPS_LOOKS_FORMAT, skeletalPose, ...(whole ? { ours: oursStamp(ours, 'props', oursBuilt.props.length, oursBuilt.missing) ?? undefined, interiorFormat: P.PROPS_INTERIOR_FORMAT } : {}), props, models: [...models.values()].filter((m) => !m.failed), skipped }, vfs, 'props');
    writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 1));
    const c = P.propCounts(manifest);
    console.log(`-> ${outDir}: ${c.props} props in ${c.models} models over ${c.groups} groups; ${c.named} named, ${c.iconed} with a picture, ${skipped.length} left out`);
    console.log(`   skeletal props: ${skeletal.idle + skeletal.bind} models stood still (${skeletal.idle} at their idle's first frame, ${skeletal.bind} at the bind pose), ${(skeletal.bytes / 1e6).toFixed(1)} MB in ${(skeletal.ms / 1000).toFixed(1)} s; ${c.skeletal} props wear them${poseKept === 'bind' ? '; every one at its bind pose, kept from the last run (--skeletal-pose=idle puts each one\'s own idle back)' : ''}`);
    console.log(`   ${oursLine(ours, oursBuilt.props.length, oursBuilt.missing, [[oursBuilt.skipped.length, 'would not convert']])}`);
    if (whole) console.log(`   interiors: ${interiorBuilt.props.length} things the client's interior layout files stand that the roots leave out (${interiorBuilt.worn} worn pieces on display, stood still at their bind pose)${interiorBuilt.skipped.length ? `, ${interiorBuilt.skipped.length} left out (${[...new Set(interiorBuilt.skipped.map((s) => String(s.why).replace(/:.*$/, '')))].join('; ')})` : ''}`);
    break;
  }

  case 'fittings': {
    // <swg-dir> <out-dir> [--core3=<dir>]: every static prop the server stood that no world snapshot
    // carries, written into each converted world's own pack as `fittings.json` with every model they
    // need converted beside them.
    //
    // Two sources, both the emulator's scripts, read out of the Core3 reference kept in the checkout
    // (`core3ref.mjs`; --core3=<dir> reads a folder instead). A **building template's `childObjects`** are
    // what stands wherever that kind of building stands: the elevator panel beside a lift's doorway,
    // the bank terminal outside a bank, the cloning and insurance terminals, the sign over a
    // cantina's door. It reads the same blocks the `travel` command does and keeps everything travel
    // does not, so the two can never stand two things in one place. A **screenplay's
    // `spawnSceneObject`** is one object at one place on one world: the campsites, the crafting
    // stations, the dungeon props, the tiki torches, the powered-down droids. `snapshot --core3`
    // could already take the outdoor half of those and drops every one in a cell; this takes both,
    // and takes them without reconverting a world.
    //
    // `tools/swg/fittings.mjs` says what was measured. It must run after the worlds. What it writes
    // goes into the converted packs, which never reach the repository.
    if (!pos[2]) usage();
    const c3 = core3SourceFor(options);
    if (!c3 || c3.missing) {
      console.log(`fittings: ${c3 ? c3.missing : '--core3=none: no emulator data, so no fittings'}`);
      break;
    }
    const F = await import('./fittings.mjs');
    const T = await import('./travel.mjs');
    const vfs = mount(pos[1]);
    const out = pos[2];
    const byTemplate = c3.readFittingBuildings();
    // Which model draws each kind of fitting is worked out once for the whole run, because a
    // template's appearance is the same on every world and resolving it is an archive read apiece.
    // Both sources go through the same resolution, so a thing the screenplays and a building both
    // place (an elevator panel is each on different worlds) is one model and one conversion.
    const templates = new Set();
    for (const kids of byTemplate.values()) for (const k of kids) templates.add(k.template);
    for (const planet of GAME_PLANETS) for (const p of c3.readServerProps(planet)) templates.add(p.template);
    // The third: the corvette's own fittings, which stand in every copy of the ship in the instances zone
    // (`instances.mjs`): its lift terminals, keypads, escape pod consoles, computers and crates.
    const corvette = c3.readCorvette();
    for (const s of corvette.statics ?? []) templates.add(s.template);
    // The fourth: the old tutorial's things (terminals, a drum, debris), in its hall's rooms by name (`tutorial.mjs`).
    const tutorial = c3.readTutorial();
    for (const o of tutorial.objects ?? []) templates.add(o.template);
    // And where each cloning facility stands the dead up (its tubes, Core3's `spawningPoints`), kept per world for the
    // facilities that world places.
    const cloningPoints = c3.readCloningPoints();
    const TU = await import('./tutorial.mjs');
    const I = await import('./instances.mjs');
    const paramCache = new Map();
    const { models, missing } = F.fittingModels(templates, (shared) => (vfs.has(shared) ? resolveTemplateString(vfs, shared, ['appearanceFilename'], paramCache) : null));
    for (const kids of byTemplate.values()) for (const k of kids) k.model = models.get(k.template)?.id ?? null;
    console.log(`fittings: ${byTemplate.size / 2} building templates carry them, ${models.size} of ${templates.size} kinds have a model the archives hold`);
    if (missing.length) console.log(`  no model for ${missing.length}: ${missing.slice(0, 6).join(', ')}`);
    let worlds = 0;
    let things = 0;
    let drawn = 0;
    let lost = 0;
    for (const dir of readdirSync(out, { withFileTypes: true })) {
      if (!dir.isDirectory()) continue;
      const layoutFile = join(out, dir.name, 'layout.json');
      if (!existsSync(layoutFile)) continue;
      let layout;
      try {
        layout = JSON.parse(readFileSync(layoutFile, 'utf8'));
      } catch {
        continue;
      }
      const all = T.placeChildren(layout.objects ?? [], byTemplate);
      // The second source: the emulator's own screenplays. These are one object at one place rather
      // than a template's children, so they are joined to this world by name and, where they stand
      // in a room, through the client's own cell object id.
      const planet = layout.planet ?? dir.name;
      const props = c3.readServerProps(planet);
      if (props.length) {
        const cells = cellIndexById(vfs, planet, layout);
        for (const p of props) {
          const model = models.get(p.template)?.id ?? null;
          if (!model) {
            if (!missing.includes(p.template)) missing.push(p.template);
            lost++;
            continue;
          }
          if (!p.cellId) {
            all.push({ template: p.template, model, building: `server:${planet}`, at: null, cell: 0, x: p.x, y: p.y, z: p.z, yaw: p.yaw, bx: p.x, by: p.y, bz: p.z, byaw: 0 });
            continue;
          }
          const c = cells.get(p.cellId);
          // A cell the client's own snapshot does not have is a building the server put up itself:
          // there is nothing here to hang it on, so it is counted rather than placed wrongly.
          if (!c) {
            lost++;
            continue;
          }
          all.push({ template: p.template, model, building: c.building, at: null, cell: c.cellIndex, x: p.x, y: p.y, z: p.z, yaw: p.yaw, bx: c.bx, by: c.by, bz: c.bz, byaw: c.byaw, ...(c.state ? { state: c.state } : {}) });
        }
      }
      // The instances zone: the corvette's fittings in every copy of its faction's ship, through the
      // ship's own rooms by name. Read off the snapshot, which is where the sixteen copies of each are.
      if (planet === 'dungeon1' && vfs.has('snapshot/dungeon1.ws')) {
        const manifestFile = join(out, dir.name, 'manifest.json');
        const man = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : null;
        const modelId = (layout.objects ?? []).find((o) => I.corvetteFactionOf(o.template))?.model;
        const def = man?.categories?.layout?.find((d) => d.id === modelId);
        if (def) {
          const snap = parseSnapshot(parseIff(vfs.read('snapshot/dungeon1.ws')));
          const copies = I.copiesIn(flattenWithWorldTransforms(snap), snap.templates, (t) => !!I.corvetteFactionOf(t));
          const got = I.corvetteFittingRows(corvette, copies, I.cellIndexByName(def.cells), (t) => models.get(t)?.id ?? null);
          all.push(...got.rows);
          lost += got.lost;
          console.log(`  ${dir.name}: the corvette's ${corvette.statics?.length ?? 0} fittings over ${copies.length} copies come to ${got.rows.length}${got.lost ? `, ${got.lost} with no room or no model` : ''}`);
        }
      }
      // The old tutorial's things, in the rooms of the hall this game stands there (`TUTORIAL_HALL`), whose room numbers
      // are the gallery's model of it.
      if (planet === 'tutorial') {
        const galleryFile = join(out, 'gallery', 'manifest.json');
        const gallery = existsSync(galleryFile) ? JSON.parse(readFileSync(galleryFile, 'utf8')) : null;
        const hall = gallery ? Object.values(gallery.categories ?? {}).flat().find((d) => d?.id === TU.TUTORIAL_HALL.model) : null;
        if (hall?.cells) {
          const got = TU.tutorialFittingRows(tutorial, hall.cells, (t) => models.get(t)?.id ?? null);
          all.push(...got.rows);
          lost += got.lost;
          console.log(`  ${dir.name}: the old tutorial's ${tutorial.objects?.length ?? 0} things come to ${got.rows.length} in the hall's rooms${got.lost ? `, ${got.lost} with no room or no model` : ''}`);
        } else console.log(`  ${dir.name}: no gallery model of the hall (${TU.TUTORIAL_HALL.model}), so none of the old tutorial's things`);
      }
      // Each cloning facility this world places, with the tubes the emulator stood the dead up in: by the template the
      // layout writes, which is what the death card names a facility by.
      const cloning = {};
      for (const o of layout.objects ?? []) {
        if (o.contained || cloning[o.template]) continue;
        const points = cloningPoints.get(o.template);
        if (points) cloning[o.template] = points;
      }
      // A fitting this game cannot draw is left out of the pack rather than written as a place with
      // nothing in it: unlike a travel terminal, which is a thing you press whether or not it shows,
      // a fitting is only ever something to look at and walk into.
      const rows = all.filter((r) => r.model);
      lost += all.length - rows.length;
      const counts = F.fittingCounts(rows);
      const manifestPath = join(out, dir.name, 'manifest.json');
      const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { planet: layout.planet ?? dir.name, categories: {} };
      manifest.categories ??= {};
      manifest.categories.layout ??= [];
      const appearanceOfId = new Map([...models.values()].map((m) => [m.id, m.appearance]));
      // A model already in the layout is kept, unless it is one of ours (it carries an `appearance`; the snapshot's
      // carry a `source`) written under a record from an older material format or another late world (`keptStale`).
      const redo = keptStale(recordAt(join(out, dir.name, 'fittings.json')), vfs, 'fittings');
      for (const id of new Set(rows.map((r) => r.model))) {
        const at = manifest.categories.layout.findIndex((d) => d.id === id);
        if (at >= 0 && !(redo && manifest.categories.layout[at].appearance)) continue;
        if (at >= 0) manifest.categories.layout.splice(at, 1);
        const appearance = appearanceOfId.get(id);
        if (!appearance || !vfs.has(appearance)) {
          console.warn(`  ${dir.name}: ${id} has no appearance in the archives`);
          continue;
        }
        try {
          const conv = convertOne(vfs, appearance, join(out, dir.name, `${id}.glb`));
          const b = conv.mesh.bounds ?? { min: [0, 0, 0], max: [0, 0, 0] };
          const bounds = conv.flipX ? { min: [-b.max[0], b.min[1], b.min[2]], max: [-b.min[0], b.max[1], b.max[2]] } : b;
          manifest.categories.layout.push({ id, file: `${id}.glb`, bounds, triangles: conv.tris, textured: conv.textured, shaders: conv.shaders.length, appearance });
          drawn++;
        } catch (err) {
          console.warn(`  ${dir.name}: ${id} would not convert: ${err.message}`);
        }
      }
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
      writeFileSync(
        join(out, dir.name, 'fittings.json'),
        // `materialFormat` and `late`: the models it converts beside the rows stand for both, read back by `keptStale`.
        // `stateObjects`: joined with SOE's earlier objects and the holidays in the layout and the rooms (stateObjects.mjs).
        JSON.stringify(withLate({ version: FITTINGS_PACK_VERSION, materialFormat: MATERIAL_FORMAT, planet: layout.planet ?? dir.name, source: { core3: true, note: "the children of each building that travel has no use for, joined to where this world's own snapshot places them" }, ...(hasStateObjects(layout) ? { stateObjects: STATE_OBJECTS_VERSION } : {}), counts, rows, cloning }, vfs, 'fittings'), null, 1),
      );
      worlds++;
      things += rows.length;
      const tubes = Object.keys(cloning).length;
      if (tubes) console.log(`  ${dir.name}: ${tubes} kinds of cloning facility with the emulator's own tubes`);
      // Written even for a world whose buildings carry nothing, for the same reason travel's is:
      // without the file, "none here" and "never run" read the same and status asks for ever.
      if (rows.length) console.log(`  ${dir.name}: ${counts.things} fittings (${counts.indoors} in a room) of ${counts.models} kinds over ${counts.buildings} kinds of building`);
    }
    console.log(`fittings: ${things} things over ${worlds} worlds, ${drawn} models converted${lost ? `, ${lost} left out for having no model` : ''}`);
    break;
  }

  case 'objeffects': {
    // <swg-dir> <out-dir>: the effects every placed object's client data hangs on it -- a brazier's fire,
    // a fountain's spray, a tiki torch's flame, a streetlamp's glow, a harvester's blinking light -- as a
    // table per pack keyed by object template (`objeffects.json`), with each effect converted into that
    // pack's `particles/`. `tools/swg/clientfx.mjs` says where they live and what was measured.
    //
    // Keyed by template and not by model, because one model is shared by templates whose client data
    // differ: one streetlamp mesh wears a gold, a red, a blue and a green lamp. And a pass of its own
    // rather than part of `snapshot` and `props`, so adding them costs minutes instead of the hours a
    // reconversion of every world and every prop would: it writes the table and the particles and
    // touches no model. It reads every world's layout, fittings and travel rows and the props pack's
    // list, so it runs after all of them.
    if (!pos[2]) usage();
    const { clientEffectReader, OBJECT_EFFECTS_VERSION } = await import('./clientfx.mjs');
    const vfs = mount(pos[1]);
    const out = pos[2];
    const reader = clientEffectReader(vfs);
    const known = new Map();
    const effectsOf = (t) => {
      if (!known.has(t)) known.set(t, reader.effectsOf(t));
      return known.get(t);
    };
    const writeTable = (packDir, templates) => {
      const table = {};
      let effects = 0;
      for (const t of [...templates].sort()) {
        const fx = effectsOf(t);
        if (!fx.length) continue;
        // Pack-relative, as a world's own effects are: a pack standing behind another's is re-rooted
        // by the game when it is looked up (`LayoutStreamer`), so one table serves either way.
        const rows = attachedEffects(vfs, fx, packDir).map(({ cell, ...row }) => row);
        if (!rows.length) continue;
        table[t] = rows;
        effects += rows.length;
      }
      writeFileSync(join(packDir, 'objeffects.json'), JSON.stringify(withLate({ version: OBJECT_EFFECTS_VERSION, templates: table }, vfs, 'objeffects')));
      return { templates: Object.keys(table).length, effects };
    };
    const rowsOf = (file) => {
      try {
        const j = JSON.parse(readFileSync(file, 'utf8'));
        return j.rows ?? [];
      } catch {
        return [];
      }
    };
    let packs = 0;
    for (const dir of readdirSync(out, { withFileTypes: true })) {
      if (!dir.isDirectory()) continue;
      const packDir = join(out, dir.name);
      const layoutFile = join(packDir, 'layout.json');
      if (!existsSync(layoutFile)) continue;
      let layout;
      try {
        layout = JSON.parse(readFileSync(layoutFile, 'utf8'));
      } catch {
        continue;
      }
      const templates = new Set((layout.objects ?? []).map((o) => o.template).filter(Boolean));
      // What the fittings and travel stand on a world's buildings is placed in play from their own rows.
      for (const r of [...rowsOf(join(packDir, 'fittings.json')), ...rowsOf(join(packDir, 'travel.json'))]) if (r.template) templates.add(r.template);
      // And what its buildings' interior layout files stand (`interiors`): every piece's own template, a lamp's glow on a
      // table in a cantina as much as a brazier's fire in a street.
      for (const t of interiorTemplatesOf(packDir)) templates.add(t);
      const { templates: n, effects } = writeTable(packDir, templates);
      packs++;
      if (n) console.log(`  ${dir.name}: ${effects} effects on ${n} kinds of object`);
    }
    const propsManifest = join(out, 'props', 'manifest.json');
    if (existsSync(propsManifest)) {
      let props = null;
      try {
        props = JSON.parse(readFileSync(propsManifest, 'utf8'));
      } catch {
        props = null;
      }
      if (props) {
        const { templates: n, effects } = writeTable(join(out, 'props'), new Set((props.props ?? []).map((p) => p.template).filter(Boolean)));
        packs++;
        console.log(`  props: ${effects} effects on ${n} kinds of prop`);
      }
    }
    const c = reader.counts;
    console.log(`objeffects: ${packs} packs; of ${c.templates} templates read, ${c.withClientData} name client data that hangs something and ${c.withEffects} hang an effect (${c.effects} in all)${c.missingHardpoint ? `; ${c.missingHardpoint} left out for a hardpoint their appearance has not got` : ''}${c.skeletal ? `; ${c.skeletal} on skeletal things, not placed` : ''}`);
    for (const m of reader.missing.slice(0, 5)) console.log(`  no hardpoint: ${m}`);
    break;
  }

  case 'interiors': {
    // <swg-dir> <out-dir>: the furniture and dressing the client stood in its buildings' rooms by itself, out of its
    // interior layout files (`interiorlayout/*.ilf`, `tools/swg/ilf.mjs` says what each byte is and who stood them): for
    // every pack with a layout (every world, the gallery, the copies' world), the pieces each building's template's file
    // stands, keyed by that template, and which of the world's own buildings carry one, as `interiors.json` beside the
    // manifest. Every file the archives hold is read to the byte on every run and any that will not is listed.
    //
    // A pass of its own, as `objeffects` and `doors` are: it converts no model of a world (a piece is the pack's own model,
    // else the props catalogue's, which `props` converts for every template a file names), only the particle effects a file
    // stands (into the props folder, which every world reads as it reads a prop's effects). So it runs after the worlds,
    // the props, the gallery and the fittings (a piece standing where a fitting stands is left out as a double), and
    // `objeffects` and `sounds` read what it writes.
    if (!pos[2]) usage();
    const IL = await import('./ilf.mjs');
    const vfs = mount(pos[1]);
    const out = pos[2];
    const propsDir = join(out, 'props');
    const propsFile = join(propsDir, 'manifest.json');
    if (!existsSync(propsFile)) {
      console.log("interiors: the props pack is not converted, so no piece outside a world's own pack has a model: run `props` first");
      break;
    }
    let props;
    try {
      props = JSON.parse(readFileSync(propsFile, 'utf8'));
    } catch (err) {
      console.log(`interiors: the props manifest would not read (${err.message})`);
      break;
    }
    const propByTemplate = new Map((props.props ?? []).filter((p) => p.template).map((p) => [p.template, p]));
    const propModels = new Map((props.models ?? []).map((m) => [m.id, m]));
    // Every file the archives hold, read to the byte (`readIlf` is strict); one that does not is listed and never guessed at.
    const files = new Map();
    const refused = [];
    for (const f of vfs.list('interiorlayout/').filter((p) => p.toLowerCase().endsWith('.ilf'))) {
      try {
        files.set(f.toLowerCase(), IL.readIlf(vfs.read(f)).nodes);
      } catch (err) {
        refused.push(`${f}: ${err.message}`);
      }
    }
    const nodesRead = [...files.values()].reduce((a, l) => a + l.length, 0);
    console.log(`interiors: ${files.size} interior layout files read to the byte (${nodesRead} things)${refused.length ? `, ${refused.length} refused` : ''}`);
    for (const r of refused) console.log(`  refused: ${r}`);
    const paramCache = new Map();
    const meshCache = new Map();
    const fileOf = (template) => {
      let v = null;
      try {
        v = resolveTemplateString(vfs, template, ['interiorLayoutFileName', 'interiorLayoutFilename'], paramCache);
      } catch {
        v = null;
      }
      const p = IL.ilfPath(v);
      return p && /\.ilf$/.test(p) && files.has(p) ? p : null;
    };
    // What one template stands as, once for the run: a sound object (the sounds pass's), a particle effect (converted into
    // the props folder), or a model, with the ids a world pack and the props catalogue would know it by.
    const kindCache = new Map();
    const kindOf = (template) => {
      if (kindCache.has(template)) return kindCache.get(template);
      let k;
      if (/^object\/soundobject\//.test(template)) k = { kind: 'snd' };
      else if (/^object\/cell\//.test(template)) k = { skip: 'a cell container' };
      else {
        const r = resolveTemplateMesh(vfs, template, meshCache);
        if (r.skip) k = { skip: /template missing/.test(r.skip) ? 'its template is not in the archives' : /no appearanceFilename/.test(r.skip) ? 'its template names no appearance' : String(r.skip).replace(/ \(params: .*$/, '').slice(0, 80) };
        else if (r.particle) {
          const p = convertParticle(vfs, r.particle, propsDir);
          k = p.failed ? { skip: `its effect would not convert: ${p.failed}` } : { kind: 'fx', id: p.id, def: { id: p.id, file: p.file, bounds: p.bounds ?? { min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5] }, triangles: 0, particle: true } };
        } else if (r.skeletal) k = { kind: 'model', own: familyOf(r.skeletal) };
        else {
          const single = r.parts.length === 1 && !r.parts[0].transform && !r.effects?.length && !r.parts[0].hardpoints?.length;
          k = { kind: 'model', own: familyOf(single ? r.parts[0].mesh : r.appearance) };
        }
      }
      kindCache.set(template, k);
      return k;
    };
    const total = { packs: 0, buildings: 0, templates: 0, pieces: 0, stood: 0, twice: 0, own: 0, props: 0, fx: 0, snd: 0 };
    const leftOut = new Map();
    const leave = (why, n = 1) => leftOut.set(why, (leftOut.get(why) ?? 0) + n);
    // One template's file as a pack's table holds it: each piece its index in the file, its template, its model and where
    // that model is (`own` this pack's, `props` the props folder's, `snd` a sound object's: no model), its room's index in
    // the building `def`, and its place and turn in the building's frame. `defs` is this pack's; what the props folder
    // supplies goes into `usedDefs` for the pack's guest.
    // A skeletal model of the props pack (a helmet on its stand) is taken back off the lift it was set down by, so it stands
    // where the file put it, never on the floor under it (`interiorPieces`).
    const propOf = (template) => {
      const prop = propByTemplate.get(template);
      return (prop ? propModels.get(prop.model) : null) ?? null;
    };
    const piecesOf = (file, def, defs, usedDefs) => IL.interiorPieces(files.get(file) ?? [], def, defs, usedDefs, { kindOf, propOf, leave });
    for (const dir of readdirSync(out, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (!dir.isDirectory()) continue;
      const packDir = join(out, dir.name);
      const layoutFile = join(packDir, 'layout.json');
      const manifestFile = join(packDir, 'manifest.json');
      // The gallery: its table is every building it carries whose template names a file (`gallery.json`'s items), for the
      // world editor's rows standing one of them (`src/world/interiors.ts`), beside whatever its own layout stands.
      const galleryFile = join(packDir, 'gallery.json');
      const gallery = dir.name === 'gallery' && existsSync(galleryFile) && existsSync(manifestFile);
      if (!gallery && (!existsSync(layoutFile) || !existsSync(manifestFile))) continue;
      let layout;
      let manifest;
      try {
        layout = existsSync(layoutFile) ? JSON.parse(readFileSync(layoutFile, 'utf8')) : { planet: 'gallery', objects: [] };
        manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
      } catch {
        continue;
      }
      const defs = new Map();
      for (const list of Object.values(manifest.categories ?? {})) for (const d of list) if (d?.id && !defs.has(d.id)) defs.set(d.id, d);
      const templates = {};
      const usedDefs = new Map();
      let galleryKinds = 0;
      if (gallery) {
        let items = [];
        try {
          items = (JSON.parse(readFileSync(galleryFile, 'utf8')).sections ?? []).flatMap((s) => s.items ?? []);
        } catch {
          items = [];
        }
        for (const item of items) {
          if (!item?.template || !item.model || templates[item.template]) continue;
          const def = defs.get(item.model);
          if (!def?.cells?.length) continue;
          const file = fileOf(item.template);
          if (!file) continue;
          templates[item.template] = { file, model: item.model, pieces: piecesOf(file, def, defs, usedDefs) };
          galleryKinds++;
        }
      }
      const objects = layout.objects ?? [];
      const buildings = IL.layoutBuildings(objects, fileOf);
      const fittings = (() => {
        try {
          return JSON.parse(readFileSync(join(packDir, 'fittings.json'), 'utf8')).rows ?? [];
        } catch {
          return [];
        }
      })();
      const contained = new Map();
      for (const o of objects) if (o.contained && typeof o.in === 'number') (contained.get(o.in) ?? contained.set(o.in, []).get(o.in)).push(o);
      const counts = { buildings: 0, pieces: 0, stood: 0, twice: 0, own: 0, props: 0, fx: 0, snd: 0 };
      const rows = [];
      for (const b of buildings) {
        const o = objects[b.row];
        if (!templates[b.template]) templates[b.template] = { file: b.file, model: o.model, pieces: piecesOf(b.file, defs.get(o.model), defs, usedDefs) };
        const t = templates[b.template];
        // Never twice: a piece standing where the world's own data stands the same thing, in this building's frame. Where
        // that thing stands in one state only (SOE's earlier objects, Restuss), the piece stands in the other (`states`).
        const { row: written, twice, states } = IL.buildingRow(b, o, t, contained.get(b.row), fittings, layout.states);
        rows.push(written);
        counts.buildings++;
        counts.pieces += t.pieces.length;
        counts.twice += twice.size;
        counts.otherState = (counts.otherState ?? 0) + Object.keys(states).length;
        for (let k = 0; k < t.pieces.length; k++) {
          if (twice.has(k)) continue;
          const p = t.pieces[k];
          counts.stood++;
          if (p[3] === 'snd') counts.snd++;
          else if ((p[3] === 'own' ? defs.get(p[2]) : usedDefs.get(p[2]))?.particle) counts.fx++;
          else if (p[3] === 'own') counts.own++;
          else counts.props++;
        }
      }
      writeFileSync(
        join(packDir, 'interiors.json'),
        JSON.stringify(withLate({ version: IL.INTERIORS_PACK_VERSION, planet: layout.planet ?? dir.name, counts, templates, buildings: rows, defs: [...usedDefs.values()] }, vfs, 'interiors')),
      );
      total.packs++;
      total.buildings += counts.buildings;
      total.templates += Object.keys(templates).length;
      for (const k of ['pieces', 'stood', 'twice', 'own', 'props', 'fx', 'snd']) total[k] += counts[k];
      total.otherState = (total.otherState ?? 0) + (counts.otherState ?? 0);
      if (counts.buildings) console.log(`  ${dir.name}: ${counts.stood} things in ${counts.buildings} buildings (${Object.keys(templates).length} kinds): ${counts.own} of the pack's own models, ${counts.props} of the props', ${counts.fx} effects, ${counts.snd} sound objects; ${counts.twice} left out as standing twice${counts.otherState ? `, ${counts.otherState} standing only in the state where the world's own copy does not` : ''}`);
      if (gallery) console.log(`  gallery: ${galleryKinds} of its buildings carry their furniture for the world editor's rows (${Object.values(templates).reduce((a, t) => a + t.pieces.length, 0)} things in its table)`);
    }
    // The files no template names: the client reached them by no route the archives keep (the misc caches list every file
    // the client may load, but say nothing of a building), so they are left out and listed.
    const named = new Set();
    for (const t of vfs.list('object/').filter((f) => f.endsWith('.iff') && /\/shared_[^/]+$/.test(f))) {
      const f = fileOf(t);
      if (f) named.add(f);
    }
    const unnamed = [...files.keys()].filter((f) => !named.has(f)).sort();
    console.log(`interiors: ${total.stood} things over ${total.buildings} buildings of ${total.templates} kinds in ${total.packs} packs (${total.own} the packs' own models, ${total.props} the props', ${total.fx} effects, ${total.snd} sound objects); ${total.twice} left out as standing twice, ${total.otherState ?? 0} standing only in the state where the world's own copy does not`);
    for (const [why, n] of [...leftOut].sort((a, b) => b[1] - a[1])) console.log(`  left out: ${n} ${why}`);
    if (unnamed.length) console.log(`  ${unnamed.length} files no template names, left out (the archives say of none which building it belongs to): ${unnamed.map((f) => f.replace(/^interiorlayout\//, '')).join(', ')}`);
    break;
  }

  case 'doors': {
    // <swg-dir> <out-dir>: the doors standing in every converted portal building's doorways -- which
    // portal carries one, its style out of the client's door style table, where it hangs and the
    // sounds its client effects name -- as `doors.json` beside each pack's manifest, and the door
    // models once into a folder every pack shares (`<out>/doors/`). `tools/swg/doors.mjs` says where
    // each byte lives and what was measured.
    //
    // A pass of its own, as `objeffects` and `floracollision` are: it reads every pack's manifest and
    // each building's own `.pob` again, writes the tables and the door models, and touches no
    // building, so adding doors costs seconds instead of a reconversion of every world. It reads the
    // manifests the snapshot and the gallery write, so it runs after both.
    if (!pos[2]) usage();
    const { readClientEffects } = await import('./soundsources.mjs');
    const vfs = mount(pos[1]);
    const out = pos[2];
    const flipX = !flags.has('--no-flip');
    const { styles, misspelt } = readDoorStyles(vfs);
    if (!styles.size) {
      console.log('doors: the archives hold no door style table, so nothing was written');
      break;
    }
    const readDoors = pobDoorReader(vfs, styles);
    // Every client effect any style names, read once: a door plays the sounds its effects name.
    const wanted = new Set();
    for (const s of styles.values()) for (const e of Object.values(s.effects)) if (e) wanted.add(e);
    const effects = readClientEffects(vfs, wanted);
    const soundsOf = (cef) => effects[cef]?.sounds ?? [];
    const exists = (a) => vfs.has(a);
    const appearances = new Set();
    const total = { packs: 0, buildings: 0, withDoors: 0, doors: 0, fallback: 0, unread: 0, noModel: 0 };
    for (const dir of readdirSync(out, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (!dir.isDirectory() || dir.name === 'doors') continue;
      const packDir = join(out, dir.name);
      const manifestFile = join(packDir, 'manifest.json');
      if (!existsSync(manifestFile)) continue;
      let manifest = null;
      try {
        manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
      } catch {
        continue;
      }
      const defs = Object.values(manifest?.categories ?? {}).flat().filter((d) => d && d.cells && /\.pob$/i.test(d.source ?? ''));
      if (!defs.length) continue;
      const { file, counts, appearances: apps } = packDoorTable(defs, readDoors, styles, { flipX, exists, soundsOf });
      writeFileSync(join(packDir, 'doors.json'), JSON.stringify(withLate(file, vfs, 'doors')));
      for (const a of apps) appearances.add(a);
      total.packs++;
      for (const k of Object.keys(counts)) total[k] += counts[k];
      console.log(`  ${dir.name}: ${counts.doors} doors in ${counts.withDoors} of ${counts.buildings} buildings, ${Object.keys(file.styles).length} styles${counts.fallback ? `, ${counts.fallback} hung by their portal with no hardpoint` : ''}${counts.noModel ? `, ${counts.noModel} left out for a model the archives have not got` : ''}${counts.unread ? `, ${counts.unread} buildings unreadable` : ''}`);
    }
    // The door models, once for every pack, as the travel rigs are.
    const doorsDir = join(out, 'doors');
    mkdirSync(doorsDir, { recursive: true });
    const models = [];
    let failed = 0;
    for (const a of [...appearances].sort()) {
      const id = doorModelId(a);
      try {
        const conv = convertOne(vfs, a, join(doorsDir, `${id}.glb`));
        const b = conv.mesh.bounds ?? { min: [0, 0, 0], max: [0, 0, 0] };
        const bounds = conv.flipX ? { min: [-b.max[0], b.min[1], b.min[2]], max: [-b.min[0], b.max[1], b.max[2]] } : b;
        models.push({ id, file: `${id}.glb`, bounds, triangles: conv.tris, textured: conv.textured, shaders: conv.shaders.length, appearance: a });
      } catch (err) {
        failed++;
        console.warn(`  door model ${a} would not convert: ${err.message}`);
      }
    }
    writeFileSync(join(doorsDir, 'manifest.json'), JSON.stringify(withLate({ planet: 'doors', version: DOORS_PACK_VERSION, materialFormat: MATERIAL_FORMAT, surfaceFormat: SURFACE_FORMAT, categories: { doors: models } }, vfs, 'doors'), null, 1));
    console.log(`doors: ${total.doors} doors in ${total.withDoors} of ${total.buildings} portal buildings over ${total.packs} packs; ${models.length} door models -> ${doorsDir}${failed ? ` (${failed} would not convert)` : ''}`);
    const rc = readDoors.counts;
    console.log(`  read ${rc.files} portal files: ${rc.sides} portal sides name a style, ${rc.doors} doors${rc.unplaced ? `, ${rc.unplaced} in a portal lying flat with no hardpoint left out` : ''}${rc.disagree ? `, ${rc.disagree} whose two sides name different styles (the first side's taken)` : ''}${rc.missingStyle ? `, ${rc.missingStyle} naming a style the table has not got` : ''}${rc.forceField ? `, ${rc.forceField} force fields left out` : ''}${rc.disabled ? `, ${rc.disabled} in a disabled portal left out` : ''}`);
    if (total.fallback) console.log(`  ${total.fallback} doors stand in a portal that names no hardpoint, hung at the bottom middle of the portal instead`);
    if (misspelt) console.log(`  ${misspelt} of the style table's effects name the folder clienfeffect/, read as clienteffect/`);
    break;
  }

  case 'deeds': {
    // <swg-dir> <out-dir> [--core3=<dir>]: the deeds a player buys a building with, and everything
    // needed to put one down -- what each makes, what it is called, the model this game draws it
    // with, the grid the client drew while you placed it, its lots and its upkeep.
    //
    // It reads the archives **and** the emulator's scripts (the Core3 reference kept in the checkout,
    // `core3ref.mjs`; --core3=<dir> reads a folder instead), because neither alone is enough: the
    // client's deed templates do not say what a deed makes (that was the server's), and the emulator
    // does not carry a model. `tools/swg/deeds.mjs` says what the four-way join is and what comes of
    // it. What it writes goes into the converted content, which never reaches the repository.
    //
    // It must run after `gallery`, since it checks each deed's model against what that pack carries.
    if (!pos[2]) usage();
    const c3 = core3SourceFor(options);
    // The deeds of ours (`OUR_DEEDS` in deeds.mjs) are the client's own templates paired by name, so they are written
    // with no emulator data at all; Core3's are added when the reference (or a folder) is there.
    if (!c3 || c3.missing) console.log(`deeds: ${c3 ? c3.missing : '--core3=none: no emulator data'}, so only the deeds of ours`);
    const D = await import('./deeds.mjs');
    const vfs = mount(pos[1]);
    const out = pos[2];
    const paramCache = new Map();
    const labelCache = new Map();
    const stringOf = (template, names) => {
      try {
        return resolveTemplateString(vfs, template, names, paramCache) ?? null;
      } catch {
        return null;
      }
    };
    const textOf = (template, param) => {
      try {
        const sid = resolveTemplateParam(vfs, template, param, setStringId, paramCache);
        return sid && sid.table && sid.key ? localize(vfs, `${sid.table}:${sid.key}`, labelCache) : null;
      } catch {
        return null;
      }
    };
    // Which models this game really has, so a deed can say honestly whether it can be put down.
    const galleryFile = join(out, 'gallery', 'manifest.json');
    const models = new Set();
    if (existsSync(galleryFile)) {
      try {
        const g = JSON.parse(readFileSync(galleryFile, 'utf8'));
        for (const list of Object.values(g.categories ?? {})) for (const m of list) models.add(m.id);
      } catch {
        /* an unreadable gallery means no deed can be placed, which is what it says below */
      }
    }
    const core3Deeds = c3 && !c3.missing ? c3.readDeeds() : [];
    const buildings = c3 && !c3.missing ? c3.readBuildings() : new Map();
    const playerBuildings = vfs.list('object/building/player/');
    const ours = D.ourDeeds({ has: (p) => vfs.has(p), buildingOf: (file) => playerBuildings.find((t) => t.endsWith(`/${file}`)) ?? null, known: new Set(core3Deeds.map((d) => d.makes)) });
    const deeds = [...core3Deeds, ...ours];
    const { rows, faults } = D.joinDeeds(deeds, buildings, {
      has: (p) => vfs.has(p),
      read: (p) => vfs.read(p),
      templateString: stringOf,
      name: (t) => textOf(t, 'objectName'),
      desc: (t) => textOf(t, 'detailedDescription'),
      hasModel: (id) => models.has(id),
    });
    // The houses of ours (oursEntries.mjs) after them. One this mount has and the gallery has not converted yet leaves the
    // file without its stamp, so `status` asks for it again.
    const table = oursTable();
    const oursHere = oursRows(table, 'house').filter((row) => vfs.has(row.appearance));
    const houses = D.oursHouses(oursHere, rows, (id) => models.has(id));
    const oursMark = houses.length === oursHere.length ? oursStamp(table, 'deeds', houses.length, oursRows(table, 'house').length - houses.length) : null;
    rows.push(...houses);
    const counts = D.deedCounts(rows);
    mkdirSync(out, { recursive: true });
    writeFileSync(
      join(out, 'deeds.json'),
      JSON.stringify(
        withLate(
          {
            version: DEED_PACK_VERSION,
            ...(oursMark ? { ours: oursMark } : {}),
            source: { core3: true, note: 'what each deed makes, its lots and its upkeep are the emulator scripts; the name, the model and the footprint are the game archives' },
            counts,
            deeds: rows,
          },
          vfs,
          'deeds',
        ),
        null,
        1,
      ),
    );
    console.log(`deeds: ${counts.deeds} buildings a player can buy (${ours.length + houses.length} deeds of ours, with no lots or upkeep), ${counts.named} named by the game, ${counts.withModel} with a model this game carries, ${counts.withFoot} with the grid the client placed them on`);
    if (!models.size) console.log('  the gallery pack is not converted, so no deed names a model: run `gallery` first');
    for (const f of faults.slice(0, 5)) console.log(`  footprint: ${f}`);
    break;
  }

  case 'conversations': {
    // <swg-dir> <out-dir> [--core3=<dir>]: what the game's own people say. The structure of the server's
    // conversations and who speaks which come from the Core3 reference the converter carries, the people
    // from the packs `spawns` wrote, and the words from the client's own string tables, so it runs after
    // `spawns` and writes only under <out-dir>/conversations. `tools/swg/conversations.mjs` says what each
    // file is and why this command stands the heralds itself.
    if (!pos[2]) usage();
    const c3 = core3SourceFor(options);
    if (!c3 || c3.missing) {
      console.log(`conversations: ${c3 ? c3.missing : '--core3=none: no emulator data, so no conversations'}`);
      break;
    }
    const CV = await import('./conversations.mjs');
    const out = pos[2];
    let fleet = null;
    try {
      fleet = JSON.parse(readFileSync(join(out, 'spawns', 'manifest.json'), 'utf8'));
    } catch {
      fleet = null;
    }
    if (!fleet?.creatures) {
      console.log(`conversations: no fleet manifest at ${join(out, 'spawns', 'manifest.json')}; run spawns first, since the people who speak are the ones it stands`);
      break;
    }
    const t0 = Date.now();
    const vfs = mount(pos[1]);
    const packs = CV.packsUnder(out);
    const plan = CV.planConversations({
      conversations: c3.readConversations(),
      speakers: c3.readConversationSpeakers(),
      packs,
      creatures: fleet.creatures,
      reactionTables: CV.reactionTablesIn(vfs.list(`string/en/${CV.REACTION_DIR}/`)),
    });
    const readTable = (t) => {
      const p = `string/en/${t}.stf`;
      if (!vfs.has(p)) return null;
      try {
        return parseStringTable(vfs.read(p));
      } catch {
        return null;
      }
    };
    // Stamped with the shipped reference's own hash, which is what `status` compares with.
    const w = CV.writeConversations(out, plan, readTable, CV.referenceHash(CORE3_REF_DIR), lateStampOf(vfs, 'conversations'));
    const c = plan.counts;
    console.log(`conversations: ${c.trees} of the server's conversations (${c.instances} built by ${c.shapes} factories) for ${c.withTree} kinds of people, ${c.withDiction} who greet in the client's own reaction lines, ${c.heralds} heralds stood, over ${packs.length} worlds' people`);
    console.log(`  ${w.written} of the client's string tables (${(w.bytes / 1048576).toFixed(2)} MB), core3.json ${(w.core3Bytes / 1024).toFixed(0)} KB, speakers.json ${(w.speakersBytes / 1024).toFixed(0)} KB, in ${((Date.now() - t0) / 1000).toFixed(1)} s -> ${join(out, 'conversations')}`);
    if (w.missing.length) console.log(`  ${w.missing.length} tables the archives have not got: ${w.missing.slice(0, 8).join(', ')}${w.missing.length > 8 ? ', ...' : ''}`);
    for (const n of plan.notes) console.log(`  ${n}`);
    break;
  }

  case 'core3-reference': {
    // <core3-dir>: what the six commands that read the emulator's scripts take out of them, written as
    // `tools/swg/core3ref/` in the checkout so that every converter -- a checkout with no emulator and
    // every launcher -- converts the same thing without one. `core3ref.mjs` says what is kept and why.
    // Each answer is compared with a fresh read of the folder before anything is written over the old
    // reference, so a reference that would answer differently is never kept. Run it in a checkout when
    // the emulator's scripts change, and commit what it writes.
    const dir = pos[1] ?? process.env.CORE3 ?? '';
    const t0 = Date.now();
    console.log(`core3-reference: reading ${dir || '(nothing named; give <core3-dir> or CORE3 in .env)'}`);
    let index;
    try {
      index = writeCore3Reference(dir, { extraZones: GAME_PLANETS, log: console.log });
    } catch (err) {
      console.error(`core3-reference: ${err.message}`);
      process.exitCode = 1;
      break;
    }
    console.log(`core3-reference: ${Object.keys(index.files).length} readers over ${index.zones.length} zones, every answer checked against the folder, in ${((Date.now() - t0) / 1000).toFixed(1)} s -> tools/swg/core3ref/`);
    break;
  }

  case 'nge-reference': {
    // <the NGE copy> <out-dir> [--swg=<swg-dir>]: SOE's own people for Kashyyyk and Mustafar, written as
    // `tools/swg/ngeref/` in the checkout so that every converter -- a checkout with no copy, and every launcher --
    // stands the same people (`ngeref.mjs` says what is kept and why; the owner's decision of 2026-10-19). The copy
    // is named outright and never from .env, as `--nge` names it; <out-dir> holds the converted packs the reference
    // is checked against (every zone of Kashyyyk and Mustafar, and the mobiles catalogue), over which the overlay is
    // built from a fresh read of the copy and from the reference just written, and nothing is written over the old
    // reference unless the two agree in every row; with --swg they are built with the archives as well, which is
    // the only way the dungeons' crews are checked. Run it in a checkout when the copy changes, and commit what it
    // writes. With --hatches (and no <out-dir>) only the ships' escape hatches and pilots' chairs are read and written (`shiphatches.mjs`).
    const words = process.argv.slice(2).filter((a) => !a.startsWith('--'));
    const copyWord = words[1] ?? '';
    const hatchesOnly = flags.has('--hatches');
    if (!copyWord || copyWord.startsWith('@') || (!pos[2] && !hatchesOnly)) {
      console.error(`nge-reference: ${copyWord.startsWith('@') ? `${copyWord}: name the copy outright; it is never read from .env` : 'name the copy and the converted packs: nge-reference <the NGE copy> <out-dir> [--swg=<swg-dir>]'}`);
      process.exitCode = 1;
      break;
    }
    const from = resolve(copyWord);
    if (sourceInside(from, REPO_DIR)) {
      console.error(`nge-reference: ${from} is inside this repository; the copy is read where it stands and is never brought into it`);
      process.exitCode = 1;
      break;
    }
    if (hatchesOnly) {
      const n = writeHatches(from);
      if (n) console.log(`nge-reference: the escape hatches of ${n} hulls and the pilots' chairs -> tools/swg/ngeref/`);
      else {
        console.error(`nge-reference: ${from} holds no ships' rooms`);
        process.exitCode = 1;
      }
      break;
    }
    const N = await import('./nge.mjs');
    const reader = N.makeNgeReader(from);
    const fresh = N.makeNgeReader(from);
    if (!reader || !fresh) {
      console.error(`nge-reference: ${from} holds no NGE tables (name the copy's checkout, its dsrc, or its server datatables folder)`);
      process.exitCode = 1;
      break;
    }
    const t0 = Date.now();
    const P = await import('./ngepack.mjs');
    const R = await import('./ngeref.mjs');
    const trn = await import('../../src/swg/terrain/trn.ts');
    const vfs = options.swg ? mount(options.swg) : null;
    const out = resolve(pos[2]);
    const ctx = ngeContext({ out, vfs, groundOf: (zone) => packGroundWith(trn, join(out, zone)), P });
    if (!ctx) {
      process.exitCode = 1;
      break;
    }
    console.log(`nge-reference: reading ${from}, checked against ${out}${vfs ? ' with the archives and without' : ' without the archives (the dungeons\' crews are not checked: give --swg=<swg-dir>)'}`);
    try {
      const w = R.writeNgeReference({ reader, fresh, build: (r, archives) => ctx.build(r, archives), modes: vfs ? [true, false] : [false], log: console.log });
      const c = w.index.counts.overlay;
      console.log(`nge-reference: ${(w.bytes / 1024).toFixed(0)} KB over ${Object.keys(w.index.files.zones).length + 1} files (reference ${w.index.sha1}), read from ${w.index.source.files} files of the copy: ${c.rows} people (${c.statics} standing in one place, ${c.corpses} corpses, ${c.crew} crew), ${c.areas} wild areas, ${c.creatures} creatures, ${c.unresolved} unresolved, in ${((Date.now() - t0) / 1000).toFixed(1)} s -> tools/swg/ngeref/`);
    } catch (err) {
      console.error(`nge-reference: ${err.message}`);
      process.exitCode = 1;
    }
    break;
  }

  case 'spawns': {
    // <out-dir> [--core3=<dir>]: where the world's creatures and its standing people really were,
    // read out of the emulator's scripts -- the Core3 reference kept in the checkout (`core3ref.mjs`),
    // or a folder named outright with --core3=<dir>. It opens no game archive, so it takes no
    // <swg-dir> and nothing about `--retail-only` applies to it; it must run after the worlds and
    // after `mobiles`, since it joins what the server named to the models this game has.
    //
    // The emulator is a third-party project under its own licence (AGPL-3.0). What the reference
    // keeps is the data its readers take out -- names, places, counts and stats -- and never its
    // code; the owner's call is that this data is referenced, not taken, and ships with the
    // converter so nobody has to install an emulator. What this command writes lands in the
    // git-ignored output folder exactly as the packs converted from the game's own archives do.
    // `tools/swg/core3.mjs` says what the four-file chain is and where it is not what it looks like.
    if (!pos[1]) usage();
    // SOE's own people for Kashyyyk and Mustafar, after the Core3 half, into <out-dir>/nge (`spawnsNge`,
    // `ngepack.mjs`): read from the reference beside the converter by default (`ngeref.mjs`, which every player's
    // converter has, by the owner's decision of 2026-10-19), from a live copy with `--nge=<folder>`, and left out
    // with `--nge=none`, which takes any overlay away first and runs the Core3 half as ever. Every refusal comes
    // before anything is written.
    const ngeNone = NGE_WORD?.value === 'none';
    if (ngeNone) leaveNgeOut(resolve(pos[1]));
    let ngeReader = null;
    let ngeOut = join(resolve(pos[1]), 'nge');
    if (NGE_WORD?.value && !ngeNone) {
      const target = overlayTarget(resolve(pos[1]), gitPlace);
      if (target.refuse) {
        console.log(`spawns: ${target.refuse}`);
        process.exitCode = 1;
        break;
      }
      const from = resolve(NGE_WORD.value);
      if (sourceInside(from, REPO_DIR)) {
        console.log(`spawns: --nge=${from} is inside this repository; the NGE copy is read where it stands and is never brought into it`);
        process.exitCode = 1;
        break;
      }
      const { makeNgeReader } = await import('./nge.mjs');
      ngeReader = makeNgeReader(from);
      if (!ngeReader) {
        console.log(`spawns: --nge=${from} holds no NGE tables (name the copy's checkout, its dsrc, or its server datatables folder)`);
        process.exitCode = 1;
        break;
      }
      ngeOut = target.dir;
    } else if (!ngeNone) {
      // The reference every converter carries: what a launcher's conversion stands Kashyyyk's and Mustafar's
      // people from. Lost from a checkout or a release, the run says so and the Core3 half runs as ever.
      const { ngeRefReader } = await import('./ngeref.mjs');
      ngeReader = ngeRefReader(NGE_REF_DIR);
      if (!ngeReader) console.log(`spawns: nge: the reference of SOE's own people for Kashyyyk and Mustafar is not there (${NGE_REF_DIR}), so those worlds stand nobody`);
    }
    const src = core3SourceFor(options);
    const trn = await import('../../src/swg/terrain/trn.ts');
    // Mounted once when the archives are offered: the nests are converted from it and every world's
    // snapshot is read from it to put the indoor people where they really stand.
    const spawnVfs = options.swg && ((src && !src.missing) || ngeReader) ? mount(options.swg) : null;
    /** The pack's own ground, as a function of x and z, for the frame check (`packGroundWith` says why it is the right witness). */
    const terrainHeights = (dir) => packGroundWith(trn, dir);
    // The NGE half, once the Core3 half has run (or has nothing to run): it reads the packs and the catalogue
    // the converter already wrote and writes under <out-dir>/nge alone. With --nge=none it was left out above.
    const ngeHalf = ngeReader ? () => spawnsNge({ out: resolve(pos[1]), outDir: ngeOut, reader: ngeReader, vfs: spawnVfs, groundOf: (zone) => terrainHeights(join(pos[1], zone)) }) : null;
    if (!src || src.missing) {
      console.log(`spawns: ${src ? src.missing : '--core3=none: no emulator data, so no spawns'}`);
      if (ngeHalf) await ngeHalf();
      break;
    }
    const c3 = await import('./core3.mjs');
    const started = Date.now();
    const sp = await import('./spawnpack.mjs');
    const regions = src.readRegions();
    const groups = src.readSpawnGroups();
    const lairs = src.readLairs();
    const creatures = src.readCreatures();
    const { statics, dropped, pools, skipped: luaSkipped } = src.readStatics();
    const dressGroups = src.readDressGroups();
    const weaponGroups = src.readWeaponGroups();
    // Each mobile's own record by its name, for the numbers every body drawn as it now carries.
    const mobileByName = new Map();
    for (const list of src.core3MobileStats().values()) for (const m of list) if (!mobileByName.has(m.name)) mobileByName.set(m.name, m);
    const catFile = join(pos[1], 'mobiles', 'catalogue.json');
    if (!existsSync(catFile)) {
      console.log(`spawns: no mobiles catalogue at ${catFile}; run mobiles first, since every name here has to reach a model`);
      break;
    }
    const cat = JSON.parse(readFileSync(catFile, 'utf8'));
    const entryById = new Map((cat.entries ?? []).map((e) => [e.id, e]));
    const { joined, missing } = c3.joinCatalogue(creatures, cat.entries ?? [], dressGroups);

    // The shared half: the creatures, what each lair stands and what each group may put down. One
    // copy for the fleet, since a creature is the same animal on every world that has it.
    const dir = join(pos[1], 'spawns');
    mkdirSync(dir, { recursive: true });
    const creatureOut = {};
    let withGame = 0;
    for (const [who, c] of joined) {
      // The creature's own numbers, where its record is found: every body drawn as it shares one
      // catalogue entry, which carries one mobile's numbers and not this one's (`gameOf`).
      const game = sp.gameOf(mobileByName.get(who), entryById.get(c.id));
      if (game) withGame++;
      creatureOut[who] = {
        id: c.id,
        level: c.level,
        hp: c.hp,
        hpMax: c.hpMax,
        damage: c.damage,
        armour: c.armour,
        xp: c.xp,
        diet: c.diet.toLowerCase(),
        kind: c.mob.replace(/^MOB_/, '').toLowerCase(),
        aggressive: c.aggressive,
        attackable: c.attackable,
        herd: c.herd,
        pack: c.pack,
        stalker: c.stalker,
        social: c.social,
        faction: c.faction,
        tame: c.tame,
        ferocity: c.ferocity,
        hues: c.hues,
        ...(game ? { game } : {}),
        ...(c.weapons?.length ? { weapons: c.weapons } : {}),
        ...(c.dress ? { dress: c.dress } : {}),
        ...(c.bodies?.length ? { bodies: c.bodies } : {}),
      };
    }
    // The lists behind the names a creature carries: a dress group's bodies (ids, the ready ones) and a
    // weapon group's templates, only those some creature here names.
    const byTemplate = new Map((cat.entries ?? []).filter((e) => e.template && e.ready).map((e) => [e.template, e.id]));
    const dressOut = {};
    for (const [name, list] of dressGroups) {
      const ids = list.map((t) => byTemplate.get(t.replace(/(^|\/)([^/]+)\.iff$/, '$1shared_$2.iff'))).filter((id, i, a) => id && a.indexOf(id) === i);
      if (ids.length) dressOut[name] = ids;
    }
    const weaponOut = {};
    for (const c of joined.values()) for (const w of c.weapons ?? []) if (!weaponOut[w] && weaponGroups.has(w)) weaponOut[w] = weaponGroups.get(w);
    const lairOut = {};
    for (const [name, l] of lairs) lairOut[name] = { kind: l.kind, mobiles: l.mobiles, boss: l.boss, cap: l.cap, nest: l.nest, building: l.building, people: l.people };

    // Where the indoor people really stand, when the archives are to hand.
    //
    // **A person inside a building carries a position in that room's own frame and a number naming
    // the room**, and that number is the client's own object id for the cell -- the emulator kept
    // the world snapshot's ids, so the two join. Without the join those 2,524 rows are unusable:
    // a position of (-3.5, -12.7, -6.7) is a spot in a cantina and nowhere on a planet.
    //
    // The snapshot's own structure is what makes it work, and it is the structure CLAUDE.md already
    // records: an object indoors is contained by a **cell object** whose transform is identity and
    // whose `cellIndex` is the room, and that cell is contained by the building. So the cell's
    // world transform is the building's, and a person's world place is that transform applied to
    // the position they were written with. The room number travels with them so the runtime knows
    // which cell to put them in rather than guessing from a point. The buildout tables are the second
    // place the client stands buildings, and are read too (`roomsOf` in spawnpack.mjs says why).
    // Restuss's launch city is read in too (restuss.mjs), as every other reader of a world's snapshot reads it: its
    // rooms are the ones Core3's town rows indoors there name, by the launch snapshot's own cell ids. `restuss` is
    // the city's own cells, by which the rows that join a room only because of it are told apart; null elsewhere.
    // And SOE's earlier objects and the holidays' rows after it (stateObjects.mjs), as the world's own layout left them:
    // `later` is every room they bring with its state, by which the rows that join one are told apart and stood last.
    const layoutAt = (world) => {
      try {
        return JSON.parse(readFileSync(join(pos[1], world, 'layout.json'), 'utf8'));
      } catch {
        return null;
      }
    };
    const roomsOf = (world) => {
      const none = { rooms: new Map(), restuss: null, later: null, stated: false };
      if (!options.swg) return none;
      try {
        const ws = `snapshot/${world}.ws`;
        if (!spawnVfs.has(ws)) return none;
        const snap = parseSnapshot(parseIff(spawnVfs.read(ws)));
        const own = snap.nodes.slice();
        const bo = loadBuildouts(spawnVfs, world);
        mergeBuildouts(snap, bo);
        const added = restussAddition(spawnVfs, world, own, bo.nodes);
        addToSnapshot(snap, added);
        const layout = layoutAt(world);
        const stated = hasStateObjects(layout);
        if (stated) addStateObjects(snap, stateObjectsFor(spawnVfs, world), { dropped: droppedOf(layout) });
        return { rooms: sp.roomsOf(snap), restuss: added ? added.cells : null, later: stated ? snap.stateObjects.cells : null, stated };
      } catch {
        /* a world whose snapshot will not read simply keeps its people indoors and unplaced */
        return none;
      }
    };

    // The nests themselves, when the archives are to hand.
    //
    // A lair is a thing you walk up to and knock down, so it needs a model, and its model is in no
    // planet pack: the client never placed one, the server stood them. They are converted here
    // rather than by the snapshot for that reason, and only the ones a spawn area can really reach.
    // Without `--swg` the rest of the command still runs and the pack simply has no nests, which is
    // a world of herds and no lairs rather than a broken one.
    const nests = {};
    const camps = {};
    const campModels = {};
    if (options.swg) {
      const cache = new Map();
      const nestDir = join(dir, 'nests');
      mkdirSync(nestDir, { recursive: true });
      // Everything a region can reach, of both kinds. A lair's `buildings*` column names either a
      // tangible nest -- a mound, an antpile, a bramble, the thing an animal lives in -- or a whole
      // POI building, which is a camp or a base that people live in. Taking only the first leaves
      // every camp in the world as four thieves standing round nothing, which is 270 of the 851.
      const wanted = new Set();
      for (const [, r] of regions) {
        for (const a of r.spawn) {
          for (const g of a.groups) {
            for (const s of groups.get(g) ?? []) {
              const l = lairs.get(s.lair);
              if (l?.nest) wanted.add(l.nest);
            }
          }
        }
      }
      // A nest whose model is already on disk is kept only while the last run's manifest stood for models at
      // this material format and this mount's late world; otherwise it is converted again (`nestModels` in
      // spawnpack.mjs says why, `keptStale` in finalnames.mjs what is asked).
      const nestsWere = recordAt(join(dir, 'manifest.json'));
      const modelsStale = keptStale(nestsWere, spawnVfs, 'spawns') || surfacesBehind(nestsWere, MATERIAL_FORMAT);
      const { nests: madeNests, made, failed } = sp.nestModels(wanted, {
        resolve: (template) => {
          const r = resolveTemplateMesh(spawnVfs, template, cache);
          if (r.skip || !r.parts?.length) return null;
          const single = r.parts.length === 1 && !r.parts[0].transform && !r.effects?.length && !r.parts[0].hardpoints?.length;
          const source = single ? r.parts[0].mesh : r.appearance;
          return { id: familyOf(source), source };
        },
        exists: (id) => existsSync(join(nestDir, `${id}.glb`)),
        convert: (id, source) => {
          const conv = convertOne(spawnVfs, source, join(nestDir, `${id}.glb`));
          const b = conv.mesh.bounds ?? { min: [0, 0, 0], max: [0, 0, 0] };
          return { bounds: conv.flipX ? { min: [-b.max[0], b.min[1], b.min[2]], max: [-b.min[0], b.max[1], b.max[2]] } : b, triangles: conv.tris };
        },
        stale: modelsStale,
      });
      Object.assign(nests, madeNests);
      console.log(`spawns: ${made} nest models written${modelsStale ? ' (every one converted again: the last run stood for an older material format)' : ''}${failed ? `, ${failed} that would not convert` : ''}`);

      // What each nest's client data hangs on it, which is where a camp really is. A camp's own
      // appearance is a marker the size of a pebble; its tents, cots, stools, terminals and banners
      // are children its client data places (the CHLD and CHL2 chunks `clientfx.mjs` reads), every
      // one of them in the retail archives. The particles among them -- a creature nest's fog or its
      // buzzing insects, a camp's fire -- are its effects, converted into this pack's `particles/` as
      // a world's own are. Each piece is converted once into `nests/` and named by its file.
      const { clientEffectReader } = await import('./clientfx.mjs');
      const reader = clientEffectReader(spawnVfs);
      const paramCache = new Map();
      let effects = 0;
      let pieces = 0;
      let pieceFailed = 0;
      let skinned = 0;
      for (const template of [...wanted].sort()) {
        const fx = reader.effectsOf(template);
        if (fx.length && nests[template]) {
          const rows = attachedEffects(spawnVfs, fx, dir).map(({ cell, ...row }) => row);
          if (rows.length) {
            nests[template].effects = rows;
            effects += rows.length;
          }
        }
        let cdf = null;
        try {
          cdf = resolveTemplateString(spawnVfs, template, ['clientDataFile'], paramCache);
        } catch {
          cdf = null;
        }
        if (!cdf || !spawnVfs.has(cdf.replace(/\\/g, '/'))) continue;
        let children = [];
        try {
          children = readClientChildren(parseIff(spawnVfs.read(cdf.replace(/\\/g, '/'))));
        } catch {
          children = [];
        }
        const found = sp.campPieces(children);
        skinned += found.skipped;
        const placed = [];
        for (const p of found.pieces) {
          try {
            let source = p.name;
            if (p.template) {
              const r = resolveTemplateMesh(spawnVfs, p.template, cache);
              source = r.parts?.length === 1 && !r.parts[0].transform ? r.parts[0].mesh : r.appearance;
            }
            if (!source) {
              pieceFailed++;
              continue;
            }
            const file = `nests/${familyOf(source)}.glb`;
            if (!campModels[file]) {
              const conv = convertOne(spawnVfs, source, join(dir, file));
              const b = conv.mesh.bounds ?? { min: [0, 0, 0], max: [0, 0, 0] };
              campModels[file] = { bounds: conv.flipX ? { min: [-b.max[0], b.min[1], b.min[2]], max: [-b.min[0], b.max[1], b.max[2]] } : b, triangles: conv.tris };
            }
            // The place and the turn as the client data writes them, in the camp's own frame: the
            // runtime mirrors them with the camp, as it does every placed object.
            placed.push({ model: file, place: p.place, angles: p.angles });
            pieces++;
          } catch {
            pieceFailed++;
          }
        }
        if (placed.length) camps[template] = placed;
      }
      console.log(`spawns: ${Object.keys(camps).length} camps of ${pieces} pieces (${Object.keys(campModels).length} models${pieceFailed ? `, ${pieceFailed} pieces that would not convert` : ''}${skinned ? `, ${skinned} skinned bodies left out` : ''}), ${effects} effects on ${Object.values(nests).filter((n) => n.effects).length} nests`);
    }
    const groupOut = {};
    for (const [name, g] of groups) groupOut[name] = g;
    writeFileSync(
      join(dir, 'manifest.json'),
      JSON.stringify(
        {
          format: sp.SPAWNS_FORMAT,
          // The camps' and nests' pieces are models converted here, which carried no material stamp. Written
          // only by a run that made them (one with the archives): a run without them makes no model, and a
          // stamp from it would stand for nothing and stop `status` asking for the run that does.
          ...(options.swg ? { materialFormat: MATERIAL_FORMAT, surfaceFormat: SURFACE_FORMAT } : {}),
          // And its late stamp the same way (finalnames.mjs): only a run with the archives read any of them.
          ...(options.swg && lateStampOf(spawnVfs, 'spawns') ? { late: lateStampOf(spawnVfs, 'spawns') } : {}),
          source: 'core3',
          converted: new Date().toISOString(),
          counts: {
            creatures: joined.size,
            unmatched: missing.length,
            lairs: lairs.size,
            groups: groups.size,
            nests: Object.keys(nests).length,
            withGame,
            dressGroups: Object.keys(dressOut).length,
            weaponGroups: Object.keys(weaponOut).length,
            camps: Object.keys(camps).length,
          },
          creatures: creatureOut,
          lairs: lairOut,
          groups: groupOut,
          nests,
          // A camp's pieces by its template, each `{ model, place, angles }` in the camp's own frame
          // (the client data's, degrees), and each model's size once.
          camps,
          campModels,
          dressGroups: dressOut,
          weaponGroups: weaponOut,
          // Named rather than dropped in silence: a creature the server stood that this game has no
          // body for is a hole in the world, and the only way anybody finds out is if it is written.
          unmatched: missing.slice(0, 400).map((m) => `${m.who} (${m.template})`),
        },
        null,
        1,
      ),
    );

    // The per-world half: the areas, the people who stand still, and the frame measured again.
    let areas = 0;
    let people = 0;
    let worlds = 0;
    const noWorld = [];
    const lostBy = { body: 0, room: 0 };
    // The corvette's own half of the scripts: its crews and fittings by room name, and the three who take
    // a ticket for it (`readCorvette`). A taker's row says which faction's copy it sends a player to.
    const corvette = src.readCorvette();
    const I = await import('./instances.mjs');
    for (const [world, r] of regions) {
      const out = join(pos[1], world);
      if (!existsSync(out)) {
        noWorld.push(world);
        continue;
      }
      const { rooms, restuss, later: laterCells, stated } = roomsOf(world);
      const worldPools = pools.get(world) ?? new Map();
      const lost = { body: 0, room: 0 };
      let routesLost = 0;
      const packed = [];
      for (const s of statics.get(world) ?? []) {
        // The place and the facing both, through the room's own turn (`intoRoom` says why both); a
        // person in a room no snapshot or buildout holds is a spot in a room and nowhere on a planet.
        const got = sp.packRow(s, { joined, rooms, pools: worldPools });
        if (got.lost) {
          lost[got.lost]++;
          continue;
        }
        if (got.row.routeLost) routesLost++;
        const takes = I.takerFaction(corvette.takers, world, got.row.who);
        if (takes) got.row.takes = takes;
        packed.push({ row: got.row, cell: s.cell });
      }
      // The rows that find their room only because an earlier building or a holiday's is read in (stateObjects.mjs),
      // taken out and tagged with its state, to stand after every other row, the heralds and the people of ours.
      const { kept, later } = laterJoined(packed, laterCells);
      // The rows that find their room only because Restuss's launch city is read in, after every other row of the
      // world (`restussLast`), so no row's place in the list, and so no `stood:` name, moves; each tagged with the
      // living city its room is in, so it stands nowhere in the ruins.
      const rows = restussLast(kept, restuss);
      rows.push(...later);
      if (later.length) console.log(`spawns: ${world} — ${later.length} of Core3's people stand in rooms SOE's earlier objects or a holiday bring, after every other row`);
      const joinedLate = restuss ? kept.filter((e) => e.cell && restuss.has(e.cell)).length : 0;
      if (restuss) console.log(`spawns: ${world} — ${joinedLate} of Core3's people stand in the rooms of Restuss's launch city, after every other row`);
      lostBy.body += lost.body;
      lostBy.room += lost.room;
      const indoors = rows.filter((s) => s.cell).length;
      if (rooms.size) console.log(`spawns: ${world} — ${rows.length} people, ${indoors} in their own rooms${lost.room ? `, ${lost.room} whose room is in no snapshot and are left out` : ''}${lost.body ? `, ${lost.body} with no body this game has` : ''}${routesLost ? `, ${routesLost} routes through a room nobody holds` : ''}`);
      // The lists the rows here draw a body from, only those some row names.
      const poolsOut = {};
      for (const row of rows) for (const [pool] of row.draw ?? []) if (!poolsOut[pool] && worldPools.has(pool)) poolsOut[pool] = worldPools.get(pool);
      // Which frame the numbers are in, asked of the ground rather than of anything built from the
      // same scripts. `heightCheck` says why that distinction is the whole of it.
      const frame = c3.heightCheck(rows, terrainHeights(out));
      // No-spawn circles of ours over what SOE's last publishes added to the world's buildout tables (spawnpack.mjs
      // `lateSiteCircles`), so no lair stands on a site the very run that brings it put there.
      const lateSites = spawnVfs ? sp.lateSiteCircles(spawnVfs, world) : [];
      if (lateSites.length) console.log(`spawns: ${world} — ${lateSites.length} no-spawn circle${lateSites.length === 1 ? '' : 's'} of ours over ${lateSites.reduce((n, c) => n + c.objects, 0)} objects SOE's final files added`);
      if (frame.reading !== 'snapshot' && frame.outdoors > 20) {
        console.log(`spawns: ${world} READS MIRRORED (ground is ${frame.mirrored} m out as-is and ${frame.asIs} m mirrored) — every coordinate in it is on the wrong side of the world`);
      }
      writeFileSync(
        join(out, 'spawns.json'),
        JSON.stringify(
          {
            format: sp.SPAWNS_FORMAT,
            planet: world,
            // Which half of this came from where, because the two halves are not the same kind of
            // thing. Every standing person is a real place the real server used, save that a place
            // the data scatters is drawn from the row's own key (`drawn`) and people the data stacks
            // on one point are stood apart (`nudged`). Not one creature coordinate exists anywhere in
            // that data: an area is a shape with a weighted list and a cap, and where each animal
            // stands is drawn from a seed on this side.
            source: { areas: 'core3', statics: 'core3', creaturePlaces: 'invented', scatter: 'drawn', stacks: 'nudged' },
            frameCheck: frame,
            counts: { areas: r.spawn.length, noSpawn: r.noSpawn.length + lateSites.length, lateSites: lateSites.length, statics: rows.length, staticsDropped: dropped.get(world) ?? 0, noBody: lost.body, noRoom: lost.room },
            // Restuss's launch city was read in, and how many rows came to stand in its rooms (appended last).
            ...(restuss ? { restuss: { joined: joinedLate, version: RESTUSS_STATES_VERSION } } : {}),
            // SOE's earlier objects and the holidays were read in as the layout left them, and how many rows joined their
            // rooms (after Restuss's, last of all): `status` asks every world that has them.
            ...(stated ? { stateObjects: STATE_OBJECTS_VERSION, laterJoined: later.length } : {}),
            areas: r.spawn,
            noSpawn: [...r.noSpawn, ...lateSites],
            statics: rows,
            pools: poolsOut,
          },
          null,
          1,
        ),
      );
      areas += r.spawn.length;
      people += rows.length;
      worlds++;
    }
    // The instances (`dungeon1`): no spawn area and no town, only the copies the server stood one of per
    // group. The corvette's crews are joined to every copy of their faction's ship through its own cells,
    // and the heroic Star Destroyer's rooms take a crew of ours by room kind (`instances.mjs` says why
    // both); the other heroics stay empty, since nothing holds anybody for them. It needs the archives,
    // for the copies' cells, and the zone's own pack, for the rooms' names and floors.
    const instanceDir = join(pos[1], 'dungeon1');
    if (existsSync(join(instanceDir, 'manifest.json')) && spawnVfs?.has('snapshot/dungeon1.ws')) {
      const snap = parseSnapshot(parseIff(spawnVfs.read('snapshot/dungeon1.ws')));
      mergeBuildouts(snap, loadBuildouts(spawnVfs, 'dungeon1'));
      const entries = flattenWithWorldTransforms(snap);
      const rooms = sp.roomsOf(snap);
      const man = JSON.parse(readFileSync(join(instanceDir, 'manifest.json'), 'utf8'));
      const lay = JSON.parse(readFileSync(join(instanceDir, 'layout.json'), 'utf8'));
      const floorsFile = join(instanceDir, 'floors.json');
      const floors = existsSync(floorsFile) ? JSON.parse(readFileSync(floorsFile, 'utf8')) : null;
      const defOf = (want) => {
        const id = lay.objects.find((o) => want(o.template))?.model;
        return id ? man.categories.layout.find((d) => d.id === id) : null;
      };
      const corvetteDef = defOf((t) => !!I.corvetteFactionOf(t));
      const sdDef = defOf(I.isStarDestroyerDungeon);
      const rows = [];
      const lost = { body: 0, room: 0 };
      const take = (raw, ours) => {
        const got = sp.packRow(raw, { joined, rooms, pools: new Map() });
        if (got.lost) {
          lost[got.lost]++;
          return;
        }
        if (ours) got.row.ours = true;
        rows.push(got.row);
      };
      let crewLost = 0;
      if (corvetteDef) {
        const copies = I.copiesIn(entries, snap.templates, (t) => !!I.corvetteFactionOf(t));
        const crew = I.corvetteCrewRows(corvette, copies, I.cellIndexByName(corvetteDef.cells));
        crewLost = crew.lost;
        for (const raw of crew.rows) take(raw, false);
      }
      let ours = 0;
      if (sdDef && corvetteDef && floors?.models) {
        const copies = I.copiesIn(entries, snap.templates, I.isStarDestroyerDungeon);
        // Measured against the Alliance's run, whose corvette the Empire held: its crew is the Imperial one.
        const kindRooms = I.corvetteKindRooms(corvette.rebel, corvetteDef.cells, floors.models[corvetteDef.id]);
        const crew = I.ourCrewRows(copies, sdDef.cells, floors.models[sdDef.id], corvette.rebel, kindRooms);
        const before = rows.length;
        for (const raw of crew) take(raw, true);
        ours = rows.length - before;
      }
      writeFileSync(
        join(instanceDir, 'spawns.json'),
        JSON.stringify(
          {
            format: sp.SPAWNS_FORMAT,
            instances: I.INSTANCES_FORMAT,
            planet: 'dungeon1',
            source: { statics: 'core3', ours: 'invented' },
            counts: { areas: 0, noSpawn: 0, statics: rows.length, corvette: rows.length - ours, ours, noBody: lost.body, noRoom: lost.room + crewLost },
            areas: [],
            noSpawn: [],
            statics: rows,
            pools: {},
          },
          null,
          1,
        ),
      );
      console.log(`spawns: dungeon1 — ${rows.length - ours} of the corvette's people over its copies, ${ours} of our crew on the Star Destroyer's${lost.body ? `, ${lost.body} with no body` : ''}${lost.room + crewLost ? `, ${lost.room + crewLost} in no room` : ''}${corvetteDef ? '' : '; NO CORVETTE MODEL in the pack'}${sdDef ? '' : '; NO STAR DESTROYER MODEL in the pack'}${floors ? '' : '; no floors.json, so no crew of ours'}`);
      people += rows.length;
      worlds++;
    }
    // The old tutorial (`tutorial.mjs`): no spawn area and no snapshot, only the people the screenplay stood in the rooms
    // of its hall by name, which stand in the rooms of the hall this game puts there, through the gallery's model of it.
    const tutorialDir = join(pos[1], 'tutorial');
    const galleryFile = join(pos[1], 'gallery', 'manifest.json');
    if (existsSync(join(tutorialDir, 'manifest.json')) && existsSync(galleryFile)) {
      const TU = await import('./tutorial.mjs');
      const gallery = JSON.parse(readFileSync(galleryFile, 'utf8'));
      const hall = Object.values(gallery.categories ?? {}).flat().find((d) => d?.id === TU.TUTORIAL_HALL.model);
      const tutorial = src.readTutorial();
      const crew = TU.tutorialCrew(tutorial, hall?.cells ?? []);
      const rows = [];
      const lost = { body: 0, room: crew.noRoom };
      for (const raw of crew.rows) {
        const got = sp.packRow(raw, { joined, rooms: crew.rooms, pools: new Map() });
        if (got.lost) lost[got.lost]++;
        else rows.push(got.row);
      }
      writeFileSync(
        join(tutorialDir, 'spawns.json'),
        JSON.stringify(
          {
            format: sp.SPAWNS_FORMAT,
            planet: 'tutorial',
            source: { statics: 'core3', hall: 'ours' },
            counts: { areas: 0, noSpawn: 0, statics: rows.length, chosen: tutorial.chosen ?? 0, noBody: lost.body, noRoom: lost.room },
            areas: [],
            noSpawn: [],
            statics: rows,
            pools: {},
          },
          null,
          1,
        ),
      );
      console.log(`spawns: tutorial — ${rows.length} of the old tutorial's ${tutorial.mobiles?.length ?? 0} people in its hall's rooms${lost.body ? `, ${lost.body} with no body` : ''}${lost.room ? `, ${lost.room} in no room` : ''}${hall ? '' : '; NO HALL MODEL in the gallery'}`);
      people += rows.length;
      worlds++;
    }
    console.log(
      `spawns: ${worlds} worlds, ${areas} spawn areas, ${people} standing people (${lostBy.body} with no body, ${lostBy.room} in no room), ${joined.size} creatures with the server's own level, health and damage (${withGame} with their own numbers; ${missing.length} named a body we have not got), ${Object.keys(dressOut).length} dress groups, ${Object.keys(weaponOut).length} weapon groups, ${lairs.size} lairs, ${groups.size} groups; ${dropped.get('?') ?? 0} rows with no world, ${luaSkipped} script statements stepped over, in ${((Date.now() - started) / 1000).toFixed(1)}s`,
    );
    if (noWorld.length) console.log(`spawns: not converted yet, so left out: ${noWorld.join(', ')}`);
    if (ngeHalf) await ngeHalf();
    break;
  }
  case 'library': {
    // <out-dir>: the world editor's library (the dev server's alone, `tools/swg/library.mjs`): one index of every thing
    // the editor can put down -- the props, the gallery's buildings, every ground world's placed templates and its
    // planted flora -- and a picture of every model that has none, drawn from the converted GLBs by the converter's own
    // rasteriser. It opens no archive, so it takes no <swg-dir> and nothing about `--retail-only` applies; it writes only
    // under <out-dir>/library, and `status` lists it without ever asking for it.
    if (!pos[1]) usage();
    // The owner's own looks (Map-maker II's thirteenth wave) are read from this checkout's placements folder.
    const out = buildLibrary({ root: pos[1], log: (line) => console.log(line), placements: placementsFolder() });
    const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
    console.log(`library: ${out.index.entries.length} entries (${Object.entries(out.bySource).map(([k, v]) => `${k} ${v}`).join(', ')}); ${out.drawn} pictures drawn, ${out.kept} kept from the last run, ${out.none} models drew nothing, ${out.swept} old pictures swept; ${out.pictures} library pictures, ${mb(out.bytes)}, in ${(out.ms / 1000).toFixed(1)}s`);
    if (out.unread.length) console.log(`library: ${out.unread.length} models were drawn without a picture of theirs, which would not read: ${out.unread.slice(0, 6).join(', ')}${out.unread.length > 6 ? ', ...' : ''}`);
    break;
  }
  case 'import': {
    // <in> [<out>] [--ship] [--drop=<id>]: a model of the owner's own made into the pack format the game reads (Map-maker
    // II's tenth wave, `tools/swg/imports.mjs`). It opens no archive, so it takes no <swg-dir> and nothing about
    // `--retail-only` applies; it writes only into the one folder it names (imports-private/ beside the checkout, or with
    // --ship public/imports/), and beside a source with no record, that record.
    const { runImport } = await import('./imports.mjs');
    const drop = options.drop ?? null;
    const code = runImport({ input: drop ? null : pos[1], out: drop ? pos[1] : pos[2], ship: flags.has('--ship'), drop, options, repo: REPO_DIR });
    if (code) process.exit(code);
    break;
  }
  case 'scenes': {
    // <out-dir> [--places=a,b] [--quality=0.35] [--aspect=3.8] [--cull=6]: the small worlds the
    // creation and selection screens stand a character in, built from the planet packs that are
    // already converted. It opens no archive -- the snapshots, the models and their textures are
    // all in the packs -- so it takes no <swg-dir> and nothing about `--retail-only` applies.
    //
    // It must run **after** the worlds it draws from, and it only ever writes under
    // <out-dir>/scenes: the packs themselves are read and never touched, so deleting that one
    // folder puts the install back exactly as it was.
    if (!pos[1]) usage();
    const { sceneSpots } = await import('../../src/data/scenes.ts');
    const { CREATOR_KEYS } = await import('../../src/world/scenePlaces.ts');
    const { bakeScenes } = await import('./scenes.mjs');
    const { SCENE_BAKE_TUNE } = await import('./scenebake.mjs');
    const tune = { ...SCENE_BAKE_TUNE };
    if (options.quality) tune.quality = Number(options.quality);
    if (options.aspect) tune.aspect = Number(options.aspect);
    if (options.cull) tune.cullPixels = Number(options.cull);
    const only = options.places ? String(options.places).split(',').map((s) => s.trim()).filter(Boolean) : null;
    const started = Date.now();
    const out = bakeScenes({ root: pos[1], spots: sceneSpots(), creatorKeys: CREATOR_KEYS, only, tune, log: (line) => console.log(line) });
    const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
    console.log(`scenes: ${out.manifest.places.length} places, ${out.manifest.models} models, ${mb(out.bytesBefore)} of pack read down to ${mb(out.bytesAfter)} (${out.shrunk} textures shrunk${out.unread ? `, ${out.unread} that would not read left as they are` : ''}) in ${((Date.now() - started) / 1000).toFixed(0)}s`);
    if (out.missingPacks.length) console.log(`scenes: not converted yet, so left out: ${out.missingPacks.join(', ')}`);
    for (const f of out.failed.slice(0, 10)) console.log(`scenes: ${f.key} failed — ${f.why}`);
    if (out.failed.length > 10) console.log(`scenes: and ${out.failed.length - 10} more`);
    break;
  }
  case 'shapes': {
    // <out-dir> [--only=<text>]: the simple outline of every ship, speeder and pod model the packs hold (`tools/swg/hullshapes.mjs`),
    // and the shell of what a space zone stands that is bigger than any of them, in one file at the top of the folder. It opens
    // no archive, so it takes no <swg-dir> and `--retail-only` changes nothing. A model that has not changed keeps the outline it
    // has; `--only` makes those whose file's name holds the text and keeps the rest.
    if (!pos[1]) usage();
    if (flags.has('--retail-only')) console.log('shapes: reads no archive, so --retail-only changes nothing');
    const t0 = performance.now();
    console.log(`shapes: each model gets the fewest parts that bring nine in ten of its surface within ${FIT.share * 100}% of its vehicle's length (${FIT.most} m at the most) of the outline and fill no gap a fighter flies into; a hull too big for that has a shell as well`);
    const r = await makeHullShapes(pos[1], { only: options.only ? String(options.only) : null });
    if (!r.files) console.log(options.only ? `shapes: no ship's or speeder's model has "${options.only}" in its path, so nothing was made` : 'shapes: no ships and no speeders are converted yet, so there is nothing to outline (run ships and gallery first)');
    else console.log(`shapes: ${r.parts} parts over ${r.files} models (${r.made} made now, ${r.files - r.made} as they were), ${r.trimmed} wires, masts and gun barrels left out, ${r.simpler} held to fewer parts by name, ${r.shells} with a shell for smaller ships to fly round, ${r.filled ? `${r.filled} with a gap a fighter fits in still filled, ` : ''}${r.short} not brought that close, ${r.empty} with no body to outline; ${((performance.now() - t0) / 1000).toFixed(0)} s, ${r.to}`);
    break;
  }

  case 'surfaces': {
    // <swg-dir> <out-dir> [--only=<pack>,...] [--again] [--dry-run]: the models that hold a layered surface, a cut-out pane or a
    // detail map the way an older reading left them, and those alone, converted again in place (`tools/swg/surfacePacks.mjs`).
    // Each is held to the file it takes the place of, so nothing else of its pack is touched, and is given its made levels again.
    // `pack-pictures` packs them after it, and `scenes` makes its copies of them. It may be stopped and run again.
    if (!pos[2]) usage();
    const root = pos[2];
    const dry = flags.has('--dry-run');
    const only = options.only ? new Set(String(options.only).split(',').map((s) => s.trim()).filter(Boolean)) : null;
    const vfs = mount(pos[1]);
    const { loadSimplifier, madeLodsForPack } = await import('./madelods.mjs');
    if (!dry) await loadSimplifier();
    const kinds = new Map();
    /** What a shader's reading comes to now, of the three things an older one got wrong. */
    const kindOf = (name) => {
      const shader = String(name ?? '').replace(/\\/g, '/').toLowerCase();
      if (!kinds.has(shader)) {
        const kind = { layers: false, glass: false, detail: false };
        if (vfs.has(shader)) {
          const d = describeSurface(vfs, shader, surfaceCache);
          kind.layers = !!d.layers;
          kind.detail = (d.records?.texcoordSets.DETA ?? 1) !== 1 && d.textures.some((t) => t.slot === 'DETA');
          // A picture blended over what lies behind it, writing no depth: glass where its own picture says so.
          if (d.pass?.alphaBlend && !d.pass.zWrite) kind.glass = !!textureFor(vfs, shader)?.translucent;
        }
        kinds.set(shader, kind);
      }
      return kinds.get(shader);
    };
    /** What a model was converted from: its row's own word where it has one, else the mesh its node is named for or an appearance of its file's name. */
    const sourcesOf = (row, kind, json, file) => {
      const opts = { ...(kind === 'flora' ? { cards: true } : {}), ...(row?.paint ? { paint: true } : {}) };
      const list = [];
      const from = (named, levels) => {
        if (!named || !vfs.has(named)) return;
        const r = resolveAppearanceToMesh(vfs, named);
        if (r.skip || r.skeletal || r.particle) return;
        const single = r.parts.length === 1 && !r.parts[0].transform && !r.effects?.length && !r.parts[0].hardpoints?.length;
        list.push({ path: single ? r.parts[0].mesh : r.appearance, opts: { ...opts, ...(levels ? { lods: r.appearance } : {}) } });
      };
      // A vehicle's source says which appearance it is the body of, after its own.
      from((row?.source ?? row?.appearance)?.replace(/ \(.*$/, ''), !!row?.lods);
      const node = String(json.nodes?.[json.scenes?.[json.scene ?? 0]?.nodes?.[0]]?.name ?? '');
      for (const named of [`appearance/mesh/${node}.msh`, ...['apt', 'lod', 'cmp', 'pob'].map((x) => `appearance/${basename(file).replace(/\.glb$/i, '')}.${x}`)]) from(named, false);
      return list;
    };
    const total = { packs: 0, models: 0, old: 0, made: 0, refused: [], strays: [], skinned: [] };
    const t0 = Date.now();
    for (const pack of readdirSync(root).sort()) {
      if (only && !only.has(pack)) continue;
      const packDir = join(root, pack);
      const manifest = recordAt(join(packDir, 'manifest.json'));
      if (!manifest || (!flags.has('--again') && !surfacesBehind(manifest, MATERIAL_FORMAT))) continue;
      const stood = statSync(join(packDir, 'manifest.json'));
      const t1 = Date.now();
      let c;
      try {
        c = redoSurfaces(packDir, { kindOf, sourcesOf, convert: (path, to, opts) => convertOne(vfs, path, to, opts).lods, dryRun: dry });
        if (c.made && manifest.madeLods) madeLodsForPack(packDir);
        // The rooms' furniture and the objects' effects are asked for again when a pack's manifest is newer than they are, and what
        // they read of it is as it was: it keeps its time. What is made of the models themselves goes by the stamp.
        if (!dry) utimesSync(join(packDir, 'manifest.json'), stood.atime, stood.mtime);
      } catch (err) {
        console.log(`  ${pack}: failed (${err.message})${isHeld(err) ? ': a file is held open; stop the dev server and run it again' : ''}`);
        process.exitCode = 1;
        continue;
      }
      total.packs++;
      for (const k of ['models', 'old', 'made']) total[k] += c[k];
      for (const k of ['refused', 'strays']) total[k].push(...c[k].map(([f, why]) => `${pack}/${f} (${why})`));
      total.skinned.push(...c.skinned.map((f) => `${pack}/${f}`));
      if (c.old) console.log(`  ${pack}: ${c.old} of ${c.models} models (${c.kinds.layers} with pictures laid over a surface, ${c.kinds.glass} with glass cut out, ${c.kinds.detail} with a detail map of another set)${dry ? '' : `, ${c.made} converted again; ${((Date.now() - t1) / 1000).toFixed(1)}s`}`);
    }
    if (total.skinned.length) console.log(`  ${total.skinned.length} are made from a skeleton, which only their pack's own command does: ${total.skinned.join(', ')}`);
    if (total.strays.length) console.log(`  ${total.strays.length} files that nothing of their pack names were left as they were: ${total.strays.map((s) => s.replace(/ \(.*$/, '')).join(', ')}`);
    if (total.refused.length) {
      console.log(`  ${total.refused.length} left as they were: ${total.refused.join('; ')}`);
      console.log("  a file another program holds open is done by the next run, the dev server stopped; one that is another model now, by the command that wrote its pack (a world's snapshot, the gallery, the props)");
      process.exitCode = 1;
    }
    console.log(`surfaces: ${total.packs} packs looked at, ${dry ? `${total.old} of ${total.models} models to convert again (a dry run: nothing written)` : `${total.made} of ${total.models} models converted again`} in ${((Date.now() - t0) / 1000).toFixed(1)}s${dry || !total.made ? '' : '; pack-pictures and scenes come after it'}`);
    vfs.close();
    break;
  }

  case 'lods': {
    // <out-dir> [--only=<pack>,...] [--dry-run]: lower levels of detail for every placed model and plant the client gave
    // none (`tools/swg/madelods.mjs`), in every pack the snapshot or the gallery stamped with the client's own levels. It
    // opens no archive -- the models are the pack's -- so it takes no <swg-dir> and nothing about `--retail-only` applies
    // (it is taken and said, since a script may hand it to every command). It writes each model it gives levels to beside
    // itself and renames it over its name, and each pack's manifest last, with the stamp `status` asks by.
    if (!pos[1]) usage();
    const { MADE_LOD, MADE_LOD_FORMAT, loadSimplifier, madeLodsForPack, madeLodsPack } = await import('./madelods.mjs');
    await loadSimplifier();
    const root = pos[1];
    const dry = flags.has('--dry-run');
    const only = options.only ? new Set(String(options.only).split(',').map((s) => s.trim()).filter(Boolean)) : null;
    if (flags.has('--retail-only')) console.log('lods: reads no archive, so --retail-only changes nothing');
    console.log(`lods: levels at ${MADE_LOD.ratios.map((r) => `1/${Math.round(1 / r)}`).join(', ')} of the triangles, each kept while its error is under ${MADE_LOD.maxError} of the model's size and it has at most ${MADE_LOD.keepShare} of the level before's triangles; models under ${MADE_LOD.minTris} triangles get none; switches where the error is ${MADE_LOD.pixels} pixel of ${MADE_LOD.rows} rows at ${MADE_LOD.fovDeg} degrees (format ${MADE_LOD_FORMAT})${dry ? '; a dry run, nothing written' : ''}`);
    const total = { packs: 0, made: 0, levels: 0, none: 0, refused: 0, own: 0, already: 0, restored: 0, before: 0, after: 0, why: {} };
    for (const pack of readdirSync(root).sort()) {
      if (only && !only.has(pack)) continue;
      const packDir = join(root, pack);
      const mf = join(packDir, 'manifest.json');
      if (!existsSync(mf)) continue;
      let manifest;
      try {
        manifest = JSON.parse(readFileSync(mf, 'utf8'));
      } catch {
        console.log(`  ${pack}: its manifest cannot be read; left alone`);
        continue;
      }
      if (!madeLodsPack(manifest)) continue;
      let c;
      try {
        c = madeLodsForPack(packDir, { dryRun: dry });
      } catch (err) {
        console.log(`  ${pack}: failed (${err.message})${err.code === 'EPERM' || err.code === 'EBUSY' ? ': a file is held open; stop the dev server and run it again' : ''}`);
        process.exitCode = 1;
        continue;
      }
      total.packs++;
      for (const k of ['made', 'levels', 'none', 'refused', 'own', 'already', 'restored']) total[k] += c[k];
      total.before += c.trisBefore;
      total.after += c.trisAfter;
      for (const [k, v] of Object.entries(c.why)) total.why[k] = (total.why[k] ?? 0) + v;
      const whys = Object.entries(c.why).map(([k, v]) => `${v} ${k}`).join(', ');
      console.log(`  ${pack}: ${c.made} models given ${c.levels} levels${c.already ? `, ${c.already} already` : ''}${c.restored ? `, ${c.restored} made again` : ''}, ${c.own} with the client's own, ${c.none + c.refused} given none${whys ? ` (${whys})` : ''}; ${c.trisBefore} triangles of those looked at come to ${c.trisAfter} at their lowest; ${(c.ms / 1000).toFixed(1)}s`);
    }
    console.log(`lods: ${total.packs} packs, ${total.made} models given ${total.levels} levels${total.already ? `, ${total.already} already had theirs` : ''}, ${total.own} with the client's own, ${total.none + total.refused} given none; ${total.before} triangles looked at come to ${total.after} at their lowest${dry ? ' (a dry run: nothing written)' : ''}`);
    break;
  }
  case 'pack-pictures': {
    // <swg-dir> <out-dir> [--world=<world>,...] [--cores=<n>]: the pictures every converted model wears made ready for the
    // graphics card, in place (`tools/swg/packpictures.mjs`): every pack there is, or one world's own and the furniture and doors
    // it wears. The last step of a conversion, after everything that writes a model. It may be stopped and run again.
    if (!pos[2]) usage();
    const root = pos[2];
    const worlds = flags.has('--world') ? String(options.world ?? '').split(',').map((s) => s.trim()).filter(Boolean) : null;
    const missing = worlds?.filter((w) => !existsSync(join(root, w, 'manifest.json'))) ?? [];
    if (!existsSync(root) || missing.length || worlds?.length === 0) {
      console.log(!existsSync(root) ? `pack-pictures: there is no ${root}` : missing.length ? `pack-pictures: ${missing.join(', ')}: no such pack under ${root}` : 'pack-pictures: --world= names no world; leave it out for all of them');
      process.exitCode = 1;
      break;
    }
    const { STAYS, packPictures } = await import('./packpictures.mjs');
    const vfs = mount(pos[1]);
    try {
      const c = await packPictures(root, worlds, vfs, { cores: options.cores ? Number(options.cores) : undefined, log: (line) => console.log(`pack-pictures: ${line}`) });
      const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
      const names = (on, most) => `${on.slice(0, most).join(', ')}${on.length > most ? `, and ${on.length - most} more` : ''}`;
      for (const [k, n] of Object.entries(c.kinds).sort()) console.log(`  ${k}: ${n.pictures} pictures, ${(n.points / 1e6).toFixed(1)} million points, ${mb(n.png)} as PNG, ${mb(n.bytes)} packed`);
      for (const [k, l] of Object.entries(c.left)) console.log(`  ${l.n} pictures left as they are: ${k} (${names(l.on, 6)})`);
      for (const [i, n] of c.stays.entries()) if (n) console.log(`  ${n} pictures beside the models stay as they are, ${STAYS[i].kind}: read by ${STAYS[i].reader}`);
      if (c.unnamed.length) console.log(`  ${c.unnamed.length} pictures beside the models are of a kind this step has no name for, and stay as they are: ${names(c.unnamed, 4)}`);
      // Each refused one by its name: nothing else tells which it is, and `status` asks for the step while there is one.
      for (const [k, l] of Object.entries(c.why)) console.log(`  ${l.n} models left as they are: ${k} (${names(l.on, 20)})`);
      if (c.unwritten.length) console.log(`  the record of ${names(c.unwritten, 20)} would not be written, another program having it open: run this again, which writes it`);
      if (c.inward.length) console.log(`  ${c.inward.length} normal maps with points that face into the surface, laid along it: ${c.inward.map((p) => `${p.points} of ${p.of} on ${p.on}`).join(', ')}`);
      if (c.made) console.log(`  ${c.made} pictures written (${c.passed} in the client's own blocks), ${c.again} worn again; on the card ${mb(c.card)}, which unpacked is ${mb((c.plain * 4) / 3)}`);
      console.log(`pack-pictures: ${c.packed} models packed, ${c.already} already${c.refused ? `, ${c.refused} refused` : ''}; ${mb(c.was)} of models is ${mb(c.now)}; ${(c.ms / 1000).toFixed(0)} s${c.cores ? ` on ${c.cores} cores, ${(c.cpuMs / 1000).toFixed(0)} s of their time` : ''}`);
      if (c.refused || c.unwritten.length) process.exitCode = 1;
    } catch (err) {
      console.log(`pack-pictures: stopped (${err.message})${isHeld(err) ? ': one model after another could not be written; stop the dev server, see that the folder is not read only, and run it again' : ''}`);
      process.exitCode = 1;
    } finally {
      vfs.close();
    }
    break;
  }
  case 'navgrid': {
    // <planet>|all <out-dir> [--cell=2] [--skip-existing]: the outdoor walkability grid, baked from
    // a pack that is already converted. It opens no archive at all -- the terrain template, the
    // building terrain layers, the placements and the models' own triangles are all in the pack --
    // so it takes no <swg-dir> and nothing about `--retail-only` applies to it.
    if (!pos[2]) usage();
    // A copy of yours (the race drawer's fourth wave) is baked from its source's pack under its own key into a folder of its
    // own (`gridCopies`): its source's grid is never touched. Each target: the key, the pack read, the folder written.
    const copies = gridCopies(pos[2]);
    const copyOf = (id) => copies.find((c) => c.id === id) ?? null;
    const targets = pos[1] === 'all'
      ? [...GAME_PLANETS.filter((p) => existsSync(join(pos[2], p, 'layout.json'))).map((p) => [p, join(pos[2], p), join(pos[2], p)]), ...copies.filter((c) => existsSync(join(c.packDir, 'layout.json'))).map((c) => [c.id, c.packDir, c.outDir])]
      : [copyOf(pos[1]) ? [pos[1], copyOf(pos[1]).packDir, copyOf(pos[1]).outDir] : [pos[1], join(pos[2], pos[1]), join(pos[2], pos[1])]];
    if (!targets.length) console.log(`no planet packs under ${pos[2]} yet; run snapshot first`);
    const cell = options.cell ? Number(options.cell) : undefined;
    // The angle the grid calls climbable. The default is 45, which is what a catalogue mobile --
    // a dynamic body, not a character controller -- was measured to climb at a walk; the player's
    // own controller and every fighter climb 55, so the grid is cut to the body that can do least.
    // `SLOPE_CLIMB_DEGREES` in navgrid.mjs carries the whole of the owner's reasoning.
    const slope = options.slope ? Number(options.slope) : undefined;
    // The owner's shared walk-through file (src/world/walkThrough.ts), read once: what every world's bake leaves out.
    const walkThrough = walkThroughTemplates();
    let built = 0;
    for (const [planet, packDir, outDir] of targets) {
      if (!existsSync(join(packDir, 'layout.json'))) {
        console.log(`${planet}: no layout.json under ${packDir}; run snapshot first`);
        continue;
      }
      // `--skip-existing` resumes a run that stopped, so what it must skip is a world that is
      // really **done**, not one that merely has a file. A grid of an older version is one the
      // game does not read at all, and a grid baked at another angle is a different grid; skipping
      // either leaves the tree looking converted and the game with no pathing on that world, with
      // `status` in the same session asking for the very bake this just declined to do.
      if (flags.has('--skip-existing')) {
        // Read here rather than through `packStatus`'s own reader, which is local to it: this path
        // named that one and threw on its first world until the 45-degree re-bake was the first run
        // ever to take it. A file that will not parse is a bake to do again, as it is there.
        let there = null;
        try {
          there = existsSync(join(outDir, 'nav.json')) ? JSON.parse(readFileSync(join(outDir, 'nav.json'), 'utf8')) : null;
        } catch {
          there = null;
        }
        const want = slope ?? SLOPE_CLIMB_DEGREES;
        const rules = Number(there?.rules ?? 1);
        // What it was baked from, by the rule `status` asks (finalnames.mjs `gridLayoutStale`): a grid of another
        // layout, or one with no key beside a world converted with SOE's final files, is not done.
        let manifest = null;
        try {
          manifest = there && existsSync(join(packDir, 'manifest.json')) ? JSON.parse(readFileSync(join(packDir, 'manifest.json'), 'utf8')) : null;
        } catch {
          manifest = null;
        }
        // The world's committed edit files (navgrid.mjs `gridEditsOf`), which the key folds in as status asks it.
        const stale = there ? gridLayoutStale(there, packDir, manifest, walkThrough, gridEditsOf(planet, undefined, packDir)) : null;
        if (there && there.version === NAV_GRID_VERSION && there.nx && Number(there.slopeDegrees) === Number(want) && rules >= NAV_BAKE_RULES && !stale) {
          console.log(`${planet}: nav.json is there already, version ${there.version} at ${there.slopeDegrees} degrees`);
          continue;
        }
        if (there) {
          const why = there.version !== NAV_GRID_VERSION
            ? `is version ${there.version}, which this build does not read`
            : Number(there.slopeDegrees) !== Number(want)
              ? `is at ${there.slopeDegrees} degrees, not ${want}`
              : rules < NAV_BAKE_RULES
                ? `is baked by rules ${rules}, not ${NAV_BAKE_RULES}`
                : stale ?? 'has no grid in it';
          console.log(`${planet}: re-baking: the nav.json there ${why}`);
        }
      }
      try {
        // What it is baked from, taken before the bake reads it, so `status` can ask again when either moves: the layout,
        // its terrain and the shared walk-through file's rows that reach the world, the very set the bake leaves out.
        // And the world's committed edit files (Map-maker II's fifth wave: its heights, its water and its world and story
        // placements, `gridEditsOf`), read once and handed to both, so the key names the very files the bake read.
        // With the pack's folder, so the key also names any solid row's model this install does not hold yet (`absent`).
        const edits = gridEditsOf(planet, undefined, packDir);
        const layoutKey = layoutKeyOf(packDir, walkThrough, edits);
        const grid = await buildNavGrid(packDir, { cell, slope, walkThrough, edits, log: (line) => console.log(line) });
        if (layoutKey) grid.header.layoutKey = layoutKey;
        if (outDir !== packDir) mkdirSync(outDir, { recursive: true });
        const out = writeNavGrid(outDir, grid);
        const stats = out.stats;
        console.log(`  blocked before the body's ${stats.margin} m margin: slope ${stats.slope}, objects ${stats.objects}, water ${stats.water}; after it ${stats.blocked} (${((100 * stats.blocked) / (out.nx * out.nz)).toFixed(2)}%), plus ${stats.indoor} cells inside ${stats.buildings} portal buildings, which the rooms' own pathing has, and ${stats.opened} cells over rooms under the ground left open`);
        console.log(`  the largest walkable region holds ${out.regions[0] ? out.regions[0].km2 : 0} km^2; ${out.regions.length} are ranked and ${out.otherRegions} more are smaller still`);
        // How much room this world has to stand a route off anything, which is the whole of what
        // the clearance plane is for: a world whose walkable ground is nearly all at the cap can
        // buy a berth almost everywhere, and one that is mostly one and two cannot.
        const walkable = stats.clearance.slice(1).reduce((a, b) => a + b, 0);
        const roomy = stats.clearance[stats.clearance.length - 1];
        console.log(`  clearance: ${((100 * roomy) / Math.max(1, walkable)).toFixed(1)}% of the walkable ground stands ${out.clearMax} cells or more off anything, at ${(100 * stats.clearance[1]) / Math.max(1, walkable) < 0.05 ? '<0.1' : ((100 * stats.clearance[1]) / Math.max(1, walkable)).toFixed(1)}% hard against it`);
        console.log(`${planet}: ${(out.packedBytes / 1e6).toFixed(2)} MB -> ${join(outDir, 'nav.bin')} in ${stats.seconds} s`);
        built++;
      } catch (err) {
        console.log(`${planet}: ${err.message}`);
      }
    }
    console.log(`${built} worlds baked`);
    break;
  }

  case 'audit': {
    // <swg-dir> <out-dir> [planet]: everything the archives place on each converted planet against what its pack holds
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    const planets = pos[3] && !pos[3].startsWith('--') ? [pos[3]] : GAME_PLANETS.filter((p) => existsSync(join(pos[2], p, 'layout.json')));
    // Everything printed also goes to <out-dir>/audit.txt, for sharing.
    const lines = [];
    const log = (line) => {
      console.log(line);
      lines.push(line);
    };
    log(`audit of ${pos[2]} on ${new Date().toISOString()}; ${vfs.summary}${flags.has('--retail-only') ? ' (retail only)' : ''}${flags.has('--events') ? ', event areas included' : ''}`);
    for (const planet of planets) {
      const packDir = join(pos[2], planet);
      const layout = JSON.parse(readFileSync(join(packDir, 'layout.json'), 'utf8'));
      const manifest = existsSync(join(packDir, 'manifest.json')) ? JSON.parse(readFileSync(join(packDir, 'manifest.json'), 'utf8')) : { categories: {} };
      const models = new Map((manifest.categories?.layout ?? []).map((m) => [m.id, m]));
      let entries;
      try {
        const loaded = loadPlanetObjects(vfs, planet);
        entries = loaded.entries.map((e) => ({ template: loaded.snap.templates[e.node.templateIndex], e }));
      } catch (err) {
        log(`${planet}: ${err.message}`);
        continue;
      }
      const placed = new Map();
      for (const o of layout.objects) placed.set(o.template, (placed.get(o.template) ?? 0) + 1);
      const inArchives = new Map();
      for (const { template, e } of entries) {
        const h = inArchives.get(template) ?? { count: 0, example: e };
        h.count++;
        inArchives.set(template, h);
      }
      const cache = new Map();
      const missing = [];
      let missingObjects = 0;
      for (const [template, h] of inArchives) {
        const have = placed.get(template) ?? 0;
        if (have >= h.count) continue;
        const r = resolveTemplateMesh(vfs, template, cache);
        const reason = r.skip ? r.skip : r.skeletal ? (/^object\/(mobile|creature)\//i.test(template) ? 'creature or NPC (server spawns it)' : 'skeletal prop: reconvert to bake it') : r.particle ? 'particle effect: reconvert to add it' : 'converted, but the pack lacks it (radius filter, or an older conversion)';
        missing.push({ template, want: h.count, have, reason, at: h.example.world?.pos });
        missingObjects += h.count - have;
      }
      const glbMissing = [...models.values()].filter((m) => !existsSync(join(packDir, m.file))).map((m) => m.id);
      const noModel = layout.objects.filter((o) => !models.has(o.model)).length;
      log(`${planet}: archives place ${entries.length} objects, pack has ${layout.objects.length}; ${missingObjects} not in the pack across ${missing.length} templates${noModel ? `; ${noModel} placed objects name a model the manifest lacks` : ''}${glbMissing.length ? `; ${glbMissing.length} manifest models have no file: ${glbMissing.slice(0, 5).join(', ')}` : ''}`);
      const byReason = new Map();
      for (const m of missing) byReason.set(m.reason, (byReason.get(m.reason) ?? 0) + (m.want - m.have));
      for (const [reason, n] of [...byReason].sort((a, b) => b[1] - a[1])) log(`  ${String(n).padStart(6)}  ${reason}`);
      const limit = Number(options.limit ?? 60);
      for (const m of missing.sort((a, b) => b.want - b.have - (a.want - a.have)).slice(0, limit)) log(`    ${m.want - m.have} of ${m.want} missing  ${m.template}  (${m.reason})${m.at ? ` e.g. ${m.at[0].toFixed(0)},${m.at[2].toFixed(0)}` : ''}`);
      log('');
    }
    writeFileSync(join(pos[2], 'audit.txt'), lines.join('\n') + '\n');
    console.log(`written to ${join(pos[2], 'audit.txt')}`);
    break;
  }

  case 'extras': {
    // <swg-dir>: what the archives outside the retail manifests add or replace, by category, without converting any of it
    if (!pos[1]) usage();
    const dir = pos[1];
    const isRetail = (f) => isRetailByName(f, statSync(join(dir, f)).size) !== null;
    const all = openVfs(dir, { log: () => {} });
    const retail = openVfs(dir, { filter: isRetail, log: () => {} });
    const extra = all.archives.map((a) => basename(a.path)).filter((f) => !isRetail(f));
    console.log(`archives outside the retail manifests: ${extra.length ? extra.join(', ') : 'none'}`);
    const category = (name) => {
      if (name.startsWith('snapshot/')) return 'world snapshots';
      if (name.startsWith('datatables/buildout/')) return 'buildout tables';
      if (/^terrain\/.*\.(trn|lay|tga)$/.test(name)) return 'terrain rules, building layers and heightmaps';
      if (name.startsWith('terrain/environment/') || name.startsWith('datatables/environment/')) return 'sky and environment';
      if (name.startsWith('datatables/clientregion/') || /^string\/en\/.*region/.test(name)) return 'named regions';
      if (name.startsWith('object/')) return 'object templates';
      if (name.startsWith('appearance/')) return 'appearances (meshes, portals, skeletons, animations)';
      if (name.startsWith('texture/')) return 'textures';
      if (name.startsWith('shader/') || name.startsWith('effect/')) return 'shaders and effects';
      if (name.startsWith('datatables/')) return 'other datatables';
      if (name.startsWith('string/')) return 'strings';
      if (name.startsWith('ui/')) return 'user interface';
      if (name.startsWith('sound/') || name.startsWith('music/')) return 'sound and music';
      return 'other';
    };
    const detail = new Set(['world snapshots', 'buildout tables', 'terrain rules, building layers and heightmaps', 'sky and environment', 'named regions']);
    const groups = new Map();
    for (const name of all.list()) {
      const st = all.stat(name);
      if (!st || isRetail(basename(st.archive))) continue;
      const cat = category(name);
      const g = groups.get(cat) ?? { added: [], replaced: [] };
      (retail.has(name) ? g.replaced : g.added).push(`${name} (${basename(st.archive)})`);
      groups.set(cat, g);
    }
    const order = [...groups.entries()].sort((a, b) => b[1].added.length + b[1].replaced.length - (a[1].added.length + a[1].replaced.length));
    for (const [cat, g] of order) {
      console.log(`\n${cat}: ${g.added.length} new, ${g.replaced.length} replacing retail files`);
      const show = (label, list) => {
        if (!list.length) return;
        const limit = detail.has(cat) ? list.length : 12;
        console.log(`  ${label}:`);
        for (const n of list.slice(0, limit)) console.log(`    ${n}`);
        if (list.length > limit) console.log(`    ... and ${list.length - limit} more`);
      };
      show('replaced', g.replaced);
      show('new', g.added);
    }
    break;
  }

  case 'sounds': {
    // <swg-dir> <out-dir> [planet|all]: the sound bank. Every sound template the game may play (all but the
    // background music and the instrument parts, plus the music the world places in a room), the
    // samples they name copied as they are, the client data that says which sound belongs to which
    // event, and the tables that put a sound in a room, on a door, on a melee or ranged weapon, on a
    // ship's power and its flyby, and under a foot. --only=<text> converts just the templates whose
    // path holds that text and --no-samples writes the JSON without the audio, both for quick checks.
    if (!pos[2]) usage();
    const vfs = mount(pos[1]);
    mkdirSync(pos[2], { recursive: true });
    // Jedi Academy first, so a wrong path is found before the long work: its saber hums, the files
    // its animation events name, and the frames those events mark.
    const jkaSounds = options.jka ? convertJkaSounds(options.jka, pos[2], { log: console.log }) : null;
    convertSounds(vfs, pos[2], { only: options.only ?? null, samples: !flags.has('--no-samples'), log: console.log, late: lateStampOf(vfs, 'sounds') });
    // When each of the game's own animations marks a footstep, a voice or a blow landing, which
    // animation each species' clips play, and which client data each body reads its events from.
    convertClipEvents(vfs, pos[2], { jka: jkaSounds, log: console.log });
    // What a ship, a ship part and a vehicle sound like: the engine loop the fitted engine part
    // carries, the booster, a hull's own thrusters and the sound it blows up with, and every
    // vehicle's idle, run and water sounds, each joined to the client data that speaks for it.
    convertShipSounds(vfs, pos[2], { log: console.log, late: lateStampOf(vfs, 'sounds') });
    // A planet argument (or `all`) also writes where that planet's sounds are: the emitters its
    // world places, the room beds of the buildings it places, and what is underfoot on each of them.
    // A name that is not a planet is a typo, not a planet with nothing in it, so it says so.
    if (pos[3] && pos[3] !== 'all' && !GAME_PLANETS.includes(pos[3])) usage();
    if (pos[3]) convertSoundPlaces(vfs, pos[2], { planets: pos[3] === 'all' ? GAME_PLANETS : [pos[3]], log: console.log, late: lateStampOf(vfs, 'sounds') });
    break;
  }

  case 'convert': {
    // [out-dir] [--swg=<dir>] [--jka=<dir>] [--only=<command>,...] [--jobs=N] [--dry-run] [--yes]:
    // the whole conversion, in one command. Nothing here holds the list of conversions and nothing
    // here decides an order: `status` says what is missing, convertPlan.mjs says what may run beside
    // what, convertRun.mjs runs those steps as children of this node, and convertDrive.mjs joins the
    // three and asks `status` again until it asks for nothing -- the same driver the launcher's own
    // Convert runs, so the two cannot drift apart. This is a way in, not a way out: every command
    // below still runs on its own exactly as it did, and this one only ever starts those same commands.
    const outDir = resolve(pos[1] ?? 'assets-private');
    // What `--jobs=` comes to is the runner's own `jobsFor`, and nobody else's: the launcher hands in
    // whatever its settings hold and this hands in whatever was typed, so `--jobs=0`, `--jobs=lots` and
    // `--jobs=64` mean one thing in both. Said out loud when what was asked for is not what is used.
    const jobsAsked = options.jobs === undefined ? null : options.jobs;
    const only = options.only ? options.only.split(',').map((s) => s.trim()).filter(Boolean) : null;
    // A name that is no command of this converter's would otherwise be a run that does nothing and
    // calls itself finished. The list is read from this file's own usage lines, which is the list
    // `usage()` prints, so a command added later needs nothing done here.
    if (only) {
      const known = readFileSync(new URL(import.meta.url))
        .toString()
        .split('\n')
        .map((l) => /^\/\/\s+node tools\/swg\/cli\.mjs (\S+)/.exec(l))
        .filter(Boolean)
        .map((m) => m[1]);
      const wrong = only.filter((c) => !known.includes(c));
      if (wrong.length) {
        console.error(`--only= does not know ${wrong.join(', ')}. The commands are: ${known.join(', ')}`);
        process.exit(1);
      }
    }
    const dryRun = flags.has('--dry-run');
    // Nothing is asked when there is nobody to answer: a script, a launcher or anything else whose
    // input is not a console is told what is wrong rather than left waiting at a prompt for ever.
    const quiet = flags.has('--yes') || !process.stdin.isTTY;
    // The driver reads this machine and starts children, and every step it starts is another run of
    // this very file: it is loaded only when convert is asked for, so no other command, and none of
    // those children, carries any of it.
    let driver;
    let plan;
    try {
      driver = await import('./convertDrive.mjs');
      plan = await driver.loadPlan();
    } catch (err) {
      console.error(`convert needs tools/swg/convertDrive.mjs, convertPlan.mjs and convertRun.mjs, and this checkout has not got all three (${err.message}).`);
      console.error('Every command still runs on its own; the list is in README.md under "Converting your own SWG install".');
      process.exit(1);
    }

    const askLine = async (question) => {
      const { createInterface } = await import('node:readline');
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      try {
        return String(await new Promise((res) => rl.question(question, res))).trim();
      } finally {
        rl.close();
      }
    };
    // Where the two installs are: what the command line named, else .env, else what Windows itself
    // records, else the usual places. Nothing is ever taken on trust: every candidate is checked, and
    // when none is right the search itself is printed rather than a guess being made quietly.
    let found = plan.findInstalls({ swg: options.swg ?? null, jka: options.jka ?? null });
    while (!found.swg.ok) {
      console.error(found.swg.sentence);
      for (const where of found.searched) console.error(`  looked: ${where}`);
      if (quiet) process.exit(1);
      const typed = await askLine("The folder holding the client's .tre archives (blank to give up): ");
      if (!typed) process.exit(1);
      found = plan.findInstalls({ swg: typed, jka: options.jka ?? null });
    }
    console.log(`Star Wars Galaxies: ${found.swg.path}${found.swg.from ? ` (${found.swg.from})` : ''}`);
    console.log(found.jka.ok ? `Jedi Academy: ${found.jka.path}${found.jka.from ? ` (${found.jka.from})` : ''}` : `Jedi Academy: ${found.jka.sentence}`);
    console.log(`Converted content: ${outDir}`);
    const atOnce = driver.jobsFor(jobsAsked);
    if (jobsAsked !== null && String(atOnce) !== String(jobsAsked).trim()) {
      console.log(`--jobs=${jobsAsked} is not a number of steps this machine can run at once; ${atOnce} at once instead.`);
    }
    if (!dryRun && !quiet) {
      const answer = await askLine('Convert now? A first full run takes hours and about 14 GB. [Y/n] ');
      if (/^n/i.test(answer)) process.exit(0);
    }

    const { fileURLToPath } = await import('node:url');
    // One moving display for the whole run rather than ten children shouting at once: while it is
    // drawing it is the only thing that writes to the screen, and every child's own output is in its
    // own file. On anything that is not a terminal it prints a line as each step starts and ends
    // instead, so a piped run reads as a log rather than as a screenful of cursor moves.
    let display = null;
    const show = (line) => {
      if (!display || !process.stdout.isTTY) console.log(line);
    };
    // Ctrl+C stops cleanly: the driver kills whatever is running and says what was finished and what
    // was not, and running convert again carries on from what status says is left. A second press is
    // the ordinary way out, for a child that will not go -- and it stops the display first, since the
    // display hides the cursor while it draws and only its own stop puts it back.
    const stopper = new AbortController();
    let presses = 0;
    const onInterrupt = () => {
      presses++;
      if (presses > 1) {
        if (display) display.stop();
        process.exit(130);
      }
      console.log('\nstopping: what is running is being stopped; run convert again to carry on');
      stopper.abort();
    };
    process.on('SIGINT', onInterrupt);
    let summary;
    try {
      summary = await driver.runConvert({
        cli: fileURLToPath(import.meta.url),
        plan,
        out: outDir,
        swg: found.swg.path,
        jka: found.jka.ok ? found.jka.path : '',
        jobs: jobsAsked,
        only,
        dryRun,
        signal: stopper.signal,
        onPass: ({ state }) => {
          display = driver.startDisplay(state);
        },
        onEvent: (e) => {
          if (display) display.event(e);
          switch (e.kind) {
            case 'status':
              show(e.done ? 'nothing is missing' : `${e.steps} thing${e.steps === 1 ? ' is' : 's are'} missing${e.seeded ? `, ${e.seeded} of them work status has no way of asking for` : ''}`);
              break;
            case 'pass':
              show(`${e.steps.length} step${e.steps.length === 1 ? '' : 's'} to run, up to ${e.jobs} at once; logs in ${e.logDir}`);
              for (const p of e.problems) show(`  ${p}`);
              break;
            // Nothing is said here about a step starting, ending or being passed over: the display says
            // it, in whichever of its two ways this screen wants, and the summary says it again at the
            // end. Said here as well it would be said twice on anything that is not a terminal.
            case 'note':
              show(e.line);
              break;
            case 'pass-end':
              if (display) display.stop();
              display = null;
              break;
            default:
              break;
          }
        },
      });
    } catch (err) {
      if (display) display.stop();
      console.error(`the conversion could not go on: ${err.message}`);
      process.exitCode = 1;
      break;
    } finally {
      process.off('SIGINT', onInterrupt);
    }
    console.log('');
    for (const line of summary.lines) console.log(line);
    if (!summary.ok) process.exitCode = 1;
    break;
  }

  case 'status': {
    // <out-dir>: what the converted packs hold, and the command that fills each gap. Needs no archives.
    if (!pos[1]) usage();
    if (flags.has('--json')) {
      // The same report for a program (the launcher): the steps still to run, in order, each with its
      // arguments split and its reasons, and the report's own lines beside them. The folder is resolved
      // so every path in a step begins with exactly the text the steps are split around.
      const dir = resolve(pos[1]);
      const lines = [];
      const keep = console.log;
      console.log = (...a) => lines.push(a.map(String).join(' '));
      let todo;
      try {
        todo = packStatus(dir);
      } finally {
        console.log = keep;
      }
      process.stdout.write(`${JSON.stringify(statusJson(todo, dir, lines), null, 2)}\n`);
      break;
    }
    packStatus(pos[1]);
    break;
  }

  case 'terrain-check': {
    if (!pos[1]) usage();
    await terrainCheck(pos[1], Number(options.limit ?? 30), { layers: args.includes('--layers'), at: options.at });
    break;
  }

  case 'batch': {
    const vfs = mount(pos[1]);
    const outDir = pos[2];
    const filter = pos[3] ?? 'appearance/mesh/';
    let ok = 0;
    const failures = [];
    for (const name of vfs.list(filter)) {
      if (!name.endsWith('.msh')) continue;
      const out = join(outDir, name.replace(/\.msh$/, '.glb'));
      try {
        convertOne(vfs, name, out);
        ok++;
      } catch (err) {
        failures.push(`${name}: ${err.message}`);
      }
    }
    console.log(`converted ${ok} meshes, ${failures.length} failed`);
    if (failures.length) {
      mkdirSync(outDir, { recursive: true });
      writeFileSync(join(outDir, 'failures.log'), failures.join('\n'));
      console.log(`see ${join(outDir, 'failures.log')}`);
    }
    break;
  }
  default:
    usage();
}
