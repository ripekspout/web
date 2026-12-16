/* Generates the spout fitment in code: ribbed cap, tamper band, threaded neck, three flange plates and
   the boat-shaped base welded between the films. Proportions follow REPACK's product photos. */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp01 = t => Math.min(1, Math.max(0, t));
const smooth = t => { t = clamp01(t); return t * t * (3 - 2 * t); };

// Vertices are never shared between grids, so the edge where two grids meet stays crisp.
function surfaceBuilder() {
  const positions = [], colours = [], indices = [];
  const point = new THREE.Vector3();
  const builder = {
    // `place` writes the point for a row and column, and may return a brightness for that vertex.
    grid(rows, cols, wrap, place, tint = 1) {
      const start = positions.length / 3;
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
        const shade = place(i, j, point) ?? tint;
        positions.push(point.x, point.y, point.z);
        colours.push(shade, shade, shade);
      }
      const across = wrap ? cols : cols - 1;
      for (let i = 0; i < rows - 1; i++) for (let j = 0; j < across; j++) {
        const a = start + i * cols + j, b = start + i * cols + (j + 1) % cols, c = a + cols, d = b + cols;
        indices.push(a, c, b, b, c, d);
      }
      return builder;
    },
    // Sweeps [radius, height] points around the Y axis.
    lathe(run, segments, tint = 1) {
      return builder.grid(run.length, segments, true, (i, j, p) => {
        const angle = j / segments * TAU;
        p.set(run[i][0] * Math.cos(angle), run[i][1], run[i][0] * Math.sin(angle));
        return typeof tint === 'function' ? tint(i) : tint;
      });
    },
    geometry() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      return geometry;
    }
  };
  return builder;
}

