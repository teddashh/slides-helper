# Verification record

Verified 2026-12-27 using Node.js 24, Chromium, LibreOffice, Poppler, and eSpeak NG. Tests use real local HTTP servers and SQLite; external model and NotebookLM responses are simulated.

- The suite covers **266 unit/API tests and 170 Chromium scenarios**. ESLint and TypeScript checkJS reported zero errors. Dependency audit reported zero known vulnerabilities.
- All twelve static templates completed review, approval and private practice at 390, 768 and 1440 px. A two-tab test blocks an IndexedDB write during an immediate reload and verifies the recovered draft. Tests also cover silent draft preview, direct page correction, approval after reload, private practice isolation and the omission of scripts from audience messages.
- Acceptance covers material → competing outlines → editable plans → design → review → versions → bilingual editions → finalization → presentation. Additional paths cover existing rich-deck adoption, structural edit reconciliation, required sources, component replacement, icon copy/paste, all AI stages, single-slide export, talk/demo scripts, and WAV playback/download.
- CPU tests exercise actual LibreOffice/Poppler conversions, disconnect cancellation and child reaping, malformed archives, input/output limits, and three consecutive cancelled PDF subprocesses. SQLite tests cover conflicts, revision history, and isolation. Browser tests cover cross-tab drafts, oversized edits followed by reload, audience privacy, and drawing replay.
- NotebookLM tests cover owner-scoped credentials, imports, task generation/polling/resumption/cancellation, global process admission and transient retry. The installed `notebooklm-py` 0.8.7 API and CLI were inspected; a real Python adapter ran against an offline fake package. No real Google session was used.
- All 6,870 catalog icons passed native-vector conversion validation. All 72 example slides passed layout-bounds checks. A real LibreOffice-rendered PPTX, twelve-theme content contact sheet, icon picker, workflow editor, and mobile NotebookLM panel were inspected.
- Browser/server rendering shares scene geometry. A screenshot regression verifies that local theme artwork survives the actual PNG capture used by visual review.
- The final static artifact is 20,600,536 bytes, below the 20 MiB limit, with 194 relative links/module imports checked. The guide and app are checked at 390, 768, and 1440 pixels, including the project-subpath static demo.
- CodeGraph was refreshed after functional changes and checked for circular imports and affected callers. One independent adversarial review found a HIGH history-list memory issue: full snapshots were loaded merely to return titles. A covering summary index and projection fix it without changing stored decks or API responses. A red-to-green allocation test also verifies pre-upgrade databases, history order, restore, and delete.
- Public tracked text and reachable commit history are scanned for known private identifiers and credential patterns. This release check does not establish coverage of every possible secret format.

## Personal API keys

- Real loopback HTTP services and isolated SQLite databases exercised OpenAI, Gemini, Grok, Claude, OpenRouter with an explicit model, and a configured compatible host. Each mock handled credential checks, drafting, five outline requests, design and visual review. No live provider keys or billable calls were used.
- Chromium verified separate keys, switching providers, removal, reload, cancellation and JSON export. Both languages fit 320, 390, 768 and 1440 pixel viewports. The API checks include wrong-provider keys, escaped credential echoes, blocked destinations, rejection before quota and the original zero-price route.

## Company templates and AI support

- Import and lock a brand from the home page, then edit and export. The browser checks cover native theme extraction, review and cancel, original logo and master bytes, invalid templates and no upload on Pages. The generated OrgSlave POTX and editable PPTX round-trip all nine brand fields (three colors, one font, three point sizes, logo and background). LibreOffice rendered the eight-slide case and a fresh slide inheriting its master.
- The 48.4-second decision case, 12.8-second office short and 8.8-second FOLIO report contain 14 slides. Editing a copy preserves the takes with slide signatures. A missing clip yields a usable draft with no partial soundtrack.
- Gemini and Grok speech tests use a local HTTP provider fixture. They cover cost confirmation, the current section, filling gaps, key isolation and narrated export. No live cloud TTS was billed.
- A real-time Chromium playback test checked all 31 marks on all three decks, 14 embedded WAVs, editable chart workbooks and the AI tables. At 375, 390, 768 and 1440 CSS pixels, the home page, guide and editor fit their viewports. Playback is tested in Chromium. Office-file checks use XML and LibreOffice, without assuming desktop PowerPoint playback.
- The icon index fell from 716,840 to 171,459 bytes with identical entries. The lazy icon module in the static build went from 2,968,975 to 609,815 bytes. All 6,870 icons yielded identical SVGs in an offline Chromium check. Static icon loading uses the browser's gzip DecompressionStream.

