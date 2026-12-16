/* Halftone lens on the hero: the bag under the mouse turns into print dots, a nod to the artwork REPACK prints on it.
   It reads the canvas js/film.js draws, so it shows nothing until a frame is there. */
(() => {
  const root = document.querySelector('.sf');
  if (!root) return;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const stage = root.querySelector('.sf-stage');
  const film = root.querySelector('.sf-canvas');
  const lens = document.createElement('canvas');
  lens.className = 'sf-halftone';
  lens.setAttribute('aria-hidden', 'true');
  film.after(lens);
  const ctx = lens.getContext('2d');

  const RADIUS = 150; // lens radius, CSS pixels
  const CELL = 10;    // dot spacing, CSS pixels
  const FOLLOW = .18; // how quickly the lens catches up with the pointer, per frame
  const N = Math.ceil(RADIUS * 2 / CELL);
  const sample = document.createElement('canvas');
  sample.width = sample.height = N;
  const sctx = sample.getContext('2d', { willReadFrequently: true });

  let W = 0, H = 0, DPR = 1;
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = stage.clientWidth; H = stage.clientHeight;
    lens.width = Math.round(W * DPR); lens.height = Math.round(H * DPR);
  }
  resize();
  new ResizeObserver(resize).observe(stage);

  let px = 0, py = 0, x = 0, y = 0, inside = false, strength = 0, raf = 0;
  stage.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = stage.getBoundingClientRect();
    px = e.clientX - r.left; py = e.clientY - r.top;
    if (!inside) { x = px; y = py; } // start where the pointer comes in, not where it left
    inside = true; kick();
  });
  stage.addEventListener('pointerleave', () => { inside = false; kick(); });

  function kick() { if (!raf) raf = requestAnimationFrame(tick); }

  function stageRGB() {
    const m = getComputedStyle(stage).backgroundColor.match(/\d+(\.\d+)?/g) || [0, 0, 0];
    return m.slice(0, 3).map(Number);
  }

  function tick() {
    raf = 0;
    x += (px - x) * FOLLOW; y += (py - y) * FOLLOW;
    strength += ((inside ? 1 : 0) - strength) * .12;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, lens.width, lens.height);
    if (strength < .01 && !inside) { strength = 0; return; }
    if (root.classList.contains('has-frame')) paint();
    const settled = Math.abs(px - x) < .3 && Math.abs(py - y) < .3 && Math.abs((inside ? 1 : 0) - strength) < .01;
    // keep going while the lens moves or fades, and while the film under it may be changing
    if (!settled || inside) raf = requestAnimationFrame(tick);
  }

  function paint() {
    // Start on whole cells of the page, so the dot grid stays put as the lens moves over it.
    const gx = Math.floor((x - RADIUS) / CELL) * CELL, gy = Math.floor((y - RADIUS) / CELL) * CELL;
    sctx.clearRect(0, 0, N, N);
    sctx.drawImage(film, gx * DPR, gy * DPR, N * CELL * DPR, N * CELL * DPR, 0, 0, N, N);
    const data = sctx.getImageData(0, 0, N, N).data;
    if (!data.some((v, k) => k % 4 === 3 && v)) return; // no bag under the lens
    const [br, bg, bb] = stageRGB();
    const lum = (r, g, b) => .299 * r + .587 * g + .114 * b, base = lum(br, bg, bb);

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    // Cover the film inside the lens with the stage colour, so only the dots show there.
    const fill = ctx.createRadialGradient(x, y, RADIUS * .55, x, y, RADIUS);
    fill.addColorStop(0, `rgba(${br},${bg},${bb},${strength})`);
    fill.addColorStop(1, `rgba(${br},${bg},${bb},0)`);
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.arc(x, y, RADIUS, 0, Math.PI * 2); ctx.fill();

    // A pale bag barely differs from a light stage, so scale its tones up (4x at most, or noise shows) and darken the dots.
    const toneAt = k => {
      const a = data[k + 3] / 255;
      const diff = lum(br + (data[k] - br) * a, bg + (data[k + 1] - bg) * a, bb + (data[k + 2] - bb) * a) - base;
      return diff > 0 ? diff / (255 - base || 1) : -diff / (base || 1); // as a share of the room left on that side
    };
    let peak = 0;
    for (let k = 0; k < data.length; k += 4) peak = Math.max(peak, toneAt(k));
    const gain = 1 / Math.max(peak, .25), ink = base > 128 ? .6 : 1;

    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const cx = gx + i * CELL + CELL / 2, cy = gy + j * CELL + CELL / 2;
        const d = Math.hypot(cx - x, cy - y) / RADIUS;
        if (d >= 1) continue;
        const k = (j * N + i) * 4, a = data[k + 3] / 255;
        // the colour as seen: the frame over the stage colour
        const r = br + (data[k] - br) * a, g = bg + (data[k + 1] - bg) * a, b = bb + (data[k + 2] - bb) * a;
        const tone = Math.min(1, toneAt(k) * gain);
        if (tone < .04) continue;
        // dots shrink towards the rim, where the film shows through again
        const edge = d < .55 ? 1 : 1 - (d - .55) / .45;
        const size = CELL * .5 * Math.sqrt(tone) * edge * strength;
        if (size < .4) continue;
        ctx.fillStyle = `rgb(${r * ink | 0},${g * ink | 0},${b * ink | 0})`;
        ctx.beginPath(); ctx.arc(cx, cy, size, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
})();
