/* The camera path for the scroll film: one entry per chapter, keyed by frame number.
   Shared by the renderer (rig.html) and the scrub test (test.html), so they always agree.
   Units are orbit.js's own: angle and tilt in degrees (angle 0 = front, tilt < 0 = camera above),
   zoom 1 = the viewer's normal framing, pan in world units (moves the camera, so the bag moves the other way). */
export const FRAMES = 319;
// Bag side shape for every frame: 0 = natural curve, 1 = straight sides.
export const STRAIGHT_SIDES = 1;

export const CHAPTERS = [
  { name: 'Hero',    from: 1,  to: 20,  bg: '#0E3B2E',
    key: { angle: [22, 10],   tilt: [-9, -7],  zoom: [1, 1.06],   panX: [0, 0],      panY: [0, 0],      open: [0, 0] } },
  { name: 'Profile', from: 21, to: 50,  bg: '#0F1F18',
    key: { angle: [10, -72],  tilt: [-7, -4],  zoom: [1.06, 1.1], panX: [0, 0],      panY: [0, 0],      open: [0, 0] } },
  { name: 'Spout',   from: 51, to: 75,  bg: '#0F1F18',
    key: { angle: [-72, -30], tilt: [-4, -18], zoom: [1.1, 2.6], panX: [0, .039],   panY: [0, -.062],  open: [0, 0] }, open: [64, 75] },
  { name: 'Base',    from: 76, to: 95,  bg: '#0F1F18', ease: 'out', // pull back fast, so the bag clears the copy early
    key: { angle: [-30, 0],   tilt: [-18, 14], zoom: [2.6, 1.15], panX: [.039, 0],  panY: [-.062, 0],  open: [1, 1] } },
  // One full turn per film, at an even speed, all from the same angle, so the page can change film part-way round.
  // The first also levels the camera after the Base chapter and puts the cap back on, in its first quarter (settle).
  { name: 'White film', from: 96,  to: 143, bg: '#F3F4EE', ease: 'linear', film: 'white', close: 8, settle: 11,
    key: { angle: [0, 360],   tilt: [14, -6],  zoom: [1.15, 1.15], panX: [0, 0],    panY: [0, 0],      open: [1, 0] } },
  { name: 'Clear film', from: 144, to: 191, bg: '#F3F4EE', ease: 'linear', film: 'clear',
    key: { angle: [0, 360],   tilt: [-6, -6],  zoom: [1.15, 1.15], panX: [0, 0],    panY: [0, 0],      open: [0, 0] } },
  { name: 'Kraft film', from: 192, to: 239, bg: '#F3F4EE', ease: 'linear', film: 'kraft',
    key: { angle: [0, 360],   tilt: [-6, -6],  zoom: [1.15, 1.15], panX: [0, 0],    panY: [0, 0],      open: [0, 0] } },
  { name: 'Aluminium foil', from: 240, to: 287, bg: '#F3F4EE', ease: 'linear', film: 'alufoil',
    key: { angle: [0, 360],   tilt: [-6, -6],  zoom: [1.15, 1.15], panX: [0, 0],    panY: [0, 0],      open: [0, 0] } },
  // The last frame is the configurator's opening view (orbit.js: angle 32, tilt -9, zoom 1, white film,
  // cap on, straight sides), so the film can hand over to the live 3D viewer without a jump.
  // The bg is the viewer box's forest green, which the full-screen stage shrinks into.
  { name: 'Your bag', from: 288, to: 307, bg: '#0E3B2E',
    key: { angle: [360, 392], tilt: [-6, -9],  zoom: [1.15, 1],    panX: [0, 0],    panY: [0, 0],      open: [0, 0] } },
];

// White's own turn opens low with the cap off, so it can't follow on from white at rest. These are the first quarter
// of a level turn with the cap on (data-lead in the HTML), played when the bag leaves white for another film.
const LEAD = { name: 'White film, leaving', from: 308, to: 319, ease: 'linear', film: 'white',
  key: { angle: [0, 360 * 11 / 47], tilt: [-6, -6], zoom: [1.15, 1.15], panX: [0, 0], panY: [0, 0], open: [0, 0] } };

const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; // cubic in-out, so chapter seams have no jolt
const lerp = (a, b, t) => a + (b - a) * t;

// The frames halfway between two others in the same chapter, which phones play as well (js/film.js).
export const HALVES = [...CHAPTERS, LEAD].flatMap(c => Array.from({ length: c.to - c.from }, (_, i) => c.from + i + .5));

export function chapterOf(frame) {
  return CHAPTERS.findIndex(c => frame >= c.from && frame <= c.to);
}

/* The full pose for one frame. Each chapter starts exactly where the last one ended, so frames are continuous. */
export function pose(frame) {
  const c = frame >= LEAD.from ? LEAD : CHAPTERS[Math.max(0, chapterOf(frame))];
  const u = (frame - c.from) / Math.max(1, c.to - c.from);
  const t = c.ease === 'linear' ? u : c.ease === 'out' ? 1 - (1 - u) ** 4 : ease(u); // 'out' still meets the next chapter at rest
  const p = {};
  for (const [k, [a, b]] of Object.entries(c.key)) p[k] = lerp(a, b, t);
  if (c.open) { // the cap unscrews over its own frame range inside the Spout chapter
    const u = Math.min(1, Math.max(0, (frame - c.open[0]) / (c.open[1] - c.open[0])));
    p.open = u;
  }
  if (c.close) p.open = Math.max(0, 1 - (frame - c.from) / c.close); // the cap goes back on over the first few frames
  if (c.settle) p.tilt = lerp(...c.key.tilt, ease(Math.min(1, (frame - c.from) / c.settle)));
  p.film = c.film || 'white';
  p.straight = STRAIGHT_SIDES;
  return p;
}
