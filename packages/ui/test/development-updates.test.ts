import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { CSRF_FIELD } from "@canlang/contracts";
import { startNativeBrowserClient } from "../src/browser/bootstrap.js";
import { developmentDraftGuard, developmentStylesheetEligible, startDevelopmentUpdateClient, type DevelopmentWindow } from "../src/browser/development-update-entry.js";
import { initialDevelopmentGeneration, startDevelopmentUpdates, type UpdateGuard, type UpdateResponse, type UpdateView } from "../src/browser/development-updates.js";
import { prepareDevelopmentStylesheet, type CheckedStylesheetChange, type PreparedStylesheet, type StylesheetDocument } from "../src/browser/development-stylesheet.js";

async function settle() { for (let i = 0; i < 30; i++) await Promise.resolve(); }
class Clock {
  next = 0;
  tasks = new Map<number, { callback: () => void; ms: number }>();
  setTimeout = (callback: () => void, ms: number) => { const id = ++this.next; this.tasks.set(id, { callback, ms }); return id; };
  clearTimeout = (id: unknown) => { this.tasks.delete(id as number); };
  async tick() {
    const task = [...this.tasks.entries()].sort((a, b) => a[1].ms - b[1].ms)[0];
    assert.ok(task, "an update poll is scheduled"); this.tasks.delete(task[0]); task[1].callback(); await settle();
  }
}
const response = (generation: string | null, status = 200): UpdateResponse => ({ status, json: async () => ({ schema: "can.dev.preview-generation.v1", generation }) });
function core(initial = "g1") {
  const clock = new Clock(), views: UpdateView[] = [];
  let guard: UpdateGuard = { dirty: false, pending: false }, answer: () => Promise<UpdateResponse> = async () => response(initial);
  let requests = 0, reloads = 0;
  const client = startDevelopmentUpdates({ initialGeneration: initial, guard: () => guard,
    fetchGeneration: () => { requests++; return answer(); }, report: view => views.push(view), reload: () => { reloads++; },
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
  });
  return { clock, views, client, guard: (value: UpdateGuard) => { guard = value; }, answer: (value: () => Promise<UpdateResponse>) => { answer = value; }, requests: () => requests, reloads: () => reloads };
}

describe("development generation consumer", () => {
  it("binds the initial document generation to its qualified module, including a publication before the first poll", async () => {
    assert.equal(initialDevelopmentGeneration("https://preview.test/_can_dev/g/preview-ab12/assets/development/update-client.js"), "preview-ab12");
    assert.equal(initialDevelopmentGeneration("https://preview.test/assets/development/update-client.js"), null);
    const clock = new Clock(); let reloads = 0;
    const client = startDevelopmentUpdates({ initialGeneration: "old-document", fetchGeneration: async () => response("new-publication"), guard: () => ({ dirty: false, pending: false }), report() {}, reload: () => { reloads++; }, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout });
    await settle(); assert.equal(reloads, 1); assert.equal(clock.tasks.size, 0); client.stop();
  });

  it("defers drafts and mutations, rejects repeats/obsolete observations, and reloads once after settling", async () => {
    const f = core(); await settle();
    f.guard({ dirty: true, pending: false }); f.answer(async () => response("g2")); await f.clock.tick();
    assert.equal(f.reloads(), 0); assert.equal(f.views.at(-1)!.status, "deferred");
    f.answer(async () => response("g3")); await f.clock.tick();
    f.answer(async () => response("g2")); await f.clock.tick();
    f.guard({ dirty: false, pending: true }); f.client.reconsider(); f.client.reloadNow(); assert.equal(f.reloads(), 0);
    f.guard({ dirty: false, pending: false }); f.client.reconsider(); f.client.reconsider();
    assert.equal(f.reloads(), 1); f.client.stop();
  });

  it("requires an explicit discard for dirty drafts and never renews expired access", async () => {
    const f = core(); await settle(); f.guard({ dirty: true, pending: false });
    f.answer(async () => response("g2")); await f.clock.tick();
    f.client.reloadNow(); assert.equal(f.reloads(), 1); f.client.stop();
    for (const status of [401, 403, 503, 410]) {
      const denied = core(); await settle(); denied.answer(async () => response(null, status)); await denied.clock.tick();
      assert.equal(denied.reloads(), 0); assert.equal(denied.clock.tasks.size, 0);
      assert.equal(denied.views.at(-1)!.status, status < 500 && status !== 410 ? "access_required" : "stopping");
      denied.client.reloadNow(); assert.equal(denied.requests(), 2); denied.client.stop();
    }
  });

  it("backs off a lost connection, resynchronizes with the latest generation, and ignores late stopped work", async () => {
    const f = core(); await settle(); f.answer(async () => { throw new Error("offline"); }); await f.clock.tick();
    assert.equal(f.views.at(-1)!.status, "disconnected"); assert.equal([...f.clock.tasks.values()][0]!.ms, 1000);
    f.answer(async () => response("g2")); await f.clock.tick(); assert.equal(f.reloads(), 1); f.client.stop();
    const clock = new Clock(); let requests = 0, finish!: (value: UpdateResponse) => void, signal: AbortSignal | undefined, reloads = 0;
    const client = startDevelopmentUpdates({ initialGeneration: "g1", fetchGeneration: async abort => { requests++; signal = abort; return new Promise(resolve => { finish = resolve; }); }, guard: () => ({ dirty: false, pending: false }), report() {}, reload: () => { reloads++; }, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout });
    client.resume(); client.reconsider(); assert.equal(requests, 1);
    client.stop(); assert.equal(signal!.aborted, true); finish(response("g2")); await settle();
    assert.equal(reloads, 0); assert.equal(clock.tasks.size, 0);
  });
});

