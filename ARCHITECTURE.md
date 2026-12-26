# Architecture note

```
Browser (React, TipTap editor, autosave)
   |  JSON over HTTP
API routes          sign-in check, error format
   |
lib/documents.ts    every permission check and every document query
   |
Postgres            Neon in production, embedded PGlite locally
```

"Ask this document" is a side path: route, then the same permission check, then an AI provider (`opencode` locally, or an HTTP API).

## What I prioritised

1. **Permissions in one place.** Routes never query documents directly. Each function takes the acting user. People without access get "not found", so document ids can't be probed.
2. **Not losing work.** Every save names the version it started from, and the database update succeeds only if that version is still current. A stale save gets a warning and can be kept as a copy. Network failures retry.
3. **Untrusted input.** The server checks content against the editor's own schema. Markdown is converted from parser tokens and never rendered as HTML, so an imported file can't run a script.
4. **Easy review.** No setup locally, one-click accounts, and a smoke test that also runs against the live site.

## Key decisions

| Decision | Why | Cost |
|---|---|---|
| Version check instead of live collaboration | Prevents silent data loss in a fraction of the time | Two people can't type in the same document together |
| Documents stored as JSON | Keeps formatting exactly and can be validated | Not directly searchable as text |
| Seeded accounts with a signed cookie | Reviewers can test sharing in seconds | Not real authentication: anyone can choose any account |
| PDF through the browser's print window | Good output with no extra service or large library | One extra step for the user |
| Postgres rather than SQLite | Vercel's disk is temporary | Production needs a database URL |

## AI safety

An imported document may contain instructions aimed at the AI, so I assume the model can be fooled and limit what that can do.

- The model has no tools. Its reply is only displayed, so it can't edit or share anything.
- The document sits between random markers and is described to the model as untrusted.
- A supporting quote is shown only if our code finds it in the document.
- Requests are limited per account and for the whole site.

A hidden instruction could still produce a misleading **answer**. A verified quote proves the text exists, not that the answer is right.

## Left out on purpose

Live cursors, comments, version history, .docx import, passwords and email invitations.

## Next 2 to 4 hours

1. Real sign-in, and sharing by email address
2. Version history, which the version number already prepares for
3. A notice when someone else changes a document you have open
4. Browser tests in CI
