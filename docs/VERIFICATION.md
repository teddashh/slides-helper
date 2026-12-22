# Verification record

Verified locally on 2026-12-22 with Node.js 24, Chromium, LibreOffice, and Poppler.

- 28 unit and HTTP integration tests passed, zero skipped. Coverage includes SQLite persistence, conflicts, history rollback, CPU PowerPoint roundtrips, process cleanup, malformed archives, input budgets, free-only generation, quota persistence, cancellation, and local mock-provider requests.
- 13 Chromium tests passed in 58.6 seconds. Coverage includes create/edit/export/present, audience privacy, drawing replay, version restore, image import, AI create/revise/cancel/error, cross-tab draft conflicts, and oversized-edit rejection followed by reload.
- ESLint and TypeScript checkJS reported zero errors across runtime JavaScript.
- Dependency audit reported zero known vulnerabilities.
- Desktop/tablet/mobile layouts were checked at 1440, 768, and 390 pixels. No horizontal page overflow. The static demo was exercised beneath `/dist/` to verify project Pages paths.
- Static artifact including the guide page was 14,506,695 bytes, below the 20 MiB build limit. The build script prints the current exact size and validates local links and module imports.
- CodeGraph found no circular imports. One independent adversarial review found an oversized browser-draft persistence defect. The fix and a red-to-green reload regression are included.
- Public tracked text and reachable commit history were checked for project-specific private identifiers and credentials. Original artwork was inspected visually. This is a release check, not a guarantee against every possible secret format.

## Reproduce

```sh
npm ci
npx playwright install chromium
npm run verify
npm audit
node scripts/benchmark.mjs
```

Install LibreOffice and Poppler before running the CPU visual tests. CI installs those tools and the browser before verification. AI tests use a real local HTTP mock; no external model request or paid quota was used.

## Library query measurement

The benchmark stores 60 decks with 30 slides each and substantial speaker notes. It compares the previous JavaScript whole-deck parsing query with SQLite metadata projection. It warms both paths three times, alternates nine samples per path, and checks deep equality of the outputs.

| Run | Previous median / range | Projection median / range |
| --- | --- | --- |
| First recorded run | 11.61 ms / 10.30–13.25 ms | 4.18 ms / 3.56–4.42 ms |
| Later, busy shared host | 45.06 ms / 24.46–74.86 ms | 11.50 ms / 9.48–24.61 ms |

Both runs returned 60 identical summaries without errors. Projection avoids transferring and parsing the slide and note payload in JavaScript. This is a database-query microbenchmark on a shared four-core host, not an end-to-end presentation speed claim.
