/* Hero heading: the words come in one after another, rising out of a blur (like motion-primitives' Text Effect).
   Each word is wrapped in a span that the CSS animates with a delay from its --i. The heading keeps its full text
   as its accessible name and the spans are hidden from assistive technology, so screen readers read it as one
   line instead of word by word. With reduced motion the words are still wrapped but nothing animates. */
(() => {
  const heading = document.querySelector('.hero h1');
  if (!heading) return;
  // The name, with each line break read as a space (textContent alone would join the lines' words).
  const name = [...heading.childNodes].map(node => node.nodeName === 'BR' ? ' ' : node.textContent).join('').replace(/\s+/g, ' ').trim();
  let index = 0;
  const split = parent => [...parent.childNodes].forEach(node => {
    if (node.nodeType === Node.ELEMENT_NODE && node.nodeName !== 'BR') { split(node); return; }
    if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) return;
    const pieces = document.createDocumentFragment();
    node.textContent.split(/(\s+)/).forEach(part => {
      if (!part) return;
      if (/^\s+$/.test(part)) { pieces.append(part); return; }
      const word = document.createElement('span');
      word.className = 'word';
      word.style.setProperty('--i', index++);
      word.textContent = part;
      pieces.append(word);
    });
    node.replaceWith(pieces);
  });
  split(heading);
  heading.setAttribute('aria-label', name);
  [...heading.children].forEach(child => { if (child.nodeName !== 'BR') child.setAttribute('aria-hidden', 'true'); });
  heading.classList.add('is-split');
})();

/* One-time reveals: no perpetual animation loop and no hidden content without JS. */
(() => {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (preference.matches || !('IntersectionObserver' in window)) return;
  // Elements that come into view together (a row of cards, or a heading with its text) arrive one after another
  // instead of all at once, like motion-primitives' Animated Group: they're taken top to bottom, then left to right,
  // and each starts 90ms after the one before. The delay is cleared once the reveal has run, so it never slows down
  // a hover effect later on.
  const step = 90, most = 6;
  const observer = new IntersectionObserver(entries => {
    const arriving = entries.filter(entry => entry.isIntersecting).map(entry => entry.target);
    const place = element => { const box = element.getBoundingClientRect(); return [Math.round(box.top / 40), box.left]; };
    arriving.sort((a, b) => { const [rowA, leftA] = place(a), [rowB, leftB] = place(b); return rowA - rowB || leftA - leftB; });
    arriving.forEach((element, order) => {
      const delay = Math.min(order, most) * step;
      if (delay) {
        element.style.transitionDelay = `${delay}ms`;
        setTimeout(() => { element.style.transitionDelay = ''; }, delay + 900);
      }
      element.classList.remove('reveal-pending');
      if (element.classList.contains('layers-motion')) element.classList.add('layers-visible');
      observer.unobserve(element);
    });
  }, { threshold: 0, rootMargin: '0px 0px 30px 0px' });
  document.querySelectorAll('[data-reveal]').forEach(element => {
    // Above-the-fold content appears immediately and never waits for an observer.
    if (element.getBoundingClientRect().top < window.innerHeight) return;
    element.classList.add('reveal-pending'); observer.observe(element);
  });
  const materialLayers = document.querySelector('.material-diagram');
  if (materialLayers && materialLayers.getBoundingClientRect().top >= window.innerHeight) {
    materialLayers.classList.add('layers-motion');
    observer.observe(materialLayers);
  }
  function revealAll() {
    document.querySelectorAll('.reveal-pending').forEach(el => el.classList.remove('reveal-pending'));
    materialLayers?.classList.add('layers-visible');
    observer.disconnect();
  }
  preference.addEventListener('change', event => { if (event.matches) revealAll(); });
  window.addEventListener('beforeprint', revealAll);
})();

