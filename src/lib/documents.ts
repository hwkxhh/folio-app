import type { JSONContent } from "@tiptap/core";
import type { Db } from "./db";
import { EMPTY_DOC, parseContent, parseTitle } from "./content";
import { AppError, notFound } from "./errors";
import type { DocumentSummary, FullDocument, LinkRole, Presence, Role, Share, ShareRole, User } from "./types";

/**
 * Every read and write goes through this file, and each function takes the acting user.
 * Routes never touch the tables directly, so there is one place to get permissions right.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RANK: Record<Role, number> = { viewer: 1, editor: 2, owner: 3 };

// $1 is the user, or NULL for a visitor who isn't signed in. Visitors can only ever view.
const ROLE = `CASE
  WHEN d.owner_id = $1::text THEN 'owner'
  WHEN s.role = 'editor' OR (d.link_role = 'editor' AND $1::text IS NOT NULL) THEN 'editor'
  WHEN s.role = 'viewer' OR d.link_role <> 'none' THEN 'viewer'
END`;

const SUMMARY = `
  d.id, d.title, o.name AS "ownerName", u.name AS "updatedByName", d.updated_at AS "updatedAt",
  ${ROLE} AS role,
  (SELECT count(*)::int FROM shares x WHERE x.document_id = d.id) AS "sharedWith"
  FROM documents d
  JOIN users o ON o.id = d.owner_id
  JOIN users u ON u.id = d.updated_by
  LEFT JOIN shares s ON s.document_id = d.id AND s.user_id = $1::text`;

/** Stops the request unless this user has at least the needed role. */
async function requireRole(db: Db, userId: string, id: string, needed: Role): Promise<void> {
  if (!UUID.test(id)) throw notFound();
  const [row] = await db.query<{ role: Role | null }>(
    `SELECT ${ROLE} AS role
     FROM documents d LEFT JOIN shares s ON s.document_id = d.id AND s.user_id = $1::text
     WHERE d.id = $2`,
    [userId, id],
  );
  if (!row?.role) throw notFound();
  if (RANK[row.role] < RANK[needed]) {
    throw new AppError(
      403,
      "forbidden",
      needed === "owner" ? "Only the owner can do that." : "You can view this document but not edit it.",
    );
  }
}

export const listUsers = (db: Db) => db.query<User>("SELECT id, name, email FROM users ORDER BY name");

export async function findUser(db: Db, id: string): Promise<User | null> {
  const [user] = await db.query<User>("SELECT id, name, email FROM users WHERE id = $1", [id]);
  return user ?? null;
}

/** Owned and shared by name. Documents open to anyone with the link are not listed. */
export const listDocuments = (db: Db, userId: string) =>
  db.query<DocumentSummary>(
    `SELECT ${SUMMARY} WHERE d.owner_id = $1 OR s.user_id IS NOT NULL ORDER BY d.updated_at DESC`,
    [userId],
  );

export async function getDocument(db: Db, userId: string | null, id: string): Promise<FullDocument> {
  if (!UUID.test(id)) throw notFound();
  const [doc] = await db.query<FullDocument>(
    `SELECT d.content, d.version, d.owner_id AS "ownerId", d.link_role AS "linkRole", ${SUMMARY} WHERE d.id = $2`,
    [userId, id],
  );
  if (!doc?.role) throw notFound();
  return doc;
}

export async function createDocument(
  db: Db,
  userId: string,
  input: { title?: unknown; content?: unknown } = {},
): Promise<{ id: string }> {
  const title = input.title === undefined ? "Untitled document" : parseTitle(input.title);
  const content = input.content === undefined ? EMPTY_DOC : parseContent(input.content);
  const [doc] = await db.query<{ id: string }>(
    `INSERT INTO documents (owner_id, title, content, updated_by) VALUES ($1, $2, $3::jsonb, $1) RETURNING id`,
    [userId, title, JSON.stringify(content)],
  );
  return doc;
}

export async function renameDocument(db: Db, userId: string, id: string, input: unknown) {
  const title = parseTitle(input);
  await requireRole(db, userId, id, "editor");
  await db.query("UPDATE documents SET title = $2, updated_by = $3, updated_at = now() WHERE id = $1", [
    id,
    title,
    userId,
  ]);
  return { title };
}

