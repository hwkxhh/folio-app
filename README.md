# Folio

A small collaborative document editor: write formatted documents, import text files, and control who can read or edit.

- **Live site:** https://folio-app-docs.vercel.app
- **Demo accounts:** Asha, Ben and Chloe. There is no password; choose one on the sign-in page and switch from the round menu at the top right.

## Run it locally

You need Node.js 20.9 or newer. No database or API key is required.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Documents are stored in an embedded Postgres in `.data/`. Delete that folder to start again.

| Command | What it does |
|---|---|
| `npm test` | Unit and database tests (see `TESTING.md`) |
| `npm run typecheck` | TypeScript check |
| `npm run smoke -- <url>` | Checks sign-in, saving, sharing and import on a running copy |

## Try sharing in two minutes

1. Sign in as **Asha** and open "Launch plan".
2. Switch to **Chloe**. The document is under "Shared with you", and she can only read it.
3. Open it as **Ben** in a private window and as Asha in a normal one. Edit as Ben, then as Asha without refreshing. If both type at the same moment, the second person is warned instead of overwriting the first. Otherwise each sees the other's saved changes within a few seconds.
4. As Asha, open **Share**, set "Anyone with the link" to "Can edit when signed in", and open the link in a private window.

## Supported files

| Type | Limit | What is kept |
|---|---|---|
| .docx | 4 MB | Headings, bold and similar, lists, tables, links, page breaks. Not fonts, pictures, headers or footers |
| .pdf | 4 MB, 100 pages | Text, headings, lists, and a break between pages. Tables become lines, and scans have no text to read |
| .md | 500 KB | Headings, lists, links and tables. HTML stays as visible text, except `<br>` and `<u>` |
| .txt | 500 KB | Text and line breaks |

Each file becomes a new document. Markdown has no pages, so those files show no page breaks unless they contain `<!-- pagebreak -->`.

## Export

Anyone who can read a document can export it as **Word (.docx)** or **Markdown (.md)**. **PDF** uses the browser's print window, so choose "Save as PDF" there. Fonts and sizes are kept in Word and PDF, but Markdown has no way to store them.

## Ask this document (optional)

Copy `.env.example` to `.env.local` and set `AI_PROVIDER`:

- `opencode` uses the [opencode](https://opencode.ai) command-line tool on your computer. Local only.
- `http` uses any OpenAI-compatible API through `AI_BASE_URL`, `AI_API_KEY` and `AI_MODEL`.
- `off` or empty hides the feature. Everything else still works.

Document text is sent to the chosen AI model, and the panel names that model.

## Deploy (Vercel and Neon)

1. Create a Neon project and copy its pooled connection string.
2. Import the repository in Vercel.
3. Set `DATABASE_URL` and `SESSION_SECRET` (a long random string), plus the AI settings if wanted.
4. Deploy, then run `npm run smoke -- https://folio-app-docs.vercel.app`.

Tables and demo accounts are created on the first request.