describe("development draft and actual binder join", () => {
  it("protects editable values, native POSTs and contenteditable; reset and accepted submissions can settle", async () => {
    const window = new Window({ url: "https://preview.test/jobs" });
    window.document.body.innerHTML = '<form id="edit" method="post"><input name="title" value="saved"><select name="choice"><option>a</option><option>b</option></select></form><input form="edit" id="external" value="saved"><div contenteditable="true">saved</div>';
    const document = window.document as unknown as Parameters<typeof developmentDraftGuard>[0];
    const guard = developmentDraftGuard(document, () => {});
    try {
      assert.deepEqual(guard.scan(), { dirty: false, pending: false });
      const external = window.document.querySelector<typeof window.HTMLInputElement.prototype>("#external")!;
      external.value = "external draft"; assert.equal(guard.scan().dirty, true); external.value = "saved";
      const form = window.document.querySelector("form")!, input = window.document.querySelector("input")!;
      input.value = "draft"; input.dispatchEvent(new window.Event("input", { bubbles: true })); assert.equal(guard.scan().dirty, true);
      form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })); assert.equal(guard.scan().pending, true);
      form.setAttribute("data-can-submit-state", "committed"); assert.equal(guard.scan().dirty, false);
      input.value = "another draft"; input.dispatchEvent(new window.Event("input", { bubbles: true })); assert.equal(guard.scan().dirty, true);
      form.reset(); await settle(); assert.equal(guard.scan().dirty, true, "reset differs from the saved submitted baseline");
      window.document.querySelector('[contenteditable]')!.textContent = "edited"; assert.equal(guard.scan().dirty, true);
      form.remove(); assert.equal(guard.scan().pending, false);
    } finally { guard.stop(); await window.happyDOM.close(); }
  });

  it("reads the real generated-form pending lifetime through response body and preserves later edits", async () => {
    const window = new Window({ url: "https://preview.test/jobs" });
    const metadata = { derived: { operation: "Store.Job.schedule", kind: "scenario", artifactVersion: 1, inputs: [{ name: "title", kind: "string", required: true }] }, mode: "scenario" };
    window.document.body.innerHTML = `<form method="post" action="/operations/schedule"><input name="operation" value="Store.Job.schedule" type="hidden"><input name="operation_id" value="rendered-id" type="hidden"><input name="${CSRF_FIELD}" value="csrf" type="hidden"><input name="inputs[title]" value="saved"><button type="submit">Save</button></form>`;
    const form = window.document.querySelector("form")!; form.setAttribute("data-can-generated-form", JSON.stringify(metadata));
    let finish!: (body: string) => void;
    Object.defineProperty(window, "fetch", { value: async () => ({ status: 200, headers: { get: () => "application/json" }, text: () => new Promise<string>(resolve => { finish = resolve; }) }) });
    const binder = startNativeBrowserClient(window as unknown as Parameters<typeof startNativeBrowserClient>[0]);
    const guard = developmentDraftGuard(window.document as unknown as Parameters<typeof developmentDraftGuard>[0], () => {});
    try {
      const input = window.document.querySelector<typeof window.HTMLInputElement.prototype>("input[name='inputs[title]']")!;
      input.value = "submitted"; input.dispatchEvent(new window.Event("input", { bubbles: true }));
      form.dispatchEvent(new window.SubmitEvent("submit", { bubbles: true, cancelable: true, submitter: window.document.querySelector("button")! }));
      await settle(); assert.equal(guard.scan().pending, true);
      input.value = "edited while submitting"; input.dispatchEvent(new window.Event("input", { bubbles: true }));
      finish(JSON.stringify({ status: "committed", operation_id: "rendered-id", records: [], deliveries: [], result: null })); await settle();
      assert.equal(form.getAttribute("data-can-submit-state"), "committed");
      assert.deepEqual(guard.scan(), { dirty: true, pending: false });
      input.value = "submitted"; assert.deepEqual(guard.scan(), { dirty: false, pending: false });
    } finally { guard.stop(); binder.stop(); await window.happyDOM.close(); }
  });

  it("uses protected same-origin polling and shows an explicit discard action without changing app focus", async () => {
    const window = new Window({ url: "https://preview.test/jobs" }), clock = new Clock();
    window.document.body.innerHTML = '<form><input id="draft" value="saved"></form>';
    const input = window.document.getElementById("draft") as unknown as { value: string; focus(): void; dispatchEvent(event: unknown): void };
    input.focus();
    let generation = "g1", calls = 0;
    Object.defineProperty(window, "setTimeout", { value: clock.setTimeout }); Object.defineProperty(window, "clearTimeout", { value: clock.clearTimeout });
    Object.defineProperty(window, "fetch", { value: async (url: string, init: Record<string, unknown>) => {
      calls++; assert.equal(url, "/_can_dev/preview/generation");
      assert.equal(init.credentials, "same-origin"); assert.equal(init.redirect, "error"); assert.equal(init.cache, "no-store");
      return response(generation);
    } });
    const client = startDevelopmentUpdateClient(window as unknown as DevelopmentWindow, "https://preview.test/_can_dev/g/g1/assets/development/update-client.js");
    try {
      await settle(); input.value = "draft"; input.dispatchEvent(new window.Event("input", { bubbles: true }));
      generation = "g2"; await clock.tick();
      const banner = window.document.querySelector("[data-can-development-updates]")!;
      assert.equal(banner.hasAttribute("hidden"), false); assert.match(banner.textContent!, /Save or discard edits/);
      assert.equal(banner.querySelector("button")!.textContent, "Reload and discard edits");
      assert.equal(banner.querySelector("button")!.hasAttribute("hidden"), false);
      assert.equal(window.document.activeElement?.id, "draft"); assert.equal(input.value, "draft"); assert.equal(calls, 2);
      assert.equal(startDevelopmentUpdateClient(window as unknown as DevelopmentWindow, "invalid"), client);
    } finally { client.stop(); assert.equal(clock.tasks.size, 0); await window.happyDOM.close(); }
  });
});

