# canlang requirements

## Specification contract

This document defines product requirements. [DESIGN.md](DESIGN.md) defines the
normative meaning of accepted v1 programs, including implicit behavior;
[GRAMMAR.md](GRAMMAR.md) defines their source syntax. These three documents form
one specification. The component vocabulary in [UI-COMPONENTS.md](../design/UI-COMPONENTS.md)
and the accepted [build-generation contract](BUILD_GENERATION_REQUIREMENTS.md)
are incorporated for their explicitly named boundaries. Decision history records
rationale and supersession; it is not a second grammar or a list of hidden app
exceptions. A conflict between these documents is a specification defect to
resolve, not permission for a compiler or app to choose either interpretation.

The specification describes the supported language contract, not a claim that
every compiler/backend path is delivered. Required but unimplemented behavior
remains a conformance gap in the [single completion record](../implementation/REMAINING-WORK.md#compiler-source-constraints). An implementation must report an unsupported contract explicitly rather than
silently changing its meaning. Handwritten target JavaScript and historical
app sketches illustrate intent; neither establishes a language rule or API.

Implicit means derived by a defined language rule from owning declarations and
version-pinned defaults. It never means guessed from app names, field spelling,
neighboring files, prose, a particular caller or unvalidated AI output. Checked build-generation extensions obey their declared owner contracts; they
cannot silently redefine built-in primitives or grant authority. Business permissions,
conditions, independent expected outcomes and actual differences remain authored. [DESIGN §0](DESIGN.md#0-conformance-and-implicit-behavior) is the index of those
rules, defaults and failure boundaries. It gives the language one contract across
inline expressions, reusable helpers, imports, selected compositions and interfaces.

## Purpose and primary goal

canlang is an AI-native, Cucumber-style Given / When / Then DSL built specifically for SaaS and running on workerd.

Its primary goal is to maximize its chances of adoption. Every design and implementation decision must serve that goal. Token efficiency, reliable AI generation, and simplicity are means to achieve it.

## Target audience and product bet

canlang targets companies that want to replace expensive SaaS subscriptions with custom, AI-generated applications tailored to their own operations. Design decisions should make those applications economical to generate, run, and change as the company's needs evolve.

The product bet is that many company SaaS needs can be met by tailored applications built from records, permissions, business rules, workflows, and standard interfaces. Making those applications economical to generate and maintain is the focus of the language.

## SaaS-specific scope

canlang is a DSL specifically for CRUD-centered business SaaS applications. Start with canonical CRUD and the common SaaS behavior needed around it. Support company-specific data and business rules through those primitives without requiring a new implementation pattern for each application.

Applications whose core value requires a specialized foundation beyond this model are outside the supported scope. Examples include collaborative design tools, video editors, and large-scale observability engines. Ordinary business reporting and shared records remain within scope. Existing drafts of applications outside this scope do not expand the language's requirements.

Bounded provider-backed workflows—LLM conversations, reviewed generation, judgments, authorized company-document answers, external synchronization and approved tool use—belong in scope when their company behavior remains records, permissions, rules and reviewable operations. Complex drafts must expose missing reusable primitives, not make each app reproduce protocol handling, progress correlation, model-output schemas or retrieval permissions. The accepted `judgment`, associated observable progress, complete `invocation` values and model-bound `corpus` contracts in DESIGN are concrete witnesses. Shared providers/libraries do specialized execution; app source owns purpose, authorization, budgets, approval and the meaning of results. This does not expand Can into arbitrary code execution or unrestricted autonomous agents.

Presentation serves that scope. Provide the entire pinned daisyUI component set through the [approved 68-component vocabulary](../design/UI-COMPONENTS.md), with typed bindings, shared themes and one standard shell. The former small subset was a design mistake and must not restrict app authors or agents. The accepted [build time AI generation feature](BUILD_GENERATION_REQUIREMENTS.md) extends this with saved, editable JavaScript/CSS implementations behind declared contracts and custom presentation scopes, initially using row-bound custom views and coordinated write leases. It does not add verbatim scripting to `.can` or relax canonical authority. Specialized visual editors remain outside v1.

## AI-native and token-efficient

AI writes canlang; humans will never write it. Design the syntax for compact, unambiguous, reliable AI generation. Human readability is secondary.

A specialized model for writing `.can` must support inference on a GPU with
12 GB of VRAM. Fine-tuning may run on other hardware. This constrains the
authoring model, not the compiler or generated application's resource budget;
the model, context length and inference configuration remain to be selected
and measured.

An unfamiliar AI coding agent should be able to start with a tiny Given/When/Then orientation, draft plausible `.can` without memorizing the grammar, and converge through localized, actionable compiler feedback. This goal includes invented but recognizable declaration shapes, not only typos. For an unknown source word or construct, the development error should identify the closest supported Can keyword or construct and give its canonical signature, concise meaning and versioned reference link. Jev may rank context-eligible construct IDs by likely author intent, with alternatives and uncertainty; the compiler supplies the authoritative syntax and help text. The agent revises and checks source again. An exact patch is useful for mechanical cases but is not required for this guidance. Measure completion, wrong-intent suggestions and total tokens on real agent tasks rather than assuming a shorter prompt succeeds.

Required repetition is a language-design failure: it wastes tokens and reduces adoption chances. Declare shared context once and reuse it. Preserve Given / When / Then semantics without unnecessary keyword repetition, repeated setup, or boilerplate.

Audit repeated syntax across real apps before preserving it as mandatory configuration. Uniform setup belongs in version-pinned defaults; declare only differences. Do not repeat a default attribute, an identical inherited field list, or an always-true optional condition. Keep actual business conditions, permission choices and independently authored test expectations; reduce their duplicated expression through canonical reuse rather than silently removing their meaning. [The repetition audit](DECISIONS.md#token-repetition-audit) records measured occurrences, applied reductions and further grammar candidates.

Scalar model, contract and event fields are required and non-null by default: `title:text`. Declare nullability with `?`, creation defaults with `=`, and protected initialization with `server=`. Arrays keep their default `[]`; `T[]!` explicitly requires array input. Do not repeat a required-scalar `!`. Pure nullable expressions use `?.` for field access and `??` for null fallback, with type checking, short-circuit evaluation and access rules defined in DESIGN. These operators never grant permissions or turn failures into missing data.

## Build time AI generation

Support agent-operated natural-language generation for local Given modifiers, When implementations, Then style scopes and custom reusable Then components. Persist editable implementation and its source association, select coding CLIs/models through shared tooling preferences, and reuse saved files on ordinary builds without AI calls. Inline and named style scopes use frontend by default; targeted retry/refine/reset must preserve current code, direct edits and every unselected unit.

[BUILD_GENERATION_REQUIREMENTS.md](BUILD_GENERATION_REQUIREMENTS.md) defines the feature's requirements, finite acceptance outcomes and open design decisions. New syntax, CLI configuration and generated-JavaScript runtime integration remain implementation/design work; the requirement does not establish current compiler support.

## One way per SaaS primitive

Provide exactly one canonical way to express each basic SaaS primitive, including CRUD, authentication, and page definitions. SaaS behavior must be directly expressible in the DSL.

Enforce this constraint in the language itself so AI cannot introduce competing patterns or unnecessary layers for the same behavior.

Company staff must be able to review the selected app’s permissions, actions, exceptions and assumptions in business language derived from the same source revision and examples. Distinguish language defaults from company policy; do not infer human approval from an AI-authored description. Keep unresolved intent visible and regenerate changes from source, without a second authored policy contract. DESIGN §12 defines that intended review boundary.

## Tests alongside business logic

Business behavior includes executable examples in the same `.can` source, attached to the operation they check. Reuse the operation's types and invocation instead of copying API signatures or writing separate step definitions. Declare shared test fixtures once; compact example tables vary only relevant state, inputs, actors, and expected outcomes.

Examples follow BDD semantics: fixtures supply the Given, the enclosing operation supplies a table's When (explicit canonical calls supply a sequence's When), and independently authored expected results supply the Then. They invoke the actual operation and check its persisted state, returned result, or rejection. Expected values must not be inferred from the implementation being tested. App examples express meaningful business success and rejection/failure cases; judge coverage by behavior rather than test counts.

Examples execute in isolated test state through the same operation runtime and permission checks. They never seed production data, become MCP tools, or call live providers. Shared runtime guarantees have shared tests; apps need not repeat the authentication, CRUD, or transport test suite. The concrete `fixture` and `examples` notation is defined in [DESIGN.md](DESIGN.md#51-inline-behavior-examples).

Actor examples must represent distinct current-team participants and explicit role grants on noncalling accounts. Reuse `fixture name=user {roles=[role]}` and select the caller through `as`; ordinary membership is the default. Preserve deterministic isolated identities, canonical imported role identity, least authority and existing caller selectors. Invalid account/grant setup is a setup failure, never an expected business rejection. Positive isolated operation cases must not be reported as an executed multi-operation journey. When prior transitions are part of the required evidence, use an attached `examples`/`do` sequence with explicit canonical calls, distinct callers and independently authored observations, preserving successful commits across a later expected rejection. Keep one-call tables for isolated cases; sequences never add production workflow wrappers or separate step definitions.

Stored fixture recipes may initialize server-owned domain fields as typed initial snapshots, but may not author runtime identity/version/audit metadata or bypass reference, invariant, lifetime and file validity. Such snapshots never establish that a historical workflow executed. Input rejections must come from valid setup and the actual operation admission/first failing check; distinguish forbidden callers, stale versions, missing references and failed business guards. Sequence steps reauthorize independently and cannot patch state or roles between calls. The desired grammar and test-output contracts do not imply parser/runner implementation.

Attachment examples need real finalized test files, not fabricated IDs, metadata-only literals or incomplete uploads. Reuse the existing fixture declaration to provision version-pinned valid sample bytes through the shared upload/finalization rules. The common sample and ownership are defaults; declare only differences. Preserve distinct file identities, effective upload limits, attachment permissions and isolated storage per example row. Invalid fixture setup cannot count as an expected business rejection. File fixtures never enter production or MCP; app examples check attachment workflows while shared runtime tests cover upload machinery.

Chatbot attachment support reuses the generated browser upload/finalization flow, with a versioned host-transfer extension and the same principal/team, canonical operation binding and file limits. Hosts send real bytes outside model arguments and pass only finalized opaque references to business operations. New-file support is a host capability, not guaranteed by MCP tool support; unsupported hosts use the browser upload handoff or state the limitation. No per-app upload scenario, copied schema or URL/path-as-file shortcut is required. [DESIGN §8](DESIGN.md#8-first-class-services-and-integrations) defines the shared handoff and failure boundaries.

## Built-in internationalization

Internationalization is a language primitive. Keep single-use wording at its declaration or presentation site: `# Track work. @{nl="Volg werk."}` and `title="Tasks"@{nl="Taken",de="Aufgaben"}`. Language keys identify explicit variants; adding a language does not require aligned column edits or separate locale files. An owning app/package's source language defaults to `"en"`; its header may declare `source="nl"` when the authored source differs. This is separate from the deployment's default/viewer locale. Use Given `[export] message name[(typed_parameters)] = "Source"@{...}` only for actual reuse, preserving the existing grouped `use` mechanism. A message-only import brings pure localization assets, not the provider's business runtime or privileges. No extraction manifest, translation framework or lookup wrapper is required.

Use one canonical, bounded ICU MessageFormat profile for placeholders, plural/ordinal/select branches and localized scalar display. Translate whole messages rather than concatenating shared words into sentences. The compiler validates signatures, patterns, supported options and fallback cases; a parsed JSON string is not a validated translation. Ordinary business text, IDs, enum wire values, tool names, currencies and timestamps retain their meaning and are never translated automatically.

Generate standard authentication, team, CRUD, validation and navigation wording from language-version-pinned catalogs. Pin a finite reviewed identifier-and-type label vocabulary once; never infer arbitrary translations from identifiers. Put other business captions on their declarations through one `label=` attribute. A scalar supplies a caption; a field/parameter/derived model field may use `{text=caption,values={case=caption,...}}`, and CRUD uses `{create=caption,update=caption,delete=caption}` for enabled actions. Omit unchanged defaults, preserve inherited field-type/model captions, and share equal complete labels through a named message rather than repeating translations. Explicit labels override defaults. Readable `#` prose may carry one final inline suffix translating the complete description; `#= message_path` is reserved for an actually reused static description, and `##` remains ignored. No duplicate UI or MCP documentation is required.

Choose the viewer locale through the shared interface, with deterministic whole-message fallback and the selected variant's plural/format rules. Explicit outbound rendering fixes recipient locale and content before durable delivery/retry. Preserve output escaping, directionality, accessible state and existing disclosure permissions. Locale and rendered messages must not decide business authorization or machine state. [DESIGN §9.1](DESIGN.md#91-built-in-internationalization) specifies ownership, reuse, locale selection, formatting and limits. Conformance requires checked patterns/types and runtime localization; their current delivery scope is recorded separately from this requirement.

## Descriptions and code comments

In `.can` source, a line beginning with `#` is the description of the declaration immediately below it. It is first-class description metadata, not an ordinary code comment. Consecutive description lines form one description. One suffix on the final prose line supplies translations of that whole description, such as `# Track work. @{nl="Volg werk."}`. Bare prose stays static literal text in its logical owner's source language; it has no automatic interpolation. Use this same syntax for app, package, model, operation, and page descriptions; do not use a `description=` attribute for declaration metadata. A business-data field named `description` remains an ordinary field.

Reuse descriptions in their applicable interfaces: an app description supplies shared MCP context, an operation description supplies its MCP tool description, and a page description supplies the visible supporting text below its title. Standard CRUD descriptions can be generated without requiring repeated source descriptions. Descriptions keep the source understandable to humans while preserving compact AI-generated declarations.

Every app must have a concise `#` description immediately above its `app` declaration, explaining its purpose and the business work it supports. This is the app's canonical description. Reuse it as shared MCP server context through initialization `instructions`, without repeating it in every tool description. Operation documentation describes the individual operation within that context.

A line beginning with `##` is an ordinary code comment. It is not a description and is not included in MCP descriptions or page supporting text. `#= message_path` references one static zero-parameter message with the same attachment rules; it cannot mix with prose or another description reference. These forms are non-executable; descriptions never define or override permissions, validation, or business behavior.

## Packages and files

An app can consist of multiple packages. Each package uses one Given / When / Then structure for its declarations, workflows, and presentation. Packages are logical units, not file boundaries: multiple packages can live in the same `.can` file. Splitting them into separate files is optional and must not change their meaning.

Declare app identity, its description and composition in the actual business `.can` source. A project can contain several apps; select one app per deployment. Named packages and composed apps are selected through `app Name uses=[...]`, independently of file placement. The compiler derives its declaration index and dependency closure from source; no separate app-wrapper directory, authored build manifest or repeated source list is required. Discovery alone does not execute neighboring apps.

Share runtime, authentication, team context, and Cloudflare resource bindings across the selected app. The language version pins the standard workerd/D1, email/password auth, teams, daisyUI/HTMX/MCP, theme and file defaults; apps must not restate them. Included runtime declarations using `file` imply R2 and the default upload policy: PDF, PNG, JPEG and plain text, at most 10MiB per file. This baseline is defined once in the language; it does not grant upload/download access. Only different type/size limits, explicit queue/analytics/other resource bindings and genuine theme differences belong in `context`. Empty context blocks are unnecessary. Compatible explicit settings in composed apps merge; incompatible settings are errors rather than silent overrides. Each model and its canonical CRUD have one owning package; other packages reference existing models and operations without copying their declarations. Export interfaces on their owning declarations and import dependencies in the consuming package; no separate connections file or repeated export-name list is required. Deployed-service imports identify their deployment binding explicitly. Package boundaries do not create separate deployments, databases, services, or authorization systems. The composed app supplies one UI and MCP interface.

A small app is one implicit package identified by its authored app name and needs no package wrapper or standard setup lines. Small apps compose through the existing `app Office uses=[Tasks,Notes]` form without rewriting their bodies. Multiple implicit apps can share a file. Their model, role and operation names stay stable across file moves and standalone/composed selection; no generated `main` or composition alias is required. Imports use the existing grouped form against exported owner declarations, for example `use Tasks {Todo}`. An app assembled with `uses` does not create an aggregate package namespace. Composition deduplicates owners, keeps permissions and storage authority intact, and still reports actual route/resource conflicts. App renames change implicit declaration identity and require explicit migration rather than inferred aliases or data transfer. Larger apps select named `package` blocks and use explicit `use` references, as defined in [DESIGN.md](DESIGN.md#1-source-and-composition). File placement does not determine ownership or visibility. Importing a local dependency retains its authoritative behavior internally, without automatically mounting its whole browser/MCP product. Bound service imports contribute schemas and explicit integration bindings, never provider execution. The application drafts declare focused and composed apps in their business sources; [migration coverage](https://github.com/vinchtech/canlang-drafts/blob/main/MIGRATION.md) records unresolved requirements and validation limits.

Stored model declarations default to team ownership: `Task {title:text}`. Declare only different ownership, using `Line in Invoice {...}` for containment or `Setting in app {...}` for app scope. `role reviewer` declares the existing owner-assigned team role without a scope qualifier. These are canonical forms; repeated `in team` and role `in=team` are invalid. The default is pinned by the language version, independent of file layout, imports and composition. Structural types and value expressions do not acquire ownership. Team scope supplies no permissions or role assignments; policies, operation authority and existing team-resolution checks remain separate. Parent inheritance and explicit storage bindings retain their meanings.

Group explicitly named imports by provider and deployment binding: `use employee {can_work,staff,test_worker}`. Enumerate symbols and retain aliases; use the same form for a single symbol. A group's `from=deployment...` applies to every member, so different bindings and local imports remain separate. Grouping changes no visibility, ownership, privileges or service behavior.

Default small AI-generated apps to one file. As an app grows, organize it into files containing coherent packages, keeping each package's related models, permissions, workflows, and pages together. Use folders only when they help navigation. Do not split every model, workflow, or page into its own file or impose arbitrary file-size or package-count thresholds. Cross-package references must be explicit and discoverable so an agent can locate related declarations without reading the entire app.

## Runtime, services, and presentation

- Use workerd as the runtime.
- Make many Cloudflare-provided services first-class language features, directly expressible in the DSL.
- Make all components in the pinned daisyUI catalog first-class through compact, typed Can declarations and shared theme options, as defined in DESIGN.md and docs/design/UI-COMPONENTS.md.
- Prefer HTMX for page interactions.
- Make MCP servers first-class: each app provides a generated MCP interface to its authorized business operations.

## Prefab HTML components

daisyUI is the built-in presentation foundation. AI selects and configures its components through first-class canlang primitives; shared markup, styling, and interaction behavior belong in the implementation. No app-level library selection, component imports, repeated namespaces, CSS classes, or per-page `htmx` marker are required. HTMX remains the default interaction mechanism.

Use [daisyUI components](https://daisyui.com/components/) for generated HTML markup and styling. The shared presentation build provides [daisyUI and Tailwind CSS](https://daisyui.com/docs/install/); apps do not declare these dependencies. canlang supplies data binding and behavior. The [complete approved catalog](../design/UI-COMPONENTS.md) defines all 68 contextual component words, profiles, field placement, exclusive button bindings and slots. Compiler checking, discovery and rendering must cover that same catalog; the following core semantic mappings are useful compositions, not an exhaustive allowlist:

| canlang declaration | daisyUI presentation |
| --- | --- |
| `page` | Shared Drawer/Menu sidebar shell and semantic page/section layout |
| `card` | Card title and body |
| `title` | Semantic heading using shared typography |
| page-derived navigation | Menu links using the owning page titles and access |
| `form` | HTML form with Fieldset, Label and type-appropriate Input, Textarea, Select, Checkbox, Radio and File Input controls |
| `list` | List |
| `table` | Table |
| `edit` | Inline edit with the same type-appropriate controls |
| `action` / `actions`, `delete` | Button controls, grouped with Join where appropriate, bound to existing operations; deletion applies the model's archive/remove mode |
| `text`, `content` | Semantic content with escaped, formatted values |
| `copy` | Button with runtime clipboard behavior |
| `history` | Runtime-labeled authorized audit Collapse, controlled by shared Appearance |
| `details` | Collapse; `display=drawer` opens one activated record detail |
| `tabs` / `tab` | Accessible Tabs and associated panels |
| `preferences` | Generated personal settings Fieldsets in the shared Modal |
| collection `empty` attribute | Shared empty-state composition using semantic text and existing controls |

Search uses Input; filters use Select and other type-appropriate controls; pagination uses grouped navigation Buttons. These are generated from the collection's existing attributes. Form controls, labels, required markers, and validation derive from model or scenario declarations. A form without `fields` uses the operation's declared inputs; `edit` without a field list uses the enclosing model's CRUD update fields in declaration order. Explicit field lists select a subset or different display order; they cannot expand writable permissions. Canonical forms keep submit controls and validation feedback implicit. Loading and operation feedback use Skeleton, Loading and Alert components. Declaring an action binds it to the same operation used by MCP; it does not redeclare that operation's inputs or rules.

CSV intake reuses the canonical form with `import=csv` and an optional owning pure `review` operation. Schema-derived previews retain invalid and duplicate rows for explicit correction or exclusion; confirmed rows invoke the same guarded operation once each with independent, replay-safe outcomes. Apps do not copy CSV parsing, input schemas, CRUD or standard localized panel controls. DESIGN §9 pins exact parsing, reference, review and partial-failure semantics.

### Shared business-app appearance

Pages use the standard sidebar and personal configuration below. `page` supplies its localized title and attached description. Navigation derives from accessible static pages; contextual record/token routes remain in their owning view. Page-local exceptions set placement or hide an unsuitable static destination. Do not repeat routes, captions or access in a separate navigation tree.

`card "Heading"` groups related controls and content. Cards use the shared theme and stack at narrow widths; they do not create a new record, query, or permission scope. Record collections supply readable row headings, aligned fields, collection toolbars, and pagination. Nested collections and history use expandable detail regions so a long record does not overwhelm the overview; their content and actions remain reachable. Format values by their declared types, with enum/boolean values shown as text-bearing daisyUI Badges and dates/money shown according to existing timezone/currency rules. Detailed text and file links remain available.

Forms default to a labeled action opening a daisyUI Drawer containing the form, with accessible focus management and preserved invalid input. The runtime supplies opening/closing behavior, keyboard dismissal and focus trapping/return; the CSS component alone does not establish these interaction guarantees. `display=inline` keeps a frequently used form visible in its content group. Inline edit begins in read mode with an explicit edit control. Actions use readable labels from their owning operation captions and the pinned standard verbs and retain their existing authorization and guards. A collection's `empty="Message"` supplies a contextual empty state; an empty filtered result instead explains that no records match and offers to clear user-selected filters, preserving the collection's declared scope. Loading, errors, and conflicts use the shared component states. These presentation defaults are declared once here; apps supply only their content grouping and exceptions. The existing `mode`, `accent` and `density` theme choices map to shared daisyUI theme variables and layout spacing. Theme values are pinned by the language version; raw Tailwind classes and upstream theme configuration are not app syntax.

`board` is enum-grouped cards, `calendar` is a date-grouped agenda, `metrics` uses Stat to display typed scalar values, and `history` displays authorized audit entries. Team controls come from the shared shell. These are defined compositions, not assumed complete upstream widgets. Drag/drop, charts, arbitrary rich text, and `setup` widgets are outside v1. Component availability does not expand canlang's business-app scope.

Downloading or vendoring a component library and removing unused components or assets at build time, including tree-shaking where applicable, are deferred implementation choices. Decide them when implementing the presentation layer; they do not require extra app declarations or infrastructure now.

## Standard shell and personal configuration

Every selected app or composition has the same static shell: a collapsible left sidebar page menu, logo or app wordmark at the top, accessible page links below, and the user menu anchored at the bottom left. The user configuration dialog and canonical login screen are shared across all apps. Long navigation scrolls independently. Small screens adapt this shell to a dismissible overlay. Static describes the common structure; current destinations, permissions and settings still derive from their owners. Static pages supply navigation from their existing titles and access; detail/token routes are contextual. Declaration order is the default; pages declare only actual grouping/order/exclusion differences. Composition deduplicates canonical pages and settings owners. Apps do not author replacement shells or choose a different shell layout; catalog navigation components remain available within page content.

Generate one page descriptor with safe static localized metadata and an admission callable shared by navigation and direct/partial requests. Discover current entry permission from the owning declarations without rendering unrelated pages, invoking actions or checking list nonemptiness. Evaluate only bounded pure dependencies needed by actual page-level guards; a data-sensitive gate may require related reads, whose values remain private. Empty authorized views remain reachable, nested gates stay local, and action/record permissions are independently enforced. Auth/team context inheritance must preserve public data and explicitly external-user grants. Denial omits a link; failed eligibility checks produce a generic incomplete-navigation state without stale grants or unproven destination disclosure. Preserve source/composition order, canonical deduplication and current safe group captions. No second authored navigation/permission schema is allowed.

The account entry opens personal settings and canonical sign-out, with authorized team/context switching. The settings dialog has an internal section sidebar and an active panel, adapting on small screens. Account, Language, Appearance and Security are shared runtime sections. Identity/password changes use existing authentication verification/recovery; language selects offered locales; appearance uses supported theme/density and the initial expansion of canonical history. Anonymous visitors see public navigation, sign-in and browser-local presentation controls. Context switching rechecks access and clears previous-context private data.

Personal configuration is a language primitive. An owner declares only useful additional `preferences {fields}` with typed defaults and existing `require preferences: ...` constraints. The runtime owns self-only storage, generated controls, validation, save/cancel/reset and version-conflict feedback; apps do not recreate it through models/CRUD/tools. Extensions are keyed by user, selected app, canonical owner and current team or no-team context. Base account settings remain shared. Every extension has a real presentation consumer. Preferences may narrow an already authorized view or change layout; they cannot determine business authority, guards, stored business state, schedules, currency or timezone rules. References are checked on save/use; revoked choices fall back visibly.

Generate accessible names, keyboard behavior, focus containment/return, responsive labeled record rows and distinguishable loading/empty/no-match/validation/conflict/unavailable states once. HTMX keeps URL/history/title coherent, updates authorized regions, and preserves unrelated unsaved forms. Previewed language/theme changes are reverted or confirmed with their settings outcome. Drawers activate one record at a time. Bound view tabs use the same canonical preference save; no alternate write path is introduced. [DESIGN §9](DESIGN.md#9-browser-presentation) defines the exact source and interaction boundaries.

## First-class MCP servers

Users must be able to connect their chatbot to an app and query or update its business data and invoke its workflows through MCP. The browser interface and MCP use the same canonical operations, permissions, validation, and business rules.

Provide a generated MCP server at `/mcp` using Streamable HTTP. Implement protocol negotiation, tool discovery, and invocation in the runtime. Generate tool names, descriptions, and input schemas from existing model, CRUD, and scenario declarations; app authors must not repeat them in a separate MCP definition. These are required language/runtime outcomes; partial implementation and missing conformance are recorded in the completion record. The protocol defines [tools and their schemas](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) and the [HTTP transport](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports).

MCP authentication maps the chatbot connection to an app user and the user's authorized team context, using the [MCP HTTP authorization standard](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization). Tool arguments cannot grant identity or privileges. Reads obey existing record and field policies; mutations obey existing field allowlists, guards, version checks, operation identities, and attribution. Tool results provide bounded authorized data and actionable validation, conflict, or business errors.

### Minimal draft change

MCP is a built-in app interface, requiring zero additional `.can` lines or a separate declaration. Product-selected packages' model read policies supply authorized list/read tools; their `crud` declarations supply permitted create/update/delete tools; their user-callable scenarios supply workflow tools. Imported operations explicitly used by selected UI controls share this generated interface, and required imported model reads retain their bounded policies. A dependency import alone does not publish every tool in that package. Disabled CRUD operations remain disabled. CRUD hooks execute through their parent operation. Scheduler, queue, instrumentation, team-event, and provider handlers retain their source restrictions and are not independent chatbot tools.

Generate CRUD types from model declarations. User scenarios explicitly type parameters, reusing `Model.field` types to avoid repeating constraints; handlers derive their payload type from a declared `on` source. Do not infer an API from parameter spelling or arbitrary scenario usage. Custom user-callable scenarios have an attached `#` description; no separate MCP definition is needed.

## Implementation discipline

Build only the smallest concrete pieces needed to satisfy these requirements. Do not overextend the scope, overengineer simple behavior, or invent abstractions and infrastructure ahead of demonstrated needs. Keep verification proportionate to the change.

Judge the result primarily by its effect on adoption chances, including how few tokens it takes to express real SaaS behavior reliably.

## Shared app requirements

This file defines the language requirements; [DESIGN.md](DESIGN.md) defines v1 semantics and [GRAMMAR.md](GRAMMAR.md) defines exact syntax. App requirements in `draft/apps/<CanApp>/<CanApp>.md` define each app's intended behavior. Their companion `.can` sources use the design, including app composition/defaults and the accepted build-generation draft syntax; [migration coverage](https://github.com/vinchtech/canlang-drafts/blob/main/MIGRATION.md) records remaining business and runtime gaps. Saved generation-unit files alone do not establish compiler/runtime conformance, executed examples or application qualification; accepted implementation slices and remaining carriers are recorded in the completion record. Common guarantees belong in canonical primitives and the runtime; apps declare their own permissions, policies, and limits.

- Parse statement boundaries, contextual words, field-value type reuse, queries and inline/block forms deterministically from syntax. Reject unknown or ambiguous forms instead of skipping tokens or inferring behavior from names. Keep value/authority checks separate and exercise the exact grammar against existing sources and focused boundary cases.

- Enforce authentication, ownership, team scope, and field permissions on every server operation, including related records and file downloads. Generic CRUD must not bypass an approval, access rule, derived value, or provider-controlled payment state.
- Authentication includes sign-in, sign-out, account recovery, and verified email ownership where access depends on an email address. Team owners manage membership through expiring invitations. Removing membership revokes team access; records retain their history and can be reassigned.
- Give records stable identifiers and versions. Enforce uniqueness and parent/team relationships in persistent storage. Reject stale conflicting edits without silently overwriting another user's changes. Referenced records must be archived or deleted according to the app's explicit policy.
- Check and commit balance, inventory, capacity, and state changes together at their authoritative storage location. For reservations, one coordinator owns each resource's availability; D1 views may lag that authority. Do not assume an atomic transaction across D1, Durable Objects, R2, or an external provider. Failed coordination must leave a recoverable pending operation, not a falsely confirmed result.
- Store money with a currency and deterministic rounding, never binary floating-point totals. Snapshot prices, rates, and costs when a transaction is committed so later configuration changes cannot rewrite history. An app must explicitly support currency conversion before combining currencies.
- Store timed events as UTC instants and display their configured timezone. Timed reservations use non-empty half-open ranges `[start, end)`. Apps define their own date-only billing and working-day rules. Rescheduling updates the reservation and its scheduled actions together from the user's perspective.
- Calendar arithmetic reuses typed pure date helpers and the existing durable scheduler. Define original-anchor month-end clamping/restoration, Gregorian year/weekday and bounded complete date ranges; keep elapsed durations separate. Do not infer renewal consent, holidays or missed-cycle policy from recurrence arithmetic.
- Use stable operation identifiers for retried submissions and external events. Queue consumers must tolerate duplicates and reordered messages: [Cloudflare Queues](https://developers.cloudflare.com/queues/reference/delivery-guarantees/) supplies at-least-once delivery, and [message ordering is not guaranteed](https://developers.cloudflare.com/queues/reference/how-queues-works/).
- Persist business changes before delivering their notifications. Show pending, successful, and failed delivery, use bounded retries, and stop obsolete reminders after cancellation or edits. Re-check current state before dispatch. A message already accepted by a provider cannot be recalled. External delivery is best effort; never promise exactly-once email delivery or an exact execution second.
- Store pure current-attempt transport tracking through `delivery(Operation)` and ordinary send/set, deriving receipt status/results/errors from the runtime rather than copying mirror fields and callbacks. Preserve explicit domain reactions, source/revision correlation, owner read fencing, disclosure and independent business evidence. A receipt is no proof of business success; associations never infer retry or extend sensitive retention. Typed isolated receipt recipes require complete valid requests and cannot fabricate runtime authority. [DESIGN §8.1](DESIGN.md#81-associated-typed-deliveries) defines this draft contract.
- Keep provider credentials on the server. Payment adapters verify provider events, match account, operation, amount, and currency, and reconcile uncertain outcomes. A browser redirect or request timeout is not proof of payment success or failure. [Stripe webhooks](https://docs.stripe.com/webhooks) can arrive repeatedly and out of order.
- Generated pages provide bounded lists, loading/empty/error states, accessible forms, and escaped user content. Uploads enforce the language's default or explicitly overridden type/size limits and the existing authorization rules; partial uploads do not create usable attachments. When a decision depends on file content, retain that version as an immutable object rather than an overwriteable URL. High-volume data has explicit retention and quotas.
- Declare model lifetimes once with `retain Model until=expr`. Owner-runtime expiry includes archived and locked evidence independently of user CRUD, permitting only expired whole-record disposal. Keep child lifetimes compatible, prevent resurrection, enforce references and report physical erasure delays. Expiry must also dispose sensitive local history/receipt/outbox copies while preserving safe replay identity; file garbage collection alone is insufficient.
- Declare destructive schema evolution in real source with top-level `migration Owner from="snapshot-id"`. Pin the exact compiler-recorded predecessor and derive the desired schema from current declarations; do not copy schemas, author SQL/manifests or infer renames. Reuse typed before/desired-row mapping for backfills, preserving locks, references, file identities, retention and historical attribution. Automatic compatibility is conditional, including for defaulted fields and indexes. Maintenance validates complete state and old work contracts before activation; unknown baselines or unsupported transfers block installation. Migrations are never business UI/MCP operations. [DESIGN §11](DESIGN.md#111-schema-evolution-boundary-and-versions) defines the notation, declaration boundary and limits.
- Person selection reuses an explicitly authorized candidate source and canonical read shared by browser/MCP. Display only readable names/work disambiguators and full identity; never infer an auth directory or private HR/email access. Final operations recheck current eligibility, and retained user attribution never changes with a name or grant. [DESIGN §9](DESIGN.md#9-browser-presentation) defines this existing-query/form contract.
- Reuse canonical owner operation schemas for heterogeneous delegated forms through finite typed `action(...)` references and the existing `form`. Protected record bindings, current permissions, versions and input validation remain enforced. Remote references require explicit source/identity mappings; source statuses and required authorized instructions must accompany work projections. Invocation success is distinct from business completion. No editable JSON, string dispatch, copied signatures or generic `perform` operation may substitute for typed owner forms.
- Use provisioned Cloudflare bindings for managed services; workerd alone does not supply those services. Cross-app connections and vendor adapters expose a small declared capability, with endpoint/configuration supplied by deployment. App names must never cause the compiler to invent a contract or behavior.

Completion requires the app's stated workflows and failure outcomes to work, including the consequential concurrent or retried operation described in its requirements. This is a behavioral requirement, not a mandate for extra verification frameworks.

## Chosen v1 design

[DESIGN.md](DESIGN.md) is the concrete language/runtime contract for these requirements. It resolves the earlier draft notation rather than preserving ambiguous shorthand. There is no scenario-count or line-count limit.

Each package has one Given for data, policies, contracts, invariants, and derived values; one When for canonical CRUD, scenarios, and typed handlers; one Then for presentation. Shared context is declared once. Notifications are typed external effects from business operations or handlers, using the same durable delivery mechanism as other integrations.

Descriptions use `#` globally; `##` is a code comment. Scenario parameters are typed. Lowercase `do` introduces their execution body, preserving ordered guards and effects; uppercase package `Then` declares presentation, and attached `examples` supplies test-only expectations. Model identifiers are types/collections, while record variables name instances. Statements use newlines or semicolons; indentation defines blocks with one space per level; tabs are errors. Undefined helpers and prose effects are errors.

`policy` grants readable rows/fields, and operation `by` grants business actions. Explicit leaf selectors on singular embedded values grant only those leaves and necessary nullable traversal; never container/sibling identity or another record through a relationship. Derived values require their own grant and readable dependencies; partial projections are not reference authority. `on` identifies trusted handlers and CRUD hooks, which are not independent MCP tools. Invariants and declarative locks apply across every write path. Use `create` and `set` for record creation/changes and typed snapshots; automatic audit history and one `lock` rule replace overlapping snapshot/freeze/immutable forms. CRUD deletion defaults to archival; explicit removal is checked against references and locks. One optional owning CRUD `expose` allowlist limits public UI/MCP/routes without disabling canonical internal execution, introducing alternate CRUD or requiring a presentation wrapper. Declared expiry is the narrow whole-record lifetime exception to locked removal, with the owner, reference and replay contract in DESIGN §7.1; it supplies no user deletion permission.

A mutation is atomic at one inferred storage owner. D1 is the default, using the revision-fenced commit contract in DESIGN §7; a model may select a Durable Object authority inherited by its children. Cross-owner work uses persisted events and pending state. Versions, replay receipts, outbox delivery, and scheduling bookkeeping belong to the runtime, without repeated app declarations. Named implementation checks do not establish representative production contention or latency; those remain separate qualification claims.

The generated UI and MCP share one operation registry and the same permissions, validation, version checks, and business rules. The entire pinned component catalog, field/result scopes, routes, forms, wire schemas, and source restrictions are defined in DESIGN.md and docs/design/UI-COMPONENTS.md. [Reference examples](../../examples) illustrate these choices; reference and draft qualification is recorded at exact source/workflow scope; neither universal compilation nor complete component delivery is implied by their existence.

## Draft semantics and target boundary

The language has one meaning for each expression and operation: lexical bindings precede enum expectation, signature defaults evaluate left to right, numeric operations/builtins have finite checked signatures, and overlapping BDD fixture selectors are rejected. Versions advance once per accepted row-write transaction; ordinary bindings retain admission versions while hook-after values expose reserved resulting versions. Authored `require` always rejects, including trusted handlers. Policy decisions use bounded owner authority without recursively filtering their grant tables; user queries and outputs still enforce readable dependencies.

Recurring D1 work admits independent team/app occurrences; root recurrence uses record-bound scheduling until authoritative fanout is specified. Typed provider file results use canonical receiving-app finalization and narrow verified provenance. These are language/runtime contracts, not new per-app setup or implemented infrastructure.

Frontend defaults include explicit-zone datetime input with DST ambiguity validation, finite typed filters and permission-aware instance labels. Optional page `poll` performs authorized GET rereads, never background business mutations. Preference-dependent ordering uses one default and meaningful enum exceptions in the existing collection `order` slot. Common behavior is specified once; apps do not repeat control rules or component markup.

Handwritten JavaScript examples follow [DESIGN §13](DESIGN.md#13-desired-javascript-draft-target): one metadata convention, owning operation handlers and imported shared UI components. Can targets JavaScript directly. The Rust tool shares language analysis across compile/check/lint/format/editor diagnostics; its delivered paths and missing coverage are recorded in the completion record. Proposed imports, implementation omissions, unsupported language contracts and unfinished app workflows must be identified separately. No syntax check or consultation establishes executable app completeness or optimal performance.
