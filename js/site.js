(() => {
  function download(filename, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = filename;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  window.Repack = { download };
  const toggle = document.querySelector('.menu-toggle'), nav = document.getElementById('primary-nav');
  function closeMenu(returnFocus = false) {
    toggle.setAttribute('aria-expanded', 'false'); nav.classList.remove('is-open');
    if (returnFocus) toggle.focus();
  }
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open)); nav.classList.toggle('is-open', open);
    if (open) nav.querySelector('a').focus();
  });
  nav.addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') closeMenu(true);
  });
  document.addEventListener('click', event => { if (!event.target.closest('.nav')) closeMenu(); });
  window.matchMedia('(min-width: 801px)').addEventListener('change', event => { if (event.matches) closeMenu(); });

  // The floating WhatsApp menu is a <details>, so it opens without this script. This only adds the ways to dismiss it.
  const chat = document.querySelector('.wa-float');
  if (chat) {
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !chat.open) return;
      chat.open = false; chat.querySelector('summary').focus();
    });
    document.addEventListener('click', event => { if (!event.target.closest('.wa-float')) chat.open = false; });
    chat.querySelector('.wa-menu').addEventListener('click', () => { chat.open = false; });
  }

  // Switching language keeps the reader where they were, including the bag they had picked.
  document.querySelectorAll('.lang-switch a:not([aria-current])').forEach(link => link.addEventListener('click', () => {
    const picked = document.querySelector('#config-form [name=bag]:checked');
    const onBags = !location.hash || location.hash === '#products' || location.hash.startsWith('#bag-');
    const hash = picked && onBags && window.scrollY > 0 ? `#bag-${picked.value}` : location.hash;
    link.href = link.getAttribute('href').split('#')[0] + hash;
  }));

  const T = window.RepackText.enquiry;
  const form = document.getElementById('quote-form');
  const result = document.getElementById('quote-result');
  const status = document.getElementById('quote-status');
  const whatsapp = document.getElementById('send-whatsapp');
  const email = document.getElementById('send-email');
  // Contact details live in the page; the enquiry links reuse them so they can't drift apart.
  const salesNumber = document.querySelector('[data-contact=whatsapp-sales]').href.split('/').pop().split('?')[0];
  const emailAddress = document.querySelector('[data-contact=email]').textContent.trim();
  let prepared = '';
  form.addEventListener('input', () => {
    result.hidden = true; prepared = '';
    form.querySelectorAll('input').forEach(input => input.setCustomValidity(''));
  });
  form.addEventListener('change', () => { result.hidden = true; prepared = ''; });
  form.addEventListener('submit', event => {
    event.preventDefault();
    for (const id of ['q-product', 'q-name']) {
      const field = document.getElementById(id);
      field.setCustomValidity(field.value.trim() ? '' : window.RepackText.required);
    }
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const bagSelect = document.getElementById('q-bag');
    const bagName = bagSelect.value ? bagSelect.selectedOptions[0].textContent : '';
    const value = key => String(data.get(key) || '').trim();
    prepared = T.greeting + '\n\n' +
      [[T.bag, bagName || window.RepackText.notSure], [T.filling, value('product')], [T.quantity, value('quantity') || T.toConfirm], [T.name, value('name')], [T.phone, value('phone') || T.notGiven], [T.email, value('email') || T.notGiven], [T.notes, value('details') || T.none]].map(([label, text]) => `${label}: ${text}`).join('\n');
    whatsapp.href = `https://wa.me/${salesNumber}?text=${encodeURIComponent(prepared)}`;
    email.href = `mailto:${emailAddress}?subject=${encodeURIComponent(T.subject + (bagName ? ': ' + bagName : ''))}&body=${encodeURIComponent(prepared)}`;
    result.hidden = false;
    status.textContent = T.ready;
    whatsapp.focus({ preventScroll: true });
    result.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  });
  document.getElementById('download-brief').addEventListener('click', () => { if (prepared) download('repack-enquiry.txt', prepared + '\n'); });
  // Without JavaScript the disabled submit control prevents a native form submission.
  document.getElementById('quote-submit').disabled = false;
})();
