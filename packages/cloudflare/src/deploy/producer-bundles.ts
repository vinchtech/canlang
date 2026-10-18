/** Exact, bounded reuse of completed application-independent producer output. */
import { createHash } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import type { PackageDeployBundle } from "./bundle.js";

export const INTERFACES_MCP_SERVER_DIST = "@canlang/interfaces/mcp/server";
export const INTERFACES_HTTP_OPERATIONS_DIST = "@canlang/interfaces/http/operations";
export const MCP_REGISTRY_DIST = "@canlang/cloudflare/runtime/mcp-registry";
export const MCP_BUNDLE_MARKERS = ["createMcpHandler", "createArtifactRegistry", "createArtifactCatalog", "IdentityError"] as const;
export const HTTP_BUNDLE_MARKERS = [
  "receiverFromIdentity", "handleOperationRequest", "handlePageRequest", "handlePagePreferencePost", "handleAuthRequest",
  "parseJsonBody", "JSON_BODY_MAX_BYTES", "SESSION_EXPIRES_MS", "createSourceFormBindings", "IdentityError",
] as const;
const KEYS = ["worker/mcp-handler.js", "worker/http-operations.js"] as const;
const MAX_BYTES = 16 * 1024 * 1024;
const hash = (value: string): string => createHash("sha256").update(value).digest("hex");

export interface ProducerInputIdentity {
  readonly name: string;
  readonly canonicalPath: string | null;
  readonly sha256: string | null;
  readonly bytes: number | null;
}

/** The captured source/output closure also pins the driver and generated entries.
 * Resolution is explicit because identical file sets can have different owners. */
export function invariantProducerIdentity(inputs: readonly ProducerInputIdentity[], resolutions: readonly string[]): string {
  const selected = inputs.filter(input => input.name.startsWith("package:") || input.name.startsWith("extra:source:") ||
    input.name === "extra:node" || input.name === "extra:esbuild");
  if (selected.length === 0 || selected.some(input => input.canonicalPath === null || input.sha256 === null ||
      !/^[a-f0-9]{64}$/.test(input.sha256) || input.bytes === null || !Number.isSafeInteger(input.bytes) || input.bytes < 0) ||
      new Set(selected.map(input => input.name)).size !== selected.length ||
      resolutions.length === 0 || resolutions.some(path => !selected.some(input => input.canonicalPath === path)) ||
      !selected.some(input => input.name === "extra:node") || !selected.some(input => input.name === "extra:esbuild")) {
    throw new Error("producer reuse: incomplete captured producer identity");
  }
  return hash(JSON.stringify({
    dependencyResolution: capturedDependencyResolution(selected),
    nodePath: process.env.NODE_PATH ?? null,
    version: 1, profile: { bundle: true, platform: "browser", format: "esm", target: "esnext", minifyWhitespace: false, external: false },
    resolutions,
    inputs: selected.map(({ name, canonicalPath, sha256, bytes }) => ({ name, canonicalPath, sha256, bytes }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  }));
}

/** Record dependency edges too: the same inventory can contain two instances
 * while a node_modules link changes which one an owner resolves. */
function capturedDependencyResolution(inputs: readonly ProducerInputIdentity[]): readonly unknown[] {
  const manifests = inputs.filter(input => input.name.startsWith("package:") && input.canonicalPath!.endsWith("/package.json"));
  const edges: Array<readonly [string, string, string | null]> = [];
  for (const input of manifests) {
    const path = input.canonicalPath!;
    const manifest = JSON.parse(readFileSync(path, "utf8")) as { name?: unknown; version?: unknown; dependencies?: Record<string, unknown> };
    if (typeof manifest.name !== "string" || typeof manifest.version !== "string" ||
        !input.name.startsWith(`package:${manifest.name}@${manifest.version}/`) || manifest.dependencies === undefined) continue;
    const resolver = createRequire(path);
    for (const dependency of Object.keys(manifest.dependencies).sort()) {
      let target: string | null = null;
      for (const directory of resolver.resolve.paths(dependency) ?? []) {
        const candidate = join(directory, dependency, "package.json");
        try {
          if (statSync(candidate).isFile()) { target = realpathSync(candidate); break; }
        } catch (error) {
          if (!["ENOENT", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error;
        }
      }
      if (target !== null && !inputs.some(captured => captured.canonicalPath === target)) {
        throw new Error("producer reuse: resolved dependency is outside captured closure");
      }
      edges.push([path, dependency, target]);
    }
  }
  return edges.sort((a, b) => `${a[0]}:${a[1]}`.localeCompare(`${b[0]}:${b[1]}`));
}

export interface InvariantProducerBundles {
  readonly identity: string;
  readonly mcp: { readonly contents: string; readonly sha256: string };
  readonly http: { readonly contents: string; readonly sha256: string };
}

/** Refuse partial or corrupt transport/cache data before selecting either half. */
export function assertInvariantProducerBundles(value: InvariantProducerBundles, identity: string | undefined): void {
  if (identity === undefined || !/^[a-f0-9]{64}$/.test(identity) || value?.identity !== identity) {
    throw new Error("producer reuse: producer identity mismatch");
  }
  for (const [entry, markers] of [[value.mcp, MCP_BUNDLE_MARKERS], [value.http, HTTP_BUNDLE_MARKERS]] as const) {
    if (typeof entry?.contents !== "string" || entry.contents.length === 0 || hash(entry.contents) !== entry.sha256 ||
        !markers.every(marker => entry.contents.includes(marker))) throw new Error("producer reuse: incomplete or corrupt output");
  }
}

/** Owned by one installed preview builder; no app/check/permission results enter. */
export class InvariantProducerBundleCache {
  private readonly entries = new Map<string, InvariantProducerBundles>();
  private bytes = 0;

  get(identity: string): InvariantProducerBundles | undefined {
    const entry = this.entries.get(identity);
    if (entry === undefined) return undefined;
    assertInvariantProducerBundles(entry, identity);
    this.entries.delete(identity); this.entries.set(identity, entry);
    return entry;
  }

  remember(identity: string, bundle: Pick<PackageDeployBundle, "modules">): void {
    const mcp = bundle.modules[KEYS[0]], http = bundle.modules[KEYS[1]];
    if (typeof mcp !== "string" || typeof http !== "string") throw new Error("producer reuse: incomplete producer output");
    const entry: InvariantProducerBundles = Object.freeze({ identity,
      mcp: Object.freeze({ contents: mcp, sha256: hash(mcp) }), http: Object.freeze({ contents: http, sha256: hash(http) }) });
    assertInvariantProducerBundles(entry, identity);
    const entryBytes = Buffer.byteLength(mcp) + Buffer.byteLength(http);
    // An oversized coherent build still works; it simply does not become retained.
    if (entryBytes > MAX_BYTES) return;
    const existing = this.entries.get(identity);
    if (existing !== undefined) { this.bytes -= this.entryBytes(existing); this.entries.delete(identity); }
    while (this.entries.size >= 2 || this.bytes + entryBytes > MAX_BYTES) {
      const oldest = this.entries.keys().next().value!;
      this.bytes -= this.entryBytes(this.entries.get(oldest)!); this.entries.delete(oldest);
    }
    this.entries.set(identity, entry); this.bytes += entryBytes;
  }

  private entryBytes(entry: InvariantProducerBundles): number {
    return Buffer.byteLength(entry.mcp.contents) + Buffer.byteLength(entry.http.contents);
  }
}
