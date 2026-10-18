/** Compatibility facts from a completed checked build, never a source-text guess. */
import { createHash } from "node:crypto";
import { parse } from "acorn";
import { analyze } from "eslint-scope";
import type { ActivationVerdict, CompileArtifact } from "@canlang/contracts";
import type { PackageDeployBundle } from "../deploy/bundle.js";

type Ast = { type: string; [key: string]: unknown };
const hash = (value: unknown): string => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const bytesHash = (value: Uint8Array): string => createHash("sha256").update(value).digest("hex");
const CSS_KEY = "browser/can-style.css" as const;
export interface DevelopmentStylesheet { readonly key: typeof CSS_KEY; readonly sha256: string }
export interface DevelopmentChangeFacts {
  readonly version: 1;
  /** Source-bound correspondence, deliberately distinct from compatibility. */
  readonly artifactSha256: string;
  readonly sourceFormRevisionSha256: string;
  readonly producerIdentity: string | null;
  readonly invariantSha256: string;
  readonly executableSha256: string;
  readonly pageShapeSha256: string;
  readonly displayLiteralCount: number;
  readonly stylesheet: DevelopmentStylesheet | null;
}
export interface DevelopmentChange {
  readonly kind: "unchanged" | "css" | "page" | "reload";
  /** Source-bound revisions and each fresh worker's binding key confer no old-form authority. */
  readonly requiresFreshAuthority: true;
  readonly stylesheet?: DevelopmentStylesheet;
}

function node(value: unknown): value is Ast {
  return value !== null && typeof value === "object" && typeof (value as Ast).type === "string";
}
function visit(value: unknown, action: (value: Ast) => void): void {
  if (Array.isArray(value)) { for (const child of value) visit(child, action); }
  else if (node(value)) { action(value); for (const [key, child] of Object.entries(value)) if (key !== "parent") visit(child, action); }
}
function property(object: Ast, key: string): Ast | undefined {
  const properties = object.properties;
  if (!Array.isArray(properties)) return undefined;
  return properties.find((entry): entry is Ast => node(entry) && entry.type === "Property" && entry.kind === "init" &&
    entry.computed === false && entry.method === false && node(entry.key) && entry.key.type === "Identifier" && entry.key.name === key);
}

/** Ignore parser location/raw quote metadata. Every executable value stays exact,
 * except the explicitly verified direct display literals in the second view. */
function normalized(value: unknown, display: ReadonlySet<Ast>): unknown {
  if (Array.isArray(value)) return value.map(child => normalized(child, display));
  if (node(value)) {
    if (display.has(value)) return { type: "Literal", checkedDisplayString: true };
    return Object.fromEntries(Object.entries(value).filter(([key]) => !["start", "end", "range", "loc", "raw"].includes(key))
      .map(([key, child]) => [key, normalized(child, display)]));
  }
  if (typeof value === "bigint") return { bigint: value.toString() };
  if (value instanceof RegExp) return { regexp: value.source, flags: value.flags };
  return value;
}

/** Select render functions only through the checked page descriptor exports. */
function pageRenderNames(declarations: readonly Ast[], pageExports: readonly string[]): ReadonlySet<string> {
  const renderNames = new Set<string>();
  for (const declaration of declarations) {
    if (declaration.type !== "VariableDeclaration") continue;
    for (const item of declaration.declarations as Ast[]) {
      if (!node(item.id) || !pageExports.includes(item.id.name as string) || !node(item.init) || item.init.type !== "ObjectExpression") continue;
      const render = property(item.init, "render")?.value;
      if (node(render) && render.type === "Identifier") renderNames.add(render.name as string);
    }
  }
  return renderNames;
}

function moduleFacts(js: string, pageExports: readonly string[]): { executable: unknown; pageShape: unknown; count: number } {
  const ast = parse(js, { ecmaVersion: "latest", sourceType: "module", ranges: true }) as unknown as Ast;
  const scopes = analyze(ast as Parameters<typeof analyze>[0], { ecmaVersion: 2025, sourceType: "module", ignoreEval: true, nodejsScope: false });
  const references = new Map<object, string>();
  for (const scope of scopes.scopes) {
    for (const reference of scope.references) {
      const definition = reference.resolved?.defs[0];
      if (definition?.type !== "ImportBinding") continue;
      const specifier = definition.node as unknown as Ast, declaration = definition.parent as unknown as Ast;
      if (specifier.type !== "ImportSpecifier" || !node(specifier.imported) ||
          !node(declaration.source) || declaration.source.value !== "@canlang/ui") continue;
      const factory = specifier.imported.name;
      if (factory === "title" || factory === "text") references.set(reference.identifier, factory);
    }
  }
  const body = ast.body as Ast[];
  const declarations = body.filter(entry => entry.type === "ExportNamedDeclaration" && node(entry.declaration))
    .map(entry => entry.declaration as Ast);
  const renderNames = pageRenderNames(declarations, pageExports);
  const display = new Set<Ast>();
  for (const declaration of declarations) {
    if (declaration.type !== "FunctionDeclaration" || !node(declaration.id) || !renderNames.has(declaration.id.name as string)) continue;
    visit(declaration.body, call => {
      if (call.type !== "CallExpression" || !node(call.callee)) return;
      const factory = references.get(call.callee);
      const args = call.arguments as unknown[];
      if (factory === undefined || args.length !== 1 || !node(args[0]) || args[0].type !== "ObjectExpression") return;
      const prop = property(args[0], factory === "title" ? "text" : "values")?.value;
      const literals = factory === "title" ? [prop] : node(prop) && prop.type === "ArrayExpression" ? prop.elements as unknown[] : [];
      for (const literal of literals) if (node(literal) && literal.type === "Literal" && typeof literal.value === "string") display.add(literal);
    });
  }
  return { executable: normalized(ast, new Set()), pageShape: normalized(ast, display), count: display.size };
}

