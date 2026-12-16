/* Scroll film (the hero), as a sideways strip. The stage is one screen tall and stays in the page's flow, so the page
   scrolls past it as normal. Dragging with the mouse, swiping, a trackpad's sideways scroll or the progress bars
   move between its chapters (arrow buttons appear for keyboard users), and as the strip moves, the bag plays the frames that lead to the next
   chapter: a pre-rendered image sequence (assets/film/, made by design/scroll-film/render.mjs). Each chapter of copy
   in the HTML says which frames it covers (data-frames), the stage colour (data-bg), where the bag sits across the
   screen (data-side, a share of the width) and which side its copy is on (data-copy). Resting on a chapter shows the
   last frame of its range (the first chapter shows frame 1), and between two chapters the bag slides to its new place
   while one chapter's copy fades out and the next fades in. In the films chapters the bag stands still
   and a band of light changes its film (see Changes of film, below). It also moves on by itself, and loops.

   The frames the next move needs load first, and until a frame has loaded the nearest loaded one is drawn; a change
   of film waits until it has all of its frames. Phones and tall screens get the portrait set.
   With reduced motion, data saver, or no createImageBitmap, nothing here runs and the section stays a plain hero. */
(() => {
  const root = document.querySelector('.sf');
  if (!root) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData || !('createImageBitmap' in window)) return;

  const stage = root.querySelector('.sf-stage');
  const canvas = root.querySelector('.sf-canvas');
  const track = root.querySelector('.sf-track');
  const ctx = canvas.getContext('2d');
  const chapters = [...root.querySelectorAll('.sf-chapter')].map(el => {
    const [from, to] = el.dataset.frames.split('-').map(Number);
    const hex = parseInt(el.dataset.bg.slice(1), 16);
    const light = (.299 * (hex >> 16) + .587 * (hex >> 8 & 255) + .114 * (hex & 255)) / 255 > .6;
    return { el, from, to, bg: el.dataset.bg, light, side: Number(el.dataset.side), film: 'film' in el.dataset,
      lead: el.dataset.lead?.split('-').map(Number) }; // the frames that lead from it into the films
  });
  const LAST = chapters.length - 1;
  const rest = chapters.map((c, i) => i === 0 ? 1 : c.to); // the frame shown while resting on each chapter
  const bars = [...root.querySelectorAll('.sf-progress b')];
  /* Changes of film. The films chapters (data-film) come one after another, and each has one frame, all in the same
     pose. Going from one to the next, a slanted band of light sweeps across the bag and leaves the new film behind it:
     left to right going forward, right to left going back. The chapter before the films shows the bag from below with
     its cap off, so it has frames that lead into them (data-lead), ending on white film at rest; the sweep follows.
     Going back to it, the same happens in reverse. A change starts as soon as the strip is on its way. */
  const firstFilm = chapters.findIndex(c => c.film), BEFORE = firstFilm - 1, LAST_FILM = LAST - [...chapters].reverse().findIndex(c => c.film);
  const FRAMES = Math.max(...chapters.map(c => c.to)), LEAD = chapters[BEFORE].lead;

  const portrait = window.matchMedia('(orientation: portrait)').matches;
  // bag: the part of a films chapter's frame the bag is in (x, y, width, height); the rest of it is empty.
  // rest: the same, close around the bag at rest in those chapters, for the light to cross
  const SET = portrait ? { dir: 'mobile', w: 900, h: 1200, bag: [160, 160, 540, 880], rest: [223, 200, 419, 790] } : { dir: 'desktop', w: 1280, h: 800, bag: [440, 100, 370, 600], rest: [488, 133, 280, 527] };
  const stacked = window.matchMedia('(max-width: 820px), (orientation: portrait)'); // bag on top, copy underneath
  // A swipe is over in a moment, so on phones the bag takes its own time: LEG_MS to play the frames
  // between two chapters, rather than rushing through them with the strip.
  const LEAD_MS = 650, SWEEP_MS = 900, LEG_MS = 1100; // LEAD_MS: the frames into or out of the films
  const WAIT_MS = 12000; // the longest a change waits for its frames
  // Phones also have a frame between every two (bag_0100_5.webp is 100.5), because at their slower pace whole frames
  // alone change only about 20 times a second, which looks like stutter. Those are three quarters of the size, and
  // while the bag moves every frame is drawn at that size; the frames it rests on are sharp.
  const STEP = portrait ? .5 : 1, MOVING = portrait ? .75 : 1;
  const HALF_WAIT_MS = 1200; // the longest a change waits for the in-between ones
  const snap = f => Math.round(f / STEP) * STEP;

  // One empty panel in the strip per chapter: the strip only gives the sideways scroll; the stage draws everything.
  chapters.forEach(() => track.append(document.createElement('div')));
  root.classList.add('is-live');

  /* Frames. All of them are downloaded (they are small), the ones the next move needs first. Unpacked, one is about 4 MB,
     so only those around the chapter on screen are kept as bitmaps, and the rest as the files they came in. */
  const VERSION = 3; // raise this whenever the frames are rendered again: browsers keep the old ones for 30 days
  const arrived = new Set(), bitmaps = new Map(), asked = new Set(), failed = new Set();
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, n) => a + n);
  const resting = [...new Set([...rest, LEAD[1]])];
  const still = n => n === BEFORE ? LEAD[1] : rest[n]; // the film chapter n shows; before the films it is white
  function changeParts(n, before) { // from showing chapter `before` to chapter n: frames to play (list), films to sweep (from, to)
    const parts = [];
    if (before === BEFORE) parts.push({ list: range(...LEAD), ms: LEAD_MS });
    if (still(before) !== still(n)) parts.push({ from: still(before), to: still(n), ms: SWEEP_MS });
    if (n === BEFORE) parts.push({ list: [...range(...LEAD).reverse(), rest[n]], ms: LEAD_MS });
    return parts;
  }
  const changeFrames = (n, before) => n === before ? [] : changeParts(n, before).flatMap(p => p.list || [p.from, p.to]);
  // the frames that lead to chapter n from the one before it, outside the films
  const legFrames = n => n === 0 ? [1] : chapters[n - 1].film ? [rest[n - 1], ...range(chapters[n].from, chapters[n].to)] : range(rest[n - 1], chapters[n].to);
  const inFilms = n => n >= BEFORE && n <= LAST_FILM;
  const moveFrames = (n, before) => inFilms(n) && inFilms(before) ? changeFrames(n, before) : legFrames(n);
  // the in-between frames of a list of whole ones; there are none between two chapters
  const runs = chapters.flatMap(c => [[c.from, c.to], ...(c.lead ? [c.lead] : [])]);
  const joined = (a, b) => Math.abs(a - b) === 1 && runs.some(([from, to]) => Math.min(a, b) >= from && Math.max(a, b) <= to);
  const halves = list => STEP === 1 ? [] : list.slice(1).map((f, n) => joined(f, list[n]) ? (f + list[n]) / 2 : 0).filter(Boolean);
  function frameAt(list, share) { // the frame that far (0 to 1) through a list
    const at = snap(share * (list.length - 1)), a = list[Math.floor(at)], b = list[Math.ceil(at)];
    return joined(a, b) ? (a + b) / 2 : b;
  }
  const after = n => n >= LAST ? 0 : n + 1;
  // every fourth frame first, so that a move made early still has even steps
  const coarse = list => list.filter((_, n) => n % 4 === 0 || n === list.length - 1);
  const spread = list => [...new Set([...coarse(list), ...list.filter((_, n) => n % 2 === 0), ...list])];
  let queue = [], keep = new Set(), planned = '';
  function plan() { // called when the chapter on screen or the change under way changes
    const i = Math.max(0, lastChapter), next = after(i);
    const key = `${i}|${shows}|${change?.to}|${Math.floor(bag)}|${Math.ceil(bag)}`;
    if (key === planned) return;
    planned = key;
    const withHalves = list => [...spread(list), ...halves(list)];
    const now = withHalves(change ? change.frames : changeFrames(clamp(i, BEFORE, LAST_FILM), shows));
    if (Math.abs(bag - i) <= 2) // the bag is still on its way here: the chapters in between
      for (let n = Math.max(1, Math.min(Math.floor(bag), i)); n <= Math.max(Math.ceil(bag), i); n++) if (!chapters[n].film) now.unshift(...withHalves(legFrames(n)));
    const near = [...new Set([...now, rest[i], ...withHalves(moveFrames(next, i)), ...resting])];
    keep = new Set(near);
    queue = near.slice();
    for (let n = after(after(i)), from = after(i); n !== i; from = n, n = after(n)) queue.push(...spread(moveFrames(n, from)));
    queue.push(...range(1, FRAMES)); // whatever is left
    bitmaps.forEach((held, f) => { if (!keep.has(f)) { held.image.close(); bitmaps.delete(f); } });
    for (let n = 0; n < 12; n++) load();
    unpack();
  }
  let loading = 0, unpacking = 0;
  async function load() {
    if (loading >= 12) return;
    const f = queue.find(n => !asked.has(n));
    if (!f) return;
    loading++; asked.add(f);
    try {
      const name = String(Math.floor(f)).padStart(4, '0') + (f % 1 ? '_5' : '');
      await download(f, `/assets/film/${SET.dir}/bag_${name}.webp?v=${VERSION}`);
      arrived.add(f);
      unpack();
    } catch { failed.add(f); /* a missing frame: its neighbours stand in */ }
    loading--;
    load();
  }
  // Downloading and unpacking happen in a worker (js/film-worker.js), or here if that can't run.
  const asking = new Map(), files = new Map(); // files: only used without the worker
  let worker = null, jobs = 0, answered = false;
  try {
    worker = new Worker('/js/film-worker.js');
    worker.onmessage = ({ data: { id, result } }) => { answered = true; asking.get(id)(result); asking.delete(id); };
    worker.onerror = () => { if (!answered) { worker = null; asking.forEach(done => done()); asking.clear(); } }; // it never started
  } catch { /* no workers */ }
  const ask = job => new Promise(done => { asking.set(++jobs, done); worker.postMessage({ id: jobs, ...job }); });
  async function download(f, url) {
    const done = worker ? await ask({ f, url }) : undefined;
    if (done === false) throw 0;
    if (done) return;
    const response = await fetch(url);
    if (!response.ok) throw 0;
    files.set(f, await response.blob());
  }
  async function picture(f, crop, options) {
    if (!worker) return createImageBitmap(files.get(f), ...crop, options);
    const image = await ask({ f, crop, options });
    if (!image) throw 0;
    return image;
  }
  const busy = new Set();
  async function unpack() {
    if (unpacking >= 3) return;
    const f = changing() ? 0 /* leave it undisturbed */ : queue.find(n => keep.has(n) && arrived.has(n) && !bitmaps.has(n) && !busy.has(n) && !failed.has(n));
    if (!f) return;
    unpacking++; busy.add(f);
    try {
      const inBag = f >= LEAD[0] && f <= LEAD[1] || chapters.some(c => c.film && f === c.to);
      const [x, y, w, h] = inBag ? SET.bag : [0, 0, SET.w, SET.h];
      const half = f % 1 !== 0, size = half ? MOVING : 1; // in-between files are already small
      const image = await picture(f, [x, y, w, h].map(v => v * size),
        half || MOVING === 1 || resting.includes(f) ? undefined : { resizeWidth: w * MOVING, resizeHeight: h * MOVING, resizeQuality: 'medium' });
      if (keep.has(f)) bitmaps.set(f, { f, image, x, y, w, h }); else image.close();
      if (Math.abs(f - shown) < Math.abs(onCanvas - shown)) { shown = -1; kick(); } // a closer frame than the one on screen
    } catch { failed.add(f); }
    unpacking--; busy.delete(f);
    unpack();
  }
  const changing = () => Boolean(change && change.ms);
  const unpacked = f => bitmaps.has(f) || failed.has(f);
  const changeReady = () => change.frames.every(unpacked) && (change.waited > HALF_WAIT_MS || halves(change.frames).every(unpacked));
  function nearest(f) {
    for (let d = 0; d <= FRAMES; d += STEP) {
      const held = bitmaps.get(f - d) || bitmaps.get(f + d);
      if (held) return held;
    }
    return null;
  }

  /* Drawing */
  let W = 0, H = 0, DPR = 1, shown = -1, onCanvas = Infinity; // the frame asked for, and the one that stood in for it
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = stage.clientWidth; H = stage.clientHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    shown = -1; lastKey = ''; kick();
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const gentle = t => (1 - Math.cos(Math.PI * t)) / 2;
  const smooth = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
  // Where the frame goes: the whole frame fitted to the stage, moved sideways by `side`.
  // Stacked: across the full width at the top, with the copy below.
  function filmRect(side) {
    const s = Math.min(W / SET.w, H / SET.h), w = SET.w * s, h = SET.h * s;
    if (stacked.matches) return { x: (W - w) / 2, y: Math.min(H * .05, 40), w, h, fade: true };
    return { x: (W - w) / 2 + W * side, y: (H - h) / 2, w, h };
  }
  // Half way through a sweep: the new film behind a slanted edge, the old one ahead of it, and light along the edge.
  // `share` (0 to 1) is how far the edge has got; `back` sends it from right to left.
  const SLANT = .22, LIGHT = .16; // of the bag's box: how far the edge leans, and half the width of the light
  function drawSweep(from, to, share, back, put, box) {
    const lean = box.h * SLANT, light = box.w * LIGHT, left = box.x - lean - light, right = box.x + box.w + light;
    const foot = lerp(left, right, back ? 1 - share : share), bottom = box.y + box.h;
    [[back ? to : from, box.x + box.w + lean + light], [back ? from : to, box.x - lean - light]].forEach(([bitmap, edge]) => {
      ctx.save(); ctx.beginPath();
      ctx.moveTo(edge, box.y); ctx.lineTo(foot + lean, box.y); ctx.lineTo(foot, bottom); ctx.lineTo(edge, bottom);
      ctx.clip(); put(bitmap); ctx.restore();
    });
    // across the edge, not along the row, so the band has the edge's slant; source-atop keeps it on the bag
    const n = light * box.h / (box.h ** 2 + lean ** 2), nx = n * box.h, ny = n * lean;
    const glow = ctx.createLinearGradient(foot - nx, bottom - ny, foot + nx, bottom + ny);
    glow.addColorStop(0, 'rgba(255,255,255,0)'); glow.addColorStop(.5, 'rgba(255,255,255,.95)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = glow; ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.globalCompositeOperation = 'source-over';
  }
  function draw(frame, side, sweep) {
    const bitmap = nearest(frame), next = sweep && nearest(sweep.to), rect = filmRect(side), s = rect.w / SET.w;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!bitmap) return;
    onCanvas = bitmap.f;
    const put = b => ctx.drawImage(b.image, rect.x + b.x * s, rect.y + b.y * s, b.w * s, b.h * s);
    const [x, y, w, h] = SET.rest;
    if (sweep) drawSweep(bitmap, next, sweep.share, sweep.back, put, { x: rect.x + x * s, y: rect.y + y * s, w: w * s, h: h * s });
    else put(bitmap);
    if (rect.fade) { // the frame ends above the copy: fade its lower edge so a close-up isn't cut by a hard line
      const top = rect.y + rect.h * .8, fade = ctx.createLinearGradient(0, top, 0, rect.y + rect.h);
      fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = fade; ctx.fillRect(0, top, W, rect.h * .2 + 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    root.classList.add('has-frame');
  }

  /* Strip position (0 = first chapter, LAST = last chapter) → frame, bag place and copy */
  let target = 0, current = 0, bag = 0, raf = 0, // bag: where the bag has got to, which can lag the strip
    lastChapter = -1, lastKey = '', lastTheme = -1;
  // shows: the chapter whose bag is on screen, from the one before the films to the last film. change: the change to another.
  // heading: where go() is taking the strip, so that the change needn't wait to see which chapter it stops on.
  let shows = BEFORE, change = null, heading = null, movedAt = 0, sideNow = 0, arrivedAt = 0, lagging = false;
  const reveal = chapters.map(() => 1); // how far each chapter's copy has faded in after its bag changed
  const width = () => Math.max(1, track.clientWidth);
  function read() { target = clamp(track.scrollLeft / width(), 0, LAST); }
  function go(i) { heading = clamp(i, 0, LAST); movedAt = performance.now(); kick(); track.classList.remove('is-dragging'); track.scrollTo({ left: clamp(i, 0, LAST) * width(), behavior: 'smooth' }); }
  function kick() { if (!raf) raf = requestAnimationFrame(tick); }
  /* The bag's place on the strip. It waits at either end of the films until it is the right bag to go on with: the one
     the chapters before them show, or the last film. */
  function goal() {
    if (bag < BEFORE) return Math.min(current, BEFORE);
    if (bag > LAST_FILM) return Math.max(current, LAST_FILM);
    return clamp(current, change || shows !== BEFORE ? BEFORE : 0, change || shows !== LAST_FILM ? LAST_FILM : LAST);
  }
  // Moves the bag on by dt. On wide screens it is where the strip is, unless it had to wait, and then it catches up.
  // On phones it goes at the pace that plays one chapter's frames in LEG_MS (more chapters, no longer).
  function follow(dt) {
    const to = goal(), gap = to - bag;
    if (!stacked.matches) {
      if (!lagging) return;
      const step = Math.max(1, Math.abs(gap)) * dt / 350;
      bag = Math.abs(gap) <= step ? to : bag + Math.sign(gap) * step;
      if (bag === current) lagging = false;
      return;
    }
    if (!gap) return;
    const k = clamp(gap > 0 ? Math.floor(bag + 1e-6) : Math.ceil(bag - 1e-6) - 1, 0, LAST - 1);
    if (chapters[k + 1].film) { bag = gap > 0 ? Math.min(to, k + 1) : Math.max(to, k); return; }
    // give the frames of a move a moment to arrive, unless the strip is already further on
    if (Number.isInteger(bag) && Math.abs(gap) <= 1 && legWaited < 2000 && !coarse(legFrames(k + 1)).every(unpacked)) { legWaited += dt; return; }
    legWaited = 0;
    const step = Math.max(1, Math.abs(target - bag)) * dt / LEG_MS;
    bag = Math.abs(gap) <= step ? to : bag + Math.sign(gap) * step;
  }
  // Starts and runs the changes of film.
  function runChange(dt) {
    const want = clamp(heading ?? Math.round(target), BEFORE, LAST_FILM);
    if (bag < BEFORE) shows = BEFORE; else if (bag > LAST_FILM) shows = LAST_FILM;
    if (change && !change.ms && change.to !== want) change = null; // not started, and no longer wanted
    if (!change && want !== shows && inFilms(bag)) {
      const parts = changeParts(want, shows), length = parts.reduce((sum, p) => sum + p.ms, 0);
      // when the stage changes colour: as the bag straightens up, as it tips back down, or as the light crosses it
      const due = shows === BEFORE ? LEAD_MS * .6 : want === BEFORE ? length - LEAD_MS * .9 : SWEEP_MS * .2;
      change = { to: want, back: want < shows, parts, frames: changeFrames(want, shows), length, due, ms: 0, waited: 0, side: 0 };
      plan();
    }
    if (!change) return;
    if (!change.ms) {
      change.waited += dt;
      if (!changeReady() && change.waited <= WAIT_MS) return;
      change.side = sideNow; change.ms = 1;
    } else change.ms += dt * (want === change.to ? 1 : 2); // hurried along once the strip is going elsewhere
    if (change.ms >= change.length) { shows = change.to; change = null; plan(); for (let n = 0; n < 3; n++) unpack(); }
    kick();
  }
  function changeNow() { // what the change under way shows: a frame, and the sweep over it if there is one
    let ms = change.ms, part = change.parts[0];
    for (const p of change.parts) { part = p; if (ms < p.ms) break; ms -= p.ms; }
    const u = clamp(ms / part.ms, 0, 1);
    return part.list ? { frame: frameAt(part.list, gentle(u)) } // the light is already moving when it reaches the bag
      : { frame: part.from, sweep: { to: part.to, share: (u + gentle(u)) / 2, back: change.back } };
  }
  // The stage colour and the copy of the films go with the bag, not the strip. If a change is late (its frames are
  // still loading), they go ahead after LATE_MS.
  const COPY_MS = 300, LATE_MS = 700;
  const late = () => performance.now() - arrivedAt > LATE_MS;
  function theme(i) { // the chapter whose colour the stage has
    if (!inFilms(i) && !change || late()) return i;
    return change && change.ms >= change.due ? change.to : shows;
  }
  const copyDue = n => !inFilms(n) || late() || (change ? change.to === n && change.ms >= change.due : shows === n);
  // Writing a style costs a repaint even when nothing changed, so each is only written when its value is new.
  const written = new Map();
  function style(el, name, value) {
    let held = written.get(el);
    if (!held) written.set(el, held = {});
    if (held[name] !== value) el.style[name] = held[name] = value;
  }
  function tick() {
    raf = 0;
    current += (target - current) * .18;
    if (Math.abs(target - current) < .0005) current = target;
    if (!stacked.matches && !lagging) { bag = goal(); lagging = bag !== current; }
    const k = Math.min(LAST - 1, Math.floor(bag)), t = bag - k;
    const i = Math.round(current);
    // in the films the bag changes in its own time; elsewhere the strip's place says which frame it is
    const { frame, sweep } = changing() ? changeNow() : { frame: inFilms(bag) ? rest[shows] : frameAt(legFrames(k + 1), t) };
    let side = lerp(chapters[k].side, chapters[k + 1].side, smooth(t));
    if (changing()) side = lerp(change.side, side, gentle(clamp(change.ms / Math.min(change.length, LEAD_MS + SWEEP_MS / 3), 0, 1)));
    sideNow = side;
    const key = `${frame}|${sweep ? sweep.to + sweep.share.toFixed(4) : 0}|${side.toFixed(4)}|${W}x${H}`;
    if (key !== lastKey || shown !== frame) { draw(frame, side, sweep); lastKey = key; shown = frame; }
    if (i !== lastChapter) {
      lastChapter = i; arrivedAt = performance.now();
      prevBtn.disabled = i === 0;
      nextBtn.disabled = i === LAST;
    }
    const lit = theme(i);
    if (lit !== lastTheme) {
      lastTheme = lit;
      stage.style.backgroundColor = chapters[lit].bg;
      root.classList.toggle('is-light', chapters[lit].light);
      document.documentElement.classList.toggle('sf-light', chapters[lit].light); // the header needs its dark bar over a light stage
    }
    chapters.forEach((c, n) => {
      const d = current - n, opacity = clamp(1 - Math.abs(d) * 2.2, 0, 1) * gentle(reveal[n]), y = clamp(d, -1, 1) * -30;
      style(c.el, 'opacity', opacity.toFixed(3));
      style(c.el, 'visibility', opacity > 0 ? 'visible' : 'hidden');
      if (c.el.inert !== opacity < .5) c.el.inert = opacity < .5;
      // side by side the copy is centred in the stage's height; stacked it sits at the bottom
      if (opacity > 0) style(c.el, 'transform', stacked.matches ? `translateY(${y.toFixed(1)}px)` : `translateY(calc(-50% + ${y.toFixed(1)}px))`);
    });
    plan();
    paintBars();
    if (current !== target) kick();
  }

  // Dragging with the mouse: the strip follows the pointer, then settles on the next chapter if dragged more than
  // an eighth of the way, or back on the one it started from. Touch screens swipe natively.
  let drag = null;
  track.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag = { x: e.clientX, left: track.scrollLeft, moved: false };
  });
  window.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 5) return;
    if (!drag.moved) { drag.moved = true; track.classList.add('is-dragging'); }
    track.scrollLeft = drag.left - dx;
  });
  const endDrag = e => {
    if (!drag) return;
    const { x, left, moved } = drag, dx = e.clientX - x, from = Math.round(left / width());
    drag = null;
    track.classList.remove('is-dragging');
    if (!moved) return;
    go(Math.abs(dx) > width() / 8 ? from - Math.sign(dx) : from);
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  /* Controls: the progress bars, each of which jumps to its chapter, and arrow buttons for the keyboard, which only show
     while one of them has focus */
  const prevBtn = root.querySelector('[data-sf-step="-1"]'), nextBtn = root.querySelector('[data-sf-step="1"]');
  prevBtn.addEventListener('click', () => go(Math.round(target) - 1));
  nextBtn.addEventListener('click', () => go(Math.round(target) + 1));
  bars.forEach((bar, n) => bar.parentElement.addEventListener('click', () => go(n)));

  track.addEventListener('scroll', () => { movedAt = performance.now(); read(); kick(); }, { passive: true });

  /* Moving on by itself: after 6 seconds on a chapter, to the next one, and after the last one back to the first, with
     a quick fade instead of rewinding the film. The chapter's progress bar fills over those 6 seconds; the bars before
     it are full and the ones after it empty. The timer starts again whenever someone drags, swipes, scrolls it, clicks
     a bar or presses a key in it, and it pauses while the hero is off screen, the tab is hidden, or focus is inside it. */
  const AUTO_MS = 6000;
  let onScreen = true, focused = false, restarting = false, elapsed = 0, settledOn = -1, last = 0, legWaited = 0;
  const resetTimer = () => { elapsed = 0; paintBars(); };
  ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(type => stage.addEventListener(type, resetTimer, { passive: true }));
  ['pointerdown', 'wheel', 'touchstart'].forEach(type => track.addEventListener(type, () => { heading = null; }, { passive: true })); // someone else is moving it now
  root.addEventListener('focusin', () => { focused = true; });
  root.addEventListener('focusout', () => { focused = false; });
  function paintBars() {
    const i = Math.round(current), fill = clamp(elapsed / AUTO_MS, 0, 1);
    bars.forEach((bar, n) => { style(bar, 'transform', `scaleX(${n < i ? 1 : n === i ? fill.toFixed(stacked.matches ? 2 : 4) : 0})`); }); // a phone's bars are about 35px wide
  }
  function restart() {
    restarting = true;
    stage.classList.add('is-restarting');
    setTimeout(() => {
      track.scrollTo({ left: 0, behavior: 'instant' });
      read(); bag = current = target; heading = change = null; shows = BEFORE; lagging = false; kick();
      stage.classList.remove('is-restarting');
      restarting = false;
    }, 450);
  }
  function timer(now) {
    const dt = last ? Math.min(100, now - last) : 0;
    last = now;
    const i = Math.round(current), still = Math.abs(current - i) < .01 && Math.abs(target - i) < .01;
    const before = bag; follow(dt); if (bag !== before) kick();
    if (heading !== null && (Math.abs(target - heading) < .01 || now - movedAt > 600)) heading = null; // there, or stopped on the way
    runChange(dt);
    reveal.forEach((held, n) => { // copy fades in as its film appears, and is hidden again once the strip has left it
      const next = Math.abs(current - n) > .5 && inFilms(n) ? 0 : copyDue(n) ? Math.min(1, held + dt / COPY_MS) : held;
      if (next !== held) { reveal[n] = next; kick(); }
    });
    if (theme(i) !== lastTheme) kick();
    const landed = still && Math.abs(bag - i) < .01;
    if (i !== settledOn) { settledOn = i; elapsed = 0; } // arrived on a new chapter, however it got there
    const turnWaits = inFilms(i) && (change ? !change.ms : shows !== i); // the 6 seconds don't run while a change waits for frames
    if (landed && !turnWaits && !focused && !drag && !restarting) {
      elapsed += dt;
      if (elapsed >= AUTO_MS) { // the bar stays full until the next chapter arrives and resets it
        if (i >= LAST) restart(); else go(i + 1);
      }
    }
    paintBars();
    if (onScreen && !document.hidden) requestAnimationFrame(timer); else { last = 0; timerOn = false; }
  }
  let timerOn = false;
  const startTimer = () => { if (!timerOn && onScreen && !document.hidden) { timerOn = true; last = 0; requestAnimationFrame(timer); } };
  new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; startTimer(); }).observe(root);
  document.addEventListener('visibilitychange', startTimer);
  window.addEventListener('resize', () => { heading = null; resize(); track.scrollLeft = Math.round(target) * width(); read(); });
  resize(); read(); bag = current = target; shows = clamp(Math.round(target), BEFORE, LAST_FILM); kick();
})();
