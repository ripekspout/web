/* Scroll film (the hero), as a sideways strip. The stage is one screen tall and stays in the page's flow, so the page
   scrolls past it as normal. Dragging with the mouse, swiping, a trackpad's sideways scroll or the progress bars
   move between its chapters (arrow buttons appear for keyboard users), and as the strip moves, the bag plays the frames that lead to the next
   chapter: a pre-rendered image sequence (assets/film/, made by design/scroll-film/render.mjs). Each chapter of copy
   in the HTML says which frames it covers (data-frames), the stage colour (data-bg), where the bag sits across the
   screen (data-side, a share of the width) and which side its copy is on (data-copy). Resting on a chapter shows the
   last frame of its range (the first chapter shows frame 1), and between two chapters the bag slides to its new
   place while one chapter's copy fades out and the next fades in. It also moves on by itself, and loops.

   Frames load in a sensible order (the first one, then every fourth, then the rest), and until a frame has loaded
   the nearest loaded one is drawn, so moving never waits. Phones and tall screens get the portrait set.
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
    return { el, from, to, bg: el.dataset.bg, light, side: Number(el.dataset.side) };
  });
  const LAST = chapters.length - 1;
  const rest = chapters.map((c, i) => i === 0 ? 1 : c.to); // the frame shown while resting on each chapter
  const bars = [...root.querySelectorAll('.sf-progress b')];
  const filmNames = [...root.querySelectorAll('[data-sf-film]')];
  const FILM_ORDER = ['white', 'clear', 'kraft', 'alufoil']; // as in design/scroll-film/path.js: one per quarter turn
  const FILMS_CHAPTER = chapters.findIndex(c => c.el.contains(filmNames[0]));
  const FRAMES = chapters[LAST].to;
  // The films chapter doesn't rest on one frame: over its 6 seconds it shows each film for a quarter of the time, at
  // the middle of that film's quarter turn, cross-fading from one to the next. The strip arrives on the first of these
  // frames and leaves from the last, so the films are never flicked through during a slide.
  const FILM_KEYS = FILMS_CHAPTER < 0 ? [] : [0, 1, 2, 3].map(q => {
    const c = chapters[FILMS_CHAPTER];
    return Math.round(c.from + (c.to - c.from + 1) * (q + .5) / 4);
  });
  const restIn = rest.slice(), restOut = rest.slice();
  if (FILMS_CHAPTER >= 0) { restIn[FILMS_CHAPTER] = FILM_KEYS[0]; restOut[FILMS_CHAPTER] = FILM_KEYS[3]; }
  const XFADE = .3; // share of each film's time spent cross-fading into the next

  const portrait = window.matchMedia('(orientation: portrait)').matches;
  const SET = portrait ? { dir: 'mobile', w: 900, h: 1200 } : { dir: 'desktop', w: 1280, h: 800 };
  const stacked = window.matchMedia('(max-width: 820px), (orientation: portrait)'); // bag on top, copy underneath

  // One empty panel in the strip per chapter: the strip only gives the sideways scroll; the stage draws everything.
  chapters.forEach(() => track.append(document.createElement('div')));
  root.classList.add('is-live');

  /* Frames */
  const bitmaps = new Array(FRAMES + 1);
  const order = [1];
  for (let f = 5; f <= FRAMES; f += 4) order.push(f);
  order.push(FRAMES);
  for (let f = 2; f <= FRAMES; f++) if (!order.includes(f)) order.push(f);
  let next = 0;
  async function loadNext() {
    while (next < order.length) {
      const f = order[next++];
      try {
        const response = await fetch(`/assets/film/${SET.dir}/bag_${String(f).padStart(4, '0')}.webp`);
        if (!response.ok) continue;
        bitmaps[f] = await createImageBitmap(await response.blob());
        if (Math.abs(f - shown) < 6 || f === 1) { shown = -1; kick(); } // a closer frame than the one on screen
      } catch { /* a missing frame: its neighbours stand in */ }
    }
  }
  for (let i = 0; i < 6; i++) loadNext();
  function nearest(f) {
    for (let d = 0; d <= FRAMES; d++) {
      if (bitmaps[f - d]) return bitmaps[f - d];
      if (bitmaps[f + d]) return bitmaps[f + d];
    }
    return null;
  }

  /* Drawing */
  let W = 0, H = 0, DPR = 1, shown = -1;
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = stage.clientWidth; H = stage.clientHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    shown = -1; lastKey = ''; kick();
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
  // Where the frame goes: the whole frame fitted to the stage, moved sideways by `side`.
  // Stacked: across the full width at the top, with the copy below.
  function filmRect(side) {
    const s = Math.min(W / SET.w, H / SET.h), w = SET.w * s, h = SET.h * s;
    if (stacked.matches) return { x: (W - w) / 2, y: Math.min(H * .05, 40), w, h, fade: true };
    return { x: (W - w) / 2 + W * side, y: (H - h) / 2, w, h };
  }
  function draw(frame, side, frame2 = 0, mix = 0) {
    const bitmap = nearest(frame), rect = filmRect(side);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!bitmap) return;
    ctx.drawImage(bitmap, rect.x, rect.y, rect.w, rect.h);
    const over = frame2 && mix > 0 ? nearest(frame2) : null; // cross-fading into another frame
    if (over) { ctx.globalAlpha = mix; ctx.drawImage(over, rect.x, rect.y, rect.w, rect.h); ctx.globalAlpha = 1; }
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
  let target = 0, current = 0, raf = 0, lastChapter = -1, lastKey = '';
  const width = () => Math.max(1, track.clientWidth);
  function read() { target = clamp(track.scrollLeft / width(), 0, LAST); }
  function go(i) { track.classList.remove('is-dragging'); track.scrollTo({ left: clamp(i, 0, LAST) * width(), behavior: 'smooth' }); }
  function kick() { if (!raf) raf = requestAnimationFrame(tick); }
  function tick() {
    raf = 0;
    current += (target - current) * .18;
    if (Math.abs(target - current) < .0005) current = target;
    const k = Math.min(LAST - 1, Math.floor(current)), t = current - k;
    let frame = Math.round(lerp(restOut[k], restIn[k + 1], t)), frame2 = 0, mix = 0, filmAt = -1;
    const side = lerp(chapters[k].side, chapters[k + 1].side, smooth(t));
    const i = Math.round(current);
    if (i === FILMS_CHAPTER && Math.abs(current - i) < .01) { // resting on the films: one film per quarter of the timer
      const f = clamp(elapsed / AUTO_MS, 0, .9999) * 4, q = Math.floor(f), r = f - q;
      frame = FILM_KEYS[q]; filmAt = q;
      if (q < 3 && r > 1 - XFADE) { frame2 = FILM_KEYS[q + 1]; mix = smooth((r - (1 - XFADE)) / XFADE); if (mix > .5) filmAt = q + 1; }
    }
    const key = `${frame}|${frame2}|${mix.toFixed(3)}|${side.toFixed(4)}|${W}x${H}`;
    if (key !== lastKey || shown !== frame) { draw(frame, side, frame2, mix); lastKey = key; shown = frame; }
    if (i !== lastChapter) {
      lastChapter = i;
      stage.style.backgroundColor = chapters[i].bg;
      root.classList.toggle('is-light', chapters[i].light);
      document.documentElement.classList.toggle('sf-light', chapters[i].light); // the header needs its dark bar over a light stage
      prevBtn.disabled = i === 0;
      nextBtn.disabled = i === LAST;
    }
    if (FILMS_CHAPTER >= 0) {
      const c = chapters[FILMS_CHAPTER];
      const f = clamp(frame, c.from, c.to);
      const film = FILM_ORDER[filmAt >= 0 ? filmAt : Math.min(3, Math.floor((f - c.from) / (c.to - c.from + 1) * 4))];
      filmNames.forEach(span => { span.hidden = span.dataset.sfFilm !== film; });
    }
    chapters.forEach((c, n) => {
      const d = current - n, opacity = clamp(1 - Math.abs(d) * 2.2, 0, 1), y = clamp(d, -1, 1) * -30;
      c.el.style.opacity = opacity.toFixed(3);
      c.el.style.visibility = opacity > 0 ? 'visible' : 'hidden';
      c.el.inert = opacity < .5;
      // side by side the copy is centred in the stage's height; stacked it sits at the bottom
      c.el.style.transform = stacked.matches ? `translateY(${y.toFixed(1)}px)` : `translateY(calc(-50% + ${y.toFixed(1)}px))`;
    });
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
  let onScreen = true, focused = false, restarting = false, elapsed = 0, settledOn = -1, last = 0;
  const resetTimer = () => { elapsed = 0; paintBars(); };
  ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(type => stage.addEventListener(type, resetTimer, { passive: true }));
  root.addEventListener('focusin', () => { focused = true; });
  root.addEventListener('focusout', () => { focused = false; });
  function paintBars() {
    const i = Math.round(current), fill = clamp(elapsed / AUTO_MS, 0, 1);
    bars.forEach((bar, n) => { bar.style.transform = `scaleX(${n < i ? 1 : n === i ? fill.toFixed(4) : 0})`; });
  }
  function restart() {
    restarting = true;
    stage.classList.add('is-restarting');
    setTimeout(() => {
      track.scrollTo({ left: 0, behavior: 'instant' });
      read(); current = target; kick();
      stage.classList.remove('is-restarting');
      restarting = false;
    }, 450);
  }
  function timer(now) {
    const dt = last ? Math.min(100, now - last) : 0;
    last = now;
    const i = Math.round(current), still = Math.abs(current - i) < .01 && Math.abs(target - i) < .01;
    if (i !== settledOn) { settledOn = i; elapsed = 0; } // arrived on a new chapter, however it got there
    if (still && !focused && !drag && !restarting) {
      elapsed += dt;
      if (elapsed >= AUTO_MS) { // the bar stays full until the next chapter arrives and resets it
        if (i >= LAST) restart(); else go(i + 1);
      }
    }
    paintBars();
    if (i === FILMS_CHAPTER) kick(); // the films chapter changes picture with the timer
    if (onScreen && !document.hidden) requestAnimationFrame(timer); else { last = 0; timerOn = false; }
  }
  let timerOn = false;
  const startTimer = () => { if (!timerOn && onScreen && !document.hidden) { timerOn = true; last = 0; requestAnimationFrame(timer); } };
  new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; startTimer(); }).observe(root);
  document.addEventListener('visibilitychange', startTimer);
  window.addEventListener('resize', () => { resize(); track.scrollLeft = Math.round(target) * width(); read(); });
  resize(); read(); current = target; kick();
})();
