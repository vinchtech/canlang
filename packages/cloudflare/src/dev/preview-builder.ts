import type { DevPhaseReporter } from "./observation.js";
/**
 * Local preview admission for the first one-file D1/Identity profile.
 * The package producer supplies a portable bundle and its complete consumed
 * input inventory; the session owns capture, revisions, and promotion.
 */
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ActivationVerdict, CompileArtifact } from "@canlang/contracts";
import { CSRF_FIELD, PRESESSION_FIELD, TEAM_FIELD } from "@canlang/contracts";
import { deriveCsrfToken, parseSessionCookie } from "@canlang/identity";
import {
  assertLinksResolve,
  assertWorkerdLoadable,
  bundleMixedSha256,
  generatedStyleResources,
  inventorizeAssets,
  type PackageDeployBundle,
} from "../deploy/bundle.js";
import { PINNED_COMPATIBILITY_DATE } from "./zero-config.js";
import { startLocalDev, type LocalDev, type LocalRuntimeBackend } from "./local-run.js";
import { cleanupAfterFailure, DevCleanupError, retryableDispose } from "./cleanup.js";
import type { D1Database } from "@cloudflare/workers-types";
import { startProtectedPreviewSession, type ProtectedPreviewSession, type PreviewGeneration } from "./preview-bridge.js";
import {
  captureIsCurrent,
  verifyCompilerSources,
  type CapturedFileIdentity,
  type SingleFileCapture,
} from "./source-capture.js";
import type { DevelopmentChangeFacts } from "./change-classification.js";
import type { SessionServicePreview } from "./session-service.js";
import type { CompiledExampleInput } from "./example-runner.js";
import { openRetainedPreviewState } from "./preview-state.js";
import { configureLocalBindings, planLocalBindings, probeLocalR2, type LocalBindingImplementations } from "./local-bindings.js";

const PROFILE = "local-d1-identity";
const DEVELOPMENT_RESOURCE = "development/update-client.js";
const BROWSER_KEYS = ["browser/bootstrap.js", "browser/can-style.css", "browser/polling.js"] as const;
export const LOCAL_PREVIEW_CAPABILITIES = [
  "canlang.builtins", "values.decimal", "values.int64", "values.money", "values.temporal", "state",
  "state.machines", "state.parameters", "state.field-validation", "interfaces.input-choices", "cloudflare.runtime-bindings",
] as const;
const PROFILE_CAPABILITIES = new Set<string>(LOCAL_PREVIEW_CAPABILITIES);
const SHA256 = /^[a-f0-9]{64}$/;

export class PreviewAdmissionError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "PreviewAdmissionError";
  }
}

/** Availability is explicit even when a resource has no local implementation. */
export interface LocalPreviewResources {
  readonly d1?: { readonly binding: string; readonly availability: "real_local" | "simulated" | "unavailable" };
  /** Identity is the production D1-backed service, not a synthetic caller. */
  readonly identity?: { readonly backingBinding: string; readonly availability: "real_local" | "simulated" | "unavailable" };
}

/**
 * T06 producer evidence. `consumedInputs` must enumerate every installed
 * package output read to produce this bundle, with the same logical names as
 * the immutable capture. The producer, not an agent request, owns this claim.
 */
export interface PortableBundleEvidence {
  readonly bundle: PackageDeployBundle;
  readonly captureEpochMaterial: string;
  /** Hash of the parsed artifact's JSON serialization, not compiler stdout bytes. */
  readonly artifactJsonSha256: string;
  readonly consumedInputs: readonly Pick<CapturedFileIdentity, "name" | "canonicalPath" | "sha256" | "bytes">[];
}

export interface LocalPreviewBundleRequest {
  readonly signal?: AbortSignal;
  readonly artifact: CompileArtifact;
  readonly capture: SingleFileCapture;
  /** Derived only after source, capability and resource admission. */
  readonly verdict: ActivationVerdict & { readonly active: true };
  readonly assets: { readonly browser: true; readonly valuesWasm: boolean };
}

export interface LocalPreviewBuilderOptions {
  /** Native owner supplies access/publication; this mode opens no TS preview listener. */
  readonly externalOrigin?: string;
  /** Retain this disposal handle while startup/probing is still pending. */
  readonly onAllocated?: (dispose: () => Promise<void>) => void;
  /** Real installed local providers; absent services/classes remain prerequisites. */
  readonly runtimeImplementations?: LocalBindingImplementations;
  readonly resources: LocalPreviewResources;
  /** Host-owned retained development data; omission keeps fixtures disposable. */
  readonly persistenceRoot?: string;
  /** Trusted T06 producer runs the actual activation gates for this local build. */
  readonly activationVerdict?: (artifact: CompileArtifact, capture: SingleFileCapture) => Promise<ActivationVerdict>;
  /** Recheck the same gates on the serving Worker's actual DB before exposure. */
  readonly confirmRunningActivation?: (artifact: CompileArtifact, capture: SingleFileCapture, db: D1Database, databaseId: string, owner?: string, identities?: D1Database) => Promise<ActivationVerdict>;
  /** Trusted installed-package producer. No provider means no ready preview. */
  readonly produceBundle?: (request: LocalPreviewBundleRequest) => Promise<PortableBundleEvidence>;
  /** T06 host configuration, called only after the protected loopback origin exists. */
  readonly workerVarsForOrigin?: (origin: string) => Readonly<Record<string, unknown>>;
  /** Real D1 Identity seed; its credentials are disclosed only by preview.open. */
  readonly seedLocalActors?: (db: D1Database, artifact: CompileArtifact, capture: SingleFileCapture) => Promise<LocalPreviewSeed>;
}

