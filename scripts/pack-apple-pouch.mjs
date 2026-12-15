/* Packs assets/apple_pouch_original.glb into assets/apple_pouch.glb, the "unique shape" example in the 3D view.

   The spout is dropped: it is the one js/spout.js builds for an 18 mm nozzle, so js/orbit.js builds it again in the
   page, with a cap that opens and a colour that can change. The rest is stored in smaller numbers
   (KHR_mesh_quantization, which GLTFLoader reads by itself): 2 MB becomes about 0.6 MB.

   Run: node scripts/pack-apple-pouch.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const assets = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets');
const file = fs.readFileSync(path.join(assets, 'apple_pouch_original.glb'));
const jsonLength = file.readUInt32LE(12);
const source = JSON.parse(file.subarray(20, 20 + jsonLength));
const bin = file.subarray(28 + jsonLength);
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3 };

function read(index) {
  const accessor = source.accessors[index], view = source.bufferViews[accessor.bufferView], size = SIZES[accessor.type];
  const bytes = { 5126: 4, 5125: 4, 5123: 2 }[accessor.componentType];
  const start = (view.byteOffset || 0) + (accessor.byteOffset || 0), stride = view.byteStride || bytes * size;
  const get = { 5126: 'readFloatLE', 5125: 'readUInt32LE', 5123: 'readUInt16LE' }[accessor.componentType];
  return Array.from({ length: accessor.count * size }, (_, i) => bin[get](start + Math.floor(i / size) * stride + (i % size) * bytes));
}

const chunks = [], bufferViews = [], accessors = [];
let length = 0;
function addView(data, extra = {}) {
  const buffer = Buffer.from(data.buffer, data.byteOffset, data.byteLength), padding = Buffer.alloc((4 - buffer.length % 4) % 4);
  bufferViews.push({ buffer: 0, byteOffset: length, byteLength: buffer.length, ...extra });
  chunks.push(buffer, padding);
  length += buffer.length + padding.length;
  return bufferViews.length - 1;
}
function add(accessor, data, extra) {
  accessors.push({ bufferView: addView(data, extra), ...accessor });
  return accessors.length - 1;
}
// Vertex data has to start on a multiple of 4 bytes, so each row of three gets a fourth, unused number.
function rows(values, size, Type, scale) {
  const width = size === 3 ? 4 : size, out = new Type(values.length / size * width);
  values.forEach((value, i) => { out[Math.floor(i / size) * width + i % size] = Math.round(value * scale); });
  return out;
}

const body = source.nodes.find(node => node.name === 'AppleBody');
const parts = body.children.map(index => source.nodes[index]);
const positions = parts.map(part => read(source.meshes[part.mesh].primitives[0].attributes.POSITION));
const reach = positions.flat().reduce((most, value) => Math.max(most, Math.abs(value)), 0); // the model's size, put back by each part's scale

const meshes = parts.map((part, n) => {
  const { attributes, indices, material } = source.meshes[part.mesh].primitives[0];
  const position = rows(positions[n], 3, Int16Array, 32767 / reach), count = positions[n].length / 3;
  const min = [Infinity, Infinity, Infinity], max = min.map(value => -value);
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) {
    min[k] = Math.min(min[k], position[i * 4 + k]); max[k] = Math.max(max[k], position[i * 4 + k]);
  }
  const packed = {
    POSITION: add({ componentType: 5122, normalized: true, type: 'VEC3', count, min, max }, position, { byteStride: 8, target: 34962 }),
    NORMAL: add({ componentType: 5120, normalized: true, type: 'VEC3', count }, rows(read(attributes.NORMAL), 3, Int8Array, 127), { byteStride: 4, target: 34962 })
  };
  if (attributes.TEXCOORD_0 != null) {
    const uv = read(attributes.TEXCOORD_0);
    if (uv.some(value => value < 0 || value > 1)) throw new Error(`${part.name}: texture positions outside 0 to 1`);
    packed.TEXCOORD_0 = add({ componentType: 5123, normalized: true, type: 'VEC2', count }, rows(uv, 2, Uint16Array, 65535), { byteStride: 4, target: 34962 });
  }
  const order = read(indices);
  return { name: part.name, primitives: [{ attributes: packed, material, indices: add({ componentType: 5123, type: 'SCALAR', count: order.length }, Uint16Array.from(order), { target: 34963 }) }] };
});

const used = Math.max(...meshes.map(mesh => mesh.primitives[0].material)) + 1; // the film's materials come first in the file
const json = {
  asset: { version: '2.0', generator: 'scripts/pack-apple-pouch.mjs' },
  extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'],
  scene: 0, scenes: [{ nodes: [parts.length] }],
  nodes: [...parts.map((part, mesh) => ({ name: part.name, mesh, scale: [reach, reach, reach] })),
    { name: 'AppleBody', children: parts.map((_, i) => i), extras: body.extras }], // extras: where the spout sits
  meshes, accessors, materials: source.materials.slice(0, used), textures: source.textures, samplers: source.samplers,
  images: source.images.map(({ bufferView, mimeType, name }) => {
    const { byteOffset = 0, byteLength } = source.bufferViews[bufferView];
    return { name, mimeType, bufferView: addView(bin.subarray(byteOffset, byteOffset + byteLength)) };
  }),
  bufferViews, buffers: [{ byteLength: length }]
};
let text = Buffer.from(JSON.stringify(json));
text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, ' ')]);
const head = Buffer.alloc(20), binHead = Buffer.alloc(8);
[0x46546c67, 2, 28 + text.length + length, text.length, 0x4e4f534a].forEach((value, i) => head.writeUInt32LE(value, i * 4));
binHead.writeUInt32LE(length, 0); binHead.writeUInt32LE(0x004e4942, 4);
const packed = Buffer.concat([head, text, binHead, ...chunks]);
fs.writeFileSync(path.join(assets, 'apple_pouch.glb'), packed);
console.log(`apple_pouch.glb: ${(file.length / 1e6).toFixed(2)} MB -> ${(packed.length / 1e6).toFixed(2)} MB`);
