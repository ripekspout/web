# Spout site redesign: Pixy "Stylish" template → spout.repackpouch.com

Goal: rebuild the one-page REPACK spout-bag site (EN `/` + ID `/id/`) on the layout and motion style of
Pixy home-4 ("Stylish / Corporate"), designing it in Figma first, then building the real site.

---

## Decisions (2026-12-07)

- **Colours: "Deep Forest & Lime"**: Base `#F3F4EE`, Sage `#DDE5DA`, Ink `#0F1F18`, Forest `#0E3B2E`,
  Lime `#D4F56A`. Dark sections in Forest/Ink with Lime accent; light sections in Base/Sage.
  Contrast: ink on base 15.4, base on forest 11.3, lime on forest 10.1.
- **Fonts:** Anton (display, from Pixy) + Outfit (body) + Instrument Serif italic for taglines.
- **Pixy licence:** confirmed.
- **No Figma:** design is done as a coded HTML wireframe instead → `wireframe/index.html`
  (run with the `wireframe` launch config: `npx serve wireframe -l 4173`). Placeholder text first,
  real content second.
- **Hosting:** Vercel.

## Status (2026-12-07): real site built

- `index.html` (EN) and `id/index.html` (ID), styles in `css/site.css`, run with the `site` launch
  config (`npx serve . -l 4174`).
- The live site's scripts are reused unchanged (`strings.js`, `orbit.js`, `spout.js`, `configurator.js`,
  `motion.js`, three.js in `js/vendor/`). `site.js` only has a new menu, scroll header and counters.
- Photos in `assets/photos/` (WebP). A light logo `assets/repack-logo-light.png` was made for dark backgrounds.
- Sections: hero (range photo) → why → products + 3D configurator → counters → films → applications →
  FAQ → contact/enquiry → footer. The old one-page About section is left out until there is copy.
- No photo placeholders left: the four film photos and the powders photo are in (2026-12-08). See `PHOTO-SHOTLIST.md`.
- `vercel.json` + `.vercelignore` ready. Not deployed yet.

---

## 0. What we are working with

| | Current Spout site | Pixy home-4 template |
|---|---|---|
| Stack | Static HTML/CSS/JS. `strings.js` (EN/ID text), `orbit.js` (3D pouch), `configurator.js` (design upload), `motion.js`, `site.js` | Static HTML. Bootstrap grid, Swiper, GSAP + ScrollSmoother/ScrollTrigger, Swup page transitions, parallax.js |
| Theme | Light: bg `#f8f6f1`, ink `#24271f`, muted `#636459`, surface `#eeece4`, border `#deddd3`, accent `#c13710` | Dark: bg `#181817`, text `#d2d2d0`, black `#000`, accent `#cd512f` |
| Fonts | Manrope (body), Georgia (accents) | Anton (display), Outfit 100–900 (body) |
| Shapes | — | Pill buttons (radius 40–90px), circular icon buttons, circle "scroll down" text |
| Motion | Light | Preloader, custom cursor follower, reveal-on-scroll, smooth scroll, counters, sliders |

The accent colours are already almost identical (`#c13710` vs `#cd512f`), so the brand carries over well.

**Licence:** Pixy is a paid ThemeForest template (bslthemes / Nazar Miller). A regular licence must be bought
before its CSS/JS ship on the live site. Demo photos, team photos and logos are not for reuse and get replaced.

---

## 1. Section mapping (template → Spout content)

| # | Pixy section | Spout section | Notes |
|---|---|---|---|
| 1 | Preloader + off-canvas menu | Preloader (REPACK logo) + menu | Menu holds anchors, EN/ID toggle, WhatsApp, address. Drop the demo switcher and blog widget |
| 2 | Header (logo, anchors, contact icon) | Logo · Products · Why spout bags · FAQ · Contact · EN/ID · "Contact us" | |
| 3 | Hero: 3-line Anton headline + circle "scroll down" | "Spout bags for / liquids, powders / and gels." + tagline "Made for what's inside." + pouch SVG + CTAs (See the four bags / WhatsApp sales) | MOQ 10,000 pcs line under CTAs |
| 4 | "Most titled team" band + 3 icon boxes | "Why use spout bags": 4 icon boxes (Premium quality, Multiple uses, Long lasting, Eco friendly) | 4-col desktop, 2×2 tablet |
| 5 | Services: 3 cards + "Read more" | "Our spout bags": 4 product cards (photo, size, nozzle, handle, 155 mic, Ask about this bag, Download specs) | Core section |
| 6 | Counter band (14+ / 45+ / 57+) | Real facts only: 10,000 MOQ · 155 mic film · 4 film finishes · 4 bag sizes | No invented "years / customers" numbers |
| 7 | Contact CTA (image + text + button) | "Try your design on this bag": 3D viewer + upload controls + film options | Keep existing `orbit.js` / `configurator.js` logic, restyle only |
| 8 | About ("Discover our agency") | About REPACK (short, Tangerang, what we make) | Needs 2–3 short paragraphs from you |
| 9 | Team | Drop, **or** film finishes showcase (White / Clear / Kraft / Matte foil) | |
| 10 | Reviews slider | Drop unless you have real customer quotes | Never fake reviews |
| 11 | Partner logos | Drop unless you have permission to show client brands | |
| 12 | Portfolio CTA | Optional "What goes inside" (example uses) | Needs your list of applications |
| 13 | Blog | Drop | |
| 14 | Newsletter "Let's talk" | FAQ accordion (6 Q&As) | Pixy has no accordion, design one in its style |
| 15 | — | Contact: address + map link, email, phone, WA Sales/Support, hours + enquiry form (WhatsApp / email / download) | Form stays client-side as today |
| 16 | Footer | Footer: logo, tagline, nav, address, hours, © 2026 REPACK Packaging | |

