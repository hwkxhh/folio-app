# Testing record

26 December 2026. The aim was to break the app with difficult files and check it against each requirement in the brief. Claude wrote and ran these tests. The table problem was found by hand, using a budget document.

## Test files

These are in `samples/`, so you can import them yourself.

| File | What it checks |
|---|---|
| `project-brief.md` | Nested lists, tasks, a table, links, a quote, code and file settings |
| `tricky-formatting.md` | Raw HTML, unsafe links, symbols, Nepali text, emoji and odd lists |
| `hidden-instructions.md` | Text that tries to take over the AI |
| `field-notes.txt` | Windows line endings, tabs, and symbols that must stay as typed |
| `vendor-notes.md`, `meeting-notes.txt` | Short everyday files |
| `two-pages.pdf` | PDF text, headings and a page break |

The tests also create bad files: a damaged PDF and Word file, an empty file, a binary renamed to .txt, one over 500 KB, and one with 20,000 nested quotes.

## Problems found and fixed

| # | Problem | Fix |
|---|---|---|
| 1 | Tables became plain lines and bold cells showed `**` | Tables are imported as real, editable tables |
| 2 | An invisible NUL character, or half an emoji, caused a server error, and autosave kept retrying | Replaced with the standard "unknown character" sign before saving |
| 3 | Thousands of nested quotes caused a server error | Refused with a clear message, at 100 levels |
| 4 | An impossible version number caused a server error | Refused as an invalid request |
| 5 | A 450 KB file was refused although the limit says 500 KB | The saved-document limit was raised to 3.5 MB |
| 6 | `&amp;` and `&copy;` appeared as codes | Shown as & and © |
| 7 | Finished and open tasks looked the same | Shown as ☑ and ☐ |
| 8 | `<br>` in a table cell appeared as text | Becomes a line break |
| 9 | Settings at the top of a file became a large heading | Kept as a code block |
| 10 | "Unicode" files from Windows Notepad were refused | Now read correctly |
| 11 | Lines such as "Donor: X" and "Amount: Y" ran together | Kept on separate lines |
| 12 | The phone header became too wide after Export was added | Labels are hidden on small screens |
| 13 | A new page break landed below the text typed next, and an extra one appeared at the end | The break goes before the cursor, and is no longer the editor's default block |
| 14 | PDF import joined short separate lines, and removed real hyphens ("low-income") | It now checks whether a line ended early, and keeps hyphens |

## Requirements checked

| Requirement | Result |
|---|---|
| Create, rename, edit, save and reopen | Pass |
| Bold, italic, underline, headings and lists, kept after refresh | Pass |
| File import, with limits stated in the app and README | Pass |
| Owner, granting access, owned and shared lists | Pass |
| Viewers can't edit, and outsiders can't open, export or ask | Pass |
| Access removed or reduced while the document is open | Pass: saving stops and the text can be kept as a copy |
| Two people edit the same document | Pass: saved changes arrive in seconds; if both type at once, a warning, and both versions are kept |
| Link sharing | Pass: visitors can only read, signed-in people get the owner's choice, and turning it off works at once |
| Undo after receiving someone else's changes | Pass: it doesn't remove their work |
| Page breaks on screen, in PDF and in Word | Pass |
| Connection lost while typing | Pass: retries, then saves |
| Export to Word and Markdown | Pass: every sample exported; five of six return identical after re-import |
| PDF | Pass in Chromium, including from the dark theme |

The sixth file, `tricky-formatting.md`, comes back with the same text. The spaces beside some code are no longer bold.

## Known limits

- The AI feature was tested automatically with a stand-in model. FILL IN: what the real model answered for `hidden-instructions.md`.
- A file close to 500 KB with formatting on almost every word can still be too large to import. The app says so.
- Exported Word files were opened in LibreOffice and Microsoft Word. Importing a styled Word file and exporting it again loses its colours, fonts, pictures, column widths and header.
- The live site passed 25 checks in Chrome on 26 December: 14 on the core features, then 11 on fonts, page breaks, Word and PDF import, link sharing and presence. The AI feature is not switched on there.

## Run the tests

`npm test` runs 47 tests. `npm run smoke` checks a running copy over HTTP.
