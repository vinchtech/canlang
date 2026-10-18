/**
 * Owner-controlled browser access to one local Worker build. The session
 * owner decides when to start/stop this bridge and supplies its disposable
 * LocalDev instance. This bridge never grants application identity.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { BusinessError } from "@canlang/contracts";
import { buildBusinessError, FORM_REFUSAL_HEADER, isBusinessErrorCode } from "@canlang/interfaces";
import { classifyDevelopmentChange, type DevelopmentChange, type DevelopmentChangeFacts } from "./change-classification.js";
import type { LocalDev } from "./local-run.js";

const BOOTSTRAP_PATH = "/_can_dev/preview/bootstrap";
const PREVIEW_COOKIE = "can_dev_preview";
const DEFAULT_BOOTSTRAP_TTL_MS = 30_000;
const DEFAULT_COOKIE_TTL_MS = 15 * 60_000;
const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;
const MAX_COOKIES = 8;
const MAX_OBSERVED_ERROR_BYTES = 8 * 1024;

export interface PreviewRefusal {
  readonly requestId: string;
  readonly status: number;
  readonly error: BusinessError;
  /** MCP tool errors retain their actual successful HTTP transport status. */
  readonly transport?: "mcp";
}

/** Node and Fetch manage these headers; they must not be copied verbatim. */
const REQUEST_HOP_HEADERS = new Set([
  "connection", "content-length", "expect", "host", "keep-alive",
  "proxy-authenticate", "proxy-authorization", "te", "trailer",
  "transfer-encoding", "upgrade", "x-can-dev-generation",
]);

export interface ProtectedPreviewOptions {
  /** Test clock; production uses Date.now. */
  readonly now?: () => number;
  readonly bootstrapTtlMs?: number;
  readonly cookieTtlMs?: number;
  readonly maxBodyBytes?: number;
  /** Maximum wait for pinned requests before retirement disconnects them. */
  readonly retireGraceMs?: number;
  readonly maxResourceBytes?: number;
}

export interface ProtectedPreview {
  /** Fixed loopback origin with an OS-selected port. This is not an access URL. */
  readonly url: string;
  /** Mint a one-use access URL. Never include it in ordinary status output. */
  issueOpenUrl(): string;
  observeRefusals(handler: (event: PreviewRefusal) => void): () => void;
  close(): Promise<void>;
}

export interface PreviewGeneration {
  readonly id: string;
  /** Select only at the lifecycle owner's final synchronous publication fence. */
  activate(): void;
  /** Drain pinned requests, then disconnect at the finite grace boundary. */
  retire(): Promise<void>;
  observeRefusals(handler: (event: PreviewRefusal) => void): () => void;
}

export interface ProtectedPreviewSession extends ProtectedPreview {
  candidate(dev: Pick<LocalDev, "dispatchUrl">, options: {
    id: string;
    developmentFacts?: DevelopmentChangeFacts;
    resources?: Readonly<Record<string, { bytes: Uint8Array; contentType: string }>>;
  }): PreviewGeneration;
  /** Close access and activation admission synchronously; retain cleanup handles. */
  beginStop(): void;
}

interface GenerationState {
  id: string;
  dev: Pick<LocalDev, "dispatchUrl">;
  resources: ReadonlyMap<string, { bytes: Buffer; contentType: string }> | null;
  developmentFacts?: DevelopmentChangeFacts;
  active: Set<AbortController>;
  drained: Set<() => void>;
  observers: Set<(event: PreviewRefusal) => void>;
  retired: boolean;
}

const GENERATION_PREFIX = "/_can_dev/g/";
const GENERATION_PATH = "/_can_dev/preview/generation";

function assetPrefix(generation: string): string {
  return `${GENERATION_PREFIX}${generation}/assets/`;
}

