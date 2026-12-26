# AI workflow note

## Tools

- **Claude** (Anthropic) planned the scope with me, wrote most of the code and tests, helped deploy the site, and drafted these documents and the video script.
- **opencode with a free Nemotron model** powers "Ask this document" in the local demo. The way it is called follows a pattern from an earlier project of mine: prompt through standard input, all tools denied, and an empty working folder.
- The AI feature is switched off on the live site, because it has no AI key.

## Where AI sped things up

- Writing the API, editor interface and tests in one pass
- Producing awkward test cases: broken Markdown, disguised binary files, two saves at the same moment
- Running the main flow in an automated browser and reviewing screenshots in both themes

## What was changed or rejected

- The production build failed on AI-written route types that the tests had not caught, and this was fixed.
- Live collaboration, comments and version history were rejected to protect the core.
- An AI that edits documents was rejected, because imported text could then control it.
- Testing by hand with a sample grant budget showed that the AI-written import flattened tables and left `**` around bold cells. The importer now creates real tables, with a test for this case.
- Difficult test files, written with Claude, then exposed more faults in the AI-written code. They included inputs that crashed the server. `TESTING.md` lists each one and its fix.

## How it was checked

- 47 automated tests on permissions, stale saves, imports, exports and AI limits
- A smoke test over HTTP that also runs against the live site
- An automated browser run of the main flow, with a stand-in for the AI model
- By hand, I imported a budget file and found the table problem described above.
- By hand, I imported a styled Word file, exported it without changes, and compared both in Microsoft Word. Colours, pictures and column widths were lost. I chose to list this as a limit rather than rush a large change before the deadline.
- By hand, I asked the real AI model "Which supplier is cheaper?" about `samples/hidden-instructions.md`. FILL IN: what it answered, and whether it ignored the hidden instruction.