// A quarter-round between two faces, as [radius, height] points.
function fillet(cr, cy, radius, from, to, steps = 5) {
  const run = [];
  for (let i = 0; i <= steps; i++) {
    const angle = from + (to - from) * i / steps;
    run.push([cr + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
  }
  return run;
}

// A flat ring with rounded outer corners: the flange plates and the tamper band.
function ring(builder, inner, outer, y0, y1, round, segments, hollow = false) {
  builder
    .lathe([[inner, y0], [outer - round, y0]], segments)
    .lathe(fillet(outer - round, y0 + round, round, -Math.PI / 2, 0), segments)
    .lathe([[outer, y0 + round], [outer, y1 - round]], segments)
    .lathe(fillet(outer - round, y1 - round, round, 0, Math.PI / 2), segments)
    .lathe([[outer - round, y1], [inner, y1]], segments);
  if (hollow) builder.lathe([[inner, y1], [inner, y0]], segments, .5);
}

const capRoot = b => b / 2 + .6 + .06 * b + .5 + .02 * b + .15 + 1 + .015 * b;
const ribDepth = b => .32 + .008 * b;
const plateRadius = b => capRoot(b) + ribDepth(b) + 2.4 + .04 * b;
const BASE_REACH = 1.72; // the welded base runs this many plate radii either side of the neck

/* Every size below is in real millimetres. `unit` converts them to model units at the end, so the spout
   keeps its true size against the bag. `room` (model units) is the film edge either side of the spout.
   `widest` is the half-length the base may have on this bag: a bore too large for that is drawn smaller. */
export function createSpout({ bore, unit, room, widest, materials }) {
  let b = Math.min(40, Math.max(5, bore));
  while (b > 5 && BASE_REACH * plateRadius(b) > widest) b -= .25;
  const wall = .6 + .06 * b;
  const rBore = b / 2, rNeck = rBore + wall;
  const thread = .5 + .02 * b;
  const rCapIn = rNeck + thread + .15;
  const rCap = capRoot(b);
  const rib = ribDepth(b);
  const capH = 17.5 + .1 * b;
  const plateT = 1.1 + .01 * b, rPlate = plateRadius(b);
  const rBand = rCap + rib + .2, bandH = 3.2;
  const boatH = 8.5 + .1 * b, boatThick = rNeck + .5;
  const boatHalf = Math.max(rPlate + 1, Math.min(BASE_REACH * rPlate, room / unit));

  // Heights up the spout, measured from the film edge.
  const lowPlate = .35, midPlate = lowPlate + plateT + 4.2, highPlate = midPlate + plateT + 2;
  const band0 = highPlate + plateT + .6, band1 = band0 + bandH;
  const cap0 = band1 + .35, cap1 = cap0 + capH;
  const capCeiling = cap1 - 1.3, mouth = capCeiling - .35;
  const pitch = 2.3 + .04 * b;
  const thread1 = mouth - 1.4, thread0 = Math.max(cap0 + .8, thread1 - 2.3 * pitch);
  const ROUND = 72;

  const plastic = new THREE.Group();

  // Neck: a tube with a real bore, a rolled lip and a screw thread where the cap sits.
  const neck = surfaceBuilder();
  const lip = Math.min(.5, wall * .35), innerLip = lip * .6;
  neck.lathe([[rNeck, 0], [rNeck, thread0]], ROUND);
  const threadRows = Math.ceil((thread1 - thread0) / (pitch / 14)) + 1;
  neck.grid(threadRows, 96, true, (i, j, p) => {
    const y = thread0 + (thread1 - thread0) * i / (threadRows - 1), angle = j / 96 * TAU;
    const turn = (y - thread0) / pitch - j / 96;
    const offCrest = Math.abs(turn - Math.floor(turn) - .5);
    const fade = smooth((y - thread0) / (pitch * .35)) * smooth((thread1 - y) / (pitch * .35));
    const radius = rNeck + thread * smooth((.3 - offCrest) / .16) * fade;
    p.set(radius * Math.cos(angle), y, radius * Math.sin(angle));
  });
  neck.lathe([[rNeck, thread1], [rNeck, mouth - lip]], ROUND);
  neck.lathe(fillet(rNeck - lip, mouth - lip, lip, 0, Math.PI / 2), ROUND);
  neck.lathe([[rNeck - lip, mouth], [rBore + innerLip, mouth]], ROUND);
  neck.lathe(fillet(rBore + innerLip, mouth - innerLip, innerLip, Math.PI / 2, Math.PI), ROUND, .75);
  // The bore darkens with depth and ends in a near-black plug, so it reads as a hole and never shows the film behind.
  const deep = -boatH * .9, boreRows = 8;
  neck.lathe(
    Array.from({ length: boreRows }, (_, i) => [rBore, mouth - innerLip + (deep - mouth + innerLip) * (i / (boreRows - 1)) ** 1.6]),
    ROUND, i => .5 * (1 - i / (boreRows - 1)) ** 2 + .04);
  neck.lathe([[rBore, deep], [.001, deep]], ROUND, .03);
  plastic.add(new THREE.Mesh(neck.geometry(), materials.body));

  const plates = surfaceBuilder();
  for (const y of [lowPlate, midPlate, highPlate]) ring(plates, rNeck * .96, rPlate, y, y + plateT, plateT * .3, ROUND);
  ring(plates, rCapIn, rBand, band0, band1, .45, ROUND, true);
  plastic.add(new THREE.Mesh(plates.geometry(), materials.body));

  // The top of the base, level with the film edge. Its sides are under the film, built further down.
  const arc = (boatHalf * boatHalf + boatThick * boatThick) / (2 * boatThick);
  const lens = x => Math.max(0, Math.sqrt(Math.max(0, arc * arc - x * x)) - (arc - boatThick)) / boatThick;
  const LONG = 64;
  const lid = surfaceBuilder().grid(2, LONG + 1, false, (i, j, p) => {
    const x = -boatHalf + 2 * boatHalf * j / LONG;
    p.set(x, 0, (i ? 1 : -1) * boatThick * lens(x));
  });
  plastic.add(new THREE.Mesh(lid.geometry(), materials.body));

  // Cap: hollow, with fine ribs that fade out below a plain shoulder.
  const ribs = Math.round(TAU * (rCap + rib) / .95), around = ribs * 6;
  const ribRadius = (j, depth) => rCap + rib * depth * (.5 + .5 * Math.cos(j / around * TAU * ribs)) ** .65;
  const shoulder = .7, fadeLength = Math.max(1.6, capH * .12);
  const capShell = surfaceBuilder();
  const dish = rCap * .58;
  capShell.lathe([[.001, cap1 - .3], [dish, cap1 - .3]], ROUND);
  capShell.lathe([[dish, cap1 - .3], [dish + .35, cap1]], ROUND);
  capShell.lathe([[dish + .35, cap1], [rCap - shoulder, cap1]], ROUND);
  capShell.lathe(fillet(rCap - shoulder, cap1 - shoulder, shoulder, Math.PI / 2, 0), around);
  const wallHeights = [0, .15, .35, .6, .8, 1].map(t => cap1 - shoulder - fadeLength * t).concat(cap0);
  capShell.grid(wallHeights.length, around, true, (i, j, p) => {
    const y = wallHeights[i], radius = ribRadius(j, smooth((cap1 - shoulder - y) / fadeLength)), angle = j / around * TAU;
    p.set(radius * Math.cos(angle), y, radius * Math.sin(angle));
  });
  capShell.grid(2, around, true, (i, j, p) => {
    const radius = i ? rCapIn : ribRadius(j, 1), angle = j / around * TAU;
    p.set(radius * Math.cos(angle), cap0, radius * Math.sin(angle));
  });
  capShell.lathe([[rCapIn, cap0], [rCapIn, capCeiling]], ROUND, .5);
  capShell.lathe([[rCapIn, capCeiling], [.001, capCeiling]], ROUND, .42);
  const cap = new THREE.Mesh(capShell.geometry(), materials.cap);
  plastic.add(cap);

  /* The base is welded between the two films, so what shows is film stretched over it: the boat shape with
     its weld ribs, then a tail where the film runs off the hard edge and back down into the pouch. */
  const TAIL = 1.6, bars = [.22, .5, .78];
  const depths = [];
  for (let i = 0; i <= 26; i++) depths.push(i / 26);
  for (let i = 1; i <= 12; i++) depths.push(1 + TAIL * (i / 12) ** 1.3);
  const swell = d => d <= 1
    ? 1 + .07 * bars.reduce((sum, at) => sum + Math.exp(-(((d - at) / .055) ** 2)), 0)
    : (1 - (d - 1) / TAIL) ** 2;
  // Below the boat the tent narrows as well as thins, so it ends in a rounded tongue and not a straight edge.
  const narrow = d => d <= 1 ? 1 : 1 - .8 * smooth((d - 1) / TAIL);
  const sheets = surfaceBuilder();
  for (const side of [1, -1]) {
    sheets.grid(depths.length, LONG + 1, false, (i, j, p) => {
      const d = depths[i], x = (-boatHalf + 2 * boatHalf * j / LONG) * narrow(d);
      p.set(x, -boatH * d, side * boatThick * lens(x / narrow(d)) * swell(d));
    });
  }
  const weld = new THREE.Mesh(sheets.geometry(), materials.film);

  const group = new THREE.Group();
  group.add(plastic, weld);
  group.scale.setScalar(unit);

  return {
    group, plastic, cap,
    bore: b,
    travel: capH * 1.35,   // how far the cap lifts to clear the neck, in the group's own millimetres
    height: cap1 * unit,
    dispose() { group.traverse(node => node.geometry?.dispose()); }
  };
}
