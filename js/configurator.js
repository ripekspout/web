/* The products section: the bag the customer sets up (spout position, length, width, nozzle and its colour, handle)
   and a design for each side of it. The form is the single source of truth: every change is read from it and sent
   to the 3D view (orbit.js) as events. */
(() => {
  const form = document.getElementById('config-form');
  const builder = document.getElementById('bag-builder');
  if (!form || !builder) return;
  const T = window.RepackText;
  const quoteBag = document.getElementById('q-bag');
  const specList = document.getElementById('bag-specs');
  const capName = document.getElementById('cap-name');
  const anyColour = document.getElementById('cap-any');
  const anySwatch = anyColour.closest('.swatch');
  const swatches = [...builder.querySelectorAll('.swatch')];
  const sizeTexts = [...builder.querySelectorAll('.size-summary')]; // on the size button and at the top of its panel
  // Length is top to bottom and width is across the bag. The 3D view draws every bag against the widest one the
  // width slider allows, so a smaller bag looks smaller.
  const WIDEST = Number(builder.querySelector('input[type=range][data-size=width]').max);
  const FILM_THICKNESS = 155; // mic, the same on every bag
  const sizeInputs = key => ({
    range: builder.querySelector(`input[type=range][data-size=${key}]`),
    box: builder.querySelector(`input[type=number][data-size=${key}]`)
  });
  // An old link to one of the four bags (#bag-side-small and so on) still lands on the products section.
  if (location.hash.startsWith('#bag-')) document.getElementById('products').scrollIntoView();

  // The unique shape is an example to look at: only its nozzle colour can change, so the rest of the form steps aside.
  const isUnique = () => form.querySelector('[name=shape]:checked')?.value === 'apple';

  /* The bag as it stands. The slider holds the size: it is always a whole number inside the range, while the number
     box next to it can hold a half-typed value until the customer leaves it. A colour from the picker unticks the
     swatches, so no ticked swatch means the picker's colour (browsers restore both on reload, and this follows). */
  function current() {
    const position = form.querySelector('[name=position]:checked')?.value ?? 'corner';
    const swatch = form.querySelector('[name=cap]:checked');
    const bag = {
      position,
      positionName: T.position[position],
      length: Number(sizeInputs('length').range.value),
      width: Number(sizeInputs('width').range.value),
      nozzle: Number(sizeInputs('nozzle').range.value),
      colour: swatch ? swatch.value : anyColour.value,
      colourName: swatch ? T.colours[swatch.dataset.name] : T.customColour(anyColour.value.toUpperCase()),
      handle: form.querySelector('[name=handle]:checked')?.value === 'with'
    };
    bag.title = T.bagTitle(bag);
    bag.summary = isUnique() ? T.uniqueSummary(bag) : T.bagSummary(bag);
    bag.slug = `${position}-${bag.width}x${bag.length}`; // for file names: width × length
    return bag;
  }

  quoteBag.replaceChildren(new Option(T.notSure, ''), new Option('', 'custom'));
  const quoteOption = quoteBag.options[1];

  // Sliders and the colour picker fire many times a frame. The 3D view only needs the latest, once per frame.
  let frame = 0, specChanged = false, capChanged = false;
  function pushToRenderer() {
    frame = 0;
    const bag = current();
    if (specChanged) document.dispatchEvent(new CustomEvent('pouch:spec', { detail: {
      straightSides: form.querySelector('[name=sides]:checked')?.value === 'curved' ? 0 : 1,
      spout: bag.position,
      handle: bag.handle ? 'opposite' : 'none',
      across: bag.width, // real millimetres
      tall: bag.length,
      widest: WIDEST,
      nozzle: bag.nozzle
    } }));
    if (capChanged) document.dispatchEvent(new CustomEvent('pouch:cap', { detail: { colour: bag.colour } }));
    specChanged = capChanged = false;
  }
  function update({ spec = true, cap = true } = {}) {
    const bag = current();
    sizeTexts.forEach(text => { text.textContent = T.sizeSummary(bag); });
    capName.textContent = bag.colourName;
    anySwatch.style.setProperty('--swatch', anyColour.value);
    swatches.forEach(label => {
      const input = label.querySelector('input');
      label.classList.toggle('is-picked', input === anyColour ? !form.querySelector('[name=cap]:checked') : input.checked);
    });
    const rows = isUnique() ? [
      [T.specs.shape, T.uniqueShape], [T.specs.position, T.position.corner], [T.specs.colour, bag.colourName]
    ] : [
      [T.specs.length, `${bag.length} mm`], [T.specs.width, `${bag.width} mm`], [T.specs.thickness, `${FILM_THICKNESS} mic`],
      [T.specs.nozzle, `${bag.nozzle} mm`], [T.specs.position, bag.positionName], [T.specs.colour, bag.colourName],
      [T.specs.handle, bag.handle ? T.yes : T.no]
    ];
    specList.replaceChildren(...rows.flatMap(([term, value]) => {
      const dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = term; dd.textContent = value;
      return [dt, dd];
    }));
    quoteOption.textContent = T.quoteOption(bag.summary);
    specChanged ||= spec; capChanged ||= cap;
    if (!frame) frame = requestAnimationFrame(pushToRenderer);
  }

  // A whole number inside the range. An empty or unreadable box goes back to the slider's value.
  function settle(box, range) {
    const value = Math.round(Number(box.value));
    if (box.value === '' || !Number.isFinite(value)) return Number(range.value);
    return Math.min(Number(box.max), Math.max(Number(box.min), value));
  }
  builder.addEventListener('input', event => {
    const input = event.target;
    if (input === anyColour) {
      form.querySelectorAll('[name=cap]').forEach(swatch => { swatch.checked = false; });
      update({ spec: false });
      return;
    }
    const key = input.dataset.size;
    if (!key) return;
    const { range, box } = sizeInputs(key);
    if (input === range) box.value = range.value;
    else {
      // While typing, only a value already inside the range moves the bag. Leaving the box settles the rest.
      const value = Number(box.value);
      if (box.value === '' || value < Number(box.min) || value > Number(box.max)) return;
      range.value = Math.round(value);
    }
    update({ cap: false });
  });
  builder.addEventListener('change', event => {
    const input = event.target;
    if (input.type === 'number' && input.dataset.size) {
      const { range } = sizeInputs(input.dataset.size);
      input.value = range.value = settle(input, range);
      update({ cap: false });
    }
  });

  /* The size popover (like motion-primitives' Morphing Popover): the three size rows sit in a panel behind one
     button that shows the sizes. The button grows into the panel and the panel shrinks back into it (morph.js). The
     panel opens inside this card, over the rows below it, so the 3D view stays in sight and follows every slider.
     Done, Escape, the button again, a click outside or moving focus out of it closes the panel. Without JavaScript
     the button stays hidden and the rows are shown as plain rows. */
  const sizePop = document.getElementById('size-pop');
  const sizeTrigger = document.getElementById('size-trigger');
  const sizePanel = document.getElementById('size-panel');
  if (sizePop && sizeTrigger && sizePanel) {
    const [buttonText, panelText] = sizeTexts;
    const closed = [[sizeTrigger, 'size-box'], [buttonText, 'size-text']];
    const opened = [[sizePanel, 'size-box'], [panelText, 'size-text']];
    let busy = false;
    sizeTrigger.hidden = false;
    sizePanel.hidden = true;
    const openSizes = () => {
      if (!sizePanel.hidden || busy) return;
      busy = true;
      window.RepackMorph.swap({ from: closed, to: opened, change: () => {
        sizePanel.hidden = false;
        sizeTrigger.setAttribute('aria-expanded', 'true');
        sizePanel.querySelector('input[type=range]').focus({ preventScroll: true });
      } }).then(() => { busy = false; });
    };
    // giveFocusBack: put keyboard focus on the button again (not after a click somewhere else on the page)
    const closeSizes = giveFocusBack => {
      if (sizePanel.hidden || busy) return;
      busy = true;
      // A half-typed number box is settled first, the same as when it loses focus.
      ['length', 'width', 'nozzle'].forEach(key => { const { range, box } = sizeInputs(key); box.value = range.value = settle(box, range); });
      update({ cap: false });
      window.RepackMorph.swap({ from: opened, to: closed, change: () => {
        sizePanel.hidden = true;
        sizeTrigger.setAttribute('aria-expanded', 'false');
        if (giveFocusBack) sizeTrigger.focus({ preventScroll: true });
      } }).then(() => { busy = false; });
    };
    sizeTrigger.addEventListener('click', () => (sizePanel.hidden ? openSizes() : closeSizes(true)));
    document.getElementById('size-done').addEventListener('click', () => closeSizes(true));
    sizePop.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !sizePanel.hidden) { event.preventDefault(); closeSizes(true); }
    });
    document.addEventListener('pointerdown', event => { if (!sizePop.contains(event.target)) closeSizes(false); });
    sizePop.addEventListener('focusout', event => {
      if (event.relatedTarget && !sizePop.contains(event.relatedTarget)) closeSizes(false);
    });
  }

  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('change', event => {
    const input = event.target;
    if (input.name === 'shape') { setShape(); return; }
    if (input.name === 'film') { document.dispatchEvent(new CustomEvent('pouch:film', { detail: { film: input.value } })); return; }
    if (input.name === 'cap') update({ spec: false });
    else if (['position', 'handle', 'sides'].includes(input.name)) update({ cap: false });
  });
  document.getElementById('bag-ask').addEventListener('click', () => {
    quoteBag.value = 'custom';
    quoteBag.dispatchEvent(new Event('change', { bubbles: true }));
  });

  // A nozzle too wide for its bag is drawn at the largest size that fits, and the caption says so.
  const note = document.getElementById('preview-note'), plainNote = note.textContent;
  let fitNote = plainNote;
  document.addEventListener('pouch:fit', event => {
    const { listed, drawn } = event.detail;
    fitNote = drawn < listed - .5 ? T.fitNote(Math.round(drawn), listed) : plainNote;
    if (!isUnique()) note.textContent = fitNote;
  });

  /* Bag shape: the standard bag, or the apple pouch as an example of a unique shape. orbit.js loads the apple the
     first time it is chosen and says how that went. */
  function setShape() {
    form.classList.toggle('is-unique', isUnique());
    document.dispatchEvent(new CustomEvent('pouch:shape', { detail: { shape: isUnique() ? 'apple' : 'standard' } }));
    update({ spec: false, cap: false });
  }
  function backToStandard() {
    form.querySelector('[name=shape][value=standard]').checked = true;
    setShape();
  }
  document.addEventListener('pouch:shape-state', ({ detail: { state } }) => {
    if (state === 'failed') backToStandard();
    note.textContent = state === 'failed' ? T.uniqueFailed : !isUnique() ? fitNote : state === 'loading' ? T.uniqueLoading : T.uniqueNote;
  });
  // Links to the design tool from elsewhere on the page need the standard bag, which is the one it works on.
  document.querySelectorAll('a[href="#design-card"]').forEach(link => link.addEventListener('click', () => { if (isUnique()) backToStandard(); }));

  /* Designs. Each side of the bag can carry its own image; the back can also repeat the front, or stay plain.
     Images are read in the browser and painted onto the 3D bag. Nothing is uploaded: the customer saves a picture
     and attaches it to a WhatsApp message themselves. */
  const card = document.getElementById('design-card');
  const fileInput = document.getElementById('art-file');
  const sliders = document.getElementById('art-sliders'), actions = document.getElementById('art-actions');
  const sizeInput = document.getElementById('art-size'), xInput = document.getElementById('art-x'), yInput = document.getElementById('art-y');
  const status = document.getElementById('art-status');
  const sendLink = document.getElementById('art-send');
  const removeButton = document.getElementById('art-remove');
  const pickLabel = document.getElementById('art-pick-label');
  const slidersTitle = document.getElementById('art-sliders-title');
  const backModeRow = document.getElementById('back-mode');
  const thumbs = { front: document.getElementById('thumb-front'), back: document.getElementById('thumb-back') };
  const salesNumber = document.querySelector('[data-contact=whatsapp-sales]').href.split('/').pop().split('?')[0];
  const filmLabel = () => form.querySelector('[name=film]:checked').nextElementSibling.textContent;
  const designs = { front: null, back: null }; // each { image, url, size, x, y }; size and place are shares of the face
  let face = form.querySelector('[name=face]:checked')?.value ?? 'front'; // the side being edited
  const backMode = () => form.querySelector('[name=back-mode]:checked')?.value ?? 'same';
  card.hidden = false;

  // What each side actually shows, after the back's choice is applied.
  function shown() {
    const mode = backMode();
    return { front: designs.front, back: mode === 'own' ? designs.back : mode === 'same' ? designs.front : null };
  }
  // The design the controls work on: the front's, or the back's own (a repeated front is moved from the front).
  const editing = () => face === 'front' ? 'front' : backMode() === 'own' ? 'back' : null;
  function sidesShown() {
    const { front, back } = shown();
    if (front && back) return front === back ? 'same' : 'both';
    return front ? 'front' : back ? 'back' : null;
  }
  function backNote() {
    if (face !== 'back') return '';
    return backMode() === 'same' ? T.backUsesFront : backMode() === 'blank' ? T.backBlank : '';
  }
  function showArtwork() {
    const pack = design => design && { image: design.image, size: design.size, x: design.x, y: design.y };
    const sides = shown();
    document.dispatchEvent(new CustomEvent('pouch:art', { detail: { front: pack(sides.front), back: pack(sides.back) } }));
  }
  function syncDesign() {
    const side = editing(), design = side && designs[side], word = T.faceName[face];
    backModeRow.hidden = face !== 'back';
    pickLabel.textContent = T.pickFor(word);
    removeButton.textContent = T.removeFor(word);
    removeButton.hidden = !design;
    slidersTitle.textContent = T.slidersFor(face);
    sliders.hidden = !design;
    if (design) { sizeInput.value = design.size * 100; xInput.value = design.x * 100; yInput.value = design.y * 100; }
    const sides = shown();
    actions.hidden = !sides.front && !sides.back;
    for (const key of ['front', 'back']) thumbs[key].style.backgroundImage = sides[key] ? `url("${sides[key].url}")` : '';
    showArtwork();
  }
  function drop(side) {
    if (designs[side]) URL.revokeObjectURL(designs[side].url);
    designs[side] = null;
  }

  form.addEventListener('change', event => {
    const input = event.target;
    if (input.name === 'face') {
      face = input.value;
      document.dispatchEvent(new CustomEvent('pouch:face', { detail: { face } })); // turns the bag to this side
      status.textContent = backNote();
      syncDesign();
    } else if (input.name === 'back-mode') {
      status.textContent = backNote();
      syncDesign();
    }
  });
  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    fileInput.value = ''; // so choosing the same file again still counts as a change
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { status.textContent = T.notImage; return; }
    const url = URL.createObjectURL(file), image = new Image();
    image.onload = () => {
      // Choosing an image while on the back gives the back a design of its own.
      if (face === 'back') form.querySelector('[name=back-mode][value=own]').checked = true;
      const side = editing();
      drop(side);
      designs[side] = { image, url, size: .6, x: .5, y: .5 };
      status.textContent = T.showing(file.name, T.faceName[face]);
      syncDesign();
      document.getElementById('config-stage').scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    };
    image.onerror = () => { URL.revokeObjectURL(url); status.textContent = T.cannotOpen; };
    image.src = url;
  });
  [sizeInput, xInput, yInput].forEach(input => input.addEventListener('input', () => {
    const design = designs[editing()];
    if (!design) return;
    design.size = sizeInput.value / 100; design.x = xInput.value / 100; design.y = yInput.value / 100;
    showArtwork();
  }));
  removeButton.addEventListener('click', () => {
    const side = editing();
    if (!side) return;
    drop(side);
    status.textContent = T.removed;
    syncDesign();
  });
  // The link opens WhatsApp by itself. The click also saves the picture, in the same step, for the customer to attach.
  sendLink.addEventListener('click', () => {
    const bag = current(), sides = sidesShown();
    if (!sides) return;
    const message = T.designMessage(bag.summary, filmLabel().toLowerCase(), sides);
    sendLink.href = `https://wa.me/${salesNumber}?text=${encodeURIComponent(message)}`;
    // Both sides side by side when both carry a design, otherwise the one that does.
    const views = sides === 'front' || sides === 'back' ? [sides] : ['front', 'back'];
    document.dispatchEvent(new CustomEvent('pouch:snapshot', { detail: { sides: views, labels: views.map(view => T[view]), done: picture => {
      const link = document.createElement('a'); link.href = picture; link.download = `repack-design-preview-${bag.slug}.png`;
      document.body.append(link); link.click(); link.remove();
      status.textContent = T.saved;
    } } }));
  });

  /* Artwork placement guide. It shows where artwork goes: on each face, between the side seals, from the top edge
     down to where the bottom gusset starts (the gusset is not printed). No measurements are given until REPACK
     confirms them, so the drawing is in proportion only, not at print size. */
  const GUIDE = { sideSeal: 7.5, gusset: 25 }; // proportions from REPACK's marked dieline, used only to draw the shape
  document.getElementById('guide-download').addEventListener('click', () => {
    const bag = current(), gap = 22, top = 34, wide = bag.width, tall = bag.length;
    const { sideSeal: seal, gusset } = GUIDE;
    const artWide = wide - seal * 2, artTall = tall - gusset;
    const dash = 'stroke="#d6247a" stroke-width=".35" stroke-dasharray="1.6 1.1" fill="none"';
    const sealText = sx => `<text x="${sx}" y="${top + tall / 2}" text-anchor="middle" dominant-baseline="central" font-size="3.4" fill="#d6247a" transform="rotate(-90 ${sx} ${top + tall / 2})">${T.sealLabel}</text>`;
    const panel = (x, label) => {
      const gy = top + artTall, cx = x + wide / 2;
      return `<rect x="${x}" y="${top}" width="${wide}" height="${tall}" fill="#fff" stroke="#0f1f18" stroke-width=".5"/>` +
        // Artwork area: shaded and hatched, like the marked dieline.
        `<rect x="${x + seal}" y="${top}" width="${artWide}" height="${artTall}" fill="#d4f56a" fill-opacity=".55"/>` +
        `<rect x="${x + seal}" y="${top}" width="${artWide}" height="${artTall}" fill="url(#hatch)"/>` +
        // Side seals and the bottom gusset, dashed.
        `<line x1="${x + seal}" y1="${top}" x2="${x + seal}" y2="${top + tall}" ${dash}/>` +
        `<line x1="${x + wide - seal}" y1="${top}" x2="${x + wide - seal}" y2="${top + tall}" ${dash}/>` +
        `<line x1="${x}" y1="${gy}" x2="${x + wide}" y2="${gy}" ${dash}/>` +
        `<path d="M${x + seal} ${gy} Q${cx} ${top + tall + gusset * .5} ${x + wide - seal} ${gy}" ${dash}/>` +
        // Labels, without measurements.
        `<text x="${cx}" y="${top + artTall / 2 - 1.5}" text-anchor="middle" font-size="5" font-weight="bold">${T.artworkArea}</text>` +
        `<text x="${cx}" y="${top + artTall / 2 + 4.5}" text-anchor="middle" font-size="4">${T.artworkWhere}</text>` +
        sealText(x + seal / 2) + sealText(x + wide - seal / 2) +
        `<text x="${cx}" y="${gy + 6}" text-anchor="middle" font-size="2.8" fill="#d6247a">${T.gussetLabel}</text>` +
        `<text x="${cx}" y="${top + tall + 8}" text-anchor="middle" font-size="5.5" font-weight="bold">${label}</text>`;
    };
    const notes = T.guideNotes(bag.positionName.toLowerCase(), bag.handle);
    const width = gap * 3 + wide * 2, height = top + tall + 20 + notes.length * 6.5 + 6;
    // Sized in pixels, not millimetres, so the file is not mistaken for a print-size dieline.
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(width * 4)}" height="${Math.round(height * 4)}" viewBox="0 0 ${width} ${height}" font-family="Arial, sans-serif" fill="#0f1f18">` +
      `<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)"><line x1="0" y1="0" x2="0" y2="6" stroke="#0e3b2e" stroke-opacity=".25" stroke-width="1"/></pattern></defs>` +
      `<text x="${gap}" y="16" font-size="7" font-weight="bold">${T.guideTitle(bag.title)}</text>` +
      `<text x="${gap}" y="24" font-size="4">${T.guideSubtitle}</text>` +
      panel(gap, T.front) + panel(gap * 2 + wide, T.back) +
      notes.map((line, i) => `<text x="${gap}" y="${top + tall + 20 + i * 6.5}" font-size="3.8">${line}</text>`).join('') + '</svg>\n';
    window.Repack.download(`repack-${bag.slug}-artwork-size-guide.svg`, svg);
  });

  // Browsers restore typed numbers on reload; the sliders are the truth, so the boxes follow them.
  for (const key of ['length', 'width', 'nozzle']) { const { range, box } = sizeInputs(key); box.value = range.value; }
  update();
  syncDesign();
  status.textContent = backNote();
  window.addEventListener('load', () => { specChanged = capChanged = true; pushToRenderer(); });
})();
