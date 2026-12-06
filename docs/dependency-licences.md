# Dependency licences: first pass

A first pass before handover, not a legal review. It answers three questions: what the licences
actually are, whether anything is copyleft or unclear, and whether anything obliges the owner to do
something he is not already doing. Read from the installed tree on 2026-12-06
(`package.json` and each package's own `package.json`), not from memory.

## What the site actually ships

| Package | Version | Licence |
| --- | --- | --- |
| react | 19.3.1 | MIT |
| react-dom | 19.3.1 | MIT |
| @supabase/supabase-js | 2.120.0 | MIT |
| chess.js | 1.4.0 | BSD-2-Clause |
| stockfish (Stockfish.js, lite single-threaded WASM) | 19.0.1 | **GPL-3.0** |

Development and build only, not shipped in the bundle: vite (MIT), typescript (Apache-2.0),
@vitejs/plugin-react (MIT), @electric-sql/pglite (Apache-2.0), @playwright/test and playwright-core
(Apache-2.0), @types/* (MIT).

## The whole installed tree, by licence

| Licence | Packages |
| --- | --- |
| MIT | 68 |
| Apache-2.0 | 6 |
| ISC | 5 |
| BSD-2-Clause, BSD-3-Clause, 0BSD | 1 each |
| CC-BY-4.0 | 1 (`caniuse-lite`, browser-support data used at build time, not shipped) |
| GPL-3.0 | 1 (`stockfish`) |

No package reports an unknown licence, no package carries a non-commercial or field-of-use
restriction, and nothing here requires a payment, a seat count or a registration.

## The one that matters: Stockfish is GPL-3.0

GPL-3.0 is copyleft. Distributing a work that is *based on* GPL code obliges the distributor to
release the whole combined work under GPL-3.0 and to offer its source. That is the obligation worth
being careful about, and it is the only copyleft dependency in the project.

What the project does today, which is the shape that keeps the engine separate:

- The engine files are copied from the npm package **unmodified** into `public/engine/` by
  `scripts/copy-engine.mjs`, and served as their own files (`/engine/stockfish.js`,
  `/engine/stockfish.wasm`). No engine code is compiled into the application's JavaScript bundle.
- The full licence text ships with them at `/engine/COPYING.txt`, plus `/engine/NOTICE.txt` naming
  the upstream project, the exact release tag, and the fact that the files are unmodified.
- The application talks to the engine only through the UCI message interface in a browser Web
  Worker, and the corresponding source is the public upstream release the notice links to.
- `THIRD_PARTY_NOTICES.md` in the repository repeats all of this for anyone reading the code.

So the GPL obligations that clearly apply - ship the licence text, do not misrepresent the origin,
make the source available - are met.

**Open, and honestly open:** whether the rest of NAQLA is a separate work aggregated with the
engine, or a single combined work that would itself have to be GPL-3.0. The technical facts (separate
files, unmodified, no linking, communication over a documented message protocol) are the ones that
support separate works, and the notice says exactly that rather than pretending the question is
settled. This is a legal judgement, not an engineering one: if the owner ever wants certainty, it is
one question for a lawyer, and the honest answer today is "probably fine, not decided".

What would change the answer: bundling the engine into the application bundle, modifying the engine,
or shipping a build that statically links it.

## What a full review would add

This pass read the licence field of every installed package. A full review would read the actual
`LICENSE` file of each dependency (a package can declare MIT and ship something else), scan the
lockfile with a tool that produces an SPDX report, check the two or three packages whose licence
changed between versions, generate a single attribution file for the deployed site, and get the
Stockfish question decided by someone qualified to decide it. None of that is needed before
handover; all of it is cheap to do afterwards.

## Audio

The board's move, capture, check and end sounds are synthesised at run time with the browser's own
Web Audio API (`src/lib/sound.ts`: oscillators and gain envelopes, a few dozen lines). Nothing is
downloaded, no audio file is shipped in the bundle, and no third-party sound is used, so there is no
audio licence to record here. If a recorded sound is ever added, it needs its own row above with a
licence that clearly permits commercial web use.
