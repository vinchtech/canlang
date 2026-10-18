/** One checked literal text/title update. This module owns no binder runtime. */
export interface CheckedPageChange {
  readonly kind: "page";
  readonly requiresFreshAuthority: true;
  readonly fromGeneration: string;
  readonly toGeneration: string;
}
export interface PreparedPage {
  readonly outcome: "applied" | "denied";
  commit(): void;
  discard(): void;
}
interface Node {
  readonly tagName: string;
  readonly id: string;
  readonly isConnected: boolean;
  readonly parentElement: Node | null;
  readonly outerHTML: string;
  readonly type?: string;
  readonly name?: string;
  value?: string;
  checked?: boolean;
  readonly files?: ArrayLike<unknown> | null;
  readonly options?: ArrayLike<{ value: string; selected: boolean }>;
  readonly selectionStart?: number | null;
  readonly selectionEnd?: number | null;
  readonly selectionDirection?: string | null;
  scrollTop: number;
  scrollLeft: number;
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
  querySelectorAll(selector: string): Iterable<Node>;
  focus(options?: { preventScroll: boolean }): void;
  setSelectionRange?(start: number, end: number, direction?: string): void;
}
interface PageDocument {
  readonly body: Node;
  readonly activeElement: Node | null;
  title: string;
  getElementById(id: string): Node | null;
  querySelectorAll(selector: string): Iterable<Node>;
}
export interface PageWindow {
  readonly document: PageDocument;
  readonly location: { readonly pathname: string; readonly search: string; readonly hash: string };
  readonly scrollX: number;
  readonly scrollY: number;
  scrollTo(x: number, y: number): void;
  atob(value: string): string;
  readonly DOMParser: new () => { parseFromString(body: string, type: string): PageDocument };
  fetch(url: string, init: { method: string; credentials: string; mode: string; redirect: string; cache: string; headers: Record<string, string>; signal: AbortSignal }): Promise<{
    readonly status: number;
    readonly headers: { get(name: string): string | null };
    text(): Promise<string>;
  }>;
}
interface MainPort { apply(body: string, status: number, hydrate?: () => void): boolean }
const PORT = Symbol.for("can.ui.authorized-main.v1");
const PENDING = '[data-can-submit-state="pending"],form[aria-busy="true"],[data-can-once][disabled],.htmx-request';
const CONTROLS = "input,textarea,select,button";
const MUTATION_CONTROLS = '[data-can-once],[hx-post],[hx-put],[hx-patch],[hx-delete],[data-can-preference-form],[data-can-delete-form]';
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Unknown page continuity.");
  return value as Record<string, unknown>;
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(",")}}`;
  return JSON.stringify(value) ?? "null";
}
function tokenContinuity(window: PageWindow, token: string): Record<string, unknown> {
  if (token.length > 32768) throw new Error("Unknown form token.");
  const parts = token.split(".");
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]!) || !/^[A-Za-z0-9_-]{43}$/.test(parts[1]!)) throw new Error("Unknown form token.");
  const binary = window.atob(parts[0]!.replace(/-/g, "+").replace(/_/g, "/"));
  const claims = object(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(binary, char => char.charCodeAt(0)))));
  if (Object.keys(claims).sort().join(",") !== ["domain", "version", "app", "session", "actor", "team", "operation", "schema", "revision", "nonce", "issued", "expires", "bound", "editable"].sort().join(",")) throw new Error("Unknown token claims.");
  const { domain, version, app, session, actor, team, operation, schema, revision, nonce, issued, expires, bound, editable } = claims;
  if (domain !== "can-source-form-binding" || version !== 1 || typeof app !== "string" || !app ||
      typeof session !== "string" || !/^[0-9a-f]{64}$/.test(session) ||
      !(actor === null || typeof actor === "string") || !(team === null || typeof team === "string") ||
      typeof operation !== "string" || !operation || typeof schema !== "string" || !/^[0-9a-f]{64}$/.test(schema) ||
      typeof revision !== "string" || !/^[0-9a-f]{64}$/.test(revision) || typeof nonce !== "string" || !nonce ||
      !Number.isSafeInteger(issued) || !Number.isSafeInteger(expires) || (issued as number) < 0 || (expires as number) !== (issued as number) + 900000 ||
      !Array.isArray(editable) || editable.some(name => typeof name !== "string") || new Set(editable).size !== editable.length) throw new Error("Unknown form token.");
  const refs = object(bound);
  if (!Object.keys(refs).length) throw new Error("Missing bound identity.");
  for (const value of Object.values(refs)) {
    const ref = object(value);
    if (Object.keys(ref).sort().join(",") !== "id,version" || typeof ref.id !== "string" || !ref.id ||
        typeof ref.version !== "string" || ref.version === "-0" || !/^-?(?:0|[1-9][0-9]*)$/.test(ref.version)) throw new Error("Unknown bound version.");
  }
  // This is continuity comparison, never token verification or authorization.
  // Fresh hidden tokens remain untouched and the server verifies their signature.
  return { app, session, actor, team, operation, schema, bound: refs, editable: [...editable].sort() };
}
function controlSchema(form: Node): unknown[] {
  return [...form.querySelectorAll(CONTROLS)].map(node => [node.tagName.toLowerCase(), node.id, node.name ?? "", node.type ?? "", node.getAttribute("readonly"), node.getAttribute("disabled"),
    node.tagName.toLowerCase() === "select" ? Array.from(node.options ?? []).map(option => option.value) : null,
    ["checkbox", "radio"].includes(node.type ?? "") ? node.getAttribute("value") : null]);
}
function formContinuity(window: PageWindow, form: Node): string {
  const action = form.getAttribute("action") ?? "", method = (form.getAttribute("method") ?? "get").toLowerCase();
  if (!action.startsWith("/") || action.startsWith("//") || action.includes("\\") || [...form.querySelectorAll(MUTATION_CONTROLS)].length) throw new Error("Unknown form contract.");
  const schema = controlSchema(form);
  if (method === "get" && !form.hasAttribute("data-can-generated-form") && ![...form.querySelectorAll('input[type="hidden"]')].length) return canonical({ action, method, schema });
  const metadata = object(JSON.parse(form.getAttribute("data-can-generated-form") ?? ""));
  const { bindingIdentity: _binding, draftIdentity: _draft, ...contract } = metadata;
  const derived = object(metadata.derived);
  if (method !== "post" || !["update", "scenario", "create"].includes(String(metadata.mode)) || typeof derived.operation !== "string" || !Array.isArray(derived.inputs)) throw new Error("Unknown generated form.");
  const fields = [...form.querySelectorAll('input[name="form_binding"]')];
  if (fields.length !== 1 || fields[0]!.type !== "hidden" || typeof fields[0]!.value !== "string") throw new Error("Missing form authority.");
  const claims = tokenContinuity(window, fields[0]!.value);
  if (claims.operation !== derived.operation) throw new Error("Unknown operation continuity.");
  const operation = [...form.querySelectorAll('input[name="operation"]')];
  if (operation.length !== 1 || operation[0]!.value !== claims.operation) throw new Error("Unknown operation continuity.");
  return canonical({ action, method, contract, schema, claims });
}
function context(window: PageWindow, document = window.document): string {
  const main = document.getElementById("can-main");
  if (!main) throw new Error("Missing authorized main region.");
  return canonical([window.location.pathname, window.location.search, window.location.hash,
    document.body.getAttribute("data-can-context"), main.getAttribute("data-can-context"), main.getAttribute("data-can-poll-context")]);
}
function drafts(document: PageDocument): Map<string, { value?: string; checked?: boolean; selected?: string[] }> {
  const result = new Map<string, { value?: string; checked?: boolean; selected?: string[] }>();
  const main = document.getElementById("can-main")!;
  for (const node of main.querySelectorAll("input,textarea,select")) {
    const type = node.type?.toLowerCase() ?? "";
    if (["hidden", "button", "reset", "submit", "image"].includes(type)) continue;
    if (type === "file") { if ((node.files?.length ?? 0) > 0) throw new Error("Picked files require an explicit reload decision."); continue; }
    if (node.hasAttribute("readonly") || node.hasAttribute("disabled")) continue;
    if (!["text", "search", "email", "url", "tel", "checkbox", "radio", "textarea", "select-one", "select-multiple"].includes(type)) throw new Error("Unknown editable control continuity.");
    if (!node.id || result.has(node.id)) throw new Error("Editable controls need unique stable IDs.");
    if ([...document.querySelectorAll("[id]")].filter(other => other.id === node.id).length !== 1) throw new Error("Ambiguous control identity.");
    const state: { value?: string; checked?: boolean; selected?: string[] } = {};
    if (node.value !== undefined && !["checkbox", "radio"].includes(type)) state.value = node.value;
    if (node.checked !== undefined) state.checked = node.checked;
    if (node.tagName.toLowerCase() === "select") state.selected = Array.from(node.options ?? []).filter(option => option.selected).map(option => option.value);
    result.set(node.id, state);
  }
  return result;
}
function pageFingerprint(document: PageDocument): string {
  return canonical([...drafts(document)].map(([id, state]) => [id, state]));
}

/** Prepare without touching live DOM; the caller fences the candidate again at commit. */
export async function prepareDevelopmentPage(window: PageWindow, change: CheckedPageChange, signal: AbortSignal): Promise<PreparedPage> {
  if (change.kind !== "page" || change.requiresFreshAuthority !== true || !/^[A-Za-z0-9_-]{1,100}$/.test(change.toGeneration)) throw new Error("Unknown page generation.");
  const document = window.document, port = (document as unknown as Record<symbol, unknown>)[PORT] as MainPort | undefined;
  if (!port?.apply || [...document.querySelectorAll(PENDING)].length) throw new Error("Page owner is not ready.");
  const beforeContext = context(window), path = `${window.location.pathname}${window.location.search}`;
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) throw new Error("Unknown page route.");
  const response = await window.fetch(path, { method: "GET", credentials: "same-origin", mode: "same-origin", redirect: "error", cache: "no-store",
    headers: { Accept: "text/html", "x-can-dev-generation": change.toGeneration }, signal });
  if (signal.aborted || response.headers.get("x-can-dev-generation") !== change.toGeneration || context(window) !== beforeContext) throw new Error("Page generation changed during render.");
  if (response.status === 403) return { outcome: "denied", discard() {}, commit: () => {
    if (signal.aborted || context(window) !== beforeContext || (document as unknown as Record<symbol, unknown>)[PORT] !== port || [...document.querySelectorAll(PENDING)].length) throw new Error("Page owner is not ready.");
    if (!port.apply("", 403)) throw new Error("Denied controls could not be withdrawn.");
  } };
  if (response.status !== 200 || !(response.headers.get("content-type") ?? "").startsWith("text/html")) throw new Error("Authorized page render unavailable.");
  const body = await response.text();
  if (signal.aborted || context(window) !== beforeContext || body.length > 4 * 1024 * 1024) throw new Error("Page render unavailable.");
  const incoming = new window.DOMParser().parseFromString(body, "text/html"), main = incoming.getElementById("can-main");
  const current = document.getElementById("can-main")!;
  if (!main || context(window, incoming) !== beforeContext || [...incoming.querySelectorAll("#can-main")].length !== 1 ||
      [...main.querySelectorAll("script,[contenteditable],iframe,object")].length || [...current.querySelectorAll("[contenteditable]")].length ||
      [...main.querySelectorAll(MUTATION_CONTROLS)].length || [...current.querySelectorAll(MUTATION_CONTROLS)].length) throw new Error("Unknown page continuity.");
  const oldForms = [...current.querySelectorAll("form")].map(form => formContinuity(window, form)).sort();
  const newForms = [...main.querySelectorAll("form")].map(form => formContinuity(window, form)).sort();
  if (new Set(oldForms).size !== oldForms.length || canonical(oldForms) !== canonical(newForms)) throw new Error("Form identity or bound version changed.");
  for (const node of [...document.querySelectorAll('[data-can-generated-form],[data-can-delete-form],input[name="form_binding"]')]) {
    let ancestor: Node | null = node;
    while (ancestor && ancestor !== current) ancestor = ancestor.parentElement;
    if (!ancestor) throw new Error("Form authority outside the selected region requires reload.");
  }
  const values = drafts(document), nextValues = drafts(incoming);
  if (canonical([...values.keys()].sort()) !== canonical([...nextValues.keys()].sort())) throw new Error("Editable schema changed.");
  // Hidden authority is never copied. Visible fields are hydrated only after
  // fresh forms replace old occurrences and before that owner's binder rescan.
  const fingerprint = pageFingerprint(document);
  const focused = document.activeElement;
  const focusId = focused?.id ?? "";
  const selection = { start: focused?.selectionStart, end: focused?.selectionEnd, direction: focused?.selectionDirection };
  const scroll = [...document.querySelectorAll("[id]")].filter(node => node.scrollTop || node.scrollLeft).map(node => ({ id: node.id, top: node.scrollTop, left: node.scrollLeft }));
  const x = window.scrollX, y = window.scrollY;
  let discarded = false, committed = false;
  return { outcome: "applied", discard: () => { discarded = true; }, commit: () => {
    if (committed) return;
    if (discarded || signal.aborted || (document as unknown as Record<symbol, unknown>)[PORT] !== port || context(window) !== beforeContext || pageFingerprint(document) !== fingerprint ||
        canonical([...document.getElementById("can-main")!.querySelectorAll("form")].map(form => formContinuity(window, form)).sort()) !== canonical(oldForms) ||
        [...document.querySelectorAll(PENDING)].length) throw new Error("Page continuity changed before commit.");
    const hydrate = () => {
      for (const [id, state] of values) {
        const node = document.getElementById(id)!;
        if (state.value !== undefined) node.value = state.value;
        if (state.checked !== undefined) node.checked = state.checked;
        if (state.selected) for (const option of Array.from(node.options ?? [])) option.selected = state.selected.includes(option.value);
      }
    };
    if (!port.apply(main.outerHTML, 200, hydrate)) throw new Error("Authorized page could not be applied.");
    document.title = incoming.title;
    const active = focusId ? document.getElementById(focusId) : null;
    active?.focus({ preventScroll: true });
    if (active?.setSelectionRange && selection.start != null && selection.end != null) {
      try { active.setSelectionRange(selection.start, selection.end, selection.direction ?? undefined); } catch { /* Non-text controls retain focus. */ }
    }
    for (const position of scroll) { const node = document.getElementById(position.id); if (node) { node.scrollTop = position.top; node.scrollLeft = position.left; } }
    window.scrollTo(x, y); committed = true;
  } };
}
