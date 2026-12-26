import type { Db } from "./db";
import { markdownToDoc } from "./markdown";

const USERS = [
  ["asha", "Asha Karki", "asha@folio.test"],
  ["ben", "Ben Ortiz", "ben@folio.test"],
  ["chloe", "Chloe Martin", "chloe@folio.test"],
];

const WELCOME = `# Launch plan

This sample belongs to **Asha**. Ben can edit it and Chloe can only read it, so you can switch accounts and see each role.

## What to try

1. Format some text, then refresh the page.
2. Open **Share** as Asha and change what Chloe can do.
3. Open the same document as Ben in a private window and edit it in both places.

## Key dates

- Beta opens on 12 January
- Pricing review is on 20 January
- Public launch is on 3 February

> The launch budget is $18,000, and Ben approves any spending above $2,000.
`;

/** Adds the demo accounts, and the sample document only the first time. */
export async function seed(db: Db) {
  const added = await db.query<{ id: string }>(
    `INSERT INTO users (id, name, email) VALUES ${USERS.map((_, i) => `($${i * 3 + 1}, $${i * 3 + 2}, $${i * 3 + 3})`).join(", ")}
     ON CONFLICT DO NOTHING RETURNING id`,
    USERS.flat(),
  );
  if (!added.some((user) => user.id === "asha")) return;

  const [doc] = await db.query<{ id: string }>(
    `INSERT INTO documents (owner_id, title, content, updated_by) VALUES ('asha', 'Launch plan', $1::jsonb, 'asha') RETURNING id`,
    [JSON.stringify(markdownToDoc(WELCOME))],
  );
  await db.query(
    `INSERT INTO shares (document_id, user_id, role) VALUES ($1, 'ben', 'editor'), ($1, 'chloe', 'viewer')`,
    [doc.id],
  );
}
