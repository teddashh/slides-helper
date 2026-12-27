# API reference

The standalone server listens on `127.0.0.1:4173` and accepts loopback hosts and same-origin requests. `PORT` and `SLIDES_DATABASE` select the port and SQLite database. GitHub Pages runs the browser editor and local workflow; HTTP services below require the local server.

`createApp({embedded:true})` is an integration interface, not authentication. Its caller must authenticate every request and provide a separate database and `storageNamespace` per account. NotebookLM credentials use an account-specific directory beside that database. Do not share a `notebookOptions.directory` across accounts.

JSON writes require `Content-Type: application/json`. Most routes accept bodies up to 20 MiB; NotebookLM requests have a separate 256 KiB limit. Errors return `{error}` with an HTTP status, except failures after an AI stream starts, which arrive as SSE events.

## External service policy

Set `externalServices: false` in `createApp` to block generation, quota and NotebookLM routes with HTTP 403 before credential handling or network access. The browser removes provider controls and retains local design and manual imports. This is a server option, never a request parameter. Standalone use defaults to enabled with separate user-provided credentials. Setting the option does not migrate or erase previously saved connections.

The standalone loopback app enables personal keys by default. In an authenticated embedded app set `allowDirectAI:true` to enable direct generation and checks over HTTPS or loopback. Keep `externalServices:false` to leave NotebookLM off. Set the request protocol from a trusted server or proxy configuration. Keep credentials out of access logs and request-body captures.

For free generation alone, set `createApp({embedded:true, externalServices:false, allowFreeAI:true})`. This opens generation and quota endpoints with the existing zero-price policy and user-supplied key. NotebookLM remains blocked. The host must authenticate and isolate accounts.

## Deck and slide schema

Existing `schemaVersion: 1` decks remain supported. Optional fields add design, icons, speaker sections and workflow state without changing the original required fields.

```json
{
  "schemaVersion": 1,
  "id": "example",
  "title": "Pilot results",
  "theme": "editorial",
  "revision": 0,
  "slides": [{
    "id": "slide-1",
    "layout": "bullets",
    "title": "Measured coverage",
    "body": "Sites: 18",
    "notes": "Explain the measurement method.",
    "duration": 60,
    "drawings": [],
    "design": {
      "composition": "metrics",
      "eyebrow": "Pilot results",
      "summary": "",
      "items": [{"label": "Sites", "detail": "18", "value": 18}]
    },
    "icons": [{"id": "book-1", "icon": "tabler-outline/book", "x": 80, "y": 70, "w": 8, "h": 8, "color": "#123456", "rotation": 0}],
    "sections": [{"id": "talk-1", "title": "Explain", "script": "The pilot covered 18 sites.", "duration": 60, "kind": "talk"}]
  }]
}
```

| Field | Contract |
| --- | --- |
| `id`, slide/section IDs | Unique within their containing list; 1–80 ASCII letters, digits, `_` or `-`, starting with a letter or digit |
| `layout` | Legacy `title`, `bullets`, `split`, `quote`, `section` |
| `design` | Optional `{composition,eyebrow,summary,items,columns?,rows?,image?,caption?,footer?}` |
| `design.items` | Up to 24 `{label,detail,value?,icon?}` entries; numeric values must be finite and within ±10¹² |
| `design.columns`, `rows` | Editable table with at most 8 columns and 20 rows |
| `design.pictureLayout`, `design.caption` | For image compositions use `left` (default), `right`, `portrait` or `panorama`. Caption text allows up to 1,000 characters. |
| `image`, `design.image` | PNG/JPEG base64 data URLs; remote URLs and arbitrary SVG/HTML are rejected |
| `icons` | Up to 80 catalog icons; percentage coordinates `x,y,w,h` in 0–100, `w,h >= 1`, wholly inside the slide; six-digit hex color, rotation 0–360 |
| `sections` | Up to 50 `{id,title,script,duration,kind}` entries; `kind` is `talk` or `demo`; legacy `notes` and `duration` remain the fallback |
| `drawings` | Up to 160 strokes `{color,width,points:[{x,y,t}]}`; coordinates 0–1, width 1–20, nondecreasing millisecond timestamps, at most 20,000 points per slide |

Compositions: `cover`, `editorial`, `comparison`, `process`, `timeline`, `metrics`, `bar-chart`, `table`, `image`, `quote`, `section`, `icon-grid`, `cycle`, `hub`. Browser, print and PowerPoint use the same 1280 × 720 scene geometry. Catalog IDs come from `ICONS` / `searchIcons()` in `core/icons.js`; vector data loads on demand.

