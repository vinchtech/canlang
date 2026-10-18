import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { CSRF_FIELD } from "@canlang/contracts";
import { registerGeneratedViewMount, startNativeBrowserClient } from "../src/browser/bootstrap.js";
import { prepareDevelopmentPage, type CheckedPageChange, type PageWindow, type PreparedPage } from "../src/browser/development-page.js";
import { startDevelopmentUpdates, type UpdateView } from "../src/browser/development-updates.js";

const change: CheckedPageChange = { kind: "page", requiresFreshAuthority: true, fromGeneration: "g1", toGeneration: "g2" };
const derived = { operation: "Store.Job.rename", kind: "scenario", artifactVersion: 1,
  inputs: [{ name: "job", kind: "ref", required: true }, { name: "title", kind: "string", required: true }] };
// Comparison fixtures follow the defining token payload. Signature verification
// stays in Interfaces; these tests never present a fake token as authorization.
function token(generation: string, options: { version?: string; actor?: string } = {}) {
  return `${Buffer.from(JSON.stringify({ domain: "can-source-form-binding", version: 1, app: "app", session: "a".repeat(64), actor: options.actor ?? "actor", team: "team",
    operation: derived.operation, schema: "b".repeat(64), revision: (generation === "g1" ? "c" : "d").repeat(64), nonce: `nonce-${generation}`, issued: 1000, expires: 901000,
    bound: { job: { id: "job-one", version: options.version ?? "5" } }, editable: ["title"] })).toString("base64url")}.${"a".repeat(43)}`;
}
function pageHtml(generation: string, options: { version?: string; actor?: string; context?: string; missingToken?: boolean; file?: boolean } = {}) {
  const attrs = (value: unknown) => JSON.stringify(value).replace(/"/g, "&quot;");
  const metadata = { derived, mode: "scenario", renderedInputs: ["title"], bindingIdentity: `binding-${generation}`, draftIdentity: `draft-${generation}` };
  const presentation = { view: "T26Tiny", useId: "t26-view", row: { id: "job-one", fields: {} } };
  return `<!doctype html><html><head><title>${generation} title</title></head><body data-can-context="${options.context ?? "owner"}"><main id="can-main" data-can-context="page" data-can-poll-context="page"><h1 id="heading">${generation} text</h1><form method="post" action="/operations/rename" data-can-generated-form="${attrs(metadata)}"><input type="hidden" name="operation" value="${derived.operation}"><input type="hidden" name="operation_id" value="nonce-${generation}"><input type="hidden" name="${CSRF_FIELD}" value="csrf-${generation}"><input type="hidden" name="form_binding" value="${options.missingToken ? "" : token(generation, options)}"><input id="edit-title" name="inputs[title]" value="server title">${options.file ? '<input type="file" id="picked-file" name="inputs[file]">' : ""}<button id="save" type="submit">Save</button></form><div id="view-root" data-can-view="t26-view" data-can-view-presentation="${attrs(presentation)}"><p>Mounted ${generation}</p></div></main></body></html>`;
}
async function settle() { for (let i = 0; i < 30; i++) await Promise.resolve(); }
function reply(body: string, status = 200, generation: string | null = "g2") {
  return { status, headers: { get: (name: string) => name.toLowerCase() === "x-can-dev-generation" ? generation : name.toLowerCase() === "content-type" ? "text/html" : null }, text: async () => body, json: async () => ({}) };
}
async function world(options: { current?: string; next?: string; status?: number; generation?: string | null } = {}) {
  const window = new Window({ url: "https://preview.test/jobs?filter=mine#heading" });
  window.document.write(options.current ?? pageHtml("g1"));
  let posts = 0, lastPost: { body: string; headers: Record<string, string> } | null = null;
  let next = options.next ?? pageHtml("g2");
  Object.defineProperty(window, "fetch", { value: async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
    if (init.method === "POST") {
      posts++; lastPost = { body: init.body!, headers: init.headers };
      return { status: 200, headers: { get: () => "application/json" }, text: async () => JSON.stringify({ status: "committed", operation_id: "nonce-g2" }) };
    }
    if (init.headers["x-can-dev-generation"]) {
      assert.equal(url, "/jobs?filter=mine"); assert.equal(init.headers["x-can-dev-generation"], "g2");
      return reply(next, options.status ?? 200, options.generation === undefined ? "g2" : options.generation);
    }
    return reply("refresh unavailable", 500);
  } });
  let scroll: [number, number] | null = null;
  Object.defineProperty(window, "scrollX", { value: 4 }); Object.defineProperty(window, "scrollY", { value: 120 });
  Object.defineProperty(window, "scrollTo", { value: (x: number, y: number) => { scroll = [x, y]; } });
  const client = startNativeBrowserClient(window as unknown as Parameters<typeof startNativeBrowserClient>[0]);
  return { window, client, next: (value: string) => { next = value; }, posts: () => posts, lastPost: () => lastPost, scroll: () => scroll,
    prepare: () => prepareDevelopmentPage(window as unknown as PageWindow, change, new AbortController().signal),
    close: async () => { client.stop(); await window.happyDOM.close(); } };
}

