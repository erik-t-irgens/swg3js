# The Death Star importer

Turns the owner's bought model of the second Death Star ("Death Star 2" by MetaBallStudios, CGTrader 4031414, Royalty Free)
into the game-ready model the game ships (`public/models/death-star-2/`). It is a developer's tool: players never run it and
never download anything for it. The folder it writes is committed and goes out with every build.

```
npm run deathstar -- import "<the folder of the bought files>"
```

Options: `--out <folder>` writes somewhere else (the tests and the proofs use it), `--textures=<folder>` names a folder of the
twelve maps already read out of `Textures.rar`, `--outside=<px>` and `--inside=<px>` the maps' sizes (1024 both to start, the owner's choice;
a power of two that divides the source's 8192 and 4096), `--quiet` prints the report alone.

It reads `DS2+OBJ.obj` and the maps (from `Textures/` beside it, or `Textures.rar` read into a folder of the system's temp
with Windows' own `C:\Windows\System32\tar.exe`, since the first `tar` on a Windows path is usually git's, which cannot read a
rar; the temp folder is deleted after). It never writes into the folder it reads and copies no bought file anywhere. **The
bought files themselves (the FBX, the OBJ, the C4D, the 8K maps, the zip, the rar) never go into the repository**: only our
own converted form does, as with the Mixamo pack.

## What it writes

- `death-star-2.glb`: the two meshes (`outside`, the shell, and `inside`, the structure within) at radius 1 (the source's 100),
  quads split, each corner one vertex for each distinct position, coordinate and normal, the coordinates glTF's (v from the
  picture's top), and two materials naming the maps beside it by file, so the GLB opens in any glTF viewer. Its scene's extras
  carry the game's numbers: the dish's middle and the unbuilt side's middle (unit directions in the model's axes), the share of
  the sphere left unbuilt, and the cover picture's name.
- `outside-*.png` and `inside-*.png`: each surface's colour (sRGB, its alpha the share of the texel that is built), normal
  map, surface (glTF's metal-rough: green the roughness, blue the metal; the shell's metal is nought everywhere, so its
  picture is the roughness alone and its material's metal factor 0) and lamps.
- `shell-cover.png`: the shell's opacity laid out by direction from the middle, 512 by 256 (longitude `atan2(x, z)` across from
  -180 degrees, latitude from the north pole down), which the inside's shadow reads.
- `CREDITS.md`: the model, its maker, the listing, the licence, the purchase, what was done to it and the SHA-256 of every file
  read. A release carries it beside the model: the launcher's pack takes a `CREDITS.md` under `models/<model>/` and refuses
  any other `.md` (`MODEL_CREDITS` in `tools/launcher/pack.mjs`).

Same files in, same bytes out: nothing of the clock, every number by a fixed rule.

## What it works out

- **The maps shrunk**: the colour averaged in linear light, weighed by how much of each texel is built (so the cut's edge keeps
  the hull's colour, not whatever lies under a hole); the opacity averaged plainly, so each texel holds exactly the share of
  its square that is built (what keeps the lattice at a distance: the GPU's mipmaps average it further, and the game blends by
  it rather than testing it); the lamps averaged in linear light (a lamp keeps its whole light spread over its block); the
  normals averaged as vectors and made unit again.
- **Which way the normal maps' green runs**: a true normal map is the slope of a height, whose two slopes' cross derivatives
  agree, and read the wrong way round they disagree by twice its mixed derivative; each texel votes for the reading whose curl
  there is clearly the smaller. This model's maps are DirectX's (5.3 million votes to 0.14 million on the shell, 6.9 to 1.3 on
  the inside, read at every second texel), so their green is turned to glTF's.
- **The winding**: each face's turn against its corners' normals (99.9% and 100% agree here).
- **The dish and the unbuilt side**: the dish's middle is the direction of the shell's corners sunk under 0.98 of its radius
  (21.6 degrees north, its bowl a tenth of the radius deep); the unbuilt side's middle the cut's share weighed by area over the
  cover picture (36.5% of the sphere is unbuilt). The game turns the model so its dish stands where SWG's stage 1 paints it.
- **The cover's gaps**: texels of the cover picture no triangle reaches take their neighbours' (1,746 of 131,072 on this shell,
  all in the three rows round each pole, where the triangles meeting the pole narrow to a point).