/** Called only after normal bundle integrity/link/loadability validation. Unknown
 * syntax retains an exact executable digest and becomes ineligible for page swap. */
export function createDevelopmentChangeFacts(artifact: CompileArtifact, bundle: PackageDeployBundle,
  producerIdentity: string | undefined, verdict: ActivationVerdict): DevelopmentChangeFacts {
  const modules = artifact.modules.map(module => {
    const { js, map: _map, ...metadata } = module;
    try {
      const exports = module.path.startsWith("can.generated/") ? [] : artifact.pages.filter(page => page.module === module.path).map(page => page.export);
      return { metadata, ...moduleFacts(js, exports) };
    } catch { return { metadata, executable: js, pageShape: js, count: 0 }; }
  });
  const { sources, modules: _modules, tests: _tests, stylesheets, ...metadata } = artifact;
  const appPaths = new Set(artifact.modules.map(module => module.path));
  const platform = Object.entries(bundle.modules).filter(([key]) => !appPaths.has(key) &&
    key !== "worker/artifact.js" && key !== "worker/http-assets.js").sort(([a], [b]) => a.localeCompare(b));
  const resources = Object.entries(bundle.resources).filter(([key]) => key !== CSS_KEY)
    .map(([key, resource]) => ({ key, contentType: resource.contentType, sha256: bytesHash(resource.bytes) })).sort((a, b) => a.key.localeCompare(b.key));
  const css = bundle.resources[CSS_KEY];
  const binaries = Object.entries(bundle.binaries).map(([key, bytes]) => [key, bytesHash(bytes)]).sort(([a], [b]) => a!.localeCompare(b!));
  const validProducer = producerIdentity !== undefined && /^[a-f0-9]{64}$/.test(producerIdentity) ? producerIdentity : null;
  return Object.freeze({
    version: 1, artifactSha256: hash(artifact), sourceFormRevisionSha256: hash({
      artifact_version: artifact.artifact_version, language_version: artifact.language_version,
      sources: artifact.sources.map(({ path, sha256 }) => ({ path, sha256 })).sort((a, b) =>
        a.path < b.path ? -1 : a.path > b.path ? 1 : a.sha256 < b.sha256 ? -1 : a.sha256 > b.sha256 ? 1 : 0),
    }), producerIdentity: validProducer,
    invariantSha256: hash({ metadata, verdict, sources: sources.map(source => source.path),
      stylesheets: stylesheets?.map(({ css: _css, sha256: _sha, ...sheet }) => sheet),
      modules: modules.map(module => module.metadata), platform, binaries, resources, cssType: css?.contentType ?? null }),
    executableSha256: hash(modules.map(module => module.executable)),
    pageShapeSha256: hash(modules.map(module => module.pageShape)),
    displayLiteralCount: modules.reduce((total, module) => total + module.count, 0),
    stylesheet: css === undefined || css.contentType !== "text/css" ? null : Object.freeze({ key: CSS_KEY, sha256: bytesHash(css.bytes) }),
  });
}

function validFacts(value: DevelopmentChangeFacts | undefined): value is DevelopmentChangeFacts {
  const digest = (field: unknown): boolean => typeof field === "string" && /^[a-f0-9]{64}$/.test(field);
  return value?.version === 1 && digest(value.artifactSha256) && digest(value.sourceFormRevisionSha256) &&
    digest(value.producerIdentity) && digest(value.invariantSha256) && digest(value.executableSha256) && digest(value.pageShapeSha256) &&
    Number.isSafeInteger(value.displayLiteralCount) && value.displayLiteralCount >= 0 &&
    (value.stylesheet === null || value.stylesheet?.key === CSS_KEY && digest(value.stylesheet.sha256));
}

/** Gateway adds from/to generation identity only at its final publication fence. */
export function classifyDevelopmentChange(previous: DevelopmentChangeFacts | undefined,
  next: DevelopmentChangeFacts | undefined): DevelopmentChange {
  if (!validFacts(previous) || !validFacts(next) ||
      previous.producerIdentity !== next.producerIdentity || previous.invariantSha256 !== next.invariantSha256) return { kind: "reload", requiresFreshAuthority: true };
  const sameStyle = previous.stylesheet?.sha256 === next.stylesheet?.sha256;
  if (previous.executableSha256 === next.executableSha256) {
    if (sameStyle) return { kind: "unchanged", requiresFreshAuthority: true };
    return previous.stylesheet !== null && next.stylesheet !== null ? { kind: "css", requiresFreshAuthority: true, stylesheet: next.stylesheet } : { kind: "reload", requiresFreshAuthority: true };
  }
  if (sameStyle && previous.displayLiteralCount > 0 && previous.displayLiteralCount === next.displayLiteralCount &&
      previous.pageShapeSha256 === next.pageShapeSha256) return { kind: "page", requiresFreshAuthority: true };
  return { kind: "reload", requiresFreshAuthority: true };
}
