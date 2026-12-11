/* Morphing parts, like motion-primitives' Morphing Dialog and Morphing Popover, without React: a small piece of the
   page (a card, a button) grows into a bigger one (a panel) and shrinks back when it closes.

   The browser's View Transitions do the motion. Before the change, each part that should travel gets a name; the
   browser takes a picture of it, the change happens, the matching part of the new state gets the same name, and the
   browser moves and resizes one picture into the other. Browsers without View Transitions, and visitors who ask for
   reduced motion, get the same change at once, with no motion. */
(() => {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const label = (parts, on) => parts.forEach(([element, name]) => { if (element) element.style.viewTransitionName = on ? name : ''; });

  /* from: the parts as they are now, as [element, name] pairs. to: the matching parts after the change, under the
     same names. change: the function that makes the change. Returns a promise that settles once the motion is over,
     for anything that should only start then (a count-up, bars growing). */
  function swap({ from = [], to = [], change }) {
    if (!document.startViewTransition || still.matches || document.hidden) { change(); return Promise.resolve(); }
    label(from, true);
    const transition = document.startViewTransition(() => { label(from, false); change(); label(to, true); });
    // The browser can still skip the motion (the tab is hidden, another transition starts): the change is made all
    // the same, so the skip is not an error worth reporting.
    transition.ready.catch(() => {});
    return transition.finished.catch(() => {}).finally(() => label(to, false));
  }
  window.RepackMorph = { swap };
})();

/* The switch story: each card is a short teaser, and "Read more" grows it into a panel with the full chapter (the
   panel is a <dialog>, so the browser keeps keyboard focus inside it and Escape closes it). The card's drawing and
   headline travel into the panel's, and the card's box grows into the panel's box. Once the panel is open, its bars
   grow and its number counts up. Without JavaScript the panel's text is shown inside the card instead (site.css). */
(() => {
  const { swap } = window.RepackMorph;
  document.querySelectorAll('.story-teaser').forEach(card => {
    const more = card.querySelector('.story-more');
    const dialog = card.querySelector('.story-dialog');
    if (!more || !dialog || typeof dialog.showModal !== 'function') return;
    const panel = dialog.querySelector('.story-panel');
    const parts = box => [[box, 'story-box'], [box.querySelector(':scope > .story-figure'), 'story-art'], [box.querySelector(':scope > h3'), 'story-title']];
    const teaser = parts(card), opened = parts(panel);
    let busy = false;

    more.addEventListener('click', () => {
      if (dialog.open || busy) return;
      busy = true;
      panel.classList.add('reveal-pending'); // the bars and the printable area start empty
      swap({ from: teaser, to: opened, change: () => { dialog.showModal(); more.setAttribute('aria-expanded', 'true'); } })
        .then(() => {
          busy = false;
          requestAnimationFrame(() => panel.classList.remove('reveal-pending'));
          panel.querySelectorAll('[data-count]').forEach(number => window.RepackCount?.(number));
        });
    });

    const close = () => {
      if (!dialog.open || busy) return;
      busy = true;
      swap({ from: opened, to: teaser, change: () => dialog.close() }).then(() => { busy = false; });
    };
    // However it closes (the ✕, Escape, a click outside, the link to the design tool), the button says so and
    // keyboard focus goes back to it.
    dialog.addEventListener('close', () => {
      more.setAttribute('aria-expanded', 'false');
      more.focus({ preventScroll: true });
    });
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
    dialog.addEventListener('click', event => {
      if (event.target === dialog) close(); // a click on the dimmed page around the panel
      else if (event.target.closest('.story-close')) close();
      else if (event.target.closest('a[href^="#"]')) dialog.close(); // close at once, so the page can scroll to the link
    });
  });
})();