/* Hero bags: shift a few pixels as the mouse moves, against the mouse's direction, which gives a sense of depth
   (the same idea as the Pixy hero artwork) while the group still reads as one piece. Each bag moves by its
   data-depth: about 4px for the two behind, about 6px for the apple pouch in front. Mouse and trackpad only, only
   on wide screens (on smaller ones the bags stand still under the heading), and never with reduced motion.
   The group's entrance and drift are CSS animations on the wrapper around the bags, so the movements don't clash. */
(() => {
  const movers = [...document.querySelectorAll('.hero-float-move')];
  if (!movers.length || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const depths = movers.map(mover => parseFloat(mover.dataset.depth) || 1);
  const hero = movers[0].closest('.hero');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const wide = window.matchMedia('(min-width: 1200px)');
  const reach = { x: 4.5, y: 3 }; // furthest a bag of depth 1 moves from its place, in pixels
  const target = { x: 0, y: 0 }, now = { x: 0, y: 0 };
  let frame = 0;
  function step() {
    // Ease toward the target a little each frame, so the bag trails the mouse smoothly.
    now.x += (target.x - now.x) * .07;
    now.y += (target.y - now.y) * .07;
    movers.forEach((mover, i) => {
      mover.style.transform = `translate3d(${(now.x * depths[i]).toFixed(2)}px, ${(now.y * depths[i]).toFixed(2)}px, 0)`;
    });
    frame = Math.abs(target.x - now.x) + Math.abs(target.y - now.y) > .05 ? requestAnimationFrame(step) : 0;
  }
  function aim(x, y) {
    target.x = x; target.y = y;
    if (!frame) frame = requestAnimationFrame(step);
  }
  // Listened for on the whole page, not just the hero: the fixed top bar sits over the hero, and moving onto
  // it would otherwise count as leaving the hero and snap the bag back to the middle.
  document.addEventListener('pointermove', event => {
    if (reduce.matches || !wide.matches || event.pointerType !== 'mouse') return;
    if (hero.getBoundingClientRect().bottom < 0) return; // hero scrolled out of view: nothing to move
    aim(-(event.clientX / window.innerWidth - .5) * 2 * reach.x, -(event.clientY / window.innerHeight - .5) * 2 * reach.y);
  });
  document.documentElement.addEventListener('mouseleave', () => aim(0, 0)); // the mouse left the window
  reduce.addEventListener('change', event => { if (event.matches) aim(0, 0); });
  wide.addEventListener('change', event => { if (!event.matches) aim(0, 0); }); // window narrowed: back to still
})();

/* FAQ: answers slide open and closed instead of snapping (like motion-primitives' Accordion). Each question is still
   a plain <details>, so it works without this script; this only animates the change of height. Clicking again
   mid-way turns the movement around from where it is. With reduced motion the boxes open and close at once. */
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const timing = { duration: 420, easing: 'cubic-bezier(.2,.7,.2,1)' };
  document.querySelectorAll('.faq-list details').forEach(details => {
    const summary = details.querySelector('summary');
    const answer = summary.nextElementSibling;
    let running = null;
    summary.addEventListener('click', event => {
      if (reduce.matches || !details.animate) return;
      event.preventDefault();
      const opening = !details.open || details.classList.contains('is-closing');
      const from = details.offsetHeight; // the current height, even part-way through a previous movement
      if (running) running.cancel();
      details.style.overflow = 'hidden';
      details.classList.toggle('is-closing', !opening);
      if (opening) details.open = true;
      const borders = details.offsetHeight - details.clientHeight;
      const to = opening ? details.offsetHeight : summary.offsetHeight + borders;
      const movement = details.animate({ height: [`${from}px`, `${to}px`] }, timing);
      if (answer) {
        const shown = getComputedStyle(answer).opacity;
        answer.animate({ opacity: opening ? [0, shown] : [shown, 0], transform: opening ? ['translateY(-8px)', 'none'] : ['none', 'translateY(-8px)'] }, timing);
      }
      running = movement;
      movement.onfinish = () => {
        running = null;
        if (!opening) details.open = false;
        details.classList.remove('is-closing');
        details.style.overflow = '';
      };
    });
  });
})();
