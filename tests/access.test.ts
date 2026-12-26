import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type Db } from "@/lib/db";
import * as docs from "@/lib/documents";

const text = (value: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: value }] }],
});

let db: Db;
let id: string;

beforeAll(async () => {
  db = await createTestDb();
  ({ id } = await docs.createDocument(db, "asha", { title: "Private plan", content: text("first") }));
});

describe("document access", () => {
  it("hides a document from people it isn't shared with", async () => {
    const outsider = [
      docs.getDocument(db, "ben", id),
      docs.saveContent(db, "ben", id, text("hacked"), 1),
      docs.renameDocument(db, "ben", id, "hacked"),
      docs.shareDocument(db, "ben", id, "ben", "editor"),
      docs.listShares(db, "ben", id),
      docs.deleteDocument(db, "ben", id),
    ];
    for (const attempt of outsider) await expect(attempt).rejects.toMatchObject({ status: 404 });
    expect((await docs.listDocuments(db, "ben")).map((d) => d.id)).not.toContain(id);
  });

  it("lets a viewer read but not change, share or delete", async () => {
    await docs.shareDocument(db, "asha", id, "chloe", "viewer");
    expect(await docs.getDocument(db, "chloe", id)).toMatchObject({ role: "viewer", ownerName: "Asha Karki" });
    for (const attempt of [
      docs.saveContent(db, "chloe", id, text("changed"), 1),
      docs.renameDocument(db, "chloe", id, "changed"),
      docs.shareDocument(db, "chloe", id, "ben", "editor"),
      docs.deleteDocument(db, "chloe", id),
    ]) {
      await expect(attempt).rejects.toMatchObject({ status: 403 });
    }
  });

  it("lets an editor change text but not manage sharing or delete", async () => {
    await docs.shareDocument(db, "asha", id, "ben", "editor");
    await expect(docs.saveContent(db, "ben", id, text("from ben"), 1)).resolves.toEqual({ version: 2 });
    await expect(docs.shareDocument(db, "ben", id, "chloe", "editor")).rejects.toMatchObject({ status: 403 });
    await expect(docs.deleteDocument(db, "ben", id)).rejects.toMatchObject({ status: 403 });
  });

  it("refuses a stale save instead of overwriting newer work", async () => {
    await expect(docs.saveContent(db, "asha", id, text("old tab"), 1)).rejects.toMatchObject({ status: 409 });
    expect((await docs.getDocument(db, "asha", id)).content).toEqual(text("from ben"));
  });

  it("lets only one of two simultaneous saves win", async () => {
    const results = await Promise.allSettled([
      docs.saveContent(db, "asha", id, text("a"), 2),
      docs.saveContent(db, "ben", id, text("b"), 2),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("cuts off access as soon as sharing is removed", async () => {
    await docs.unshareDocument(db, "asha", id, "ben");
    await expect(docs.getDocument(db, "ben", id)).rejects.toMatchObject({ status: 404 });
  });
});

describe("link access", () => {
  const status = (attempt: Promise<unknown>) =>
    attempt.then(
      () => 200,
      (error) => error.status,
    );

  it("follows the owner's choice for visitors and signed-in people", async () => {
    const doc = (await docs.createDocument(db, "asha", { content: text("open") })).id;
    const access = async () => ({
      visitor: (await docs.getDocument(db, null, doc).catch(() => null))?.role,
      signedIn: (await docs.getDocument(db, "ben", doc).catch(() => null))?.role,
    });

    expect(await access()).toEqual({ visitor: undefined, signedIn: undefined });
    await docs.setLinkRole(db, "asha", doc, "viewer");
    expect(await access()).toEqual({ visitor: "viewer", signedIn: "viewer" });
    expect(await status(docs.saveContent(db, "ben", doc, text("x"), 1))).toBe(403);
    await docs.setLinkRole(db, "asha", doc, "editor");
    expect(await access()).toEqual({ visitor: "viewer", signedIn: "editor" });
    expect(await status(docs.saveContent(db, "ben", doc, text("x"), 1))).toBe(200);
    // The link never lets anyone manage the document.
    expect(await status(docs.setLinkRole(db, "ben", doc, "none"))).toBe(403);
    expect(await status(docs.deleteDocument(db, "ben", doc))).toBe(403);
    expect((await docs.listDocuments(db, "ben")).map((d) => d.id)).not.toContain(doc);

    await docs.setLinkRole(db, "asha", doc, "none");
    expect(await access()).toEqual({ visitor: undefined, signedIn: undefined });
  });

  it("doesn't reduce what someone was given by name", async () => {
    const doc = (await docs.createDocument(db, "asha")).id;
    await docs.shareDocument(db, "asha", doc, "ben", "editor");
    await docs.setLinkRole(db, "asha", doc, "viewer");
    expect((await docs.getDocument(db, "ben", doc)).role).toBe("editor");
  });

  it("shows who else is here only to people with access", async () => {
    const doc = (await docs.createDocument(db, "asha")).id;
    expect(await status(docs.checkIn(db, "ben", doc))).toBe(404);
    await docs.shareDocument(db, "asha", doc, "ben", "viewer");
    await docs.checkIn(db, "ben", doc);
    expect(await docs.checkIn(db, "asha", doc)).toMatchObject({ people: [{ id: "ben" }], version: 1 });
    await db.query("UPDATE presence SET seen_at = now() - interval '1 minute' WHERE document_id = $1", [doc]);
    expect((await docs.checkIn(db, "asha", doc)).people).toEqual([]);
  });
});