/**
 * Saves only if nobody else saved since this editor loaded the document. The version check
 * is inside the UPDATE, so two saves arriving together cannot both win.
 */
export async function saveContent(db: Db, userId: string, id: string, input: unknown, baseVersion: unknown) {
  const valid = Number.isInteger(baseVersion) && Number(baseVersion) > 0 && Number(baseVersion) < 2 ** 31;
  if (!valid) throw new AppError(400, "invalid_version", "The document version is missing.");
  const content: JSONContent = parseContent(input);
  await requireRole(db, userId, id, "editor");

  const [saved] = await db.query<{ version: number }>(
    `UPDATE documents SET content = $3::jsonb, version = version + 1, updated_by = $4, updated_at = now()
     WHERE id = $1 AND version = $2 RETURNING version`,
    [id, baseVersion, JSON.stringify(content), userId],
  );
  if (saved) return saved;

  const latest = await getDocument(db, userId, id);
  throw new AppError(409, "conflict", `${latest.updatedByName} saved a newer version of this document.`);
}

export async function deleteDocument(db: Db, userId: string, id: string) {
  await requireRole(db, userId, id, "owner");
  await db.query("DELETE FROM documents WHERE id = $1", [id]);
}

export async function listShares(db: Db, userId: string, id: string): Promise<Share[]> {
  await requireRole(db, userId, id, "owner");
  return db.query<Share>(
    `SELECT u.id, u.name, u.email, s.role FROM shares s JOIN users u ON u.id = s.user_id
     WHERE s.document_id = $1 ORDER BY u.name`,
    [id],
  );
}

export async function shareDocument(db: Db, userId: string, id: string, targetId: unknown, role: unknown) {
  await requireRole(db, userId, id, "owner");
  if (role !== "viewer" && role !== "editor") throw new AppError(400, "invalid_role", "Choose viewer or editor.");
  if (targetId === userId) throw new AppError(400, "invalid_user", "You already own this document.");
  if (typeof targetId !== "string" || !(await findUser(db, targetId))) {
    throw new AppError(400, "invalid_user", "That person doesn't have an account.");
  }
  await db.query(
    `INSERT INTO shares (document_id, user_id, role) VALUES ($1, $2, $3)
     ON CONFLICT (document_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
    [id, targetId, role satisfies ShareRole],
  );
  return listShares(db, userId, id);
}

export async function unshareDocument(db: Db, userId: string, id: string, targetId: string) {
  await requireRole(db, userId, id, "owner");
  await db.query("DELETE FROM shares WHERE document_id = $1 AND user_id = $2", [id, targetId]);
  return listShares(db, userId, id);
}

export async function setLinkRole(db: Db, userId: string, id: string, input: unknown): Promise<{ linkRole: LinkRole }> {
  await requireRole(db, userId, id, "owner");
  if (input !== "none" && input !== "viewer" && input !== "editor") {
    throw new AppError(400, "invalid_role", "Choose what people with the link can do.");
  }
  await db.query("UPDATE documents SET link_role = $2 WHERE id = $1", [id, input]);
  return { linkRole: input };
}

/** Records that this person has the document open, and reports who else does and the latest version. */
export async function checkIn(db: Db, userId: string, id: string): Promise<Presence> {
  await requireRole(db, userId, id, "viewer");
  await db.query(
    `INSERT INTO presence (document_id, user_id) VALUES ($1, $2)
     ON CONFLICT (document_id, user_id) DO UPDATE SET seen_at = now()`,
    [id, userId],
  );
  const [people, [latest]] = await Promise.all([
    db.query<{ id: string; name: string }>(
      `SELECT u.id, u.name FROM presence p JOIN users u ON u.id = p.user_id
       WHERE p.document_id = $1 AND p.user_id <> $2 AND p.seen_at > now() - interval '15 seconds' ORDER BY u.name`,
      [id, userId],
    ),
    db.query<{ version: number; updatedByName: string }>(
      `SELECT d.version, u.name AS "updatedByName" FROM documents d JOIN users u ON u.id = d.updated_by WHERE d.id = $1`,
      [id],
    ),
  ]);
  if (!latest) throw notFound(); // deleted a moment ago
  return { people, ...latest };
}
