/** Development-only reload consumer. Never imported by the release bootstrap. */
import type { CheckedStylesheetChange, PreparedStylesheet } from "./development-stylesheet.js";
import type { CheckedPageChange, PreparedPage } from "./development-page.js";
export interface UpdateGuard { readonly dirty: boolean; readonly pending: boolean }
export type UpdateStatus = "current" | "deferred" | "applying_css" | "applying_page" | "read_denied" | "reloading" | "disconnected" | "access_required" | "stopping" | "unavailable";
export interface UpdateView extends UpdateGuard {
  readonly status: UpdateStatus;
  readonly updateAvailable: boolean;
  readonly message: string;
}
export interface UpdateResponse { readonly status: number; json(): Promise<unknown> }
export interface UpdateOptions {
  readonly initialGeneration: string;
  readonly fetchGeneration: (signal: AbortSignal) => Promise<UpdateResponse>;
  readonly guard: () => UpdateGuard;
  readonly report: (view: UpdateView) => void;
  readonly reload: () => void;
  readonly prepareStylesheet?: (change: CheckedStylesheetChange, signal: AbortSignal) => Promise<PreparedStylesheet>;
  /** Generation-bound or unknown mutation authority requires a fresh page. */
  readonly stylesheetEligible?: () => boolean;
  readonly preparePage?: (change: CheckedPageChange, signal: AbortSignal) => Promise<PreparedPage>;
  readonly setTimeout: (callback: () => void, ms: number) => unknown;
  readonly clearTimeout: (handle: unknown) => void;
}
export interface DevelopmentUpdates {
  reconsider(): void;
  /** Explicit reload can discard drafts; an active mutation still blocks it. */
  reloadNow(): void;
  pause(): void;
  resume(): void;
  stop(): void;
}
const generationId = /^[A-Za-z0-9_-]{1,100}$/;
export function initialDevelopmentGeneration(moduleUrl: string): string | null {
  try {
    const match = /^\/_can_dev\/g\/([A-Za-z0-9_-]{1,100})\/assets\/development\/update-client\.js$/.exec(new URL(moduleUrl).pathname);
    return match?.[1] ?? null;
  } catch { return null; }
}

