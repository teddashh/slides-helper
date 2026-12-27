# Slides Helper · 簡報小幫手

**[Play the 48-second brief](https://teddashh.github.io/slides-helper/guide.html#ai) · [Edit a copy](https://teddashh.github.io/slides-helper/#ai) · [繁體中文](README.md)**

## Should we expand AI customer support?

![AI support pilot cover with a computer wearing a headset](docs/ai-support.jpg)

Of 1,000 simulated cases, 600 closed automatically. Within seven days, 120 of those required human support. Slide 3 compares 60% and 48% in a native chart. Slides 4 and 6 model review time, labor costs and the break-even point. The last two slides propose a read-only rollout with explicit stop and expansion criteria.

[Narrated PPTX](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/AI-support.pptx) · [Editable charts and tables](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/AI-support-editable.pptx) · [MP4](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/AI-support.mp4) · [Project JSON](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/AI-support.json) · [Brand file](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/OrgSlave-brand.json) · [PowerPoint template](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/OrgSlave.potx)

The case uses the visual language of [OrgSlave](https://orgslave.com/). The narrator is Gemini, a locally fine-tuned BreezyVoice role from Web ComfyUI. The editable file retains the workbook. The narrated file uses editable shapes on marked charts and tables to keep the ink aligned.

## Two receipts, one call

![An office worker handles an urgent queue of tickets](docs/office-cinema.jpg)

[Watch the 13-second short](https://teddashh.github.io/slides-helper/guide.html#cinema) · [Edit a copy](https://teddashh.github.io/slides-helper/#cinema) · [Narrated PPTX](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Office-cinema.pptx) · [Editable PPTX](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Office-cinema-editable.pptx) · [Film template](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Office-cinema.potx) · [MP4](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Office-cinema.mp4)

Gemini wrote the three acts through the agy CLI. Grok, a second locally fine-tuned BreezyVoice role, performed them. Both role names identify local voices. Neither recording came from a cloud TTS API. The third sample uses free local [Kokoro narration](https://teddashh.github.io/slides-helper/guide.html#folio). All three play without keys.

Choose **Edit a copy** to keep the recordings and highlights on your device. Try changing just the caller’s line. Finalize the slides and record act two again. The other acts retain their takes.

## Start with a company template

Choose **Import company template** on the [home page](https://teddashh.github.io/slides-helper/). Load an unencrypted PPTX, POTX or THMX up to 20 MiB, or a Slides Helper brand JSON. The browser reads the first master locally. Review three colors, the font and sizes, the recognized PNG/JPEG logo and the 16:9 background. Confirm any missing values. Apply and lock to create a draft, or cancel without creating one.

The profile uses one font and three text sizes. Multiple masters, arbitrary layouts, effects and animations cannot all be reproduced. Use presentation import below to preserve existing slides. Check permissions before sharing brand files that contain company artwork.

## Try a nine-second library report

The figure changed from 25% to 28% half an hour before the meeting. Edit the number, keep the artwork and the approved typography, select three slides for the decision, then record the changed page again.

[Play the 9-second example](https://teddashh.github.io/slides-helper/guide.html#folio) · [Open the editor](https://teddashh.github.io/slides-helper/) · [繁體中文](README.md) · [Guide](https://teddashh.github.io/slides-helper/guide.html) · [Upstream review](UPSTREAMS.md)

[Edit the sample](https://teddashh.github.io/slides-helper/#folio) · [Get 1.5.0 and example files](https://github.com/teddashh/slides-helper/releases/tag/v1.5.0) · [Bring your own API keys](#bring-your-own-api-keys)

![Timed ink marks the branch name and 25% on the second slide of the library report](docs/folio.jpg)

[Narrated PPTX](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Folio.pptx) · [PPTX with a native chart](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Folio-editable.pptx) · [MP4 preview](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Folio.mp4) · [Editable JSON](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Folio.json) · [Brand file](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Folio-brand.json)

On slide two, watch the highlighter follow the Mandarin narration from the branch name to 25%. Choose **Edit a copy** to change the figure while preserving the original. The example uses fictional figures and Kokoro speech. The core workflow needs no GPU or paid API.

## One source, two audiences

1. **Keep the approved identity.** Open Brand standards on the canvas or in slide design. Supply the original logo and 16:9 artwork, three HEX colors, a font and three point sizes. Preview pages and lock the deck. Text that does not fit needs a copy or layout change. Reuse the identity from the home theme menu or share a brand file.
2. **Change just one thing.** Edit text and icons separately. Use Add photo to move, scale or replace an image. Spreadsheet charts and tables retain native data in a standard PPTX. Words baked into a picture remain pixels. The local visual importer can put recognized text regions over the original artwork.
3. **Bring the work you already have.** Drop Word files, Excel quotes, text and images into Add sources & settings. Paste a chat transcript. Extract key sentences locally while keeping the long originals for reference. Retry only failed files. The local server also reads PDF and PPTX and offers a NotebookLM connector for a notebook, selected documents or its summary.
4. **Tailor the report.** Choose Create audience edition, set the audience, purpose and count, then reorder and preview slides. Create a three-page decision brief or an eight-page team walkthrough. Selected notes and art carry over along with the brand. Raw sources, past revisions and recordings stay with the original project. Use Slide change log to compare and restore a page or recover a deletion.
5. **Finish the slides before rehearsing.** In Voice & ink, record the script or import speech. Replay it while marking key phrases with the highlighter. Play the talk continuously or hand over a narrated PPTX. See the optional setup and license below for synthesis from your own sample.

[Brand settings](docs/brand.jpg) · [Audience preview](docs/edition.jpg) · [Compare 25% with 28%](docs/history.jpg)

A brand lock prevents accidental edits. Authors can unlock it, and recipients can edit an exported file. Install the font on the presentation device. A brand file includes artwork, so check sharing permission. A layout-only template omits it.

The current browser keeps up to 30 automatic revisions per slide. Typing is grouped. Large artwork or ink can reduce that count. Automatic history and recordings stay out of JSON.

## Make a three-slide draft

1. On the home screen select **Try an example**, then the right arrow to see slide two. Or paste your own title and notes. Mark sections with `## Heading` to keep each claim with its evidence.
2. Pick a theme and select **Edit slides**. Click a title, cell or number in the preview to change it. You can undo a change or use the larger text picker on a phone. To reorder first, choose **Review outline**.
3. Select **Download PPTX**. Choose individual slides or the whole draft. The studio excludes speaker notes by default.

![Home screen with a live preview of the second slide](public/notes-preview.jpg)

**Starting from a topic?** Choose writing prompts for a progress report, proposal or lesson. Unanswered prompts stay out of the slides. Local rules organize the source without sending it to a model. Choose **Add sources & settings** to bring your notes and theme into planning with attachments and a slide count. Review links missing evidence to a slide when possible, otherwise it takes you to the outline.

**Changing layouts?** Compare alternatives using the actual slide on the canvas. Apply or undo a choice. Native spreadsheets, photos and imported page backgrounds keep their dedicated controls.

![Editable content slides in twelve styles](public/design-gallery.png)

## Start from a deck

- **Download a PowerPoint file.** Open an example in the [online app](https://teddashh.github.io/slides-helper/), change the title, paste an icon and export the current slide or the whole deck. The browser loads same-site resources on first export and creates the file on your device. Check speaker notes before sharing.
- **Correct a number in place.** Install LibreOffice and Poppler locally. Import the PPTX and choose **Edit content in place**. Select a label or table value on the canvas or in the studio. Edit, undo or restore that area. The app works on a copy. Table rules and complex artwork stay in a background image. Supported areas export as editable text boxes. Save a version before switching to a new layout.
- **Accept selected revisions.** On the original project, choose **Compare agent revision** in review. Open the returned JSON or ZIP, compare both previews, select pages and confirm conflicts individually. The app saves the previous version. Approve the draft again before presenting or rehearsing.

## From a spreadsheet to an audience copy

[Download the four-slide library example](public/reading-room.json) and import the JSON on the home screen. Slide two has a bar chart and slide three has a table. Each uses independent fictional data.

1. **Reuse a layout** on a new outline. Preview your own text with layouts from the library, examples or a file. In the studio theme picker, **Download layout only** saves a format identifier, built-in theme and composition sequence. Pinned pages, assigned photos and incompatible layouts stay in place.
2. **Paste spreadsheet data** in slide design. Paste Excel cells or CSV with column names, up to 10 rows and 6 columns. For bars, use labels and one numeric series with consistent percentage or number units. Preview, then insert a slide or replace it with a saved version. Edit fields directly. Translations keep numbers in their original cells.
3. **Edit data in PowerPoint** exports a native table or a single-series bar chart with an embedded workbook. Choose **Audience copy** and enter `1,3-4` to keep original page numbers and omit notes by default. Check visible content and the workbook before sharing. Regular full and single-slide exports retain speaker notes.

## Record your voice and time the highlights

After approval, choose **Voice & ink**. Use HTTPS or localhost for microphone access. Try a slide with three figures and underline each one as you say it.

![Speaker notes, playback and three timed highlights](docs/voice-studio.jpg)

1. **Record a take.** Choose a slide or script section, press **Record voice** and draw as you speak. Select **Stop and save** or import an existing recording. Each take can run up to five minutes. Imports are limited to 32 MiB.
2. **Add highlights.** Use **Play and draw highlights** to pause, scrub, undo or add a stroke without recording again. Changes to notes or layout disable old takes. You can still save the WAV.
3. **Present or share.** Select **Play my voice** in the speaker window. Sound comes from the speaker device. The audience sees the timed ink. To present elsewhere, choose **Download narrated PPTX** and use PowerPoint Slide Show. Turn off **Advance after playback** for manual navigation. Incomplete or changed slides are listed for confirmation before export. They remain silent and advance manually.

Takes and their ink live in this browser. Regular PPTX files, JSON and server history do not back up recordings. Save WAV files or a narrated deck before clearing site data. The narrated deck excludes written notes, but recipients can extract the audio. Use separate browser profiles on shared computers.

Choose Highlighter for translucent ink. In a narrated file, marked charts and tables use editable text and shapes to keep the ink aligned when Office recalculates positions. Save a standard PPTX to edit spreadsheet data.

### Use a Gemini or Grok key for speech

On your own server or an HTTPS workspace with direct keys enabled, finalize the deck, open **Voice Studio → Cloud speech** and select the provider. Set your key in the current tab. Choose a preset or an authorized voice ID from that provider. The local demo roles are separate. Public Pages never accepts keys.

**Voice this section** replaces one take after confirmation. **Fill gaps** skips existing takes, empty scripts, live demos and scripts over 600 characters. Check the number of sections and possible charges before sending. Each request counts against the rolling generation budget. Cancel to stop further requests and keep finished takes.

### Optional local speech generation

Recording works without a model. To generate speech in Mandarin or English, review the [ZipVoice noncommercial model terms](https://huggingface.co/k2-fsa/ZipVoice#4-license) first. On a personal machine with Python 3.12+ and uv, run the following commands. Installation needs internet access.

```sh
python3 scripts/install-zipvoice.py --accept-noncommercial
SLIDES_ZIPVOICE_DIR="$HOME/.local/share/slides-helper/zipvoice" npm start
```

Under **Read in my voice · Local AI**, record or import 3–15 seconds of your own speech, check the transcript and give consent. Generate one script or **Fill missing recordings**. The batch skips existing takes, demos, empty scripts and sections over 600 characters. Cancel to keep completed takes. Closing the studio clears the reference. Check names, numbers and sentence endings before sharing. Switch to a direct recording if necessary. Managed and static sites disable this model.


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

![Design studio with the botanical cover, page thumbnails and icon picker](public/design-studio.png)

1. **Collect material.** Set the topic, audience, language, cover details and slide count. Add text, PDF, PPTX or images. Mark sources as required or reference. Use 0 for automatic pagination or 1 for an infographic. Open **Add sources & settings** to resume the current tab’s brief, pick a different draft or choose **Discard material draft**.
2. **Plan the outline.** Compare the three local proposals. Select a page in the sidebar to insert, reorder or remove slides. Link an original image, edit the image and diagram plans and compare layouts with your own content. Pin a composition and choose **Approve outline and design**.
3. **Design each slide.** Open the [theme picker](docs/theme-picker.png) to compare twelve styles on your cover and a content page. Apply a theme to the whole deck when ready. Edit text, labels, tables and values, replace a component or specify which parts of a reference image to adopt. Going back to reorder the outline retains designs, scripts and versions on unaffected slides.
4. **Preview and revise.** Select **Preview**, use the arrow keys to move through the draft and choose **Edit slide** to return to that page. Preview has no timer or audience connection. The studio supports per-slide versions and optional screenshot reviews with a vision model.
5. **Review & finalize.** Check the order and content in the thumbnail grid. Select a thumbnail to enlarge it. Fix missing titles, missing required material and text overflow before selecting **Finalize deck**. Blank decks, templates and imports can use the same review directly from the canvas.
6. **Choose how to present.** Select **Present** to go live. For a private run, select **Prepare rehearsal** to edit scripts, timings, demo sections and CPU narration. **Start practice** keeps the session on the speaker’s screen. Press Esc to return to rehearsal, then **Back to final deck**.

**Revisions.** Script and timing changes preserve approval. Select **Return to editing** to change the slides, then finalize them again. English and Traditional Chinese editions share designs and images. Export a deck or a single slide to PPTX, save JSON or print to PDF.

![Design, review, final deck and optional rehearsal screens](docs/workflow.png)

Existing rich templates retain their design, icons, and slide IDs when entering the workflow. Insertions, removals, reordering, and edits reconcile outlines and review state and invalidate stale translations.

## Compare three designs with your own content

![Three visual proposals for the same neighborhood library cover and interior page](public/art-studies.png)

In the outline, select **Compare three visual directions** and choose an interior page to preview alongside the cover. Applying a direction preserves pinned layouts. In slide design, open **Reference layouts** to compare six matches from 72 examples and borrow a composition with your own content. Place a photo on the left or right, or use a portrait or panoramic frame. Edit the caption separately.

**Continue with AI.** A redesign can include the current slide, a chosen reference, the visual direction, unresolved issues, instructions and recent version summaries. You can turn off cover and neighboring previews. Enable icon search for a tool-capable model to pick local vectors. Keyword matching is also available.

**Inspect the exported file.** With LibreOffice and Poppler on the local server, choose **Inspect PowerPoint output** to see the slides rendered from the PPTX. **Review and repair PowerPoint with AI** can check one page or the full deck. Each page gets up to two repairs with a fresh export and review after changes. For a flagged page, rerun the review or inspect the latest rendering and record a reason for manual sign-off. Visual edits or reordering invalidate the sign-off. Other pages and source checks still apply. You decide when to finalize and whether to rehearse.

**Hand off a project.** Choose **Download agent project** for an editable PPTX, slide previews, design decisions, sources, versions and [agent instructions](skills/slides-helper/SKILL.md). Review the archive before sharing it, including speaker notes and earlier instructions. After extraction, run `node resume.mjs --icons book` and use the [single-slide example](docs/API.md#agent-handoff) to write a new revision.

Use up to 24 sources and 120,000 characters. Outline from excerpts selects up to four original sentences per long source. Check totals, conditions and dates. Excel uses saved values. Check percentages and currency formatting. When a hidden style prevents reliable extraction, paste only the visible text you intend to share.

## Templates and icons

- **12 classic themes, 72 editable examples:** editorial, Swiss grid, ink, Bauhaus, Art Deco, botanical, architecture, ocean, terracotta, forest, monochrome, and academic. Six ImageGen backgrounds keep text separate. [Artwork prompts](templates/PROMPTS.md).
- **14 compositions:** cover, editorial, comparison, process, timeline, metrics, bar chart, table, image, quote, section, icon grid, cycle, and hub.
- **6,870 bundled icons.** Search in English or Chinese or browse by category in the studio or canvas. The [icon picker](docs/icon-library.png) ranks matching names and translations ahead of related tags. Insert an icon and drag it on the slide, or set its coordinates, size, color and rotation. Copy and paste across slides to make independent layers. Vector data loads on first use. [Provenance and notices](core/assets/README.md)

Browser previews and PPTX share layout geometry. Text, diagrams, and icons export as editable objects. Visual PPTX import keeps slide images and notes; text import reflows extracted content. JSON retains workflow artifacts, sources and manual versions. PowerPoint animations and embedded media are not imported.

## Managed deployments

Hosts can set `createApp({ embedded: true, externalServices: false })` to disable cloud AI and NotebookLM before reading credentials or sending material. The interface keeps local planning, manual imports, editing, review, export and rehearsal available. The host must authenticate requests and isolate each account. See the [API reference](docs/API.md).

Add `allowFreeAI: true` to the settings above to allow the free model with a user-supplied key while keeping NotebookLM disabled.

## Bring your own API keys

On the local server, choose **AI keys** in the top bar, select a service, paste its key and click **Done**. Create, outline, design, review and translate with that selection. You can enter several keys and switch services while editing. Reloading or closing the tab clears them. Use **Remove key** or **Clear all** to forget them sooner.

![Choose Claude, paste an API key and edit the model ID](docs/keys-en.png)

- Choose OpenAI, Google Gemini, Grok (xAI), Claude (Anthropic) or OpenRouter. If Claude Code uses an API key, enter the same `ANTHROPIC_API_KEY`. A login token cannot replace an API key.
- Keep the default or enter a model ID available to your account. Free and paid models work. OpenRouter defaults to `openrouter/free`. Requests never fall back to another provider.
- **Test connection** checks key or model access without sending slides, generating content or spending a local attempt. Some keys only grant generation access. Testing is optional.
- To use a different Chat Completions service, start with `SLIDES_OPENAI_BASE_URL=https://your-host.example/v1 npm start`. Choose **OpenAI-compatible**, check the displayed host and enter the model ID.
- GitHub Pages shows setup instructions. Start the local server to use your keys. Authenticated HTTPS hosts can enable personal keys with `allowDirectAI: true` while keeping NotebookLM off.

Outline generation runs two independent proposals, two cross-critiques, and one synthesis. Later stages revise outlines, design slides, redesign selected pages, translate, and review screenshots. SSE progress, cancellation, retries, saved progress, and a durable limit of 20 attempts per rolling 24 hours are included. Design and translation can include sources, notes and selected references. During visual checks the server receives the project. The model receives selected page images, page numbers and your current instructions. Repair adds current findings and layout type. Inspect the images for sensitive material first.

Provider capacity varies. Failures preserve the draft. Without a key, rule-based outlines, manual design, and local review remain available. Verification uses local mock providers without spending API credits. [Official free router](https://openrouter.ai/openrouter/free).

## NotebookLM

Paste exported notes/source text or upload downloaded documents. The optional local connector also supports account connections, notebook browsing, selecting sources/reports/notes/infographics, and generating, polling, and resuming reports or study guides.

[Install and sign in](docs/API.md#notebooklm-setup). Login files stay in the local account directory with POSIX directory/file permissions `0700`/`0600`; they never enter decks, browser storage, or backups. Removing a connection deletes its login file. Cancelling local polling cannot recall a job Google already accepted. The Python interface and offline simulations are verified; actual Google sign-in requires your account and was not exercised for this release.

## Browser demo and local server

| Feature | GitHub Pages | Local Node.js |
| --- | --- | --- |
| Brand lock, independent photos, audience drafts, slide history | Yes | Yes |
| Batch DOCX, XLSX, text and image intake | Yes | Yes |
| Source text, rule-based outlines, design/review, icons, manual language editions | Yes | Yes |
| Recording, imported audio, timed ink and narrated PPTX | Yes | Yes |
| Generate from your own sample | No | Opt-in personal noncommercial ZipVoice installation |
| Markdown/JSON, browser versions, rehearsal, drawings, audience window, print PDF | Yes | Yes |
| Export PPTX slides or decks, compare returned JSON or ZIP | Yes | Yes |
| SQLite, PPTX import, PDF text extraction, personal API keys | Requires local server | Yes |
| PowerPoint previews, agent projects, visual PPTX import, eSpeak NG narration, NotebookLM connector | Requires local server | With the corresponding CPU tools |

The browser keeps drafts in IndexedDB and loads local history when you open a deck. On reload it checks pending edits against saved revisions. Image-heavy edits that exceed session storage use a separate IndexedDB recovery store. Wait for **Saved in browser** before leaving. Clearing site data removes local drafts. Download JSON backups. SQLite keeps the latest 50 revisions and rejects stale writes. Presenter and audience windows use the same browser and origin. Device narration uses local voices.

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

Median export time for 30 slides with 480 icons fell from 176.85 to 149.04 ms. Sharing artwork reduced a three-slide Atlas deck from 8,060,477 to 2,700,515 bytes. Each rendered page was byte-identical.

At 390 × 844, the material page shrank from 2,248 to 1,624 CSS pixels. Create outline fits in the first viewport. Median range detection on an 8,008-character input dropped from 101.55 to 0.012 ms. See [verification](docs/VERIFICATION.md).

All 257 unit/API tests and 159 browser tests passed. Across 30 visual checks the text sent to the model fell from 923,072 to 1,281 bytes, excluding screenshots and the project sent to the server. In the earlier benchmark, preparing 30 slide reviews and processing simulated replies fell from 221.48 to 101.92 ms at the median, excluding conversion, network and inference. Median outline navigation on a 30-slide deck fell from 18.2 to 6.5 ms. Local library data loading for 64 decks with ten revisions each fell from 123.8 to 6.8 ms. These timings cover individual operations. [Measurements and verification](docs/VERIFICATION.md)

## Demo and license

The app retains native HTML/CSS/JavaScript. `npm run build` produces the interactive browser demo in `dist/`, limited to 20 MiB. Run **Verify** first, then **Publish demo** after it passes. Both support manual dispatch:

```sh
gh workflow run ci.yml --ref main
gh workflow run pages.yml --ref main
```

[API and data model](docs/API.md) · [Guide](https://teddashh.github.io/slides-helper/guide.html)

MIT license. Tabler and Phosphor icon notices are retained; dependencies and the optional connector retain their respective licenses. See [UPSTREAMS.md](UPSTREAMS.md).
