# Scroll film

The home page's hero is a scroll film: a pinned stage plays an image sequence of the bag as the page scrolls.
This folder makes the frames. The bag is rendered with the site's own 3D viewer (`js/orbit.js`), so it is the
configurator's default bag: 140 × 230 mm, 10 mm white nozzle, corner spout, no handle, straight sides.
The frames go into `assets/film/desktop` and `assets/film/mobile` (committed: the site serves them as they are),
and `js/film.js` plays them. Nothing in this folder is deployed: `design/` is in `.vercelignore`.

## Where the film sits on the page

| # | Section | Notes |
|---|---|---|
| 1 | **Scroll film**, 9 chapters | Hero → Less plastic → Corner or center → Long lasting → More brand (kraft, clear, aluminium foil, white: one still each, with a sweep of light between them) → Set up your bag |
| 2 | **Our spout bags**, the 3D configurator | The last frame is the viewer's opening pose (angle 32°, tilt −9°, white film, cap on). The stage then shrinks into the configurator's green box, and the live viewer takes over |
| 3 | Counters | 10,000 pcs · 155 mic · 2 spout positions · 4 films |
| 4 | Why spout bags | Unchanged, moved below the configurator |
| 5 | Less plastic. More brand. | Unchanged, moved below the configurator |
| 6 | Your design, on multiple films | Unchanged |
| 7 | Made for what's inside | Unchanged |
| 8 | FAQ, enquiry and contact, footer | Unchanged |

Sections 4–6 repeat some of what the film says. They are kept for their detail (the cited plastic study, the
print-area comparison, the film photos) until it is decided what to trim.

Without JavaScript, with reduced motion, or with data saver on, the film is a plain hero: the first chapter
beside one still of the bag.

## Render the frames

About 15 seconds a set, no packages to install, uses your installed Chrome or Edge:

```
node design/scroll-film/render.mjs                  # desktop set, 1280×800 → assets/film/desktop
node design/scroll-film/render.mjs --size 900x1200  # phone set → assets/film/mobile
node design/scroll-film/render.mjs --halves         # phone set's in-between frames, 675×900 (bag_0100_5.webp is 100.5)
```

Other options: `--frames 1,40,70` renders just those frames, `--quality 0.72` sets the WebP quality,
`--gpu off` renders in software if the GPU path fails.

To see the site, serve the repo with `node design/scroll-film/render.mjs --serve --port 5510`
(or the `scroll-film` entry in `.claude/launch.json`) and open `http://127.0.0.1:5510/`.
`test.html` here is the first scrub test, with frame numbers on screen.

## Changing the film

- **Camera:** `path.js` holds each chapter's frame range, angle, tilt, zoom, pan, cap opening and film.
  Render both sets again after a change. Then raise `VERSION` in `js/film.js`: browsers keep
  the old frames for 30 days. The film stills (119 to 122) must share one pose, or the sweep between them shows a
  mismatch. If the bag moves or grows in the films chapters, check `SET.bag` there too.
- **Chapter timing, colours and copy:** in `index.html` and `id/index.html`, on each `.sf-chapter`:
  `data-frames` (must match `path.js`), `data-vh` (scroll length), `data-bg` (stage colour),
  `data-side` (where the bag sits across the screen) and `data-copy` (left or right). The films chapters also have
  `data-film`. The chapter before them has `data-lead`: the frames (96-119) that put the cap back on and level the
  camera, ending on white film at rest. The films can go in any order, but white last matches the white bag of the
  chapter after them. Clear film has a dark stage, because it hardly shows on a pale one.

## Files

| File | What it is |
|---|---|
| `path.js` | The camera path. `STRAIGHT_SIDES` sets the bag shape. |
| `render.mjs` | Builds the rig, serves the repo, drives headless Chrome, saves the frames into `assets/film/`. |
| `rig.html` | The page headless Chrome opens. Sets each pose and sends the frame back. |
| `test.html` | The first scrub test, with frame numbers on screen. |
| `.rig/` | Generated on every run. Not committed. |

## How the rig works

`js/orbit.js` is never edited. On every run `render.mjs` copies it to `.rig/pouch-rig.js` and adds
a small hook that sets the pose and draws one frame on demand. If `orbit.js` changes so that one of
the lines the hook needs is gone, the script stops and names the line instead of rendering wrong frames.

## Not done yet

- The live 3D viewer still loads at page start, alongside the frames. Loading it only when the configurator
  comes near would speed up the first screen.
- The spout close-up's pan (`path.js`, Spout and Base chapters) is calibrated for the default 140 × 230 mm bag.
- The phone set uses the desktop camera path; a phone path would keep the zoomed bag fully in frame.
- No floor shadow (the live viewer has none either).
