/** The checked inventory digest identifies source bytes, not gateway-rewritten SRI. */
export interface CheckedStylesheetChange {
  readonly kind: "css";
  readonly requiresFreshAuthority: true;
  readonly fromGeneration: string;
  readonly toGeneration: string;
  readonly stylesheet: { readonly key: "browser/can-style.css"; readonly sha256: string };
}
export interface PreparedStylesheet { commit(): void; discard(): void }
interface Link {
  readonly isConnected: boolean;
  readonly parentNode: { insertBefore(node: Link, before: Link | null): unknown } | null;
  readonly nextSibling: Link | null;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
  remove(): void;
}
export interface StylesheetDocument {
  querySelectorAll(selector: string): Iterable<Link>;
  createElement(tag: string): Link;
}
export interface StylesheetClock {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}
function sheetPath(generation: string): string { return `/_can_dev/g/${generation}/assets/browser/can-style.css`; }

/** Fetch inert bytes first. The caller owns the generation fence before commit. */
export function prepareDevelopmentStylesheet(document: StylesheetDocument, clock: StylesheetClock,
  change: CheckedStylesheetChange, signal: AbortSignal): Promise<PreparedStylesheet> {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(change.fromGeneration) || !/^[A-Za-z0-9_-]{1,100}$/.test(change.toGeneration) ||
      change.requiresFreshAuthority !== true || change.stylesheet.key !== "browser/can-style.css" || !/^[0-9a-f]{64}$/.test(change.stylesheet.sha256)) {
    return Promise.reject(new Error("Checked stylesheet identity unavailable."));
  }
  const previous = [...document.querySelectorAll('link[rel="stylesheet"]')].filter(link => {
    try { return new URL(link.getAttribute("href") ?? "", "http://preview.invalid").pathname === sheetPath(change.fromGeneration); }
    catch { return false; }
  });
  const old = previous[0];
  if (previous.length !== 1 || !old?.parentNode || old.getAttribute("disabled") !== null || signal.aborted) {
    return Promise.reject(new Error("Current stylesheet unavailable."));
  }
  const parent = old.parentNode, next = document.createElement("link"), media = old.getAttribute("media");
  next.setAttribute("rel", "stylesheet"); next.setAttribute("href", sheetPath(change.toGeneration));
  next.setAttribute("media", "not all"); next.setAttribute("data-can-development-style", change.toGeneration);
  for (const name of ["crossorigin", "referrerpolicy", "nonce", "title"]) {
    const value = old.getAttribute(name); if (value !== null) next.setAttribute(name, value);
  }
  return new Promise((resolve, reject) => {
    let settled = false, committed = false, discarded = false;
    let timer: unknown = null;
    const release = () => {
      if (timer !== null) clock.clearTimeout(timer); timer = null;
      next.removeEventListener("load", loaded); next.removeEventListener("error", failed);
      signal.removeEventListener("abort", aborted);
    };
    const discard = () => { if (!committed && !discarded) { discarded = true; next.remove(); } };
    const fail = () => {
      if (settled) { discard(); return; }
      settled = true; release(); discard(); reject(new Error("Published stylesheet could not be loaded."));
    };
    const aborted = () => fail(), failed = () => fail();
    const loaded = () => {
      if (settled) return;
      if (signal.aborted) { fail(); return; }
      settled = true; release();
      resolve({ discard, commit: () => {
        if (committed) return;
        if (discarded || signal.aborted || !old.isConnected || !next.isConnected || old.parentNode !== parent || next.parentNode !== parent ||
            new URL(old.getAttribute("href") ?? "", "http://preview.invalid").pathname !== sheetPath(change.fromGeneration)) {
          discard(); throw new Error("Stylesheet generation was superseded.");
        }
        try {
          if (media === null) next.removeAttribute("media"); else next.setAttribute("media", media);
          old.remove(); committed = true;
        } catch (error) { discard(); throw error; }
      } });
    };
    next.addEventListener("load", loaded); next.addEventListener("error", failed);
    signal.addEventListener("abort", aborted, { once: true });
    timer = clock.setTimeout(fail, 10000);
    try { parent.insertBefore(next, old.nextSibling); } catch { fail(); }
    if (signal.aborted) fail();
  });
}
