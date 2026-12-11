(() => {
  function download(filename, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = filename;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  window.Repack = { download };
  // Full-screen menu (Pixy style). The header stays above it, so the same button closes it.
  const toggle = document.querySelector('.menu-btn'), menu = document.getElementById('site-menu');
  const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';
  menu.inert = true;
  function setMenu(open, returnFocus = false) {
    toggle.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('menu-open', open);
    menu.inert = !open;
    if (open) requestAnimationFrame(() => menu.querySelector('a').focus());
    else if (returnFocus) toggle.focus();
  }
  toggle.addEventListener('click', () => setMenu(!isOpen()));
  menu.addEventListener('click', event => { if (event.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && isOpen()) setMenu(false, true); });
  window.matchMedia('(min-width: 1101px)').addEventListener('change', event => { if (event.matches && isOpen()) setMenu(false); });

  // The header turns solid once the page scrolls, so it stays readable over light sections.
  const header = document.querySelector('.top');
  const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 40);
  onScroll(); window.addEventListener('scroll', onScroll, { passive: true });

  // Counters count up once when they come into view. The final number is in the HTML, so nothing is lost without JS.
  // A number inside a story panel counts up each time its panel opens instead: morph.js calls RepackCount for it.
  const counters = document.querySelectorAll('[data-count]:not(.story-dialog [data-count])');
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const format = new Intl.NumberFormat(document.documentElement.lang);
    const run = element => {
      const end = Number(element.dataset.count), start = performance.now(), duration = 1400;
      const step = now => {
        const t = Math.min(1, (now - start) / duration), eased = 1 - Math.pow(1 - t, 3);
        element.textContent = format.format(Math.round(end * eased));
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    window.RepackCount = run;
    const watcher = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      run(entry.target); watcher.unobserve(entry.target);
    }), { threshold: .6 });
    counters.forEach(element => watcher.observe(element));
  }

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

  // Switching language keeps the reader at the same part of the page.
  document.querySelectorAll('.lang-switch a:not([aria-current])').forEach(link => link.addEventListener('click', () => {
    link.href = link.getAttribute('href').split('#')[0] + location.hash;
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
