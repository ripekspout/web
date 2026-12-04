(() => {
  function download(filename, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = filename;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  window.Repack = { download };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* Menu drawer. A modal <dialog>, so focus stays inside and Escape closes it; this adds the slide,
     closing from the backdrop, and a flick to the right to close it. */
  const drawer = document.getElementById('menu-drawer');
  const toggle = document.querySelector('.menu-toggle');
  const panel = drawer.querySelector('.drawer-panel');
  function openMenu() {
    drawer.showModal();
    toggle.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => drawer.classList.add('is-open'));
  }
  function closeMenu(immediate = false) {
    if (!drawer.open) return;
    toggle.setAttribute('aria-expanded', 'false');
    drawer.classList.remove('is-open', 'is-dragging');
    panel.style.transform = '';
    if (immediate) { drawer.close(); return; }
    let done = false;
    const finish = () => { if (!done) { done = true; if (!drawer.classList.contains('is-open')) drawer.close(); } };
    panel.addEventListener('transitionend', finish, { once: true });
    setTimeout(finish, 360);
  }
  toggle.addEventListener('click', openMenu);
  drawer.querySelector('.drawer-close').addEventListener('click', () => closeMenu());
  drawer.addEventListener('cancel', event => { event.preventDefault(); closeMenu(); });
  drawer.addEventListener('click', event => { if (event.target === drawer) closeMenu(); });
  // A link closes the menu at once, so the page is free to scroll to the section.
  drawer.querySelector('.drawer-links').addEventListener('click', event => { if (event.target.closest('a')) closeMenu(true); });
  window.matchMedia('(min-width: 1181px)').addEventListener('change', event => { if (event.matches) closeMenu(true); });
  let flick = null;
  panel.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    flick = { x: event.clientX, y: event.clientY, moved: 0, lastX: event.clientX, lastTime: event.timeStamp, speed: 0, dragging: false };
  });
  panel.addEventListener('pointermove', event => {
    if (!flick) return;
    const dx = event.clientX - flick.x, dy = event.clientY - flick.y;
    if (!flick.dragging) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { flick = null; return; } // a vertical scroll, not a flick
      if (dx < 8) return;
      flick.dragging = true;
      drawer.classList.add('is-dragging');
      panel.setPointerCapture(event.pointerId);
    }
    const elapsed = Math.max(1, event.timeStamp - flick.lastTime);
    flick.speed = (event.clientX - flick.lastX) / elapsed;
    flick.lastX = event.clientX; flick.lastTime = event.timeStamp;
    flick.moved = Math.max(0, dx);
    if (!reduce.matches) panel.style.transform = `translateX(${flick.moved}px)`;
  });
  function endFlick() {
    if (!flick) return;
    const { dragging, moved, speed } = flick;
    flick = null;
    if (!dragging) return;
    // A quick flick closes it however short; a slow drag has to cover a third of the panel.
    if (speed > .3 || moved > panel.offsetWidth / 3) closeMenu();
    else { drawer.classList.remove('is-dragging'); panel.style.transform = ''; }
  }
  panel.addEventListener('pointerup', endFlick);
  panel.addEventListener('pointercancel', endFlick);
  // A drag that started on a link must not also follow it.
  panel.addEventListener('click', event => { if (drawer.classList.contains('is-dragging')) event.preventDefault(); }, true);

  // Switching language keeps the reader where they were, including the bag picked in the 3D view.
  document.querySelectorAll('.lang-switch a:not([aria-current])').forEach(link => link.addEventListener('click', () => {
    const picked = document.querySelector('#config-form [name=bag]:checked');
    const box = document.getElementById('config').getBoundingClientRect();
    const onConfig = box.top < window.innerHeight / 2 && box.bottom > window.innerHeight / 2;
    const hash = picked && onConfig ? `#bag-${picked.value}` : location.hash;
    link.href = link.getAttribute('href').split('#')[0] + hash;
  }));

  /* Why spout bags. Wide screens show the four as tabs with one always open; phones show an accordion,
     one open at a time. Both are the same disclosure buttons. */
  const reasons = document.getElementById('reasons');
  const toggles = [...reasons.querySelectorAll('.reason-toggle')];
  const wide = window.matchMedia('(min-width: 801px)');
  let active = 0;
  function showReason(index) {
    toggles.forEach((button, i) => {
      const open = i === index;
      button.setAttribute('aria-expanded', String(open));
      const body = document.getElementById(button.getAttribute('aria-controls'));
      body.classList.toggle('is-open', open);
      body.inert = !open;
    });
    if (index >= 0) { active = index; reasons.style.setProperty('--active', index); }
  }
  toggles.forEach((button, index) => button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') === 'true';
    if (wide.matches) { if (!open) showReason(index); }
    else showReason(open ? -1 : index);
  }));
  // Tabs always show one reason, so coming back from the accordion reopens the last one.
  wide.addEventListener('change', event => { if (event.matches && !toggles.some(b => b.getAttribute('aria-expanded') === 'true')) showReason(active); });

  /* Enquiry form. Nothing is sent from the page: the message opens in WhatsApp or the email app. */
  const T = window.RepackText.enquiry;
  const form = document.getElementById('quote-form');
  const result = document.getElementById('quote-result');
  const status = document.getElementById('quote-status');
  const fallback = document.getElementById('quote-fallback');
  // Contact details live in the page; the enquiry links reuse them so they can't drift apart.
  const salesNumber = document.querySelector('[data-contact=whatsapp-sales]').href.split('/').pop().split('?')[0];
  const emailAddress = document.querySelector('[data-contact=email]').textContent.trim();
  const required = ['q-product', 'q-name'].map(id => document.getElementById(id));
  form.addEventListener('input', event => {
    result.hidden = true;
    if (required.includes(event.target)) { event.target.setCustomValidity(''); event.target.removeAttribute('aria-invalid'); }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    required.forEach(field => {
      const empty = !field.value.trim();
      field.setCustomValidity(empty ? window.RepackText.required : '');
      if (empty) field.setAttribute('aria-invalid', 'true');
      else field.removeAttribute('aria-invalid');
    });
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const bagSelect = document.getElementById('q-bag');
    const bagName = bagSelect.value ? bagSelect.selectedOptions[0].textContent : '';
    const value = key => String(data.get(key) || '').trim();
    const message = T.greeting + '\n\n' +
      [[T.bag, bagName || window.RepackText.notSure], [T.filling, value('product')], [T.quantity, value('quantity') || T.toConfirm], [T.name, value('name')], [T.phone, value('phone') || T.notGiven], [T.email, value('email') || T.notGiven], [T.notes, value('details') || T.none]].map(([label, text]) => `${label}: ${text}`).join('\n');
    const byEmail = event.submitter?.value === 'email';
    const url = byEmail
      ? `mailto:${emailAddress}?subject=${encodeURIComponent(T.subject + (bagName ? ': ' + bagName : ''))}&body=${encodeURIComponent(message)}`
      : `https://wa.me/${salesNumber}?text=${encodeURIComponent(message)}`;
    if (byEmail) window.location.href = url;
    else window.open(url, '_blank', 'noopener');
    // The new tab can't be detected after opening it with noopener, so the link stays here in case it was blocked.
    status.textContent = byEmail ? T.openedEmail : T.openedWhatsapp;
    fallback.href = url;
    fallback.firstChild.textContent = (byEmail ? T.openEmail : T.openWhatsapp) + ' ';
    fallback.hidden = false;
    result.hidden = false;
  });
  // Without JavaScript the disabled buttons prevent a native form submission.
  form.querySelectorAll('[type=submit]').forEach(button => { button.disabled = false; });
})();
