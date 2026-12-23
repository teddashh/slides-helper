# Slides Helper · 簡報小幫手

Outline, design and preview a deck before finalizing it. Present the finished deck directly or open a private rehearsal first. No GPU or API key is required for the core workflow.

[Try the demo](https://teddashh.github.io/slides-helper/) · [繁體中文](README.md) · [Guide](https://teddashh.github.io/slides-helper/guide.html) · [Upstream review](UPSTREAMS.md)

![Editable content slides in twelve styles](public/design-gallery.png)

## Run locally

Install Node.js 24 or later:

```sh
git clone https://github.com/teddashh/slides-helper.git
cd slides-helper
npm ci
npm start
```

Open <http://127.0.0.1:4173>. The server accepts loopback connections and stores SQLite data in `data/slides.sqlite`.

Optional CPU tools preserve imported PowerPoint visuals, extract PDF text, and produce WAV narration. On Ubuntu / Debian:

```sh
sudo apt-get install libreoffice-impress poppler-utils fonts-noto-cjk espeak-ng
```

## The design workflow

1. **Material and brief:** set audience, purpose, language, page count, and cover details. Add text, PDF, PPTX, PNG/JPEG; distinguish required sources from references. Choose automatic page count, one-page infographic, or two-page proposal.
2. **Outline and proposals:** compare narratives, edit page content and separate image/diagram plans, inspect ranked layout candidates, and select automatic or pinned compositions before approval.
3. **Slide design:** edit text, labels, tables, and explicitly supplied values. Replace an icon, image, or diagram component, or redesign the whole slide. Reference choices specify what content, layout, imagery, concept, and style to take or preserve.
4. **Preview and revise.** Select **Preview**, use the arrow keys to move through the draft and choose **Edit slide** to return to that page. Preview has no timer or audience connection. The studio supports per-slide versions and optional free-model screenshot reviews.
5. **Review & finalize.** Check the order and content in the thumbnail grid. Select a thumbnail to enlarge it. Fix missing titles, missing required material and text overflow before selecting **Finalize deck**. Blank decks, templates and imports can use the same review directly from the canvas.
6. **Choose how to present.** Select **Present** to go live. For a private run, select **Prepare rehearsal** to edit scripts, timings, demo sections and CPU narration. **Start practice** keeps the session on the speaker’s screen. Press Esc to return to rehearsal, then **Back to final deck**.

**Revisions.** Script and timing changes preserve approval. Select **Return to editing** to change the slides, then finalize them again. English and Traditional Chinese editions share designs and images. Export a deck or a single slide to PPTX, save JSON or print to PDF.

![Design, review, final deck and optional rehearsal screens](docs/workflow.png)

Existing rich templates retain their design, icons, and slide IDs when entering the workflow. Insertions, removals, reordering, and edits reconcile outlines and review state and invalidate stale translations.

## Templates and icons

- **12 classic themes, 72 editable examples:** editorial, Swiss grid, ink, Bauhaus, Art Deco, botanical, architecture, ocean, terracotta, forest, monochrome, and academic. Six ImageGen backgrounds keep text separate. [Artwork prompts](templates/PROMPTS.md).
- **14 compositions:** cover, editorial, comparison, process, timeline, metrics, bar chart, table, image, quote, section, icon grid, cycle, and hub.
- **6,870 MIT-licensed generic icons:** Chinese/English search, categories, insertion, copy/paste, position, size, color, and rotation. Vector data loads on first use without a CDN. [Provenance and notices](core/assets/README.md).

Browser previews and PPTX share layout geometry. Text, diagrams, and icons export as editable objects. Visual PPTX import keeps slide images and notes; text import reflows extracted content. JSON retains workflow artifacts, sources, and versions. PowerPoint animations and embedded media are not imported.

## Managed deployments

Hosts can set `createApp({ embedded: true, externalServices: false })` to disable cloud AI and NotebookLM before reading credentials or sending material. The interface keeps local planning, manual imports, editing, review, export and rehearsal available. The host must authenticate requests and isolate each account. See the [API reference](docs/API.md).

## Optional free AI

Each stage sends explicitly through your OpenRouter key. The model is fixed to `openrouter/free`, with zero price caps and no paid fallback. The key stays in page memory.

Outline generation runs two independent proposals, two cross-critiques, and one synthesis. Later stages revise outlines, design slides, redesign selected pages, translate, and review screenshots. SSE progress, cancellation, retries, saved progress, and a durable limit of 20 attempts per rolling 24 hours are included. Depending on the stage, source text, design text, selected references, and review screenshots are sent; NotebookLM login files are never sent to the model.

Provider capacity varies. Failures preserve the draft. Without a key, rule-based outlines, manual design, and local review remain available. Verification uses local mock providers without spending API credits. [Official free router](https://openrouter.ai/openrouter/free).

## NotebookLM

Paste exported notes/source text or upload downloaded documents. The optional local connector also supports account connections, notebook browsing, selecting sources/reports/notes/infographics, and generating, polling, and resuming reports or study guides.

[Install and sign in](docs/API.md#notebooklm-setup). Login files stay in the local account directory with POSIX directory/file permissions `0700`/`0600`; they never enter decks, browser storage, or backups. Removing a connection deletes its login file. Cancelling local polling cannot recall a job Google already accepted. The Python interface and offline simulations are verified; actual Google sign-in requires your account and was not exercised for this release.

## Browser demo and local server

| Feature | GitHub Pages | Local Node.js |
| --- | --- | --- |
| Source text, rule-based outlines, design/review, icons, manual language editions | Yes | Yes |
| Markdown/JSON, browser versions, rehearsal, drawings, audience window, print PDF | Yes | Yes |
| SQLite, PPTX import/export, PDF text extraction, optional free AI | Requires local server | Yes |
| Visual PPTX import, WAV narration, NotebookLM connector | Requires local server | With the corresponding CPU tools |

Browser drafts use IndexedDB. On reload, the tab stages pending edits for recovery and checks their revisions on startup. Image-heavy decks may exceed session storage. Wait for **Saved in browser** before leaving. Clearing site data deletes local drafts. Download JSON backups. SQLite keeps the latest 50 revisions and rejects stale writes. Presenter and audience windows use the same browser and origin. Device narration selects local voices only.

## Configuration and verification

| Variable | Purpose |
| --- | --- |
| `PORT` | Defaults to `4173` |
| `SLIDES_DATABASE` | SQLite path |
| `SLIDES_LIBREOFFICE`, `SLIDES_PDFTOPPM`, `SLIDES_PDFTOTEXT`, `SLIDES_ESPEAK` | CPU tool executable paths |
| `SLIDES_NOTEBOOKLM_PYTHON` | Python interpreter containing the optional connector |

Design workflows support 30 slides; legacy decks support 200. Material is bounded to 24 sources / 120,000 characters. Document requests are limited to 20 MiB; images have additional budgets.

```sh
npm ci
npx playwright install chromium
npm run verify
npm audit
node scripts/benchmark.mjs
node scripts/benchmark-icons.mjs
node --expose-gc scripts/benchmark-history.mjs
```

Verification runs ESLint, TypeScript checkJS, unit/HTTP/SQLite/Python-interface tests, static build/link checks, and Chromium end-to-end tests. Install the CPU tools above for conversion and narration tests.

All 97 unit/API tests and 42 browser tests passed. Alternating microbenchmarks with identical outputs reduced median icon-search workload time from 1,593.25 to 292.66 ms and deck-list query time from 32.56 to 10.02 ms. These are specified workloads on a shared host, not whole-interface speed claims. An indexed history summary also removes bulk snapshot loading: listing twelve approximately 4 MiB revisions dropped from a median 638.69 to 0.14 ms. [Evidence and methods](docs/VERIFICATION.md).

## Demo and license

The app retains native HTML/CSS/JavaScript. `npm run build` produces the interactive browser demo in `dist/`, limited to 20 MiB. Run **Verify** first, then **Publish demo** after it passes. Both support manual dispatch:

```sh
gh workflow run ci.yml --ref main
gh workflow run pages.yml --ref main
```

[API and data model](docs/API.md) · [Guide](https://teddashh.github.io/slides-helper/guide.html)

MIT license. Tabler and Phosphor icon notices are retained; dependencies and the optional connector retain their respective licenses. See [UPSTREAMS.md](UPSTREAMS.md).
