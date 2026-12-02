/* The bag articles in #products are the single source of truth for every bag's specifications. */
(() => {
  const form = document.getElementById('config-form');
  if (!form) return;
  const T = window.RepackText;
  const bags = [...form.querySelectorAll('.bag[data-bag]')].map(article => ({
    id: article.dataset.bag,
    name: article.dataset.name,
    length: Number(article.dataset.length),
    width: Number(article.dataset.width),
    thickness: Number(article.dataset.thickness),
    nozzle: Number(article.dataset.nozzle),
    position: article.dataset.position,
    handle: article.dataset.handle === '1',
    photo: article.querySelector('.bag-photo img')?.getAttribute('src'),
    article
  }));
  if (!bags.length) return;
  const bagBox = document.getElementById('bag-options');
  const quoteBag = document.getElementById('q-bag');
  const widest = Math.max(...bags.map(bag => bag.length));
  const find = id => bags.find(bag => bag.id === id) ?? bags[0];
  const state = {
    // A link to one bag's own address, such as #bag-side-medium, opens the page on that bag.
    bag: find(location.hash.replace('#bag-', '')).id,
    // Browsers restore checked radios on reload, so this is read from the DOM.
    sides: form.querySelector('[name=sides]:checked')?.value ?? 'curved'
  };
  const current = () => find(state.bag);
  // data-position stays in English because the renderer reads it. This is the word shown to people.
  const positionName = bag => T.position[bag.position] ?? bag.position;
  // A listed nozzle too wide for its bag is drawn at the largest size that fits, and the caption says so.
  const note = document.getElementById('preview-note'), plainNote = note.textContent;
  document.addEventListener('pouch:fit', event => {
    const { listed, drawn } = event.detail;
    note.textContent = drawn < listed - .5
      ? T.fitNote(Math.round(drawn), listed)
      : plainNote;
  });

  function tab(bag) {
    const wrap = document.createElement('label'); wrap.className = 'bag-tab';
    const input = document.createElement('input'); Object.assign(input, { type: 'radio', name: 'bag', value: bag.id, checked: bag.id === state.bag });
    const face = document.createElement('span'); face.className = 'bag-tab-face';
    if (bag.photo) {
      // Decorative here: the full photo, with its description, is in the bag's own panel.
      const thumb = document.createElement('img'); Object.assign(thumb, { src: bag.photo, alt: '', width: 56, height: 56 });
      face.append(thumb);
    }
    const name = document.createElement('span'); name.className = 'bag-tab-name'; name.textContent = bag.name;
    const size = document.createElement('span'); size.className = 'bag-tab-size'; size.textContent = `${bag.length} × ${bag.width} mm`;
    face.append(name, size);
    wrap.append(input, face); return wrap;
  }
  bagBox.replaceChildren(...bags.map(tab));
  quoteBag.replaceChildren(new Option(T.notSure, ''), ...bags.map(bag => new Option(bag.name, bag.id)));

  function pushToRenderer() {
    const bag = current();
    document.dispatchEvent(new CustomEvent('pouch:spec', { detail: {
      straightSides: state.sides === 'straight' ? 1 : 0,
      spout: bag.position.toLowerCase(),
      handle: bag.handle ? 'opposite' : 'none',
      // Real millimetres. The renderer draws the widest bag at full width and every other bag, and spout, in proportion.
      length: bag.length,
      width: bag.width,
      widest,
      nozzle: bag.nozzle
    } }));
  }
  function update() {
    bags.forEach(bag => { bag.article.hidden = bag.id !== state.bag; });
    pushToRenderer();
  }

  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('change', event => {
    const input = event.target;
    if (input.name === 'film') { document.dispatchEvent(new CustomEvent('pouch:film', { detail: { film: input.value } })); return; }
    if (input.name === 'bag') state.bag = input.value;
    else if (input.name === 'sides') state.sides = input.value;
    else return;
    update();
  });

  /* Trying a design. The image is read in the browser and painted onto the 3D bag. Nothing is uploaded:
     the customer saves a picture and attaches it to a WhatsApp message themselves. */
  const card = document.getElementById('design-card');
  const fileInput = document.getElementById('art-file');
  const sliders = document.getElementById('art-sliders'), actions = document.getElementById('art-actions');
  const sizeInput = document.getElementById('art-size'), xInput = document.getElementById('art-x'), yInput = document.getElementById('art-y');
  const backInput = document.getElementById('art-back'), status = document.getElementById('art-status');
  const sendLink = document.getElementById('art-send');
  const salesNumber = document.querySelector('[data-contact=whatsapp-sales]').href.split('/').pop().split('?')[0];
  const filmLabel = () => form.querySelector('[name=film]:checked').nextElementSibling.textContent;
  let artwork = null, artworkUrl = '';
  card.hidden = false;

  function showArtwork() {
    document.dispatchEvent(new CustomEvent('pouch:art', { detail: artwork
      ? { image: artwork, size: sizeInput.value / 100, x: xInput.value / 100, y: yInput.value / 100, back: backInput.checked }
      : { image: null } }));
  }
  function setArtwork(image) {
    artwork = image;
    sliders.hidden = actions.hidden = !image;
    showArtwork();
  }
  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    fileInput.value = ''; // so choosing the same file again still counts as a change
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { status.textContent = T.notImage; return; }
    const url = URL.createObjectURL(file), image = new Image();
    image.onload = () => {
      if (artworkUrl) URL.revokeObjectURL(artworkUrl);
      artworkUrl = url;
      status.textContent = T.showing(file.name);
      setArtwork(image);
      document.getElementById('config-stage').scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    };
    image.onerror = () => { URL.revokeObjectURL(url); status.textContent = T.cannotOpen; };
    image.src = url;
  });
  [sizeInput, xInput, yInput].forEach(input => input.addEventListener('input', showArtwork));
  backInput.addEventListener('change', showArtwork);
  document.getElementById('art-remove').addEventListener('click', () => {
    if (artworkUrl) URL.revokeObjectURL(artworkUrl);
    artworkUrl = '';
    status.textContent = T.removed;
    setArtwork(null);
  });
  // The link opens WhatsApp by itself. The click also saves the picture, in the same step, for the customer to attach.
  sendLink.addEventListener('click', () => {
    const bag = current();
    const message = T.designMessage(bag.name, filmLabel().toLowerCase());
    sendLink.href = `https://wa.me/${salesNumber}?text=${encodeURIComponent(message)}`;
    document.dispatchEvent(new CustomEvent('pouch:snapshot', { detail: { done: picture => {
      const link = document.createElement('a'); link.href = picture; link.download = `repack-design-preview-${bag.id}.png`;
      document.body.append(link); link.click(); link.remove();
      status.textContent = T.saved;
    } } }));
  });

  // A plain outline at real size: what a designer needs to start, until REPACK supplies full production templates.
  document.getElementById('guide-download').addEventListener('click', () => {
    const bag = current(), gap = 20, wide = bag.length, tall = bag.width;
    const panel = (x, label) => `<rect x="${x}" y="30" width="${wide}" height="${tall}" fill="#fff" stroke="#24271f" stroke-width=".5"/>` +
      `<text x="${x + wide / 2}" y="${30 + tall / 2}" text-anchor="middle" font-size="7">${label}</text>` +
      `<text x="${x + wide / 2}" y="${30 + tall + 7}" text-anchor="middle" font-size="4.5">${wide} mm</text>` +
      `<text x="${x - 3}" y="${30 + tall / 2}" text-anchor="middle" font-size="4.5" transform="rotate(-90 ${x - 3} ${30 + tall / 2})">${tall} mm</text>`;
    const notes = T.guideNotes(positionName(bag).toLowerCase());
    const width = gap * 3 + wide * 2, height = 30 + tall + 16 + notes.length * 7 + 6;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}" font-family="Arial, sans-serif" fill="#24271f">` +
      `<text x="${gap}" y="16" font-size="7" font-weight="bold">${T.guideTitle(bag.name)}</text>` +
      panel(gap, T.front) + panel(gap * 2 + wide, T.back) +
      notes.map((line, i) => `<text x="${gap}" y="${30 + tall + 18 + i * 7}" font-size="4.2">${line}</text>`).join('') + '</svg>\n';
    window.Repack.download(`repack-${bag.id}-artwork-size-guide.svg`, svg);
  });
  form.querySelectorAll('[data-ask]').forEach(link => link.addEventListener('click', () => {
    quoteBag.value = link.dataset.ask;
    quoteBag.dispatchEvent(new Event('change', { bubbles: true }));
  }));

  function specText(bag) {
    const rows = [
      [T.spec.length, bag.length + ' mm'],
      [T.spec.width, bag.width + ' mm'],
      [T.spec.thickness, bag.thickness + ' mic'],
      [T.spec.nozzle, bag.nozzle + ' mm'],
      [T.spec.position, positionName(bag)],
      [T.spec.handle, bag.handle ? T.yes : T.no]
    ];
    return `REPACK: ${bag.name}\n` + rows.map(row => row.join(': ')).join('\n') + '\n\n' + T.specFooter + '\n';
  }
  form.querySelectorAll('[data-download]').forEach(button => button.addEventListener('click', () => {
    const bag = find(button.dataset.download);
    window.Repack.download(`repack-${bag.id}-specs.txt`, specText(bag));
  }));

  update();
  window.addEventListener('load', pushToRenderer);
})();
