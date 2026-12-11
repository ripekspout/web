/* Scroll film (the hero). The stage stays pinned while the page scrolls through the section, and the scroll position
   picks a frame of a pre-rendered image sequence of the bag (assets/film/, made by design/scroll-film/render.mjs).
   Each chapter of copy in the HTML says which frames it covers (data-frames), how long it lasts in screen heights
   ×100 (data-vh), the stage colour (data-bg), where the bag sits across the screen (data-side, a share of the width)
   and which side its copy is on (data-copy). Between chapters the bag slides to its new place while the copy is
   faded out. After the last chapter the stage shrinks into the configurator's green box, and the bag with it, so
   the film hands over to the live 3D viewer, which opens in the same pose as the last frame.

   Frames load in a sensible order (the first one, then every fourth, then the rest), and until a frame has loaded
   the nearest loaded one is drawn, so scrolling never waits. Phones and tall screens get the portrait set.
   With reduced motion, data saver, or no createImageBitmap, nothing here runs and the section stays a plain hero. */
(() => {
  const root = document.querySelector('.sf');
  if (!root) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData || !('createImageBitmap' in window)) return;

  const stage = root.querySelector('.sf-stage');
  const canvas = root.querySelector('.sf-canvas');
  const ctx = canvas.getContext('2d');
  const chapters = [...root.querySelectorAll('.sf-chapter')].map(el => {
    const [from, to] = el.dataset.frames.split('-').map(Number);
    const hex = parseInt(el.dataset.bg.slice(1), 16);
    const light = (.299 * (hex >> 16) + .587 * (hex >> 8 & 255) + .114 * (hex & 255)) / 255 > .6;
    return { el, from, to, vh: Number(el.dataset.vh), bg: el.dataset.bg, light, side: Number(el.dataset.side), right: el.dataset.copy === 'right' };
  });
  const bars = [...root.querySelectorAll('.sf-progress b')];
  const filmNames = [...root.querySelectorAll('[data-sf-film]')];
  const FILM_ORDER = ['white', 'clear', 'kraft', 'alufoil']; // as in design/scroll-film/path.js: one per quarter turn
  const FILMS_CHAPTER = chapters.findIndex(c => c.el.contains(filmNames[0]));
  const FRAMES = chapters[chapters.length - 1].to;
  const TAIL = 80;   // screen heights ×100 after the last chapter, while the stage shrinks into the configurator's box
  const FADE = .15;  // share of a chapter at each end in which its copy fades, and the bag slides to the next place
  let length = 0;
  for (const c of chapters) { c.s0 = length; length += c.vh; c.s1 = length; }
  const TOTAL = length + TAIL;

  const portrait = window.matchMedia('(orientation: portrait)').matches;
  const SET = portrait ? { dir: 'mobile', w: 900, h: 1200 } : { dir: 'desktop', w: 1280, h: 800 };
  const stacked = window.matchMedia('(max-width: 820px), (orientation: portrait)'); // bag on top, copy underneath
  const preview = document.querySelector('.config-preview'), viewer = document.getElementById('config-stage');

  root.style.height = `calc(${TOTAL}vh + 100svh)`;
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
    shown = -1; kick();
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
  // Where the frame goes while the film plays: the whole frame fitted to the stage, moved sideways by `side`.
  // Stacked: across the full width at the top, with the copy below.
  function filmRect(side) {
    const s = Math.min(W / SET.w, H / SET.h), w = SET.w * s, h = SET.h * s;
    if (stacked.matches) return { x: (W - w) / 2, y: Math.min(H * .05, 40), w, h, fade: true };
    return { x: (W - w) / 2 + W * side, y: (H - h) / 2, w, h };
  }
  // The configurator's box, as it will sit when it comes into view: its size and its place across the screen,
  // centred in the screen's height. The bag is fitted to the 3D view's height, as the live viewer frames it.
  function cardRects() {
    const box = preview.getBoundingClientRect(), view = viewer.getBoundingClientRect();
    const h = Math.min(box.height, H - 48), top = (H - h) / 2;
    const s = view.height / SET.h, w = SET.w * s;
    return {
      card: { left: box.left, top, right: W - box.right, bottom: H - top - h },
      bag: { x: view.left + view.width / 2 - w / 2, y: top + (view.top - box.top), w, h: view.height },
    };
  }
  function draw(frame, side, landing) {
    const bitmap = nearest(frame);
    let rect = filmRect(side);
    if (landing > 0 && preview && viewer) {
      const { card, bag } = cardRects(), e = smooth(landing);
      rect = { x: lerp(rect.x, bag.x, e), y: lerp(rect.y, bag.y, e), w: lerp(rect.w, bag.w, e), h: lerp(rect.h, bag.h, e), fade: rect.fade && e < .5 };
      stage.style.clipPath = `inset(${card.top * e}px ${card.right * e}px ${card.bottom * e}px ${card.left * e}px round ${32 * e}px)`;
    } else stage.style.clipPath = '';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!bitmap) return;
    ctx.drawImage(bitmap, rect.x, rect.y, rect.w, rect.h);
    if (rect.fade) { // the frame ends above the copy: fade its lower edge so a close-up isn't cut by a hard line
      const top = rect.y + rect.h * .8, fade = ctx.createLinearGradient(0, top, 0, rect.y + rect.h);
      fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = fade; ctx.fillRect(0, top, W, rect.h * .2 + 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    root.classList.add('has-frame');
  }

  /* Scroll position → chapter, frame, bag place and copy */
  function at(progress) {
    const v = progress * TOTAL;
    if (v >= length) return { i: chapters.length - 1, local: 1, frame: FRAMES, landing: clamp((v - length) / TAIL, 0, 1), v };
    const i = Math.max(0, chapters.findIndex(c => v < c.s1));
    const c = chapters[i], local = (v - c.s0) / c.vh;
    return { i, local, frame: Math.round(c.from + (c.to - c.from) * local), landing: 0, v };
  }
  function sideAt(v) {
    for (let k = 0; k < chapters.length - 1; k++) {
      const a = chapters[k].s1 - FADE * chapters[k].vh, b = chapters[k].s1 + FADE * chapters[k + 1].vh;
      if (v < a) return chapters[k].side;
      if (v <= b) return lerp(chapters[k].side, chapters[k + 1].side, smooth((v - a) / (b - a)));
    }
    return chapters[chapters.length - 1].side;
  }

  let target = 0, current = 0, raf = 0, lastChapter = -1, lastKey = '';
  function read() {
    const box = root.getBoundingClientRect();
    target = clamp(-box.top / Math.max(1, box.height - H), 0, 1);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(tick); }
  function tick() {
    raf = 0;
    current += (target - current) * .18;
    if (Math.abs(target - current) < .0003) current = target;
    const { i, local, frame, landing, v } = at(current);
    const side = sideAt(v);
    const key = `${frame}|${side.toFixed(4)}|${landing.toFixed(4)}|${W}x${H}`;
    if (key !== lastKey || shown !== frame) { draw(frame, side, landing); lastKey = key; shown = frame; }
    if (i !== lastChapter) {
      lastChapter = i;
      stage.style.backgroundColor = chapters[i].bg;
      root.classList.toggle('is-light', chapters[i].light);
    }
    if (i === FILMS_CHAPTER) {
      const c = chapters[i], film = FILM_ORDER[Math.min(3, Math.floor((frame - c.from) / (c.to - c.from + 1) * 4))];
      filmNames.forEach(span => { span.hidden = span.dataset.sfFilm !== film; });
    }
    chapters.forEach((c, k) => {
      let opacity = 0, y = 30;
      if (k === i) {
        const fadeIn = k === 0 ? 1 : clamp(local / FADE, 0, 1);
        const fadeOut = k === chapters.length - 1 ? 1 - clamp(landing / .4, 0, 1) : clamp((1 - local) / FADE, 0, 1);
        opacity = Math.min(fadeIn, fadeOut);
        y = (1 - fadeIn) * 30 - (1 - fadeOut) * 30;
      }
      c.el.style.opacity = opacity.toFixed(3);
      c.el.style.visibility = opacity > 0 ? 'visible' : 'hidden';
      // side by side the copy is centred in the stage's height; stacked it sits at the bottom
      c.el.style.transform = stacked.matches ? `translateY(${y.toFixed(1)}px)` : `translateY(calc(-50% + ${y.toFixed(1)}px))`;
    });
    bars.forEach((bar, k) => { bar.style.transform = `scaleX(${k < i ? 1 : k === i ? local : 0})`; });
    if (current !== target) kick();
  }

  window.addEventListener('scroll', () => { read(); kick(); }, { passive: true });
  window.addEventListener('resize', () => { resize(); read(); });
  resize(); read(); current = target; kick();
})();
