# Submission: Bishal Dahal

| Item | Where |
|---|---|
| Live site | https://folio-app-docs.vercel.app |
| Walkthrough video | FILL IN: video link (also in `VIDEO.txt`) |
| Source code | this folder (`src`, `tests`, `scripts`) |
| Setup instructions | `README.md` |
| Architecture note | `ARCHITECTURE.md` |
| Testing record | `TESTING.md` |
| AI workflow note | `AI_WORKFLOW.md` |
| Files to try importing | `samples` |
| Screenshots | `screenshots` |
| Demo GIF and architecture diagram | `docs` |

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
- Ask this document: works when the app runs locally. It is switched off on the live site, which has no AI key. The video shows it.

## Incomplete or simplified

- Accounts are simulated, so anyone can choose any of them.
- Changes by other people arrive when they save, not letter by letter.
- PDF import rebuilds text, headings and lists. Tables become plain lines, and pictures are skipped.
- Word import keeps the text, structure and page breaks, but not colours, fonts, pictures, column widths or headers. Exporting that file again uses Folio's own style, so it won't look identical to the original.
- Text longer than a page makes that sheet taller on screen. Word and PDF exports split it correctly.

## Next 2 to 4 hours

1. Keep the full styling of Word files through import and export
2. Real sign-in
3. Version history
4. Automatic page splitting, then page numbers
