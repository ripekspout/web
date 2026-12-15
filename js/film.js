/* Scroll film (the hero), as a sideways strip. The stage is one screen tall and stays in the page's flow, so the page
   scrolls past it as normal. Dragging with the mouse, swiping, a trackpad's sideways scroll or the progress bars
   move between its chapters (arrow buttons appear for keyboard users), and as the strip moves, the bag plays the frames that lead to the next
   chapter: a pre-rendered image sequence (assets/film/, made by design/scroll-film/render.mjs). Each chapter of copy
   in the HTML says which frames it covers (data-frames), the stage colour (data-bg), where the bag sits across the
   screen (data-side, a share of the width) and which side its copy is on (data-copy). Resting on a chapter shows the
   last frame of its range (the first chapter shows frame 1), and between two chapters the bag slides to its new place
   while one chapter's copy fades out and the next fades in. Into and between the films chapters the bag turns as it
   goes (see Turns, below). It also moves on by itself, and loops.

   The frames the next move needs load first, and until a frame has loaded the nearest loaded one is drawn; a turn of
   the bag waits until it has all of its frames. Phones and tall screens get the portrait set.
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
    return { el, from, to, bg: el.dataset.bg, light, side: Number(el.dataset.side), spin: 'film' in el.dataset,
      lead: el.dataset.lead ? Number(el.dataset.lead.split('-')[0]) : from, // where its leaving quarter-turn starts
      leadEnd: el.dataset.lead ? Number(el.dataset.lead.split('-')[1]) : to };
  });
  const LAST = chapters.length - 1;
  const rest = chapters.map((c, i) => i === 0 ? 1 : c.to); // the frame shown while resting on each chapter
  const bars = [...root.querySelectorAll('.sf-progress b')];
  /* Turns. The films chapters (data-film) come one after another, and each one's frames are a full turn of the bag in
     that film, every turn at the same angles (design/scroll-film/path.js). So the bag can leave one chapter turning and
     change film as it passes side-on: the first quarter of a turn is the film it is leaving, the rest the new one.
     The chapter before the films has a quarter-turn of its own (its data-lead), which also levels the camera and puts
     the cap back on. Going back to it, the bag turns side-on and back again. White's own turn opens low with the cap
     off, so it has extra frames for leaving it (data-lead).
     A turn starts as soon as the strip is on its way, not when it has arrived, so sliding and turning are one move. */
  const FRAMES = Math.max(...chapters.map(c => Math.max(c.to, c.leadEnd)));
  const firstFilm = chapters.findIndex(c => c.spin), BEFORE = firstFilm - 1, LAST_FILM = LAST - [...chapters].reverse().findIndex(c => c.spin);
  const quarter = Math.ceil((chapters[firstFilm].to - chapters[firstFilm].from) / 4); // frames before the bag is side-on

  const portrait = window.matchMedia('(orientation: portrait)').matches;
  // bag: the part of a films chapter's frame the bag turns in (x, y, width, height); the rest of it is empty
  const SET = portrait ? { dir: 'mobile', w: 900, h: 1200, bag: [160, 160, 540, 880] } : { dir: 'desktop', w: 1280, h: 800, bag: [440, 100, 370, 600] };
  const stacked = window.matchMedia('(max-width: 820px), (orientation: portrait)'); // bag on top, copy underneath
  // A swipe is over in a moment, so on phones the bag takes its own time: slower turns, and LEG_MS to play the frames
  // between two chapters, rather than rushing through them with the strip.
  const SPIN_MS = stacked.matches ? 2200 : 1600, BACK_MS = SPIN_MS * .65, LEG_MS = 1100; // BACK_MS: back out of the films
  const WAIT_MS = 12000; // the longest a turn waits for its frames
  // Phones also have a frame between every two (bag_0144_5.webp is 144.5), because at their slower pace whole frames
  // alone change only about 20 times a second, which looks like stutter. Those are three quarters of the size, and
  // while the bag moves every frame is drawn at that size; the frames it rests on are sharp.
  const STEP = portrait ? .5 : 1, MOVING = portrait ? .75 : 1;
  const HALF_WAIT_MS = 1200; // the longest a turn waits for the in-between ones
  const snap = f => Math.round(f / STEP) * STEP;

  // One empty panel in the strip per chapter: the strip only gives the sideways scroll; the stage draws everything.
  chapters.forEach(() => track.append(document.createElement('div')));
  root.classList.add('is-live');

  /* Frames. All of them are downloaded (they are small), the ones the next move needs first. Unpacked, one is about 4 MB,
     so only those around the chapter on screen are kept as bitmaps, and the rest as the files they came in. */
  const VERSION = 2; // raise this whenever the frames are rendered again: browsers keep the old ones for 30 days
  const arrived = new Set(), bitmaps = new Map(), asked = new Set(), failed = new Set();
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, n) => a + n);
  const resting = [...new Set([...rest, ...chapters.map(c => c.lead)])];
  function turnFrames(n, before) { // the bag's turn from showing chapter `before` to chapter n
    if (n === before) return [];
    const c = chapters[n], first = range(chapters[before].lead, chapters[before].lead + quarter - 1);
    return n === BEFORE ? [...first, ...range(c.lead, c.leadEnd).reverse(), c.to] : [...first, ...range(c.from + quarter, c.to)];
  }
  // the frames that lead to chapter n from the one before it, where the bag doesn't turn
  const legFrames = n => n === 0 ? [1] : chapters[n - 1].spin ? [rest[n - 1], ...range(chapters[n].from, chapters[n].to)] : range(rest[n - 1], chapters[n].to);
  const inFilms = n => n >= BEFORE && n <= LAST_FILM;
  const moveFrames = (n, before) => inFilms(n) && inFilms(before) ? turnFrames(n, before) : legFrames(n);
  // the in-between frames of a list of whole ones; there are none between two chapters
  const runs = chapters.flatMap(c => [[c.from, c.to], [c.lead, c.leadEnd]]);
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
  function plan() { // called when the chapter on screen or the turn under way changes
    const i = Math.max(0, lastChapter), next = after(i);
    const key = `${i}|${shows}|${turn?.to}|${Math.floor(bag)}|${Math.ceil(bag)}`;
    if (key === planned) return;
    planned = key;
    const withHalves = list => [...spread(list), ...halves(list)];
    const now = withHalves(turn ? turn.list : turnFrames(clamp(i, BEFORE, LAST_FILM), shows));
    if (Math.abs(bag - i) <= 2) // the bag is still on its way here: the chapters in between
      for (let n = Math.max(1, Math.min(Math.floor(bag), i)); n <= Math.max(Math.ceil(bag), i); n++) if (!chapters[n].spin) now.unshift(...withHalves(legFrames(n)));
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
    const f = turnUnderWay() ? 0 /* leave it undisturbed */ : queue.find(n => keep.has(n) && arrived.has(n) && !bitmaps.has(n) && !busy.has(n) && !failed.has(n));
    if (!f) return;
    unpacking++; busy.add(f);
    try {
      const spins = chapters.some(c => c.spin && (f >= c.from && f <= c.to || f >= c.lead && f < c.lead + (c.to - c.from + 1) / 4));
      const [x, y, w, h] = spins ? SET.bag : [0, 0, SET.w, SET.h];
      const half = f % 1 !== 0, size = half ? MOVING : 1; // in-between files are already small
      const image = await picture(f, [x, y, w, h].map(v => v * size),
        half || MOVING === 1 || resting.includes(f) ? undefined : { resizeWidth: w * MOVING, resizeHeight: h * MOVING, resizeQuality: 'medium' });
      if (keep.has(f)) bitmaps.set(f, { f, image, x, y, w, h }); else image.close();
      if (Math.abs(f - shown) < Math.abs(onCanvas - shown)) { shown = -1; kick(); } // a closer frame than the one on screen
    } catch { failed.add(f); }
    unpacking--; busy.delete(f);
    unpack();
  }
  const turnUnderWay = () => Boolean(turn && turn.ms);
  const unpacked = f => bitmaps.has(f) || failed.has(f);
  const turnReady = () => turn.list.every(unpacked) && (turn.waited > HALF_WAIT_MS || halves(turn.list).every(unpacked));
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
  function draw(frame, side) {
    const bitmap = nearest(frame), rect = filmRect(side), s = rect.w / SET.w;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!bitmap) return;
    onCanvas = bitmap.f;
    ctx.drawImage(bitmap.image, rect.x + bitmap.x * s, rect.y + bitmap.y * s, bitmap.w * s, bitmap.h * s);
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
  // shows: the chapter whose bag is on screen, from the one before the films to the last film. turn: the turn to another.
  // heading: where go() is taking the strip, so that the turn needn't wait to see which chapter it stops on.
  let shows = BEFORE, turn = null, heading = null, movedAt = 0, sideNow = 0, arrivedAt = 0, lagging = false;
  const reveal = chapters.map(() => 1); // how far each chapter's copy has faded in after its turn
  const width = () => Math.max(1, track.clientWidth);
  function read() { target = clamp(track.scrollLeft / width(), 0, LAST); }
  function go(i) { heading = clamp(i, 0, LAST); movedAt = performance.now(); kick(); track.classList.remove('is-dragging'); track.scrollTo({ left: clamp(i, 0, LAST) * width(), behavior: 'smooth' }); }
  function kick() { if (!raf) raf = requestAnimationFrame(tick); }
  /* The bag's place on the strip. It waits at either end of the films until it is the right bag to go on with: the one
     the chapters before them show, or the last film. */
  function goal() {
    if (bag < BEFORE) return Math.min(current, BEFORE);
    if (bag > LAST_FILM) return Math.max(current, LAST_FILM);
    return clamp(current, turn || shows !== BEFORE ? BEFORE : 0, turn || shows !== LAST_FILM ? LAST_FILM : LAST);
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
    if (chapters[k + 1].spin) { bag = gap > 0 ? Math.min(to, k + 1) : Math.max(to, k); return; }
    // give the frames of a move a moment to arrive, unless the strip is already further on
    if (Number.isInteger(bag) && Math.abs(gap) <= 1 && legWaited < 2000 && !coarse(legFrames(k + 1)).every(unpacked)) { legWaited += dt; return; }
    legWaited = 0;
    const step = Math.max(1, Math.abs(target - bag)) * dt / LEG_MS;
    bag = Math.abs(gap) <= step ? to : bag + Math.sign(gap) * step;
  }
  // Starts and runs the turns.
  function runTurn(dt) {
    const want = clamp(heading ?? Math.round(target), BEFORE, LAST_FILM);
    if (bag < BEFORE) shows = BEFORE; else if (bag > LAST_FILM) shows = LAST_FILM;
    if (turn && !turn.ms && turn.to !== want) turn = null; // not started, and no longer wanted
    if (!turn && want !== shows && inFilms(bag)) {
      const list = turnFrames(want, shows), length = want === BEFORE ? BACK_MS : SPIN_MS;
      // when the bag is side-on and the film changes: gentle() run backwards
      const sideOn = length * Math.acos(1 - 2 * (quarter - .5) / (list.length - 1)) / Math.PI;
      turn = { to: want, list, length, sideOn, ms: 0, waited: 0, side: 0 };
      plan();
    }
    if (!turn) return;
    if (!turn.ms) {
      turn.waited += dt;
      if (!turnReady() && turn.waited <= WAIT_MS) return;
      turn.side = sideNow; turn.ms = 1;
    } else turn.ms += dt * (want === turn.to ? 1 : 2); // hurried along once the strip is going elsewhere
    if (turn.ms >= turn.length) { shows = turn.to; turn = null; plan(); for (let n = 0; n < 3; n++) unpack(); }
    kick();
  }
  // The stage colour and the copy of the films wait for the bag: the colour changes around the moment it is side-on
  // and the copy follows. If the turn is late (its frames are still loading), they go ahead after LATE_MS.
  const COLOUR_MS = 600, COPY_MS = 300, LATE_MS = 700; // COLOUR_MS: the CSS transition of .sf-stage
  const late = () => performance.now() - arrivedAt > LATE_MS;
  function theme(i) { // the chapter whose colour the stage has
    if (!inFilms(i) && !turn || late()) return i;
    return turn && turn.ms >= turn.sideOn - COLOUR_MS / 2 ? turn.to : shows;
  }
  const copyDue = n => !inFilms(n) || late() || (turn ? turn.to === n && turn.ms >= turn.sideOn - COPY_MS : shows === n);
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
    // in the films the bag turns in its own time; elsewhere the strip's place says which frame it is
    const frame = turnUnderWay() ? frameAt(turn.list, gentle(clamp(turn.ms / turn.length, 0, 1)))
      : inFilms(bag) ? rest[shows] : frameAt(legFrames(k + 1), t);
    let side = lerp(chapters[k].side, chapters[k + 1].side, smooth(t));
    if (turnUnderWay()) side = lerp(turn.side, side, gentle(clamp(turn.ms / (turn.length * .6), 0, 1))); // crosses as it turns
    sideNow = side;
    const key = `${frame}|${side.toFixed(4)}|${W}x${H}`;
    if (key !== lastKey || shown !== frame) { draw(frame, side); lastKey = key; shown = frame; }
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
      read(); bag = current = target; heading = turn = null; shows = BEFORE; lagging = false; kick();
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
    runTurn(dt);
    reveal.forEach((held, n) => { // copy fades in when its bag has come round, and is hidden again once the strip has left it
      const next = Math.abs(current - n) > .5 && inFilms(n) ? 0 : copyDue(n) ? Math.min(1, held + dt / COPY_MS) : held;
      if (next !== held) { reveal[n] = next; kick(); }
    });
    if (theme(i) !== lastTheme) kick();
    const landed = still && Math.abs(bag - i) < .01;
    if (i !== settledOn) { settledOn = i; elapsed = 0; } // arrived on a new chapter, however it got there
    const turnWaits = inFilms(i) && (turn ? !turn.ms : shows !== i); // the 6 seconds don't run while a turn waits for frames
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