## FOLIO report

- Using the real guide at 390, 768 and 1440 CSS pixels, the document fit each viewport. Chromium played the three tracks from local Kokoro renders, paused and resumed the first page, then advanced to pages two and three. Each embedded WAV matched the corresponding input byte for byte.
- A live edit moved the cover illustration one pixel left, changed the second-page value from 25% to 28%, then restored that slide to 25%. The illustration stayed put. The third slide and the brand were unchanged. The audience copy retained the brand in two slides.
- Both the standard and narrated downloads opened in LibreOffice. The standard deck retained a native workbook. In the marked export we checked the rendered chart positions against the two highlights after Office recalculated its axis. This run did not use Microsoft PowerPoint desktop or a live Google account.
- Hidden Word runs, ambiguous styles and hidden spreadsheet data have regression coverage. Real Writer and Calc fixtures supplied Chinese deadlines and quote values. The NotebookLM adapter runs against isolated account fixtures.

## Voice and timed ink

- The unpacked static build imported three downloaded WAVs at 390 px and exported all three unchanged with manual slide advance. Reimport checks every byte of the header and both size fields before reusing 16 kHz mono PCM. A Chromium test covers loud samples that previously changed by one quantization step.
- A one-minute 16 kHz mono 16-bit WAV with bounded sample values took 48.8 ms to import through Web Audio and 6.1 ms with the validated direct path on the same machine. These are medians of nine alternating runs after a warmup pair. Both paths produced the same output for this timing fixture. The measurement excludes microphone access, synthesis and export.

