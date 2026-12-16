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
