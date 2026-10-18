import { request as httpRequest } from "node:http";
import { describe, expect, it } from "vitest";
import type { CompileArtifact } from "@canlang/contracts";
import type { PackageDeployBundle } from "../src/deploy/bundle.js";
import { createDevelopmentChangeFacts } from "../src/dev/change-classification.js";
import type { LocalDev } from "../src/dev/local-run.js";
import { startProtectedPreviewSession } from "../src/dev/preview-bridge.js";

const html = '<!doctype html><html><head><link rel="stylesheet" href="/assets/browser/can-style.css"></head><body><a href="/next">Next</a><script type="module" src="/assets/browser/bootstrap.js"></script></body></html>';
const response = (body: string, type = "text/plain") => new Response(body, { headers: { "content-type": type } }) as Awaited<ReturnType<LocalDev["dispatchUrl"]>>;
const backend = (name: string): Pick<LocalDev, "dispatchUrl"> => ({ dispatchUrl: async () => response(name) });
const inventory = (name: string) => ({
  "browser/bootstrap.js": { bytes: Buffer.from(`export const build=${JSON.stringify(name)};`), contentType: "application/javascript" },
  "browser/can-style.css": { bytes: Buffer.from('body{background:url("/assets/background.png")}@import "/assets/extra.css";'), contentType: "text/css" },
  "background.png": { bytes: Buffer.from(name), contentType: "image/png" },
  "extra.css": { bytes: Buffer.from(name), contentType: "text/css" },
});
async function access(preview: Awaited<ReturnType<typeof startProtectedPreviewSession>>): Promise<string> {
  const bootstrap = await fetch(preview.issueOpenUrl(), { redirect: "manual" });
  expect(bootstrap.status).toBe(303);
  return bootstrap.headers.get("set-cookie")!.split(";", 1)[0]!;
}

