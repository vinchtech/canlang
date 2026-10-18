import { initialDevelopmentGeneration, startDevelopmentUpdates, type DevelopmentUpdates, type UpdateView } from "./development-updates.js";
import { prepareDevelopmentStylesheet, type StylesheetDocument } from "./development-stylesheet.js";
import { prepareDevelopmentPage, type PageWindow } from "./development-page.js";

interface Element {
  readonly tagName: string;
  readonly isConnected: boolean;
  textContent: string | null;
  readonly style: { cssText: string };
  readonly type?: string;
  readonly name?: string;
  readonly value?: string;
  readonly defaultValue?: string;
  readonly checked?: boolean;
  readonly defaultChecked?: boolean;
  readonly disabled?: boolean;
  readonly readOnly?: boolean;
  readonly files?: ArrayLike<{ name: string; size: number; lastModified: number }> | null;
  readonly options?: ArrayLike<{ value: string; selected: boolean; defaultSelected: boolean; disabled?: boolean }>;
  readonly form?: Element | null;
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  querySelectorAll(selector: string): Iterable<Element>;
  closest(selector: string): Element | null;
  appendChild(child: Element): unknown;
  remove(): void;
  addEventListener(type: string, listener: (event: Event) => void): void;
  removeEventListener(type: string, listener: (event: Event) => void): void;
}
interface Event { readonly target?: Element | null; readonly defaultPrevented?: boolean; readonly persisted?: boolean }
interface Document {
  readonly body: Element | null;
  readonly readyState: string;
  createElement(tag: string): Element;
  querySelectorAll(selector: string): Iterable<Element>;
  addEventListener(type: string, listener: (event: Event) => void, capture?: boolean): void;
  removeEventListener(type: string, listener: (event: Event) => void, capture?: boolean): void;
}
export interface DevelopmentWindow {
  readonly document: Document;
  readonly location: { reload(): void };
  readonly MutationObserver: new (callback: () => void) => { observe(element: Element, options: unknown): void; disconnect(): void };
  fetch(url: string, init: { method: string; credentials: string; mode: string; redirect: string; cache: string; headers: Record<string, string>; signal: AbortSignal }): Promise<{ status: number; json(): Promise<unknown> }>;
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  addEventListener(type: string, listener: (event: Event) => void): void;
  removeEventListener(type: string, listener: (event: Event) => void): void;
}

const MUTATIONS = '[data-can-submit-state="pending"],form[aria-busy="true"],[data-can-once][disabled],.htmx-request';
const EDITABLES = 'input,select,textarea,[contenteditable=""],[contenteditable="true"]';
/** CSS cannot keep old generation-bound tokens alive. GET filters with visible
 * values and contenteditable drafts need no authority refresh; unknown forms do. */
export function developmentStylesheetEligible(document: Document): boolean {
  if ([...document.querySelectorAll('[data-can-generated-form],[data-can-delete-form],[data-can-once],[data-can-view],[hx-post],[hx-put],[hx-patch],[hx-delete]')].length) return false;
  for (const form of document.querySelectorAll("form")) {
    if ((form.getAttribute("method") ?? "get").toLowerCase() !== "get" ||
        [...form.querySelectorAll('input[type="hidden"]')].length) return false;
  }
  return true;
}
function controls(root: Element, document: Document): Element[] {
  const associated = [...document.querySelectorAll(EDITABLES)].filter(control => control.form === root);
  return [...new Set([...root.querySelectorAll(EDITABLES), ...associated])].filter(control => !control.disabled && !control.readOnly &&
    !control.hasAttribute("disabled") && !control.hasAttribute("readonly") &&
    !["hidden", "button", "reset", "submit", "image"].includes(control.type?.toLowerCase() ?? ""));
}
function fingerprint(form: Element, defaults: boolean, document: Document): string {
  return JSON.stringify(controls(form, document).map(control => {
    const type = control.type?.toLowerCase();
    const value = type === "checkbox" || type === "radio" ? (defaults ? control.defaultChecked : control.checked)
      : control.tagName.toLowerCase() === "select" ? (() => {
        const options = Array.from(control.options ?? []), selected = options.filter(option => defaults ? option.defaultSelected : option.selected);
        if (defaults && control.type !== "select-multiple") {
          const choice = selected.at(-1) ?? options.find(option => !option.disabled);
          return choice ? [choice.value] : [];
        }
        return selected.map(option => option.value);
      })()
      : type === "file" ? defaults ? [] : Array.from(control.files ?? []).map(file => [file.name, file.size, file.lastModified])
      : control.hasAttribute("contenteditable") ? control.textContent
      : defaults ? control.defaultValue ?? control.getAttribute("value") ?? "" : control.value ?? "";
    return [control.tagName, control.name, type, value];
  }));
}

