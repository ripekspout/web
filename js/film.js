/* Scroll film (the hero), as a sideways strip. The stage is one screen tall and stays in the page's flow, so the page
   scrolls past it as normal. Dragging with the mouse, swiping, a trackpad's sideways scroll or the progress bars
   move between its chapters (arrow buttons appear for keyboard users), and as the strip moves, the bag plays the frames that lead to the next
   chapter: a pre-rendered image sequence (assets/film/, made by design/scroll-film/render.mjs). Each chapter of copy
   in the HTML says which frames it covers (data-frames), the stage colour (data-bg), where the bag sits across the
   screen (data-side, a share of the width) and which side its copy is on (data-copy). Resting on a chapter shows the
   last frame of its range (the first chapter shows frame 1; the films chapters, below, spin instead), and between two chapters the bag slides to its new
   place while one chapter's copy fades out and the next fades in. It also moves on by itself, and loops.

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
      lead: el.dataset.lead ? Number(el.dataset.lead.split('-')[0]) : from }; // where its leaving quarter-turn starts
  });
  const LAST = chapters.length - 1;
  const rest = chapters.map((c, i) => i === 0 ? 1 : c.to); // the frame shown while resting on each chapter
  const bars = [...root.querySelectorAll('.sf-progress b')];
  // The films chapters (data-film): each one's frames are a full turn of the bag in that film, and every turn starts
  // from the same angle (design/scroll-film/path.js). Each time the strip arrives on one, the bag spins round once
  // (SPIN_MS) and then rests: for the first quarter of the turn it is still the film it came from, and it changes
  // to the new film as it passes side-on, so the film changes during the spin rather than with a cut.
  // White's own turn opens low with the cap off, so it has extra frames for leaving it (data-lead).
  const FRAMES = Math.max(...chapters.map(c => c.to), ...chapters.filter(c => c.el.dataset.lead).map(c => Number(c.el.dataset.lead.split('-')[1])));
  const restIn = rest.slice(), restOut = rest.slice();
  chapters.forEach((c, n) => { if (c.spin) { restIn[n] = c.from; restOut[n] = c.to; } });
  let spinMs = 0, spunOn = -1, cameFrom = -1; // time since coming to rest on chapter spunOn; the one before it
  function spinFrame() { // where chapter spunOn's turn has got to
    const c = chapters[spunOn], n = c.to - c.from, at = snap((stacked.matches ? gentle : smooth)(clamp(spinMs / SPIN_MS, 0, 1)) * n);
    const prev = chapters[cameFrom];
    return prev && prev.spin && prev !== c && at < n / 4 && prev.to - prev.from === n ? prev.lead + at : c.from + at;
  }

  const portrait = window.matchMedia('(orientation: portrait)').matches;
  // bag: the part of a films chapter's frame the bag turns in (x, y, width, height); the rest of it is empty
  const SET = portrait ? { dir: 'mobile', w: 900, h: 1200, bag: [160, 160, 540, 880] } : { dir: 'desktop', w: 1280, h: 800, bag: [440, 100, 370, 600] };
  const stacked = window.matchMedia('(max-width: 820px), (orientation: portrait)'); // bag on top, copy underneath
  // A swipe is over in a moment, so on phones the bag takes its own time: slower turns, and LEG_MS to play the frames
  // between two chapters, rather than rushing through them with the strip.
  const SPIN_MS = stacked.matches ? 2200 : 1600, LEG_MS = 1100;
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
  const resting = [...new Set([1, ...restIn, ...restOut, ...chapters.map(c => c.lead)])];
  function turnFrames(n, before) { // the frames chapter n's turn draws, arriving from chapter `before`
    const c = chapters[n], prev = chapters[before], quarter = Math.ceil((c.to - c.from) / 4);
    return prev && prev.spin && prev !== c ? [...range(prev.lead, prev.lead + quarter - 1), ...range(c.from + quarter, c.to)] : range(c.from, c.to);
  }
  // the frames between resting on the chapter before n and resting on n
  const legFrames = (n, before) => chapters[n].spin ? turnFrames(n, before) : n === 0 ? [1]
    : range(chapters[n - 1].spin ? chapters[n].from : restOut[n - 1], chapters[n].to);
  // the in-between frames of a list of whole ones; there are none between two chapters
  const runs = chapters.flatMap(c => [[c.from, c.to], ...(c.lead !== c.from ? [[c.lead, FRAMES]] : [])]);
  const halves = list => STEP === 1 ? [] : list.filter(f => list.includes(f + 1) && runs.some(([a, b]) => f >= a && f < b)).map(f => f + .5);
  const after = n => n >= LAST ? 0 : n + 1;
  // every fourth frame first, so that a move made early still has even steps
  const coarse = list => list.filter((_, n) => n % 4 === 0 || n === list.length - 1);
  const spread = list => [...new Set([...coarse(list), ...list.filter((_, n) => n % 2 === 0), ...list])];
  let queue = [], keep = new Set(), planned = '';
  function plan() { // called when the chapter on screen or the turn under way changes
    const i = Math.max(0, lastChapter), turning = chapters[spunOn]?.spin && spinMs < SPIN_MS;
    const key = `${i}|${spunOn}|${cameFrom}|${turning}|${Math.floor(bag)}|${Math.ceil(bag)}`;
    if (key === planned) return;
    planned = key;
    const withHalves = list => [...spread(list), ...halves(list)];
    const now = [...(turning ? withHalves(turnFrames(spunOn, cameFrom)) : []), ...(i !== spunOn || !chapters[i].spin ? withHalves(legFrames(i, spunOn)) : [])];
    if (Math.abs(bag - i) <= 2) // the bag is still on its way here: the chapters in between
      for (let n = Math.min(Math.floor(bag), i) + 1; n <= Math.max(Math.ceil(bag), i); n++) if (!chapters[n].spin) now.unshift(...withHalves(legFrames(n, n - 1)));
    const near = [...new Set([...now, restIn[i], restOut[i], ...withHalves(legFrames(after(i), i)), ...resting])];
    keep = new Set(near);
    queue = near.slice();
    for (let n = after(after(i)), from = after(i); n !== i; from = n, n = after(n)) queue.push(...spread(legFrames(n, from)));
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
  const turnUnderWay = () => chapters[spunOn]?.spin && spinMs > 0 && spinMs < SPIN_MS;
  const unpacked = f => bitmaps.has(f) || failed.has(f);
  const turnReady = () => {
    const list = turnFrames(spunOn, cameFrom);
    return list.every(unpacked) && (waited > HALF_WAIT_MS || halves(list).every(unpacked));
  };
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
  let target = 0, current = 0, bag = 0, raf = 0, // bag: where the bag has got to, which on phones lags the strip
    lastChapter = -1, lastKey = '';
  const width = () => Math.max(1, track.clientWidth);
  function read() { target = clamp(track.scrollLeft / width(), 0, LAST); }
  function go(i) { track.classList.remove('is-dragging'); track.scrollTo({ left: clamp(i, 0, LAST) * width(), behavior: 'smooth' }); }
  function kick() { if (!raf) raf = requestAnimationFrame(tick); }
  // How far the bag moves on its way to the strip's place in dt: all the way on wide screens and between chapters that
  // share no frames, otherwise at the pace that plays one chapter's frames in LEG_MS (more chapters, no longer).
  function follow(dt) {
    const gap = current - bag;
    if (!stacked.matches || !gap) { bag = current; return; }
    if (turnUnderWay()) return; // finish the turn first
    const k = clamp(gap > 0 ? Math.floor(bag + 1e-6) : Math.ceil(bag - 1e-6) - 1, 0, LAST - 1);
    if (chapters[k + 1].spin) { bag = gap > 0 ? Math.min(current, k + 1) : Math.max(current, k); return; }
    // give the frames of a move a moment to arrive, unless the strip is already further on
    if (Number.isInteger(bag) && Math.abs(gap) <= 1 && legWaited < 2000 && !coarse(legFrames(k + 1, k)).every(unpacked)) { legWaited += dt; return; }
    legWaited = 0;
    const step = Math.max(1, Math.abs(target - bag)) * dt / LEG_MS;
    bag = Math.abs(gap) <= step ? current : bag + Math.sign(gap) * step;
  }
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
    if (!stacked.matches) bag = current;
    const k = Math.min(LAST - 1, Math.floor(bag)), t = bag - k;
    let frame = snap(lerp(restOut[k], restIn[k + 1], t));
    const side = lerp(chapters[k].side, chapters[k + 1].side, smooth(t));
    const i = Math.round(current);
    const waiting = chapters[spunOn]?.spin ? spinFrame() : null; // the film the bag shows until it spins on; a turn it is still in finishes
    if (chapters[k].spin && chapters[k + 1].spin) frame = waiting ?? restOut[k]; // sliding between films: the bag waits
    const at = Math.round(bag), there = chapters[at].spin && Math.abs(bag - at) < .01;
    if (there && spunOn !== at) frame = waiting ?? restIn[at]; // arriving
    else if (there) frame = spinFrame(); // come to rest on a film: one turn, then rest
    const key = `${frame}|${side.toFixed(4)}|${W}x${H}`;
    if (key !== lastKey || shown !== frame) { draw(frame, side); lastKey = key; shown = frame; }
    if (i !== lastChapter) {
      lastChapter = i;
      stage.style.backgroundColor = chapters[i].bg;
      root.classList.toggle('is-light', chapters[i].light);
      document.documentElement.classList.toggle('sf-light', chapters[i].light); // the header needs its dark bar over a light stage
      prevBtn.disabled = i === 0;
      nextBtn.disabled = i === LAST;
    }
    chapters.forEach((c, n) => {
      const d = current - n, opacity = clamp(1 - Math.abs(d) * 2.2, 0, 1), y = clamp(d, -1, 1) * -30;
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

  track.addEventListener('scroll', () => { read(); kick(); }, { passive: true });

  /* Moving on by itself: after 6 seconds on a chapter, to the next one, and after the last one back to the first, with
     a quick fade instead of rewinding the film. The chapter's progress bar fills over those 6 seconds; the bars before
     it are full and the ones after it empty. The timer starts again whenever someone drags, swipes, scrolls it, clicks
     a bar or presses a key in it, and it pauses while the hero is off screen, the tab is hidden, or focus is inside it. */
  const AUTO_MS = 6000;
  let onScreen = true, focused = false, restarting = false, elapsed = 0, settledOn = -1, last = 0, waited = 0, legWaited = 0;
  const resetTimer = () => { elapsed = 0; paintBars(); };
  ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(type => stage.addEventListener(type, resetTimer, { passive: true }));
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
      read(); bag = current = target; kick();
      stage.classList.remove('is-restarting');
      restarting = false;
    }, 450);
  }
  function timer(now) {
    const dt = last ? Math.min(100, now - last) : 0;
    last = now;
    const i = Math.round(current), still = Math.abs(current - i) < .01 && Math.abs(target - i) < .01;
    const before = bag; follow(dt); if (bag !== before) kick();
    const landed = still && Math.abs(bag - i) < .01;
    if (i !== settledOn) { settledOn = i; elapsed = 0; } // arrived on a new chapter, however it got there
    if (landed && i !== spunOn && !turnUnderWay()) { // ...and come to rest on it
      const skipped = chapters[spunOn]?.spin && spinMs === 0; // the last turn never got its frames: the bag is still the film before
      const on = skipped ? cameFrom : spunOn;
      spunOn = i; cameFrom = on; waited = 0;
      spinMs = on === i ? SPIN_MS : 0; // back on the film it never left: nothing to turn
      plan();
    }
    if (chapters[spunOn]?.spin && spinMs === 0) { waited += dt; if (turnReady() || waited > WAIT_MS) { spinMs = 1; kick(); } }
    else if (spinMs < SPIN_MS) { spinMs += dt * (i === spunOn ? 1 : 2); kick(); /* hurried along once the strip has moved on */ if (spinMs >= SPIN_MS) { plan(); for (let n = 0; n < 3; n++) unpack(); } }
    const turnWaits = chapters[i].spin && (spunOn !== i || spinMs === 0); // the 6 seconds start with the turn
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
  window.addEventListener('resize', () => { resize(); track.scrollLeft = Math.round(target) * width(); read(); });
  resize(); read(); bag = current = target; kick();
})();