A deck supports 1–200 slides. Titles allow 300 characters, body text 8,000, notes and section scripts 20,000, and slide/section duration 0–3,600 seconds. Each encoded image is limited to 3 MiB. Images across current slides, source material and slide versions share a 12 MiB encoded budget; the complete JSON deck must fit within 20 MiB. Validation returns a normalized copy and rejects invalid updates before persistence.

## Approval and speaker preparation

Use `isFinalized(deck)` for both deck formats. Guided decks use `workflow.stage === "ready"`. Decks without a workflow can use the optional `finalized: true` field. Older plain decks open as drafts. Attaching a workflow preserves approval. Plain decks can review up to 200 slides without creating an outline.

`deliveryReports(deck)` returns per-slide checks. The browser also measures rendered text before calling `finalizeWorkflow(deck)`. Use `updateSpeaker(deck, index, patch)` on a finalized deck for `notes`, `duration` or `sections`. Speaker edits preserve the slide designs and approval. Call `reopenWorkflow(deck)` to resume editing before a design revision. The generation API rejects approved revisions before reserving quota.

## Local design workflow

`core/workflow.js` exposes pure browser-compatible functions. They return a new validated deck; callers persist the result through browser storage or the deck API.

```mermaid
flowchart LR
  A[Brief and required/reference material] --> B[Outline proposals]
  B --> V[Compare cover and inner page in three directions]
  V --> C[Edit plans and approve]
  C --> D[Editable designs and targeted revision]
  D --> E[Source and visual review]
  E --> R[Optional export and inspection]
  R -->|Revise flagged pages| D
  R -->|Checked| F[Finalize manually]
  E --> F
  D --> Z[Download agent project]
  Z -->|Import revised JSON| D
  D --> P[Silent draft preview]
  P -->|Edit slide| D
  F --> G[Present to audience]
  F --> H[Optional private rehearsal]
  H -->|Save script and timing| F
  F -->|Reopen| D
```

```js
import {
  startWorkflow, approveOutline, reviewDeck, finalizeWorkflow, updateSpeaker
} from './core/workflow.js';

let deck = startWorkflow({
  brief: 'Pilot results. Explain the evidence and agree the next step.',
  audience: 'Project team', purpose: 'general', language: 'en',
  targetLength: 2, author: 'Alex', reportDate: '2026-12-22',
  sources: [{id: 'facts', title: 'Measured coverage',
    text: 'The pilot covered 18 sites.', priority: 'must'}]
});
// The UI can edit and select proposals before this explicit approval.
deck = approveOutline(deck);
deck = reviewDeck(deck, {repair: false});
deck = finalizeWorkflow(deck); // Rejects blocking quality/source reports.
deck = updateSpeaker(deck, 0, {notes: 'Explain the pilot.', duration: 45});
```

Input supports `brief`, `audience`, `purpose`, `language` (`auto`, `en`, `zh`, `both`), `targetLength`, `author`, `reportDate`, `confidential`, `footer`, and `sources`. Choose 1–30 slides, or `0` / `"auto"` for a material-derived count. `sources` contains up to 24 `{id,title,text,priority,image?}` objects: priority is `must` or `reference`, text is at most 20,000 characters per source and 120,000 in total. Images must be supplied assets. Local planning organizes the supplied material and does not perform semantic translation or generate new image assets.

The optional `deck.workflow` contains:

| Field | Shape / purpose |
| --- | --- |
| `version`, `stage`, `engine` | `1`; `outline`, `design` or `ready`; `local`, `free-ai` or `direct-ai` |
| `input` | Validated brief/source settings, concrete `targetLength`, and `lengthMode` (`auto` or `fixed`) |
| `proposals`, `selectedProposal` | Up to five `{id,label,summary,slides}` proposals and selected index |
| `outline` | Ordered plans `{id,title,intent,keyPoints,visual,imagePlan,diagramPlan,layout,pinned,sourceIds,imageSourceId?}`; `visual` is `image` or `diagram` |
| `reports` | `{slideId,passed,issues:[{code,severity,message}]}`; severity is `error` or `warning` |
| `sourceCoverage` | `{sourceId,covered,missing}` for mandatory material |
| `versions` | Map of slide ID to up to ten `{id,label,savedAt,slide}` snapshots |
| `variants` | English/Traditional Chinese editions, at most one per language |
| `log`, `failure?` | Last 50 stage messages and optional `{stage,message,at}` failure record |

During either outline planning or slide design, pass the complete ordered page list to `updateOutline(deck,{title,slides})`. Retain each existing page ID when editing or reordering. New pages need a unique ID. The editor keeps unchanged designs and speaker material, drops obsolete review reports and clears stale translations. For example, to move the second content page before the first in a deck with at least three pages, use