/** Only the owning shell's resource attributes are qualified; app links/forms retain their routes. */
function qualifyHtml(bytes: Buffer, generation: string, updateClient: boolean): Buffer {
  let html = bytes.toString("utf8").replace(/<(?:script|link)\b[^>]*>/gi, tag =>
    tag.replace(/\b(src|href)=(['"])(\/assets\/[^'"]*)\2/gi,
      (_match, attribute: string, quote: string, path: string) =>
        `${attribute}=${quote}${assetPrefix(generation)}${path.slice("/assets/".length)}${quote}`));
  if (updateClient) {
    html = html.replace(/<\/body\s*>/i,
      `<script type="module" src="${assetPrefix(generation)}development/update-client.js"></script></body>`);
  }
  return Buffer.from(html);
}

function qualifyCss(bytes: Buffer, generation: string): Buffer {
  const qualify = (path: string): string => `${assetPrefix(generation)}${path.slice("/assets/".length)}`;
  return Buffer.from(bytes.toString("utf8")
    .replace(/url\(\s*(['"]?)(\/assets\/[^'"()\s]+)\1\s*\)/gi,
      (_match, quote: string, path: string) => `url(${quote}${qualify(path)}${quote})`)
    .replace(/(@import\s+)(['"])(\/assets\/[^'"]+)\2/gi,
      (_match, lead: string, quote: string, path: string) => `${lead}${quote}${qualify(path)}${quote}`));
}

/** Project the closed code and boolean retry policy; response prose and values are untrusted. */
export function observedError(response: Response, body: Buffer, request: {
  method: string; pathname: string; body: Buffer;
}): { error: BusinessError; transport?: "mcp" } | null {
  const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
  if (response.status >= 400 && request.method === "POST" &&
      request.pathname.startsWith("/api/operations/") && contentType.startsWith("text/html")) {
    // HTML may contain the user's draft and credential-bearing controls. Only
    // the owning handler's bounded metadata is eligible for observation.
    const raw = response.headers.get(FORM_REFUSAL_HEADER);
    if (raw === null || Buffer.byteLength(raw, "utf8") > 256) return null;
    let metadata: unknown;
    try { metadata = JSON.parse(raw); } catch { return null; }
    if (metadata === null || typeof metadata !== "object" || Array.isArray(metadata)) return null;
    const fields = metadata as Record<string, unknown>;
    if (Object.keys(fields).sort().join(",") !== "code,retryable,version" || fields.version !== 1 ||
        !isBusinessErrorCode(fields.code) || typeof fields.retryable !== "boolean") return null;
    return { error: buildBusinessError(fields.code, undefined, { retryable: fields.retryable }) };
  }
  if (body.length === 0 || body.length > MAX_OBSERVED_ERROR_BYTES ||
      !contentType.startsWith("application/json")) return null;
  let parsed: unknown;
  try { parsed = JSON.parse(body.toString("utf8")); } catch { return null; }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const root = parsed as Record<string, unknown>;
  let candidate: unknown;
  let transport: "mcp" | undefined;
  if (response.status >= 400) candidate = root.error ?? root;
  else {
    // Success values and protocol errors are not business refusals. Match the
    // owning tools/call envelope rather than interpreting arbitrary JSON.
    if (response.status !== 200 || request.method !== "POST" || request.pathname !== "/mcp" ||
        root.jsonrpc !== "2.0" || root.error !== undefined) return null;
    let call: Record<string, unknown>;
    try {
      const raw: unknown = JSON.parse(request.body.toString("utf8"));
      if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
      call = raw as Record<string, unknown>;
    } catch { return null; }
    if (call.jsonrpc !== "2.0" || call.method !== "tools/call" ||
        (typeof call.id !== "string" && !(typeof call.id === "number" && Number.isSafeInteger(call.id))) ||
        root.id !== call.id) return null;
    const result = root.result;
    if (result === null || typeof result !== "object" || Array.isArray(result) ||
        (result as Record<string, unknown>).isError !== true) return null;
    candidate = (result as Record<string, unknown>).structuredContent;
    transport = "mcp";
  }
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return null;
  const error = candidate as Record<string, unknown>;
  if (!isBusinessErrorCode(error.code) || typeof error.message !== "string") return null;
  return { error: buildBusinessError(error.code, undefined,
    typeof error.retryable === "boolean" ? { retryable: error.retryable } : undefined),
    ...(transport === undefined ? {} : { transport }) };
}

function positiveLimit(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`preview bridge: ${name} must be a positive safe integer`);
  }
  return value;
}

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function sendRefusal(reply: ServerResponse, status: number, code: string): void {
  reply.writeHead(status, {
    "cache-control": "no-store",
    "content-type": "application/json; charset=utf-8",
    "x-content-type-options": "nosniff",
  });
  reply.end(JSON.stringify({ code }));
}

function previewCookie(request: IncomingMessage): string | null {
  const source = request.headers.cookie;
  if (source === undefined) return null;
  let found: string | null = null;
  for (const part of source.split(";")) {
    const trimmed = part.trim();
    const separator = trimmed.indexOf("=");
    if (separator < 0 || trimmed.slice(0, separator) !== PREVIEW_COOKIE) continue;
    if (found !== null) return null; // Duplicate authority is ambiguous.
    found = trimmed.slice(separator + 1);
  }
  return found;
}

function forwardedHeaders(request: IncomingMessage): Array<[string, string]> {
  const headers: Array<[string, string]> = [];
  for (const [name, value] of Object.entries(request.headers)) {
    const lower = name.toLowerCase();
    if (value === undefined || REQUEST_HOP_HEADERS.has(lower) || lower === "cookie") continue;
    if (Array.isArray(value)) {
      for (const entry of value) headers.push([name, entry]);
    } else {
      headers.push([name, value]);
    }
  }
  // The preview cookie belongs to this bridge, never to the Can app.
  const appCookies = (request.headers.cookie ?? "")
    .split(";")
    .map(part => part.trim())
    .filter(part => part.length > 0 && part.split("=", 1)[0] !== PREVIEW_COOKIE);
  if (appCookies.length > 0) headers.push(["cookie", appCookies.join("; ")]);
  return headers;
}

async function boundedBody(request: IncomingMessage, maxBytes: number): Promise<Buffer | null> {
  const declared = request.headers["content-length"];
  if (declared !== undefined && Number(declared) > maxBytes) return null;
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of request) {
    const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    bytes += part.length;
    if (bytes > maxBytes) {
      request.pause();
      return null;
    }
    chunks.push(part);
  }
  return Buffer.concat(chunks, bytes);
}

function isEffectful(method: string): boolean {
  return method !== "GET" && method !== "HEAD";
}

function whileOpen<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(new Error("preview bridge: closed"));
  return new Promise<T>((resolve, reject) => {
    const abort = (): void => reject(new Error("preview bridge: closed"));
    signal.addEventListener("abort", abort, { once: true });
    work.then(
      value => { signal.removeEventListener("abort", abort); resolve(value); },
      error => { signal.removeEventListener("abort", abort); reject(error); },
    );
  });
}

function relay(reply: ServerResponse, workerResponse: Pick<Response, "headers" | "status">, body: Buffer): boolean {
  const headers: Record<string, string | string[]> = {};
  workerResponse.headers.forEach((value, name) => {
    if (name.toLowerCase() !== "set-cookie") headers[name] = value;
  });
  const setCookies = workerResponse.headers.getSetCookie();
  // An app must not overwrite the bridge's access cookie. Other cookies,
  // including the application's Identity session, retain their own bytes.
  if (setCookies.some(cookie => cookie.split("=", 1)[0]?.trim() === PREVIEW_COOKIE)) {
    sendRefusal(reply, 502, "preview_cookie_conflict");
    return false;
  }
  if (setCookies.length > 0) headers["set-cookie"] = setCookies;
  reply.writeHead(workerResponse.status, headers);
  reply.end(body);
  return true;
}

function previewRequestUrl(request: IncomingMessage, reply: ServerResponse, origin: string): URL | null {
  const raw = request.url ?? "";
  if (!raw.startsWith("/") || raw.startsWith("//")) {
    sendRefusal(reply, 400, "invalid_preview_path");
    return null;
  }
  let url: URL;
  try { url = new URL(raw, origin); }
  catch { sendRefusal(reply, 400, "invalid_preview_path"); return null; }
  if (url.origin !== origin) {
    sendRefusal(reply, 400, "invalid_preview_path");
    return null;
  }
  if (request.headers.host !== new URL(origin).host) {
    sendRefusal(reply, 400, "invalid_preview_host");
    return null;
  }
  return url;
}

function previewResponse(generation: GenerationState, workerResponse: Response, responseBody: ArrayBuffer): {
  bytes: Buffer; response: Pick<Response, "status" | "headers">;
} {
  let bytes: Buffer = Buffer.from(responseBody);
  const headers = new Headers(workerResponse.headers);
  // This echo is selected by the gateway, never by backend response prose.
  headers.set("x-can-dev-generation", generation.id);
  if (generation.resources !== null && (workerResponse.headers.get("content-type") ?? "").startsWith("text/html")) {
    bytes = qualifyHtml(bytes, generation.id, generation.resources.has("/assets/development/update-client.js"));
    headers.delete("content-length");
    headers.delete("etag");
    headers.delete("content-encoding");
    headers.set("cache-control", "no-store");
  }
  return { bytes, response: { status: workerResponse.status, headers } };
}

/**
 * Start a protected HTTP bridge for a single disposable local Worker.
 * Every browser request requires bridge access; the Worker still applies
 * normal application Identity, grants, policies, and CSRF checks.
 */
export async function startProtectedPreview(
  dev: Pick<LocalDev, "dispatchUrl">,
  options: ProtectedPreviewOptions = {},
): Promise<ProtectedPreview> {
  const preview = await startProtectedPreviewSession(options);
  preview.candidate(dev, { id: "direct" }).activate();
  return preview;
}

/** One protected origin and access state for the lifetime of a session. */
export async function startProtectedPreviewSession(
  options: ProtectedPreviewOptions = {},
): Promise<ProtectedPreviewSession> {
  const now = options.now ?? Date.now;
  const bootstrapTtlMs = positiveLimit(options.bootstrapTtlMs ?? DEFAULT_BOOTSTRAP_TTL_MS, "bootstrapTtlMs");
  const cookieTtlMs = positiveLimit(options.cookieTtlMs ?? DEFAULT_COOKIE_TTL_MS, "cookieTtlMs");
  const maxBodyBytes = positiveLimit(options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES, "maxBodyBytes");
  const retireGraceMs = positiveLimit(options.retireGraceMs ?? 2_000, "retireGraceMs");
  const maxResourceBytes = positiveLimit(options.maxResourceBytes ?? 16 * 1024 * 1024, "maxResourceBytes");
  let selected: GenerationState | null = null;
  let change: (DevelopmentChange & { fromGeneration: string; toGeneration: string }) | undefined;
  // Exact current + one prior inventory; never retain a Worker solely for assets.
  const resources = new Map<string, NonNullable<GenerationState["resources"]>>();
  let stopping = false;
  let pending: { hash: string; expiresAt: number } | null = null;
  const cookies = new Map<string, number>();
  const active = new Set<AbortController>();
  const refusalObservers = new Set<(event: PreviewRefusal) => void>();
  let closed = false;
  let origin = "";

  const prune = (): void => {
    for (const [hash, expiresAt] of cookies) {
      if (expiresAt <= now()) cookies.delete(hash);
    }
  };

  const bootstrap = (url: URL, method: string, reply: ServerResponse): void => {
  const token = url.searchParams.get("token");
  const valid = method === "GET" && token !== null && url.searchParams.size === 1 &&
    pending !== null && pending.expiresAt > now() && digest(token) === pending.hash;
  if (!valid) {
    sendRefusal(reply, 403, "invalid_preview_bootstrap");
    return;
  }
  pending = null; // Consumed before any asynchronous work.
  prune();
  const cookie = randomBytes(32).toString("base64url");
  if (cookies.size >= MAX_COOKIES) cookies.delete(cookies.keys().next().value!);
  cookies.set(digest(cookie), now() + cookieTtlMs);
  reply.writeHead(303, {
    "cache-control": "no-store",
    "location": "/",
    "referrer-policy": "no-referrer",
    "set-cookie": `${PREVIEW_COOKIE}=${cookie}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${Math.ceil(cookieTtlMs / 1000)}`,
  });
  reply.end();
  return;
  };
  const admitAccess = (request: IncomingMessage, reply: ServerResponse, method: string): boolean => {
    prune();
    const cookie = previewCookie(request);
    if (cookie === null || !cookies.has(digest(cookie))) {
      sendRefusal(reply, 401, "preview_access_required");
      return false;
    }
    if (isEffectful(method) && request.headers.origin !== origin) {
      sendRefusal(reply, 403, "preview_origin_mismatch");
      return false;
    }
    return true;
  };
  const serveGeneration = (url: URL, method: string, reply: ServerResponse): void => {
  if (method !== "GET" || url.search !== "") {
    sendRefusal(reply, 400, "invalid_preview_generation_request");
    return;
  }
  reply.writeHead(200, { "cache-control": "no-store", "content-type": "application/json" });
  reply.end(JSON.stringify({ schema: "can.dev.preview-generation.v1", generation: selected?.id ?? null,
    ...(change === undefined ? {} : { change }) }));
  return;
  };
  const serveAsset = (url: URL, method: string, reply: ServerResponse): void => {
  const match = /^\/_can_dev\/g\/([A-Za-z0-9_-]+)\/assets\/(.+)$/.exec(url.pathname);
  const inventory = match === null ? undefined : resources.get(match[1]!);
  const resource = match === null ? undefined : inventory?.get(`/assets/${match[2]}`);
  if ((method !== "GET" && method !== "HEAD") || resource === undefined) {
    sendRefusal(reply, 409, "preview_generation_resource_unavailable");
    return;
  }
  const bytes = resource.contentType.startsWith("text/css") ? qualifyCss(resource.bytes, match![1]!) : resource.bytes;
  reply.writeHead(200, { "cache-control": "no-store", "content-type": resource.contentType,
    "content-length": bytes.length, "x-content-type-options": "nosniff" });
  reply.end(method === "HEAD" ? undefined : bytes);
  return;
  };
  const pinGeneration = (request: IncomingMessage, reply: ServerResponse, url: URL, method: string): GenerationState | null => {
    const generation = selected;
  const expected = request.headers["x-can-dev-generation"];
  if (expected !== undefined && (method !== "GET" || typeof expected !== "string" ||
      !/^[A-Za-z0-9_-]{1,100}$/.test(expected) || expected !== generation?.id)) {
    sendRefusal(reply, 409, "preview_generation_mismatch");
    return null;
  }
  if (generation === null || generation.retired) {
    sendRefusal(reply, 503, "preview_unavailable");
    return null;
  }
  if (generation.resources !== null && url.pathname.startsWith("/assets/")) {
    sendRefusal(reply, 409, "preview_generation_required");
    return null;
  }
    return generation;
  };
  const observeResponse = (generation: GenerationState, response: Response, bytes: Buffer, request: {
    method: string; pathname: string; body: Buffer;
  }): void => {
    if (refusalObservers.size === 0 && generation.observers.size === 0) return;
    const observation = observedError(response, bytes, request);
    if (observation === null) return;
    const event = { requestId: randomUUID(), status: response.status, ...observation };
    for (const observer of [...refusalObservers, ...generation.observers]) {
      try { observer(event); } catch { /* Observation cannot affect the response. */ }
    }
  };
  const dispatchPinned = async (request: IncomingMessage, reply: ServerResponse, url: URL, method: string,
    generation: GenerationState, controller: AbortController): Promise<void> => {
    const body = await whileOpen(boundedBody(request, maxBodyBytes), controller.signal);
    if (controller.signal.aborted) return;
    if (body === null) {
      reply.shouldKeepAlive = false;
      sendRefusal(reply, 413, "preview_body_too_large");
      return;
    }
    const workerResponse = await whileOpen(generation.dev.dispatchUrl(url.href, {
      method,
      headers: forwardedHeaders(request),
      redirect: "manual",
      signal: controller.signal,
      ...(body.length > 0 ? { body } : {}),
    }), controller.signal);
    if (controller.signal.aborted) return;
    const responseBody = await whileOpen(workerResponse.arrayBuffer(), controller.signal);
    if (controller.signal.aborted) return;
    const projected = previewResponse(generation, workerResponse, responseBody);
    if (relay(reply, projected.response, projected.bytes)) {
      observeResponse(generation, workerResponse, projected.bytes, { method, pathname: url.pathname, body });
    }
  };

  const server: Server = createServer((request, reply) => {
    if (closed) { reply.destroy(); return; }
    if (stopping) { sendRefusal(reply, 503, "preview_stopping"); return; }
    let generation: GenerationState | null = null;
    const controller = new AbortController();
    const abort = (): void => controller.abort();
    active.add(controller);
    reply.once("close", abort);
    const serve = async (): Promise<void> => {
      const url = previewRequestUrl(request, reply, origin);
      if (url === null) return;
      const method = (request.method ?? "GET").toUpperCase();
      if (url.pathname === BOOTSTRAP_PATH) { bootstrap(url, method, reply); return; }
      if (!admitAccess(request, reply, method)) return;
      if (url.pathname === GENERATION_PATH) { serveGeneration(url, method, reply); return; }
      if (url.pathname.startsWith(GENERATION_PREFIX)) { serveAsset(url, method, reply); return; }
      // Selection and tracking both happen before dispatchPinned reads the body.
      generation = pinGeneration(request, reply, url, method);
      if (generation === null) return;
      generation.active.add(controller);
      await dispatchPinned(request, reply, url, method, generation, controller);
    };
    void serve().catch(() => {
      if (closed || controller.signal.aborted || reply.destroyed) reply.destroy();
      else if (!reply.headersSent) sendRefusal(reply, 502, "preview_dispatch_failed");
      else reply.destroy();
    }).finally(() => {
      active.delete(controller);
      generation?.active.delete(controller);
      if (generation?.active.size === 0) for (const drained of generation.drained) drained();
      reply.off("close", abort);
    });
  });
  server.requestTimeout = 15_000;
  server.headersTimeout = 10_000;
  server.keepAliveTimeout = 5_000;
  server.maxHeadersCount = 100;
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    server.close();
    throw new Error("preview bridge: could not determine loopback port");
  }
  origin = `http://127.0.0.1:${address.port}`;
  let closing: Promise<void> | null = null;
  return {
    url: origin,
    candidate(dev, candidate): PreviewGeneration {
      if (stopping || closed || !/^[A-Za-z0-9_-]{1,100}$/.test(candidate.id)) throw new Error("preview bridge: candidate admission closed or invalid");
      const inventory = candidate.resources === undefined ? null : new Map<string, { bytes: Buffer; contentType: string }>();
      let bytes = 0;
      for (const [key, value] of Object.entries(candidate.resources ?? {})) {
        if (key.split("/").some(part => part === "" || part === "." || part === "..") ||
            !(value.bytes instanceof Uint8Array) || typeof value.contentType !== "string") {
          throw new Error("preview bridge: invalid resource inventory");
        }
        bytes += value.bytes.byteLength;
        if (bytes > maxResourceBytes) throw new Error("preview bridge: resource inventory exceeds byte limit");
        inventory!.set(`/assets/${key.split("/").map(encodeURIComponent).join("/")}`, {
          bytes: Buffer.from(value.bytes), contentType: value.contentType,
        });
      }
      const facts = candidate.developmentFacts;
      const generation: GenerationState = { id: candidate.id, dev, resources: inventory,
        ...(facts === undefined ? {} : { developmentFacts: Object.freeze({ ...facts,
          stylesheet: facts.stylesheet === null ? null : Object.freeze({ ...facts.stylesheet }) }) }),
        active: new Set(), drained: new Set(), observers: new Set(), retired: false };
      let retiring: Promise<void> | null = null;
      return {
        id: generation.id,
        activate(): void {
          if (stopping || closed || generation.retired) throw new Error("preview bridge: candidate is no longer publishable");
          if (selected === generation) return;
          if (resources.has(generation.id)) throw new Error("preview bridge: generation identity already published");
          const nextChange = selected === null ? undefined : {
            ...classifyDevelopmentChange(selected.developmentFacts, generation.developmentFacts),
            fromGeneration: selected.id, toGeneration: generation.id,
          };
          if (inventory !== null) {
            resources.set(generation.id, inventory);
            while (resources.size > 2) resources.delete(resources.keys().next().value!);
          }
          selected = generation;
          change = nextChange;
        },
        observeRefusals(handler): () => void {
          if (generation.retired || closed) return () => undefined;
          generation.observers.add(handler);
          return () => { generation.observers.delete(handler); };
        },
        retire(): Promise<void> {
          if (retiring !== null) return retiring;
          generation.retired = true;
          generation.observers.clear();
          if (selected === generation) { selected = null; change = undefined; }
          retiring = generation.active.size === 0 ? Promise.resolve() : new Promise<void>(resolve => {
            const finished = (): void => {
              clearTimeout(timer);
              generation.drained.delete(finished);
              resolve();
            };
            const timer = setTimeout(() => {
              for (const controller of generation.active) controller.abort();
            }, retireGraceMs);
            generation.drained.add(finished);
          });
          return retiring;
        },
      };
    },
    beginStop(): void {
      stopping = true;
      pending = null;
      cookies.clear();
    },
    issueOpenUrl(): string {
      if (closed) throw new Error("preview bridge: closed");
      if (stopping || selected === null) throw new Error("preview bridge: unavailable or stopping");
      const token = randomBytes(32).toString("base64url");
      pending = { hash: digest(token), expiresAt: now() + bootstrapTtlMs };
      return `${origin}${BOOTSTRAP_PATH}?token=${token}`;
    },
    observeRefusals(handler): () => void {
      if (closed) return () => undefined;
      refusalObservers.add(handler);
      return () => { refusalObservers.delete(handler); };
    },
    close(): Promise<void> {
      if (closing !== null) return closing;
      closed = true;
      pending = null;
      cookies.clear();
      resources.clear();
      refusalObservers.clear();
      for (const controller of active) controller.abort();
      closing = new Promise<void>((resolve, reject) => {
        server.close(error => error === undefined ? resolve() : reject(error));
        // A Worker dispatch or response body may never settle. Do not hold
        // the owned Worker open waiting for its browser socket to drain.
        server.closeAllConnections();
      });
      return closing;
    },
  };
}
