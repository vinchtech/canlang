import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { mkdtemp, mkdir, rm, symlink, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { InvariantProducerBundleCache, invariantProducerIdentity, assertInvariantProducerBundles,
  MCP_BUNDLE_MARKERS, HTTP_BUNDLE_MARKERS, type ProducerInputIdentity } from "../src/deploy/producer-bundles.js";

const identity = (name: string, path = `/${name}`, sha = "a"): ProducerInputIdentity => ({
  name, canonicalPath: path, sha256: sha.repeat(64), bytes: 123,
});
const captured = [identity("package:producer"), identity("extra:source:producer"), identity("extra:node"), identity("extra:esbuild")];
const outputs = { modules: {
  "worker/mcp-handler.js": MCP_BUNDLE_MARKERS.join(" "),
  "worker/http-operations.js": HTTP_BUNDLE_MARKERS.join(" "),
} };
const key = (inputs = captured, resolutions = ["/package:producer"]): string => invariantProducerIdentity(inputs, resolutions);

it("hits for unchanged producers across app edits and misses changed source, package, tool or resolution", () => {
  const cache = new InvariantProducerBundleCache();
  const first = key([...captured, identity("source:App.can", "/app", "b")]);
  cache.remember(first, outputs);
  const same = key([...captured].reverse().concat(identity("source:App.can", "/app", "c")));
  expect(same).toBe(first);
  expect(cache.get(same)?.mcp.contents).toBe(outputs.modules["worker/mcp-handler.js"]);
  for (const name of ["package:producer", "extra:source:producer", "extra:node", "extra:esbuild"]) {
    const changed = captured.map(input => input.name === name ? { ...input, sha256: "d".repeat(64) } : input);
    expect(cache.get(key(changed))).toBeUndefined();
  }
  expect(cache.get(key(captured, ["/extra:source:producer"]))).toBeUndefined();
});

it("refuses missing identities, partial outputs and corrupt transported bytes before reuse", () => {
  expect(() => key(captured.filter(input => input.name !== "extra:esbuild"))).toThrow("incomplete captured");
  expect(() => key(captured, ["/not-captured"])).toThrow("incomplete captured");
  expect(() => key(captured.map(input => ({ ...input, sha256: null })))).toThrow("incomplete captured");
  const cache = new InvariantProducerBundleCache(), selected = key();
  expect(() => cache.remember(selected, { modules: { "worker/mcp-handler.js": "partial" } })).toThrow("incomplete producer");
  cache.remember(selected, outputs);
  const completed = cache.get(selected)!;
  expect(() => assertInvariantProducerBundles({ ...completed, http: { ...completed.http, contents: `${completed.http.contents} changed` } }, selected)).toThrow("corrupt output");
  expect(() => assertInvariantProducerBundles(completed, "b".repeat(64))).toThrow("identity mismatch");
  const missingMarker = "export const other = 1;";
  expect(() => assertInvariantProducerBundles({ ...completed,
    mcp: { contents: missingMarker, sha256: createHash("sha256").update(missingMarker).digest("hex") },
  }, selected)).toThrow("incomplete or corrupt");
});

it("bounds session retention by two entries and total output bytes with least-recently-used eviction", () => {
  const cache = new InvariantProducerBundleCache();
  const a = "a".repeat(64), b = "b".repeat(64), c = "c".repeat(64);
  cache.remember(a, outputs); cache.remember(b, outputs);
  expect(cache.get(a)).toBeDefined();
  cache.remember(c, outputs);
  expect(cache.get(b)).toBeUndefined(); expect(cache.get(a)).toBeDefined(); expect(cache.get(c)).toBeDefined();
  cache.remember("d".repeat(64), { modules: { ...outputs.modules,
    "worker/mcp-handler.js": outputs.modules["worker/mcp-handler.js"] + " ".repeat(16 * 1024 * 1024),
  } });
  expect(cache.get("d".repeat(64))).toBeUndefined();
  expect(cache.get(a)).toBeDefined();
});

it("misses a dependency-edge rewire between two already captured package instances", async () => {
  const root = realpathSync(await mkdtemp(join(tmpdir(), "can-producer-resolution-")));
  try {
    const owner = join(root, "owner"), a = join(root, "a"), b = join(root, "b");
    await Promise.all([mkdir(join(owner, "node_modules"), { recursive: true }), mkdir(a), mkdir(b)]);
    await writeFile(join(owner, "package.json"), JSON.stringify({ name: "owner", version: "1", dependencies: { dep: "*" } }));
    await writeFile(join(a, "package.json"), JSON.stringify({ name: "dep", version: "1" }));
    await writeFile(join(b, "package.json"), JSON.stringify({ name: "dep", version: "1" }));
    const link = join(owner, "node_modules/dep");
    await symlink(a, link);
    const inputs = [...captured, ...[owner, a, b].map((path, index) => identity(`package:${index === 0 ? "owner" : "dep"}@1/instance:${index}/package.json`, join(path, "package.json")))];
    const before = key(inputs);
    await unlink(link); await symlink(b, link);
    expect(key(inputs)).not.toBe(before);
    expect(() => key(inputs.filter(input => input.canonicalPath !== join(b, "package.json")))).toThrow("outside captured closure");
  } finally { await rm(root, { recursive: true, force: true }); }
});