export interface LocalPreviewActor {
  readonly label: string;
  readonly email: string;
  readonly password: string;
  readonly teams: readonly string[];
}

export interface LocalPreviewSeed {
  readonly actors: readonly LocalPreviewActor[];
  readonly probe: { readonly email: string; readonly password: string; readonly teamId: string };
  /** Trusted Identity producer output; never selected by browser request data. */
  readonly owners: readonly { readonly owner: string; readonly binding: string }[];
}

export type LocalPreviewWithActors = SessionServicePreview & {
  activate(): void;
  issueLocalActors(): readonly LocalPreviewActor[];
  exampleInput(): LocalPreviewExampleInput;
  runtimeBackend?(): LocalRuntimeBackend;
  probeRuntime?(): Promise<void>;
};

export interface LocalPreviewBuilder {
  (artifact: CompileArtifact, capture: SingleFileCapture, artifactBytes?: Uint8Array,
    context?: { signal?: AbortSignal; onPhase?: DevPhaseReporter }): Promise<LocalPreviewWithActors>;
  beginStop(): void;
  dispose(): Promise<void>;
}

export type LocalPreviewExampleInput = Omit<CompiledExampleInput, "selectedRow" | "runId" | "testkit">;

function fail(code: string, message: string): never {
  throw new PreviewAdmissionError(code, message);
}