const cssChange = (fromGeneration: string, toGeneration: string): CheckedStylesheetChange => ({ kind: "css", requiresFreshAuthority: true, fromGeneration, toGeneration, stylesheet: { key: "browser/can-style.css", sha256: "a".repeat(64) } });
const cssResponse = (change: CheckedStylesheetChange): UpdateResponse => ({ status: 200, json: async () => ({ schema: "can.dev.preview-generation.v1", generation: change.toGeneration, change }) });
function manualStylesheetDocument(window: Window): StylesheetDocument {
  // Drive load/error explicitly without the DOM emulator performing network I/O.
  return { querySelectorAll: (selector: string) => window.document.querySelectorAll(selector),
    createElement: (tag: string) => window.document.createElementNS("http://www.w3.org/2000/svg", tag) } as unknown as StylesheetDocument;
}

describe("checked development stylesheet replacement", () => {
  it("loads inert checked CSS before atomically replacing the old sheet and retains draft/focus/cascade position", async () => {
    const window = new Window({ url: "https://preview.test/jobs", settings: { disableCSSFileLoading: true } }), clock = new Clock();
    window.document.head.innerHTML = '<link rel="stylesheet" href="/_can_dev/g/g1/assets/browser/can-style.css"><style id="after">p{color:green}</style>';
    window.document.body.innerHTML = '<form><input id="draft" value="saved"></form>';
    const old = window.document.querySelector("link")!, input = window.document.querySelector("input")!;
    input.value = "draft"; input.focus();
    try {
      assert.equal(developmentStylesheetEligible(window.document as unknown as Parameters<typeof developmentStylesheetEligible>[0]), true);
      const pending = prepareDevelopmentStylesheet(manualStylesheetDocument(window), clock, cssChange("g1", "g2"), new AbortController().signal);
      const next = window.document.querySelector('[data-can-development-style="g2"]')!;
      assert.equal(old.isConnected, true); assert.equal(next.getAttribute("media"), "not all");
      assert.equal(next.getAttribute("href"), "/_can_dev/g/g2/assets/browser/can-style.css");
      assert.equal(next.getAttribute("integrity"), null, "checked raw inventory digest is not rewritten-byte SRI");
      next.dispatchEvent(new window.Event("load")); const ready = await pending;
      assert.equal(old.isConnected, true, "load alone cannot publish CSS"); ready.commit();
      assert.equal(old.isConnected, false); assert.equal(next.getAttribute("media"), null);
      assert.equal(next.nextElementSibling?.id, "after"); assert.equal(input.value, "draft"); assert.equal(window.document.activeElement, input);
      assert.equal(clock.tasks.size, 0);
    } finally { await window.happyDOM.close(); }
  });

  it("preserves the previous stylesheet on error, timeout and supersession", async () => {
    for (const failure of ["error", "timeout", "abort"]) {
      const window = new Window({ url: "https://preview.test/jobs", settings: { disableCSSFileLoading: true } }), clock = new Clock(), controller = new AbortController();
      window.document.head.innerHTML = '<link rel="stylesheet" href="/_can_dev/g/g1/assets/browser/can-style.css">';
      const old = window.document.querySelector("link")!;
      try {
        const pending = prepareDevelopmentStylesheet(manualStylesheetDocument(window), clock, cssChange("g1", "g2"), controller.signal);
        const rejected = assert.rejects(pending, /could not be loaded/);
        if (failure === "error") window.document.querySelector('[data-can-development-style]')!.dispatchEvent(new window.Event("error"));
        else if (failure === "abort") controller.abort(); else await clock.tick();
        await rejected; assert.equal(old.isConnected, true); assert.equal(window.document.querySelectorAll("link").length, 1); assert.equal(clock.tasks.size, 0);
      } finally { await window.happyDOM.close(); }
    }
  });

  it("fences asynchronous CSS publication by the latest checked generation and reports current only after commit", async () => {
    const clock = new Clock(), views: UpdateView[] = [];
    let answer: UpdateResponse = response("g1"), reloads = 0, commits = 0, discards = 0;
    const prepared = new Map<string, { signal: AbortSignal; finish: (value: PreparedStylesheet) => void }>();
    const client = startDevelopmentUpdates({ initialGeneration: "g1", fetchGeneration: async () => answer,
      guard: () => ({ dirty: true, pending: true }), report: view => views.push(view), reload: () => { reloads++; },
      prepareStylesheet: (change, signal) => new Promise(resolve => { prepared.set(change.toGeneration, { signal, finish: resolve }); }),
      stylesheetEligible: () => true,
      setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
    });
    await settle(); answer = cssResponse(cssChange("g1", "g2")); await clock.tick();
    assert.equal(views.at(-1)!.status, "applying_css"); assert.equal(commits, 0);
    answer = cssResponse(cssChange("g1", "g3")); await clock.tick(); assert.equal(prepared.get("g2")!.signal.aborted, true);
    prepared.get("g2")!.finish({ commit: () => { commits++; }, discard: () => { discards++; } }); await settle();
    assert.equal(commits, 0); assert.equal(discards, 1);
    prepared.get("g3")!.finish({ commit: () => { commits++; }, discard: () => { discards++; } }); await settle();
    assert.equal(commits, 1); assert.equal(reloads, 0); assert.equal(views.at(-1)!.status, "current");
    assert.equal(views.at(-1)!.dirty, true); assert.equal(views.at(-1)!.pending, true);
    answer = cssResponse(cssChange("g1", "g2")); await clock.tick(); assert.equal(commits, 1, "obsolete snapshot cannot revert CSS");
    client.stop();
  });

  it("uses the established draft/mutation reload guard for missing-base, incompatible, and failed CSS", async () => {
    for (const kind of ["missing_base", "incompatible", "load_failure"]) {
      const clock = new Clock(), views: UpdateView[] = [];
      let answer: UpdateResponse = response("g1"), reloads = 0, preparations = 0, guard = { dirty: true, pending: true };
      const client = startDevelopmentUpdates({ initialGeneration: "g1", fetchGeneration: async () => answer, guard: () => guard, report: view => views.push(view), reload: () => { reloads++; },
        prepareStylesheet: async () => { preparations++; throw new Error("unavailable bytes"); }, stylesheetEligible: () => true, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout });
      await settle();
      answer = kind === "missing_base" ? cssResponse(cssChange("missed-generation", "g2"))
        : kind === "load_failure" ? cssResponse(cssChange("g1", "g2"))
        : { status: 200, json: async () => ({ schema: "can.dev.preview-generation.v1", generation: "g2", change: { kind: "reload", fromGeneration: "g1", toGeneration: "g2" } }) };
      await clock.tick(); assert.equal(reloads, 0); assert.equal(preparations, kind === "load_failure" ? 1 : 0);
      if (kind === "load_failure") assert.match(views.at(-1)!.message, /Previous styles are retained/);
      client.reloadNow(); assert.equal(reloads, 0, "explicit discard still cannot interrupt a mutation");
      guard = { dirty: true, pending: false }; client.reconsider(); assert.equal(reloads, 0);
      client.reloadNow(); assert.equal(reloads, 1); client.stop();
    }
  });

  it("keeps generated form authority on the guarded reload path while allowing GET filter/contenteditable continuity", async () => {
    const window = new Window({ url: "https://preview.test/jobs" }), clock = new Clock();
    window.document.body.innerHTML = '<form method="get"><input name="filter" value="saved"></form><div contenteditable="true">draft</div>';
    const document = window.document as unknown as Parameters<typeof developmentStylesheetEligible>[0];
    assert.equal(developmentStylesheetEligible(document), true);
    window.document.querySelector("form")!.setAttribute("data-can-generated-form", "{}");
    assert.equal(developmentStylesheetEligible(document), false);
    let answer: UpdateResponse = response("g1"), preparations = 0, reloads = 0, dirty = true;
    const client = startDevelopmentUpdates({ initialGeneration: "g1", fetchGeneration: async () => answer,
      guard: () => ({ dirty, pending: false }), report() {}, reload: () => { reloads++; },
      stylesheetEligible: () => developmentStylesheetEligible(document), prepareStylesheet: async () => { preparations++; return { commit() {}, discard() {} }; },
      setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout });
    try {
      await settle(); answer = cssResponse(cssChange("g1", "g2")); await clock.tick();
      assert.equal(preparations, 0); assert.equal(reloads, 0, "dirty generated draft remains deferred");
      dirty = false; client.reconsider(); assert.equal(reloads, 1, "clean generated form must adopt new authority through reload");
    } finally { client.stop(); await window.happyDOM.close(); }
  });
});