describe("bounded authorized literal page update", () => {
  it("replaces authority, preserves supported draft/selection/scroll, and reuses one binder/mount lifecycle", async () => {
    let mounts = 0, cleanups = 0;
    registerGeneratedViewMount("T26Tiny", () => { mounts++; return () => { cleanups++; }; });
    const page = await world();
    try {
      const oldForm = page.window.document.querySelector("form")!, input = page.window.document.querySelector<typeof page.window.HTMLInputElement.prototype>("#edit-title")!;
      input.value = "my unsaved title"; input.focus(); input.setSelectionRange(3, 9, "forward");
      page.window.document.getElementById("can-main")!.scrollTop = 35;
      const prepared = await page.prepare(); assert.equal(page.window.document.getElementById("heading")!.textContent, "g1 text");
      prepared.commit();
      const form = page.window.document.querySelector("form")!, field = page.window.document.querySelector<typeof page.window.HTMLInputElement.prototype>("#edit-title")!;
      assert.notEqual(form, oldForm); assert.equal(oldForm.isConnected, false);
      assert.equal(page.window.document.getElementById("heading")!.textContent, "g2 text"); assert.equal(page.window.document.title, "g2 title");
      assert.equal(field.value, "my unsaved title"); assert.equal(field.defaultValue, "server title");
      assert.equal(page.window.document.activeElement, field); assert.equal(field.selectionStart, 3); assert.equal(field.selectionEnd, 9);
      assert.equal(page.window.document.getElementById("can-main")!.scrollTop, 35); assert.deepEqual(page.scroll(), [4, 120]);
      assert.equal(page.window.location.hash, "#heading"); assert.equal(mounts, 2); assert.equal(cleanups, 1);
      form.dispatchEvent(new page.window.SubmitEvent("submit", { bubbles: true, cancelable: true, submitter: form.querySelector("button")! })); await settle();
      assert.equal(page.posts(), 1, "fresh form has exactly one transport handler");
      const posted = JSON.parse(page.lastPost()!.body);
      assert.equal(posted.form_binding, token("g2")); assert.equal(posted.operation_id, "nonce-g2");
      assert.equal(page.lastPost()!.headers["x-csrf-token"], "csrf-g2");
    } finally { await page.close(); }
    assert.equal(cleanups, 2);
  });

  it("leaves DOM/drafts untouched for changed bound version, actor, context, missing authority, failed render or wrong generation", async () => {
    for (const options of [
      { next: pageHtml("g2", { version: "6" }) }, { next: pageHtml("g2", { actor: "another-actor" }) },
      { next: pageHtml("g2", { context: "another-context" }) }, { next: pageHtml("g2", { missingToken: true }) },
      { status: 500 }, { status: 409 }, { generation: "obsolete" }, { generation: null },
    ]) {
      const page = await world(options);
      try {
        const input = page.window.document.querySelector<typeof page.window.HTMLInputElement.prototype>("#edit-title")!;
        input.value = "keep my draft"; const before = page.window.document.body.innerHTML;
        await assert.rejects(page.prepare()); assert.equal(page.window.document.body.innerHTML, before); assert.equal(input.value, "keep my draft");
      } finally { await page.close(); }
    }
  });

  it("refuses pending mutation, picked files, and edits arriving between prepare and commit", async () => {
    const page = await world({ current: pageHtml("g1", { file: true }), next: pageHtml("g2", { file: true }) });
    try {
      const form = page.window.document.querySelector("form")!; form.setAttribute("aria-busy", "true");
      await assert.rejects(page.prepare(), /not ready/); form.removeAttribute("aria-busy");
      const file = page.window.document.getElementById("picked-file")!;
      Object.defineProperty(file, "files", { configurable: true, value: { length: 1 } });
      await assert.rejects(page.prepare(), /Picked files/); Object.defineProperty(file, "files", { value: { length: 0 } });
      const prepared = await page.prepare();
      const input = page.window.document.querySelector<typeof page.window.HTMLInputElement.prototype>("#edit-title")!;
      input.value = "late edit"; assert.throws(() => prepared.commit(), /continuity changed/);
      assert.equal(page.window.document.getElementById("heading")!.textContent, "g1 text"); assert.equal(input.value, "late edit");
    } finally { await page.close(); }
  });

  it("withdraws old privileged controls after an admitted read denial without painting denial markup", async () => {
    const page = await world({ status: 403, next: "<h1>UNTRUSTED DENIAL</h1>" });
    try {
      const prepared = await page.prepare(); assert.equal(prepared.outcome, "denied"); prepared.commit();
      assert.equal(page.window.document.querySelector("#can-main form"), null);
      assert.equal(page.window.document.querySelector("#can-main button"), null);
      assert.equal(page.window.document.body.textContent.includes("UNTRUSTED"), false);
      assert.equal(page.window.document.getElementById("heading")!.textContent, "g1 text");
    } finally { await page.close(); }
  });
});

