# Submission: Bishal Dahal

| Item | Where |
|---|---|
| Live site | https://folio-app-docs.vercel.app |
| Walkthrough video | TODO, also in `VIDEO.txt` |
| Source code | this folder (`src`, `tests`, `scripts`) |
| Setup instructions | `README.md` |
| Architecture note | `ARCHITECTURE.md` |
| Testing record | `TESTING.md` |
| AI workflow note | `AI_WORKFLOW.md` |
| Files to try importing | `samples` |
| Screenshots | `screenshots` |

**Test accounts:** Asha (owns the sample), Ben (can edit it) and Chloe (can only view it). No passwords.

## Working

- Create, rename, edit, autosave, reopen and delete documents
- Bold, italic, underline, strikethrough, three heading sizes, lists, quotes and tables
- Ten fonts, text sizes, zoom and page breaks shown as separate sheets
- Import .docx, .pdf, .md and .txt files as new documents
- Export to Word, Markdown and PDF (PDF uses the print window)
- Owner, editor and viewer roles, checked on the server
- Link sharing: anyone can read, and signed-in people can edit if the owner allows it
- See who else has the document open, and receive their saved changes within a few seconds
- A sidebar with the account's other documents
- A warning instead of an overwrite when two people edit
- Light and dark themes, and a phone layout
- Ask this document: TODO confirm it works on the live site, or say it is local only

## Incomplete or simplified

- Accounts are simulated, so anyone can choose any of them.
- Changes by other people arrive when they save, not letter by letter.
- PDF import rebuilds text, headings and lists. Tables become plain lines, and pictures are skipped.
- Word import keeps structure and page breaks, but not fonts, pictures, headers or footers.
- Text longer than a page makes that sheet taller on screen. Word and PDF exports split it correctly.

## Next 2 to 4 hours

Real sign-in, version history, and automatic page splitting with page numbers.