/** Reads binder-owned pending state; the development client owns no mutation transport. */
export function developmentDraftGuard(document: Document, changed: () => void) {
  const forms = new WeakMap<Element, { baseline: string; submitted: string | null }>();
  const editable = new WeakMap<Element, string>();
  const nativePending = new Set<Element>();
  const entry = (form: Element) => {
    let state = forms.get(form);
    if (!state) { state = { baseline: fingerprint(form, true, document), submitted: null }; forms.set(form, state); }
    return state;
  };
  const scan = () => {
    let dirty = false;
    for (const form of document.querySelectorAll("form")) {
      const state = entry(form), result = form.getAttribute("data-can-submit-state");
      if (state.submitted !== null && ["committed", "denied", "error"].includes(result ?? "")) {
        if (result === "committed") state.baseline = state.submitted;
        state.submitted = null;
      }
      if (fingerprint(form, false, document) !== state.baseline) dirty = true;
    }
    for (const node of document.querySelectorAll('[contenteditable=""],[contenteditable="true"]')) {
      if (node.closest("form")) continue;
      const value = node.textContent ?? "";
      if (!editable.has(node)) editable.set(node, value);
      if (editable.get(node) !== value) dirty = true;
    }
    for (const form of nativePending) if (!form.isConnected) nativePending.delete(form);
    return { dirty, pending: nativePending.size > 0 || [...document.querySelectorAll(MUTATIONS)].length > 0 };
  };
  const input = () => changed();
  const reset = () => { void Promise.resolve().then(changed); };
  const submit = (event: Event) => {
    const form = event.target;
    if (!form || form.tagName.toLowerCase() !== "form") return;
    if (form.getAttribute("aria-busy") !== "true" && form.getAttribute("data-can-submit-state") !== "pending") entry(form).submitted = fingerprint(form, false, document);
    if ((form.getAttribute("method") ?? "get").toLowerCase() === "post") nativePending.add(form);
    // Capture precedes the real binder. Inspect its marker after that handler runs.
    void Promise.resolve().then(() => { if (event.defaultPrevented) nativePending.delete(form); changed(); });
  };
  document.addEventListener("input", input, true);
  document.addEventListener("change", input, true);
  document.addEventListener("reset", reset, true);
  document.addEventListener("submit", submit, true);
  scan();
  return { scan, stop: () => {
    document.removeEventListener("input", input, true); document.removeEventListener("change", input, true);
    document.removeEventListener("reset", reset, true); document.removeEventListener("submit", submit, true); nativePending.clear();
  } };
}