it("serializes pending mutations before the page commit and reports application only after continuity succeeds", async () => {
  const tasks = new Map<number, () => void>(), views: UpdateView[] = []; let timerId = 0;
  let generation = "g1", pending = false, prepared = 0, commits = 0, discards = 0, finish!: (page: PreparedPage) => void;
  const client = startDevelopmentUpdates({ initialGeneration: "g1", guard: () => ({ dirty: true, pending }), report: view => views.push(view), reload: () => { throw new Error("draft must stay"); },
    fetchGeneration: async () => ({ status: 200, json: async () => ({ schema: "can.dev.preview-generation.v1", generation, ...(generation === "g1" ? {} : { change }) }) }),
    preparePage: async () => { prepared++; return new Promise(resolve => { finish = resolve; }); },
    setTimeout: callback => { tasks.set(++timerId, callback); return timerId; }, clearTimeout: id => { tasks.delete(id as number); } });
  await settle(); generation = "g2"; const timer = tasks.entries().next().value!; tasks.delete(timer[0]); timer[1](); await settle();
  assert.equal(views.at(-1)!.status, "applying_page"); pending = true;
  finish({ outcome: "applied", commit: () => { commits++; }, discard: () => { discards++; } }); await settle();
  assert.equal(commits, 0); assert.equal(discards, 1); pending = false; client.reconsider(); await settle(); assert.equal(prepared, 2);
  finish({ outcome: "applied", commit: () => { commits++; }, discard: () => { discards++; } }); await settle();
  assert.equal(commits, 1); assert.equal(views.at(-1)!.status, "current"); assert.equal(views.at(-1)!.dirty, true); client.stop();
});