---

## 2. Phase 1: Design (now an HTML wireframe, not Figma — see Decisions)

Status: step 1 done. `wireframe/index.html` has every section from the mapping, with placeholder text,
the final colours, pink section notes (toggle bottom-left), a working mobile menu and scroll reveals.
Next: 2) fill in real EN content, 3) Indonesian check, 4) sign-off → build. The Figma notes below are
kept for reference only.

**Setup:** connect the Figma connector (mcp.figma.com) to Claude so I can read frames, variables and
screenshots from the file. If the connector exposes write tools in your plan, I build the frames directly;
otherwise I build a coded HTML mockup, capture it into Figma (Figma's capture / html.to.design import), and
you refine it there. Either way, I read the final Figma file back before writing production code.

**File structure**

1. **Cover**: project name, status, version.
2. **Foundations**: colour variables (dark + light modes), type styles (Anton display H1–H3, Outfit
   body/labels), spacing scale, radii, grid (1440 / 12 col, 768, 390), shadows, icon set.
3. **Components** (with variants): nav bar, mobile menu, buttons (primary pill, ghost, icon-circle,
   WhatsApp), language toggle, product card, spec list, icon box, counter, FAQ item (open/closed),
   form inputs/select (default/focus/error), 3D viewer frame + controls, footer.
4. **Desktop home 1440**: full page, EN.
5. **Mobile home 390**: full page, EN, plus open menu state.
6. **Indonesian check**: the sections with the longest ID strings (hero, products, FAQ, form) to catch
   overflow from Anton's narrow-but-tall headlines.
7. **Prototype**: menu open/close, FAQ toggle, scroll-to anchors, preloader timing note, motion notes
   (reveal, counters, cursor) as annotations.

**Review gates:** (a) foundations + hero style tile → approve look; (b) full desktop page → approve
layout/content; (c) mobile + ID → sign off. No code until gate (c).

---

## 3. Phase 2: build the real site

1. Scaffold this folder: `index.html`, `id/index.html`, `css/`, `js/`, `assets/`. Copy current assets
   (logo, product JPGs, pouch SVG, spec PDFs, artwork guide) from the live site.
2. Port design tokens from Figma into CSS variables; bring in Anton + Outfit (self-host or Google Fonts).
3. Bring in only the Pixy pieces used: Bootstrap grid, GSAP + ScrollTrigger (+ ScrollSmoother only if it
   doesn't fight the 3D drag/pinch), Swiper only if a slider survives. Drop Swup (one-page site).
4. Build sections in mapping order, reusing the current `strings.js` so EN/ID stays one source of text.
5. Move `orbit.js` / `configurator.js` into the new "Try your design" section; restyle controls only.
6. Enquiry form: keep WhatsApp / mailto / download behaviour and validation.
7. Motion: preloader, reveal-on-scroll, counters, cursor follower (desktop only), all off under
   `prefers-reduced-motion`.
8. SEO: keep both page titles, add meta descriptions, OG image, `hreflang` EN/ID, LocalBusiness schema
   (address, phone, hours).

## 4. Phase 3: QA and launch

- Compare each section with Figma at 1440 / 768 / 390.
- Test EN and ID, all WhatsApp / tel / mailto / maps links, spec downloads, 3D viewer on iOS Safari +
  Android Chrome, design upload → WhatsApp flow, form validation.
- Lighthouse ≥ 90 performance / accessibility; keyboard nav, focus states, contrast on dark theme.
- Deploy to a staging URL first, then swap spout.repackpouch.com. URLs stay `/` and `/id/`, so no redirects.

---

## 5. Open questions

1. **Theme:** go dark like Pixy, or keep the current light cream palette with Pixy's layout and motion?
2. **Licence:** has the Pixy licence been bought?
3. **Figma:** OK to connect the Figma connector? New file, or an existing file / team to put it in?
4. **Content:** real testimonials, client logos, application list, about-us copy? (Each unlocks a section.)
5. **Hosting:** where is spout.repackpouch.com hosted today, and is there a staging location?