- Chromium recorded a simulated microphone, imported WAV files and retained both earlier and newly added ink. Reopening a saved recording preserved the WAV bytes. Concurrent changes and deletion in other tabs rejected stale writes. Tests also cover local and static export with speaker notes excluded, PNG/JPEG preservation, interrupted capture and a clean ordinary PPTX.
- A two-window test paused and resumed a prerecorded talk, checked the audience ink clock and advanced to the next slide. A separate three-slide local run used synthetic reference speech and real CPU inference. Three embedded tracks matched the three downloaded WAV files byte for byte. No human voice or speaker-similarity claim was involved.
- A timed PowerPoint fixture passed presentation XML schema checks. In a LibreOffice Impress slide show the observed intervals between three marks were 501 and 1,102 ms for targets of 500 and 1,100 ms. Four one-second intervals of captured virtual-sink audio correlated with the original synthetic WAV above 0.994. These are observations on this host. Desktop Microsoft PowerPoint was not available.
- To repeat the optional model check after [installation](../README.en.md#optional-local-speech-generation), install ffmpeg and eSpeak NG and run `SLIDES_TEST_ZIPVOICE_DIR="$HOME/.local/share/slides-helper/zipvoice" node --test test/voice-clone.test.js`. This uses synthetic speech. Baseline CI does not fetch model weights.

## Authoring and recovery

- With the same Chromium viewport (390 × 844, Chinese UI, fresh profile), the material page measured 2,248 CSS pixels tall at `465774a` and 1,624 after the changes. The primary outline action is in the first viewport. The app and guide fit at 375, 390, 768 and 1440 px.
- The range detector took 101.55 ms at `57b21a6` and 0.012 ms after the bounded scan. This measures just the detection step on Node 24. Input was `',x'.repeat(4000) + '\nheading'`. Both detectors returned false. Warm each once, then alternate order for nine pairs and compare medians. A browser test also pastes 32,008 characters, reloads and replaces the text.
- Aborting the first IndexedDB deck write left both the home and material drafts recoverable after reload. A new brief did not overwrite an earlier attachment draft. No API key was needed.
- In a browser on a static build, open the example, go to page two, edit the title in the preview, and download the draft. Re-import confirmed three pages, the new title, −10% and no speaker notes. LibreOffice also rendered a three-page PDF.
- Independent review identified blocking CSV detection and clearing notes before persistence. Both have regression tests.

## Editing, delivery and review audit

- Measured the UTF-8 length of `prepareWorkflowRequest(...).content` across 30 individual page reviews. It fell from **923,072 bytes** at `cda57c7` to **1,281 bytes** with the same page images and instruction. This measures model-bound text only. It excludes the image, system prompt, server-bound project, provider envelope and network overhead. The adopted deck used title `Library`, slides `Page 1` to `Page 30`, body `Visits across branches N` (zero-based), and 30 repetitions of `Private notes about this section. ` per slide. Each prompt was `Check clipping`. Each new payload contained exactly the expected one-based page and instruction.

- Clean archives progressed from 170 unit/API and 76 browser checks to 181/81, then 184/87. The final counts above include the two high-severity findings from independent review. A table starting with −40 retained the negative sign after editing a different cell. Numeric year labels survived chart edits. Layout repairs must retain visible text, metrics, repeated icons and photos, including numbers that resemble step labels.
- A real browser downloaded the [library example](../public/reading-room.json), imported it, selected pages 1–3 and produced a notes-free PowerPoint. Reimport recovered the table and values 25%, 12.5%, 0% and −10%. A separate static-only browser test read the embedded Excel worksheet, checked cell formats and rejected any API or external network request.
- LibreOffice rendered five stress slides, including a ten-row, six-column table and an all-zero chart. Calc reopened the extracted worksheets. A second four-page library example was visually checked with the same renderer. Desktop Microsoft PowerPoint was not tested.
- English mobile editor overflow at 375 px fell from 14 px to 0. Both languages fit at 375 and 390 px with audience and speaker export controls open.
- One isolated browser run used the ordinary app server and sent a synthetic test image and dummy key to the free provider. The request returned HTTP 401. AI browser suites now require a loopback fixture identity before submitting. The negative regression rejects both ordinary servers and non-loopback origins. The final verification used simulated providers.

## PowerPoint round trips

- The static browser worker and server produced matching slide XML and media on all 72 example pages. Interrupted exports release the worker and can be retried. Imported table edits survive SQLite, export and a second CPU render. Hidden tables and covered labels remain outside the editable layers. Design and translation tests preserve numeric signs in individual areas.
- The 30-slide, 480-icon workload in `node scripts/benchmark-pptx.mjs` compared the writer before icon reuse with the updated writer. Each of three runs used two warm-ups and nine alternating pairs. The median of the run medians fell from 176.85 to 149.04 ms. All 136 archive parts matched after normalizing timestamps.
- A cover and two Atlas sections shrank from 8,060,477 to 2,700,515 bytes after sharing repeated artwork. All three LibreOffice/Poppler renders were byte-identical. A separate 200-slide export used one original PNG and produced 3,255,989 bytes with a 180 MiB Node old-space limit.
- Two eight-way write races each returned one success and seven conflicts. A 200-slide deck survived a forced process stop and SQLite integrity checks. A separate shutdown during an active proof released the converter and exited in 1.38 seconds.

## Design, handoff and PowerPoint review

- Browser tests compare the same content across three visual proposals, choose a reference from six matches, edit photo captions and check all four photo placements. The static app and bilingual guide load at 390, 768 and 1440 px with decoded images, no horizontal overflow and no HTTP or script errors.
- A real export passes through LibreOffice and Poppler. The simulated vision service rejects page two, returns a revision and receives the newly rendered page. The check stops on unchanged output or after two repairs. Independent review identified two regressions now covered by tests. Neighboring speaker intents stay out of a single-page request. A browser check or speaker edit cannot clear an outstanding PowerPoint finding.
- The handoff test extracts an archive, runs the included Node.js editor, changes a slide by ID and renders a new archive through a local server. Page two changes while the untouched third JPEG stays byte-identical.
- In a separate 30-page test, preparing review context and processing simulated passing replies took **221.48 ms before and 101.92 ms after** at the median. The comparison recomputed reference matches per page or reused them for a pass. Two warm-up pairs preceded seven timed pairs with alternating order. Request texts and reports matched exactly. The measurement excludes Office conversion, network transfers and model inference.

## Studio and recovery checks

The browser suite now also covers revisiting an outline after slide design, restoring unfinished material without a provider key, editing a component through autosave and JSON export, selecting source images, cancelling theme changes and dragging an icon across the edge of a slide. The oversized recovery case interrupts the main database writer and reloads twice. It checks the latest edit and the number of saved decks. A 91-line editing case checks that the 40-point outline representation retains the last line. Two tabs edit shared material, complete an independent outline and reopen both diverging drafts. Another two-tab check exercises Undo and Redo after a conflict without reverting the original deck. The local history case selects two decks in rapid succession, restores the selected snapshot and checks that adding a version preserves the previous one.

The icon picker checks one extra result for pagination and clears old buttons when the query changes. Exact names and localized keywords rank before broad tags. The original catalog order remains available through the default search API. Across 56 keyword and library combinations, paging through ranked and default results returned the same IDs without duplicates.

These isolated measurements on a shared host used two warm-up pairs and eleven timed pairs, alternating execution order. Each row compares a change with its immediate baseline. Overlapping measurements must not be added together.

| Operation | Before, median | After, median | Output check |
| --- | ---: | ---: | --- |
| Create designs from a 30-page outline with 87 observations | 90.74 ms | 11.91 ms | Equal deck after normalizing generated version IDs and timestamps |
| Read 64 deck records alongside 64 unrelated 200,000-character histories | 47.4 ms | 3.2 ms | Identical ordered deck records |
| Switch between pages 6 and 22 in a 30-page outline, including layout | 18.2 ms | 6.5 ms | Same visible page, content, preview count and dimensions |
| Load the local library of 64 decks with ten saved revisions each | 123.8 ms | 6.8 ms | Same 64 cards and ten snapshots available on opening the selected deck |

The last row starts at the IndexedDB deck query and ends when template fetching begins on a migrated library. It excludes network transfer, first-time migration and rendering. The history fixtures had 20,000-character notes per snapshot. Switching pages left unsent model instructions intact. Model and NotebookLM checks used local substitutes.

## Reproduce

```sh
npm ci
npx playwright install chromium
npm run verify
npm audit
node scripts/benchmark.mjs
node scripts/benchmark-icons.mjs
node --expose-gc scripts/benchmark-history.mjs
```

Install LibreOffice, Poppler, CJK fonts, and eSpeak NG for CPU integration tests. CI installs these tools before verification. The optional NotebookLM package is not needed for the offline test fixtures. AI verification does not consume external API credits.

## Measured workloads

All three scripts warm each path three times, alternate nine samples per path, and assert identical results. These measurements were made on a busy shared host; they describe these workloads, not startup or whole-application speed.

| Workload | Previous median | Improved median | Output check |
| --- | ---: | ---: | --- |
| 96 icon searches across 12 English/Chinese queries, 6,870 icons | 145.58 ms | 26.23 ms | 1,950 deep-equal query/limit/offset/library combinations |
| List 60 decks containing 1,800 slides and substantial notes | 32.56 ms | 10.02 ms | All 60 summaries deep-equal |
| List 12 revisions of a 4,195,106-byte deck | 638.69 ms | 0.14 ms | Identical 912-byte history result |

Icon search reuses normalized searchable text. SQLite list queries project metadata without parsing every slide and note in JavaScript. The deck-query baseline ranged 20.95–38.74 ms; projection ranged 7.89–16.98 ms.

The history query uses SQLite's covering `history_summaries` index. Median JavaScript heap growth fell from 96,498,232 to 12,248 bytes; baseline time ranged 459.29–759.30 ms and indexed time 0.12–2.76 ms. Existing databases build the index once on opening, which reads historical JSON; subsequent history listing reads only summaries. This does not reduce snapshot storage size.