```js
const [cover, first, second, ...rest] = deck.workflow.outline
const revised = updateOutline(deck, { slides: [cover, second, first, ...rest] })
```

Long adopted slides keep adjacent lines together within the 40-point limit. Use `completePoints: true` in the outline patch only when all lines are visible and editable. By default the editor recovers a matching tail omitted by earlier 40-point projections.

The browser stores unfinished material separately from the deck library. The draft excludes model credentials. Saving replaces only the material revision opened in this tab. Concurrent edits create separately resumable drafts. A compact title list keeps images out of the draft picker. Successful creation clears the pending material. Large pending deck edits can use a separate IndexedDB recovery store. On startup the app checks revisions before retrying writes. Once migration completes, selecting a deck loads its local history on demand.

Use `selectProposal(deck,index)`, `updateOutline(deck,{slides})` and `availableLayouts(plan)` to edit the outline and ranked layout choices. `approveOutline()` checks mandatory source coverage before creating designs. `reviewDeck(deck,{repair:true})` performs bounded local layout repair and checks source text against rendered content; text hidden only in notes does not count as visible evidence. The browser also measures actual rendered text overflow.

`redesignSlide(deck,index,options)`, `saveSlideVersion(deck,index,label)`, and `restoreSlideVersion(deck,index,versionId)` support targeted edits and restoration. `finalizeWorkflow()` requires passing reports; `reopenWorkflow()` returns a finalized deck to design. `recordWorkflowFailure(deck,stage,message)` and `resumeWorkflow(deck)` preserve accepted artifacts after a failed stage.

`adoptWorkflow(deck)` brings an existing deck into design review without regenerating slides or duplicating assets into initial history. `replaceWorkflowSlides(deck,slides)` reconciles insertions, removals, reorderings and edits with plans, histories and reports; changed content invalidates translations and reopens a finalized design. Both enforce the 30-slide workflow limit without truncating the source deck. Larger ordinary decks remain editable outside the workflow.

`setLanguageVariant(deck,variant)` accepts a complete translated edition with matching slide/section IDs, design labels, tables and numeric evidence. `getLanguageVariant(deck,'en'|'zh')` creates a separate deck with a new deck ID and preserved images, icons and geometry. Selecting `language: "both"` does not itself create translations: request/import each edition explicitly.

## Visual identity, photo layers and editions

Schema version 1 accepts an optional `brand` on the deck. The reusable file contains only `format: "slides-helper/brand/1"` and this validated profile.

```js
const branded = validateDeck({
  ...deck,
  brand: {
    name: 'FOLIO', theme: 'editorial', font: 'Noto Sans CJK TC',
    background: '#FFFBF0', foreground: '#183C3C', accent: '#C94425',
    titlePt: 42, bodyPt: 19, captionPt: 12
  }
})
```

Use an installed font, a bundled theme ID and whole points. Title accepts 12–72, body 8–36 and small type 6–16. Optional `logo` and `master` are PNG/JPEG data URLs up to 512 KiB and 3 MiB encoded. The editor accepts 16:9 artwork and places the mark at bottom left. The brand controls the theme, explicit text sizes and palette. Existing raster content keeps its own pixels. Text-only model requests include the palette and sizing, without kit names or image bytes. A requested screenshot or a full agent project can contain the actual artwork.

A slide may also have `photo: {image,x,y,w,h}`. Use the same PNG/JPEG encoding as the master. Coordinates are pixels within 1280 × 720 with a minimum box of 8 × 8. The renderer fits the original inside the box. All source and revision images together share the existing encoded image budget. `selectExport` carries the identity and photo with the selected slides.

```js
import {createEdition} from './core/editions.js'
const short = createEdition(branded, {
  audience: 'Committee', purpose: 'project_report', pages: [1, 3],
  format: 'original'
})
```

Pass up to 30 distinct one-based page numbers in presentation order. Use `adapt` for compatible layouts or `original` for the source layout. A new deck ID separates its storage, review and recordings. It retains selected speaker notes. Check those before sharing. In IndexedDB each changed slide retains up to 30 local previous versions with an 8 MiB target, keeping the newest when space permits. Typing is grouped after 250 ms of inactivity. Restoring an earlier page leaves the rest of the deck intact. The automatic history is separate from manual workflow versions, JSON backups and server revisions. Deleting a project removes its local slide history.

## Spreadsheet data, layouts and selected export

```js
import { adoptWorkflow } from '../core/workflow.js'
import { sheetDesign, placeDataSlide } from '../core/sheet.js'
import { selectExport } from '../core/export-selection.js'

const data = sheetDesign('Site,Change\nEast,12.5%\nWest,-4%\nSouth,0%', 'bar-chart')
const draft = placeDataSlide(adoptWorkflow(deck), 0, 'Weekly change', data, false)
const copy = selectExport(draft, '1-2')
```