function sha256(value: string | Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Classify declared containment roots before allocating preview resources. */
function previewStorageMode(artifact: CompileArtifact): "global" | "team" {
  const models = artifact.models;
  if (models === undefined) return "global";
  if (!Array.isArray(models)) fail("MODEL_OWNERSHIP_INVALID", "preview models must be an array");
  const byName = new Map<string, NonNullable<CompileArtifact["models"]>[number]>();
  for (const model of models) {
    if (typeof model !== "object" || model === null || Array.isArray(model) ||
        typeof model.name !== "string" || model.name === "" || byName.has(model.name)) {
      fail("MODEL_OWNERSHIP_INVALID", "preview requires unique nonempty model names");
    }
    if ((model.scope !== undefined && model.scope !== "app") ||
        (model.parent !== undefined && (typeof model.parent !== "string" || model.parent === "")) ||
        (model.parent !== undefined && model.scope !== undefined)) {
      fail("MODEL_OWNERSHIP_INVALID", "preview model ownership requires a parent or an app scope, not both");
    }
    byName.set(model.name, model);
  }
  const resolved = new Map<string, "global" | "team">();
  for (const model of models) {
    const path: string[] = [];
    const visiting = new Set<string>();
    let name = model.name;
    let mode = resolved.get(name);
    while (mode === undefined) {
      const current = byName.get(name);
      if (current === undefined || visiting.has(name)) {
        fail("MODEL_OWNERSHIP_INVALID", "preview model ownership has a missing or cyclic parent");
      }
      visiting.add(name);
      path.push(name);
      if (current.parent === undefined) mode = current.scope === "app" ? "global" : "team";
      else { name = current.parent; mode = resolved.get(name); }
    }
    for (const child of path) resolved.set(child, mode);
  }
  const modes = new Set(resolved.values());
  if (modes.size > 1) {
    fail("MIXED_OWNER_PROFILE_UNSUPPORTED", "mixed app/team preview requires an owning operation and page storage-selection API");
  }
  return modes.has("team") ? "team" : "global";
}

function admitPreviewInputs(artifact: CompileArtifact, capture: SingleFileCapture, resources: LocalPreviewResources): void {
  if (capture.profile !== PROFILE) fail("PROFILE_UNSUPPORTED", `preview profile ${capture.profile} is unsupported`);
  const source = verifyCompilerSources(capture, { complete: true, sources: artifact.sources });
  if (!source.ok) fail("SOURCE_MISMATCH", `preview artifact source ${source.reason}`);
  if (resources.d1?.binding !== "DB" || resources.d1.availability !== "real_local") {
    fail("D1_UNAVAILABLE", "preview requires a real local D1 binding named DB");
  }
  if (resources.identity?.backingBinding !== "DB" || resources.identity.availability !== "real_local") {
    fail("IDENTITY_UNAVAILABLE", "preview requires real local Identity backed by DB");
  }
  for (const name of ["compiler", "catalog", "help-index"]) {
    if (!capture.inputs.some(input => input.name === name && input.state === "present")) {
      fail("INPUT_UNAVAILABLE", `preview requires captured ${name} input`);
    }
  }
  if (!capture.inputs.some(input => input.name.startsWith("package:") && input.state === "present")) {
    fail("INPUT_UNAVAILABLE", "preview requires captured package outputs");
  }
  if (artifact.pages.length === 0 && (artifact.operations?.length ?? 0) === 0) {
    fail("PROFILE_UNSUPPORTED", "preview profile requires at least one page or checked operation");
  }
  for (const requirement of artifact.requires) {
    const supportedVersion = requirement.capability === "canlang.builtins" ? 0 : 1;
    if (!PROFILE_CAPABILITIES.has(requirement.capability) || requirement.min_version !== supportedVersion) {
      fail("CAPABILITY_UNAVAILABLE", `preview cannot admit ${requirement.capability}@${requirement.min_version}`);
    }
  }
}

async function admittedVerdict(
  artifact: CompileArtifact, capture: SingleFileCapture, options: LocalPreviewBuilderOptions,
): Promise<ActivationVerdict & { active: true }> {
  if (options.activationVerdict === undefined) {
    fail("ACTIVATION_UNAVAILABLE", "installed activation gate producer is unavailable");
  }
  const verdict = await options.activationVerdict(artifact, capture);
  if (verdict?.active !== true) {
    fail("ACTIVATION_REFUSED", "installed activation gates did not admit this preview build");
  }
  return verdict;
}

function compareInputEvidence(capture: SingleFileCapture, evidence: PortableBundleEvidence): void {
  if (evidence.captureEpochMaterial !== capture.epochMaterial) {
    fail("BUNDLE_REVISION_MISMATCH", "portable bundle was built for another captured revision");
  }
  const selected = capture.inputs.filter(input => input.name.startsWith("package:") || input.name.startsWith("extra:"));
  const observed = [...evidence.consumedInputs].sort((a, b) => a.name.localeCompare(b.name));
  const expected = [...selected].sort((a, b) => a.name.localeCompare(b.name));
  if (observed.length === 0 || observed.length !== expected.length) {
    fail("BUNDLE_INPUTS_INCOMPLETE", "portable bundle input inventory does not cover captured package outputs");
  }
  for (let index = 0; index < expected.length; index += 1) {
    const actual = observed[index];
    const input = expected[index];
    if (actual === undefined || input === undefined || input.state !== "present" || !SHA256.test(actual.sha256 ?? "") ||
        actual.name !== input.name || actual.canonicalPath !== input.canonicalPath ||
        actual.sha256 !== input.sha256 || actual.bytes !== input.bytes) {
      fail("BUNDLE_INPUTS_INCOMPLETE", "portable bundle consumed inputs differ from the captured package outputs");
    }
  }
}

function resourcesSha256(resources: PackageDeployBundle["resources"]): string {
  const rows = Object.keys(resources).sort().map(key => {
    const resource = resources[key];
    if (resource === undefined || !(resource.bytes instanceof Uint8Array) || typeof resource.contentType !== "string") {
      fail("RESOURCE_INVALID", `invalid browser resource ${key}`);
    }
    return { key, contentType: resource.contentType, bytes: resource.bytes.length, sha256: sha256(resource.bytes) };
  });
  return sha256(JSON.stringify({ version: 1, resources: rows }));
}

function snapshotBundle(source: PackageDeployBundle): PackageDeployBundle {
  return {
    ...source,
    ...(source.developmentFacts === undefined ? {} : { developmentFacts: structuredClone(source.developmentFacts) }),
    modules: { ...source.modules },
    binaries: Object.fromEntries(Object.entries(source.binaries).map(([key, bytes]) => [key, new Uint8Array(bytes)])),
    resources: Object.fromEntries(Object.entries(source.resources).map(([key, resource]) =>
      [key, { bytes: new Uint8Array(resource.bytes), contentType: resource.contentType }])),
  };
}

function verifyBundle(artifact: CompileArtifact, capture: SingleFileCapture, evidence: PortableBundleEvidence): PackageDeployBundle {
  if (evidence.artifactJsonSha256 !== sha256(JSON.stringify(artifact))) {
    fail("BUNDLE_ARTIFACT_MISMATCH", "portable bundle artifact digest differs from checked artifact");
  }
  compareInputEvidence(capture, evidence);
  // Copy before checking: the checked bytes are exactly those later staged.
  let bundle: PackageDeployBundle;
  try { bundle = snapshotBundle(evidence.bundle); }
  catch { fail("BUNDLE_INVALID", "portable bundle module, binary or resource inventory is missing"); }
  if (bundle.mainModule !== "worker/main.js" || bundle.moduleCount !== Object.keys(bundle.modules).length ||
      bundle.modules[bundle.mainModule] === undefined || bundle.modules["worker/artifact.js"] === undefined ||
      bundle.modules["worker/http-assets.js"] === undefined || bundle.modules["worker/mcp-handler.js"] === undefined ||
      bundle.modules["worker/http-operations.js"] === undefined) {
    fail("BUNDLE_INVALID", "portable bundle lacks required Worker modules");
  }
  const sorted = Object.fromEntries(Object.entries(bundle.modules).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  if (bundle.sha256 !== sha256(JSON.stringify({ mainModule: bundle.mainModule, modules: sorted })) ||
      bundle.mcpBundleBytes !== bundle.modules["worker/mcp-handler.js"]!.length ||
      bundle.httpOperationsBytes !== bundle.modules["worker/http-operations.js"]!.length ||
      bundle.mcpBundleBytes === 0 || bundle.httpOperationsBytes === 0 ||
      bundle.mixedSha256 !== bundleMixedSha256(bundle.mainModule, inventorizeAssets(bundle.modules, bundle.binaries))) {
    fail("BUNDLE_INTEGRITY", "portable bundle module or binary digest is invalid");
  }
  const staged = bundle.modules["worker/artifact.js"]!;
  if (!staged.split("\n").includes(`export const artifact = ${JSON.stringify(artifact)};`) ||
      !staged.split("\n").includes('export const verdict = {"active":true};')) {
    fail("BUNDLE_ARTIFACT_MISMATCH", "portable bundle does not stage the admitted artifact and verdict");
  }
  const generatedResources = generatedStyleResources(artifact);
  const keys = Object.keys(bundle.resources).sort();
  const browserKeys = packagedBrowserKeys(bundle);
  if (keys.join("\n") !== [...browserKeys, ...Object.keys(generatedResources)].sort().join("\n") ||
      bundle.resourcesSha256 !== resourcesSha256(bundle.resources) ||
      !staged.includes(`"resourcesSha256":"${bundle.resourcesSha256}"`)) {
    fail("RESOURCE_INVALID", "portable bundle lacks exact packaged browser resource evidence");
  }
  for (const key of browserKeys) {
    const contentType = key.endsWith(".css") ? "text/css" : "application/javascript";
    if (bundle.resources[key]?.contentType !== contentType || bundle.resources[key]!.bytes.length === 0) {
      fail("RESOURCE_INVALID", `packaged browser resource ${key} is invalid`);
    }
  }
  for (const [key, expected] of Object.entries(generatedResources)) {
    const actual = bundle.resources[key];
    if (actual?.contentType !== expected.contentType || sha256(actual.bytes) !== sha256(expected.bytes)) {
      fail("RESOURCE_INVALID", `portable bundle changed owning stylesheet asset ${key}`);
    }
  }
  assertWorkerdLoadable(bundle.modules);
  assertLinksResolve(bundle.modules, Object.keys(bundle.binaries));
  qualifyDevelopmentFacts(bundle, evidence);
  return bundle;
}

function packagedBrowserKeys(bundle: PackageDeployBundle): string[] {
  return [...BROWSER_KEYS, ...(Object.hasOwn(bundle.resources, DEVELOPMENT_RESOURCE) ? [DEVELOPMENT_RESOURCE] : [])];
}

function qualifyDevelopmentFacts(bundle: PackageDeployBundle, evidence: PortableBundleEvidence): void {
  const facts = bundle.developmentFacts;
  const validFacts = facts !== undefined && facts.version === 1 &&
    [facts.artifactSha256, facts.sourceFormRevisionSha256, facts.invariantSha256,
      facts.executableSha256, facts.pageShapeSha256].every(value => typeof value === "string" && SHA256.test(value)) &&
    facts.artifactSha256 === evidence.artifactJsonSha256 &&
    (facts.producerIdentity === null || typeof facts.producerIdentity === "string" && SHA256.test(facts.producerIdentity)) &&
    Number.isSafeInteger(facts.displayLiteralCount) && facts.displayLiteralCount >= 0 &&
    (facts.stylesheet === null || facts.stylesheet?.key === "browser/can-style.css" &&
      typeof facts.stylesheet.sha256 === "string" && SHA256.test(facts.stylesheet.sha256) &&
      facts.stylesheet.sha256 === sha256(bundle.resources["browser/can-style.css"]!.bytes));
  if (validFacts) {
    bundle.developmentFacts = Object.freeze({ ...facts,
      stylesheet: facts.stylesheet === null ? null : Object.freeze({ ...facts.stylesheet }) }) as DevelopmentChangeFacts;
  } else {
    // Unknown or unrelated compatibility facts cannot authorize a partial update.
    delete bundle.developmentFacts;
  }
}

/** The bridge-selected origin is authoritative for production auth setup. */
export function selectPreviewWorkerVars(options: LocalPreviewBuilderOptions, origin: string): Readonly<Record<string, unknown>> {
  let selected: URL;
  try { selected = new URL(origin); }
  catch { fail("ORIGIN_INVALID", "preview bridge did not select a valid origin"); }
  if (selected.protocol !== "http:" || selected.hostname !== "127.0.0.1" || !selected.port ||
      selected.pathname !== "/" || selected.search || selected.hash || selected.username || selected.password) {
    fail("ORIGIN_INVALID", "preview auth origin must be the selected loopback address");
  }
  const vars = options.workerVarsForOrigin?.(origin);
  if (vars !== undefined && (vars === null || typeof vars !== "object" || Array.isArray(vars))) {
    fail("RESOURCE_INVALID", "preview Worker vars must be an object");
  }
  if (vars !== undefined && Object.keys(vars).some(key => [
    "DB", "STATE_DB", "STATE_CEDAR_DB", "STATE_OAK_DB", "CAN_STATE_OWNER", "CAN_STATE_OWNERS", "CAN_STATE_INITIALIZE_FRESH", "CAN_AUTH_ORIGIN", "CAN_LOCAL_QUEUE_BINDINGS", "CAN_LOCAL_FILES",
  ].includes(key))) {
    fail("RESOURCE_INVALID", "preview Worker vars cannot replace D1, owner or selected auth origin bindings");
  }
  const base = vars === undefined ? undefined : Object.getOwnPropertyDescriptor(vars, 'CAN_DEPLOYMENT_BASE');
  if (base !== undefined && (!('value' in base) || base.value !== origin)) {
    fail("RESOURCE_INVALID", "preview deployment base must be the selected protected root loopback origin");
  }
  return Object.freeze({ ...(vars ?? {}), CAN_AUTH_ORIGIN: origin, CAN_DEPLOYMENT_BASE: origin, CAN_LOCAL_FILES: true });
}

async function probeWorker(dev: LocalDev, bundle: PackageDeployBundle, origin: string, seed: LocalPreviewSeed, artifact: CompileArtifact): Promise<void> {
  const db = await dev.getD1Database("DB");
  const row = await db.prepare("SELECT 1 AS ready").first<{ ready: number }>();
  if (row?.ready !== 1) fail("D1_UNAVAILABLE", "real local DB binding did not answer a query");
  const auth = await dev.dispatchUrl(`${origin}/auth/login`, { method: "GET" });
  if (auth.status !== 200 || !(auth.headers.get("content-type") ?? "").startsWith("application/json")) {
    fail("IDENTITY_UNAVAILABLE", `installed Identity login descriptor returned HTTP ${auth.status}`);
  }
  let descriptor: unknown;
  try { descriptor = await auth.json(); } catch { fail("IDENTITY_UNAVAILABLE", "installed Identity login descriptor is invalid JSON"); }
  if (typeof descriptor !== "object" || descriptor === null || Array.isArray(descriptor) ||
      (descriptor as Record<string, unknown>)["form"] !== "login" ||
      (descriptor as Record<string, unknown>)["postTo"] !== "/auth/login" ||
      typeof (descriptor as Record<string, unknown>)["preSessionToken"] !== "string" ||
      !((descriptor as Record<string, unknown>)["preSessionToken"] as string)) {
    fail("IDENTITY_UNAVAILABLE", "installed Identity login descriptor or D1 token is missing");
  }
  const preSessionCookies = auth.headers.getSetCookie().filter(value => value.startsWith("can_presession="));
  const preSessionCookie = preSessionCookies.length === 1 ? preSessionCookies[0]!.split(";", 1)[0] : undefined;
  if (preSessionCookie === undefined || preSessionCookie === "can_presession=") {
    fail("IDENTITY_UNAVAILABLE", "installed Identity login descriptor browser binding is missing");
  }
  const login = await dev.dispatchUrl(`${origin}/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: preSessionCookie },
    body: JSON.stringify({ email: seed.probe.email, password: seed.probe.password,
      [PRESESSION_FIELD]: (descriptor as Record<string, unknown>)["preSessionToken"] }),
  });
  const sessionCookies = login.headers.getSetCookie().filter(value => value.startsWith("can_session="));
  const sessionCookie = sessionCookies.length === 1 ? sessionCookies[0]!.split(";", 1)[0] : undefined;
  const sessionToken = sessionCookie === undefined ? null : parseSessionCookie(sessionCookie);
  if (login.status !== 200 || sessionCookie === undefined || sessionToken === null) {
    fail("IDENTITY_UNAVAILABLE", `seeded member login returned HTTP ${login.status} without an app session`);
  }
  const csrf = await deriveCsrfToken(sessionToken);
  const selection = await dev.dispatchUrl(`${origin}/auth/select-team`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: sessionCookie, "x-csrf-token": csrf },
    body: JSON.stringify({ [TEAM_FIELD]: seed.probe.teamId, [CSRF_FIELD]: csrf }),
  });
  if (selection.status !== 200) {
    fail("IDENTITY_UNAVAILABLE", `seeded member team selection returned HTTP ${selection.status}`);
  }
  const grantResponse = await dev.dispatchUrl(`${origin}/mcp/grants`, {
    method: "POST", headers: { "content-type": "application/json", cookie: sessionCookie, "x-csrf-token": csrf },
    body: JSON.stringify({ client_id: "can-dev-local-probe" }),
  });
  let granted: unknown;
  try { granted = await grantResponse.json(); } catch { /* checked below */ }
  const grant = typeof granted === "object" && granted !== null && !Array.isArray(granted)
    ? (granted as Record<string, unknown>)["token"] : undefined;
  if (grantResponse.status !== 200 || typeof grant !== "string" || grant.length === 0) {
    fail("MCP_UNAVAILABLE", `seeded member MCP grant returned HTTP ${grantResponse.status}`);
  }
  const discovery = await dev.dispatchUrl(`${origin}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream",
      authorization: `Bearer ${grant}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
  });
  let discovered: unknown;
  try { discovered = await discovery.json(); } catch { /* checked below */ }
  const tools = typeof discovered === "object" && discovered !== null && !Array.isArray(discovered)
    ? (discovered as Record<string, unknown>)["result"] : undefined;
  const listed = typeof tools === "object" && tools !== null && !Array.isArray(tools)
    ? (tools as Record<string, unknown>)["tools"] : undefined;
  const hasBusinessOperations = (artifact.operations?.length ?? 0) > 0;
  if (discovery.status !== 200 || !Array.isArray(listed) ||
      (hasBusinessOperations ? listed.length === 0 : listed.length !== 0)) {
    fail("MCP_UNAVAILABLE", `seeded member business MCP discovery returned HTTP ${discovery.status} with tools inconsistent with the checked operation inventory`);
  }
  const mcp = await dev.dispatchUrl(`${origin}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
  });
  if (mcp.status !== 401 || !(mcp.headers.get("content-type") ?? "").startsWith("application/json")) {
    fail("MCP_UNAVAILABLE", `installed business MCP route did not refuse an anonymous caller (HTTP ${mcp.status})`);
  }
  for (const key of Object.keys(bundle.resources)) {
    const assetPath = key.split("/").map(encodeURIComponent).join("/");
    const response = await dev.dispatchUrl(`${origin}/assets/${assetPath}`, { method: "GET" });
    const expected = bundle.resources[key]!;
    if (response.status !== 200 || !(response.headers.get("content-type") ?? "").startsWith(expected.contentType) ||
        sha256(new Uint8Array(await response.arrayBuffer())) !== sha256(expected.bytes)) {
      fail("RESOURCE_INVALID", `installed Worker did not serve packaged ${key} bytes`);
    }
  }
  const declaredPage = artifact.pages.find(page => page.path === "/") ?? artifact.pages[0];
  // API-only apps already passed the real Identity and business MCP probes.
  if (declaredPage === undefined && hasBusinessOperations) return;
  if (declaredPage === undefined || typeof declaredPage.path !== "string" || !declaredPage.path.startsWith("/")) {
    fail("PAGE_UNAVAILABLE", "preview requires an actual declared app-relative page route");
  }
  const pageUrl = new URL(declaredPage.path, origin);
  if (pageUrl.origin !== origin) fail("PAGE_UNAVAILABLE", "declared page route escapes the protected preview origin");
  const page = await dev.dispatchUrl(pageUrl.href, { method: "GET", headers: { cookie: sessionCookie } });
  if (page.status !== 200 || !(page.headers.get("content-type") ?? "").startsWith("text/html")) {
    fail("PAGE_UNAVAILABLE", `installed page route returned HTTP ${page.status}`);
  }
}

function validatePreviewSeed(seed: LocalPreviewSeed): void {
      if (seed.actors.length !== 4 || !seed.actors.some(actor => actor.email === seed.probe.email && actor.password === seed.probe.password) ||
          seed.owners.length !== 2 || new Set(seed.owners.map(owner => owner.owner)).size !== 2 ||
          new Set(seed.owners.map(owner => owner.binding)).size !== 2 ||
          !seed.owners.some(owner => owner.owner === seed.probe.teamId) ||
          seed.owners.some(owner => !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(owner.owner) ||
            !["STATE_CEDAR_DB", "STATE_OAK_DB"].includes(owner.binding))) {
        fail("IDENTITY_UNAVAILABLE", "real local Identity seed did not provide the expected isolated team matrix");
      }
}

type PreviewBuildContext = { signal?: AbortSignal; onPhase?: DevPhaseReporter };
function previewCheckpoint(context: PreviewBuildContext | undefined, phase: Parameters<DevPhaseReporter>[0]): void {
  context?.signal?.throwIfAborted(); context?.onPhase?.(phase);
}
function checkedArtifactBytes(artifact: CompileArtifact, artifactBytes?: Uint8Array): Uint8Array {
    if (!(artifactBytes instanceof Uint8Array) || artifactBytes.length === 0 || artifactBytes.length > 16 * 1024 * 1024) {
      fail("ARTIFACT_BYTES_UNAVAILABLE", "exact verified compiler artifact bytes are unavailable");
    }
    let parsedBytes: unknown;
    try { parsedBytes = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(artifactBytes)) as unknown; }
    catch { fail("ARTIFACT_BYTES_INVALID", "verified compiler artifact bytes are not UTF-8 JSON"); }
    if (JSON.stringify(parsedBytes) !== JSON.stringify(artifact)) {
      fail("ARTIFACT_BYTES_MISMATCH", "verified compiler artifact bytes differ from the admitted artifact");
    }
    return new Uint8Array(artifactBytes);
}

