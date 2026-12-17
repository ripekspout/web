/* Two contained product views. Frames are drawn only after interaction or resize. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createSpout } from './spout.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Found from this file's own address, so every language's page (/ and /id/) loads the same model.
const model = loader.loadAsync(new URL('../assets/photo-pouch.glb', import.meta.url).href);
// Keep the SVG illustration visible if the model cannot be loaded.
model.catch(() => {});
for (const id of ['hero-product', 'config-stage']) {
  const mount = document.getElementById(id);
  if (mount) createView(mount).catch(() => mount.classList.remove('is-ready'));
}
async function createView(mount) {
  const interactive = mount.id === 'config-stage';
  const heroView = mount.id === 'hero-product';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true }); }
  catch { return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  mount.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, .01, 20);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, .04);
  scene.environment = environment.texture;
  pmrem.dispose();
  room.dispose();
  // The last light is the surface the pouch stands on bouncing light up. Every other light is overhead, so without
  // it the underside gets nothing and the Bottom view renders as a black hole. It points almost straight up on
  // purpose: any sideways component would also brighten the front and side faces.
  // The third and fourth lights are behind the bag, so a design on its back is as readable as one on the front.
  for (const [colour, power, position] of [[0xfff4e2, 1.6, [.55, 1, .8]], [0xdfe8ff, .4, [-.9, .15, .55]], [0xfff4e2, 2.3, [-.4, .7, -1]], [0xdfe8ff, 1, [.9, .15, -.55]], [0xf1e6d2, 1.5, [.05, -1, .08]]]) {
    const light = new THREE.DirectionalLight(colour, power);
    light.position.set(...position); scene.add(light);
  }
  const pivot = new THREE.Group(); scene.add(pivot);
  let body, spout, handleGroup, baseHeight = .28, frameTall = .28, fullTall = 0, frameWide = .17, widthFit = 1.3, ready = false, pending = false, failed = false;
  const spoutHome = new THREE.Vector3();
  let variant = 'corner', wantedVariant = 'corner'; // where the spout sits: on the top corner, or centred
  const shape = { bodyW: 1, bodyH: 1, straightSides: 0 };
  // Real millimetres, as the customer sets them. The largest bag the page allows (widest) is drawn at the model's own
  // width, and every bag in proportion to it.
  const bagSpec = { nozzle: 10, across: 140, tall: 230, widest: 260 }; // across = the bag's width, tall = its length
  // REPACK's bags, spouts and caps are white in its product photos. The customer can colour the nozzle (cap and neck).
  const SPOUT_COLOUR = 0xf4f2ec;
  let nozzleColour = '#f4f2ec';
  // The angle that shows a face straight on, a little turned so the bag still reads as 3D. The back is half a turn on.
  const FACE_ANGLE = 18;
  const BASE_SHARE = .44; // the most of a bag's width the spout's welded base may take up
  let seat = null, fitment = null, fitted = '', spoutMaterials = null, unit = .0015, viewCentre = .14, floorY = 0, centreX = 0;
  let handleEnabled = false;
  // Straight sides are a morph target on the body: 0 = natural curve, 1 = straight.
  let sideMorph = null, sideMix = 0, sideGoal = 0, sideFrame = 0;
  const baseAngle = interactive ? 20 : 15;
  const baseTilt = -5;
  let angle = baseAngle;
  let tilt = baseTilt;
  // Zoom eases toward its goal. Pan is in world units and only has room while zoomed in.
  const ZOOM_MIN = 1, ZOOM_MAX = 3;
  let zoom = 1, zoomGoal = 1, zoomFrame = 0, panX = 0, panY = 0;
  // Opening the spout: the cap unscrews and lifts off along the spout's axis, exposing the mouth.
  const OPEN_TURNS = 2, OPEN_MS = 1000;
  let cap = null, openMix = 0, openGoal = 0, openFrom = 0, openStart = 0, openDuration = OPEN_MS, openFrame = 0;
  // The films REPACK offers. Opacity below 1 is a see-through film.
  const FILMS = {
    white: { colour: 0xf1eee7, seal: 0xe6e3da, opacity: 1, roughness: .3, metalness: 0 },
    clear: { colour: 0xeef2f1, seal: 0xe2e8e6, opacity: .34, roughness: .12, metalness: 0 },
    kraft: { colour: 0xb89468, seal: 0xa88459, opacity: 1, roughness: .82, metalness: 0 },
    alufoil: { colour: 0xc6c9cc, seal: 0xb7babe, opacity: 1, roughness: .5, metalness: .85 }
  };
  const STAGE = new THREE.Color(0xe4e0d3); // the viewer's own backdrop, used behind a saved picture
  // `art` holds the customer's designs, one per face ({ front, back }, either may be null): the image and where it
  // sits on that face, as shares of the face's width and height.
  let filmName = 'white', art = null, faces = [], sealMaterial = null, sheetAspect = 1.6;
  const currentColour = FILMS.white.colour;
  const bodyMaterials = [];
  // The unique shape example (the apple pouch) has its own model, loaded the first time it is chosen, and takes the
  // standard bag's place in the same view. uniqueFit is its spout, the same kind of object as fitment.
  const UNIQUE_BORE = 18; // mm; the nozzle the model was made with
  const unique = new THREE.Group(), uniqueBox = new THREE.Box3();
  unique.visible = false; scene.add(unique);
  let uniqueFit = null, uniqueMaterials = null, uniqueLoad = null;
  const shownFit = () => unique.visible ? uniqueFit : fitment; // the spout of the bag on screen
  const controls = interactive ? mount.parentElement.querySelector('.rotation-controls') : null;
  function fail() {
    failed = true; ready = false; mount.classList.remove('is-ready');
    if (controls) controls.hidden = true;
  }
  renderer.domElement.addEventListener('webglcontextlost', event => { event.preventDefault(); fail(); });
  let drawnWidth = 0, drawnHeight = 0;
  function draw() {
    pending = false;
    if (!ready || failed || document.hidden) return;
    const width = mount.clientWidth, height = mount.clientHeight;
    if (!width || !height) return;
    // Setting the size throws away the drawing buffer, even for the same size, so only when it has changed.
    if (width !== drawnWidth || height !== drawnHeight) { renderer.setSize(width, height, false); drawnWidth = width; drawnHeight = height; }
    camera.aspect = width / height; camera.updateProjectionMatrix();
    camera.position.setFromSphericalCoords(viewDistance(width, height), Math.PI / 2 + tilt * Math.PI / 180, angle * Math.PI / 180);
    camera.position.y += viewCentre;
    camera.lookAt(0, viewCentre, 0);
    if (handleGroup) {
      const frontFacing = Math.cos(angle * Math.PI / 180) >= 0;
      handleGroup.userData.front.visible = frontFacing;
      handleGroup.userData.back.visible = !frontFacing;
    }
    // Panning slides the camera sideways in its own frame, so it works from any rotation.
    clampPan();
    camera.translateX(-panX); camera.translateY(-panY);
    renderer.render(scene, camera);
    mount.classList.add('is-ready');
    if (!unique.visible) { // the page draws its measuring line beside the bag: edges as shares of the stage
      const half = viewDistance(width, height) * zoom * Math.tan(15 * Math.PI / 180), share = y => .5 - (y - viewCentre) / half / 2;
      document.dispatchEvent(new CustomEvent('pouch:edges', { detail: { top: share(bodyBox.max.y * shape.bodyH), bottom: share(bodyBox.min.y * shape.bodyH), level: Math.abs(tilt - baseTilt) < 9 && zoom < 1.05,
        right: .5 + (bodyBox.max.x - bodyBox.min.x) * shape.bodyW / half / 4 * height / width } }));
    }
  }
  function requestDraw() { if (!pending && !failed) { pending = true; requestAnimationFrame(draw); } }
  // Far enough back to fit the framed height, or the framed width where the view is narrow.
  function viewDistance(width, height) { return 2.95 * Math.max(frameTall, fullTall * 1.26, frameWide * widthFit * height / width) / (zoom * (unique.visible ? 1.4 : 1.565)); }
  function clampPan() {
    const room = baseHeight * .7 * (1 - 1 / zoom); // none at 1x, so the pouch can never be lost off-screen
    panX = Math.max(-room, Math.min(room, panX));
    panY = Math.max(-room, Math.min(room, panY));
  }
  const seatA = new THREE.Vector3(), seatB = new THREE.Vector3(), seatAlong = new THREE.Vector3(), seatOut = new THREE.Vector3();
  const seatBasis = new THREE.Matrix4(), FRONT = new THREE.Vector3(0, 0, 1);
  function applyShape() {
    if (body) {
      body.scale.set(shape.bodyW, shape.bodyH, shape.bodyW);
      // Not bodyParts: that list is declared after the model loads, and this can run before.
      body.children.forEach(part => { if (part.morphTargetInfluences) part.morphTargetInfluences[0] = sideMix; });
    }
    if (spout && seat) {
      // The film edge under the spout moves with the body's size and the straight-sides morph. The spout follows it.
      seatA.lerpVectors(seat.a, seat.aStraight, sideMix); seatB.lerpVectors(seat.b, seat.bStraight, sideMix);
      seatA.x *= shape.bodyW; seatA.y *= shape.bodyH; seatB.x *= shape.bodyW; seatB.y *= shape.bodyH;
      seatAlong.subVectors(seatB, seatA).normalize();
      seatOut.set(-seatAlong.y, seatAlong.x, 0);
      spout.quaternion.setFromRotationMatrix(seatBasis.makeBasis(seatAlong, seatOut, FRONT));
      spout.position.addVectors(seatA, seatB).multiplyScalar(.5);
    }
    if (handleGroup) {
      handleGroup.visible = handleEnabled;
      // The handle is meshed to the film and carries its own straight-sides morph, so it stays on the surface.
      handleGroup.traverse(node => { if (node.morphTargetInfluences) node.morphTargetInfluences[0] = sideMix; });
    }
    requestDraw();
  }
  if (interactive) {
    document.addEventListener('pouch:film', event => {
      if (!FILMS[event.detail.film]) return;
      filmName = event.detail.film;
      if (ready) paintFilm();
    });
    document.addEventListener('pouch:art', event => {
      const { front = null, back = null } = event.detail;
      art = front || back ? { front, back } : null;
      if (ready) paintFilm();
    });
    document.addEventListener('pouch:cap', event => {
      nozzleColour = event.detail.colour;
      for (const materials of [spoutMaterials, uniqueMaterials]) {
        materials?.body.color.set(nozzleColour);
        materials?.cap.color.set(nozzleColour);
      }
      requestDraw();
    });
    /* Hands back a picture, drawn larger than the screen so it is worth sending. With `sides` (['front', 'back']) each
       face is drawn straight on, and the pictures are set side by side with their `labels` underneath. */
    document.addEventListener('pouch:snapshot', event => {
      if (!ready || failed) return;
      const { sides = [], labels = [], done } = event.detail;
      const ratio = renderer.getPixelRatio();
      const view = { angle, tilt, zoom, panX, panY };
      scene.background = STAGE;
      renderer.setPixelRatio(Math.max(ratio, 1400 / Math.max(mount.clientHeight, 1)));
      const shots = (sides.length ? sides : [null]).map(side => {
        if (side) { angle = side === 'back' ? FACE_ANGLE + 180 : FACE_ANGLE; tilt = baseTilt; zoom = 1; panX = panY = 0; }
        draw();
        // Copied straight away, in the same task as the render, before the browser clears the drawing buffer.
        const shot = document.createElement('canvas');
        shot.width = renderer.domElement.width; shot.height = renderer.domElement.height;
        shot.getContext('2d').drawImage(renderer.domElement, 0, 0);
        return shot;
      });
      ({ angle, tilt, zoom, panX, panY } = view);
      scene.background = null;
      renderer.setPixelRatio(ratio);
      requestDraw();
      if (shots.length === 1 && !labels.length) { done(shots[0].toDataURL('image/png')); return; }
      const [first] = shots, band = labels.length ? Math.round(first.height * .09) : 0;
      const sheet = document.createElement('canvas');
      sheet.width = first.width * shots.length; sheet.height = first.height + band;
      const context = sheet.getContext('2d');
      context.fillStyle = '#' + STAGE.getHexString();
      context.fillRect(0, 0, sheet.width, sheet.height);
      context.fillStyle = '#0f1f18';
      context.font = `600 ${Math.round(band * .42)}px Outfit, system-ui, sans-serif`;
      context.textAlign = 'center'; context.textBaseline = 'middle';
      shots.forEach((shot, i) => {
        context.drawImage(shot, i * first.width, 0);
        if (labels[i]) context.fillText(labels[i], i * first.width + first.width / 2, first.height + band * .45);
      });
      done(sheet.toDataURL('image/png'));
    });
  }
  /* Paints each face of the bag. A plain film is only a colour. Kraft, or a face carrying the customer's
     image, is drawn on a canvas the shape of the flat bag and used as that face's texture. */
  function paintFilm() {
    const look = FILMS[filmName], clear = look.opacity < 1;
    const dress = (material, colour, opacity) => {
      material.color.setHex(colour);
      material.metalness = look.metalness;
      material.roughness = material.name === 'Base' ? Math.max(.42, look.roughness) : look.roughness;
      material.opacity = opacity;
      material.transparent = clear;
      material.needsUpdate = true;
    };
    bodyMaterials.forEach(material => dress(material, look.colour, clear ? look.opacity + .2 : 1));
    // Through clear film the spout's welded base shows as what it is: solid plastic.
    if (clear && spoutMaterials) { dress(spoutMaterials.film, SPOUT_COLOUR, 1); spoutMaterials.film.transparent = false; }
    if (sealMaterial) dress(sealMaterial, look.seal, clear ? look.opacity + .3 : 1);
    const aspect = bagSpec.tall ? bagSpec.tall / bagSpec.across : sheetAspect;
    faces.forEach(face => {
      const design = art && (face.front ? art.front : art.back);
      if (!design && filmName !== 'kraft') {
        face.material.map = null;
        dress(face.material, look.colour, look.opacity);
        return;
      }
      const { canvas } = face, context = canvas.getContext('2d');
      const tall = Math.min(2048, Math.round(1024 * aspect));
      if (canvas.height !== tall || canvas.width !== 1024) face.texture.dispose(); // a texture keeps its first size on the graphics card, so a resized bag needs a new one
      canvas.width = 1024; canvas.height = tall;
      context.globalAlpha = look.opacity;
      context.fillStyle = '#' + look.colour.toString(16).padStart(6, '0');
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.globalAlpha = 1;
      if (filmName === 'kraft') paperFibres(context, canvas);
      if (design) {
        const wide = canvas.width * design.size, tall = wide * design.image.naturalHeight / design.image.naturalWidth;
        context.drawImage(design.image, canvas.width * design.x - wide / 2, canvas.height * (1 - design.y) - tall / 2, wide, tall);
      }
      face.texture.needsUpdate = true;
      face.material.map = face.texture;
      // The canvas already carries the film's colour and see-through, so the material adds neither.
      dress(face.material, 0xffffff, 1);
    });
    requestDraw();
  }
  // Short darker and lighter strokes, the same every time, so kraft reads as paper and not as flat brown.
  function paperFibres(context, canvas) {
    let seed = 20261112;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    context.lineWidth = 1.4;
    for (let i = 0; i < 2600; i++) {
      const x = random() * canvas.width, y = random() * canvas.height, turn = random() * Math.PI, reach = 5 + random() * 16;
      context.strokeStyle = random() < .5 ? 'rgba(92,62,30,.13)' : 'rgba(236,214,178,.15)';
      context.beginPath(); context.moveTo(x, y); context.lineTo(x + Math.cos(turn) * reach, y + Math.sin(turn) * reach); context.stroke();
    }
  }
  if (interactive) document.addEventListener('pouch:spec', event => {
    shape.straightSides = event.detail.straightSides ? 1 : 0;
    for (const key of Object.keys(bagSpec)) if (event.detail[key] > 0) bagSpec[key] = Number(event.detail[key]);
    handleEnabled = event.detail.handle === 'opposite';
    wantedVariant = event.detail.spout === 'center' ? 'center' : 'corner';
    if (ready) {
      if (wantedVariant !== variant) { if (!assemble(wantedVariant)) return; }
      else { sizeBag(); if (fitted !== fitKey()) fitSpout(); }
      syncSpoutButton();
    }
    setSideGoal(shape.straightSides ? 1 : 0);
    applyShape();
    // A different bag is a different shape of sheet, so a printed face is repainted to fit it.
    if (ready) { frameView(); paintFilm(); }
  });
  function sizeBag() {
    unit = (bodyBox.max.x - bodyBox.min.x) / bagSpec.widest; // model units per real millimetre
    shape.bodyW = bagSpec.across / bagSpec.widest;
    shape.bodyH = bagSpec.tall ? bagSpec.tall * unit / (bodyBox.max.y - bodyBox.min.y) : 1;
  }
  /* Frames the bag. A small bag is drawn smaller than a large one, but by much less than its true share, so the
     difference in size shows without the smallest bag (80 × 100 mm, where the spout is a large part) getting lost. */
  function frameView() {
    if (unique.visible) {
      frameTall = baseHeight = uniqueBox.max.y - uniqueBox.min.y;
      frameWide = uniqueBox.max.x - uniqueBox.min.x;
      widthFit = 1; fullTall = 0;
      viewCentre = (uniqueBox.max.y + uniqueBox.min.y) / 2;
      requestDraw();
      return;
    }
    const naturalHeight = bodyBox.max.y - bodyBox.min.y;
    const bottom = bodyBox.min.y * shape.bodyH;
    const top = Math.max(bodyBox.max.y * shape.bodyH, spout.position.y + seatOut.y * fitment.height);
    const tall = top - bottom, wide = (bodyBox.max.x - bodyBox.min.x) * shape.bodyW;
    const share = Math.max(tall, shape.bodyW * naturalHeight) / naturalHeight; // this bag against the largest
    const slack = interactive && share < 1 ? share ** (-1 / 3) : 1;
    fullTall = tall; // the tallest bags, and a center spout, still clear the header
    frameTall = tall * slack; frameWide = wide * slack;
    widthFit = .82 * naturalHeight / (bodyBox.max.x - bodyBox.min.x);
    baseHeight = Math.max(frameTall, frameWide * widthFit / .82);
    viewCentre = (top + bottom) / 2;
    requestDraw();
  }
  function setSideGoal(goal) {
    sideGoal = goal;
    if (!sideMorph || sideMix === goal) return;
    if (reduceMotion.matches) { sideMix = goal; return; }
    if (!sideFrame) sideFrame = requestAnimationFrame(stepSides);
  }
  function stepSides() {
    sideFrame = 0;
    const gap = sideGoal - sideMix;
    sideMix = Math.abs(gap) < .005 ? sideGoal : sideMix + gap * .18;
    applyShape();
    if (sideMix !== sideGoal) sideFrame = requestAnimationFrame(stepSides);
  }
  let gltf;
  try { gltf = await model; } catch { renderer.dispose(); environment.dispose(); fail(); return; }
  if (failed) return;
  /* The model's film has a chamfered top corner for a corner spout. A "center" bag is built from the same file
     by mirroring the square corner onto it. The spout and the base are generated here, not loaded. */
  let bodyParts = [];
  const bodyBox = new THREE.Box3(); // the body at its natural size, before any bag's proportions are applied
  function assemble(next) {
    variant = next;
    cancelAnimationFrame(openFrame); openFrame = 0;
    pivot.traverse(node => {
      if (!node.isMesh) return;
      node.geometry.dispose();
      [].concat(node.material).forEach(material => material.dispose());
    });
    pivot.clear();
    faces.forEach(face => face.texture.dispose());
    faces = [];
    bodyMaterials.length = 0;
    body = spout = handleGroup = cap = fitment = seat = sealMaterial = null;
    sideMorph = null; openMix = 0; openGoal = 0;
    bodyParts = [];
    const replaced = [];
    const root = gltf.scene.clone(true);
    root.traverse(node => {
      if (!node.isMesh) return;
      // Model files can carry a spout (with its weld) and a base. Both are generated here, so the spout can move and change colour.
      if (/spout|cap|flange|tamper|weld/i.test(`${node.name} ${node.parent?.name}`) || /gusset|spout|cap|tamper|weld/i.test(node.material.name || '')) {
        replaced.push(node);
        return;
      }
      node.geometry = node.geometry.clone();
      const packedPosition = node.geometry.getAttribute('position');
      const positionValues = new Float32Array(packedPosition.count * 3);
      for (let index = 0; index < packedPosition.count; index++) {
        positionValues[index * 3] = packedPosition.getX(index);
        positionValues[index * 3 + 1] = packedPosition.getY(index);
        positionValues[index * 3 + 2] = packedPosition.getZ(index);
      }
      node.geometry.setAttribute('position', new THREE.BufferAttribute(positionValues, 3));
      node.material = node.material.clone();
      const material = node.material;
      const name = material.name || '';
      if (/heat seal/i.test(name)) sealMaterial = material;
      material.roughness = .3;
      material.envMapIntensity = .6;
      bodyParts.push(node);
    });
    /* A model with its own spout has the film's cut edge running round the hole for the neck. A centre spout moves
       the neck away, so that ring would be left standing in the air at the corner: drop it. */
    if (variant === 'center' && replaced.length) {
      root.updateWorldMatrix(true, true);
      const neck = new THREE.Box3();
      replaced.filter(node => !/gusset/i.test(`${node.name} ${node.material.name}`)).forEach(node => neck.expandByObject(node));
      neck.expandByScalar((neck.max.x - neck.min.x) * .04);
      bodyParts.filter(part => /cut edge/i.test(part.material.name || '') && part.geometry.index).forEach(part => {
        const position = part.geometry.getAttribute('position'), index = part.geometry.index.array, point = new THREE.Vector3();
        const inside = i => neck.containsPoint(point.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld));
        const kept = [];
        for (let i = 0; i < index.length; i += 3) {
          if (!(inside(index[i]) && inside(index[i + 1]) && inside(index[i + 2]))) kept.push(index[i], index[i + 1], index[i + 2]);
        }
        part.geometry.setIndex(kept);
      });
    }
    replaced.forEach(node => node.removeFromParent());
    const films = bodyParts.filter(part => /front film|back film/i.test(part.material.name || ''));
    if (!films.length) { fail(); return false; }
    // Preserve transforms from mesh quantisation when regrouping the source model.
    pivot.add(root); root.updateWorldMatrix(true, true);
    body = new THREE.Group(); pivot.add(body);
    bodyParts.forEach(part => body.attach(part));
    if (variant === 'center') mirrorShoulder(bodyParts, films);
    floorY = straightenBottom(bodyParts);
    /* Artwork is printed on the flat sheet, so each face is mapped straight across the bag's outline.
       The back runs the other way, so a design reads correctly from behind as well. */
    const sheet = new THREE.Box3(); films.forEach(part => sheet.expandByObject(part));
    sheetAspect = (sheet.max.y - sheet.min.y) / (sheet.max.x - sheet.min.x);
    faces = films.map(part => {
      const front = /front film/i.test(part.material.name);
      const position = part.geometry.getAttribute('position'), uv = new Float32Array(position.count * 2), point = new THREE.Vector3();
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld);
        const across = (point.x - sheet.min.x) / (sheet.max.x - sheet.min.x);
        uv[i * 2] = front ? across : 1 - across;
        uv[i * 2 + 1] = (point.y - sheet.min.y) / (sheet.max.y - sheet.min.y);
      }
      part.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      const canvas = document.createElement('canvas');
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      return { front, material: part.material, canvas, texture };
    });
    const base = buildBase(films);
    body.add(base); bodyParts.push(base);
    if (interactive) sideMorph = buildSideMorph(bodyParts);
    const bounds = bodyBox.setFromObject(body);
    seat = findSeat(bounds);
    spoutHome.addVectors(seat.a, seat.b).multiplyScalar(.5);
    const film = films[0].material.clone();
    film.side = THREE.DoubleSide; // the weld sheets are seen from outside on both faces of the bag
    bodyMaterials.push(film);
    const plasticLook = { roughness: .46, envMapIntensity: .5, vertexColors: true, side: THREE.DoubleSide };
    spoutMaterials = {
      film,
      body: new THREE.MeshStandardMaterial({ color: nozzleColour, ...plasticLook }),
      cap: new THREE.MeshStandardMaterial({ color: nozzleColour, ...plasticLook })
    };
    spout = new THREE.Group(); pivot.add(spout);
    if (interactive) {
      handleGroup = createCarryHandle(bounds);
      body.add(handleGroup);
    }
    sideMix = sideMorph ? sideGoal : 0; // a restored "straight" choice shows immediately, not eased in
    sizeBag();
    fitSpout();
    ready = true; applyShape(); frameView(); paintFilm();
    return true;
  }

  const fitKey = () => `${bagSpec.nozzle}|${bagSpec.across}|${bagSpec.tall}|${bagSpec.widest}`;
  // Builds the spout for the current nozzle and bag size. A different bag gets a different spout, not a scaled one.
  function fitSpout() {
    cancelAnimationFrame(openFrame); openFrame = 0;
    if (fitment) { spout.remove(fitment.group); fitment.dispose(); }
    // The chamfer shortens with the bag, and not by the same amount across as up.
    const edge = new THREE.Vector3().subVectors(seat.b, seat.a).normalize();
    const room = seat.room * Math.hypot(edge.x * shape.bodyW, edge.y * shape.bodyH);
    fitment = createSpout({ bore: bagSpec.nozzle, unit, room, widest: bagSpec.across * BASE_SHARE / 2, materials: spoutMaterials });
    spout.add(fitment.group);
    fitted = fitKey();
    cap = fitment.cap; openMix = 0; openGoal = 0;
    if (interactive) document.dispatchEvent(new CustomEvent('pouch:fit', { detail: { listed: bagSpec.nozzle, drawn: fitment.bore } }));
  }

  /* Finds the film edge the spout is welded into: the chamfered corner, or the middle of the top edge.
     Returns two points on it, where they go when the sides straighten, and the room either side. */
  function findSeat(bounds) {
    const straightened = point => sideMorph ? new THREE.Vector3(sideMorph.deformX(point.x, point.y), point.y, 0) : point.clone();
    const between = (a, b, room) => ({ a, b, aStraight: straightened(a), bStraight: straightened(b), room });
    if (variant === 'center') {
      const reach = (bounds.max.x - bounds.min.x) * .12;
      return between(new THREE.Vector3(centreX - reach, bounds.max.y, 0), new THREE.Vector3(centreX + reach, bounds.max.y, 0), (bounds.max.x - bounds.min.x) * .42);
    }
    const BINS = 160, minY = bounds.min.y, binHeight = (bounds.max.y - minY) / BINS;
    const left = new Array(BINS).fill(Infinity), world = new THREE.Vector3();
    bodyParts.forEach(part => {
      part.updateWorldMatrix(true, false);
      const position = part.geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++) {
        world.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld);
        const bin = THREE.MathUtils.clamp(Math.floor((world.y - minY) / binHeight), 0, BINS - 1);
        if (world.x < left[bin]) left[bin] = world.x;
      }
    });
    // The chamfer is where the left edge runs inward faster than it climbs. The side wall only leans a little.
    const steep = i => Number.isFinite(left[i]) && Number.isFinite(left[i + 1]) && (left[i + 1] - left[i]) / binHeight > .5;
    let first = -1, last = -1;
    for (let i = Math.floor(BINS * .5); i < BINS - 1; i++) if (steep(i)) { if (first < 0) first = i; last = i + 1; }
    if (first < 0) { first = Math.floor(BINS * .82); last = BINS - 1; }
    const at = t => {
      const bin = Math.round(THREE.MathUtils.lerp(first, last, t));
      return new THREE.Vector3(left[bin], minY + (bin + .5) * binHeight, 0);
    };
    const lower = at(.25), upper = at(.75);
    const along = upper.clone().sub(lower).normalize();
    const middle = lower.clone().add(upper).multiplyScalar(.5);
    const half = lower.distanceTo(upper); // the two points sit a quarter in from each end, so this is half the chamfer
    // Seat the spout on the outermost point of the edge, so no film stands above the weld.
    const outward = new THREE.Vector3(-along.y, along.x, 0), offset = new THREE.Vector3();
    let proud = 0;
    bodyParts.forEach(part => {
      const position = part.geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++) {
        offset.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld).sub(middle);
        if (Math.abs(offset.dot(along)) < half) proud = Math.max(proud, offset.dot(outward));
      }
    });
    middle.addScaledVector(outward, proud);
    return between(middle.clone().addScaledVector(along, -half * .5), middle.clone().addScaledVector(along, half * .5), half * .96);
  }

  /* A centre-spout bag has no chamfered corner. Its upper left is rebuilt as a mirror image of the upper
     right, outline and bulge both, so nothing of the old corner is left in the film. */
  function mirrorShoulder(parts, films) {
    body.updateWorldMatrix(true, true);
    const box = new THREE.Box3(); films.forEach(part => box.expandByObject(part));
    const minY = box.min.y, topY = box.max.y, height = topY - minY;
    const BINS = 96, binHeight = height / BINS;
    const left = new Array(BINS).fill(Infinity), right = new Array(BINS).fill(-Infinity);
    const world = new THREE.Vector3(), local = new THREE.Vector3();
    films.forEach(part => {
      part.updateWorldMatrix(true, false);
      const position = part.geometry.getAttribute('position');
      for (let index = 0; index < position.count; index++) {
        world.fromBufferAttribute(position, index).applyMatrix4(part.matrixWorld);
        const bin = THREE.MathUtils.clamp(Math.floor((world.y - minY) / binHeight), 0, BINS - 1);
        if (world.x < left[bin]) left[bin] = world.x;
        if (world.x > right[bin]) right[bin] = world.x;
      }
    });
    for (let i = BINS - 2; i >= 0; i--) if (!Number.isFinite(left[i])) { left[i] = left[i + 1]; right[i] = right[i + 1]; }
    for (let i = 1; i < BINS; i++) if (!Number.isFinite(left[i])) { left[i] = left[i - 1]; right[i] = right[i - 1]; }
    const sample = (profile, y) => {
      const at = THREE.MathUtils.clamp((y - minY) / binHeight - .5, 0, BINS - 1);
      const lower = Math.floor(at);
      return THREE.MathUtils.lerp(profile[lower], profile[Math.min(BINS - 1, lower + 1)], at - lower);
    };

    // The change eases in over the upper half, so the lower body keeps its own shape and no step shows.
    const from = minY + height * .5, full = minY + height * .64;
    const ease = y => { const t = THREE.MathUtils.clamp((y - from) / (full - from), 0, 1); return t * t * (3 - 2 * t); };
    const middle = (sample(left, from) + sample(right, from)) / 2;
    const targetLeft = y => THREE.MathUtils.lerp(sample(left, y), 2 * middle - sample(right, y), ease(y));
    // Read before anything moves: the right side's bulge is what the left side is given.
    const surface = surfaceSampler(films);
    const SEAM = height * .06; // the mirrored bulge fades out toward the middle, where both halves already agree
    parts.forEach(part => {
      part.updateWorldMatrix(true, false);
      const inverseWorld = part.matrixWorld.clone().invert();
      const position = part.geometry.getAttribute('position');
      const name = part.material.name || '';
      const bulge = /front film/i.test(name) ? surface.front : /back film/i.test(name) ? surface.back : null;
      for (let index = 0; index < position.count; index++) {
        local.fromBufferAttribute(position, index);
        world.copy(local).applyMatrix4(part.matrixWorld);
        if (world.y <= from) continue;
        const l = sample(left, world.y), r = sample(right, world.y), tl = targetLeft(world.y);
        world.x = tl + (world.x - l) * (r - tl) / Math.max(r - l, 1e-6);
        if (bulge && world.x < middle) {
          const weight = ease(world.y) * THREE.MathUtils.clamp((middle - world.x) / SEAM, 0, 1);
          world.z = THREE.MathUtils.lerp(world.z, bulge(2 * middle - world.x, world.y), weight);
        }
        position.setXYZ(index, ...world.applyMatrix4(inverseWorld).toArray());
      }
      position.needsUpdate = true;
      part.geometry.computeBoundingBox(); part.geometry.computeBoundingSphere();
    });

    centreX = middle;
  }
  if (!assemble(wantedVariant)) return;
  new ResizeObserver(requestDraw).observe(mount);
  document.addEventListener('visibilitychange', requestDraw);
  if (heroView) {
    setupHeroMotion();
    return;
  }
  if (!interactive) return;
  controls.hidden = false;
  const pointers = new Map();
  let dragging = false, lastX = 0, lastY = 0, pinchSpread = 1, pinchZoom = 1, pinchX = 0, pinchY = 0;
  const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  const midpoint = () => { const [a, b] = [...pointers.values()]; return [(a.x + b.x) / 2, (a.y + b.y) / 2]; };
  function panBy(dx, dy) {
    // Pixels to world units at the current zoom, so the pouch follows the pointer 1:1.
    const perPixel = 2 * viewDistance(mount.clientWidth, mount.clientHeight) * Math.tan(15 * Math.PI / 180) / mount.clientHeight;
    panX += dx * perPixel; panY -= dy * perPixel;
  }
  function syncZoomButtons() {
    // aria-disabled rather than disabled, so a focused button keeps focus when it reaches its limit.
    controls.querySelectorAll('[data-zoom]').forEach(button => {
      const atLimit = Number(button.dataset.zoom) > 0 ? zoomGoal >= ZOOM_MAX - .001 : zoomGoal <= ZOOM_MIN + .001;
      button.setAttribute('aria-disabled', String(atLimit));
    });
  }
  function setZoomGoal(goal, immediate = false) {
    zoomGoal = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, goal));
    syncZoomButtons();
    if (immediate || reduceMotion.matches) { zoom = zoomGoal; requestDraw(); return; }
    if (!zoomFrame) zoomFrame = requestAnimationFrame(stepZoom);
  }
  function stepZoom() {
    zoomFrame = 0;
    const gap = zoomGoal - zoom;
    zoom = Math.abs(gap) < .002 ? zoomGoal : zoom + gap * .2;
    requestDraw();
    if (zoom !== zoomGoal) zoomFrame = requestAnimationFrame(stepZoom);
  }
  syncZoomButtons();
  syncSpoutButton();
  // A press only counts as a click on the spout if it never turned into a drag or a pinch.
  const gesture = { x: 0, y: 0, moved: false, multi: false, time: 0 };

  /* Turns the bag to show one face straight on, the shorter way round, and resets zoom and pan. */
  let turnFrame = 0, swapTo = null; // swapTo: the bag the turn under way has yet to change to
  function stopTurn() {
    cancelAnimationFrame(turnFrame); turnFrame = 0;
    if (swapTo !== null) { showUnique(swapTo); swapTo = null; }
    if (swapFilm) { swapFilm(); swapFilm = null; }
  }
  let swapFilm = null; // the change a turn under way has yet to make
  /* Starts where the drawn bag was left, so the change to 3D doesn't jump. */
  document.addEventListener('pouch:pose', event => { angle = event.detail.angle; requestDraw(); });
  /* One full turn; the change is made as the bag passes side-on, where it is thin. */
  document.addEventListener('pouch:turn', event => {
    stopTurn();
    if (reduceMotion.matches) { event.detail.change(); return; }
    swapFilm = event.detail.change;
    const from = angle, started = performance.now(), sideOn = Math.ceil((angle - 90) / 180) * 180 + 90;
    const step = now => {
      const t = Math.min(1, Math.max(0, (now - started) / 900)), eased = 1 - (1 - t) ** 3;
      angle = from + 360 * eased;
      if (swapFilm && (angle >= sideOn || t === 1)) { swapFilm(); swapFilm = null; }
      requestDraw();
      turnFrame = t < 1 ? requestAnimationFrame(step) : 0;
    };
    turnFrame = requestAnimationFrame(step);
  });
  /* Turns the bag by x degrees around and y degrees up or down, for the arrow buttons. reset goes back to the opening view. */
  let nudgeX = 0, nudgeY = 0;
  document.addEventListener('pouch:nudge', event => {
    const { x = 0, y = 0, reset } = event.detail, going = turnFrame && (nudgeX || nudgeY);
    const left = going ? [nudgeX - angle, nudgeY - tilt] : [0, 0]; // presses in quick succession add up
    stopTurn();
    const fromX = angle, fromY = tilt, started = performance.now();
    nudgeX = reset ? angle + ((((baseAngle - angle) % 360) + 540) % 360 - 180) : angle + left[0] + x;
    nudgeY = reset ? baseTilt : Math.max(-75, Math.min(75, tilt + left[1] + y));
    if (reset) { panX = panY = 0; setZoomGoal(1); }
    if (reduceMotion.matches) { angle = nudgeX; tilt = nudgeY; nudgeX = nudgeY = 0; requestDraw(); return; }
    const toX = nudgeX, toY = nudgeY;
    const step = now => {
      const t = Math.min(1, Math.max(0, (now - started) / 450)), eased = 1 - (1 - t) ** 3;
      angle = fromX + (toX - fromX) * eased; tilt = fromY + (toY - fromY) * eased;
      requestDraw();
      turnFrame = t < 1 ? requestAnimationFrame(step) : 0;
      if (!turnFrame) nudgeX = nudgeY = 0;
    };
    turnFrame = requestAnimationFrame(step);
  });
  document.addEventListener('pouch:face', event => {
    stopTurn();
    const target = event.detail.face === 'back' ? FACE_ANGLE + 180 : FACE_ANGLE;
    const goal = angle + ((((target - angle) % 360) + 540) % 360 - 180);
    const fromAngle = angle, fromTilt = tilt, started = performance.now(), TURN_MS = 750;
    panX = panY = 0;
    setZoomGoal(1);
    if (reduceMotion.matches) { angle = goal; tilt = baseTilt; requestDraw(); return; }
    const step = now => {
      const t = Math.min(1, (now - started) / TURN_MS), eased = 1 - (1 - t) ** 3;
      angle = fromAngle + (goal - fromAngle) * eased;
      tilt = fromTilt + (baseTilt - fromTilt) * eased;
      requestDraw();
      turnFrame = t < 1 ? requestAnimationFrame(step) : 0;
    };
    turnFrame = requestAnimationFrame(step);
  });

  /* Changes between the standard bag and the unique shape with one full turn, like the hero's films: the bag changes
     as it passes side-on, where both are thin, and the turn ends on the opening view. */
  let wantedUnique = false;
  document.addEventListener('pouch:shape', async event => {
    wantedUnique = event.detail.shape === 'apple';
    const tell = state => document.dispatchEvent(new CustomEvent('pouch:shape-state', { detail: { state } }));
    if (wantedUnique) {
      tell('loading');
      try { await loadUnique(); } catch { if (wantedUnique) tell('failed'); return; }
      if (!wantedUnique) return; // changed back while it loaded
    }
    tell('ready');
    const on = wantedUnique;
    if (failed || on === (swapTo ?? unique.visible)) return;
    stopTurn();
    panX = panY = 0;
    setZoomGoal(1);
    if (reduceMotion.matches) { angle = baseAngle; tilt = baseTilt; showUnique(on); return; }
    const fromAngle = angle, fromTilt = tilt, started = performance.now(), SPIN_MS = 1600;
    const goal = angle + 360 + ((((baseAngle - angle) % 360) + 540) % 360 - 180);
    const sideOn = Math.ceil((angle - 90) / 180) * 180 + 90;
    swapTo = on;
    const step = now => {
      const t = Math.min(1, Math.max(0, (now - started) / SPIN_MS)), eased = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      angle = fromAngle + (goal - fromAngle) * eased;
      tilt = fromTilt + (baseTilt - fromTilt) * eased;
      if (swapTo !== null && (angle >= sideOn || t === 1)) { swapTo = null; showUnique(on); }
      requestDraw();
      turnFrame = t < 1 ? requestAnimationFrame(step) : 0;
    };
    turnFrame = requestAnimationFrame(step);
  });
  const shapeChoice = document.getElementById('shape-options');
  if (shapeChoice) shapeChoice.hidden = false; // only offered once the 3D view can show it

  mount.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    stopTurn();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    mount.classList.add('is-dragging');
    try { mount.setPointerCapture(event.pointerId); } catch { /* not an active pointer */ }
    if (pointers.size === 2) {
      // A second finger turns the gesture from rotate into pinch-zoom and pan.
      dragging = false; pinchSpread = spread(); pinchZoom = zoomGoal; [pinchX, pinchY] = midpoint();
      gesture.multi = true;
    } else if (pointers.size === 1) {
      dragging = true; lastX = event.clientX; lastY = event.clientY;
      Object.assign(gesture, { x: event.clientX, y: event.clientY, moved: false, multi: false, time: performance.now() });
    }
  });
  mount.addEventListener('pointermove', event => {
    const known = pointers.get(event.pointerId);
    if (!known) {
      // Hovering with a mouse: show the spout is clickable.
      if (event.pointerType === 'mouse' && !pointers.size) mount.style.cursor = overSpout(event.clientX, event.clientY) ? 'pointer' : '';
      return;
    }
    if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 6) gesture.moved = true;
    known.x = event.clientX; known.y = event.clientY;
    if (pointers.size === 2) {
      setZoomGoal(pinchZoom * spread() / pinchSpread, true); // tracks the fingers directly, no easing
      const [x, y] = midpoint();
      panBy(x - pinchX, y - pinchY);
      pinchX = x; pinchY = y;
      requestDraw();
    } else if (dragging) {
      const dx = event.clientX - lastX, dy = event.clientY - lastY;
      lastX = event.clientX; lastY = event.clientY;
      if (event.shiftKey && zoom > 1.001) panBy(dx, dy);
      else {
        // The camera orbits, so its angles move opposite to the drag: that way the pouch itself follows the pointer.
        angle -= dx * .55;
        tilt = Math.max(-75, Math.min(75, tilt - dy * .42));
      }
      requestDraw();
    }
  });
  function endPointer(event) {
    if (!pointers.delete(event.pointerId)) return; // pointerup and lostpointercapture both land here
    if (pointers.size === 1) {
      // Lifting one finger mid-pinch hands control back to the other, without a jump.
      const [rest] = pointers.values();
      dragging = true; lastX = rest.x; lastY = rest.y;
    } else dragging = false;
    if (!pointers.size) mount.classList.remove('is-dragging');
  }
  mount.addEventListener('pointerup', event => {
    // Runs before endPointer, so exactly one pointer is still down for a plain click.
    if (gesture.multi || gesture.moved || pointers.size !== 1 || performance.now() - gesture.time > 800) return;
    if (overSpout(event.clientX, event.clientY)) setOpen(openGoal ? 0 : 1);
  });
  mount.addEventListener('pointerup', endPointer); mount.addEventListener('pointercancel', endPointer); mount.addEventListener('lostpointercapture', endPointer);
  // Only Ctrl/Cmd + wheel (which is also how a trackpad pinch arrives) zooms; a plain wheel keeps scrolling the page.
  mount.addEventListener('wheel', event => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    setZoomGoal(zoomGoal * Math.exp(-event.deltaY * (event.deltaMode === 1 ? 16 : 1) * .0022));
  }, { passive: false });
  controls.addEventListener('click', event => {
    if (event.target.closest('button')) stopTurn();
    const rotate = event.target.closest('[data-rotate]');
    const view = event.target.closest('[data-view]');
    const step = event.target.closest('[data-zoom]');
    if (event.target.closest('[data-spout]')) setOpen(openGoal ? 0 : 1);
    if (rotate) angle -= Number(rotate.dataset.rotate); // data-rotate is how far the pouch turns (negative = left)
    if (step) setZoomGoal(zoomGoal * (Number(step.dataset.zoom) > 0 ? 1.35 : 1 / 1.35));
    if (view?.dataset.view === 'bottom') {
      angle = 18;
      tilt = 62;
    }
    if (view?.dataset.view === 'front') {
      angle = baseAngle;
      tilt = baseTilt;
      panX = panY = 0;
      setZoomGoal(1);
    }
    if (rotate || view || step) requestDraw();
  });

  /* Loads the unique shape example and gives it a spout like any other bag's, where the model says it sits. */
  function loadUnique() {
    const breathe = () => new Promise(next => setTimeout(next)); // lets the page draw and react between the heavy steps
    return uniqueLoad ??= loader.loadAsync(new URL('../assets/apple_pouch.glb', import.meta.url).href).then(async ({ scene: root }) => {
      let seatPoints;
      root.traverse(node => {
        seatPoints ??= node.userData.spoutSeat;
        if (node.isMesh) node.material.envMapIntensity = .6;
      });
      await breathe();
      const [a, b] = seatPoints.map(point => new THREE.Vector3(...point));
      const plastic = { roughness: .46, envMapIntensity: .5, vertexColors: true, side: THREE.DoubleSide };
      uniqueMaterials = {
        film: new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.54, .006, .018), roughness: .35, envMapIntensity: .6, side: THREE.DoubleSide }),
        body: new THREE.MeshStandardMaterial({ color: nozzleColour, ...plastic }),
        cap: new THREE.MeshStandardMaterial({ color: nozzleColour, ...plastic })
      };
      uniqueFit = createSpout({ bore: UNIQUE_BORE, unit: .001, room: Infinity, widest: Infinity, materials: uniqueMaterials });
      uniqueFit.group.position.addVectors(a, b).multiplyScalar(.5);
      uniqueFit.group.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
      unique.add(root, uniqueFit.group);
      await breathe();
      uniqueBox.setFromObject(unique);
      // Everything the graphics card needs is sent before the turn starts, so the turn doesn't stutter: the apple is
      // drawn once and painted over with the bag on screen straight away, before either is shown.
      await renderer.compileAsync(unique, camera, scene);
      for (const map of new Set(root.children.map(node => node.material?.map).filter(Boolean))) {
        renderer.initTexture(map);
        await breathe();
      }
      if (!ready || failed) return;
      unique.visible = true; pivot.visible = false;
      renderer.render(scene, camera);
      unique.visible = false; pivot.visible = true;
      renderer.render(scene, camera);
      await new Promise(next => requestAnimationFrame(() => requestAnimationFrame(next))); // the card catches up before the turn
    }).catch(error => { unique.clear(); uniqueLoad = null; throw error; }); // choosing it again tries again
  }
  function showUnique(on) {
    cancelAnimationFrame(openFrame); openFrame = 0;
    openMix = openGoal = 0;
    [fitment, uniqueFit].forEach(fit => { if (fit) { fit.cap.rotation.y = 0; fit.cap.position.y = 0; } });
    unique.visible = on; pivot.visible = !on;
    syncSpoutButton();
    frameView();
  }

  /* Builds the "straight sides" shape as a morph target on every body part.

     The natural body is a barrel: widest ~15% up, tapering toward the top seal,
     with the lower corners rounding in. Straight sides means parallel vertical
     edges, so for each height this maps the cross-section's current left/right
     extents onto two fixed lines. Above the shoulder the left target slides
     back to the existing diagonal, so the spout still meets the film.

     It is a function of world (x, y) only, so vertices shared between the film,
     seal and gusset parts move identically and no seams open. */
  function buildSideMorph(parts) {
    body.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(body);
    const minY = box.min.y, height = box.max.y - box.min.y, topY = box.max.y;
    const BINS = 48, binHeight = height / BINS;
    const left = new Array(BINS).fill(Infinity), right = new Array(BINS).fill(-Infinity);
    const world = new THREE.Vector3(), local = new THREE.Vector3(), moved = new THREE.Vector3();

    parts.forEach(part => {
      part.updateWorldMatrix(true, false);
      const position = part.geometry.getAttribute('position');
      for (let index = 0; index < position.count; index++) {
        world.fromBufferAttribute(position, index).applyMatrix4(part.matrixWorld);
        const bin = THREE.MathUtils.clamp(Math.floor((world.y - minY) / binHeight), 0, BINS - 1);
        if (world.x < left[bin]) left[bin] = world.x;
        if (world.x > right[bin]) right[bin] = world.x;
      }
    });
    for (let i = 1; i < BINS; i++) if (!Number.isFinite(left[i])) { left[i] = left[i - 1]; right[i] = right[i - 1]; }
    for (let i = BINS - 2; i >= 0; i--) if (!Number.isFinite(left[i])) { left[i] = left[i + 1]; right[i] = right[i + 1]; }

    const centreY = index => minY + (index + .5) * binHeight;
    const sample = (profile, y) => {
      const at = THREE.MathUtils.clamp((y - minY) / binHeight - .5, 0, BINS - 1);
      const lower = Math.floor(at);
      return THREE.MathUtils.lerp(profile[lower], profile[Math.min(BINS - 1, lower + 1)], at - lower);
    };

    // The shoulder starts where the left edge turns steeply toward the spout (dx/dy > .5).
    let shoulder = minY + height * .82;
    for (let i = Math.floor(BINS * .5); i < BINS - 1; i++) {
      if ((left[i + 1] - left[i]) / binHeight > .5) { shoulder = centreY(i); break; }
    }
    shoulder = THREE.MathUtils.clamp(shoulder, minY + height * .55, minY + height * .93);

    // Straight edges sit at the mean half-width below the shoulder, keeping the body's overall volume.
    let halfSum = 0, centreSum = 0, samples = 0;
    for (let i = 0; i < BINS && centreY(i) <= shoulder; i++) {
      halfSum += (right[i] - left[i]) / 2; centreSum += (right[i] + left[i]) / 2; samples++;
    }
    const centre = centreSum / samples, half = halfSum / samples;
    const leftLine = centre - half, rightLine = centre + half, leftTop = sample(left, topY);
    const targetLeft = y => y <= shoulder ? leftLine
      : THREE.MathUtils.lerp(leftLine, leftTop, Math.min(1, (y - shoulder) / (topY - shoulder)));

    parts.forEach(part => {
      const geometry = part.geometry, position = geometry.getAttribute('position');
      const inverseWorld = part.matrixWorld.clone().invert();
      const basePositions = position.array.slice();
      const baseNormals = geometry.getAttribute('normal').array.slice();
      const deltaPositions = new Float32Array(basePositions.length);

      for (let index = 0; index < position.count; index++) {
        local.fromBufferAttribute(position, index);
        world.copy(local).applyMatrix4(part.matrixWorld);
        const l = sample(left, world.y), r = sample(right, world.y), tl = targetLeft(world.y);
        world.x = tl + (world.x - l) * (rightLine - tl) / Math.max(r - l, 1e-6);
        moved.copy(world).applyMatrix4(inverseWorld);
        deltaPositions[index * 3] = moved.x - local.x;
        deltaPositions[index * 3 + 1] = moved.y - local.y;
        deltaPositions[index * 3 + 2] = moved.z - local.z;
        position.setXYZ(index, moved.x, moved.y, moved.z);
      }

      // Normals for the morphed shape come from the shape itself, so lighting stays correct mid-transition.
      geometry.deleteAttribute('normal');
      geometry.computeVertexNormals();
      const morphedNormals = geometry.getAttribute('normal').array.slice();
      position.array.set(basePositions);
      position.needsUpdate = true;
      geometry.setAttribute('normal', new THREE.BufferAttribute(baseNormals, 3));

      geometry.morphAttributes.position = [new THREE.BufferAttribute(deltaPositions, 3)];
      geometry.morphAttributes.normal = [new THREE.BufferAttribute(morphedNormals.map((value, i) => value - baseNormals[i]), 3)];
      geometry.morphTargetsRelative = true;
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      part.updateMorphTargets();
    });

    return {
      // Where the straight-sides morph sends a point of the body, so things laid on the film can follow it.
      deformX: (x, y) => {
        const l = sample(left, y), r = sample(right, y), tl = targetLeft(y);
        return tl + (x - l) * (rightLine - tl) / Math.max(r - l, 1e-6);
      },
      leftEdgeAt: y => sample(left, y),
      rightEdgeAt: y => sample(right, y)
    };
  }

  /* An illustrative die-cut carry handle. The source pouch has no boolean cut-out,
     so thin front/back overlays create a reinforced pad, inner shadow and opening
     without adding a bulky piece to the original model. */
  function roundedRectangle(path, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    path.moveTo(x + r, y);
    path.lineTo(x + width - r, y);
    path.quadraticCurveTo(x + width, y, x + width, y + r);
    path.lineTo(x + width, y + height - r);
    path.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    path.lineTo(x + r, y + height);
    path.quadraticCurveTo(x, y + height, x, y + height - r);
    path.lineTo(x, y + r);
    path.quadraticCurveTo(x, y, x + r, y);
    path.closePath();
  }


  function createCarryHandle(bounds) {
    const size = new THREE.Vector3(), centre = new THREE.Vector3();
    bounds.getSize(size); bounds.getCenter(centre);
    const outerWidth = size.x * .19;
    const outerHeight = size.y * .23;
    const edgeGap = size.x * .035;
    const topGap = size.y * .04;
    const onRight = spoutHome.x <= centre.x;
    const y = bounds.max.y - topGap - outerHeight;
    const anchorY = y + outerHeight / 2;
    const naturalEdge = sideMorph
      ? (onRight ? sideMorph.rightEdgeAt(anchorY) : sideMorph.leftEdgeAt(anchorY))
      : (onRight ? bounds.max.x : bounds.min.x);
    const x = onRight ? naturalEdge - edgeGap - outerWidth : naturalEdge + edgeGap;
    const insetX = outerWidth * .28;
    const insetY = outerWidth * .23;
    const innerWidth = outerWidth - insetX * 2;
    const innerHeight = outerHeight - insetY * 2;
    const group = new THREE.Group();
    const padShape = new THREE.Shape();
    roundedRectangle(padShape, x, y, outerWidth, outerHeight, outerWidth * .46);
    const shadowShape = new THREE.Shape();
    roundedRectangle(shadowShape, x + insetX, y + insetY, innerWidth, innerHeight, innerWidth * .48);
    const openingShape = new THREE.Shape();
    const shadow = outerWidth * .026;
    roundedRectangle(openingShape, x + insetX + shadow, y + insetY + shadow, innerWidth - shadow * 2, innerHeight - shadow * 2, innerWidth * .45);

    const padMaterial = new THREE.MeshPhysicalMaterial({
      color: currentColour, roughness: .34, envMapIntensity: .55, side: THREE.DoubleSide
    });
    const shadowMaterial = new THREE.MeshBasicMaterial({ color: 0xa9a295, side: THREE.DoubleSide });
    const openingMaterial = new THREE.MeshBasicMaterial({ color: 0xe4e0d3, side: THREE.DoubleSide });
    bodyMaterials.push(padMaterial);
    /* Each layer is meshed onto the film's own surface, front and back. Laying flat stickers at one depth
       does not work: the pouch is ~75mm thick at the belly but only a few mm thick up where the handle
       sits, so a sticker placed at the belly's depth hangs centimetres in front of the film. */
    const surface = surfaceSampler(bodyParts);
    const offset = Math.max(size.z * .012, .00035);
    const makeFace = side => {
      const face = new THREE.Group();
      [[padShape, padMaterial, 1], [shadowShape, shadowMaterial, 2], [openingShape, openingMaterial, 3]].forEach(([shape, material, layer]) => {
        const mesh = new THREE.Mesh(conformedLayer(shape, surface, side, offset * layer), material);
        mesh.updateMorphTargets();
        face.add(mesh);
      });
      group.add(face);
      return face;
    };
    group.userData.front = makeFace(1);
    group.userData.back = makeFace(-1);
    group.userData.back.visible = false;
    group.visible = false;
    group.userData.anchorY = anchorY;
    return group;
  }

  // The cap unscrews: it turns about the spout's own axis while sliding out along it, like a thread.
  function applyOpen() {
    const { cap, travel } = shownFit() ?? {};
    if (!cap) return;
    const lift = openMix * openMix * (3 - 2 * openMix); // slow while it is still on the thread, quick once clear
    cap.rotation.y = openMix * OPEN_TURNS * Math.PI * 2;
    cap.position.y = travel * lift;
    requestDraw();
  }
  function syncSpoutButton() {
    const button = controls?.querySelector('[data-spout]');
    if (!button) return;
    button.hidden = !cap;
    button.setAttribute('aria-pressed', String(openGoal === 1));
    const text = window.RepackText ?? { openSpout: 'Open spout', closeSpout: 'Close spout' };
    button.textContent = openGoal ? text.closeSpout : text.openSpout;
  }
  function setOpen(goal) {
    goal = goal ? 1 : 0;
    if (!cap || goal === openGoal) return;
    openGoal = goal; openFrom = openMix; openStart = performance.now();
    openDuration = Math.max(250, OPEN_MS * Math.abs(goal - openFrom)); // a half-open cap doesn't take a full second to finish
    syncSpoutButton();
    if (reduceMotion.matches) { openMix = goal; applyOpen(); return; }
    if (!openFrame) openFrame = requestAnimationFrame(stepOpen);
  }
  function stepOpen(now) {
    openFrame = 0;
    const t = Math.min(1, Math.max(0, (now - openStart) / openDuration));
    const eased = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
    openMix = openFrom + (openGoal - openFrom) * eased;
    applyOpen();
    if (t < 1) openFrame = requestAnimationFrame(stepOpen);
  }

  /* Whether a screen point is on the spout. The spout is ~30mm on a ~280mm pouch, which is a tiny thing
     to tap, so the target is its projected size with a fingertip-sized floor. It follows the cap as it lifts. */
  const hitBox = new THREE.Box3(), hitSize = new THREE.Vector3(), hitCentre = new THREE.Vector3(), hitEdge = new THREE.Vector3(), hitRight = new THREE.Vector3();
  function overSpout(clientX, clientY) {
    const fit = shownFit();
    if (!fit || !ready) return false;
    camera.updateMatrixWorld();
    hitBox.setFromObject(fit.plastic); // not the weld sheets, which run well down into the bag
    hitBox.getCenter(hitCentre); hitBox.getSize(hitSize);
    const rect = renderer.domElement.getBoundingClientRect();
    const toScreen = world => { const p = world.clone().project(camera); return [(p.x * .5 + .5) * rect.width, (-p.y * .5 + .5) * rect.height]; };
    const [sx, sy] = toScreen(hitCentre);
    hitRight.setFromMatrixColumn(camera.matrixWorld, 0);
    const [ex, ey] = toScreen(hitEdge.copy(hitCentre).addScaledVector(hitRight, hitSize.length() * .35));
    const reach = Math.max(Math.hypot(ex - sx, ey - sy), 22);
    return Math.hypot(clientX - rect.left - sx, clientY - rect.top - sy) <= reach;
  }

  /* How far the film's outer surface stands from the centre plane at any (x, y), front and back,
     read off the body's own vertices. Filled, blurred slightly and interpolated, so a layer laid on
     it follows the curve without picking up per-vertex noise as rippled shading. */
  function surfaceSampler(parts) {
    body.updateWorldMatrix(true, true);
    const CELL = .0015;
    const box = new THREE.Box3().setFromObject(body);
    const nx = Math.ceil((box.max.x - box.min.x) / CELL) + 2, ny = Math.ceil((box.max.y - box.min.y) / CELL) + 2;
    const front = new Float32Array(nx * ny).fill(-Infinity), back = new Float32Array(nx * ny).fill(Infinity);
    const world = new THREE.Vector3();
    parts.forEach(part => {
      part.updateWorldMatrix(true, false);
      const position = part.geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++) {
        world.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld);
        const ix = Math.floor((world.x - box.min.x) / CELL), iy = Math.floor((world.y - box.min.y) / CELL);
        if (ix < 0 || iy < 0 || ix >= nx || iy >= ny) continue;
        const k = iy * nx + ix;
        if (world.z > front[k]) front[k] = world.z;
        if (world.z < back[k]) back[k] = world.z;
      }
    });
    const settle = grid => {
      for (let pass = 0, missing = true; missing && pass < 10; pass++) {
        missing = false;
        const next = grid.slice();
        for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
          const k = iy * nx + ix;
          if (Number.isFinite(grid[k])) continue;
          let sum = 0, count = 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const jx = ix + dx, jy = iy + dy;
            if (jx < 0 || jy < 0 || jx >= nx || jy >= ny) continue;
            const value = grid[jy * nx + jx];
            if (Number.isFinite(value)) { sum += value; count++; }
          }
          if (count) next[k] = sum / count; else missing = true;
        }
        grid.set(next);
      }
      for (let pass = 0; pass < 2; pass++) {
        const next = grid.slice();
        for (let iy = 1; iy < ny - 1; iy++) for (let ix = 1; ix < nx - 1; ix++) {
          let sum = 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += grid[(iy + dy) * nx + ix + dx];
          next[iy * nx + ix] = sum / 9;
        }
        grid.set(next);
      }
    };
    settle(front); settle(back);
    const at = (grid, x, y) => {
      const fx = THREE.MathUtils.clamp((x - box.min.x) / CELL - .5, 0, nx - 1.001);
      const fy = THREE.MathUtils.clamp((y - box.min.y) / CELL - .5, 0, ny - 1.001);
      const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      return THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(grid[iy * nx + ix], grid[iy * nx + ix + 1], tx),
        THREE.MathUtils.lerp(grid[(iy + 1) * nx + ix], grid[(iy + 1) * nx + ix + 1], tx), ty);
    };
    return { front: (x, y) => at(front, x, y), back: (x, y) => at(back, x, y) };
  }

  /* Meshes a rounded outline as concentric rings, each vertex sitting `lift` above the film. Rings rather
     than a plain triangulation because a few long triangles would cut straight across a curved surface. It
     also carries the straight-sides morph, moving with the film exactly as the film's own vertices do. */
  function conformedLayer(shape, surface, side, lift) {
    const outline = shape.getPoints(24);
    if (outline.length > 1 && outline[0].distanceTo(outline[outline.length - 1]) < 1e-9) outline.pop();
    const min = new THREE.Vector2(Infinity, Infinity), max = new THREE.Vector2(-Infinity, -Infinity);
    outline.forEach(point => { min.min(point); max.max(point); });
    const middle = min.clone().add(max).multiplyScalar(.5);
    const RINGS = 10, count = outline.length;
    const positions = new Float32Array((1 + RINGS * count) * 3), deltas = new Float32Array(positions.length);
    const put = (index, x, y) => {
      const z = side > 0 ? surface.front(x, y) + lift : surface.back(x, y) - lift;
      positions[index * 3] = x; positions[index * 3 + 1] = y; positions[index * 3 + 2] = z;
      if (sideMorph) deltas[index * 3] = sideMorph.deformX(x, y) - x;
    };
    put(0, middle.x, middle.y);
    for (let ring = 1; ring <= RINGS; ring++) {
      for (let i = 0; i < count; i++) {
        const point = outline[i];
        put(1 + (ring - 1) * count + i, middle.x + (point.x - middle.x) * ring / RINGS, middle.y + (point.y - middle.y) * ring / RINGS);
      }
    }
    const vertex = (ring, i) => 1 + (ring - 1) * count + (i % count);
    const indices = [];
    for (let i = 0; i < count; i++) indices.push(0, vertex(1, i), vertex(1, i + 1));
    for (let ring = 1; ring < RINGS; ring++) {
      for (let i = 0; i < count; i++) {
        indices.push(vertex(ring, i), vertex(ring + 1, i), vertex(ring + 1, i + 1), vertex(ring, i), vertex(ring + 1, i + 1), vertex(ring, i + 1));
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    if (sideMorph) {
      geometry.morphAttributes.position = [new THREE.BufferAttribute(deltas, 3)];
      geometry.morphTargetsRelative = true;
    }
    return geometry;
  }

  /* The base is generated, not loaded: a sheet folded up into the bag along its centre line, with a hip at
     each end. It meets the film's bottom edge all the way round and tucks under it, so no gap can open. */
  function buildBase(films) {
    body.updateWorldMatrix(true, true);
    const box = new THREE.Box3(); films.forEach(part => box.expandByObject(part));
    const height = box.max.y - box.min.y;
    const RISE = height * .065;   // how far the centre fold stands up inside the bag
    const HIP = .5;               // share of each half taken up by the hip at that end
    const SOFT = height * .0022;  // half-width of the flat left along a crease, which reads as a soft fold
    const TUCK = height * .0011, MARGIN = height * .006; // the rim carries on under the film, a hair above it

    // The inner edge of the film's flattened bottom band, front and back, across the width.
    const BINS = 120, binWidth = (box.max.x - box.min.x) / BINS;
    const front = new Array(BINS).fill(Infinity), back = new Array(BINS).fill(-Infinity);
    const world = new THREE.Vector3();
    films.forEach(part => {
      part.updateWorldMatrix(true, false);
      const isFront = /front film/i.test(part.material.name);
      const position = part.geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++) {
        world.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld);
        if (world.y > floorY + 1e-5) continue;
        const bin = THREE.MathUtils.clamp(Math.floor((world.x - box.min.x) / binWidth), 0, BINS - 1);
        if (isFront) front[bin] = Math.min(front[bin], world.z); else back[bin] = Math.max(back[bin], world.z);
      }
    });
    const found = i => Number.isFinite(front[i]) && Number.isFinite(back[i]);
    let first = 0, last = BINS - 1;
    while (first < last && !found(first)) first++;
    while (last > first && !found(last)) last--;
    for (let i = first + 1; i < last; i++) if (!found(i)) { front[i] = front[i - 1]; back[i] = back[i - 1]; }
    const edge = (profile, x) => {
      const at = THREE.MathUtils.clamp((x - box.min.x) / binWidth - .5, first, last);
      const lower = Math.min(Math.floor(at), last - 1);
      return THREE.MathUtils.lerp(profile[lower], profile[lower + 1], at - lower);
    };
    const x0 = box.min.x + (first + .5) * binWidth, x1 = box.min.x + (last + .5) * binWidth;
    const cx = (x0 + x1) / 2, reach = (x1 - x0) / 2;

    /* Each column runs front to back: a slope, the hip face (a thin flat along the centre fold, widening
       into a triangle at each end), then the other slope. Rows bunch up at the creases. */
    const COLS = 80, SLOPE = [0, .1, .22, .36, .5, .64, .78, .9, .97, 1], FACE = [-.5, 0, .5];
    const ROWS = SLOPE.length * 2 + FACE.length + 2;
    const positions = [], colours = [], indices = [];
    for (let column = -1; column <= COLS + 1; column++) {
      const u = THREE.MathUtils.clamp(-1 + 2 * column / COLS, -1, 1);
      const overhang = column < 0 ? -MARGIN : column > COLS ? MARGIN : 0;
      const x = cx + u * reach;
      const f = edge(front, x), b = edge(back, x), middle = (f + b) / 2, half = Math.max((f - b) / 2, 1e-5);
      const along = Math.min(1, (1 - Math.abs(u)) / HIP);
      const crease = THREE.MathUtils.clamp(Math.max(1 - along, SOFT / half), 0, 1);
      const rows = [-2, ...SLOPE.map(t => -1 + t * (1 - crease)), ...FACE.map(s => s * crease), ...SLOPE.map(t => 1 - t * (1 - crease)).reverse(), 2];
      for (const v of rows) {
        const tucked = Math.abs(v) > 1 || overhang !== 0;
        const z = Math.abs(v) > 1 ? middle + Math.sign(v) * (half + MARGIN) : middle + v * half;
        const rise = tucked ? 0 : RISE * Math.max(0, Math.min(1 - Math.max(Math.abs(v), crease), along));
        positions.push(x + overhang, floorY + (tucked ? TUCK : rise), z);
        // Film shadows itself along a fold, and less of the floor's light reaches the top of the recess.
        const fromCrease = Math.abs(Math.abs(v) - crease) * half;
        const shade = tucked ? 1 : 1 - .3 * Math.exp(-((fromCrease / (SOFT * 2)) ** 2)) - .14 * rise / RISE;
        colours.push(shade, shade, shade);
      }
    }
    for (let column = 0; column < COLS + 2; column++) for (let row = 0; row < ROWS - 1; row++) {
      const a = column * ROWS + row, b = a + ROWS;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({ color: currentColour, roughness: .42, envMapIntensity: .5, vertexColors: true, side: THREE.DoubleSide });
    material.name = 'Base';
    bodyMaterials.push(material);
    return new THREE.Mesh(geometry, material);
  }

  /* Levels the bottom: in the file the bottom edge curls up toward the corners, and a filled pouch stands on a
     flat rim. The seal sits a hair proud of the film so the two never share a plane. Returns the rim's height. */
  function straightenBottom(parts) {
    body.updateWorldMatrix(true, true);
    const bounds = new THREE.Box3().setFromObject(body);
    const height = bounds.max.y - bounds.min.y;
    const straightY = bounds.min.y + height * .055;
    const flatTop = bounds.min.y + height * .085;
    const blendTop = bounds.min.y + height * .16;
    const worldPoint = new THREE.Vector3();

    parts.forEach(part => {
      const position = part.geometry.getAttribute('position');
      if (!position) return;
      part.updateWorldMatrix(true, false);
      const inverseWorld = part.matrixWorld.clone().invert();
      const level = /heat seal/i.test(part.material.name || '') ? straightY - height * .0012 : straightY;
      for (let index = 0; index < position.count; index++) {
        worldPoint.fromBufferAttribute(position, index).applyMatrix4(part.matrixWorld);
        if (worldPoint.y >= blendTop) continue;
        if (worldPoint.y <= flatTop) {
          worldPoint.y = level;
        } else {
          const progress = THREE.MathUtils.clamp((worldPoint.y - flatTop) / (blendTop - flatTop), 0, 1);
          const eased = progress * progress * (3 - 2 * progress);
          worldPoint.y = THREE.MathUtils.lerp(level, worldPoint.y, eased);
        }
        worldPoint.applyMatrix4(inverseWorld);
        position.setXYZ(index, worldPoint.x, worldPoint.y, worldPoint.z);
      }
      position.needsUpdate = true;
      part.geometry.deleteAttribute('normal');
      part.geometry.computeVertexNormals();
      part.geometry.computeBoundingBox();
      part.geometry.computeBoundingSphere();
    });
    body.updateWorldMatrix(true, true);
    return straightY;
  }

  function setupHeroMotion() {
    let visible = false;
    let pointerActive = false;
    let targetYaw = 0;
    let targetPitch = 0;
    let currentYaw = 0;
    let currentPitch = 0;
    let frame = 0;
    let idleStarted = performance.now();

    const observer = new IntersectionObserver(entries => {
      visible = entries[0]?.isIntersecting ?? false;
      if (visible) start();
      else stop();
    }, { threshold: .05 });
    observer.observe(mount);

    function start() {
      if (frame || reduceMotion.matches || document.hidden) return;
      frame = requestAnimationFrame(animate);
    }

    function stop() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    }

    function animate(time) {
      frame = 0;
      if (!visible || reduceMotion.matches || document.hidden) return;

      // The idle motion starts at the resting pose, then travels only four degrees.
      const idle = pointerActive ? 0 : Math.sin((time - idleStarted) * .00038) * 4;
      currentYaw += (targetYaw - currentYaw) * .065;
      currentPitch += (targetPitch - currentPitch) * .065;
      angle = baseAngle + idle + currentYaw;
      tilt = baseTilt + currentPitch;
      requestDraw();
      frame = requestAnimationFrame(animate);
    }

    mount.addEventListener('pointerenter', event => {
      if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
      pointerActive = true;
      start();
    });

    mount.addEventListener('pointermove', event => {
      if (!pointerActive || reduceMotion.matches) return;
      const rect = mount.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - .5;
      const y = (event.clientY - rect.top) / rect.height - .5;
      targetYaw = x * 12;
      targetPitch = -y * 5;
    });

    mount.addEventListener('pointerleave', () => {
      pointerActive = false;
      targetYaw = 0;
      targetPitch = 0;
      // Restart the sine wave at zero so the model first eases to its original pose.
      idleStarted = performance.now();
    });

    document.addEventListener('visibilitychange', () => document.hidden ? stop() : start());
    reduceMotion.addEventListener('change', event => {
      if (event.matches) {
        stop();
        pointerActive = false;
        targetYaw = targetPitch = currentYaw = currentPitch = 0;
        angle = baseAngle;
        tilt = baseTilt;
        requestDraw();
      } else {
        idleStarted = performance.now();
        start();
      }
    });
  }
}