Use an editable deck. The last argument of `placeDataSlide` selects replacement with a version snapshot (`true`) or insertion after the zero-based index (`false`). Paste tab-separated values or CSV with a header, 1–10 rows, 2–6 columns and one line per record. For a single-series bar chart use exactly two columns. In `sheetDesign`, pass `false` as the third argument to use shapes. Structured editing keeps `design.nativeData` values authoritative. The body is derived. To change layouts, use the sheet editor.

Send `copy` as JSON to `POST /api/export/pptx` or pass it to the browser worker. `selectExport(deck, '1,3-5', {includeNotes:true})` retains selected speaker notes. By default the copy omits notes, scripts, unrelated pages and workflow history. Images and embedded data can still disclose information. The inclusive range is one-based and sorted in document order, with overlaps removed. Export-only `exportPages: {pages, total}` preserves original page numbering. The writer validates it and normal storage discards it.

Text import restores a compatible marked table or bar chart when it is the only graphic frame and reconstruction preserves surrounding text. Otherwise it can recover supported text and cached values. It does not follow external links or evaluate workbook formulas. Visual and region-edit modes keep their existing behavior.

`core/personal-layouts.js` exports `layoutTemplate(deck, themes)`, `readTemplate(text, themes)` and `planWithTemplate(outlineDeck, template)`. A `slides-helper/layouts-v1` JSON file contains only `format`, `theme` and `layouts`. It reuses built-in compositions rather than importing a PowerPoint master.

## Persistence and PowerPoint

| Method | Route | Result |
| --- | --- | --- |
| GET | `/api/health` | `{ok,storage,gpu:false,visualImport}` |
| GET | `/api/decks` | `{decks:[{id,title,theme,revision,slideCount,updatedAt}]}` |
| POST | `/api/decks` | Create a validated deck; server sets revision 1 |
| GET | `/api/decks/:id` | Full deck |
| PUT | `/api/decks/:id` | Full deck with current revision; stale writes return 409 |
| DELETE | `/api/decks/:id?revision=N` | Delete the expected revision; success is 204 |
| GET | `/api/decks/:id/history` | `{history:[{revision,title,updatedAt}]}`, latest 50 revisions |
| POST | `/api/decks/:id/restore` | `{revision,targetRevision}` restores into a new current revision |
| POST | `/api/export/pptx` | Deck JSON → PowerPoint binary, including editable design elements/icons |
| POST | `/api/export/pptx?mode=proof` | Deck JSON → array of JPEG data URLs in slide order, rendered from an actual export |
| POST | `/api/export/pptx?mode=handoff` | Designed or ready workflow deck JSON → `slides-project.zip` |
| POST | `/api/import/pptx?mode=text` | Raw PPTX → editable text deck |
| POST | `/api/import/pptx?mode=editable` | Raw PPTX → a new deck with rendered backgrounds, editable text and table cells, and speaker notes. Requires LibreOffice and Poppler. |
| POST | `/api/import/pptx?mode=visual` | Raw PPTX → CPU-rendered slide images and notes; requires LibreOffice and Poppler |

Deck CRUD validates schema and revision conflicts. Use the workflow helpers to apply approval/finalization rules; merely storing JSON is not a design review. Single-slide export uses the same export endpoint with a validated one-slide deck. Visual import preserves appearance as images; it does not make image contents editable.

An editable import stores the rendered background in `image`, a count in `lockedRegions` and up to 120 editable `regions` per slide. Each region stores `role` (title, text or cell), `text`, `original`, `x,y,w,h` on a 1280 × 720 canvas, `size`, `font`, `color`, `bold` and `align`. Titles allow 300 characters and other areas allow 2,000 each, within the slide body limit. Supported text becomes a separate text box on export. Complex styling, rotations, merged cells and uncertain stacking stay in the render. Hidden frames never become editable labels. Keep a source copy for animations or native table editing.

The static app exports the same DrawingML via a browser worker. The first export needs access to the site's local assets. Source uploads, rendering and creating a handoff bundle use the local server.

## Agent handoff

Both export modes above run locally with LibreOffice Impress and Poppler. Each conversion has a 120-second deadline. These operations require no model key. Inspect the bundle before sharing. It contains original material, speaker content, instructions and previous versions.

In the review screen, choose **Download agent project**. Extract your own archive and read [SKILL.md](../skills/slides-helper/SKILL.md). Use `design.json` and `references.json` to check the chosen direction, layout matches, issues and coverage. Compare `presentation.pptx` with `preview/001.jpg` and subsequent pages. The complete editable source is `project.json`.