async function preparePreviewTarget(options: LocalPreviewBuilderOptions, artifact: CompileArtifact,
  capture: SingleFileCapture, artifactBytes: Uint8Array | undefined, context: PreviewBuildContext | undefined) {
    admitPreviewInputs(artifact, capture, options.resources);
    const bindingPlan = planLocalBindings(artifact);
    const storageMode = bindingPlan.noModelStorageMode ?? previewStorageMode(artifact);
    if (artifact.callables.some(callable => callable.kind === "migration" || callable.kind === "handler" && !bindingPlan.queueHandlers.includes(callable.id))) {
      fail("PROFILE_UNSUPPORTED", "preview admits only compiler-checked selected queue handlers; scheduled handlers and migrations need their owning runtime");
    }
    // Resolve implementation prerequisites before allocating any preview state.
    configureLocalBindings(bindingPlan, "unused", options.runtimeImplementations);
    const verdict = await admittedVerdict(artifact, capture, options);
    if (!(await captureIsCurrent(capture))) fail("SOURCE_CHANGED", "preview capture changed before build");
    if (options.produceBundle === undefined) fail("PORTABLE_BUNDLE_UNAVAILABLE", "no verified installed-package bundle producer is configured");
    context?.signal?.throwIfAborted();
    context?.onPhase?.("bundling");
    const evidence = await options.produceBundle({
      artifact, capture, verdict,
      ...(context?.signal === undefined ? {} : { signal: context.signal }),
      assets: { browser: true, valuesWasm: artifact.requires.some(item => item.capability.startsWith("values.")) },
    });
    const bundle = verifyBundle(artifact, capture, evidence);
    const exactArtifactBytes = checkedArtifactBytes(artifact, artifactBytes);
    if (!(await captureIsCurrent(capture))) fail("SOURCE_CHANGED", "preview inputs changed during bundle production");
    return { bundle, bindingPlan, storageMode, exactArtifactBytes };
}

