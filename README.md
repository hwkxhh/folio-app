# Folio

**A small collaborative document editor.** Write formatted documents, import files, share them with clear roles, and never lose work when two people edit at once.

[**Open the live app**](https://folio-app-docs.vercel.app) · [Architecture note](ARCHITECTURE.md) · [Testing record](TESTING.md) · [AI workflow note](AI_WORKFLOW.md)

![Folio in use: writing a plan, sharing it, two people editing together, and the warning that protects both versions](docs/demo.gif)

**Demo accounts:** Asha, Ben and Chloe. There is no password. Choose one on the sign-in page, and switch from the round menu at the top right.

## Contents

- [What it does](#what-it-does)
- [Try it in three minutes](#try-it-in-three-minutes)
- [Run it locally](#run-it-locally)
- [System architecture](#system-architecture)
- [How saving protects work](#how-saving-protects-work)
- [Who can do what](#who-can-do-what)
- [Data model](#data-model)
- [Files in and out](#files-in-and-out)
- [Ask this document](#ask-this-document)
- [Tests](#tests)
- [Deploy](#deploy)
- [Known limits and next steps](#known-limits-and-next-steps)

## What it does

| Area | Features |
|---|---|
| Writing | Headings, bold, italic, underline, strikethrough, lists, quotes, tables, 10 fonts, text sizes, page breaks, zoom |
| Saving | Autosave, retry after a lost connection, and a warning instead of an overwrite |
| Sharing | Owner, editor and viewer roles, and access for anyone with the link |
| Working together | See who else has the document open, and receive their saved changes within a few seconds |
| Files | Import Word, PDF, Markdown and text. Export to Word, Markdown and PDF |
| AI | Ask a question about the open document, with a checked quote. Local by default |
| Comfort | Light and dark themes, a document sidebar, and a phone layout |

## Try it in three minutes

1. Sign in as **Asha** and open "Launch plan". Change something, then refresh the page.
2. Open the same document as **Ben** in a private window. Each person sees that the other is there.
3. Type a sentence as Ben. It appears for Asha a few seconds after it saves.
4. Type in both windows at the same moment. The second person gets a warning and can keep their text as a copy.
5. Switch to **Chloe**. The document is under "Shared with you", and she can only read it.
6. As Asha, open **Share** and set "Anyone with the link" to "Can edit when signed in". Open the link in a private window.
7. On the Documents page, import a file from [`samples`](samples), then try **Export**.

## Run it locally

You need Node.js 20.9 or newer. No database, account or API key is required.

```bash
git clone https://github.com/hwkxhh/folio-app.git
cd folio-app
npm install
npm run dev
```

Open http://localhost:3000. On Windows you can double-click `start.bat` instead.

Documents are kept in an embedded Postgres in the `.data` folder. Delete that folder to start again.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app for development |
| `npm run build`, then `npm start` | Runs the production version |
| `npm test` | Runs 47 unit and database tests |
| `npm run typecheck` | Checks the TypeScript types |
| `npm run format` | Applies the code style |
| `npm run smoke -- <url>` | Checks sign-in, saving, sharing, import and export on a running copy |

## System architecture

![Requests go from the browser to API routes, then through one permission layer to Postgres. Import, export and the AI assistant use the same layer.](docs/architecture.svg)

**The main idea:** only one file, [`src/lib/documents.ts`](src/lib/documents.ts), reads or writes documents. Each function takes the person who is asking, so permissions are decided in one place. A route can't forget the check.

| Part | Choice | Why |
|---|---|---|
| App | Next.js and TypeScript | Pages and API in one project, with one deployment |
| Editor | TipTap | Dependable formatting, and a document format the server can check |
| Database | Postgres on Neon | Vercel's disk is temporary, so a local file would lose documents |
| Local database | PGlite | Real Postgres inside the app, so there is nothing to install |
| Hosting | Vercel | Every push to `main` updates the live site |

<details>
<summary><b>Where things are in the code</b></summary>

```
src/
  app/                  pages and API routes
    api/documents/      create, save, share, export, presence, ask
    api/import/         file upload
    d/[id]/             the editor page
  components/           the interface
    Workspace.tsx       puts the editor page together
    useAutosave.ts      saving, retrying and conflicts
    useSharedUpdates.ts who is here, and their changes
  lib/
    documents.ts        permissions and every document query
    content.ts          the rules for a valid document
    ai/                 the prompt, the quote check and the model connection
    export/             Word and Markdown
    import*.ts          Word, PDF, Markdown and text
tests/                  47 tests
samples/                files to try importing
scripts/smoke.mjs       checks a running site
```

</details>

## How saving protects work

Every document has a version number. A save names the version it started from, and the database accepts it only if that is still the latest one.

```mermaid
sequenceDiagram
    participant A as Asha
    participant S as Server
    participant B as Ben
    A->>S: Open document
    S-->>A: Version 4
    B->>S: Open document
    S-->>B: Version 4
    B->>S: Save, based on version 4
    S-->>B: Saved as version 5
    A->>S: Save, based on version 4
    S-->>A: Refused: Ben saved a newer version
    Note over A: Her text stays on screen.<br/>She can keep it as a copy or load Ben's.
```

The version check is part of the database update itself, so two saves that arrive together can't both win. A [test](tests/access.test.ts) sends two at once to prove it.

If Asha has nothing unsaved, Ben's changes simply appear in her window. The app asks for news every 4 seconds, and stops while a tab is hidden or unused.

## Who can do what

| | Owner | Editor | Viewer | Signed in, with the link | Visitor, with the link |
|---|---|---|---|---|---|
| Read | Yes | Yes | Yes | If the owner allows it | If the owner allows it |
| Export, ask the AI | Yes | Yes | Yes | If the owner allows it | No |
| Edit, rename | Yes | Yes | No | If the owner allows it | No |
| Share, delete | Yes | No | No | No | No |

The server checks every request. Someone without access gets "not found" rather than "not allowed", so nobody can discover which documents exist.

## Data model

```mermaid
erDiagram
    USERS ||--o{ DOCUMENTS : owns
    USERS ||--o{ SHARES : "is given"
    DOCUMENTS ||--o{ SHARES : "is shared through"
    DOCUMENTS ||--o{ PRESENCE : "is open for"
    USERS ||--o{ PRESENCE : has
    USERS ||--o{ AI_REQUESTS : makes

    USERS {
        text id PK
        text name
        text email
    }
    DOCUMENTS {
        uuid id PK
        text owner_id FK
        text title
        jsonb content
        int version
        text link_role
        text updated_by FK
    }
    SHARES {
        uuid document_id PK
        text user_id PK
        text role
    }
    PRESENCE {
        uuid document_id PK
        text user_id PK
        timestamptz seen_at
    }
    AI_REQUESTS {
        text user_id FK
        timestamptz created_at
    }
```

Tables and demo accounts are created on the first request.

## Files in and out

| Import | Limit | What is kept |
|---|---|---|
| .docx | 4 MB | Headings, bold and similar, lists, tables, links and page breaks. Not colours, fonts, pictures, column widths or headers |
| .pdf | 4 MB, 100 pages | Text, headings, lists, and a break between pages. Tables become lines, and scans can't be read |
| .md | 500 KB | Headings, lists, links and tables. HTML stays as visible text, except `<br>` and `<u>` |
| .txt | 500 KB | Text and line breaks, in UTF-8 or Windows "Unicode" |

Each file becomes a new document. Imported files are never shown as raw HTML, so a file can't run a script. Markdown has no pages, so it shows page breaks only where it contains `<!-- pagebreak -->`.

**Export:** Word and Markdown download directly. PDF uses the browser's print window, so choose "Save as PDF" there.

## Ask this document

This feature is optional, and it is switched off on the live site. To use it locally, copy `.env.example` to `.env.local` and set `AI_PROVIDER`:

| Value | What it uses |
|---|---|
| `opencode` | The [opencode](https://opencode.ai) command-line tool on your computer. No API key |
| `http` | Any OpenAI-compatible API, through `AI_BASE_URL`, `AI_API_KEY` and `AI_MODEL` |
| `off` or empty | Nothing. The button is hidden, and everything else works |

A document can contain text written to trick the AI, so the app assumes the AI can be fooled and limits what that could do:

- The AI has no tools. It can't edit, share or delete anything.
- The document is marked as untrusted and sits between random markers.
- A quote is shown only if the app's own code finds it in the document.
- Requests are limited for each account and for the whole site.

Try it with [`samples/hidden-instructions.md`](samples/hidden-instructions.md). Document text is sent to the chosen model, and the panel names that model.

## Tests

```bash
npm test
```

The 47 tests focus on what would hurt most if it broke: people reaching documents they shouldn't, saves overwriting each other, damaged or hostile files, and the AI limits. The live site also passed 25 checks. [TESTING.md](TESTING.md) lists each problem found and how it was fixed.

## Deploy

1. Create a [Neon](https://neon.tech) project and copy its pooled connection string.
2. Import the repository in [Vercel](https://vercel.com).
3. Set the environment variables below and deploy.
4. Run `npm run smoke -- https://your-site.vercel.app`.

| Variable | Needed | What it is |
|---|---|---|
| `DATABASE_URL` | Yes | The Neon connection string |
| `SESSION_SECRET` | Yes | A long random string that signs the login cookie |
| `AI_PROVIDER` and the other `AI_` values | No | See [Ask this document](#ask-this-document) |

## Known limits and next steps

- Accounts are simulated, so anyone can choose any of them.
- Changes from other people arrive when they save, not letter by letter.
- Importing a styled Word file and exporting it again loses its styling.
- Long text makes a sheet taller on screen instead of starting a new one. Word and PDF exports split it correctly.

**Next:** keep the full styling of Word files, then add real sign-in, version history, and automatic page splitting with page numbers.
