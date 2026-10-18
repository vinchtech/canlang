import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { CompileArtifact } from "@canlang/contracts";
import type { PackageDeployBundle } from "../src/deploy/bundle.js";
import { classifyDevelopmentChange, createDevelopmentChangeFacts } from "../src/dev/change-classification.js";

const js = `import {title as heading,text as paragraph} from "@canlang/ui";
export const page = {path:"/",admit:async()=>({}),render:renderPage};
export async function renderPage(c) { return await heading({context:c,text:"Hello"}) + await paragraph({context:c,values:["World"]}); }
export async function operation(){ return "unchanged behavior"; }`;
const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const digest = (text: string): string => createHash("sha256").update(text).digest("hex");
function fixture() {
  const artifact: CompileArtifact = {
    artifact_version: 1, language_version: "1", tool_version: "1", sources: [{ path: "App.can", sha256: "a".repeat(64) }],
    modules: [{ path: "app.js", js, map: { version: 3, file: "App.can", sources: [], sourcesContent: [], mappings: "", names: [] } }],
    callables: [], pages: [{ owner: "app", path: "/", module: "app.js", export: "page" }], requires: [], tests: [],
    stylesheets: [{ path: "can.generated/style/style.css", css: "p{color:red}", sha256: digest("p{color:red}"),
      owner: { kind: "style", unitId: "style", canPath: "App.can", canRevision: "a", start: 0, end: 1 } }],
  };
  const bundle = { modules: { "app.js": js, "runtime/producer.js": "export const policy = 1;", "worker/artifact.js": "generated artifact", "worker/http-assets.js": "generated resource manifest" },
    binaries: {}, resources: { "browser/can-style.css": { bytes: bytes("p{color:red}"), contentType: "text/css" },
      "browser/bootstrap.js": { bytes: bytes("unchanged browser"), contentType: "application/javascript" } } } as unknown as PackageDeployBundle;
  return { artifact, bundle, producer: "b".repeat(64) };
}
const facts = (value: ReturnType<typeof fixture>) => createDevelopmentChangeFacts(value.artifact, value.bundle, value.producer, { active: true });

it("classifies checked CSS bytes only while retaining explicit fresh form authority requirements", () => {
  const previous = fixture(), next = fixture();
  next.artifact.stylesheets![0]!.css = "p{color:blue}"; next.artifact.stylesheets![0]!.sha256 = digest("p{color:blue}");
  next.bundle.resources["browser/can-style.css"] = { bytes: bytes("p{color:blue}"), contentType: "text/css" };
  next.bundle.modules["worker/artifact.js"] = "new checked artifact metadata";
  next.bundle.modules["worker/http-assets.js"] = "new checked resource manifest";
  next.artifact.sources[0]!.sha256 = "c".repeat(64);
  const before = facts(previous), after = facts(next);
  expect(before.artifactSha256).not.toBe(after.artifactSha256);
  expect(before.sourceFormRevisionSha256).not.toBe(after.sourceFormRevisionSha256);
  expect(classifyDevelopmentChange(before, after)).toEqual({ kind: "css", requiresFreshAuthority: true,
    stylesheet: { key: "browser/can-style.css", sha256: digest("p{color:blue}") } });
});

it("admits only display literals through verified UI bindings in the checked page render function", () => {
  for (const [before, after] of [["Hello", "A longer title"], ["World", "A new paragraph"]]) {
    const previous = fixture(), next = fixture();
    next.artifact.modules[0]!.js = js.replace(before, after);
    next.artifact.sources[0]!.sha256 = "d".repeat(64);
    expect(classifyDevelopmentChange(facts(previous), facts(next))).toEqual({ kind: "page", requiresFreshAuthority: true });
  }
  for (const replace of [
    (source: string) => source.replace("unchanged behavior", "changed query or behavior"),
    (source: string) => source.replace('path:"/"', 'path:"/other"'),
    (source: string) => source.replace('admit:async()=>({})', 'admit:async()=>({allowed:true})'),
    (source: string) => source.replace('context:c,text:', 'context:{locale:"nl"},text:'),
    (source: string) => source.replace('text:"Hello"', 'text:await query("Hello")'),
  ]) {
    const previous = fixture(), next = fixture(); next.artifact.modules[0]!.js = replace(js);
    expect(classifyDevelopmentChange(facts(previous), facts(next)).kind).toBe("reload");
  }
});

it("holds route, policy, binding, schema, generated behavior, client, dependency and producer identities", () => {
  const changes: Array<(value: ReturnType<typeof fixture>) => void> = [
    value => { value.artifact.pages[0]!.path = "/new"; },
    value => { Object.assign(value.artifact, { modelPolicies: [{ changed: true }] }); },
    value => { Object.assign(value.artifact, { runtimeBindings: [{ changed: true }] }); },
    value => { Object.assign(value.artifact, { models: [{ changed: true }] }); },
    value => { Object.assign(value.artifact, { operations: [{ changed: true }] }); },
    value => { value.artifact.generatedViews = [{ view: "app.Row", module: "generated.js", renderExport: "render", mountExport: "mount" }]; },
    value => { value.bundle.resources["browser/bootstrap.js"]!.bytes[0] = 2; },
    value => { value.bundle.modules["runtime/producer.js"] += " changed"; },
    value => { value.producer = "e".repeat(64); },
    value => { value.artifact.stylesheets![0]!.assets = [{ path: "can.generated/style/photo.png", contentBase64: "AA==", sha256: "0".repeat(64), contentType: "image/png" }]; },
    value => { Object.assign(value.artifact, { locales: ["nl"] }); },
  ];
  for (const change of changes) {
    const previous = fixture(), next = fixture(); change(next);
    expect(classifyDevelopmentChange(facts(previous), facts(next)).kind).toBe("reload");
  }
});

it("refuses shadowed factories, non-page display calls, mixed changes, unknown producers and absent facts", () => {
  for (const shadow of [
    js.replace('export async function renderPage(c)', 'export async function renderPage(c,heading)'),
    js.replace('render:renderPage', 'render:anotherFunction'),
  ]) {
    const previous = fixture(), next = fixture(); previous.artifact.modules[0]!.js = shadow; next.artifact.modules[0]!.js = shadow.replace("Hello", "changed");
    expect(classifyDevelopmentChange(facts(previous), facts(next)).kind).toBe("reload");
  }
  const previous = fixture(), mixed = fixture();
  mixed.artifact.modules[0]!.js = js.replace("Hello", "changed");
  mixed.bundle.resources["browser/can-style.css"] = { bytes: bytes("p{color:blue}"), contentType: "text/css" };
  expect(classifyDevelopmentChange(facts(previous), facts(mixed)).kind).toBe("reload");
  expect(classifyDevelopmentChange(undefined, facts(previous)).kind).toBe("reload");
  expect(classifyDevelopmentChange({ version: 1 } as never, { version: 1 } as never).kind).toBe("reload");
  expect(classifyDevelopmentChange(facts(previous), createDevelopmentChangeFacts(previous.artifact, previous.bundle, undefined, { active: true })).kind).toBe("reload");
  const same = fixture(); same.artifact.sources[0]!.sha256 = "f".repeat(64); same.artifact.modules[0]!.map.names.push("new source location");
  expect(classifyDevelopmentChange(facts(previous), facts(same))).toEqual({ kind: "unchanged", requiresFreshAuthority: true });
});
