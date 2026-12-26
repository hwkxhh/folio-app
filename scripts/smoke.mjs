// Checks a running copy over HTTP: npm run smoke -- https://your-site.vercel.app
// It creates its own documents and deletes them afterwards.
const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/+$/, "");
let failures = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`);
};

async function signIn(userId) {
  const response = await fetch(`${base}/api/session`, { method: "POST", body: JSON.stringify({ userId }) });
  const cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
  if (!response.ok || !cookie)
    throw new Error(`Could not sign in as ${userId}: ${response.status} ${await response.text()}`);
  const call = async (method, path, body) => {
    const form = body instanceof FormData;
    const result = await fetch(base + path, {
      method,
      headers: { cookie },
      body: form ? body : body && JSON.stringify(body),
    });
    return { status: result.status, body: await result.json().catch(() => null) };
  };
  return Object.assign(call, { cookie });
}

const text = (value) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: value, marks: [{ type: "bold" }] }] }],
});
const [asha, ben, chloe] = [await signIn("asha"), await signIn("ben"), await signIn("chloe")];
const created = [];

try {
  check("signed-out visitors are refused", (await fetch(`${base}/api/documents`)).status === 401);
  const forged = await fetch(`${base}/api/documents`, { headers: { cookie: "folio_session=asha.forged" } });
  check("a forged login cookie is refused", forged.status === 401, forged.status);

  const { body: doc } = await asha("POST", "/api/documents", { title: "Smoke test" });
  created.push(doc.id);
  const url = `/api/documents/${doc.id}`;
  check(
    "owner saves formatted text",
    (await asha("PATCH", url, { content: text("hello"), baseVersion: 1 })).status === 200,
  );
  const reopened = await asha("GET", url);
  check("formatting is kept", reopened.body.content?.content?.[0]?.content?.[0]?.marks?.[0]?.type === "bold");

  check("an outsider can't open it", (await ben("GET", url)).status === 404);
  await asha("PUT", `${url}/shares`, { userId: "ben", role: "editor" });
  await asha("PUT", `${url}/shares`, { userId: "chloe", role: "viewer" });
  check("an editor can save", (await ben("PATCH", url, { content: text("ben"), baseVersion: 2 })).status === 200);
  check("a stale save is refused", (await asha("PATCH", url, { content: text("old"), baseVersion: 2 })).status === 409);
  check("a viewer can read", (await chloe("GET", url)).body.role === "viewer");
  check("a viewer can't save", (await chloe("PATCH", url, { content: text("x"), baseVersion: 3 })).status === 403);
  check(
    "an editor can't share",
    (await ben("PUT", `${url}/shares`, { userId: "chloe", role: "editor" })).status === 403,
  );
  await asha("DELETE", `${url}/shares?userId=ben`);
  check("removing access works at once", (await ben("GET", url)).status === 404);

  const upload = (name, value) => {
    const form = new FormData();
    form.append("file", new Blob([value]), name);
    return asha("POST", "/api/import", form);
  };
  const imported = await upload("notes.md", "# Hello\n\n- one");
  created.push(imported.body.id);
  const importedDoc = await asha("GET", `/api/documents/${imported.body.id}`);
  check("Markdown import keeps structure", importedDoc.body.content?.content?.[0]?.type === "heading");
  const word = await fetch(`${base}/api/documents/${doc.id}/export?format=docx`, { headers: { cookie: chloe.cookie } });
  check("a viewer can export to Word", word.status === 200 && (await word.text()).startsWith("PK"), word.status);
  check("an outsider can't export", (await ben("GET", `${url}/export?format=md`)).status === 404);
  check("a broken PDF is refused", (await upload("file.pdf", "x")).status === 415);
} finally {
  for (const id of created.filter(Boolean)) await asha("DELETE", `/api/documents/${id}`);
}

console.log(failures ? `\n${failures} check(s) failed.` : "\nEverything passed.");
process.exitCode = failures ? 1 : 0;
