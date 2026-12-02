## Languages

The site is published in English (`index.html`, at `/`) and Indonesian (`id/index.html`, at `/id/`).

- Never edit `id/index.html` by hand. It is built from `index.html` by `node scripts/build-id.mjs`.
- After any change to visible text in `index.html`, add or update its Indonesian in `scripts/i18n/id.mjs`, then run the build. It refuses to write if a translation no longer matches, and lists English left on the Indonesian page.
- Text that scripts put on the page lives in `js/strings.js`, one set per language. Add new script text there, in both languages.
- Keep `data-*` values in English (for example `data-position="Side"`): scripts read them. Translate only what people see.

<!-- antislop:start -->
## antislop
For UI, copy, people, mobile layout, or code comments work, load the antislop skill for the task:
- Core filter, always on: `antislop`
- UI / visual: `antislop-ui`
- Copy & text: `antislop-copywriting`
- People: `antislop-human`
- Mobile / responsive: `antislop-layoutmobile`
- Code comments: `antislop-code`
Before starting, ask the user when antislop applies: during the work, or after it is done.
To update antislop later: `npx antislop-ai --update`, or run `npx antislop-ai` and pick Overwrite them.
<!-- antislop:end -->
