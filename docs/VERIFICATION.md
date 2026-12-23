# Verification record

Verified 2026-12-23 using Node.js 24, Chromium, LibreOffice, Poppler, and eSpeak NG. Tests use real local HTTP servers and SQLite; external model and NotebookLM responses are simulated.

- **97 unit/API tests and 42 Chromium tests passed**, zero failures or skips. ESLint and TypeScript checkJS reported zero errors. Dependency audit reported zero known vulnerabilities.
- All twelve static templates completed review, approval and private practice at 390, 768 and 1440 px. A two-tab test blocks an IndexedDB write during an immediate reload and verifies the recovered draft. Tests also cover silent draft preview, direct page correction, approval after reload, private practice isolation and the omission of scripts from audience messages.
- Acceptance covers material → competing outlines → editable plans → design → review → versions → bilingual editions → finalization → presentation. Additional paths cover existing rich-deck adoption, structural edit reconciliation, required sources, component replacement, icon copy/paste, all AI stages, single-slide export, talk/demo scripts, and WAV playback/download.
- CPU tests exercise actual LibreOffice/Poppler conversions, disconnect cancellation and child reaping, malformed archives, input/output limits, and three consecutive cancelled PDF subprocesses. SQLite tests cover conflicts, revision history, and isolation. Browser tests cover cross-tab drafts, oversized edits followed by reload, audience privacy, and drawing replay.
- NotebookLM tests cover owner-scoped credentials, imports, task generation/polling/resumption/cancellation, global process admission and transient retry. The installed `notebooklm-py` 0.8.7 API and CLI were inspected; a real Python adapter ran against an offline fake package. No real Google session was used.
- All 6,870 catalog icons passed native-vector conversion validation. All 72 example slides passed layout-bounds checks. A real LibreOffice-rendered PPTX, twelve-theme content contact sheet, icon picker, workflow editor, and mobile NotebookLM panel were inspected.
- Browser/server rendering shares scene geometry. A screenshot regression verifies that local theme artwork survives the actual PNG capture used by visual review.
- The final static artifact is 18,772,371 bytes, below the 20 MiB limit, with 39 relative links/module imports checked. The guide and app are checked at 390, 768, and 1440 pixels, including the project-subpath static demo.
- CodeGraph was refreshed after functional changes and checked for circular imports and affected callers. One independent adversarial review found a HIGH history-list memory issue: full snapshots were loaded merely to return titles. A covering summary index and projection fix it without changing stored decks or API responses. A red-to-green allocation test also verifies pre-upgrade databases, history order, restore, and delete.
- Public tracked text and reachable commit history are scanned for known private identifiers and credential patterns. This release check does not establish coverage of every possible secret format.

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
| 96 icon searches across 12 English/Chinese queries, 6,870 icons | 1,593.25 ms | 292.66 ms | 1,950 deep-equal query/limit/offset/library combinations |
| List 60 decks containing 1,800 slides and substantial notes | 32.56 ms | 10.02 ms | All 60 summaries deep-equal |
| List 12 revisions of a 4,195,106-byte deck | 638.69 ms | 0.14 ms | Identical 912-byte history result |

Icon search reuses normalized searchable text. SQLite list queries project metadata without parsing every slide and note in JavaScript. The deck-query baseline ranged 20.95–38.74 ms; projection ranged 7.89–16.98 ms.

The history query uses SQLite's covering `history_summaries` index. Median JavaScript heap growth fell from 96,498,232 to 12,248 bytes; baseline time ranged 459.29–759.30 ms and indexed time 0.12–2.76 ms. Existing databases build the index once on opening, which reads historical JSON; subsequent history listing reads only summaries. This does not reduce snapshot storage size.
