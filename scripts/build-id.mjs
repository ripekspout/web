/* Builds id/index.html, the Indonesian page, from index.html and the translations in scripts/i18n/id.mjs.
   Run it after every change to index.html: node scripts/build-id.mjs
   It stops without writing if a translation no longer matches index.html, and lists any English it finds left over. */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pairs from './i18n/id.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
let page = source;
const stale = [];

// Longest first, so a short phrase is never swapped inside a longer passage that has its own translation.
for (const [en, id] of [...pairs].sort((a, b) => b[0].length - a[0].length)) {
  if (!page.includes(en)) { stale.push(en); continue; }
  page = page.split(en).join(id);
}

// The page sits one folder down, so the files it uses are one level up.
for (const [from, to] of [
  ['src="assets/', 'src="../assets/'],
  ['href="assets/', 'href="../assets/'],
  ['href="css/', 'href="../css/'],
  ['src="js/', 'src="../js/'],
  ['"./js/vendor/', '"../js/vendor/']
]) {
  if (!page.includes(from)) stale.push(`(path) ${from}`);
  page = page.split(from).join(to);
}

if (stale.length) {
  console.error('Not found in index.html, so id/index.html was not written. Update scripts/i18n/id.mjs:');
  stale.forEach(text => console.error('  - ' + text.slice(0, 110)));
  process.exit(1);
}

// What a reader sees or hears: text between tags, plus the attributes that are read out or shown.
function readable(html) {
  const body = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
  return new Set([
    ...body.split(/<[^>]+>/),
    ...[...body.matchAll(/\s(?:alt|placeholder|aria-label|title)="([^"]*)"/g)].map(match => match[1]),
    ...[...html.matchAll(/<meta (?:name|property)="(?:description|og:title|og:description|og:image:alt)" content="([^"]*)"/g)].map(match => match[1])
  ].map(text => text.trim()).filter(Boolean));
}
// Text that is the same in both languages: names, numbers, addresses and contact details.
const SAME_IN_BOTH = [
  /^[^a-zA-Z]*$/,
  /^[\d\s.,×]+(mm|mic)$/,
  /^(REPACK Packaging|REPACK|Repack|Menu|EN|ID|WhatsApp|Email|Film|Kraft|Nozzle|mic|Sales)$/,
  /^EN, English$|^ID, Bahasa Indonesia$/,
  /^(: )?Spout (Side|Center) Bag (Small|Medium)( with Handle)?$/,
  /@|^\+62|^Komplek |^Jl\. |^Sales · |^© |^Tangerang, Banten, Indonesia$/
];
const before = readable(source);
const leftover = [...readable(page)].filter(text => before.has(text) && !SAME_IN_BOTH.some(rule => rule.test(text)));

page = page.replace('<!doctype html>', '<!doctype html>\n<!-- Built from index.html by scripts/build-id.mjs. Edit those, not this file. -->');
fs.mkdirSync(path.join(root, 'id'), { recursive: true });
fs.writeFileSync(path.join(root, 'id', 'index.html'), page);
console.log(`wrote id/index.html (${pairs.length} translations)`);
if (leftover.length) {
  console.warn('English still on the Indonesian page. Add these to scripts/i18n/id.mjs:');
  leftover.forEach(text => console.warn('  - ' + text.slice(0, 110)));
  process.exit(1);
}
