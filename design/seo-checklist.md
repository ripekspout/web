# SEO checklist: repackpouch.com

On-page work (canonical, Open Graph, JSON-LD, robots, sitemap, title and copy) is
already in `index.html`. What follows is the off-site work, which is where the
actual enquiries come from for a B2B manufacturer, plus the items still blocked
on a decision.

`design/` is excluded from deployment by `.vercelignore`, so this file never ships.

---

## 0. Blocked on a decision: do this first

The site still carries `<meta name="robots" content="noindex, nofollow">`.

Nothing below has any effect until that comes off, and it should only come off
once this site lives at `https://repackpouch.com/`, not on a subdomain beside
the existing WordPress site. Two sites with the same company, products and
address compete with each other and split the signals.

When you do go live at the apex:

- [ ] Remove the `robots` meta line from `index.html`
- [ ] 301-redirect the old WordPress URLs to the matching sections of the new page
- [ ] Verify the property in Google Search Console
- [ ] Submit `https://repackpouch.com/sitemap.xml` there
- [ ] Run the page through the Rich Results Test to confirm the JSON-LD parses
- [ ] Re-share the URL somewhere to force social scrapers to pick up the new OG image

---

## 1. Google Business Profile: the highest-value item

For "spout pouch Tangerang" and similar, the map pack outranks anything on the
page. You already have a Maps listing (the site links to it), so this is a claim,
not a create.

- [ ] Claim the existing listing at business.google.com and complete verification
- [ ] Primary category: **Packaging supply store** (alternatives: *Packaging company*,
      *Plastic bags supplier*). Pick the one that matches how buyers describe you
- [ ] Add secondary categories for the other terms you want to appear under
- [ ] Set hours to **Mon to Sat, 08:30 to 16:00** (must match the site)
- [ ] Add the website URL, phone, and WhatsApp
- [ ] Upload real photos: the factory, the machines, finished pouches, the team.
      Photo count and freshness measurably affect map-pack placement.
- [ ] Add the four bag styles under Products, with the same names the site uses
- [ ] Turn on messaging if someone will actually answer it
- [ ] Ask past customers for reviews. This is the single largest ranking factor
      in the map pack, and you currently have the least control over it

### The NAP block: copy exactly

Name, address and phone must match the site *character for character* across
every listing. Inconsistent NAP is the most common reason a local business fails
to rank. This is the same data as the JSON-LD in `index.html`:

```
REPACK Packaging
Komplek Pergudangan Surya Kadu Blok B.3
Jl. Telesonik No.10, Jatake, Curug
Tangerang Regency, Banten 15810
Indonesia

Phone:    +62 816-1152-204
WhatsApp: +62 816-1677-898
Email:    rkkadm@gmail.com
Hours:    Mon to Sat, 08:30 to 16:00
Coords:   -6.2033867, 106.5609562
```

---

## 2. Directories and citations

Each one is a consistent NAP citation plus a possible referral source. Use the
block above verbatim.

- [ ] Indotrading
- [ ] IndonesiaYP / Yellow Pages Indonesia
- [ ] Bizpedia / Indonetwork
- [ ] Apple Maps (Apple Business Connect)
- [ ] Bing Places
- [ ] Any Indonesian packaging or FMCG supplier association you belong to

---

## 3. Language

The live WordPress site runs Polylang, so it serves Bahasa Indonesia. This static
site is English-only, which gives up most local search volume: buyers in
Tangerang search *kemasan spout pouch*, *pouch kemasan cair*, *supplier standing
pouch*, not the English terms.

Options, cheapest first:

- [ ] Leave English-only and accept that you rank mainly for English B2B and
      export-oriented queries
- [ ] Add an Indonesian version at `/id/`, with `hreflang` pairs linking the two
      and `og:locale:alternate`. This is a real build, not a tag, so plan it as one.

---

## 4. Content depth

The page is ~960 words. That is thin for anything beyond brand queries. Terms
worth their own page, each of which is a real buyer question:

- [ ] Materials and food-grade certification
- [ ] Minimum order quantity and lead times
- [ ] Custom printing and artwork requirements
- [ ] Industries served (F&B, beauty, household, agri)
- [ ] Sizes and capacity chart

These also solve the structural problem: the four products currently share one
URL and cannot rank as four results. Real pages at `/products/<slug>/` would fix
that, and the JSON-LD already models them as distinct `Product` entities, so the
data is ready when the URLs exist.

---

## 5. Performance: remaining item

Already done: the webfont stylesheet no longer blocks first paint.

Not done, and the reason it was held back:

- [ ] Defer the three.js stack (~655 KB raw) behind a dynamic `import()`.
      `js/orbit.js` imports three, GLTFLoader, RoomEnvironment and MeshoptDecoder
      statically at module scope and starts fetching the 596 KB `.glb` immediately.
      The IntersectionObserver at `js/orbit.js:961` gates only the animation loop,
      not the download. Because the hero viewer is above the fold, deferring helps
      mobile bandwidth and CPU rather than desktop LCP. Worth doing, but it is a
      refactor of how `orbit.js` initialises, not a one-line change.

Note that Vercel gzips/brotlis text assets automatically, which takes three.js
from 655 KB to roughly 165 KB on the wire at no cost. Apache on Rumahweb needs
`mod_deflate` configured in `.htaccess` to do the same.
