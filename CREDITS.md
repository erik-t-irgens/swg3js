# Credits

Work by others the game's code is written from, and the pictures of others that ship with it. Nothing here is a game
asset; the game's assets are converted on each player's own machine and are never part of the code (see `README.md`).

## The sky's air (`src/sky/air/`)

The air (the GPU port's pass 2) is Sébastien Hillaire's method, "A Scalable and Production Ready Sky and Atmosphere
Rendering Technique" (Eurographics Symposium on Rendering, 2020), with the transmittance table laid out by Eric
Bruneton's mapping ("Precomputed Atmospheric Scattering", 2008, and its 2017 revision). Our code is written in our own
words from the method, as these two MIT-licensed ports carry it:

- **pmndrs/sky** (<https://github.com/pmndrs/sky>), MIT License, Copyright (c) 2026 Dennis Smolek.
- **webgpu-sky-atmosphere** (<https://github.com/JolifantoBambla/webgpu-sky-atmosphere>), MIT License,
  Copyright (c) 2024 Lukas Herzberger.

Both are offered under the MIT License:

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
> documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
> rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
> persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
> Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
> WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
> COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
> OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

The physical constants of Earth's air the record starts from (Rayleigh, Mie and ozone coefficients, scale heights) are
the ones Hillaire's paper publishes.

## The high clouds' pictures (`public/clouds/high/`)

The high clouds are drawn from seven pictures of ice. Four of them (the plain wisps, the dense knots, the packed wisps
and the veil) are made from **"Sky" by Wolf**, and ship with the game with this credit. The other three (the fibres, the
hooks and the ripples) are this project's own. The same credit stands beside the pictures, in
`public/clouds/high/CREDITS.txt`.

## The big storm's shape (`public/clouds/storms/`)

Cloud shapes generated with **"Sky" by Wolf**: the large storm's tower, anvil and base, which the game draws in its own
light, noise and haze (`src/sky/clouds/cloudHero.ts`), and which ship with the game with this credit. Nothing of the tool
itself is part of it. The same credit stands beside the shape, in `public/clouds/storms/CREDITS.txt`, and in the file's
own header.

## The hologram display's lettering (`src/ui/holo/fonts/`)

Words are set in **Chakra Petch** (Copyright 2018 The Chakra Petch Project Authors,
<https://github.com/m4rc1e/Chakra-Petch>) and a race's numbers in **News Cycle** (Copyright (c) 2010-2011, Nathan Willis,
with Reserved Font Name "News Cycle"), both under the SIL Open Font License 1.1: `LICENSES/chakra-petch-OFL-1.1.txt` and
`LICENSES/news-cycle-OFL-1.1.txt`. They are the Latin sets as Fontsource packs them, unchanged.

The five hands of Aurebesh are by **AurekFonts**, each released into the public domain (CC0) by its author:
Aurebesh AF (Canon), Aurebesh Racer AF (Fast), Droidobesh Depot (Vamplify and AurekFonts), Mando AF and Outer Rim AF.
