# Slides Helper · 簡報小幫手

Create, edit, rehearse, and present one shared deck. No GPU or API key is required for the core workflow.

[Try the demo](https://teddashh.github.io/slides-helper/) · [繁體中文](README.md) · [Upstream review](UPSTREAMS.md)

![Template gallery](docs/gallery.png)

## Run locally

Install Node.js 24 or later:

```sh
git clone https://github.com/teddashh/slides-helper.git
cd slides-helper
npm ci
npm start
```

Open <http://127.0.0.1:4173>. The server binds to loopback and saves decks in `data/slides.sqlite`.

To preserve images, charts, and the original layout when importing PowerPoint, install free CPU tools. On Ubuntu / Debian:

```sh
sudo apt-get install libreoffice-impress poppler-utils fonts-noto-cjk
```

Visual import keeps a slide image and editable speaker notes. Convert a slide to editable layout to work with its extracted text. Without LibreOffice and Poppler, the interface offers text import with an explicit explanation. Text import preserves titles, body text, and notes while reflowing the layout. Animations and embedded audio/video are not imported.

## One presentation workflow

- Start with 12 classic themes and 12 original examples containing 72 slides. Six original ImageGen backgrounds keep slide text editable. [Artwork prompts](templates/PROMPTS.md).
- Edit and reorder slides, notes, layouts, and timing. Duplicate, undo, redo, snapshot, and restore versions.
- Import Markdown, JSON, or PPTX. Export editable PPTX, download JSON backups, or print to PDF.
- Present with notes, a timer, local system speech, recorded drawing replay, keyboard navigation, and a synchronized audience window. Both windows must use the same browser profile and origin. Speaker notes stay out of the audience view.
- Keep browser drafts in IndexedDB. Separate deck records and transactional revision checks preserve conflicting edits from multiple tabs. SQLite adds durable server storage and the latest 50 revisions.

## Optional free AI drafting

The local app can create a draft or revise the current deck through OpenRouter. Enter your own key in the dialog; the key stays in page memory and is never saved in a deck, database, or browser backup. Sending is explicit and discloses the text that will leave the device.

The server fixes the model to `openrouter/free`, with zero price caps and no paid fallback. It supports streamed progress, cancellation, errors, and a durable limit of 20 attempts per rolling 24 hours. Provider availability and free quotas vary. Failures preserve the previous deck. Tests use a real local HTTP mock provider and never spend API credits. [Official free router](https://openrouter.ai/openrouter/free).

## Browser demo and local server

The GitHub Pages demo supports templates, editing, Markdown/JSON, browser drafts and history, local speech, drawing replay, presentation, and printing. SQLite, PowerPoint conversion, and optional AI require the local Node.js server. These controls explain the requirement in the demo.

Clearing browser site data deletes browser drafts. Download JSON backups. Speech depends on installed local voices; remote voices are not selected automatically. This app does not provide remote audience transport or simultaneous collaborative editing.

## Configuration

| Variable | Default / purpose |
| --- | --- |
| `PORT` | `4173` |
| `SLIDES_DATABASE` | `data/slides.sqlite` |
| `SLIDES_LIBREOFFICE` | `libreoffice` executable |
| `SLIDES_PDFTOPPM` | `pdftoppm` executable |

A deck can contain up to 200 slides. JSON and PPTX requests are limited to 20 MiB. Visual rendering has additional image, memory, concurrency, and timeout limits; split large decks. AI supports up to 20 slides and 64 KB of draft/instruction text. See [API reference](docs/API.md).

## Verify and publish

```sh
npm ci
npx playwright install chromium
npm run verify
npm audit
node scripts/benchmark.mjs
```

Verification runs ESLint, TypeScript checkJS across runtime JavaScript, unit and real HTTP/SQLite tests, static build/link checks, and Chromium browser tests. Install LibreOffice and Poppler for the CPU visual conversion tests. [Measured results](docs/VERIFICATION.md).

The app uses native HTML, CSS, and JavaScript. `npm run build` produces `dist/` with a 20 MiB limit. The **Publish demo** GitHub Actions workflow deploys Pages when manually triggered:

```sh
gh workflow run pages.yml --ref main
```

MIT license. Runtime dependencies retain their licenses; upstream reference applications are not vendored. See [UPSTREAMS.md](UPSTREAMS.md).
