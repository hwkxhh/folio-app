import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type Db } from "@/lib/db";
import * as docs from "@/lib/documents";

const text = (value: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] });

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
