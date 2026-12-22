# API reference

The standalone server accepts loopback hosts and same-origin requests. It is not a public multi-user server. `createApp({embedded:true})` is an integration API; its caller must authenticate every request and provide a separate database and browser namespace per account.

## Deck model

```json
{"schemaVersion":1,"id":"example","title":"My presentation","theme":"editorial","revision":0,"slides":[{"id":"slide-1","layout":"title","title":"A clear idea","body":"One takeaway","notes":"Speaker notes","duration":60,"drawings":[]}]}
```

Layouts: `title`, `bullets`, `split`, `quote`, `section`. A slide can include a PNG/JPEG `image` data URL for visual imports. Drawings contain `color`, `width`, and normalized `points` with `x`, `y`, and elapsed `t` milliseconds. See `core/deck.js` for exact limits.

## Routes

| Method | Route | Result |
| --- | --- | --- |
| GET | `/api/health` | Storage, GPU-free status, CPU visual-import availability |
| GET | `/api/decks` | `{decks:[{id,title,theme,revision,slideCount,updatedAt}]}` |
| POST | `/api/decks` | Create deck; server assigns revision 1 |
| GET | `/api/decks/:id` | Full deck |
| PUT | `/api/decks/:id` | Submit full deck with current revision; stale writes return 409 |
| DELETE | `/api/decks/:id?revision=N` | Delete only the expected revision |
| GET | `/api/decks/:id/history` | Latest 50 saved revisions |
| POST | `/api/decks/:id/restore` | `{revision,targetRevision}` creates a new current revision |
| POST | `/api/export/pptx` | Deck JSON to PowerPoint binary |
| POST | `/api/import/pptx?mode=text` | Raw PPTX to editable text deck |
| POST | `/api/import/pptx?mode=visual` | Raw PPTX to CPU-rendered images and notes |
| GET | `/api/generation/status` | `{limit,used,remaining,active,resetAt,model}` |
| POST | `/api/generate` | JSON `{prompt,apiKey,deck?,theme?}`; SSE `status`, `complete`, `error` |

JSON writes use `Content-Type: application/json`. Upload PPTX as the raw body. The completed AI event contains `{deck,quota}`. The existing deck is not automatically persisted by generation. Closing the stream cancels generation. The API rejects custom model, endpoint, and provider settings.

## Markdown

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

```mermaid
flowchart LR
  A[Template / Markdown / PPTX] --> B[Validated deck]
  B --> C[Editor and version history]
  C --> D[Rehearsal and speaker notes]
  D --> E[Audience window]
  C --> F[PPTX / JSON / print PDF]
  C --> G[Optional free AI revision]
  G --> B
```