export function startDevelopmentUpdates(options: UpdateOptions): DevelopmentUpdates {
  if (!generationId.test(options.initialGeneration)) throw new Error("Development update entry lacks its document generation.");
  let stopped = false, paused = false, reloading = false, connected = false;
  let timer: unknown = null, timeout: unknown = null, request: AbortController | null = null;
  let failures = 0, target: string | null = null, status: UpdateStatus = "disconnected";
  let appliedGeneration = options.initialGeneration;
  let styleChange: CheckedStylesheetChange | null = null;
  let styleWork: AbortController | null = null;
  let styleFailed = false;
  let pageChange: CheckedPageChange | null = null;
  let pageWork: AbortController | null = null;
  let pageDeadline: unknown = null;
  let pageFailed = false;
  let readDenied = false;
  let historyFull = false;
  const seen = new Set([options.initialGeneration]);
  const notify = () => {
    if (stopped) return;
    const guard = options.guard();
    if (connected && target && !reloading && !styleWork && !pageWork && status !== "read_denied") status = "deferred";
    const message = status === "access_required" ? "Preview access expired. Use open in the development terminal to obtain access. Keep this tab to preserve drafts."
      : status === "stopping" ? "Development preview is stopping. Restart it in the terminal and open fresh access."
      : status === "disconnected" ? failures === 0 ? "Connecting to development updates…" : "Development update connection lost. Retrying; edits stay in this tab."
      : status === "unavailable" ? "No published preview is available yet. Waiting for the development server."
      : status === "reloading" ? "Loading the published preview…"
      : status === "applying_css" ? "Loading published styles; the current page remains in place…"
      : status === "applying_page" ? "Loading an authorized page update; current drafts remain in place…"
      : status === "read_denied" ? "Read access was denied. Old page actions were removed. Navigate to an allowed page or reload."
      : status === "deferred" && styleFailed ? "Published stylesheet unavailable. Previous styles are retained; reload when safe."
      : status === "deferred" && pageFailed ? "Page continuity could not be verified. Current drafts are retained; reload when safe."
      : status === "deferred" ? guard.pending ? "Preview update ready. Waiting for the current submission to settle."
        : guard.dirty ? "Preview update ready. Save or discard edits before reloading."
        : historyFull ? "Several previews were published. Reload explicitly when ready."
        : "Preview update ready."
      : "Development preview is current.";
    options.report({ status, updateAvailable: target !== null, ...guard, message });
  };
  const apply = (explicit: boolean) => {
    if (stopped || paused || reloading || !connected || !target || status === "access_required" || status === "stopping" || status === "read_denied") return;
    if (!explicit && styleChange && !styleFailed && !historyFull && options.prepareStylesheet && options.stylesheetEligible?.()) {
      if (styleWork) return;
      const controller = new AbortController(), change = styleChange;
      styleWork = controller; status = "applying_css"; notify();
      void options.prepareStylesheet(change, controller.signal).then(prepared => {
        if (stopped || paused || styleWork !== controller || controller.signal.aborted || target !== change.toGeneration || !connected) {
          prepared.discard(); return;
        }
        if (!options.stylesheetEligible?.()) {
          prepared.discard(); styleWork = null; styleChange = null; notify(); apply(false); return;
        }
        try { prepared.commit(); }
        catch { prepared.discard(); styleFailed = true; styleWork = null; notify(); apply(false); return; }
        appliedGeneration = change.toGeneration; target = null; styleChange = null; styleWork = null; status = "current";
        notify();
      }, () => {
        if (styleWork !== controller || controller.signal.aborted || stopped || paused) return;
        styleWork = null; styleFailed = true; notify(); apply(false);
      });
      return;
    }
    if (!explicit && pageChange && !pageFailed && !historyFull && options.preparePage) {
      if (pageWork) return;
      if (options.guard().pending) { notify(); return; }
      const controller = new AbortController(), change = pageChange;
      pageWork = controller; status = "applying_page"; notify();
      const deadline = options.setTimeout(() => {
        if (pageWork !== controller) return;
        pageWork = null; pageDeadline = null; controller.abort(); pageFailed = true; notify(); apply(false);
      }, 10000);
      pageDeadline = deadline;
      const releaseDeadline = () => { options.clearTimeout(deadline); if (pageDeadline === deadline) pageDeadline = null; };
      void options.preparePage(change, controller.signal).then(prepared => {
        releaseDeadline();
        if (stopped || paused || pageWork !== controller || controller.signal.aborted || target !== change.toGeneration || !connected) { prepared.discard(); return; }
        if (options.guard().pending) { prepared.discard(); pageWork = null; notify(); return; }
        try { prepared.commit(); }
        catch { prepared.discard(); pageFailed = true; pageWork = null; notify(); apply(false); return; }
        pageWork = null;
        if (prepared.outcome === "denied") { readDenied = true; status = "read_denied"; notify(); clearTimer(); return; }
        appliedGeneration = change.toGeneration; target = null; pageChange = null; status = "current"; notify();
      }, () => {
        releaseDeadline();
        if (pageWork !== controller || controller.signal.aborted || stopped || paused) return;
        pageWork = null; pageFailed = true; notify(); apply(false);
      });
      return;
    }
    const guard = options.guard();
    if (guard.pending || (!explicit && (guard.dirty || historyFull))) { notify(); return; }
    cancelStylesheet();
    reloading = true; status = "reloading"; notify();
    options.reload();
  };
  const cancelStylesheet = () => {
    styleWork?.abort(); styleWork = null; pageWork?.abort(); pageWork = null;
    if (pageDeadline !== null) options.clearTimeout(pageDeadline); pageDeadline = null;
  };
  const clearTimer = () => { if (timer !== null) options.clearTimeout(timer); timer = null; };
  const schedule = () => {
    clearTimer();
    if (!stopped && !paused && !reloading && status !== "access_required" && status !== "stopping" && status !== "read_denied") {
      timer = options.setTimeout(() => { timer = null; void poll(); }, Math.min(8000, 500 * 2 ** Math.min(failures, 4)));
    }
  };
  const poll = async () => {
    if (stopped || paused || request || readDenied) return;
    const controller = new AbortController(); request = controller;
    timeout = options.setTimeout(() => controller.abort(), 5000);
    try {
      const response = await options.fetchGeneration(controller.signal);
      if (stopped || paused || controller.signal.aborted || readDenied) return;
      if (response.status === 401 || response.status === 403) { cancelStylesheet(); connected = false; status = "access_required"; notify(); return; }
      if (response.status === 503 || response.status === 410) { cancelStylesheet(); connected = false; status = "stopping"; notify(); return; }
      if (response.status !== 200) throw new Error("Update connection unavailable.");
      const value = await response.json() as { schema?: unknown; generation?: unknown; change?: unknown } | null;
      if (stopped || paused || controller.signal.aborted || readDenied) return;
      if (value?.schema !== "can.dev.preview-generation.v1" || !(value.generation === null ||
          (typeof value.generation === "string" && generationId.test(value.generation)))) throw new Error("Invalid update snapshot.");
      connected = true; failures = 0;
      if (value.generation === null) { cancelStylesheet(); connected = false; status = "unavailable"; }
      else {
        status = styleWork ? "applying_css" : pageWork ? "applying_page" : target ? "deferred" : "current";
        if (!seen.has(value.generation)) {
          cancelStylesheet();
          if (seen.size < 128) seen.add(value.generation); else historyFull = true;
          target = value.generation;
          styleChange = null; styleFailed = false;
          pageChange = null; pageFailed = false;
          const change = value.change as Partial<CheckedStylesheetChange> | null;
          if (change?.kind === "css" && change.requiresFreshAuthority === true && change.fromGeneration === appliedGeneration && change.toGeneration === target &&
              change.stylesheet?.key === "browser/can-style.css" && /^[0-9a-f]{64}$/.test(change.stylesheet.sha256)) {
            styleChange = change as CheckedStylesheetChange;
          }
          const page = value.change as Partial<CheckedPageChange> | null;
          if (page?.kind === "page" && page.requiresFreshAuthority === true && page.fromGeneration === appliedGeneration && page.toGeneration === target) pageChange = page as CheckedPageChange;
        }
      }
      notify(); apply(false);
    } catch {
      if (!stopped && !paused && !readDenied) { cancelStylesheet(); connected = false; failures++; status = "disconnected"; notify(); }
    } finally {
      if (timeout !== null) options.clearTimeout(timeout); timeout = null;
      request = null;
      schedule();
    }
  };
  const handle: DevelopmentUpdates = {
    reconsider: () => { notify(); apply(false); },
    reloadNow: () => apply(true),
    pause: () => { paused = true; clearTimer(); request?.abort(); cancelStylesheet(); },
    resume: () => { if (!stopped) { paused = false; if (!request) void poll(); } },
    stop: () => { if (stopped) return; stopped = true; clearTimer(); request?.abort(); cancelStylesheet(); if (timeout !== null) options.clearTimeout(timeout); timeout = null; },
  };
  notify();
  // The initial generation comes from this document's module URL, never the first poll.
  void poll();
  return handle;
}