The following commands run inside the extracted directory with Node.js 24 and a deck of at least two slides. Start the trusted standalone server separately with `npm start` in its application directory before rendering.

```sh
node resume.mjs --icons book
page=$(node -p "require('./project.json').slides[1].id")
printf '%s\n' '{"title":"Borrow and return a book"}' > edit.json
node resume.mjs "$page" edit.json revised.json
node resume.mjs --render revised.json checked.zip 4173
```

A layout patch can contain `title`, `body`, `notes` or a complete `design`. On imported region slides, patch by zero-based index, e.g. `{"regions":[{"index":2,"text":"300"}]}`. A plain `body` edit cannot identify a cell. Use a fourth argument after the new JSON filename to select an earlier revision as input. Both commands require fresh output paths. The editor reopens approved projects for review. Rendering sends the deck to the selected loopback port. Open the original in **Review & deliver → Compare agent revision** and select the returned JSON or ZIP. Deck and slide IDs must match. The original slide order and locked areas are retained. Compare previews and explicitly resolve conflicts before applying selected slides. The comparison reads project data and never runs scripts inside an archive. Compare the changed page and neighbors, then approve manually.

## Personal API keys and SSE

Choose a provider and optionally override its model. These IDs are defaults, subject to availability on the provider account.

| Provider | Default model | API |
| --- | --- | --- |
| `openai` | `gpt-5.4-mini` | [Chat Completions](https://developers.openai.com/api/docs/models/gpt-5.4-mini) |
| `gemini` | `gemini-3.1-flash-lite` | [Google Gemini](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite) |
| `xai` | `grok-4.7` | [Grok](https://docs.grok.com/developers/quickstart) |
| `anthropic` | `claude-haiku-4-5` | [Claude Messages](https://platform.claude.com/docs/en/models/haiku-4-5/overview) |
| `openrouter` | `openrouter/free` | [OpenRouter](https://openrouter.ai/openrouter/free) |
| `compatible` | Enter a model ID | Local administrator supplies `SLIDES_OPENAI_BASE_URL` including its API version path. Requires HTTPS or HTTP loopback, bearer authentication, Chat Completions and JSON object mode. |

`POST /api/generation/check` takes only `{provider, apiKey, model?}` in at most 4 KiB of JSON and returns `{ok:true, provider, model}`. The server requests model metadata, the OpenRouter key endpoint or the configured compatible service's model list. It discards the response body and follows no redirects. One check runs at a time with a ten-second timeout. A successful GET does not establish billing credit or generation permissions.

`GET /api/generation/status` returns `{limit,used,remaining,active,resetAt,model}`. `POST /api/generate` accepts:

```js
{
  prompt: 'Preserve the measured evidence and improve the selected slide.',
  provider: 'openai',
  model: 'gpt-5.4-mini',           // optional for built-in providers
  apiKey,                          // supplied in memory by the caller
  deck,                          // validated deck from the editor
  stage: 'redesign',
  slideIndex: 1,                  // zero-based
  options: {composition: 'comparison', keepFrom: ['content']}
}
```

| `stage` | Additional input / behavior |
| --- | --- |
| `outline` | `input` and optional `theme`; creates two proposals, two cross-critiques and a synthesis, up to five provider calls |
| `revise-outline` | `deck` in outline stage; preserves required source coverage |
| `design` | Approved designs, or an outline that is explicitly approved by this call; one design call and at most one AI repair |
| `redesign` | `deck`, `slideIndex`, optional redesign `options`; retains other slides |
| `translate` | `deck`, `language: "en"` or `"zh"`; stores a separate edition |
| `review` | `deck`, `slideIndex`, `options.referenceImage` containing the actual rendered PNG/JPEG screenshot |
| `proof` | A workflow in `design`, optional zero-based `slideIndex` for a single page, no options. Omit the index to inspect all pages. |

For `design` and `redesign`, use these optional fields in `options`.

- `storyboard` provides a PNG/JPEG contact sheet. The studio offers up to six previews for initial design or cover and neighboring thumbnails for a revision. Turn off this option to omit the sheet. A redesign can also supply `currentImage` separately from the inspiration image in `referenceImage`. Each data URL has a 3 MiB limit.
- `iconTools: true` offers `search_icons` to compatible models for up to two rounds of tool calls. The server resolves catalog IDs locally. The model can also suggest an `iconQuery` for keyword matching.
- `verifyOutput: true` follows the edit with the exported slide check below. The studio offers this when CPU conversion is available.

For example, send `{stage:'proof',deck,slideIndex:1,prompt:'Check clipping on page two',apiKey}` to the generation route. The server exports the deck, sends the selected page renders and context to the model, and retries changed problem pages after a new export. It stops after two repairs per page or an unchanged proposal. A remaining `powerpoint-review` issue blocks finalization until a fresh check passes or the author inspects that rendered page and signs off. The studio calls `signOffPowerPoint(deck, index, renderedSource, reason)` with the JSON used to render the inspected output and a reason of 1–500 characters. A warning and activity entry remain. Visual edits, deck title, theme and page order changes invalidate the sign-off. This is an author workflow, not an authentication mechanism. Updating notes or passing browser review cannot clear it.

Visual checks send only the selected page image, number and current instructions to the provider. Repair adds current findings and layout type. The server still receives the project. Proposed layouts that add or drop visible content are rejected.

Single-page redesign includes the brief, source text, outline, page sequence and target details. Neighboring outline intents that can contain speaker notes are omitted. Prior findings, up to five relevant instructions or direction choices and the last three version summaries supply revision context. Check source material and slide content before sending.

Redesign options are `composition`, `comment` (1,000 characters maximum), `directives`, `referenceImage`, `takeFrom`, and `keepFrom`. Aspects are `layout`, `concept`, `content`, `images`, `style`; `keepFrom` wins conflicts. Legacy `keepLayout` / `keepContent` flags remain accepted. Directives are `icons`, `less-text`, `flowchart`, `image`, `infographic`, `change-layout` (underscore spellings remain accepted). Borrowing reference aspects requires an image. Local redesign can place supplied images; semantic reference interpretation requires the optional vision-capable provider.

Visual review scores content, style and coherence from 1–5; any score ≤2 or a failed verdict produces a blocking report. The browser review stage needs a screenshot supplied by its caller. The proof stage renders the PPTX on the server. The browser capture includes local template artwork and icons.

Each request requires a nonempty `prompt` of at most 6,000 characters and an API key of 8–1,024 printable ASCII characters without whitespace. Plain legacy request text is limited to 64,000 encoded bytes; staged context to 180,000. Provider responses are limited to 1 MiB. Default deadlines are 60 seconds for legacy generation, 180 seconds for staged operations and 900 seconds for requests that include PowerPoint review.

Omitting both provider and model retains the original zero-price OpenRouter request. A model override requires an explicit provider. The server sets destinations, never follows redirects and never retries through a different service. Each stage can make multiple calls to the selected service. API keys stay in tab and request memory. The application excludes them from deck data, revisions, exports and attempt records.

One active generation is allowed per service, with 20 accepted attempts per rolling 24 hours stored in SQLite. An outline's multiple provider calls count as one application attempt. Failed or cancelled accepted attempts still count; invalid input, an oversized rich deck or a finalized design revision is rejected before quota consumption. `resetAt` is the oldest counted attempt's expiry, not a simultaneous reset of all attempts.

The response uses `text/event-stream` with 15-second keepalives:

```text
event: status
data: {"stage":"designing","message":"Designing each approved slide"}

event: complete
data: {"deck":{...},"quota":{...}}
```

The browser reads both generation entry points with `generationEvents(response.body)`. It reassembles split UTF-8 and CRLF data, caps the stream at 24 MiB and stops at the first terminal event. A missing completion preserves the accepted content. A stalled connection gets up to 250 ms to close after its terminal event.

Errors after streaming begins use `event: error` with `{error,status,quota}`. This is stage/progress streaming, not token streaming. Use a POST `fetch()` and read its response stream. Abort the fetch or close the response to cancel. A completed deck is returned to the caller and is not automatically written to `/api/decks`.

Without `stage`, an existing workflow routes to outline revision or design. Decks with images, imported regions, designs, icons or sections enter the design workflow automatically (up to 30 slides). This preserves artwork, geometry and slide IDs. The original text-only API accepts 1–20 slides and creates new slide IDs. Reopen a `ready` workflow before design or redesign. Review and translation remain available.

## Material extraction and local narration

`POST /api/material?name=source.pdf` accepts the raw file body and returns `{name,text,characters}`. Supported formats are DOCX, XLSX, PDF, PPTX and UTF-8 TXT/MD/Markdown/CSV. Browser batches also handle TSV, JPEG and PNG. Each document error can be retried separately. Office import skips hidden fields and rejects ambiguous hidden Word styles. Check spreadsheet display formats against the source. Input is limited to 20 MiB and extracted text to 120,000 characters. PDF extraction uses CPU `pdftotext` with a 15-second deadline. This endpoint extracts text; attach original PNG/JPEG charts separately or use visual PPTX import when their appearance must be retained. Split returned text into source entries of at most 20,000 characters before starting a workflow.

`GET /api/narration` returns `{available,voices,maxCharacters:6000,format:"audio/wav"}`. `POST /api/narration` accepts `{text,voice?,rate?}` and returns a downloadable WAV:

```sh
curl --fail http://127.0.0.1:4173/api/narration \
  -H 'Content-Type: application/json' \
  --data '{"text":"Welcome to the presentation.","voice":"en-us","rate":175}' \
  --output narration.wav
```

Install eSpeak NG, or point `SLIDES_ESPEAK` at its executable. Voices: `en-us`, `en-gb`, `cmn`, `yue`, `es`, `fr`, `de`. Rate is an integer from 80–300 words/minute, default 175; text is 1–6,000 characters. Synthesis is local CPU work, limited to 20 seconds and 20 MiB of WAV output. It does not upload speaker scripts to a cloud voice provider. The browser also offers device speech and caches up to eight WAV clips / 40 MiB per browser account namespace.

Material, narration and PowerPoint conversion share two worker slots per app instance; saturation returns 429. Disconnecting cancels the conversion. General conversion deadlines are 30 seconds, or 120 seconds for visual PPTX import.

## Personal narration and timed ink

The studio stores per-slide or per-section takes in the browser's account-scoped IndexedDB. A take is a mono 16 kHz PCM WAV and timed strokes in normalized slide coordinates. The project version and take ID are compared in one write transaction. Changing the script or visual content disables the old recording. Deleting the local project removes its takes. Use HTTPS or localhost and separate browser profiles on shared computers.

The narrated download runs in a browser worker. It joins complete sections at sample boundaries, applies the same offsets to their strokes, and embeds one WAV per complete slide. Timing uses native presentation XML. A stroke with tool `highlighter` supports widths through 32 px and opacity 0.4. Data groups on inked pages use editable shapes to keep the labels at the marked coordinates. Ordinary PPTX and unmarked pages retain native charts and tables. Partial or outdated slides require confirmation and advance manually without ink or audio. Automatic advance is optional. Limits are 32 MiB per imported file, five minutes per take, 30 minutes per slide and 128 MiB total audio. A narrated PPTX contains extractable audio but no written speaker notes. No voice recording enters a server export, a normal project, history or JSON backup.

### Optional localhost model

Recording works without a model. For noncommercial use only, see the [ZipVoice terms](https://huggingface.co/k2-fsa/ZipVoice#4-license) and [setup instructions](../README.en.md#optional-local-speech-generation). Do not proxy the personal server to other users. The embedded service disables this endpoint even when the environment is configured.

`GET /api/voice-clone` returns `{available:boolean}`. When available, `POST /api/voice-clone` accepts JSON with `text` (1–600 characters), `referenceText` (1–300 characters), `referenceWav` (base64 of a 3–15 second mono 16 kHz signed 16-bit PCM WAV with a 44-byte header), and `consent:true`. Use your own voice only. The response is a 24 kHz mono PCM WAV with `Cache-Control: no-store`. The local worker receives input through stdin. Its reference is never saved by the app. The studio drops the reference on close. It saves completed takes even if the remaining batch is cancelled.

An invalid or quiet sample returns 400, a disabled host 403, an occupied worker 429, a timed-out job 408 and a synthesis failure 422. Only one job runs per instance. Closing the request aborts synthesis. The separate eSpeak NG endpoint retains its original contract.


## NotebookLM connections and material

The optional adapter uses `notebooklm-py` on the CPU. Notebook data and generation remain on Google's service. The library is unofficial and its upstream API can change; the adapter was checked against version 0.8.7. See the [upstream Python API](https://github.com/teng-lin/notebooklm-py/blob/v0.8.7/docs/python-api.md).

<a id="notebooklm-setup"></a>

### Install and obtain a session file

These Linux/macOS shell commands keep the optional environment outside the repository. Run the login command on a machine where you can complete a browser sign-in:

```sh
python3 -m venv "$HOME/.local/share/slides-helper/notebooklm"
"$HOME/.local/share/slides-helper/notebooklm/bin/pip" install "notebooklm-py[browser]==0.8.7"
"$HOME/.local/share/slides-helper/notebooklm/bin/python" -m playwright install chromium
"$HOME/.local/share/slides-helper/notebooklm/bin/notebooklm" login \
  --storage "$HOME/.local/share/slides-helper/notebooklm-session.json"
SLIDES_NOTEBOOKLM_PYTHON="$HOME/.local/share/slides-helper/notebooklm/bin/python" npm start
```

From the material step, open **NotebookLM**, select that `notebooklm-session.json`, and connect. The `browser` extra and Chromium are for interactive login; the server adapter does not launch a browser to read material. Existing compatible `storage_state.json` files are also accepted. The package dependency and `login --storage` syntax were checked against the installed 0.8.7 CLI and [installation documentation](https://github.com/teng-lin/notebooklm-py/blob/v0.8.7/docs/installation.md).

Treat the exported session file as a credential. The API accepts Google-domain cookies only, removes browser origin storage, and stores the normalized session in a 0600 file inside a 0700 directory. Responses contain connection metadata, never cookie values. Credentials are not included in decks or browser storage. The default directory is `<database>.notebooks`; in-memory app instances use isolated temporary directories. Disconnect removes the server's copy, not an exported file elsewhere or the Google account itself.

### Routes

In this table, `C` means `/api/notebooks/connections/:connectionId`, and `N` means `C/notebooks/:notebookId`. IDs are opaque values returned by the API.

| Method | Route | Body / result |
| --- | --- | --- |
| GET | `/api/notebooks` | `{available,version,checkedAt,connections}`; optional `message`/`temporary` on adapter failure |
| POST | `/api/notebooks/connections` | `{label?,storageState}`; validates live login before returning 201 `{connection}` |
| DELETE | `C` | Disconnect, stop local requests, delete stored session; `{ok:true}` |
| GET | `C/notebooks` | `{notebooks:[{id,title,sources}]}` |
| GET | `N/docs` | `{summary,sources,reports,notes,infographics}`; lists contain `{id,title,ready}` |
| POST | `N/ingest` | `{docs,includeSummary?,priority?}` → `{sources}` using the workflow source schema |
| POST | `N/generate` | `{kind,language,prompt?}` → 202 task metadata |
| GET | `N/tasks/:taskId` | Poll and persist task status |
| DELETE | `N/tasks/:taskId` | Mark local waiting `cancelled`; remote generation may still finish |

A connection is `{id,label,createdAt,tasks}`. A task is `{taskId,notebookId,kind,state,createdAt}`; state is `running`, `complete`, `failed` or `cancelled`. Pending metadata survives server/browser reloads. Poll to resume monitoring; when complete, refresh `/docs` and select the new report for import.

An ingestion request looks like:

```json
{
  "docs": [
    {"kind": "source", "id": "source-id", "title": "Measured results"},
    {"kind": "infographic", "id": "artifact-id", "title": "Original chart"}
  ],
  "includeSummary": true,
  "priority": "must"
}
```

Document kinds are `source`, `report`, `study_guide`, `note`, `infographic`. Imports retrieve source full text, report Markdown, note content, and original PNG infographics. `includeSummary` defaults to true; `priority` defaults to `reference`. An empty `docs` array reads all ready original sources, rather than selecting nothing. Output receives fresh source IDs; long text is split without omission. Summary and split chunks count toward the 24-source / 120,000-character workflow limits. Imported PNG files are limited to 2 MiB each before encoding; all source images share the 12 MiB encoded budget.

Generation requires `kind: "report"` or `"study_guide"`, `language: "en"` or `"zh"`, and optional `prompt` up to 2,000 characters. A timeout or local cancellation does not retract a task already accepted by Google; inspect the notebook before submitting another generation.

Notebook requests are bounded to eight connections per account directory, five pending generations per connection, the latest 20 task records, two adapter processes across handlers in the same server process, one transaction per connection, 90 seconds per adapter operation, 256 KiB request JSON and 16 MiB adapter output. Busy work returns 429; expired/rejected sessions return 401. Local waiting can be cancelled independently of the remote task. Google service quotas are separate from these limits and from the OpenRouter attempt counter.

Automated checks passed with real local HTTP servers, SQLite, the actual Python bridge using an offline stub client, and browser interaction tests. The installed package's capability probe and method signatures were checked without logging in. Live Google authentication/generation and live OpenRouter generation were not exercised with real credentials; no paid external calls were used for verification.

## Markdown interchange

`fromMarkdown()` accepts slide separators and speaker notes:

```markdown
# A clear idea
One takeaway.
???
These are speaker notes.
---
## Next steps
Review the evidence.
Rehearse the story.
```

Markdown is a text import format. JSON backups preserve the full designs, icons, source material, workflow, versions and speaker sections.

## Narrate a section with a personal key

`POST /api/generation/voice` accepts JSON on the same direct-provider hosts as the key check. Set `provider` to `gemini` or `xai`, `apiKey` to the matching personal key, `voice` to a supported preset or authorized voice identifier, `text` to 1–600 characters, and `confirmCharge` to true only after the user accepts potential charges. Do not log the body. The response is a no-store WAV. The browser normalizes it before saving the take locally. Each request consumes one generation slot. Static Pages has no key input or server route.