describe("session-lifetime protected preview", () => {
  it("publishes only selected candidates at one protected origin and retains exact bounded generation assets", async () => {
    const preview = await startProtectedPreviewSession();
    const firstResources = inventory("A");
    firstResources["development/update-client.js" as keyof typeof firstResources] = {
      bytes: Buffer.from("export {};"), contentType: "application/javascript",
    };
    const a = preview.candidate({ dispatchUrl: async () => response(html, "text/html") }, { id: "A", resources: firstResources });
    try {
      expect(() => preview.issueOpenUrl()).toThrow();
      expect((await fetch(`${preview.url}/_can_dev/preview/generation`)).status).toBe(401);
      a.activate();
      const cookie = await access(preview);
      const headers = { cookie };
      const page = await (await fetch(preview.url, { headers })).text();
      expect(page).toContain('/_can_dev/g/A/assets/browser/bootstrap.js');
      expect(page).toContain('/_can_dev/g/A/assets/development/update-client.js');
      expect(page).toContain('<a href="/next">');
      firstResources["browser/bootstrap.js"].bytes.fill(0);
      const firstScript = await (await fetch(`${preview.url}/_can_dev/g/A/assets/browser/bootstrap.js`, { headers })).text();
      expect(firstScript).toContain('"A"');
      const css = await (await fetch(`${preview.url}/_can_dev/g/A/assets/browser/can-style.css`, { headers })).text();
      expect(css).toContain('/_can_dev/g/A/assets/background.png');
      expect(css).toContain('/_can_dev/g/A/assets/extra.css');
      expect((await fetch(`${preview.url}/assets/browser/bootstrap.js`, { headers })).status).toBe(409);
      expect((await fetch(`${preview.url}/_can_dev/g/A/assets/browser/bootstrap.js`)).status).toBe(401);
      const b = preview.candidate(backend("B"), { id: "B", resources: inventory("B") });
      expect(await (await fetch(`${preview.url}/_can_dev/preview/generation`, { headers })).json()).toEqual({ schema: "can.dev.preview-generation.v1", generation: "A" });
      b.activate();
      await a.retire();
      expect(await (await fetch(preview.url, { headers })).text()).toBe("B");
      expect(await (await fetch(`${preview.url}/_can_dev/g/A/assets/browser/bootstrap.js`, { headers })).text()).toBe(firstScript);
      expect(await (await fetch(`${preview.url}/_can_dev/g/B/assets/browser/bootstrap.js`, { headers })).text()).toContain('"B"');
      const superseded = preview.candidate(backend("never selected"), { id: "superseded", resources: inventory("unused") });
      await superseded.retire();
      expect(() => superseded.activate()).toThrow();
      expect(await (await fetch(preview.url, { headers })).text()).toBe("B");
      const c = preview.candidate(backend("C"), { id: "C", resources: inventory("C") });
      c.activate();
      await b.retire();
      expect((await fetch(`${preview.url}/_can_dev/g/A/assets/browser/bootstrap.js`, { headers })).status).toBe(409);
      expect((await fetch(`${preview.url}/_can_dev/g/B/assets/browser/bootstrap.js`, { headers })).status).toBe(200);
      expect(await (await fetch(`${preview.url}/_can_dev/preview/generation`, { headers })).json()).toEqual({ schema: "can.dev.preview-generation.v1", generation: "C",
        change: { kind: "reload", requiresFreshAuthority: true, fromGeneration: "B", toGeneration: "C" } });
    } finally { await preview.close(); }
  });

  it("binds checked change facts to exact committed generations without publishing staged candidates", async () => {
    const preview = await startProtectedPreviewSession();
    const makeFacts = (resources: ReturnType<typeof inventory>, sourceHash: string) => {
      const artifact = { artifact_version: 1, language_version: "1", tool_version: "1",
        sources: [{ path: "App.can", sha256: sourceHash.repeat(64) }], modules: [], pages: [], callables: [], requires: [], tests: [] } as CompileArtifact;
      return createDevelopmentChangeFacts(artifact, { modules: {}, binaries: {}, resources } as unknown as PackageDeployBundle,
        "a".repeat(64), { active: true });
    };
    const firstResources = inventory("same browser");
    const nextResources = inventory("same browser");
    nextResources["browser/can-style.css"].bytes = Buffer.from("body{color:blue}");
    const a = preview.candidate(backend("A"), { id: "A", resources: firstResources, developmentFacts: makeFacts(firstResources, "b") });
    a.activate();
    try {
      const cookie = await access(preview);
      const snapshot = async () => await (await fetch(`${preview.url}/_can_dev/preview/generation`, { headers: { cookie } })).json();
      const facts = structuredClone(makeFacts(nextResources, "c"));
      const b = preview.candidate(backend("B"), { id: "B", resources: nextResources, developmentFacts: facts });
      expect(await snapshot()).toEqual({ schema: "can.dev.preview-generation.v1", generation: "A" });
      // The trusted producer may release its own objects after candidate intake.
      Object.assign(facts, { invariantSha256: "d".repeat(64) });
      b.activate();
      expect(await snapshot()).toEqual({ schema: "can.dev.preview-generation.v1", generation: "B", change: {
        kind: "css", requiresFreshAuthority: true, fromGeneration: "A", toGeneration: "B",
        stylesheet: makeFacts(nextResources, "c").stylesheet,
      } });
      const staged = preview.candidate(backend("unused"), { id: "unused", resources: inventory("unused") });
      await staged.retire();
      expect((await snapshot()).generation).toBe("B");
      expect((await snapshot()).change.toGeneration).toBe("B");
      await a.retire();
    } finally { await preview.close(); }
  });

  it("fences fresh authorized GET renders to the expected selected backend and refuses mutation fences", async () => {
    const preview = await startProtectedPreviewSession();
    let entered!: () => void;
    const pending = new Promise<void>(resolve => { entered = resolve; });
    let release!: () => void;
    const released = new Promise<void>(resolve => { release = resolve; });
    const calls: string[] = [];
    const a = preview.candidate({ dispatchUrl: async (url, init) => {
      calls.push(`A:${new URL(url).pathname}${new URL(url).search}`);
      expect(new Headers(init?.headers).has("x-can-dev-generation")).toBe(false);
      expect(new Headers(init?.headers).get("cookie")).toBe("can_session=actual-app-session");
      entered(); await released;
      return new Response("<html><body>A</body></html>", { headers: { "content-type": "text/html", "x-can-dev-generation": "backend-forgery" } }) as Awaited<ReturnType<LocalDev["dispatchUrl"]>>;
    } }, { id: "A" });
    a.activate();
    try {
      const cookie = `${await access(preview)}; can_session=actual-app-session`;
      const request = fetch(`${preview.url}/page?view=one`, { headers: { cookie, "x-can-dev-generation": "A" } });
      await pending;
      preview.candidate({ dispatchUrl: async () => { calls.push("B"); return response("<html><body>B</body></html>", "text/html"); } }, { id: "B" }).activate();
      release();
      const pinned = await request;
      expect(pinned.headers.get("x-can-dev-generation")).toBe("A");
      expect(await pinned.text()).toContain(">A<");
      const mismatch = await fetch(`${preview.url}/page?view=one`, { headers: { cookie, "x-can-dev-generation": "A" } });
      expect(mismatch.status).toBe(409);
      expect(await mismatch.json()).toEqual({ code: "preview_generation_mismatch" });
      const fresh = await fetch(`${preview.url}/page?view=one`, { headers: { cookie, "x-can-dev-generation": "B" } });
      expect(fresh.headers.get("x-can-dev-generation")).toBe("B");
      expect(await fresh.text()).toContain(">B<");
      expect((await fetch(`${preview.url}/page?view=one`, { method: "POST", headers: { cookie, origin: preview.url, "x-can-dev-generation": "B" }, body: "effect" })).status).toBe(409);
      expect((await fetch(`${preview.url}/page?view=one`, { headers: { "x-can-dev-generation": "B" } })).status).toBe(401);
      expect(calls).toEqual(["A:/page?view=one", "B"]);
      await a.retire();
    } finally { release(); await preview.close(); }
  });

  it("pins an in-flight read to its original backend while new reads use the selected generation", async () => {
    const preview = await startProtectedPreviewSession({ retireGraceMs: 1_000 });
    let entered!: () => void;
    const pending = new Promise<void>(resolve => { entered = resolve; });
    let release!: () => void;
    const released = new Promise<void>(resolve => { release = resolve; });
    const a = preview.candidate({ dispatchUrl: async () => { entered(); await released; return response("A"); } }, { id: "A" });
    a.activate();
    try {
      const cookie = await access(preview);
      const oldRequest = fetch(preview.url, { headers: { cookie } });
      await pending;
      preview.candidate(backend("B"), { id: "B" }).activate();
      let retired = false;
      const retiring = a.retire().then(() => { retired = true; });
      expect(await (await fetch(preview.url, { headers: { cookie } })).text()).toBe("B");
      expect(retired).toBe(false);
      release();
      expect(await (await oldRequest).text()).toBe("A");
      await retiring;
    } finally { release(); await preview.close(); }
  });

  it("pins a mutation before its body arrives and never replays it on the replacement", async () => {
    const preview = await startProtectedPreviewSession();
    const calls: string[] = [];
    const a = preview.candidate({ dispatchUrl: async (_url, init) => {
      calls.push(`A:${String(init?.body)}`);
      return response("A mutation");
    } }, { id: "A" });
    a.activate();
    let request: ReturnType<typeof httpRequest> | undefined;
    try {
      const cookie = await access(preview);
      const result = new Promise<string>((resolve, reject) => {
        request = httpRequest(preview.url, { method: "POST", headers: { cookie, origin: preview.url,
          expect: "100-continue", "content-length": "1" } }, reply => {
          const chunks: Buffer[] = [];
          reply.on("data", chunk => chunks.push(chunk));
          reply.on("end", () => resolve(Buffer.concat(chunks).toString()));
        });
        request.once("error", reject);
        request.once("continue", () => {
          preview.candidate({ dispatchUrl: async () => { calls.push("B"); return response("B mutation"); } }, { id: "B" }).activate();
          request!.end("x");
        });
        request.flushHeaders();
      });
      expect(await result).toBe("A mutation");
      expect(calls).toEqual(["A:x"]);
      await a.retire();
    } finally { request?.destroy(); await preview.close(); }
  });

  it("bounds retired nonsettling requests by disconnecting once without replay", async () => {
    const preview = await startProtectedPreviewSession({ retireGraceMs: 20 });
    let entered!: () => void;
    const pending = new Promise<void>(resolve => { entered = resolve; });
    let signal: AbortSignal | null | undefined;
    let replacementCalls = 0;
    const a = preview.candidate({ dispatchUrl: async (_url, init) => {
      signal = init?.signal;
      entered();
      return new Promise<Awaited<ReturnType<LocalDev["dispatchUrl"]>>>(() => {});
    } }, { id: "A" });
    a.activate();
    try {
      const cookie = await access(preview);
      const read = fetch(preview.url, { headers: { cookie } }).then(() => "fulfilled", () => "disconnected");
      await pending;
      preview.candidate({ dispatchUrl: async () => { replacementCalls++; return response("B"); } }, { id: "B" }).activate();
      await a.retire();
      expect(signal?.aborted).toBe(true);
      expect(await read).toBe("disconnected");
      expect(replacementCalls).toBe(0);
    } finally { await preview.close(); }
  });

  it("preserves session access expiry/isolation and closes publication/access admission on stop", async () => {
    let now = 1_000;
    const preview = await startProtectedPreviewSession({ now: () => now, cookieTtlMs: 20, maxResourceBytes: 4 });
    const other = await startProtectedPreviewSession();
    preview.candidate(backend("A"), { id: "A" }).activate();
    other.candidate(backend("other"), { id: "other" }).activate();
    try {
      const cookie = await access(preview);
      expect(preview.url).not.toBe(other.url);
      expect((await fetch(other.url, { headers: { cookie } })).status).toBe(401);
      expect(() => preview.candidate(backend("large"), { id: "large", resources: inventory("oversized") })).toThrow(/byte limit/);
      preview.candidate(backend("B"), { id: "B" }).activate();
      expect(await (await fetch(preview.url, { headers: { cookie } })).text()).toBe("B");
      now += 21;
      expect((await fetch(preview.url, { headers: { cookie } })).status).toBe(401);
      const staged = preview.candidate(backend("staged"), { id: "staged" });
      preview.beginStop();
      expect(() => staged.activate()).toThrow();
      expect(() => preview.issueOpenUrl()).toThrow();
      expect((await fetch(preview.url, { headers: { cookie } })).status).toBe(503);
    } finally { await preview.close(); await other.close(); }
  });
});