const clients = new WeakMap<object, { stop(): void }>();
export function startDevelopmentUpdateClient(window: DevelopmentWindow, moduleUrl: string): { stop(): void } {
  const existing = clients.get(window.document);
  if (existing) return existing;
  const generation = initialDevelopmentGeneration(moduleUrl), document = window.document;
  if (!generation || !document.body) return { stop() {} };
  let controller: DevelopmentUpdates | undefined;
  const banner = document.createElement("aside"), message = document.createElement("span"), button = document.createElement("button");
  banner.setAttribute("data-can-development-updates", "");
  banner.setAttribute("role", "status"); banner.setAttribute("aria-live", "polite");
  banner.style.cssText = "position:fixed;bottom:12px;left:12px;right:12px;max-width:42rem;z-index:2147483000;background:#172522;color:#f5faf7;border:1px solid #78958b;border-radius:8px;padding:12px;font:14px/1.5 system-ui;box-shadow:0 2px 12px #0005";
  button.setAttribute("type", "button");
  button.style.cssText = "font:inherit;margin-left:12px;padding:4px 8px;border:1px solid currentColor;border-radius:4px;background:transparent;color:inherit;cursor:pointer";
  banner.appendChild(message); banner.appendChild(button); document.body.appendChild(banner);
  const guard = developmentDraftGuard(document, () => controller?.reconsider());
  const observer = new window.MutationObserver(() => controller?.reconsider());
  // Real binders keep pending state through response-body settlement and release it in finally.
  observer.observe(document.body, { subtree: true, childList: true, attributes: true,
    attributeFilter: ["aria-busy", "data-can-submit-state", "disabled", "value", "checked", "selected"] });
  const reload = () => controller?.reloadNow();
  button.addEventListener("click", reload);
  const report = (view: UpdateView) => {
    const label = view.dirty ? "Reload and discard edits" : "Reload preview";
    if (message.textContent !== view.message) message.textContent = view.message;
    if (button.textContent !== label) button.textContent = label;
    const visible = view.updateAvailable && !["access_required", "stopping", "unavailable", "reloading", "applying_css", "applying_page", "read_denied"].includes(view.status);
    if (visible) button.removeAttribute("hidden"); else button.setAttribute("hidden", "");
    const disabled = view.pending || view.status === "disconnected";
    if (disabled && !button.hasAttribute("disabled")) button.setAttribute("disabled", "");
    if (!disabled && button.hasAttribute("disabled")) {
      // Removing this attribute cannot change a form's real pending state.
      button.removeAttribute("disabled");
    }
    if (view.status === "current") banner.setAttribute("hidden", "");
    else banner.removeAttribute("hidden");
  };
  controller = startDevelopmentUpdates({ initialGeneration: generation,
    fetchGeneration: signal => window.fetch("/_can_dev/preview/generation", { method: "GET", credentials: "same-origin", mode: "same-origin", redirect: "error", cache: "no-store", headers: { Accept: "application/json" }, signal }),
    guard: guard.scan, report, reload: () => window.location.reload(),
    prepareStylesheet: (change, signal) => prepareDevelopmentStylesheet(document as unknown as StylesheetDocument, window, change, signal),
    stylesheetEligible: () => developmentStylesheetEligible(document),
    preparePage: (change, signal) => prepareDevelopmentPage(window as unknown as PageWindow, change, signal),
    setTimeout: (callback, ms) => window.setTimeout(callback, ms), clearTimeout: timer => window.clearTimeout(timer),
  });
  let stopped = false;
  const pagehide = (event: Event) => { if (event.persisted) controller?.pause(); else handle.stop(); };
  const pageshow = (event: Event) => { if (event.persisted) controller?.resume(); };
  const handle = { stop: () => {
    if (stopped) return; stopped = true; controller?.stop(); observer.disconnect(); guard.stop();
    button.removeEventListener("click", reload); window.removeEventListener("pagehide", pagehide); window.removeEventListener("pageshow", pageshow);
    banner.remove(); clients.delete(document);
  } };
  window.addEventListener("pagehide", pagehide); window.addEventListener("pageshow", pageshow);
  clients.set(document, handle);
  return handle;
}

const native = (globalThis as unknown as { window?: DevelopmentWindow }).window;
if (native) {
  if (native.document.readyState === "loading") native.document.addEventListener("DOMContentLoaded", () => { startDevelopmentUpdateClient(native, import.meta.url); });
  else startDevelopmentUpdateClient(native, import.meta.url);
}