/**
 * Return the session-service previewBuilder hook. A build is offered for
 * promotion only after all probes and the protected bridge are ready.
 */
export function createLocalPreviewBuilder(options: LocalPreviewBuilderOptions): LocalPreviewBuilder {
  let bridge: ProtectedPreviewSession | null = null;
  let opening: Promise<ProtectedPreviewSession> | null = null;
  let stopping = false;
  const sessionBridge = async (): Promise<ProtectedPreviewSession> => {
    if (stopping) fail("PREVIEW_STOPPING", "preview session is stopping");
    if (bridge === null) {
      opening ??= startProtectedPreviewSession().catch(error => {
        opening = null;
        throw error;
      });
      bridge = await opening;
    }
    if (stopping) {
      bridge.beginStop();
      fail("PREVIEW_STOPPING", "preview session is stopping");
    }
    return bridge;
  };
  const build = async (artifact: CompileArtifact, capture: SingleFileCapture, artifactBytes?: Uint8Array,
    context?: { signal?: AbortSignal; onPhase?: DevPhaseReporter }): Promise<LocalPreviewWithActors> => {
    if (stopping) fail("PREVIEW_STOPPING", "preview session is stopping");
    previewCheckpoint(context, "activation");
    const { bundle, bindingPlan, storageMode, exactArtifactBytes } = await preparePreviewTarget(options, artifact, capture, artifactBytes, context);
    let worker: LocalDev | null = null;
    let provisioning: LocalDev | null = null;
    let route: PreviewGeneration | null = null;
    let persistence: string | null = null;
    let failedStartup: DevCleanupError | null = null;
    const dispose = retryableDispose(async () => {
      const errors: unknown[] = [];
      // Attempt every independent release, retaining only failed resources.
      let drained = route === null;
      try { await route?.retire(); route = null; drained = true; } catch (error) { errors.push(error); }
      try { await provisioning?.dispose(); provisioning = null; } catch (error) { errors.push(error); }
      if (drained) {
        try { await worker?.dispose(); worker = null; } catch (error) { errors.push(error); }
      }
      try { await failedStartup?.dispose(); failedStartup = null; } catch (error) { errors.push(error); }
      if (errors.length > 0) throw new AggregateError(errors, "preview resource cleanup failed");
      // Never remove a runtime's backing files while it may still be alive.
      if (persistence !== null && options.persistenceRoot === undefined) {
        await rm(persistence, { recursive: true, force: true });
      }
      persistence = null;
    });
    const provisionTarget = async () => {
      const protectedBridge = options.externalOrigin === undefined ? await sessionBridge() : null;
      const origin = options.externalOrigin ?? protectedBridge!.url;
      const vars = selectPreviewWorkerVars(options, origin);
      if (bindingPlan.bindings.some(binding => Object.hasOwn(vars, binding.binding))) {
        fail("RESOURCE_INVALID", "preview vars cannot replace source-declared runtime bindings");
      }
      const retained = options.persistenceRoot === undefined ? null
        : await openRetainedPreviewState(options.persistenceRoot, capture, artifact, storageMode);
      const databaseId = retained?.databaseId ?? `can-preview-${randomUUID()}`;
      if (options.seedLocalActors === undefined) {
        fail("IDENTITY_UNAVAILABLE", "real local Identity seed producer is unavailable");
      }
      persistence = retained?.persistence ?? await mkdtemp(join(tmpdir(), "can-preview-d1-"));
      provisioning = await startLocalDev({
        workerName: `can-preview-provision-${randomUUID()}`,
        compatibilityDate: PINNED_COMPATIBILITY_DATE,
        mainModule: "provision.js",
        modules: { "provision.js": "export default { fetch() { return new Response(null, {status:404}); } };" },
        d1Databases: [{ binding: "DB", id: databaseId }],
        d1Persist: persistence!,
        d1PersistenceRequired: retained !== null,
      });
      options.onAllocated?.(dispose);
      context?.signal?.throwIfAborted();
      let seed: LocalPreviewSeed;
      try {
        const db = await provisioning.getD1Database("DB");
        if (retained?.seed != null) seed = retained.seed;
        else {
          if (retained !== null) {
            const existing = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'identity_users'").first();
            if (existing !== null) fail("PREVIEW_SEED_INCOMPLETE", "retained Identity provisioning is incomplete; state was preserved for explicit recovery");
          }
          seed = await options.seedLocalActors(db, artifact, capture);
          await retained?.saveSeed(seed);
        }
      }
      finally { await provisioning.dispose(); provisioning = null; }
      validatePreviewSeed(seed);
      const ownerDatabases = (storageMode === "global" ? [] : seed.owners)
        .map((owner, index) => ({ ...owner, id: retained?.ownerDatabaseIds[index] ?? `can-preview-owner-${randomUUID()}` }));
      return { protectedBridge, origin, vars, retained, databaseId, seed, ownerDatabases };
    };
    try {
      context?.signal?.throwIfAborted();
      context?.onPhase?.("provisioning");
      // One session listener configures every candidate's actual auth host.
      // Candidates stay unroutable until the owner's publication fence.
      const { protectedBridge, origin, vars, retained, databaseId, seed, ownerDatabases } = await provisionTarget();
      const startServing = async (): Promise<void> => {
      const runtimeBindings = configureLocalBindings(bindingPlan, persistence!, options.runtimeImplementations);
      if (retained !== null && runtimeBindings.worker.durableObjectsPersist !== undefined) {
        await mkdir(runtimeBindings.worker.durableObjectsPersist, { recursive: true, mode: 0o700 });
      }
      worker = await startLocalDev({
        ...runtimeBindings.worker,
        resourceRecovery: bindingPlan.bindings.some(binding => binding.kind === 'queue' || binding.kind === 'analytics-engine'),
        workerName: `can-preview-${randomUUID()}`,
        compatibilityDate: PINNED_COMPATIBILITY_DATE,
        mainModule: bundle.mainModule,
        modules: bundle.modules,
        binaryModules: bundle.binaries,
        d1Databases: [{ binding: "DB", id: databaseId }, ...ownerDatabases.map(owner => ({ binding: owner.binding, id: owner.id }))],
        d1Persist: persistence!,
        d1PersistenceRequired: retained !== null,
        vars: { ...vars, ...runtimeBindings.worker.vars, ...(ownerDatabases.length === 0 ? {} : { CAN_STATE_OWNERS: { version: 1, owners: ownerDatabases.map(owner => ({
          owner: owner.owner, binding: owner.binding, initializeFresh: true,
        })) } }) },
      });
      options.onAllocated?.(dispose);
      context?.signal?.throwIfAborted();
      if (options.confirmRunningActivation === undefined) {
        fail("ACTIVATION_UNAVAILABLE", "serving D1 activation confirmation is unavailable");
      }
      if (ownerDatabases.length === 0) {
        const runningVerdict = await options.confirmRunningActivation(artifact, capture,
          await worker.getD1Database("DB"), databaseId);
        if (runningVerdict.active !== true) {
          fail("ACTIVATION_REFUSED", "serving global D1 activation gates refused this preview build");
        }
      }
      for (const owner of ownerDatabases) {
        const runningVerdict = await options.confirmRunningActivation(artifact, capture,
          await worker.getD1Database(owner.binding), owner.id, owner.owner, await worker.getD1Database("DB"));
        if (runningVerdict.active !== true) {
          fail("ACTIVATION_REFUSED", "serving owner D1 activation gates refused this preview build");
        }
      }
      };
      await startServing();
      context?.signal?.throwIfAborted();
      context?.onPhase?.("verifying_runtime");
      const probeRuntime = async (): Promise<void> => {
        await probeLocalR2(worker!, bindingPlan);
        await probeWorker(worker!, bundle, origin, seed, artifact);
      };
      await probeRuntime();
      if (!(await captureIsCurrent(capture))) fail("SOURCE_CHANGED", "preview inputs changed during startup");
      context?.signal?.throwIfAborted();
      const id = `preview-${randomUUID()}`;
      route = protectedBridge?.candidate(worker!, { id, resources: bundle.resources,
        ...(bundle.developmentFacts === undefined ? {} : { developmentFacts: bundle.developmentFacts }) }) ?? null;
      const candidateRoute = route;
      const builtBundle = bundle;
      const workerName = `can-preview-examples-${randomUUID()}`;
      let actors: readonly LocalPreviewActor[] | null = seed.actors;
      return {
        id,
        activate: () => { if (candidateRoute === null) throw new Error("native owner controls publication"); candidateRoute.activate(); },
        origin,
        issueOpenUrl: () => { if (protectedBridge === null) throw new Error("native owner controls preview access"); return protectedBridge.issueOpenUrl(); },
        observeRefusals: handler => candidateRoute?.observeRefusals(handler) ?? worker!.observeRefusals(handler),
        runtimeBackend: () => worker!.backend,
        probeRuntime,
        issueLocalActors: () => {
          if (actors === null) throw new Error("local preview actors are unavailable after disposal");
          return actors.map(actor => ({ ...actor, teams: [...actor.teams] }));
        },
        exampleInput: () => {
          if (actors === null) throw new Error("local preview examples are unavailable after disposal");
          return {
            artifactBytes: new Uint8Array(exactArtifactBytes),
            artifactLabel: capture.compilerOperand,
            sourceRevision: capture.sourceRevision,
            worker: {
              mainModule: builtBundle.mainModule,
              modules: { ...builtBundle.modules },
              binaryModules: Object.fromEntries(Object.entries(builtBundle.binaries)
                .map(([key, bytes]) => [key, new Uint8Array(bytes)])),
            },
            workerName,
            compatibilityDate: PINNED_COMPATIBILITY_DATE,
            d1Binding: "DB",
          };
        },
        dispose() {
          actors = null;
          return dispose();
        },
      };
    } catch (error) {
      if (error instanceof DevCleanupError) failedStartup = error;
      return cleanupAfterFailure(error, dispose);
    }
  };
  return Object.assign(build, {
    beginStop(): void {
      stopping = true;
      bridge?.beginStop();
    },
    dispose: retryableDispose(async () => {
      stopping = true;
      if (opening !== null) {
        // The service waits its owned preparation before calling this hook.
        bridge ??= await opening;
      }
      await bridge?.close();
      bridge = null;
      opening = null;
    }),
  });
}
