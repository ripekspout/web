/* Motion tied to scrolling: the nav steps aside while reading down, the statement's second clause inks in,
   and the ordering step at the middle of the screen is marked. Each is a state change, never a loop. */
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const nav = document.getElementById('site-nav');
  const fade = document.getElementById('statement-fade');
  let lastY = window.scrollY, pending = false;

  function update() {
    pending = false;
    const y = window.scrollY;
    // The nav hides only after a real move down, never while it holds focus, and comes back on any move up.
    if (Math.abs(y - lastY) > 4) {
      const hide = !reduce.matches && y > lastY && y > nav.offsetHeight * 2 && !nav.contains(document.activeElement);
      nav.classList.toggle('is-hidden', hide);
      lastY = y;
    }
    if (fade) {
      // 0 when the clause enters near the bottom of the screen, 1 by the time it reaches the upper half.
      const top = fade.getBoundingClientRect().top, view = window.innerHeight;
      const amount = reduce.matches ? 1 : Math.min(1, Math.max(0, (view * .9 - top) / (view * .45)));
      fade.style.setProperty('--ink-in', amount.toFixed(3));
    }
  }
  function request() { if (!pending) { pending = true; requestAnimationFrame(update); } }
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request);
  reduce.addEventListener('change', request);
  nav.addEventListener('focusin', () => nav.classList.remove('is-hidden'));
  update();

  // On phones the WhatsApp bar stays out of the way while the hero's own WhatsApp button is still on screen.
  const bar = document.querySelector('.sticky-cta'), heroActions = document.querySelector('.hero .actions');
  if (bar && heroActions && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => bar.classList.toggle('is-hidden', entry.isIntersecting)).observe(heroActions);
  }

  const steps = [...document.querySelectorAll('.step')];
  if (steps.length && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        steps.forEach(step => step.classList.toggle('is-active', step === entry.target));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    steps.forEach(step => observer.observe(step));
  }
})();
