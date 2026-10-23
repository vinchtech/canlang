/** Saved scenario disclosure. Compiler supplies the complete checked return
 * closure; the native host reports only actually evaluated private bindings.
 * Capture is available only during invoke, never from a request envelope.
 * This version supports scalar Values profiles, declared scalar fields, reserved row IDs and
 * explicitly checked admitted intrinsics (operation id/primitive input/original ref version).
 * Changed File fields and stored File[] child arguments require genuine live
 * capture, exact owning occurrences and current physical checks.
 * Owning stored contracts support whole-field dependencies. Singular newly
 * created model results use actual owner rows and surviving final inserts.
 * Other nominal/container/File results, Delivery, query influence and
 * absent-reference claims require their defining joins. Empty reads prove none of
 * those facts. Every site is scoped by its checked source return/digest/module.
 */
import type { ArtifactModel, BoundCapabilityRequest, CanonicalInputDef, CanonicalModelDescriptor, CanonicalOperationDescriptor, CanonicalValueTypes, CanTypeId, ClosedInputs, DeliveryRef, DomainWrite, FrameworkFilePayloadOrigin, InvocationRef, ModelName, OutboxIntent, ProjectedRecord, RecordId,
  Receipt, FinalizedFileObservation, FinalizedFileReceiver, RetainedFinalizedFile, ScenarioReceiptFileAssignment, ScenarioReceiptAssociation, ScenarioReceiptIntrinsicDependency, ScenarioReceiptQueryPlan, ScenarioReceiptQueryObservation, ScenarioResultDisclosurePlan, StoragePort, StoredRow } from '@canlang/contracts';
import { addMoney, addDuration, add_days, app_url, canonicalLocale, int64, sum, compareDate, date_year, decodeValue, encodeValue, format, formatMessage, local_date, local_instant, makeDatetime, makeMessageDescriptor, money, multiplyMoney, parseTypeId, printTypeId, subtractMoney, sumMoney, validateValue, makeDeliveryRef, makeRecordRef, isDeliveryRef, isUserRef, type DateValue, type DatetimeValue, type MoneyValue, type UserRef, type NormalizedSchema } from '@canlang/values';
import { StateError } from '../errors.js';
import { isAuthoredRequireFailure } from '../effects/guards.js';
import { deepFreeze, getDataPath } from '../internal/own-data.js';
import { buildPolicyTable, evalPredicateForRow, type ByContext, type PolicyTable } from '../policy/grants.js';
import { evaluateBy, hasRole, type MembershipReader } from '../policy/roles.js';
import { checkedMembershipFact, checkedAuthoritySnapshot, observeRowGrantAuthority } from '../policy/membership-facts.js';
import { queryRecordsObserved, orderSourceReadRecords, projectSavedRecordForViewer, projectCurrentRecordForViewerPolicy, projectSourceRowFields,
  type ObservedQueryResult } from '../query/engine.js';
import { captureSourceReadPolicies, projectInstalledSourceRowAndAncestors, type ViewerSourceReadPolicy } from '../query/source-policy.js';
import { MAX_MEMBERSHIP_SNAPSHOT_USERS, type Membership, type MembershipSnapshot, type ResolvedIdentity } from '@canlang/contracts';
import { admitOwnerStageCall, bindOwnerStageFileInputs, type AdmittedCall } from './admission.js';
import { assertScenarioReceiptExecution, scenarioReceiptMemberships, type ExecutionEffects } from './invoke.js';
import { beginOwnerMutation, type OwnerMutationInput, type OwnerMutationReadView,
  type OwnerMutationSession, type MutationWritesResult } from '../mutation/pipeline.js';
import { ownerMutationBusinessWrites } from '../mutation/source-finalization.js';
import type { GeneratedOperationDef, OperationRegistry } from './registry.js';
import { stableStringify, hashInputs } from './replay.js';
import type { SystemCommandContext, SystemStaging } from '../ports/system.js';
import { stageAuthoredDelivery, type AuthoredSkippedDelivery } from '../receipt/authored-delivery.js';
import { RECEIPT_ASSOCIATION_MODEL, RECEIPT_MODEL, readReceiptRow } from '../receipt/tables.js';
import { stageGeneratedCrudOwnerCall } from '../mutation/crud.js';
import { generatedCallInputDeclarations, isGeneratedOperationDef } from './registry.js';
import { checkQueries, checkQueryProjection, disclosureType, checkQueryInventory, projectReadQueryProjectionWire, queryProjectionWire, checkSavedQueries, savedQueriesReadable, returnQueryIds } from './scenario-query-plan.js';
import { checkScenarioReceiptMembershipSites, type ScenarioReceiptMembershipSite } from './scenario-membership-plan.js';
export type { ScenarioReceiptMembershipSite } from './scenario-membership-plan.js';
import { readLiveScenarioFile, checkRetainedScenarioFile, scenarioFileField, scenarioFileWireRefs, type ScenarioFileFieldProfile } from './scenario-file-assignment.js';
import { storedNominalType, storedNominalField, storedNominalWire, storedNominalFileRefs, savedNominalWire, type StoredNominalFieldProfile } from './scenario-stored-value.js';
import { storedReferenceField, storedReferenceWire, type StoredReferenceFieldProfile } from './scenario-stored-reference.js';
import { bindScenarioQuerySelection, scenarioQuerySelectionWire, type ScenarioQuerySelectionMetadata, type ScenarioQuerySelectionProfile } from './scenario-query-selection.js';
import { bindScenarioQueryAny, checkDirectPredicateCall, checkSavedScenarioQueryAny, type ScenarioQueryAnyMetadata, type ScenarioQueryAnyProfile } from './scenario-query-any.js';
import { bindScenarioNarrowedFields, scenarioNarrowedFieldControls, type ScenarioNarrowedFieldBinding } from './scenario-narrowed-field.js';
import { FenceConflictError } from '../storage/port.js';
import { evaluateInstalledReadPredicate, type InstalledSourceQueryPredicate } from '../receipt/read-policy-membership.js';
import { bindFileReferenceProfile, fileReferenceOccurrences, type FileReferenceProfile } from '../ports/file-reference-profile.js';
import { bindModelLexicalSnapshotProfile, modelLexicalSnapshotOccurrences,
  type ModelLexicalSnapshotProfile } from '../ports/model-lexical-snapshot.js';

const MAX_ITEMS = 200;
const invalid = (message: string): never => { throw new StateError('validation', `Saved scenario: ${message}`); };

/** Own JSON data only: no accessors, prototypes, aliasing, cycles or unbounded trees. */
function dataCopy<T>(value: T, decodedValues = false, maximum=20_000): T {
  let nodes = 0;
  const seen = new Set<object>();
  const copy = (part: unknown, depth: number): unknown => {
    if (++nodes > maximum || depth > 32) return invalid('data exceeds its finite budget.');
    if (part === null || typeof part === 'string' || typeof part === 'boolean') return part;
    if (decodedValues && typeof part === 'bigint') return part;
    if (typeof part === 'number' && Number.isFinite(part)) return part;
    if (typeof part !== 'object' || part === null || seen.has(part) ||
        (Array.isArray(part) ? Object.getPrototypeOf(part) !== Array.prototype : ![Object.prototype, null].includes(Object.getPrototypeOf(part)))) {
      return invalid('own JSON data is required.');
    }
    seen.add(part);
    const out: unknown[] | Record<string, unknown> = Array.isArray(part) ? [] : {};
    for (const key of Reflect.ownKeys(part)) {
      if (Array.isArray(part) && key === 'length') continue;
      const member = Object.getOwnPropertyDescriptor(part, key);
      if (typeof key !== 'string' || member === undefined || !('value' in member) || !member.enumerable ||
          (Array.isArray(part) && !/^(0|[1-9]\d*)$/.test(key))) return invalid('own enumerable data is required.');
      Object.defineProperty(out, key, { value: copy(member.value, depth + 1), enumerable: true, writable: true, configurable: true });
    }
    if (Array.isArray(part) && Object.keys(out).length !== part.length) return invalid('sparse arrays are unsupported.');
    seen.delete(part); return out;
  };
  return copy(value, 0) as T;
}

function object(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value)) ||
      Reflect.ownKeys(value).length !== keys.length || keys.some(key => {
        const member = Object.getOwnPropertyDescriptor(value, key);
        return member === undefined || !('value' in member) || !member.enumerable;
      })) return invalid('closed own data shape required.');
  return value as Record<string, unknown>;
}
function text(value: unknown): string {
  return typeof value === 'string' && value.length > 0 ? value : invalid('nonempty identity required.');
}
function list(value: unknown): unknown[] {
  return Array.isArray(value) && value.length <= MAX_ITEMS ? value : invalid('bounded array required.');
}
function paths(value: unknown): string[] {
  const fields = list(value).map(text);
  if (new Set(fields).size !== fields.length || fields.some(field => field.split('.').some(part => part === ''))) {
    return invalid('unique field paths required.');
  }
  return fields;
}
function scalarType(type: unknown): CanTypeId {
  if (typeof type !== 'string') return invalid('declared scalar type required.');
  if (type === 'void') return type as CanTypeId;
  try {
    const parsed = parseTypeId(type);
    if (printTypeId(parsed) !== type || parsed.requiredArray ||
        !(parsed.base.kind === 'enum' || /^(int|datetime|text|email|timezone|bool|decimal|money|date|duration|currency|user)(\[\])?\??$/.test(type))) {
      return invalid(`unsupported disclosure type ${JSON.stringify(type)}; defining composite/lifetime join required.`);
    }
  } catch (error) {
    if (error instanceof StateError) throw error;
    return invalid('invalid scalar type.');
  }
  return type as CanTypeId;
}
/** Only dependency sites may name an owning stored contract. Results,
 * intrinsics, query influence and changed-record inventories stay scalar. */
function dependencyType(type: unknown): CanTypeId {
  if (type === 'file[]') return type as CanTypeId;
  try { return scalarType(type); }
  catch { return storedNominalType(type); }
}
function savedDependencyWire(type: CanTypeId, wire: unknown): void {
  if (type === 'file[]') { savedFileRefs(type, wire); return; }
  try { scalarType(type); }
  catch { savedNominalWire(type, wire); return; }
  scalarWire(type, wire);
}
function dependencyObservedWire(dependency: ScenarioResultDisclosurePlan['returns'][number]['dependencies'][number], row: StoredRow): unknown {
  if (dependency.field === 'id' && dependency.type === 'text') return row.id;
  // Only a nominal, singular parent dependency reads containment metadata.
  // The privately bound profile still proves the actual declaration later.
  const type = parseTypeId(dependency.type);
  if (dependency.field === 'parent' && type.base.kind === 'nominal' && !type.array && !type.nullable) {
    const parent = object(row.parent, ['model', 'id']);
    if (parent['model'] !== type.base.path) return invalid('saved parent differs from its declared containment.');
    return { id: text(parent['id']) };
  }
  return getDataPath(row.data, dependency.field);
}
function scalarWire(type: CanTypeId, value: unknown): void {
  if (type === 'void') { if (value !== null) invalid('void receipt result must be null.'); return; }
  try { decodeValue(type, value); } catch { invalid(`invalid saved ${type} wire value.`); }
}
function origin(value: unknown): void {
  const source = object(value, ['path', 'sha256', 'module']);
  text(source['path']); text(source['module']);
  if (typeof source['sha256'] !== 'string' || !/^[a-f0-9]{64}$/.test(source['sha256'])) return invalid('exact source digest required.');
}

export interface EventDecisionSite {
  readonly id: string;
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly node: { readonly start: number; readonly end: number; readonly kind: number };
  readonly statement: { readonly start: number; readonly end: number; readonly kind: number };
}
export interface EventDecisionQuerySite {
  readonly id: string;
  readonly decision: 'if' | 'when';
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly callSite: EventDecisionSite['node'];
  readonly aliasSite: EventDecisionSite['node'];
  readonly predicateSite: EventDecisionSite['node'];
  readonly model: 'maintain.Cancellation' | 'employee.Employee';
  readonly domainKind: 'event-child' | 'tenant-root';
  readonly ownerPath: readonly string[];
  readonly deriveChain: readonly { readonly source: ScenarioResultDisclosurePlan['source'];
    readonly callSite: EventDecisionSite['node']; readonly derive: string }[];
}
export interface EventDecisionPlan {
  readonly version: 1;
  readonly owner: 'maintain.remind';
  readonly event: 'maintain.Reminder';
  readonly rowField: 'inspection';
  readonly rowModel: 'maintain.Inspection';
  readonly revisionField: 'revision';
  readonly letSite: EventDecisionSite;
  readonly ifSite: EventDecisionSite;
  readonly whenSite: EventDecisionSite;
  readonly sendSite: EventDecisionSite;
  readonly setSite: EventDecisionSite & { readonly target: 'eventTerm'; readonly field: 'reminded_at'; readonly value: 'now' };
  readonly querySites: readonly EventDecisionQuerySite[];
  readonly roleSites: readonly { readonly id: string; readonly decision: 'if' | 'when';
    readonly source: ScenarioResultDisclosurePlan['source']; readonly callSite: EventDecisionSite['node'];
    readonly role: 'maintain.technician'; readonly deriveChain: EventDecisionQuerySite['deriveChain'] }[];
}
/** The venue observer stages one guarded Rooms confirmation for the single
 * Change row selected by the provider source. */
export interface ObserveVenueQuerySite {
  readonly id: string;
  readonly stage: 'venueScan';
  readonly model: 'events.Change';
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly queryNode: EventDecisionSite['node'];
  readonly callSite: EventDecisionSite['node'];
  readonly aliasSite: EventDecisionSite['node'];
  readonly predicateSite: EventDecisionSite['node'];
  readonly selectionSite: EventDecisionSite['node'];
  readonly domainKind: 'tenant-root';
  readonly ownerPath: readonly string[];
  readonly order: readonly unknown[];
  readonly deriveChain: readonly unknown[];
}
export interface ObserveVenueDecisionPlan {
  readonly version: 1;
  readonly owner: 'events.observe_venue';
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly sites: { readonly for: EventDecisionSite & { readonly model: 'events.Change' };
    readonly send: EventDecisionSite };
  readonly querySites: readonly ObserveVenueQuerySite[];
  readonly sendRule: { readonly rule: string; readonly source: ScenarioResultDisclosurePlan['source'];
    readonly node: EventDecisionSite['node']; readonly statement: EventDecisionSite['statement'] };
}
/** Closed renewal/follow-up owner profiles; the existing transport field stays stable. */
export interface SuccessRenewalDecisionPlan {
  readonly version: 1;
  readonly owner: 'success.renewal_due' | 'success.remind';
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly sites: { readonly require: EventDecisionSite; readonly if: EventDecisionSite;
    readonly send: EventDecisionSite; readonly create: EventDecisionSite };
  readonly sendRule: { readonly rule: string; readonly source: ScenarioResultDisclosurePlan['source'];
    readonly node: EventDecisionSite['node']; readonly statement: EventDecisionSite['statement'] };
}
function checkObserveVenueDecisionPlan(value: unknown, transport: unknown): ObserveVenueDecisionPlan {
  const raw = object(value, ['version', 'owner', 'source', 'sites', 'querySites', 'sendRule']);
  origin(raw['source']); origin(transport);
  const source = raw['source'] as ScenarioResultDisclosurePlan['source'];
  const carrier = transport as ScenarioResultDisclosurePlan['source'];
  if (raw['version'] !== 1 || raw['owner'] !== 'events.observe_venue' || source.module !== 'events' ||
      source.path !== carrier.path || source.sha256 !== carrier.sha256) {
    return invalid('observe decision needs its original venue source.');
  }
  const span = (value: unknown): void => {
    const item = object(value, ['start', 'end', 'kind']);
    if (!Number.isSafeInteger(item['start']) || !Number.isSafeInteger(item['end']) ||
        (item['start'] as number) < 0 || (item['end'] as number) <= (item['start'] as number) ||
        !Number.isSafeInteger(item['kind']) || (item['kind'] as number) < 0) {
      return invalid('observe decision needs nonempty original source intervals.');
    }
  };
  const sites = object(raw['sites'], ['for', 'send']);
  const ids = new Set<string>();
  const site = (value: unknown, extra: readonly string[] = []): EventDecisionSite => {
    const item = object(value, ['id', 'source', 'node', 'statement', ...extra]);
    const id = text(item['id']); origin(item['source']); span(item['node']); span(item['statement']);
    const node = item['node'] as EventDecisionSite['node'];
    const statement = item['statement'] as EventDecisionSite['statement'];
    if (!/^[a-f0-9]{64}$/.test(id) || ids.has(id) ||
        stableStringify(item['source']) !== stableStringify(source) ||
        node.start < statement.start || node.end > statement.end) {
      return invalid('observe decision site differs from its checked source.');
    }
    ids.add(id); return item as unknown as EventDecisionSite;
  };
  const scanned = site(sites['for'], ['model']);
  if ((sites['for'] as { readonly model: unknown }).model !== 'events.Change') {
    return invalid('observe decision scan needs its original Change target.');
  }
  const send = site(sites['send']);
  if (send.statement.start < scanned.statement.start || send.statement.end > scanned.statement.end) {
    return invalid('observe SEND must stage inside its original venue scan.');
  }
  const scanSites = list(raw['querySites']);
  if (scanSites.length !== 1) {
    return invalid('observe decision needs its single checked Change scan.');
  }
  const scan = object(scanSites[0], ['id', 'stage', 'model', 'source', 'queryNode', 'callSite',
    'aliasSite', 'predicateSite', 'selectionSite', 'domainKind', 'ownerPath', 'order', 'deriveChain']);
  const scanId = text(scan['id']);
  origin(scan['source']);
  span(scan['queryNode']); span(scan['callSite']); span(scan['aliasSite']);
  span(scan['predicateSite']); span(scan['selectionSite']);
  const scanQuery = scan['queryNode'] as EventDecisionSite['node'];
  const scanCall = scan['callSite'] as EventDecisionSite['node'];
  const scanAlias = scan['aliasSite'] as EventDecisionSite['node'];
  const scanPredicate = scan['predicateSite'] as EventDecisionSite['node'];
  const scanSelection = scan['selectionSite'] as EventDecisionSite['node'];
  if (!/^[a-f0-9]{64}$/.test(scanId) || ids.has(scanId) ||
      scan['stage'] !== 'venueScan' || scan['model'] !== 'events.Change' ||
      stableStringify(scan['source']) !== stableStringify(source) ||
      scan['domainKind'] !== 'tenant-root' ||
      list(scan['ownerPath']).length !== 0 ||
      list(scan['order']).length !== 0 ||
      list(scan['deriveChain']).length !== 0 ||
      scanQuery.start < scanned.node.start || scanQuery.end > scanned.node.end ||
      scanPredicate.start < scanned.node.start || scanPredicate.end > scanned.node.end ||
      scanCall.start !== scanned.statement.start || scanCall.end !== scanned.statement.end ||
      scanAlias.start !== scanned.statement.start || scanAlias.end !== scanned.statement.end ||
      scanSelection.start !== scanned.statement.start || scanSelection.end !== scanned.statement.end) {
    return invalid('observe scan differs from its exact Change source site.');
  }
  ids.add(scanId);
  const rule = object(raw['sendRule'], ['rule', 'source', 'node', 'statement']);
  text(rule['rule']); origin(rule['source']); span(rule['node']); span(rule['statement']);
  if (stableStringify(rule['source']) !== stableStringify(source) ||
      stableStringify(rule['node']) !== stableStringify(send.node) ||
      stableStringify(rule['statement']) !== stableStringify(send.statement)) {
    return invalid('observe SEND lacks its original guarded source occurrence.');
  }
  return deepFreeze(raw) as unknown as ObserveVenueDecisionPlan;
}
function checkSuccessRenewalDecisionPlan(value: unknown, transport: unknown): SuccessRenewalDecisionPlan {
  const raw = object(value, ['version', 'owner', 'source', 'sites', 'sendRule']);
  origin(raw['source']); origin(transport);
  const source = raw['source'] as ScenarioResultDisclosurePlan['source'];
  const carrier = transport as ScenarioResultDisclosurePlan['source'];
  if (raw['version'] !== 1 || (raw['owner'] !== 'success.renewal_due' && raw['owner'] !== 'success.remind') || source.module !== 'success' ||
      source.path !== carrier.path || source.sha256 !== carrier.sha256) {
    return invalid('renewal decision needs its original success source.');
  }
  const span = (value: unknown): void => {
    const item = object(value, ['start', 'end', 'kind']);
    if (!Number.isSafeInteger(item['start']) || !Number.isSafeInteger(item['end']) ||
        (item['start'] as number) < 0 || (item['end'] as number) <= (item['start'] as number) ||
        !Number.isSafeInteger(item['kind']) || (item['kind'] as number) < 0) {
      return invalid('renewal decision needs nonempty original source intervals.');
    }
  };
  const sites = object(raw['sites'], ['require', 'if', 'send', 'create']);
  const ids = new Set<string>();
  const site = (value: unknown): EventDecisionSite => {
    const item = object(value, ['id', 'source', 'node', 'statement']);
    const id = text(item['id']); origin(item['source']); span(item['node']); span(item['statement']);
    const node = item['node'] as EventDecisionSite['node'];
    const statement = item['statement'] as EventDecisionSite['statement'];
    if (!/^[a-f0-9]{64}$/.test(id) || ids.has(id) ||
        stableStringify(item['source']) !== stableStringify(source) ||
        node.start < statement.start || node.end > statement.end) {
      return invalid('renewal decision site differs from its checked source.');
    }
    ids.add(id); return item as unknown as EventDecisionSite;
  };
  const required = site(sites['require']);
  const admitted = site(sites['if']);
  const send = site(sites['send']);
  const create = site(sites['create']);
  if (admitted.statement.start < required.statement.end ||
      send.statement.start < admitted.statement.start || send.statement.end > admitted.statement.end ||
      create.statement.start < admitted.statement.start || create.statement.end > admitted.statement.end) {
    return invalid('renewal SEND and Notice must stage inside their exact renewal IF after its Require.');
  }
  const rule = object(raw['sendRule'], ['rule', 'source', 'node', 'statement']);
  text(rule['rule']); origin(rule['source']);
  const ruleNode = object(rule['node'], ['start', 'end']);
  const ruleStatement = object(rule['statement'], ['start', 'end']);
  if (stableStringify(rule['source']) !== stableStringify(source) ||
      ruleNode['start'] !== send.node.start || ruleNode['end'] !== send.node.end ||
      ruleStatement['start'] !== send.statement.start || ruleStatement['end'] !== send.statement.end) {
    return invalid('renewal SEND lacks its original guarded source occurrence.');
  }
  return deepFreeze(raw) as unknown as SuccessRenewalDecisionPlan;
}
/** The venue scan lease issues one owner-domain Change query for the exact
 * checked source scan. The lease honors exactly one tagged query at the
 * original serial stage; any untagged, second, or cross-model read stays
 * refused by the general receipt-aware bar. Cloudflare must release the
 * lease when the due handler body settles. */
export async function prepareObserveVenueScanQuery(call: AdmittedCall, store: StoragePort, input: {
  readonly original: ObserveVenueDecisionPlan; readonly checked: ObserveVenueDecisionPlan;
  readonly source: string;
}): Promise<{
  readonly siteId: string;
  readonly query: () => Promise<readonly StoredRow[]>;
  readonly release: () => void;
}> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  const profile = state.bound.observeVenueDecision;
  if (profile === undefined || owner === undefined || owner.session === null || owner.stage !== 0 ||
      owner.busy || owner.activeOwnerDecision !== null || state.pending !== 0 || state.returnId !== null ||
      owner.executingCall !== call || owner.callGuards.length >= MAX_ITEMS ||
      typeof input.source !== 'string' || input.source === '') {
    return invalid('Observe venue scan needs its unique active initial owner stage.');
  }
  const original = checkObserveVenueDecisionPlan(dataCopy(input.original), state.bound.plan.source);
  const checked = checkObserveVenueDecisionPlan(dataCopy(input.checked), state.bound.plan.source);
  if (stableStringify(original) !== stableStringify(checked) ||
      stableStringify(original) !== stableStringify(profile)) {
    return invalid('Observe venue scan differs from its independently checked source.');
  }
  const admittedInputs = call.inputs as unknown;
  const admittedValue = typeof admittedInputs === 'object' && admittedInputs !== null
    ? (admittedInputs as Record<string, unknown>).value : undefined;
  const admittedSource = typeof admittedValue === 'object' && admittedValue !== null
    ? (admittedValue as Record<string, unknown>).source : undefined;
  if (typeof admittedSource !== 'string' || admittedSource === '' || admittedSource !== input.source) {
    return invalid('Observe venue scan source differs from its admitted provider event.');
  }
  if (!Number.isSafeInteger(owner.maxRows) || owner.maxRows <= 0 || owner.maxRows > MAX_ITEMS) {
    return invalid('Observe venue scan needs its bounded owner query limit.');
  }
  const site = checked.querySites[0];
  if (site === undefined) return invalid('Observe venue scan lacks its checked source site.');
  const sourceText = input.source;
  const lease: OwnerDecisionLease = { call, owner: profile.owner, staged: 0, queryIndex: 0,
    stagedIds: [], stages: Object.freeze([]), queries: Object.freeze([
      { id: site.id, stage: 0, model: 'events.Change' as ModelName }]) };
  const healthy = () => {
    capture(call, store); ownerHealthy(owner);
    if (owner.executingCall !== call || owner.activeOwnerDecision !== lease || owner.busy ||
        state.pending !== 0 || state.returnId !== null) {
      return invalid('Observe venue scan crossed its original serial owner stage.');
    }
  };
  let domain: readonly StoredRow[] | undefined;
  let released = false;
  const query = async (): Promise<readonly StoredRow[]> => {
    if (released || owner.activeOwnerDecision !== null) {
      return invalid('Observe venue scan lease is closed or another owner decision is active.');
    }
    owner.activeOwnerDecision = lease;
    try {
      healthy();
      claimOwnerDecisionQuery(owner, lease, site.id, 'events.Change' as ModelName, undefined);
      if (domain === undefined) {
        const scanned = await ownerOperation(owner, () => owner.session!.views.final.query({
          model: 'events.Change' as ModelName, authority: 'owner', archived: 'exclude',
          order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows }));
        if (scanned.length >= owner.maxRows ||
            scanned.some(row => row.archivedAt !== null || row.parent?.model !== 'events.Event')) {
          return invalid('Observe venue scan exceeds or differs from its complete owner domain.');
        }
        domain = Object.freeze(scanned.filter(row => row.data['source'] === sourceText));
      }
      healthy(); return domain;
    } finally {
      if (owner.activeOwnerDecision === lease) owner.activeOwnerDecision = null;
    }
  };
  return Object.freeze({ siteId: site.id, query, release: () => {
    released = true;
    if (owner.activeOwnerDecision === lease) owner.activeOwnerDecision = null;
  } });
}
/** The original overdue event is a private Invoice decision over its complete
 * balance child domains, followed by one guarded outbound Mail SEND. */
export interface InvoiceOverdueDecisionPlan {
  readonly version: 1;
  readonly owner: 'invoice.overdue';
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly event: { readonly name: 'invoice.Overdue'; readonly modelField: 'invoice';
    readonly model: 'invoice.Invoice'; readonly revisionField: 'revision' };
  readonly sites: { readonly header: EventDecisionSite; readonly send: EventDecisionSite };
  readonly sendRule: { readonly rule: string; readonly source: ScenarioResultDisclosurePlan['source'];
    readonly node: EventDecisionSite['node']; readonly statement: EventDecisionSite['statement'] };
}
function checkInvoiceOverdueDecisionPlan(value: unknown, transport: unknown): InvoiceOverdueDecisionPlan {
  const raw = object(value, ['version', 'owner', 'source', 'event', 'sites', 'sendRule']);
  origin(raw['source']); origin(transport);
  const source = raw['source'] as ScenarioResultDisclosurePlan['source'];
  const carrier = transport as ScenarioResultDisclosurePlan['source'];
  if (raw['version'] !== 1 || raw['owner'] !== 'invoice.overdue' || source.module !== 'invoice' ||
      source.path !== carrier.path || source.sha256 !== carrier.sha256 ||
      stableStringify(object(raw['event'], ['name', 'modelField', 'model', 'revisionField'])) !==
        stableStringify({ name: 'invoice.Overdue', modelField: 'invoice', model: 'invoice.Invoice', revisionField: 'revision' })) {
    return invalid('overdue decision needs its original declared Invoice event and source.');
  }
  const span = (value: unknown): void => {
    const item = object(value, ['start', 'end', 'kind']);
    if (!Number.isSafeInteger(item['start']) || !Number.isSafeInteger(item['end']) ||
        (item['start'] as number) < 0 || (item['end'] as number) <= (item['start'] as number) ||
        !Number.isSafeInteger(item['kind']) || (item['kind'] as number) < 0) {
      return invalid('overdue decision needs nonempty original source intervals.');
    }
  };
  const sites = object(raw['sites'], ['header', 'send']);
  const ids = new Set<string>();
  const site = (value: unknown): EventDecisionSite => {
    const item = object(value, ['id', 'source', 'node', 'statement']);
    const id = text(item['id']); origin(item['source']); span(item['node']); span(item['statement']);
    const node = item['node'] as EventDecisionSite['node'];
    const statement = item['statement'] as EventDecisionSite['statement'];
    if (!/^[a-f0-9]{64}$/.test(id) || ids.has(id) ||
        stableStringify(item['source']) !== stableStringify(source) ||
        node.start < statement.start || node.end > statement.end) {
      return invalid('overdue decision site differs from its checked source.');
    }
    ids.add(id); return item as unknown as EventDecisionSite;
  };
  const header = site(sites['header']), send = site(sites['send']);
  if (send.statement.start < header.statement.end) {
    return invalid('overdue SEND must follow its original leading Require.');
  }
  const rule = object(raw['sendRule'], ['rule', 'source', 'node', 'statement']);
  text(rule['rule']); origin(rule['source']); span(rule['node']); span(rule['statement']);
  if (stableStringify(rule['source']) !== stableStringify(source) ||
      stableStringify(rule['node']) !== stableStringify(send.node) ||
      stableStringify(rule['statement']) !== stableStringify(send.statement)) {
    return invalid('overdue SEND lacks its original guarded source occurrence.');
  }
  return deepFreeze(raw) as unknown as InvoiceOverdueDecisionPlan;
}
function checkEventDecisionPlan(value: unknown, transport: unknown): EventDecisionPlan {
  const raw = object(value, ['version', 'owner', 'event', 'rowField', 'rowModel', 'revisionField',
    'letSite', 'ifSite', 'whenSite', 'sendSite', 'setSite', 'querySites', 'roleSites']);
  const receiptSource = object(transport, ['path', 'sha256', 'module']);
  if (raw['version'] !== 1 || raw['owner'] !== 'maintain.remind' || raw['event'] !== 'maintain.Reminder' ||
      raw['rowField'] !== 'inspection' || raw['rowModel'] !== 'maintain.Inspection' ||
      raw['revisionField'] !== 'revision') return invalid('event decision requires its exact Maintain handler and event fields.');
  const span = (value: unknown): void => {
    const node = object(value, ['start', 'end', 'kind']);
    if (!Number.isSafeInteger(node['start']) || !Number.isSafeInteger(node['end']) ||
        (node['start'] as number) < 0 || (node['end'] as number) <= (node['start'] as number)) {
      return invalid('event decision needs a nonempty original source interval.');
    }
    // Compiler AST kinds are sealed numeric syntax tags in the source map.
    if (!Number.isSafeInteger(node['kind']) || (node['kind'] as number) < 0) {
      return invalid('event decision needs its original syntax kind.');
    }
  };
  const ids = new Set<string>();
  const siteId = (value: unknown): void => {
    const id = text(value);
    if (!/^[a-f0-9]{64}$/.test(id) || ids.has(id)) return invalid('event decision needs unique checked source identities.');
    ids.add(id);
  };
  const site = (value: unknown, set = false): void => {
    const item = object(value, ['id', 'source', 'node', 'statement', ...(set ? ['target', 'field', 'value'] : [])]);
    siteId(item['id']); origin(item['source']); span(item['node']); span(item['statement']);
    const originalSource = object(item['source'], ['path', 'sha256', 'module']);
    if (originalSource['module'] !== 'maintain' ||
        originalSource['path'] !== receiptSource['path'] ||
        originalSource['sha256'] !== receiptSource['sha256']) {
      return invalid('event decision site differs from its owning source.');
    }
    if (set && (item['target'] !== 'eventTerm' || item['field'] !== 'reminded_at' || item['value'] !== 'now')) {
      return invalid('event decision SET requires its exact Inspection.reminded_at assignment.');
    }
  };
  for (const key of ['letSite', 'ifSite', 'whenSite', 'sendSite'] as const) site(raw[key]);
  site(raw['setSite'], true);
  const chain = (value: unknown): void => {
    const entries = list(value);
    if (entries.length === 0 || entries.length > 8) return invalid('event decision requires its bounded original derive chain.');
    for (const entry of entries) {
      const item = object(entry, ['source', 'callSite', 'derive']);
      origin(item['source']); span(item['callSite']); text(item['derive']);
    }
  };
  const queries = list(raw['querySites']);
  if (queries.length !== 4) return invalid('event decision needs both complete source query domains.');
  for (const [index, entry] of queries.entries()) {
    const item = object(entry, ['id', 'decision', 'source', 'callSite', 'aliasSite', 'predicateSite',
      'model', 'domainKind', 'ownerPath', 'deriveChain']);
    siteId(item['id']); origin(item['source']); span(item['callSite']); span(item['aliasSite']); span(item['predicateSite']);
    const decision = index < 2 ? 'if' : 'when';
    const cancellation = index % 2 === 0;
    if (item['decision'] !== decision || item['model'] !== (cancellation ? 'maintain.Cancellation' : 'employee.Employee') ||
        item['domainKind'] !== (cancellation ? 'event-child' : 'tenant-root') ||
        stableStringify(list(item['ownerPath'])) !== stableStringify(cancellation ? ['parent', 'parent'] : [])) {
      return invalid('event decision query differs from its ordered Cancellation/Employee source domains.');
    }
    chain(item['deriveChain']);
  }
  const roles = list(raw['roleSites']);
  if (roles.length !== 2) return invalid('event decision requires its two original technician role sites.');
  for (const [index, entry] of roles.entries()) {
    const item = object(entry, ['id', 'decision', 'source', 'callSite', 'role', 'deriveChain']);
    siteId(item['id']); origin(item['source']); span(item['callSite']); chain(item['deriveChain']);
    if (item['decision'] !== (index === 0 ? 'if' : 'when') || item['role'] !== 'maintain.technician') {
      return invalid('event decision role differs from its original technician call.');
    }
  }
  return deepFreeze(raw) as unknown as EventDecisionPlan;
}

export interface TermDecisionSite {
  readonly id: string;
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly node: EventDecisionSite['node'];
  readonly statement: EventDecisionSite['statement'];
}
export interface TermDecisionPlan {
  readonly version: 1;
  readonly owner: 'member_terms.term';
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly parameters: readonly [
    { readonly name: 'membership'; readonly model: 'member_terms.Membership'; readonly nullable: false },
    { readonly name: 'cycle'; readonly type: 'int' },
    { readonly name: 'capture'; readonly model: 'sales_attribution.Capture'; readonly nullable: true },
  ];
  readonly sites: {
    readonly header: readonly [TermDecisionSite, TermDecisionSite, TermDecisionSite];
    readonly captureIf: TermDecisionSite;
    readonly locationFirst: TermDecisionSite;
    readonly captureRequires: readonly [TermDecisionSite, TermDecisionSite];
    readonly renewalFirst: TermDecisionSite;
    readonly previousRequire: TermDecisionSite;
    readonly createIf: TermDecisionSite;
    readonly create: TermDecisionSite & { readonly model: 'member_terms.Renewal' };
    readonly schedule: TermDecisionSite & { readonly event: 'member_terms.RenewalDue' };
  };
  readonly membershipSite: TermDecisionSite;
  readonly querySites: readonly {
    readonly id: string;
    readonly stage: 'header' | 'capture' | 'renewal';
    readonly model: 'employee.Employee' | 'customer.CompanyRole' | 'sales_attribution.Capture' | 'member_terms.Renewal';
    readonly source: ScenarioResultDisclosurePlan['source'];
    readonly callSite: TermDecisionSite['node'];
    readonly aliasSite: TermDecisionSite['node'];
    readonly predicateSite: TermDecisionSite['node'];
    readonly domainKind: 'tenant-root' | 'contained-child';
    readonly ownerPath: readonly string[];
    readonly deriveChain: readonly { readonly source: ScenarioResultDisclosurePlan['source'];
      readonly callSite: TermDecisionSite['node']; readonly derive: string }[];
    readonly order: readonly string[];
  }[];
}
function checkTermDecisionPlan(value: unknown, transport: unknown): TermDecisionPlan {
  const raw = object(value, ['version', 'owner', 'source', 'parameters', 'sites', 'membershipSite', 'querySites']);
  origin(raw['source']); origin(transport);
  const source = raw['source'] as { path: string; sha256: string; module: string };
  const carrier = transport as { path: string; sha256: string; module: string };
  if (raw['version'] !== 1 || raw['owner'] !== 'member_terms.term' ||
      source.module !== 'member_terms' || source.path !== carrier.path || source.sha256 !== carrier.sha256) {
    return invalid('term decision requires its exact owning source.');
  }
  const parameters = list(raw['parameters']);
  if (parameters.length !== 3 ||
      stableStringify(parameters) !== stableStringify([
        { name: 'membership', model: 'member_terms.Membership', nullable: false },
        { name: 'cycle', type: 'int' },
        { name: 'capture', model: 'sales_attribution.Capture', nullable: true },
      ])) return invalid('term decision requires its exact three admitted inputs.');
  const checkedSpan = (value: unknown): void => {
    const span = object(value, ['start', 'end', 'kind']);
    if (!Number.isSafeInteger(span['start']) || !Number.isSafeInteger(span['end']) ||
        (span['start'] as number) < 0 || (span['end'] as number) <= (span['start'] as number) ||
        !Number.isSafeInteger(span['kind']) || (span['kind'] as number) < 0) {
      return invalid('term decision requires its nonempty original syntax interval.');
    }
  };
  const checkedSite = (value: unknown, own: boolean, extra: readonly string[] = []): void => {
    const site = object(value, ['id', 'source', 'node', 'statement', ...extra]);
    if (!/^[a-f0-9]{64}$/.test(text(site['id']))) return invalid('term decision requires a checked site identity.');
    origin(site['source']);
    if (own && stableStringify(site['source']) !== stableStringify(raw['source'])) {
      return invalid('term decision source site differs from its owning scenario.');
    }
    checkedSpan(site['node']); checkedSpan(site['statement']);
  };
  const sites = object(raw['sites'], ['header', 'captureIf', 'locationFirst', 'captureRequires',
    'renewalFirst', 'previousRequire', 'createIf', 'create', 'schedule']);
  const header = list(sites['header']), captureRequires = list(sites['captureRequires']);
  if (header.length !== 3 || captureRequires.length !== 2) return invalid('term decision requires every authored guard.');
  for (const site of [...header, ...captureRequires,
    ...['captureIf', 'locationFirst', 'renewalFirst', 'previousRequire', 'createIf'].map(key => sites[key])]) {
    checkedSite(site, true);
  }
  checkedSite(sites['create'], true, ['model']);
  if (object(sites['create'], ['id', 'source', 'node', 'statement', 'model'])['model'] !== 'member_terms.Renewal') {
    return invalid('term create must target its checked Renewal.');
  }
  checkedSite(sites['schedule'], true, ['event']);
  if (object(sites['schedule'], ['id', 'source', 'node', 'statement', 'event'])['event'] !== 'member_terms.RenewalDue') {
    return invalid('term schedule must target its checked RenewalDue event.');
  }
  checkedSite(raw['membershipSite'], true);
  const queries = list(raw['querySites']);
  const shapes = [
    { stage: 'header', model: 'employee.Employee', domainKind: 'tenant-root', ownerPath: [], order: [] },
    { stage: 'header', model: 'customer.CompanyRole', domainKind: 'contained-child', ownerPath: ['parent'], order: [] },
    { stage: 'capture', model: 'sales_attribution.Capture', domainKind: 'contained-child', ownerPath: ['parent'],
      order: ['-captured', 'id'] },
    { stage: 'renewal', model: 'member_terms.Renewal', domainKind: 'contained-child', ownerPath: [], order: ['id'] },
  ];
  if (queries.length !== shapes.length) return invalid('term decision requires its four complete owner domains.');
  for (const [index, value] of queries.entries()) {
    const query = object(value, ['id', 'stage', 'model', 'source', 'callSite', 'aliasSite', 'predicateSite',
      'domainKind', 'ownerPath', 'deriveChain', 'order']);
    if (!/^[a-f0-9]{64}$/.test(text(query['id']))) return invalid('term query requires its checked identity.');
    const shape = shapes[index]!;
    if (stableStringify({ stage: query['stage'], model: query['model'], domainKind: query['domainKind'],
      ownerPath: query['ownerPath'], order: query['order'] }) !==
        stableStringify(shape)) return invalid('term decision query differs from its original domain and order.');
    origin(query['source']); checkedSpan(query['callSite']); checkedSpan(query['aliasSite']); checkedSpan(query['predicateSite']);
    const chain = list(query['deriveChain']);
    if (chain.length > 8 || (index === 3 ? chain.length !== 0 : chain.length === 0)) {
      return invalid('term decision query needs its bounded original helper path.');
    }
    for (const step of chain) {
      const item = object(step, ['source', 'callSite', 'derive']);
      origin(item['source']); checkedSpan(item['callSite']); text(item['derive']);
    }
  }
  return deepFreeze(raw) as unknown as TermDecisionPlan;
}

export interface LeaveRequestDecisionPlan {
  readonly version: 1;
  readonly owner: 'leave.request';
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly sites: {
    readonly header: readonly [TermDecisionSite, TermDecisionSite, TermDecisionSite];
    readonly policyFirst: TermDecisionSite;
    readonly policyRequire: TermDecisionSite;
    readonly selectedDays: TermDecisionSite;
    readonly selectedRequire: TermDecisionSite;
    readonly requestCreate: TermDecisionSite & { readonly model: 'leave.Request' };
    readonly yearLoop: TermDecisionSite & { readonly limit: 10 };
    readonly allowanceFirst: TermDecisionSite;
    readonly allowanceRequire: TermDecisionSite;
    readonly portionCreate: TermDecisionSite & { readonly model: 'leave.Portion' };
  };
  readonly membershipSite: TermDecisionSite;
  readonly roleSite: TermDecisionSite;
  readonly querySites: readonly {
    readonly id: string;
    readonly stage: 'header' | 'body' | 'year';
    readonly model: ModelName;
    readonly source: ScenarioResultDisclosurePlan['source'];
    readonly callSite: TermDecisionSite['node'];
    readonly aliasSite: TermDecisionSite['node'];
    readonly predicateSite: TermDecisionSite['node'];
    readonly domainKind: 'team' | 'child';
    readonly ownerPath: readonly string[];
    readonly order: readonly string[];
    readonly deriveChain: readonly { readonly source: ScenarioResultDisclosurePlan['source'];
      readonly callSite: TermDecisionSite['node']; readonly derive: string }[];
  }[];
}
function checkLeaveRequestDecisionPlan(value: unknown, transport: unknown): LeaveRequestDecisionPlan {
  const raw = object(value, ['version', 'owner', 'source', 'sites', 'membershipSite', 'roleSite', 'querySites']);
  origin(raw['source']); origin(transport);
  const source = raw['source'] as { path: string; sha256: string; module: string };
  const carrier = transport as { path: string; sha256: string; module: string };
  if (raw['version'] !== 1 || raw['owner'] !== 'leave.request' || source.module !== 'leave' ||
      source.path !== carrier.path || source.sha256 !== carrier.sha256) {
    return invalid('leave request decision requires its exact owning source.');
  }
  const checkedSpan = (value: unknown): void => {
    const span = object(value, ['start', 'end', 'kind']);
    if (!Number.isSafeInteger(span['start']) || !Number.isSafeInteger(span['end']) ||
        (span['start'] as number) < 0 || (span['end'] as number) <= (span['start'] as number) ||
        !Number.isSafeInteger(span['kind']) || (span['kind'] as number) < 0) {
      return invalid('leave request decision requires a nonempty checked syntax interval.');
    }
  };
  const checkedSite = (value: unknown, extra: readonly string[] = []): void => {
    const site = object(value, ['id', 'source', 'node', 'statement', ...extra]);
    if (!/^[a-f0-9]{64}$/.test(text(site['id']))) return invalid('leave request decision needs a checked site identity.');
    origin(site['source']); checkedSpan(site['node']); checkedSpan(site['statement']);
    if (stableStringify(site['source']) !== stableStringify(raw['source'])) {
      return invalid('leave request site differs from its original source.');
    }
  };
  const sites = object(raw['sites'], ['header', 'policyFirst', 'policyRequire', 'selectedDays',
    'selectedRequire', 'requestCreate', 'yearLoop', 'allowanceFirst', 'allowanceRequire', 'portionCreate']);
  const header = list(sites['header']);
  if (header.length !== 3) return invalid('leave request requires its three original header guards.');
  for (const site of [...header, ...['policyFirst', 'policyRequire', 'selectedDays', 'selectedRequire',
    'allowanceFirst', 'allowanceRequire'].map(key => sites[key]), raw['membershipSite'], raw['roleSite']]) checkedSite(site);
  checkedSite(sites['requestCreate'], ['model']);
  checkedSite(sites['portionCreate'], ['model']);
  checkedSite(sites['yearLoop'], ['limit']);
  if ((sites['requestCreate'] as { model: unknown }).model !== 'leave.Request' ||
      (sites['portionCreate'] as { model: unknown }).model !== 'leave.Portion' ||
      (sites['yearLoop'] as { limit: unknown }).limit !== 10) {
    return invalid('leave request requires its exact bounded Request and Portion effects.');
  }
  const queries = list(raw['querySites']);
  const shapes = [
    { stage: 'header', model: 'employee.Employee', domainKind: 'team', ownerPath: [], order: [] },
    { stage: 'header', model: 'leave.Request', domainKind: 'child', ownerPath: ['calendar'], order: [] },
    { stage: 'header', model: 'leave.Day', domainKind: 'child', ownerPath: ['calendar'], order: [] },
    { stage: 'body', model: 'leave.Category', domainKind: 'child', ownerPath: ['calendar'], order: ['category.id'] },
    { stage: 'body', model: 'leave.Day', domainKind: 'child', ownerPath: ['calendar'], order: [] },
    { stage: 'year', model: 'leave.Allowance', domainKind: 'child', ownerPath: ['calendar', 'parent'], order: ['allowance.id'] },
  ];
  if (queries.length !== shapes.length) return invalid('leave request requires all six original collection sites.');
  for (const [index, value] of queries.entries()) {
    const query = object(value, ['id', 'stage', 'model', 'source', 'callSite', 'aliasSite', 'predicateSite',
      'domainKind', 'ownerPath', 'order', 'deriveChain']);
    if (!/^[a-f0-9]{64}$/.test(text(query['id'])) ||
        stableStringify({ stage: query['stage'], model: query['model'], domainKind: query['domainKind'],
          ownerPath: query['ownerPath'], order: query['order'] }) !== stableStringify(shapes[index])) {
      return invalid('leave request query differs from its original model, owner path or order.');
    }
    origin(query['source']); checkedSpan(query['callSite']); checkedSpan(query['aliasSite']); checkedSpan(query['predicateSite']);
    const chain = list(query['deriveChain']);
    if (chain.length !== (index === 0 ? 1 : 0)) return invalid('leave request query differs from its original helper path.');
    for (const step of chain) {
      const item = object(step, ['source', 'callSite', 'derive']);
      origin(item['source']); checkedSpan(item['callSite']); text(item['derive']);
    }
  }
  return deepFreeze(raw) as unknown as LeaveRequestDecisionPlan;
}

export interface LeaveDecideDecisionPlan {
  readonly version: 1;
  readonly owner: 'leave.decide';
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly sites: {
    readonly header: TermDecisionSite;
    readonly revisionLet: TermDecisionSite;
    readonly approveIf: TermDecisionSite;
    readonly portionRequire: TermDecisionSite;
    readonly approvedSet: TermDecisionSite & { readonly model: 'leave.Request' };
    readonly send: TermDecisionSite;
    readonly deliverySet: TermDecisionSite & { readonly model: 'leave.Request' };
    readonly rejectedSet: TermDecisionSite & { readonly model: 'leave.Request' };
  };
  readonly membershipSite: TermDecisionSite;
  readonly roleSite: TermDecisionSite;
  readonly querySites: readonly {
    readonly id: string;
    readonly stage: 'header' | 'approve' | 'allowance';
    readonly model: ModelName;
    readonly source: ScenarioResultDisclosurePlan['source'];
    readonly callSite: TermDecisionSite['node'];
    readonly aliasSite: TermDecisionSite['node'];
    readonly predicateSite: TermDecisionSite['node'];
    readonly domainKind: 'team' | 'child' | 'global';
    readonly ownerPath: readonly string[];
    readonly order: readonly string[];
    readonly aggregate?: 'sum';
    readonly selectionSite?: TermDecisionSite['node'];
    readonly deriveChain: readonly { readonly source: ScenarioResultDisclosurePlan['source'];
      readonly callSite: TermDecisionSite['node']; readonly derive: string }[];
  }[];
  readonly sendRule: { readonly rule: string; readonly source: ScenarioResultDisclosurePlan['source'];
    readonly node: TermDecisionSite['node']; readonly statement: TermDecisionSite['statement'] };
}

function checkLeaveDecideDecisionPlan(value: unknown, transport: unknown): LeaveDecideDecisionPlan {
  const raw = object(value, ['version', 'owner', 'source', 'sites', 'querySites', 'membershipSite', 'roleSite', 'sendRule']);
  origin(raw['source']); origin(transport);
  const source = raw['source'] as { path: string; sha256: string; module: string };
  const carrier = transport as { path: string; sha256: string; module: string };
  if (raw['version'] !== 1 || raw['owner'] !== 'leave.decide' || source.module !== 'leave' ||
      source.path !== carrier.path || source.sha256 !== carrier.sha256) {
    return invalid('leave decision requires its exact owning source.');
  }
  const checkedSpan = (value: unknown): void => {
    const span = object(value, ['start', 'end', 'kind']);
    if (!Number.isSafeInteger(span['start']) || !Number.isSafeInteger(span['end']) ||
        (span['start'] as number) < 0 || (span['end'] as number) <= (span['start'] as number) ||
        !Number.isSafeInteger(span['kind']) || (span['kind'] as number) < 0) {
      return invalid('leave decision requires a nonempty checked syntax interval.');
    }
  };
  const checkedSite = (value: unknown, extra: readonly string[] = []): void => {
    const site = object(value, ['id', 'source', 'node', 'statement', ...extra]);
    if (!/^[a-f0-9]{64}$/.test(text(site['id']))) return invalid('leave decision needs a checked site identity.');
    origin(site['source']); checkedSpan(site['node']); checkedSpan(site['statement']);
    if (stableStringify(site['source']) !== stableStringify(raw['source'])) {
      return invalid('leave decision site differs from its original source.');
    }
  };
  const sites = object(raw['sites'], ['header', 'revisionLet', 'approveIf', 'portionRequire',
    'approvedSet', 'send', 'deliverySet', 'rejectedSet']);
  for (const key of ['header', 'revisionLet', 'approveIf', 'portionRequire', 'send'] as const) checkedSite(sites[key]);
  for (const key of ['approvedSet', 'deliverySet', 'rejectedSet'] as const) {
    checkedSite(sites[key], ['model']);
    if ((sites[key] as { readonly model: unknown }).model !== 'leave.Request') {
      return invalid('leave decision SET requires its original Request target.');
    }
  }
  checkedSite(raw['membershipSite']);
  checkedSite(raw['roleSite']);
  const queries = list(raw['querySites']);
  const shapes = [
    { stage: 'header', model: 'employee.Employee', domainKind: 'team', ownerPath: [] },
    { stage: 'approve', model: 'leave.Portion', domainKind: 'child', ownerPath: ['request'] },
    { stage: 'allowance', model: 'leave.Portion', domainKind: 'global', ownerPath: [], aggregate: 'sum' },
  ];
  if (queries.length !== shapes.length) return invalid('leave decision requires its complete Employee and Portion domains.');
  for (const [index, value] of queries.entries()) {
    const query = object(value, ['id', 'stage', 'model', 'source', 'callSite', 'aliasSite',
      'predicateSite', 'domainKind', 'ownerPath', 'order', 'deriveChain',
      ...(index === 2 ? ['aggregate', 'selectionSite'] : [])]);
    if (!/^[a-f0-9]{64}$/.test(text(query['id'])) ||
        stableStringify({ stage: query['stage'], model: query['model'], domainKind: query['domainKind'],
          ownerPath: query['ownerPath'], order: query['order'],
          ...(index === 2 ? { aggregate: query['aggregate'] } : {}) }) !==
          stableStringify({ ...shapes[index], order: [] })) {
      return invalid('leave decision query differs from its original owner domain.');
    }
    origin(query['source']); checkedSpan(query['callSite']); checkedSpan(query['aliasSite']); checkedSpan(query['predicateSite']);
    if (index === 2) checkedSpan(query['selectionSite']);
    const chain = list(query['deriveChain']);
    if (chain.length !== (index === 1 ? 0 : 1)) return invalid('leave decision query lacks its exact helper chain.');
    for (const step of chain) {
      const item = object(step, ['source', 'callSite', 'derive']);
      origin(item['source']); checkedSpan(item['callSite']); text(item['derive']);
    }
  }
  const sendRule = object(raw['sendRule'], ['rule', 'source', 'node', 'statement']);
  text(sendRule['rule']); origin(sendRule['source']); checkedSpan(sendRule['node']); checkedSpan(sendRule['statement']);
  if (stableStringify(sendRule['source']) !== stableStringify(raw['source']) ||
      stableStringify(sendRule['node']) !== stableStringify((sites['send'] as TermDecisionSite).node) ||
      stableStringify(sendRule['statement']) !== stableStringify((sites['send'] as TermDecisionSite).statement)) {
    return invalid('leave decision SEND Rule differs from its original guarded occurrence.');
  }
  return deepFreeze(raw) as unknown as LeaveDecideDecisionPlan;
}

export interface ReferRejectDecisionPlan {
  readonly version: 1;
  readonly owner: 'refer.reject_source';
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly sites: {
    readonly header: TermDecisionSite;
    readonly set: TermDecisionSite & { readonly model: 'refer.SourceEvidence' };
    readonly first: TermDecisionSite;
    readonly createIf: TermDecisionSite;
    readonly absence: TermDecisionSite;
    readonly create: TermDecisionSite & { readonly model: 'refer.Credit' };
  };
  readonly roleSite: TermDecisionSite;
  readonly membershipSite: TermDecisionSite;
  readonly querySites: readonly {
    readonly id: string;
    readonly stage: 'header' | 'first' | 'absence';
    readonly model: 'employee.Employee' | 'refer.Credit';
    readonly source: ScenarioResultDisclosurePlan['source'];
    readonly queryNode: TermDecisionSite['node'];
    readonly callSite: TermDecisionSite['node'];
    readonly aliasSite: TermDecisionSite['node'];
    readonly predicateSite: TermDecisionSite['node'];
    readonly domainKind: 'team' | 'child';
    readonly ownerPath: readonly string[];
    readonly order: readonly string[];
    readonly deriveChain: readonly { readonly source: ScenarioResultDisclosurePlan['source'];
      readonly callSite: TermDecisionSite['node']; readonly derive: string }[];
  }[];
}

/** The original CanMember retry has one guarded charge followed by one Term SET. */
export interface MemberRetryDecisionPlan {
  readonly version: 1;
  readonly owner: 'member_terms.retry_collection';
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly parameters: readonly [{ readonly name: 'term'; readonly model: 'member_terms.Term'; readonly nullable: false }];
  readonly sites: {
    readonly header: readonly [TermDecisionSite, TermDecisionSite];
    readonly locationFirst: TermDecisionSite;
    readonly locationRequire: TermDecisionSite;
    readonly send: TermDecisionSite;
    readonly set: TermDecisionSite & { readonly model: 'member_terms.Term' };
  };
  readonly roleSite: TermDecisionSite;
  readonly membershipSite: TermDecisionSite;
  readonly querySites: readonly {
    readonly id: string;
    readonly stage: 'header';
    readonly model: 'employee.Employee' | 'customer.CompanyRole';
    readonly source: ScenarioResultDisclosurePlan['source'];
    readonly queryNode: TermDecisionSite['node'];
    readonly callSite: TermDecisionSite['node'];
    readonly aliasSite: TermDecisionSite['node'];
    readonly predicateSite: TermDecisionSite['node'];
    readonly domainKind: 'tenant-root' | 'contained-child';
    readonly ownerPath: readonly string[];
    readonly order: readonly string[];
    readonly deriveChain: readonly { readonly source: ScenarioResultDisclosurePlan['source'];
      readonly callSite: TermDecisionSite['node']; readonly derive: string }[];
  }[];
  readonly sendRule: { readonly rule: string; readonly source: ScenarioResultDisclosurePlan['source'];
    readonly node: TermDecisionSite['node']; readonly statement: TermDecisionSite['statement'] };
}
function checkMemberRetryDecisionPlan(value: unknown, transport: unknown): MemberRetryDecisionPlan {
  const raw = object(value, ['version', 'owner', 'source', 'parameters', 'sites', 'roleSite', 'membershipSite', 'querySites', 'sendRule']);
  origin(raw['source']); origin(transport);
  const source = raw['source'] as { path: string; sha256: string; module: string };
  const carrier = transport as { readonly path: string; readonly sha256: string };
  if (raw['version'] !== 1 || raw['owner'] !== 'member_terms.retry_collection' || source.module !== 'member_terms' ||
      source.path !== carrier.path || source.sha256 !== carrier.sha256 ||
      stableStringify(list(raw['parameters'])) !== stableStringify([
        { name: 'term', model: 'member_terms.Term', nullable: false },
      ])) return invalid('member retry requires its exact owning source and Term input.');
  const ids = new Set<string>();
  const span = (value: unknown): void => {
    const node = object(value, ['start', 'end', 'kind']);
    if (!Number.isSafeInteger(node['start']) || !Number.isSafeInteger(node['end']) ||
        (node['start'] as number) < 0 || (node['end'] as number) <= (node['start'] as number) ||
        !Number.isSafeInteger(node['kind']) || (node['kind'] as number) < 0) {
      return invalid('member retry needs a nonempty checked source interval.');
    }
  };
  const site = (value: unknown, extra: readonly string[] = []): void => {
    const entry = object(value, ['id', 'source', 'node', 'statement', ...extra]);
    const id = text(entry['id']); origin(entry['source']); span(entry['node']); span(entry['statement']);
    if (!/^[a-f0-9]{64}$/.test(id) || ids.has(id) ||
        stableStringify(entry['source']) !== stableStringify(source)) {
      return invalid('member retry site differs from its checked source identity.');
    }
    ids.add(id);
  };
  const sites = object(raw['sites'], ['header', 'locationFirst', 'locationRequire', 'send', 'set']);
  const header = list(sites['header']);
  if (header.length !== 2) return invalid('member retry needs both original Requires.');
  for (const entry of header) site(entry);
  site(sites['locationFirst']); site(sites['locationRequire']); site(sites['send']); site(sites['set'], ['model']);
  if ((sites['set'] as { readonly model: unknown }).model !== 'member_terms.Term') {
    return invalid('member retry SET needs its original Term target.');
  }
  const ordered = [...header, sites['locationFirst'], sites['locationRequire'], sites['send'], sites['set']] as TermDecisionSite[];
  if (ordered.some((item, index) => {
    const statement = item.statement;
    return item.node.start < statement.start || item.node.end > statement.end ||
      index > 0 && statement.start < ordered[index - 1]!.statement.end;
  })) return invalid('member retry sites differ from the original Requires, FIRST, SEND, SET order.');
  site(raw['roleSite']); site(raw['membershipSite']);
  const queries = list(raw['querySites']);
  if (queries.length !== 2) return invalid('member retry needs its Employee and CompanyRole domains.');
  for (const [index, value] of queries.entries()) {
    const item = object(value, ['id', 'stage', 'model', 'source', 'queryNode', 'callSite', 'aliasSite',
      'predicateSite', 'domainKind', 'ownerPath', 'order', 'deriveChain']);
    const id = text(item['id']); origin(item['source']);
    span(item['queryNode']); span(item['callSite']); span(item['aliasSite']); span(item['predicateSite']);
    if (!/^[a-f0-9]{64}$/.test(id) || ids.has(id) || item['stage'] !== 'header' ||
        stableStringify({ model: item['model'], domainKind: item['domainKind'], ownerPath: item['ownerPath'], order: item['order'] }) !==
          stableStringify(index === 0 ? { model: 'employee.Employee', domainKind: 'tenant-root', ownerPath: [], order: [] } :
            { model: 'customer.CompanyRole', domainKind: 'contained-child', ownerPath: ['parent'], order: [] })) {
      return invalid('member retry query differs from its bounded source domain.');
    }
    ids.add(id);
    const querySource = item['source'] as { readonly module: string; readonly path: string; readonly sha256: string };
    if (querySource.module !== (index === 0 ? 'employee' : 'customer')) {
      return invalid('member retry query differs from its original helper module.');
    }
    const chain = list(item['deriveChain']);
    if (chain.length !== 1) return invalid('member retry query needs its original helper chain.');
    const step = object(chain[0], ['source', 'callSite', 'derive']);
    origin(step['source']); span(step['callSite']);
    if (step['derive'] !== (index === 0 ? 'employee.can_work' : 'customer.has_role') ||
        stableStringify(step['source']) !== stableStringify(source)) {
      return invalid('member retry query differs from its original helper.');
    }
  }
  const rule = object(raw['sendRule'], ['rule', 'source', 'node', 'statement']);
  text(rule['rule']); origin(rule['source']); span(rule['node']); span(rule['statement']);
  if (stableStringify(rule['source']) !== stableStringify(source) ||
      stableStringify(rule['node']) !== stableStringify((sites['send'] as TermDecisionSite).node) ||
      stableStringify(rule['statement']) !== stableStringify((sites['send'] as TermDecisionSite).statement)) {
    return invalid('member retry SEND lacks its original guarded occurrence.');
  }
  return deepFreeze(raw) as unknown as MemberRetryDecisionPlan;
}

function checkReferRejectDecisionPlan(value: unknown, transport: unknown): ReferRejectDecisionPlan {
  const raw = object(value, ['version', 'owner', 'source', 'sites', 'roleSite', 'membershipSite', 'querySites']);
  origin(raw['source']); origin(transport);
  const source = raw['source'] as { path: string; sha256: string; module: string };
  const carrier = transport as { path: string; sha256: string; module: string };
  if (raw['version'] !== 1 || raw['owner'] !== 'refer.reject_source' || source.module !== 'refer' ||
      source.path !== carrier.path || source.sha256 !== carrier.sha256) {
    return invalid('referral rejection needs its exact owning source.');
  }
  const span = (value: unknown): void => {
    const node = object(value, ['start', 'end', 'kind']);
    if (!Number.isSafeInteger(node['start']) || !Number.isSafeInteger(node['end']) ||
        (node['start'] as number) < 0 || (node['end'] as number) <= (node['start'] as number) ||
        !Number.isSafeInteger(node['kind']) || (node['kind'] as number) < 0) {
      return invalid('referral rejection needs a nonempty checked source interval.');
    }
  };
  const site = (value: unknown, extra: readonly string[] = []): void => {
    const item = object(value, ['id', 'source', 'node', 'statement', ...extra]);
    if (!/^[a-f0-9]{64}$/.test(text(item['id'])) ||
        stableStringify(item['source']) !== stableStringify(raw['source'])) {
      return invalid('referral rejection site differs from its checked source identity.');
    }
    span(item['node']); span(item['statement']);
  };
  const sites = object(raw['sites'], ['header', 'set', 'first', 'createIf', 'absence', 'create']);
  for (const name of ['header', 'first', 'createIf', 'absence'] as const) site(sites[name]);
  site(sites['set'], ['model']); site(sites['create'], ['model']);
  if ((sites['set'] as { model: unknown }).model !== 'refer.SourceEvidence' ||
      (sites['create'] as { model: unknown }).model !== 'refer.Credit') {
    return invalid('referral rejection requires its original evidence and reversal targets.');
  }
  site(raw['roleSite']); site(raw['membershipSite']);
  const queries = list(raw['querySites']);
  if (queries.length !== 3) return invalid('referral rejection requires its Employee and both Credit query sites.');
  for (const [index, value] of queries.entries()) {
    const query = object(value, ['id', 'stage', 'model', 'source', 'queryNode', 'callSite', 'aliasSite',
      'predicateSite', 'domainKind', 'ownerPath', 'order', 'deriveChain']);
    const header = index === 0;
    origin(query['source']);
    const querySource = query['source'] as { path: string; sha256: string; module: string };
    if (!/^[a-f0-9]{64}$/.test(text(query['id'])) ||
        querySource.path !== source.path || querySource.sha256 !== source.sha256 ||
        querySource.module !== (header ? 'employee' : 'refer') ||
        stableStringify({ stage: query['stage'], model: query['model'], domainKind: query['domainKind'],
          ownerPath: query['ownerPath'], order: query['order'] }) !==
          stableStringify(header ? { stage: 'header', model: 'employee.Employee', domainKind: 'team',
            ownerPath: [], order: [] } : { stage: index === 1 ? 'first' : 'absence', model: 'refer.Credit',
            domainKind: 'child', ownerPath: ['evidence', 'advocate'], order: index === 1 ? ['credit.id'] : [] })) {
      return invalid('referral rejection query differs from its exact source order or parent.');
    }
    span(query['queryNode']); span(query['callSite']); span(query['aliasSite']); span(query['predicateSite']);
    const chain = list(query['deriveChain']);
    if (chain.length !== (header ? 1 : 0)) return invalid('referral rejection query lacks its exact helper chain.');
    if (header) {
      const step = object(chain[0], ['source', 'callSite', 'derive']);
      origin(step['source']); span(step['callSite']);
      if (step['derive'] !== 'employee.can_work' ||
          stableStringify(step['source']) !== stableStringify(raw['source'])) {
        return invalid('referral rejection needs its original Employee helper.');
      }
    }
  }
  return deepFreeze(raw) as unknown as ReferRejectDecisionPlan;
}

/** Exact authored collection and effect occurrences of the movement refund. */
export interface RentMovementRefundDecisionPlan {
  readonly version: 1;
  readonly owner: 'rent_reservations.refund_movement_credit';
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly parameters: readonly [
    { readonly name: 'movement'; readonly type: 'rent_reservations.Movement' },
    { readonly name: 'charge_source'; readonly type: 'text' },
    { readonly name: 'amount'; readonly type: 'money' },
    { readonly name: 'reason'; readonly type: 'text' },
  ];
  readonly sites: {
    readonly header: TermDecisionSite; readonly remaining: TermDecisionSite;
    readonly branch: TermDecisionSite; readonly adjustmentFirst: TermDecisionSite;
    readonly bookingSend: TermDecisionSite & { readonly operation: 'invoice.BillingV1.refund' };
    readonly bookingCreate: TermDecisionSite & { readonly model: 'rent_reservations.MovementCredit' };
    readonly adjustmentSend: TermDecisionSite & { readonly operation: 'invoice.BillingV1.refund' };
    readonly adjustmentCreate: TermDecisionSite & { readonly model: 'rent_reservations.MovementCredit' };
    readonly bookingBaseline: TermDecisionSite; readonly adjustmentBaseline: TermDecisionSite;
  };
  readonly roleSite: TermDecisionSite;
  readonly membershipSite: TermDecisionSite;
  readonly querySites: readonly {
    readonly id: string; readonly stage: 'header' | 'remaining' | 'adjustment' | 'baseline';
    readonly model: 'employee.Employee' | 'rent_reservations.MovementCredit' | 'rent_reservations.Adjustment';
    readonly source: ScenarioResultDisclosurePlan['source'];
    readonly queryNode: TermDecisionSite['node']; readonly callSite: TermDecisionSite['node'];
    readonly aliasSite: TermDecisionSite['node']; readonly predicateSite: TermDecisionSite['node'];
    readonly domainKind: 'team' | 'child'; readonly ownerPath: readonly string[];
    readonly order: readonly string[];
    readonly deriveChain: readonly { readonly source: ScenarioResultDisclosurePlan['source'];
      readonly callSite: TermDecisionSite['node']; readonly derive: string }[];
  }[];
}
function checkRentMovementRefundDecisionPlan(value: unknown, transport: unknown): RentMovementRefundDecisionPlan {
  const raw = object(value, ['version', 'owner', 'source', 'parameters', 'sites', 'roleSite', 'membershipSite', 'querySites']);
  origin(raw['source']); origin(transport);
  const source = raw['source'] as ScenarioResultDisclosurePlan['source'];
  const carrier = transport as ScenarioResultDisclosurePlan['source'];
  if (raw['version'] !== 1 || raw['owner'] !== 'rent_reservations.refund_movement_credit' ||
      source.module !== 'rent_reservations' || source.path !== carrier.path || source.sha256 !== carrier.sha256 ||
      stableStringify(list(raw['parameters'])) !== stableStringify([
        { name: 'movement', type: 'rent_reservations.Movement' }, { name: 'charge_source', type: 'text' },
        { name: 'amount', type: 'money' }, { name: 'reason', type: 'text' },
      ])) return invalid('movement refund needs its exact owning source and four inputs.');
  const span = (value: unknown): { readonly start: number; readonly end: number } => {
    const node = object(value, ['start', 'end', 'kind']);
    if (!Number.isSafeInteger(node['start']) || !Number.isSafeInteger(node['end']) ||
        (node['start'] as number) < 0 || (node['end'] as number) <= (node['start'] as number) ||
        !Number.isSafeInteger(node['kind']) || (node['kind'] as number) < 0) {
      return invalid('movement refund requires nonempty checked source intervals.');
    }
    return node as { readonly start: number; readonly end: number };
  };
  const ids = new Set<string>();
  const site = (value: unknown, extra?: Readonly<{ readonly key: string; readonly value: string }>): TermDecisionSite => {
    const item = object(value, ['id', 'source', 'node', 'statement', ...(extra === undefined ? [] : [extra.key])]);
    const id = text(item['id']); origin(item['source']);
    const node = span(item['node']), statement = span(item['statement']);
    if (!/^[a-f0-9]{64}$/.test(id) || ids.has(id) ||
        stableStringify(item['source']) !== stableStringify(source) ||
        node.start < statement.start || node.end > statement.end ||
        extra !== undefined && item[extra.key] !== extra.value) {
      return invalid('movement refund site differs from its checked source.');
    }
    ids.add(id); return item as unknown as TermDecisionSite;
  };
  const sites = object(raw['sites'], ['header', 'remaining', 'branch', 'adjustmentFirst',
    'bookingSend', 'bookingCreate', 'adjustmentSend', 'adjustmentCreate',
    'bookingBaseline', 'adjustmentBaseline']);
  const checkedSites = Object.fromEntries(Object.entries(sites).map(([name, value]) => [name,
    site(value, name.endsWith('Send') ? { key: 'operation', value: 'invoice.BillingV1.refund' } :
      name.endsWith('Create') ? { key: 'model', value: 'rent_reservations.MovementCredit' } : undefined)])) as
    Record<keyof RentMovementRefundDecisionPlan['sites'], TermDecisionSite>;
  site(raw['roleSite']); site(raw['membershipSite']);
  if (checkedSites.header.statement.end > checkedSites.remaining.statement.start ||
      checkedSites.remaining.statement.end > checkedSites.branch.statement.start ||
      checkedSites.branch.statement.start > checkedSites.bookingSend.statement.start ||
      checkedSites.bookingSend.statement.end > checkedSites.bookingCreate.statement.start ||
      checkedSites.adjustmentFirst.statement.start > checkedSites.adjustmentSend.statement.start ||
      checkedSites.adjustmentSend.statement.end > checkedSites.adjustmentCreate.statement.start) {
    return invalid('movement refund source sites are out of original order.');
  }
  const queries = list(raw['querySites']);
  if (queries.length !== 4) return invalid('movement refund needs its four complete original query sites.');
  const expected = [
    { stage: 'header', model: 'employee.Employee', domainKind: 'team', ownerPath: [], derive: 'employee.can_work' },
    { stage: 'remaining', model: 'rent_reservations.MovementCredit', domainKind: 'child', ownerPath: ['movement'], derive: null },
    { stage: 'adjustment', model: 'rent_reservations.Adjustment', domainKind: 'child', ownerPath: ['movement', 'parent'], derive: null },
    { stage: 'baseline', model: 'rent_reservations.MovementCredit', domainKind: 'team', ownerPath: [], derive: 'rent_reservations.credit_baseline' },
  ];
  for (const [index, value] of queries.entries()) {
    const item = object(value, ['id', 'stage', 'model', 'source', 'queryNode', 'callSite', 'aliasSite',
      'predicateSite', 'domainKind', 'ownerPath', 'order', 'deriveChain']);
    const id = text(item['id']); origin(item['source']);
    for (const field of ['queryNode', 'callSite', 'aliasSite', 'predicateSite']) span(item[field]);
    const want = expected[index]!;
    if (!/^[a-f0-9]{64}$/.test(id) || ids.has(id) ||
        stableStringify({ stage: item['stage'], model: item['model'], domainKind: item['domainKind'],
          ownerPath: item['ownerPath'], order: item['order'] }) !==
          stableStringify({ stage: want.stage, model: want.model, domainKind: want.domainKind,
            ownerPath: want.ownerPath, order: [] })) {
      return invalid('movement refund query differs from its exact source domain.');
    }
    ids.add(id);
    const chain = list(item['deriveChain']);
    if (chain.length !== (want.derive === null ? 0 : 1)) {
      return invalid('movement refund query lacks its original helper call.');
    }
    if (want.derive !== null) {
      const step = object(chain[0], ['source', 'callSite', 'derive']);
      origin(step['source']); span(step['callSite']);
      if (step['derive'] !== want.derive ||
          stableStringify(step['source']) !== stableStringify(source)) {
        return invalid('movement refund query differs from its original helper.');
      }
    }
  }
  return deepFreeze(raw) as unknown as RentMovementRefundDecisionPlan;
}

export interface InvoiceCollectDecisionPlan {
  readonly version: 1;
  readonly owner: 'invoice.collect';
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly parameters: readonly [{ readonly name: 'invoice'; readonly type: 'invoice.Invoice' }];
  readonly sites: {
    readonly header: readonly [TermDecisionSite, TermDecisionSite];
    readonly cancel: TermDecisionSite;
    readonly invoiceReset: TermDecisionSite & { readonly model: 'invoice.Invoice' };
    readonly createAttempt: TermDecisionSite & { readonly model: 'invoice.Attempt' };
    readonly send: TermDecisionSite & { readonly operation: 'std.PaymentsV1.collect' };
    readonly deliverySet: TermDecisionSite & { readonly model: 'invoice.Attempt' };
    readonly ledgerSet: TermDecisionSite & { readonly model: 'invoice.Invoice' };
    readonly settlementEmit: TermDecisionSite & { readonly event: 'invoice.InvoiceSettlement' };
  };
  readonly roleSite: TermDecisionSite;
  readonly membershipSite: TermDecisionSite;
  readonly querySites: readonly {
    readonly id: string;
    readonly stage: 'balanceCredits' | 'balanceReceivedAttempts' | 'balanceReceivedExternal' |
      'authorityRole' | 'authorityOwn' | 'authorityWork' | 'pendingAttempt' |
      'refundedAttempts' | 'refundedExternal' | 'settlementCollectionPending' | 'settlementRefundPending';
    readonly model: 'invoice.Credit' | 'invoice.Attempt' | 'invoice.ExternalPayment' |
      'invoice.ExternalRefund' | 'customer.CompanyRole' | 'customer.Contact' | 'employee.Employee';
    readonly source: ScenarioResultDisclosurePlan['source'];
    readonly queryNode: TermDecisionSite['node']; readonly callSite: TermDecisionSite['node'];
    readonly aliasSite: TermDecisionSite['node']; readonly predicateSite: TermDecisionSite['node'] | null;
    readonly selectionSite: TermDecisionSite['node'] | null;
    readonly domainKind: 'child' | 'team'; readonly ownerPath: readonly string[];
    readonly order: readonly string[];
    readonly deriveChain: readonly { readonly source: ScenarioResultDisclosurePlan['source'];
      readonly callSite: TermDecisionSite['node']; readonly derive: string }[];
  }[];
  readonly sendRule: { readonly rule: string; readonly source: ScenarioResultDisclosurePlan['source'];
    readonly node: TermDecisionSite['node']; readonly statement: TermDecisionSite['statement'] };
}
export interface InvoiceIssueDecisionPlan {
  readonly version: 1;
  readonly owner: 'invoice.issue';
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly parameters: readonly [{ readonly name: 'invoice'; readonly type: 'invoice.Invoice' },
    { readonly name: 'number'; readonly type: 'text' }];
  readonly sites: {
    readonly headers: readonly [TermDecisionSite, TermDecisionSite];
    readonly defaultsFirst: TermDecisionSite & { readonly model: 'invoice.Defaults' };
    readonly defaultsRequire: TermDecisionSite;
    readonly lineSum: TermDecisionSite & { readonly model: 'invoice.Line' };
    readonly invoiceSet: TermDecisionSite & { readonly model: 'invoice.Invoice' };
    readonly settlementEmit: TermDecisionSite & { readonly event: 'invoice.InvoiceSettlement' };
    readonly mailSend: TermDecisionSite & { readonly operation: 'std.EmailV1.send' };
    readonly overdueSchedule: TermDecisionSite & { readonly event: 'invoice.Overdue' };
  };
  readonly roleSite: TermDecisionSite;
  readonly querySites: readonly {
    readonly id: string;
    readonly stage: 'authorityWork' | 'lineCount' | 'numberUnique' | 'defaultsFirst' |
      'lineTotal' | 'balanceCredits' | 'balanceReceivedAttempts' | 'balanceReceivedExternal' |
      'refundedAttempts' | 'refundedExternal' | 'settlementCollectionPending' |
      'settlementRefundPending';
    readonly model: string;
    readonly source: ScenarioResultDisclosurePlan['source'];
    readonly queryNode: TermDecisionSite['node']; readonly callSite: TermDecisionSite['node'];
    readonly aliasSite: TermDecisionSite['node'] | null;
    readonly predicateSite: TermDecisionSite['node'] | null;
    readonly selectionSite: TermDecisionSite['node'] | null;
    readonly orderSite: TermDecisionSite['node'] | null;
    readonly domainKind: 'child' | 'team'; readonly ownerPath: readonly string[];
    readonly order: readonly string[];
    readonly deriveChain: readonly { readonly source: ScenarioResultDisclosurePlan['source'];
      readonly callSite: TermDecisionSite['node']; readonly derive: string }[];
  }[];
  readonly sendRule: { readonly rule: string; readonly source: ScenarioResultDisclosurePlan['source'];
    readonly node: TermDecisionSite['node']; readonly statement: TermDecisionSite['statement'] };
}
function checkInvoiceIssueDecisionPlan(value: unknown, transport: unknown): InvoiceIssueDecisionPlan {
  const raw = object(value, ['version', 'owner', 'source', 'parameters', 'sites', 'roleSite', 'querySites', 'sendRule']);
  origin(raw['source']); origin(transport);
  const source = raw['source'] as ScenarioResultDisclosurePlan['source'];
  const carrier = transport as ScenarioResultDisclosurePlan['source'];
  if (raw['version'] !== 1 || raw['owner'] !== 'invoice.issue' || source.module !== 'invoice' ||
      source.path !== carrier.path || source.sha256 !== carrier.sha256 ||
      stableStringify(list(raw['parameters'])) !== stableStringify([
        { name: 'invoice', type: 'invoice.Invoice' }, { name: 'number', type: 'text' }])) {
    return invalid('Invoice issue needs its exact owning source and two inputs.');
  }
  const ids = new Set<string>();
  const span = (value: unknown): { readonly start: number; readonly end: number } => {
    const node = object(value, ['start', 'end', 'kind']);
    if (!Number.isSafeInteger(node['start']) || !Number.isSafeInteger(node['end']) ||
        (node['start'] as number) < 0 || (node['end'] as number) <= (node['start'] as number) ||
        !Number.isSafeInteger(node['kind']) || (node['kind'] as number) < 0) {
      return invalid('Invoice issue needs nonempty checked source intervals.');
    }
    return node as { readonly start: number; readonly end: number };
  };
  const site = (value: unknown, extra?: { readonly key: string; readonly value: string }): TermDecisionSite => {
    const item = object(value, ['id', 'source', 'node', 'statement', ...(extra === undefined ? [] : [extra.key])]);
    const id = text(item['id']); origin(item['source']);
    const node = span(item['node']), statement = span(item['statement']);
    if (!/^[a-f0-9]{64}$/.test(id) || ids.has(id) ||
        stableStringify(item['source']) !== stableStringify(source) ||
        node.start < statement.start || node.end > statement.end ||
        extra !== undefined && item[extra.key] !== extra.value) {
      return invalid('Invoice issue site differs from its checked source.');
    }
    ids.add(id); return item as unknown as TermDecisionSite;
  };
  const sites = object(raw['sites'], ['headers', 'defaultsFirst', 'defaultsRequire', 'lineSum',
    'invoiceSet', 'settlementEmit', 'mailSend', 'overdueSchedule']);
  const headers = list(sites['headers']);
  if (headers.length !== 2) return invalid('Invoice issue needs both original header Requires.');
  for (const entry of headers) site(entry);
  site(sites['defaultsFirst'], { key: 'model', value: 'invoice.Defaults' });
  site(sites['defaultsRequire']);
  site(sites['lineSum'], { key: 'model', value: 'invoice.Line' });
  site(sites['invoiceSet'], { key: 'model', value: 'invoice.Invoice' });
  site(sites['settlementEmit'], { key: 'event', value: 'invoice.InvoiceSettlement' });
  site(sites['mailSend'], { key: 'operation', value: 'std.EmailV1.send' });
  site(sites['overdueSchedule'], { key: 'event', value: 'invoice.Overdue' });
  site(raw['roleSite']);
  const ordered = [...headers, sites['defaultsFirst'], sites['defaultsRequire'], sites['lineSum'],
    sites['invoiceSet'], sites['settlementEmit'], sites['mailSend'], sites['overdueSchedule']] as TermDecisionSite[];
  if (ordered.some((item, index) => index > 0 && item.statement.start < ordered[index - 1]!.statement.start)) {
    return invalid('Invoice issue sites differ from original Require and effect order.');
  }
  const expected = [
    ['authorityWork', 'employee.Employee', 'team', [], [], 'employee.can_work', false, false, true, true],
    ['lineCount', 'invoice.Line', 'child', ['invoice'], [], null, true, true, true, true],
    ['numberUnique', 'invoice.Invoice', 'team', [], [], null, false, false, true, true],
    ['defaultsFirst', 'invoice.Defaults', 'team', [], ['setting.id'], null, false, true, true, false],
    ['lineTotal', 'invoice.Line', 'child', ['invoice'], [], null, false, true, false, true],
    ['balanceCredits', 'invoice.Credit', 'child', ['invoice'], [], null, false, true, false, true],
    ['balanceReceivedAttempts', 'invoice.Attempt', 'child', ['invoice'], [], null, false, false, false, true],
    ['balanceReceivedExternal', 'invoice.ExternalPayment', 'child', ['invoice'], [], null, false, true, false, true],
    ['refundedAttempts', 'invoice.Attempt', 'child', ['invoice'], [], null, false, false, false, true],
    ['refundedExternal', 'invoice.ExternalRefund', 'child', ['invoice'], [], null, false, true, false, true],
    ['settlementCollectionPending', 'invoice.Attempt', 'child', ['invoice'], [], 'invoice.settlement', false, false, true, true],
    ['settlementRefundPending', 'invoice.Attempt', 'child', ['invoice'], [], 'invoice.settlement', false, false, true, true],
  ] as const;
  const queries = list(raw['querySites']);
  if (queries.length !== expected.length) return invalid('Invoice issue needs its complete source query census.');
  for (const [index, value] of queries.entries()) {
    const item = object(value, ['id', 'stage', 'model', 'source', 'queryNode', 'callSite', 'aliasSite',
      'predicateSite', 'selectionSite', 'orderSite', 'domainKind', 'ownerPath', 'order', 'deriveChain']);
    const [stage, model, domainKind, ownerPath, order, derive, aliasNull, predicateNull,
      selectionNull, orderNull] = expected[index]!;
    const id = text(item['id']); origin(item['source']);
    for (const key of ['queryNode', 'callSite'] as const) span(item[key]);
    for (const [key, shouldNull] of [['aliasSite', aliasNull], ['predicateSite', predicateNull],
      ['selectionSite', selectionNull], ['orderSite', orderNull]] as const) {
      if (shouldNull ? item[key] !== null : item[key] === null) {
        return invalid('Invoice issue query source interval differs from its original expression.');
      }
      if (!shouldNull) span(item[key]);
    }
    const querySource = item['source'] as ScenarioResultDisclosurePlan['source'];
    if (!/^[a-f0-9]{64}$/.test(id) || ids.has(id) ||
        (stage !== 'authorityWork' && (querySource.path !== source.path ||
          querySource.sha256 !== source.sha256)) ||
        querySource.module !== (stage === 'authorityWork' ? 'employee' : 'invoice') ||
        stableStringify([item['stage'], item['model'], item['domainKind'], item['ownerPath'], item['order']]) !==
          stableStringify([stage, model, domainKind, ownerPath, order])) {
      return invalid('Invoice issue query differs from its bounded source domain.');
    }
    ids.add(id);
    const chain = list(item['deriveChain']);
    if (chain.length !== (derive === null ? 0 : 1)) return invalid('Invoice issue query lacks its original helper chain.');
    if (derive !== null) {
      const step = object(chain[0], ['source', 'callSite', 'derive']);
      origin(step['source']); span(step['callSite']);
      if (step['derive'] !== derive || stableStringify(step['source']) !== stableStringify(source)) {
        return invalid('Invoice issue query helper differs from its owning source.');
      }
    }
  }
  const rule = object(raw['sendRule'], ['rule', 'source', 'node', 'statement']);
  text(rule['rule']); origin(rule['source']); span(rule['node']); span(rule['statement']);
  if (stableStringify(rule['source']) !== stableStringify(source) ||
      stableStringify(rule['node']) !== stableStringify((sites['mailSend'] as TermDecisionSite).node) ||
      stableStringify(rule['statement']) !== stableStringify((sites['mailSend'] as TermDecisionSite).statement)) {
    return invalid('Invoice issue Mail SEND lacks its original guarded source occurrence.');
  }
  return deepFreeze(raw) as unknown as InvoiceIssueDecisionPlan;
}
function checkInvoiceCollectDecisionPlan(value: unknown, transport: unknown): InvoiceCollectDecisionPlan {
  const raw = object(value, ['version', 'owner', 'source', 'parameters', 'sites',
    'roleSite', 'membershipSite', 'querySites', 'sendRule']);
  origin(raw['source']); origin(transport);
  const source = raw['source'] as ScenarioResultDisclosurePlan['source'];
  const carrier = transport as ScenarioResultDisclosurePlan['source'];
  if (raw['version'] !== 1 || raw['owner'] !== 'invoice.collect' || source.module !== 'invoice' ||
      source.path !== carrier.path || source.sha256 !== carrier.sha256 ||
      stableStringify(list(raw['parameters'])) !==
        stableStringify([{ name: 'invoice', type: 'invoice.Invoice' }])) {
    return invalid('Invoice collection needs its exact owning source and Invoice input.');
  }
  const ids = new Set<string>();
  const span = (value: unknown): { readonly start: number; readonly end: number } => {
    const node = object(value, ['start', 'end', 'kind']);
    if (!Number.isSafeInteger(node['start']) || !Number.isSafeInteger(node['end']) ||
        (node['start'] as number) < 0 || (node['end'] as number) <= (node['start'] as number) ||
        !Number.isSafeInteger(node['kind']) || (node['kind'] as number) < 0) {
      return invalid('Invoice collection needs nonempty checked source intervals.');
    }
    return node as { readonly start: number; readonly end: number };
  };
  const site = (value: unknown, extra?: { readonly key: string; readonly value: string }): TermDecisionSite => {
    const item = object(value, ['id', 'source', 'node', 'statement', ...(extra === undefined ? [] : [extra.key])]);
    const id = text(item['id']); origin(item['source']);
    const node = span(item['node']), statement = span(item['statement']);
    if (!/^[a-f0-9]{64}$/.test(id) || ids.has(id) ||
        stableStringify(item['source']) !== stableStringify(source) ||
        node.start < statement.start || node.end > statement.end ||
        extra !== undefined && item[extra.key] !== extra.value) {
      return invalid('Invoice collection site differs from its checked source.');
    }
    ids.add(id); return item as unknown as TermDecisionSite;
  };
  const sites = object(raw['sites'], ['header', 'cancel', 'invoiceReset', 'createAttempt',
    'send', 'deliverySet', 'ledgerSet', 'settlementEmit']);
  const header = list(sites['header']);
  if (header.length !== 2) return invalid('Invoice collection needs both original Requires.');
  for (const entry of header) site(entry);
  site(sites['cancel']);
  site(sites['invoiceReset'], { key: 'model', value: 'invoice.Invoice' });
  site(sites['createAttempt'], { key: 'model', value: 'invoice.Attempt' });
  site(sites['send'], { key: 'operation', value: 'std.PaymentsV1.collect' });
  site(sites['deliverySet'], { key: 'model', value: 'invoice.Attempt' });
  site(sites['ledgerSet'], { key: 'model', value: 'invoice.Invoice' });
  site(sites['settlementEmit'], { key: 'event', value: 'invoice.InvoiceSettlement' });
  site(raw['roleSite']); site(raw['membershipSite']);
  const ordered = [...header, sites['cancel'], sites['invoiceReset'], sites['createAttempt'],
    sites['send'], sites['deliverySet'], sites['ledgerSet'], sites['settlementEmit']] as TermDecisionSite[];
  if (ordered.some((item, index) => index > 0 && item.statement.start < ordered[index - 1]!.statement.start)) {
    return invalid('Invoice collection sites differ from original Require and effect order.');
  }
  const expected = [
    ['balanceCredits', 'invoice.Credit', 'child', ['invoice'], null, false],
    ['balanceReceivedAttempts', 'invoice.Attempt', 'child', ['invoice'], null, true],
    ['balanceReceivedExternal', 'invoice.ExternalPayment', 'child', ['invoice'], null, false],
    ['authorityRole', 'customer.CompanyRole', 'child', ['invoice', 'parent'], 'customer.has_role', true],
    ['authorityOwn', 'customer.Contact', 'child', ['invoice', 'parent'], 'customer.owns', true],
    ['authorityWork', 'employee.Employee', 'team', [], 'employee.can_work', true],
    ['pendingAttempt', 'invoice.Attempt', 'child', ['invoice'], null, true],
    ['refundedAttempts', 'invoice.Attempt', 'child', ['invoice'], null, true],
    ['refundedExternal', 'invoice.ExternalRefund', 'child', ['invoice'], null, false],
    ['settlementCollectionPending', 'invoice.Attempt', 'child', ['invoice'], 'invoice.settlement', true],
    ['settlementRefundPending', 'invoice.Attempt', 'child', ['invoice'], 'invoice.settlement', true],
  ] as const;
  const queries = list(raw['querySites']);
  if (queries.length !== expected.length) return invalid('Invoice collection needs its complete source query census.');
  for (const [index, value] of queries.entries()) {
    const item = object(value, ['id', 'stage', 'model', 'source', 'queryNode', 'callSite', 'aliasSite',
      'predicateSite', 'selectionSite', 'domainKind', 'ownerPath', 'order', 'deriveChain']);
    const [stage, model, domainKind, ownerPath, derive, predicate] = expected[index]!;
    const id = text(item['id']); origin(item['source']);
    for (const key of ['queryNode', 'callSite', 'aliasSite']) span(item[key]);
    if (predicate ? item['predicateSite'] === null : item['predicateSite'] !== null) {
      return invalid('Invoice collection query predicate differs from its original SUM or ANY.');
    }
    if (predicate) span(item['predicateSite']);
    if (index === 0 || index === 1 || index === 2 || index === 7 || index === 8) {
      span(item['selectionSite']);
    } else if (item['selectionSite'] !== null) {
      return invalid('Invoice collection query selection differs from its original SUM or ANY.');
    }
    if (!/^[a-f0-9]{64}$/.test(id) || ids.has(id) ||
        stableStringify([item['stage'], item['model'], item['domainKind'], item['ownerPath'], item['order']]) !==
        stableStringify([stage, model, domainKind, ownerPath, []])) {
      return invalid('Invoice collection query differs from its bounded source domain.');
    }
    ids.add(id);
    const chain = list(item['deriveChain']);
    if (chain.length !== (derive === null ? 0 : 1)) {
      return invalid('Invoice collection query lacks its original helper chain.');
    }
    if (derive !== null) {
      const step = object(chain[0], ['source', 'callSite', 'derive']);
      origin(step['source']); span(step['callSite']);
      if (step['derive'] !== derive || stableStringify(step['source']) !== stableStringify(source)) {
        return invalid('Invoice collection query helper differs from its owning source.');
      }
    }
  }
  const rule = object(raw['sendRule'], ['rule', 'source', 'node', 'statement']);
  text(rule['rule']); origin(rule['source']); span(rule['node']); span(rule['statement']);
  if (stableStringify(rule['source']) !== stableStringify(source) ||
      stableStringify(rule['node']) !== stableStringify((sites['send'] as TermDecisionSite).node) ||
      stableStringify(rule['statement']) !== stableStringify((sites['send'] as TermDecisionSite).statement)) {
    return invalid('Invoice collection SEND lacks its original guarded source occurrence.');
  }
  return deepFreeze(raw) as unknown as InvoiceCollectDecisionPlan;
}

/** Exact private Work correspondence and reminder, including the sole
 * presentation-bearing Notice fields paired with each original Mail SEND. */
export interface RentNoticeDecisionPlan {
  readonly version: 1;
  readonly owner: 'rent_reservations.correspondence' | 'rent_reservations.remind';
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly event: 'rent_reservations.ReservationChanged' | 'rent_reservations.Reminder';
  readonly sites: Readonly<Record<string, TermDecisionSite & { readonly operation?: string;
    readonly model?: string; readonly event?: string }>>;
  readonly sendRules: readonly { readonly kind: 'confirmation' | 'cancellation' | 'reminder';
    readonly rule: string; readonly source: ScenarioResultDisclosurePlan['source'];
    readonly node: TermDecisionSite['node']; readonly statement: TermDecisionSite['statement'] }[];
}
function checkRentNoticeDecisionPlan(value: unknown, transport: unknown): RentNoticeDecisionPlan {
  const raw = object(value, ['version', 'owner', 'source', 'event', 'sites', 'sendRules']);
  origin(raw['source']); origin(transport);
  const source = raw['source'] as ScenarioResultDisclosurePlan['source'];
  const owner = raw['owner'];
  const correspondence = owner === 'rent_reservations.correspondence';
  if (raw['version'] !== 1 || (!correspondence && owner !== 'rent_reservations.remind') ||
      raw['event'] !== (correspondence ? 'rent_reservations.ReservationChanged' : 'rent_reservations.Reminder') ||
      source.module !== 'rent_reservations' || source.path !== (transport as typeof source).path ||
      source.sha256 !== (transport as typeof source).sha256) {
    return invalid('Rent Notice needs its exact declared event and owning source.');
  }
  const keys = correspondence ? ['header', 'cancel', 'confirmedIf', 'confirmationSubject',
    'confirmationBody', 'confirmationSend', 'confirmationCreate', 'scheduleIf', 'schedule',
    'cancelledIf', 'cancellationSubject', 'cancellationBody', 'cancellationSend', 'cancellationCreate'] :
    ['header', 'reminderSubject', 'reminderBody', 'reminderSend', 'reminderCreate'];
  const sites = object(raw['sites'], keys);
  const ids = new Set<string>();
  let previous = -1;
  for (const key of keys) {
    const extra = key.endsWith('Send') ? ['operation', 'std.EmailV1.send'] :
      key.endsWith('Create') ? ['model', 'rent_reservations.Notice'] :
      key === 'schedule' ? ['event', 'rent_reservations.Reminder'] : null;
    const site = object(sites[key], ['id', 'source', 'node', 'statement', ...(extra === null ? [] : [extra[0]!])]);
    const node = object(site['node'], ['start', 'end', 'kind']);
    const statement = object(site['statement'], ['start', 'end', 'kind']);
    const id = text(site['id']); origin(site['source']);
    for (const span of [node, statement]) {
      if (!Number.isSafeInteger(span['start']) || !Number.isSafeInteger(span['end']) ||
          !Number.isSafeInteger(span['kind']) || (span['start'] as number) < 0 ||
          (span['end'] as number) <= (span['start'] as number) || (span['kind'] as number) < 0) {
        return invalid('Rent Notice site lacks a checked source interval.');
      }
    }
    if (!/^[a-f0-9]{64}$/.test(id) || ids.has(id) ||
        stableStringify(site['source']) !== stableStringify(source) ||
        (node['start'] as number) < (statement['start'] as number) ||
        (node['end'] as number) > (statement['end'] as number) ||
        (statement['start'] as number) < previous ||
        extra !== null && site[extra[0]!] !== extra[1]) {
      return invalid('Rent Notice site differs from its original effect order.');
    }
    ids.add(id); previous = statement['start'] as number;
  }
  const expected = correspondence ? [['confirmation', 'confirmationSend'], ['cancellation', 'cancellationSend']] :
    [['reminder', 'reminderSend']];
  const rules = list(raw['sendRules']);
  if (rules.length !== expected.length) return invalid('Rent Notice needs its complete SEND Rule census.');
  for (const [index, value] of rules.entries()) {
    const item = object(value, ['kind', 'rule', 'source', 'node', 'statement']);
    const [kind, siteKey] = expected[index]!;
    const send = sites[siteKey!]! as TermDecisionSite;
    if (item['kind'] !== kind || typeof item['rule'] !== 'string' || item['rule'] === '' ||
        stableStringify(item['source']) !== stableStringify(source) ||
        stableStringify(item['node']) !== stableStringify(send.node) ||
        stableStringify(item['statement']) !== stableStringify(send.statement)) {
      return invalid('Rent Notice SEND Rule differs from its exact original source.');
    }
  }
  return deepFreeze(raw) as unknown as RentNoticeDecisionPlan;
}

function checkSourceLoops(value:unknown,source:unknown):NonNullable<ScenarioResultDisclosurePlan['sourceLoops']> {
  const span=(value:unknown):{readonly start:number;readonly end:number}=>{const node=object(value,['start','end']);
    if(!Number.isSafeInteger(node['start'])||!Number.isSafeInteger(node['end'])||
        (node['start'] as number)<0||(node['end'] as number)<=(node['start'] as number))return invalid('Source loop needs exact nonempty original spans.');
    return node as unknown as {readonly start:number;readonly end:number};};
  const raw=object(dataCopy(value),['source','owner','loops']); origin(raw['source']);
  if(stableStringify(raw['source'])!==stableStringify(source))return invalid('Source loop origin differs from its owner.');
  text(raw['owner']); const loops=list(raw['loops']); const ids=new Set<string>(); let total=0;
  if(loops.length===0)return invalid('Source loop inventory must be complete and nonempty.');
  for(const entry of loops){
    const loop=object(entry,['id','node','domain','maximum','parameter','parentModel','model','filtered',...(typeof entry==='object'&&entry!==null&&Object.hasOwn(entry,'copy')?['copy']:[])]);
    const id=text(loop['id']),node=span(loop['node']),domain=span(loop['domain']);
    if(domain.start<node.start||domain.end>node.end)return invalid('Source loop domain left its original statement.');
    for(const key of ['parameter','parentModel','model'])text(loop[key]);
    if(typeof loop['filtered']!=='boolean')return invalid('Source loop original filter marker is required.');
    if(Object.hasOwn(loop,'copy')){
      const copy=object(loop['copy'],['node','call','parent','model','target','fields']);
      const created=span(copy['node']),called=span(copy['call']);
      if(loop['filtered']!==false||created.start<node.start||created.end>node.end||called.end>node.start
          ||text(copy['model'])!==loop['model'])return invalid('Source copy requires its original contained constructor and earlier child.');
      text(copy['parent']);text(copy['target']);const fields=list(copy['fields']),names=new Set<string>();
      if(fields.length===0)return invalid('Source copy retains every scalar constructor slot.');
      for(const entry of fields){const field=object(entry,['name','type','node']),name=text(field['name']),at=span(field['node']);
        if(name==='parent'||names.has(name)||at.start<created.start||at.end>created.end
            ||!['int','text','email','bool','decimal','money','date','datetime','duration','currency'].includes(text(field['type'])))return invalid('Source copy requires unique original scalar fields.');
        names.add(name);
      }
    }
    const maximum=loop['maximum'];
    if(!/^[a-f0-9]{64}$/.test(id)||ids.has(id)||!Number.isSafeInteger(maximum)||
        (maximum as number)<1||(maximum as number)>200)return invalid('Source loop identity or finite bound is invalid.');
    ids.add(id);total+=maximum as number;
  }
  if(total>200)return invalid('Source loop complete domain inventory exceeds its finite budget.');
  return deepFreeze(raw) as unknown as NonNullable<ScenarioResultDisclosurePlan['sourceLoops']>;
}

/** A finite source loop inventory is a budget and correspondence fence,
 * never an independent owner scan or event producer. */
function checkSourceEmissions(value:unknown,source:unknown):NonNullable<ScenarioResultDisclosurePlan['sourceEmissions']> {
  const span=(value:unknown):{readonly start:number;readonly end:number}=>{const node=object(value,['start','end']);
    if(!Number.isSafeInteger(node['start'])||!Number.isSafeInteger(node['end'])||
        (node['start'] as number)<0||(node['end'] as number)<=(node['start'] as number))return invalid('Source loop needs exact nonempty original spans.');
    return node as unknown as {readonly start:number;readonly end:number};};
  const raw=object(dataCopy(value),['source','owner','loops']); origin(raw['source']);
  if(stableStringify(raw['source'])!==stableStringify(source))return invalid('Source loop origin differs from its owner.');
  text(raw['owner']); const loops=list(raw['loops']); const ids=new Set<string>(); let total=0;
  if(loops.length===0)return invalid('Source loop inventory must be complete and nonempty.');
  for(const entry of loops){
    const loop=object(entry,['id','node','domain','maximum','parameter','parentModel','model','event','handler']);
    const id=text(loop['id']),node=span(loop['node']),domain=span(loop['domain']);
    if(domain.start<node.start||domain.end>node.end)return invalid('Source loop domain left its original statement.');
    for(const key of ['parameter','parentModel','model','event'])text(loop[key]);
    if(loop['handler']!==null)text(loop['handler']);
    const maximum=loop['maximum'];
    if(!/^[a-f0-9]{64}$/.test(id)||ids.has(id)||!Number.isSafeInteger(maximum)||
        (maximum as number)<1||(maximum as number)>500)return invalid('Source loop identity or finite bound is invalid.');
    ids.add(id);total+=maximum as number;
  }
  if(total>500)return invalid('Source loop complete emission inventory exceeds its finite budget.');
  return deepFreeze(raw) as unknown as NonNullable<ScenarioResultDisclosurePlan['sourceEmissions']>;
}

/** Loader checker; callers cannot turn this data into a bound generated def. */
function checkRetainedGuardedHandler(value: unknown, source: unknown): void {
  const frame=object(value,['source','owner','event','node','rules']);
  origin(frame['source']);
  const node=object(frame['node'],['start','end']);
  const rules=list(frame['rules']).map(text);
  if(stableStringify(frame['source'])!==stableStringify(source) ||
      !text(frame['owner']).includes('.') || !text(frame['event']).includes('.') ||
      !Number.isSafeInteger(node['start']) || !Number.isSafeInteger(node['end']) ||
      (node['start'] as number)<0 || (node['end'] as number)<=(node['start'] as number) ||
      rules.length===0 || new Set(rules).size!==rules.length) {
    return invalid('retained SEND frame lacks its complete original handler and guard census.');
  }
}

export function checkScenarioResultDisclosurePlan(value: unknown): ScenarioResultDisclosurePlan {
  const plan = object(dataCopy(value), ['version', 'source', 'returns',
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value,'retainedGuardedHandler')?['retainedGuardedHandler']:[]),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value,'sourceLoops')?['sourceLoops']:[]),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value,'sourceEmissions')?['sourceEmissions']:[]),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'queries') ? ['queries'] : []),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'eventDecision') ? ['eventDecision'] : []),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'termDecision') ? ['termDecision'] : []),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'leaveRequestDecision') ? ['leaveRequestDecision'] : []),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'leaveDecideDecision') ? ['leaveDecideDecision'] : []),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'referRejectDecision') ? ['referRejectDecision'] : []),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'memberRetryDecision') ? ['memberRetryDecision'] : []),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'invoiceOverdueDecision') ? ['invoiceOverdueDecision'] : []),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'rentMovementRefundDecision') ? ['rentMovementRefundDecision'] : []),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'invoiceCollectDecision') ? ['invoiceCollectDecision'] : []),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'invoiceIssueDecision') ? ['invoiceIssueDecision'] : []),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'rentNoticeDecision') ? ['rentNoticeDecision'] : []),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'observeVenueDecision') ? ['observeVenueDecision'] : []),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'successRenewalDecision') ? ['successRenewalDecision'] : []),

    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'purchaseReceiveAll') ? ['purchaseReceiveAll'] : []),
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'eventNoticeAudit') ? ['eventNoticeAudit'] : [])]);
  if (plan['version'] !== 1) return invalid('unsupported dependency plan version.');
  origin(plan['source']);
  if(Object.hasOwn(plan,'sourceLoops'))checkSourceLoops(plan['sourceLoops'],plan['source']);
  if(Object.hasOwn(plan,'sourceEmissions'))checkSourceEmissions(plan['sourceEmissions'],plan['source']);
  if(Object.hasOwn(plan,'sourceLoops') && Object.hasOwn(plan,'sourceEmissions'))return invalid('Independent source loop execution modes cannot be combined.');
  if (Object.hasOwn(plan, 'eventDecision')) checkEventDecisionPlan(plan['eventDecision'], plan['source']);
  if (Object.hasOwn(plan, 'termDecision')) checkTermDecisionPlan(plan['termDecision'], plan['source']);
  if (Object.hasOwn(plan, 'leaveRequestDecision')) checkLeaveRequestDecisionPlan(plan['leaveRequestDecision'], plan['source']);
  if (Object.hasOwn(plan, 'leaveDecideDecision')) checkLeaveDecideDecisionPlan(plan['leaveDecideDecision'], plan['source']);
  if (Object.hasOwn(plan, 'referRejectDecision')) checkReferRejectDecisionPlan(plan['referRejectDecision'], plan['source']);
  if (Object.hasOwn(plan, 'memberRetryDecision')) checkMemberRetryDecisionPlan(plan['memberRetryDecision'], plan['source']);
  if (Object.hasOwn(plan, 'invoiceOverdueDecision')) checkInvoiceOverdueDecisionPlan(plan['invoiceOverdueDecision'], plan['source']);
  if (Object.hasOwn(plan, 'rentMovementRefundDecision')) checkRentMovementRefundDecisionPlan(plan['rentMovementRefundDecision'], plan['source']);
  if (Object.hasOwn(plan, 'invoiceCollectDecision')) checkInvoiceCollectDecisionPlan(plan['invoiceCollectDecision'], plan['source']);
  if (Object.hasOwn(plan, 'invoiceIssueDecision')) checkInvoiceIssueDecisionPlan(plan['invoiceIssueDecision'], plan['source']);
  if (Object.hasOwn(plan, 'rentNoticeDecision')) checkRentNoticeDecisionPlan(plan['rentNoticeDecision'], plan['source']);
  if (Object.hasOwn(plan, 'observeVenueDecision')) checkObserveVenueDecisionPlan(plan['observeVenueDecision'], plan['source']);
  if (Object.hasOwn(plan, 'successRenewalDecision')) checkSuccessRenewalDecisionPlan(plan['successRenewalDecision'], plan['source']);
  if (Object.hasOwn(plan, 'purchaseReceiveAll')) checkPurchaseAllPlan(plan['purchaseReceiveAll'], plan['source']);
  if (Object.hasOwn(plan, 'eventNoticeAudit')) checkEventNoticeAuditPlan(plan['eventNoticeAudit'], plan['source']);
  const queries = checkQueries(plan['queries'] ?? []);
  const returns = list(plan['returns']);
  if (Object.hasOwn(plan,'retainedGuardedHandler')) {
    checkRetainedGuardedHandler(plan['retainedGuardedHandler'],plan['source']);
    if(returns.length!==0 || queries.length!==0 || Object.keys(plan).some(key=>
        !['version','source','returns','queries','retainedGuardedHandler'].includes(key))) {
      return invalid('retained SEND frame cannot publish returns, query grants or another decision mode.');
    }
  } else if (returns.length === 0) return invalid('at least one checked return path required.');
  const ids = new Set<string>(); const dependencies = new Map<string, string>();
  for (const entry of returns) {
    const returned = object(entry, ['id', 'source', 'dependencies', 'influences',
      ...(typeof entry === 'object' && entry !== null && Object.hasOwn(entry, 'intrinsics') ? ['intrinsics'] : []),
      ...(typeof entry === 'object' && entry !== null && Object.hasOwn(entry, 'projection') ? ['projection'] : [])]); const id = text(returned['id']);
    origin(returned['source']);
    if (ids.has(id)) return invalid('duplicate return identity.'); ids.add(id);
    const influences = list(returned['influences']);
    for (const item of influences) {
      const influence = object(item, ['id', 'kind', ...(typeof item === 'object' && item !== null && Object.hasOwn(item, 'queryId') ? ['queryId'] : [])]); text(influence['id']);
      if (!['query-existence', 'query-cardinality', 'query-membership', 'query-order', 'absent-reference'].includes(text(influence['kind']))) {
        return invalid('unknown return influence.');
      }
    }
    checkQueryProjection(returned, queries);
    const local = new Set<string>();
    for (const item of list(returned['dependencies'])) {
      const dependency = object(item, ['id', 'source', 'role', 'model', 'field', 'type',
        ...(typeof item === 'object' && item !== null && Object.hasOwn(item, 'queryId') ? ['queryId'] : [])]);
      origin(dependency['source']);
      const depId = text(dependency['id']); text(dependency['model']);
      if (dependency['role'] !== 'data' && dependency['role'] !== 'control') return invalid('unknown dependency role.');
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(text(dependency['field']))) return invalid('only declared direct stored fields or reserved row metadata are supported.');
      dependencyType(dependency['type']);
      if (Object.hasOwn(dependency, 'queryId')) {
        const queryId = text(dependency['queryId']);
        const query = queries.find(query => query.id === queryId);
        if (query === undefined || !influences.some(item => (item as Record<string, unknown>)['queryId'] === queryId) ||
            stableStringify(query.source) !== stableStringify(dependency['source'])) {
          return invalid('candidate-only dependency requires its same source query consumed by this return.');
        }
      }
      const encoded = stableStringify(dependency);
      if (local.has(depId) || (dependencies.has(depId) && dependencies.get(depId) !== encoded)) return invalid('dependency identity drifts.');
      local.add(depId); dependencies.set(depId, encoded);
    }
    for (const item of list(Object.hasOwn(returned, 'intrinsics') ? returned['intrinsics'] : [])) {
      const kind = (item as Record<string, unknown>)?.['kind'];
      const dependency = object(item, ['id', 'source', 'role', 'type', 'kind',
        ...(kind === 'admitted-reference-version' ? ['parameter', 'model'] : kind === 'admitted-input' ? ['parameter'] : [])]);
      origin(dependency['source']); const depId = text(dependency['id']);
      if (dependency['role'] !== 'data' && dependency['role'] !== 'control') return invalid('unknown intrinsic role.');
      if (kind === 'operation-id') {
        if (dependency['type'] !== 'text') return invalid('operation identity requires text wire.');
      } else if (kind === 'admitted-input') {
        if (!/^[A-Za-z_][A-Za-z0-9_]*(\/[A-Za-z_][A-Za-z0-9_]*)*$/.test(text(dependency['parameter'])) || !primitiveInputType(dependency['type']) && !(plan['eventNoticeAudit']!==undefined && dependency['parameter']==='eventKind' && dependency['type']==='enum(confirmation,change,cancellation)')) {
          return invalid('admitted input requires a declared singular parameter path and supported primitive type.');
        }
      } else if (kind === 'admitted-reference-version') {
        text(dependency['model']);
        if (!/^[A-Za-z_][A-Za-z0-9_]*(\/[A-Za-z_][A-Za-z0-9_]*)*$/.test(text(dependency['parameter'])) || dependency['type'] !== 'int') {
          return invalid('original reference version requires a declared singular parameter path and int wire.');
        }
      } else return invalid('unsupported intrinsic dependency.');
      const encoded = stableStringify(dependency);
      if (local.has(depId) || (dependencies.has(depId) && dependencies.get(depId) !== encoded)) return invalid('dependency identity drifts.');
      local.add(depId); dependencies.set(depId, encoded);
    }
  }
  if (dependencies.size > MAX_ITEMS) return invalid('dependency closure exceeds its finite budget.');
  return deepFreeze(plan as unknown as ScenarioResultDisclosurePlan);
}

interface ModelInventory {
  readonly fields: ReadonlyMap<string, CanTypeId | null>;
  readonly secrets: readonly string[];
  readonly withheld: readonly string[];
}
/** Candidate syntax is never enough: binding also checks both owning model
 * inventories and the value namespace; saved decoding needs a committed row. */
function modelResultType(type: unknown): ModelName | undefined {
  if (typeof type !== 'string') return undefined;
  try {
    const parsed = parseTypeId(type);
    return printTypeId(parsed) === type && parsed.base.kind === 'nominal' && parsed.base.path.includes('.') &&
      !parsed.array && !parsed.nullable && !parsed.requiredArray ? type as ModelName : undefined;
  } catch { return undefined; }
}
function modelResultWire(result: unknown): RecordId {
  return text(object(result, ['id'])['id']) as RecordId;
}
interface BoundPlan {
  /** Execution only: source decisions convey no saved-result association. */
  readonly sourceRequireOnly?: true;
  anyQueries: ReadonlyMap<string, ScenarioQueryAnyProfile>;
  readonly eventDecision?: EventDecisionPlan;
  readonly termDecision?: TermDecisionPlan;
  readonly leaveRequestDecision?: LeaveRequestDecisionPlan;
  readonly leaveDecideDecision?: LeaveDecideDecisionPlan;
  readonly referRejectDecision?: ReferRejectDecisionPlan;
  readonly memberRetryDecision?: MemberRetryDecisionPlan;
  readonly invoiceOverdueDecision?: InvoiceOverdueDecisionPlan;
  readonly rentMovementRefundDecision?: RentMovementRefundDecisionPlan;
  readonly invoiceCollectDecision?: InvoiceCollectDecisionPlan;
  readonly invoiceIssueDecision?: InvoiceIssueDecisionPlan;
  readonly observeVenueDecision?: ObserveVenueDecisionPlan;
  readonly successRenewalDecision?: SuccessRenewalDecisionPlan;
  readonly rentNoticeDecision?: RentNoticeDecisionPlan;
  readonly plan: ScenarioResultDisclosurePlan; readonly type: CanTypeId; readonly models: ReadonlyMap<ModelName, ModelInventory>;
  readonly resultModel: ModelName | undefined;
  readonly inputs: readonly CanonicalInputDef[];
  readonly arrays: GeneratedOperationDef['inputArrays']; readonly nullableRefs: NonNullable<GeneratedOperationDef['inputNullableRefs']>;
  readonly valueSchema: NormalizedSchema | undefined; readonly parameterStyle: boolean;
  readonly artifactModels: ReadonlyMap<ModelName, ArtifactModel>; readonly valueTypes: CanonicalValueTypes | undefined;
  readonly canonicalModels: readonly CanonicalModelDescriptor[];
  readonly idDependencies: ReadonlyMap<string, ScenarioResultDisclosurePlan['returns'][number]['dependencies'][number]>;
  readonly namedEnumDependencies: ReadonlyMap<string, ScenarioResultDisclosurePlan['returns'][number]['dependencies'][number]>;
  readonly narrowedDependencies: ReadonlyMap<string, ScenarioNarrowedFieldBinding>;
  readonly nominalDependencies: ReadonlyMap<string, { readonly dependency: ScenarioResultDisclosurePlan['returns'][number]['dependencies'][number];
    readonly profile: StoredNominalFieldProfile }>;
  readonly referenceDependencies: ReadonlyMap<string, { readonly dependency: ScenarioResultDisclosurePlan['returns'][number]['dependencies'][number];
    readonly profile: StoredReferenceFieldProfile }>;
  readonly fileDependencies: ReadonlyMap<string, { readonly dependency: ScenarioResultDisclosurePlan['returns'][number]['dependencies'][number];
    readonly profile: ScenarioFileFieldProfile }>;
}
const boundPlans = new WeakMap<GeneratedOperationDef, BoundPlan>();
const invokedPlans = new WeakSet<GeneratedOperationDef>();
/** Invoke uses the private installed plan census for scope snapshots, including
 * execution-only frames whose public result has no disclosure metadata. */
export function hasScenarioExecutionPlan(def: GeneratedOperationDef): boolean {
  return boundPlans.has(def);
}

/** Literal installed Files adapter, bound by the checked owning loader. Saved
 * facts grant no access; every physical check consumes the current receiver. */
export interface ScenarioReceiptFileProducer {
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly app: string;
  readonly revalidate: (retained: RetainedFinalizedFile, receiver: FinalizedFileReceiver) => boolean | Promise<boolean>;
}
export interface ScenarioReceiptFileAssignmentLocator {
  readonly model: ModelName;
  readonly recordId: RecordId;
  readonly field: string;
}
export interface ScenarioReceiptFileAssignmentInput extends ScenarioReceiptFileAssignmentLocator {
  readonly observation: FinalizedFileObservation;
}
const fileProducers = new WeakMap<GeneratedOperationDef, ScenarioReceiptFileProducer>();
export function bindScenarioReceiptFileProducer(def: GeneratedOperationDef, producer: ScenarioReceiptFileProducer): void {
  const bound = boundPlans.get(def);
  if (bound === undefined || invokedPlans.has(def) || fileProducers.has(def)) return invalid('File producer requires one checked source binding before execution.');
  const own = object(producer, ['source', 'app', 'revalidate']);
  const source = dataCopy(own['source']); origin(source);
  if (typeof own['revalidate'] !== 'function' || stableStringify(source) !== stableStringify(bound.plan.source)) {
    return invalid('File producer differs from its owning checked callable.');
  }
  fileProducers.set(def, Object.freeze({ source: deepFreeze(source) as ScenarioResultDisclosurePlan['source'],
    app: text(own['app']), revalidate: own['revalidate'] as ScenarioReceiptFileProducer['revalidate'] }));
}
function fileLocatorKey(locator: ScenarioReceiptFileAssignmentLocator): string {
  return stableStringify([locator.model, locator.recordId, locator.field]);
}
type AssignmentField = { readonly type: CanTypeId; readonly direct: ScenarioFileFieldProfile } |
  { readonly type: CanTypeId; readonly nominal: FileReferenceProfile };
const assignmentFields = new WeakMap<BoundPlan, Map<string, AssignmentField>>();
/** Whole owning declarations select the existing census; values cannot select a profile. */
function assignmentField(bound: BoundPlan, model: ModelName, field: string): AssignmentField {
  const key = stableStringify([model, field]);
  let fields = assignmentFields.get(bound);
  const existing = fields?.get(key); if (existing !== undefined) return existing;
  const declarations = bound.artifactModels.get(model)?.fields.filter(value => value.name === field);
  const declaration = declarations?.[0];
  if (declarations?.length !== 1 || declaration === undefined || declaration.default?.kind === 'derived') return invalid('exact stored File assignment declaration required.');
  let profile: AssignmentField;
  if (declaration.field.kind === 'file') {
    const direct = scenarioFileField(bound, model, field); profile = Object.freeze({ type: direct.type, direct });
  } else {
    if (declaration.field.kind !== 'nominal' && declaration.field.kind !== 'other') return invalid('stored File assignment requires an owning File-bearing nominal.');
    const nominal = bindFileReferenceProfile({ artifactModels: bound.artifactModels, canonicalModels: bound.canonicalModels,
      ...(bound.valueTypes === undefined ? {} : { valueTypes: bound.valueTypes }),
      ...(bound.valueSchema === undefined ? {} : { valueSchema: bound.valueSchema }) }, model, field);
    storedNominalType(nominal.type);
    if (!nominal.fileBearing) return invalid('stored assignment declaration has no File leaves.');
    profile = Object.freeze({ type: nominal.type, nominal });
  }
  if (fields === undefined) { fields = new Map(); assignmentFields.set(bound, fields); }
  fields.set(key, profile); return profile;
}
function assignmentRefs(profile: AssignmentField, wire: unknown): readonly string[] {
  return 'direct' in profile ? scenarioFileWireRefs(profile.direct, wire) : fileReferenceOccurrences(profile.nominal, wire).map(value => value.ref);
}
function hasNominalAssignments(bound: BoundPlan): boolean {
  for (const [model, declaration] of bound.artifactModels) for (const field of declaration.fields) {
    if (field.field.kind !== 'nominal' && field.field.kind !== 'other') continue;
    try { if ('nominal' in assignmentField(bound, model, field.name)) return true; }
    catch { /* A nonreceiving declaration cannot authorize assignment binding. */ }
  }
  return false;
}
function fileReceiver(app: string, actor: string | null, team: string | null): FinalizedFileReceiver {
  if (actor === null) return invalid('File receiving identity requires an admitted actor.');
  return Object.freeze({ app, team: team ?? actor, owner: team ?? actor, principal: actor });
}
/** Consume the genuine opaque observation synchronously while the exact root
 * invocation is active. Neither copied calls nor native File values attest it. */
export function observeScenarioReceiptFileAssignment(call: AdmittedCall, store: StoragePort,
  input: ScenarioReceiptFileAssignmentInput): void {
  let state: Capture | undefined;
  try {
    state = capture(call, store);
    assertScenarioReceiptExecution(call, store);
    if (activeCalls.has(call) || state.pending !== 0) return invalid('File capture requires the actual active root call.');
    const own = object(input, ['model', 'recordId', 'field', 'observation']);
    const locator = { model: text(own['model']) as ModelName, recordId: text(own['recordId']) as RecordId, field: text(own['field']) };
    assignmentField(state.bound, locator.model, locator.field);
    const producer = fileProducers.get(call.def as GeneratedOperationDef);
    if (producer === undefined || producer.app !== call.context.app) return invalid('matching installed File producer required.');
    const receiver = fileReceiver(producer.app, call.context.actor?.userId ?? null, call.context.team?.teamId ?? null);
    const file = readLiveScenarioFile(own['observation'], receiver);
    if (file === null) return invalid('genuine live receiving File observation required.');
    const key = fileLocatorKey(locator);
    if (state.files.length >= MAX_ITEMS || state.files.some(entry => fileLocatorKey(entry) === key && entry.file.ref === file.ref)) {
      return invalid('duplicate or unbounded File capture.');
    }
    state.files.push(Object.freeze({ ...locator, file }));
  } catch (error) {
    if (state !== undefined) state.poisoned = true;
    const owner = membershipOwner(call); if (owner !== undefined) owner.capture.poisoned = true;
    throw error;
  }
}

export interface ScenarioReceiptCallSite {
  readonly id: string;
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly kind: 'operation' | 'invocation';
  readonly targets: readonly { readonly operation: string; readonly interface: CanonicalOperationDescriptor }[];
  /** null preserves an owning target's opaque/undeclared result fact. */
  readonly resultType: CanTypeId | null;
  /** Checked original stored-field occurrence for this exact static CALL slot. */
  readonly fileInputs?: readonly ({ readonly name: string; readonly dependencyId: string } |
    { readonly name: string; readonly parentParameter: string })[];
}
export interface ScenarioReceiptCallFrame {
  /** Exact invoking root or active child; private native lifetimes key on it. */
  readonly parent: AdmittedCall;
  readonly call: AdmittedCall;
  readonly session: Pick<OwnerMutationSession, 'views' | 'read' | 'stage'>;
  /** Genuine native guards join the same outer commit, even for void callees. */
  readonly guard: (value: NonNullable<ExecutionEffects['guards']>[number]) => void;
}
/** Exact source/callable verification belongs to Dev's owning loader. This
 * binder checks transport correspondence and binds literal native adapters
 * once; neither request metadata nor adapter shape attests executable bytes.
 * prepare preserves native protected references while converting actual
 * authored inputs to canonical wire. InvocationRef bound args are encoded by
 * State from the selected checked target schema and cannot be overridden. */
export interface ScenarioReceiptCallProducer {
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly app: string;
  readonly registry: OperationRegistry;
  readonly sites: readonly ScenarioReceiptCallSite[];
  readonly prepare: (def: GeneratedOperationDef, inputs: Readonly<Record<string, unknown>>, parent: AdmittedCall) => ClosedInputs | Promise<ClosedInputs>;
  readonly execute: (frame: ScenarioReceiptCallFrame) => Promise<unknown>;
}
interface BoundCalls {
  readonly producer: ScenarioReceiptCallProducer;
  readonly sites: readonly ScenarioReceiptCallSite[];
  readonly targets: ReadonlyMap<string, GeneratedOperationDef>;
}
const callProducers = new WeakMap<GeneratedOperationDef, BoundCalls>();
/** Finite source-copy budgets compose actual checked child plans. The caller
 * SET aliases the child's created result; it adds no second row identity. */
function sourceCopyLimits(plan:ScenarioResultDisclosurePlan,children:readonly {
  readonly name:string;readonly result:string|undefined;readonly plan:ScenarioResultDisclosurePlan;
}[]):{readonly maxRows:number;readonly maxWork:number;readonly maxWrites:number}|undefined{
  const own=plan.sourceLoops;
  if(own===undefined||!own.loops.some(loop=>loop.copy!==undefined))return undefined;
  const [copyLoop]=own.loops,copy=copyLoop?.copy;
  if(own.loops.length!==1||copyLoop===undefined||copy===undefined||children.length!==1)return invalid('Source copy budget requires its exact sole constructor loop and child.');
  const [child]=children,loops=child?.plan.sourceLoops;
  const [updated]=loops?.loops??[];
  if(child===undefined||child.name!==copy.target||child.result!==copyLoop.parentModel||loops?.owner!==child.name
      ||loops.loops.length!==1||updated===undefined||updated.copy!==undefined||updated.model!==copyLoop.parentModel){
    return invalid('Source copy budget lacks its complete original update/create child.');
  }
  const repeated=copyLoop.maximum+updated.maximum;
  return Object.freeze({maxRows:MAX_ITEMS+repeated,maxWork:(MAX_ITEMS+repeated)*MAX_ITEMS*2,maxWrites:repeated+2});
}
function sourceCopyDefinitionLimits(def:GeneratedOperationDef):ReturnType<typeof sourceCopyLimits>{
  const plan=boundPlans.get(def)?.plan;
  if(plan?.sourceLoops?.loops.some(loop=>loop.copy!==undefined)!==true)return undefined;
  const calls=callProducers.get(def);
  if(calls===undefined||calls.sites.length!==1||calls.targets.size!==1)return invalid('Source copy needs its actual one bound child call.');
  const children=[...calls.targets.values()].map(child=>{
    const bound=boundPlans.get(child);
    if(bound===undefined||callProducers.get(child)?.sites.length)return invalid('Source copy child must retain its complete nonrecursive owner plan.');
    return {name:child.name,result:child.descriptor.result?.type,plan:bound.plan};
  });
  return sourceCopyLimits(plan,children);
}
/** A composed copy can retain source and target rows plus owning field
 * inventories. Only this independently checked finite graph gets the larger
 * JSON traversal; ordinary wire data retains20k nodes and depth32. */
function sourceCopyDataBudget(limits:ReturnType<typeof sourceCopyLimits>):number{
  return limits===undefined?20_000:20_000+limits.maxRows*MAX_ITEMS*4;
}
type CurrentScenarioReceiptSource=Pick<ProjectScenarioReceiptInput,'registry'|'app'|'identity'>;
function savedSourceCopyDataBudget(receipt:unknown,current?:CurrentScenarioReceiptSource):number{
  if(current===undefined)return 20_000;
  const own=(value:unknown,key:string):unknown=>{
    if(typeof value!=='object'||value===null)return undefined;
    const member=Object.getOwnPropertyDescriptor(value,key);
    if(member!==undefined&&(!('value' in member)||!member.enumerable))return invalid('Saved copy header must contain own enumerable data.');
    return member?.value;
  };
  const identity=object(dataCopy(own(receipt,'identity')),['app','owner','principal','operation','operationId']);
  const def=current.registry.get(text(identity['operation']) as Receipt['identity']['operation']);
  if(def===undefined||!isGeneratedOperationDef(def))return 20_000;
  const bound=boundPlans.get(def),limits=sourceCopyDefinitionLimits(def);
  if(limits===undefined)return 20_000;
  if(identity['app']!==current.app||identity['owner']!==(current.identity.team?.team_id??'app')
      ||identity['principal']!==(current.identity.actor?.user_id??'public')||referenceProducers.get(def)?.app!==current.app){
    throw new StateError('forbidden','Saved copy scope differs from its actual current bound source.');
  }
  const scenario=own(own(receipt,'outcome'),'scenario'),rawPlan=own(scenario,'plan');
  if(rawPlan===undefined)return 20_000;
  const plan=checkScenarioResultDisclosurePlan(dataCopy(rawPlan));
  if(bound===undefined||stableStringify(bound.plan)!==stableStringify(plan))return invalid('Saved copy source differs from its current independently bound plan.');
  const calls=dataCopy(own(scenario,'calls')),targets=callProducers.get(def)!.targets;
  const children=list(calls).map(raw=>{
    const child=own(raw,'scenario'),name=text(own(raw,'target')),target=targets.get(name),original=target===undefined?undefined:boundPlans.get(target);
    const childPlan=checkScenarioResultDisclosurePlan(dataCopy(own(child,'plan'))),result=text(own(child,'resultType'));
    if(original===undefined||original.type!==result||stableStringify(original.plan)!==stableStringify(childPlan)){
      return invalid('Saved copy child differs from its actual current bound callee.');
    }
    return {name,result,plan:childPlan};
  });
  // The claimed census must agree; it never chooses the allocation allowance.
  if(stableStringify(sourceCopyLimits(plan,children))!==stableStringify(limits))return invalid('Saved copy aggregate budget differs from its actual call graph.');
  return sourceCopyDataBudget(limits);
}

/** A read-only bound for this actual admitted source owner, never a request
 * budget or an authority issuer. begin/finalize rederive it independently. */
export function readScenarioReceiptSourceLoopBounds(call:AdmittedCall,store:StoragePort):{
  readonly maxRows:number;readonly maxWork:number;readonly maxWrites:number;
}{
  capture(call,store);
  return sourceCopyDefinitionLimits(call.def as GeneratedOperationDef)
    ??Object.freeze({maxRows:MAX_ITEMS,maxWork:10_000,maxWrites:MAX_ITEMS});
}

const activeCalls = new WeakMap<AdmittedCall, { readonly owner: ReceiptOwnerSession }>();
const retainedCallGuards = new WeakMap<AdmittedCall, readonly NonNullable<ExecutionEffects['guards']>[number][]>();

/** Definition-bound identities, never request frames or execution authority. */
export type ScenarioReceiptMembershipHandle = Readonly<object>;
export interface ScenarioReceiptMembershipProducer {
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly app: string;
  readonly sites: readonly ScenarioReceiptMembershipSite[];
  /** Dev's literal installed adapter consumes the actual privately staged
   * evaluated native argument pair once. It maps the actual native Team to
   * this call's exact verified Team pointer; a public id claim cannot do so. */
  readonly capture: (call: AdmittedCall, site: ScenarioReceiptMembershipSite, callIndex: number) => {
    readonly person: UserRef; readonly team: NonNullable<AdmittedCall['context']['team']>;
  };
}
interface BoundMemberships {
  readonly source: ScenarioResultDisclosurePlan['source']; readonly app: string;
  readonly capture: ScenarioReceiptMembershipProducer['capture'];
  readonly sites: readonly ScenarioReceiptMembershipSite[];
}
const membershipProducers = new WeakMap<GeneratedOperationDef, BoundMemberships>();
const sendMembershipProducers = new WeakMap<GeneratedOperationDef, BoundMemberships>();
const membershipHandles = new WeakMap<ScenarioReceiptMembershipHandle, {
  readonly def: GeneratedOperationDef; readonly bound: BoundMemberships;
  readonly site: ScenarioReceiptMembershipSite; readonly callIndex: number;
}>();

const sendMembershipHandles = new WeakMap<ScenarioReceiptMembershipHandle, { readonly def: GeneratedOperationDef; readonly bound: BoundMemberships; readonly site: ScenarioReceiptMembershipSite; readonly callIndex: number }>();

export interface ScenarioReceiptMembershipSourceAssociation {
  readonly logical: ScenarioResultDisclosurePlan['source'];
  readonly transport: ScenarioResultDisclosurePlan['source'];
}
const membershipSourceAssociations = new WeakMap<GeneratedOperationDef, ScenarioReceiptMembershipSourceAssociation>();
const membershipSourcesUsed = new WeakSet<GeneratedOperationDef>();

/** The verified native loader supplies both original logical source and its
 * actual emitted callable source. This binds that association to the genuine
 * loaded definition once; shape does not attest executable/source bytes. */
export function bindScenarioReceiptMembershipSource(def: GeneratedOperationDef,
  association: ScenarioReceiptMembershipSourceAssociation): void {
  const bound = boundPlans.get(def);
  if (bound === undefined || invokedPlans.has(def) || membershipSourcesUsed.has(def) || membershipSourceAssociations.has(def)) {
    return invalid('membership source association requires its actual checked definition once before use.');
  }
  const retained = dataCopy(association); object(retained, ['logical', 'transport']);
  origin(retained.logical); origin(retained.transport);
  if (stableStringify(retained.transport) !== stableStringify(bound.plan.source) ||
      retained.logical.path !== retained.transport.path || retained.logical.sha256 !== retained.transport.sha256) {
    return invalid('membership source association differs from its exact original source/installed callable.');
  }
  membershipSourceAssociations.set(def, deepFreeze(retained));
}
function membershipSource(def: GeneratedOperationDef, bound: BoundPlan): ScenarioResultDisclosurePlan['source'] {
  return membershipSourceAssociations.get(def)?.logical ?? bound.plan.source;
}

/** Internal sibling-component loader join; intentionally absent from barrels.
 * It cannot register a definition or grant an active execution. */
export function assertScenarioReceiptMembershipSource(def: GeneratedOperationDef,
  source: ScenarioResultDisclosurePlan['source']): void {
  const bound = boundPlans.get(def);
  if (bound === undefined || invokedPlans.has(def)) return invalid('membership source requires its actual checked definition before execution.');
  const actual = dataCopy(source); origin(actual);
  if (stableStringify(actual) !== stableStringify(membershipSource(def, bound))) return invalid('membership source differs from its owning checked callable.');
  membershipSourcesUsed.add(def);
}
/** Deferred dispatch-lifetime sibling join; intentionally absent from barrels.
 * Unlike the other producers, the dispatch producer binds at drive-fence
 * setup, which inherently follows the staging invoke. The pre-execution veto
 * therefore does not apply here; the checked-source correspondence still
 * does. The source association itself remains established once before
 * execution, so no new correspondence can be invented late. Like the
 * pre-execution assert, this grants no execution frame. */
export function assertScenarioReceiptDispatchMembershipSource(def: GeneratedOperationDef,
  source: ScenarioResultDisclosurePlan['source']): void {
  const bound = boundPlans.get(def);
  if (bound === undefined) return invalid('dispatch membership source requires its actual checked definition.');
  const actual = dataCopy(source); origin(actual);
  if (stableStringify(actual) !== stableStringify(membershipSource(def, bound))) return invalid('membership source differs from its owning checked callable.');
  membershipSourcesUsed.add(def);
}
/** Bind once before execution at the existing verified source/callable loader
 * boundary. Transport validation is not JavaScript attestation. Handles are
 * returned in recipe/call order for exact active_member occurrences only. */
export function bindScenarioReceiptMembershipProducer(def: GeneratedOperationDef,
  producer: ScenarioReceiptMembershipProducer): readonly ScenarioReceiptMembershipHandle[] {
  if (membershipProducers.has(def)) return invalid('membership producer requires one checked source binding before execution.');
  object(producer, ['source', 'app', 'sites', 'capture']);
  if (typeof producer.capture !== 'function') return invalid('literal loader membership capture required.');
  const source = dataCopy(producer.source); origin(source); text(producer.app);
  assertScenarioReceiptMembershipSource(def, source);
  const sites = checkScenarioReceiptMembershipSites(producer.sites);
  if (sites.some(site => site.stage === 'read-policy' || site.stage === 'read-predicate' || site.stage === 'send-dispatch')) return invalid('owner membership producer cannot bind current-read or dispatch lifetimes.');
  if (sites.some(site => site.owner !== def.name || stableStringify(site.source) !== stableStringify(source))) return invalid('membership recipe differs from its canonical owning source/callable.');
  const bound: BoundMemberships = Object.freeze({ source: deepFreeze(source), app: producer.app, sites, capture: producer.capture });
  const handles: ScenarioReceiptMembershipHandle[] = [];
  for (const site of sites) site.calls.forEach((call, callIndex) => {
    if (call.target.kind !== 'builtin' || call.target.id !== 'active_member') return;
    const handle = Object.freeze({}); membershipHandles.set(handle, { def, bound, site, callIndex }); handles.push(handle);
  });
  if (handles.length === 0) return invalid('membership producer requires its exact checked active_member occurrence.');
  membershipProducers.set(def, bound);
  return Object.freeze(handles);
}

/** Separate source SEND lifetime, never a deferred Work execution handle.
 * Bind after the exact framework guard inventory at the verified loader. */
export function bindScenarioReceiptSendMembershipProducer(def: GeneratedOperationDef,
  producer: ScenarioReceiptMembershipProducer): readonly ScenarioReceiptMembershipHandle[] {
  if (sendMembershipProducers.has(def)) return invalid('one checked source SEND membership binding required.');
  object(producer, ['source', 'app', 'sites', 'capture']);
  if (typeof producer.capture !== 'function') return invalid('literal source SEND argument capture required.');
  const source = dataCopy(producer.source); origin(source); text(producer.app);
  assertScenarioReceiptMembershipSource(def, source);
  const guards = frameworkProducers.get(def)?.sendGuards;
  const sites = checkScenarioReceiptMembershipSites(producer.sites);
  if (guards === undefined || sites.some(site => site.stage !== 'send-dispatch' || site.owner !== def.name ||
      stableStringify(site.source) !== stableStringify(source) || !guards.some(guard =>
        stableStringify(guard.node) === stableStringify(site.node)))) return invalid('source SEND recipe lacks its exact checked guard occurrence.');
  const bound: BoundMemberships = Object.freeze({ source: deepFreeze(source), app: producer.app, sites, capture: producer.capture });
  const handles: ScenarioReceiptMembershipHandle[] = [];
  for (const site of sites) site.calls.forEach((call, callIndex) => {
    if (call.target.kind !== 'builtin' || call.target.id !== 'active_member') return;
    const handle = Object.freeze({}); sendMembershipHandles.set(handle, { def, bound, site, callIndex }); handles.push(handle);
  });
  if (handles.length === 0) return invalid('source SEND requires its exact checked active_member occurrence.');
  sendMembershipProducers.set(def, bound);
  return Object.freeze(handles);
}

function membershipOwner(call: AdmittedCall): ReceiptOwnerSession | undefined {
  const context = typeof call === 'object' && call !== null ? Object.getOwnPropertyDescriptor(call, 'context') : undefined;
  return ownerSessions.get(call) ?? (context !== undefined && 'value' in context && typeof context.value === 'object' &&
    context.value !== null ? ownerContexts.get(context.value) : undefined);
}
/** Internal observer join shared with the separate genuine dispatch lifetime.
 * Intentionally absent from public barrels; this grants no execution frame. */
export async function readScenarioCurrentMembership(reader: MembershipReader, team: string, person: string): Promise<boolean> {
  const found = checkedMembershipFact(await reader.findMembership(team, person), team, person);
  if (found === null) return false;
  // Preserve this execution observer's existing separate enrollment budget.
  list(found.roles);
  return found.status === 'active';
}

/** Evaluate at the authored expression point, using only Dev's actual capture
 * and Invoke's private Identity reader. Positive and negative decisions join
 * the mandatory outer guard ledger; source callbacks never run at commit.
 * This component does not supply saved return/query membership closure. */
export async function evaluateScenarioReceiptMembership(call: AdmittedCall, store: StoragePort,
  input: { readonly site: ScenarioReceiptMembershipHandle }): Promise<boolean> {
  return evaluateOwnerMembership(call, store, input, false);
}

export async function evaluateScenarioReceiptSendMembership(call: AdmittedCall, store: StoragePort,
  input: { readonly site: ScenarioReceiptMembershipHandle }): Promise<boolean> {
  return evaluateOwnerMembership(call, store, input, true);
}

async function evaluateOwnerMembership(call: AdmittedCall, store: StoragePort,
  input: { readonly site: ScenarioReceiptMembershipHandle }, send: boolean): Promise<boolean> {
  let owner = membershipOwner(call), state: Capture | undefined; let acquired = false;
  try {
    state = capture(call, store); owner = ownerSessions.get(call);
    object(input, ['site']);
    const issued = (send ? sendMembershipHandles : membershipHandles).get(input.site);
    if (owner === undefined || owner.session === null || issued === undefined || issued.def !== call.def ||
        (send ? sendMembershipProducers : membershipProducers).get(issued.def) !== issued.bound || issued.bound.app !== call.context.app ||
        stableStringify(issued.bound.source) !== stableStringify(membershipSource(issued.def, state.bound)) ||
        (send ? issued.site.stage !== 'send-dispatch' : issued.site.stage === 'send-dispatch') ||
        issued.site.stage === 'read-policy' || issued.site.stage === 'read-predicate') return invalid('membership requires its actual bound source lifetime, never a current-read or deferred dispatch execution.');
    ownerHealthy(owner);
    const event = owner.activeEventDecision;
    const eventNested = event?.call === call && owner.busy && owner.stage === 0 &&
      event.decision === (send ? 'when' : 'if') &&
      issued.site.stage === (send ? 'send-dispatch' : 'body-condition') &&
      issued.site.node.start === event.site.node.start && issued.site.node.end === event.site.node.end;
    const term = owner.activeTermDecision;
    const termNested = !send && term?.call === call && owner.busy && owner.stage === 0 &&
      issued.site.stage === 'body-condition' &&
      issued.site.node.start === term.site.node.start && issued.site.node.end === term.site.node.end;
    const leave = owner.activeLeaveDecision;
    const leaveNested = !send && state.bound.leaveRequestDecision !== undefined &&
      leave?.call === call && !owner.busy && owner.stage === 0 &&
      issued.site.stage === 'body-condition' &&
      issued.site.node.start === leave.profile.membershipSite.node.start &&
      issued.site.node.end === leave.profile.membershipSite.node.end;
    const leaveDecide = owner.activeLeaveDecideDecision;
    const leaveDecideNested = !send && state.bound.leaveDecideDecision !== undefined &&
      leaveDecide?.call === call && !owner.busy && owner.stage === 0 &&
      issued.site.stage === 'body-condition' &&
      issued.site.node.start === leaveDecide.profile.membershipSite.node.start &&
      issued.site.node.end === leaveDecide.profile.membershipSite.node.end;
    const refer = owner.activeOwnerDecision;
    const referNested = !send && state.bound.referRejectDecision !== undefined &&
      refer?.call === call && refer.owner === 'refer.reject_source' && !owner.busy && owner.stage === 0 &&
      issued.site.stage === 'body-condition' &&
      issued.site.node.start === state.bound.referRejectDecision.membershipSite.node.start &&
      issued.site.node.end === state.bound.referRejectDecision.membershipSite.node.end;
    const memberRetryNested = !send && state.bound.memberRetryDecision !== undefined &&
      refer?.call === call && refer.owner === 'member_terms.retry_collection' && !owner.busy && owner.stage === 0 &&
      issued.site.stage === 'leading-require' &&
      issued.site.node.start === state.bound.memberRetryDecision.membershipSite.node.start &&
      issued.site.node.end === state.bound.memberRetryDecision.membershipSite.node.end;
    const rentRefundNested = !send && state.bound.rentMovementRefundDecision !== undefined &&
      refer?.call === call && refer.owner === 'rent_reservations.refund_movement_credit' &&
      !owner.busy && owner.stage === 0 && issued.site.stage === 'leading-require' &&
      issued.site.node.start === state.bound.rentMovementRefundDecision.membershipSite.node.start &&
      issued.site.node.end === state.bound.rentMovementRefundDecision.membershipSite.node.end;
    const priorPending = eventNested || termNested ? 1 : 0;
    if (owner.executingCall !== call || state.returnId !== null || state.pending !== priorPending || owner.capture.pending !== priorPending ||
        issued.site.stage === 'leading-require' && owner.stage !== 0 ||
        state.bound.leaveRequestDecision !== undefined && !leaveNested ||
        state.bound.leaveDecideDecision !== undefined && !leaveDecideNested ||
        state.bound.referRejectDecision !== undefined && !referNested ||
        state.bound.memberRetryDecision !== undefined && !memberRetryNested ||
        state.bound.rentMovementRefundDecision !== undefined && !rentRefundNested ||
        owner.callGuards.length >= MAX_ITEMS) return invalid('membership capture is concurrent, completed, stale or outside its authored stage.');
    const activeSend = owner.activeSend;
    if (send ? activeSend === null || activeSend.call !== call || activeSend.stage !== owner.stage ||
        stableStringify(activeSend.guard.node) !== stableStringify(issued.site.node) : activeSend !== null) return invalid('membership differs from its genuine owner or source SEND occurrence.');
    const query = state.queries.find(value => value.call === call && value.owner === owner && value.stage === owner!.stage && value.activeSlot !== null) ?? null;
    if (owner.busy && query === null && !eventNested && !termNested || !owner.busy && query !== null ||
        (eventNested || termNested) && query !== null) return invalid('membership query capture requires its actual active candidate slot.');
    const stage = owner.stage, slot = query?.activeSlot ?? null;
    state.pending += 1; acquired = true;
    // Synchronous literal capture consumes the native evaluated arguments once,
    // before any read can yield. Freeze only the validated scalar identity.
    const values = issued.bound.capture(call, issued.site, issued.callIndex);
    object(values, ['person', 'team']);
    const person = object(values.person, ['kind', 'id']);
    if (!isUserRef(values.person) || person['kind'] !== 'user' || !Object.isFrozen(values.person) ||
        values.team !== call.context.team || values.team === null ||
        values.team !== owner.call.context.team && (values.team.teamId !== owner.call.context.team?.teamId ||
          stableStringify(dataCopy(values.team)) !== stableStringify(dataCopy(owner.call.context.team)))) return invalid('membership capture requires its owning Values user and exact verified current Team pointer.');
    const teamId = text(values.team.teamId), userId = text(values.person.id), reader = scenarioReceiptMemberships(owner.call, store);
    const healthy = () => {
      capture(call, store); ownerHealthy(owner!);
      if (owner!.executingCall !== call || owner!.stage !== stage || owner!.activeSend !== activeSend || query !== null &&
          (query.activeSlot !== slot || query.complete) || state!.pending !== priorPending + 1 ||
          eventNested && owner!.activeEventDecision !== event ||
          termNested && owner!.activeTermDecision !== term ||
          leaveNested && owner!.activeLeaveDecision !== leave ||
          leaveDecideNested && owner!.activeLeaveDecideDecision !== leaveDecide ||
          (referNested || memberRetryNested || rentRefundNested) && owner!.activeOwnerDecision !== refer) {
        return invalid('membership read crossed its exact active call/query stage.');
      }
    };
    if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Membership observation moved beyond its admitted revision.');
    healthy();
    const observed = await readScenarioCurrentMembership(reader, teamId, userId); healthy();
    if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Membership read moved beyond its admitted revision.');
    healthy();
    owner.callGuards.push(Object.freeze({ name: `membership:${call.def.name}:${stage}:${owner.callGuards.length}`, evaluate: async () => {
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Membership checkpoint moved before outer commit.');
      const live = await readScenarioCurrentMembership(reader, teamId, userId);
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Membership recheck moved beyond the outer checkpoint.');
      return live === observed;
    } }));
    return observed;
  } catch (error) { if (state !== undefined) state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
  finally { if (acquired) state!.pending -= 1; }
}
/** Invoke consumes this private ledger independently of the root's trusted
 * admission bypass. Neither executor effects nor request data can omit it. */
export async function revalidateScenarioReceiptCalls(call: AdmittedCall): Promise<void> {
  for (const guard of retainedCallGuards.get(call) ?? []) {
    if (!await guard.evaluate()) throw new StateError('forbidden', `Child guard ${JSON.stringify(guard.name)} no longer holds at commit.`);
  }
  for (const check of retainedStoredFileChecks.get(call) ?? []) await check();
}
const retainedStoredFileChecks = new WeakMap<AdmittedCall, readonly (() => Promise<void>)[]>();

/** Native adapters bind only this literal live State-issued call. This
 * assertion cannot create a child or reactivate a completed call. */
export function assertScenarioReceiptCallExecution(call: AdmittedCall, store: StoragePort): void {
  const child = activeCalls.get(call);
  if (child === undefined) { assertScenarioReceiptExecution(call, store); return; }
  ownerHealthy(child.owner);
  if (child.owner.store !== store || child.owner.executingCall !== call || !Object.isFrozen(call)) return invalid('child capture requires its actual active owner frame.');
}

function callResultType(def: GeneratedOperationDef): CanTypeId | null {
  return def.descriptor.result?.type ?? null;
}
export function bindScenarioReceiptCallProducer(def: GeneratedOperationDef, producer: ScenarioReceiptCallProducer): void {
  const bound = boundPlans.get(def);
  if (bound === undefined || callProducers.has(def) || invokedPlans.has(def)) return invalid('call producer requires one checked source binding before execution.');
  if (typeof producer !== 'object' || producer === null || Array.isArray(producer) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(producer)) ||
      Reflect.ownKeys(producer).length !== 6 || ['source', 'app', 'registry', 'sites', 'prepare', 'execute'].some(key => {
        const member = Object.getOwnPropertyDescriptor(producer, key);
        return member === undefined || !('value' in member) || !member.enumerable;
      }) || typeof producer.prepare !== 'function' || typeof producer.execute !== 'function') return invalid('own closed loader call producer required.');
  const source = dataCopy(producer.source); origin(source); text(producer.app);
  if (stableStringify(source) !== stableStringify(bound.plan.source)) return invalid('call producer source differs from its checked parent.');
  const sites = list(dataCopy(producer.sites)) as unknown as ScenarioReceiptCallSite[];
  const names = new Set<string>(), targets = new Map<string, GeneratedOperationDef>();
  for (const site of sites) {
    object(site, ['id', 'source', 'kind', 'targets', 'resultType', ...(Object.hasOwn(site, 'fileInputs') ? ['fileInputs'] : [])]); origin(site.source); text(site.id);
    if (stableStringify(site.source) !== stableStringify(bound.plan.source)) return invalid('call occurrence differs from its owning checked source.');
    if (names.has(site.id) || !['operation', 'invocation'].includes(site.kind)) return invalid('unique checked call occurrence and operand kind required.');
    names.add(site.id);
    const alternatives = list(site.targets), local = new Set<string>();
    if (alternatives.length === 0 || site.kind === 'operation' && alternatives.length !== 1) return invalid('static call or finite invocation target inventory required.');
    for (const value of alternatives) {
      const target = object(value, ['operation', 'interface']); const name = text(target['operation']);
      const callee = producer.registry.get(name);
      if (callee === undefined || !isGeneratedOperationDef(callee) || callee.name !== name || local.has(name) ||
          stableStringify(dataCopy(callee.descriptor)) !== stableStringify(target['interface']) ||
          callResultType(callee) !== site.resultType) return invalid('call target or result disagrees with its checked owning interface.');
      local.add(name); targets.set(name, callee);
    }
    const slots = new Set<string>();
    for (const raw of list(site.fileInputs ?? [])) {
      const stored = typeof raw === 'object' && raw !== null && Object.hasOwn(raw, 'dependencyId');
      const slot = object(raw, stored ? ['name', 'dependencyId'] : ['name', 'parentParameter']);
      const name = text(slot['name']);
      const callee = targets.get(site.targets[0]!.operation)!;
      const field = callee.descriptor.inputs.find(field => field.name === name);
      if (site.kind !== 'operation' || slots.has(name)) return invalid('unique source File CALL slot required.');
      if (stored) {
        const dependency = text(slot['dependencyId']);
        if (!bound.fileDependencies.has(dependency) || field?.kind !== 'file' ||
            field.valueType !== 'file[]' || callee.inputArrays[name]?.required !== false) {
          return invalid('stored File CALL slot differs from its exact source dependency and ordinary File array parameter.');
        }
      } else {
        const parent = text(slot['parentParameter']);
        const sourceField = def.descriptor.inputs.find(input => input.name === parent);
        if (field?.kind !== 'file' || field.valueType !== 'file?' || field.required !== false ||
            sourceField?.kind !== 'file' || sourceField.valueType !== 'file?' || sourceField.required !== false ||
            sourceField.default !== undefined && (sourceField.default.kind !== 'literal' || sourceField.default.value !== null) ||
            Object.hasOwn(callee.inputArrays, name) || Object.hasOwn(def.inputArrays, parent)) {
          return invalid('forwarded File CALL slot differs from its original nullable parent and child inputs.');
        }
      }
      slots.add(name);
    }
  }
  callProducers.set(def, { producer: Object.freeze({ ...producer, source: deepFreeze(source), app: producer.app }),
    sites: deepFreeze(sites), targets });
}

function retainedCallScenario(call: AdmittedCall, result: unknown): Omit<ScenarioReceiptAssociation, 'changed' | 'calls'> {
  const state = captures.get(call), bound = boundPlans.get(call.def as GeneratedOperationDef);
  if (bound === undefined || state?.poisoned || state?.pending !== 0) return invalid('child omitted its complete checked result closure.');
  const returnId = state?.returnId ?? (bound.type === 'void' && bound.plan.returns.length === 1 &&
    bound.plan.returns[0]!.dependencies.length === 0 && (bound.plan.returns[0]!.intrinsics?.length ?? 0) === 0 ? bound.plan.returns[0]!.id : null);
  const returned = bound.plan.returns.find(entry => entry.id === returnId);
  if (returned === undefined) return invalid('child omitted its actual selected return.');
  resultWire(bound, result);
  requireQueryResult(state, returned, result);
  const observations = (state?.observations ?? []).filter(entry => returned.dependencies.some(dep => dep.id === entry.dependencyId));
  if (state.observations.some(entry => storedFileInputs.get(entry)?.used && !observations.includes(entry))) {
    return invalid('child return omitted an evaluated stored File CALL dependency.');
  }
  const intrinsics = (state?.intrinsics ?? []).filter(entry => returned.intrinsics?.some(dep => dep.id === entry.dependencyId));
  requireReturnDependencies(state, returned, observations);
  if (returned.intrinsics?.some(dep => !intrinsics.some(entry => entry.dependencyId === dep.id))) return invalid('child result intrinsic was not evaluated/captured.');
  return deepFreeze(dataCopy({ kind: 'scenario-result/v1' as const, plan: bound.plan, resultType: bound.type, returnId: returned.id,
    observations: observations.map(({ stored: _stored, ownerSession: _ownerSession, ...entry }) => entry),
    ...(returned.intrinsics === undefined ? {} : { intrinsics }),
    ...queryAssociations(state, returned) }));
}

/** Canonical same-owner call. Only the genuine active parent execution can
 * open this finite child lifetime. Admission, all staged effects and every
 * child guard share the unchanged outer fence and one finalization/receipt.
 * Stored File[] slots join the genuine parent capture to their checked site;
 * other protected File/Delivery profiles still require defining producers. */
export async function invokeScenarioReceiptCall(call: AdmittedCall, store: StoragePort, input: {
  readonly site: string; readonly target: string | InvocationRef; readonly inputs: Readonly<Record<string, unknown>>;
}): Promise<unknown> {
  const contextMember = typeof call === 'object' && call !== null ? Object.getOwnPropertyDescriptor(call, 'context') : undefined;
  let owner = ownerSessions.get(call) ?? (contextMember !== undefined && 'value' in contextMember &&
    typeof contextMember.value === 'object' && contextMember.value !== null ? ownerContexts.get(contextMember.value) : undefined);
  let child: AdmittedCall | undefined;
  try {
    capture(call, store); owner = ownerSessions.get(call);
    if (owner === undefined || owner.session === null) return invalid('call requires the actual existing owner transaction.');
    ownerHealthy(owner);
    if (owner.busy || owner.executingCall !== call || owner.capture.pending !== 0 || captures.get(call)?.pending !== 0 || ++owner.callCount > MAX_ITEMS || owner.callDepth >= 16) return invalid('concurrent or unbounded child calls are forbidden.');
    const bound = callProducers.get(call.def as GeneratedOperationDef);
    if (bound === undefined || bound.producer.app !== call.context.app) return invalid('no loader-verified call producer for this source/app.');
    const report = object(input, ['site', 'target', 'inputs']);
    if (typeof input.inputs !== 'object' || input.inputs === null || Array.isArray(input.inputs)) return invalid('own authored input object required.');
    object(input.inputs, Object.keys(input.inputs));
    const site = bound.sites.find(value => value.id === report['site']);
    if (site === undefined) return invalid('unknown checked call occurrence.');
    const operand = site.kind === 'operation' ? text(input.target) : object(deepFreeze(dataCopy(input.target, true)), ['kind', 'target', 'args']);
    if (typeof operand !== 'string' && operand['kind'] !== 'invocation') return invalid('actual InvocationRef operand required.');
    const target = typeof operand === 'string' ? operand : text(operand['target']);
    const alternative = site.targets.find(value => value.operation === target), def = bound.targets.get(target);
    if (alternative === undefined || def === undefined || stableStringify(dataCopy(def.descriptor)) !== stableStringify(alternative.interface)) return invalid('actual target is outside its unchanged checked interface/allowlist.');
    if (def.kind === 'read' && !boundPlans.get(def)?.plan.returns.every(entry => entry.projection !== undefined)) return invalid('read/query call requires its defining checked query projection.');
    if ((def.kind === 'scenario' || def.kind === 'read') && !boundPlans.has(def)) return invalid('callee requires its complete checked source result closure.');
    const state = captures.get(call)!;
    const fileBindings = (site.fileInputs ?? []).filter((slot): slot is { readonly name: string; readonly dependencyId: string } =>
      'dependencyId' in slot).map(slot => {
      const observed = [...state.observations].reverse().find(entry => entry.dependencyId === slot.dependencyId && entry.files !== undefined);
      const issued = observed === undefined ? undefined : storedFileInputs.get(observed);
      if (issued?.call !== call || issued.owner !== owner || issued.stage !== owner!.stage || issued.used) {
        return invalid('File CALL requires its genuine unused current-stage stored dependency.');
      }
      issued.used = true;
      return { name: slot.name, revalidate: issued.revalidate,
        wire: dependencyObservedWire(state.bound.fileDependencies.get(slot.dependencyId)!.dependency, observed!.row) };
    });
    const forwardedFiles = (site.fileInputs ?? []).filter((slot): slot is { readonly name: string; readonly parentParameter: string } =>
      'parentParameter' in slot).map(slot => {
      if (!Object.hasOwn(call.inputs, slot.parentParameter)) {
        // The original optional `file?` parameter evaluates to null when
        // omitted. A nonnull value can never be inferred from its absence.
        return { name: slot.name, wire: null };
      }
      return { name: slot.name, wire: call.inputs[slot.parentParameter] };
    });
    const context = deepFreeze(dataCopy({ ...owner.call.context, operation: def.name, source: site.source.path }));
    // A copied child never becomes active; its genuine context still locates
    // the owner to latch a caught attempt as a terminal transaction failure.
    ownerContexts.set(context, owner);
    const memberships = scenarioReceiptMemberships(owner.call, store);
    const current: AdmittedCall = { context, def, inputs: {}, recordRefs: [], inputHash: '', revision: owner.call.revision, replay: null };
    child = current; owner.executingCall = current; owner.callDepth += 1;
    const underlying = owner.session;
    const healthy = () => { ownerHealthy(owner!); if (owner!.executingCall !== current || activeCalls.get(current)?.owner !== owner) return invalid('child frame is closed or superseded.'); };
    const issue = (model: ModelName, row: StoredRow | null) => {
      if (row !== null) ownerRows.set(row, { session: owner!, stage: owner!.stage, model });
      return row;
    };
    const view = (side: OwnerMutationReadView, issued: boolean): OwnerMutationReadView => Object.freeze<OwnerMutationReadView>({
      get: (model, id) => ownerOperation(owner!, async () => {
        const row = await side.get(model, id); return issued ? issue(model, row) : row;
      }, current),
      query: spec => ownerOperation(owner!, async () => {
        const rows = await side.query(deepFreeze(dataCopy(spec)));
        if (issued) for (const row of rows) issue(spec.model, row);
        return rows;
      }, current),
    });
    if (site.kind === 'invocation' && Object.keys(dataCopy(input.inputs)).length !== 0) return invalid('invocation calls require empty authored inputs and complete frozen arguments.');
    const prepared = site.kind === 'invocation' ? {} : dataCopy(await bound.producer.prepare(def, input.inputs, call));
    ownerHealthy(owner);
    if (owner.executingCall !== current) return invalid('call preparation crossed a child lifetime.');
    if (typeof prepared !== 'object' || prepared === null || Array.isArray(prepared)) return invalid('canonical authored input object required.');
    if (typeof operand !== 'string') {
      const args = operand['args'];
      if (typeof args !== 'object' || args === null || Array.isArray(args)) return invalid('canonical invocation arguments required.');
      for (const [name, value] of Object.entries(args)) {
        if (Object.hasOwn(prepared, name)) return invalid('authored inputs cannot replace frozen invocation arguments.');
        const field = def.descriptor.inputs.find(field => field.name === name);
        if (field === undefined) return invalid('invocation argument is absent from its selected target schema.');
        let wire: unknown;
        if (field.kind === 'ref') {
          const encodeRef = (element: unknown, path: string) => {
            const hasVersion = typeof element === 'object' && element !== null && Object.hasOwn(element, 'version');
            const ref = object(element, ['kind', 'model', 'id', ...(hasVersion ? ['version'] : [])]);
            if (ref['kind'] !== 'ref' || ref['model'] !== field.model) return invalid(`invocation reference ${path} disagrees with its selected target.`);
            if (hasVersion && (typeof ref['version'] !== 'bigint' || !/^[1-9][0-9]{0,14}$/.test(String(ref['version'])))) {
              return invalid(`invocation reference ${path} requires its original expected version.`);
            }
            return { id: text(ref['id']), ...(hasVersion ? { version: String(ref['version']) } : {}) };
          };
          // Encode nominal identity before generic admission applies the owning
          // container's nullable/length rules. Preserve every authored slot.
          wire = value === null ? null : Object.hasOwn(def.inputArrays, name) && Array.isArray(value)
            ? value.map((element, index) => encodeRef(element, `${name}/${index}`))
            : encodeRef(value, name);
        } else {
          const type = field.kind === 'delivery' ? undefined : field.valueType ??
            ({ string: 'text', integer: 'int', boolean: 'bool', decimal: 'decimal', money: 'money', datetime: 'datetime', duration: 'duration', user: 'user',
              enum: field.kind === 'enum' ? `enum(${field.enumValues?.join(',')})` : undefined } as Record<string, string | undefined>)[field.kind];
          if (type === undefined) return invalid('invocation argument lacks its checked owning value type.');
          wire = encodeValue(type, value as never, undefined, state.bound.valueSchema);
        }
        Object.defineProperty(prepared, name, { value: wire, enumerable: true, configurable: true, writable: true });
      }
    }
    for (const binding of fileBindings) {
      if (!Object.hasOwn(prepared, binding.name) || stableStringify(prepared[binding.name]) !== stableStringify(binding.wire)) {
        return invalid('prepared File CALL slot differs from its captured original stored field.');
      }
      await binding.revalidate(); ownerHealthy(owner);
      if (owner.executingCall !== current) return invalid('stored File admission crossed its actual child lifetime.');
    }
    for (const binding of forwardedFiles) {
      if (!Object.hasOwn(prepared, binding.name) || stableStringify(prepared[binding.name]) !== stableStringify(binding.wire)) {
        return invalid('prepared File CALL slot differs from its original admitted parent input.');
      }
    }
    const storedFiles = fileBindings.length === 0 && forwardedFiles.length === 0 ? undefined :
      bindOwnerStageFileInputs(def, prepared, fileBindings.map(value => value.name), forwardedFiles.map(value => value.name));
    const admitted = await ownerOperation(owner, () => admitOwnerStageCall({ def, inputs: prepared,
      ...(storedFiles === undefined ? {} : { storedFiles }),
      context, read: underlying.views.final, memberships, revision: current.revision,
      owner: owner!.call.checkpoint!.owner, modelNames: new Set(owner!.capture.bound.artifactModels.keys()),
      ...(owner!.capture.bound.valueSchema === undefined ? {} : { valueSchema: owner!.capture.bound.valueSchema }) }), current);
    current.inputs = deepFreeze(dataCopy(admitted.inputs));
    current.recordRefs = Object.freeze(admitted.recordRefs.map(ref => Object.freeze({ ...ref, row: issue(ref.model, ref.row)! })));
    current.checkpoint = deepFreeze(dataCopy(admitted.checkpoint!)); current.inputHash = await hashInputs(prepared);
    Object.freeze(current); activeCalls.set(current, { owner }); ownerSessions.set(current, owner);
    const final = view(underlying.views.final, true), entry = view(underlying.views.entry, false);
    const session = Object.freeze<Pick<OwnerMutationSession, 'views' | 'read' | 'stage'>>({
      views: Object.freeze({ context, maxRows: underlying.views.maxRows, entry, final,
        consumeWork: (amount?: number) => { try { healthy(); if (owner!.busy) return invalid('concurrent child work is forbidden.'); underlying.views.consumeWork(amount); }
          catch (error) { owner!.capture.poisoned = true; throw error; } } }),
      read: final.get,
      stage: (writes, options) => ownerOperation(owner!, async () => {
        healthy();
        if (def.kind === 'read') return invalid('read child cannot stage effects.');
        if (Reflect.ownKeys(options).some(key => !['cause', 'input'].includes(String(key))) ||
            def.kind === 'scenario' && options.cause !== 'scenario' ||
            def.kind !== 'scenario' && (options.cause !== 'crud' || options.input !== current.inputs)) return invalid('child staging requires its genuine operation cause and admitted inputs.');
        await underlying.stage(writes, { ...options, context }); owner!.stage += 1;
      }, current),
    });
    const guard = (value: NonNullable<ExecutionEffects['guards']>[number]) => {
      try {
        healthy(); object(value, ['name', 'evaluate']);
        const name = Object.getOwnPropertyDescriptor(value, 'name')!, evaluate = Object.getOwnPropertyDescriptor(value, 'evaluate')!;
        if (!('value' in name) || !('value' in evaluate) || typeof evaluate.value !== 'function' || owner!.callGuards.length >= MAX_ITEMS) return invalid('bounded own child guard required.');
        owner!.callGuards.push(Object.freeze({ name: text(name.value), evaluate: evaluate.value }));
      } catch (error) { owner!.capture.poisoned = true; throw error; }
    };
    if (def.kind === 'scenario' || def.kind === 'read') capture(current, store);
    const raw = def.kind === 'scenario' || def.kind === 'read' ? await bound.producer.execute(Object.freeze({ parent: call, call: current, session, guard }))
      : await stageGeneratedCrudOwnerCall({ table: owner.options.table, store }, session as OwnerMutationSession, current,
        def.kind === 'create' ? `${owner.call.context.operationId}/call/${owner.callCount}` as RecordId : undefined);
    healthy();
    const scenario = def.kind === 'scenario' || def.kind === 'read' ? retainedCallScenario(current, raw) : undefined;
    const result = dataCopy(raw);
    const references = current.recordRefs.map(ref => ({ model: ref.model, row: ref.row,
      secretFields: [...(owner!.capture.bound.models.get(ref.model)?.secrets ?? [])] }));
    owner.calls.push(deepFreeze(dataCopy({ site: site.id, caller: call.def.name, target, targetInterface: stableStringify(alternative.interface),
      references, result, ...(scenario === undefined ? {} : { scenario }) })));
    if (owner.callGuards.length >= MAX_ITEMS) return invalid('child commit guard budget exceeded.');
    owner.callGuards.push(Object.freeze({ name: `call:${owner.callCount}:${target}`, evaluate: async () => {
      if (stableStringify(dataCopy(def.descriptor)) !== stableStringify(alternative.interface)) return false;
      if (await store.readRevision() !== current.revision) throw new StateError('conflict', 'Child call checkpoint moved before the outer commit.');
      const actorUserId = context.actor?.userId ?? null, teamId = context.team?.teamId ?? null;
      const membership = actorUserId !== null && teamId !== null ? await memberships.findMembership(teamId, actorUserId) : null;
      if (!await evaluateBy(def.by, { actorUserId, teamId, membership, memberships })) throw new StateError('forbidden', 'Child target authority no longer holds at commit.');
      if (await store.readRevision() !== current.revision) throw new StateError('conflict', 'Child call authority read moved beyond its outer checkpoint.');
      return true;
    } }));
    return result;
  } catch (error) { if (owner !== undefined) owner.capture.poisoned = true; throw error; }
  finally {
    if (owner !== undefined && child !== undefined) {
      const captured = captures.get(child);
      if (captured?.poisoned || captured !== undefined && captured.pending !== 0 || owner.executingCall !== child) owner.capture.poisoned = true;
      activeCalls.delete(child); ownerSessions.delete(child); captures.delete(child);
      owner.executingCall = call; owner.callDepth -= 1;
    }
  }
}

/** Registry-owned registration after exact artifact source/callable checking. */
export function bindScenarioReceiptPlan(def: GeneratedOperationDef, models: readonly ArtifactModel[],
  defaults: { readonly parameterStyle: boolean; readonly valueSchema?: NormalizedSchema; readonly valueTypes?: CanonicalValueTypes;
    readonly canonicalModels: readonly CanonicalModelDescriptor[] }): void {
  bindScenarioPlan(def, models, defaults);
}

/** The verified loader installs a decision-only frame from the original
 * Require inventory. This is not a result disclosure or a DATA grant. */
export function bindScenarioSourceRequireFrame(def: GeneratedOperationDef, models: readonly ArtifactModel[],
  defaults: Parameters<typeof bindScenarioReceiptPlan>[2], source: ScenarioResultDisclosurePlan['source']): void {
  if (def.kind !== 'scenario' || def.descriptor.result?.disclosure !== undefined ||
      boundPlans.has(def) || invokedPlans.has(def) || !defaults.parameterStyle) {
    return invalid('source Require frame needs its original uninvoked parameter-style scenario.');
  }
  const checked = deepFreeze(dataCopy(source)); origin(checked);
  bindScenarioPlan(def, models, defaults, checked);
}

function bindScenarioPlan(def: GeneratedOperationDef, models: readonly ArtifactModel[],
  defaults: Parameters<typeof bindScenarioReceiptPlan>[2], sourceRequire?: ScenarioResultDisclosurePlan['source']): void {
  const claim = def.descriptor.result?.disclosure;
  if (claim === undefined && sourceRequire === undefined) return;
  if (def.kind !== 'scenario' && def.kind !== 'read') return invalid('dependency plans require a scenario or checked read.');
  const plan: ScenarioResultDisclosurePlan = sourceRequire === undefined ? checkScenarioResultDisclosurePlan(claim)
    : { version: 1, source: sourceRequire, returns: [], queries: [] };
  const declared = sourceRequire === undefined ? def.descriptor.result!.type : 'void';
  if(plan.retainedGuardedHandler!==undefined && (def.kind!=='scenario' || declared!=='void' ||
      plan.retainedGuardedHandler.owner!==def.name)) {
    return invalid('retained SEND frame requires its exact original private void handler.');
  }
  const rawEventDecision = (plan as ScenarioResultDisclosurePlan & { readonly eventDecision?: unknown }).eventDecision;
  const eventDecision = rawEventDecision === undefined ? undefined : checkEventDecisionPlan(rawEventDecision, plan.source);
  const rawTermDecision = (plan as ScenarioResultDisclosurePlan & { readonly termDecision?: unknown }).termDecision;
  const termDecision = rawTermDecision === undefined ? undefined : checkTermDecisionPlan(rawTermDecision, plan.source);
  const rawLeaveRequestDecision = (plan as ScenarioResultDisclosurePlan & { readonly leaveRequestDecision?: unknown }).leaveRequestDecision;
  const leaveRequestDecision = rawLeaveRequestDecision === undefined ? undefined :
    checkLeaveRequestDecisionPlan(rawLeaveRequestDecision, plan.source);
  const rawLeaveDecideDecision = (plan as ScenarioResultDisclosurePlan & { readonly leaveDecideDecision?: unknown }).leaveDecideDecision;
  const leaveDecideDecision = rawLeaveDecideDecision === undefined ? undefined :
    checkLeaveDecideDecisionPlan(rawLeaveDecideDecision, plan.source);
  const rawReferRejectDecision = (plan as ScenarioResultDisclosurePlan & { readonly referRejectDecision?: unknown }).referRejectDecision;
  const referRejectDecision = rawReferRejectDecision === undefined ? undefined :
    checkReferRejectDecisionPlan(rawReferRejectDecision, plan.source);
  const rawMemberRetryDecision = (plan as ScenarioResultDisclosurePlan & { readonly memberRetryDecision?: unknown }).memberRetryDecision;
  const memberRetryDecision = rawMemberRetryDecision === undefined ? undefined :
    checkMemberRetryDecisionPlan(rawMemberRetryDecision, plan.source);
  const rawInvoiceOverdueDecision = (plan as ScenarioResultDisclosurePlan & { readonly invoiceOverdueDecision?: unknown }).invoiceOverdueDecision;
  const invoiceOverdueDecision = rawInvoiceOverdueDecision === undefined ? undefined :
    checkInvoiceOverdueDecisionPlan(rawInvoiceOverdueDecision, plan.source);
  const rawRentMovementRefundDecision = plan.rentMovementRefundDecision;
  const rentMovementRefundDecision = rawRentMovementRefundDecision === undefined ? undefined :
    checkRentMovementRefundDecisionPlan(rawRentMovementRefundDecision, plan.source);
  const rawInvoiceCollectDecision = plan.invoiceCollectDecision;
  const invoiceCollectDecision = rawInvoiceCollectDecision === undefined ? undefined :
    checkInvoiceCollectDecisionPlan(rawInvoiceCollectDecision, plan.source);
  const rawInvoiceIssueDecision = plan.invoiceIssueDecision;
  const invoiceIssueDecision = rawInvoiceIssueDecision === undefined ? undefined :
    checkInvoiceIssueDecisionPlan(rawInvoiceIssueDecision, plan.source);
  const rawRentNoticeDecision = plan.rentNoticeDecision;
  const rentNoticeDecision = rawRentNoticeDecision === undefined ? undefined :
    checkRentNoticeDecisionPlan(rawRentNoticeDecision, plan.source);
  const rawObserveVenueDecision = (plan as ScenarioResultDisclosurePlan & { readonly observeVenueDecision?: unknown }).observeVenueDecision;
  const observeVenueDecision = rawObserveVenueDecision === undefined ? undefined :
    checkObserveVenueDecisionPlan(rawObserveVenueDecision, plan.source);
  const rawSuccessRenewalDecision = (plan as ScenarioResultDisclosurePlan & { readonly successRenewalDecision?: unknown }).successRenewalDecision;
  const successRenewalDecision = rawSuccessRenewalDecision === undefined ? undefined :
    checkSuccessRenewalDecisionPlan(rawSuccessRenewalDecision, plan.source);
  if (eventDecision !== undefined) {
    const inspection = models.find(model => model.name === 'maintain.Inspection');
    const planModel = models.find(model => model.name === 'maintain.Plan');
    const cancellation = models.find(model => model.name === 'maintain.Cancellation');
    const inputs = def.descriptor.inputs;
    if (def.kind !== 'scenario' || def.name !== eventDecision.owner || declared !== 'void' ||
        inputs.length !== 2 || inputs[0]?.name !== eventDecision.rowField ||
        inputs[0].kind !== 'ref' || inputs[0].model !== eventDecision.rowModel || !inputs[0].required ||
        inputs[1]?.name !== eventDecision.revisionField || inputs[1].kind !== 'integer' || !inputs[1].required ||
        inspection?.parent !== 'maintain.Plan' || planModel?.parent !== 'maintain.Asset' ||
        cancellation?.parent !== 'maintain.Asset' ||
        !models.some(model => model.name === 'maintain.Asset') ||
        !models.some(model => model.name === 'employee.Employee') ||
        !models.some(model => model.name === 'rent_catalog.Location')) {
      return invalid('event decision lacks its exact private Inspection, parent and collection declarations.');
    }
  }
  if (termDecision !== undefined) {
    const inputs = def.descriptor.inputs;
    if (def.kind !== 'scenario' || def.name !== termDecision.owner || declared !== 'void' ||
        inputs.length !== 3 || inputs[0]?.name !== 'membership' || inputs[0].kind !== 'ref' ||
        inputs[0].model !== 'member_terms.Membership' || !inputs[0].required ||
        inputs[1]?.name !== 'cycle' || inputs[1].kind !== 'integer' || !inputs[1].required ||
        inputs[2]?.name !== 'capture' || inputs[2].kind !== 'ref' ||
        inputs[2].model !== 'sales_attribution.Capture' || inputs[2].nullable !== true ||
        models.find(model => model.name === 'member_terms.Membership')?.parent !== 'customer.Customer' ||
        models.find(model => model.name === 'member_terms.Renewal')?.parent !== 'member_terms.Membership' ||
        models.find(model => model.name === 'sales_attribution.Capture')?.parent !== 'customer.Customer' ||
        models.find(model => model.name === 'customer.CompanyRole')?.parent !== 'customer.Customer' ||
        models.find(model => model.name === 'refer.Advocate')?.parent !== 'refer.Program' ||
        !['member_plans.Plan', 'employee.Employee', 'refer.Program', 'affiliate.Partner', 'rent_catalog.Location']
          .every(name => models.some(model => model.name === name)) ||
        (plan.queries?.length ?? 0) !== 0 || plan.returns.length !== 1 ||
        plan.returns[0]!.dependencies.length !== 0 || plan.returns[0]!.influences.length !== 0 ||
        (plan.returns[0]!.intrinsics?.length ?? 0) !== 0) {
      return invalid('term decision lacks its exact void owner source and model declarations.');
    }
  }
  if (leaveRequestDecision !== undefined) {
    const inputs = def.descriptor.inputs;
    const expected = [
      { name: 'calendar', kind: 'ref', model: 'leave.Calendar' },
      { name: 'from', kind: 'string', valueType: 'date' }, { name: 'until', kind: 'string', valueType: 'date' },
      { name: 'bucket', kind: 'string', valueType: 'text' }, { name: 'reason', kind: 'string', valueType: 'text' },
      { name: 'reviewer', kind: 'user' },
    ];
    if (def.kind !== 'scenario' || def.name !== leaveRequestDecision.owner || declared !== 'void' ||
        inputs.length !== expected.length || inputs.some((input, index) =>
          input.name !== expected[index]!.name || input.kind !== expected[index]!.kind ||
          (index > 0 && index < 5 && (!('valueType' in input) || input.valueType !== expected[index]!.valueType)) ||
          (index === 0 && (input.kind !== 'ref' || input.model !== 'leave.Calendar' || !input.required))) ||
        models.find(model => model.name === 'leave.Calendar')?.parent !== 'employee.Employee' ||
        models.find(model => model.name === 'leave.Category')?.parent !== 'leave.Calendar' ||
        models.find(model => model.name === 'leave.Day')?.parent !== 'leave.Calendar' ||
        models.find(model => model.name === 'leave.Request')?.parent !== 'leave.Calendar' ||
        models.find(model => model.name === 'leave.Allowance')?.parent !== 'employee.Employee' ||
        models.find(model => model.name === 'leave.Portion')?.parent !== 'leave.Request' ||
        (plan.queries?.length ?? 0) !== 0 || plan.returns.length !== 1 ||
        plan.returns[0]!.dependencies.length !== 0 || plan.returns[0]!.influences.length !== 0 ||
        (plan.returns[0]!.intrinsics?.length ?? 0) !== 0) {
      return invalid('leave request decision lacks its exact void owner source and model declarations.');
    }
  }
  if (leaveDecideDecision !== undefined) {
    const inputs = def.descriptor.inputs;
    if (def.kind !== 'scenario' || def.name !== leaveDecideDecision.owner || declared !== 'void' ||
        inputs.length !== 3 || inputs[0]?.name !== 'request' || inputs[0].kind !== 'ref' ||
        inputs[0].model !== 'leave.Request' || !inputs[0].required ||
        inputs[1]?.name !== 'approve' || inputs[1].kind !== 'boolean' || !inputs[1].required ||
        inputs[2]?.name !== 'reason' || inputs[2].kind !== 'string' || inputs[2].valueType !== 'text' ||
        !inputs[2].required ||
        models.find(model => model.name === 'leave.Request')?.parent !== 'leave.Calendar' ||
        models.find(model => model.name === 'leave.Calendar')?.parent !== 'employee.Employee' ||
        models.find(model => model.name === 'leave.Portion')?.parent !== 'leave.Request' ||
        models.find(model => model.name === 'leave.Allowance')?.parent !== 'employee.Employee' ||
        (plan.queries?.length ?? 0) !== 0 || plan.returns.length !== 1 ||
        plan.returns[0]!.dependencies.length !== 0 || plan.returns[0]!.influences.length !== 0 ||
        (plan.returns[0]!.intrinsics?.length ?? 0) !== 0) {
      return invalid('leave decision lacks its exact void owner source and model declarations.');
    }
  }
  if (referRejectDecision !== undefined) {
    const inputs = def.descriptor.inputs;
    if (def.kind !== 'scenario' || def.name !== referRejectDecision.owner || declared !== 'void' ||
        inputs.length !== 2 || inputs[0]?.name !== 'evidence' || inputs[0].kind !== 'ref' ||
        inputs[0].model !== 'refer.SourceEvidence' || !inputs[0].required ||
        inputs[1]?.name !== 'reason' || inputs[1].kind !== 'string' ||
        inputs[1].valueType !== 'text' || !inputs[1].required ||
        !models.some(model => model.name === 'refer.SourceEvidence' && model.parent === undefined) ||
        models.find(model => model.name === 'refer.Advocate')?.parent !== 'refer.Program' ||
        models.find(model => model.name === 'refer.Credit')?.parent !== 'refer.Advocate' ||
        (plan.queries?.length ?? 0) !== 0 || plan.returns.length !== 1 ||
        plan.returns[0]!.dependencies.length !== 0 || plan.returns[0]!.influences.length !== 0 ||
        (plan.returns[0]!.intrinsics?.length ?? 0) !== 0) {
      return invalid('referral rejection lacks its exact void owner source and model declarations.');
    }
  }
  if (memberRetryDecision !== undefined) {
    const inputs = def.descriptor.inputs;
    if (def.kind !== 'scenario' || def.name !== memberRetryDecision.owner || declared !== 'void' ||
        inputs.length !== 1 || inputs[0]?.name !== 'term' || inputs[0].kind !== 'ref' ||
        inputs[0].model !== 'member_terms.Term' || !inputs[0].required ||
        models.find(model => model.name === 'member_terms.Term')?.parent !== 'member_terms.Membership' ||
        models.find(model => model.name === 'member_terms.Membership')?.parent !== 'customer.Customer' ||
        models.find(model => model.name === 'customer.CompanyRole')?.parent !== 'customer.Customer' ||
        !models.some(model => model.name === 'employee.Employee') ||
        (plan.queries?.length ?? 0) !== 0 || plan.returns.length !== 1 ||
        plan.returns[0]!.dependencies.length !== 0 || plan.returns[0]!.influences.length !== 0 ||
        (plan.returns[0]!.intrinsics?.length ?? 0) !== 0) {
      return invalid('member retry lacks its exact void owner source and model declarations.');
    }
  }
  if (invoiceOverdueDecision !== undefined) {
    const inputs = def.descriptor.inputs;
    const field = (model: string, name: string, kind: string, valueType?: string): boolean =>
      models.find(item => item.name === model)?.fields.filter(item => item.name === name &&
        item.field.kind === kind && (valueType === undefined || item.valueType === valueType) &&
        item.array === undefined && item.nullable !== true).length === 1;
    if (def.kind !== 'scenario' || def.name !== invoiceOverdueDecision.owner || declared !== 'void' ||
        inputs.length !== 2 || inputs[0]?.name !== 'invoice' || inputs[0].kind !== 'ref' ||
        inputs[0].model !== 'invoice.Invoice' || !inputs[0].required ||
        inputs[1]?.name !== 'revision' || inputs[1].kind !== 'integer' || !inputs[1].required ||
        models.find(model => model.name === 'invoice.Invoice')?.parent !== 'customer.Customer' ||
        !models.some(model => model.name === 'customer.Customer') ||
        ['invoice.Credit', 'invoice.Attempt', 'invoice.ExternalPayment'].some(name =>
          models.find(model => model.name === name)?.parent !== 'invoice.Invoice') ||
        !field('invoice.Invoice', 'state', 'enum') || !field('invoice.Invoice', 'currency', 'string', 'currency') ||
        !field('invoice.Invoice', 'total', 'money') ||
        !field('invoice.Invoice', 'recipient_email', 'string', 'email') ||
        !field('invoice.Invoice', 'description', 'string', 'text') ||
        !field('invoice.Credit', 'amount', 'money') ||
        !field('invoice.Attempt', 'amount', 'money') || !field('invoice.Attempt', 'kind', 'enum') ||
        !field('invoice.Attempt', 'status', 'enum') || !field('invoice.ExternalPayment', 'amount', 'money') ||
        (plan.queries?.length ?? 0) !== 0 || plan.returns.length !== 1 ||
        plan.returns[0]!.dependencies.length !== 0 || plan.returns[0]!.influences.length !== 0 ||
        (plan.returns[0]!.intrinsics?.length ?? 0) !== 0) {
      return invalid('overdue decision lacks its exact void Invoice and balance-domain declarations.');
    }
  }
  if (rentMovementRefundDecision !== undefined) {
    const inputs = def.descriptor.inputs;
    if (def.kind !== 'scenario' || def.name !== rentMovementRefundDecision.owner || declared !== 'void' ||
        inputs.length !== 4 || inputs[0]?.name !== 'movement' || inputs[0].kind !== 'ref' ||
        inputs[0].model !== 'rent_reservations.Movement' || !inputs[0].required ||
        inputs[1]?.name !== 'charge_source' || inputs[1].kind !== 'string' || inputs[1].valueType !== 'text' || !inputs[1].required ||
        inputs[2]?.name !== 'amount' || inputs[2].kind !== 'money' || !inputs[2].required ||
        inputs[3]?.name !== 'reason' || inputs[3].kind !== 'string' || inputs[3].valueType !== 'text' || !inputs[3].required ||
        models.find(model => model.name === 'rent_reservations.Movement')?.parent !== 'rent_reservations.Booking' ||
        models.find(model => model.name === 'rent_reservations.Booking')?.parent !== 'rent_reservations.Resource' ||
        models.find(model => model.name === 'rent_reservations.MovementCredit')?.parent !== 'rent_reservations.Movement' ||
        models.find(model => model.name === 'rent_reservations.Adjustment')?.parent !== 'rent_reservations.Booking' ||
        !models.some(model => model.name === 'rent_reservations.Resource') ||
        !models.some(model => model.name === 'employee.Employee') ||
        !models.some(model => model.name === 'rent_catalog.Location') ||
        (plan.queries?.length ?? 0) !== 0 || plan.returns.length !== 1 ||
        plan.returns[0]!.dependencies.length !== 0 || plan.returns[0]!.influences.length !== 0 ||
        (plan.returns[0]!.intrinsics?.length ?? 0) !== 0) {
      return invalid('movement refund lacks its exact void owner, inputs and financial domains.');
    }
  }
  if (invoiceCollectDecision !== undefined) {
    const inputs = def.descriptor.inputs;
    if (def.kind !== 'scenario' || def.name !== invoiceCollectDecision.owner || declared !== 'void' ||
        inputs.length !== 1 || inputs[0]?.name !== 'invoice' || inputs[0].kind !== 'ref' ||
        inputs[0].model !== 'invoice.Invoice' || !inputs[0].required ||
        models.find(model => model.name === 'invoice.Invoice')?.parent !== 'customer.Customer' ||
        ['invoice.Credit', 'invoice.Attempt', 'invoice.ExternalPayment', 'invoice.ExternalRefund'].some(name =>
          models.find(model => model.name === name)?.parent !== 'invoice.Invoice') ||
        ['customer.CompanyRole', 'customer.Contact'].some(name =>
          models.find(model => model.name === name)?.parent !== 'customer.Customer') ||
        !models.some(model => model.name === 'employee.Employee') ||
        !models.some(model => model.name === 'rent_catalog.Location') ||
        (plan.queries?.length ?? 0) !== 0 || plan.returns.length !== 1 ||
        plan.returns[0]!.dependencies.length !== 0 || plan.returns[0]!.influences.length !== 0 ||
        (plan.returns[0]!.intrinsics?.length ?? 0) !== 0) {
      return invalid('Invoice collection lacks its exact void owner, input and collection domains.');
    }
  }
  if (invoiceIssueDecision !== undefined) {
    const inputs = def.descriptor.inputs;
    const model = (name: string) => models.find(item => item.name === name);
    const field = (name: string, member: string, kind: string): boolean =>
      model(name)?.fields.filter(item => item.name === member && item.field.kind === kind &&
        item.array === undefined && item.nullable !== true).length === 1;
    if (def.kind !== 'scenario' || def.name !== invoiceIssueDecision.owner || declared !== 'void' ||
        inputs.length !== 2 || inputs[0]?.name !== 'invoice' || inputs[0].kind !== 'ref' ||
        inputs[0].model !== 'invoice.Invoice' || !inputs[0].required ||
        inputs[1]?.name !== 'number' || inputs[1].kind !== 'string' ||
        inputs[1].valueType !== 'text' || !inputs[1].required ||
        model('invoice.Invoice')?.parent !== 'customer.Customer' ||
        model('invoice.Line')?.parent !== 'invoice.Invoice' ||
        model('invoice.Defaults')?.parent !== undefined ||
        ['invoice.Credit', 'invoice.Attempt', 'invoice.ExternalPayment', 'invoice.ExternalRefund'].some(name =>
          model(name)?.parent !== 'invoice.Invoice') ||
        !model('customer.Customer') || !model('employee.Employee') || !model('rent_catalog.Location') ||
        !field('invoice.Invoice', 'state', 'nominal') || !field('invoice.Invoice', 'currency', 'string') ||
        !field('invoice.Invoice', 'total', 'money') || !field('invoice.Invoice', 'ledger_revision', 'integer') ||
        !field('invoice.Line', 'price', 'money') || !field('invoice.Line', 'quantity', 'decimal') ||
        !field('invoice.Line', 'tax', 'money') || !field('invoice.Line', 'discount', 'money') ||
        !field('invoice.Defaults', 'attempt_limit', 'integer') ||
        (plan.queries?.length ?? 0) !== 0 || plan.returns.length !== 1 ||
        plan.returns[0]!.dependencies.length !== 0 || plan.returns[0]!.influences.length !== 0 ||
        (plan.returns[0]!.intrinsics?.length ?? 0) !== 0) {
      return invalid('Invoice issue lacks its exact void owner, inputs and financial domains.');
    }
  }
  if (rentNoticeDecision !== undefined) {
    const inputs = def.descriptor.inputs;
    const model = (name: string) => models.find(item => item.name === name);
    const field = (name: string, member: string, kind: string) =>
      model(name)?.fields.filter(item => item.name === member && item.field.kind === kind &&
        item.array === undefined && item.nullable !== true).length === 1;
    if (def.kind !== 'scenario' || def.name !== rentNoticeDecision.owner || declared !== 'void' ||
        inputs.length !== 2 || inputs[0]?.name !== 'booking' || inputs[0].kind !== 'ref' ||
        inputs[0].model !== 'rent_reservations.Booking' || !inputs[0].required ||
        inputs[1]?.name !== 'revision' || inputs[1].kind !== 'integer' || !inputs[1].required ||
        model('rent_reservations.Booking')?.parent !== 'rent_reservations.Resource' ||
        model('rent_reservations.Notice')?.parent !== 'rent_reservations.Booking' ||
        !model('rent_catalog.Location') ||
        !field('rent_reservations.Booking', 'status', 'enum') ||
        !field('rent_reservations.Booking', 'email', 'string') ||
        !field('rent_reservations.Booking', 'source', 'string') ||
        !field('rent_reservations.Booking', 'terms', 'string') ||
        !field('rent_reservations.Booking', 'from', 'datetime') ||
        !field('rent_reservations.Booking', 'until', 'datetime') ||
        !field('rent_reservations.Resource', 'name', 'string') ||
        !field('rent_reservations.Resource', 'location', 'ref') ||
        !field('rent_catalog.Location', 'name', 'string') ||
        !field('rent_catalog.Location', 'arrival', 'string') ||
        !field('rent_reservations.Notice', 'kind', 'enum') ||
        !field('rent_reservations.Notice', 'revision', 'integer') ||
        !field('rent_reservations.Notice', 'subject', 'string') ||
        !field('rent_reservations.Notice', 'body', 'string') ||
        (plan.queries?.length ?? 0) !== 0 || plan.returns.length !== 1 ||
        plan.returns[0]!.dependencies.length !== 0 || plan.returns[0]!.influences.length !== 0 ||
        (plan.returns[0]!.intrinsics?.length ?? 0) !== 0) {
      return invalid('Rent Notice lacks its exact private event, Booking ancestry and Notice model.');
    }
  }
  if (observeVenueDecision !== undefined) {
    const inputs = def.descriptor.inputs;
    const model = (name: string) => models.find(item => item.name === name);
    const field = (name: string, member: string, kind: string) =>
      model(name)?.fields.filter(item => item.name === member && item.field.kind === kind &&
        item.array === undefined && item.nullable !== true).length === 1;
    const nullableRef = (name: string, member: string) =>
      model(name)?.fields.filter(item => item.name === member && item.field.kind === 'ref' &&
        item.array === undefined && item.nullable === true).length === 1;
    if (def.kind !== 'scenario' || def.name !== observeVenueDecision.owner || declared !== 'void' ||
        inputs.length !== 1 || inputs[0]?.name !== 'value' || !inputs[0].required ||
        model('events.Change')?.parent !== 'events.Event' ||
        model('events.Event')?.parent !== 'events.Program' ||
        !field('events.Change', 'source', 'string') ||
        !field('events.Change', 'state', 'enum') ||
        !nullableRef('events.Change', 'resource') ||
        !nullableRef('events.Event', 'pending_change') ||
        !field('events.Event', 'cancelled', 'boolean') ||
        (plan.queries?.length ?? 0) !== 0 || plan.returns.length !== 1 ||
        plan.returns[0]!.dependencies.length !== 0 || plan.returns[0]!.influences.length !== 0 ||
        (plan.returns[0]!.intrinsics?.length ?? 0) !== 0) {
      return invalid('Observe venue lacks its exact venue source and Change ancestry.');
    }
  }
  if (successRenewalDecision !== undefined) {
    const inputs = def.descriptor.inputs;
    const model = (name: string) => models.find(item => item.name === name);
    const followup = successRenewalDecision.owner === 'success.remind';
    if (def.kind !== 'scenario' || def.name !== successRenewalDecision.owner || declared !== 'void' ||
        inputs.length !== (followup ? 3 : 2) || inputs[0]?.name !== (followup ? 'followup' : 'account') || inputs[0].kind !== 'ref' ||
        inputs[0].model !== (followup ? 'success.FollowUp' : 'success.Account') || !inputs[0].required ||
        inputs[1]?.name !== 'revision' || inputs[1].kind !== 'integer' || !inputs[1].required ||
        model('success.Account')?.parent !== 'customer.Customer' ||
        model('success.Notice')?.parent !== 'success.Account' ||
        followup && (model('success.FollowUp')?.parent !== 'success.Account' ||
          inputs[2]?.name !== 'account_revision' || inputs[2].kind !== 'integer' || !inputs[2].required) ||
        !models.some(item => item.name === 'employee.Employee') ||
        !models.some(item => item.name === 'rent_catalog.Location') ||
        (plan.queries?.length ?? 0) !== 0 || plan.returns.length !== 1 ||
        plan.returns[0]!.dependencies.length !== 0 || plan.returns[0]!.influences.length !== 0 ||
        (plan.returns[0]!.intrinsics?.length ?? 0) !== 0) {
      return invalid('Success renewal lacks its exact Account notice and employee ancestry.');
    }
  }
  const resultModel = modelResultType(declared);
  if (resultModel !== undefined && (def.kind !== 'scenario' ||
      models.filter(model => model.name === resultModel).length !== 1 ||
      defaults.canonicalModels.filter(model => model.name === resultModel).length !== 1 ||
      defaults.valueSchema !== undefined && (Object.hasOwn(defaults.valueSchema.contracts, resultModel) ||
        Object.hasOwn(defaults.valueSchema.enums, resultModel) || Object.hasOwn(defaults.valueSchema.aliases ?? {}, resultModel)) ||
      plan.returns.some(returned => returned.projection !== undefined))) {
    return invalid('model result requires its unique singular owning model and source profile.');
  }
  const type = resultModel === undefined ? disclosureType(declared, plan) : declared;
  if (def.kind === 'read' && !plan.returns.every(entry => entry.projection !== undefined)) return invalid('read requires its defining query projection.');
  const inventory = new Map<ModelName, ModelInventory>();
  for (const model of models) {
    const fields = new Map<string, CanTypeId | null>(); const secrets: string[] = []; const withheld: string[] = [];
    for (const field of model.fields) {
      const tag = field.field;
      const base = ({ string: 'text', integer: 'int', decimal: 'decimal', money: 'money', datetime: 'datetime',
        boolean: 'bool', date: 'date', duration: 'duration', user: 'user' } as Record<string, string>)[tag.kind];
      let fieldType: CanTypeId | null = null;
      if (tag.kind === 'secret') secrets.push(field.name);
      if (base !== undefined || tag.kind === 'enum') {
        const canonical = field.valueType ?? `${base ?? `enum(${tag.kind === 'enum' ? tag.values.join(',') : ''})`}${field.array === undefined ? '' : '[]'}${field.nullable === true ? '?' : ''}`;
        try { fieldType = scalarType(canonical); } catch { /* Explicitly withheld unsupported field profile. */ }
      }
      if (fieldType === null) withheld.push(field.name);
      fields.set(field.name, fieldType);
    }
    inventory.set(model.name as ModelName, { fields, secrets: Object.freeze(secrets), withheld: Object.freeze(withheld) });
  }
  const artifactModels = new Map(models.map(model => [model.name as ModelName, deepFreeze(dataCopy(model))]));
  const canonicalModels = Object.freeze(defaults.canonicalModels.map(model => deepFreeze(dataCopy(model))));
  const narrowedDependencies = bindScenarioNarrowedFields({ plan, artifactModels, canonicalModels });
  const idDependencies = new Map<string, ScenarioResultDisclosurePlan['returns'][number]['dependencies'][number]>();
  const namedEnumDependencies = new Map<string, ScenarioResultDisclosurePlan['returns'][number]['dependencies'][number]>();
  const nominalDependencies = new Map<string, { readonly dependency: ScenarioResultDisclosurePlan['returns'][number]['dependencies'][number];
    readonly profile: StoredNominalFieldProfile }>();
  const referenceDependencies = new Map<string, { readonly dependency: ScenarioResultDisclosurePlan['returns'][number]['dependencies'][number];
    readonly profile: StoredReferenceFieldProfile }>();
  const fileDependencies = new Map<string, { readonly dependency: ScenarioResultDisclosurePlan['returns'][number]['dependencies'][number];
    readonly profile: ScenarioFileFieldProfile }>();
  for (const returned of plan.returns) for (const dep of returned.dependencies) {
    let scalar = true;
    try { scalarType(dep.type); } catch { scalar = false; }
    if (dep.field === 'id') {
      if (dep.type !== 'text' || !inventory.has(dep.model)) return invalid('row id dependency requires its owning model and reserved text metadata.');
      idDependencies.set(dep.id, dep);
    } else if (scalar) {
      if (inventory.get(dep.model)?.fields.get(dep.field) !== (narrowedDependencies.get(dep.id)?.declarationType ?? dep.type)) return invalid('dependency disagrees with declared model field/type inventory.');
    } else if (dep.type === 'file[]') {
      const profile = scenarioFileField({ artifactModels, canonicalModels }, dep.model, dep.field);
      if (profile.type !== dep.type || !profile.array || profile.nullable) return invalid('stored File dependency disagrees with its owning ordinary array declaration.');
      if (!fileDependencies.has(dep.id)) fileDependencies.set(dep.id, Object.freeze({ dependency: dep, profile }));
    } else if (dep.field === 'parent' || artifactModels.get(dep.model)?.fields.some(field => field.name === dep.field && field.field.kind === 'ref')) {
      if (!referenceDependencies.has(dep.id)) referenceDependencies.set(dep.id, Object.freeze({ dependency: dep,
        profile: storedReferenceField({ artifactModels, canonicalModels, valueSchema: defaults.valueSchema }, dep.model, dep.field,
          narrowedDependencies.get(dep.id)?.declarationType ?? dep.type) }));
    } else if (dep.queryId !== undefined && dep.role === 'data' && dep.field === 'role' &&
        (dep.type === 'TextMessage.role' || dep.type === 'std.TextMessage.role') && (() => {
      const parsed = parseTypeId(dep.type), schema = defaults.valueSchema;
      if (parsed.base.kind !== 'nominal' || parsed.array || parsed.nullable || schema === undefined ||
          !Object.hasOwn(schema.enums, parsed.base.path) || Object.hasOwn(schema.contracts, parsed.base.path) ||
          Object.hasOwn(schema.aliases ?? {}, parsed.base.path) || artifactModels.has(parsed.base.path as ModelName)) return false;
      const fields = artifactModels.get(dep.model)?.fields.filter(field => field.name === dep.field);
      const canonical = canonicalModels.find(model => model.name === dep.model)?.fields[dep.field];
      return fields?.length === 1 && fields[0]!.valueType === dep.type && canonical?.valueType === dep.type &&
        fields[0]!.array === undefined && fields[0]!.nullable !== true &&
        (fields[0]!.field.kind === 'enum' && stableStringify(fields[0]!.field.values) === stableStringify(schema.enums[parsed.base.path]!.cases) ||
          fields[0]!.field.kind === 'nominal' && fields[0]!.field.name === parsed.base.path);
    })()) {
      namedEnumDependencies.set(dep.id, dep);
    } else if (!nominalDependencies.has(dep.id)) {
      const profile = storedNominalField({ artifactModels, canonicalModels, valueSchema: defaults.valueSchema }, dep.model, dep.field, dep.type, { protectedFiles: true });
      nominalDependencies.set(dep.id, Object.freeze({ dependency: dep, profile }));
    }
  }
  for (const returned of plan.returns) for (const dep of returned.intrinsics ?? []) {
    if (dep.kind === 'admitted-reference-version' && (!inventory.has(dep.model) || !versionedReferenceInput(def, dep))) {
      return invalid('original version requires its declared required singular versioned reference input.');
    }
    if (dep.kind === 'admitted-input' && !primitiveInput(def, dep)) return invalid('intrinsic input disagrees with its required singular primitive declaration.');
  }
  // Pure-control scalar returns carry only execution-gating provenance: they
  // read no stored row, so replay needs nothing beyond the declared queries,
  // the recorded inputs and the recorded receipt, all revalidated on read.
  // Admitted intrinsics are replay-stable recorded inputs (parameter values,
  // version-pinned references, operation identity), unlike stored reads.
  // Stored CONTROL-role reads are decision reads, not data grants: they
  // execute under caller authority through the existing receipt machinery
  // (fail-closed for private rows until decision-mode lands), so a scalar
  // return bearing only control reads keeps the same profile. Anything
  // data-bearing keeps the projection-or-model-result demand.
  //
  // Void scenarios carry no result value to shape (the result wire demands
  // null), so there is nothing for a projection or model-result profile to
  // guard. Execution reads on a void path — including effect parent links,
  // bound through the reference profiles above — still execute under caller
  // authority, and the recorded queries, inputs and receipt are all
  // revalidated on replay. The projection demand below therefore applies
  // only to value-bearing returns.
  const pureControl = (returned: ScenarioResultDisclosurePlan['returns'][number]) =>
    returned.dependencies.every(dependency => dependency.role === 'control');
  if (type !== 'void' && resultModel === undefined && plan.returns.some(returned => returned.projection === undefined && returned.influences.length !== 0 && !pureControl(returned))) {
    return invalid('query influences without projection require the singular created-model result profile.');
  }
  if (resultModel === undefined && plan.queries?.some(query => query.dependencies.some(dependency => dependency.type === 'file[]'))) {
    return invalid('protected query File DATA requires its owning intermediate selected-message consumer.');
  }
  if (resultModel !== undefined && plan.queries?.some(query => query.dependencies.some(dep => dep.role === 'data' &&
      !plan.returns.filter(returned => returnQueryIds(returned).includes(query.id)).every(returned => returned.dependencies.some(ordinary =>
        ordinary.queryId === query.id && ordinary.model === query.model && ordinary.field === dep.field && ordinary.type === dep.type && ordinary.role === 'data'))))) {
    return invalid('selected model query DATA requires its complete ordinary owning dependencies.');
  }
  checkQueryInventory(plan, type, models, defaults.valueSchema);
  for (const query of plan.queries ?? []) if (query.parent?.origin.kind === 'admitted-reference' &&
      queryParentInputModel(def, query.parent.origin.parameter, query.parent.model, artifactModels) === undefined) {
    return invalid('query parent requires its declared required singular versioned reference input.');
  }
  boundPlans.set(def, { ...(sourceRequire === undefined ? {} : { sourceRequireOnly: true as const }),
    plan, type, resultModel, anyQueries: new Map(), models: inventory, inputs: deepFreeze(dataCopy(def.descriptor.inputs)),
    ...(eventDecision === undefined ? {} : { eventDecision }),
    ...(termDecision === undefined ? {} : { termDecision }),
    ...(leaveRequestDecision === undefined ? {} : { leaveRequestDecision }),
    ...(leaveDecideDecision === undefined ? {} : { leaveDecideDecision }),
    ...(referRejectDecision === undefined ? {} : { referRejectDecision }),
    ...(memberRetryDecision === undefined ? {} : { memberRetryDecision }),
    ...(invoiceOverdueDecision === undefined ? {} : { invoiceOverdueDecision }),
    ...(rentMovementRefundDecision === undefined ? {} : { rentMovementRefundDecision }),
    ...(invoiceCollectDecision === undefined ? {} : { invoiceCollectDecision }),
    ...(invoiceIssueDecision === undefined ? {} : { invoiceIssueDecision }),
    ...(observeVenueDecision === undefined ? {} : { observeVenueDecision }),
    ...(successRenewalDecision === undefined ? {} : { successRenewalDecision }),
    ...(rentNoticeDecision === undefined ? {} : { rentNoticeDecision }),
    arrays: deepFreeze(dataCopy(def.inputArrays)), nullableRefs: deepFreeze(dataCopy(def.inputNullableRefs ?? {})),
    valueSchema: defaults.valueSchema, parameterStyle: defaults.parameterStyle,
    artifactModels, canonicalModels, idDependencies, namedEnumDependencies, narrowedDependencies, nominalDependencies, referenceDependencies, fileDependencies,
    valueTypes: defaults.valueTypes === undefined ? undefined : deepFreeze(dataCopy(defaults.valueTypes)) });
}

/** Dev's verified loader binds these literal installed exports, never request
 * callbacks. State validates and freezes transport correspondence; it does not
 * attest JavaScript bytes from the shape of this port (as with model policies).
 * Work's original carrier proves its producer, not this invocation's lifetime.
 */
export interface ScenarioReceiptFrameworkProducer {
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly app: string;
  readonly bindings: readonly { readonly binding: string; readonly from: string;
    readonly targets: readonly { readonly source: string; readonly correlation: 'value' | 'arguments' | null }[] }[];
  readonly stage: (input: ScenarioReceiptSendProducerInput, context: SystemCommandContext, call: AdmittedCall) => Promise<ScenarioReceiptSendStaging>;
  readonly read: (value: unknown, input: ScenarioReceiptSendProducerInput, context: SystemCommandContext) => ScenarioReceiptSendStaging | null;
  readonly sendGuards?: readonly ScenarioReceiptSendGuard[];
  /** Literal verified native adapter executes the complete original predicate
   * with this actual owner read frame and detached encoded lexical inputs. */
  readonly evaluateGuard?: (frame: ScenarioReceiptSendGuardFrame) => Promise<boolean>;
  /** Installed State census adapter prepares the actual new receipt result.
   * The containing owner still checks source, association and stage lifetime. */
  readonly prepareReceiptOrigin?: (frame: ScenarioReceiptDeliveryOriginFrame) => Promise<FrameworkFilePayloadOrigin>;
}
export interface ScenarioReceiptDeliveryOriginFrame {
  readonly call: AdmittedCall;
  readonly model: ArtifactModel;
  readonly row: StoredRow;
  readonly record: StoredRow;
  readonly field: string;
  readonly value: DeliveryRef;
  /** Admitted physical revision; row.data.revision is the reserved commit. */
  readonly revision: number;
  readonly send: OutboxIntent | AuthoredSkippedDelivery;
}
export interface ScenarioReceiptSendGuard {
  readonly rule: string; readonly source: ScenarioResultDisclosurePlan['source']; readonly owner: string;
  readonly node: { readonly start: number; readonly end: number };
  readonly binding: string; readonly target: string;
  readonly inputs: readonly { readonly name: string; readonly type: CanTypeId }[];
  /** Original declared-event field proof; only a genuine due Work admission
   * can supply these two frozen lexical inputs. */
  readonly eventSource?: {
    readonly event: string; readonly handler: string;
    readonly modelField: { readonly name: string; readonly model: string;
      readonly declaration: { readonly start: number; readonly end: number };
      readonly occurrence: { readonly start: number; readonly end: number };
      readonly fields: readonly string[] };
    readonly revisionField: { readonly name: string; readonly type: 'int';
      readonly declaration: { readonly start: number; readonly end: number };
      readonly occurrence: { readonly start: number; readonly end: number } | null };
    readonly scalarFields?: readonly {readonly name:'kind';readonly slot:'eventKind';readonly type:'events.Notice.kind';readonly declaration:{readonly start:number;readonly end:number};readonly occurrence:{readonly start:number;readonly end:number}}[];
    readonly predicate: { readonly start: number; readonly end: number };
    /** Compiler-sealed IF/WHEN owner domains, exact against this bound plan. */
    readonly ownerDecision?: EventDecisionPlan | SuccessRenewalDecisionPlan;
    /** Compiler-checked SEND recipient expression, confined to the private
     * reminder handler's exact Appointment.contact -> Contact.email path. */
    readonly recipientPath?: {
      readonly sourceDependencyId: string;
      readonly leafDependencyId: string;
      readonly sourceField: { readonly name: string; readonly model: string;
        readonly node: { readonly start: number; readonly end: number } };
      readonly leafField: { readonly name: string; readonly model: string;
        readonly node: { readonly start: number; readonly end: number } };
    };
  };
}
export interface ScenarioReceiptSendGuardFrame {
  readonly call: AdmittedCall; readonly guard: ScenarioReceiptSendGuard;
  /** Declaration-ordered canonical wires, with singular model inputs captured
   * as frozen source-projected StoredRow snapshots rather than ModelRef wires. */
  readonly inputs: Readonly<Record<string, unknown>>;
}
export interface ScenarioReceiptSourceSendGuard {
  readonly rule: string; readonly source: ScenarioResultDisclosurePlan['source']; readonly owner: string;
  readonly node: { readonly start: number; readonly end: number };
  readonly inputs: Readonly<Record<string, unknown>>;
}
export interface ScenarioReceiptSendProducerInput {
  readonly operationId: string; readonly source: string; readonly occurrenceIndex: number;
  readonly request: BoundCapabilityRequest; readonly originOccurrence: null;
  readonly sourceGuard?: ScenarioReceiptSourceSendGuard;
  readonly correlation?: { readonly requestSource: string; readonly requestRevision: string;
    readonly requestBinding: string; readonly requestFrom: string; readonly requestApp: string; readonly requestOwner: string };
}
export interface ScenarioReceiptSendStaging { readonly effects: SystemStaging; readonly delivery: DeliveryRef }
const frameworkProducers = new WeakMap<GeneratedOperationDef, ScenarioReceiptFrameworkProducer>();
const frameworkModelInputs = new WeakMap<GeneratedOperationDef, ReadonlyMap<string, ReadonlyMap<string, ModelLexicalSnapshotProfile>>>();
export function bindScenarioReceiptFrameworkProducer(def: GeneratedOperationDef, producer: ScenarioReceiptFrameworkProducer): void {
  const bound = boundPlans.get(def);
  const retained=bound?.plan.retainedGuardedHandler;
  if(retained!==undefined && stableStringify(producer.sendGuards?.map(guard=>guard.rule))!==stableStringify(retained.rules)) {
    return invalid('retained handler framework differs from its complete original SEND census.');
  }
  if (bound === undefined || frameworkProducers.has(def) || invokedPlans.has(def)) return invalid('framework producer requires one checked source binding before execution.');
  if (typeof producer !== 'object' || producer === null || Array.isArray(producer) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(producer)) ||
      Reflect.ownKeys(producer).length !== (Object.hasOwn(producer, 'sendGuards') ? 7 : 5) + (Object.hasOwn(producer, 'prepareReceiptOrigin') ? 1 : 0) ||
      (Object.hasOwn(producer, 'sendGuards') !== Object.hasOwn(producer, 'evaluateGuard')) ||
      ['source', 'app', 'bindings', 'stage', 'read', ...(Object.hasOwn(producer, 'sendGuards') ? ['sendGuards', 'evaluateGuard'] : []),
        ...(Object.hasOwn(producer, 'prepareReceiptOrigin') ? ['prepareReceiptOrigin'] : [])].some(key => {
        const member = Object.getOwnPropertyDescriptor(producer, key);
        return member === undefined || !('value' in member) || !member.enumerable;
      }) || typeof producer.stage !== 'function' || typeof producer.read !== 'function') return invalid('own closed loader producer required.');
  if (Object.hasOwn(producer, 'evaluateGuard') && typeof producer.evaluateGuard !== 'function') return invalid('literal complete SEND guard adapter required.');
  if (Object.hasOwn(producer, 'prepareReceiptOrigin') && typeof producer.prepareReceiptOrigin !== 'function') return invalid('literal installed receipt census adapter required.');
  const metadata = dataCopy({ source: producer.source, app: producer.app, bindings: producer.bindings,
    ...(producer.sendGuards === undefined ? {} : { sendGuards: producer.sendGuards }) });
  origin(metadata.source); text(metadata.app);
  if (stableStringify(metadata.source) !== stableStringify(bound.plan.source)) return invalid('framework producer source differs from its checked plan.');
  const names = new Set<string>();
  for (const value of list(metadata.bindings)) {
    const binding = object(value, ['binding', 'from', 'targets']); const name = text(binding['binding']); text(binding['from']);
    if (names.has(name)) return invalid('duplicate framework binding.'); names.add(name);
    const targets = new Set<string>();
    for (const value of list(binding['targets'])) {
      const target = object(value, ['source', 'correlation']); const source = text(target['source']);
      if (targets.has(source) || ![null, 'value', 'arguments'].includes(target['correlation'] as null | string)) return invalid('invalid framework target inventory.');
      targets.add(source);
    }
  }
  const guardRules = new Set<string>(), guardNodes = new Set<string>();
  const modelInputs = new Map<string, ReadonlyMap<string, ModelLexicalSnapshotProfile>>();
  for (const value of list(metadata.sendGuards ?? [])) {
    const guard = object(value, ['rule', 'source', 'owner', 'node', 'binding', 'target', 'inputs',
      ...(Object.hasOwn(value as object, 'eventSource') ? ['eventSource'] : [])]);
    const rule = text(guard['rule']); origin(guard['source']);
    const issueSite = bound.invoiceIssueDecision?.sendRule.node;
    const node = object(guard['node'], ['start', 'end']);
    const occurrence = stableStringify(guard['node']);
    if (guard['owner'] !== def.name || stableStringify(guard['source']) !== stableStringify(bound.plan.source) ||
        !Number.isSafeInteger(node['start']) || !Number.isSafeInteger(node['end']) ||
        (node['start'] as number) < 0 || (node['end'] as number) <= (node['start'] as number) ||
        issueSite !== undefined && (node['start'] !== issueSite.start || node['end'] !== issueSite.end) ||
        guardRules.has(rule) || guardNodes.has(occurrence)) return invalid('exact unique owning SEND guard occurrence required.');
    guardRules.add(rule); guardNodes.add(occurrence);
    const binding = metadata.bindings.find(item => item.binding === guard['binding']);
    if (binding === undefined || !binding.targets.some(item => item.source === guard['target'])) return invalid('SEND guard differs from checked binding/target.');
    const inputs = new Set<string>(), models = new Map<string, ModelLexicalSnapshotProfile>();
    const guardInputs = list(guard['inputs']);
    for (const value of guardInputs) {
      const input = object(value, ['name', 'type']), name = text(input['name']), type = text(input['type']);
      const parsed = parseTypeId(type);
      if (inputs.has(name) || printTypeId(parsed) !== type) return invalid('exact unique canonical SEND lexical type required.');
      inputs.add(name);
      // Nullable model inputs use the existing typed ModelRef/null path; a
      // StoredRow snapshot requires an actual singular nonnull owner row.
      const model = parsed.nullable ? undefined : bindModelLexicalSnapshotProfile({ artifactModels: bound.artifactModels, canonicalModels: bound.canonicalModels,
        ...(bound.valueSchema === undefined ? {} : { valueSchema: bound.valueSchema }),
        ...(bound.valueTypes === undefined ? {} : { valueTypes: bound.valueTypes }) }, type as CanTypeId);
      if (model !== undefined) models.set(name, model);
    }
    if (Object.hasOwn(guard, 'eventSource')) {
      const rawEvent = guard['eventSource'];
      const event = object(rawEvent, ['event', 'handler', 'modelField', 'revisionField', 'predicate',
        ...(typeof rawEvent === 'object' && rawEvent !== null && Object.hasOwn(rawEvent, 'recipientPath') ? ['recipientPath'] : []),
        ...(typeof rawEvent === 'object' && rawEvent !== null && Object.hasOwn(rawEvent, 'ownerDecision') ? ['ownerDecision'] : []),
        ...(typeof rawEvent === 'object' && rawEvent !== null && Object.hasOwn(rawEvent, 'scalarFields') ? ['scalarFields'] : [])]);
      const modelField = object(event['modelField'], ['name', 'model', 'declaration', 'occurrence', 'fields']);
      const revisionField = object(event['revisionField'], ['name', 'type', 'declaration', 'occurrence']);
      const interval = (value: unknown) => {
        const span = object(value, ['start', 'end']);
        return Number.isSafeInteger(span['start']) && Number.isSafeInteger(span['end']) &&
          (span['start'] as number) >= 0 && (span['end'] as number) > (span['start'] as number);
      };
      const modelName = text(modelField['model']), modelNameField = text(modelField['name']);
      const revisionName = text(revisionField['name']);
      const fields = list(modelField['fields']).map(text);
      const declaredFields = bound.artifactModels.get(modelName as ModelName)?.fields;
      const eventAudit=def.name==='events.attendee_notice' && bound.plan.eventNoticeAudit!==undefined;
      if (eventAudit) {
        const profile=checkEventNoticeAuditPlan(bound.plan.eventNoticeAudit,bound.plan.source);
        const scalar=list(event['scalarFields']);
        const field=scalar.length===1?object(scalar[0],['name','slot','type','declaration','occurrence']):undefined;
        if (profile.owner!==def.name || event['event']!==profile.event || modelNameField!=='registration' || modelName!=='events.Registration' ||
            revisionName!=='revision' || stableStringify(fields)!==stableStringify(['state']) || field===undefined || field['name']!=='kind' ||
            field['slot']!=='eventKind' || field['type']!=='events.Notice.kind' || !interval(field['declaration']) || !interval(field['occurrence']) ||
            def.descriptor.inputs.length!==4 || stableStringify(def.descriptor.inputs.filter(i=>i.name==='kind' && i.kind==='enum').map(i=>i.kind==='enum'?i.enumValues:[])[0])!==stableStringify(['confirmation','change','cancellation'])) return invalid('Event SEND needs its exact source-owned scalar event field.');
      } else if (Object.hasOwn(event,'scalarFields')) return invalid('Scalar event SEND fields need their owning audit profile.');
      const ref = def.descriptor.inputs.find(input => input.name === modelNameField);
      const revision = def.descriptor.inputs.find(input => input.name === revisionName);
      if (event['handler'] !== def.name || typeof event['event'] !== 'string' || event['event'] === '' ||
          modelNameField === revisionName || !interval(modelField['declaration']) || !interval(modelField['occurrence']) ||
          !interval(revisionField['declaration']) ||
          (bound.invoiceOverdueDecision === undefined ? !interval(revisionField['occurrence']) :
            revisionField['occurrence'] !== null) || !interval(event['predicate']) ||
          fields.some((field, index) => index > 0 && fields[index - 1]! >= field ||
            (bound.invoiceOverdueDecision !== undefined && field === 'balance' ?
              !bound.artifactModels.has('invoice.Invoice' as ModelName) :
            bound.rentNoticeDecision !== undefined && modelName === 'rent_reservations.Booking' &&
              field === 'version' ? false :
              declaredFields?.filter(item => item.name === field && item.field.kind !== 'secret').length !== 1)) ||
          stableStringify(event['predicate']) !== stableStringify(guard['node']) ||
          ref?.kind !== 'ref' || ref.model !== modelName || !ref.required ||
          Object.hasOwn(def.inputArrays, modelNameField) ||
          revision?.kind !== 'integer' || !revision.required ||
          guardInputs.length !== (def.name === 'success.remind' || eventAudit ? 3 : 2) || !inputs.has('eventTerm') || !inputs.has('eventRevision') ||
          def.name === 'success.remind' && !inputs.has('eventAccountRevision') ||
          guardInputs.some(value => {
            const input = value as { readonly name: string; readonly type: string };
            return input.name==='eventKind' && eventAudit ? input.type!=='enum(confirmation,change,cancellation)' : input.name === 'eventTerm' ? input.type !== modelName : !['eventRevision', ...(def.name === 'success.remind' ? ['eventAccountRevision'] : [])].includes(input.name) || input.type !== 'int';
          }) ||
          !models.has('eventTerm') || eventAudit && !inputs.has('eventKind')) return invalid('event SEND requires its exact declared private field and typed lexical census.');
      if (Object.hasOwn(event, 'ownerDecision')) {
        if (def.name === 'success.renewal_due' || def.name === 'success.remind') {
          const checked = checkSuccessRenewalDecisionPlan(event['ownerDecision'], bound.plan.source);
          if (bound.successRenewalDecision === undefined ||
              stableStringify(checked) !== stableStringify(bound.successRenewalDecision) ||
              checked.sites.send.node.start !== node['start'] || checked.sites.send.node.end !== node['end']) {
            return invalid('renewal SEND owner decision differs from its checked original receipt.');
          }
        } else {
          const checked = checkEventDecisionPlan(event['ownerDecision'], bound.plan.source);
          if (bound.eventDecision === undefined || def.name !== 'maintain.remind' ||
              stableStringify(checked) !== stableStringify(bound.eventDecision) ||
              checked.whenSite.node.start !== node['start'] || checked.whenSite.node.end !== node['end']) {
            return invalid('event SEND owner decision differs from its checked original IF/WHEN receipt.');
          }
        }
      } else if (bound.eventDecision !== undefined || bound.successRenewalDecision !== undefined) {
        return invalid('event SEND omitted its checked original owner decision.');
      }
      if (bound.invoiceOverdueDecision !== undefined) {
        const overdue = bound.invoiceOverdueDecision;
        if (def.name !== overdue.owner || event['event'] !== overdue.event.name ||
            modelName !== overdue.event.model || modelNameField !== overdue.event.modelField ||
            revisionName !== overdue.event.revisionField ||
            guard['binding'] !== 'invoice.Mail' || guard['target'] !== 'std.EmailV1.send' ||
            rule !== overdue.sendRule.rule ||
            stableStringify(guard['node']) !== stableStringify({
              start: overdue.sendRule.node.start, end: overdue.sendRule.node.end }) ||
            stableStringify(fields) !== stableStringify(['balance', 'state']) ||
            Object.hasOwn(event, 'recipientPath')) {
          return invalid('overdue SEND differs from its exact Invoice balance and guarded Mail source.');
        }
      }
      if (bound.rentNoticeDecision !== undefined) {
        const notice = bound.rentNoticeDecision;
        const selected = notice.sendRules.find(item => item.rule === rule);
        if (def.name !== notice.owner || event['event'] !== notice.event ||
            modelName !== 'rent_reservations.Booking' || modelNameField !== 'booking' ||
            revisionName !== 'revision' || guard['binding'] !== 'rent_reservations.Mail' ||
            guard['target'] !== 'std.EmailV1.send' || selected === undefined ||
            stableStringify(guard['node']) !== stableStringify({
              start: selected.node.start, end: selected.node.end }) ||
            stableStringify(fields) !== stableStringify(selected.kind === 'cancellation' ?
              ['version'] : ['status', 'version']) || Object.hasOwn(event, 'recipientPath')) {
          return invalid('Rent Notice SEND differs from its exact Booking branch and guarded Mail source.');
        }
      }
      if (Object.hasOwn(event, 'recipientPath')) {
        const path = object(event['recipientPath'], ['sourceField', 'leafField', 'sourceDependencyId', 'leafDependencyId']);
        const sourceDependencyId = text(path['sourceDependencyId']), leafDependencyId = text(path['leafDependencyId']);
        const sourceField = object(path['sourceField'], ['name', 'model', 'node']);
        const leafField = object(path['leafField'], ['name', 'model', 'node']);
        const appointment = bound.artifactModels.get('appointments.Appointment' as ModelName);
        const contact = bound.artifactModels.get('customer.Contact' as ModelName);
        const link = appointment?.fields.filter(field => field.name === 'contact');
        const email = contact?.fields.filter(field => field.name === 'email');
        const checkedPair = bound.plan.returns.length > 0 && bound.plan.returns.every(returned => {
          const source = returned.dependencies.filter(dep => dep.id === sourceDependencyId);
          const leaf = returned.dependencies.filter(dep => dep.id === leafDependencyId);
          return source.length === 1 && leaf.length === 1 && source[0]!.role === 'data' && leaf[0]!.role === 'data' &&
            source[0]!.queryId === undefined && leaf[0]!.queryId === undefined &&
            source[0]!.model === 'appointments.Appointment' && source[0]!.field === 'contact' &&
            source[0]!.type === 'customer.Contact' && leaf[0]!.model === 'customer.Contact' && leaf[0]!.field === 'email' &&
            stableStringify(source[0]!.source) === stableStringify(leaf[0]!.source) &&
            stableStringify(source[0]!.source) === stableStringify(bound.plan.source) &&
            returned.dependencies.indexOf(source[0]!) < returned.dependencies.indexOf(leaf[0]!);
        });
        if (def.name !== 'appointments.remind' || event['event'] !== 'appointments.Reminder' ||
            modelName !== 'appointments.Appointment' || modelNameField !== 'appointment' || revisionName !== 'revision' ||
            sourceDependencyId === leafDependencyId || !checkedPair ||
            sourceField['model'] !== modelName || sourceField['name'] !== 'contact' ||
            leafField['model'] !== 'customer.Contact' || leafField['name'] !== 'email' ||
            !interval(sourceField['node']) || !interval(leafField['node']) ||
            (sourceField['node'] as { start: number }).start !== (leafField['node'] as { start: number }).start ||
            (sourceField['node'] as { end: number }).end >= (leafField['node'] as { end: number }).end ||
            !fields.includes('contact') || link?.length !== 1 || link[0]!.field.kind !== 'ref' ||
            link[0]!.field.model !== 'customer.Contact' || !link[0]!.required ||
            link[0]!.array !== undefined || link[0]!.nullable === true ||
            email?.length !== 1 || email[0]!.field.kind !== 'string' || email[0]!.valueType !== 'email' ||
            !email[0]!.required || email[0]!.nullable === true || email[0]!.array !== undefined) {
          return invalid('event SEND recipient requires its exact declared Appointment.contact and Contact.email expression.');
        }
      }
    }
    modelInputs.set(rule, models);
  }
  frameworkProducers.set(def, Object.freeze({ ...deepFreeze(metadata), stage: producer.stage, read: producer.read,
    ...(producer.evaluateGuard === undefined ? {} : { evaluateGuard: producer.evaluateGuard }),
    ...(producer.prepareReceiptOrigin === undefined ? {} : { prepareReceiptOrigin: producer.prepareReceiptOrigin }) }));
  frameworkModelInputs.set(def, modelInputs);
}

function primitiveInputType(type: unknown): type is CanTypeId {
  return typeof type === 'string' && /^(text|bool|int|date|datetime|decimal|money|duration|currency|user)$/.test(type);
}

/** The compiler's bounded private Work profiles use frozen Rule slot names
 * in their receipt intrinsics. At admission the handler still has the exact
 * declared event input names; no arbitrary handler gets this alias. */
function declaredEventIntrinsic(def: GeneratedOperationDef): { readonly modelField: string; readonly model: ModelName } | undefined {
  if (def.name === 'events.attendee_notice') return { modelField: 'registration', model: 'events.Registration' as ModelName };
  if (def.name === 'agreements.notice') return { modelField: 'term', model: 'agreements.Term' as ModelName };
  if (def.name === 'agreements.due') return { modelField: 'obligation', model: 'agreements.Obligation' as ModelName };
  if (def.name === 'appointments.remind') return { modelField: 'appointment', model: 'appointments.Appointment' as ModelName };
  if (def.name === 'maintain.remind') return { modelField: 'inspection', model: 'maintain.Inspection' as ModelName };
  if (def.name === 'success.remind') return { modelField: 'followup', model: 'success.FollowUp' as ModelName };
  if (def.name === 'success.renewal_due') return { modelField: 'account', model: 'success.Account' as ModelName };
  if (def.name === 'invoice.overdue') return { modelField: 'invoice', model: 'invoice.Invoice' as ModelName };
  if (def.name === 'rent_reservations.correspondence' || def.name === 'rent_reservations.remind') {
    return { modelField: 'booking', model: 'rent_reservations.Booking' as ModelName };
  }
  return undefined;
}

function admittedEventIntrinsic(call: AdmittedCall, parameter: string): ScenarioReceiptSendGuard['eventSource'] | undefined {
  if (parameter !== 'eventTerm' && parameter !== 'eventRevision' && !(call.def.name==='events.attendee_notice' && (parameter==='eventKind' || parameter==='eventBody'))) return undefined;
  const def = call.def as GeneratedOperationDef, expected = declaredEventIntrinsic(def);
  const sources = frameworkProducers.get(def)?.sendGuards?.flatMap(guard => guard.eventSource === undefined ? [] : [guard.eventSource]) ?? [];
  const source = sources.length > 0 && sources.every(item => item.event === sources[0]!.event &&
    item.handler === sources[0]!.handler && item.modelField.name === sources[0]!.modelField.name &&
    item.modelField.model === sources[0]!.modelField.model &&
    item.revisionField.name === sources[0]!.revisionField.name) ? sources[0] : undefined;
  const due = dueWorkAdmissions.get(call);
  const retained = retainedEventAdmissions.get(call);
  const eventAdmission = source !== undefined && due !== undefined && due.event === source.event && due.eventPayload !== undefined &&
    call.context.kind === 'trusted' && call.context.source === 'schedule' &&
    call.context.trustedSource === `schedule:${source.event}` ||
    source !== undefined && retained !== undefined && retained.event === source.event && retained.eventPayload !== undefined &&
    call.context.kind === 'trusted' && call.context.source === 'schedule' &&
    call.context.trustedSource === `event:${source.event}`;
  if (expected === undefined || source === undefined || source.handler !== def.name ||
      source.modelField.name !== expected.modelField || source.modelField.model !== expected.model ||
      source.revisionField.name !== 'revision' || !eventAdmission) {
    return invalid('event intrinsic requires its original due Work source and checked private handler.');
  }
  return source;
}
function admittedWorkEventPayload(call: AdmittedCall, event: string): unknown {
  const due = dueWorkAdmissions.get(call);
  if (due?.event === event) return due.eventPayload;
  const retained = retainedEventAdmissions.get(call);
  if (retained?.event === event) return retained.eventPayload;
  return undefined;
}

function eventPayloadFields(call:AdmittedCall,event:NonNullable<ScenarioReceiptSendGuard['eventSource']>):string[] {
  return [event.modelField.name,event.revisionField.name,...(call.def.name==='events.attendee_notice'?['kind','body']:
    call.def.name==='success.remind'?['account_revision']:[])];
}
/** Both sealed Success owners admit one Account Notice plus its exact Mail.
 * Follow-up linkage, recipient/title and the two revision fields remain
 * distinct from the renewal profile. Dispatch fences the queued Mail again. */
function successNoticeOwnWrite(call: AdmittedCall, owner: ReceiptOwnerSession, root: StoredRow, account: StoredRow, workRevision: bigint, accountRevision: bigint,
  writes: readonly DomainWrite[], finalHealthy: () => void): boolean {
  const followup = call.def.name === 'success.remind';
  if ((!followup && call.def.name !== 'success.renewal_due') || writes.length !== 1) return false;
  const [only] = writes;
  const queued = owner.framework?.queued.values().next().value;
  const model = owner.capture.bound.artifactModels.get('success.Notice' as ModelName);
  finalHealthy();
  if (only === undefined || only.kind !== 'insert' || only.model !== 'success.Notice' ||
      only.row.parent?.model !== 'success.Account' || only.row.parent.id !== account.id ||
      only.row.version !== 1 || only.row.archivedAt !== null || model === undefined ||
      queued === undefined || queued.operation !== call.def.name ||
      queued.operationId !== call.context.operationId || queued.target !== 'std.EmailV1.send' ||
      queued.occurrenceIndex !== 0 || queued.dispatchGuard !== owner.capture.bound.successRenewalDecision?.sendRule.rule) {
    return false;
  }
  const expected: Record<string, unknown> = {
    revision: encodeValue('int', workRevision), account_revision: encodeValue('int', accountRevision),
    ...(followup ? { followup: encodeValue('success.FollowUp?', makeRecordRef('success.FollowUp', root.id)) } : {}),
    recipient: root.data['email'], subject: followup ? 'Account follow-up' : 'Account renewal due',
    body: followup ? root.data['title'] : 'Review the recorded renewal date; renewal remains a separate agreement action.',
    delivery: encodeValue('delivery(std.EmailV1.send)?', makeDeliveryRef(queued.intentId, queued.target)),
  };
  for (const field of model.fields) {
    if (Object.hasOwn(expected, field.name) || field.default?.kind === 'derived') continue;
    if (field.default?.kind === 'literal') expected[field.name] = field.default.value;
    else if (field.nullable === true) expected[field.name] = null;
    else return false;
  }
  const request = object(queued.arguments, ['binding', 'from', 'arguments']);
  const value = request['arguments'];
  const args = object(value, ['to', 'subject', 'body',
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'attachments') ? ['attachments'] : [])]);
  // format(..., locale=null) may select the default text or its authored
  // Dutch translation. Keep the two fields in the same source locale.
  const originalMessage = args['subject'] === expected['subject'] && args['body'] === expected['body'];
  const translatedMessage = followup ? args['subject'] === 'Klantopvolging' && args['body'] === root.data['title'] :
    args['subject'] === 'Klantverlenging nodig' &&
    args['body'] === 'Controleer de vastgelegde verlengingsdatum; verlenging blijft een afzonderlijke overeenkomstactie.';
  finalHealthy();
  return stableStringify(only.row.data) === stableStringify(expected) &&
    request['binding'] === 'success.Mail' && args['to'] === root.data['email'] &&
    (originalMessage || translatedMessage) &&
    (!Object.hasOwn(args, 'attachments') || list(args['attachments']).length === 0);
}

/** Maintain's checked reminder sends before its sole business SET. The
 * original event row is a pre-write observation, so the final owner overlay
 * may differ only by that exact `reminded_at=now` assignment. */
function maintainReminderOwnWrite(call: AdmittedCall, owner: ReceiptOwnerSession,
  event: NonNullable<ScenarioReceiptSendGuard['eventSource']>, original: StoredRow,
  current: StoredRow | null, writes: readonly DomainWrite[]): boolean {
  if (call.def.name !== 'maintain.remind' || event.event !== 'maintain.Reminder' ||
      event.handler !== 'maintain.remind' || event.modelField.name !== 'inspection' ||
      event.modelField.model !== 'maintain.Inspection' || event.revisionField.name !== 'revision' ||
      current === null || owner.stage !== 1 || owner.framework?.ordinal !== 1 ||
      owner.framework.queued.size !== 1 || owner.framework.skipped.size !== 0 ||
      writes.length !== 1 || writes[0]?.kind !== 'update' ||
      writes[0].model !== 'maintain.Inspection' || writes[0].id !== original.id ||
      current.id !== original.id || current.version !== original.version + 1 ||
      current.updated !== call.context.now || current.updatedBy !== call.context.trustedSource ||
      !sameModelLifetime(original, current) ||
      !Object.hasOwn(current.data, 'reminded_at') ||
      current.data['reminded_at'] !== new Date(call.context.now).toISOString()) return false;
  const restored = { ...current, version: original.version, updated: original.updated,
    updatedBy: original.updatedBy,
    data: { ...current.data, reminded_at: original.data['reminded_at'] } };
  return stableStringify(restored) === stableStringify(original);
}

/** The only non-containment read admitted from a due event is the checked
 * reminder SEND recipient. Its two ordered receipt dependencies must name the
 * exact stored link and email leaf in one source/return; a same-model row or
 * free-standing Contact reference is never sufficient. */
function admittedEventRecipientDependencies(call: AdmittedCall, state: Capture): {
  readonly sourceId: string; readonly leafId: string;
} | undefined {
  if (call.def.name !== 'appointments.remind') return undefined;
  const source = admittedEventIntrinsic(call, 'eventTerm');
  if (source?.recipientPath?.sourceField.name !== 'contact' ||
      source.recipientPath.sourceField.model !== 'appointments.Appointment' ||
      source.recipientPath.leafField.name !== 'email' ||
      source.recipientPath.leafField.model !== 'customer.Contact') return undefined;
  const sourceId = source.recipientPath.sourceDependencyId, leafId = source.recipientPath.leafDependencyId;
  if (sourceId === leafId || state.bound.referenceDependencies.get(sourceId)?.profile.kind !== 'field' ||
      state.bound.plan.returns.length === 0 || !state.bound.plan.returns.every(returned => {
        const link = returned.dependencies.find(dependency => dependency.id === sourceId);
        const leaf = returned.dependencies.find(dependency => dependency.id === leafId);
        return link?.role === 'data' && leaf?.role === 'data' && link.queryId === undefined && leaf.queryId === undefined &&
          link.model === 'appointments.Appointment' && link.field === 'contact' && link.type === 'customer.Contact' &&
          leaf.model === 'customer.Contact' && leaf.field === 'email' &&
          returned.dependencies.indexOf(link) < returned.dependencies.indexOf(leaf);
      })) return undefined;
  return { sourceId, leafId };
}

/** Exact required Contract fields from the original same-load input schema.
 * A stored Model is a terminal slot: walking its fields would require a stored
 * observation rather than an admitted-input intrinsic. */
function contractInputLeaf(def: GeneratedOperationDef, parameter: string): { readonly type: string; readonly model?: string } | undefined {
  const path = parameter.split('/');
  if (path.length < 2 || path.length > 65 || path.some(segment => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(segment))) return undefined;
  const root = def.descriptor.inputs.find(field => field.name === path[0]);
  const declarations = generatedCallInputDeclarations(def);
  if (root?.kind !== 'nominal' || !root.required || root.default !== undefined || root.computedDefault === true ||
      root.valueType === undefined || def.inputArrays[root.name] !== undefined || declarations === undefined) return undefined;
  let type = parseTypeId(root.valueType);
  for (const segment of path.slice(1)) {
    if (type.array || type.nullable || type.requiredArray || type.base.kind !== 'nominal' ||
        declarations.modelNames.has(type.base.path) || !Object.hasOwn(declarations.valueSchema.contracts, type.base.path)) return undefined;
    const contract = declarations.valueSchema.contracts[type.base.path]!;
    const field = Object.hasOwn(contract.fields, segment) ? contract.fields[segment] : undefined;
    if (field === undefined || !field.required || field.hasDefault || field.serverOnly || field.defaultOrigin !== undefined ||
        field.type.array || field.type.nullable || field.type.requiredArray) return undefined;
    type = field.type;
  }
  if (type.base.kind === 'nominal') {
    if (declarations.modelNames.has(type.base.path)) return { type: printTypeId(type), model: type.base.path };
    const alias = declarations.valueSchema.aliases !== undefined && Object.hasOwn(declarations.valueSchema.aliases, type.base.path)
      ? declarations.valueSchema.aliases[type.base.path] : undefined;
    if (alias !== undefined && !alias.type.array && !alias.type.nullable && !alias.type.requiredArray) type = alias.type;
  }
  return { type: printTypeId(type) };
}

/** Read admitted JSON without invoking an accessor or following a prototype. */
function admittedInputWire(inputs: ClosedInputs, parameter: string): unknown {
  let value: unknown = inputs;
  for (const segment of parameter.split('/')) {
    if (typeof value !== 'object' || value === null || Array.isArray(value) ||
        ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return invalid('intrinsic input must be an own supplied admitted slot.');
    const member = Object.getOwnPropertyDescriptor(value, segment);
    if (member === undefined || !('value' in member) || !member.enumerable) return invalid('intrinsic input must be an own supplied admitted slot.');
    value = member.value;
  }
  return value;
}

function primitiveInput(def: GeneratedOperationDef, dependency: ScenarioReceiptIntrinsicDependency): boolean {
  if (dependency.kind !== 'admitted-input') return false;
  if (def.name==='events.attendee_notice' && (dependency.parameter==='eventKind' || dependency.parameter==='eventBody')) {
    return primitiveInput(def, {...dependency,parameter:dependency.parameter==='eventKind'?'kind':'body'});
  }
  if (dependency.parameter === 'eventRevision') {
    if (declaredEventIntrinsic(def) === undefined || dependency.type !== 'int') return false;
    return primitiveInput(def, { ...dependency, parameter: 'revision' });
  }
  if (dependency.parameter.includes('/')) {
    const leaf = contractInputLeaf(def, dependency.parameter);
    return leaf !== undefined && leaf.model === undefined && primitiveInputType(leaf.type) && leaf.type === dependency.type;
  }
  const input = def.descriptor.inputs.find(field => field.name === dependency.parameter);
  if (input === undefined || input.kind === 'ref' || input.kind === 'nominal' || input.kind === 'delivery' ||
      !input.required || input.default !== undefined || input.computedDefault === true ||
      def.inputArrays[dependency.parameter] !== undefined) return false;
  const types: Partial<Record<typeof input.kind, string>> = { string: 'text', boolean: 'bool', integer: 'int',
    datetime: 'datetime', decimal: 'decimal', money: 'money', duration: 'duration', user: 'user' };
  // A collapsed legacy string tag proves neither text nor nullability.
  // Artifact intake derives unambiguous builtin associations, while canonical
  // producers must supply the exact owning checked type for this new claim.
  if (def.name==='events.attendee_notice' && input.name==='kind') return input.kind==='enum' &&
    stableStringify(input.enumValues)===stableStringify(['confirmation','change','cancellation']) && dependency.type==='enum(confirmation,change,cancellation)' && input.valueType===dependency.type;
  const base = types[input.kind], type = input.valueType;
  return base !== undefined && primitiveInputType(type) && type === dependency.type &&
    (type === base || input.kind === 'string' && (type === 'date' || type === 'currency'));
}

function versionedReferenceInput(def: GeneratedOperationDef, dependency: ScenarioReceiptIntrinsicDependency): boolean {
  if (dependency.kind !== 'admitted-reference-version') return false;
  if (dependency.parameter === 'eventTerm') {
    const event = declaredEventIntrinsic(def);
    const input = def.descriptor.inputs.find(field => field.name === event?.modelField);
    return event !== undefined && dependency.model === event.model && input?.kind === 'ref' &&
      input.model === event.model && input.required && input.nullable !== true &&
      input.default === undefined && input.computedDefault !== true &&
      def.inputArrays[input.name] === undefined;
  }
  return requiredVersionedReferenceInput(def, dependency.parameter, dependency.model);
}
function requiredVersionedReferenceInput(def: GeneratedOperationDef, parameter: string, model: ModelName): boolean {
  if (parameter.includes('/')) return contractInputLeaf(def, parameter)?.model === model;
  const input = def.descriptor.inputs.find(field => field.name === parameter);
  return input?.kind === 'ref' && input.model === model && input.required && input.versioned &&
    def.inputArrays[parameter] === undefined && def.inputNullableRefs?.[parameter] !== true;
}
/** Declared required singular versioned reference input model for a parameter, if any. */
function versionedReferenceInputModel(def: GeneratedOperationDef, parameter: string): ModelName | undefined {
  if (parameter.includes('/')) return contractInputLeaf(def, parameter)?.model as ModelName | undefined;
  const input = def.descriptor.inputs.find(field => field.name === parameter);
  return input?.kind === 'ref' && input.required && input.versioned &&
    def.inputArrays[parameter] === undefined && def.inputNullableRefs?.[parameter] !== true
    ? input.model as ModelName : undefined;
}
/** Exact one-hop containment navigation for a query parent edge: the named
 * parameter is a declared required versioned reference whose model is a
 * stored child of the query parent model. Direct same-model inputs keep
 * their existing path with no hop; anything else stays refused. */
function queryParentInputModel(def: GeneratedOperationDef, parameter: string, parent: ModelName,
    artifactModels: ReadonlyMap<ModelName, ArtifactModel>): ModelName | undefined {
  const input = versionedReferenceInputModel(def, parameter);
  if (input === undefined) return undefined;
  if (input === parent) return input;
  return artifactModels.get(input)?.parent === parent ? input : undefined;
}
/** A first-query parent edge is honored only for the exact checked admitted
 * containment: the same checked source, the declared required versioned
 * parent parameter (direct same-model input, or one exact containment hop
 * off a declared child input), the model's actual containment parent, and
 * installed viewer authority over the parent. A foreign, denied or tampered
 * parent keeps the first refusal. */
function checkedFirstQueryParent(bound: BoundPlan, def: GeneratedOperationDef,
  query: NonNullable<BoundPlan['plan']['queries']>[number],
  policy: PolicyTable, readPolicies: ReadonlyMap<ModelName, ViewerSourceReadPolicy> | undefined): boolean {
  const parent = query.parent;
  if (parent === undefined) return true;
  if (parent.origin.kind !== 'admitted-reference' ||
      stableStringify(parent.source) !== stableStringify(query.source) ||
      stableStringify(parent.source) !== stableStringify(bound.plan.source) ||
      queryParentInputModel(def, parent.origin.parameter, parent.model, bound.artifactModels) === undefined ||
      bound.artifactModels.get(query.model)?.parent !== parent.model) return false;
  if (policy.has(parent.model)) return true;
  const read = readPolicies?.get(parent.model);
  return read !== undefined && 'grants' in read;
}

type IntrinsicObservation = NonNullable<ScenarioReceiptAssociation['intrinsics']>[number];

/** Private, source-sealed first-CREATE input. These descriptors are installed
 * only from the verified owning module; they grant no viewer/read permission. */
interface ConstructorInput {
  readonly owner: string; readonly source: ScenarioResultDisclosurePlan['source'];
  readonly parameter: string; readonly rootModel: ModelName; readonly parents: readonly ModelName[];
  readonly sourceDependencyId: string; readonly sourceModel: ModelName; readonly sourceField: string;
  readonly leafDependencyId: string; readonly leafModel: ModelName; readonly leafField: string; readonly type: string;
  readonly create: {readonly start: number; readonly end: number}; readonly model: ModelName; readonly field: string;
}
interface ConstructorCapture {
  readonly profile: ConstructorInput; readonly rows: Array<{model: ModelName; row: StoredRow}>;
  target: StoredRow | null; wire: unknown; consumedId: RecordId | null;
}
const constructorCaptures = new WeakMap<ReceiptOwnerSession, Map<string, ConstructorCapture>>();
const constructorRows = new WeakMap<StoredRow, {owner: ReceiptOwnerSession; profile: ConstructorInput}>();
function constructorInput(call: AdmittedCall, source: string, leaf?: string): ConstructorInput | undefined {
  return referenceProducers.get(call.def as GeneratedOperationDef)?.constructorInputs?.find(value =>
    value.sourceDependencyId === source && (leaf === undefined || value.leafDependencyId === leaf));
}
function bindConstructorInputs(def: GeneratedOperationDef, bound: BoundPlan, raw: unknown): readonly ConstructorInput[] {
  if (raw === undefined) return Object.freeze([]);
  const profiles = list(dataCopy(raw));
  if (profiles.length === 0 || profiles.length > MAX_ITEMS || def.kind !== 'scenario' || def.descriptor.result?.type !== 'void') {
    return invalid('constructor inputs require their checked void owner.');
  }
  const ids = new Set<string>(), sinks = new Set<string>();
  for (const raw of profiles) {
    object(raw, ['owner','source','parameter','rootModel','parents','sourceDependencyId','sourceModel','sourceField',
      'leafDependencyId','leafModel','leafField','type','create','model','field']);
    const value = raw as ConstructorInput;
    origin(value.source); object(value.create,['start','end']);
    for (const textValue of [value.owner,value.parameter,value.rootModel,value.sourceDependencyId,value.sourceModel,
      value.sourceField,value.leafDependencyId,value.leafModel,value.leafField,value.type,value.model,value.field]) text(textValue);
    const reference = bound.referenceDependencies.get(value.sourceDependencyId);
    const sink = `${value.model}\0${value.field}`;
    if (value.owner !== def.name || stableStringify(value.source) !== stableStringify(bound.plan.source) ||
        !requiredVersionedReferenceInput(def,value.parameter,value.rootModel) ||
        !Number.isSafeInteger(value.create.start) || !Number.isSafeInteger(value.create.end) ||
        value.create.start < 0 || value.create.end <= value.create.start ||
        !Array.isArray(value.parents) || value.parents.length > 2 ||
        reference?.profile.kind !== 'field' || reference.profile.array || reference.profile.nullable ||
        reference.dependency.model !== value.sourceModel || reference.profile.field !== value.sourceField ||
        reference.profile.target !== value.leafModel || reference.dependency.role !== 'data' ||
        bound.models.get(value.model)?.fields.get(value.field) !== value.type ||
        bound.models.get(value.leafModel)?.fields.get(value.leafField) !== value.type ||
        !/^(int|text|bool|decimal|money|date|datetime|duration|currency|user)$/.test(value.type) ||
        ids.has(value.sourceDependencyId) || ids.has(value.leafDependencyId) || sinks.has(sink) ||
        !bound.plan.returns.every(returned => {
          const source = returned.dependencies.find(dep => dep.id === value.sourceDependencyId);
          const leaf = returned.dependencies.find(dep => dep.id === value.leafDependencyId);
          return source?.role === 'data' && source.queryId === undefined && leaf?.role === 'data' && leaf.queryId === undefined &&
            leaf.model === value.leafModel && leaf.field === value.leafField && leaf.type === value.type &&
            returned.dependencies.indexOf(source) < returned.dependencies.indexOf(leaf);
        })) return invalid('constructor input differs from its required path, DATA pair or first CREATE field.');
    let model = value.rootModel;
    for (const parent of value.parents) {
      text(parent);
      if (bound.artifactModels.get(model)?.parent !== parent) return invalid('constructor parent differs from its original containment.');
      model = parent;
    }
    if (model !== value.sourceModel) return invalid('constructor input source differs from its required parent path.');
    ids.add(value.sourceDependencyId); ids.add(value.leafDependencyId); sinks.add(sink);
  }
  if (profiles.some(raw => {
    const value = raw as ConstructorInput, first = profiles[0] as ConstructorInput;
    return value.model !== first.model || stableStringify(value.create) !== stableStringify(first.create);
  })) return invalid('constructor inputs must belong to one original first CREATE.');
  return deepFreeze(profiles as ConstructorInput[]);
}

async function observeConstructorSource(call: AdmittedCall, store: StoragePort, owner: ReceiptOwnerSession,
  state: Capture, dependencyId: string, row: StoredRow): Promise<(() => Promise<void>) | undefined> {
  const profile = constructorInput(call,dependencyId);
  if (profile === undefined || owner.call !== call || owner.stage !== 0) return undefined;
  if (owner.session === null || owner.callGuards.length >= MAX_ITEMS) {
    return invalid('constructor input requires its original pre-write owner stage.');
  }
  const healthy = () => {
    capture(call,store); ownerHealthy(owner);
    if (owner.executingCall !== call || owner.stage !== 0 || !owner.busy || state.pending !== 1 || state.returnId !== null) {
      return invalid('constructor input crossed its original evaluation stage.');
    }
  };
  const reference = call.recordRefs.find(ref => ref.param === profile.parameter && ref.model === profile.rootModel);
  if (reference === undefined || reference.expectedVersion === null || reference.row.version !== reference.expectedVersion) {
    return invalid('constructor input lacks its admitted required versioned root.');
  }
  const rows: ConstructorCapture['rows'] = [];
  let model = profile.rootModel, id = reference.id;
  for (let depth=0; depth<=profile.parents.length; depth++) {
    const current = await owner.session.views.final.get(model,id); healthy();
    if (current === null || current.archivedAt !== null || depth === 0 && stableStringify(current) !== stableStringify(reference.row)) {
      throw new StateError('forbidden','Constructor input root lifetime changed.');
    }
    rows.push({model,row:deepFreeze(dataCopy(current))});
    if (depth < profile.parents.length) {
      if (current.parent === null || current.parent === undefined || current.parent.model !== profile.parents[depth]) return invalid('constructor input parent is not its original required edge.');
      model = current.parent.model; id = current.parent.id;
    } else if (model !== profile.sourceModel || id !== row.id || stableStringify(current) !== stableStringify(row)) {
      throw new StateError('forbidden','Constructor input is not its admitted source row.');
    }
  }
  const memberships = scenarioReceiptMemberships(owner.call,store), actor = call.context.actor?.userId,
    team = call.context.team?.teamId;
  const readMembership = async () => actor === undefined || team === undefined ? null
    : checkedMembershipFact(await memberships.findMembership(team,actor),team,actor);
  const membership = await readMembership(); healthy();
  const captured: ConstructorCapture = {profile,rows,target:null,wire:undefined,consumedId:null};
  let captures = constructorCaptures.get(owner);
  if (captures === undefined) {captures=new Map();constructorCaptures.set(owner,captures);}
  if (captures.has(dependencyId)) return invalid('constructor input was evaluated twice.');
  captures.set(dependencyId,captured);
  const revalidate = async () => {
    healthy();
    for (const entry of captured.rows) {
      const now = await owner.session!.views.final.get(entry.model,entry.row.id); healthy();
      if (now === null || stableStringify(now) !== stableStringify(entry.row)) throw new StateError('forbidden','Constructor input changed during evaluation.');
    }
    const now = await readMembership(); healthy();
    if (stableStringify(now) !== stableStringify(membership)) throw new StateError('forbidden','Constructor input Identity changed.');
    if (await store.readRevision() !== call.revision) throw new StateError('conflict','Constructor input moved beyond its checkpoint.');
    healthy();
  };
  await revalidate();
  owner.callGuards.push(Object.freeze({name:`constructor-input:${call.def.name}:${dependencyId}`,evaluate:async()=>{
    const final = owner.finalized;
    if (final === null || owner.capture.poisoned || captured.target === null || captured.consumedId === null) {
      return invalid('constructor input lacks its original scalar and actual staged CREATE.');
    }
    const inserted = final.writes.find(write => write.kind === 'insert' && write.model === profile.model && write.row.id === captured.consumedId);
    if (inserted?.kind !== 'insert' || stableStringify(inserted.row.data[profile.field]) !== stableStringify(captured.wire)) {
      throw new StateError('forbidden','Constructor input changed in its final created field.');
    }
    for (const entry of captured.rows) {
      if (final.writes.some(write => write.model === entry.model && (write.kind === 'insert' ? write.row.id : write.id) === entry.row.id)) {
        throw new StateError('forbidden','Constructor input source was changed by its owner.');
      }
      const now = await store.cohortLoad({model:entry.model,id:entry.row.id,expectedRevision:call.revision});
      if (owner.finalized !== final || owner.capture.poisoned || now === null || stableStringify(now) !== stableStringify(entry.row)) {
        throw new StateError('forbidden','Constructor input source changed before commit.');
      }
    }
    const now = await readMembership();
    if (owner.finalized !== final || owner.capture.poisoned || stableStringify(now) !== stableStringify(membership)) {
      throw new StateError('forbidden','Constructor input Identity changed before commit.');
    }
    if (await store.readRevision() !== call.revision) throw new StateError('conflict','Constructor input commit moved beyond its checkpoint.');
    return true;
  }}));
  return revalidate;
}

/** Installed current viewer policy for checked stored reference influence.
 * Source field capture confers no authority over any referenced record. */
export interface ScenarioReceiptReferenceProducer {
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly app: string;
  readonly policy: PolicyTable;
  /** Complete original current read declarations, captured by the same verified
   * loader. Required for newly-created model results and complete field-grant
   * projection of original SEND model lexicals and reserved row ID dependencies. Bind the framework producer
   * first when SEND lexicals are this definition's only reference consumer. */
  readonly readPolicies?: ReadonlyMap<ModelName, ViewerSourceReadPolicy>;
  /** Verified Require reads of a scalar or whole Contract from an original first selection.
   * These are execution guards, independently of the selected result closure. */
  readonly constructorInputs?: readonly ConstructorInput[];
  readonly executionSites?: readonly ScenarioReceiptMembershipSite[];
  readonly executionDependencies?: readonly {
    readonly siteIndex: number; readonly queryId: string;
    readonly node: { readonly start: number; readonly end: number };
    readonly dependency: ScenarioResultDisclosurePlan['returns'][number]['dependencies'][number];
  }[];
}
type ExecutionDependency = NonNullable<ScenarioReceiptReferenceProducer['executionDependencies']>[number];
type BoundExecutionDependency = { readonly association: ExecutionDependency; readonly profile: StoredNominalFieldProfile | undefined };
const executedDependencies = new WeakMap<Capture, Set<string>>();
const referenceProducers = new WeakMap<GeneratedOperationDef, ScenarioReceiptReferenceProducer & {
  readonly boundExecutionDependencies: ReadonlyMap<string, BoundExecutionDependency>;
}>();
export function bindScenarioReceiptReferenceProducer(def: GeneratedOperationDef, producer: ScenarioReceiptReferenceProducer): void {
  const bound = boundPlans.get(def);
  const modelInputs = frameworkModelInputs.get(def);
  if (bound === undefined || bound.referenceDependencies.size === 0 && bound.fileDependencies.size === 0 && !Object.hasOwn(producer, 'executionDependencies') &&
      !bound.plan.sourceLoops?.loops.some(loop=>loop.copy!==undefined) &&
      ![...bound.nominalDependencies.values()].some(value => value.profile.hasFiles) && bound.idDependencies.size === 0 && bound.resultModel === undefined &&
      !bound.plan.queries?.some(query => query.parent !== undefined || query.dependencies.some(dep => dep.field === 'parent')) &&
      ![...modelInputs?.values() ?? []].some(inputs => inputs.size !== 0) && !(def.kind === 'scenario' && hasNominalAssignments(bound)) || invokedPlans.has(def) || referenceProducers.has(def)) {
    return invalid('reference producer requires one checked source binding before execution.');
  }
  object(producer, ['source', 'app', 'policy', ...(Object.hasOwn(producer, 'readPolicies') ? ['readPolicies'] : []),
    ...(Object.hasOwn(producer, 'executionDependencies') ? ['executionDependencies'] : []),
    ...(Object.hasOwn(producer, 'executionSites') ? ['executionSites'] : []),
    ...(Object.hasOwn(producer, 'constructorInputs') ? ['constructorInputs'] : [])]); origin(producer.source); text(producer.app);
  if (stableStringify(dataCopy(producer.source)) !== stableStringify(bound.plan.source) || !(producer.policy instanceof Map)) {
    return invalid('reference producer differs from its checked source/policy.');
  }
  const policy = buildPolicyTable([...Map.prototype.entries.call(producer.policy)].map(([model, value]) => {
    const copied = dataCopy(value);
    if (copied.model !== model) return invalid('reference policy model differs from its owning key.');
    return copied;
  }), bound.canonicalModels);
  const readPolicies = producer.readPolicies === undefined ? undefined : captureSourceReadPolicies(producer.readPolicies);
  for(const loop of bound.plan.sourceLoops?.loops??[])if(loop.copy!==undefined){
    let model:ModelName|undefined=loop.model as ModelName;
    const seen=new Set<ModelName>();
    while(model!==undefined){
      const declaration=bound.artifactModels.get(model),read=readPolicies?.get(model);
      if(seen.has(model)||declaration===undefined||read===undefined||read.parent!==declaration.parent
          ||!('grants' in read))return invalid('Source copy requires its complete original field and ancestor policies.');
      seen.add(model);model=declaration.parent as ModelName|undefined;
    }
    for(const field of loop.copy.fields)if(bound.models.get(loop.model as ModelName)?.fields.get(field.name)!==field.type){
      return invalid('Source copy differs from its original scalar field inventory.');
    }
  }
  for (const { dependency } of bound.referenceDependencies.values()) {
    if (!readPolicies?.has(dependency.model)) {
      if (!policy.has(dependency.model)) return invalid('reference source model requires its actual viewer policy.');
      continue;
    }
    let model: ModelName | undefined = dependency.model;
    const seen = new Set<ModelName>();
    while (model !== undefined) {
      const declaration = bound.artifactModels.get(model), read = readPolicies.get(model);
      if (seen.has(model) || declaration === undefined || read === undefined || read.parent !== declaration.parent ||
          !('grants' in read) && !policy.has(model)) return invalid('reference source requires its exact complete ancestor policies.');
      seen.add(model); model = declaration.parent as ModelName | undefined;
    }
    if (!('grants' in readPolicies.get(dependency.model)!) && !policy.has(dependency.model)) {
      return invalid('reference source model requires its actual whole field policy.');
    }
  }
  if ([...bound.fileDependencies.values()].some(value => {
    const read = readPolicies?.get(value.dependency.model); return read === undefined || !('grants' in read);
  })) return invalid('stored File dependencies require their complete original source field grants.');
  for (const value of bound.nominalDependencies.values()) if (value.profile.hasFiles) {
    let model: ModelName | undefined = value.dependency.model;
    const seen = new Set<ModelName>();
    while (model !== undefined) {
      const declaration = bound.artifactModels.get(model), read = readPolicies?.get(model);
      if (seen.has(model) || declaration === undefined || read === undefined || read.parent !== declaration.parent ||
          !('grants' in read) && (!policy.has(model) || model === value.dependency.model)) {
        return invalid('protected stored contracts require their exact complete source and ancestor policies.');
      }
      seen.add(model); model = declaration.parent as ModelName | undefined;
    }
  }
  if ([...bound.idDependencies.values()].some(dependency => {
    const read = readPolicies?.get(dependency.model); return read === undefined || !('grants' in read);
  })) return invalid('row id dependencies require their complete original source field grants.');
  if (bound.resultModel !== undefined && (readPolicies === undefined || !readPolicies.has(bound.resultModel))) {
    return invalid('model result requires its installed original source read policy.');
  }
  if (bound.resultModel !== undefined && bound.plan.queries?.some(query => {
    const read = readPolicies?.get(query.model); return read === undefined || !('grants' in read);
  })) return invalid('model query influences require their complete original source field grants.');
  if (bound.plan.queries?.some(query => (query.parent !== undefined || query.dependencies.some(dep => dep.field === 'parent')) &&
      [query.model, ...(query.parent === undefined ? [] : [query.parent.model])].some(model =>
        readPolicies?.get(model) === undefined || !('grants' in readPolicies.get(model)!)))) {
    return invalid('parent query metadata requires its complete original source and ancestor grants.');
  }
  if ([...modelInputs?.values() ?? []].some(inputs => [...inputs.values()].some(model => {
    const read = readPolicies?.get(model.model); return read === undefined || !('grants' in read);
  }))) return invalid('model SEND lexical inputs require their complete original source field grants.');
  if (Object.hasOwn(producer, 'executionSites') !== Object.hasOwn(producer, 'executionDependencies') ||
      Object.hasOwn(producer, 'executionDependencies') && (!Array.isArray(producer.executionDependencies) ||
        producer.executionDependencies.length === 0 || !Array.isArray(producer.executionSites))) {
    return invalid('execution Contract dependencies require their original checked source sites.');
  }
  const sites = producer.executionSites === undefined ? [] : checkScenarioReceiptMembershipSites(producer.executionSites);
  if (producer.executionSites !== undefined) {
    const source = membershipSource(def, bound);
    assertScenarioReceiptMembershipSource(def, source);
    if (sites.some(site => site.owner !== def.name || stableStringify(site.source) !== stableStringify(source))) {
      return invalid('execution Contract sites differ from their exact canonical owner/source.');
    }
  }
  const executions = new Map<string, BoundExecutionDependency>();
  for (const raw of list(dataCopy(producer.executionDependencies ?? []))) {
    object(raw, ['siteIndex', 'queryId', 'node', 'dependency']);
    const value = raw as ExecutionDependency;
    object(value.node, ['start', 'end']);
    const dep = value.dependency;
    object(dep, ['id', 'source', 'role', 'model', 'field', 'type']);
    text(dep.id); text(dep.model); text(dep.field); origin(dep.source); text(value.queryId);
    const site = sites[value.siteIndex];
    const query = bound.plan.queries?.find(query => query.id === value.queryId);
    const seatPair = query === undefined ? undefined : countFirstSeatShape(def, bound, query.id);
    const seatFirstMark = queryProducers.get(def)?.first?.find(mark => mark.queryId === query?.id);
    const seatGuardOverlap = seatPair !== undefined && seatFirstMark?.targetConsumed === true &&
      seatFirstMark.guardConsumed === true && site?.stage === 'body-require' &&
      dep.model === seatPair.first.model &&
      dep.field === 'active' && dep.type === 'bool' && dep.role === 'control' &&
      value.node.start >= seatFirstMark.statement.end;
    if (!Number.isSafeInteger(value.siteIndex) || value.siteIndex < 0 ||
        site === undefined || site.owner !== def.name || !['leading-require', 'body-require'].includes(site.stage) ||
        stableStringify(dep.source) !== stableStringify(site.source) ||
        !Number.isSafeInteger(value.node.start) || !Number.isSafeInteger(value.node.end) ||
        value.node.start < site.node.start || value.node.end <= value.node.start || value.node.end > site.node.end ||
        dep.role !== 'control' || query === undefined || query.model !== dep.model ||
        stableStringify(query.source) !== stableStringify(bound.plan.source) ||
        executions.has(dep.id) ||
        // DESIGN442 (0411): a guard-consumed decision read keeps its execution
        // capture despite return-dep status. The compiler emits the overlap
        // only for the single guard-consumed first query of the model, and
        // the owner grant independently requires the checked mark plus the
        // same single-query scalar shape; the result path keeps its own
        // checks. Every other overlap keeps the result path exactly.
        (bound.plan.returns.some(returned => returned.dependencies.some(other => other.id === dep.id)) &&
          !((bound.plan.queries?.length ?? 0) === 1 && bound.resultModel === undefined &&
            query.dependencies.some(item => item.role === 'control' && item.field !== 'parent' && item.field === dep.field)) &&
          !seatGuardOverlap) ||
        bound.plan.queries?.some(query => query.dependencies.some(other => other.id === dep.id))) {
      return invalid('execution Contract dependency requires its exact owning Require, first query and unique occurrence.');
    }
    let profile: StoredNominalFieldProfile | undefined;
    if (/^(int|datetime|text|bool|decimal|money|date|duration|currency|user)$/.test(dep.type)) {
      if (bound.models.get(dep.model)?.fields.get(dep.field) !== scalarType(dep.type)) {
        return invalid('execution scalar dependency differs from its exact declared field type.');
      }
    } else {
      profile = storedNominalField(bound, dep.model, dep.field, dep.type);
      if (profile.array || profile.nullable || profile.hasFiles) return invalid('execution dependency requires its singular ordinary whole Contract.');
    }
    let model: ModelName | undefined = dep.model;
    const seen = new Set<ModelName>();
    while (model !== undefined) {
      const declaration = bound.artifactModels.get(model), read = readPolicies?.get(model);
      if (seen.has(model) || declaration === undefined || read === undefined || read.parent !== declaration.parent ||
          !('grants' in read) && (!policy.has(model) || model === dep.model)) {
        return invalid('execution Contract dependency requires its complete original source field grants.');
      }
      seen.add(model); model = declaration.parent as ModelName | undefined;
    }
    executions.set(dep.id, Object.freeze({ association: deepFreeze(value), profile }));
  }
  const constructorInputs = bindConstructorInputs(def,bound,producer.constructorInputs);
  referenceProducers.set(def, Object.freeze({ source: bound.plan.source, app: producer.app, policy, boundExecutionDependencies: executions, constructorInputs,
    ...(readPolicies === undefined ? {} : { readPolicies }) }));
}

export type ScenarioReceiptAnyPredicate = (candidate: {
  readonly slot: ScenarioReceiptQuerySlot; readonly record: ProjectedRecord;
}) => boolean | Promise<boolean>;

/** Loader-only policy wiring, bound to the same checked source and app. */
/** Original checked Let(first) occurrence; no result-disclosure edge is implied. */
export interface ScenarioReceiptQueryFirstMetadata {
  readonly queryId: string;
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly query: { readonly start: number; readonly end: number };
  readonly node: { readonly start: number; readonly end: number };
  readonly statement: { readonly start: number; readonly end: number };
  /** DESIGN442 guard-consumed mark: the confined hook slice consumes this
   * occurrence only as a decision and grants nothing. Honored only with a
   * bound execution dependency for the same query; ordinary viewer behavior
   * is unchanged everywhere else. */
  readonly guardConsumed?: true;
  /** DESIGN442 presence-consumed mark: the same confined slice whose
   * `Require` consumes only the first binding's presence (no stored-field
   * read, hence no execution dependency). Honored only for the single-query
   * decision shape with no bound execution reads for the query. */
  readonly presenceConsumed?: true;
  /** Exact void null-branch create-or-update target, independently proved by
   * the compiler; no selected field flows into values or a result. */
  readonly targetConsumed?: true;
}
/** The checked paid-seat assignment has one pre-write capacity count followed
 * by one first-selected create/reactivation target. The ordered query plan is
 * the compiler's source inventory; both occurrences retain the same admitted
 * Term parent and their exact CONTROL fields. No other void query pair gains
 * owner-domain authority from a first marker. */
function countFirstSeatShape(def: GeneratedOperationDef, bound: BoundPlan,
  firstQueryId: string): { readonly count: ScenarioReceiptQueryPlan; readonly first: ScenarioReceiptQueryPlan } | undefined {
  const queries = bound.plan.queries;
  if (def.name !== 'member_terms.assign' || bound.type !== 'void' || bound.resultModel !== undefined ||
      queries?.length !== 2 || queries[1]?.id !== firstQueryId) return undefined;
  const [count, first] = queries;
  if (count === undefined || first === undefined || count.id === first.id ||
      count.model !== 'member_terms.Seat' || first.model !== count.model ||
      count.parent?.model !== 'member_terms.Term' || count.parent.origin.kind !== 'admitted-reference' ||
      count.parent.origin.parameter !== 'term' ||
      stableStringify(count.parent) !== stableStringify(first.parent) ||
      stableStringify(count.source) !== stableStringify(bound.plan.source) ||
      stableStringify(first.source) !== stableStringify(bound.plan.source) ||
      count.archived !== 'exclude' || first.archived !== 'exclude' ||
      count.limit !== null || first.limit !== null || count.order.length !== 0 ||
      first.order.length !== 1 || first.order[0]?.field !== 'id' || first.order[0].direction !== 'asc' ||
      count.dependencies.length !== 1 || count.dependencies[0]?.role !== 'control' ||
      count.dependencies[0].field !== 'active' || count.dependencies[0].type !== 'bool' ||
      first.dependencies.length !== 1 || first.dependencies[0]?.role !== 'control' ||
      first.dependencies[0].field !== 'account' || first.dependencies[0].type !== 'user' ||
      bound.plan.returns.length === 0 ||
      !bound.plan.returns.every(returned => {
        const ids = returnQueryIds(returned);
        return ids.length === 2 && ids.includes(count.id) && ids.includes(first.id);
      }) || queryParentInputModel(def, 'term', count.parent.model, bound.artifactModels) !== count.parent.model ||
      bound.artifactModels.get(count.model)?.parent !== count.parent.model) return undefined;
  return { count, first };
}
function firstQueryNode(value: unknown): { readonly start: number; readonly end: number } {
  const node = object(value, ['start', 'end']);
  if (!Number.isSafeInteger(node.start) || !Number.isSafeInteger(node.end) ||
      (node.start as number) < 0 || (node.end as number) <= (node.start as number)) return invalid('first requires its exact source interval.');
  return { start: node.start as number, end: node.end as number };
}
/** Exact source-owned COUNT+1 consumed by one authored INT CREATE field.
 * It authenticates scalar use only; all domain rows retain current policies. */
interface ConstructorCount {
  readonly owner:string; readonly source:ScenarioResultDisclosurePlan['source']; readonly queryId:string;
  readonly stage:number; readonly create:{readonly start:number;readonly end:number};
  readonly model:ModelName; readonly field:string;
  readonly createdParent?:{readonly stage:number;readonly model:ModelName;readonly create:{readonly start:number;readonly end:number};readonly parameter:string};
}
interface CreatedCountParent {readonly profile:ConstructorCount;readonly id:RecordId;readonly row:StoredRow;readonly parent:{readonly model:ModelName;readonly id:RecordId};}
const createdCountParents=new WeakMap<ReceiptOwnerSession,Map<string,CreatedCountParent>>();
interface ConstructorCountCapture {readonly profile:ConstructorCount;readonly query:QueryExecution;readonly wire:unknown; consumedId:RecordId|null;}
const constructorCountCaptures=new WeakMap<ReceiptOwnerSession,Map<string,ConstructorCountCapture>>();
function bindConstructorCounts(def:GeneratedOperationDef,bound:BoundPlan,raw:unknown):readonly ConstructorCount[] {
  if(raw===undefined)return Object.freeze([]);
  const profiles=list(dataCopy(raw)),ids=new Set<string>(),stages=new Set<number>();
  if(bound.type!=='void'||bound.resultModel!==undefined||profiles.length===0||profiles.length>MAX_ITEMS)return invalid('constructor COUNT requires its exact void owner.');
  for(const raw of profiles){
    object(raw,['owner','source','queryId','stage','create','model','field',...(typeof raw==='object'&&raw!==null&&Object.hasOwn(raw,'createdParent')?['createdParent']:[])]);
    const value=raw as ConstructorCount;origin(value.source);firstQueryNode(value.create);
    text(value.queryId);text(value.model);text(value.field);
    const query=bound.plan.queries?.find(query=>query.id===value.queryId);
    if(value.owner!==def.name||stableStringify(value.source)!==stableStringify(bound.plan.source)||
        !Number.isSafeInteger(value.stage)||value.stage<0||value.stage>=MAX_ITEMS||ids.has(value.queryId)||stages.has(value.stage)||
        query===undefined||query.dependencies.length!==0||query.order.length!==0||query.limit!==null||query.archived!=='exclude'||
        query.parent?.origin.kind!=='admitted-reference'||queryParentInputModel(def,query.parent.origin.parameter,query.parent.model,bound.artifactModels)===undefined||
        bound.artifactModels.get(query.model)?.parent!==query.parent.model||
        bound.artifactModels.get(value.model)?.parent!==query.parent.model||bound.models.get(value.model)?.fields.get(value.field)!=='int'||
        !bound.plan.returns.every(returned=>returned.projection===undefined&&returnQueryIds(returned).includes(query.id)))return invalid('constructor COUNT differs from its exact contained query, stage or INT CREATE field.');
    if(value.createdParent!==undefined){
      const parent=value.createdParent;object(parent,['stage','model','create','parameter']);firstQueryNode(parent.create);text(parent.parameter);text(parent.model);
      if(!Number.isSafeInteger(parent.stage)||parent.stage<0||parent.stage>=value.stage||
          query.parent.origin.parameter!==parent.parameter||!requiredVersionedReferenceInput(def,parent.parameter,query.parent.model)||
          bound.artifactModels.get(parent.model)?.parent!==query.parent.model)return invalid('created COUNT parent differs from its original required CREATE parent.');
    }
    ids.add(value.queryId);stages.add(value.stage);
  }
  return deepFreeze(profiles as ConstructorCount[]);
}
export interface ScenarioReceiptQueryProducer {
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly app: string;
  readonly policy: PolicyTable;
  /** Original installed source grants, including row rules and ancestors.
   * Functions receive State's actual current observation, never a root actor fallback. */
  readonly readPolicies?: ReadonlyMap<ModelName, ViewerSourceReadPolicy>;
  readonly selections?: readonly ScenarioQuerySelectionMetadata[];
  readonly constructorCounts?: readonly ConstructorCount[];
  readonly first?: readonly ScenarioReceiptQueryFirstMetadata[];
  /** Literal checked stored-bool or finite first-read predicate ANY profiles. */
  readonly any?: readonly ScenarioQueryAnyMetadata[];
  /** Verified host consumes the exact active source closure synchronously.
   * Captures include the original once-evaluated outer arguments; metadata
   * or a copied function cannot create this call/query execution lifetime. */
  readonly captureAnyPredicate?: (call: AdmittedCall, queryId: string) => ScenarioReceiptAnyPredicate;
}
const queryProducers = new WeakMap<GeneratedOperationDef, ScenarioReceiptQueryProducer>();
const querySelections = new WeakMap<GeneratedOperationDef, ReadonlyMap<string, ScenarioQuerySelectionProfile>>();
export function bindScenarioReceiptQueryProducer(def: GeneratedOperationDef, producer: ScenarioReceiptQueryProducer): void {
  const bound = boundPlans.get(def);
  if (bound === undefined || !bound.plan.queries?.length || invokedPlans.has(def) || queryProducers.has(def)) return invalid('query producer requires one checked source binding before execution.');
  object(producer, ['source', 'app', 'policy', ...(Object.hasOwn(producer,'constructorCounts')?['constructorCounts']:[]), ...(Object.hasOwn(producer, 'readPolicies') ? ['readPolicies'] : []), ...(Object.hasOwn(producer, 'selections') ? ['selections'] : []), ...(Object.hasOwn(producer, 'first') ? ['first'] : []), ...(Object.hasOwn(producer, 'any') ? ['any'] : []), ...(Object.hasOwn(producer, 'captureAnyPredicate') ? ['captureAnyPredicate'] : [])]); origin(producer.source); text(producer.app);
  if (stableStringify(dataCopy(producer.source)) !== stableStringify(bound.plan.source) || !(producer.policy instanceof Map)) return invalid('query producer differs from its checked source/policy.');
  const policies = [...producer.policy].map(([model, value]) => {
    const copied = dataCopy(value);
    if (copied.model !== model) return invalid('query policy model differs from its owning key.');
    return copied;
  });
  // A detached policy must be validated anew against the registry's real
  // canonical declarations so its private row field bindings survive copying.
  const policy = buildPolicyTable(policies, bound.canonicalModels);
  let readPolicies: ReadonlyMap<ModelName, ViewerSourceReadPolicy> | undefined;
  if (Object.hasOwn(producer, 'readPolicies')) {
    if (!(producer.readPolicies instanceof Map) || Object.getPrototypeOf(producer.readPolicies) !== Map.prototype ||
        Reflect.ownKeys(producer.readPolicies).length !== 0) return invalid('query requires its own original source policy map.');
    readPolicies = captureSourceReadPolicies(new Map(Map.prototype.entries.call(producer.readPolicies)));
    for (const query of bound.plan.queries) {
      let model: ModelName | undefined = query.model;
      const seen = new Set<ModelName>();
      while (model !== undefined) {
        const declaration = bound.artifactModels.get(model), read = readPolicies.get(model);
        if (seen.has(model) || declaration === undefined || read === undefined || read.parent !== declaration.parent ||
            !('grants' in read) && !policy.has(model)) return invalid('query source requires its exact owning model and complete ancestor policies.');
        seen.add(model); model = declaration.parent as ModelName | undefined;
      }
    }
  }
  if (bound.plan.queries.some(query => !policy.has(query.model) &&
      (readPolicies?.get(query.model) === undefined || !('grants' in readPolicies.get(query.model)!)))) return invalid('query model requires its actual viewer policy.');
  const first: ScenarioReceiptQueryFirstMetadata[] = [];
  for (const raw of list(dataCopy(producer.first ?? []))) {
    const rawObject = typeof raw === 'object' && raw !== null ? raw : undefined;
    const metadata = object(raw, ['queryId', 'source', 'query', 'node', 'statement',
      ...(rawObject !== undefined && Object.hasOwn(rawObject, 'guardConsumed') ? ['guardConsumed'] : []),
      ...(rawObject !== undefined && Object.hasOwn(rawObject, 'presenceConsumed') ? ['presenceConsumed'] : []),
      ...(rawObject !== undefined && Object.hasOwn(rawObject, 'targetConsumed') ? ['targetConsumed'] : [])]);
    const queryId = text(metadata.queryId), query = bound.plan.queries.find(query => query.id === queryId);
    origin(metadata.source);
    if (rawObject !== undefined && Object.hasOwn(rawObject, 'guardConsumed') && metadata.guardConsumed !== true ||
        rawObject !== undefined && Object.hasOwn(rawObject, 'presenceConsumed') && metadata.presenceConsumed !== true ||
        rawObject !== undefined && Object.hasOwn(rawObject, 'targetConsumed') && metadata.targetConsumed !== true ||
        metadata.targetConsumed === true && (metadata.presenceConsumed === true ||
          metadata.guardConsumed === true && countFirstSeatShape(def, bound, queryId) === undefined)) {
      return invalid('first guard mark requires its exact checked decision-consumed occurrence.');
    }
    const interval = firstQueryNode(metadata.query), node = firstQueryNode(metadata.node), statement = firstQueryNode(metadata.statement);
    const containedOrderOnlyTarget = metadata.targetConsumed === true && query?.parent !== undefined &&
      query.order.length === 1 && bound.plan.queries?.length === 1 &&
      bound.resultModel === undefined && bound.type === 'void';
    if (query === undefined || !checkedFirstQueryParent(bound, def, query, policy, readPolicies) || query.limit !== null || query.archived !== 'exclude' ||
        query.dependencies.length === 0 && !containedOrderOnlyTarget ||
        !referenceFirstPredicate(bound, query, metadata as unknown as ScenarioReceiptQueryFirstMetadata) && query.dependencies.some(dependency => dependency.role !== 'control' ||
          (!['bool','int','decimal','text','money','date','datetime','duration','currency','user'].includes(dependency.type) &&
            !(dependency.type.length > 0 && bound.artifactModels.get(query.model)?.fields.some(field => field.name === dependency.field &&
              typeof field.field === 'object' && field.field !== null &&
              (field.field as { kind?: unknown }).kind === 'enum' &&
              Array.isArray((field.field as { values?: unknown }).values) &&
              (field.field as { values: unknown[] }).values.length > 0)))) ||
        new Set(query.dependencies.map(dependency => dependency.id)).size !== query.dependencies.length ||
        query.order.some(order => order.field !== 'id' || order.direction !== 'asc') ||
        stableStringify(metadata.source) !== stableStringify(query.source) ||
        stableStringify(metadata.source) !== stableStringify(bound.plan.source) ||
        interval.start < node.start || interval.end > node.end || node.start < statement.start || node.end > statement.end || first.some(value => value.queryId === queryId ||
          value.node.start === node.start && value.node.end === node.end)) return invalid('first requires its unique original unscoped checked Let and call.');
    first.push({ queryId, source: query.source, query: interval, node, statement,
      ...(metadata.guardConsumed === true ? { guardConsumed: true as const } : {}),
      ...(metadata.presenceConsumed === true ? { presenceConsumed: true as const } : {}),
      ...(metadata.targetConsumed === true ? { targetConsumed: true as const } : {}) });
  }
  const selections = new Map<string, ScenarioQuerySelectionProfile>();
  for (const metadata of list(dataCopy(producer.selections ?? []))) {
    const profile = bindScenarioQuerySelection(bound, metadata as ScenarioQuerySelectionMetadata);
    if (bound.resultModel === undefined || selections.has(profile.queryId) ||
        bound.plan.queries?.find(query => query.id === profile.queryId)?.parent === undefined || readPolicies === undefined ||
        !('grants' in readPolicies.get(profile.model)!)) return invalid('selected messages require their exact contained created-model consumer and source grants.');
    selections.set(profile.queryId, profile);
  }
  if (bound.plan.queries.some(query => query.dependencies.some(dependency => dependency.role === 'data') &&
      bound.resultModel !== undefined && !selections.has(query.id))) return invalid('intermediate DATA query requires its checked selected-message recipe.');
  const anyQueries = new Map<string, ScenarioQueryAnyProfile>();
  for (const metadata of list(dataCopy(producer.any ?? []))) {
    const any = metadata as ScenarioQueryAnyMetadata;
    const owner = membershipProducers.get(def);
    // A direct leading-any guard carries no helper owner census, so it
    // cannot satisfy the membership-producer association below. Its exact
    // checked call record is verified here instead against the installed
    // owner/source producer; the `direct` bit alone authorizes nothing.
    if ('kind' in any && any.kind === 'predicate' && (any as { direct?: unknown }).direct === true) {
      const query = bound.plan.queries?.find(query => query.id === any.queryId);
      if (query === undefined) return invalid('direct predicate requires its exact checked query.');
      checkDirectPredicateCall(def.name, bound.plan.source, query, (any as { sourceCall?: unknown }).sourceCall,
        (any as { call?: unknown }).call);
    } else if ('kind' in any && any.kind === 'predicate' && any.sourceCall !== undefined &&
        (owner === undefined || owner.app !== producer.app || stableStringify(owner.source) !== stableStringify(membershipSource(def, bound)))) {
      return invalid('imported predicate query requires this definition actual bound owner source producer.');
    }
    const profile = bindScenarioQueryAny(bound, any, owner === undefined ? undefined : {
      owner: def.name, source: membershipSource(def, bound), sites: owner.sites,
    });
    // Void effect-tail workflows carry no created-model consumer; their
    // bound ANY profile is already sealed and source grants still apply.
    if ((bound.resultModel === undefined && bound.type !== 'void') || selections.has(profile.queryId) || anyQueries.has(profile.queryId) ||
        readPolicies === undefined || !('grants' in readPolicies.get(profile.model)!)) return invalid('ANY requires its contained created-model consumer and original source grants.');
    anyQueries.set(profile.queryId, profile);
  }
  const predicates = [...anyQueries.values()].some(profile => profile.kind === 'predicate');
  if (predicates && typeof producer.captureAnyPredicate !== 'function' ||
      !predicates && Object.hasOwn(producer, 'captureAnyPredicate')) return invalid('predicate ANY requires its installed source capture producer.');
  const constructorCounts=bindConstructorCounts(def,bound,producer.constructorCounts);
  bound.anyQueries = anyQueries;
  querySelections.set(def, selections);
  queryProducers.set(def, Object.freeze({ source: bound.plan.source, app: producer.app, policy,
    ...(constructorCounts.length===0?{}:{constructorCounts}),
    ...(readPolicies === undefined ? {} : { readPolicies }),
    ...(first.length === 0 ? {} : { first: deepFreeze(first) }),
    ...(producer.captureAnyPredicate === undefined ? {} : { captureAnyPredicate: producer.captureAnyPredicate }) }));
}
function countFirstSeatProfile(def: GeneratedOperationDef, bound: BoundPlan): {
  readonly count: ScenarioReceiptQueryPlan;
  readonly first: ScenarioReceiptQueryPlan;
  readonly activeDependencyId: string;
} | undefined {
  const producer = queryProducers.get(def), mark = producer?.first?.[0];
  if (producer?.first?.length !== 1 || mark?.targetConsumed !== true || mark.guardConsumed !== true ||
      mark.presenceConsumed === true || bound.anyQueries.size !== 0 ||
      querySelections.get(def)?.size !== 0) return undefined;
  const shape = countFirstSeatShape(def, bound, mark.queryId);
  if (shape === undefined) return undefined;
  const seatRead = producer.readPolicies?.get(shape.count.model);
  const termRead = producer.readPolicies?.get(shape.count.parent!.model);
  if (seatRead === undefined || !('grants' in seatRead) ||
      termRead === undefined || !('grants' in termRead)) return undefined;
  const matching = [...referenceProducers.get(def)?.boundExecutionDependencies.values() ?? []]
    .filter(value => value.association.queryId === shape.first.id);
  const active = matching[0];
  if (matching.length !== 1 || active?.association.dependency.model !== shape.first.model ||
      active.association.dependency.field !== 'active' || active.association.dependency.type !== 'bool' ||
      active.association.dependency.role !== 'control' ||
      active.association.node.start < mark.statement.end) return undefined;
  return { ...shape, activeDependencyId: active.association.dependency.id };
}
/** Query source authority comes from its exact installed consumer. Legacy
 * reference producer behavior remains when no query-owned map supplies it. */
function querySourceProducer(def: GeneratedOperationDef, model: ModelName): ScenarioReceiptReferenceProducer | undefined {
  const query = queryProducers.get(def);
  return query?.readPolicies?.has(model) ? query : referenceProducers.get(def);
}
/** Opaque identities are usable only in their original active call/query. */
export type ScenarioReceiptQuerySlot = Readonly<object>;
export type ScenarioReceiptQueryHandle = Readonly<object>;
export interface ScenarioReceiptQueryResult {
  readonly query: ScenarioReceiptQueryHandle;
  readonly rows: readonly { readonly slot: ScenarioReceiptQuerySlot; readonly record: ProjectedRecord }[];
  readonly count: number;
}
interface QueryExecution {
  readonly call: AdmittedCall; readonly owner: ReceiptOwnerSession; readonly stage: number;
  readonly ownerDecision: boolean;
  readonly plan: ScenarioReceiptQueryPlan; readonly handle: ScenarioReceiptQueryHandle;
  parent?: NonNullable<ScenarioReceiptQueryObservation['parent']>;
  readonly candidates: { readonly row: StoredRow; readonly record: ProjectedRecord;
    readonly slot: ScenarioReceiptQuerySlot; readonly dependencies: Set<string>;
    readonly reads: Map<string, number>; readonly markers: Map<string, number>;
    pendingRead: string | null; matched: boolean; readonly parentRows: StoredRow[] }[];
  selectedIndices: readonly number[];
  activeSlot: ScenarioReceiptQuerySlot | null;
  complete: boolean;
  firstSelected: boolean;
  countSelected: boolean;
  anyConsumed: boolean;
  selectionConsumed: boolean;
  selectionSlot: ScenarioReceiptQuerySlot | null;
}
const queryHandles = new WeakMap<ScenarioReceiptQueryHandle, QueryExecution>();
const querySlots = new WeakMap<ScenarioReceiptQuerySlot, { execution: QueryExecution; index: number }>();

/** Source sees read-tracking getters only while its original predicate is live.
 * The saved snapshot and selected result always retain the private plain row. */
function queryPredicateRecord(execution: QueryExecution, index: number, store: StoragePort): ProjectedRecord {
  const candidate = execution.candidates[index]!, data: Record<string, unknown> = {};
  const state = capture(execution.call, store);
  const predicate = state.bound.anyQueries.get(execution.plan.id)?.kind === 'predicate' ||
    referenceFirstPredicate(state.bound, execution.plan, queryProducers.get(execution.call.def as GeneratedOperationDef)?.first?.find(first => first.queryId === execution.plan.id));
  const read = (field: string, value: () => unknown): unknown => {
    try {
      const state = capture(execution.call, store), owner = execution.owner;
      ownerHealthy(owner);
      if (owner.executingCall !== execution.call || owner.stage !== execution.stage ||
          execution.activeSlot !== candidate.slot || !owner.busy || state.pending !== 0 || state.returnId !== null) {
        return invalid('query field read requires its original active predicate candidate.');
      }
      if (candidate.pendingRead !== null) return invalid('query field read omitted its immediate source marker.');
      if (!execution.plan.dependencies.some(dep => dep.role === 'control' && dep.field === field)) return invalid('query predicate read is outside its checked control closure.');
      if (predicate && !Object.hasOwn(candidate.record.data, field)) {
        throw new StateError('forbidden', 'Executed predicate CONTROL field is not readable.');
      }
      const observed = value();
      candidate.pendingRead = field;
      candidate.reads.set(field, (candidate.reads.get(field) ?? 0) + 1);
      return observed;
    } catch (error) { execution.owner.capture.poisoned = true; throw error; }
  };
  const fields = predicate ? [...new Set([...Object.keys(candidate.record.data),
    ...execution.plan.dependencies.filter(dependency => dependency.role === 'control').map(dependency => dependency.field)])]
    : Object.keys(candidate.record.data);
  for (const field of fields) Object.defineProperty(data, field, {
    enumerable: true, get: () => read(field, () => candidate.record.data[field]),
  });
  const record = { ...candidate.record, data: Object.freeze(data) };
  Object.defineProperty(record, 'parent', { enumerable: true, get: () => read('parent', () => {
    const parent = candidate.row.parent;
    if (parent == null || !execution.plan.dependencies.some(dep => dep.field === 'parent' && dep.type === parent.model) ||
        stableStringify(parent) !== stableStringify(candidate.record.parent)) return invalid('query requires its actual declared owner-row parent metadata.');
    return parent;
  }) });
  return Object.freeze(record);
}
function resultWire(bound: BoundPlan, result: unknown): void {
  if (bound.resultModel !== undefined) { modelResultWire(result); return; }
  if (!bound.plan.returns.some(entry => entry.projection !== undefined)) { scalarWire(bound.type, result); return; }
  if (bound.valueSchema === undefined) return invalid('query result requires its owning loaded Values schema.');
  try {
    const canonical = encodeValue(bound.type, validateValue(bound.valueSchema, bound.type, result, 'create'), undefined, bound.valueSchema);
    if (stableStringify(canonical) !== stableStringify(result)) return invalid('query result is not canonical owning Values wire.');
  } catch (error) { if (error instanceof StateError) throw error; return invalid('query result disagrees with its owning Values schema.'); }
}
/** Receipt-free conversion for an actual owning checked read definition. This
 * validates the entire result with its bound Values schema but grants no read
 * authority and creates no owner frame, receipt or persistence. */
export function projectReadScenarioQueryResult(def: GeneratedOperationDef, queryId: string,
  returnId: string, selected: readonly ProjectedRecord[]): unknown[] {
  if (!isGeneratedOperationDef(def) || def.kind !== 'read') return invalid('actual generated checked read required.');
  const bound = boundPlans.get(def) ?? invalid('read requires its actual bound checked result plan.');
  const query = bound.plan.queries?.find(query => query.id === queryId)
    ?? invalid('read query must name its bound checked query.');
  const returned = bound.plan.returns.find(returned => returned.id === returnId);
  if (returned?.projection === undefined || returned.projection.queryId !== query.id)
    return invalid('read return must name its bound checked query projection.');
  const wire = projectReadQueryProjectionWire(returned.projection, query, selected);
  resultWire(bound, wire);
  return wire;
}

function requireQueryResult(state: Capture | undefined, returned: ScenarioResultDisclosurePlan['returns'][number], result: unknown): void {
  if (state?.queries.some(query => queryProducers.get(query.call.def as GeneratedOperationDef)?.first?.some(value => value.queryId === query.plan.id) && (!query.complete || !query.firstSelected))) {
    return invalid('executed first query requires its actual completed original consumption.');
  }
  if (state?.bound.resultModel !== undefined && (state.modelResult?.returnId !== returned.id ||
      state.modelResult.wire !== result)) return invalid('model return requires its actual privately bound current-stage row and wire.');
  if (returned.projection === undefined) {
    if (returnQueryIds(returned).some(id => !state?.queries.some(query => query.plan.id === id && query.complete && (query.firstSelected || query.countSelected || query.selectionConsumed || query.anyConsumed)))) {
      return invalid('model query influence requires its actual completed first, count, ANY or selected-value consumption, including empty.');
    }
    return;
  }
  if (state === undefined || state.queryResult === undefined || stableStringify(state.queryResult) !== stableStringify(result) ||
      !state.queries.some(query => query.complete && query.plan.id === returned.projection!.queryId)) return invalid('query return requires its actual issued ordered result binding, including empty.');
}
function queryAssociations(state: Capture, returned: ScenarioResultDisclosurePlan['returns'][number]): { queries?: readonly ScenarioReceiptQueryObservation[] } {
  const ids = returnQueryIds(returned);
  if (ids.length === 0) return {};
  const observations = { queries: ids.map(id => {
    const query = state.queries.find(value => value.plan.id === id && value.complete)!;
    const secrets = state.bound.models.get(query.plan.model)!.secrets;
    return { queryId: query.plan.id, revision: query.call.revision,
      ...(query.parent === undefined ? {} : { parent: query.parent }),
      candidates: query.candidates.map(candidate => ({ row: candidate.row, record: candidate.record, matched: candidate.matched,
        secretFields: [...secrets], dependencies: [...candidate.dependencies] })), selectedIndices: [...query.selectedIndices] };
  }) };
  for (const observed of observations.queries) {
    const profile = state.bound.anyQueries.get(observed.queryId);
    if (profile !== undefined) checkSavedScenarioQueryAny(profile, observed);
  }
  checkSavedQueries(state.bound.plan, returned, observations.queries, state.bound.resultModel === undefined ? state.queryResult : state.modelResult?.wire, state.bound.valueSchema);
  return observations;
}

type DependencyObservation = ScenarioReceiptAssociation['observations'][number];
// Attribution is issued only after the ordinary observer finishes at the
// genuine active candidate. A declaration or copied row cannot manufacture it.
const queryLinkedObservations = new WeakMap<DependencyObservation, {
  readonly execution: QueryExecution; readonly slot: ScenarioReceiptQuerySlot;
}>();
const narrowedControlInputs = new WeakMap<DependencyObservation, {
  readonly call: AdmittedCall; readonly owner: ReceiptOwnerSession; readonly stage: number; readonly row: StoredRow;
}>();

function capturedNarrowedControl(call: AdmittedCall, owner: ReceiptOwnerSession | undefined, state: Capture,
  binding: ScenarioNarrowedFieldBinding, row: StoredRow): void {
  const controls = scenarioNarrowedFieldControls(binding);
  const wire = dependencyObservedWire(binding.data, row);
  if (wire === null) return invalid('required narrowed occurrence cannot observe null.');
  savedDependencyWire(binding.declarationType, wire); savedDependencyWire(binding.data.type, wire);
  // A required reference CONTROL is the actual nonnull typed read itself.
  // Its ordinary observer still verifies the genuine owner row and authority.
  if (binding.data.role === 'control') return;
  for (const control of controls) {
    const observations = state.observations.filter(observation => observation.dependencyId === control.id);
    const observation = observations[0], issued = observation === undefined ? undefined : narrowedControlInputs.get(observation);
    if (owner === undefined || observations.length !== 1 || issued?.call !== call || issued.owner !== owner ||
        issued.stage !== owner.stage || issued.row !== row || observation!.model !== binding.data.model ||
        stableStringify(observation!.row) !== stableStringify(row)) return invalid('narrowed DATA requires every genuine same-row CONTROL at the original stage.');
    if (stableStringify(wire) !== stableStringify(dependencyObservedWire(control, observation!.row))) {
      return invalid('narrowed DATA requires each original nonnull CONTROL wire.');
    }
  }
}

function savedNarrowedControls(bound: BoundPlan, observations: readonly DependencyObservation[]): boolean {
  for (const observation of observations) {
    const binding = bound.narrowedDependencies.get(observation.dependencyId);
    if (binding === undefined) continue;
    try {
      const wire = dependencyObservedWire(binding.data, observation.row);
      if (wire === null) return false;
      savedDependencyWire(binding.declarationType, wire); savedDependencyWire(binding.data.type, wire);
    } catch { return false; }
    if (binding.data.role === 'control') continue;
    for (const control of scenarioNarrowedFieldControls(binding)) {
      const prior = observations.filter(candidate => candidate.dependencyId === control.id);
      if (prior.length !== 1 || observations.indexOf(prior[0]!) >= observations.indexOf(observation) ||
          prior[0]!.model !== observation.model || stableStringify(prior[0]!.row) !== stableStringify(observation.row)) return false;
      try {
        const wire = dependencyObservedWire(binding.data, observation.row);
        if (stableStringify(wire) !== stableStringify(dependencyObservedWire(control, prior[0]!.row))) return false;
      } catch { return false; }
    }
  }
  return true;
}

function requireReturnDependencies(state: Capture, returned: ScenarioResultDisclosurePlan['returns'][number],
  observations: readonly DependencyObservation[]): void {
  for (const dependency of returned.dependencies) {
    const actual = observations.filter(observation => observation.dependencyId === dependency.id);
    if (dependency.queryId === undefined) {
      if (actual.length === 0) return invalid('required return dependency was not evaluated/captured.');
      continue;
    }
    const execution = state.queries.find(query => query.plan.id === dependency.queryId);
    // Invoke removes the active root maps before retaining its finalized
    // receipt. The original closed owner still owns this exact capture.
    const finalizedRoot = execution !== undefined && execution.owner.closed && execution.owner.finalized !== null &&
      execution.owner.call === execution.call && execution.owner.capture === state;
    if (execution === undefined || !execution.complete || execution.activeSlot !== null ||
        queryHandles.get(execution.handle) !== execution || !finalizedRoot &&
        (captures.get(execution.call) !== state || ownerSessions.get(execution.call) !== execution.owner) ||
        !returnQueryIds(returned).includes(execution.plan.id) ||
        returned.projection?.queryId !== execution.plan.id && !execution.firstSelected && !execution.countSelected && !execution.selectionConsumed && !execution.anyConsumed) {
      return invalid('candidate-only dependency requires its actual completed consumed query.');
    }
    const slots = new Set<ScenarioReceiptQuerySlot>();
    for (const observation of actual) {
      const linked = queryLinkedObservations.get(observation);
      if (linked?.execution !== execution || !execution.candidates.some(candidate => candidate.slot === linked.slot &&
          candidate.dependencies.has(dependency.id))) return invalid('ordinary observation lacks its actual candidate query association.');
      slots.add(linked.slot);
    }
    if (execution.candidates.some(candidate => candidate.dependencies.has(dependency.id) !== slots.has(candidate.slot))) {
      return invalid('query candidate omitted its completed ordinary observation.');
    }
  }
}

function checkSavedLinkedDependencies(returned: ScenarioResultDisclosurePlan['returns'][number],
  observations: readonly DependencyObservation[], queries: readonly ScenarioReceiptQueryObservation[]): void {
  for (const dependency of returned.dependencies) {
    const actual = observations.filter(observation => observation.dependencyId === dependency.id);
    if (dependency.queryId === undefined) {
      if (actual.length === 0) return invalid('missing saved dependency.');
      continue;
    }
    const query = queries.find(query => query.queryId === dependency.queryId);
    if (query === undefined || !returnQueryIds(returned).includes(query.queryId)) return invalid('missing saved candidate-only query.');
    if (dependency.role === 'data' && query.candidates.some(candidate =>
        candidate.dependencies.includes(dependency.id) !== candidate.matched)) return invalid('saved selected DATA must match every and only selected candidate.');
    const slots = query.candidates.filter(candidate => candidate.dependencies.includes(dependency.id)).length;
    if (actual.length !== slots) {
      return invalid('saved query candidates differ from their retained ordinary observations.');
    }
  }
}
// Private same-call/stage issuance for the existing ordinary reference
// observation. No JSON reference can select a contained collection.
const storedParentInputs = new WeakMap<DependencyObservation, { readonly call: AdmittedCall;
  readonly owner: ReceiptOwnerSession; readonly stage: number; readonly row: StoredRow;
  readonly revalidate: () => Promise<void> }>();
const storedFileInputs = new WeakMap<DependencyObservation, { readonly call: AdmittedCall;
  readonly owner: ReceiptOwnerSession; readonly stage: number; readonly revalidate: () => Promise<void>; used: boolean }>();
interface Capture {
  readonly bound: BoundPlan;
  returnId: string | null;
  poisoned: boolean;
  pending: number;
  readonly observations: Array<DependencyObservation & {
    readonly stored: boolean; readonly ownerSession: boolean;
  }>;
  readonly rowIdGuards: NonNullable<ExecutionEffects['guards']>[number][];
  rowIdWrites?: readonly DomainWrite[];
  readonly intrinsics: IntrinsicObservation[];
  readonly queries: QueryExecution[];
  queryResult: unknown | undefined;
  modelResult?: { readonly existing: boolean; readonly returnId: string; readonly model: ModelName; readonly row: StoredRow; readonly wire: Readonly<{ id: RecordId }> };
  readonly files: Array<ScenarioReceiptFileAssignmentLocator & { readonly file: RetainedFinalizedFile }>;
  termDecision?: { readonly membership: StoredRow; readonly capture: StoredRow | null;
    readonly previous: StoredRow | null; readonly cycle: bigint };
  leaveRequestDecision?: { readonly calendar: StoredRow; readonly employee: StoredRow;
    readonly policy: StoredRow; readonly selectedDays: readonly StoredRow[];
    readonly years: readonly { readonly year: bigint; readonly days: readonly StoredRow[];
      readonly allowance: StoredRow | null }[]; readonly requestId: string;
    readonly portionIds: readonly string[] };
  leaveDecideDecision?: { readonly request: StoredRow; readonly calendar: StoredRow;
    readonly employee: StoredRow; readonly approve: boolean; readonly reason: string;
    readonly reserveRevision: bigint; readonly portionRows: readonly StoredRow[];
    readonly stageCount: number; readonly allowanceRows: readonly StoredRow[] };
  referRejectDecision?: { readonly evidence: StoredRow; readonly advocate: StoredRow;
    readonly first: StoredRow | null; readonly reversed: boolean; readonly reason: string;
    readonly creditRows: readonly StoredRow[]; readonly createdId: string | null };
  memberRetryDecision?: { readonly term: StoredRow; readonly membership: StoredRow;
    readonly customer: StoredRow; readonly locationId: string; readonly deliveryId: string;
    readonly queued: boolean };
  invoiceOverdueDecision?: { readonly invoice: StoredRow; readonly revision: bigint;
    readonly balance: MoneyValue; readonly credits: readonly StoredRow[];
    readonly attempts: readonly StoredRow[]; readonly payments: readonly StoredRow[];
    readonly deliveryId: string };
  rentMovementRefundDecision?: { readonly movement: StoredRow; readonly booking: StoredRow;
    readonly resource: StoredRow; readonly adjustment: StoredRow | null;
    readonly chargeSource: string; readonly amount: MoneyValue; readonly reason: string;
    readonly baseline: MoneyValue; readonly deliveryId: string; readonly createdId: string };
  invoiceCollectDecision?: { readonly invoice: StoredRow; readonly customer: StoredRow;
    readonly balance: MoneyValue; readonly received: MoneyValue; readonly refunded: MoneyValue;
    readonly amount: MoneyValue; readonly attemptId: string; readonly deliveryId: string;
    readonly queued: boolean; readonly eventOccurrenceId: string;
    readonly eventPayload: Readonly<Record<string, unknown>>;
    readonly attempts: readonly StoredRow[]; readonly credits: readonly StoredRow[];
    readonly payments: readonly StoredRow[]; readonly externalRefunds: readonly StoredRow[] };
  invoiceIssueDecision?: { readonly invoice: StoredRow; readonly customer: StoredRow;
    readonly location: StoredRow; readonly number: string; readonly defaults: StoredRow;
    readonly total: MoneyValue; readonly credits: MoneyValue; readonly received: MoneyValue;
    readonly refunded: MoneyValue; readonly collectionPending: boolean; readonly refundPending: boolean;
    readonly initialRevision: bigint; readonly retryUntil: DatetimeValue;
    readonly subject: string; readonly body: string; readonly scheduleAt: number;
    readonly eventOccurrenceId: string; readonly eventPayload: Readonly<Record<string, unknown>>;
    readonly deliveryId: string };
  rentNoticeDecision?: { readonly booking: StoredRow; readonly resource: StoredRow;
    readonly location: StoredRow; readonly revision: bigint;
    readonly branch: 'confirmation' | 'cancellation' | 'reminder' | 'none';
    readonly subject: string | null; readonly body: string | null;
    readonly deliveryId: string | null; readonly noticeId: string | null;
    readonly scheduleKey: string; readonly scheduleAt: number | null;
    readonly sourceRow: StoredRow | null; readonly handlerRow: StoredRow | null };
}
const captures = new WeakMap<AdmittedCall, Capture>();
const captureContexts = new WeakMap<object, Capture>();
/** Invoke initializes the private capture before source execution so a caught
 * first copied-call attempt cannot silently become a clean void receipt. */
export function beginScenarioReceiptExecution(call: AdmittedCall, store: StoragePort): void {
  if (boundPlans.has(call.def as GeneratedOperationDef)) capture(call, store);
}
function capture(call: AdmittedCall, store: StoragePort): Capture {
  try {
    assertScenarioReceiptCallExecution(call, store);
    const owner = ownerSessions.get(call);
    if (owner !== undefined && owner.executingCall !== call) return invalid('capture cannot cross a pending child call.');
    const bound = boundPlans.get(call.def as GeneratedOperationDef);
    if (bound === undefined) return invalid('no loader-verified source dependency plan.');
    invokedPlans.add(call.def as GeneratedOperationDef);
    let value = captures.get(call);
    if (value === undefined) { value = { bound, returnId: null, poisoned: false, pending: 0, observations: [], rowIdGuards: [], intrinsics: [], queries: [], queryResult: undefined, files: [] }; captures.set(call, value); captureContexts.set(call.context, value); }
    if (value.poisoned) return invalid('capture is poisoned.');
    return value;
  } catch (error) {
    const state = captures.get(call); if (state !== undefined) state.poisoned = true;
    const context = typeof call === 'object' && call !== null ? Object.getOwnPropertyDescriptor(call, 'context') : undefined;
    if (context !== undefined && 'value' in context && typeof context.value === 'object' && context.value !== null) {
      const original = captureContexts.get(context.value); if (original !== undefined) original.poisoned = true;
    }
    const owner = ownerSessions.get(call) ?? (context !== undefined && 'value' in context &&
      typeof context.value === 'object' && context.value !== null ? ownerContexts.get(context.value) : undefined);
    if (owner !== undefined) owner.capture.poisoned = true;
    throw error;
  }
}

export type ScenarioReceiptMutationInput = Omit<OwnerMutationInput, 'context' | 'store' | 'trigger' | 'gateArchivedTargets'>;
export interface ScenarioReceiptMutationEffects extends MutationWritesResult { readonly outbox?: OutboxIntent[] }
export interface ScenarioReceiptMutationSession extends OwnerMutationSession {
  finalize(): Promise<ScenarioReceiptMutationEffects>;
  /** Discard one authenticated retained handler's staged business effects after its actual authored Require throws. */
  finalizeRefusal(error:unknown):Promise<void>;
}
interface FrameworkRow { readonly model: ModelName; readonly before: StoredRow | null; current: StoredRow | null; recreated: boolean }
interface FrameworkLedger {
  readonly producer: ScenarioReceiptFrameworkProducer;
  readonly rows: Map<string, FrameworkRow>;
  readonly queued: Map<string, OutboxIntent>;
  readonly skipped: Map<string, AuthoredSkippedDelivery>;
  ordinal: number;
}
interface OwnerDecisionStage {
  readonly op: 'update' | 'create';
  readonly model: ModelName;
  readonly id?: RecordId;
  readonly parent?: Readonly<{ model: ModelName; id: RecordId }>;
  readonly fields: readonly string[];
}
interface OwnerDecisionQuerySite {
  readonly id: string;
  readonly stage: number;
  readonly model: ModelName;
  readonly parent?: Readonly<{ model: ModelName; id: RecordId }>;
  readonly repeatAtStage?: boolean;
}
/** A finite source-order lease shared by exact owner decision profiles. */
interface OwnerDecisionLease {
  readonly call: AdmittedCall;
  readonly owner: string;
  readonly stages: readonly OwnerDecisionStage[];
  readonly queries: readonly OwnerDecisionQuerySite[];
  readonly stagedIds: string[];
  staged: number;
  queryIndex: number;
}
function claimOwnerDecisionQuery(owner: ReceiptOwnerSession, lease: OwnerDecisionLease,
  siteId: string, model: ModelName, parent?: Readonly<{ model: ModelName; id: RecordId }>): void {
  let expected = lease.queries[lease.queryIndex];
  if (expected?.repeatAtStage === true && owner.stage > expected.stage) {
    lease.queryIndex++;
    expected = lease.queries[lease.queryIndex];
  }
  if (owner.activeOwnerDecision !== lease || owner.executingCall !== lease.call ||
      expected === undefined || expected.id !== siteId || expected.stage !== owner.stage ||
      expected.model !== model || (expected.parent === undefined ? parent !== undefined :
        parent === undefined || stableStringify(expected.parent) !== stableStringify(parent))) {
    return invalid('owner decision collection lacks its exact source-order site and parent.');
  }
  if (expected.repeatAtStage !== true) lease.queryIndex++;
}
interface ReceiptOwnerSession {
  readonly call: AdmittedCall;
  readonly store: StoragePort;
  readonly capture: Capture;
  stage: number;
  busy: boolean;
  closed: boolean;
  finalized: MutationWritesResult | null;
  commitEffects: ScenarioReceiptMutationEffects | null;
  readonly framework: FrameworkLedger | null;
  consumeWork: ((amount?: number) => void) | null;
  readonly maxRows: number;
  readonly inputDefaults: Record<string, unknown>;
  readonly computedDefaults: readonly CanonicalInputDef[];
  computedIndex: number;
  session: OwnerMutationSession | null;
  readonly options: ScenarioReceiptMutationInput;
  executingCall: AdmittedCall;
  callCount: number;
  callDepth: number;
  readonly calls: NonNullable<ScenarioReceiptAssociation['calls']>[number][];
  readonly callGuards: NonNullable<ExecutionEffects['guards']>[number][];
  readonly storedFileChecks: Array<() => Promise<void>>;
  readonly modelResults: Array<{ readonly existing: boolean; readonly model: ModelName; readonly row: StoredRow }>;
  activeSend: { readonly call: AdmittedCall; readonly guard: ScenarioReceiptSendGuard; readonly stage: number } | null;
  activeEventDecision: { readonly call: AdmittedCall; readonly decision: 'if' | 'when';
    readonly site: EventDecisionSite } | null;
  activeTermDecision: { readonly call: AdmittedCall; readonly site: TermDecisionSite } | null;
  activeLeaveDecision: { readonly call: AdmittedCall; readonly profile: LeaveRequestDecisionPlan;
    readonly staged: string[] } | null;
  activeLeaveDecideDecision: { readonly call: AdmittedCall; readonly profile: LeaveDecideDecisionPlan;
    readonly requestId: RecordId; readonly approve: boolean; staged: number } | null;
  activeOwnerDecision: OwnerDecisionLease | null;
}
const ownerSessions = new WeakMap<AdmittedCall, ReceiptOwnerSession>();
const ownerContexts = new WeakMap<object, ReceiptOwnerSession>();
interface SourceCopyCapture {
  active:boolean;
  readonly roots:NonNullable<ScenarioReceiptAssociation['sourceLoopRoots']>[number][];
  readonly entries:Array<{readonly loop:string;readonly model:ModelName;readonly source:StoredRow;readonly target:StoredRow}>;
}
const sourceCopyCaptures=new WeakMap<ReceiptOwnerSession,SourceCopyCapture>();

const ownerRows = new WeakMap<StoredRow, {
  readonly session: ReceiptOwnerSession; readonly stage: number; readonly model: ModelName;
}>();
const eventRecipientRows = new WeakMap<StoredRow, {
  readonly call: AdmittedCall; readonly owner: ReceiptOwnerSession; readonly stage: number;
  readonly sourceId: string; readonly leafId: string;
}>();

const DISPATCH_MODEL = 'work.dispatch' as ModelName;
const receiptModels = [RECEIPT_MODEL, RECEIPT_ASSOCIATION_MODEL] as readonly string[];
function frameworkKey(model: ModelName, id: RecordId): string { return `${model}\0${id}`; }
function frameworkOwner(call: AdmittedCall, store: StoragePort): ReceiptOwnerSession {
  const owner = ownerSessions.get(call);
  try {
    capture(call, store);
    if (owner === undefined || owner.store !== store || owner.framework === null) return invalid('framework stage requires its actual bound owner session.');
    if (owner.call !== call) {
      // Only admitOwnerStageCall issues this frozen call through a checked
      // parent occurrence/target chain. Its own once-bound source producer
      // supplies routes and guards; the outer ledger supplies the one fence.
      const producer = frameworkProducers.get(call.def as GeneratedOperationDef);
      if (activeCalls.get(call)?.owner !== owner || owner.executingCall !== call || !Object.isFrozen(call) ||
          call.def.kind !== 'scenario' || producer === undefined || producer.app !== call.context.app ||
          [DISPATCH_MODEL, ...receiptModels].some(model => captures.get(call)!.bound.models.has(model as ModelName))) {
        return invalid('child framework stage requires its own active checked source binding.');
      }
    }
    ownerHealthy(owner); return owner;
  } catch (error) {
    if (owner !== undefined) owner.capture.poisoned = true;
    const state = captures.get(call); if (state !== undefined) state.poisoned = true;
    throw error;
  }
}
function frameworkContext(owner: ReceiptOwnerSession, models: readonly string[], call = owner.call): { context: SystemCommandContext; close(): void } {
  let live = true; let reading = false;
  const healthy = () => {
    ownerHealthy(owner);
    if (!live || !owner.busy || owner.executingCall !== call) return invalid('framework reader is outside its actual producer stage.');
    assertScenarioReceiptCallExecution(call, owner.store);
  };
  const context: SystemCommandContext = Object.freeze({
    actor: call.context.actor?.userId ?? call.context.trustedSource ?? 'anonymous',
    now: call.context.now, operation: call.context.operation,
    load: async (model: ModelName, id: RecordId) => {
      try {
        healthy();
        if (reading || typeof model !== 'string' || !models.includes(model) || typeof id !== 'string' || id === '' ||
            owner.capture.bound.models.has(model)) return invalid('framework reader requires its producer-owned model and record identity.');
        reading = true; owner.consumeWork!(1);
        const ledger = owner.framework!, key = frameworkKey(model, id);
        let row = ledger.rows.get(key);
        if (row === undefined) {
          if (ledger.rows.size >= owner.maxRows) return invalid('framework reads exceed the owner row budget.');
          const loaded = await owner.store.load(model, id); healthy();
          const revision = await owner.store.readRevision(); healthy();
          if (revision !== owner.call.revision) throw new StateError('conflict', 'Framework read moved beyond its admitted revision.');
          const before = loaded === null ? null : deepFreeze(checkedRow(dataCopy(loaded)));
          if (before !== null && before.id !== id) return invalid('framework stored row identity differs from its read.');
          row = { model, before, current: before, recreated: false }; ledger.rows.set(key, row);
        }
        return row.current;
      } catch (error) { owner.capture.poisoned = true; throw error; }
      finally { reading = false; }
    },
    // Neither genuine producer uses query. A broader producer must supply its
    // defining finite query/lifetime join before this reader can authorize it.
    query: async () => { owner.capture.poisoned = true; return invalid('framework producer query is unsupported.'); },
  });
  return { context, close: () => { live = false; if (reading) owner.capture.poisoned = true; } };
}

async function appendFrameworkWrites(owner: ReceiptOwnerSession, effects: SystemStaging,
  context: SystemCommandContext, send?: ScenarioReceiptSendProducerInput): Promise<void> {
  const copied = dataCopy(effects);
  const allowed = send === undefined ? ['writes'] : ['writes', 'outbox', 'result'];
  if (typeof copied !== 'object' || copied === null || Array.isArray(copied) ||
      Object.keys(copied).some(key => !allowed.includes(key))) return invalid('framework producer emitted unrelated effects.');
  for (const value of list(copied.writes ?? [])) {
    const write = value as DomainWrite;
    if (write.kind !== 'insert' && write.kind !== 'update' && write.kind !== 'remove') return invalid('unknown framework write.');
    const model = text(write.model) as ModelName;
    if (owner.capture.bound.models.has(model) || (send === undefined ? !receiptModels.includes(model) : model !== DISPATCH_MODEL)) {
      return invalid('framework write is outside its genuine producer inventory.');
    }
    const id = text(write.kind === 'insert' ? write.row.id : write.id) as RecordId;
    await context.load(model, id);
    const row = owner.framework!.rows.get(frameworkKey(model, id))!;
    owner.consumeWork!(1);
    if (write.kind === 'insert') {
      if (row.current !== null) return invalid('framework insert duplicates a current identity.');
      const next = checkedRow(write.row);
      if (next.id !== id || next.version !== 1) return invalid('framework insert lacks its original row identity/version.');
      if (row.before !== null) row.recreated = true;
      row.current = deepFreeze(next);
    } else {
      if (row.current === null || write.expectedVersion !== row.current.version) return invalid('framework write differs from its current staged version.');
      if (write.kind === 'remove') row.current = null;
      else {
        const next = checkedRow(write.row);
        if (next.id !== id || next.version !== row.current.version + 1) return invalid('framework replacement lacks its next staged version.');
        row.current = deepFreeze(next);
      }
    }
  }
  for (const value of list(copied.outbox ?? [])) {
    const intent = value as OutboxIntent;
    if (send === undefined || intent.operationId !== send.operationId || intent.operation !== context.operation ||
        intent.target !== send.source || stableStringify(intent.arguments) !== stableStringify(send.request) ||
        intent.dispatchGuard !== send.sourceGuard?.rule ||
        owner.framework!.queued.has(text(intent.intentId))) return invalid('framework outbox differs from its actual checked send.');
    if (owner.framework!.queued.size >= MAX_ITEMS) return invalid('framework outbox budget exceeded.');
    owner.framework!.queued.set(intent.intentId, deepFreeze(intent));
  }
}

/** Freeze actual model lexical rows through the same owning source grants.
 * Ordinary Values inputs retain their existing wire profile. Historical SEND
 * census uses the same model field declarations; reference authority does not
 * arise from the retained snapshot. */
async function captureSendLexical(call: AdmittedCall, owner: ReceiptOwnerSession, guard: ScenarioReceiptSendGuard,
  supplied: Readonly<Record<string, unknown>>): Promise<Readonly<Record<string, unknown>>> {
  const state = capture(call, owner.store), stage = owner.stage, active = owner.activeSend;
  const profiles = frameworkModelInputs.get(call.def as GeneratedOperationDef)?.get(guard.rule);
  const producer = referenceProducers.get(call.def as GeneratedOperationDef);
  const inputs = object(supplied, guard.inputs.map(input => input.name)), values: Record<string, unknown> = {};
  const event = guard.eventSource;
  const eventPayload = event === undefined ? undefined : admittedWorkEventPayload(call, event.event);
  if (event !== undefined) {
    if (eventPayload === undefined || event.handler !== call.def.name ||
        call !== owner.call || owner.executingCall !== call ||
        call.context.kind !== 'trusted' || call.context.source !== 'schedule' ||
        call.context.trustedSource !== `schedule:${event.event}` &&
        call.context.trustedSource !== `event:${event.event}`) {
      return invalid('event SEND requires its actual admitted due Work source and private owner call.');
    }
    const payload = object(eventPayload, eventPayloadFields(call,event));
    const sourceTerm = decodeValue(event.modelField.model, payload[event.modelField.name]) as { readonly model: string; readonly id: string };
    const admittedTerm = decodeValue(event.modelField.model,
      admittedInputWire(call.inputs, event.modelField.name)) as { readonly model: string; readonly id: string };
    const sourceRevision = decodeValue('int', payload[event.revisionField.name]);
    const admittedRevision = decodeValue('int', admittedInputWire(call.inputs, event.revisionField.name));
    const lexicalRevision = decodeValue('int', inputs['eventRevision']);
    if (call.def.name==='events.attendee_notice' && (payload['kind']!==admittedInputWire(call.inputs,'kind') || payload['body']!==admittedInputWire(call.inputs,'body') || payload['kind']!==inputs['eventKind'])) return invalid('Event SEND scalar input differs from its genuine retained payload.');
    if (sourceTerm.model !== event.modelField.model || admittedTerm.model !== event.modelField.model ||
        sourceTerm.id === '' || sourceTerm.id !== admittedTerm.id ||
        sourceRevision !== admittedRevision || sourceRevision !== lexicalRevision ||
        call.def.name === 'success.remind' && (decodeValue('int', payload['account_revision']) !==
          decodeValue('int', admittedInputWire(call.inputs, 'account_revision')) ||
          decodeValue('int', payload['account_revision']) !== decodeValue('int', inputs['eventAccountRevision']))) {
      return invalid('event SEND lexical values differ from its retained Work payload and admitted handler inputs.');
    }
  }
  const models: Array<{ readonly name: string; readonly profile: ModelLexicalSnapshotProfile; readonly row: StoredRow;
    readonly sourcePresence: Readonly<{ readonly fields: readonly string[] }> }> = [];
  // Preserve private row identity before copying any input or yielding.
  for (const input of guard.inputs) {
    const profile = profiles?.get(input.name);
    if (profile !== undefined) {
      const actual = inputs[input.name] as StoredRow, issued = ownerRows.get(actual);
      if (issued?.session !== owner || issued.model !== profile.model || issued.stage !== stage) {
        return invalid('SEND model input requires its actual current-stage owner row.');
      }
      const row = checkedRow(dataCopy(actual));
      if (event !== undefined && input.name === 'eventTerm') {
        const payload = object(eventPayload, eventPayloadFields(call,event));
        const ref = decodeValue(event.modelField.model, payload[event.modelField.name]) as { readonly id: string };
        if (row.id !== ref.id || row.archivedAt !== null) return invalid('event SEND model differs from its current retained source row.');
        if (call.def.name === 'maintain.remind' || call.def.name === 'invoice.overdue' ||
            call.def.name === 'rent_reservations.correspondence' || call.def.name === 'rent_reservations.remind') {
          const admitted = call.recordRefs.find(candidate => candidate.param === event.modelField.name &&
            candidate.model === event.modelField.model && candidate.id === ref.id);
          const invoice = call.def.name === 'invoice.overdue';
          const notice = call.def.name.startsWith('rent_reservations.');
          if (event.event !== (invoice ? 'invoice.Overdue' : notice ?
              call.def.name === 'rent_reservations.correspondence' ?
                'rent_reservations.ReservationChanged' : 'rent_reservations.Reminder' : 'maintain.Reminder') ||
              owner.stage !== 0 || admitted === undefined ||
              !sameModelLifetime(admitted.row, row) || stableStringify(admitted.row) !== stableStringify(row)) {
            return invalid('event SEND requires its unchanged admitted row at the original source stage.');
          }
          if (invoice && (owner.activeOwnerDecision?.owner !== 'invoice.overdue' ||
              owner.activeOwnerDecision.call !== call || owner.activeOwnerDecision.staged !== 0 ||
              owner.framework?.ordinal !== 0)) {
            return invalid('overdue SEND requires its active sealed Invoice balance decision.');
          }
          if (notice && (owner.activeOwnerDecision?.owner !== call.def.name ||
              owner.activeOwnerDecision.call !== call || owner.framework?.ordinal !== 0)) {
            return invalid('Rent Notice SEND requires its active sealed Booking decision.');
          }
        }
      }
      models.push({ name: input.name, profile, row, sourcePresence: deepFreeze({ fields: Object.keys(row.data) }) });
    } else {
      const wire = dataCopy(inputs[input.name]);
      const value = state.bound.valueSchema === undefined ? decodeValue(input.type, wire)
        : validateValue(state.bound.valueSchema, input.type, wire, 'create');
      if (stableStringify(encodeValue(input.type, value, undefined, state.bound.valueSchema)) !== stableStringify(wire)) return invalid('SEND lexical input is not canonical owning typed wire.');
      values[input.name] = wire;
    }
  }
  const leaveDecide = state.bound.leaveDecideDecision;
  if (leaveDecide !== undefined && owner.activeLeaveDecideDecision !== null) {
    const lease = owner.activeLeaveDecideDecision;
    const selected = models[0];
    const original = call.recordRefs.find(ref => ref.param === 'request' && ref.model === 'leave.Request' &&
      ref.id === lease.requestId);
    if (!lease.approve || lease.call !== call || lease.profile !== leaveDecide ||
        owner.stage !== 1 || lease.staged !== 1 || owner.framework?.ordinal !== 0 ||
        guard.rule !== leaveDecide.sendRule.rule || models.length !== 1 ||
        selected?.name !== 'request' || selected.profile.model !== 'leave.Request' ||
        guard.inputs.length !== 2 || guard.inputs[0]?.name !== 'request' ||
        guard.inputs[1]?.name !== 'reserve_revision' || original === undefined ||
        selected.row.id !== original.id || selected.row.version !== original.row.version + 1 ||
        !sameModelLifetime(original.row, selected.row) ||
        decodeValue('int', values['reserve_revision']) !==
          decodeValue('int', original.row.data['schedule_revision']) ||
        stableStringify(selected.row.data) !== stableStringify({ ...original.row.data,
          state: 'approved', decision: admittedInputWire(call.inputs, 'reason'),
          schedule_source: call.context.operationId, sync: 'pending' })) {
      return invalid('leave decision SEND needs its exact post-approval Request and frozen revision.');
    }
    const snapshot = deepFreeze({ ...selected.row, parent: selected.row.parent ?? null,
      data: dataCopy(selected.row.data),
      sourcePresence: selected.sourcePresence });
    modelLexicalSnapshotOccurrences(selected.profile, snapshot);
    values.request = snapshot;
    owner.callGuards.push(Object.freeze({ name: `leave-decide-send:${guard.rule}`, evaluate: async () => {
      if (owner.finalized === null || owner.capture.poisoned) return invalid('leave decision SEND lacks final effects.');
      const writes = owner.finalized.writes.filter(write => write.model === 'leave.Request' &&
        (write.kind === 'insert' ? write.row.id : write.id) === original.id);
      const write = writes[0];
      // Both authored SETs stage serially, then coalesce into one committed
      // Request update and one storage version increment.
      if (writes.length !== 1 || write?.kind !== 'update' || write.row.version !== original.row.version + 1 ||
          !sameModelLifetime(original.row, write.row) ||
          stableStringify(write.row.data) !== stableStringify({ ...selected.row.data,
            reserve_delivery: owner.framework?.queued.values().next().value?.intentId ?? null })) {
        return invalid('leave decision SEND lost its exact subsequent delivery SET.');
      }
      if (await owner.store.readRevision() !== call.revision) {
        throw new StateError('conflict', 'Leave decision SEND moved beyond its original checkpoint.');
      }
      return true;
    } }));
    return deepFreeze(Object.fromEntries(guard.inputs.map(input => [input.name, values[input.name]])));
  }
  const memberRetry = state.bound.memberRetryDecision;
  const memberLease = owner.activeOwnerDecision;
  if (memberRetry !== undefined && memberLease?.owner === 'member_terms.retry_collection') {
    const selected = models[0];
    const original = call.recordRefs.find(ref => ref.param === 'term' && ref.model === 'member_terms.Term');
    if (memberLease.call !== call || owner.stage !== 0 || memberLease.staged !== 0 ||
        owner.framework?.ordinal !== 0 || guard.rule !== memberRetry.sendRule.rule ||
        guard.binding !== 'member_terms.Billing' || guard.target !== 'invoice.BillingV1.charge' ||
        guard.inputs.length !== 1 || guard.inputs[0]?.name !== 'term' ||
        guard.inputs[0].type !== 'member_terms.Term' || models.length !== 1 ||
        selected?.name !== 'term' || selected.profile.model !== 'member_terms.Term' ||
        original === undefined || selected.row.id !== original.id ||
        selected.row.version !== original.row.version ||
        !sameModelLifetime(original.row, selected.row) ||
        stableStringify(selected.row) !== stableStringify(original.row)) {
      return invalid('member retry SEND needs its unchanged admitted Term and original charge guard.');
    }
    const snapshot = deepFreeze({ ...selected.row, parent: selected.row.parent ?? null,
      data: dataCopy(selected.row.data), sourcePresence: selected.sourcePresence });
    modelLexicalSnapshotOccurrences(selected.profile, snapshot);
    values.term = snapshot;
    owner.callGuards.push(Object.freeze({ name: `member-retry-send:${guard.rule}`, evaluate: async () => {
      if (owner.finalized === null || owner.capture.poisoned) return invalid('member retry SEND lacks final effects.');
      const ledger = owner.framework;
      const delivery = ledger?.queued.values().next().value?.intentId ?? ledger?.skipped.values().next().value?.deliveryId;
      const writes = owner.finalized.writes.filter(write => write.model === 'member_terms.Term' &&
        (write.kind === 'insert' ? write.row.id : write.id) === original.id);
      const write = writes[0];
      if (writes.length !== 1 || write?.kind !== 'update' || write.row.version !== original.row.version + 1 ||
          !sameModelLifetime(original.row, write.row) || delivery === undefined ||
          stableStringify(write.row.data) !== stableStringify({ ...original.row.data,
            charge_delivery: delivery, collection: 'pending' })) {
        return invalid('member retry SEND lost its exact subsequent Term delivery SET.');
      }
      if (await owner.store.readRevision() !== call.revision) {
        throw new StateError('conflict', 'Member retry SEND moved beyond its original checkpoint.');
      }
      return true;
    } }));
    return deepFreeze(Object.fromEntries(guard.inputs.map(input => [input.name, values[input.name]])));
  }
  const invoiceCollect = state.bound.invoiceCollectDecision;
  if (invoiceCollect !== undefined && memberLease?.owner === 'invoice.collect') {
    const invoice = models.find(item => item.name === 'invoice');
    const attempt = models.find(item => item.name === 'attempt');
    const admitted = call.recordRefs.find(ref => ref.param === 'invoice' && ref.model === 'invoice.Invoice');
    if (memberLease.call !== call || owner.stage !== 2 || memberLease.staged !== 2 ||
        owner.framework?.ordinal !== 0 || guard.rule !== invoiceCollect.sendRule.rule ||
        guard.binding !== 'invoice.Payments' || guard.target !== 'std.PaymentsV1.collect' ||
        guard.inputs.length !== 2 || guard.inputs[0]?.name !== 'invoice' ||
        guard.inputs[1]?.name !== 'attempt' || models.length !== 2 ||
        invoice?.profile.model !== 'invoice.Invoice' || attempt?.profile.model !== 'invoice.Attempt' ||
        admitted === undefined || invoice.row.id !== admitted.id ||
        invoice.row.version !== admitted.row.version + 1 ||
        !sameModelLifetime(admitted.row, invoice.row) ||
        stableStringify(invoice.row.data) !== stableStringify({ ...admitted.row.data, next_collection: null }) ||
        attempt.row.id !== memberLease.stagedIds[1] || attempt.row.version !== 1 ||
        attempt.row.parent?.model !== 'invoice.Invoice' || attempt.row.parent.id !== admitted.id ||
        attempt.row.data['kind'] !== 'collection' || attempt.row.data['status'] !== 'pending' ||
        attempt.row.data['disabled'] !== false || attempt.row.data['delivery'] !== null ||
        attempt.row.data['reference'] !== call.context.operationId) {
      return invalid('Invoice collection SEND needs its exact post-CREATE Invoice and pending Attempt.');
    }
    for (const selected of [invoice, attempt]) {
      const snapshot = deepFreeze({ ...selected.row, parent: selected.row.parent ?? null,
        data: dataCopy(selected.row.data), sourcePresence: selected.sourcePresence });
      modelLexicalSnapshotOccurrences(selected.profile, snapshot);
      values[selected.name] = snapshot;
    }
    return deepFreeze(Object.fromEntries(guard.inputs.map(input => [input.name, values[input.name]])));
  }
  const invoiceIssue = state.bound.invoiceIssueDecision;
  if (invoiceIssue !== undefined && memberLease?.owner === 'invoice.issue') {
    const invoice = models.find(item => item.name === 'invoice');
    const admitted = call.recordRefs.find(ref => ref.param === 'invoice' && ref.model === 'invoice.Invoice');
    if (memberLease.call !== call || owner.stage !== 1 || memberLease.staged !== 1 ||
        owner.framework?.ordinal !== 0 || guard.rule !== invoiceIssue.sendRule.rule ||
        guard.binding !== 'invoice.Mail' || guard.target !== 'std.EmailV1.send' ||
        guard.inputs.length !== 1 || guard.inputs[0]?.name !== 'invoice' || models.length !== 1 ||
        invoice?.profile.model !== 'invoice.Invoice' || admitted === undefined ||
        invoice.row.id !== admitted.id || invoice.row.version !== admitted.row.version + 1 ||
        !sameModelLifetime(admitted.row, invoice.row) || invoice.row.data['state'] !== 'issued' ||
        memberLease.stagedIds[0] !== admitted.id) {
      return invalid('Invoice issue SEND needs its original post-SET issued Invoice.');
    }
    const snapshot = deepFreeze({ ...invoice.row, parent: invoice.row.parent ?? null,
      data: dataCopy(invoice.row.data), sourcePresence: invoice.sourcePresence });
    modelLexicalSnapshotOccurrences(invoice.profile, snapshot);
    values.invoice = snapshot;
    return deepFreeze(Object.fromEntries(guard.inputs.map(input => [input.name, values[input.name]])));
  }
  const observeVenue = state.bound.observeVenueDecision;
  if (observeVenue !== undefined) {
    const change = models.find(item => item.name === 'change');
    const admittedScanInputs = call.inputs as unknown;
    const admittedScanValue = typeof admittedScanInputs === 'object' && admittedScanInputs !== null
      ? (admittedScanInputs as Record<string, unknown>).value : undefined;
    const admittedScanSource = typeof admittedScanValue === 'object' && admittedScanValue !== null
      ? (admittedScanValue as Record<string, unknown>).source : undefined;
    if (guard.rule !== observeVenue.sendRule.rule || guard.inputs.length !== 1 ||
        guard.inputs[0]?.name !== 'change' || models.length !== 1 ||
        change?.profile.model !== 'events.Change' ||
        change.row.archivedAt !== null || change.row.parent?.model !== 'events.Event' ||
        change.row.data['state'] !== 'confirming' ||
        typeof admittedScanSource !== 'string' || admittedScanSource === '' ||
        change.row.data['source'] !== admittedScanSource) {
      return invalid('Observe venue SEND needs its exact confirming Change at the original owner stage.');
    }
    const snapshot = deepFreeze({ ...change.row, parent: change.row.parent ?? null,
      data: dataCopy(change.row.data), sourcePresence: change.sourcePresence });
    modelLexicalSnapshotOccurrences(change.profile, snapshot);
    values.change = snapshot;
    return deepFreeze(Object.fromEntries(guard.inputs.map(input => [input.name, values[input.name]])));
  }
  if (models.length === 0) return deepFreeze(values);
  const privateOwner=state.bound.plan.retainedGuardedHandler!==undefined && retainedGuardedAdmissions.has(call) &&
    call.context.kind==='trusted' && call.context.actor===null;
  const privateEvent = privateOwner || event !== undefined && models.length === 1 && models[0]!.name === 'eventTerm';
  if (owner.session === null || !privateEvent && (producer?.app !== call.context.app || producer.readPolicies === undefined) ||
      owner.busy || state.pending !== 0 || owner.callGuards.length + models.length >= MAX_ITEMS) {
    return invalid('SEND model snapshot requires its complete installed source grant and nonconcurrent owner stage.');
  }
  const reads = producer?.readPolicies;
  owner.busy = true; state.pending++;
  const healthy = () => {
    capture(call, owner.store); ownerHealthy(owner);
    if (owner.executingCall !== call || owner.stage !== stage || owner.activeSend !== active || active?.guard !== guard ||
        !owner.busy || state.pending !== 1 || state.returnId !== null) return invalid('SEND model capture crossed its actual original source stage.');
  };
  try {
    healthy();
    const reader = scenarioReceiptMemberships(owner.call, owner.store), actorUserId = call.context.actor?.userId ?? null,
      teamId = call.context.team?.teamId ?? null;
    const membership = actorUserId === null || teamId === null ? null : await reader.findMembership(teamId, actorUserId); healthy();
    const context: ByContext = { actorUserId, teamId, membership, memberships: reader };
    for (const { name, profile, row, sourcePresence } of models) {
      if (privateOwner || privateEvent && name === 'eventTerm') {
        const fields = privateOwner?Object.keys(row.data):event!.modelField.fields;
        const snapshot = deepFreeze({ ...row, parent: row.parent ?? null,
          data: dataCopy(Object.fromEntries(fields.filter(field => Object.hasOwn(row.data, field))
            .map(field => [field, row.data[field]]))), sourcePresence });
        modelLexicalSnapshotOccurrences(profile, snapshot);
        values[name] = snapshot;
        owner.callGuards.push(Object.freeze({ name: `send-event:${guard.rule}:${stage}`, evaluate: async () => {
          if (owner.finalized === null) return invalid('event SEND lacks actual final owner effects.');
          const final = owner.finalized;
          const write = final.writes.find(write => write.model === profile.model &&
            (write.kind === 'insert' ? write.row.id : write.id) === row.id);
          const current = write === undefined
            ? await owner.store.cohortLoad({ model: profile.model, id: row.id, expectedRevision: call.revision })
            : write.kind === 'remove' ? null : write.row;
          const maintain = call.def.name === 'maintain.remind' && event?.event === 'maintain.Reminder';
          if (owner.finalized !== final || owner.capture.poisoned || current === null ||
              !sameModelLifetime(row, current) || (maintain
                ? !maintainReminderOwnWrite(call, owner, event, row, current, final.writes)
                : privateOwner ? write===undefined && stableStringify(current)!==stableStringify(row)
                : stableStringify(current) !== stableStringify(row))) {
            throw new StateError('forbidden', 'event SEND source row changed before commit.');
          }
          if (await owner.store.readRevision() !== call.revision) {
            throw new StateError('conflict', 'event SEND source moved beyond its checkpoint.');
          }
          return true;
        } }));
        continue;
      }
      if (reads === undefined || producer === undefined) return invalid('SEND model lacks installed source grants.');
      const read = reads.get(profile.model);
      if (read === undefined || !('grants' in read)) return invalid('SEND model requires original ordered source field grants.');
      const policyDomains = ownerPolicyDomains(owner, healthy);
      const project = async (current: StoredRow, observed: ByContext, load: (model: ModelName, id: RecordId) => Promise<StoredRow | null>,
        assertHealthy: () => void, policyQuery = policyDomains.capture) => {
        try {
          return await projectInstalledSourceRowAndAncestors({ model: profile.model, row: current,
            readPolicies: reads, policy: producer.policy, context: observed, revision: call.revision, fence: undefined,
            store: owner.store, rows: new Map([[`${profile.model}\0${current.id}`, current]]),
            ownerRows: { read: load, assertHealthy, policyQuery } });
        } catch (error) {
          if (error instanceof FenceConflictError) throw new StateError('conflict', 'SEND model authority moved beyond its checkpoint.');
          throw error;
        }
      };
      const authority = await observeRowGrantAuthority(context, observed => project(row, observed,
        async (model, id) => { healthy(); const row = await owner.session!.views.final.get(model, id); healthy(); return row; }, healthy));
      healthy();
      if (authority.value.record === null) throw new StateError('forbidden', 'Current SEND model field authority is unavailable.');
      const snapshot = deepFreeze({ ...row, parent: row.parent ?? null, data: dataCopy(authority.value.record.data), sourcePresence });
      modelLexicalSnapshotOccurrences(profile, snapshot);
      await authority.revalidate(); healthy();
      values[name] = snapshot;
      owner.callGuards.push(Object.freeze({ name: `send-model:${guard.rule}:${name}:${stage}`, evaluate: async () => {
        if (owner.finalized === null) return invalid('SEND model snapshot lacks actual final owner effects.');
        const final = owner.finalized;
        const finalHealthy = () => {
          if (owner.finalized !== final || owner.capture.poisoned) return invalid('SEND model final owner effects changed.');
        };
        const load = async (model: ModelName, id: RecordId): Promise<StoredRow | null> => {
          finalHealthy();
          const write = final.writes.find(write => write.model === model && (write.kind === 'insert' ? write.row.id : write.id) === id);
          const current = write === undefined ? await owner.store.cohortLoad({ model, id, expectedRevision: call.revision })
            : write.kind === 'remove' ? null : write.row;
          finalHealthy(); return current;
        };
        const current = await load(profile.model, row.id);
        if (current === null || !sameModelLifetime(row, current)) throw new StateError('forbidden', 'SEND model lifetime is unavailable at commit.');
        const projected = await observeRowGrantAuthority(context, observed => project(current, observed, load, finalHealthy,
          policyDomains.retained(finalHealthy, final.writes)));
        finalHealthy();
        if (projected.value.record === null || stableStringify(projectSourceRowFields(snapshot, projected.value.grants, read.secretFields).data) !==
            stableStringify(snapshot.data)) throw new StateError('forbidden', 'Original SEND model fields are no longer readable at commit.');
        await projected.revalidate(); await authority.revalidate(); finalHealthy();
        if (await owner.store.readRevision() !== call.revision) throw new StateError('conflict', 'SEND model commit authority moved beyond its checkpoint.');
        finalHealthy(); return true;
      } }));
    }
    if (await owner.store.readRevision() !== call.revision) throw new StateError('conflict', 'SEND model capture moved beyond its checkpoint.');
    healthy(); return deepFreeze(Object.fromEntries(guard.inputs.map(input => [input.name, values[input.name]])));
  } catch (error) { state.poisoned = true; owner.capture.poisoned = true; throw error; }
  finally { state.pending--; owner.busy = false; }
}

/** Allocate and stage at the actual source Send evaluation point. Only the
 * once-bound installed producer can contribute framework effects. */
export async function stageScenarioReceiptSend(call: AdmittedCall, store: StoragePort,
  report: { readonly source: string; readonly request: BoundCapabilityRequest;
    readonly when?: { readonly rule: string; readonly inputs: Readonly<Record<string, unknown>> } }): Promise<DeliveryRef> {
  const owner = frameworkOwner(call, store);
  try {
    if (owner.busy || owner.activeSend !== null) return invalid('SEND requires its nonconcurrent original owner stage.');
    // Capture request once; model lexical provenance must be inspected before
    // generic copying can erase its private current-stage row identity.
    const received = object(report, ['source', 'request', ...(Object.hasOwn(report, 'when') ? ['when'] : [])]);
    const source = text(received['source']);
    const sourceData=sourceSendDataExecutions.get(owner);
    if(sourceData!==undefined){
      if(sourceData.call!==call||sourceData.stage!==owner.stage||sourceData.ordinal!==owner.framework!.ordinal||sourceData.sent
          ||sourceData.source.operation!==source||Object.hasOwn(received,'when'))return invalid('SEND DATA crossed its original one-send stage or target.');
      sourceData.sent=true;
    }
    const request = object(dataCopy(received['request']), ['binding', 'from', 'arguments',
      ...(typeof received['request'] === 'object' && received['request'] !== null &&
        Object.hasOwn(received['request'], 'judgment') ? ['judgment'] : [])]) as unknown as BoundCapabilityRequest;
    if(sourceData!==undefined&&sourceData.source.binding!==request.binding)return invalid('SEND DATA changed its original importing binding.');
    const ledger = owner.framework!, producer = owner.call === call ? ledger.producer
      : frameworkProducers.get(call.def as GeneratedOperationDef)!;
    const binding = producer.bindings.find(value => value.binding === request.binding);
    const target = binding?.targets.find(value => value.source === source);
    if (producer.app !== call.context.app || binding === undefined || target === undefined || request.from !== binding.from ||
        typeof request.arguments !== 'object' || request.arguments === null || Array.isArray(request.arguments)) return invalid('send differs from its owning app/binding/target route.');
    if (ledger.ordinal >= MAX_ITEMS) return invalid('send occurrence budget exceeded.');
    const refund = owner.activeOwnerDecision;
    if (refund?.owner === 'rent_reservations.refund_movement_credit' &&
        (refund.call !== call || owner.stage !== 0 || refund.staged !== 0 || ledger.ordinal !== 0 ||
          refund.queryIndex !== refund.queries.length - 1 || Object.hasOwn(received, 'when') ||
          binding.binding !== 'rent_reservations.Billing' || source !== 'invoice.BillingV1.refund')) {
      return invalid('movement refund SEND differs from its original selected branch.');
    }
    let sourceGuard: ScenarioReceiptSourceSendGuard | undefined, accepted = true;
    if (Object.hasOwn(received, 'when')) {
      const when = object(received['when'], ['rule', 'inputs']), rule = text(when['rule']);
      const guard = producer.sendGuards?.find(item => item.rule === rule);
      if (guard === undefined || guard.binding !== binding.binding || guard.target !== source ||
          producer.evaluateGuard === undefined) return invalid('SEND when lacks its exact checked owner/binding/target guard.');
      const leave = owner.activeLeaveDecideDecision;
      if (leave !== null && (!leave.approve || leave.call !== call || owner.stage !== 1 || leave.staged !== 1 ||
          ledger.ordinal !== 0 || rule !== leave.profile.sendRule.rule)) {
        return invalid('leave decision SEND differs from its one post-approval source stage.');
      }
      const member = owner.activeOwnerDecision;
      if (member?.owner === 'member_terms.retry_collection' &&
          (member.call !== call || owner.stage !== 0 || member.staged !== 0 ||
            ledger.ordinal !== 0 || rule !== owner.capture.bound.memberRetryDecision?.sendRule.rule ||
            binding.binding !== 'member_terms.Billing' || source !== 'invoice.BillingV1.charge')) {
        return invalid('member retry SEND differs from its one original guarded charge stage.');
      }
      if (member?.owner === 'invoice.overdue' &&
          (member.call !== call || owner.stage !== 0 || member.staged !== 0 ||
            ledger.ordinal !== 0 || rule !== owner.capture.bound.invoiceOverdueDecision?.sendRule.rule ||
            binding.binding !== 'invoice.Mail' || source !== 'std.EmailV1.send')) {
        return invalid('overdue SEND differs from its one original guarded Mail stage.');
      }
      if (member?.owner === 'invoice.collect' &&
          (member.call !== call || owner.stage !== 2 || member.staged !== 2 ||
            ledger.ordinal !== 0 || rule !== owner.capture.bound.invoiceCollectDecision?.sendRule.rule ||
            binding.binding !== 'invoice.Payments' || source !== 'std.PaymentsV1.collect')) {
        return invalid('Invoice collection SEND differs from its original post-CREATE guarded payment.');
      }
      if (member?.owner === 'invoice.issue' &&
          (member.call !== call || owner.stage !== 1 || member.staged !== 1 ||
            ledger.ordinal !== 0 || rule !== owner.capture.bound.invoiceIssueDecision?.sendRule.rule ||
            binding.binding !== 'invoice.Mail' || source !== 'std.EmailV1.send')) {
        return invalid('Invoice issue SEND differs from its original post-SET guarded Mail.');
      }
      if ((member?.owner === 'rent_reservations.correspondence' || member?.owner === 'rent_reservations.remind') &&
          (member.call !== call || owner.stage !== 0 || ledger.ordinal !== 0 ||
            !owner.capture.bound.rentNoticeDecision?.sendRules.some(item => item.rule === rule) ||
            binding.binding !== 'rent_reservations.Mail' || source !== 'std.EmailV1.send')) {
        return invalid('Rent Notice SEND differs from its original guarded Mail branch.');
      }
      const active = Object.freeze({ call, guard, stage: owner.stage }); owner.activeSend = active;
      try {
        const lexical = await captureSendLexical(call, owner, guard, when['inputs'] as Readonly<Record<string, unknown>>);
        ownerHealthy(owner);
        sourceGuard = deepFreeze({ rule, source: guard.source, owner: guard.owner, node: guard.node, inputs: lexical });
        accepted = await producer.evaluateGuard(Object.freeze({ call, guard, inputs: lexical }));
        ownerHealthy(owner);
        if (owner.activeSend !== active || owner.stage !== active.stage || owner.busy || owner.capture.pending !== 0 ||
            typeof accepted !== 'boolean') return invalid('SEND guard crossed its original source stage or returned a malformed Bool.');
        if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'SEND guard moved beyond its admitted revision.');
        ownerHealthy(owner);
        if (owner.activeSend !== active || owner.stage !== active.stage || owner.busy || owner.capture.pending !== 0) {
          return invalid('SEND guard crossed its original source stage while checking the revision.');
        }
      } finally { owner.activeSend = null; }
    }
    return await ownerOperation(owner, async () => {
      const occurrenceIndex = ledger.ordinal++;
      if (!accepted) {
        // A genuine skipped receipt needs its own identity, never a fabricated
        // queued intent or Work dispatch identity. Invoke replay owns reuse.
        const id = `skp_${await hashInputs({ operationId: call.context.operationId, source,
          occurrenceIndex, rule: sourceGuard!.rule })}`;
        ownerHealthy(owner);
        const selected = producer.sendGuards!.find(guard => guard.rule === sourceGuard!.rule)!;
        // Source-stage event proof is not part of the persisted opaque SEND
        // declaration. Retain exactly the independently checked wire census.
        const {eventSource:_eventSource,...guard}=selected;
        ledger.skipped.set(id, deepFreeze({ deliveryId: id, operationId: call.context.operationId,
          operation: call.context.operation, target: source, arguments: request.arguments, occurrenceIndex, request, guard }));
        return makeDeliveryRef(id, source);
      }
      let correlation: ScenarioReceiptSendProducerInput['correlation'];
      if (target.correlation !== null) {
        const value = target.correlation === 'value' ? request.arguments['value'] : request.arguments;
        if (call.checkpoint === undefined || typeof value !== 'object' || value === null || Array.isArray(value)) return invalid('generation send requires its original owner checkpoint and request correlation.');
        const args = value as Record<string, unknown>;
        correlation = { requestSource: text(args['source']), requestRevision: text(args['revision']), requestBinding: binding.binding,
          requestFrom: binding.from, requestApp: call.context.app, requestOwner: call.checkpoint.owner };
      }
      const input = deepFreeze({ operationId: call.context.operationId, source, occurrenceIndex, request,
        originOccurrence: null, ...(correlation === undefined ? {} : { correlation }),
        ...(sourceGuard === undefined ? {} : { sourceGuard }) });
      const reader = frameworkContext(owner, [DISPATCH_MODEL], call);
      try {
        const original = await producer.stage(input, reader.context, call); ownerHealthy(owner);
        const sealed = producer.read(original, input, reader.context); ownerHealthy(owner);
        if (sealed === null) return invalid('send lacks its genuine original one-shot Work carrier.');
        await appendFrameworkWrites(owner, sealed.effects, reader.context, input);
        if (sealed.delivery.operation !== source || !ledger.queued.has(sealed.delivery.id)) return invalid('send delivery lacks its actual queued intent.');
        return sealed.delivery;
      } finally { reader.close(); }
    }, call);
  } catch (error) { owner.capture.poisoned = true; throw error; }
}

/** Associate only the current row issued by this real owner session. No host
 * record locator, queued-intent map, model descriptor or write DTO is trusted. */
export async function stageScenarioReceiptDelivery(call: AdmittedCall, store: StoragePort,
  report: { readonly model: ModelName; readonly row: StoredRow; readonly field: string }): Promise<void> {
  const owner = frameworkOwner(call, store);
  const bound = captures.get(call)!.bound;
  const producer = owner.call === call ? owner.framework!.producer : frameworkProducers.get(call.def as GeneratedOperationDef)!;
  return ownerOperation(owner, async () => {
    if (typeof report !== 'object' || report === null || Array.isArray(report) ||
        ![Object.prototype, null].includes(Object.getPrototypeOf(report)) || Reflect.ownKeys(report).length !== 3 ||
        ['model', 'row', 'field'].some(key => {
          const member = Object.getOwnPropertyDescriptor(report, key);
          return member === undefined || !('value' in member) || !member.enumerable;
        })) return invalid('own closed delivery assignment required.');
    const record = report.row, modelName = report.model, fieldName = report.field, stage = owner.stage;
    const issued = ownerRows.get(record);
    if (issued?.session !== owner || issued.stage !== stage || issued.model !== modelName) return invalid('delivery requires this session current-stage row.');
    const model = bound.artifactModels.get(modelName), field = model?.fields.find(value => value.name === fieldName);
    if (model === undefined || field?.field.kind !== 'delivery' || !Object.hasOwn(record.data, fieldName) ||
        call.checkpoint === undefined) return invalid('delivery requires its owning declared field and checkpoint.');
    const value = decodeValue(`delivery(${field.field.capability}.${field.field.operation})${field.nullable === true ? '?' : ''}`,
      record.data[fieldName]) as DeliveryRef | null;
    const reader = frameworkContext(owner, receiptModels, call);
    const healthy = () => {
      ownerHealthy(owner);
      if (owner.executingCall !== call || owner.stage !== stage || ownerRows.get(record) !== issued ||
          !owner.busy || owner.capture.pending !== 0 || owner.activeSend !== null) return invalid('receipt origin crossed its original assignment stage.');
    };
    try {
      let effects = await stageAuthoredDelivery({ model, recordId: record.id, field: fieldName, value,
        queued: owner.framework!.queued, skipped: owner.framework!.skipped, operationId: call.context.operationId, revision: call.checkpoint.revision + 1,
        ...(bound.valueTypes === undefined ? {} : { valueTypes: bound.valueTypes }),
        ...(bound.valueSchema === undefined ? {} : { valueSchema: bound.valueSchema }) }, reader.context);
      healthy();
      const prepare = producer.prepareReceiptOrigin;
      if (prepare !== undefined && value !== null) {
        const send = owner.framework!.queued.get(value.id) ?? owner.framework!.skipped.get(value.id);
        if (send === undefined) return invalid('receipt origin requires this invocation actual SEND.');
        const writes: DomainWrite[] = [];
        for (const write of effects.writes ?? []) {
          if (write.kind !== 'insert' || write.model !== RECEIPT_MODEL || Object.hasOwn(write.row.data, 'filePayloadOrigin')) {
            writes.push(write); continue;
          }
          const row = deepFreeze(dataCopy(write.row));
          const header = deepFreeze(dataCopy(await prepare(Object.freeze({ call, model, row, record, field: fieldName,
            value, revision: call.revision, send }))));
          healthy();
          if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Receipt origin moved beyond its admitted revision.');
          healthy();
          const prepared = { ...row, data: { ...row.data, filePayloadOrigin: header } };
          const original = readReceiptRow(prepared).filePayloadOrigin!.origin;
          if (!isGeneratedOperationDef(call.def)) return invalid('receipt origin lacks its generated owning operation.');
          // New File headers retain only the result type. Legacy explicit-void
          // headers still carry their full original disclosure; their installed
          // profile determines which exact shape this comparison must use.
          const descriptor = call.def.descriptor;
          const { disclosure: _execution, ...resultDeclaration } = descriptor.result ?? {};
          const retainedResult = original.kind === 'delivery-result' || original.kind === 'delivery-skipped'
            ? original.caller.canonical.result : undefined;
          const slimResult = descriptor.result?.type !== 'void' ||
            retainedResult !== undefined && !Object.hasOwn(retainedResult, 'disclosure');
          const fileDescriptor = descriptor.result !== undefined && slimResult
            ? { ...descriptor, result: resultDeclaration } : descriptor;
          if (header.scope.app !== call.context.app || header.scope.owner !== call.checkpoint.owner ||
              (original.kind !== 'delivery-result' && original.kind !== 'delivery-skipped') ||
              original.deliveryId !== value.id || original.association.model !== modelName ||
              original.association.recordId !== record.id || original.association.field !== fieldName ||
              stableStringify(original.caller.source) !== stableStringify(bound.plan.source) ||
              stableStringify(original.caller.canonical) !== stableStringify(fileDescriptor)) return invalid('receipt origin differs from its actual source or owning assignment.');
          const actual = original.kind === 'delivery-result' ? original.intent : original.send;
          if (actual.operation !== send.operation || actual.operationId !== send.operationId || actual.target !== send.target ||
              actual.occurrenceIndex !== send.occurrenceIndex) return invalid('receipt origin differs from its actual SEND occurrence.');
          if ('intentId' in send) {
            if (original.kind !== 'delivery-result' || original.intent.intentId !== send.intentId ||
                original.request.binding !== send.arguments['binding'] || original.request.from !== send.arguments['from']) return invalid('pending receipt origin differs from its queued request.');
          } else if (original.kind !== 'delivery-skipped' || send.request === undefined || send.guard === undefined ||
              original.request.binding !== send.request.binding || original.request.from !== send.request.from ||
              stableStringify(original.guard) !== stableStringify(send.guard)) return invalid('skipped receipt origin differs from its original false SEND.');
          if (original.declaration.kind === 'generation') {
            const request = 'intentId' in send ? send.arguments as unknown as BoundCapabilityRequest : send.request!;
            const target = producer.bindings.find(binding => binding.binding === request.binding &&
              binding.from === request.from)?.targets.find(target => target.source === send.target);
            if (target === undefined || target.correlation === null) return invalid('generation receipt requires its checked original request route.');
            const value = target.correlation === 'value' ? request.arguments['value'] : request.arguments;
            if (typeof value !== 'object' || value === null || Array.isArray(value) ||
                original.declaration.request.source !== (value as Record<string, unknown>)['source'] ||
                original.declaration.request.revision !== (value as Record<string, unknown>)['revision']) {
              return invalid('generation receipt origin differs from its actual original SEND request.');
            }
          }
          writes.push({ ...write, row: prepared });
        }
        effects = { ...effects, writes };
      }
      healthy(); await appendFrameworkWrites(owner, effects, reader.context);
    } finally { reader.close(); }
  }, call);
}

function frameworkNetWrites(ledger: FrameworkLedger): DomainWrite[] {
  const writes: DomainWrite[] = [];
  for (const { model, before, current, recreated } of ledger.rows.values()) {
    if (before === current) continue;
    if (before !== null && (current === null || recreated)) writes.push({ kind: 'remove', model, id: before.id, expectedVersion: before.version });
    if (current === null) continue;
    if (before === null || recreated) writes.push({ kind: 'insert', model, row: current });
    else writes.push({ kind: 'update', model, id: before.id, expectedVersion: before.version, row: current });
  }
  return writes;
}

function inputDefaultWire(bound: BoundPlan, field: CanonicalInputDef, wire: unknown): unknown {
  const saved = dataCopy(wire);
  if (field.kind === 'delivery' || field.kind === 'ref') return invalid('value default requires its owning declared type.');
  if (field.kind === 'enum' && field.valueType === undefined) {
    if (typeof saved !== 'string' || !field.enumValues?.includes(saved)) return invalid('computed enum default is outside its declared cases.');
    return saved;
  }
  if (field.valueType === undefined) return invalid('input default lacks its owning value type.');
  try {
    const value = bound.valueSchema === undefined ? decodeValue(field.valueType, saved)
      : validateValue(bound.valueSchema, field.valueType, saved, 'create');
    return dataCopy(encodeValue(field.valueType, value, undefined, bound.valueSchema));
  } catch { return invalid('input default disagrees with its owning Values type/schema.'); }
}

function inputDefaultSlots(call: AdmittedCall, bound: BoundPlan): {
  inputDefaults: Record<string, unknown>; computedDefaults: readonly CanonicalInputDef[];
} {
  const inputDefaults: Record<string, unknown> = {};
  const computedDefaults: CanonicalInputDef[] = [];
  if (bound.parameterStyle) for (const field of bound.inputs) {
    // Default-eligible omissions survive admission. Defaultless ordinary
    // arrays filled by admission never become native default contributions.
    if (Object.hasOwn(call.inputs, field.name) || field.kind === 'delivery') continue;
    if (field.computedDefault === true) computedDefaults.push(field);
    else if (field.kind !== 'ref' && field.valueType !== undefined) {
      if (field.default?.kind === 'literal') Object.defineProperty(inputDefaults, field.name, {
        value: inputDefaultWire(bound, field, field.default.value), enumerable: true });
      else if (field.valueType.endsWith('?')) Object.defineProperty(inputDefaults, field.name, { value: null, enumerable: true });
    }
  }
  return { inputDefaults, computedDefaults: Object.freeze(computedDefaults) };
}

/** Called only by the actual verified generated default observer. State owns
 * omitted slots/type/order/lifetime, while Dev owns expression execution and
 * private native reference identity. A bulk map or type/module claim cannot
 * contribute defaults. This API does not itself attest computed arithmetic.
 */
export function observeScenarioInputComputedDefault(call: AdmittedCall, store: StoragePort,
  report: { readonly name: string; readonly wire: unknown }): void {
  const owner = ownerSessions.get(call);
  try {
    capture(call, store);
    if (owner === undefined || owner.store !== store || owner.call !== call) return invalid('computed default requires its actual admitted root owner session; child attribution requires its defining join.');
    ownerHealthy(owner);
    if (owner.busy || owner.capture.pending !== 0) return invalid('computed default cannot overlap an owner operation.');
    const observed = object(dataCopy(report), ['name', 'wire']);
    const field = owner.computedDefaults[owner.computedIndex];
    if (field === undefined || observed['name'] !== field.name) return invalid('computed defaults require every omitted slot exactly once in declaration order.');
    let wire: unknown;
    if (field.kind === 'ref') {
      if (Object.hasOwn(owner.capture.bound.arrays, field.name) || Object.hasOwn(owner.capture.bound.nullableRefs, field.name)) {
        return invalid('computed reference requires a singular nonnullable owning slot.');
      }
      const candidate = object(observed['wire'], ['id', 'version']);
      const index = owner.capture.bound.inputs.indexOf(field);
      const seed = call.recordRefs.find(ref => {
        const seedIndex = owner.capture.bound.inputs.findIndex(input => input.name === ref.param);
        const input = owner.capture.bound.inputs[seedIndex];
        return seedIndex >= 0 && seedIndex < index && input?.kind === 'ref' && input.model === field.model &&
          ref.model === field.model && !Object.hasOwn(owner.capture.bound.arrays, input.name) &&
          !Object.hasOwn(owner.capture.bound.nullableRefs, input.name) && candidate['id'] === ref.row.id &&
          candidate['version'] === String(ref.row.version);
      });
      if (seed === undefined) return invalid('computed reference requires an earlier admitted singular nonnullable same-model seed.');
      try { wire = dataCopy(encodeValue(field.model, decodeValue(field.model, candidate))); }
      catch { return invalid('invalid computed reference wire.'); }
    } else wire = inputDefaultWire(owner.capture.bound, field, observed['wire']);
    Object.defineProperty(owner.inputDefaults, field.name, { value: deepFreeze(wire), enumerable: true });
    owner.computedIndex += 1;
  } catch (error) {
    if (owner !== undefined) owner.capture.poisoned = true;
    const state = captures.get(call); if (state !== undefined) state.poisoned = true;
    throw error;
  }
}

function finalizedDefaults(owner: ReceiptOwnerSession, modelDefaults: Record<string, unknown>): Record<string, unknown> {
  if (owner.computedIndex !== owner.computedDefaults.length) return invalid('generated handler omitted a required computed-default contribution.');
  const union: Record<string, unknown> = dataCopy(modelDefaults);
  for (const [name, value] of Object.entries(owner.inputDefaults)) {
    if (Object.hasOwn(union, name)) return invalid('input and model default identities collide.');
    Object.defineProperty(union, name, { value: dataCopy(value), enumerable: true });
  }
  return union;
}

function ownerHealthy(owner: ReceiptOwnerSession): void {
  assertScenarioReceiptExecution(owner.call, owner.store);
  if (owner.closed || owner.finalized !== null || owner.capture.poisoned) return invalid('owner session is closed, finalized or poisoned.');
}
async function ownerOperation<T>(owner: ReceiptOwnerSession, execute: () => Promise<T>, caller = owner.call): Promise<T> {
  let acquired = false;
  try {
    ownerHealthy(owner);
    if (owner.busy || owner.capture.pending !== 0 || (captures.get(caller)?.pending ?? 0) !== 0 || owner.executingCall !== caller) return invalid('concurrent owner session operations are forbidden.');
    owner.busy = true; acquired = true;
    const result = await execute();
    ownerHealthy(owner);
    const revision = await owner.store.readRevision();
    ownerHealthy(owner);
    if (revision !== owner.call.revision) throw new StateError('conflict', 'Scenario owner session moved beyond its admitted revision.');
    return result;
  } catch (error) { owner.capture.poisoned = true; throw error; }
  finally { if (acquired) owner.busy = false; }
}

/** Positive producer for one real admitted scenario execution. The physical
 * store, context and trigger come from Invoke; no overlay or proof token is
 * accepted. Only this session's current-stage immutable reads can establish
 * intermediate provenance. Its actual finalized effects must reach Invoke.
 */
export async function beginScenarioReceiptMutation(call: AdmittedCall, store: StoragePort,
  input: ScenarioReceiptMutationInput): Promise<ScenarioReceiptMutationSession> {
  const state = capture(call, store);
  try {
    if(state.bound.plan.retainedGuardedHandler!==undefined && !retainedGuardedAdmissions.has(call)) {
      return invalid('retained SEND frame lacks its actual ordinary Work admission.');
    }
    if (ownerSessions.has(call) || state.pending !== 0 || state.observations.length !== 0 || state.intrinsics.length !== 0 || state.returnId !== null) return invalid('one owner session must begin before scenario observations/return completion.');
    if (typeof input !== 'object' || input === null || Array.isArray(input) ||
        ![Object.prototype, null].includes(Object.getPrototypeOf(input)) ||
        Reflect.ownKeys(input).some(key => typeof key !== 'string' || !['table', 'bounds', 'policies', 'encodeField', 'stageSources', 'secretFields'].includes(key) ||
          !('value' in Object.getOwnPropertyDescriptor(input, key)!))) return invalid('owner session accepts only its defining mutation options.');
    if (typeof input.bounds !== 'object' || input.bounds === null || Array.isArray(input.bounds)) return invalid('owner session requires finite bounds.');
    const bounds = object(dataCopy(input.bounds), ['maxWork', 'maxRows',
      ...(Object.hasOwn(input.bounds,'maxSourceNodes')?['maxSourceNodes','maxSourceRows']:[])]);
    // The extra row is a sentinel: admitted bounded owner domains contain at
    // most 4,000 rows, so a full query can prove it did not truncate.
    const extendedOwner = state.bound.leaveRequestDecision !== undefined ||
      state.bound.leaveDecideDecision !== undefined || state.bound.referRejectDecision !== undefined ||
      state.bound.memberRetryDecision !== undefined || state.bound.invoiceOverdueDecision !== undefined ||
      state.bound.rentMovementRefundDecision !== undefined ||
      state.bound.invoiceCollectDecision !== undefined ||
      state.bound.invoiceIssueDecision !== undefined ||
      state.bound.rentNoticeDecision !== undefined;
    const sourceLoops=state.bound.plan.sourceEmissions===undefined?undefined:
      checkSourceEmissions(state.bound.plan.sourceEmissions,state.bound.plan.source);
    const loopRows=sourceLoops?.loops.reduce((sum,loop)=>sum+loop.maximum,0);
    const sourceRows=sourceLoops?.loops.reduce((sum,loop)=>sum+loop.maximum*(loop.handler===null?1:2),0);
    const sourceCopy=sourceCopyDefinitionLimits(call.def as GeneratedOperationDef);
    const maxRows = loopRows===undefined ? extendedOwner ? 4_001 : sourceCopy?.maxRows??MAX_ITEMS : loopRows+1;
    if (!Number.isSafeInteger(bounds['maxRows']) || (bounds['maxRows'] as number) < 1 ||
        (bounds['maxRows'] as number) > maxRows ||
        extendedOwner && (bounds['maxWork'] !== 200_000 || bounds['maxRows'] !== 4_001) ||
        loopRows!==undefined && (bounds['maxWork']!==200_000 || bounds['maxRows']!==loopRows+1 || bounds['maxSourceNodes']!==200_000 || bounds['maxSourceRows']!==sourceRows) ||
        loopRows===undefined && Object.hasOwn(bounds,'maxSourceNodes') ||
        sourceCopy !== undefined && (bounds['maxWork'] !== sourceCopy.maxWork || bounds['maxRows'] !== sourceCopy.maxRows)) {
      return invalid('owner row bound exceeds its exact saved disclosure budget.');
    }
    const producer = frameworkProducers.get(call.def as GeneratedOperationDef);
    if (producer !== undefined && (producer.app !== call.context.app ||
        [DISPATCH_MODEL, ...receiptModels].some(model => state.bound.models.has(model as ModelName)))) return invalid('framework owner inventory collides with its app or business models.');
    const owner: ReceiptOwnerSession = { call, store, capture: state, stage: 0, busy: false, closed: false, finalized: null,
      commitEffects: null, consumeWork: null, maxRows: bounds['maxRows'] as number,
      framework: producer === undefined ? null : { producer, rows: new Map(), queued: new Map(), skipped: new Map(), ordinal: 0 },
      ...inputDefaultSlots(call, state.bound), computedIndex: 0,
      session: null, options: input, executingCall: call, callCount: 0, callDepth: 0, calls: [], callGuards: [], storedFileChecks: [], modelResults: [], activeSend: null,
      activeEventDecision: null, activeTermDecision: null, activeLeaveDecision: null,
      activeLeaveDecideDecision: null, activeOwnerDecision: null };
    ownerSessions.set(call, owner);
    ownerContexts.set(call.context, owner);
    const session = await ownerOperation(owner, () => beginOwnerMutation({ ...input, context: call.context, store,
      secretFields: new Map([...state.bound.models].map(([model, inventory]) => [model, inventory.secrets])),
      trigger: { revision: call.revision, owner: call.checkpoint?.owner ?? call.context.team?.teamId ?? call.context.app },
      gateArchivedTargets: true }));
    owner.consumeWork = session.views.consumeWork;
    owner.session = session;
    const issue = (model: ModelName, row: StoredRow | null): StoredRow | null => {
      if (row !== null) ownerRows.set(row, { session: owner, stage: owner.stage, model });
      return row;
    };
    const view = (source: OwnerMutationReadView, current: boolean): OwnerMutationReadView => Object.freeze<OwnerMutationReadView>({
      get: (model, id) => ownerOperation(owner, async () => {
        const row = await source.get(model, id);
        return current ? issue(model, row) : row;
      }),
      // Query influence remains unsupported by disclosure v1. Individual
      // current rows still come from the real bounded owner read.
      query: spec => ownerOperation(owner, async () => {
        if (owner.activeLeaveDecision !== null || owner.activeLeaveDecideDecision !== null ||
            owner.activeOwnerDecision !== null) {
          return invalid('owner decision collections require their exact checked source site.');
        }
        const selection = deepFreeze(dataCopy(spec));
        const rows = await source.query(selection);
        if (current) for (const row of rows) issue(selection.model, row);
        return rows;
      }),
    });
    const final = view(session.views.final, true);
    const views = Object.freeze({ context: session.views.context, maxRows: session.views.maxRows,
      entry: view(session.views.entry, false), final,
      consumeWork: (amount?: number) => {
        try {
          ownerHealthy(owner);
          if (owner.busy || state.pending !== 0) return invalid('concurrent owner session operations are forbidden.');
          session.views.consumeWork(amount);
        } catch (error) { state.poisoned = true; throw error; }
      },
    });
    return Object.freeze<ScenarioReceiptMutationSession>({ views, read: final.get,
      stage: (writes, options) => ownerOperation(owner, async () => {
        if (options?.cause !== 'scenario') return invalid('receipt owner staging requires the actual scenario cause.');
        const leave = owner.activeLeaveDecision;
        if (leave !== null) {
          const [write] = Array.isArray(writes) ? writes : [writes];
          if (Array.isArray(writes) && writes.length !== 1 || write === undefined || write.op !== 'create' ||
              typeof write.id !== 'string' || write.id.length === 0 ||
              write.transition !== undefined || write.when !== undefined ||
              (leave.staged.length === 0 ?
                owner.stage !== 0 || write.model !== 'leave.Request' ||
                write.parent?.model !== 'leave.Calendar' :
                owner.stage !== leave.staged.length || leave.staged.length > 10 ||
                write.model !== 'leave.Portion' || write.parent?.model !== 'leave.Request' ||
                write.parent.id !== leave.staged[0])) {
            return invalid('leave request stages require one original Request then at most ten Portion creates.');
          }
        }
        const decide = owner.activeLeaveDecideDecision;
        if (decide !== null) {
          const [write] = Array.isArray(writes) ? writes : [writes];
          const keys = write?.data === undefined ? [] : Object.keys(write.data).sort();
          const expected = decide.approve ? decide.staged === 0
            ? ['decision', 'schedule_source', 'state', 'sync'] : ['reserve_delivery']
            : ['decision', 'state'];
          if (Array.isArray(writes) && writes.length !== 1 || write === undefined ||
              write.op !== 'update' || write.model !== 'leave.Request' ||
              write.id !== decide.requestId || write.parent !== undefined ||
              write.transition !== undefined || write.when !== undefined ||
              decide.staged >= (decide.approve ? 2 : 1) || owner.stage !== decide.staged ||
              stableStringify(keys) !== stableStringify(expected) ||
              (owner.framework?.ordinal ?? 0) !== (decide.approve && decide.staged === 1 ? 1 : 0)) {
            return invalid('leave decision stages require its exact approve or reject Request SET order.');
          }
        }
        const finite = owner.activeOwnerDecision;
        if (finite !== null) {
          const [write] = Array.isArray(writes) ? writes : [writes];
          const expected = finite.stages[finite.staged];
          if (expected === undefined || Array.isArray(writes) && writes.length !== 1 ||
              write === undefined || write.op !== expected.op || write.model !== expected.model ||
              expected.id !== undefined && write.id !== expected.id ||
              typeof write.id !== 'string' || write.id.length === 0) {
            return invalid('owner decision write differs from its finite checked source stage.');
          }
          if ((expected.parent === undefined ? write.parent !== undefined :
                stableStringify(write.parent) !== stableStringify(expected.parent)) ||
              write.transition !== undefined || write.when !== undefined ||
              owner.stage !== finite.staged ||
              finite.owner === 'member_terms.retry_collection' &&
                (owner.framework?.ordinal !== 1 || finite.staged !== 0) ||
              finite.owner === 'rent_reservations.refund_movement_credit' &&
                (owner.framework?.ordinal !== 1 || finite.staged !== 0 ||
                  finite.queryIndex !== finite.queries.length) ||
              stableStringify(Object.keys(write.data ?? {}).sort()) !== stableStringify(expected.fields)) {
            return invalid('owner decision write differs from its original fields and parent.');
          }
        }
        const constructorInputs = [...constructorCaptures.get(owner)?.values() ?? []];
        if (owner.stage === 0 && constructorInputs.length !== 0) {
          const [write] = Array.isArray(writes) ? writes : [writes];
          for (const captured of constructorInputs) {
            const profile = captured.profile;
            if (Array.isArray(writes) && writes.length !== 1 || write?.op !== 'create' || write.model !== profile.model ||
                typeof write.id !== 'string' || write.id.length === 0 || write.when !== undefined || write.transition !== undefined ||
                captured.target === null || captured.consumedId !== null ||
                !Object.hasOwn(write.data ?? {},profile.field) ||
                stableStringify(encodeValue(profile.type,write.data![profile.field] as Parameters<typeof encodeValue>[1])) !== stableStringify(captured.wire)) {
              return invalid('constructor input requires its exact first staged CREATE field and frozen scalar.');
            }
          }
        }
        const counts=[...constructorCountCaptures.get(owner)?.values()??[]].filter(capture=>capture.consumedId===null);
        for(const captured of counts){
          const [write]=Array.isArray(writes)?writes:[writes],profile=captured.profile;
          if(owner.stage!==profile.stage||captured.query.stage!==owner.stage||!captured.query.countSelected||
              Array.isArray(writes)&&writes.length!==1||write?.op!=='create'||write.model!==profile.model||
              typeof write.id!=='string'||write.id.length===0||write.when!==undefined||write.transition!==undefined||
              write.parent?.model!==captured.query.parent?.model||write.parent?.id!==captured.query.parent?.row.id||
              !Object.hasOwn(write.data??{},profile.field)||
              stableStringify(encodeValue('int',write.data![profile.field] as bigint))!==stableStringify(captured.wire)){
            return invalid('constructor COUNT requires its once-only actual next CREATE scalar at the checked stage.');
          }
        }
        const createdParents=queryProducers.get(owner.call.def as GeneratedOperationDef)?.constructorCounts?.filter(profile=>profile.createdParent?.stage===owner.stage)??[];
        for(const profile of createdParents){
          const [write]=Array.isArray(writes)?writes:[writes],bridge=profile.createdParent!;
          const references=owner.call.recordRefs.filter(reference=>reference.param===bridge.parameter),root=references[0];
          if(references.length!==1||root===undefined||root.expectedVersion===null||
              Array.isArray(writes)&&writes.length!==1||write?.op!=='create'||write.model!==bridge.model||typeof write.id!=='string'||write.id.length===0||
              write.parent?.model!==root.model||write.parent.id!==root.id||write.when!==undefined||write.transition!==undefined||
              createdCountParents.get(owner)?.has(profile.queryId))return invalid('created COUNT parent requires its exact actual CREATE and admitted parent.');
        }
        await session.stage(writes, options);
        for(const profile of createdParents){
          let captures=createdCountParents.get(owner);if(captures===undefined){captures=new Map();createdCountParents.set(owner,captures);}
          const write=Array.isArray(writes)?writes[0]!:writes;
          const row=await owner.session!.views.final.get(profile.createdParent!.model,write.id!);
          if(row===null||row.archivedAt!==null||stableStringify(row.parent)!==stableStringify(write.parent))return invalid('created COUNT parent lacks its actual staged row.');
          captures.set(profile.queryId,{profile,id:write.id!,row,parent:{...write.parent!}});
        }
        for(const captured of counts)captured.consumedId=(Array.isArray(writes)?writes[0]!:writes).id!;
        if (owner.stage === 0) for (const captured of constructorCaptures.get(owner)?.values() ?? []) {
          captured.consumedId = (Array.isArray(writes) ? writes[0]! : writes).id!;
        }
        owner.stage += 1;
        if (leave !== null) leave.staged.push((Array.isArray(writes) ? writes[0] : writes).id!);
        if (decide !== null) decide.staged += 1;
        if (finite !== null) {
          const write = Array.isArray(writes) ? writes[0]! : writes;
          finite.stagedIds.push(write.id!);
          finite.staged += 1;
        }
      }),
      finalizeRefusal:async error=>{
        try {
          ownerHealthy(owner);
          const admitted=retainedGuardedAdmissions.get(call);
          if(state.bound.plan.retainedGuardedHandler===undefined || admitted===undefined || admitted.refused ||
              !isAuthoredRequireFailure(error) || owner.executingCall!==call || owner.busy || state.pending!==0 ||
              owner.activeSend!==null || owner.activeOwnerDecision!==null || owner.activeEventDecision!==null ||
              owner.activeTermDecision!==null || owner.activeLeaveDecision!==null || owner.activeLeaveDecideDecision!==null) {
            return invalid('retained refusal requires its actual live original authored Require.');
          }
          await ownerOperation(owner,async()=>undefined);
          ownerHealthy(owner);
          // No partial business finalizer runs: that could emit events or hooks
          // from an abandoned CREATE/SET overlay. Only the exact failed Work
          // terminal remains, checked separately at retention below.
          const empty=deepFreeze({writes:[],history:[],outbox:[],uniqueClaims:[],uniqueReleases:[],resolvedDefaults:{},schedules:[]});
          owner.finalized=empty;owner.commitEffects=empty;admitted.refused=true;
          admitted.frameworkWrites.clear();admitted.frameworkVersions.clear();admitted.schedules.length=0;
          owner.callGuards.length=0;owner.storedFileChecks.length=0;
          state.rowIdGuards.length=0;state.files.length=0;
        } catch(error) {state.poisoned=true;throw error;}
      },
      finalize: async () => {
        try {
          if (owner.computedIndex !== owner.computedDefaults.length) return invalid('generated handler omitted a required computed-default contribution.');
          const result = await ownerOperation(owner, () => session.finalize());
          const businessWrites = ownerMutationBusinessWrites(result);
          const maximum=sourceCopyDefinitionLimits(call.def as GeneratedOperationDef)?.maxWrites??MAX_ITEMS;
          if (businessWrites.length > maximum) return invalid('changed snapshot budget exceeded.');
          // The actual seal must not alias mutable output from the ordinary
          // model pipeline; both consumer and retention receive this copy.
          const dataBudget=Math.max(sourceCopyDataBudget(sourceCopyDefinitionLimits(call.def as GeneratedOperationDef)),
            boundPlans.get(call.def as GeneratedOperationDef)?.plan.sourceEmissions===undefined?20_000:200_000);
          const finalized = deepFreeze(dataCopy({ ...result, writes: [...businessWrites],
            resolvedDefaults: finalizedDefaults(owner, result.resolvedDefaults) },false,dataBudget));
          owner.finalized = finalized;
          // Disclosure names business changes only. Source/framework effects
          // still reach Invoke together under this exact original fence.
          const commitEffects = owner.framework === null && businessWrites === result.writes ? finalized :
            deepFreeze(dataCopy({ ...finalized,
              writes: [...result.writes, ...(owner.framework === null ? [] : frameworkNetWrites(owner.framework))],
              ...(owner.framework === null ? {} : { outbox: [...owner.framework.queued.values()] }) },false,
              dataBudget));
          owner.commitEffects = commitEffects;
          return commitEffects;
        } catch (error) { state.poisoned = true; throw error; }
      },
    });
  } catch (error) { state.poisoned = true; throw error; }
}

/** Invoke closes carriers even when the executor throws or returns early. */
export function closeScenarioReceiptExecution(call: AdmittedCall): void {
  const owner = ownerSessions.get(call);
  if (owner !== undefined) {
    owner.closed = true;
    if (owner.busy || owner.activeLeaveDecision !== null || owner.activeLeaveDecideDecision !== null ||
        owner.activeOwnerDecision !== null ||
        owner.executingCall !== call || owner.finalized === null) owner.capture.poisoned = true;
  }
  const state = captures.get(call);
  if (state !== undefined && state.pending !== 0) state.poisoned = true;
}

/** Snapshot the claimed scenario's own effects once while execution is live.
 * Receipt correspondence and the eventual commit consume this same immutable
 * carrier. Guard evaluators remain callbacks; their identity/name are captured
 * without evaluating accessors or retaining mutable effect arrays.
 */
export function snapshotScenarioReceiptEffects(call: AdmittedCall, effects: ExecutionEffects): ExecutionEffects {
  if (!boundPlans.has(call.def as GeneratedOperationDef)) return effects;
  const required = ['writes', 'history', 'outbox', 'schedules', 'uniqueClaims', 'uniqueReleases', 'resolvedDefaults', 'result'];
  const allowed = [...required, 'generatedCrud', 'guards', 'readings', 'fileAssignments'];
  const snapshot: Record<string, unknown> = {};
  if (typeof effects !== 'object' || effects === null || Array.isArray(effects) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(effects)) ||
      required.some(key => !Object.hasOwn(effects, key))) return invalid('own complete execution effects required.');
  for (const key of Reflect.ownKeys(effects)) {
    const member = Object.getOwnPropertyDescriptor(effects, key)!;
    if (typeof key !== 'string' || !allowed.includes(key) || !('value' in member) || !member.enumerable) {
      return invalid('execution effects require own enumerable data and cannot supply a scenario association.');
    }
    if (member.value === undefined && !required.includes(key) && key !== 'fileAssignments') continue;
    if (key === 'fileAssignments') {
      snapshot[key] = list(dataCopy(member.value)).map(entry => {
        const locator = object(entry, ['model', 'recordId', 'field']);
        return { model: text(locator['model']) as ModelName, recordId: text(locator['recordId']) as RecordId, field: text(locator['field']) };
      });
    } else if (key === 'guards') {
      const guards = list(member.value);
      if (Reflect.ownKeys(guards).length !== guards.length + 1) return invalid('own dense guard array required.');
      snapshot[key] = Array.from({ length: guards.length }, (_, index) => {
        const entry = Object.getOwnPropertyDescriptor(guards, String(index));
        if (entry === undefined || !('value' in entry) || !entry.enumerable) return invalid('guard array cannot contain accessors or holes.');
        const value: unknown = entry.value;
        if (typeof value !== 'object' || value === null || Array.isArray(value) ||
            ![Object.prototype, null].includes(Object.getPrototypeOf(value)) ||
            Reflect.ownKeys(value).length !== 2 || !Object.hasOwn(value, 'name') || !Object.hasOwn(value, 'evaluate')) {
          return invalid('own closed guard carrier required.');
        }
        const name = Object.getOwnPropertyDescriptor(value, 'name')!, evaluate = Object.getOwnPropertyDescriptor(value, 'evaluate')!;
        if (!('value' in name) || !('value' in evaluate) || !name.enumerable || !evaluate.enumerable ||
            typeof evaluate.value !== 'function') return invalid('guard callbacks cannot be accessors.');
        return Object.freeze({ name: text(name.value), evaluate: evaluate.value as () => boolean | Promise<boolean> });
      });
    } else if (key === 'result' && boundPlans.get(call.def as GeneratedOperationDef)?.resultModel !== undefined) {
      const state = capture(call, ownerSessions.get(call)?.store ?? invalid('model result requires its actual owner.'));
      const returned = state.bound.plan.returns.find(returned => returned.id === state.returnId);
      if (returned === undefined) return invalid('model result requires its selected return before effect capture.');
      requireQueryResult(state, returned, member.value);
      // The private result is a frozen one-field canonical wire; retaining
      // this exact object closes the copy boundary without mutable aliases.
      snapshot[key] = member.value;
    } else snapshot[key] = dataCopy(member.value,false,key==='writes'
      ? Math.max(boundPlans.get(call.def as GeneratedOperationDef)?.plan.sourceEmissions!==undefined?200_000:20_000,
        sourceCopyDataBudget(sourceCopyDefinitionLimits(call.def as GeneratedOperationDef))) : 20_000);
  }
  const fileAssignments = matchScenarioFileAssignments(call, snapshot as unknown as ExecutionEffects);
  const owner = ownerSessions.get(call);
  let nominalGuard: NonNullable<ExecutionEffects['guards']>[number] | undefined;
  const nominalAssignments = (snapshot['fileAssignments'] as readonly ScenarioReceiptFileAssignmentLocator[] | undefined ?? [])
    .filter(locator => 'nominal' in assignmentField(boundPlans.get(call.def as GeneratedOperationDef)!, locator.model, locator.field));
  if (nominalAssignments.length !== 0) {
    const source = referenceProducers.get(call.def as GeneratedOperationDef);
    if (owner === undefined || source?.app !== call.context.app || source.readPolicies === undefined ||
        nominalAssignments.some(locator => !source.readPolicies!.has(locator.model))) return invalid('nominal assignments require their actual owner and whole source grants.');
    const store = owner.store, memberships = scenarioReceiptMemberships(call, store);
    const actorUserId = call.context.actor?.userId ?? null, teamId = call.context.team?.teamId ?? null;
    const writes = snapshot['writes'] as readonly DomainWrite[];
    const fileProducer = fileProducers.get(call.def as GeneratedOperationDef)!;
    const receiver = fileReceiver(fileProducer.app, actorUserId, teamId);
    nominalGuard = Object.freeze({
      name: 'nominal File assignment source', evaluate: async () => {
        const healthy = () => { if (captures.get(call)?.poisoned) return invalid('nominal assignment capture is poisoned.'); };
        if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Nominal assignment authority moved beyond its checkpoint.');
        // The complete captured physical conjunction precedes the final
        // coherent source/ancestor observation, including retained rechecks.
        for (const assignment of fileAssignments) {
          if (await fileProducer.revalidate(assignment.file, receiver) !== true) return false;
          healthy();
        }
        const read = async (model: ModelName, id: RecordId): Promise<StoredRow | null> => {
          healthy(); const write = writes.find(value => value.model === model && (value.kind === 'insert' ? value.row.id : value.id) === id);
          const row = write === undefined ? await store.cohortLoad({ model, id, expectedRevision: call.revision }) : write.kind === 'remove' ? null : write.row;
          healthy(); return row;
        };
        const membership = actorUserId === null || teamId === null ? null : await memberships.findMembership(teamId, actorUserId);
        const authority = await observeRowGrantAuthority({ actorUserId, teamId, membership, memberships }, async context => {
          for (const locator of nominalAssignments) {
            const row = await read(locator.model, locator.recordId);
            if (row === null || row.archivedAt !== null) return false;
            const projected = await projectInstalledSourceRowAndAncestors({ model: locator.model, row,
              readPolicies: source.readPolicies!, policy: source.policy, context, revision: call.revision,
              fence: undefined, store, rows: new Map([[`${locator.model}\0${row.id}`, row]]), ownerRows: { read, assertHealthy: healthy } });
            // These are authentic owner-session assignment effects, not field
            // disclosure. Private writes still require current row/ancestor
            // authority; saved exposure separately requires the field grant.
            if (projected.record === null) return false;
          }
          return true;
        });
        if (!authority.value) return false;
        await authority.revalidate(); healthy();
        if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Nominal assignment final authority moved beyond its checkpoint.');
        return true;
      },
    });
  }
  if (fileAssignments.length !== 0) {
    const producer = fileProducers.get(call.def as GeneratedOperationDef)!;
    const receiver = fileReceiver(producer.app, call.context.actor?.userId ?? null, call.context.team?.teamId ?? null);
    snapshot['guards'] = [...((snapshot['guards'] as NonNullable<ExecutionEffects['guards']> | undefined) ?? []),
      ...fileAssignments.map(assignment => Object.freeze({ name: `File ${fileLocatorKey(assignment)} ${assignment.file.ref}`,
        evaluate: async () => (await producer.revalidate(assignment.file, receiver)) === true }))];
  }
  if (nominalGuard !== undefined) snapshot['guards'] = [...((snapshot['guards'] as NonNullable<ExecutionEffects['guards']> | undefined) ?? []), nominalGuard];
  const state = captures.get(call);
  if (state !== undefined && state.rowIdGuards.length !== 0) {
    if (state.rowIdWrites !== undefined) return invalid('row id effects were already captured.');
    state.rowIdWrites = deepFreeze(dataCopy(snapshot['writes'],false,Math.max(state.bound.plan.sourceEmissions===undefined?20_000:200_000,
      sourceCopyDataBudget(sourceCopyDefinitionLimits(call.def as GeneratedOperationDef))))) as readonly DomainWrite[];
  }
  const guards = [...(owner?.callGuards ?? []), ...(captures.get(call)?.rowIdGuards ?? [])];
  if (guards.length !== 0) retainedCallGuards.set(call, Object.freeze(guards));
  const finalNominalGuard = nominalGuard;
  const storedChecks = [...(owner?.storedFileChecks ?? []), ...(finalNominalGuard === undefined ? [] : [async () => {
    if (!await finalNominalGuard.evaluate()) throw new StateError('forbidden', 'Nominal File assignment final source or physical authority no longer holds.');
  }])];
  if (storedChecks.length !== 0) retainedStoredFileChecks.set(call, Object.freeze(storedChecks));
  return deepFreeze(snapshot) as unknown as ExecutionEffects;
}

/** Match every captured ref to one final owning field. Null/empty locators
 * establish a checked field profile without inventing a Files observation. */
function matchScenarioFileAssignments(call: AdmittedCall, effects: ExecutionEffects): readonly ScenarioReceiptFileAssignment[] {
  const state = captures.get(call), bound = boundPlans.get(call.def as GeneratedOperationDef)!;
  const locators = list(effects.fileAssignments ?? []);
  if (state?.poisoned) return invalid('File capture is poisoned.');
  const seen = new Set<string>(); const matched = new Set<object>(); const files: ScenarioReceiptFileAssignment[] = [];
  for (const raw of locators) {
    const own = object(raw, ['model', 'recordId', 'field']);
    const locator = { model: text(own['model']) as ModelName, recordId: text(own['recordId']) as RecordId, field: text(own['field']) };
    const key = fileLocatorKey(locator);
    if (seen.has(key)) return invalid('duplicate File assignment locator.'); seen.add(key);
    const producer = fileProducers.get(call.def as GeneratedOperationDef);
    if (producer === undefined || producer.app !== call.context.app) return invalid('File assignments require their installed owning producer.');
    const receiver = fileReceiver(producer.app, call.context.actor?.userId ?? null, call.context.team?.teamId ?? null);
    const profile = assignmentField(bound, locator.model, locator.field);
    const writes = effects.writes.filter(write => write.model === locator.model &&
      (write.kind === 'insert' ? write.row.id : write.id) === locator.recordId);
    if (writes.length !== 1) return invalid('File assignment requires its final net owning write.');
    const write = writes[0]!;
    if (write.kind === 'remove') return invalid('removed File assignment.');
    const row = checkedRow(write.row);
    if (row.id !== locator.recordId || row.version !== (write.kind === 'insert' ? 1 : write.expectedVersion + 1) || !Object.hasOwn(row.data, locator.field)) return invalid('File assignment differs from its final row.');
    const refs = new Set(assignmentRefs(profile, row.data[locator.field]));
    for (const ref of refs) {
      const captured = state?.files.filter(entry => fileLocatorKey(entry) === key && entry.file.ref === ref) ?? [];
      if (captured.length !== 1 || stableStringify(captured[0]!.file.receiver) !== stableStringify(receiver)) return invalid('final File ref omitted its genuine receiving capture.');
      matched.add(captured[0]!);
      files.push({ ...locator, rowVersion: row.version, file: captured[0]!.file });
    }
  }
  if ((state?.files ?? []).some(entry => !matched.has(entry)) || files.length > MAX_ITEMS) return invalid('orphan or unbounded File capture.');
  return Object.freeze(files);
}

function queryModelDescriptor(bound: BoundPlan, query: ScenarioReceiptQueryPlan) {
  const model = bound.artifactModels.get(query.model)!;
  return { name: query.model, deleteMode: model.deleteMode,
    fields: Object.fromEntries(model.fields.map(field => {
      const type = field.valueType ?? ({ integer: 'int', decimal: 'decimal', money: 'money', datetime: 'datetime', string: 'text', boolean: 'bool', date: 'date', duration: 'duration', user: 'user' } as Record<string,string>)[field.field.kind];
      return [field.name, { required: field.required, serverOnly: field.serverOnly,
        ...(type === undefined ? {} : { valueType: type }), ...(field.array === undefined ? {} : { array: field.array }) }];
    })) };
}
/** Promote only a checked stored reference whose actual source marker has
 * completed in this owner stage. Its leaf may be a scalar, reserved DATA
 * identity, or an exact singular Model-reference field. Native owns the private getter/reference
 * binding; State owns provisional rows and immediate source/leaf authority. */
export function readScenarioReceiptStoredReferenceRow(call: AdmittedCall, store: StoragePort, input: {
  readonly sourceDependencyId: string; readonly scalarLeafDependencyId: string; readonly sourceRow: StoredRow;
}): Promise<StoredRow> {
  return readObservedStoredReferenceRow(call, store, input, false) as Promise<StoredRow>;
}
/** Original nullable presence retains null as absence, never as a denied read.
 * Nonnull promotion uses the same source/target authority as the required port. */
export function readScenarioReceiptNullableStoredReferenceRow(call: AdmittedCall, store: StoragePort, input: {
  readonly sourceDependencyId: string; readonly scalarLeafDependencyId: string; readonly sourceRow: StoredRow;
}): Promise<StoredRow | null> {
  return readObservedStoredReferenceRow(call, store, input, true);
}
async function readObservedStoredReferenceRow(call: AdmittedCall, store: StoragePort, input: {
  readonly sourceDependencyId: string; readonly scalarLeafDependencyId: string; readonly sourceRow: StoredRow;
}, nullable: boolean): Promise<StoredRow | null> {
  const poisonSourceOwner = () => {
    const carrier = typeof input === 'object' && input !== null ? Object.getOwnPropertyDescriptor(input, 'sourceRow') : undefined;
    if (carrier !== undefined && 'value' in carrier) {
      const issuing = ownerRows.get(carrier.value as StoredRow);
      if (issuing !== undefined) issuing.session.capture.poisoned = true;
    }
  };
  let state: Capture;
  try { state = capture(call, store); }
  catch (error) { poisonSourceOwner(); throw error; }
  const owner = ownerSessions.get(call);
  let acquired = false;
  try {
    object(input, ['sourceDependencyId', 'scalarLeafDependencyId', 'sourceRow']);
    const reference = state.bound.referenceDependencies.get(input.sourceDependencyId);
    const scalar = state.bound.plan.returns.flatMap(returned => returned.dependencies)
      .find(dependency => dependency.id === input.scalarLeafDependencyId);
    const leafReference = state.bound.referenceDependencies.get(input.scalarLeafDependencyId);
    const singularReferenceLeaf = scalar !== undefined && leafReference !== undefined &&
      leafReference.profile.kind === 'field' && !leafReference.profile.array &&
      leafReference.profile.field === scalar.field && leafReference.profile.type === scalar.type &&
      leafReference.dependency.model === scalar.model && leafReference.dependency.field === scalar.field &&
      leafReference.dependency.type === scalar.type && state.bound.artifactModels.has(leafReference.profile.target);
    const observations = state.observations.filter(observation => observation.dependencyId === input.sourceDependencyId);
    const observation = observations[0], issued = observation === undefined ? undefined : storedParentInputs.get(observation);
    const source = ownerRows.get(input.sourceRow);
    // Reserved identity is a DATA dependency on the readable target record,
    // never an authored field or nullable-reference scalar projection.
    const targetId = !nullable && scalar !== undefined && scalar.role === 'data' && scalar.field === 'id' &&
      scalar.type === 'text' && state.bound.idDependencies.has(scalar.id);
    if (owner === undefined || owner.session === null || owner.busy || state.pending !== 0 || state.returnId !== null ||
        owner.executingCall !== call || source?.session !== owner || source.stage !== owner.stage ||
        reference?.profile.kind !== 'field' || reference.profile.array || reference.profile.nullable !== nullable ||
        reference.dependency.queryId !== undefined || scalar === undefined || scalar.queryId !== undefined ||
        scalar.id === reference.dependency.id || scalar.model !== reference.profile.target || !targetId && !singularReferenceLeaf && (
          state.bound.models.get(scalar.model)?.fields.get(scalar.field) !==
            (state.bound.narrowedDependencies.get(scalar.id)?.declarationType ?? scalar.type) ||
          state.bound.idDependencies.has(scalar.id)) || leafReference !== undefined && !singularReferenceLeaf ||
        state.bound.nominalDependencies.has(scalar.id) || state.bound.fileDependencies.has(scalar.id) ||
        source.model !== reference.dependency.model || observations.length !== 1 || issued?.call !== call ||
        issued.owner !== owner || issued.stage !== owner.stage || issued.row !== input.sourceRow ||
        observation!.model !== source.model || !state.bound.plan.returns.some(returned =>
          returned.dependencies.some(dependency => dependency.id === reference.dependency.id) &&
          returned.dependencies.some(dependency => dependency.id === scalar.id))) {
      return invalid('stored scalar reference requires its exact observed source, scalar pair and current owner stage.');
    }
    if (!singularReferenceLeaf) scalarType(scalar.type);
    ownerHealthy(owner); owner.busy = true; state.pending++; acquired = true;
    const stage = owner.stage;
    const healthy = () => {
      capture(call, store); ownerHealthy(owner);
      if (owner.executingCall !== call || owner.stage !== stage || !owner.busy || state.pending !== 1 || state.returnId !== null) {
        return invalid('stored scalar promotion crossed its original owner stage.');
      }
    };
    await issued.revalidate(); healthy();
    const currentSource = await owner.session.views.final.get(source.model, input.sourceRow.id); healthy();
    if (currentSource === null || !sameModelLifetime(observation!.row, currentSource) ||
        stableStringify(currentSource) !== stableStringify(observation!.row)) {
      throw new StateError('forbidden', 'Stored scalar source changed after its original observation.');
    }
    const recipient = admittedEventRecipientDependencies(call, state);
    const privateRecipient = !nullable && recipient?.sourceId === input.sourceDependencyId &&
      recipient.leafId === input.scalarLeafDependencyId && source.model === 'appointments.Appointment' &&
      scalar.model === 'customer.Contact' && scalar.field === 'email';
    const constructorCapture = constructorCaptures.get(owner)?.get(input.sourceDependencyId);
    const constructor = constructorCapture === undefined ? undefined : constructorInput(call,input.sourceDependencyId,input.scalarLeafDependencyId);
    if (constructor !== undefined && (nullable || owner.stage !== 0 || constructorCapture === undefined)) {
      return invalid('constructor scalar requires its exact unconsumed original source.');
    }
    if (!privateRecipient && constructor === undefined) {
      await observeModelQuerySourceAuthority(call, store, owner, state, source.model, currentSource,
        [reference.dependency.field], 1); healthy();
    }
    const wire = storedReferenceWire(reference.profile, currentSource) as { id: RecordId } | null;
    const target = wire === null ? null : await owner.session.views.final.get(scalar.model, wire.id); healthy();
    if (wire !== null && (target === null || target.archivedAt !== null)) throw new StateError('forbidden', 'Stored scalar target lifetime is unavailable.');
    const narrowed = state.bound.narrowedDependencies.get(scalar.id);
    if (target !== null && narrowed !== undefined) capturedNarrowedControl(call, owner, state, narrowed, target);
    const targetAuthority = target === null || privateRecipient || constructor !== undefined ? null : await observeModelQuerySourceAuthority(call, store, owner, state,
      scalar.model, target, targetId ? [] : [scalar.field], 1); healthy();
    const recipientRevalidate = privateRecipient && target !== null
      ? await observeEventRecipientTargetAuthority(call, store, owner, state, currentSource, target,
        input.sourceDependencyId, input.scalarLeafDependencyId) : undefined;
    healthy();
    await issued.revalidate(); healthy();
    if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Stored scalar projection moved beyond its admitted checkpoint.');
    healthy();
    await targetAuthority?.revalidate(); healthy();
    await recipientRevalidate?.(); healthy();
    // Ordinary stored-reference reads can depend on distinct subjects; they
    // retain their complete Identity conjunction. The event recipient instead
    // has the exact Work-root/Contact owner fence above.
    if (!privateRecipient && constructor === undefined) {
      const memberships = scenarioReceiptMemberships(owner.call, store), actorUserId = call.context.actor?.userId ?? null,
        teamId = call.context.team?.teamId ?? null;
      const membership = actorUserId === null || teamId === null ? null : await memberships.findMembership(teamId, actorUserId); healthy();
      const policyDomains = ownerPolicyDomains(owner, healthy);
      const authority = await observeRowGrantAuthority({ actorUserId, teamId, membership, memberships }, async context => {
        for (const entry of [{ model: source.model, row: currentSource, field: reference.dependency.field },
          ...(target === null ? [] : [{ model: scalar.model, row: target, field: scalar.field }])]) {
          const producer = querySourceProducer(call.def as GeneratedOperationDef, entry.model), read = producer?.readPolicies?.get(entry.model);
          if (producer?.app !== call.context.app || producer.readPolicies === undefined || read === undefined || !('grants' in read)) {
            return invalid('stored scalar conjunction requires its installed source and target grants.');
          }
          let projected: Awaited<ReturnType<typeof projectInstalledSourceRowAndAncestors>>;
          try {
            projected = await projectInstalledSourceRowAndAncestors({ model: entry.model, row: entry.row,
              readPolicies: producer.readPolicies, policy: producer.policy, context, revision: call.revision,
              fence: undefined, store, rows: new Map([[`${entry.model}\0${entry.row.id}`, entry.row]]), ownerRows: {
                assertHealthy: healthy, policyQuery: policyDomains.capture, read: async (model, id) => {
                  healthy(); const row = await owner.session!.views.final.get(model, id); healthy(); return row;
                },
              } });
          } catch (error) {
            if (error instanceof FenceConflictError) throw new StateError('conflict', 'Stored scalar conjunction moved beyond its checkpoint.');
            throw error;
          }
          healthy();
          if (projected.record === null || (targetId && entry.model === scalar.model && entry.field === 'id'
            ? projected.record.id !== entry.row.id
            : !projected.grants.some(grant => grant.fields.includes(entry.field)) || !Object.hasOwn(projected.record.data, entry.field))) {
            throw new StateError('forbidden', 'Stored scalar source or target authority is unavailable.');
          }
        }
        return true;
      }); healthy();
      await authority.revalidate(); healthy();
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Stored scalar final authority moved beyond its checkpoint.');
      healthy();
    }
    if (constructor !== undefined && constructorCapture !== undefined) {
      if (target === null || constructor.leafModel !== scalar.model || constructor.leafField !== scalar.field) {
        return invalid('constructor input target differs from its original scalar.');
      }
      if (constructorCapture.target !== null && stableStringify(constructorCapture.target) !== stableStringify(target)) {
        throw new StateError('forbidden','Constructor scalar changed during native receiver refresh.');
      }
      scalarWire(scalar.type,dependencyObservedWire(scalar,target));
      // scalarWire validates and may return a decoded primitive. Preserve the
      // original canonical wire for comparison with the genuine CREATE data.
      if (constructorCapture.target === null) {
        constructorCapture.target=deepFreeze(dataCopy(target));
        constructorCapture.wire=deepFreeze(dataCopy(dependencyObservedWire(scalar,target)));
        constructorCapture.rows.push({model:scalar.model,row:constructorCapture.target});
      }
      constructorRows.set(target,{owner,profile:constructor});
      await issued.revalidate(); healthy();
    }
    if (target !== null) {
      ownerRows.set(target, { session: owner, stage, model: scalar.model });
      if (privateRecipient) eventRecipientRows.set(target, { call, owner, stage,
        sourceId: input.sourceDependencyId, leafId: input.scalarLeafDependencyId });
    }
    return target;
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; poisonSourceOwner(); throw error; }
  finally { if (acquired) { state.pending--; owner!.busy = false; } }
}
/** Capture only reached installed-policy collections from this actual owner
 * stage. Original query checks retain their stage rows; final grants use the
 * same domains with actual owner effects, without broadening query certificates. */
function ownerPolicyDomains(owner: ReceiptOwnerSession, healthy: () => void) {
  type Parent = Readonly<{model: ModelName; id: RecordId}>;
  const domains = new Map<string, {model: ModelName; parent: Parent | undefined; rows: readonly StoredRow[]}>();
  const keyOf = (model: ModelName, parent?: Parent) => stableStringify([model, parent ?? null]);
  const capture = async (model: ModelName, parent?: Parent): Promise<readonly StoredRow[]> => {
    healthy();
    const key = keyOf(model, parent), cached = domains.get(key);
    if (cached !== undefined) return cached.rows;
    if (domains.size >= MAX_ITEMS || owner.session === null) return invalid('policy collection exceeds its owning stage.');
    const rows = await owner.session.views.final.query({model, authority: 'owner', archived: 'exclude',
      order: [{field: 'id', direction: 'asc'}], limit: owner.maxRows, ...(parent === undefined ? {} : {parent})});
    if (owner.capture.bound.leaveDecideDecision !== undefined && rows.length > 4_000) {
      return invalid('leave decision source Require exceeds its complete owner domain bound.');
    }
    healthy();
    const copied = deepFreeze(dataCopy(rows));
    domains.set(key, {model, parent, rows: copied});
    return copied;
  };
  const retained = (assertHealthy: () => void, writes: readonly DomainWrite[] = []) =>
    async (model: ModelName, parent?: Parent): Promise<readonly StoredRow[]> => {
      assertHealthy();
      const domain = domains.get(keyOf(model, parent));
      if (domain === undefined) throw new StateError('forbidden', 'Policy collection requires its original observed owner domain.');
      const rows = new Map(domain.rows.map(row => [row.id, row]));
      for (const write of writes) if (write.model === model) {
        if (write.kind === 'remove') rows.delete(write.id);
        else rows.set(write.row.id, write.row);
      }
      const current = [...rows.values()].filter(row => row.archivedAt === null &&
        (parent === undefined || row.parent?.model === parent.model && row.parent.id === parent.id));
      if (current.length > owner.maxRows) return invalid('policy collection exceeds its owning row bound.');
      current.sort((left, right) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
      assertHealthy(); return Object.freeze(current);
    };
  return {capture, retained};
}

export interface ScenarioReceiptRequireSource {
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly owner: string;
  readonly node: { readonly start: number; readonly end: number };
  readonly statement: { readonly start: number; readonly end: number };
  readonly parameters: readonly { readonly name: string; readonly typeId: CanTypeId; readonly unread?: true }[];
  readonly sites: readonly ScenarioReceiptMembershipSite[];
}
/** Private literal host tracking; these callbacks issue no row authority. */
export interface ScenarioReceiptRequireObserver {
  readonly field: (model: string, row: StoredRow | ProjectedRecord, field: string) => void;
  readonly query: (model: string, records: readonly ProjectedRecord[], id?: string,
    parent?: Readonly<{ model: string; id: string }>) => void;
}

interface PurchaseAllPlan {
  readonly version: 1; readonly owner: 'purchase.receive' | 'CanPurchase.receive';
  readonly source: ScenarioResultDisclosurePlan['source'];
  readonly node: { readonly start: number; readonly end: number };
  readonly statement: { readonly start: number; readonly end: number };
  readonly stage: 3; readonly parameter: 'line'; readonly order: string;
  readonly line: string; readonly receipt: string; readonly amendment: string;
}
function checkPurchaseAllPlan(value: unknown, source: unknown): PurchaseAllPlan {
  const input = object(value, ['version', 'owner', 'source', 'node', 'statement', 'stage', 'parameter', 'order', 'line', 'receipt', 'amendment']);
  const node = object(input['node'], ['start', 'end']), statement = object(input['statement'], ['start', 'end']);
  const namespace = input['owner'] === 'purchase.receive' ? 'purchase' : input['owner'] === 'CanPurchase.receive' ? 'CanPurchase' : undefined;
  if (input['version'] !== 1 || namespace === undefined || input['stage'] !== 3 || input['parameter'] !== 'line' ||
      input['order'] !== `${namespace}.Order` || input['line'] !== `${namespace}.Line` || input['receipt'] !== `${namespace}.Receipt` ||
      input['amendment'] !== `${namespace}.Amendment` || stableStringify(input['source']) !== stableStringify(source) ||
      !Number.isSafeInteger(node['start']) || !Number.isSafeInteger(node['end']) ||
      !Number.isSafeInteger(statement['start']) || !Number.isSafeInteger(statement['end']) ||
      (node['start'] as number) < (statement['start'] as number) || (node['end'] as number) > (statement['end'] as number) ||
      (node['start'] as number) >= (node['end'] as number)) return invalid('Purchase ALL requires its exact checked post-write source profile.');
  origin(input['source']);
  return deepFreeze(input) as unknown as PurchaseAllPlan;
}
const purchaseAllRuns = new WeakSet<Capture>();

/** Distinct post-write frame. No pre-write Require stage gate is shared. */
export async function executeScenarioReceiptPurchaseAll(call: AdmittedCall, store: StoragePort, original: unknown): Promise<boolean> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  try {
    const profile = checkPurchaseAllPlan(state.bound.plan.purchaseReceiveAll, state.bound.plan.source);
    if (stableStringify(profile) !== stableStringify(original) || call.def.name !== profile.owner ||
        owner === undefined || owner.session === null || owner.busy || owner.stage !== profile.stage ||
        owner.executingCall !== call || state.returnId !== null || state.pending !== 0 || purchaseAllRuns.has(state)) {
      return invalid('Purchase ALL needs its unique exact post-write owner stage.');
    }
    const ref = call.recordRefs.find(reference => reference.param === 'line' && reference.model === profile.line);
    if (ref === undefined) return invalid('Purchase ALL requires its admitted original Line.');
    const accepted = decodeValue('int', admittedInputWire(call.inputs, 'accepted')) as bigint;
    const posted = accepted > 0n;
    if (owner.framework === null || owner.framework.ordinal !== (posted ? 1 : 0) ||
        owner.framework.queued.size !== (posted ? 1 : 0) || owner.framework.skipped.size !== 0) {
      return invalid('Purchase ALL requires its original conditional SEND prefix.');
    }
    return await ownerOperation(owner, async () => {
      const stage = owner.stage;
      const healthy = () => {
        capture(call, store); ownerHealthy(owner);
        if (owner.stage !== stage || owner.executingCall !== call || !owner.busy || state.pending !== 0 || state.returnId !== null) {
          return invalid('Purchase ALL crossed its original post-write stage.');
        }
      };
      const line = await owner.session!.views.final.get(profile.line as ModelName, ref.id); healthy();
      if (line === null || stableStringify(line) !== stableStringify(ref.row) || line.parent?.model !== profile.order) {
        return invalid('Purchase ALL lost its unchanged admitted Line and declared Order.');
      }
      const order = await owner.session!.views.final.get(profile.order as ModelName, line.parent.id); healthy();
      if (order === null || order.data['state'] !== 'part_received') return invalid('Purchase ALL requires the preceding partial Order SET.');
      const domains = ownerPolicyDomains(owner, healthy);
      const captured: Array<{ model: ModelName; parent: {model: ModelName; id: RecordId}; rows: readonly StoredRow[] }> = [];
      const domain = async (model: string, parent: {model: ModelName; id: RecordId}, fields: readonly string[]) => {
        const rows = await domains.capture(model as ModelName, parent); healthy();
        if (rows.length >= owner.maxRows || captured.length >= MAX_ITEMS) return invalid('Purchase ALL exceeds its complete domain bound.');
        captured.push({model: model as ModelName, parent, rows});
        // Authorize every owner candidate, including siblings a viewer query
        // would hide. Omission can never make the universal predicate true.
        for (const row of rows) {
          if (row.archivedAt !== null || row.parent?.model !== parent.model || row.parent.id !== parent.id) return invalid('Purchase ALL child lineage differs.');
          await observeModelQuerySourceAuthority(call, store, owner, state, model as ModelName, row, fields); healthy();
        }
        return rows;
      };
      const lines = await domain(profile.line, {model: profile.order as ModelName, id: order.id}, []);
      if (!lines.some(row => row.id === line.id)) return invalid('Purchase ALL omitted its receiving Line.');
      // Prefix validation is independent of whether ALL reaches this Line.
      // Capture its complete Receipt membership without forcing derived fields.
      const receivingReceipts = await domain(profile.receipt, {model: profile.line as ModelName, id: line.id}, []);
      const receipt = receivingReceipts.find(row => row.data['source'] === admittedInputWire(call.inputs, 'source'));
      let answer = true;
      for (const sibling of lines) {
        const parent = {model: profile.line as ModelName, id: sibling.id};
        const aggregate = (rows: readonly StoredRow[], field: string) => sum(rows.map(row =>
          decodeValue('int', row.data[field]) as bigint), 'int');
        const receipts = await domain(profile.receipt, parent, ['accepted']);
        const actual = aggregate(receipts, 'accepted');
        await observeModelQuerySourceAuthority(call, store, owner, state, profile.line as ModelName, sibling, ['quantity']); healthy();
        const quantity = decodeValue('int', sibling.data['quantity']) as bigint;
        const amendments = await domain(profile.amendment, parent, ['quantity']);
        const ordered = int64(quantity + aggregate(amendments, 'quantity'));
        // Match Values.all: later predicate fields and arithmetic are not read
        // after a false result. Complete sibling visibility is already sealed.
        if (actual !== ordered) { answer = false; break; }
      }
      if (receipt === undefined || receipt.data['accepted'] !== admittedInputWire(call.inputs, 'accepted') ||
          receipt.data['rejected'] !== admittedInputWire(call.inputs, 'rejected') ||
          receipt.data['received'] !== admittedInputWire(call.inputs, 'received_on') ||
          receipt.data['evidence'] !== admittedInputWire(call.inputs, 'evidence') ||
          (await store.cohortLoad({model: profile.receipt as ModelName, id: receipt.id, expectedRevision: call.revision})) !== null) {
        return invalid('Purchase ALL must include its original newly staged Receipt.');
      }
      healthy();
      const queued = owner.framework!.queued.values().next().value;
      if (posted ? receipt.data['delivery'] !== queued?.intentId || receipt.data['attempts'] !== '1' : receipt.data['posting'] !== 'confirmed') {
        return invalid('Purchase ALL Receipt differs from its original posting branch.');
      }
      purchaseAllRuns.add(state);
      owner.callGuards.push(Object.freeze({name: `purchase-all:${profile.node.start}`, evaluate: async () => {
        const final = owner.finalized;
        if (final === null || owner.capture.poisoned || owner.stage !== stage + (answer ? 1 : 0)) return invalid('Purchase ALL final source stages differ.');
        const finalHealthy = () => { if (owner.finalized !== final || owner.capture.poisoned) return invalid('Purchase ALL final frame changed.'); };
        const retained = domains.retained(finalHealthy);
        for (const snapshot of captured) {
          const rows = await retained(snapshot.model, snapshot.parent);
          if (stableStringify(rows) !== stableStringify(snapshot.rows)) return invalid('Purchase ALL retained domain changed.');
        }
        const orderWrite = final.writes.find(write => write.model === profile.order && (write.kind === 'insert' ? write.row.id : write.id) === order.id);
        const receiptWrite = final.writes.find(write => write.model === profile.receipt && write.kind === 'insert' && write.row.id === receipt!.id);
        if (orderWrite?.kind !== 'update' || orderWrite.row.data['state'] !== (answer ? 'received' : 'part_received') ||
            receiptWrite?.kind !== 'insert' || stableStringify(receiptWrite.row) !== stableStringify(receipt)) return invalid('Purchase ALL final writes differ from its original decision.');
        if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Purchase ALL owner domains moved before commit.');
        return true;
      } }));
      return answer;
    });
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
}

export interface EventNoticeAuditPlan {
  readonly version: 1; readonly owner: 'events.attendee_notice';
  readonly source: ScenarioResultDisclosurePlan['source']; readonly event: 'events.AttendeeNotice';
  readonly fields: readonly { readonly name: string; readonly type: string }[];
  readonly model: 'events.Notice'; readonly stage: 0;
  readonly create: { readonly start: number; readonly end: number };
  readonly auditFields: readonly ['subject', 'body'];
  readonly formats: readonly { readonly field: 'subject' | 'body'; readonly node: { readonly start: number; readonly end: number };
    readonly source: string; readonly sourceLang: string; readonly variants: Readonly<Record<string, string | null>>;
    readonly parameters: readonly { readonly name: string; readonly type: string; readonly presentation: string }[] }[];
}
function checkEventNoticeAuditPlan(value: unknown, source: unknown): EventNoticeAuditPlan {
  const plan=object(value,['version','owner','source','event','fields','model','stage','create','auditFields','formats']);
  origin(plan['source']);
  const interval=(value:unknown) => {const node=object(value,['start','end']);
    if (!Number.isSafeInteger(node['start']) || !Number.isSafeInteger(node['end']) ||
        (node['start'] as number)<0 || (node['end'] as number)<=(node['start'] as number)) invalid('Event audit requires original source intervals.');};
  interval(plan['create']);
  if (plan['version']!==1 || plan['owner']!=='events.attendee_notice' || plan['event']!=='events.AttendeeNotice' ||
      plan['model']!=='events.Notice' || plan['stage']!==0 || stableStringify(plan['source'])!==stableStringify(source) ||
      stableStringify(plan['fields'])!==stableStringify([{name:'registration',type:'events.Registration'},
        {name:'kind',type:'events.Notice.kind'},{name:'revision',type:'int'},{name:'body',type:'text'}]) ||
      stableStringify(plan['auditFields'])!==stableStringify(['subject','body'])) return invalid('Event audit needs its exact declared event and Notice sink.');
  const formats=list(plan['formats']);
  if (formats.length!==2) return invalid('Event audit needs both original ordered formatters.');
  for (const [index,value] of formats.entries()) {
    const format=object(value,['field','node','source','sourceLang','variants','parameters']); interval(format['node']);
    if (format['field']!==['subject','body'][index] || typeof format['source']!=='string' ||
        canonicalLocale(text(format['sourceLang']))!==format['sourceLang']) return invalid('Event audit formatter differs from its source message.');
    const variants=format['variants'];
    if (typeof variants!=='object' || variants===null || Array.isArray(variants) ||
        Object.entries(variants).some(([locale,value])=>canonicalLocale(locale)!==locale || value!==null && typeof value!=='string')) return invalid('Event audit needs canonical message variants.');
    const parameters=list(format['parameters']).map(value=>object(value,['name','type','presentation']));
    const expected=index===0 ? [['kind','events.Notice.kind','enum']] :
      [['name','text','text'],['location','text','text'],['from','datetime','datetime'],['until','datetime','datetime'],
       ['zone','timezone','text'],['reason','text','text'],['ticket','text','text'],['revision','int','int'],['url','url','text']];
    if (stableStringify(parameters.map(p=>[p['name'],p['type'],p['presentation']]))!==stableStringify(expected)) return invalid('Event audit needs the original ordered typed formatter inputs.');
  }
  return value as EventNoticeAuditPlan;
}
const eventNoticeCaptures=new WeakMap<Capture,{ readonly values: Array<{readonly text:string;readonly locale:string}>; consumed:boolean }>();

/** One original pre-write Require, evaluated once on the genuine admitted row.
 * Its source queries borrow this owner stage; complete owner domains and
 * current Identity survive to the fence. */
export async function executeScenarioReceiptRequire(call: AdmittedCall, store: StoragePort, input: {
  readonly original: ScenarioReceiptRequireSource;
  /** Independently loaded from the verified source-Require inventory. */
  readonly checked: ScenarioReceiptRequireSource;
  readonly parameter: string;
  readonly capture: (observer: ScenarioReceiptRequireObserver) => InstalledSourceQueryPredicate;
}): Promise<boolean> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  let acquired = false;
  try {
    if (owner === undefined || owner.session === null || owner.stage !== 0 || owner.busy ||
        state.pending !== 0 || state.returnId !== null || owner.executingCall !== call ||
        owner.callGuards.length >= MAX_ITEMS) {
      return invalid('source Require needs its actual initial owner stage.');
    }
    const original = deepFreeze(dataCopy(input.original));
    const sites = checkScenarioReceiptMembershipSites(original.sites);
    const checked = deepFreeze(dataCopy(input.checked));
    const source = checked.source;
    const [site] = sites;
    if (stableStringify(checked) !== stableStringify(original) ||
        source.path !== state.bound.plan.source.path || source.sha256 !== state.bound.plan.source.sha256 ||
        original.owner !== call.def.name || stableStringify(original.source) !== stableStringify(source) ||
        sites.length !== 1 || site === undefined || site.stage !== 'read-predicate' || site.owner !== call.def.name ||
        stableStringify(site.source) !== stableStringify(source) ||
        stableStringify(site.node) !== stableStringify(original.node) ||
        stableStringify(site.statement) !== stableStringify(original.statement)) {
      return invalid('source Require needs its exact original guard and independently checked read observer.');
    }
    const reference = call.recordRefs.find(ref => ref.param === input.parameter);
    const declared = original.parameters.find(parameter => parameter.name === input.parameter);
    if (reference === undefined || declared?.typeId !== reference.model ||
        original.parameters.length !== (call.def as GeneratedOperationDef).descriptor.inputs.length ||
        new Set(original.parameters.map(parameter => parameter.name)).size !== original.parameters.length) {
      return invalid('source Require needs its complete original parameters and admitted model slot.');
    }
    const occurrence = `source-require:${call.def.name}:${original.node.start}:${original.node.end}`;
    if (owner.callGuards.some(guard => guard.name === occurrence)) return invalid('source Require must execute once.');
    owner.busy = true; state.pending++; acquired = true;
    const healthy = () => {
      capture(call, store); ownerHealthy(owner);
      if (owner.stage !== 0 || owner.executingCall !== call || !owner.busy || state.pending !== 1 || state.returnId !== null) {
        return invalid('source Require crossed its original owner stage.');
      }
    };
    const rows = new Map<string, StoredRow>();
    const rowKey = (model: string, id: string) => `${model}\0${id}`;
    const read = async (model: ModelName, id: RecordId): Promise<StoredRow | null> => {
      healthy();
      // This observer cannot cross stage zero or write. Reuse raw snapshot
      // rows, never projected grants; Identity and the revision fence stay live.
      const key = rowKey(model, id), cached = rows.get(key);
      if (cached !== undefined) return cached;
      const row = await owner.session!.views.final.get(model, id); healthy();
      if (row !== null) rows.set(key, row);
      return row;
    };
    const policyDomains = ownerPolicyDomains(owner, healthy);
    const query = async (model: ModelName, parent?: Readonly<{model: ModelName; id: RecordId}>): Promise<readonly StoredRow[]> => {
      const domain = await policyDomains.capture(model, parent);
      for (const row of domain) rows.set(rowKey(model, row.id), row);
      return domain;
    };
    const root = await read(reference.model, reference.id);
    if (root === null || stableStringify(root) !== stableStringify(reference.row)) {
      throw new StateError('conflict', 'Source Require model differs from its admitted row.');
    }
    // Invoice.collect's first original Require dereferences invoice.parent.kind
    // before a Contact collection is reached. Register that exact current
    // parent row for the synchronous source field observer at this stage.
    if (state.bound.invoiceCollectDecision !== undefined) {
      if (reference.model !== 'invoice.Invoice' || root.parent?.model !== 'customer.Customer') {
        return invalid('Invoice collection Require lacks its admitted Customer ancestry.');
      }
      const customer = await read('customer.Customer' as ModelName, root.parent.id);
      if (customer === null || customer.archivedAt !== null || customer.parent !== null) {
        return invalid('Invoice collection Require lacks its current direct Customer.');
      }
    }
    const domains: Array<{ model: ModelName; ids: readonly string[]; id?: RecordId;
      parent?: Readonly<{ model: ModelName; id: RecordId }> }> = [];
    const observe = <T>(action: () => T): T => {
      try { healthy(); return action(); }
      catch (error) { state.poisoned = true; owner.capture.poisoned = true; throw error; }
    };
    const observer: ScenarioReceiptRequireObserver = Object.freeze({
      field: (model: string, projected: StoredRow | ProjectedRecord, field: string) => observe(() => {
        const row = rows.get(rowKey(model, projected.id));
        if (row === undefined || row.version !== projected.version || !state.bound.artifactModels.has(model as ModelName)) {
          return invalid('source field needs its actual original owner row.');
        }
        // Metadata identity is already tied to this issued row, without a data grant.
        if (!state.bound.artifactModels.get(model as ModelName)!.fields.some(entry => entry.name === field) && field !== 'parent') return;
        // The row/field identity is checked here. Its owner value belongs to
        // this original stage; this operation's later writes cannot revoke
        // the decision, while the storage revision fence catches other writers.
      }),
      query: (model: string, records: readonly ProjectedRecord[], id?: string,
        parent?: Readonly<{ model: string; id: string }>) => observe(() => {
        if (domains.length >= MAX_ITEMS || !state.bound.artifactModels.has(model as ModelName) ||
            records.some(record => rows.get(rowKey(model, record.id))?.version !== record.version)) {
          return invalid('source query needs its complete genuine owning domain.');
        }
        domains.push({ model: model as ModelName, ids: Object.freeze(records.map(record => record.id)),
          ...(id === undefined ? {} : { id: id as RecordId }),
          ...(parent === undefined ? {} : { parent: { model: parent.model as ModelName, id: parent.id as RecordId } }) });
      }),
    });
    const predicate = input.capture(observer);
    if (typeof predicate !== 'function') return invalid('source Require needs its installed original predicate.');
    const memberships = scenarioReceiptMemberships(owner.call, store), actorUserId = call.context.actor?.userId ?? null,
      teamId = call.context.team?.teamId ?? null;
    const membership = actorUserId === null || teamId === null ? null : await memberships.findMembership(teamId, actorUserId);
    healthy();
    const context: ByContext = { actorUserId, teamId, membership, memberships };
    const ownerRecord = (row: StoredRow) => projectSourceRowFields(row,
      [{ fields: Object.keys(row.data) }], []);
    let answer: boolean | undefined;
    const authority = await observeRowGrantAuthority(context, async observed => {
      // The first pass records all actual source subjects. Snapshot validation
      // may call this collector again; the original authored guard runs once.
      if (answer !== undefined) return answer;
      answer = await evaluateInstalledReadPredicate(predicate, ownerRecord(root), {
        context: observed, row: root, revision: call.revision, fence: undefined,
        sourcePresence: Object.freeze(Object.keys(root.data)),
      }, store, { read, assertHealthy: healthy, query, policyQuery: policyDomains.capture });
      healthy(); return answer;
    });
    await authority.revalidate(); healthy();
    owner.callGuards.push(Object.freeze({ name: occurrence, evaluate: async () => {
      const final = owner.finalized;
      if (final === null) return invalid('source Require needs actual finalized owner effects.');
      const finalHealthy = () => {
        if (owner.finalized !== final || owner.capture.poisoned) return invalid('source Require final capture changed.');
      };
      // The original decision is retained across this operation's own
      // writes. Recheck its complete pre-write domains at the fenced revision.
      // Source guards execute at their original pre-write stage. Own later
      // effects do not replace that domain; current Identity still rechecks it.
      // Consumed fields separately retain their final-overlay authority below.
      const originalDomains = policyDomains.retained(finalHealthy);
      const originalRead = async (model: ModelName, id: RecordId): Promise<StoredRow | null> => {
        finalHealthy();
        const key = rowKey(model, id);
        if (!rows.has(key)) throw new StateError('forbidden', 'Source Require requested an unobserved original row.');
        return rows.get(key)!;
      };
      const current = await observeRowGrantAuthority(context, async _observed => {
        for (const domain of domains) {
          const candidates = domain.id === undefined ? await originalDomains(domain.model, domain.parent) :
            [await originalRead(domain.model, domain.id)].filter((row): row is StoredRow => row !== null);
          const ids = candidates.map(row => row.id);
          if (stableStringify(ids) !== stableStringify(domain.ids)) throw new StateError('forbidden', 'Source Require owner query domain changed.');
        }
        return true;
      });
      await current.revalidate(); await authority.revalidate(); finalHealthy();
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Source Require moved beyond its original revision.');
      return true;
    } }));
    return authority.value;
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
  finally { if (acquired) { state.pending--; owner!.busy = false; } }
}

/** Executes each original Event formatter once, at its authored LET, under
 * the same owner-source observation used by guarded source evaluation. The
 * pure formatter verification consumes captured inputs, never source reads. */
export async function executeScenarioReceiptEventNoticeFormat(call:AdmittedCall,store:StoragePort,input:{
  readonly original:EventNoticeAuditPlan; readonly checked:EventNoticeAuditPlan;
  readonly field:'subject'|'body'; readonly appDefault:string;
  readonly capture:(observer:ScenarioReceiptRequireObserver)=>InstalledSourceQueryPredicate;
  readonly result:()=>unknown;
}):Promise<{readonly text:string;readonly locale:string}> {
  const state=capture(call,store),owner=ownerSessions.get(call); let acquired=false;
  try {
    const plan=checkEventNoticeAuditPlan(input.checked,state.bound.plan.source);
    const ordinal=input.field==='subject'?0:1;
    const frozen=eventNoticeCaptures.get(state)??{values:[],consumed:false};
    const formatPlan=plan.formats[ordinal]!;
    const source=plan.source;
    const event=admittedEventIntrinsic(call,'eventTerm');
    const reference=call.recordRefs.find(ref=>ref.param==='registration' && ref.model==='events.Registration');
    const payload=event===undefined?undefined:object(admittedWorkEventPayload(call,event.event),eventPayloadFields(call,event));
    if(payload===undefined || ['kind','revision','body'].some(field=>stableStringify(payload[field])!==stableStringify(admittedInputWire(call.inputs,field))) ||
        (decodeValue('events.Registration',payload['registration']) as {readonly id:string}).id!==reference?.id) return invalid('Event formatter payload differs from its actual retained Work inputs.');
    if ((input.field!=='subject' && input.field!=='body') || owner===undefined || owner.session===null || owner.stage!==0 || owner.busy || state.pending!==0 ||
        state.returnId!==null || owner.executingCall!==call || owner.callGuards.length>=MAX_ITEMS ||
        call.def.name!==plan.owner || event?.event!==plan.event || reference===undefined ||
        stableStringify(input.original)!==stableStringify(plan) || stableStringify(state.bound.plan.eventNoticeAudit)!==stableStringify(plan) ||
        frozen.consumed || frozen.values.length!==ordinal || owner.framework?.ordinal!==0) return invalid('Event formatter needs its exact original ordered retained owner frame.');
    const occurrence = `event-format:${call.def.name}:${input.field}`;
    if (owner.callGuards.some(guard => guard.name === occurrence)) return invalid('source Event formatter must execute once.');
    owner.busy = true; state.pending++; acquired = true;
    const healthy = () => {
      capture(call, store); ownerHealthy(owner);
      if (owner.stage !== 0 || owner.executingCall !== call || !owner.busy || state.pending !== 1 || state.returnId !== null) {
        return invalid('source Event formatter crossed its original owner stage.');
      }
    };
    const rows = new Map<string, StoredRow>();
    const rowKey = (model: string, id: string) => `${model}\0${id}`;
    const read = async (model: ModelName, id: RecordId): Promise<StoredRow | null> => {
      healthy();
      // This observer cannot cross stage zero or write. Reuse raw snapshot
      // rows, never projected grants; Identity and the revision fence stay live.
      const key = rowKey(model, id), cached = rows.get(key);
      if (cached !== undefined) return cached;
      const row = await owner.session!.views.final.get(model, id); healthy();
      if (row !== null) rows.set(key, row);
      return row;
    };
    const policyDomains = ownerPolicyDomains(owner, healthy);
    const query = async (model: ModelName, parent?: Readonly<{model: ModelName; id: RecordId}>): Promise<readonly StoredRow[]> => {
      const domain = await policyDomains.capture(model, parent);
      for (const row of domain) rows.set(rowKey(model, row.id), row);
      return domain;
    };
    const root = await read(reference.model, reference.id);
    if (root === null || stableStringify(root) !== stableStringify(reference.row)) {
      throw new StateError('conflict', 'Event formatter model differs from its admitted row.');
    }
    const domains: Array<{ model: ModelName; ids: readonly string[]; id?: RecordId;
      parent?: Readonly<{ model: ModelName; id: RecordId }> }> = [];
    const observe = <T>(action: () => T): T => {
      try { healthy(); return action(); }
      catch (error) { state.poisoned = true; owner.capture.poisoned = true; throw error; }
    };
    const observer: ScenarioReceiptRequireObserver = Object.freeze({
      field: (model: string, projected: StoredRow | ProjectedRecord, field: string) => observe(() => {
        const row = rows.get(rowKey(model, projected.id));
        if (row === undefined || row.version !== projected.version || !state.bound.artifactModels.has(model as ModelName)) {
          return invalid('source field needs its actual original owner row.');
        }
        // Metadata identity is already tied to this issued row, without a data grant.
        if (!state.bound.artifactModels.get(model as ModelName)!.fields.some(entry => entry.name === field) && field !== 'parent') return;
        // The row/field identity is checked here. Its owner value belongs to
        // this original stage; this operation's later writes cannot revoke
        // the decision, while the storage revision fence catches other writers.
      }),
      query: (model: string, records: readonly ProjectedRecord[], id?: string,
        parent?: Readonly<{ model: string; id: string }>) => observe(() => {
        if (domains.length >= MAX_ITEMS || !state.bound.artifactModels.has(model as ModelName) ||
            records.some(record => rows.get(rowKey(model, record.id))?.version !== record.version)) {
          return invalid('source query needs its complete genuine owning domain.');
        }
        domains.push({ model: model as ModelName, ids: Object.freeze(records.map(record => record.id)),
          ...(id === undefined ? {} : { id: id as RecordId }),
          ...(parent === undefined ? {} : { parent: { model: parent.model as ModelName, id: parent.id as RecordId } }) });
      }),
    });
    const predicate = input.capture(observer);
    if (typeof predicate !== 'function') return invalid('source Event formatter needs its installed original predicate.');
    const memberships = scenarioReceiptMemberships(owner.call, store), actorUserId = call.context.actor?.userId ?? null,
      teamId = call.context.team?.teamId ?? null;
    const membership = actorUserId === null || teamId === null ? null : await memberships.findMembership(teamId, actorUserId);
    healthy();
    const context: ByContext = { actorUserId, teamId, membership, memberships };
    const ownerRecord = (row: StoredRow) => projectSourceRowFields(row,
      [{ fields: Object.keys(row.data) }], []);
    let answer: boolean | undefined;
    const authority = await observeRowGrantAuthority(context, async observed => {
      // The first pass records all actual source subjects. Snapshot validation
      // may call this collector again; the original authored guard runs once.
      if (answer !== undefined) return answer;
      answer = await evaluateInstalledReadPredicate(predicate, ownerRecord(root), {
        context: observed, row: root, revision: call.revision, fence: undefined,
        sourcePresence: Object.freeze(Object.keys(root.data)),
      }, store, { read, assertHealthy: healthy, query, policyQuery: policyDomains.capture });
      healthy(); return answer;
    });
    await authority.revalidate(); healthy();
    owner.callGuards.push(Object.freeze({ name: occurrence, evaluate: async () => {
      const final = owner.finalized;
      if (final === null) return invalid('source Event formatter needs actual finalized owner effects.');
      const finalHealthy = () => {
        if (owner.finalized !== final || owner.capture.poisoned) return invalid('source Event formatter final capture changed.');
      };
      // The original decision is retained across this operation's own
      // writes. Recheck its complete pre-write domains at the fenced revision.
      // Source guards execute at their original pre-write stage. Own later
      // effects do not replace that domain; current Identity still rechecks it.
      // Consumed fields separately retain their final-overlay authority below.
      const originalDomains = policyDomains.retained(finalHealthy);
      const originalRead = async (model: ModelName, id: RecordId): Promise<StoredRow | null> => {
        finalHealthy();
        const key = rowKey(model, id);
        if (!rows.has(key)) throw new StateError('forbidden', 'Event formatter requested an unobserved original row.');
        return rows.get(key)!;
      };
      const current = await observeRowGrantAuthority(context, async _observed => {
        for (const domain of domains) {
          const candidates = domain.id === undefined ? await originalDomains(domain.model, domain.parent) :
            [await originalRead(domain.model, domain.id)].filter((row): row is StoredRow => row !== null);
          const ids = candidates.map(row => row.id);
          if (stableStringify(ids) !== stableStringify(domain.ids)) throw new StateError('forbidden', 'Event formatter owner query domain changed.');
        }
        return true;
      });
      await current.revalidate(); await authority.revalidate(); finalHealthy();
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Event formatter moved beyond its original revision.');
      return true;
    } }));
    if (authority.value!==true) return invalid('Event formatter capture must finish its original source expression.');
    const result=object(dataCopy(input.result(),true),['descriptor','locale','formatted']);
    const descriptor=object(result['descriptor'],['source','sourceLocale','variants','params']);
    const supplied=object(descriptor['params'],formatPlan.parameters.map(p=>p.name));
    if (result['locale']!==null || descriptor['source']!==formatPlan.source || descriptor['sourceLocale']!==formatPlan.sourceLang ||
        stableStringify(descriptor['variants'])!==stableStringify(formatPlan.variants)) return invalid('Event formatter differs from its original message and selected locale.');
    const params:Record<string,NonNullable<Parameters<typeof makeMessageDescriptor>[2]>[string]>={};
    for (const parameter of formatPlan.parameters) {
      const pair=object(supplied[parameter.name],['type','value']);
      if (pair['type']!==parameter.type) return invalid('Event formatter parameter differs from its original declared type.');
      params[parameter.name]={type:parameter.presentation as typeof params[string]['type'],value:pair['value'] as typeof params[string]['value']};
    }
    const expected=format(makeMessageDescriptor(formatPlan.source,formatPlan.variants,params),{
      locale:null,appDefault:input.appDefault,sourceLang:formatPlan.sourceLang,timeZone:call.context.team?.timezone??'UTC'});
    const formatted=object(result['formatted'],['text','locale']);
    if (stableStringify(formatted)!==stableStringify(expected)) return invalid('Event formatter differs from its captured pure presentation result.');
    frozen.values.push(Object.freeze({text:expected.text,locale:expected.locale}));
    eventNoticeCaptures.set(state,frozen);
    return Object.freeze({text:expected.text,locale:expected.locale});
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
  finally { if (acquired) { state.pending--; owner!.busy = false; } }
}


/** Only the exact source Notice CREATE can materialize captured audit text. */
export function materializeScenarioReceiptEventNoticeAudit(call:AdmittedCall,store:StoragePort,input:{
  readonly checked:EventNoticeAuditPlan;readonly fields:Readonly<Record<string,unknown>>;
}):Readonly<Record<string,unknown>> {
  const state=capture(call,store),owner=ownerSessions.get(call),frozen=eventNoticeCaptures.get(state);
  const plan=checkEventNoticeAuditPlan(input.checked,state.bound.plan.source);
  if (owner===undefined || owner.stage!==0 || owner.busy || owner.executingCall!==call || state.pending!==0 ||
      state.returnId!==null || call.def.name!==plan.owner || frozen===undefined || frozen.consumed || frozen.values.length!==2 ||
      owner.framework?.ordinal!==1 || owner.framework.queued.size+owner.framework.skipped.size!==1 ||
      stableStringify(plan)!==stableStringify(state.bound.plan.eventNoticeAudit)) return invalid('Event Notice needs both actual original formats and its genuine SEND outcome.');
  const fields=object(input.fields,['kind','revision','subject','body','delivery']);
  if (stableStringify(fields['subject'])!==stableStringify(frozen.values[0]) ||
      stableStringify(fields['body'])!==stableStringify(frozen.values[1])) return invalid('Event Notice audit differs from its actual frozen SEND presentation.');
  const queued=owner.framework.queued.values().next().value;
  const skipped=owner.framework.skipped.values().next().value;
  const send=queued??skipped;
  const delivery=queued?.intentId??skipped?.deliveryId;
  const reference=call.recordRefs.find(ref=>ref.param==='registration' && ref.model==='events.Registration');
  const expected={kind:admittedInputWire(call.inputs,'kind'),revision:admittedInputWire(call.inputs,'revision'),
    subject:frozen.values[0]!.text,body:frozen.values[1]!.text,
    delivery:delivery===undefined?null:encodeValue('delivery(std.EmailV1.send)?',makeDeliveryRef(delivery,'std.EmailV1.send'))};
  const request=queued===undefined?skipped?.request:queued.arguments as unknown as BoundCapabilityRequest;
  if (reference===undefined || send===undefined || delivery===undefined || send.operation!==call.def.name ||
      send.operationId!==call.context.operationId || send.target!=='std.EmailV1.send' || send.occurrenceIndex!==0 ||
      request===undefined || request.arguments['to']!==reference.row.data['email'] || request.arguments['subject']!==expected.subject || request.arguments['body']!==expected.body ||
      fields['kind']!==expected.kind || typeof fields['revision']!=='bigint' || encodeValue('int',fields['revision'])!==expected.revision ||
      !isDeliveryRef(fields['delivery']) || stableStringify(encodeValue('delivery(std.EmailV1.send)?',fields['delivery']))!==stableStringify(expected.delivery)) return invalid('Event Notice differs from its genuine event and original Mail outcome.');
  owner.callGuards.push(Object.freeze({name:'event-notice-audit',evaluate:async()=>{
    const final=owner.finalized;
    const write=final?.writes[0];
    if (final===null || owner.capture.poisoned || owner.stage!==1 || final.writes.length!==1 ||
        write?.kind!=='insert' || write.model!=='events.Notice' || write.row.parent?.model!=='events.Registration' ||
        write.row.parent.id!==reference.id || write.row.version!==1 || write.row.archivedAt!==null ||
        stableStringify(write.row.data)!==stableStringify(expected)) return invalid('Event Notice lost its exact final audit insertion.');
    if(await store.readRevision()!==call.revision) throw new StateError('conflict','Event Notice source revision changed before commit.');
    return true;
  }}));
  frozen.consumed=true;
  return Object.freeze({...fields,subject:expected.subject,body:expected.body});
}

/** The private Maintain event's original IF and WHEN borrow the admitted
 * Inspection owner stage. Each installed Bool runs once over actual current
 * rows; complete hidden collection domains and current Identity are retained
 * until the same atomic commit. No other event gains a query capability. */
export async function executeScenarioReceiptEventDecision(call: AdmittedCall, store: StoragePort, input: {
  readonly original: EventDecisionPlan;
  readonly checked: EventDecisionPlan;
  readonly decision: 'if' | 'when';
  readonly evaluate: (frame: {
    readonly root: StoredRow;
    readonly read: (model: ModelName, id: RecordId) => Promise<StoredRow | null>;
    readonly query: (model: ModelName, parent?: Readonly<{ model: ModelName; id: RecordId }>) => Promise<readonly StoredRow[]>;
    readonly observer: ScenarioReceiptRequireObserver;
    readonly role: (role: string, subject: UserRef) => Promise<boolean>;
  }) => Promise<boolean>;
}): Promise<boolean> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  let acquired = false;
  try {
    const profile = state.bound.eventDecision;
    if (profile === undefined || owner === undefined || owner.session === null ||
        owner.stage !== 0 || owner.busy || state.pending !== 0 || state.returnId !== null ||
        owner.executingCall !== call || owner.callGuards.length >= MAX_ITEMS ||
        typeof input.evaluate !== 'function' || !['if', 'when'].includes(input.decision)) {
      return invalid('event decision needs its exact active initial private owner stage.');
    }
    const original = checkEventDecisionPlan(dataCopy(input.original), state.bound.plan.source);
    const checked = checkEventDecisionPlan(dataCopy(input.checked), state.bound.plan.source);
    if (stableStringify(original) !== stableStringify(checked) ||
        stableStringify(original) !== stableStringify(profile)) {
      return invalid('event decision differs from its independently checked source.');
    }
    const decision = input.decision, site = decision === 'if' ? profile.ifSite : profile.whenSite;
    const occurrence = `event-decision:${site.id}`;
    if (owner.callGuards.some(guard => guard.name === occurrence) ||
        (decision === 'if' ? owner.activeSend !== null :
          owner.activeSend?.call !== call || owner.activeSend.guard.eventSource?.event !== profile.event ||
          owner.activeSend.guard.node.start !== site.node.start || owner.activeSend.guard.node.end !== site.node.end)) {
      return invalid('event decision crossed its unique original IF or SEND WHEN occurrence.');
    }
    const event = admittedEventIntrinsic(call, 'eventTerm');
    const due = dueWorkAdmissions.get(call);
    if (event === undefined || due?.eventPayload === undefined ||
        event.event !== profile.event || event.modelField.name !== profile.rowField ||
        event.modelField.model !== profile.rowModel || event.revisionField.name !== profile.revisionField) {
      return invalid('event decision needs the actual admitted Reminder Work row.');
    }
    const payload = object(due.eventPayload, [profile.rowField, profile.revisionField]);
    const workRef = decodeValue(profile.rowModel, payload[profile.rowField]) as { readonly id: string };
    const workRevision = decodeValue('int', payload[profile.revisionField]);
    const admittedRef = call.recordRefs.find(ref => ref.param === profile.rowField &&
      ref.model === profile.rowModel && ref.id === workRef.id);
    if (admittedRef === undefined || workRevision !== decodeValue('int', admittedInputWire(call.inputs, profile.revisionField)) ||
        (decodeValue(profile.rowModel, admittedInputWire(call.inputs, profile.rowField)) as { readonly id: string }).id !== workRef.id) {
      return invalid('event decision differs from its admitted Inspection and revision.');
    }
    owner.busy = true; state.pending++; acquired = true;
    const healthy = () => {
      capture(call, store); ownerHealthy(owner);
      if (owner.stage !== 0 || owner.executingCall !== call || !owner.busy || state.pending !== 1 ||
          state.returnId !== null) return invalid('event decision crossed its source owner stage.');
    };
    const rowKey = (model: string, id: string) => `${model}\0${id}`;
    const rows = new Map<string, StoredRow>();
    const root = await owner.session.views.final.get(profile.rowModel as ModelName, admittedRef.id); healthy();
    if (root === null || root.archivedAt !== null ||
        stableStringify(root) !== stableStringify(admittedRef.row) ||
        root.parent?.model !== 'maintain.Plan') {
      throw new StateError('conflict', 'Event Inspection differs from its admitted source row.');
    }
    rows.set(rowKey(profile.rowModel, root.id), root);
    const permitted = new Set(['maintain.Inspection', 'maintain.Plan', 'maintain.Asset',
      'maintain.Cancellation', 'employee.Employee', 'rent_catalog.Location']);
    const read = async (model: ModelName, id: RecordId): Promise<StoredRow | null> => {
      healthy();
      const plan = root.parent === null || root.parent === undefined ? undefined :
        rows.get(rowKey('maintain.Plan', root.parent.id));
      const asset = plan?.parent === null || plan?.parent === undefined ? undefined :
        rows.get(rowKey('maintain.Asset', plan.parent.id));
      const location = asset === undefined ? undefined :
        decodeValue('rent_catalog.Location', asset.data['location']) as { readonly id: string };
      if (!permitted.has(model) ||
          model === 'maintain.Inspection' && id !== root.id ||
          model === 'maintain.Plan' && id !== root.parent?.id ||
          model === 'maintain.Asset' && id !== plan?.parent?.id ||
          model === 'rent_catalog.Location' && id !== location?.id ||
          (model === 'maintain.Cancellation' || model === 'employee.Employee') &&
            !rows.has(rowKey(model, id))) return invalid('event decision read differs from its checked owner path.');
      const key = rowKey(model, id), cached = rows.get(key);
      if (cached !== undefined) return cached;
      const row = await owner.session!.views.final.get(model, id); healthy();
      if (row !== null && (row.archivedAt !== null ||
          model === 'maintain.Plan' && row.parent?.model !== 'maintain.Asset' ||
          model === 'maintain.Cancellation' && row.parent?.model !== 'maintain.Asset')) {
        throw new StateError('forbidden', 'Event decision parent or target lifetime is unavailable.');
      }
      if (row !== null) rows.set(key, row);
      return row;
    };
    const policyDomains = ownerPolicyDomains(owner, healthy);
    const expected = profile.querySites.filter(query => query.decision === decision);
    let queryIndex = 0;
    const query = async (model: ModelName, parent?: Readonly<{ model: ModelName; id: RecordId }>): Promise<readonly StoredRow[]> => {
      const site = expected[queryIndex];
      const plan = root.parent === null || root.parent === undefined ? undefined :
        rows.get(rowKey('maintain.Plan', root.parent.id));
      const assetId = plan?.parent?.model === 'maintain.Asset' ? plan.parent.id : undefined;
      if (site === undefined || model !== site.model ||
          (site.domainKind === 'event-child' ? parent?.model !== 'maintain.Asset' || parent.id !== assetId : parent !== undefined)) {
        return invalid('event decision query differs from its ordered original owner domain.');
      }
      queryIndex++;
      const domain = await policyDomains.capture(model, parent);
      for (const row of domain) rows.set(rowKey(model, row.id), row);
      return domain;
    };
    const domains: Array<{ readonly model: ModelName; readonly ids: readonly string[];
      readonly parent?: Readonly<{ model: ModelName; id: RecordId }> }> = [];
    const observer: ScenarioReceiptRequireObserver = Object.freeze({
      field: (model: string, projected: StoredRow | ProjectedRecord, field: string) => {
        healthy();
        const row = rows.get(rowKey(model, projected.id));
        if (row === undefined || row.version !== projected.version ||
            !state.bound.artifactModels.has(model as ModelName) ||
            !['parent', 'id', 'version', 'created', 'updated', 'createdBy', 'updatedBy', 'archivedAt'].includes(field) &&
              !state.bound.artifactModels.get(model as ModelName)!.fields.some(entry => entry.name === field)) {
          return invalid('event decision field lacks its actual owner row and declaration.');
        }
      },
      query: (model: string, records: readonly ProjectedRecord[], id?: string,
        parent?: Readonly<{ model: string; id: string }>) => {
        healthy();
        if (id !== undefined || domains.length >= 2 || records.some(record =>
          rows.get(rowKey(model, record.id))?.version !== record.version)) {
          return invalid('event decision query lacks its complete owner collection.');
        }
        domains.push({ model: model as ModelName, ids: Object.freeze(records.map(record => record.id)),
          ...(parent === undefined ? {} : { parent: { model: parent.model as ModelName, id: parent.id as RecordId } }) });
      },
    });
    const memberships = scenarioReceiptMemberships(call, store);
    const actorUserId = call.context.actor?.userId ?? null, teamId = call.context.team?.teamId ?? null;
    const membership = actorUserId === null || teamId === null ? null : await memberships.findMembership(teamId, actorUserId);
    healthy();
    const context: ByContext = { actorUserId, teamId, membership, memberships };
    let answer: boolean | undefined;
    let roleContext: ByContext | null = null, roleUses = 0;
    const role = async (name: string, subject: UserRef): Promise<boolean> => {
      healthy();
      const plan = root.parent === null || root.parent === undefined ? undefined :
        rows.get(rowKey('maintain.Plan', root.parent.id));
      const expected = plan === undefined ? undefined : decodeValue('user', plan.data['assignee']);
      if (roleContext === null || owner.activeEventDecision?.site !== site ||
          name !== 'maintain.technician' || !isUserRef(subject) ||
          !isUserRef(expected) || subject.id !== expected.id || ++roleUses !== 1) {
        return invalid('event decision role differs from the actual checked Plan assignee.');
      }
      const result = await hasRole(roleContext, name, subject.id);
      healthy(); return result;
    };
    const authority = await observeRowGrantAuthority(context, async observed => {
      if (answer !== undefined) return answer;
      if (observed.actorUserId !== context.actorUserId || observed.teamId !== context.teamId) {
        return invalid('event decision Identity differs from its admitted source.');
      }
      const active = Object.freeze({ call, decision, site });
      owner.activeEventDecision = active; roleContext = observed;
      try { answer = await input.evaluate(Object.freeze({ root, read, query, observer, role })); }
      finally { roleContext = null; owner.activeEventDecision = null; }
      if (typeof answer !== 'boolean') return invalid('event decision original source must return Bool.');
      healthy(); return answer;
    });
    await authority.revalidate(); healthy();
    if (domains.length !== queryIndex || queryIndex > 2) return invalid('event decision query observations differ from source order.');
    owner.callGuards.push(Object.freeze({ name: occurrence, evaluate: async () => {
      const final = owner.finalized;
      if (final === null || owner.capture.poisoned) return invalid('event decision needs actual finalized owner effects.');
      const finalHealthy = () => {
        if (owner.finalized !== final || owner.capture.poisoned) return invalid('event decision final owner changed.');
      };
      const retained = policyDomains.retained(finalHealthy);
      for (const domain of domains) {
        const current = await retained(domain.model, domain.parent);
        if (stableStringify(current.map(row => row.id)) !== stableStringify(domain.ids)) {
          throw new StateError('forbidden', 'Event decision owner query domain changed.');
        }
      }
      if (authority.value) {
        const write = final.writes.find(write => write.model === profile.rowModel &&
          (write.kind === 'insert' ? write.row.id : write.id) === root.id);
        if (!maintainReminderOwnWrite(call, owner, event, root,
          write === undefined || write.kind === 'remove' ? null : write.row, final.writes)) {
          throw new StateError('forbidden', 'Event decision lost its exact SEND then Inspection SET.');
        }
      } else if (decision === 'if' && (owner.stage !== 0 || final.writes.length !== 0 ||
          owner.framework?.queued.size !== 0)) {
        throw new StateError('forbidden', 'False event IF cannot stage a SEND or SET.');
      }
      await authority.revalidate(); finalHealthy();
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Event decision moved beyond its admitted revision.');
      return true;
    } }));
    return authority.value;
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
  finally { if (acquired) { state.pending--; owner!.busy = false; } }
}

/** Closed Success source decisions share their serial owner stage, complete
 * Employee domain and subject-role fence. The follow-up pins its actual
 * FollowUp Work row and the separately admitted Account revision; renewal
 * pins Account directly. True IF/WHEN stages exactly one checked Mail/Notice,
 * while a false IF commits neither. Dispatch rechecks the authored WHEN. */
export async function executeScenarioReceiptSuccessRenewalDecision(call: AdmittedCall, store: StoragePort, input: {
  readonly original: SuccessRenewalDecisionPlan;
  readonly checked: SuccessRenewalDecisionPlan;
  readonly decision: 'if' | 'when';
  readonly evaluate: (frame: {
    readonly root: StoredRow;
    readonly read: (model: ModelName, id: RecordId) => Promise<StoredRow | null>;
    readonly query: (model: ModelName, parent?: Readonly<{ model: ModelName; id: RecordId }>) => Promise<readonly StoredRow[]>;
    readonly observer: ScenarioReceiptRequireObserver;
    readonly role: (role: string, subject: UserRef) => Promise<boolean>;
  }) => Promise<boolean>;
}): Promise<boolean> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  let acquired = false;
  try {
    const profile = state.bound.successRenewalDecision;
    const followup = profile?.owner === 'success.remind';
    const rootModel = (followup ? 'success.FollowUp' : 'success.Account') as ModelName;
    const rootField = followup ? 'followup' : 'account';
    const eventName = followup ? 'success.FollowUpDue' : 'success.RenewalDue';
    if (profile === undefined || owner === undefined || owner.session === null || owner.stage !== 0 ||
        owner.busy || state.pending !== 0 || state.returnId !== null ||
        owner.executingCall !== call || owner.callGuards.length >= MAX_ITEMS ||
        typeof input.evaluate !== 'function' || !['if', 'when'].includes(input.decision)) {
      return invalid('renewal decision needs its exact active initial private owner stage.');
    }
    const original = checkSuccessRenewalDecisionPlan(dataCopy(input.original), state.bound.plan.source);
    const checked = checkSuccessRenewalDecisionPlan(dataCopy(input.checked), state.bound.plan.source);
    if (stableStringify(original) !== stableStringify(checked) ||
        stableStringify(original) !== stableStringify(profile)) {
      return invalid('renewal decision differs from its independently checked source.');
    }
    const decision = input.decision, site = decision === 'if' ? profile.sites.if : profile.sites.send;
    const occurrence = `success-renewal:${site.id}`;
    if (owner.callGuards.some(guard => guard.name === occurrence) ||
        (decision === 'if' ? owner.activeSend !== null : owner.activeSend?.call !== call ||
          owner.activeSend.guard.rule !== profile.sendRule.rule ||
          owner.activeSend.guard.eventSource?.event !== eventName)) {
      return invalid('renewal decision crossed its unique original IF or WHEN occurrence.');
    }
    const event = admittedEventIntrinsic(call, 'eventTerm');
    const due = dueWorkAdmissions.get(call);
    if (event === undefined || due?.eventPayload === undefined ||
        event.event !== eventName || event.modelField.name !== rootField ||
        event.modelField.model !== rootModel || event.revisionField.name !== 'revision') {
      return invalid('renewal decision needs the actual admitted RenewalDue Work row.');
    }
    const payload = object(due.eventPayload, [rootField, 'revision', ...(followup ? ['account_revision'] : [])]);
    const workRef = decodeValue(rootModel, payload[rootField]) as { readonly id: string };
    const workRevision = decodeValue('int', payload['revision']) as bigint;
    const admittedRef = call.recordRefs.find(ref => ref.param === rootField &&
      ref.model === rootModel && ref.id === workRef.id);
    if (admittedRef === undefined || workRevision !== decodeValue('int', admittedInputWire(call.inputs, 'revision')) ||
        (decodeValue(rootModel, admittedInputWire(call.inputs, rootField)) as { readonly id: string }).id !== workRef.id) {
      return invalid('renewal decision differs from its admitted Account and revision.');
    }
    const accountRevision = followup ? decodeValue('int', payload['account_revision']) as bigint : workRevision;
    if (followup && accountRevision !== decodeValue('int', admittedInputWire(call.inputs, 'account_revision'))) {
      return invalid('FollowUp Account revision differs from its admitted Work input.');
    }
    owner.busy = true; state.pending++; acquired = true;
    const healthy = () => {
      capture(call, store); ownerHealthy(owner);
      if (owner.stage !== 0 || owner.executingCall !== call || !owner.busy || state.pending !== 1 ||
          state.returnId !== null) return invalid('renewal decision crossed its source owner stage.');
    };
    const root = await owner.session.views.final.get(rootModel, admittedRef.id); healthy();
    if (root === null || root.archivedAt !== null || root.parent?.model !== (followup ? 'success.Account' : 'customer.Customer') ||
        BigInt(root.version) !== workRevision || (followup ? root.data['done'] !== false : root.data['active'] !== true || root.data['renewal'] == null) ||
        stableStringify(root) !== stableStringify(admittedRef.row)) {
      throw new StateError('conflict', 'Renewal Account differs from its admitted source row.');
    }
    const account = followup ? await owner.session.views.final.get('success.Account' as ModelName, root.parent.id) : root; healthy();
    if (account === null || account.archivedAt !== null || account.parent?.model !== 'customer.Customer' ||
        account.data['active'] !== true || BigInt(account.version) !== accountRevision) {
      throw new StateError('conflict', 'FollowUp Account differs from its admitted revision and lifetime.');
    }
    const location = decodeValue('rent_catalog.Location', account.data['location']) as { readonly id: string };
    const permitted = new Set(['success.FollowUp', 'success.Account', 'customer.Customer', 'rent_catalog.Location', 'employee.Employee']);
    const key = (model: string, id: string) => `${model}\0${id}`;
    const rows = new Map<string, StoredRow>([[key(rootModel, root.id), root], [key('success.Account', account.id), account]]);
    const read = async (model: ModelName, id: RecordId): Promise<StoredRow | null> => {
      healthy();
      if (!permitted.has(model) ||
          model === 'success.FollowUp' && (!followup || id !== root.id) ||
          model === 'success.Account' && id !== account.id ||
          model === 'customer.Customer' && id !== account.parent?.id ||
          model === 'rent_catalog.Location' && id !== location?.id ||
          model === 'employee.Employee' && !rows.has(key(model, id))) {
        return invalid('renewal decision read differs from its checked owner path.');
      }
      const cached = rows.get(key(model, id));
      if (cached !== undefined) return cached;
      const row = await owner.session!.views.final.get(model, id); healthy();
      if (row !== null && (row.archivedAt !== null ||
          model === 'success.FollowUp' && (!followup || row.id !== root.id) ||
          model === 'success.Account' && row.id !== account.id ||
          model === 'customer.Customer' && row.id !== account.parent?.id ||
          model === 'rent_catalog.Location' && row.id !== location?.id)) {
        throw new StateError('forbidden', 'Renewal decision parent or target lifetime is unavailable.');
      }
      if (row !== null) rows.set(key(model, id), row);
      return row;
    };
    const policyDomains = ownerPolicyDomains(owner, healthy);
    let queried = false, observedDomain: readonly string[] | null = null;
    const query = async (model: ModelName, parent?: Readonly<{ model: ModelName; id: RecordId }>) => {
      healthy();
      if (queried || model !== 'employee.Employee' || parent !== undefined) {
        return invalid('renewal decision permits only its single complete Employee domain.');
      }
      queried = true;
      const domain = await policyDomains.capture(model);
      healthy();
      for (const row of domain) rows.set(key(model, row.id), row);
      return domain;
    };
    const observer: ScenarioReceiptRequireObserver = Object.freeze({
      field: (model: string, projected: StoredRow | ProjectedRecord, field: string) => {
        healthy();
        const row = rows.get(key(model, projected.id));
        if (row === undefined || row.version !== projected.version ||
            !state.bound.artifactModels.has(model as ModelName) ||
            !['parent', 'id', 'version', 'created', 'updated', 'createdBy', 'updatedBy', 'archivedAt'].includes(field) &&
              !state.bound.artifactModels.get(model as ModelName)!.fields.some(entry => entry.name === field)) {
          return invalid('renewal decision field lacks its actual declared owner row.');
        }
      },
      query: (model: string, records: readonly ProjectedRecord[], id?: string,
        parent?: Readonly<{ model: string; id: string }>) => {
        healthy();
        if (!queried || observedDomain !== null || model !== 'employee.Employee' ||
            id !== undefined || parent !== undefined || records.some(row =>
              rows.get(key(model, row.id))?.version !== row.version)) {
          return invalid('renewal decision query lacks its complete Employee domain.');
        }
        observedDomain = Object.freeze(records.map(row => row.id));
      },
    });
    const memberships = scenarioReceiptMemberships(call, store);
    const actorUserId = call.context.actor?.userId ?? null, teamId = call.context.team?.teamId ?? null;
    const membership = actorUserId === null || teamId === null ? null : await memberships.findMembership(teamId, actorUserId);
    healthy();
    const context: ByContext = { actorUserId, teamId, membership, memberships };
    let answer: boolean | undefined;
    let roleContext: ByContext | null = null, roleUses = 0;
    const expectedManager = decodeValue('user', root.data[followup ? 'assignee' : 'manager']) as { readonly kind: string; readonly id: string };
    const role = async (name: string, subject: UserRef): Promise<boolean> => {
      healthy();
      if (roleContext === null || owner.activeEventDecision?.site !== site ||
          name !== 'success.account_manager' || !isUserRef(subject) ||
          !isUserRef(expectedManager) || subject.id !== expectedManager.id || ++roleUses !== 1) {
        return invalid('renewal decision role differs from the actual Account manager.');
      }
      const result = await hasRole(roleContext, name, subject.id);
      healthy(); return result;
    };
    const authority = await observeRowGrantAuthority(context, async observed => {
      if (answer !== undefined) return answer;
      if (observed.actorUserId !== context.actorUserId || observed.teamId !== context.teamId) {
        return invalid('renewal decision Identity differs from its admitted source.');
      }
      const active = Object.freeze({ call, decision, site });
      owner.activeEventDecision = active; roleContext = observed;
      try { answer = await input.evaluate(Object.freeze({ root, read, query, observer, role })); }
      finally { roleContext = null; owner.activeEventDecision = null; }
      if (typeof answer !== 'boolean') return invalid('renewal decision original source must return Bool.');
      healthy(); return answer;
    });
    await authority.revalidate(); healthy();
    if (queried !== (observedDomain !== null)) return invalid('renewal Employee observation was omitted.');
    owner.callGuards.push(Object.freeze({ name: occurrence, evaluate: async () => {
      const final = owner.finalized;
      if (final === null || owner.capture.poisoned) return invalid('renewal decision needs actual finalized owner effects.');
      const finalHealthy = () => {
        if (owner.finalized !== final || owner.capture.poisoned) return invalid('renewal decision final owner changed.');
      };
      await authority.revalidate(); finalHealthy();
      if (observedDomain !== null) {
        const retainedDomain = await policyDomains.retained(finalHealthy)('employee.Employee' as ModelName);
        if (stableStringify(retainedDomain.map(row => row.id)) !== stableStringify(observedDomain)) {
          throw new StateError('conflict', 'Renewal Employee owner domain changed before commit.');
        }
      }
      const retained = successNoticeOwnWrite(call, owner, root, account, workRevision, accountRevision, final.writes, finalHealthy);
      if (authority.value) {
        if (!retained || owner.stage !== 1 || owner.framework?.ordinal !== 1 ||
            owner.framework.queued.size !== 1 || owner.framework.skipped.size !== 0) {
          throw new StateError('forbidden', 'Renewal decision lost its exact Notice and queued Mail.');
        }
      } else if (decision === 'if' && (owner.stage !== 0 || final.writes.length !== 0 ||
          owner.framework?.queued.size !== 0 || owner.framework.skipped.size !== 0)) {
        throw new StateError('forbidden', 'False renewal IF cannot stage a SEND or SET.');
      }
      await authority.revalidate(); finalHealthy();
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Renewal decision moved beyond its admitted revision.');
      return true;
    } }));
    return authority.value;
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
  finally { if (acquired) { state.pending--; owner!.busy = false; } }
}

/** The paid-term callback is one source-stamped, pre-write owner decision.
 * It observes the current admitted Membership/Capture and complete hidden
 * helper domains, then records the exact selected Renewal for the void effect
 * gate. Nothing in this frame grants a viewer read or an outward result. */
export async function executeScenarioReceiptTermDecision(call: AdmittedCall, store: StoragePort, input: {
  readonly original: TermDecisionPlan;
  readonly checked: TermDecisionPlan;
  readonly evaluate: (frame: {
    readonly membership: StoredRow;
    readonly capture: StoredRow | null;
    readonly cycle: bigint;
    readonly read: (model: ModelName, id: RecordId) => Promise<StoredRow | null>;
    readonly query: (model: ModelName, parent?: Readonly<{ model: ModelName; id: RecordId }>) => Promise<readonly StoredRow[]>;
    readonly observer: ScenarioReceiptRequireObserver;
  }) => Promise<StoredRow | null>;
}): Promise<StoredRow | null> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  let acquired = false;
  try {
    const profile = state.bound.termDecision;
    if (profile === undefined || owner === undefined || owner.session === null ||
        owner.stage !== 0 || owner.busy || state.pending !== 0 || state.returnId !== null ||
        owner.executingCall !== call || state.termDecision !== undefined ||
        owner.callGuards.length >= MAX_ITEMS || typeof input.evaluate !== 'function') {
      return invalid('term decision needs its one active pre-write owner stage.');
    }
    const original = checkTermDecisionPlan(dataCopy(input.original), state.bound.plan.source);
    const checked = checkTermDecisionPlan(dataCopy(input.checked), state.bound.plan.source);
    if (stableStringify(original) !== stableStringify(checked) ||
        stableStringify(original) !== stableStringify(profile)) {
      return invalid('term decision differs from its independently checked source.');
    }
    const membershipRefs = call.recordRefs.filter(ref => ref.param === 'membership' &&
      ref.model === 'member_terms.Membership');
    const captureRefs = call.recordRefs.filter(ref => ref.param === 'capture' &&
      ref.model === 'sales_attribution.Capture');
    const membershipRef = membershipRefs[0], captureRef = captureRefs[0];
    const admittedCapture = Object.hasOwn(call.inputs, 'capture')
      ? admittedInputWire(call.inputs, 'capture') : null;
    const captureValue = admittedCapture === null ? null :
      decodeValue('sales_attribution.Capture', admittedCapture) as { readonly id: string };
    const cycle = decodeValue('int', admittedInputWire(call.inputs, 'cycle')) as bigint;
    if (membershipRefs.length !== 1 || membershipRef === undefined ||
        membershipRef.expectedVersion === null || membershipRef.row.version !== membershipRef.expectedVersion ||
        membershipRef.id !== membershipRef.row.id ||
        (decodeValue('member_terms.Membership', admittedInputWire(call.inputs, 'membership')) as { readonly id: string }).id !== membershipRef.id ||
        (captureValue === null ? captureRefs.length !== 0 :
          captureRefs.length !== 1 || captureRef?.id !== captureValue.id ||
          captureRef.expectedVersion === null || captureRef.row.version !== captureRef.expectedVersion ||
          captureRef.id !== captureRef.row.id)) {
      return invalid('term decision needs its exact admitted versioned Membership and optional Capture.');
    }
    owner.busy = true; state.pending++; acquired = true;
    const healthy = () => {
      capture(call, store); ownerHealthy(owner);
      if (owner.stage !== 0 || owner.executingCall !== call || !owner.busy ||
          state.pending !== 1 || state.returnId !== null) {
        return invalid('term decision crossed its original pre-write owner stage.');
      }
    };
    const key = (model: string, id: string) => `${model}\0${id}`;
    const rows = new Map<string, StoredRow>();
    const membership = await owner.session.views.final.get('member_terms.Membership' as ModelName, membershipRef.id); healthy();
    if (membership === null || membership.archivedAt !== null ||
        stableStringify(membership) !== stableStringify(membershipRef.row) ||
        membership.parent?.model !== 'customer.Customer') {
      throw new StateError('conflict', 'Term Membership differs from its admitted row.');
    }
    rows.set(key('member_terms.Membership', membership.id), membership);
    const captureRow = captureRef === undefined ? null :
      await owner.session.views.final.get('sales_attribution.Capture' as ModelName, captureRef.id); healthy();
    if (captureRef !== undefined && (captureRow === null || captureRow.archivedAt !== null ||
        stableStringify(captureRow) !== stableStringify(captureRef.row))) {
      throw new StateError('conflict', 'Term Capture differs from its admitted row.');
    }
    if (captureRow !== null) rows.set(key('sales_attribution.Capture', captureRow.id), captureRow);
    const referenceId = (type: string, wire: unknown): string | null => {
      if (wire === null || wire === undefined) return null;
      return (decodeValue(type, wire) as { readonly id: string }).id;
    };
    const linkAllowed = (model: ModelName, id: RecordId): boolean => {
      if (model === 'member_terms.Membership') return id === membership.id;
      if (model === 'customer.Customer') return id === membership.parent?.id ||
        [...rows.values()].some(row => rows.get(key('sales_attribution.Capture', row.id)) === row &&
          row.parent?.model === model && row.parent.id === id);
      if (model === 'member_plans.Plan') return id === referenceId('member_plans.Plan', membership.data['plan']);
      if (model === 'sales_attribution.Capture') return rows.has(key(model, id));
      if (model === 'refer.Advocate') return [...rows.values()].some(row =>
        row.parent?.model === 'customer.Customer' && rows.get(key('sales_attribution.Capture', row.id)) === row &&
        referenceId('refer.Advocate?', row.data['advocate']) === id);
      if (model === 'affiliate.Partner') return [...rows.values()].some(row =>
        rows.get(key('sales_attribution.Capture', row.id)) === row &&
        referenceId('affiliate.Partner?', row.data['partner']) === id);
      if (model === 'refer.Program') return [...rows.values()].some(row =>
        rows.get(key('refer.Advocate', row.id)) === row && row.parent?.id === id);
      if (model === 'rent_catalog.Location') {
        const plan = rows.get(key('member_plans.Plan', referenceId('member_plans.Plan', membership.data['plan']) ?? ''));
        const locations = plan === undefined ? [] : decodeValue('rent_catalog.Location[]', plan.data['locations']) as readonly { readonly id: string }[];
        return locations.some(location => location.id === id);
      }
      return rows.has(key(model, id));
    };
    const read = async (model: ModelName, id: RecordId): Promise<StoredRow | null> => {
      healthy();
      if (!linkAllowed(model, id)) return invalid('term decision read differs from its checked reference path.');
      const existing = rows.get(key(model, id));
      if (existing !== undefined) return existing;
      const row = await owner.session!.views.final.get(model, id); healthy();
      if (row !== null) {
        if (row.archivedAt !== null ||
            model === 'refer.Advocate' && row.parent?.model !== 'refer.Program' ||
            model === 'sales_attribution.Capture' && row.parent?.model !== 'customer.Customer') {
          throw new StateError('forbidden', 'Term decision reference lifetime is unavailable.');
        }
        rows.set(key(model, id), row);
      }
      return row;
    };
    type Domain = { readonly model: ModelName; readonly parent?: Readonly<{ model: ModelName; id: RecordId }>;
      readonly rows: readonly StoredRow[] };
    const domains: Domain[] = [];
    let phase: 'header' | 'capture' | 'renewal' = 'header';
    let captureQueries = 0, renewalQueries = 0, observedQueries = 0, companyQueries = 0;
    const query = async (model: ModelName,
      parent?: Readonly<{ model: ModelName; id: RecordId }>): Promise<readonly StoredRow[]> => {
      healthy();
      const customer = { model: 'customer.Customer' as ModelName, id: membership.parent!.id };
      const memberParent = { model: 'member_terms.Membership' as ModelName, id: membership.id };
      const sameParent = (expected: typeof customer | undefined) => expected === undefined ? parent === undefined :
        parent?.model === expected.model && parent.id === expected.id;
      if (domains.length >= MAX_ITEMS || (
          model === 'employee.Employee' ? phase !== 'header' || !sameParent(undefined) :
          model === 'customer.CompanyRole' ? phase !== 'header' || !sameParent(customer) || companyQueries++ !== 0 :
          model === 'sales_attribution.Capture' ? captureRow === null || phase === 'renewal' ||
            !sameParent(customer) || captureQueries++ !== 0 :
          model === 'member_terms.Renewal' ? !sameParent(memberParent) || renewalQueries++ !== 0 : true)) {
        return invalid('term decision query differs from its checked owner collection and source order.');
      }
      if (model === 'sales_attribution.Capture') phase = 'capture';
      if (model === 'member_terms.Renewal') phase = 'renewal';
      const found = await owner.session!.views.final.query({ model, authority: 'owner', archived: 'exclude',
        order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows,
        ...(parent === undefined ? {} : { parent }) });
      healthy();
      for (const row of found) {
        if (row.archivedAt !== null || (parent === undefined ? row.parent !== null :
            row.parent?.model !== parent.model || row.parent.id !== parent.id)) {
          return invalid('term decision query returned a foreign or archived owner row.');
        }
        rows.set(key(model, row.id), row);
      }
      const domain = Object.freeze([...found]);
      domains.push({ model, ...(parent === undefined ? {} : { parent }), rows: domain });
      return domain;
    };
    const observer: ScenarioReceiptRequireObserver = Object.freeze({
      field: (model: string, projected: StoredRow | ProjectedRecord, field: string) => {
        healthy();
        const source = rows.get(key(model, projected.id));
        if (source === undefined || source.version !== projected.version ||
            !state.bound.artifactModels.has(model as ModelName) ||
            !['parent', 'id', 'version', 'created', 'updated', 'createdBy', 'updatedBy', 'archivedAt'].includes(field) &&
              !state.bound.artifactModels.get(model as ModelName)!.fields.some(entry => entry.name === field)) {
          return invalid('term decision field lacks its actual owner row and declaration.');
        }
      },
      query: (model: string, records: readonly ProjectedRecord[], id?: string,
        parent?: Readonly<{ model: string; id: string }>) => {
        healthy();
        const domain = domains[observedQueries++];
        if (id !== undefined || domain?.model !== model ||
            stableStringify(domain?.parent ?? null) !== stableStringify(parent ?? null) ||
            stableStringify(domain?.rows.map(row => [row.id, row.version])) !==
              stableStringify(records.map(row => [row.id, row.version]))) {
          return invalid('term decision query lacks its complete original owner domain.');
        }
      },
    });
    const memberships = scenarioReceiptMemberships(call, store);
    const actorUserId = call.context.actor?.userId ?? null, teamId = call.context.team?.teamId ?? null;
    const identity = actorUserId === null || teamId === null ? null : await memberships.findMembership(teamId, actorUserId); healthy();
    const context: ByContext = { actorUserId, teamId, membership: identity, memberships };
    let answer: StoredRow | null | undefined;
    const authority = await observeRowGrantAuthority(context, async observed => {
      if (answer !== undefined) return answer;
      if (observed.actorUserId !== context.actorUserId || observed.teamId !== context.teamId) {
        return invalid('term decision Identity differs from its admitted actor.');
      }
      owner.activeTermDecision = Object.freeze({ call, site: profile.membershipSite });
      try { answer = await input.evaluate(Object.freeze({ membership, capture: captureRow, cycle, read, query, observer })); }
      finally { owner.activeTermDecision = null; }
      if (answer !== null && (typeof answer !== 'object' || answer.archivedAt !== null ||
          rows.get(key('member_terms.Renewal', answer.id)) !== answer)) {
        return invalid('term decision returned a foreign selected Renewal.');
      }
      healthy(); return answer;
    });
    await authority.revalidate(); healthy();
    const selected = authority.value;
    const expected = (domains.find(domain => domain.model === 'member_terms.Renewal')?.rows ?? [])
      .filter(row => decodeValue('int', row.data['cycle']) === cycle)
      .sort((left, right) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0)[0] ?? null;
    if (renewalQueries !== 1 || captureQueries !== (captureRow === null ? 0 : 1) ||
        observedQueries !== domains.length || selected !== expected ||
        selected !== null && stableStringify(selected.data['capture'] ?? null) !==
          stableStringify(captureRow === null ? null : { id: captureRow.id })) {
      return invalid('term decision lost its optional Capture and mandatory first Renewal selection.');
    }
    state.termDecision = { membership, capture: captureRow, previous: selected, cycle };
    owner.callGuards.push(Object.freeze({ name: `term-decision:${profile.sites.renewalFirst.id}`, evaluate: async () => {
      if (owner.finalized === null || owner.capture.poisoned) return invalid('term decision needs actual final owner effects.');
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Term decision moved before outer commit.');
      for (const [identity, row] of rows) {
        const separator = identity.indexOf('\0');
        const current = await store.cohortLoad({ model: identity.slice(0, separator) as ModelName,
          id: identity.slice(separator + 1) as RecordId, expectedRevision: call.revision });
        if (stableStringify(current) !== stableStringify(row)) {
          throw new StateError('forbidden', 'Term decision referenced row changed before commit.');
        }
      }
      for (const domain of domains) {
        const current = await store.query({ model: domain.model, authority: 'owner', archived: 'exclude',
          order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows,
          ...(domain.parent === undefined ? {} : { parent: domain.parent }) });
        if (stableStringify(current) !== stableStringify(domain.rows)) {
          throw new StateError('forbidden', 'Term decision owner query domain changed before commit.');
        }
      }
      await authority.revalidate();
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Term decision moved beyond outer commit.');
      return true;
    } }));
    return selected;
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
  finally { if (acquired) { state.pending--; owner!.busy = false; } }
}

/** A source-stamped Leave request runs once over the current owner snapshot.
 * Its original callback may stage Request and Portion rows in order; the
 * owner session remains serial and no effect leaves the atomic invoke before
 * this decision, all complete collection domains and Identity revalidate. */
export async function executeScenarioReceiptLeaveRequestDecision(call: AdmittedCall, store: StoragePort, input: {
  readonly original: LeaveRequestDecisionPlan;
  readonly checked: LeaveRequestDecisionPlan;
  readonly evaluate: (frame: {
    readonly calendar: StoredRow;
    readonly employee: StoredRow;
    readonly query: (model: ModelName, parent?: Readonly<{ model: ModelName; id: RecordId }>) => Promise<readonly StoredRow[]>;
    readonly role: (role: string, subject: UserRef) => Promise<boolean>;
  }) => Promise<unknown>;
}): Promise<void> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  try {
    const profile = state.bound.leaveRequestDecision;
    if (profile === undefined || owner === undefined || owner.session === null || owner.stage !== 0 ||
        owner.busy || owner.activeLeaveDecision !== null || state.pending !== 0 || state.returnId !== null ||
        state.leaveRequestDecision !== undefined || owner.executingCall !== call ||
        owner.callGuards.length >= MAX_ITEMS || typeof input.evaluate !== 'function') {
      return invalid('leave request needs its unique active initial owner stage.');
    }
    const original = checkLeaveRequestDecisionPlan(dataCopy(input.original), state.bound.plan.source);
    const checked = checkLeaveRequestDecisionPlan(dataCopy(input.checked), state.bound.plan.source);
    if (stableStringify(original) !== stableStringify(checked) ||
        stableStringify(original) !== stableStringify(profile)) {
      return invalid('leave request differs from its independently checked source.');
    }
    const refs = call.recordRefs.filter(ref => ref.param === 'calendar' && ref.model === 'leave.Calendar');
    const ref = refs[0];
    const wire = decodeValue('leave.Calendar', admittedInputWire(call.inputs, 'calendar')) as { readonly id: string };
    const from = decodeValue('date', admittedInputWire(call.inputs, 'from')) as DateValue;
    const until = decodeValue('date', admittedInputWire(call.inputs, 'until')) as DateValue;
    const bucket = decodeValue('text', admittedInputWire(call.inputs, 'bucket')) as string;
    const reviewer = decodeValue('user', admittedInputWire(call.inputs, 'reviewer')) as UserRef;
    if (refs.length !== 1 || ref === undefined || ref.id !== wire.id ||
        ref.expectedVersion === null || ref.row.version !== ref.expectedVersion ||
        !isUserRef(reviewer) || compareDate(from, until) > 0) {
      return invalid('leave request needs its exact admitted Calendar, dates and reviewer.');
    }
    const calendar = await ownerOperation(owner, () => owner.session!.views.final.get('leave.Calendar' as ModelName, ref.id));
    if (calendar === null || calendar.archivedAt !== null ||
        stableStringify(calendar) !== stableStringify(ref.row) ||
        calendar.parent?.model !== 'employee.Employee') {
      throw new StateError('conflict', 'Leave Calendar differs from its admitted row.');
    }
    const employee = await ownerOperation(owner, () => owner.session!.views.final.get('employee.Employee' as ModelName, calendar.parent!.id));
    if (employee === null || employee.archivedAt !== null || employee.parent !== null) {
      throw new StateError('forbidden', 'Leave Calendar lacks its current Employee owner.');
    }
    const rowKey = (model: string, id: string) => `${model}\0${id}`;
    const rows = new Map<string, StoredRow>([[rowKey('leave.Calendar', calendar.id), calendar],
      [rowKey('employee.Employee', employee.id), employee]]);
    type Domain = { readonly model: ModelName; readonly parent?: Readonly<{ model: ModelName; id: RecordId }>;
      readonly rows: readonly StoredRow[] };
    const domains = new Map<string, Domain>();
    const lease = { call, profile, staged: [] as string[] };
    const healthy = () => {
      capture(call, store); ownerHealthy(owner);
      if (owner.executingCall !== call || owner.activeLeaveDecision !== lease || owner.busy ||
          state.pending !== 0 || state.returnId !== null) {
        return invalid('leave request crossed its original serial owner decision.');
      }
    };
    const phase: { value: 'employee' | 'request' | 'day-existence' | 'category' | 'selected' | 'year' } = { value: 'employee' };
    let dayQueries = 0, allowanceQueries = 0;
    const query = async (model: ModelName,
      parent?: Readonly<{ model: ModelName; id: RecordId }>): Promise<readonly StoredRow[]> => {
      healthy();
      const calendarParent = { model: 'leave.Calendar' as ModelName, id: calendar.id };
      const employeeParent = { model: 'employee.Employee' as ModelName, id: employee.id };
      const expectedParent = model === 'employee.Employee' ? undefined :
        model === 'leave.Allowance' ? employeeParent : calendarParent;
      if (expectedParent === undefined ? parent !== undefined :
          parent?.model !== expectedParent.model || parent.id !== expectedParent.id) {
        return invalid('leave request query lacks its actual checked owner parent.');
      }
      if (phase.value === 'employee' && model === 'employee.Employee') phase.value = 'request';
      else if (phase.value === 'request' && model === 'leave.Request') phase.value = 'day-existence';
      else if (phase.value === 'day-existence' && model === 'leave.Day' && ++dayQueries <= 3660) { /* bounded original ALL */ }
      else if (phase.value === 'day-existence' && model === 'leave.Category' && dayQueries > 0) phase.value = 'selected';
      else if (phase.value === 'selected' && model === 'leave.Day') phase.value = 'year';
      else if (phase.value === 'year' && model === 'leave.Allowance' && owner.stage === allowanceQueries + 1 &&
          ++allowanceQueries <= 10) { /* one occurrence per selected year */ }
      else return invalid('leave request query differs from its original source order or bound.');
      if (model !== 'leave.Allowance' && owner.stage !== 0) {
        return invalid('leave request pre-write collection crossed a staged effect.');
      }
      const identity = JSON.stringify([model, parent ?? null]);
      let domain = domains.get(identity);
      if (domain === undefined) {
        const found = await ownerOperation(owner, () => owner.session!.views.final.query({ model, authority: 'owner',
          archived: 'exclude', order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows,
          ...(parent === undefined ? {} : { parent }) }));
        if (found.length > 4_000) {
          return invalid('leave request owner collection exceeds its complete domain bound.');
        }
        for (const row of found) {
          if (row.archivedAt !== null || (parent === undefined ? row.parent !== null :
              row.parent?.model !== parent.model || row.parent.id !== parent.id)) {
            return invalid('leave request collection contains a foreign or archived owner row.');
          }
          rows.set(rowKey(model, row.id), row);
        }
        domain = { model, ...(parent === undefined ? {} : { parent }), rows: Object.freeze([...found]) };
        domains.set(identity, domain);
      }
      healthy(); return domain.rows;
    };
    const memberships = scenarioReceiptMemberships(call, store);
    const actorUserId = call.context.actor?.userId ?? null, teamId = call.context.team?.teamId ?? null;
    const membership = actorUserId === null || teamId === null ? null : await memberships.findMembership(teamId, actorUserId);
    const context: ByContext = { actorUserId, teamId, membership, memberships };
    let roleContext: ByContext | null = null, roleUses = 0;
    const role = async (name: string, subject: UserRef): Promise<boolean> => {
      healthy();
      if (roleContext === null || name !== 'leave.leave_reviewer' || !isUserRef(subject) ||
          subject.id !== reviewer.id || ++roleUses !== 1 || owner.stage !== 0) {
        return invalid('leave request role differs from its exact checked reviewer.');
      }
      const answer = await hasRole(roleContext, name, subject.id);
      healthy(); return answer;
    };
    let evaluated = false;
    const authority = await observeRowGrantAuthority(context, async observed => {
      if (evaluated) return true;
      if (observed.actorUserId !== actorUserId || observed.teamId !== teamId) {
        return invalid('leave request Identity differs from its admitted actor.');
      }
      evaluated = true; roleContext = observed; owner.activeLeaveDecision = lease;
      try {
        const answer = await input.evaluate(Object.freeze({ calendar, employee, query, role }));
        healthy();
        if (answer !== undefined) return invalid('leave request body must complete its original void path.');
      } finally { owner.activeLeaveDecision = null; roleContext = null; }
      return true;
    });
    if (!authority.value || phase.value !== 'year' || roleUses !== 1 ||
        dayQueries < 1 || dayQueries > 3660) {
      return invalid('leave request omitted an original guard or collection stage.');
    }
    await authority.revalidate();
    const category = domains.get(JSON.stringify(['leave.Category', { model: 'leave.Calendar', id: calendar.id }]))?.rows ?? [];
    const policy = category.find(row => decodeValue('text', row.data['name']) === bucket);
    const dayDomain = domains.get(JSON.stringify(['leave.Day', { model: 'leave.Calendar', id: calendar.id }]))?.rows ?? [];
    const selectedDays = dayDomain.filter(row => {
      const day = decodeValue('date', row.data['date']) as DateValue;
      return compareDate(from, day) <= 0 && compareDate(day, until) <= 0 &&
        decodeValue('bool', row.data['working']) === true;
    });
    if (policy === undefined || selectedDays.length === 0) {
      return invalid('leave request lost its selected Category or working Days.');
    }
    const groups = new Map<string, StoredRow[]>();
    for (const day of selectedDays) {
      const year = date_year(decodeValue('date', day.data['date']) as DateValue).toString();
      const group = groups.get(year) ?? [];
      group.push(day); groups.set(year, group);
    }
    if (groups.size === 0 || groups.size > 10 || allowanceQueries !== groups.size ||
        lease.staged.length !== 1 + groups.size || owner.stage !== lease.staged.length) {
      return invalid('leave request lost its bounded year and Portion source order.');
    }
    const allowanceBucket = decodeValue('text?', policy.data['allowance_bucket'] ?? null) as string | null;
    const allowanceDomain = domains.get(JSON.stringify(['leave.Allowance', { model: 'employee.Employee', id: employee.id }]))?.rows ?? [];
    const years = [...groups].map(([year, days]) => ({ year: BigInt(year), days: Object.freeze([...days]),
      allowance: allowanceDomain.find(row => decodeValue('int', row.data['year']) === BigInt(year) &&
        decodeValue('text', row.data['bucket']) === allowanceBucket) ?? null }));
    if (allowanceBucket !== null && years.some(year => year.allowance === null)) {
      return invalid('leave request lost a required year allowance.');
    }
    state.leaveRequestDecision = { calendar, employee, policy, selectedDays: Object.freeze(selectedDays),
      years: Object.freeze(years), requestId: lease.staged[0]!, portionIds: Object.freeze(lease.staged.slice(1)) };
    owner.callGuards.push(Object.freeze({ name: `leave-request:${profile.sites.yearLoop.id}`, evaluate: async () => {
      if (owner.finalized === null || owner.capture.poisoned || owner.activeLeaveDecision !== null) {
        return invalid('leave request needs its actual finalized serial owner effects.');
      }
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Leave request moved before outer commit.');
      for (const [identity, row] of rows) {
        const separator = identity.indexOf('\0');
        const current = await store.cohortLoad({ model: identity.slice(0, separator) as ModelName,
          id: identity.slice(separator + 1) as RecordId, expectedRevision: call.revision });
        if (stableStringify(current) !== stableStringify(row)) {
          throw new StateError('forbidden', 'Leave request owner row changed before commit.');
        }
      }
      for (const domain of domains.values()) {
        const current = await store.query({ model: domain.model, authority: 'owner', archived: 'exclude',
          order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows,
          ...(domain.parent === undefined ? {} : { parent: domain.parent }) });
        if (current.length > 4_000) {
          throw new StateError('forbidden', 'Leave request owner collection exceeded its complete domain bound before commit.');
        }
        if (stableStringify(current) !== stableStringify(domain.rows)) {
          throw new StateError('forbidden', 'Leave request owner collection changed before commit.');
        }
      }
      await authority.revalidate();
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Leave request moved beyond outer commit.');
      return true;
    } }));
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
}

/** The original Leave approval body is one serial owner decision. Its global
 * allowance aggregate is narrowed only by the actual source-issued Allowance
 * identity; every matching Portion and its Request parent remains observed. */
export async function executeScenarioReceiptLeaveDecideDecision(call: AdmittedCall, store: StoragePort, input: {
  readonly original: LeaveDecideDecisionPlan;
  readonly checked: LeaveDecideDecisionPlan;
  readonly evaluate: (frame: {
    readonly request: StoredRow;
    readonly calendar: StoredRow;
    readonly employee: StoredRow;
    readonly read: (model: ModelName, id: RecordId) => StoredRow | null;
    readonly query: (model: ModelName, parent?: Readonly<{ model: ModelName; id: RecordId }>) => Promise<readonly StoredRow[]>;
    readonly withAllowance: (allowance: StoredRow, calculate: () => Promise<unknown>) => Promise<unknown>;
  }) => Promise<unknown>;
}): Promise<void> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  try {
    const profile = state.bound.leaveDecideDecision;
    if (profile === undefined || owner === undefined || owner.session === null || owner.stage !== 0 ||
        owner.busy || owner.activeLeaveDecideDecision !== null || state.pending !== 0 || state.returnId !== null ||
        state.leaveDecideDecision !== undefined || owner.executingCall !== call ||
        owner.callGuards.length >= MAX_ITEMS || typeof input.evaluate !== 'function') {
      return invalid('leave decision needs its unique active initial owner stage.');
    }
    const original = checkLeaveDecideDecisionPlan(dataCopy(input.original), state.bound.plan.source);
    const checked = checkLeaveDecideDecisionPlan(dataCopy(input.checked), state.bound.plan.source);
    if (stableStringify(original) !== stableStringify(checked) ||
        stableStringify(original) !== stableStringify(profile)) {
      return invalid('leave decision differs from its independently checked source.');
    }
    const refs = call.recordRefs.filter(ref => ref.param === 'request' && ref.model === 'leave.Request');
    const ref = refs[0];
    const wire = decodeValue('leave.Request', admittedInputWire(call.inputs, 'request')) as { readonly id: string };
    const approve = decodeValue('bool', admittedInputWire(call.inputs, 'approve')) as boolean;
    const reason = decodeValue('text', admittedInputWire(call.inputs, 'reason')) as string;
    if (refs.length !== 1 || ref === undefined || ref.id !== wire.id ||
        ref.expectedVersion === null || ref.row.version !== ref.expectedVersion ||
        typeof approve !== 'boolean' || typeof reason !== 'string') {
      return invalid('leave decision needs its exact admitted Request, Bool and reason.');
    }
    const load = async (model: ModelName, id: RecordId): Promise<StoredRow | null> =>
      ownerOperation(owner, () => owner.session!.views.final.get(model, id));
    const request = await load('leave.Request' as ModelName, ref.id);
    if (request === null || request.archivedAt !== null ||
        stableStringify(request) !== stableStringify(ref.row) || request.parent?.model !== 'leave.Calendar') {
      throw new StateError('conflict', 'Leave decision Request differs from its admitted row.');
    }
    const calendar = await load('leave.Calendar' as ModelName, request.parent.id);
    if (calendar === null || calendar.archivedAt !== null || calendar.parent?.model !== 'employee.Employee') {
      throw new StateError('forbidden', 'Leave decision lacks its current Calendar.');
    }
    const employee = await load('employee.Employee' as ModelName, calendar.parent.id);
    if (employee === null || employee.archivedAt !== null || employee.parent !== null) {
      throw new StateError('forbidden', 'Leave decision lacks its current Employee owner.');
    }
    const key = (model: string, id: string) => `${model}\0${id}`;
    const rows = new Map<string, StoredRow>([[key('leave.Request', request.id), request],
      [key('leave.Calendar', calendar.id), calendar], [key('employee.Employee', employee.id), employee]]);
    type Domain = { readonly model: ModelName; readonly parent?: Readonly<{ model: ModelName; id: RecordId }>;
      readonly allowanceId?: RecordId; readonly rows: readonly StoredRow[] };
    const domains = new Map<string, Domain>();
    const lease = { call, profile, requestId: request.id, approve, staged: 0 };
    const healthy = () => {
      capture(call, store); ownerHealthy(owner);
      if (owner.executingCall !== call || owner.activeLeaveDecideDecision !== lease || owner.busy ||
          state.pending !== 0 || state.returnId !== null) {
        return invalid('leave decision crossed its original serial owner stage.');
      }
    };
    let portionQueries = 0, activeAllowance: StoredRow | null = null;
    const allowanceUses: StoredRow[] = [];
    const query = async (model: ModelName,
      parent?: Readonly<{ model: ModelName; id: RecordId }>): Promise<readonly StoredRow[]> => {
      healthy();
      // The header Employee scan runs inside its separately bound source
      // Require observer. This callback owns only the approval Portions.
      if (owner.stage !== 0 || model !== 'leave.Portion' || (activeAllowance === null ?
          !approve || parent?.model !== 'leave.Request' || parent.id !== request.id || portionQueries++ !== 0 :
          parent !== undefined || portionQueries !== 1)) {
        return invalid('leave decision collection differs from its exact source stage or parent.');
      }
      const allowanceId = activeAllowance?.id;
      const identity = JSON.stringify([model, parent ?? null, allowanceId ?? null]);
      let domain = domains.get(identity);
      if (domain === undefined) {
        const found = await ownerOperation(owner, () => owner.session!.views.final.query({ model,
          authority: 'owner', archived: 'exclude', order: [{ field: 'id', direction: 'asc' }],
          limit: owner.maxRows,
          ...(parent === undefined ? {} : { parent }),
          ...(allowanceId === undefined ? {} : { where: { op: 'eq' as const, field: 'allowance', value: { id: allowanceId } } }) }));
        if (found.length > 4_000) return invalid('leave decision collection exceeds its complete domain bound.');
        for (const row of found) {
          if (row.archivedAt !== null || (parent === undefined ? row.parent !== null && model === 'employee.Employee' :
              row.parent?.model !== parent.model || row.parent.id !== parent.id) ||
              allowanceId !== undefined &&
                (decodeValue('leave.Allowance?', row.data['allowance'] ?? null) as { readonly id: string } | null)?.id !== allowanceId) {
            return invalid('leave decision collection contains a foreign, archived or unselected owner row.');
          }
          rows.set(key(model, row.id), row);
          if (allowanceId !== undefined) {
            if (row.parent?.model !== 'leave.Request') return invalid('allowance Portion lost its Request parent.');
            const parentRow = await load('leave.Request' as ModelName, row.parent.id);
            if (parentRow === null || parentRow.archivedAt !== null) {
              throw new StateError('forbidden', 'Allowance Portion parent Request is unavailable.');
            }
            rows.set(key('leave.Request', parentRow.id), parentRow);
          }
        }
        domain = { model, ...(parent === undefined ? {} : { parent }),
          ...(allowanceId === undefined ? {} : { allowanceId }), rows: Object.freeze([...found]) };
        domains.set(identity, domain);
      }
      healthy(); return domain.rows;
    };
    const withAllowance = async (allowance: StoredRow, calculate: () => Promise<unknown>): Promise<unknown> => {
      healthy();
      if (!approve || owner.stage !== 0 || portionQueries !== 1 || activeAllowance !== null ||
          allowance.archivedAt !== null || allowance.parent?.model !== 'employee.Employee' ||
          typeof calculate !== 'function') return invalid('leave decision Allowance lacks its checked Portion occurrence.');
      const current = await load('leave.Allowance' as ModelName, allowance.id);
      if (current === null || stableStringify(current) !== stableStringify(allowance)) {
        throw new StateError('forbidden', 'Leave decision Allowance changed before its aggregate.');
      }
      rows.set(key('leave.Allowance', current.id), current);
      activeAllowance = current;
      try {
        const value = await calculate();
        healthy();
        const domain = domains.get(JSON.stringify(['leave.Portion', null, current.id]));
        if (domain === undefined) return invalid('leave decision omitted its exact Allowance Portion aggregate.');
        let used = 0n;
        for (const portion of domain.rows) {
          const parent = rows.get(key('leave.Request', portion.parent!.id));
          if (parent === undefined) return invalid('allowance aggregate lacks its current Request parent.');
          if (parent.data['state'] === 'approved') used += decodeValue('int', portion.data['days']) as bigint;
        }
        const expected = (decodeValue('int', current.data['days']) as bigint) - used;
        if ((decodeValue('int', encodeValue('int', value as bigint)) as bigint) !== expected) {
          return invalid('leave decision Allowance.remaining differs from its complete owner aggregate.');
        }
        allowanceUses.push(current);
        return value;
      } finally { activeAllowance = null; }
    };
    const memberships = scenarioReceiptMemberships(call, store);
    const actorUserId = call.context.actor?.userId ?? null, teamId = call.context.team?.teamId ?? null;
    const membership = actorUserId === null || teamId === null ? null : await memberships.findMembership(teamId, actorUserId);
    const context: ByContext = { actorUserId, teamId, membership, memberships };
    let evaluated = false;
    const authority = await observeRowGrantAuthority(context, async observed => {
      if (evaluated) return true;
      if (observed.actorUserId !== actorUserId || observed.teamId !== teamId) {
        return invalid('leave decision Identity differs from its admitted actor.');
      }
      evaluated = true; owner.activeLeaveDecideDecision = lease;
      try {
        const read = (model: ModelName, id: RecordId): StoredRow | null => {
          healthy(); return rows.get(key(model, id)) ?? null;
        };
        const answer = await input.evaluate(Object.freeze({ request, calendar, employee, read, query, withAllowance }));
        healthy();
        if (answer !== undefined) return invalid('leave decision body must complete its original void path.');
      } finally { owner.activeLeaveDecideDecision = null; }
      return true;
    });
    if (!authority.value ||
        (approve ? portionQueries !== 1 || lease.staged !== 2 || Number(owner.stage) !== 2 ||
          owner.framework?.ordinal !== 1 || owner.framework.skipped.size !== 0 || owner.framework.queued.size !== 1 :
          portionQueries !== 0 || allowanceUses.length !== 0 || lease.staged !== 1 || Number(owner.stage) !== 1 ||
          (owner.framework?.ordinal ?? 0) !== 0)) {
      return invalid('leave decision omitted its exact approval or rejection source effects.');
    }
    const portions = domains.get(JSON.stringify(['leave.Portion', { model: 'leave.Request', id: request.id }, null]))?.rows ?? [];
    if (approve) {
      const charged = portions.filter(row => row.data['allowance'] !== null && row.data['allowance'] !== undefined);
      if (charged.length !== allowanceUses.length) return invalid('leave decision missed a charged Portion aggregate.');
      const pending = new Map<string, bigint>();
      for (const portion of charged) {
        const id = (decodeValue('leave.Allowance', portion.data['allowance']) as { readonly id: string }).id;
        if (!allowanceUses.some(row => row.id === id)) return invalid('leave decision read a different Portion Allowance.');
        pending.set(id, (pending.get(id) ?? 0n) + (decodeValue('int', portion.data['days']) as bigint));
      }
      for (const [id, extra] of pending) {
        const allowance = rows.get(key('leave.Allowance', id))!;
        const domain = domains.get(JSON.stringify(['leave.Portion', null, id]));
        if (domain === undefined) return invalid('leave decision lost its shared Allowance domain.');
        let approved = 0n;
        for (const row of domain.rows) if (rows.get(key('leave.Request', row.parent!.id))?.data['state'] === 'approved') {
          approved += decodeValue('int', row.data['days']) as bigint;
        }
        if (approved + extra > (decodeValue('int', allowance.data['days']) as bigint)) {
          throw new StateError('rule_failed', 'Leave Allowance would be overdrawn.');
        }
      }
    }
    await authority.revalidate();
    state.leaveDecideDecision = { request, calendar, employee, approve, reason,
      reserveRevision: decodeValue('int', request.data['schedule_revision']) as bigint,
      portionRows: Object.freeze([...portions]), stageCount: lease.staged,
      allowanceRows: Object.freeze([...new Map(allowanceUses.map(row => [row.id, row])).values()]) };
    owner.callGuards.push(Object.freeze({ name: `leave-decide:${profile.sites.header.id}`, evaluate: async () => {
      if (owner.finalized === null || owner.capture.poisoned || owner.activeLeaveDecideDecision !== null) {
        return invalid('leave decision needs its actual finalized serial owner effects.');
      }
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Leave decision moved before outer commit.');
      for (const [identity, row] of rows) {
        const separator = identity.indexOf('\0');
        const current = await store.cohortLoad({ model: identity.slice(0, separator) as ModelName,
          id: identity.slice(separator + 1) as RecordId, expectedRevision: call.revision });
        if (stableStringify(current) !== stableStringify(row)) {
          throw new StateError('forbidden', 'Leave decision owner row changed before commit.');
        }
      }
      for (const domain of domains.values()) {
        const current = await store.query({ model: domain.model, authority: 'owner', archived: 'exclude',
          order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows,
          ...(domain.parent === undefined ? {} : { parent: domain.parent }),
          ...(domain.allowanceId === undefined ? {} :
            { where: { op: 'eq' as const, field: 'allowance', value: { id: domain.allowanceId } } }) });
        if (current.length > 4_000 || stableStringify(current) !== stableStringify(domain.rows)) {
          throw new StateError('forbidden', 'Leave decision owner collection changed before commit.');
        }
      }
      await authority.revalidate();
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Leave decision moved beyond outer commit.');
      return true;
    } }));
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
}

/** Execute a compiler-stamped finite owner decision with source-order SET,
 * child-domain reads and optional CREATE. No caller-supplied row/query claim
 * can substitute for the active mutation session's current owner views. */
export async function executeScenarioReceiptReferRejectDecision(call: AdmittedCall, store: StoragePort, input: {
  readonly original: ReferRejectDecisionPlan;
  readonly checked: ReferRejectDecisionPlan;
  readonly evaluate: (frame: {
    readonly evidence: StoredRow;
    readonly advocate: StoredRow;
    readonly program: StoredRow;
    readonly read: (model: ModelName, id: RecordId) => StoredRow | null;
    readonly query: (siteId: string, model: ModelName,
      parent?: Readonly<{ model: ModelName; id: RecordId }>) => Promise<readonly StoredRow[]>;
    readonly role: (role: string, subject: UserRef) => Promise<boolean>;
  }) => Promise<unknown>;
}): Promise<void> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  try {
    const profile = state.bound.referRejectDecision;
    if (profile === undefined || owner === undefined || owner.session === null || owner.stage !== 0 ||
        owner.busy || owner.activeOwnerDecision !== null || state.pending !== 0 || state.returnId !== null ||
        state.referRejectDecision !== undefined || owner.executingCall !== call ||
        owner.callGuards.length >= MAX_ITEMS || typeof input.evaluate !== 'function') {
      return invalid('referral rejection needs its unique active initial owner stage.');
    }
    const original = checkReferRejectDecisionPlan(dataCopy(input.original), state.bound.plan.source);
    const checked = checkReferRejectDecisionPlan(dataCopy(input.checked), state.bound.plan.source);
    if (stableStringify(original) !== stableStringify(checked) ||
        stableStringify(original) !== stableStringify(profile)) {
      return invalid('referral rejection differs from its independently checked source.');
    }
    const refs = call.recordRefs.filter(ref => ref.param === 'evidence' && ref.model === 'refer.SourceEvidence');
    const ref = refs[0];
    const wire = decodeValue('refer.SourceEvidence', admittedInputWire(call.inputs, 'evidence')) as { readonly id: string };
    const reason = decodeValue('text', admittedInputWire(call.inputs, 'reason')) as string;
    if (refs.length !== 1 || ref === undefined || ref.id !== wire.id ||
        ref.expectedVersion === null || ref.row.version !== ref.expectedVersion || typeof reason !== 'string') {
      return invalid('referral rejection needs its exact admitted Evidence and reason.');
    }
    const load = async (model: ModelName, id: RecordId): Promise<StoredRow | null> =>
      ownerOperation(owner, () => owner.session!.views.final.get(model, id));
    const evidence = await load('refer.SourceEvidence' as ModelName, ref.id);
    if (evidence === null || evidence.archivedAt !== null || evidence.parent !== null ||
        stableStringify(evidence) !== stableStringify(ref.row)) {
      throw new StateError('conflict', 'Referral Evidence differs from its admitted row.');
    }
    const advocateRef = decodeValue('refer.Advocate', evidence.data['advocate']) as { readonly id: RecordId };
    const advocate = await load('refer.Advocate' as ModelName, advocateRef.id);
    if (advocate === null || advocate.archivedAt !== null || advocate.parent?.model !== 'refer.Program') {
      throw new StateError('forbidden', 'Referral Evidence lacks its current Advocate.');
    }
    const program = await load('refer.Program' as ModelName, advocate.parent.id);
    if (program === null || program.archivedAt !== null || program.parent !== null) {
      throw new StateError('forbidden', 'Referral Advocate lacks its current Program.');
    }
    const key = (model: string, id: string) => `${model}\0${id}`;
    const rows = new Map<string, StoredRow>([[key('refer.SourceEvidence', evidence.id), evidence],
      [key('refer.Advocate', advocate.id), advocate], [key('refer.Program', program.id), program]]);
    const creditParent = Object.freeze({ model: 'refer.Advocate' as ModelName, id: advocate.id });
    const lease: OwnerDecisionLease = { call, owner: profile.owner, staged: 0, queryIndex: 0,
      stagedIds: [], stages: Object.freeze([
        { op: 'update', model: 'refer.SourceEvidence' as ModelName, id: evidence.id,
          fields: Object.freeze(['reason', 'reversed']) },
        { op: 'create', model: 'refer.Credit' as ModelName, parent: creditParent,
          fields: Object.freeze(['amount', 'customer', 'qualification', 'reversal', 'source']) },
      ]), queries: Object.freeze(profile.querySites.map(item => Object.freeze(item.stage === 'header' ?
        { id: item.id, stage: 0, model: 'employee.Employee' as ModelName, repeatAtStage: true } :
        { id: item.id, stage: 1, model: 'refer.Credit' as ModelName, parent: creditParent }))) };
    const healthy = () => {
      capture(call, store); ownerHealthy(owner);
      if (owner.executingCall !== call || owner.activeOwnerDecision !== lease || owner.busy ||
          state.pending !== 0 || state.returnId !== null) {
        return invalid('referral rejection crossed its original serial owner stage.');
      }
    };
    const domains: Array<{ readonly siteId: string; readonly model: ModelName;
      readonly parent?: Readonly<{ model: ModelName; id: RecordId }>;
      readonly rows: readonly StoredRow[] }> = [];
    const domainCache = new Map<string, readonly StoredRow[]>();
    let headerQueries = 0;
    let roleContext: ByContext | null = null, roleUses = 0;
    const query = async (siteId: string, model: ModelName,
      parent?: Readonly<{ model: ModelName; id: RecordId }>): Promise<readonly StoredRow[]> => {
      healthy();
      if (roleUses !== 1) return invalid('referral rejection queried owner rows before its checked role.');
      claimOwnerDecisionQuery(owner, lease, siteId, model, parent);
      if (model === 'employee.Employee' && ++headerQueries > 4_000) {
        return invalid('referral rejection header exceeds its finite location bound.');
      }
      const domainKey = stableStringify([model, parent ?? null]);
      let found = domainCache.get(domainKey);
      if (found === undefined) {
        const scanned = await ownerOperation(owner, () => owner.session!.views.final.query({
          model, ...(parent === undefined ? {} : { parent }), authority: 'owner', archived: 'exclude',
          order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows }));
        if (scanned.length > 4_000 || scanned.some(row => row.archivedAt !== null ||
            (parent === undefined ? row.parent !== null :
              row.parent?.model !== parent.model || row.parent.id !== parent.id))) {
          return invalid('referral rejection scan exceeds or differs from its complete owner domain.');
        }
        found = Object.freeze([...scanned]);
        domainCache.set(domainKey, found);
        for (const row of found) rows.set(key(model, row.id), row);
      }
      domains.push(Object.freeze({ siteId, model, ...(parent === undefined ? {} : { parent }), rows: found }));
      healthy(); return found;
    };
    const memberships = scenarioReceiptMemberships(call, store);
    const actorUserId = call.context.actor?.userId ?? null, teamId = call.context.team?.teamId ?? null;
    const membership = actorUserId === null || teamId === null ? null : await memberships.findMembership(teamId, actorUserId);
    const context: ByContext = { actorUserId, teamId, membership, memberships };
    const role = async (name: string, subject: UserRef): Promise<boolean> => {
      healthy();
      if (roleContext === null || name !== 'refer.program_manager' || !isUserRef(subject) ||
          subject.id !== actorUserId || ++roleUses !== 1 || owner.stage !== 0) {
        return invalid('referral rejection role differs from its checked program manager.');
      }
      const answer = await hasRole(roleContext, name, subject.id);
      healthy(); return answer;
    };
    let evaluated = false;
    const authority = await observeRowGrantAuthority(context, async observed => {
      if (evaluated) return true;
      if (observed.actorUserId !== actorUserId || observed.teamId !== teamId) {
        return invalid('referral rejection Identity differs from its admitted actor.');
      }
      evaluated = true; roleContext = observed; owner.activeOwnerDecision = lease;
      try {
        const read = (model: ModelName, id: RecordId): StoredRow | null => {
          healthy(); return rows.get(key(model, id)) ?? null;
        };
        const answer = await input.evaluate(Object.freeze({ evidence, advocate, program, read, query, role }));
        healthy();
        if (answer !== undefined) return invalid('referral rejection body must complete its original void path.');
      } finally { owner.activeOwnerDecision = null; roleContext = null; }
      return true;
    });
    const locations = decodeValue('rent_catalog.Location[]', program.data['locations']) as readonly { readonly id: string }[];
    const firstDomain = domains.find(domain => domain.siteId === profile.querySites[1]!.id)?.rows;
    const source = decodeValue('text', evidence.data['source']) as string;
    const first = firstDomain?.find(row => row.data['source'] === source &&
      (row.data['reversal'] ?? null) === null) ?? null;
    const absenceDomain = domains.find(domain => domain.siteId === profile.querySites[2]!.id)?.rows;
    const reversed = first === null ? false : absenceDomain?.some(row =>
      (decodeValue('refer.Credit?', row.data['reversal'] ?? null) as { readonly id: string } | null)?.id === first.id) ?? false;
    const shouldCreate = first !== null && !reversed;
    if (!authority.value || roleUses !== 1 || headerQueries !== locations.length ||
        domains.length !== headerQueries + (first === null ? 1 : 2) ||
        lease.queryIndex !== (first === null ? 2 : 3) || lease.staged !== (shouldCreate ? 2 : 1) ||
        Number(owner.stage) !== lease.staged || (owner.framework?.ordinal ?? 0) !== 0 ||
        (owner.framework?.queued.size ?? 0) !== 0 || (owner.framework?.skipped.size ?? 0) !== 0) {
      return invalid('referral rejection omitted its exact Credit selection, absence or reversal effects.');
    }
    await authority.revalidate();
    state.referRejectDecision = { evidence, advocate, first, reversed, reason,
      creditRows: Object.freeze([...(absenceDomain ?? firstDomain!)]),
      createdId: shouldCreate ? lease.stagedIds[1]! : null };
    owner.callGuards.push(Object.freeze({ name: `refer-reject:${profile.sites.first.id}`, evaluate: async () => {
      if (owner.finalized === null || owner.capture.poisoned || owner.activeOwnerDecision !== null) {
        return invalid('referral rejection needs its actual finalized source effects.');
      }
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Referral rejection moved before commit.');
      for (const [identity, row] of rows) {
        const separator = identity.indexOf('\0');
        const current = await store.cohortLoad({ model: identity.slice(0, separator) as ModelName,
          id: identity.slice(separator + 1) as RecordId, expectedRevision: call.revision });
        if (stableStringify(current) !== stableStringify(row)) {
          throw new StateError('forbidden', 'Referral rejection owner row changed before commit.');
        }
      }
      for (const domain of domains) {
        const current = await store.query({ model: domain.model, ...(domain.parent === undefined ? {} : { parent: domain.parent }),
          authority: 'owner', archived: 'exclude', order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows });
        if (current.length > 4_000 || stableStringify(current) !== stableStringify(domain.rows)) {
          throw new StateError('forbidden', 'Referral rejection owner domain changed before commit.');
        }
      }
      await authority.revalidate();
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Referral rejection moved beyond commit.');
      return true;
    } }));
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
}

/** The admitted Movement, containing Booking and Resource, and all four
 * original owner domains determine the one branch and its financial effects. */
export async function executeScenarioReceiptRentMovementRefundDecision(call: AdmittedCall, store: StoragePort, input: {
  readonly original: RentMovementRefundDecisionPlan;
  readonly checked: RentMovementRefundDecisionPlan;
  readonly evaluate: (frame: {
    readonly movement: StoredRow; readonly booking: StoredRow; readonly resource: StoredRow;
    readonly read: (model: ModelName, id: RecordId) => StoredRow | null;
    readonly query: (siteId: string, model: ModelName,
      parent?: Readonly<{ model: ModelName; id: RecordId }>) => Promise<readonly StoredRow[]>;
    readonly role: (name: string, subject: UserRef) => Promise<boolean>;
  }) => Promise<unknown>;
}): Promise<void> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  try {
    const profile = state.bound.rentMovementRefundDecision;
    if (profile === undefined || owner === undefined || owner.session === null || owner.framework === null ||
        owner.stage !== 0 || owner.busy || owner.activeOwnerDecision !== null || state.pending !== 0 ||
        state.returnId !== null || state.rentMovementRefundDecision !== undefined ||
        owner.executingCall !== call || owner.maxRows !== 4_001 ||
        owner.callGuards.length >= MAX_ITEMS - 4 || typeof input.evaluate !== 'function') {
      return invalid('movement refund needs its unique live initial owner stage and finite SEND ledger.');
    }
    const original = checkRentMovementRefundDecisionPlan(dataCopy(input.original), state.bound.plan.source);
    const checked = checkRentMovementRefundDecisionPlan(dataCopy(input.checked), state.bound.plan.source);
    if (stableStringify(original) !== stableStringify(checked) ||
        stableStringify(original) !== stableStringify(profile)) {
      return invalid('movement refund differs from its independently checked original source.');
    }
    const refs = call.recordRefs.filter(ref => ref.param === 'movement' &&
      ref.model === 'rent_reservations.Movement');
    const ref = refs[0];
    const wire = decodeValue('rent_reservations.Movement', admittedInputWire(call.inputs, 'movement')) as
      { readonly id: string };
    const chargeSource = decodeValue('text', admittedInputWire(call.inputs, 'charge_source')) as string;
    const amount = decodeValue('money', admittedInputWire(call.inputs, 'amount')) as MoneyValue;
    const reason = decodeValue('text', admittedInputWire(call.inputs, 'reason')) as string;
    if (refs.length !== 1 || ref === undefined || ref.id !== wire.id ||
        ref.expectedVersion === null || ref.row.version !== ref.expectedVersion ||
        chargeSource.length === 0 || reason.trim() === '' || amount.minor <= 0n) {
      return invalid('movement refund needs its exact admitted Movement and positive refund inputs.');
    }
    const load = async (model: ModelName, id: RecordId): Promise<StoredRow | null> =>
      ownerOperation(owner, () => owner.session!.views.final.get(model, id));
    const movement = await load('rent_reservations.Movement' as ModelName, ref.id);
    if (movement === null || movement.archivedAt !== null ||
        movement.parent?.model !== 'rent_reservations.Booking' ||
        stableStringify(movement) !== stableStringify(ref.row)) {
      throw new StateError('conflict', 'Refund Movement differs from its admitted row.');
    }
    const booking = await load('rent_reservations.Booking' as ModelName, movement.parent.id);
    if (booking === null || booking.archivedAt !== null ||
        booking.parent?.model !== 'rent_reservations.Resource') {
      throw new StateError('forbidden', 'Refund Movement lacks its current Booking.');
    }
    const resource = await load('rent_reservations.Resource' as ModelName, booking.parent.id);
    if (resource === null || resource.archivedAt !== null || resource.parent !== null) {
      throw new StateError('forbidden', 'Refund Booking lacks its current Resource.');
    }
    const key = (model: string, id: string) => `${model}\0${id}`;
    const rows = new Map<string, StoredRow>([
      [key('rent_reservations.Movement', movement.id), movement],
      [key('rent_reservations.Booking', booking.id), booking],
      [key('rent_reservations.Resource', resource.id), resource],
    ]);
    const source = decodeValue('text', booking.data['source']) as string;
    const bookingBranch = chargeSource === source;
    const movementParent = Object.freeze({ model: 'rent_reservations.Movement' as ModelName, id: movement.id });
    const bookingParent = Object.freeze({ model: 'rent_reservations.Booking' as ModelName, id: booking.id });
    const expectedQueries = Object.freeze([
      { id: profile.querySites[1]!.id, stage: 0, model: 'rent_reservations.MovementCredit' as ModelName,
        parent: movementParent },
      ...(!bookingBranch ? [{ id: profile.querySites[2]!.id, stage: 0,
        model: 'rent_reservations.Adjustment' as ModelName, parent: bookingParent }] : []),
      { id: profile.querySites[3]!.id, stage: 0, model: 'rent_reservations.MovementCredit' as ModelName },
    ]);
    const lease: OwnerDecisionLease = { call, owner: profile.owner, staged: 0, queryIndex: 0,
      stagedIds: [], stages: Object.freeze([{ op: 'create', model: 'rent_reservations.MovementCredit' as ModelName,
        parent: movementParent, fields: Object.freeze(['amount', 'baseline', 'charge_source', 'delivery', 'reason']) }]),
      queries: expectedQueries };
    const healthy = () => {
      capture(call, store); ownerHealthy(owner);
      if (owner.executingCall !== call || owner.activeOwnerDecision !== lease || owner.busy ||
          state.pending !== 0 || state.returnId !== null || owner.stage !== lease.staged) {
        return invalid('movement refund crossed its original serial owner stage.');
      }
    };
    const domains = new Map<string, { readonly model: ModelName;
      readonly parent?: Readonly<{ model: ModelName; id: RecordId }>;
      readonly rows: readonly StoredRow[] }>();
    const domainKey = (model: ModelName, parent?: Readonly<{ model: ModelName; id: RecordId }>) =>
      stableStringify([model, parent ?? null]);
    const readDomain = async (model: ModelName,
      parent?: Readonly<{ model: ModelName; id: RecordId }>): Promise<readonly StoredRow[]> => {
      const identity = domainKey(model, parent);
      let domain = domains.get(identity);
      if (domain === undefined) {
        const scanned = await ownerOperation(owner, () => owner.session!.views.final.query({ model,
          ...(parent === undefined ? {} : { parent }), authority: 'owner', archived: 'exclude',
          order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows }));
        if (scanned.length > 4_000 || scanned.some(row => row.archivedAt !== null ||
            (parent === undefined ? model === 'employee.Employee' ? row.parent !== null :
              row.parent?.model !== 'rent_reservations.Movement' :
              row.parent?.model !== parent.model || row.parent.id !== parent.id))) {
          return invalid('movement refund collection exceeds or differs from its complete owner domain.');
        }
        domain = Object.freeze({ model, ...(parent === undefined ? {} : { parent }),
          rows: Object.freeze([...scanned]) });
        domains.set(identity, domain);
        for (const row of scanned) rows.set(key(model, row.id), row);
      }
      return domain.rows;
    };
    const query = async (siteId: string, model: ModelName,
      parent?: Readonly<{ model: ModelName; id: RecordId }>): Promise<readonly StoredRow[]> => {
      healthy();
      const isBaseline = siteId === profile.querySites[3]!.id;
      if ((isBaseline ? owner.framework!.ordinal !== 1 : owner.framework!.ordinal !== 0)) {
        return invalid('movement refund queried outside its original SEND position.');
      }
      claimOwnerDecisionQuery(owner, lease, siteId, model, parent);
      const found = await readDomain(model, parent);
      healthy(); return found;
    };
    const memberships = scenarioReceiptMemberships(call, store);
    const actorUserId = call.context.actor?.userId ?? null, teamId = call.context.team?.teamId ?? null;
    const membership = actorUserId === null || teamId === null ? null :
      await memberships.findMembership(teamId, actorUserId);
    const context: ByContext = { actorUserId, teamId, membership, memberships };
    const location = decodeValue('rent_catalog.Location', resource.data['location']) as { readonly id: string };
    let evaluated = false, roleUses = 0;
    const authority = await observeRowGrantAuthority(context, async observed => {
      if (evaluated) return true;
      if (observed.actorUserId !== actorUserId || observed.teamId !== teamId || actorUserId === null ||
          !await hasRole(observed, 'rent_reservations.billing', actorUserId)) {
        throw new StateError('forbidden', 'Movement refund requires its current billing role.');
      }
      evaluated = true;
      const employees = await readDomain('employee.Employee' as ModelName);
      const works = employees.some(employee => {
        const user = decodeValue('user', employee.data['user']) as UserRef;
        if (user.id !== actorUserId || employee.data['active'] !== true) return false;
        const home = decodeValue('rent_catalog.Location', employee.data['home']) as { readonly id: string };
        const additional = decodeValue('rent_catalog.Location[]', employee.data['locations']) as
          readonly { readonly id: string }[];
        return employee.data['operator_wide'] === true || home.id === location.id ||
          additional.some(candidate => candidate.id === location.id);
      });
      if (!works) throw new StateError('forbidden', 'Movement refund actor lacks the current work location.');
      owner.activeOwnerDecision = lease;
      try {
        const role = async (name: string, subject: UserRef): Promise<boolean> => {
          healthy();
          if (name !== 'rent_reservations.billing' || !isUserRef(subject) ||
              subject.id !== actorUserId || ++roleUses !== 1 || owner.stage !== 0) {
            return invalid('movement refund role differs from its checked billing actor.');
          }
          const answer = await hasRole(observed, name, subject.id);
          healthy(); return answer;
        };
        const read = (model: ModelName, id: RecordId): StoredRow | null => {
          healthy(); return rows.get(key(model, id)) ?? null;
        };
        const answer = await input.evaluate(Object.freeze({ movement, booking, resource, read, query, role }));
        healthy();
        if (answer !== undefined) return invalid('movement refund original body must return void.');
      } finally { owner.activeOwnerDecision = null; }
      return true;
    });
    const remaining = domains.get(domainKey('rent_reservations.MovementCredit' as ModelName, movementParent))?.rows;
    const adjustmentRows = domains.get(domainKey('rent_reservations.Adjustment' as ModelName, bookingParent))?.rows;
    const globalCredits = domains.get(domainKey('rent_reservations.MovementCredit' as ModelName))?.rows;
    const adjustment = bookingBranch ? null : adjustmentRows?.find(row =>
      row.data['source'] === chargeSource && row.data['state'] === 'paid') ?? null;
    const due = decodeValue('money?', movement.data['credit_due'] ?? null) as MoneyValue | null;
    const collected = decodeValue('money?', (bookingBranch ? booking : adjustment)?.data['collected'] ?? null) as MoneyValue | null;
    const refunded = decodeValue('money?', (bookingBranch ? booking : adjustment)?.data['refunded'] ?? null) as MoneyValue | null;
    if (!authority.value || roleUses !== 1 || remaining === undefined || globalCredits === undefined ||
        (!bookingBranch && adjustmentRows === undefined) || due === null || collected === null || refunded === null ||
        movement.data['state'] !== 'adopted' || amount.currency !== due.currency ||
        collected.currency !== amount.currency || refunded.currency !== amount.currency) {
      return invalid('movement refund omitted its original financial branch and complete domains.');
    }
    const used = sumMoney(remaining.filter(row => row.data['state'] !== 'failed').map(row =>
      decodeValue('money', row.data['amount']) as MoneyValue), due.currency);
    if (amount.minor > subtractMoney(due, used).minor ||
        amount.minor > subtractMoney(collected, refunded).minor) {
      return invalid('movement refund exceeded its original remaining credit or paid balance.');
    }
    let baseline = refunded;
    for (const credit of globalCredits) {
      if (credit.data['charge_source'] !== chargeSource || credit.data['state'] === 'failed') continue;
      const candidate = addMoney(decodeValue('money', credit.data['baseline']) as MoneyValue,
        decodeValue('money', credit.data['amount']) as MoneyValue);
      if (candidate.currency !== baseline.currency) return invalid('movement refund baseline currency differs.');
      if (candidate.minor > baseline.minor) baseline = candidate;
    }
    const ledger = owner.framework;
    const queued = ledger.queued.values().next().value;
    if (Number(owner.stage) !== 1 || lease.staged !== 1 || lease.queryIndex !== lease.queries.length ||
        ledger.ordinal !== 1 || ledger.queued.size !== 1 || ledger.skipped.size !== 0 ||
        queued === undefined || lease.stagedIds.length !== 1 || !bookingBranch && adjustment === null) {
      return invalid('movement refund omitted its selected SEND, baseline query or CREATE.');
    }
    await authority.revalidate();
    state.rentMovementRefundDecision = { movement, booking, resource, adjustment, chargeSource, amount,
      reason, baseline, deliveryId: queued.intentId, createdId: lease.stagedIds[0]! };
    owner.callGuards.push(Object.freeze({ name: `movement-refund:${profile.sites.branch.id}`, evaluate: async () => {
      if (owner.finalized === null || owner.capture.poisoned || owner.activeOwnerDecision !== null) {
        return invalid('movement refund needs its actual finalized source effects.');
      }
      if (await store.readRevision() !== call.revision) {
        throw new StateError('conflict', 'Movement refund moved before commit.');
      }
      for (const [identity, row] of rows) {
        const separator = identity.indexOf('\0');
        const current = await store.cohortLoad({ model: identity.slice(0, separator) as ModelName,
          id: identity.slice(separator + 1) as RecordId, expectedRevision: call.revision });
        if (stableStringify(current) !== stableStringify(row)) {
          throw new StateError('forbidden', 'Movement refund source row changed before commit.');
        }
      }
      for (const domain of domains.values()) {
        const current = await store.query({ model: domain.model,
          ...(domain.parent === undefined ? {} : { parent: domain.parent }), authority: 'owner',
          archived: 'exclude', order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows });
        if (current.length > 4_000 || stableStringify(current) !== stableStringify(domain.rows)) {
          throw new StateError('forbidden', 'Movement refund source domain changed before commit.');
        }
      }
      await authority.revalidate();
      if (await store.readRevision() !== call.revision) {
        throw new StateError('conflict', 'Movement refund moved beyond commit.');
      }
      return true;
    } }));
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
}

/** One admitted Term, its current containing rows and the exact two header
 * source collections form the complete authority for the original retry. */
export async function executeScenarioReceiptMemberRetryDecision(call: AdmittedCall, store: StoragePort, input: {
  readonly original: MemberRetryDecisionPlan;
  readonly checked: MemberRetryDecisionPlan;
  readonly evaluate: (frame: {
    readonly term: StoredRow;
    readonly membership: StoredRow;
    readonly customer: StoredRow;
    readonly read: (model: ModelName, id: RecordId) => StoredRow | null;
    readonly query: (siteId: string, model: ModelName,
      parent?: Readonly<{ model: ModelName; id: RecordId }>) => Promise<readonly StoredRow[]>;
  }) => Promise<unknown>;
}): Promise<void> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  try {
    const profile = state.bound.memberRetryDecision;
    if (profile === undefined || owner === undefined || owner.session === null || owner.framework === null ||
        owner.stage !== 0 || owner.busy || owner.activeOwnerDecision !== null || state.pending !== 0 ||
        state.returnId !== null || state.memberRetryDecision !== undefined || owner.executingCall !== call ||
        owner.callGuards.length >= MAX_ITEMS - 4 || typeof input.evaluate !== 'function') {
      return invalid('member retry needs its unique live initial owner stage and SEND ledger.');
    }
    const original = checkMemberRetryDecisionPlan(dataCopy(input.original), state.bound.plan.source);
    const checked = checkMemberRetryDecisionPlan(dataCopy(input.checked), state.bound.plan.source);
    if (stableStringify(original) !== stableStringify(checked) ||
        stableStringify(original) !== stableStringify(profile)) {
      return invalid('member retry differs from its independently checked original source.');
    }
    const refs = call.recordRefs.filter(ref => ref.param === 'term' && ref.model === 'member_terms.Term');
    const ref = refs[0];
    const wire = decodeValue('member_terms.Term', admittedInputWire(call.inputs, 'term')) as { readonly id: string };
    if (refs.length !== 1 || ref === undefined || ref.id !== wire.id ||
        ref.expectedVersion === null || ref.row.version !== ref.expectedVersion) {
      return invalid('member retry needs its exact admitted versioned Term.');
    }
    const load = async (model: ModelName, id: RecordId): Promise<StoredRow | null> =>
      ownerOperation(owner, () => owner.session!.views.final.get(model, id));
    const term = await load('member_terms.Term' as ModelName, ref.id);
    if (term === null || term.archivedAt !== null || term.parent?.model !== 'member_terms.Membership' ||
        stableStringify(term) !== stableStringify(ref.row)) {
      throw new StateError('conflict', 'Member retry Term differs from its admitted row.');
    }
    const membership = await load('member_terms.Membership' as ModelName, term.parent.id);
    if (membership === null || membership.archivedAt !== null || membership.parent?.model !== 'customer.Customer') {
      throw new StateError('forbidden', 'Member retry lacks its current Membership.');
    }
    const customer = await load('customer.Customer' as ModelName, membership.parent.id);
    if (customer === null || customer.archivedAt !== null || customer.parent !== null) {
      throw new StateError('forbidden', 'Member retry lacks its current Customer.');
    }
    const key = (model: string, id: string) => `${model}\0${id}`;
    const rows = new Map<string, StoredRow>([
      [key('member_terms.Term', term.id), term],
      [key('member_terms.Membership', membership.id), membership],
      [key('customer.Customer', customer.id), customer],
    ]);
    ownerRows.set(term, { session: owner, stage: 0, model: 'member_terms.Term' as ModelName });
    const locations = decodeValue('rent_catalog.Location[]', term.data['locations']) as readonly { readonly id: string }[];
    if (locations.length === 0 || locations.length > 4_000 || locations.some(location =>
        typeof location.id !== 'string' || location.id === '')) {
      throw new StateError('rule_failed', 'Member retry needs its original nonempty Term location selection.');
    }
    const locationId = [...locations].sort((left, right) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0)[0]!.id;
    const until = decodeValue('datetime', term.data['until']) as DatetimeValue;
    if (!['failed', 'unknown'].includes(term.data['collection'] as string) ||
        term.data['cancellation'] !== 'none' || until.ms <= BigInt(call.context.now)) {
      throw new StateError('rule_failed', 'Member retry no longer satisfies its original collection and time Require.');
    }
    const parent = Object.freeze({ model: 'customer.Customer' as ModelName, id: customer.id });
    const lease: OwnerDecisionLease = { call, owner: profile.owner, staged: 0, queryIndex: 0,
      stagedIds: [], stages: Object.freeze([{ op: 'update', model: 'member_terms.Term' as ModelName,
        id: term.id, fields: Object.freeze(['charge_delivery', 'collection']) }]), queries: Object.freeze([]) };
    const healthy = () => {
      capture(call, store); ownerHealthy(owner);
      if (owner.executingCall !== call || owner.activeOwnerDecision !== lease || owner.busy ||
          state.pending !== 0 || state.returnId !== null) {
        return invalid('member retry crossed its original serial owner stage.');
      }
    };
    const domains = new Map<string, { readonly model: ModelName;
      readonly parent?: Readonly<{ model: ModelName; id: RecordId }>;
      readonly rows: readonly StoredRow[] }>();
    const sourceQueries: string[] = [];
    const readDomain = async (model: ModelName,
      selectedParent?: Readonly<{ model: ModelName; id: RecordId }>): Promise<readonly StoredRow[]> => {
      const identity = stableStringify([model, selectedParent ?? null]);
      let domain = domains.get(identity);
      if (domain === undefined) {
        const scanned = await ownerOperation(owner, () => owner.session!.views.final.query({ model,
          ...(selectedParent === undefined ? {} : { parent: selectedParent }),
          authority: 'owner', archived: 'exclude', order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows }));
        if (scanned.length > 4_000 || scanned.some(row => row.archivedAt !== null ||
            (selectedParent === undefined ? row.parent !== null :
              row.parent?.model !== selectedParent.model || row.parent.id !== selectedParent.id))) {
          return invalid('member retry collection exceeds or differs from its complete owner domain.');
        }
        domain = Object.freeze({ model, ...(selectedParent === undefined ? {} : { parent: selectedParent }),
          rows: Object.freeze([...scanned]) });
        domains.set(identity, domain);
        for (const row of scanned) rows.set(key(model, row.id), row);
      }
      return domain.rows;
    };
    let expectedSites: readonly string[] = [];
    const query = async (siteId: string, model: ModelName,
      selectedParent?: Readonly<{ model: ModelName; id: RecordId }>): Promise<readonly StoredRow[]> => {
      healthy();
      const expected = expectedSites[sourceQueries.length];
      if (owner.stage !== 0 || siteId !== expected ||
          (siteId === profile.querySites[0]!.id ?
            model !== 'employee.Employee' || selectedParent !== undefined :
            siteId !== profile.querySites[1]!.id || model !== 'customer.CompanyRole' ||
              stableStringify(selectedParent) !== stableStringify(parent))) {
        return invalid('member retry queried outside its exact header source order or parent.');
      }
      sourceQueries.push(siteId);
      const found = await readDomain(model, selectedParent);
      healthy(); return found;
    };
    const memberships = scenarioReceiptMemberships(call, store);
    const actorUserId = call.context.actor?.userId ?? null, teamId = call.context.team?.teamId ?? null;
    const active = actorUserId === null || teamId === null ? null : await memberships.findMembership(teamId, actorUserId);
    const context: ByContext = { actorUserId, teamId, membership: active, memberships };
    let evaluated = false;
    const authority = await observeRowGrantAuthority(context, async observed => {
      if (evaluated) return true;
      if (observed.actorUserId !== actorUserId || observed.teamId !== teamId || actorUserId === null) {
        return invalid('member retry Identity differs from its authenticated admitted actor.');
      }
      evaluated = true;
      const manager = await hasRole(observed, 'member_terms.member_manager', actorUserId);
      const account = decodeValue('user', membership.data['account']) as UserRef;
      const owns = account.id === actorUserId;
      let employeeRows: readonly StoredRow[] = [];
      if (manager) employeeRows = await readDomain('employee.Employee' as ModelName);
      const works = (location: string): boolean => manager && employeeRows.some(employee => {
        const user = decodeValue('user', employee.data['user']) as UserRef;
        if (user.id !== actorUserId || employee.data['active'] !== true) return false;
        const home = decodeValue('rent_catalog.Location', employee.data['home']) as { readonly id: string };
        const additional = decodeValue('rent_catalog.Location[]', employee.data['locations']) as readonly { readonly id: string }[];
        return employee.data['operator_wide'] === true || home.id === location ||
          additional.some(candidate => candidate.id === location);
      });
      const firstWork = manager ? locations.findIndex(location => works(location.id)) : -1;
      const managerAuthorized = manager && firstWork >= 0;
      const employeeQueries = manager ? firstWork < 0 ? locations.length : firstWork + 1 : 0;
      let billingRows: readonly StoredRow[] = [];
      if (!managerAuthorized && !owns) billingRows = await readDomain('customer.CompanyRole' as ModelName, parent);
      const billingAuthorized = billingRows.some(grant => {
        const user = decodeValue('user', grant.data['account']) as UserRef;
        return user.id === actorUserId && grant.data['role'] === 'billing' && grant.data['active'] === true;
      });
      if (!managerAuthorized && !owns && !billingAuthorized) {
        throw new StateError('forbidden', 'Member retry actor lacks its original manager, account or billing Require.');
      }
      expectedSites = Object.freeze([
        ...Array(employeeQueries).fill(profile.querySites[0]!.id),
        ...(!managerAuthorized && !owns ? [profile.querySites[1]!.id] : []),
      ]);
      owner.activeOwnerDecision = lease;
      try {
        const read = (model: ModelName, id: RecordId): StoredRow | null => {
          healthy(); return rows.get(key(model, id)) ?? null;
        };
        const answer = await input.evaluate(Object.freeze({ term, membership, customer, read, query }));
        healthy();
        if (answer !== undefined) return invalid('member retry original body must return void.');
      } finally { owner.activeOwnerDecision = null; }
      if (stableStringify(sourceQueries) !== stableStringify(expectedSites)) {
        return invalid('member retry omitted or reordered its original header owner queries.');
      }
      return true;
    });
    const ledger = owner.framework;
    const queued = ledger.queued.size === 1;
    const skipped = ledger.skipped.size === 1;
    const deliveryId = queued ? ledger.queued.values().next().value?.intentId :
      ledger.skipped.values().next().value?.deliveryId;
    const from = decodeValue('datetime', term.data['from']) as DatetimeValue;
    const cancelledAt = decodeValue('datetime?', membership.data['cancellation_at'] ?? null) as DatetimeValue | null;
    const consentMatches = stableStringify(membership.data['consent'] ?? null) ===
      stableStringify(term.data['consent'] ?? null);
    const shouldQueue = term.data['cancellation'] === 'none' && until.ms > BigInt(call.context.now) &&
      membership.data['revoked'] !== true && (term.data['automatic'] !== true ||
        membership.data['recurrence'] === true && consentMatches &&
          (cancelledAt === null || from.ms < cancelledAt.ms));
    if (!authority.value || Number(owner.stage) !== 1 || lease.staged !== 1 ||
        lease.stagedIds[0] !== term.id || ledger.ordinal !== 1 || queued === skipped ||
        queued !== shouldQueue || deliveryId === undefined ||
        sourceQueries.length !== expectedSites.length) {
      return invalid('member retry omitted its exact guarded SEND and subsequent Term SET.');
    }
    await authority.revalidate();
    state.memberRetryDecision = { term, membership, customer, locationId, deliveryId, queued };
    owner.callGuards.push(Object.freeze({ name: `member-retry:${profile.sites.send.id}`, evaluate: async () => {
      if (owner.finalized === null || owner.capture.poisoned || owner.activeOwnerDecision !== null) {
        return invalid('member retry needs its actual finalized source effects.');
      }
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Member retry moved before commit.');
      for (const [identity, row] of rows) {
        const separator = identity.indexOf('\0');
        const current = await store.cohortLoad({ model: identity.slice(0, separator) as ModelName,
          id: identity.slice(separator + 1) as RecordId, expectedRevision: call.revision });
        if (stableStringify(current) !== stableStringify(row)) {
          throw new StateError('forbidden', 'Member retry owner row changed before commit.');
        }
      }
      for (const domain of domains.values()) {
        const current = await store.query({ model: domain.model,
          ...(domain.parent === undefined ? {} : { parent: domain.parent }),
          authority: 'owner', archived: 'exclude', order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows });
        if (current.length > 4_000 || stableStringify(current) !== stableStringify(domain.rows)) {
          throw new StateError('forbidden', 'Member retry owner domain changed before commit.');
        }
      }
      await authority.revalidate();
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Member retry moved beyond commit.');
      return true;
    } }));
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
}

/** A collected Invoice is decided from one complete owner ledger and the
 * checked customer/staff authority domains. Original effects remain source
 * executed; this frame limits their order and recomputes their result. */
export async function executeScenarioReceiptInvoiceCollectDecision(call: AdmittedCall, store: StoragePort, input: {
  readonly original: InvoiceCollectDecisionPlan;
  readonly checked: InvoiceCollectDecisionPlan;
  readonly evaluate: (frame: {
    readonly invoice: StoredRow; readonly customer: StoredRow;
    readonly read: (model: ModelName, id: RecordId) => StoredRow | null;
    readonly query: (siteId: string, model: ModelName,
      parent?: Readonly<{ model: ModelName; id: RecordId }>) => Promise<readonly StoredRow[]>;
    readonly role: (name: string, subject: UserRef) => Promise<boolean>;
    readonly derived: (field: 'balance' | 'received' | 'refunded' | 'collection_pending' |
      'refund_pending' | 'ledger_revision') => MoneyValue | boolean | bigint;
    readonly cancel: (key: string) => void;
    readonly emit: (event: string, payload: Readonly<Record<string, unknown>>, occurrenceId: string) => void;
  }) => Promise<unknown>;
}): Promise<void> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  try {
    const profile = state.bound.invoiceCollectDecision;
    if (profile === undefined || owner === undefined || owner.session === null || owner.framework === null ||
        owner.stage !== 0 || owner.busy || owner.activeOwnerDecision !== null || state.pending !== 0 ||
        state.returnId !== null || state.invoiceCollectDecision !== undefined || owner.executingCall !== call ||
        owner.maxRows !== 4_001 || owner.callGuards.length >= MAX_ITEMS - 4 ||
        typeof input.evaluate !== 'function') {
      return invalid('Invoice collection needs its unique live initial owner stage and SEND ledger.');
    }
    const original = checkInvoiceCollectDecisionPlan(dataCopy(input.original), state.bound.plan.source);
    const checked = checkInvoiceCollectDecisionPlan(dataCopy(input.checked), state.bound.plan.source);
    if (stableStringify(original) !== stableStringify(checked) ||
        stableStringify(original) !== stableStringify(profile)) {
      return invalid('Invoice collection differs from its independently checked original source.');
    }
    const refs = call.recordRefs.filter(ref => ref.param === 'invoice' && ref.model === 'invoice.Invoice');
    const ref = refs[0];
    const wire = decodeValue('invoice.Invoice', admittedInputWire(call.inputs, 'invoice')) as { readonly id: string };
    if (refs.length !== 1 || ref === undefined || ref.id !== wire.id ||
        ref.expectedVersion === null || ref.row.version !== ref.expectedVersion) {
      return invalid('Invoice collection needs its exact admitted versioned Invoice.');
    }
    const load = async (model: ModelName, id: RecordId): Promise<StoredRow | null> =>
      ownerOperation(owner, () => owner.session!.views.final.get(model, id));
    const invoice = await load('invoice.Invoice' as ModelName, ref.id);
    if (invoice === null || invoice.archivedAt !== null || invoice.parent?.model !== 'customer.Customer' ||
        stableStringify(invoice) !== stableStringify(ref.row)) {
      throw new StateError('conflict', 'Collected Invoice differs from its admitted row.');
    }
    const customer = await load('customer.Customer' as ModelName, invoice.parent.id);
    if (customer === null || customer.archivedAt !== null || customer.parent !== null) {
      throw new StateError('forbidden', 'Collected Invoice lacks its current Customer.');
    }
    const key = (model: string, id: string) => `${model}\0${id}`;
    const rows = new Map<string, StoredRow>([[key('invoice.Invoice', invoice.id), invoice],
      [key('customer.Customer', customer.id), customer]]);
    const invoiceParent = Object.freeze({ model: 'invoice.Invoice' as ModelName, id: invoice.id });
    const customerParent = Object.freeze({ model: 'customer.Customer' as ModelName, id: customer.id });
    const domains = new Map<string, { readonly model: ModelName;
      readonly parent?: Readonly<{ model: ModelName; id: RecordId }>;
      readonly rows: readonly StoredRow[] }>();
    const domainKey = (model: ModelName, parent?: Readonly<{ model: ModelName; id: RecordId }>) =>
      stableStringify([model, parent ?? null]);
    const readDomain = async (model: ModelName,
      parent?: Readonly<{ model: ModelName; id: RecordId }>): Promise<readonly StoredRow[]> => {
      const identity = domainKey(model, parent);
      let domain = domains.get(identity);
      if (domain === undefined) {
        const scanned = await ownerOperation(owner, () => owner.session!.views.final.query({ model,
          ...(parent === undefined ? {} : { parent }), authority: 'owner', archived: 'exclude',
          order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows }));
        if (scanned.length > 4_000 || scanned.some(row => row.archivedAt !== null ||
            (parent === undefined ? row.parent !== null :
              row.parent?.model !== parent.model || row.parent.id !== parent.id))) {
          return invalid('Invoice collection exceeds or differs from its complete owner domain.');
        }
        domain = Object.freeze({ model, ...(parent === undefined ? {} : { parent }),
          rows: Object.freeze([...scanned]) });
        domains.set(identity, domain);
        for (const row of scanned) rows.set(key(model, row.id), row);
      }
      return domain.rows;
    };
    const credits = await readDomain('invoice.Credit' as ModelName, invoiceParent);
    const attempts = await readDomain('invoice.Attempt' as ModelName, invoiceParent);
    const payments = await readDomain('invoice.ExternalPayment' as ModelName, invoiceParent);
    const externalRefunds = await readDomain('invoice.ExternalRefund' as ModelName, invoiceParent);
    const companyRoles = await readDomain('customer.CompanyRole' as ModelName, customerParent);
    const contacts = await readDomain('customer.Contact' as ModelName, customerParent);
    const employees = await readDomain('employee.Employee' as ModelName);
    const currency = decodeValue('currency', invoice.data['currency']) as string;
    const total = decodeValue('money', invoice.data['total']) as MoneyValue;
    if (total.currency !== currency) return invalid('Collected Invoice total differs from its declared currency.');
    const amountOf = (selected: readonly StoredRow[]) => sumMoney(selected.map(row =>
      decodeValue('money', row.data['amount']) as MoneyValue), currency);
    const received = addMoney(amountOf(attempts.filter(row =>
      row.data['kind'] === 'collection' && row.data['status'] === 'succeeded')), amountOf(payments));
    const refunded = addMoney(amountOf(attempts.filter(row =>
      row.data['kind'] === 'refund' && row.data['status'] === 'succeeded')), amountOf(externalRefunds));
    const outstanding = subtractMoney(subtractMoney(total, amountOf(credits)), received);
    const balance = outstanding.minor > 0n ? outstanding : money(0n, currency);
    const pending = attempts.some(row => row.data['kind'] === 'collection' &&
      (row.data['status'] === 'pending' || row.data['status'] === 'unknown' ||
        row.data['status'] === 'failed' && row.data['failure'] === 'permanent'));
    if (invoice.data['state'] !== 'issued' || balance.minor <= 0n || pending) {
      throw new StateError('rule_failed', 'Invoice collection fails its original issued, balance or attempt Require.');
    }
    const refundPending = attempts.some(row => row.data['kind'] === 'refund' &&
      (row.data['status'] === 'pending' || row.data['status'] === 'unknown'));
    const initialRevision = decodeValue('int', invoice.data['ledger_revision']) as bigint;
    const location = decodeValue('rent_catalog.Location', invoice.data['location']) as { readonly id: string };
    const memberships = scenarioReceiptMemberships(call, store);
    const actorUserId = call.context.actor?.userId ?? null, teamId = call.context.team?.teamId ?? null;
    const membership = actorUserId === null || teamId === null ? null :
      await memberships.findMembership(teamId, actorUserId);
    const context: ByContext = { actorUserId, teamId, membership, memberships };
    let evaluated = false, roleUses = 0, cancelled = false, emitted: {
      readonly event: string; readonly payload: Readonly<Record<string, unknown>>; readonly occurrenceId: string } | null = null;
    const authority = await observeRowGrantAuthority(context, async observed => {
      if (evaluated || observed.actorUserId !== actorUserId || observed.teamId !== teamId ||
          actorUserId === null) return invalid('Invoice collection differs from its authenticated actor.');
      evaluated = true;
      const billing = companyRoles.some(row => {
        const user = decodeValue('user', row.data['account']) as UserRef;
        return user.id === actorUserId && row.data['role'] === 'billing' && row.data['active'] === true;
      });
      const owns = customer.data['kind'] === 'individual' && contacts.some(row => {
        const account = decodeValue('user?', row.data['account'] ?? null) as UserRef | null;
        return account?.id === actorUserId && row.data['verified'] === true;
      });
      const finance = await hasRole(observed, 'invoice.finance', actorUserId);
      const works = observed.membership?.status === 'active' && employees.some(row => {
        const user = decodeValue('user', row.data['user']) as UserRef;
        if (user.id !== actorUserId || row.data['active'] !== true) return false;
        const home = decodeValue('rent_catalog.Location', row.data['home']) as { readonly id: string };
        const additional = decodeValue('rent_catalog.Location[]', row.data['locations']) as
          readonly { readonly id: string }[];
        return row.data['operator_wide'] === true || home.id === location.id ||
          additional.some(candidate => candidate.id === location.id);
      });
      if (!billing && !owns && !(finance && works)) {
        throw new StateError('forbidden', 'Invoice collection actor lacks billing, ownership or working finance authority.');
      }
      const lease: OwnerDecisionLease = { call, owner: profile.owner, staged: 0, queryIndex: 0,
        stagedIds: [], stages: Object.freeze([
          { op: 'update', model: 'invoice.Invoice' as ModelName, id: invoice.id,
            fields: Object.freeze(['next_collection']) },
          { op: 'create', model: 'invoice.Attempt' as ModelName, parent: invoiceParent,
            fields: Object.freeze(['amount', 'kind', 'reference']) },
          { op: 'update', model: 'invoice.Attempt' as ModelName, fields: Object.freeze(['delivery']) },
          { op: 'update', model: 'invoice.Invoice' as ModelName, id: invoice.id,
            fields: Object.freeze(['ledger_revision']) },
        ]), queries: Object.freeze([]) };
      const healthy = () => {
        capture(call, store); ownerHealthy(owner);
        if (owner.executingCall !== call || owner.activeOwnerDecision !== lease || owner.busy ||
            state.pending !== 0 || state.returnId !== null || owner.stage !== lease.staged) {
          return invalid('Invoice collection crossed its original serial owner stage.');
        }
      };
      // The original headers may run through the independent Require
      // observer or directly inside this complete owner decision. A write
      // lease with no queries cannot represent that ordinary source path.
      const capturedHeader = (index: 0 | 1): boolean => {
        const node = profile.sites.header[index].node;
        return owner.callGuards.some(guard => guard.name ===
          `source-require:${call.def.name}:${node.start}:${node.end}`);
      };
      const expectedAuthority = ['authorityRole',
        ...(!billing && customer.data['kind'] === 'individual' ? ['authorityOwn'] : []),
        ...(!billing && !owns && finance ? ['authorityWork'] : [])];
      const authorityQueries: string[] = [];
      let pendingQuery = false;
      const query = async (siteId: string, model: ModelName,
        parent?: Readonly<{ model: ModelName; id: RecordId }>): Promise<readonly StoredRow[]> => {
        healthy();
        const site = profile.querySites.find(candidate => candidate.id === siteId);
        const expectedParent = site?.domainKind === 'team' ? undefined :
          site?.ownerPath.length === 2 ? customerParent : invoiceParent;
        if (site === undefined || site.model !== model ||
            stableStringify(parent ?? null) !== stableStringify(expectedParent ?? null)) {
          return invalid('Invoice collection query differs from its exact source site and parent.');
        }
        if (site.stage === 'authorityRole' || site.stage === 'authorityOwn' ||
            site.stage === 'authorityWork' || site.stage === 'pendingAttempt') {
          if (owner.stage !== 0) return invalid('Invoice header query crossed its original initial stage.');
          if (site.stage === 'pendingAttempt') {
            if (pendingQuery || capturedHeader(1) ||
                (!capturedHeader(0) && authorityQueries.length !== expectedAuthority.length)) {
              return invalid('Invoice pending header query lost its original source order.');
            }
            pendingQuery = true;
          } else {
            if (capturedHeader(0) || pendingQuery ||
                expectedAuthority[authorityQueries.length] !== site.stage) {
              return invalid('Invoice authority query lost its original short-circuit source order.');
            }
            authorityQueries.push(site.stage);
          }
          const selected = await readDomain(model, parent);
          healthy(); return selected;
        }
        if (site.stage.startsWith('settlement') ? owner.stage !== 4 : owner.stage > 4) {
          return invalid('Invoice collection financial query crossed its original source stage.');
        }
        const selected = await readDomain(model, parent);
        if (model !== 'invoice.Attempt' || owner.stage < 2) { healthy(); return selected; }
        const current = await ownerOperation(owner, () => owner.session!.views.final.query({ model,
          parent: invoiceParent, authority: 'owner', archived: 'exclude',
          order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows }));
        healthy();
        const createdId = lease.stagedIds[1];
        const created = current.find(row => row.id === createdId);
        if (createdId === undefined || current.length !== selected.length + 1 ||
            selected.some(row => stableStringify(current.find(candidate => candidate.id === row.id)) !== stableStringify(row)) ||
            created === undefined || created.parent?.model !== 'invoice.Invoice' ||
            created.parent.id !== invoice.id || created.archivedAt !== null ||
            created.data['kind'] !== 'collection' || created.data['status'] !== 'pending' ||
            created.data['reference'] !== call.context.operationId ||
            stableStringify(created.data['amount']) !== stableStringify(encodeValue('money', balance))) {
          return invalid('Invoice collection post-CREATE Attempt query differs from its one original pending collection.');
        }
        return current;
      };
      const role = async (name: string, subject: UserRef): Promise<boolean> => {
        healthy();
        if (name !== 'invoice.finance' || !isUserRef(subject) || subject.id !== actorUserId ||
            ++roleUses !== 1 || owner.stage !== 0 || billing || owns) {
          return invalid('Invoice collection role differs from its original finance branch.');
        }
        const answer = await hasRole(observed, name, subject.id);
        healthy(); return answer;
      };
      const read = (model: ModelName, id: RecordId): StoredRow | null => {
        healthy(); return rows.get(key(model, id)) ?? null;
      };
      const derived = (field: 'balance' | 'received' | 'refunded' | 'collection_pending' |
        'refund_pending' | 'ledger_revision'): MoneyValue | boolean | bigint => {
        healthy();
        switch (field) {
          case 'balance': return balance;
          case 'received': return received;
          case 'refunded': return refunded;
          case 'collection_pending': return owner.stage >= 2 || attempts.some(row =>
            row.data['kind'] === 'collection' && ['pending', 'unknown'].includes(row.data['status'] as string));
          case 'refund_pending': return refundPending;
          case 'ledger_revision': return initialRevision + (owner.stage >= 4 ? 1n : 0n);
        }
      };
      const cancel = (key: string): void => {
        healthy();
        if (cancelled || owner.stage !== 0 || key !== `${invoice.id}:collection`) {
          return invalid('Invoice collection CANCEL differs from its original keyed schedule.');
        }
        cancelled = true;
      };
      const emit = (event: string, payload: Readonly<Record<string, unknown>>, occurrenceId: string): void => {
        healthy();
        if (emitted !== null || owner.stage !== 4 || event !== 'invoice.InvoiceSettlement' ||
            typeof occurrenceId !== 'string' || occurrenceId === '') {
          return invalid('Invoice collection EMIT differs from its one original settlement occurrence.');
        }
        emitted = { event, payload: deepFreeze(dataCopy(payload)), occurrenceId };
      };
      owner.activeOwnerDecision = lease;
      try {
        const answer = await input.evaluate(Object.freeze({ invoice, customer, read, query, role, derived, cancel, emit }));
        healthy();
        if (answer !== undefined) return invalid('Invoice collection original body must return void.');
      } finally { owner.activeOwnerDecision = null; }
      const observedAuthority = capturedHeader(0);
      if (observedAuthority ? authorityQueries.length !== 0 || roleUses !== 0 :
          stableStringify(authorityQueries) !== stableStringify(expectedAuthority) ||
            roleUses !== 0) {
        return invalid('Invoice collection omitted or mixed its original authority header execution.');
      }
      if (capturedHeader(1) === pendingQuery || lease.queryIndex !== 0 ||
          lease.staged !== 4 || owner.stage !== 4 || !cancelled || emitted === null) {
        return invalid('Invoice collection omitted an original query, write, role or settlement EMIT.');
      }
      const attemptId = lease.stagedIds[1];
      const delivery = owner.framework!.queued.values().next().value?.intentId;
      if (attemptId === undefined || lease.stagedIds[0] !== invoice.id ||
          lease.stagedIds[2] !== attemptId || lease.stagedIds[3] !== invoice.id ||
          owner.framework!.ordinal !== 1 || owner.framework!.queued.size !== 1 ||
          owner.framework!.skipped.size !== 0 || delivery === undefined) {
        return invalid('Invoice collection omitted its exact guarded SEND and serial Attempt effects.');
      }
      const expectedSettlement = {
        source: invoice.data['source'], invoice: invoice.id,
        revision: encodeValue('int', initialRevision + 1n), amount: invoice.data['total'],
        collected: encodeValue('money', received), refunded: encodeValue('money', refunded),
        collection_pending: true, refund_pending: refundPending, state: 'issued',
        recorded_at: new Date(call.context.now).toISOString(),
      };
      const emittedPayload = object(emitted.payload, ['value']);
      if (stableStringify(emittedPayload['value']) !== stableStringify(expectedSettlement)) {
        return invalid('Invoice collection settlement differs from its complete post-write ledger.');
      }
      state.invoiceCollectDecision = { invoice, customer, balance, received, refunded, amount: balance,
        attemptId, deliveryId: delivery, queued: true,
        eventOccurrenceId: emitted.occurrenceId, eventPayload: emitted.payload,
        attempts, credits, payments, externalRefunds };
      owner.callGuards.push(Object.freeze({ name: `invoice-collect:${profile.sites.send.id}`, evaluate: async () => {
        if (owner.finalized === null || owner.capture.poisoned || owner.activeOwnerDecision !== null) {
          return invalid('Invoice collection needs its actual finalized source effects.');
        }
        if (await store.readRevision() !== call.revision) {
          throw new StateError('conflict', 'Invoice collection moved before commit.');
        }
        for (const [identity, row] of rows) {
          const separator = identity.indexOf('\0');
          const current = await store.cohortLoad({ model: identity.slice(0, separator) as ModelName,
            id: identity.slice(separator + 1) as RecordId, expectedRevision: call.revision });
          if (stableStringify(current) !== stableStringify(row)) {
            throw new StateError('forbidden', 'Invoice collection source row changed before commit.');
          }
        }
        for (const domain of domains.values()) {
          const current = await store.query({ model: domain.model,
            ...(domain.parent === undefined ? {} : { parent: domain.parent }), authority: 'owner',
            archived: 'exclude', order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows });
          if (current.length > 4_000 || stableStringify(current) !== stableStringify(domain.rows)) {
            throw new StateError('forbidden', 'Invoice collection source domain changed before commit.');
          }
        }
        await authority.revalidate();
        if (await store.readRevision() !== call.revision) {
          throw new StateError('conflict', 'Invoice collection moved beyond commit.');
        }
        return true;
      } }));
      return true;
    });
    if (!authority.value || state.invoiceCollectDecision === undefined) {
      return invalid('Invoice collection lost its current authority or effects.');
    }
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
}

/** Complete source-bound Invoice issuance, including global number/defaults
 * selection, private line and financial censuses, and serial effects. */
export async function executeScenarioReceiptInvoiceIssueDecision(call: AdmittedCall, store: StoragePort, input: {
  readonly original: InvoiceIssueDecisionPlan;
  readonly checked: InvoiceIssueDecisionPlan;
  readonly appDefault: string;
  readonly appBaseUrl: string;
  readonly evaluate: (frame: {
    readonly invoice: StoredRow; readonly customer: StoredRow; readonly location: StoredRow;
    readonly number: string;
    readonly read: (model: ModelName, id: RecordId) => StoredRow | null;
    readonly query: (siteId: string, model: ModelName,
      parent?: Readonly<{ model: ModelName; id: RecordId }>) => Promise<readonly StoredRow[]>;
    readonly role: (name: string, subject: UserRef) => Promise<boolean>;
    readonly derived: (field: 'balance' | 'credits' | 'received' | 'refunded' |
      'collection_pending' | 'refund_pending' | 'ledger_revision' | 'total' | 'state') =>
      MoneyValue | boolean | bigint | string;
    readonly firstDefaults: () => Promise<StoredRow | null>;
    readonly emit: (event: string, payload: Readonly<Record<string, unknown>>, occurrenceId: string) => void;
    readonly schedule: (key: string, at: number, event: string,
      payload: Readonly<Record<string, unknown>>) => void;
  }) => Promise<unknown>;
}): Promise<void> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  try {
    const profile = state.bound.invoiceIssueDecision;
    if (profile === undefined || owner === undefined || owner.session === null || owner.framework === null ||
        owner.stage !== 0 || owner.busy || owner.activeOwnerDecision !== null || state.pending !== 0 ||
        state.returnId !== null || state.invoiceIssueDecision !== undefined || owner.executingCall !== call ||
        owner.maxRows !== 4_001 || owner.callGuards.length >= MAX_ITEMS - 4 ||
        typeof input.evaluate !== 'function' || typeof input.appDefault !== 'string' ||
        canonicalLocale(input.appDefault) !== input.appDefault || typeof input.appBaseUrl !== 'string') {
      return invalid('Invoice issue needs its unique live owner, locale and deployment URL.');
    }
    const original = checkInvoiceIssueDecisionPlan(dataCopy(input.original), state.bound.plan.source);
    const checked = checkInvoiceIssueDecisionPlan(dataCopy(input.checked), state.bound.plan.source);
    if (stableStringify(original) !== stableStringify(checked) ||
        stableStringify(original) !== stableStringify(profile)) {
      return invalid('Invoice issue differs from its independently checked original source.');
    }
    const refs = call.recordRefs.filter(ref => ref.param === 'invoice' && ref.model === 'invoice.Invoice');
    const ref = refs[0];
    const wire = decodeValue('invoice.Invoice', admittedInputWire(call.inputs, 'invoice')) as { readonly id: string };
    const number = admittedInputWire(call.inputs, 'number');
    if (refs.length !== 1 || ref === undefined || ref.id !== wire.id ||
        ref.expectedVersion === null || ref.row.version !== ref.expectedVersion ||
        typeof number !== 'string' || number.trim() === '') {
      return invalid('Invoice issue needs its admitted versioned Invoice and nonempty exact number.');
    }
    const load = async (model: ModelName, id: RecordId): Promise<StoredRow | null> =>
      ownerOperation(owner, () => owner.session!.views.final.get(model, id));
    const invoice = await load('invoice.Invoice' as ModelName, ref.id);
    if (invoice === null || invoice.archivedAt !== null || invoice.parent?.model !== 'customer.Customer' ||
        stableStringify(invoice) !== stableStringify(ref.row)) {
      throw new StateError('conflict', 'Issued Invoice differs from its admitted row.');
    }
    const customer = await load('customer.Customer' as ModelName, invoice.parent.id);
    const locationRef = decodeValue('rent_catalog.Location', invoice.data['location']) as { readonly id: string };
    const location = await load('rent_catalog.Location' as ModelName, locationRef.id as RecordId);
    if (customer === null || customer.archivedAt !== null || customer.parent !== null ||
        location === null || location.archivedAt !== null || location.parent !== null) {
      throw new StateError('forbidden', 'Invoice issue lacks its current Customer or Location.');
    }
    const key = (model: string, id: string) => `${model}\0${id}`;
    const rows = new Map<string, StoredRow>([[key('invoice.Invoice', invoice.id), invoice],
      [key('customer.Customer', customer.id), customer], [key('rent_catalog.Location', location.id), location]]);
    const invoiceParent = Object.freeze({ model: 'invoice.Invoice' as ModelName, id: invoice.id });
    const domains = new Map<string, { readonly model: ModelName;
      readonly parent?: Readonly<{ model: ModelName; id: RecordId }>;
      readonly rows: readonly StoredRow[] }>();
    const domainKey = (model: ModelName, parent?: Readonly<{ model: ModelName; id: RecordId }>) =>
      stableStringify([model, parent ?? null]);
    const readDomain = async (model: ModelName,
      parent?: Readonly<{ model: ModelName; id: RecordId }>): Promise<readonly StoredRow[]> => {
      const identity = domainKey(model, parent);
      let domain = domains.get(identity);
      if (domain === undefined) {
        const scanned = await ownerOperation(owner, () => owner.session!.views.final.query({ model,
          ...(parent === undefined ? {} : { parent }), authority: 'owner', archived: 'exclude',
          order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows }));
        if (scanned.length > 4_000 || scanned.some(row => row.archivedAt !== null ||
            (parent !== undefined && (row.parent?.model !== parent.model || row.parent.id !== parent.id)) ||
            (parent === undefined && model === 'invoice.Invoice' && row.parent?.model !== 'customer.Customer') ||
            (parent === undefined && model !== 'invoice.Invoice' && row.parent !== null))) {
          return invalid('Invoice issue exceeds or differs from its complete owner domain.');
        }
        domain = Object.freeze({ model, ...(parent === undefined ? {} : { parent }),
          rows: Object.freeze([...scanned]) });
        domains.set(identity, domain);
        for (const row of scanned) rows.set(key(model, row.id), row);
      }
      return domain.rows;
    };
    const lines = await readDomain('invoice.Line' as ModelName, invoiceParent);
    const allInvoices = await readDomain('invoice.Invoice' as ModelName);
    const defaultsRows = await readDomain('invoice.Defaults' as ModelName);
    const employees = await readDomain('employee.Employee' as ModelName);
    const credits = await readDomain('invoice.Credit' as ModelName, invoiceParent);
    const attempts = await readDomain('invoice.Attempt' as ModelName, invoiceParent);
    const payments = await readDomain('invoice.ExternalPayment' as ModelName, invoiceParent);
    const refunds = await readDomain('invoice.ExternalRefund' as ModelName, invoiceParent);
    const currency = decodeValue('currency', invoice.data['currency']) as string;
    const amountOf = (selected: readonly StoredRow[]) => sumMoney(selected.map(row =>
      decodeValue('money', row.data['amount']) as MoneyValue), currency);
    const total = sumMoney(lines.map(line => subtractMoney(addMoney(multiplyMoney(
      decodeValue('money', line.data['price']) as MoneyValue,
      decodeValue('decimal', line.data['quantity']) as Parameters<typeof multiplyMoney>[1]),
      decodeValue('money', line.data['tax']) as MoneyValue),
      decodeValue('money', line.data['discount']) as MoneyValue)), currency);
    const creditAmount = amountOf(credits);
    const received = addMoney(amountOf(attempts.filter(row =>
      row.data['kind'] === 'collection' && row.data['status'] === 'succeeded')), amountOf(payments));
    const refunded = addMoney(amountOf(attempts.filter(row =>
      row.data['kind'] === 'refund' && row.data['status'] === 'succeeded')), amountOf(refunds));
    const collectionPending = attempts.some(row => row.data['kind'] === 'collection' &&
      (row.data['status'] === 'pending' || row.data['status'] === 'unknown'));
    const refundPending = attempts.some(row => row.data['kind'] === 'refund' &&
      (row.data['status'] === 'pending' || row.data['status'] === 'unknown'));
    const initialRevision = decodeValue('int', invoice.data['ledger_revision']) as bigint;
    const due = decodeValue('date', invoice.data['due']) as DateValue;
    const zone = decodeValue('timezone', location.data['timezone']) as string;
    const at = local_instant(add_days(due, 1n), '00:00', zone, 'earlier').ms;
    if (at > BigInt(Number.MAX_SAFE_INTEGER) || at < BigInt(Number.MIN_SAFE_INTEGER)) {
      return invalid('Invoice issue Overdue instant exceeds the Work schedule range.');
    }
    const scheduleAt = Number(at);
    const localeOptions = { locale: null, appDefault: input.appDefault, sourceLang: 'en',
      timeZone: call.context.team?.timezone ?? 'UTC' } as const;
    const subject = formatMessage(makeMessageDescriptor('Invoice issued', { nl: 'Factuur uitgegeven' }),
      localeOptions).text;
    const path = format('/finance/invoice/{invoice}', { invoice: invoice.id });
    const body = format('{description} {url}', { description: invoice.data['description'],
      url: app_url(path, input.appBaseUrl) });
    if (invoice.data['state'] !== 'draft' || lines.length === 0 ||
        allInvoices.some(row => row.data['number'] === number)) {
      throw new StateError('rule_failed', 'Invoice issue fails its original draft, line or unique number Require.');
    }
    const memberships = scenarioReceiptMemberships(call, store);
    const actorUserId = call.context.actor?.userId ?? null, teamId = call.context.team?.teamId ?? null;
    const membership = actorUserId === null || teamId === null ? null :
      await memberships.findMembership(teamId, actorUserId);
    const context: ByContext = { actorUserId, teamId, membership, memberships };
    let evaluated = false, firstUses = 0, roleUses = 0;
    let emitted: { readonly event: string; readonly payload: Readonly<Record<string, unknown>>;
      readonly occurrenceId: string } | null = null;
    let scheduled: { readonly key: string; readonly at: number; readonly event: string;
      readonly payload: Readonly<Record<string, unknown>> } | null = null;
    const authority = await observeRowGrantAuthority(context, async observed => {
      if (evaluated || observed.actorUserId !== actorUserId || observed.teamId !== teamId ||
          actorUserId === null) return invalid('Invoice issue differs from its authenticated finance actor.');
      evaluated = true;
      const finance = await hasRole(observed, 'invoice.finance', actorUserId);
      const works = observed.membership?.status === 'active' && employees.some(row => {
        const user = decodeValue('user', row.data['user']) as UserRef;
        if (user.id !== actorUserId || row.data['active'] !== true) return false;
        const home = decodeValue('rent_catalog.Location', row.data['home']) as { readonly id: string };
        const additional = decodeValue('rent_catalog.Location[]', row.data['locations']) as
          readonly { readonly id: string }[];
        return row.data['operator_wide'] === true || home.id === location.id ||
          additional.some(candidate => candidate.id === location.id);
      });
      if (!finance || !works) {
        throw new StateError('forbidden', 'Invoice issue actor lacks finance role or current Location work scope.');
      }
      const lease: OwnerDecisionLease = { call, owner: profile.owner, staged: 0, queryIndex: 0,
        stagedIds: [], stages: Object.freeze([{ op: 'update', model: 'invoice.Invoice' as ModelName,
          id: invoice.id, fields: Object.freeze(['attempt_limit', 'issued_at', 'ledger_revision',
            'number', 'retry_delay', 'retry_until', 'state', 'total']) }]), queries: Object.freeze([]) };
      const healthy = () => {
        capture(call, store); ownerHealthy(owner);
        if (owner.executingCall !== call || owner.activeOwnerDecision !== lease || owner.busy ||
            state.pending !== 0 || state.returnId !== null || owner.stage !== lease.staged) {
          return invalid('Invoice issue crossed its original serial owner stage.');
        }
      };
      const read = (model: ModelName, id: RecordId): StoredRow | null => {
        healthy(); return rows.get(key(model, id)) ?? null;
      };
      const query = async (siteId: string, model: ModelName,
        parent?: Readonly<{ model: ModelName; id: RecordId }>): Promise<readonly StoredRow[]> => {
        healthy();
        const site = profile.querySites.find(candidate => candidate.id === siteId);
        const expectedParent = site?.domainKind === 'team' ? undefined : invoiceParent;
        if (site === undefined || site.model !== model ||
            stableStringify(parent ?? null) !== stableStringify(expectedParent ?? null) ||
            site.stage === 'defaultsFirst' && firstUses !== 1 ||
            site.stage === 'lineTotal' && (firstUses !== 1 || owner.stage !== 0) ||
            (site.stage.startsWith('balance') || site.stage.startsWith('refunded') ||
              site.stage.startsWith('settlement')) && owner.stage !== 1 ||
            ['authorityWork', 'lineCount', 'numberUnique'].includes(site.stage) && owner.stage !== 0) {
          return invalid('Invoice issue query differs from its exact source site, parent or stage.');
        }
        const selected = await readDomain(model, parent);
        healthy(); return selected;
      };
      const firstDefaults = async (): Promise<StoredRow | null> => {
        healthy();
        if (++firstUses !== 1 || owner.stage !== 0 || owner.framework!.ordinal !== 0) {
          return invalid('Invoice issue Defaults first moved from its original post-Require stage.');
        }
        const selected = defaultsRows[0] ?? null;
        healthy(); return selected;
      };
      const role = async (name: string, subject: UserRef): Promise<boolean> => {
        healthy();
        if (name !== 'invoice.finance' || !isUserRef(subject) || subject.id !== actorUserId ||
            ++roleUses > 1 || owner.stage !== 0) {
          return invalid('Invoice issue role differs from its original finance admission.');
        }
        const answer = await hasRole(observed, name, subject.id);
        healthy(); return answer;
      };
      const derived = (field: 'balance' | 'credits' | 'received' | 'refunded' |
        'collection_pending' | 'refund_pending' | 'ledger_revision' | 'total' | 'state') => {
        healthy();
        switch (field) {
          case 'credits': return creditAmount;
          case 'received': return received;
          case 'refunded': return refunded;
          case 'collection_pending': return collectionPending;
          case 'refund_pending': return refundPending;
          case 'ledger_revision': return initialRevision + (owner.stage >= 1 ? 1n : 0n);
          case 'total': return owner.stage >= 1 ? total : decodeValue('money', invoice.data['total']) as MoneyValue;
          case 'state': return owner.stage >= 1 ? 'issued' : 'draft';
          case 'balance': {
            const gross = owner.stage >= 1 ? total : decodeValue('money', invoice.data['total']) as MoneyValue;
            const outstanding = subtractMoney(subtractMoney(gross, creditAmount), received);
            return outstanding.minor > 0n ? outstanding : money(0n, currency);
          }
        }
      };
      const emit = (event: string, payload: Readonly<Record<string, unknown>>, occurrenceId: string): void => {
        healthy();
        if (emitted !== null || owner.stage !== 1 || event !== 'invoice.InvoiceSettlement' ||
            typeof occurrenceId !== 'string' || occurrenceId === '') {
          return invalid('Invoice issue EMIT differs from its original post-SET settlement.');
        }
        emitted = { event, payload: deepFreeze(dataCopy(payload)), occurrenceId };
      };
      const schedule = (scheduleKey: string, scheduleTime: number, event: string,
        payload: Readonly<Record<string, unknown>>): void => {
        healthy();
        if (scheduled !== null || emitted === null || owner.stage !== 1 ||
            owner.framework!.ordinal !== 1 || scheduleKey !== invoice.id ||
            scheduleTime !== scheduleAt || event !== 'invoice.Overdue') {
          return invalid('Invoice issue SCHEDULE differs from its original post-Mail Overdue.');
        }
        scheduled = { key: scheduleKey, at: scheduleTime, event, payload: deepFreeze(dataCopy(payload)) };
      };
      owner.activeOwnerDecision = lease;
      try {
        const answer = await input.evaluate(Object.freeze({ invoice, customer, location, number,
          read, query, role, derived, firstDefaults, emit, schedule }));
        healthy();
        if (answer !== undefined) return invalid('Invoice issue original body must return void.');
      } finally { owner.activeOwnerDecision = null; }
      const defaults = defaultsRows[0];
      if (firstUses !== 1 || defaults === undefined || owner.stage !== 1 || lease.staged !== 1 ||
          lease.stagedIds[0] !== invoice.id || owner.framework!.ordinal !== 1 ||
          owner.framework!.queued.size !== 1 || owner.framework!.skipped.size !== 0 ||
          emitted === null || scheduled === null) {
        return invalid('Invoice issue omitted Defaults, SET, settlement, Mail or Overdue schedule.');
      }
      const retryDelay = decodeValue('duration', defaults.data['retry_delay']) as bigint;
      const retryWindow = decodeValue('duration', defaults.data['retry_window']) as bigint;
      if (retryDelay <= 0n || retryWindow <= 0n) {
        return invalid('Invoice issue Defaults fail their original positive retry Require.');
      }
      const retryUntil = addDuration(makeDatetime(BigInt(call.context.now)), retryWindow);
      const expectedSettlement = {
        source: invoice.data['source'], invoice: invoice.id,
        revision: encodeValue('int', initialRevision + 1n), amount: encodeValue('money', total),
        collected: encodeValue('money', received), refunded: encodeValue('money', refunded),
        collection_pending: collectionPending, refund_pending: refundPending, state: 'issued',
        recorded_at: new Date(call.context.now).toISOString(),
      };
      const emittedPayload = object(emitted.payload, ['value']);
      if (stableStringify(emittedPayload['value']) !== stableStringify(expectedSettlement)) {
        return invalid('Invoice issue settlement differs from its complete post-SET financial ledger.');
      }
      const expectedSchedulePayload = { invoice: encodeValue('invoice.Invoice', makeRecordRef(
        'invoice.Invoice', invoice.id, BigInt(invoice.version + 1))),
        revision: encodeValue('int', BigInt(invoice.version + 1)) };
      if (stableStringify(scheduled.payload) !== stableStringify(expectedSchedulePayload)) {
        return invalid('Invoice issue Overdue payload differs from its original Invoice version.');
      }
      const queued = owner.framework!.queued.values().next().value;
      if (queued === undefined || queued.dispatchGuard !== profile.sendRule.rule) {
        return invalid('Invoice issue lost its original guarded Mail SEND.');
      }
      state.invoiceIssueDecision = { invoice, customer, location, number, defaults,
        total, credits: creditAmount, received, refunded, collectionPending, refundPending,
        initialRevision, retryUntil, subject, body, scheduleAt,
        eventOccurrenceId: emitted.occurrenceId, eventPayload: emitted.payload,
        deliveryId: queued.intentId };
      owner.callGuards.push(Object.freeze({ name: `invoice-issue:${profile.sites.mailSend.id}`, evaluate: async () => {
        if (owner.finalized === null || owner.capture.poisoned || owner.activeOwnerDecision !== null) {
          return invalid('Invoice issue needs its actual finalized source effects.');
        }
        if (await store.readRevision() !== call.revision) {
          throw new StateError('conflict', 'Invoice issue moved before commit.');
        }
        for (const [identity, row] of rows) {
          const separator = identity.indexOf('\0');
          const current = await store.cohortLoad({ model: identity.slice(0, separator) as ModelName,
            id: identity.slice(separator + 1) as RecordId, expectedRevision: call.revision });
          if (stableStringify(current) !== stableStringify(row)) {
            throw new StateError('forbidden', 'Invoice issue source row changed before commit.');
          }
        }
        for (const domain of domains.values()) {
          const current = await store.query({ model: domain.model,
            ...(domain.parent === undefined ? {} : { parent: domain.parent }), authority: 'owner',
            archived: 'exclude', order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows });
          if (current.length > 4_000 || stableStringify(current) !== stableStringify(domain.rows)) {
            throw new StateError('forbidden', 'Invoice issue source domain changed before commit.');
          }
        }
        await authority.revalidate();
        if (await store.readRevision() !== call.revision) {
          throw new StateError('conflict', 'Invoice issue moved beyond commit.');
        }
        return true;
      } }));
      return true;
    });
    if (!authority.value || state.invoiceIssueDecision === undefined) {
      return invalid('Invoice issue lost its current authority or effects.');
    }
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
}

/** The private Rent handler pairs one source-bound Mail delivery with the
 * stored Notice, and preserves the original correspondence schedule order. */
export async function executeScenarioReceiptRentNoticeDecision(call: AdmittedCall, store: StoragePort, input: {
  readonly original: RentNoticeDecisionPlan;
  readonly checked: RentNoticeDecisionPlan;
  readonly appDefault: string;
  readonly evaluate: (frame: {
    readonly event: { readonly booking: StoredRow; readonly revision: bigint };
    readonly resource: StoredRow;
    readonly location: StoredRow;
    readonly present: (field: 'subject' | 'body', value: unknown) => string;
    readonly cancel: (key: string) => void;
    readonly notice: (id: string) => void;
    readonly schedule: (key: string, at: number, event: string,
      payload: Readonly<Record<string, unknown>>) => void;
  }) => Promise<unknown>;
}): Promise<void> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  try {
    const profile = state.bound.rentNoticeDecision;
    if (profile === undefined || owner === undefined || owner.session === null || owner.framework === null ||
        owner.stage !== 0 || owner.busy || owner.activeOwnerDecision !== null || state.pending !== 0 ||
        state.returnId !== null || state.rentNoticeDecision !== undefined || owner.executingCall !== call ||
        owner.maxRows !== 4_001 || owner.callGuards.length >= MAX_ITEMS - 6 ||
        typeof input.evaluate !== 'function' || typeof input.appDefault !== 'string' ||
        canonicalLocale(input.appDefault) !== input.appDefault) {
      return invalid('Rent Notice needs its unique current Work handler and checked locale.');
    }
    const original = checkRentNoticeDecisionPlan(dataCopy(input.original), state.bound.plan.source);
    const checked = checkRentNoticeDecisionPlan(dataCopy(input.checked), state.bound.plan.source);
    if (stableStringify(original) !== stableStringify(checked) ||
        stableStringify(original) !== stableStringify(profile)) {
      return invalid('Rent Notice differs from its independently checked source.');
    }
    const source = admittedEventIntrinsic(call, 'eventTerm');
    const eventPayload = admittedWorkEventPayload(call, profile.event);
    if (source?.event !== profile.event || source.modelField.name !== 'booking' ||
        source.modelField.model !== 'rent_reservations.Booking' ||
        source.revisionField.name !== 'revision' || eventPayload === undefined) {
      return invalid('Rent Notice needs its genuine declared or scheduled Work event.');
    }
    const payload = object(eventPayload, ['booking', 'revision']);
    const bookingRef = decodeValue('rent_reservations.Booking', payload['booking']) as { readonly id: string };
    const revision = decodeValue('int', payload['revision']) as bigint;
    const admittedBooking = decodeValue('rent_reservations.Booking', admittedInputWire(call.inputs, 'booking')) as
      { readonly id: string };
    const admittedRevision = decodeValue('int', admittedInputWire(call.inputs, 'revision')) as bigint;
    const ref = call.recordRefs.find(candidate => candidate.param === 'booking' &&
      candidate.model === 'rent_reservations.Booking' && candidate.id === bookingRef.id);
    if (ref === undefined || bookingRef.id !== admittedBooking.id || revision !== admittedRevision) {
      return invalid('Rent Notice differs from the retained Work Booking and revision.');
    }
    const rows = new Map<string, StoredRow>();
    const remember = (model: string, row: StoredRow): void => { rows.set(`${model}\0${row.id}`, row); };
    const booking = await ownerOperation(owner, () => owner.session!.views.final.get(
      'rent_reservations.Booking' as ModelName, ref.id));
    if (booking === null || booking.archivedAt !== null ||
        booking.parent?.model !== 'rent_reservations.Resource' ||
        !sameModelLifetime(ref.row, booking) || stableStringify(booking) !== stableStringify(ref.row)) {
      throw new StateError('conflict', 'Rent Notice Booking differs from its admitted event source.');
    }
    remember('rent_reservations.Booking', booking);
    const resource = await ownerOperation(owner, () => owner.session!.views.final.get(
      'rent_reservations.Resource' as ModelName, booking.parent!.id));
    if (resource === null || resource.archivedAt !== null || resource.parent !== null) {
      return invalid('Rent Notice Booking lacks its original live Resource parent.');
    }
    remember('rent_reservations.Resource', resource);
    const locationRef = decodeValue('rent_catalog.Location', resource.data['location']) as { readonly id: string };
    const location = await ownerOperation(owner, () => owner.session!.views.final.get(
      'rent_catalog.Location' as ModelName, locationRef.id as RecordId));
    if (location === null || location.archivedAt !== null || location.parent !== null) {
      return invalid('Rent Notice Resource lacks its original live Location reference.');
    }
    remember('rent_catalog.Location', location);
    let sourceRow: StoredRow | null = null, handlerRow: StoredRow | null = null;
    const retained = retainedEventAdmissions.get(call);
    if (profile.owner === 'rent_reservations.correspondence') {
      if (retained?.event !== profile.event || retained.scope.app !== call.context.app ||
          retained.scope.ownerPackage !== 'rent_reservations') {
        return invalid('correspondence needs its retained declared event admission.');
      }
      sourceRow = await store.cohortLoad({ model: 'work.occurrence' as ModelName,
        id: retained.sourceOccurrenceId as RecordId, expectedRevision: call.revision });
      handlerRow = await store.cohortLoad({ model: 'work.handler_occurrence' as ModelName,
        id: retained.handlerOccurrenceId as RecordId, expectedRevision: call.revision });
      const sourceResult = sourceRow?.data['result'];
      const result = sourceResult !== null && typeof sourceResult === 'object' && !Array.isArray(sourceResult) ?
        sourceResult as Readonly<Record<string, unknown>> : null;
      const routes = result?.['handlers'];
      if (sourceRow === null || handlerRow === null || sourceRow.archivedAt !== null ||
          handlerRow.archivedAt !== null || sourceRow.id !== retained.sourceOccurrenceId ||
          handlerRow.id !== retained.handlerOccurrenceId || sourceRow.data['status'] !== 'completed' ||
          sourceRow.data['code'] !== null || sourceRow.data['message'] !== null ||
          result?.['kind'] !== 'declared-event-source' || result['event'] !== profile.event ||
          stableStringify(result['payload']) !== stableStringify(eventPayload) ||
          stableStringify(result['scope']) !== stableStringify(retained.scope) ||
          !Array.isArray(routes) || !routes.some(route => stableStringify(route) === stableStringify({
            handler: profile.owner, kind: 'ordinary', occurrenceId: retained.handlerOccurrenceId })) ||
          handlerRow.data['state'] !== 'pending' || handlerRow.data['sourceOccurrence'] !== retained.sourceOccurrenceId ||
          handlerRow.data['handler'] !== profile.owner || handlerRow.data['event'] !== profile.event ||
          stableStringify(handlerRow.data['payload']) !== stableStringify(eventPayload) ||
          handlerRow.data['scopeApp'] !== retained.scope.app ||
          handlerRow.data['scopeOwner'] !== retained.scope.owner ||
          handlerRow.data['scopeOwnerPackage'] !== retained.scope.ownerPackage) {
        return invalid('correspondence lost its physical declared Work source and handler route.');
      }
      remember('work.occurrence', sourceRow);
      remember('work.handler_occurrence', handlerRow);
    } else if (dueWorkAdmissions.get(call)?.event !== profile.event) {
      return invalid('reminder needs its original due Work schedule.');
    }
    if (await store.readRevision() !== call.revision) {
      throw new StateError('conflict', 'Rent Notice source moved beyond its Work checkpoint.');
    }
    ownerRows.set(booking, { session: owner, stage: 0, model: 'rent_reservations.Booking' as ModelName });
    const status = booking.data['status'];
    const branch: NonNullable<Capture['rentNoticeDecision']>['branch'] =
      profile.owner === 'rent_reservations.remind' ? 'reminder' : status === 'confirmed' ? 'confirmation' :
      ['cancelled', 'expired', 'no_show'].includes(String(status)) ? 'cancellation' : 'none';
    const lease: OwnerDecisionLease = { call, owner: profile.owner, staged: 0, queryIndex: 0,
      stagedIds: [], stages: branch === 'none' ? Object.freeze([]) : Object.freeze([{
        op: 'create', model: 'rent_reservations.Notice' as ModelName,
        parent: Object.freeze({ model: 'rent_reservations.Booking' as ModelName, id: booking.id }),
        fields: Object.freeze(['body', 'delivery', 'kind', 'revision', 'subject']),
      }]), queries: Object.freeze([]) };
    const localeOptions = { locale: null, appDefault: input.appDefault, sourceLang: 'en',
      timeZone: call.context.team?.timezone ?? 'UTC' } as const;
    const phrase = (en: string, nl: string) =>
      formatMessage(makeMessageDescriptor(en, { nl }), localeOptions);
    const subjectMessage = branch === 'confirmation' ? phrase('Workspace confirmed', 'Werkplek bevestigd') :
      branch === 'cancellation' ? phrase('Workspace booking changed', 'Werkplekreservering gewijzigd') :
      branch === 'reminder' ? phrase('Workspace arrival reminder', 'Herinnering werkplekaankomst') : null;
    const bodyMessage = branch === 'confirmation' ? formatMessage(makeMessageDescriptor(
      '{location}; {resource}; {from,date} {from,time} – {until,date} {until,time}; {arrival}; {terms}; /workspace/my-bookings',
      { nl: '{location}; {resource}; {from,date} {from,time} – {until,date} {until,time}; {arrival}; {terms}; /workspace/my-bookings' },
      { location: { type: 'text', value: String(location.data['name']) },
        resource: { type: 'text', value: String(resource.data['name']) },
        from: { type: 'datetime', value: decodeValue('datetime', booking.data['from']) as DatetimeValue },
        until: { type: 'datetime', value: decodeValue('datetime', booking.data['until']) as DatetimeValue },
        arrival: { type: 'text', value: String(location.data['arrival']) },
        terms: { type: 'text', value: String(booking.data['terms']) } }), localeOptions) : null;
    const subject = subjectMessage?.text ?? null;
    const body = branch === 'confirmation' ? bodyMessage!.text : branch === 'cancellation' ?
      String(booking.data['terms']) : branch === 'reminder' ? String(location.data['arrival']) : null;
    let cancelled = false, noticeId: string | null = null, scheduleAt: number | null = null;
    const presented: Array<'subject' | 'body'> = [];
    const present = (field: 'subject' | 'body', value: unknown): string => {
      if (owner.activeOwnerDecision !== lease || branch === 'none' || noticeId !== null ||
          owner.framework!.ordinal !== 1 || presented.length >= 2 ||
          field !== (presented.length === 0 ? 'subject' : 'body')) {
        return invalid('Rent Notice presentation crossed its original SEND and CREATE order.');
      }
      const expected = field === 'subject' ? subjectMessage : bodyMessage;
      const plain = field === 'body' && branch !== 'confirmation';
      if (plain) {
        if (typeof value !== 'string' || value !== body) return invalid('Rent Notice plain body changed.');
      } else {
        const carried = object(dataCopy(value), ['text', 'locale']);
        if (expected === null || carried['text'] !== expected.text || carried['locale'] !== expected.locale) {
          return invalid('Rent Notice formatted carrier differs from its original selected locale and source fields.');
        }
      }
      presented.push(field); return (field === 'subject' ? subject : body)!;
    };
    const scheduleKey = [call.context.app, 'rent_reservations',
      call.context.team?.teamId ?? call.context.app, booking.data['source']].map(part =>
      encodeURIComponent(String(part))).join('/');
    const cancel = (key: string): void => {
      if (profile.owner !== 'rent_reservations.correspondence' || cancelled ||
          owner.activeOwnerDecision !== lease || owner.stage !== 0 || owner.framework!.ordinal !== 0 ||
          key !== booking.data['source']) return invalid('Rent correspondence CANCEL changed its original booking source.');
      cancelled = true;
    };
    const notice = (id: string): void => {
      if (branch === 'none' || noticeId !== null || owner.activeOwnerDecision !== lease ||
          !cancelled && profile.owner === 'rent_reservations.correspondence' ||
          presented.length !== 2 || owner.framework!.ordinal !== 1 ||
          owner.framework!.queued.size !== 1 || owner.framework!.skipped.size !== 0 ||
          owner.stage !== 1 || lease.staged !== 1 || typeof id !== 'string' || id === '') {
        return invalid('Rent Notice CREATE omitted its exact prior guarded Mail SEND.');
      }
      noticeId = id;
    };
    const schedule = (key: string, at: number, event: string,
      scheduledPayload: Readonly<Record<string, unknown>>): void => {
      const from = decodeValue('datetime', booking.data['from']) as DatetimeValue;
      const expectedAt = Number(from.ms - 3_600_000n);
      if (branch !== 'confirmation' || noticeId === null || scheduleAt !== null ||
          owner.activeOwnerDecision !== lease || from.ms <= BigInt(call.context.now + 3_600_000) ||
          !Number.isSafeInteger(expectedAt) || at !== expectedAt || key !== booking.data['source'] ||
          event !== 'rent_reservations.Reminder' ||
          stableStringify(dataCopy(scheduledPayload)) !== stableStringify({ booking: payload['booking'], revision: payload['revision'] })) {
        return invalid('Rent correspondence schedule differs from its original future Reminder.');
      }
      scheduleAt = at;
    };
    owner.activeOwnerDecision = lease;
    try {
      const answer = await input.evaluate(Object.freeze({ event: Object.freeze({ booking, revision }),
        resource, location, present, cancel, notice, schedule }));
      if (answer !== undefined) return invalid('Rent Notice original handler must return void.');
    } finally { owner.activeOwnerDecision = null; }
    const scheduled = branch === 'confirmation' &&
      (decodeValue('datetime', booking.data['from']) as DatetimeValue).ms > BigInt(call.context.now + 3_600_000);
    const queued = owner.framework.queued.values().next().value;
    if (revision !== BigInt(booking.version) ||
        cancelled !== (profile.owner === 'rent_reservations.correspondence') ||
        noticeId === null && branch !== 'none' || noticeId !== null && branch === 'none' ||
        presented.length !== (branch === 'none' ? 0 : 2) ||
        scheduleAt !== null !== scheduled || owner.stage !== (branch === 'none' ? 0 : 1) ||
        lease.staged !== (branch === 'none' ? 0 : 1) ||
        owner.framework.ordinal !== (branch === 'none' ? 0 : 1) ||
        owner.framework.queued.size !== (branch === 'none' ? 0 : 1) ||
        owner.framework.skipped.size !== 0 ||
        branch !== 'none' && queued?.dispatchGuard !== profile.sendRules.find(rule => rule.kind === branch)?.rule) {
      return invalid('Rent Notice omitted its original Require, branch, Mail, Notice or schedule.');
    }
    state.rentNoticeDecision = { booking, resource, location, revision, branch, subject, body,
      deliveryId: queued?.intentId ?? null, noticeId, scheduleKey, scheduleAt, sourceRow, handlerRow };
    owner.callGuards.push(Object.freeze({ name: `rent-notice:${profile.sites['header']!.id}`, evaluate: async () => {
      if (owner.finalized === null || owner.capture.poisoned || owner.activeOwnerDecision !== null) {
        return invalid('Rent Notice needs its finalized source effects.');
      }
      if (await store.readRevision() !== call.revision) {
        throw new StateError('conflict', 'Rent Notice moved before commit.');
      }
      for (const [identity, row] of rows) {
        const separator = identity.indexOf('\0');
        const current = await store.cohortLoad({ model: identity.slice(0, separator) as ModelName,
          id: identity.slice(separator + 1) as RecordId, expectedRevision: call.revision });
        if (stableStringify(current) !== stableStringify(row)) {
          throw new StateError('forbidden', 'Rent Notice source row changed before commit.');
        }
      }
      if (await store.readRevision() !== call.revision) {
        throw new StateError('conflict', 'Rent Notice moved beyond commit.');
      }
      return true;
    } }));
  } catch (error) {
    if (!isAuthoredRequireFailure(error) || owner?.stage !== 0 || owner.framework?.ordinal !== 0 ||
        owner.framework.queued.size !== 0 || owner.framework.skipped.size !== 0) {
      state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true;
    }
    throw error;
  }
}

/** The private due Invoice may read its own complete balance ledger, despite
 * having no viewer actor. The authored Require and SEND use this one frozen
 * source-stage graph; the committed intent retains the original true Rule. */
export async function executeScenarioReceiptInvoiceOverdueDecision(call: AdmittedCall, store: StoragePort, input: {
  readonly original: InvoiceOverdueDecisionPlan;
  readonly checked: InvoiceOverdueDecisionPlan;
  readonly evaluate: (frame: {
    readonly event: { readonly invoice: StoredRow; readonly revision: bigint };
    readonly balance: MoneyValue;
    readonly credits: readonly StoredRow[];
    readonly attempts: readonly StoredRow[];
    readonly payments: readonly StoredRow[];
  }) => Promise<unknown>;
}): Promise<void> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  try {
    const profile = state.bound.invoiceOverdueDecision;
    if (profile === undefined || owner === undefined || owner.session === null || owner.framework === null ||
        owner.stage !== 0 || owner.busy || owner.activeOwnerDecision !== null || state.pending !== 0 ||
        state.returnId !== null || state.invoiceOverdueDecision !== undefined || owner.executingCall !== call ||
        owner.maxRows !== 4_001 || owner.callGuards.length >= MAX_ITEMS - 4 ||
        typeof input.evaluate !== 'function') {
      return invalid('overdue decision needs its unique live due Invoice and finite owner stage.');
    }
    const original = checkInvoiceOverdueDecisionPlan(dataCopy(input.original), state.bound.plan.source);
    const checked = checkInvoiceOverdueDecisionPlan(dataCopy(input.checked), state.bound.plan.source);
    if (stableStringify(original) !== stableStringify(checked) ||
        stableStringify(original) !== stableStringify(profile)) {
      return invalid('overdue decision differs from its independently checked source.');
    }
    const source = admittedEventIntrinsic(call, 'eventTerm');
    const due = dueWorkAdmissions.get(call);
    if (source?.event !== profile.event.name || source.modelField.name !== profile.event.modelField ||
        source.modelField.model !== profile.event.model || source.revisionField.name !== profile.event.revisionField ||
        due?.eventPayload === undefined) {
      return invalid('overdue decision requires its actual admitted due Work event.');
    }
    const payload = object(due.eventPayload, ['invoice', 'revision']);
    const invoiceRef = decodeValue('invoice.Invoice', payload['invoice']) as { readonly id: string };
    const revision = decodeValue('int', payload['revision']) as bigint;
    const admittedInvoice = decodeValue('invoice.Invoice', admittedInputWire(call.inputs, 'invoice')) as { readonly id: string };
    const admittedRevision = decodeValue('int', admittedInputWire(call.inputs, 'revision')) as bigint;
    const ref = call.recordRefs.find(candidate => candidate.param === 'invoice' &&
      candidate.model === 'invoice.Invoice' && candidate.id === invoiceRef.id);
    if (ref === undefined || invoiceRef.id !== admittedInvoice.id || revision !== admittedRevision) {
      return invalid('overdue decision differs from its retained Work Invoice and revision input.');
    }
    const invoice = await ownerOperation(owner, () => owner.session!.views.final.get('invoice.Invoice' as ModelName, ref.id));
    if (invoice === null || invoice.archivedAt !== null || invoice.parent?.model !== 'customer.Customer' ||
        !sameModelLifetime(ref.row, invoice) || stableStringify(invoice) !== stableStringify(ref.row)) {
      throw new StateError('conflict', 'Overdue Invoice differs from its admitted source row.');
    }
    // The original `and` short-circuits before evaluating balance on an
    // unissued invoice. Let its actual leading Require report a false branch;
    // the due runner recognizes that authored refusal and commits only Work's
    // failed terminal. Event.revision is provenance, not a version predicate.
    const issued = invoice.data['state'] === 'issued';
    const parent = Object.freeze({ model: 'invoice.Invoice' as ModelName, id: invoice.id });
    const domains = new Map<ModelName, readonly StoredRow[]>();
    for (const model of (issued ? ['invoice.Credit', 'invoice.Attempt', 'invoice.ExternalPayment'] : []) as ModelName[]) {
      const rows = await ownerOperation(owner, () => owner.session!.views.final.query({ model, parent,
        authority: 'owner', archived: 'exclude', order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows }));
      if (rows.length > 4_000 || rows.some(row => row.archivedAt !== null ||
          row.parent?.model !== 'invoice.Invoice' || row.parent.id !== invoice.id)) {
        return invalid('overdue balance exceeds or differs from its complete owner child domain.');
      }
      domains.set(model, Object.freeze([...rows]));
    }
    const credits = domains.get('invoice.Credit' as ModelName) ?? Object.freeze([]);
    const attempts = domains.get('invoice.Attempt' as ModelName) ?? Object.freeze([]);
    const payments = domains.get('invoice.ExternalPayment' as ModelName) ?? Object.freeze([]);
    const currency = decodeValue('currency', invoice.data['currency']) as string;
    const balance = (() => {
      if (!issued) return money(0n, currency);
      const total = decodeValue('money', invoice.data['total']) as MoneyValue;
      if (total.currency !== currency) return invalid('overdue Invoice total differs from its declared currency.');
      const amount = (rows: readonly StoredRow[]): MoneyValue => sumMoney(rows.map(row =>
        decodeValue('money', row.data['amount']) as MoneyValue), currency);
      const creditTotal = amount(credits);
      const successful = attempts.filter(row => row.data['kind'] === 'collection' && row.data['status'] === 'succeeded');
      const received = addMoney(amount(successful), amount(payments));
      const outstanding = subtractMoney(subtractMoney(total, creditTotal), received);
      return outstanding.minor > 0n ? outstanding : money(0n, currency);
    })();
    if (await store.readRevision() !== call.revision) {
      throw new StateError('conflict', 'Overdue balance moved beyond its admitted Work checkpoint.');
    }
    ownerRows.set(invoice, { session: owner, stage: 0, model: 'invoice.Invoice' as ModelName });
    const lease: OwnerDecisionLease = { call, owner: profile.owner, staged: 0, queryIndex: 0,
      stagedIds: [], stages: Object.freeze([]), queries: Object.freeze([]) };
    owner.activeOwnerDecision = lease;
    try {
      const answer = await input.evaluate(Object.freeze({ event: Object.freeze({ invoice, revision }),
        balance, credits, attempts, payments }));
      if (answer !== undefined) return invalid('overdue original body must return void.');
    } finally { owner.activeOwnerDecision = null; }
    const ledger = owner.framework;
    const queued = ledger.queued.values().next().value;
    if (owner.stage !== 0 || ledger.ordinal !== 1 || ledger.queued.size !== 1 ||
        ledger.skipped.size !== 0 || queued?.dispatchGuard !== profile.sendRule.rule) {
      return invalid('overdue decision omitted its one original guarded Mail SEND.');
    }
    state.invoiceOverdueDecision = { invoice, revision, balance, credits, attempts, payments,
      deliveryId: queued.intentId };
    owner.callGuards.push(Object.freeze({ name: `invoice-overdue:${profile.sites.send.id}`, evaluate: async () => {
      if (owner.finalized === null || owner.capture.poisoned || owner.activeOwnerDecision !== null) {
        return invalid('overdue decision needs actual finalized owner effects.');
      }
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Overdue balance changed before commit.');
      const currentInvoice = await store.cohortLoad({ model: 'invoice.Invoice' as ModelName,
        id: invoice.id, expectedRevision: call.revision });
      if (stableStringify(currentInvoice) !== stableStringify(invoice)) {
        throw new StateError('forbidden', 'Overdue Invoice changed before commit.');
      }
      for (const [model, frozen] of domains) {
        const current = await store.query({ model, parent, authority: 'owner', archived: 'exclude',
          order: [{ field: 'id', direction: 'asc' }], limit: owner.maxRows });
        if (current.length > 4_000 || stableStringify(current) !== stableStringify(frozen)) {
          throw new StateError('forbidden', 'Overdue balance child domain changed before commit.');
        }
      }
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Overdue balance moved beyond commit.');
      return true;
    } }));
  } catch (error) {
    // Only the original leading Require's branded false result can complete
    // as a clean due refusal. Every other engine failure poisons the owner.
    if (!isAuthoredRequireFailure(error) || owner?.stage !== 0 || owner.framework?.ordinal !== 0 ||
        owner.framework.queued.size !== 0 || owner.framework.skipped.size !== 0) {
      state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true;
    }
    throw error;
  }
}

/** Borrow only this complete root predicate domain. Source-policy collections
 * retain id order and exclude archives; final authority sees the actual final
 * owning overlay while the original query guard retains its intermediate rows. */
function predicateControlDomain(model: ModelName, domain: readonly StoredRow[], maxRows: number,
  assertHealthy: () => void, writes: readonly DomainWrite[] = []) {
  return async (requested: ModelName, parent?: Readonly<{model: ModelName; id: RecordId}>): Promise<readonly StoredRow[]> => {
    assertHealthy();
    if (parent !== undefined || requested !== model) throw new StateError('validation', 'Source collection needs its original committed query domain.');
    const rows = new Map(domain.map(row => [row.id, row]));
    for (const write of writes) if (write.model === model) {
      if (write.kind === 'remove') rows.delete(write.id);
      else rows.set(write.row.id, write.row);
    }
    const selected = [...rows.values()].filter(row => row.archivedAt === null && row.parent == null);
    if (selected.length > maxRows) throw new StateError('validation', 'Source predicate domain exceeds its owning row bound.');
    selected.sort((left, right) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
    assertHealthy(); return Object.freeze(selected);
  };
}
/** Original first-query rows reuse the installed source/ancestor projector and
 * complete Identity observation, both now and against actual final effects. */
async function observeModelQuerySourceAuthority<AllowAbsent extends boolean = false>(call: AdmittedCall, store: StoragePort, owner: ReceiptOwnerSession,
  state: Capture, model: ModelName, row: StoredRow, fields: readonly string[], pending = 0,
  predicateDomain?: readonly StoredRow[],
  decisionPolicies?: ReadonlyMap<ModelName, ViewerSourceReadPolicy>,
  sourceProducer?:ScenarioReceiptReferenceProducer, allowAbsent?:AllowAbsent,
  computedFields?:ReadonlySet<string>): Promise<{
    readonly record:AllowAbsent extends true ? ProjectedRecord | null : ProjectedRecord;
    readonly requireFields: (fields: readonly string[]) => Promise<void>; readonly revalidate: () => Promise<void>;
  }> {
  const producer = sourceProducer??querySourceProducer(call.def as GeneratedOperationDef, model);
  const policies = decisionPolicies ?? producer?.readPolicies;
  const read = policies?.get(model);
  const queryOwned = queryProducers.get(call.def as GeneratedOperationDef)?.readPolicies?.has(model) === true;
  if (producer?.app !== call.context.app || policies === undefined || read === undefined ||
      !('grants' in read) && (!queryOwned || !producer.policy.has(model)) ||
      owner.session === null || owner.callGuards.length >= MAX_ITEMS) return invalid('model query requires its installed whole source field grants.');
  const stage = owner.stage;
  const healthy = () => {
    capture(call, store); ownerHealthy(owner);
    if (owner.executingCall !== call || owner.stage !== stage || !owner.busy || state.pending !== pending || state.returnId !== null) {
      return invalid('model query source authority crossed its original owner stage.');
    }
  };
  const policyDomains = ownerPolicyDomains(owner, healthy);
  const reader = scenarioReceiptMemberships(owner.call, store), actorUserId = call.context.actor?.userId ?? null,
    teamId = call.context.team?.teamId ?? null;
  const membership = actorUserId === null || teamId === null ? null : await reader.findMembership(teamId, actorUserId); healthy();
  const context: ByContext = { actorUserId, teamId, membership, memberships: reader };
  const project = async (current: StoredRow, observed: ByContext,
    load: (model: ModelName, id: RecordId) => Promise<StoredRow | null>, assertHealthy: () => void,
    query?: (model: ModelName, parent?: Readonly<{model: ModelName; id: RecordId}>) => Promise<readonly StoredRow[]>,
    policyQuery = policyDomains.capture) => {
    try {
      return await projectInstalledSourceRowAndAncestors({ model, row: current,
        readPolicies: policies!, policy: producer.policy, context: observed, revision: call.revision,
        fence: undefined, store, rows: new Map([[`${model}\0${current.id}`, current]]),
        ownerRows: { read: load, assertHealthy, policyQuery, ...(query === undefined ? {} : { query }) } });
    } catch (error) {
      if (error instanceof FenceConflictError) throw new StateError('conflict', 'Model query source authority moved beyond its checkpoint.');
      throw error;
    }
  };
  const requiredFields = new Set(fields);
  const readable = (value: Awaited<ReturnType<typeof project>>, absent = allowAbsent === true) => value.record === null ? absent : [...requiredFields].every(field => field === 'parent'
    ? value.record!.parent !== null && value.record!.parent.model === state.bound.artifactModels.get(model)?.parent
    : ('grants' in read ? value.grants.some(grant => grant.fields.includes(field)) : true) && (field === 'id' || computedFields?.has(field)===true || Object.hasOwn(value.record!.data, field)));
  const authority = await observeRowGrantAuthority(context, observed => project(row, observed,
    async (model, id) => { healthy(); const value = await owner.session!.views.final.get(model, id); healthy(); return value; }, healthy,
    predicateDomain === undefined ? undefined : predicateControlDomain(model, predicateDomain, owner.maxRows, healthy)));
  healthy();
  if (!readable(authority.value)) throw new StateError('forbidden', 'Original model query source fields are unavailable.');
  await authority.revalidate(); healthy();
  owner.callGuards.push(Object.freeze({ name: `model-query:${call.def.name}:${model}:${row.id}:${stage}:${owner.callGuards.length}`, evaluate: async () => {
    if (owner.finalized === null) return invalid('model query source lacks actual final owner effects.');
    const final = owner.finalized;
    const finalHealthy = () => { if (owner.finalized !== final || owner.capture.poisoned) return invalid('model query final owner effects changed.'); };
    const load = async (model: ModelName, id: RecordId): Promise<StoredRow | null> => {
      finalHealthy();
      const write = final.writes.find(write => write.model === model && (write.kind === 'insert' ? write.row.id : write.id) === id);
      const current = write === undefined ? await store.cohortLoad({ model, id, expectedRevision: call.revision }) : write.kind === 'remove' ? null : write.row;
      finalHealthy(); return current;
    };
    const current = await load(model, row.id);
    if (current === null || !sameModelLifetime(row, current)) throw new StateError('forbidden', 'Original model query row lifetime changed.');
    const now = await observeRowGrantAuthority(context, observed => project(current, observed, load, finalHealthy,
      predicateDomain === undefined ? undefined : predicateControlDomain(model, predicateDomain, owner.maxRows, finalHealthy, final.writes),
      policyDomains.retained(finalHealthy, final.writes)));
    finalHealthy();
    if (!readable(now.value, allowAbsent === true && authority.value.record === null)) throw new StateError('forbidden', 'Model query source field authority changed before commit.');
    await now.revalidate(); await authority.revalidate(); finalHealthy();
    if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Model query source recheck moved beyond its original checkpoint.');
    return true;
  } }));
  return { record:authority.value.record as AllowAbsent extends true ? ProjectedRecord | null : ProjectedRecord,revalidate: authority.revalidate, requireFields: async fields => {
    healthy();
    for (const field of fields) requiredFields.add(field);
    if (!readable(authority.value)) throw new StateError('forbidden', 'Executed model query source fields are unavailable.');
    await authority.revalidate(); healthy();
  } };
}
/** A scalar LET observes ordinary DATA at its original evaluation point.
 * It grants no reference, query, framework write, or saved result. */
export interface ScenarioSourceLetDataSource {
  readonly source:ScenarioResultDisclosurePlan['source'];readonly owner:string;
  readonly node:{readonly start:number;readonly end:number};readonly stage:number;readonly binding:string;
  readonly parameter:string;readonly model:ModelName;
  readonly field:{readonly name:string;readonly type:CanTypeId};readonly valueType:CanTypeId;
}
interface SourceLetDataProducer extends ScenarioReceiptReferenceProducer {readonly sites:readonly ScenarioSourceLetDataSource[];}
const sourceLetDataProducers=new WeakMap<GeneratedOperationDef,SourceLetDataProducer>();
const consumedSourceLetData=new WeakMap<AdmittedCall,Set<string>>();
export function bindScenarioSourceLetDataProducer(def:GeneratedOperationDef,producer:SourceLetDataProducer):void{
  const bound=boundPlans.get(def);
  if(!bound?.sourceRequireOnly||invokedPlans.has(def)||sourceLetDataProducers.has(def))return invalid('Scalar LET DATA requires its uninvoked original source-only owner.');
  object(producer,['source','app','policy','readPolicies','sites']);origin(producer.source);text(producer.app);
  if(stableStringify(producer.source)!==stableStringify(bound.plan.source)||!(producer.policy instanceof Map)||!(producer.readPolicies instanceof Map))return invalid('Scalar LET DATA differs from its owning source and policies.');
  const policy=buildPolicyTable([...Map.prototype.entries.call(producer.policy)].map(([model,value])=>{
    const copied=dataCopy(value);if(copied.model!==model)return invalid('Scalar LET DATA policy differs from its owning model.');return copied;
  }),bound.canonicalModels);
  const readPolicies=captureSourceReadPolicies(producer.readPolicies);
  const sites=list(dataCopy(producer.sites)).map(value=>{
    const site=object(value,['source','owner','node','stage','binding','parameter','model','field','valueType']);origin(site['source']);
    const node=object(site['node'],['start','end']),parameter=text(site['parameter']),model=text(site['model']) as ModelName;
    const field=object(site['field'],['name','type']),name=text(field['name']),type=text(field['type']),valueType=text(site['valueType']);text(site['binding']);
    const input=bound.inputs.find(input=>input.name===parameter),declaration=bound.artifactModels.get(model)?.fields.find(field=>field.name===name);
    if(site['owner']!==def.name||stableStringify(site['source'])!==stableStringify(bound.plan.source)
        ||!Number.isSafeInteger(site['stage'])||Number(site['stage'])<0||Number(site['stage'])>=MAX_ITEMS
        ||!Number.isSafeInteger(node['start'])||!Number.isSafeInteger(node['end'])||Number(node['start'])<0||Number(node['end'])<=Number(node['start'])
        ||input?.kind!=='ref'||input.model!==model||input.nullable===true||Object.hasOwn(def.inputArrays,parameter)
        ||declaration===undefined||declaration.default?.kind==='derived'||!sourceSendFieldType(bound,model,name,type)
        ||valueType!==type&&`${valueType}?`!==type)return invalid('Scalar LET DATA lost its exact original stage, required root or stored scalar field.');
    const ancestors=new Set<ModelName>();let ancestor:ModelName|undefined=model;
    while(ancestor!==undefined){const original=bound.artifactModels.get(ancestor),read=readPolicies.get(ancestor);
      if(ancestors.has(ancestor)||original===undefined||read===undefined||read.parent!==original.parent||!('grants'in read))return invalid('Scalar LET DATA lacks its complete original source policies.');
      ancestors.add(ancestor);ancestor=original.parent as ModelName|undefined;
    }
    return deepFreeze(site) as unknown as ScenarioSourceLetDataSource;
  });
  if(sites.length>MAX_ITEMS||new Set(sites.map(site=>`${site.node.start}:${site.node.end}`)).size!==sites.length)return invalid('Scalar LET DATA has an invalid original occurrence census.');
  sourceLetDataProducers.set(def,Object.freeze({source:bound.plan.source,app:producer.app,policy,readPolicies,sites:Object.freeze(sites)}));
}
export async function executeScenarioSourceLetData(call:AdmittedCall,store:StoragePort,input:{readonly source:ScenarioSourceLetDataSource}):Promise<ProjectedRecord>{
  const state=capture(call,store),owner=ownerSessions.get(call);
  try{
    const claimed=object(input,['source']),source=dataCopy(claimed['source']),producer=sourceLetDataProducers.get(call.def as GeneratedOperationDef);
    const sites=producer?.sites.filter(site=>stableStringify(site)===stableStringify(source))??[],site=sites[0];
    if(owner===undefined||owner.session===null||!state.bound.sourceRequireOnly||producer===undefined||producer.app!==call.context.app||sites.length!==1||site===undefined
        ||owner.executingCall!==call||owner.busy||owner.capture.pending!==0||owner.stage!==site.stage)return invalid('Scalar LET DATA lacks its exact current source owner stage.');
    const consumed=consumedSourceLetData.get(call)??new Set<string>(),key=`${site.node.start}:${site.node.end}`;consumedSourceLetData.set(call,consumed);
    if(consumed.has(key))return invalid('Scalar LET DATA repeats its original declaration.');consumed.add(key);
    return await ownerOperation(owner,async()=>{
      const refs=call.recordRefs.filter(ref=>ref.param===site.parameter),ref=refs[0];
      if(refs.length!==1||ref?.model!==site.model||ref.expectedVersion===null||ref.expectedVersion!==ref.row.version)return invalid('Scalar LET DATA lost its original admitted root.');
      const row=await owner.session!.views.final.get(site.model,ref.id);ownerHealthy(owner);
      if(row===null||!sameModelLifetime(ref.row,row)||owner.stage!==site.stage)return invalid('Scalar LET DATA root lifetime or original stage changed.');
      const authority=await observeModelQuerySourceAuthority(call,store,owner,state,site.model,row,[site.field.name],0,undefined,undefined,producer);
      if(await store.readRevision()!==call.revision)throw new StateError('conflict','Scalar LET DATA moved beyond its original checkpoint.');
      return authority.record;
    },call);
  }catch(error){state.poisoned=true;if(owner!==undefined)owner.capture.poisoned=true;throw error;}
}

/** Private source-only SEND consumer. These declarations never create a
 * query plan, result association, or Bool-observer field permission. */
export interface ScenarioSourceSendQuerySource {
  readonly id:string;readonly source:ScenarioResultDisclosurePlan['source'];
  readonly node:{readonly file:number;readonly start:number;readonly end:number};
  readonly parameter:string;readonly model:ModelName;readonly parentModel:ModelName;
  readonly fields:readonly {readonly name:string;readonly type:CanTypeId}[];
  readonly order:readonly {readonly field:string;readonly direction:'asc'|'desc'}[];
}
export interface ScenarioSourceSendDataSource {
  readonly source:ScenarioResultDisclosurePlan['source'];readonly owner:string;
  readonly node:{readonly start:number;readonly end:number};readonly operation:string;readonly binding:string;
  readonly parameters:readonly {readonly name:string;readonly model:ModelName;
    readonly fields:readonly {readonly name:string;readonly type:CanTypeId}[];readonly identity?:readonly ('id'|'version')[]}[];
  readonly queries?:readonly ScenarioSourceSendQuerySource[];
}
interface SourceSendDataProducer extends ScenarioReceiptReferenceProducer {readonly sites:readonly ScenarioSourceSendDataSource[];}
const sourceSendDataProducers=new WeakMap<GeneratedOperationDef,SourceSendDataProducer>();
const sourceSendDataExecutions=new WeakMap<ReceiptOwnerSession,{readonly call:AdmittedCall;readonly source:ScenarioSourceSendDataSource;
  readonly stage:number;readonly ordinal:number;readonly queries:Set<string>;sent:boolean}>();
const consumedSourceSendData=new WeakMap<AdmittedCall,Set<string>>();
function sourceSendFieldType(bound:BoundPlan,model:ModelName,name:string,type:string):boolean{
  if(/^(int|datetime|text|email|timezone|bool|decimal|money|date|duration|currency|user)\??$/.test(type))return bound.models.get(model)?.fields.get(name)===type;
  const field=bound.artifactModels.get(model)?.fields.find(field=>field.name===name);
  if(field?.array!==undefined)return false;
  if(field?.field.kind==='enum'&&bound.models.get(model)?.fields.get(name)===type)return field.field.values.length>0;
  try{
    const parsed=parseTypeId(type),schema=bound.valueSchema,canonical=bound.canonicalModels.find(item=>item.name===model)?.fields[name];
    if(parsed.base.kind!=='nominal'||parsed.array||schema===undefined||field===undefined||field.valueType!==type
        ||canonical?.valueType!==type||parsed.nullable!==(field.nullable===true)||!Object.hasOwn(schema.enums,parsed.base.path)
        ||Object.hasOwn(schema.contracts,parsed.base.path)||Object.hasOwn(schema.aliases??{},parsed.base.path)||bound.artifactModels.has(parsed.base.path as ModelName))return false;
    const cases=schema.enums[parsed.base.path]!.cases;
    return cases.length>0&&(field.field.kind==='nominal'&&field.field.name===parsed.base.path
      ||field.field.kind==='enum'&&stableStringify(field.field.values)===stableStringify(cases));
  }catch{return false;}
}
export function bindScenarioSourceSendDataProducer(def:GeneratedOperationDef,producer:SourceSendDataProducer):void{
  const bound=boundPlans.get(def),framework=frameworkProducers.get(def);
  if(!bound?.sourceRequireOnly||invokedPlans.has(def)||sourceSendDataProducers.has(def)||framework===undefined){
    return invalid('SEND DATA needs its original uninvoked source-only framework owner.');
  }
  object(producer,['source','app','policy','readPolicies','sites']);origin(producer.source);text(producer.app);
  if(stableStringify(producer.source)!==stableStringify(bound.plan.source)||producer.app!==framework.app||!(producer.policy instanceof Map)
      ||!(producer.readPolicies instanceof Map))return invalid('SEND DATA differs from its original owner/source/policies.');
  const policy=buildPolicyTable([...Map.prototype.entries.call(producer.policy)].map(([model,value])=>{
    const copied=dataCopy(value);if(copied.model!==model)return invalid('SEND DATA policy differs from its owning model.');return copied;
  }),bound.canonicalModels);
  const readPolicies=captureSourceReadPolicies(producer.readPolicies);
  const sites=list(dataCopy(producer.sites)).map(value=>{
    const site=object(value,['source','owner','node','operation','binding','parameters',...(Object.hasOwn(value as object,'queries')?['queries']:[])]);origin(site['source']);
    if(site['owner']!==def.name||stableStringify(site['source'])!==stableStringify(bound.plan.source))return invalid('SEND DATA source owner mismatch.');
    const node=object(site['node'],['start','end']);
    if(!Number.isSafeInteger(node['start'])||!Number.isSafeInteger(node['end'])||Number(node['start'])<0||Number(node['end'])<=Number(node['start']))return invalid('SEND DATA occurrence is invalid.');
    const operation=text(site['operation']),binding=text(site['binding']);
    if(!framework.bindings.some(entry=>entry.binding===binding&&entry.targets.some(target=>target.source===operation)))return invalid('SEND DATA lacks its owning Work route.');
    const parameters=list(site['parameters']);if(parameters.length===0)return invalid('SEND DATA needs its actual source root census.');
    const names=new Set<string>();
    for(const value of parameters){
      const parameter=object(value,['name','model','fields',...(Object.hasOwn(value as object,'identity')?['identity']:[])]),name=text(parameter['name']),model=text(parameter['model']) as ModelName;
      const input=bound.inputs.find(input=>input.name===name),declaration=bound.models.get(model);
      if(names.has(name)||input?.kind!=='ref'||input.model!==model||input.nullable===true||Object.hasOwn(def.inputArrays,name)||declaration===undefined){
        return invalid('SEND DATA needs an exact required singular original model parameter.');
      }
      names.add(name);const fields=list(parameter['fields']);
      if(Object.hasOwn(parameter,'identity')){
        const identity=list(parameter['identity']);
        if(identity.length===0||identity.length>2||new Set(identity).size!==identity.length||identity.some(value=>value!=='id'&&value!=='version'))return invalid('SEND DATA has invalid admitted identity leaves.');
      }
      if(fields.length===0&&!Object.hasOwn(parameter,'identity')&&!Object.hasOwn(site,'queries'))return invalid('SEND DATA needs its exact field census.');
      const selected=new Set<string>();
      for(const value of fields){const field=object(value,['name','type']),name=text(field['name']),type=text(field['type']);
        if(selected.has(name)||!sourceSendFieldType(bound,model,name,type)||['file','secret','member','json','bytes'].includes(type.replace(/\?$/,''))){
          return invalid('SEND DATA field differs from its owning plain scalar declaration.');
        }selected.add(name);
      }
      const seen=new Set<ModelName>();let ancestor:ModelName|undefined=model;
      while(ancestor!==undefined){const original=bound.artifactModels.get(ancestor),read=readPolicies.get(ancestor);
        if(seen.has(ancestor)||original===undefined||read===undefined||read.parent!==original.parent||!('grants'in read))return invalid('SEND DATA needs complete original field and ancestor policies.');
        seen.add(ancestor);ancestor=original.parent as ModelName|undefined;
      }
    }
    if(Object.hasOwn(site,'queries')){
      const queries=list(site['queries']);if(queries.length===0||queries.length>200)return invalid('SEND DATA query census is invalid.');
      const ids=new Set<string>();
      for(const value of queries){
        const query=object(value,['id','source','node','parameter','model','parentModel','fields','order']);origin(query['source']);
        const id=text(query['id']),parameter=text(query['parameter']),model=text(query['model']) as ModelName,parentModel=text(query['parentModel']) as ModelName;
        const parent=parameters.find(value=>(value as {name:string}).name===parameter) as {model:ModelName}|undefined;
        const declaration=bound.artifactModels.get(model),interval=object(query['node'],['file','start','end']);
        if(!/^[a-f0-9]{64}$/.test(id)||ids.has(id)||parent?.model!==parentModel||declaration?.parent!==parentModel
            ||!Number.isSafeInteger(interval['file'])||Number(interval['file'])<0||!Number.isSafeInteger(interval['start'])||!Number.isSafeInteger(interval['end'])
            ||Number(interval['start'])<0||Number(interval['end'])<=Number(interval['start']))return invalid('SEND DATA query lacks its original direct contained owner.');
        ids.add(id);const fields=list(query['fields']),selected=new Set<string>();if(fields.length===0)return invalid('SEND DATA query lacks its exact field census.');
        for(const value of fields){const field=object(value,['name','type']),name=text(field['name']),type=text(field['type']);
          if(selected.has(name)||!sourceSendFieldType(bound,model,name,type))return invalid('SEND DATA query field differs from its defining scalar field.');selected.add(name);}
        const order=list(query['order']);if(order.length>1)return invalid('SEND DATA query order is not supported.');
        for(const value of order){const term=object(value,['field','direction']);if(!selected.has(text(term['field']))||!['asc','desc'].includes(text(term['direction'])))return invalid('SEND DATA query order lacks its original field.');}
        const seen=new Set<ModelName>();let ancestor:ModelName|undefined=model;
        while(ancestor!==undefined){const original=bound.artifactModels.get(ancestor),read=readPolicies.get(ancestor);
          if(seen.has(ancestor)||original===undefined||read===undefined||read.parent!==original.parent||!('grants'in read))return invalid('SEND DATA query needs complete source field and ancestor policies.');seen.add(ancestor);ancestor=original.parent as ModelName|undefined;}
      }
    }
    return deepFreeze(site) as unknown as ScenarioSourceSendDataSource;
  });
  if(new Set(sites.map(site=>`${site.node.start}:${site.node.end}`)).size!==sites.length)return invalid('SEND DATA occurrence census repeats.');
  sourceSendDataProducers.set(def,Object.freeze({source:bound.plan.source,app:producer.app,policy,readPolicies,sites:Object.freeze(sites)}));
}
/** Authorize the current source projection, then execute exactly the original
 * one SEND. Its original field grants survive the Work stage and final commit. */
export async function executeScenarioSourceSendData(call:AdmittedCall,store:StoragePort,input:{
  readonly source:ScenarioSourceSendDataSource;
  readonly execute:(rows:Readonly<Record<string,ProjectedRecord>>)=>Promise<unknown>;
}):Promise<unknown>{
  const state=capture(call,store),owner=ownerSessions.get(call);
  try{
    const supplied=object(input,['source','execute']);
    if(typeof supplied['execute']!=='function')return invalid('SEND DATA requires its original executable source callback.');
    const claimed=dataCopy(supplied['source']);
    const producer=sourceSendDataProducers.get(call.def as GeneratedOperationDef);
    const matches=producer?.sites.filter(source=>stableStringify(source)===stableStringify(claimed))??[];
    if(owner===undefined||owner.session===null||owner.framework===null||!state.bound.sourceRequireOnly||matches.length!==1||producer===undefined
        ||owner.busy||owner.capture.pending!==0||owner.executingCall!==call||sourceSendDataExecutions.has(owner)||sourceEmitDataExecutions.has(owner))return invalid('SEND DATA lacks its actual quiescent source owner.');
    const source=matches[0]!,stage=owner.stage,ordinal=owner.framework.ordinal,key=`${source.node.start}:${source.node.end}`;
    const consumed=consumedSourceSendData.get(call)??new Set<string>();consumedSourceSendData.set(call,consumed);
    if(consumed.has(key))return invalid('SEND DATA repeats its original source occurrence.');consumed.add(key);
    const rows:Record<string,ProjectedRecord>=Object.create(null);
    await ownerOperation(owner,async()=>{
      for(const parameter of source.parameters){
        const refs=call.recordRefs.filter(ref=>ref.param===parameter.name),ref=refs[0];
        if(refs.length!==1||ref?.model!==parameter.model||ref.expectedVersion===null||ref.expectedVersion!==ref.row.version)return invalid('SEND DATA lost its genuine versioned admitted root.');
        const row=await owner.session!.views.final.get(parameter.model,ref.id);ownerHealthy(owner);
        if(row===null||!sameModelLifetime(ref.row,row)||owner.stage!==stage)return invalid('SEND DATA source root lifetime changed.');
        const authority=await observeModelQuerySourceAuthority(call,store,owner,state,parameter.model,row,parameter.fields.map(field=>field.name),0,undefined,undefined,producer);
        rows[parameter.name]=authority.record;
      }
    },call);
    const active={call,source,stage,ordinal,sent:false,queries:new Set<string>()};sourceSendDataExecutions.set(owner,active);
    try{
      const result=await input.execute(Object.freeze(rows));ownerHealthy(owner);capture(call,store);
      if(sourceSendDataExecutions.get(owner)!==active||owner.executingCall!==call||owner.busy||owner.stage!==stage||owner.capture.pending!==0
          ||!active.sent||owner.framework.ordinal!==ordinal+1)return invalid('SEND DATA did not consume its exact one original Work occurrence.');
      if(await store.readRevision()!==call.revision)throw new StateError('conflict','SEND DATA moved beyond its original source checkpoint.');
      return result;
    }finally{sourceSendDataExecutions.delete(owner);}
  }catch(error){state.poisoned=true;if(owner!==undefined)owner.capture.poisoned=true;throw error;}
}

/** Read only a reached original projection inside this exact SEND argument
 * evaluation. Ordinary source grants filter rows before authored order/SELECT. */
export async function executeScenarioSourceSendQuery(call:AdmittedCall,store:StoragePort,input:{readonly id:string}):Promise<readonly ProjectedRecord[]>{
  const state=capture(call,store),owner=ownerSessions.get(call);
  try{
    const claimed=object(input,['id']),id=text(claimed['id']),active=owner===undefined?undefined:sourceSendDataExecutions.get(owner);
    const producer=sourceSendDataProducers.get(call.def as GeneratedOperationDef);
    const query=active?.source.queries?.find(query=>query.id===id);
    if(owner===undefined||owner.session===null||active?.call!==call||producer===undefined||query===undefined
        ||owner.executingCall!==call||owner.stage!==active.stage||owner.framework?.ordinal!==active.ordinal||active.sent
        ||owner.busy||state.pending!==0||active.queries.has(id))return invalid('SEND DATA query lacks its actual original argument execution.');
    active.queries.add(id);
    return await ownerOperation(owner,async()=>{
      const refs=call.recordRefs.filter(ref=>ref.param===query.parameter),ref=refs[0];
      if(refs.length!==1||ref?.model!==query.parentModel||ref.expectedVersion===null||ref.expectedVersion!==ref.row.version)return invalid('SEND DATA query lost its original versioned parent.');
      const parent=await owner.session!.views.final.get(ref.model,ref.id);ownerHealthy(owner);
      if(parent===null||!sameModelLifetime(ref.row,parent)||owner.stage!==active.stage)return invalid('SEND DATA query parent lifetime changed.');
      const rows=await owner.session!.views.final.query({model:query.model,authority:'owner',parent:{model:ref.model,id:ref.id},archived:'exclude',order:[{field:'id',direction:'asc'}],limit:owner.maxRows});ownerHealthy(owner);
      const selected:ProjectedRecord[]=[];
      for(const row of rows){
        if(row.parent?.model!==ref.model||row.parent.id!==ref.id||row.archivedAt!==null)return invalid('SEND DATA query crossed its genuine contained domain.');
        const authority=await observeModelQuerySourceAuthority(call,store,owner,state,query.model,row,query.fields.map(field=>field.name),0,undefined,undefined,producer,true);
        if(authority.record!==null)selected.push(authority.record);
      }
      if(await store.readRevision()!==call.revision)throw new StateError('conflict','SEND DATA query moved beyond its original checkpoint.');
      const model=state.bound.canonicalModels.find(model=>model.name===query.model);if(model===undefined)return invalid('SEND DATA query has no defining model.');
      return orderSourceReadRecords(Object.freeze(selected),model,query.order.length===0?[{field:'id',direction:'asc'}]:query.order);
    },call);
  }catch(error){state.poisoned=true;if(owner!==undefined)owner.capture.poisoned=true;throw error;}
}

/** EMIT uses its own source lifecycle; no SEND frame or bound provider route qualifies. */
export type ScenarioSourceEmitDataSource=Omit<ScenarioSourceSendDataSource,'operation'|'binding'|'parameters'>&{
  readonly event:string;
  readonly parameters:readonly (ScenarioSourceSendDataSource['parameters'][number]&{readonly derived?:readonly{readonly name:string;readonly type:CanTypeId}[]})[];
  readonly references?:readonly{readonly field:string;readonly parameter:string;readonly model:ModelName}[];
};
interface SourceEmitDataProducer extends ScenarioReceiptReferenceProducer{readonly sites:readonly ScenarioSourceEmitDataSource[];readonly events:readonly string[];}
const sourceEmitDataProducers=new WeakMap<GeneratedOperationDef,SourceEmitDataProducer>();
const sourceEmitDataExecutions=new WeakMap<ReceiptOwnerSession,{readonly call:AdmittedCall;readonly source:ScenarioSourceEmitDataSource;readonly stage:number;readonly ordinal:number|null;readonly queries:Set<string>;emitted:boolean;occurrence:string|null}>();
const consumedSourceEmitData=new WeakMap<AdmittedCall,Set<string>>();
export function bindScenarioSourceEmitDataProducer(def:GeneratedOperationDef,producer:SourceEmitDataProducer):void{
  const bound=boundPlans.get(def);
  if(!bound?.sourceRequireOnly||invokedPlans.has(def)||sourceEmitDataProducers.has(def)){
    return invalid('EMIT DATA needs its original uninvoked source-only declared event owner.');
  }
  object(producer,['source','app','policy','readPolicies','events','sites']);origin(producer.source);text(producer.app);
  if(stableStringify(producer.source)!==stableStringify(bound.plan.source)||!(producer.policy instanceof Map)
      ||!(producer.readPolicies instanceof Map))return invalid('EMIT DATA differs from its original owner/source/policies.');
  const policy=buildPolicyTable([...Map.prototype.entries.call(producer.policy)].map(([model,value])=>{
    const copied=dataCopy(value);if(copied.model!==model)return invalid('EMIT DATA policy differs from its owning model.');return copied;
  }),bound.canonicalModels);
  const readPolicies=captureSourceReadPolicies(producer.readPolicies);
  const events=list(dataCopy(producer.events)).map(text);if(events.length>200||new Set(events).size!==events.length)return invalid('EMIT DATA declared event census is invalid.');
  const sites=list(dataCopy(producer.sites)).map(value=>{
    const site=object(value,['source','owner','node','event','parameters',...(Object.hasOwn(value as object,'references')?['references']:[]),...(Object.hasOwn(value as object,'queries')?['queries']:[])]);origin(site['source']);
    if(site['owner']!==def.name||stableStringify(site['source'])!==stableStringify(bound.plan.source))return invalid('EMIT DATA source owner mismatch.');
    const node=object(site['node'],['start','end']);
    if(!Number.isSafeInteger(node['start'])||!Number.isSafeInteger(node['end'])||Number(node['start'])<0||Number(node['end'])<=Number(node['start']))return invalid('EMIT DATA occurrence is invalid.');
    const event=text(site['event']);if(!events.includes(event)||event.slice(0,event.lastIndexOf('.'))!==def.name.slice(0,def.name.lastIndexOf('.')))return invalid('EMIT DATA lacks its original owning declared event.');
    const parameters=list(site['parameters']);if(parameters.length===0)return invalid('EMIT DATA needs its actual source root census.');
    const names=new Set<string>();
    for(const value of parameters){
      const parameter=object(value,['name','model','fields',...(Object.hasOwn(value as object,'identity')?['identity']:[]),...(Object.hasOwn(value as object,'derived')?['derived']:[])]),name=text(parameter['name']),model=text(parameter['model']) as ModelName;
      const input=bound.inputs.find(input=>input.name===name),declaration=bound.models.get(model);
      if(names.has(name)||input?.kind!=='ref'||input.model!==model||input.nullable===true||Object.hasOwn(def.inputArrays,name)||declaration===undefined){
        return invalid('EMIT DATA needs an exact required singular original model parameter.');
      }
      names.add(name);const fields=list(parameter['fields']);
      if(Object.hasOwn(parameter,'identity')){
        const identity=list(parameter['identity']);
        if(identity.length===0||identity.length>2||new Set(identity).size!==identity.length||identity.some(value=>value!=='id'&&value!=='version'))return invalid('EMIT DATA has invalid admitted identity leaves.');
      }
      if(fields.length===0&&!Object.hasOwn(parameter,'identity')&&!Object.hasOwn(parameter,'derived')&&!Object.hasOwn(site,'queries'))return invalid('EMIT DATA needs its exact field census.');
      const selected=new Set<string>();
      for(const value of fields){const field=object(value,['name','type']),name=text(field['name']),type=text(field['type']);
        if(selected.has(name)||!sourceSendFieldType(bound,model,name,type)||['file','secret','member','json','bytes'].includes(type.replace(/\?$/,''))){
          return invalid('EMIT DATA field differs from its owning plain scalar declaration.');
        }selected.add(name);
      }
      if(Object.hasOwn(parameter,'derived')){
        const derived=list(parameter['derived']);if(derived.length===0)return invalid('EMIT DATA derived field census is empty.');
        for(const value of derived){const field=object(value,['name','type']),name=text(field['name']),type=text(field['type']);
          const original=bound.artifactModels.get(model)?.fields.find(field=>field.name===name);
          if(selected.has(name)||!['money','bool'].includes(type)||original?.default?.kind!=='derived'||original.serverOnly!==true
              ||!sourceSendFieldType(bound,model,name,type))return invalid('EMIT DATA computed grant differs from its original derived scalar.');
          selected.add(name);
        }
      }
      const seen=new Set<ModelName>();let ancestor:ModelName|undefined=model;
      while(ancestor!==undefined){const original=bound.artifactModels.get(ancestor),read=readPolicies.get(ancestor);
        if(seen.has(ancestor)||original===undefined||read===undefined||read.parent!==original.parent||!('grants'in read))return invalid('EMIT DATA needs complete original field and ancestor policies.');
        seen.add(ancestor);ancestor=original.parent as ModelName|undefined;
      }
    }
    if(Object.hasOwn(site,'queries')){
      const queries=list(site['queries']),ids=new Set<string>();if(queries.length===0||queries.length>200)return invalid('EMIT DATA aggregate census is invalid.');
      for(const value of queries){
        const query=object(value,['id','source','node','parameter','model','parentModel','fields','order']);
        const id=text(query['id']),parameter=text(query['parameter']),model=text(query['model']) as ModelName,parentModel=text(query['parentModel']) as ModelName;
        const root=parameters.find(value=>(value as {name:string}).name===parameter) as Record<string,unknown>|undefined;
        const node=object(query['node'],['file','start','end']);origin(query['source']);
        if(!/^[a-f0-9]{64}$/.test(id)||ids.has(id)||root?.['model']!==parentModel||bound.artifactModels.get(model)?.parent!==parentModel
            ||!Number.isSafeInteger(node['file'])||!Number.isSafeInteger(node['start'])||!Number.isSafeInteger(node['end'])
            ||Number(node['file'])<0||Number(node['start'])<0||Number(node['end'])<=Number(node['start'])
            ||list(query['order']).length!==0)return invalid('EMIT DATA aggregate differs from its original complete child domain.');
        ids.add(id);const fields=list(query['fields']),seen=new Set<string>();if(fields.length===0)return invalid('EMIT DATA aggregate has no actual scalar field census.');
        for(const value of fields){const field=object(value,['name','type']),name=text(field['name']),type=text(field['type']);
          if(seen.has(name)||!sourceSendFieldType(bound,model,name,type)||bound.artifactModels.get(model)?.fields.find(field=>field.name===name)?.default?.kind==='derived')return invalid('EMIT DATA aggregate field differs from its original stored scalar.');
          seen.add(name);
        }
        let ancestor:ModelName|undefined=model;const ancestors=new Set<ModelName>();
        while(ancestor!==undefined){const original=bound.artifactModels.get(ancestor),read=readPolicies.get(ancestor);
          if(ancestors.has(ancestor)||original===undefined||read===undefined||read.parent!==original.parent||!('grants'in read))return invalid('EMIT DATA aggregate needs complete independent source policies.');
          ancestors.add(ancestor);ancestor=original.parent as ModelName|undefined;
        }
      }
    }
    if(Object.hasOwn(site,'references')){
      const references=list(site['references']),fields=new Set<string>();if(references.length===0||references.length>200)return invalid('EMIT DATA reference census is invalid.');
      for(const value of references){
        const reference=object(value,['field','parameter','model']),field=text(reference['field']),parameter=text(reference['parameter']),model=text(reference['model']);
        const input=bound.inputs.find(input=>input.name===parameter);
        if(fields.has(field)||input?.kind!=='ref'||input.model!==model||input.nullable===true||Object.hasOwn(def.inputArrays,parameter)||!bound.models.has(model as ModelName))return invalid('EMIT DATA reference lost its exact original singular model parameter.');
        fields.add(field);
      }
    }
    return deepFreeze(site) as unknown as ScenarioSourceEmitDataSource;
  });
  if(new Set(sites.map(site=>`${site.node.start}:${site.node.end}`)).size!==sites.length)return invalid('EMIT DATA occurrence census repeats.');
  sourceEmitDataProducers.set(def,Object.freeze({source:bound.plan.source,app:producer.app,policy,readPolicies,events:Object.freeze(events),sites:Object.freeze(sites)}));
}
export async function executeScenarioSourceEmitData(call:AdmittedCall,store:StoragePort,input:{
  readonly source:ScenarioSourceEmitDataSource;
  readonly execute:(rows:Readonly<Record<string,ProjectedRecord>>)=>Promise<unknown>;
}):Promise<unknown>{
  const state=capture(call,store),owner=ownerSessions.get(call);
  try{
    const supplied=object(input,['source','execute']);
    if(typeof supplied['execute']!=='function')return invalid('EMIT DATA requires its original executable source callback.');
    const claimed=dataCopy(supplied['source']);
    const producer=sourceEmitDataProducers.get(call.def as GeneratedOperationDef);
    const matches=producer?.sites.filter(source=>stableStringify(source)===stableStringify(claimed))??[];
    if(owner===undefined||owner.session===null||!state.bound.sourceRequireOnly||matches.length!==1||producer===undefined||producer.app!==call.context.app
        ||owner.busy||owner.capture.pending!==0||owner.executingCall!==call||sourceEmitDataExecutions.has(owner)||sourceSendDataExecutions.has(owner))return invalid('EMIT DATA lacks its actual quiescent source owner.');
    const source=matches[0]!,stage=owner.stage,ordinal=owner.framework?.ordinal??null,key=`${source.node.start}:${source.node.end}`;
    const consumed=consumedSourceEmitData.get(call)??new Set<string>();consumedSourceEmitData.set(call,consumed);
    if(consumed.has(key))return invalid('EMIT DATA repeats its original source occurrence.');consumed.add(key);
    const rows:Record<string,ProjectedRecord>=Object.create(null);
    await ownerOperation(owner,async()=>{
      for(const parameter of new Set((source.references??[]).map(reference=>reference.parameter))){
        const declaration=source.references!.find(reference=>reference.parameter===parameter)!,refs=call.recordRefs.filter(ref=>ref.param===parameter),ref=refs[0];
        if(refs.length!==1||ref?.model!==declaration.model||ref.expectedVersion===null||ref.expectedVersion!==ref.row.version)return invalid('EMIT reference lost its genuine admitted root.');
        const row=await owner.session!.views.final.get(ref.model,ref.id);ownerHealthy(owner);
        if(row===null||row.archivedAt!==null||!sameModelLifetime(ref.row,row)||owner.stage!==stage)return invalid('EMIT reference root lifetime changed.');
      }
      for(const parameter of source.parameters){
        const refs=call.recordRefs.filter(ref=>ref.param===parameter.name),ref=refs[0];
        if(refs.length!==1||ref?.model!==parameter.model||ref.expectedVersion===null||ref.expectedVersion!==ref.row.version)return invalid('EMIT DATA lost its genuine versioned admitted root.');
        const row=await owner.session!.views.final.get(parameter.model,ref.id);ownerHealthy(owner);
        if(row===null||!sameModelLifetime(ref.row,row)||owner.stage!==stage)return invalid('EMIT DATA source root lifetime changed.');
        const computed=new Set((parameter.derived??[]).map(field=>field.name));
        const authority=await observeModelQuerySourceAuthority<false>(call,store,owner,state,parameter.model,row,[...parameter.fields.map(field=>field.name),...computed],0,undefined,undefined,producer,false,computed);
        rows[parameter.name]=authority.record;
      }
    },call);
    const active={call,source,stage,ordinal,queries:new Set<string>(),emitted:false,occurrence:null as string|null};sourceEmitDataExecutions.set(owner,active);
    try{
      const result=await input.execute(Object.freeze(rows));ownerHealthy(owner);capture(call,store);
      if(sourceEmitDataExecutions.get(owner)!==active||owner.executingCall!==call||owner.busy||owner.stage!==stage||owner.capture.pending!==0
          ||!active.emitted||active.occurrence===null||(owner.framework?.ordinal??null)!==ordinal)return invalid('EMIT DATA did not consume its exact one original declared event occurrence.');
      if(await store.readRevision()!==call.revision)throw new StateError('conflict','EMIT DATA moved beyond its original source checkpoint.');
      return result;
    }finally{sourceEmitDataExecutions.delete(owner);}
  }catch(error){state.poisoned=true;if(owner!==undefined)owner.capture.poisoned=true;throw error;}
}

/** Complete DATA domain inside one original EMIT argument evaluation.
 * A hidden required aggregate row refuses rather than changing its total. */
export async function executeScenarioSourceEmitQuery(call:AdmittedCall,store:StoragePort,input:{readonly id:string}):Promise<readonly ProjectedRecord[]>{
  const state=capture(call,store),owner=ownerSessions.get(call);
  try{
    const claimed=object(input,['id']),id=text(claimed['id']),active=owner===undefined?undefined:sourceEmitDataExecutions.get(owner);
    const producer=sourceEmitDataProducers.get(call.def as GeneratedOperationDef),query=active?.source.queries?.find(query=>query.id===id);
    if(owner===undefined||owner.session===null||active?.call!==call||producer===undefined||query===undefined
        ||owner.executingCall!==call||owner.stage!==active.stage||(owner.framework?.ordinal??null)!==active.ordinal||active.emitted
        ||owner.busy||state.pending!==0||active.queries.has(id))return invalid('EMIT DATA aggregate lacks its actual original source lease.');
    active.queries.add(id);
    return await ownerOperation(owner,async()=>{
      const refs=call.recordRefs.filter(ref=>ref.param===query.parameter),ref=refs[0];
      if(refs.length!==1||ref?.model!==query.parentModel||ref.expectedVersion===null||ref.expectedVersion!==ref.row.version)return invalid('EMIT DATA aggregate lost its original versioned parent.');
      const parent=await owner.session!.views.final.get(ref.model,ref.id);ownerHealthy(owner);
      if(parent===null||!sameModelLifetime(ref.row,parent)||owner.stage!==active.stage)return invalid('EMIT DATA aggregate parent lifetime changed.');
      const rows=await owner.session!.views.final.query({model:query.model,authority:'owner',parent:{model:ref.model,id:ref.id},archived:'exclude',order:[{field:'id',direction:'asc'}],limit:owner.maxRows});ownerHealthy(owner);
      const projected:ProjectedRecord[]=[];
      for(const row of rows){
        if(row.parent?.model!==ref.model||row.parent.id!==ref.id||row.archivedAt!==null)return invalid('EMIT DATA aggregate crossed its exact contained domain.');
        const authority=await observeModelQuerySourceAuthority(call,store,owner,state,query.model,row,query.fields.map(field=>field.name),0,undefined,undefined,producer);
        projected.push(authority.record);
      }
      if(await store.readRevision()!==call.revision)throw new StateError('conflict','EMIT DATA aggregate moved beyond its original checkpoint.');
      return Object.freeze(projected);
    },call);
  }catch(error){state.poisoned=true;if(owner!==undefined)owner.capture.poisoned=true;throw error;}
}

/** Called only after the original event's genuine payload and Work routes are checked. */
export function consumeScenarioSourceEmitData(call:AdmittedCall,store:StoragePort,input:{readonly source:ScenarioSourceEmitDataSource;readonly event:string;readonly occurrence:string}):void{
  const state=capture(call,store),owner=ownerSessions.get(call);
  try{
    const claimed=object(input,['source','event','occurrence']),active=owner===undefined?undefined:sourceEmitDataExecutions.get(owner);
    if(owner===undefined||active?.call!==call||active.emitted||owner.executingCall!==call||owner.busy||owner.capture.pending!==0
        ||owner.stage!==active.stage||(owner.framework?.ordinal??null)!==active.ordinal||input.event!==active.source.event
        ||stableStringify(dataCopy(claimed['source']))!==stableStringify(active.source))return invalid('EMIT DATA lacks its exact current original occurrence.');
    active.occurrence=text(claimed['occurrence']);active.emitted=true;ownerHealthy(owner);
  }catch(error){state.poisoned=true;if(owner!==undefined)owner.capture.poisoned=true;throw error;}
}

/** One actual reached source-copy item consumes DATA authority once for its
 * whole ordered field census. Its original grant guard survives the callback;
 * its source/target association survives saved projection. */
export async function executeScenarioReceiptSourceCopy(call:AdmittedCall,store:StoragePort,input:{
  readonly loop:string;readonly row:StoredRow;readonly execute:()=>Promise<StoredRow>;
}):Promise<void>{
  const state=capture(call,store),owner=ownerSessions.get(call);
  try{
    if(owner===undefined||owner.session===null)return invalid('Source copy needs its actual owner session.');
    ownerHealthy(owner);
    let copies=sourceCopyCaptures.get(owner);
    if(copies===undefined){copies={active:false,roots:[],entries:[]};sourceCopyCaptures.set(owner,copies);}
    const loop=state.bound.plan.sourceLoops?.loops.find(loop=>loop.id===input.loop),copy=loop?.copy;
    const issued=ownerRows.get(input.row),stage=owner.stage;
    const root=call.recordRefs.find(ref=>ref.param===loop?.parameter);
    const child=owner.calls.find(entry=>entry.caller===call.def.name&&entry.target===copy?.target);
    if(copies.active||owner.busy||state.pending!==0||state.returnId!==null||owner.executingCall!==call
        ||loop===undefined||copy===undefined||issued?.session!==owner||issued.stage!==stage||issued.model!==loop.model
        ||input.row.archivedAt!==null||root?.model!==loop.parentModel||input.row.parent?.model!==root.model||input.row.parent.id!==root.id
        ||child===undefined||copies.entries.length>=loop.maximum||copies.entries.some(entry=>entry.loop===loop.id&&entry.source.id===input.row.id)){
      return invalid('Source copy lacks its original unique current-stage contained item and completed child.');
    }
    copies.active=true;
    try{
      await ownerOperation(owner,async()=>{
        const savedRoot=copies.roots.find(saved=>saved.loop===loop.id);
        if(savedRoot===undefined){
          const currentRoot=await owner.session!.views.final.get(root.model,root.id);
          ownerHealthy(owner);
          if(currentRoot===null||currentRoot.archivedAt!==null||!sameModelLifetime(currentRoot,root.row)
              ||owner.stage!==stage)return invalid('Source copy root differs from its original admitted parameter.');
          copies.roots.push({loop:loop.id,parameter:loop.parameter,model:root.model,row:root.row});
        }else if(savedRoot.row.id!==root.id||savedRoot.model!==root.model||savedRoot.parameter!==loop.parameter){
          return invalid('Source copy root changed across issued items.');
        }
        await observeModelQuerySourceAuthority(call,store,owner,state,loop.model as ModelName,input.row,copy.fields.map(field=>field.name));
      },call);
      const target=await input.execute();ownerHealthy(owner);capture(call,store);
      const produced=ownerRows.get(target);
      if(owner.stage!==stage+1||produced?.session!==owner||produced.stage!==owner.stage||produced.model!==copy.model
          ||target.parent?.model!==loop.parentModel||target.parent.id!==modelResultWire(child.result)
          ||target.archivedAt!==null||copy.fields.some(field=>state.bound.models.get(loop.model as ModelName)?.fields.get(field.name)!==field.type
            ||!Object.hasOwn(input.row.data,field.name)||stableStringify(target.data[field.name])!==stableStringify(input.row.data[field.name]))){
        return invalid('Source copy did not produce its exact one original child-owned constructor.');
      }
      copies.entries.push({loop:loop.id,model:loop.model as ModelName,source:input.row,target});
    }finally{copies.active=false;}
  }catch(error){state.poisoned=true;if(owner!==undefined)owner.capture.poisoned=true;throw error;}
}

/** DESIGN442 guard/presence-consumed owner decision: a marked first-query
 * occurrence of the confined single-query decision shape evaluates its
 * declared control reads as the consuming `Require` decision, never as a
 * viewer grant. Stored `Require` reads ride their bound execution
 * dependency for the same query; bare presence consumes none, so any
 * execution read for the query refuses the presence mark. The returned
 * policies augment only this query's model entry with one decision grant
 * over exactly the declared decision fields. The grant verifies a genuine
 * recorded fact — the row id belongs to this owner decision's issued rows
 * at this revision — so it is neither actor substitution (the null-actor
 * context is untouched), nor a model-wide grant, nor bool-true authority.
 * Observation, requireFields and finalize revalidation all reuse
 * observeModelQuerySourceAuthority above; ordinary viewer behavior is
 * unchanged whenever this returns undefined. */
function guardConsumedDecisionPolicies(call: AdmittedCall, owner: ReceiptOwnerSession,
  state: Capture, plan: ScenarioReceiptQueryPlan, fields: readonly string[],
  issuedIds: ReadonlySet<RecordId>): ReadonlyMap<ModelName, ViewerSourceReadPolicy> | undefined {
  const producer = queryProducers.get(call.def as GeneratedOperationDef);
  const marked = producer?.first?.find(value => value.queryId === plan.id);
  const stored = marked?.guardConsumed === true, presence = marked?.presenceConsumed === true;
  const countFirstSeat = countFirstSeatProfile(call.def as GeneratedOperationDef, state.bound);
  const countExecution = state.queries[0], firstExecution = state.queries[1];
  const selectedIndex = firstExecution?.selectedIndices[0];
  const selected = selectedIndex === undefined ? undefined : firstExecution?.candidates[selectedIndex]?.row;
  const selectedSeatGuard = stored && countFirstSeat?.first.id === plan.id && owner.stage === 0 &&
    countExecution?.plan.id === countFirstSeat.count.id && countExecution.stage === owner.stage &&
    countExecution.ownerDecision && countExecution.complete && countExecution.countSelected &&
    firstExecution?.plan.id === plan.id && firstExecution.complete && firstExecution.firstSelected &&
    firstExecution.owner === owner && firstExecution.stage === owner.stage && firstExecution.ownerDecision && selected !== undefined &&
    issuedIds.size === 1 && issuedIds.has(selected.id);
  if (!stored && !presence || state.bound.resultModel !== undefined ||
      (state.bound.plan.queries?.length ?? 0) !== 1 && !selectedSeatGuard ||
      producer?.readPolicies === undefined) return undefined;
  // Contained queries additionally require the exact admitted versioned
  // parent reference (the same checks as resolveQueryParent); any other
  // parent origin stays refused. The decision grant then verifies each
  // observed child row's parent linkage against that admitted parent, so
  // the mark never becomes model-wide access.
  let admittedParent: { readonly model: ModelName; readonly id: string } | undefined;
  if (plan.parent !== undefined) {
    if (plan.parent.origin.kind !== 'admitted-reference') return undefined;
    const parameter = plan.parent.origin.parameter;
    const references = call.recordRefs.filter(reference => reference.param === parameter);
    const reference = references[0];
    // The issued reference must be exactly the declared input model: the
    // plan parent selects either that row itself or its immutable parent
    // linkage, never an unrelated child of the parent model.
    const declared = queryParentInputModel(call.def as GeneratedOperationDef, parameter, plan.parent.model,
      state.bound.artifactModels);
    if (references.length !== 1 || reference === undefined ||
        reference.expectedVersion === null || reference.row.id !== reference.id ||
        reference.row.version !== reference.expectedVersion ||
        declared === undefined || reference.model !== declared) {
      return undefined;
    }
    // Direct same-model inputs resolve to the admitted row itself; a
    // one-hop navigation resolves to the admitted row's immutable parent
    // linkage, verified against the plan parent model here.
    const navigated = reference.model === plan.parent.model
      ? { model: reference.model, id: reference.id }
      : state.bound.artifactModels.get(reference.model)?.parent === plan.parent.model &&
        reference.row.parent?.model === plan.parent.model
        ? { model: plan.parent.model, id: reference.row.parent.id } : undefined;
    if (navigated === undefined) return undefined;
    admittedParent = navigated;
  }
  const executions = referenceProducers.get(call.def as GeneratedOperationDef)?.boundExecutionDependencies;
  const executionFields = [...executions?.values() ?? []].filter(value => value.association.queryId === plan.id)
    .map(value => value.association.dependency.field);
  if (stored !== (executionFields.length !== 0)) return undefined;
  const declared = new Set([...plan.dependencies.filter(dependency =>
    dependency.role === 'control' && dependency.field !== 'parent').map(dependency => dependency.field),
    ...(stored ? executionFields : [])]);
  if (!fields.every(field => declared.has(field))) return undefined;
  const read = producer.readPolicies.get(plan.model);
  if (read === undefined || !('grants' in read)) return undefined;
  if ([...declared].some(field => read.secretFields.some(secret => secret === field ||
      secret.startsWith(`${field}.`) || field.startsWith(`${secret}.`)))) return undefined;
  const stage = owner.stage;
  const decisionGrant = Object.freeze({ fields: Object.freeze([...declared]),
    read: async (observation: { readonly row: StoredRow }): Promise<boolean> => {
      if (!issuedIds.has(observation.row.id)) return false;
      const issued = ownerRows.get(observation.row);
      if (issued !== undefined && (issued.session !== owner || issued.stage !== stage ||
          issued.model !== plan.model)) return false;
      // Contained grants additionally pin the observed child row to the
      // admitted parent; rows from any other parent stay refused even
      // when issued in the same stage.
      if (admittedParent !== undefined && (observation.row.parent?.model !== admittedParent.model ||
          observation.row.parent?.id !== admittedParent.id)) return false;
      return true;
    } });
  const policies = new Map(producer.readPolicies);
  policies.set(plan.model, Object.freeze({ ...read,
    fields: read.fields, secretFields: read.secretFields,
    grants: Object.freeze([...read.grants, decisionGrant]) }));
  return policies;
}
/** Resolve only the checked source selector while the actual owner query is
 * busy. Its parent remains a retained authority witness even for zero rows. */
async function resolveQueryParent(call: AdmittedCall, store: StoragePort, owner: ReceiptOwnerSession,
  state: Capture, execution: QueryExecution): Promise<{ model: ModelName; id: RecordId } | undefined> {
  const parent = execution.plan.parent;
  if (parent === undefined) return undefined;
  const healthy = () => {
    capture(call, store); ownerHealthy(owner);
    if (owner.executingCall !== call || owner.stage !== execution.stage || !owner.busy || state.pending !== 0 || state.returnId !== null) {
      return invalid('query parent crossed its original owner stage.');
    }
  };
  healthy();
  let id: RecordId, original: StoredRow | undefined;
  if (parent.origin.kind === 'admitted-reference') {
    const parameter = parent.origin.parameter;
    const references = call.recordRefs.filter(ref => ref.param === parameter);
    const reference = references[0];
    const declared = queryParentInputModel(call.def as GeneratedOperationDef, parameter, parent.model,
      state.bound.artifactModels);
    if (references.length !== 1 || reference === undefined ||
        reference.expectedVersion === null || reference.row.id !== reference.id || reference.row.version !== reference.expectedVersion ||
        declared === undefined || reference.model !== declared) {
      return invalid('query parent requires its exact admitted versioned reference.');
    }
    if (reference.model === parent.model) {
      id = reference.id; original = reference.row;
    } else if (state.bound.artifactModels.get(reference.model)?.parent === parent.model &&
        reference.row.parent?.model === parent.model) {
      // One-hop navigation: the admitted row is version-pinned and its
      // parent linkage immutable, so the navigated parent id is exact for
      // this call; no same-model lifetime witness exists for the hop.
      id = reference.row.parent.id; original = undefined;
    } else {
      return invalid('query parent requires its exact admitted versioned reference.');
    }
  } else {
    const dependencyId = parent.origin.dependencyId;
    const observations = state.observations.filter(observation => observation.dependencyId === dependencyId);
    const observation = observations[0], issued = observation === undefined ? undefined : storedParentInputs.get(observation);
    const reference = state.bound.referenceDependencies.get(dependencyId);
    if (observations.length !== 1 || observation === undefined || issued?.call !== call || issued.owner !== owner ||
        issued.stage !== execution.stage || reference === undefined || reference.profile.target !== parent.model ||
        reference.profile.array || reference.profile.nullable || ownerRows.get(issued.row)?.session !== owner ||
        ownerRows.get(issued.row)?.stage !== execution.stage || ownerRows.get(issued.row)?.model !== observation.model) {
      return invalid('query parent requires its one genuine same-stage stored reference observation.');
    }
    await issued.revalidate(); healthy();
    const wire = storedReferenceWire(reference.profile, observation.row) as { id: RecordId };
    id = wire.id;
    const source = await owner.session!.views.final.get(observation.model, observation.row.id); healthy();
    if (source === null || !sameModelLifetime(observation.row, source) || stableStringify(source) !== stableStringify(observation.row)) {
      return invalid('query parent source differs from its original observation stage.');
    }
    await observeModelQuerySourceAuthority(call, store, owner, state, observation.model, source, [reference.profile.field]); healthy();
  }
  const row = await owner.session!.views.final.get(parent.model, id); healthy();
  if (row === null || row.archivedAt !== null || original !== undefined && !sameModelLifetime(original, row)) {
    throw new StateError('forbidden', 'Query parent lifetime is unavailable.');
  }
  await observeModelQuerySourceAuthority(call, store, owner, state, parent.model, row, []); healthy();
  execution.parent = deepFreeze(dataCopy({ model: parent.model, row,
    secretFields: [...state.bound.models.get(parent.model)!.secrets] }));
  return { model: parent.model, id };
}
/** Runs the real viewer engine over this transaction's complete bounded owner
 * stage. Native source runs once, sequentially; handles preserve original rows. */
export async function executeScenarioReceiptQuery(call: AdmittedCall, store: StoragePort, input: {
  readonly queryId: string;
  readonly predicate: (candidate: { readonly slot: ScenarioReceiptQuerySlot; readonly record: ProjectedRecord }) => boolean | Promise<boolean>;
}): Promise<ScenarioReceiptQueryResult> {
  return executeScenarioReceiptQueryMode(call, store, input, false);
}
/** The complete genuine domain precedes its stored-bool lambda. Only the
 * visited prefix reads CONTROL; the first true skips every later predicate. */
export async function executeScenarioReceiptAny(call: AdmittedCall, store: StoragePort, input: {
  readonly queryId: string;
  readonly predicate: (candidate: { readonly slot: ScenarioReceiptQuerySlot; readonly record: ProjectedRecord }) => boolean | Promise<boolean>;
}): Promise<boolean> {
  const result = await executeScenarioReceiptQueryMode(call, store, input, true);
  return result.count !== 0;
}
/** Exact owner-domain observation for a checked mutation decision. The caller
 * owns the active stage, bounded domain and commit fence; this path performs
 * no viewer projection or source read-policy evaluation. */
async function observeOwnerDecisionQuery(domain: readonly StoredRow[], model: CanonicalModelDescriptor,
  plan: ScenarioReceiptQueryPlan, revision: AdmittedCall['revision'],
  predicate: (record: ProjectedRecord, row: StoredRow) => boolean | Promise<boolean>): Promise<ObservedQueryResult> {
  const candidates: Array<{ row: StoredRow; record: ProjectedRecord; matched: boolean }> = [];
  for (const row of domain) {
    const record = projectSourceRowFields(row, [{ fields: Object.keys(row.data) }], []);
    const matched = await predicate(record, row);
    if (typeof matched !== 'boolean') return invalid('owner decision query predicate requires bool.');
    candidates.push({ row, record, matched });
  }
  const selected = candidates.map((candidate, index) => ({ ...candidate, index }))
    .filter(candidate => candidate.matched);
  const ordered = orderSourceReadRecords(selected.map(candidate => candidate.record), model,
    plan.order.length === 0 ? [{ field: 'id', direction: 'asc' }] : plan.order);
  if (plan.limit !== null && ordered.length > plan.limit) return invalid('owner decision query exceeds its declared limit.');
  const selectedIndices = ordered.map(record => selected.find(candidate => candidate.record === record)!.index);
  return { records: [...ordered], revision, candidates, selectedIndices };
}

async function executeScenarioReceiptQueryMode(call: AdmittedCall, store: StoragePort, input: {
  readonly queryId: string;
  readonly predicate: (candidate: { readonly slot: ScenarioReceiptQuerySlot; readonly record: ProjectedRecord }) => boolean | Promise<boolean>;
}, any: boolean): Promise<ScenarioReceiptQueryResult> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  try {
    object(input, ['queryId', 'predicate']);
    if (owner === undefined || owner.session === null || state.returnId !== null || typeof input.predicate !== 'function') return invalid('query requires the actual active owner call and source predicate.');
    const plan = state.bound.plan.queries?.find(query => query.id === input.queryId);
    const producer = queryProducers.get(call.def as GeneratedOperationDef);
    const selection = querySelections.get(call.def as GeneratedOperationDef)?.get(input.queryId);
    const anyProfile = state.bound.anyQueries.get(input.queryId);
    if (plan === undefined || producer === undefined || producer.app !== call.context.app || state.queries.some(query => query.plan.id === plan.id)) return invalid('one actual execution per checked query occurrence required.');
    if (any !== (anyProfile !== undefined)) return invalid('query execution must match its exact source-bound ANY occurrence.');
    const firstMark = producer.first?.find(value => value.queryId === plan.id);
    const countFirstSeat = countFirstSeatProfile(call.def as GeneratedOperationDef, state.bound);
    if (countFirstSeat !== undefined && plan.id === countFirstSeat.count.id &&
        (owner.stage !== 0 || state.queries.length !== 0)) {
      return invalid('seat capacity count must execute first at its original pre-write owner stage.');
    }
    if (countFirstSeat !== undefined && plan.id === countFirstSeat.first.id) {
      const count = state.queries[0];
      if (owner.stage !== 0 || state.queries.length !== 1 || count?.plan.id !== countFirstSeat.count.id ||
          count.stage !== owner.stage || !count.ownerDecision || !count.complete || !count.countSelected ||
          count.firstSelected || count.anyConsumed || count.selectionConsumed) {
        return invalid('seat target first requires the original consumed capacity count before its query.');
      }
    }
    const otherAny = [...state.bound.anyQueries.values()].find(value => value.queryId !== plan.id);
    const pairedFirst = firstMark?.presenceConsumed === true && state.bound.resultModel === undefined &&
      state.bound.type === 'void' && state.bound.plan.queries?.length === 2 &&
      otherAny?.kind === 'predicate' && otherAny.model === plan.model &&
      stableStringify(otherAny.query.parent) === stableStringify(plan.parent);
    const pairedTarget = firstMark?.targetConsumed === true && state.bound.resultModel === undefined &&
      state.bound.type === 'void' && state.bound.plan.queries?.length === 2 &&
      otherAny?.kind === 'predicate' && otherAny.model === plan.model &&
      stableStringify(otherAny.query.parent) === stableStringify(plan.parent);
    const otherFirst = state.bound.plan.queries?.find(query => query.id !== plan.id);
    const pairedAny = anyProfile?.kind === 'predicate' && state.bound.resultModel === undefined &&
      state.bound.type === 'void' && state.bound.plan.queries?.length === 2 && otherFirst !== undefined &&
      otherFirst.model === plan.model && stableStringify(otherFirst.parent) === stableStringify(plan.parent) &&
      producer.first?.some(value => value.queryId === otherFirst.id &&
        (value.presenceConsumed === true || value.targetConsumed === true)) === true;
    const targetFirst = firstMark?.targetConsumed === true && state.bound.resultModel === undefined &&
      state.bound.type === 'void' && state.bound.plan.queries?.length === 1 &&
      state.bound.anyQueries.size === 0;
    if (firstMark?.presenceConsumed === true && state.bound.plan.queries?.length === 2 && !pairedFirst) {
      return invalid('decision-only first requires its exact checked companion ANY domain.');
    }
    if (firstMark?.targetConsumed === true && !targetFirst && !pairedTarget &&
        !(countFirstSeat !== undefined && plan.id === countFirstSeat.first.id)) {
      return invalid('selected write target requires its exact checked void decision.');
    }
    const ownerDecision = pairedAny === true || pairedFirst === true || pairedTarget === true || targetFirst ||
      countFirstSeat !== undefined && (plan.id === countFirstSeat.count.id || plan.id === countFirstSeat.first.id);
    const predicate = input.predicate;
    if (anyProfile?.kind === 'predicate') {
      const captured = producer.captureAnyPredicate?.(call, plan.id);
      if (captured !== predicate) return invalid('predicate ANY requires its exact once-captured active source callback.');
    }
    const execution: QueryExecution = { call, owner, stage: owner.stage, ownerDecision, plan, handle: Object.freeze({}), candidates: [],
      selectedIndices: [], activeSlot: null, complete: false, firstSelected: false, countSelected: false, anyConsumed: false, selectionConsumed: false, selectionSlot: null };
    queryHandles.set(execution.handle, execution); state.queries.push(execution);
    const memberships = scenarioReceiptMemberships(owner.call, store);
    const context = { actorUserId: call.context.actor?.userId ?? null, teamId: call.context.team?.teamId ?? null };
    return await ownerOperation(owner, async () => {
      const parent = await resolveQueryParent(call, store, owner, state, execution);
      const createdParent=producer.constructorCounts?.find(profile=>profile.queryId===plan.id)?.createdParent;
      if(createdParent!==undefined){
        const witness=createdCountParents.get(owner)?.get(plan.id);
        const row=witness===undefined?null:await owner.session!.views.final.get(createdParent.model,witness.id);
        if(witness===undefined||row===null||!sameModelLifetime(witness.row,row)||row.archivedAt!==null||row.parent?.model!==parent?.model||row.parent?.id!==parent?.id||
            stableStringify(row.parent)!==stableStringify(witness.parent))return invalid('COUNT lost its actual staged created-row parent.');
        await observeModelQuerySourceAuthority(call,store,owner,state,createdParent.model,row,[]);
      }
      const domain = await owner.session!.views.final.query({ model: plan.model, authority: 'owner',
        ...(parent === undefined ? {} : { parent }), limit: owner.maxRows, archived: plan.archived });
      for (const row of domain) ownerRows.set(row, { session: owner, stage: owner.stage, model: plan.model });
      const constructorCount=producer.constructorCounts?.find(profile=>profile.queryId===plan.id);
      if(constructorCount!==undefined){
        if(owner.stage!==constructorCount.stage||domain.length>=owner.maxRows)return invalid('constructor COUNT requires its complete bounded domain at the authored stage.');
        // Every sibling must be readable. Filtering a hidden row into a smaller
        // count cannot satisfy the original scalar constructor.
        for(const row of domain)await observeModelQuerySourceAuthority(call,store,owner,state,plan.model,row,[]);
      }

      // The exact checked any/first decision pair uses the owner domain.
      // Other query occurrences keep the viewer base below.
      const decisionPolicies = guardConsumedDecisionPolicies(call, owner, state, plan, [],
        new Set(domain.map(row => row.id)));
      const adapter = { ...store, readRevision: () => store.readRevision(), query: async () => domain };
      // Other queries keep ordinary viewer checks and source policies.
      const base = { model: plan.model, modelDescriptor: queryModelDescriptor(state.bound, plan), authority: 'viewer' as const,
        policy: producer.policy, context, memberships, store: producer.readPolicies === undefined ? adapter : store,
        ...(producer.readPolicies === undefined ? {} : { sourceReadPolicies: decisionPolicies ?? producer.readPolicies }), archived: plan.archived,
        ...(plan.order.length === 0 ? {} : { order: plan.order }), ...(plan.limit === null ? {} : { limit: plan.limit }) };
      const deferredReferenceFirst = referenceFirstPredicate(state.bound, plan, firstMark);
      const requiredFields = any || deferredReferenceFirst ? [] : [...new Set(plan.dependencies.filter(dep => dep.role === 'control' && dep.field !== 'parent').map(dep => dep.field))];
      const stageRows = new Map<string, StoredRow | null>();
      const stageHealthy = () => {
        capture(call, store); ownerHealthy(owner);
        if (owner.stage !== execution.stage || owner.executingCall !== call || !owner.busy || state.pending !== 0 || execution.complete) {
          return invalid('source query crossed its actual owner stage.');
        }
      };
      const policyDomains = ownerPolicyDomains(owner, stageHealthy);
      const predicateDomain = anyProfile?.kind === 'predicate' && plan.parent === undefined ? domain : undefined;
      const stageReader = { assertHealthy: stageHealthy, policyQuery: policyDomains.capture,
        ...(predicateDomain === undefined ? {} : { query: predicateControlDomain(plan.model, predicateDomain, owner.maxRows, stageHealthy) }),
        read: async (model: ModelName, id: RecordId) => {
        stageHealthy(); const key = `${model}\0${id}`;
        if (!stageRows.has(key)) { stageRows.set(key, await owner.session!.views.final.get(model, id)); stageHealthy(); }
        return stageRows.get(key)!;
      } };
      const sourceAuthorities: Array<Awaited<ReturnType<typeof observeModelQuerySourceAuthority>> | undefined> = [];
      const observeCandidate = async (record: ProjectedRecord, row: StoredRow) => {
        ownerHealthy(owner);
        if (owner.executingCall !== call || owner.stage !== execution.stage) return invalid('query predicate crossed its original owner stage.');
        const sourceAuthority = !ownerDecision && (producer.readPolicies !== undefined || state.bound.resultModel !== undefined || plan.parent !== undefined || plan.dependencies.some(dep => dep.field === 'parent'))
          ? await observeModelQuerySourceAuthority(call, store, owner, state, plan.model, row,
            (any || deferredReferenceFirst || selection !== undefined || (plan.parent !== undefined || producer.readPolicies !== undefined) && state.bound.resultModel === undefined) ? [] : plan.dependencies.map(dependency => dependency.field),
            0, predicateDomain, decisionPolicies) : undefined;
        sourceAuthorities.push(sourceAuthority);
        const slot = Object.freeze({});
        const candidate = { row, record: deepFreeze(dataCopy(record)), slot, dependencies: new Set<string>(),
          reads: new Map<string, number>(), markers: new Map<string, number>(), pendingRead: null as string | null, matched: false, parentRows: [] as StoredRow[] };
        querySlots.set(slot, { execution, index: execution.candidates.length }); execution.candidates.push(candidate);
        // ANY's collection is completed and ordered before any lambda runs.
        if (any) { candidate.matched = true; return true; }
        execution.activeSlot = slot;
        try {
          const accepted = await predicate(Object.freeze({ slot, record: queryPredicateRecord(execution, execution.candidates.length - 1, store) }));
          capture(call, store); ownerHealthy(owner);
          if (typeof accepted !== 'boolean') return invalid('query predicate requires an actual boolean.');
          if (candidate.pendingRead !== null || [...candidate.reads].some(([field, count]) => candidate.markers.get(field) !== count)) return invalid('query predicate omitted an executed control source marker.');
          if (candidate.parentRows.some(row => queryParentRows.get(row)?.observed !== true)) return invalid('query predicate omitted its issued owning parent observation.');
          await sourceAuthority?.requireFields(plan.dependencies.filter(dependency => candidate.dependencies.has(dependency.id)).map(dependency => dependency.field));
          candidate.matched = accepted; return accepted;
        } finally { execution.activeSlot = null; }
      };
      const observed = ownerDecision
        ? await observeOwnerDecisionQuery(domain, queryModelDescriptor(state.bound, plan), plan, call.revision, observeCandidate)
        : await queryRecordsObserved(base, observeCandidate, requiredFields,
          producer.readPolicies === undefined ? undefined : domain,
          producer.readPolicies === undefined ? undefined : stageReader);
      if (observed.candidates.length !== execution.candidates.length || observed.candidates.some((candidate, index) =>
        candidate.row !== execution.candidates[index]!.row || candidate.matched !== execution.candidates[index]!.matched)) return invalid('actual query engine lost original candidate correspondence.');
      if(constructorCount!==undefined&&(observed.candidates.length!==domain.length||observed.selectedIndices.length!==domain.length))return invalid('constructor COUNT lost a sibling from its complete original domain.');
      if (any) {
        const ordered = observed.selectedIndices.map(index => execution.candidates[index]!);
        const authorities = observed.selectedIndices.map(index => sourceAuthorities[index]);
        if (ordered.length !== execution.candidates.length) return invalid('ANY requires the entire unfiltered original domain.');
        execution.candidates.splice(0, execution.candidates.length, ...ordered);
        sourceAuthorities.splice(0, sourceAuthorities.length, ...authorities);
        for (const [index, candidate] of execution.candidates.entries()) {
          candidate.matched = false; querySlots.set(candidate.slot, { execution, index });
        }
        const selected: number[] = [];
        for (const [index, candidate] of execution.candidates.entries()) {
          execution.activeSlot = candidate.slot;
          try {
            const profile = anyProfile!;
            // Every value comes from this occurrence's checked projection.
            // Predicate capture authenticates source; immediate markers retain
            // only fields that the checked callback actually read.
            if (profile.kind !== 'predicate') await sourceAuthorities[index]!.requireFields([profile.field]);
            const accepted = await predicate(Object.freeze({ slot: candidate.slot, record: queryPredicateRecord(execution, index, store) }));
            stageHealthy();
            if (profile.kind === 'predicate') {
              const first = plan.dependencies[0]!;
              if (typeof accepted !== 'boolean' || candidate.pendingRead !== null ||
                  candidate.reads.keys().next().value !== first.field ||
                  [...candidate.dependencies][0] !== profile.dependencyIds[0] ||
                  [...candidate.reads].some(([field, count]) => candidate.markers.get(field) !== count) ||
                  [...candidate.dependencies].some(id => !profile.dependencyIds.includes(id))) return invalid('predicate ANY requires its proved first read and exact executed CONTROL markers.');
              if (!ownerDecision) await sourceAuthorities[index]!.requireFields(plan.dependencies.filter(dependency => candidate.dependencies.has(dependency.id)).map(dependency => dependency.field));
              stageHealthy();
            } else if (typeof accepted !== 'boolean' || accepted !== candidate.record.data[profile.field] ||
                candidate.pendingRead !== null || candidate.reads.size !== 1 || candidate.reads.get(profile.field) !== 1 ||
                candidate.markers.get(profile.field) !== 1 || candidate.dependencies.size !== 1 ||
                !candidate.dependencies.has(profile.dependencyId)) return invalid('ANY requires its one actual stored-bool read, immediate marker and exact verdict.');
            await sourceAuthorities[index]?.revalidate(); stageHealthy();
            candidate.matched = accepted;
            if (accepted) { selected.push(index); break; }
          } finally { execution.activeSlot = null; }
        }
        execution.selectedIndices = Object.freeze(selected); execution.anyConsumed = true;
      } else execution.selectedIndices = Object.freeze([...observed.selectedIndices]);
      execution.complete = true;
      // Engine order is independent of authored predicate reads. Attribute its
      // selected-row fields without inventing source reads or markers.
      for (const index of execution.selectedIndices) for (const dependency of plan.dependencies) {
        if (dependency.role === 'control' && plan.order.some(term => term.field === dependency.field)) execution.candidates[index]!.dependencies.add(dependency.id);
      }
      // Projection DATA belongs only to actually selected rows. False
      // candidates establish visibility/control, not selected field access.
      if (!ownerDecision && (plan.parent !== undefined || producer.readPolicies !== undefined) && (state.bound.resultModel === undefined || selection !== undefined)) for (const index of execution.selectedIndices) {
        const candidate = execution.candidates[index]!;
        await sourceAuthorities[index]?.requireFields(plan.dependencies.filter(dependency => dependency.role === 'data' ||
          candidate.dependencies.has(dependency.id)).map(dependency => dependency.field));
      }
      // Recheck the same full domain and current grants without rerunning source.
      // Later own writes never substitute for this original intermediate stage.
      if (owner.callGuards.length >= MAX_ITEMS) return invalid('query commit guard budget exceeded.');
      owner.callGuards.push(Object.freeze({ name: `query:${call.def.name}:${plan.id}`, evaluate: async () => {
        if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Query checkpoint moved before outer commit.');
        if (ownerDecision) return true;
        const guardInput = { ...base }; delete guardInput.limit;
        const final = owner.finalized;
        const finalHealthy = () => {
          if (final === null || owner.finalized !== final || owner.capture.poisoned) return invalid('source query final owning effects are unavailable.');
        };
        const originalReader = { assertHealthy: finalHealthy, policyQuery: policyDomains.retained(finalHealthy),
          ...(predicateDomain === undefined ? {} : { query: predicateControlDomain(plan.model, predicateDomain, owner.maxRows, finalHealthy) }),
          read: async (model: ModelName, id: RecordId) => {
          finalHealthy(); const key = `${model}\0${id}`;
          if (!stageRows.has(key)) throw new StateError('forbidden', 'Source query guard requested an unobserved original ancestor.');
          return stageRows.get(key)!;
        } };
        const current = await queryRecordsObserved(guardInput, () => true, requiredFields,
          producer.readPolicies === undefined ? undefined : domain, producer.readPolicies === undefined ? undefined : originalReader);
        const original = observed.candidates.map(candidate => candidate.record).sort((a, b) =>
          current.records.findIndex(row => row.id === a.id) - current.records.findIndex(row => row.id === b.id));
        const domainWitness = (records: readonly ProjectedRecord[]) => any
          ? records.map(record => ({ ...record, data: null })) : records;
        if (stableStringify(domainWitness(current.records)) !== stableStringify(domainWitness(original))) throw new StateError('forbidden', 'Original query domain or field authority changed before commit.');
        if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Query authority read moved beyond outer checkpoint.');
        return true;
      } }));
      return Object.freeze({ query: execution.handle, rows: Object.freeze(execution.selectedIndices.map(index => {
        const candidate = execution.candidates[index]!; return Object.freeze({ slot: candidate.slot, record: candidate.record });
      })), count: execution.selectedIndices.length });
    }, call);
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
}
const queryParentRows = new WeakMap<StoredRow, { readonly execution: QueryExecution;
  readonly slot: ScenarioReceiptQuerySlot; readonly dependencyId: string; observed: boolean }>();

/** Finite active-query navigation for Run.parent → Branch.parent. The parent
 * comes from the actual candidate and declared containment, never request IDs.
 * Its ordinary dependency still observes the owning Branch metadata separately. */
export async function readScenarioReceiptQueryParentRow(call: AdmittedCall, store: StoragePort, input: {
  readonly slot: ScenarioReceiptQuerySlot; readonly dependencyId: string;
}): Promise<StoredRow> {
  let state: Capture | undefined, acquired = false;
  const slotMember = typeof input === 'object' && input !== null ? Object.getOwnPropertyDescriptor(input, 'slot') : undefined;
  const issued = slotMember !== undefined && 'value' in slotMember ? querySlots.get(slotMember.value) : undefined;
  try {
    state = capture(call, store); object(input, ['slot', 'dependencyId']);
    const execution = issued?.execution, owner = ownerSessions.get(call);
    const candidate = execution?.candidates[issued!.index];
    const dependency = state.bound.referenceDependencies.get(input.dependencyId);
    const parent = candidate?.row.parent;
    if (execution === undefined || candidate === undefined || owner === undefined || owner.session === null ||
        execution.call !== call || execution.owner !== owner || execution.stage !== owner.stage || !owner.busy ||
        owner.executingCall !== call || execution.activeSlot !== input.slot || execution.complete || state.pending !== 0 ||
        state.returnId !== null || parent == null || dependency?.profile.kind !== 'parent' ||
        dependency.dependency.queryId !== undefined && dependency.dependency.queryId !== execution.plan.id ||
        dependency.dependency.model !== parent.model || state.bound.artifactModels.get(execution.plan.model)?.parent !== parent.model ||
        candidate.pendingRead !== null || (candidate.reads.get('parent') ?? 0) === 0 ||
        !execution.plan.dependencies.some(dep => dep.role === 'control' && dep.field === 'parent' && dep.type === parent.model &&
          candidate.dependencies.has(dep.id))) {
      return invalid('parent navigation requires its actual active query slot and exact owning parent dependency.');
    }
    ownerHealthy(owner); state.pending += 1; acquired = true;
    const healthy = () => {
      capture(call, store); ownerHealthy(owner);
      if (owner.executingCall !== call || owner.stage !== execution.stage || !owner.busy || state!.pending !== 1 ||
          state!.returnId !== null || execution.activeSlot !== input.slot || execution.complete) {
        return invalid('query parent navigation crossed its original active candidate.');
      }
    };
    const row = await owner.session.views.final.get(parent.model, parent.id); healthy();
    if (row === null || row.archivedAt !== null || row.parent?.model !== dependency.profile.target) {
      throw new StateError('forbidden', 'Query candidate parent lifetime is unavailable.');
    }
    await observeModelQuerySourceAuthority(call, store, owner, state, parent.model, row, [], 1); healthy();
    // Each issuance has its own identity even when two candidates share Branch.
    const original = deepFreeze(dataCopy(row));
    ownerRows.set(original, { session: owner, stage: owner.stage, model: parent.model });
    queryParentRows.set(original, { execution, slot: input.slot, dependencyId: input.dependencyId, observed: false });
    candidate.parentRows.push(original);
    return original;
  } catch (error) {
    if (state !== undefined) state.poisoned = true;
    if (issued !== undefined) issued.execution.owner.capture.poisoned = true;
    throw error;
  } finally { if (acquired) state!.pending -= 1; }
}

/** The retained-reference FIRST class has one checked nullable Model
 * control field. Legacy scalar/enum FIRST consumers keep their released eager
 * checks. Reference predicates and later scalar getters authorize only fields
 * actually reached, through the same existing query/DATA observers. */
function referenceFirstPredicate(bound: BoundPlan, plan: ScenarioReceiptQueryPlan,
  metadata: ScenarioReceiptQueryFirstMetadata | undefined): boolean {
  const [dependency] = plan.dependencies;
  if (metadata?.queryId !== plan.id || metadata.guardConsumed === true || metadata.presenceConsumed === true ||
      metadata.targetConsumed === true || plan.dependencies.length !== 1 || dependency?.role !== 'control' ||
      !dependency.type.endsWith('?')) return false;
  const target = dependency.type.slice(0, -1) as ModelName;
  const field = bound.artifactModels.get(plan.model)?.fields.find(field => field.name === dependency.field);
  return bound.models.has(target) && field?.field.kind === 'ref' && field.field.model === target &&
    field.nullable === true && field.array === undefined && field.valueType === dependency.type;
}

/** Consume first at its original owner stage. This supplies the genuine row for
 * native private binding; ordinary field/mutation gates still own authority.
 * Every matched index remains saved: first is never a query limit/truncation. */
export async function selectScenarioReceiptQueryFirstRow(call: AdmittedCall, store: StoragePort, input: {
  readonly query: ScenarioReceiptQueryHandle;
  readonly first?: Pick<ScenarioReceiptQueryFirstMetadata, 'node' | 'statement'>;
}): Promise<StoredRow | null> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  try {
    object(input, ['query', ...(Object.hasOwn(input, 'first') ? ['first'] : [])]);
    const query = queryHandles.get(input.query);
    const metadata = queryProducers.get(call.def as GeneratedOperationDef)?.first?.find(value => value.queryId === query?.plan.id);
    let originalFirst = false;
    if (Object.hasOwn(input, 'first')) {
      const marker = object(input.first, ['node', 'statement']);
      const node = firstQueryNode(marker.node), statement = firstQueryNode(marker.statement);
      if (metadata === undefined || stableStringify({ node, statement }) !== stableStringify({ node: metadata.node, statement: metadata.statement })) return invalid('first consumer differs from its actual checked Let and call.');
      originalFirst = true;
    }
    if (metadata !== undefined && !originalFirst) return invalid('checked first consumer omitted its original Let and call.');
    const executionFirst = originalFirst || query !== undefined && [...referenceProducers.get(call.def as GeneratedOperationDef)?.boundExecutionDependencies.values() ?? []]
      .some(value => value.association.queryId === query.plan.id);
    if (owner === undefined || state.bound.resultModel === undefined && !executionFirst || owner.busy || state.pending !== 0 || state.returnId !== null ||
        owner.executingCall !== call || query === undefined || query.call !== call || query.owner !== owner ||
        query.stage !== owner.stage || !query.complete || query.firstSelected || query.countSelected || query.selectionConsumed || query.anyConsumed ||
        querySelections.get(call.def as GeneratedOperationDef)?.has(query.plan.id) === true ||
        !state.bound.plan.returns.some(returned => returned.projection === undefined && returnQueryIds(returned).includes(query.plan.id)) &&
        !executionFirst) {
      return invalid('first requires its genuine completed singular-model query at the original owner stage.');
    }
    ownerHealthy(owner);
    const index = query.selectedIndices[0], row = index === undefined ? null : query.candidates[index]!.row;
    const issued = row === null ? undefined : ownerRows.get(row);
    if (row !== null && (issued?.session !== owner || issued.stage !== owner.stage || issued.model !== query.plan.model)) {
      return invalid('first lost its genuine original selected owner row.');
    }
    return await ownerOperation(owner, async () => {
      // DESIGN442: the confined decision shape records its selected-row
      // authority as the same owner decision; unmarked rows keep viewer.
      const decisionFields = row === null || referenceFirstPredicate(state.bound, query.plan, metadata) ? [] : [...new Set(state.bound.plan.returns
        .filter(returned => returnQueryIds(returned).includes(query.plan.id))
        .flatMap(returned => returned.dependencies
          .filter(dependency => dependency.model === query.plan.model).map(dependency => dependency.field)))];
      const decisionPolicies = row === null ? undefined : guardConsumedDecisionPolicies(call, owner, state,
        query.plan, decisionFields, new Set([row.id]));
      if (row !== null && !query.ownerDecision) await observeModelQuerySourceAuthority(call, store, owner, state, query.plan.model, row,
        decisionFields, 0, undefined, decisionPolicies);
      query.firstSelected = true; return row;
    }, call);
  } catch (error) {
    state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true;
    const issued = queryHandles.get(input?.query); if (issued !== undefined) issued.owner.capture.poisoned = true;
    throw error;
  }
}
/** Consume an actual count occurrence without performing a first-row read.
 * The owning query evidence retains every original match and false candidate;
 * this typed int does not attest native arithmetic or mint query authority. */
export async function bindScenarioReceiptQueryCount(call: AdmittedCall, store: StoragePort, input: {
  readonly query: ScenarioReceiptQueryHandle;
}): Promise<bigint> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  try {
    object(input, ['query']);
    const query = queryHandles.get(input.query);
    const countFirstSeat = countFirstSeatProfile(call.def as GeneratedOperationDef, state.bound);
    const voidSeatCount = state.bound.resultModel === undefined && countFirstSeat !== undefined &&
      query?.plan.id === countFirstSeat.count.id && query.ownerDecision && query.stage === 0 &&
      owner?.stage === 0 && state.queries.length === 1 && state.queries[0] === query;
    const constructorCount=queryProducers.get(call.def as GeneratedOperationDef)?.constructorCounts?.find(profile=>profile.queryId===query?.plan.id);
    const voidConstructorCount=constructorCount!==undefined&&query?.stage===constructorCount.stage&&owner?.stage===constructorCount.stage&&
      query.candidates.length===query.selectedIndices.length;
    if (owner === undefined || state.bound.resultModel === undefined && !voidSeatCount && !voidConstructorCount || owner.busy || state.pending !== 0 || state.returnId !== null ||
        owner.executingCall !== call || query === undefined || query.call !== call || query.owner !== owner ||
        query.stage !== owner.stage || !query.complete || query.firstSelected || query.countSelected || query.selectionConsumed || query.anyConsumed ||
        querySelections.get(call.def as GeneratedOperationDef)?.has(query.plan.id) === true ||
        !state.bound.plan.returns.some(returned => returned.projection === undefined && returnQueryIds(returned).includes(query.plan.id))) {
      return invalid('count requires its genuine completed singular-model query at the original owner stage.');
    }
    return await ownerOperation(owner, async () => {
      const result=BigInt(query.selectedIndices.length);
      if(voidConstructorCount){
        let captures=constructorCountCaptures.get(owner);
        if(captures===undefined){captures=new Map();constructorCountCaptures.set(owner,captures);}
        if(captures.has(query.plan.id)||owner.callGuards.length>=MAX_ITEMS)return invalid('constructor COUNT was consumed twice or exceeded its guard budget.');
        const captured:ConstructorCountCapture={profile:constructorCount!,query,wire:encodeValue('int',int64(result+1n)),consumedId:null};
        captures.set(query.plan.id,captured);
        owner.callGuards.push(Object.freeze({name:`constructor-count:${call.def.name}:${query.plan.id}`,evaluate:async()=>{
          const final=owner.finalized;
          const inserted=final?.writes.find(write=>write.kind==='insert'&&write.model===captured.profile.model&&write.row.id===captured.consumedId);
          if(final===null||owner.capture.poisoned||captured.consumedId===null||!query.countSelected||inserted?.kind!=='insert'||
              stableStringify(inserted.row.data[captured.profile.field])!==stableStringify(captured.wire)||
              inserted.row.parent?.model!==query.parent?.model||inserted.row.parent?.id!==query.parent?.row.id){
            return invalid('constructor COUNT lacks its once-consumed surviving actual CREATE scalar.');
          }
          if(captured.profile.createdParent!==undefined){
            const witness=createdCountParents.get(owner)?.get(query.plan.id);
            const created=final.writes.find(write=>write.kind==='insert'&&write.model===captured.profile.createdParent!.model&&write.row.id===witness?.id);
            if(witness===undefined||created?.kind!=='insert'||!sameModelLifetime(witness.row,created.row)||created.row.archivedAt!==null||stableStringify(created.row.parent)!==stableStringify(witness.parent))return invalid('created COUNT parent lost its surviving original CREATE lifetime.');
          }
          if(await store.readRevision()!==call.revision)throw new StateError('conflict','Constructor COUNT checkpoint moved before commit.');
          return true;
        }}));
      }
      query.countSelected = true; return result;
    }, call);
  } catch (error) {
    state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true;
    const issued = queryHandles.get(input?.query); if (issued !== undefined) issued.owner.capture.poisoned = true;
    throw error;
  }
}
/** Reports an immediate actual native protected-field read from this candidate. */
export function observeScenarioReceiptQueryDependency(call: AdmittedCall, store: StoragePort, input: {
  readonly slot: ScenarioReceiptQuerySlot; readonly dependencyId: string;
}): void {
  const state = capture(call, store), owner = ownerSessions.get(call);
  try {
    object(input, ['slot', 'dependencyId']);
    const issued = querySlots.get(input.slot), query = issued?.execution;
    if (query === undefined || query.call !== call || query.owner !== owner || query.stage !== owner?.stage ||
        query.activeSlot !== input.slot || !owner.busy || state.pending !== 0 || state.returnId !== null) return invalid('query field observation requires its actual active candidate slot.');
    const dependency = query.plan.dependencies.find(dep => dep.id === input.dependencyId), candidate = query.candidates[issued!.index]!;
    const observed = dependency?.field === 'parent'
      ? candidate.row.parent != null && candidate.row.parent.model === dependency.type &&
        stableStringify(candidate.row.parent) === stableStringify(candidate.record.parent)
      : dependency !== undefined && Object.hasOwn(candidate.record.data, dependency.field);
    if (dependency === undefined || dependency.role !== 'control' || !observed ||
        candidate.pendingRead !== dependency.field) return invalid('query source marker must match its immediate actual control field read.');
    candidate.pendingRead = null;
    candidate.markers.set(dependency.field, (candidate.markers.get(dependency.field) ?? 0) + 1);
    candidate.dependencies.add(dependency.id);
  } catch (error) {
    state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true;
    const issued = querySlots.get(input?.slot); if (issued !== undefined) issued.execution.owner.capture.poisoned = true;
    throw error;
  }
}
/** Bind the eager original message selection before count/concat. The loader
 * owns the recipe; only genuine selected slots and receiving facts enter here. */
export async function bindScenarioReceiptQuerySelection(call: AdmittedCall, store: StoragePort, input: {
  readonly query: ScenarioReceiptQueryHandle; readonly wire: unknown;
  readonly rows: readonly { readonly slot: ScenarioReceiptQuerySlot; readonly files: readonly FinalizedFileObservation[] }[];
}): Promise<readonly unknown[]> {
  let state: Capture | undefined, owner: ReceiptOwnerSession | undefined, execution: QueryExecution | undefined, acquired = false;
  try {
    state = capture(call, store); owner = ownerSessions.get(call);
    object(input, ['query', 'wire', 'rows']);
    execution = queryHandles.get(input.query);
    const profile = querySelections.get(call.def as GeneratedOperationDef)?.get(execution?.plan.id ?? ''), producer = queryProducers.get(call.def as GeneratedOperationDef),
      files = fileProducers.get(call.def as GeneratedOperationDef);
    if (owner === undefined || owner.session === null || owner.busy || state.pending !== 0 || state.returnId !== null ||
        owner.executingCall !== call || execution === undefined || execution.call !== call || execution.owner !== owner ||
        execution.stage !== owner.stage || !execution.complete || execution.firstSelected || execution.countSelected || execution.selectionConsumed ||
        execution.selectionSlot !== null || profile === undefined || producer?.readPolicies === undefined || files?.app !== call.context.app) {
      return invalid('selected messages require their exact completed query, recipe, owner stage and receiving producer.');
    }
    if (!Array.isArray(input.rows) || Object.getPrototypeOf(input.rows) !== Array.prototype ||
        Reflect.ownKeys(input.rows).length !== input.rows.length + 1 || input.rows.length !== execution.selectedIndices.length) {
      return invalid('exact dense ordered selected slot census required.');
    }
    const rows = Array.from({ length: input.rows.length }, (_, index) => {
      const property = Object.getOwnPropertyDescriptor(input.rows, String(index));
      if (property === undefined || !('value' in property) || !property.enumerable) return invalid('own selected slots required.');
      const row = property.value as typeof input.rows[number]; object(row, ['slot', 'files']);
      if (row.slot !== execution!.candidates[execution!.selectedIndices[index]!]!.slot) return invalid('selected slots differ from actual complete query order.');
      return row;
    });
    const wire = scenarioQuerySelectionWire(profile, execution.selectedIndices.map(index => execution!.candidates[index]!.record));
    if (stableStringify(wire) !== stableStringify(dataCopy(input.wire))) return invalid('selected message wire differs from its actual owning fields and order.');
    ownerHealthy(owner); owner.busy = true; acquired = true;
    const stage = owner.stage, healthy = () => {
      capture(call, store); ownerHealthy(owner!);
      if (owner!.executingCall !== call || owner!.stage !== stage || !owner!.busy || state!.pending !== 0 || state!.returnId !== null ||
          execution!.stage !== stage || !execution!.complete || execution!.selectionConsumed) return invalid('selected message capture crossed its original owner stage.');
    };
    const retained: Array<() => Promise<void>> = [];
    for (let index = 0; index < rows.length; index++) {
      const candidate = execution.candidates[execution.selectedIndices[index]!]!;
      ownerRows.set(candidate.row, { session: owner, stage, model: profile.model });
      execution.activeSlot = candidate.slot; execution.selectionSlot = candidate.slot;
      try {
        for (const field of profile.fields) {
          await observeScenarioReceiptDependency(call, store, { dependencyId: field.dependencyId, model: profile.model,
            row: candidate.row, field: field.field, ...(field.fileProfile === undefined ? {} : { files: rows[index]!.files }) });
          healthy();
          for (const dependency of execution.plan.dependencies) if (dependency.role === 'data' && dependency.field === field.field) candidate.dependencies.add(dependency.id);
          if (field.fileProfile !== undefined) {
            const observation = state.observations.at(-1)!; const captured = storedFileInputs.get(observation);
            if (captured?.call !== call || captured.owner !== owner || captured.stage !== stage) return invalid('selected attachments lost their actual receiving observation.');
            retained.push(captured.revalidate);
          }
        }
      } finally { execution.activeSlot = null; execution.selectionSlot = null; }
    }
    // One complete current source/ancestor/Identity conjunction follows all
    // selected File awaits; false candidates require only their actual controls.
    const memberships = scenarioReceiptMemberships(owner.call, store), actorUserId = call.context.actor?.userId ?? null,
      teamId = call.context.team?.teamId ?? null;
    const membership = actorUserId === null || teamId === null ? null : await memberships.findMembership(teamId, actorUserId); healthy();
    const authority = await observeRowGrantAuthority({ actorUserId, teamId, membership, memberships }, async context => {
      for (const candidate of execution!.candidates) {
        const current = await owner!.session!.views.final.get(profile.model, candidate.row.id); healthy();
        if (current === null || !sameModelLifetime(candidate.row, current) || stableStringify(current) !== stableStringify(candidate.row)) {
          throw new StateError('forbidden', 'Selected query row differs from its original stage.');
        }
        const projected = await projectInstalledSourceRowAndAncestors({ model: profile.model, row: current,
          readPolicies: producer.readPolicies!, policy: producer.policy, context, revision: call.revision, fence: undefined,
          store, rows: new Map([[`${profile.model}\0${current.id}`, current]]), ownerRows: { assertHealthy: healthy,
            read: async (model, id) => { healthy(); const row = await owner!.session!.views.final.get(model, id); healthy(); return row; } } }); healthy();
        const required = execution!.plan.dependencies.filter(dependency => candidate.dependencies.has(dependency.id)).map(dependency => dependency.field);
        if (projected.record === null || required.some(field => !Object.hasOwn(projected.record!.data, field) ||
            !projected.grants.some(grant => grant.fields.includes(field)))) throw new StateError('forbidden', 'Original selected query source fields are unavailable.');
      }
      if (execution!.parent !== undefined) {
        const parent = execution!.parent, current = await owner!.session!.views.final.get(parent.model, parent.row.id); healthy();
        if (current === null || !sameModelLifetime(parent.row, current)) throw new StateError('forbidden', 'Original selection parent lifetime changed.');
        const projected = await projectInstalledSourceRowAndAncestors({ model: parent.model, row: current,
          readPolicies: producer.readPolicies!, policy: producer.policy, context, revision: call.revision, fence: undefined, store,
          rows: new Map([[`${parent.model}\0${current.id}`, current]]), ownerRows: { assertHealthy: healthy,
            read: async (model, id) => { healthy(); const row = await owner!.session!.views.final.get(model, id); healthy(); return row; } } }); healthy();
        if (projected.record === null) throw new StateError('forbidden', 'Original selection parent authority is unavailable.');
      }
      return true;
    }); healthy();
    for (const revalidate of retained) { await revalidate(); healthy(); }
    if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Selected message capture moved beyond its checkpoint.');
    healthy(); await authority.revalidate(); healthy();
    if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Selected message final authority moved beyond its checkpoint.');
    healthy();
    execution.selectionConsumed = true;
    return wire;
  } catch (error) {
    if (state !== undefined) state.poisoned = true;
    if (owner !== undefined) owner.capture.poisoned = true;
    const property = typeof input === 'object' && input !== null ? Object.getOwnPropertyDescriptor(input, 'query') : undefined;
    const issuing = property !== undefined && 'value' in property ? queryHandles.get(property.value) : undefined;
    if (issuing !== undefined) issuing.owner.capture.poisoned = true;
    if (error instanceof FenceConflictError) throw new StateError('conflict', 'Selected message capture moved beyond its checkpoint.');
    throw error;
  } finally {
    if (execution !== undefined && acquired) { execution.activeSlot = null; execution.selectionSlot = null; }
    if (owner !== undefined && acquired) owner.busy = false;
  }
}

/** Binds the actual authored Fact construction through its private native slots.
 * Schema/wire alone cannot establish selected membership, order or emptiness. */
export function bindScenarioReceiptQueryResult(call: AdmittedCall, store: StoragePort, input: {
  readonly query: ScenarioReceiptQueryHandle; readonly returnId: string; readonly wire: unknown;
  readonly rows: readonly ScenarioReceiptQuerySlot[];
}): void {
  const state = capture(call, store), owner = ownerSessions.get(call);
  try {
    object(input, ['query', 'returnId', 'wire', 'rows']);
    const execution = queryHandles.get(input.query), returned = state.bound.plan.returns.find(value => value.id === input.returnId);
    if (owner === undefined || owner.busy || execution === undefined || execution.call !== call || execution.owner !== owner ||
        !execution.complete || state.returnId !== null || state.queryResult !== undefined || returned?.projection?.queryId !== execution.plan.id) return invalid('result requires its actual completed query and selected return.');
    const rows = list(input.rows);
    if (rows.length !== execution.selectedIndices.length || rows.some((slot, index) => slot !== execution.candidates[execution.selectedIndices[index]!]!.slot)) return invalid('result rows differ from actual ordered query membership.');
    for (const index of execution.selectedIndices) {
      const candidate = execution.candidates[index]!;
      for (const field of returned.projection.fields) if (field.kind === 'field') {
        for (const dependency of execution.plan.dependencies) if (dependency.role === 'data' && dependency.field === field.field) candidate.dependencies.add(dependency.id);
      }
      if (execution.plan.dependencies.some(dep => dep.role === 'data' && !candidate.dependencies.has(dep.id))) return invalid('result omitted its checked selected-row data attribution.');
    }
    const expected = queryProjectionWire(returned.projection, execution.plan, execution.candidates, execution.selectedIndices);
    resultWire(state.bound, expected); resultWire(state.bound, input.wire);
    if (stableStringify(expected) !== stableStringify(dataCopy(input.wire))) return invalid('actual result differs from original selected Task reference/version/fields.');
    state.queryResult = deepFreeze(dataCopy(input.wire));
  } catch (error) {
    state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true;
    const issued = queryHandles.get(input?.query); if (issued !== undefined) issued.owner.capture.poisoned = true;
    throw error;
  }
}

function sourceReferenceProjection(profile: StoredReferenceFieldProfile, record: ProjectedRecord | null): unknown {
  if (record === null) return undefined;
  if (profile.kind === 'parent') return record.parent?.model === profile.target ? { id: record.parent.id } : undefined;
  const field = Object.getOwnPropertyDescriptor(record.data, profile.field);
  return field !== undefined && 'value' in field && field.enumerable ? field.value : undefined;
}
function wholeReferenceGrant(policy: NonNullable<ReturnType<PolicyTable['get']>>, allowed: readonly boolean[],
  row: StoredRow, profile: StoredReferenceFieldProfile): boolean {
  // Parent is existing unprojected containment metadata on a visible row.
  // Stored reference fields need their whole field, never an id-only subgrant.
  return policy.grants.some((grant, index) => allowed[index] === true &&
    (grant.when === undefined || evalPredicateForRow(grant.when, row)) &&
    (profile.kind === 'parent' || grant.fields.includes(profile.field)));
}

/** A declared due event is a private owner source. Its root is the exact
 * admitted Work reference; containment navigation can only follow that
 * current row's actual parent chain. This grants the handler's checked
 * parent dependency without substituting a null-actor viewer policy. */
async function observeEventOwnerReferenceAuthority(call: AdmittedCall, store: StoragePort,
  owner: ReceiptOwnerSession, state: Capture, dependencyId: string, row: StoredRow,
  profile: StoredReferenceFieldProfile, model: ModelName): Promise<(() => Promise<void>) | undefined> {
  const sources = frameworkProducers.get(call.def as GeneratedOperationDef)?.sendGuards
    ?.flatMap(guard => guard.eventSource === undefined ? [] : [guard.eventSource]) ?? [];
  const recipient = admittedEventRecipientDependencies(call, state);
  const recipientLink = recipient?.sourceId === dependencyId && profile.kind === 'field' &&
    model === 'appointments.Appointment' && profile.field === 'contact' &&
    profile.target === 'customer.Contact' && !profile.array && !profile.nullable;
  if (sources.length === 0 || profile.kind !== 'parent' && !recipientLink) return undefined;
  const source = admittedEventIntrinsic(call, 'eventTerm');
  if (source === undefined || owner.call !== call || owner.session === null ||
      owner.callGuards.length >= MAX_ITEMS) return invalid('event parent requires its actual due owner source.');
  const payload = object(admittedWorkEventPayload(call, source.event),
    eventPayloadFields(call,source));
  const workRef = decodeValue(source.modelField.model, payload[source.modelField.name]) as { readonly id: string };
  const admittedRef = call.recordRefs.find(ref => ref.param === source.modelField.name &&
    ref.model === source.modelField.model && ref.id === workRef.id);
  if (admittedRef === undefined ||
      (decodeValue(source.modelField.model, admittedInputWire(call.inputs, source.modelField.name)) as { readonly id: string }).id !== workRef.id ||
      decodeValue('int', payload[source.revisionField.name]) !==
        decodeValue('int', admittedInputWire(call.inputs, source.revisionField.name))) {
    return invalid('event parent lacks its exact retained Work reference and revision.');
  }
  const stage = owner.stage;
  const healthy = () => {
    capture(call, store); ownerHealthy(owner);
    if (owner.executingCall !== call || owner.stage !== stage || !owner.busy || state.pending !== 1 ||
        state.returnId !== null) return invalid('event parent crossed its original owner observation.');
  };
  const chain: Array<{ readonly model: ModelName; readonly row: StoredRow }> = [];
  let currentModel = source.modelField.model as ModelName;
  let currentId = admittedRef.id;
  for (let depth = 0; depth < 8; depth++) {
    healthy();
    const current = await owner.session.views.final.get(currentModel, currentId);
    healthy();
    if (current === null || current.archivedAt !== null || current.id !== currentId ||
        (depth === 0 && !sameModelLifetime(admittedRef.row, current))) {
      throw new StateError('forbidden', 'Event parent source row lifetime is unavailable.');
    }
    chain.push({ model: currentModel, row: deepFreeze(dataCopy(current)) });
    if (currentModel === model && currentId === row.id) {
      if (stableStringify(current) !== stableStringify(row) ||
          (recipientLink ? depth !== 0 || !Object.hasOwn(current.data, 'contact') : current.parent?.model !== profile.target) ||
          storedReferenceWire(profile, current) === undefined) {
        throw new StateError('forbidden', 'Event reference differs from its current source row.');
      }
      const saved = chain.map(entry => ({ model: entry.model, row: entry.row }));
      const revalidate = async () => {
        healthy();
        for (const entry of saved) {
          const now = await owner.session!.views.final.get(entry.model, entry.row.id);
          healthy();
          if (now === null || stableStringify(now) !== stableStringify(entry.row)) {
            throw new StateError('forbidden', 'Event parent source changed during its original observation.');
          }
        }
        if (await store.readRevision() !== call.revision) {
          throw new StateError('conflict', 'Event parent source moved beyond its admitted checkpoint.');
        }
      };
      await revalidate();
      owner.callGuards.push(Object.freeze({ name: `event-parent:${call.def.name}:${dependencyId}:${stage}`, evaluate: async () => {
        const final = owner.finalized;
        if (final === null || owner.capture.poisoned) return invalid('event parent lacks actual final owner effects.');
        for (const entry of saved) {
          const write = final.writes.find(write => write.model === entry.model &&
            (write.kind === 'insert' ? write.row.id : write.id) === entry.row.id);
          const now = write === undefined
            ? await store.cohortLoad({ model: entry.model, id: entry.row.id, expectedRevision: call.revision })
            : write.kind === 'remove' ? null : write.row;
          const ownReminder = call.def.name === 'maintain.remind' &&
            entry.model === source.modelField.model && entry.row.id === admittedRef.id &&
            maintainReminderOwnWrite(call, owner, source, entry.row, now, final.writes);
          if (owner.finalized !== final || owner.capture.poisoned || now === null ||
              !ownReminder && stableStringify(now) !== stableStringify(entry.row)) {
            throw new StateError('forbidden', 'Event parent source changed before commit.');
          }
        }
        if (await store.readRevision() !== call.revision) {
          throw new StateError('conflict', 'Event parent source moved beyond its original checkpoint.');
        }
        return true;
      } }));
      return revalidate;
    }
    if (current.parent === null || current.parent === undefined) break;
    currentModel = current.parent.model;
    currentId = current.parent.id;
  }
  return undefined;
}

/** A private Reminder may read only the Contact actually stored on its Work
 * appointment. Freeze both rows and the email-bearing target at observation,
 * then compare those same full rows against the final atomic commit. */
async function observeEventRecipientTargetAuthority(call: AdmittedCall, store: StoragePort,
  owner: ReceiptOwnerSession, state: Capture, source: StoredRow, target: StoredRow,
  sourceDependencyId: string, leafDependencyId: string): Promise<() => Promise<void>> {
  const pair = admittedEventRecipientDependencies(call, state);
  if (pair?.sourceId !== sourceDependencyId || pair.leafId !== leafDependencyId ||
      owner.call !== call || owner.session === null || owner.callGuards.length >= MAX_ITEMS ||
      target.archivedAt !== null || !Object.hasOwn(target.data, 'email')) {
    return invalid('event recipient requires its exact current Appointment.contact and Contact.email dependency pair.');
  }
  const due = dueWorkAdmissions.get(call)!;
  const event = admittedEventIntrinsic(call, 'eventTerm')!;
  const payload = object(due.eventPayload, eventPayloadFields(call,event));
  const ref = decodeValue(event.modelField.model, payload[event.modelField.name]) as { readonly id: string };
  const sourceProfile = state.bound.referenceDependencies.get(sourceDependencyId)?.profile;
  const contactRef = sourceProfile === undefined ? undefined : storedReferenceWire(sourceProfile, source) as { readonly id: string };
  if (source.id !== ref.id || source.archivedAt !== null || contactRef?.id !== target.id ||
      !call.recordRefs.some(admitted => admitted.param === event.modelField.name &&
        admitted.model === event.modelField.model && admitted.id === source.id && sameModelLifetime(admitted.row, source))) {
    throw new StateError('forbidden', 'Event recipient is not linked from its admitted Work appointment.');
  }
  const stage = owner.stage;
  const healthy = () => {
    capture(call, store); ownerHealthy(owner);
    if (owner.executingCall !== call || owner.stage !== stage || !owner.busy || state.pending !== 1 ||
        state.returnId !== null) return invalid('event recipient crossed its original owner observation.');
  };
  const saved = [
    { model: 'appointments.Appointment' as ModelName, row: deepFreeze(dataCopy(source)) },
    { model: 'customer.Contact' as ModelName, row: deepFreeze(dataCopy(target)) },
  ];
  const revalidate = async () => {
    healthy();
    for (const entry of saved) {
      const current = await owner.session!.views.final.get(entry.model, entry.row.id);
      healthy();
      if (current === null || stableStringify(current) !== stableStringify(entry.row)) {
        throw new StateError('forbidden', 'Event recipient changed during its original observation.');
      }
    }
    if (await store.readRevision() !== call.revision) {
      throw new StateError('conflict', 'Event recipient moved beyond its admitted checkpoint.');
    }
  };
  await revalidate();
  owner.callGuards.push(Object.freeze({ name: `event-recipient:${call.def.name}:${sourceDependencyId}:${leafDependencyId}:${stage}:${owner.callGuards.length}`,
    evaluate: async () => {
      const final = owner.finalized;
      if (final === null || owner.capture.poisoned) return invalid('event recipient lacks actual final owner effects.');
      for (const entry of saved) {
        const write = final.writes.find(write => write.model === entry.model &&
          (write.kind === 'insert' ? write.row.id : write.id) === entry.row.id);
        const current = write === undefined
          ? await store.cohortLoad({ model: entry.model, id: entry.row.id, expectedRevision: call.revision })
          : write.kind === 'remove' ? null : write.row;
        if (owner.finalized !== final || owner.capture.poisoned || current === null ||
            stableStringify(current) !== stableStringify(entry.row)) {
          throw new StateError('forbidden', 'Event recipient changed before commit.');
        }
      }
      if (await store.readRevision() !== call.revision) {
        throw new StateError('conflict', 'Event recipient moved beyond its original checkpoint.');
      }
      return true;
    } }));
  return revalidate;
}

/** Current origin authority is observed before native promotion. The exact
 * facts survive child awaits and join Invoke's mandatory private guard ledger;
 * target admission remains independent and no target row is loaded here. */
async function observeReferenceAuthority(call: AdmittedCall, store: StoragePort, owner: ReceiptOwnerSession,
  state: Capture, dependencyId: string, row: StoredRow, profile: StoredReferenceFieldProfile, model: ModelName): Promise<() => Promise<void>> {
  const constructor = await observeConstructorSource(call,store,owner,state,dependencyId,row);
  if (constructor !== undefined) return constructor;
  const eventOwner = await observeEventOwnerReferenceAuthority(call, store, owner, state, dependencyId, row, profile, model);
  if (eventOwner !== undefined) return eventOwner;
  const producer = referenceProducers.get(call.def as GeneratedOperationDef);
  if (producer === undefined || producer.app !== call.context.app || owner.session === null ||
      stableStringify(producer.source) !== stableStringify(state.bound.plan.source)) return invalid('matching installed reference source policy required.');
  const read = producer.readPolicies?.get(model);
  if (read !== undefined && 'grants' in read) {
    const current = await owner.session.views.final.get(model, row.id);
    capture(call, store); ownerHealthy(owner);
    if (owner.executingCall !== call || !owner.busy || state.pending !== 1 || state.returnId !== null ||
        current === null || !sameModelLifetime(row, current) || stableStringify(current) !== stableStringify(row)) {
      throw new StateError('forbidden', 'Source reference differs from its original current owner observation.');
    }
    const authority = await observeModelQuerySourceAuthority(call, store, owner, state, model, current, [profile.field], 1);
    return authority.revalidate;
  }
  const policy = producer.policy.get(model);
  if (policy === undefined || owner.callGuards.length >= MAX_ITEMS) return invalid('source reference policy or guard budget is unavailable.');
  const stage = owner.stage, reader = scenarioReceiptMemberships(owner.call, store);
  const actorUserId = call.context.actor?.userId ?? null, teamId = call.context.team?.teamId ?? null;
  let capturing = true;
  const healthy = () => {
    if (!capturing) return;
    capture(call, store); ownerHealthy(owner);
    if (owner.executingCall !== call || owner.stage !== stage || !owner.busy || state.pending !== 1 || state.returnId !== null) {
      return invalid('source reference authority crossed its original call or owner stage.');
    }
  };
  const facts = new Map<string, Membership | null>();
  const factKey = (team: string, user: string) => stableStringify([team, user]);
  const recordFact = (team: string, user: string, value: unknown): Membership | null => {
    if (team !== teamId) return invalid('source reference authority crossed its actual Team.');
    const fact = checkedMembershipFact(value, team, user), key = factKey(team, user);
    if (facts.has(key) && stableStringify(facts.get(key)) !== stableStringify(fact)) {
      throw new StateError('forbidden', 'Source reference Identity facts changed.');
    }
    if (!facts.has(key) && facts.size >= MAX_MEMBERSHIP_SNAPSHOT_USERS) return invalid('source reference subject budget exceeded.');
    facts.set(key, fact); return fact;
  };
  const snapshot = Object.getOwnPropertyDescriptor(reader, 'findMembershipsSnapshot');
  const memberships: MembershipReader = {
    findMembership: async (team, user) => {
      healthy(); const value = await reader.findMembership(team, user); healthy(); return recordFact(team, user, value);
    },
    ...(snapshot !== undefined && 'value' in snapshot && typeof snapshot.value === 'function' ? {
      findMembershipsSnapshot: async (team: string, users: readonly string[]): Promise<MembershipSnapshot> => {
        healthy(); const value = await snapshot.value.call(reader, team, users); healthy();
        const checked = checkedAuthoritySnapshot(value, team, users);
        for (const user of users) recordFact(team, user, checked.get(factKey(team, user)));
        return value;
      },
    } : {}),
  };
  const member = actorUserId === null || teamId === null ? null : await memberships.findMembership(teamId, actorUserId);
  healthy();
  const context: ByContext = { actorUserId, teamId, membership: member, memberships };
  const originalWire = storedReferenceWire(profile, row);
  const authority = await observeRowGrantAuthority(context, async observed => {
    const value = await projectCurrentRecordForViewerPolicy({ policy, context: observed, row }); healthy();
    return { record: value.record, whole: wholeReferenceGrant(policy, value.allowed, row, profile) };
  });
  healthy();
  const projected = sourceReferenceProjection(profile, authority.value.record);
  if (!authority.value.whole || projected === undefined || stableStringify(projected) !== stableStringify(originalWire)) {
    throw new StateError('forbidden', 'Current source reference field authority is unavailable.');
  }
  await authority.revalidate(); healthy();
  if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Source reference authority moved beyond its admitted revision.');
  healthy(); capturing = false;
  const observedFacts = new Map(facts);
  const fixedContext: ByContext = { actorUserId, teamId, membership: member, memberships: {
    findMembership: async (team, user) => {
      const key = factKey(team, user);
      if (!observedFacts.has(key)) throw new StateError('forbidden', 'Source reference grant requested an unobserved subject.');
      return observedFacts.get(key)!;
    },
  } };
  owner.callGuards.push(Object.freeze({ name: `reference:${call.def.name}:${dependencyId}:${stage}:${owner.callGuards.length}`, evaluate: async () => {
    if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Source reference checkpoint moved before commit.');
    const write = owner.finalized?.writes.find(candidate => candidate.model === model &&
      (candidate.kind === 'insert' ? candidate.row.id : candidate.id) === row.id);
    const current = write === undefined ? await store.load(model, row.id) : write.kind === 'remove' ? null : write.row;
    if (current === null || current.archivedAt !== null || current.version < row.version || current.created !== row.created ||
        current.createdBy !== row.createdBy || stableStringify(current.parent ?? null) !== stableStringify(row.parent ?? null)) {
      throw new StateError('forbidden', 'Source reference row lifetime changed before commit.');
    }
    const currentWire = storedReferenceWire(profile, current);
    const value = await projectCurrentRecordForViewerPolicy({ policy, context: fixedContext, row: current });
    const projected = sourceReferenceProjection(profile, value.record);
    if (!wholeReferenceGrant(policy, value.allowed, current, profile) || projected === undefined ||
        stableStringify(projected) !== stableStringify(currentWire)) {
      throw new StateError('forbidden', 'Source reference field authority changed before commit.');
    }
    await authority.revalidate();
    if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Source reference authority recheck moved beyond the original fence.');
    return true;
  } }));
  return authority.revalidate;
}

/** Stored File arguments use the existing owner rows, source projector and
 * physical Files producer. No wire/reference shape issues an observation. */
async function observeStoredFileAuthority(call: AdmittedCall, store: StoragePort, owner: ReceiptOwnerSession,
  state: Capture, dependency: ScenarioResultDisclosurePlan['returns'][number]['dependencies'][number],
  row: StoredRow, profile: ScenarioFileFieldProfile | StoredNominalFieldProfile, observations: readonly FinalizedFileObservation[]): Promise<{
    readonly files: readonly RetainedFinalizedFile[]; readonly revalidate: () => Promise<void>;
  }> {
  const source = dependency.queryId === undefined ? referenceProducers.get(call.def as GeneratedOperationDef) :
    querySourceProducer(call.def as GeneratedOperationDef, dependency.model), producer = fileProducers.get(call.def as GeneratedOperationDef);
  const read = source?.readPolicies?.get(dependency.model);
  if (owner.session === null || source?.app !== call.context.app || source.readPolicies === undefined || read === undefined ||
      !('grants' in read) || producer?.app !== call.context.app || owner.callGuards.length >= MAX_ITEMS ||
      owner.storedFileChecks.length >= MAX_ITEMS) return invalid('stored File source requires its installed original grants and receiving Files producer.');
  const receiving = fileReceiver(producer.app, call.context.actor?.userId ?? null, call.context.team?.teamId ?? null);
  const fileRefs = (wire: unknown) => 'hasFiles' in profile ? storedNominalFileRefs(profile, wire) : scenarioFileWireRefs(profile, wire);
  const wire = dependencyObservedWire(dependency, row), refs = [...new Set(fileRefs(wire))];
  if (!Array.isArray(observations) || Object.getPrototypeOf(observations) !== Array.prototype) return invalid('own dense File observation array required.');
  const length = Object.getOwnPropertyDescriptor(observations, 'length');
  if (length === undefined || !('value' in length) || length.value !== refs.length ||
      Reflect.ownKeys(observations).length !== refs.length + 1) return invalid('complete distinct File observation census required.');
  const facts = new Map<string, RetainedFinalizedFile>();
  for (let index = 0; index < refs.length; index++) {
    const item = Object.getOwnPropertyDescriptor(observations, String(index));
    if (item === undefined || !('value' in item) || !item.enumerable) return invalid('own dense File observation array required.');
    const fact = readLiveScenarioFile(item.value, receiving);
    if (fact === null || !refs.includes(fact.ref) || facts.has(fact.ref)) return invalid('genuine exact receiving File census required.');
    facts.set(fact.ref, fact);
  }
  const files = Object.freeze(refs.map(ref => facts.get(ref)!)), stage = owner.stage;
  const healthy = () => {
    capture(call, store); ownerHealthy(owner);
    if (owner.executingCall !== call || owner.stage !== stage || !owner.busy || state.pending !== 1 || state.returnId !== null) {
      return invalid('stored File capture crossed its original parent stage.');
    }
  };
  const reader = scenarioReceiptMemberships(owner.call, store), actorUserId = call.context.actor?.userId ?? null,
    teamId = call.context.team?.teamId ?? null;
  const membership = actorUserId === null || teamId === null ? null : await reader.findMembership(teamId, actorUserId); healthy();
  const context: ByContext = { actorUserId, teamId, membership, memberships: reader };
  const project = async (current: StoredRow, observed: ByContext, load: (model: ModelName, id: RecordId) => Promise<StoredRow | null>, assertHealthy: () => void) => {
    try {
      return await projectInstalledSourceRowAndAncestors({ model: dependency.model, row: current,
        readPolicies: source.readPolicies!, policy: source.policy, context: observed, revision: call.revision,
        fence: undefined, store, rows: new Map([[`${dependency.model}\0${current.id}`, current]]), ownerRows: { read: load, assertHealthy } });
    } catch (error) {
      if (error instanceof FenceConflictError) throw new StateError('conflict', 'Stored File source moved beyond its checkpoint.');
      throw error;
    }
  };
  const readable = (current: StoredRow, projected: Awaited<ReturnType<typeof project>>) => {
    // An id-only/subfield grant must not pass by coinciding with an empty array.
    if (projected.record === null || !projected.grants.some(grant => grant.fields.includes(dependency.field)) ||
        !Object.hasOwn(current.data, dependency.field)) return false;
    try { fileRefs(current.data[dependency.field]); }
    catch { return false; }
    const original = projectSourceRowFields(row, projected.grants, read.secretFields);
    return Object.hasOwn(original.data, dependency.field) && stableStringify(original.data[dependency.field]) === stableStringify(wire);
  };
  const authority = await observeRowGrantAuthority(context, observed => project(row, observed,
    async (model, id) => { healthy(); const value = await owner.session!.views.final.get(model, id); healthy(); return value; }, healthy));
  healthy();
  if (!readable(row, authority.value)) throw new StateError('forbidden', 'Original whole stored File field is unavailable.');
  const revalidate = async () => {
    for (const file of files) if (await producer.revalidate(file, receiving) !== true) {
      throw new StateError('forbidden', 'Original stored File bytes, receiver or retention is unavailable.');
    }
    await authority.revalidate();
    if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Stored File check moved beyond the original checkpoint.');
  };
  await revalidate(); healthy();
  owner.callGuards.push(Object.freeze({ name: `stored-file:${call.def.name}:${dependency.id}:${stage}`, evaluate: async () => {
    if (owner.finalized === null) return invalid('stored File dependency lacks actual final owner effects.');
    const final = owner.finalized;
    const finalHealthy = () => { if (owner.finalized !== final || owner.capture.poisoned) return invalid('stored File final owner effects changed.'); };
    const load = async (model: ModelName, id: RecordId) => {
      finalHealthy();
      const write = final.writes.find(write => write.model === model && (write.kind === 'insert' ? write.row.id : write.id) === id);
      const current = write === undefined ? await store.cohortLoad({ model, id, expectedRevision: call.revision }) : write.kind === 'remove' ? null : write.row;
      finalHealthy(); return current;
    };
    const current = await load(dependency.model, row.id);
    if (current === null || !sameModelLifetime(row, current)) throw new StateError('forbidden', 'Original stored File row lifetime changed.');
    const projected = await observeRowGrantAuthority(context, observed => project(current, observed, load, finalHealthy));
    finalHealthy();
    if (!readable(current, projected.value)) throw new StateError('forbidden', 'Original whole stored File authority changed before commit.');
    await projected.revalidate(); await revalidate(); finalHealthy(); return true;
  } }));
  // This final physical pass follows all other child guards. Full original
  // Identity facts and the State fence are checked after the external await.
  owner.storedFileChecks.push(revalidate);
  return { files, revalidate };
}

/** Reserved metadata uses the original source row-read rules, including
 * containment and complete Identity facts. The private original snapshot is
 * retained while later owner updates are checked through the same lifetime. */
async function observeRowIdAuthority(call: AdmittedCall, store: StoragePort, owner: ReceiptOwnerSession | undefined,
  state: Capture, row: StoredRow, model: ModelName, dependencyId: string, admitted: boolean): Promise<() => Promise<void>> {
  const producer = referenceProducers.get(call.def as GeneratedOperationDef), dependency = state.bound.idDependencies.get(dependencyId);
  if (producer?.app !== call.context.app || producer.readPolicies === undefined || dependency === undefined ||
      stableStringify(producer.source) !== stableStringify(dependency.source) ||
      stableStringify(producer.source) !== stableStringify(state.bound.plan.source)) return invalid('matching installed row id source policy required.');
  if (owner !== undefined && owner.session === null) return invalid('row id requires its actual owner read view.');
  const guards = owner?.callGuards ?? state.rowIdGuards;
  if (guards.length >= MAX_ITEMS) return invalid('row id commit guard budget exceeded.');
  const stage = owner?.stage;
  const healthy = () => {
    capture(call, store);
    if (owner !== undefined) ownerHealthy(owner);
    if (state.pending !== 1 || state.returnId !== null || owner !== undefined &&
        (owner.stage !== stage || !owner.busy || owner.executingCall !== call)) return invalid('row id crossed its actual call or owner stage.');
  };
  const read = async (model: ModelName, id: RecordId): Promise<StoredRow | null> => {
    healthy();
    const value = owner === undefined ? await store.cohortLoad({ model, id, expectedRevision: call.revision }) :
      await owner.session!.views.final.get(model, id);
    healthy(); return value;
  };
  const current = await read(model, row.id);
  if (current === null || !sameModelLifetime(row, current) || !admitted && stableStringify(current) !== stableStringify(row)) {
    throw new StateError('forbidden', 'Current row id lifetime is unavailable.');
  }
  const reader = scenarioReceiptMemberships(owner?.call ?? call, store), actorUserId = call.context.actor?.userId ?? null,
    teamId = call.context.team?.teamId ?? null;
  const membership = actorUserId === null || teamId === null ? null : await reader.findMembership(teamId, actorUserId); healthy();
  const context: ByContext = { actorUserId, teamId, membership, memberships: reader };
  const policyDomains = owner === undefined ? undefined : ownerPolicyDomains(owner, healthy);
  const project = async (current: StoredRow, observed: ByContext,
    read: (model: ModelName, id: RecordId) => Promise<StoredRow | null>, assertHealthy: () => void,
    policyQuery = policyDomains?.capture) => {
    try {
      const value = await projectInstalledSourceRowAndAncestors({ model, row: current,
        readPolicies: producer.readPolicies!, policy: producer.policy, context: observed, revision: call.revision,
        fence: undefined, store, rows: new Map([[`${model}\0${current.id}`, current]]), ownerRows: { read, assertHealthy, ...(policyQuery === undefined ? {} : { policyQuery }) } });
      assertHealthy(); return value;
    } catch (error) {
      if (error instanceof FenceConflictError) throw new StateError('conflict', 'Row id source authority moved beyond its checkpoint.');
      throw error;
    }
  };
  const authority = await observeRowGrantAuthority(context, observed => project(current, observed, read, healthy)); healthy();
  if (authority.value.record?.id !== row.id) throw new StateError('forbidden', 'Current row id source authority is unavailable.');
  await authority.revalidate(); healthy();
  if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Row id moved beyond its admitted checkpoint.');
  healthy();
  guards.push(Object.freeze({ name: `row-id:${call.def.name}:${dependencyId}:${stage ?? 'admitted'}`, evaluate: async () => {
    const final = owner?.finalized;
    const writes = owner === undefined ? state.rowIdWrites : final?.writes;
    if (writes === undefined) return invalid('row id lacks captured final effects.');
    if (owner !== undefined && final == null) return invalid('row id lacks actual final owner effects.');
    const finalHealthy = () => {
      if (state.poisoned || owner === undefined && state.rowIdWrites !== writes ||
          owner !== undefined && (owner.capture.poisoned || owner.finalized !== final)) return invalid('row id final capture changed.');
    };
    const read = async (model: ModelName, id: RecordId): Promise<StoredRow | null> => {
      finalHealthy();
      const write = writes.find(write => write.model === model && (write.kind === 'insert' ? write.row.id : write.id) === id);
      const value = write === undefined ? await store.cohortLoad({ model, id, expectedRevision: call.revision }) :
        write.kind === 'remove' ? null : write.row;
      finalHealthy(); return value;
    };
    const current = await read(model, row.id);
    if (current === null || !sameModelLifetime(row, current)) throw new StateError('forbidden', 'Row id lifetime is unavailable at commit.');
    const projected = await observeRowGrantAuthority(context, observed => project(current, observed, read, finalHealthy, policyDomains?.retained(finalHealthy, writes))); finalHealthy();
    if (projected.value.record?.id !== row.id) throw new StateError('forbidden', 'Row id source grant no longer holds at commit.');
    await projected.revalidate(); await authority.revalidate(); finalHealthy();
    if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Row id commit authority moved beyond its checkpoint.');
    finalHealthy(); return true;
  } }));
  return async () => {
    healthy();
    const current = await read(model, row.id);
    if (current === null || !sameModelLifetime(row, current) || !admitted && stableStringify(current) !== stableStringify(row)) {
      throw new StateError('forbidden', 'Row id lifetime changed before observation completed.');
    }
    const projected = await observeRowGrantAuthority(context, observed => project(current, observed, read, healthy)); healthy();
    if (projected.value.record?.id !== row.id) throw new StateError('forbidden', 'Row id grant changed before observation completed.');
    await projected.revalidate(); await authority.revalidate(); healthy();
  };
}

type ScenarioReceiptDependencyInput = {
  readonly dependencyId: string; readonly model: ModelName; readonly row: StoredRow; readonly field: string;
  readonly files?: readonly FinalizedFileObservation[];
};
export type ScenarioReceiptRowIdInput = {
  readonly dependencyId: string; readonly model: ModelName; readonly row: StoredRow;
} | {
  readonly dependencyId: string; readonly model: ModelName; readonly reference: AdmittedCall['recordRefs'][number];
};
/** Native host supplies its actual protected binding. For a receipt owner
 * session it must preserve the exact issued row, including its stage. Copies,
 * host overlays and final-row coincidence cannot establish intermediate proof.
 */
export async function observeScenarioReceiptDependency(call: AdmittedCall, store: StoragePort,
  input: ScenarioReceiptDependencyInput): Promise<void> {
  await observeScenarioReceiptDependencyValue(call, store, input, false);
}
/** Derive reserved text metadata from either a genuine current-stage owner row
 * or this call's exact admitted reference. Admission retains its original row
 * and version; current source authority is evaluated against the live lifetime. */
export async function observeScenarioReceiptRowId(call: AdmittedCall, store: StoragePort,
  input: ScenarioReceiptRowIdInput): Promise<string> {
  return (await observeScenarioReceiptDependencyValue(call, store, input, true))!;
}
async function observeScenarioReceiptDependencyValue(call: AdmittedCall, store: StoragePort,
  raw: ScenarioReceiptDependencyInput | ScenarioReceiptRowIdInput, rowId: boolean): Promise<string | undefined> {
  let state: Capture;
  try { state = capture(call, store); }
  catch (error) {
    const carrier = typeof raw === 'object' && raw !== null ? Object.getOwnPropertyDescriptor(raw, 'row') : undefined;
    if (carrier !== undefined && 'value' in carrier) {
      const issuing = ownerRows.get(carrier.value as StoredRow);
      if (issuing !== undefined) issuing.session.capture.poisoned = true;
    }
    throw error;
  }
  const owner = ownerSessions.get(call);
  let acquired = false, acquiredOwner = false;
  try {
    if (state.pending !== 0) return invalid('concurrent observations are forbidden.');
    if (state.returnId !== null) return invalid('observation cannot follow the selected return.');
    let input: ScenarioReceiptDependencyInput;
    let admitted: AdmittedCall['recordRefs'][number] | undefined;
    if (rowId) {
      const hasReference = Object.hasOwn(raw, 'reference');
      object(raw, ['dependencyId', 'model', hasReference ? 'reference' : 'row']);
      if (hasReference) {
        admitted = (raw as Extract<ScenarioReceiptRowIdInput, { reference: unknown }>).reference;
        if (!call.recordRefs.includes(admitted) || admitted.model !== raw.model || admitted.row.id !== admitted.id) {
          return invalid("row id requires this call's exact admitted reference.");
        }
      }
      input = { dependencyId: raw.dependencyId, model: raw.model,
        row: admitted?.row ?? (raw as Extract<ScenarioReceiptRowIdInput, { row: unknown }>).row, field: 'id' };
    } else {
      input = raw as ScenarioReceiptDependencyInput;
      object(input, ['dependencyId', 'model', 'row', 'field', ...(Object.hasOwn(input, 'files') ? ['files'] : [])]);
    }
    // Opaque Files observations never pass through JSON/native wire copying.
    const observed = dataCopy({ dependencyId: input.dependencyId, model: input.model, row: input.row, field: input.field });
    const execution = referenceProducers.get(call.def as GeneratedOperationDef)?.boundExecutionDependencies.get(observed.dependencyId);
    // DESIGN442 (0411): an execution-registered read that is also a result
    // dependency records its observation below (return-dep completeness);
    // execution-only reads keep the early return with no observation.
    const executionResultLinked = execution !== undefined &&
      state.bound.plan.returns.some(returned => returned.dependencies.some(other => other.id === observed.dependencyId));
    const dependency = execution?.association.dependency ?? state.bound.plan.returns.flatMap(entry => entry.dependencies).find(dep => dep.id === observed.dependencyId);
    if (dependency === undefined || dependency.model !== observed.model || dependency.field !== observed.field) return invalid('native observation disagrees with its checked dependency.');
    const issuedConstructor = constructorRows.get(input.row);
    if (issuedConstructor !== undefined && issuedConstructor.profile.leafDependencyId !== dependency.id) {
      return invalid('private constructor row cannot serve another field occurrence.');
    }
    const constructor = issuedConstructor?.profile;
    if (constructor !== undefined) {
      const issued = issuedConstructor;
      if (owner === undefined || owner.stage !== 0 || issued?.owner !== owner || issued.profile !== constructor) {
        return invalid('constructor scalar observation requires its exact original promoted row.');
      }
    }
    const recipient = admittedEventRecipientDependencies(call, state);
    if (recipient?.leafId === dependency.id) {
      const issuedRecipient = eventRecipientRows.get(input.row);
      if (owner === undefined || issuedRecipient?.call !== call || issuedRecipient.owner !== owner ||
          issuedRecipient.stage !== owner.stage || issuedRecipient.sourceId !== recipient.sourceId ||
          issuedRecipient.leafId !== recipient.leafId || observed.model !== 'customer.Contact' || observed.field !== 'email') {
        return invalid('event recipient email requires its exact promoted Contact row.');
      }
    }
    if (state.observations.length + state.intrinsics.length + (executedDependencies.get(state)?.size ?? 0) >= MAX_ITEMS) return invalid('observation budget exceeded.');
    const row = checkedRow(observed.row);
    const narrowed = state.bound.narrowedDependencies.get(dependency.id);
    if (narrowed !== undefined) capturedNarrowedControl(call, owner, state, narrowed, input.row);
    const namedEnum = state.bound.namedEnumDependencies.get(dependency.id);
    const nominal = execution?.profile === undefined ? state.bound.nominalDependencies.get(dependency.id) : { profile: execution.profile };
    const reference = state.bound.referenceDependencies.get(dependency.id);
    const file = state.bound.fileDependencies.get(dependency.id);
    const id = state.bound.idDependencies.get(dependency.id);
    if (rowId && id === undefined) return invalid('row id observation requires its exact reserved metadata dependency.');
    if (id !== undefined && state.observations.some(observation => observation.dependencyId === dependency.id)) return invalid('row id dependency was already observed.');
    if (file !== undefined) scenarioFileWireRefs(file.profile, dependencyObservedWire(dependency, row));
    else if (reference !== undefined) storedReferenceWire(reference.profile, row);
    else if (namedEnum !== undefined) {
      const wire = dependencyObservedWire(dependency, row);
      if (stableStringify(encodeValue(dependency.type, validateValue(state.bound.valueSchema!, dependency.type, wire, 'create'))) !== stableStringify(wire)) return invalid('canonical owning named enum observation required.');
    }
    else if (nominal === undefined) scalarWire(dependency.type, dependencyObservedWire(dependency, row));
    else storedNominalWire(nominal.profile, getDataPath(row.data, dependency.field));
    if (row.archivedAt !== null) return invalid('cannot observe an archived row.');
    const linkedQuery = dependency.queryId === undefined ? undefined : state.queries.find(query => query.plan.id === dependency.queryId);
    const linkedCandidate = linkedQuery?.candidates.find(candidate => candidate.slot === linkedQuery.activeSlot);
    const selectedRead = linkedQuery !== undefined && linkedCandidate !== undefined && input.row === linkedCandidate.row && linkedQuery.selectionSlot === linkedCandidate.slot &&
      linkedQuery.complete && linkedQuery.selectedIndices.includes(linkedQuery.candidates.indexOf(linkedCandidate)) && dependency.role === 'data' &&
      querySelections.get(call.def as GeneratedOperationDef)?.get(linkedQuery.plan.id)?.fields.some(field => field.dependencyId === dependency.id) === true;
    if (dependency.queryId !== undefined && (owner === undefined || linkedQuery === undefined || linkedCandidate === undefined ||
        linkedQuery.call !== call || linkedQuery.owner !== owner || linkedQuery.stage !== owner.stage ||
        owner.executingCall !== call || !owner.busy || linkedQuery.complete && !selectedRead || linkedCandidate.pendingRead !== null ||
        querySlots.get(linkedCandidate.slot)?.execution !== linkedQuery || linkedCandidate.dependencies.has(dependency.id))) {
      return invalid('candidate-only observation requires its exact active owner query slot.');
    }
    // The supplied Turn.position is a separate source occurrence from the
    // prior Turn candidate. Keep this required INT CONTROL confined to the
    // active predicate, after its candidate position read/marker; no generic
    // scalar or nullable admission port is implied.
    const suppliedPosition = !rowId && linkedQuery !== undefined && linkedCandidate !== undefined &&
      dependency.field === 'position' && dependency.type === 'int' && dependency.role === 'control' &&
      dependency.model === linkedQuery.plan.model && state.bound.models.get(dependency.model)?.fields.get('position') === 'int' &&
      !state.bound.narrowedDependencies.has(dependency.id) &&
      !linkedQuery.plan.dependencies.some(item => item.id === dependency.id) &&
      (linkedCandidate.reads.get('position') ?? 0) > 0 && linkedQuery.plan.dependencies.some(item =>
        item.field === 'position' && item.type === 'int' && item.role === 'control' && linkedCandidate.dependencies.has(item.id));
    // The original supplied Branch remains its separate lazy parent source
    // occurrence. Only an exact admitted row can use either busy port.
    if (!rowId && linkedQuery !== undefined && (reference?.profile.kind === 'parent' || suppliedPosition)) {
      admitted = call.recordRefs.find(ref => ref.model === observed.model && ref.row === input.row && ref.id === row.id);
      if (suppliedPosition && (admitted === undefined || admitted.expectedVersion === null || row.version !== admitted.expectedVersion ||
          !requiredVersionedReferenceInput(call.def as GeneratedOperationDef, admitted.param, observed.model))) admitted = undefined;
    }
    // Execution-registered reads verified their row/stage discipline at query
    // time and through once-only above; result-linked ones still record below.
    // Both skip the ordinary busy/parent/issued gates (which cannot pass for
    // execution reads) but keep liveness and owner acquisition.
    if (owner !== undefined) {
      ownerHealthy(owner);
      if (execution === undefined || !executionResultLinked) {
        const issued = ownerRows.get(input.row), parent = queryParentRows.get(input.row);
        const candidate = parent === undefined ? undefined : parent.execution.candidates[querySlots.get(parent.slot)!.index];
        const activeParent = parent !== undefined && !rowId && reference?.profile.kind === 'parent' &&
          parent.dependencyId === dependency.id && parent.execution.call === call && parent.execution.owner === owner &&
          parent.execution.stage === owner.stage && parent.execution.activeSlot === parent.slot && !parent.execution.complete &&
          candidate?.pendingRead === null && (candidate.reads.get('parent') ?? 0) > 0 &&
          parent.execution.plan.dependencies.some(dep => dep.field === 'parent' && candidate.dependencies.has(dep.id));
        const activeAdmittedSource = admitted !== undefined && !rowId && (reference?.profile.kind === 'parent' || suppliedPosition) &&
          linkedQuery !== undefined && linkedCandidate !== undefined;
        if (parent !== undefined && (!activeParent || linkedQuery !== undefined && parent.execution !== linkedQuery) ||
            owner.busy && !activeParent && !activeAdmittedSource && !selectedRead || admitted === undefined &&
            (issued?.session !== owner || issued.stage !== owner.stage || issued.model !== observed.model)) {
          return invalid('observation requires the actual current-stage owner row and active parent query slot.');
        }
      }
      if (!owner.busy) { owner.busy = true; acquiredOwner = true; }
    }
    if (execution !== undefined) {
      const query = state.queries.find(query => query.plan.id === execution.association.queryId);
      const selected = query?.selectedIndices[0];
      if (rowId || owner === undefined || query === undefined || query.call !== call || query.owner !== owner ||
          query.stage !== owner.stage || !query.complete || !query.firstSelected || query.countSelected ||
          query.selectionConsumed || query.anyConsumed || selected === undefined ||
          query.candidates[selected]?.row !== input.row || executedDependencies.get(state)?.has(dependency.id)) {
        return invalid('execution Contract read requires its once-only original first-selected current-stage owner row.');
      }
    }
    if (id !== undefined && owner === undefined && admitted === undefined) return invalid('current row id requires its actual current-stage owner session.');
    state.pending += 1; acquired = true;
    let referenceRevalidate: (() => Promise<void>) | undefined;
    if (execution !== undefined) {
      const current = await owner!.session!.views.final.get(observed.model, row.id);
      if (current === null || !sameModelLifetime(row, current) ||
          stableStringify(getDataPath(current.data, dependency.field)) !== stableStringify(getDataPath(row.data, dependency.field))) {
        throw new StateError('forbidden', 'Execution Contract source differs from its original selected field.');
      }
      // DESIGN442: a `Require` stored read off a marked first-selected row
      // evaluates as the same recorded owner decision; all other execution
      // reads keep viewer authority.
      const decisionQuery = state.queries.find(query => query.plan.id === execution.association.queryId);
      const decisionPolicies = decisionQuery === undefined ? undefined : guardConsumedDecisionPolicies(call,
        owner!, state, decisionQuery.plan, [dependency.field], new Set([row.id]));
      const authority = await observeModelQuerySourceAuthority(call, store, owner!, state, observed.model, current, [dependency.field], 1,
        undefined, decisionPolicies);
      referenceRevalidate = () => authority.requireFields([dependency.field]);
    }
    if (suppliedPosition && admitted !== undefined) {
      const current = await owner!.session!.views.final.get(observed.model, row.id);
      if (current === null || !sameModelLifetime(row, current) ||
          stableStringify(dependencyObservedWire(dependency, current)) !== stableStringify(dependencyObservedWire(dependency, row))) {
        throw new StateError('forbidden', 'Query-linked supplied position lifetime changed.');
      }
      const authority = await observeModelQuerySourceAuthority(call, store, owner!, state, observed.model, current, ['position'], 1);
      referenceRevalidate = () => authority.requireFields(['position']);
    }
    if (id !== undefined) referenceRevalidate = await observeRowIdAuthority(call, store, owner, state, row, observed.model, dependency.id, admitted !== undefined);
    let files: readonly RetainedFinalizedFile[] | undefined;
    if (file !== undefined || nominal?.profile.hasFiles === true) {
      if (owner === undefined || input.files === undefined) return invalid('stored File capture requires the actual owner row and genuine File observations.');
      const captured = await observeStoredFileAuthority(call, store, owner, state, dependency, row, file?.profile ?? nominal!.profile, input.files);
      files = captured.files; referenceRevalidate = captured.revalidate;
    } else if (Object.hasOwn(input, 'files')) return invalid('File facts require the declared stored File or protected contract dependency.');
    if (reference !== undefined) {
      if (owner === undefined) return invalid('source reference capture requires its actual current-stage owner session.');
      if (linkedQuery !== undefined) {
        const current = await owner.session!.views.final.get(observed.model, row.id);
        if (current === null || !sameModelLifetime(row, current) ||
            stableStringify(storedReferenceWire(reference.profile, current)) !== stableStringify(storedReferenceWire(reference.profile, row))) {
          throw new StateError('forbidden', 'Query-linked source reference lifetime changed.');
        }
        const authority = await observeModelQuerySourceAuthority(call, store, owner, state, observed.model, current,
          [dependency.field], 1);
        referenceRevalidate = () => authority.requireFields([dependency.field]);
      } else referenceRevalidate = await observeReferenceAuthority(call, store, owner, state, dependency.id, row, reference.profile, observed.model);
    }
    const current = await store.load(observed.model, row.id);
    capture(call, store);
    const revision = await store.readRevision();
    capture(call, store);
    if (state.returnId !== null) return invalid('observation must complete before return selection.');
    if (revision !== call.revision) throw new StateError('conflict', 'Scenario observation moved beyond its admitted revision.');
    if (referenceRevalidate !== undefined) {
      await referenceRevalidate(); capture(call, store);
      if (owner !== undefined) ownerHealthy(owner);
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Source reference final observation moved beyond its admitted revision.');
      capture(call, store); if (owner !== undefined) ownerHealthy(owner);
    }
    if (execution !== undefined) {
      let executed = executedDependencies.get(state);
      if (executed === undefined) { executed = new Set(); executedDependencies.set(state, executed); }
      executed.add(dependency.id);
      // Execution-only reads record nothing and return here; result-linked
      // execution reads fall through to record their observation below.
      if (!executionResultLinked) {
        return undefined;
      }
    }
    const secrets = state.bound.models.get(observed.model)!.secrets;
    if (secrets.length > MAX_ITEMS) return invalid('original secrecy inventory exceeds its finite budget.');
    const observation = { dependencyId: dependency.id, model: observed.model, row,
      secretFields: [...secrets],
      ...(files === undefined ? {} : { files }),
      stored: current !== null && stableStringify(current) === stableStringify(row), ownerSession: owner !== undefined };
    state.observations.push(observation);
    if (owner !== undefined && [...state.bound.narrowedDependencies.values()].some(binding =>
        scenarioNarrowedFieldControls(binding).some(control => control.id === dependency.id))) {
      narrowedControlInputs.set(observation, { call, owner, stage: owner.stage, row: input.row });
    }
    if (linkedQuery !== undefined) {
      if (linkedQuery.activeSlot !== linkedCandidate!.slot || linkedQuery.complete && !selectedRead || linkedQuery.stage !== owner!.stage ||
          owner!.executingCall !== call || !owner!.busy) return invalid('ordinary observation crossed its active query candidate.');
      linkedCandidate!.dependencies.add(dependency.id);
      queryLinkedObservations.set(observation, { execution: linkedQuery, slot: linkedCandidate!.slot });
    }
    const queryParent = queryParentRows.get(input.row);
    if (queryParent !== undefined) queryParent.observed = true;
    if (reference !== undefined) storedParentInputs.set(observation, { call, owner: owner!, stage: owner!.stage,
      row: input.row, revalidate: referenceRevalidate! });
    if (files !== undefined) storedFileInputs.set(observation, { call, owner: owner!, stage: owner!.stage, revalidate: referenceRevalidate!, used: false });
    return id === undefined ? undefined : row.id;
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
  finally { if (acquired) { state.pending -= 1; if (owner !== undefined && acquiredOwner) owner.busy = false; } }
}

export type ScenarioReceiptIntrinsicInput = {
  readonly dependencyId: string; readonly kind: 'operation-id'; readonly wire: string;
} | {
  readonly dependencyId: string; readonly kind: 'admitted-input'; readonly wire: unknown;
} | {
  readonly dependencyId: string; readonly kind: 'admitted-reference-version'; readonly wire: string;
  /** Exact original admitted slot, selected only after the host checks its
   * private native binding. Copies and current-stage rows are not this slot. */
  readonly reference: AdmittedCall['recordRefs'][number];
};

/** Host reports an actually evaluated checked intrinsic site. State derives
 * identity/version from its protected admission and checks the host's encoded
 * value. This does not attest native evaluation: the verified generated host
 * must check its actual operation/ref binding before calling this producer.
 */
export async function observeScenarioReceiptIntrinsic(call: AdmittedCall, store: StoragePort,
  input: ScenarioReceiptIntrinsicInput): Promise<void> {
  const state = capture(call, store); const owner = ownerSessions.get(call);
  let acquired = false;
  try {
    if (state.pending !== 0 || owner?.busy === true) return invalid('concurrent observations are forbidden.');
    if (state.returnId !== null) return invalid('observation cannot follow the selected return.');
    if (owner !== undefined) ownerHealthy(owner);
    const observed = dataCopy(input);
    const kind = typeof observed === 'object' && observed !== null ? observed.kind : undefined;
    object(observed, ['dependencyId', 'kind', 'wire',
      ...(kind === 'admitted-reference-version' ? ['reference'] : [])]);
    const dependency = state.bound.plan.returns.flatMap(entry => entry.intrinsics ?? [])
      .find(dep => dep.id === observed.dependencyId);
    if (dependency === undefined || dependency.kind !== observed.kind) return invalid('native intrinsic disagrees with its checked dependency.');
    if (state.observations.length + state.intrinsics.length >= MAX_ITEMS) return invalid('observation budget exceeded.');
    let observation: IntrinsicObservation;
    if (dependency.kind === 'operation-id') {
      if (observed.wire !== call.context.operationId) return invalid('intrinsic identity differs from the admitted operation.');
      observation = { dependencyId: dependency.id, kind: dependency.kind, wire: call.context.operationId };
    } else if (dependency.kind === 'admitted-input') {
      const event = admittedEventIntrinsic(call, dependency.parameter);
      const parameter = event === undefined ? dependency.parameter : dependency.parameter==='eventKind'?'kind':dependency.parameter==='eventBody'?'body':event.revisionField.name;
      const wire = dataCopy(admittedInputWire(call.inputs, parameter)); scalarWire(dependency.type, wire);
      if (event !== undefined) {
        const payload = object(admittedWorkEventPayload(call, event.event),
          eventPayloadFields(call,event));
        if (stableStringify(payload[parameter]) !== stableStringify(wire)) {
          return invalid('event revision intrinsic differs from retained Work input.');
        }
      }
      if (stableStringify(wire) !== stableStringify(observed.wire) ||
          stableStringify(encodeValue(dependency.type, decodeValue(dependency.type, wire))) !== stableStringify(wire)) {
        return invalid('intrinsic input differs from its original canonical admitted wire.');
      }
      observation = { dependencyId: dependency.id, kind: dependency.kind, wire };
    } else {
      const member = Object.getOwnPropertyDescriptor(input, 'reference');
      const event = admittedEventIntrinsic(call, dependency.parameter);
      const parameter = event === undefined ? dependency.parameter : event.modelField.name;
      const reference = call.recordRefs.find(ref => ref.param === parameter);
      const sourceRef = event === undefined ? undefined : decodeValue(event.modelField.model,
        object(admittedWorkEventPayload(call, event.event),
          eventPayloadFields(call,event))[event.modelField.name]) as
        { readonly model: string; readonly id: string };
      if (member === undefined || !('value' in member) || reference === undefined || member.value !== reference ||
          reference.model !== dependency.model || reference.id !== reference.row.id ||
          (event === undefined && reference.expectedVersion !== reference.row.version) ||
          (event !== undefined && (sourceRef?.model !== event.modelField.model || sourceRef.id !== reference.id)) ||
          observed.wire !== String(reference.row.version)) {
        return invalid('intrinsic version requires its exact original admitted reference and wire.');
      }
      const row = checkedRow(dataCopy(reference.row));
      if (row.archivedAt !== null) return invalid('cannot observe an archived reference.');
      const secrets = state.bound.models.get(reference.model)!.secrets;
      if (secrets.length > MAX_ITEMS) return invalid('original secrecy inventory exceeds its finite budget.');
      observation = { dependencyId: dependency.id, kind: dependency.kind, wire: String(row.version),
        model: reference.model, row, secretFields: [...secrets] };
    }
    if (owner !== undefined) owner.busy = true;
    state.pending += 1; acquired = true;
    if (observation.kind === 'admitted-reference-version') {
      if (activeCalls.has(call)) {
        const event = dependency.kind === 'admitted-reference-version' ? admittedEventIntrinsic(call, dependency.parameter) : undefined;
        const parameter = event === undefined ? dependency.kind === 'admitted-reference-version' ? dependency.parameter : '' : event.modelField.name;
        const reference = call.recordRefs.find(ref => ref.param === parameter)!;
        const issued = ownerRows.get(reference.row);
        if (owner === undefined || issued?.session !== owner || issued.model !== observation.model || issued.stage > owner.stage) {
          return invalid('child original reference requires its privately admitted owner-stage row.');
        }
      } else {
        const current = await store.load(observation.model, observation.row.id);
        capture(call, store);
        if (current === null || stableStringify(dataCopy(current)) !== stableStringify(observation.row)) {
          return invalid('original admitted reference moved before intrinsic capture.');
        }
      }
    }
    const revision = await store.readRevision(); capture(call, store);
    if (revision !== call.revision) throw new StateError('conflict', 'Scenario intrinsic moved beyond its admitted revision.');
    scalarWire(dependency.type, observation.wire);
    state.intrinsics.push(observation);
  } catch (error) { state.poisoned = true; throw error; }
  finally { if (acquired) { state.pending -= 1; if (owner !== undefined) owner.busy = false; } }
}

function modelResultObservedRow(returned: ScenarioResultDisclosurePlan['returns'][number],
  observations: ScenarioReceiptAssociation['observations'], model: ModelName, id: RecordId): StoredRow | undefined {
  const identities = new Set(returned.dependencies.filter(dependency => dependency.role === 'data' &&
    dependency.model === model && dependency.field === 'id' && dependency.type === 'text').map(dependency => dependency.id));
  return observations.find(observation => identities.has(observation.dependencyId) && observation.model === model &&
    observation.row.id === id && observation.row.archivedAt === null)?.row;
}

/** Influence-linked first-selected lifetime for whole-row idempotent replay.
 * An admitted replay return carries influences but no data-ID dependency, so
 * no separate defining observation exists. State's own completed first
 * selection — the genuine owner row at the live stage, checked source
 * authority, installed commit guard — defines the existing model result
 * lifetime instead. Unselected candidates, foreign rows, other models and
 * unlinked queries keep the refusal at the call sites. */
function firstSelectedExecutionRow(returned: ScenarioResultDisclosurePlan['returns'][number],
  state: Capture, owner: ReceiptOwnerSession, model: ModelName, row: StoredRow): StoredRow | undefined {
  for (const execution of state.queries) {
    if (!execution.complete || !execution.firstSelected) continue;
    if (execution.owner !== owner || execution.stage !== owner.stage) continue;
    if (!returnQueryIds(returned).includes(execution.plan.id)) continue;
    if (execution.plan.model !== model) continue;
    const selected = execution.selectedIndices[0];
    const candidate = selected === undefined ? undefined : execution.candidates[selected];
    if (candidate === undefined || candidate.row.id !== row.id) continue;
    if (!sameModelLifetime(candidate.row, row)) continue;
    return candidate.row;
  }
  return undefined;
}

/** Saved form of the replay lifetime above: the retained influence-linked
 * query's actually selected candidate row, still present and unarchived.
 * Current grants are rechecked by the saved projection, never here. */
function firstSelectedSavedRow(plan: ScenarioResultDisclosurePlan,
  returned: ScenarioResultDisclosurePlan['returns'][number],
  queries: readonly ScenarioReceiptQueryObservation[],
  model: string, id: RecordId): StoredRow | undefined {
  for (const queryId of returnQueryIds(returned)) {
    if (plan.queries?.find(query => query.id === queryId)?.model !== model) continue;
    const saved = queries.find(query => query.queryId === queryId);
    if (saved === undefined) continue;
    const selected = saved.selectedIndices[0];
    const candidate = selected === undefined ? undefined : saved.candidates[selected];
    if (candidate === undefined || candidate.row.id !== id || candidate.row.archivedAt !== null) continue;
    return candidate.row;
  }
  return undefined;
}

/** Bind a once-evaluated stored-model return, not a structural reference or raw
 * native object. The genuine host supplies its exact current owner row.
 * A created result survives net effects; an existing result requires the
 * original data-ID observation — or, for whole-row idempotent replay, the
 * influence-linked completed first selection — and retains that lifetime
 * without a write. */
export async function bindScenarioReceiptModelResult(call: AdmittedCall, store: StoragePort,
  input: { readonly returnId: string; readonly row: StoredRow }): Promise<Readonly<{ id: RecordId }>> {
  const state = capture(call, store), owner = ownerSessions.get(call);
  let acquired = false;
  try {
    object(input, ['returnId', 'row']);
    const model = state.bound.resultModel, issued = ownerRows.get(input.row);
    const returned = state.bound.plan.returns.find(returned => returned.id === input.returnId);
    const producer = referenceProducers.get(call.def as GeneratedOperationDef);
    if (owner === undefined || owner.session === null || model === undefined || returned === undefined ||
        state.returnId !== null || state.modelResult !== undefined || state.pending !== 0 || owner.busy ||
        issued?.session !== owner || issued.model !== model || issued.stage !== owner.stage ||
        producer?.app !== call.context.app || producer.readPolicies === undefined || owner.callGuards.length >= MAX_ITEMS) {
      return invalid('model result requires its genuine current-stage row, original read policy and unused return binding.');
    }
    ownerHealthy(owner);
    const row = checkedRow(dataCopy(input.row)), stage = owner.stage;
    if (row.archivedAt !== null) return invalid('archived model result is unavailable.');
    owner.busy = true; state.pending++; acquired = true;
    const healthy = () => {
      capture(call, store); ownerHealthy(owner);
      if (owner.executingCall !== call || owner.stage !== stage || !owner.busy || state.pending !== 1 ||
          state.returnId !== null || ownerRows.get(input.row) !== issued) return invalid('model result crossed its actual owning return stage.');
    };
    const policyDomains = ownerPolicyDomains(owner, healthy);
    const previous = await owner.session.views.entry.get(model, row.id); healthy();
    const existing = previous !== null;
    const observed = modelResultObservedRow(returned, state.observations, model, row.id) ??
      firstSelectedExecutionRow(returned, state, owner, model, row);
    if (existing && (observed === undefined || !sameModelLifetime(observed, row))) {
      return invalid('existing row result requires its separate defining lifetime profile.');
    }
    if (existing && !sameModelLifetime(previous, row)) {
      return invalid('existing model return requires its genuine entry lifetime.');
    }
    const reader = scenarioReceiptMemberships(owner.call, store), actorUserId = call.context.actor?.userId ?? null,
      teamId = call.context.team?.teamId ?? null;
    const membership = actorUserId === null || teamId === null ? null : await reader.findMembership(teamId, actorUserId); healthy();
    const context: ByContext = { actorUserId, teamId, membership, memberships: reader };
    const project = async (current: StoredRow, observed: ByContext, read: (model: ModelName, id: RecordId) => Promise<StoredRow | null>,
      assertHealthy: () => void, policyQuery = policyDomains.capture) => {
      try {
        return await projectInstalledSourceRowAndAncestors({ model, row: current,
          readPolicies: producer.readPolicies!, policy: producer.policy, context: observed, revision: call.revision,
          fence: undefined, store, rows: new Map([[`${model}\0${current.id}`, current]]), ownerRows: { read, assertHealthy, policyQuery } });
      } catch (error) {
        if (error instanceof FenceConflictError) throw new StateError('conflict', 'Returned model source authority moved beyond its checkpoint.');
        throw error;
      }
    };
    const authority = await observeRowGrantAuthority(context, observed => project(row, observed,
      async (model, id) => { healthy(); const value = await owner.session!.views.final.get(model, id); healthy(); return value; }, healthy));
    healthy();
    if (authority.value.record === null) throw new StateError('forbidden', 'Current returned model authority is unavailable.');
    await authority.revalidate(); healthy();
    if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Model result moved beyond its original return checkpoint.');
    healthy();
    const wire = Object.freeze({ id: row.id });
    state.modelResult = { existing, returnId: returned.id, model, row, wire };
    owner.modelResults.push({ existing, model, row });
    owner.callGuards.push(Object.freeze({ name: `model-result:${call.def.name}:${returned.id}:${stage}`, evaluate: async () => {
      if (owner.finalized === null) return invalid('model result lacks actual final owner effects.');
      const final = owner.finalized;
      const finalHealthy = () => {
        if (owner.finalized !== final || owner.capture.poisoned) return invalid('model result final owner effects changed.');
      };
      const read = async (model: ModelName, id: RecordId): Promise<StoredRow | null> => {
        finalHealthy();
        const write = final.writes.find(write => write.model === model && (write.kind === 'insert' ? write.row.id : write.id) === id);
        const current = write === undefined ? await store.cohortLoad({ model, id, expectedRevision: call.revision }) : write.kind === 'remove' ? null : write.row;
        finalHealthy(); return current;
      };
      const current = await read(model, row.id);
      if (current === null || !sameModelLifetime(row, current)) throw new StateError('forbidden', 'Returned model lifetime is unavailable at commit.');
      const projected = await observeRowGrantAuthority(context, observed => project(current, observed, read, finalHealthy, policyDomains.retained(finalHealthy, final.writes)));
      finalHealthy();
      if (projected.value.record === null) throw new StateError('forbidden', 'Returned model grant no longer holds at commit.');
      await projected.revalidate(); await authority.revalidate(); finalHealthy();
      if (await store.readRevision() !== call.revision) throw new StateError('conflict', 'Returned model commit authority moved beyond its checkpoint.');
      finalHealthy(); return true;
    } }));
    return wire;
  } catch (error) { state.poisoned = true; if (owner !== undefined) owner.capture.poisoned = true; throw error; }
  finally { if (acquired) { state.pending--; owner!.busy = false; } }
}

function sameModelLifetime(original: StoredRow, current: StoredRow): boolean {
  return current.id === original.id && current.archivedAt === null && current.version >= original.version &&
    current.created === original.created && current.createdBy === original.createdBy &&
    stableStringify(current.parent ?? null) === stableStringify(original.parent ?? null);
}

export function selectScenarioReceiptReturn(call: AdmittedCall, store: StoragePort, returnId: string): void {
  const state = capture(call, store);
  try {
    if (state.pending !== 0 || ownerSessions.get(call)?.busy === true) { state.poisoned = true; return invalid('return selection cannot precede pending owner reads/observations.'); }
    if (state.bound.plan.eventNoticeAudit!==undefined && eventNoticeCaptures.get(state)?.consumed!==true) return invalid('Event Notice must consume its complete original audit capture.');
    if (state.bound.plan.purchaseReceiveAll !== undefined && state.modelResult?.existing === false && !purchaseAllRuns.has(state)) {
      return invalid('Purchase return omitted its checked post-write ALL decision.');
    }
    const returned = state.bound.plan.returns.find(entry => entry.id === returnId);
    if (state.returnId !== null || returned === undefined) return invalid('one actual checked return path required.');
    if (state.bound.termDecision !== undefined && state.termDecision === undefined) {
      return invalid('paid term return omitted its complete original owner decision.');
    }
    if (state.bound.leaveRequestDecision !== undefined && state.leaveRequestDecision === undefined) {
      return invalid('leave request return omitted its complete original owner decision.');
    }
    const countFirstSeat = countFirstSeatProfile(call.def as GeneratedOperationDef, state.bound);
    if (countFirstSeat !== undefined) {
      const [count, first] = state.queries;
      const selected = first?.selectedIndices[0] !== undefined;
      if (state.queries.length !== 2 || count?.plan.id !== countFirstSeat.count.id ||
          first?.plan.id !== countFirstSeat.first.id || count.stage !== 0 || first.stage !== 0 ||
          !count.ownerDecision || !first.ownerDecision || !count.complete || !first.complete ||
          !count.countSelected || !first.firstSelected ||
          (executedDependencies.get(state)?.has(countFirstSeat.activeDependencyId) === true) !== selected) {
        return invalid('seat assignment requires its consumed capacity count, selected target and guarded active read before effects return.');
      }
    }
    requireReturnDependencies(state, returned, state.observations);
    if (returned.intrinsics?.some(dep => !state.intrinsics.some(entry => entry.dependencyId === dep.id))) {
      return invalid('required observations must complete before selecting the actual return.');
    }
    requireQueryResult(state, returned, state.bound.resultModel === undefined ? state.queryResult : state.modelResult?.wire);
    state.returnId = returnId;
  } catch (error) { state.poisoned = true; throw error; }
}

function checkedRow(value: unknown): StoredRow {
  const row = value as StoredRow;
  if (typeof value !== 'object' || value === null || Array.isArray(value) ||
      typeof row.id !== 'string' || row.id === '' || !Number.isSafeInteger(row.version) || row.version < 1 ||
      !Number.isFinite(row.created) || !Number.isFinite(row.updated) || typeof row.createdBy !== 'string' || typeof row.updatedBy !== 'string' ||
      (row.archivedAt !== null && !Number.isFinite(row.archivedAt)) ||
      typeof row.data !== 'object' || row.data === null || Array.isArray(row.data) ||
      (row.parent !== undefined && row.parent !== null &&
        (typeof row.parent.model !== 'string' || typeof row.parent.id !== 'string'))) return invalid('invalid saved row snapshot.');
  return row;
}

/**
 * Due Work admission bytes recorded from installed-producer staging.
 * `scheduleWrite` is a frozen copy of the single staged `work.schedule`
 * update produced by the installed `stageDueSchedule` for this admitted
 * call — never handler output. Recorded once per admitted call by State
 * invoke admission from the trusted invoker input (see
 * `noteDueWorkAdmission`); `retainScenarioReceipt` below compares the
 * returned pair against it, so executor byte replacement refuses.
 */
export interface DueWorkAdmission {
  readonly event: string;
  readonly occurrenceId: string;
  readonly key: string;
  readonly scope: { readonly app: string; readonly owner: string; readonly ownerPackage: string };
  readonly scheduleWrite: unknown;
  /** Original staged Work payload, required only by typed event SENDs. */
  readonly eventPayload?: unknown;
}
/** Retained ordinary handler admission from the installed Work producer. The
 * executor also loads both physical rows at the admitted revision; these
 * copied coordinates cannot mint a declared event or a handler route. */
export interface RetainedEventAdmission {
  readonly event: 'rent_reservations.ReservationChanged';
  readonly sourceOccurrenceId: string;
  readonly handlerOccurrenceId: string;
  readonly scope: { readonly app: string; readonly owner: string; readonly ownerPackage: string };
  readonly eventPayload: Readonly<Record<string, unknown>>;
}
export interface RetainedGuardedHandlerAdmission {
  readonly event: string;
  readonly sourceOccurrenceId: string;
  readonly handlerOccurrenceId: string;
  readonly scope: { readonly app: string; readonly owner: string; readonly ownerPackage: string };
  readonly eventPayload: Readonly<Record<string, unknown>>;
}
const retainedGuardedAdmissions=new WeakMap<AdmittedCall,{readonly admission:RetainedGuardedHandlerAdmission;
  readonly source:StoredRow;readonly handler:StoredRow;
  readonly frameworkWrites:Map<string,DomainWrite>;readonly frameworkVersions:Map<string,number>;readonly schedules:unknown[];refused:boolean}>();
/** The installed retained Work driver supplies coordinates, never read authority.
 * Both physical rows must independently match this bound private source frame. */
export async function noteRetainedGuardedHandlerAdmission(call:AdmittedCall,store:StoragePort,
  input:RetainedGuardedHandlerAdmission):Promise<(effects:SystemStaging)=>void> {
  assertScenarioReceiptCallExecution(call,store);
  const plan=boundPlans.get(call.def as GeneratedOperationDef)?.plan.retainedGuardedHandler;
  const raw=object(dataCopy(input),['event','sourceOccurrenceId','handlerOccurrenceId','scope','eventPayload']);
  const scope=object(raw['scope'],['app','owner','ownerPackage']);
  // The retained driver admits declared singular Model fields as current
  // identities. Keep the full original Work payload below, but compare its
  // exact installed Model slots with that same canonical admitted wire.
  const admittedPayload={...object(raw['eventPayload'],(call.def as GeneratedOperationDef).descriptor.inputs.map(field=>field.name))};
  for(const field of (call.def as GeneratedOperationDef).descriptor.inputs) {
    if(field.kind!=='ref')continue;
    if(Object.hasOwn((call.def as GeneratedOperationDef).inputArrays,field.name)) {
      return invalid('retained Model inputs require their installed singular declaration.');
    }
    if(admittedPayload[field.name]===null) {
      if(field.nullable!==true)return invalid('retained required Model input cannot be null.');
      continue;
    }
    const reference=decodeValue(field.model,admittedPayload[field.name]) as {readonly id:string};
    if(!call.recordRefs.some(ref=>ref.param===field.name && ref.model===field.model && ref.id===reference.id
        && ref.expectedVersion===null && ref.row.id===ref.id && ref.row.archivedAt===null)) {
      return invalid('retained Model input differs from its actual admitted current identity.');
    }
    admittedPayload[field.name]=encodeValue(field.model,makeRecordRef(field.model,reference.id));
  }
  if(plan===undefined || retainedGuardedAdmissions.has(call) || plan.owner!==call.def.name ||
      raw['event']!==plan.event || call.context.kind!=='trusted' || call.context.actor!==null ||
      call.context.source!=='schedule' || ![`event:${plan.event}`,`schedule:${plan.event}`].includes(call.context.trustedSource??'') ||
      scope['app']!==call.context.app || scope['owner']!==(call.context.team?.teamId??call.context.app) ||
      raw['handlerOccurrenceId']!==`handler/v1/${encodeURIComponent(text(raw['sourceOccurrenceId']))}/${encodeURIComponent(call.def.name)}` ||
      stableStringify(admittedPayload)!==stableStringify(call.inputs)) {
    return invalid('retained SEND frame differs from its actual admitted Work source.');
  }
  const source=await store.cohortLoad({model:'work.occurrence' as ModelName,
    id:text(raw['sourceOccurrenceId']) as RecordId,expectedRevision:call.revision});
  const handler=await store.cohortLoad({model:'work.handler_occurrence' as ModelName,
    id:text(raw['handlerOccurrenceId']) as RecordId,expectedRevision:call.revision});
  const result=source?.data['result'] as Record<string,unknown>|undefined;
  const routes=result?.['handlers'];
  const scheduled=call.context.trustedSource===`schedule:${plan.event}`;
  const schedule=scheduled?await store.cohortLoad({model:'work.schedule' as ModelName,
    id:text(raw['sourceOccurrenceId']) as RecordId,expectedRevision:call.revision}):null;
  const sourceMatches=scheduled ? schedule!==null && schedule.archivedAt===null &&
    schedule.data['occurrenceId']===source?.id && schedule.data['event']===plan.event &&
    schedule.data['state']==='admitted' && schedule.data['scopeApp']===scope['app'] &&
    schedule.data['scopeOwner']===scope['owner'] && schedule.data['scopeOwnerPackage']===scope['ownerPackage'] &&
    stableStringify(schedule.data['payload'])===stableStringify(raw['eventPayload']) &&
    result!==undefined && Object.keys(result).length===3 &&
    ['fanouts','bounds','handlers'].every(key=>Object.hasOwn(result,key)) &&
    Array.isArray(result['fanouts']) && typeof result['bounds']==='object' && result['bounds']!==null :
    result?.['kind']==='declared-event-source' && result['event']===plan.event &&
    stableStringify(result['payload'])===stableStringify(raw['eventPayload']) &&
    stableStringify(result['scope'])===stableStringify(scope);
  if(source===null || handler===null || source.archivedAt!==null || handler.archivedAt!==null ||
      source.data['status']!=='completed' || source.data['code']!==null || source.data['message']!==null ||
      !sourceMatches || !Array.isArray(routes) ||
      !routes.some(route=>stableStringify(route)===stableStringify({handler:call.def.name,
        ...(scheduled?{}:{kind:'ordinary'}),occurrenceId:handler.id})) ||
      handler.data['state']!=='pending' || handler.data['sourceOccurrence']!==source.id ||
      handler.data['handler']!==call.def.name || handler.data['event']!==plan.event ||
      stableStringify(handler.data['payload'])!==stableStringify(raw['eventPayload']) ||
      handler.data['scopeApp']!==scope['app'] || handler.data['scopeOwner']!==scope['owner'] ||
      handler.data['scopeOwnerPackage']!==scope['ownerPackage'] || await store.readRevision()!==call.revision) {
    return invalid('retained SEND frame lost its physical original Work source/route/payload.');
  }
  const admitted={admission:deepFreeze(raw) as unknown as RetainedGuardedHandlerAdmission,
    source:deepFreeze(dataCopy(source)) as StoredRow,handler:deepFreeze(dataCopy(handler)) as StoredRow,
    frameworkWrites:new Map<string,DomainWrite>(),frameworkVersions:new Map<string,number>(),schedules:[] as unknown[],refused:false};
  retainedGuardedAdmissions.set(call,admitted);
  // This closure is held only by the installed retained Work driver. It sees
  // the actual Schedule/Cancel producer output before the host merges it;
  // authored arguments and returned execution effects cannot call this port.
  return effects=>{
    try {
      assertScenarioReceiptCallExecution(call,store);
      const owner=ownerSessions.get(call);
      if(retainedGuardedAdmissions.get(call)!==admitted || owner===undefined || owner.closed ||
          owner.executingCall!==call || owner.busy || owner.capture.pending!==0) {
        return invalid('retained Work stage crossed its actual owner execution.');
      }
      const copied=object(dataCopy(effects),Object.keys(effects));
      if(Object.keys(copied).some(key=>!['writes','schedules','result'].includes(key))) {
        return invalid('retained continuation stage may not supply business effects or an outbox.');
      }
      for(const rawWrite of list(copied['writes']??[])) {
        const w=object(rawWrite,['kind','model',...(typeof rawWrite==='object' && rawWrite!==null &&
          (rawWrite as {kind?:unknown}).kind==='insert'?['row']:['id','expectedVersion','row'])]);
        const model=text(w['model']) as ModelName;
        if(!['work.schedule','work.supersession'].includes(model) || owner.capture.bound.models.has(model) ||
            w['kind']!=='insert' && w['kind']!=='update') {
          return invalid('retained Work stage is outside the installed Schedule/Cancel tables.');
        }
        const row=checkedRow(w['row']),id=w['kind']==='insert'?row.id:text(w['id']) as RecordId;
        if(row.id!==id || w['kind']==='update' && (!Number.isSafeInteger(w['expectedVersion']) ||
            (w['expectedVersion'] as number)<1)) return invalid('retained Work stage lacks its exact row/version.');
        const key=`${model}\0${id}`,prior=admitted.frameworkWrites.get(key);
        if(prior!==undefined && (w['kind']!=='update' || prior.kind==='remove' ||
            admitted.frameworkVersions.get(key)!==w['expectedVersion'])) return invalid('retained Work stages changed their original order.');
        const firstVersion=prior===undefined ? w['kind']==='insert'?0:w['expectedVersion'] as number:
          prior.kind==='insert'?0:prior.expectedVersion;
        const next=deepFreeze({...row,version:(firstVersion+1) as typeof row.version});
        // Work's source overlay collapses repeated touches onto their first
        // physical version. Preserve first-touch ordering and the complete row.
        admitted.frameworkWrites.set(key,firstVersion===0?{kind:'insert',model,row:next}:
          {kind:'update',model,id,expectedVersion:firstVersion as typeof row.version,row:next});
        admitted.frameworkVersions.set(key,row.version);
        if(admitted.frameworkWrites.size>MAX_ITEMS) return invalid('retained Work stage census exceeded.');
      }
      admitted.schedules.push(...list(copied['schedules']??[]));
      if(admitted.schedules.length>MAX_ITEMS) return invalid('retained schedule census exceeded.');
    } catch(error) { const state=captures.get(call);if(state!==undefined)state.poisoned=true;throw error; }
  };
}

const retainedEventAdmissions = new WeakMap<AdmittedCall, RetainedEventAdmission>();
export function noteRetainedEventAdmission(call: AdmittedCall, admission: RetainedEventAdmission): void {
  if (retainedEventAdmissions.has(call)) return invalid('duplicate retained Work event admission.');
  const raw = object(dataCopy(admission), ['event', 'sourceOccurrenceId', 'handlerOccurrenceId', 'scope', 'eventPayload']);
  const scope = object(raw['scope'], ['app', 'owner', 'ownerPackage']);
  for (const key of ['sourceOccurrenceId', 'handlerOccurrenceId'] as const) {
    if (text(raw[key]) === '') return invalid('retained Work event needs its physical occurrence ids.');
  }
  for (const key of ['app', 'owner', 'ownerPackage'] as const) if (text(scope[key]) === '') {
    return invalid('retained Work event needs its original scope.');
  }
  object(raw['eventPayload'], ['booking', 'revision']);
  if (raw['event'] !== 'rent_reservations.ReservationChanged' ||
      call.def.name !== 'rent_reservations.correspondence' ||
      call.context.kind !== 'trusted' || call.context.source !== 'schedule' ||
      call.context.trustedSource !== `event:${raw['event']}` ||
      call.context.app !== scope['app'] ||
      (call.context.team?.teamId ?? call.context.app) !== scope['owner'] ||
      scope['ownerPackage'] !== 'rent_reservations' ||
      raw['handlerOccurrenceId'] !== `handler/v1/${encodeURIComponent(raw['sourceOccurrenceId'] as string)}/${encodeURIComponent(call.def.name)}`) {
    return invalid('retained Work event differs from its admitted declared handler.');
  }
  retainedEventAdmissions.set(call, deepFreeze(raw) as unknown as RetainedEventAdmission);
}
const dueWorkAdmissions = new WeakMap<AdmittedCall, DueWorkAdmission>();
export function noteDueWorkAdmission(call: AdmittedCall, admission: DueWorkAdmission): void {
  if (dueWorkAdmissions.has(call)) return invalid('duplicate due Work admission for one admitted call.');
  if (typeof admission !== 'object' || admission === null || Array.isArray(admission)) return invalid('due Work admission requires its defining shape.');
  for (const field of ['event', 'occurrenceId', 'key'] as const) {
    if (typeof admission[field] !== 'string' || (admission[field] as string) === '') return invalid('due Work admission requires its exact due coordinates.');
  }
  const scope = admission.scope;
  if (typeof scope !== 'object' || scope === null || Array.isArray(scope) ||
    typeof (scope as DueWorkAdmission['scope']).app !== 'string' ||
    typeof (scope as DueWorkAdmission['scope']).owner !== 'string' ||
    typeof (scope as DueWorkAdmission['scope']).ownerPackage !== 'string') return invalid('due Work admission requires its exact due scope.');
  const staged = admission.scheduleWrite;
  if (typeof staged !== 'object' || staged === null || Array.isArray(staged) ||
    (staged as { readonly model?: unknown }).model !== 'work.schedule' ||
    (staged as { readonly kind?: unknown }).kind !== 'update') return invalid('due Work admission requires its staged schedule update.');
  if (Object.hasOwn(admission, 'eventPayload')) {
    const write = staged as { readonly row?: { readonly data?: { readonly payload?: unknown } } };
    if (typeof admission.eventPayload !== 'object' || admission.eventPayload === null || Array.isArray(admission.eventPayload) ||
        stableStringify(dataCopy(write.row?.data?.payload)) !== stableStringify(dataCopy(admission.eventPayload))) {
      return invalid('due event payload differs from its installed staged Work head.');
    }
  }
  const context = call.context as { readonly kind?: unknown; readonly source?: unknown; readonly trustedSource?: unknown };
  if (context.kind !== 'trusted' || context.source !== 'schedule' ||
    context.trustedSource !== `schedule:${admission.event}`) return invalid('due Work admission differs from its admitted trusted schedule call.');
  dueWorkAdmissions.set(call, deepFreeze(dataCopy(admission)));
}
function isDueWorkWrite(write: unknown): boolean {
  return typeof write === 'object' && write !== null &&
    ((write as { readonly model?: unknown }).model === 'work.schedule' ||
      (write as { readonly model?: unknown }).model === 'work.occurrence');
}
/**
 * Fence-coherent due Work verification (scope-1 issuance binding). The
 * two-write census is necessary only: sufficiency is byte-equality of the
 * returned schedule update against the recorded installed-producer staging
 * plus occurrence insert coherence and admitted-call coordination. A forged
 * well-shaped replacement (altered payload/time/state with admitted
 * ids/event/scope) fails the byte comparison. Never a model-name strip.
 */
function verifyDueWorkWrites(call: AdmittedCall, admission: DueWorkAdmission, writes: readonly unknown[], result: unknown): 'completed' | 'failed' {
  const pair = writes.filter(isDueWorkWrite);
  if (pair.length !== 2 || pair.length !== writes.filter(write =>
    typeof write === 'object' && write !== null &&
    typeof (write as { readonly model?: unknown }).model === 'string' &&
    ((write as { readonly model?: unknown }).model as string).startsWith('work.')).length) {
    return invalid('due Work pair must be exactly one schedule update plus one occurrence insert, nothing else.');
  }
  const schedule = pair.find(write => (write as { readonly model?: unknown }).model === 'work.schedule');
  const occurrence = pair.find(write => (write as { readonly model?: unknown }).model === 'work.occurrence');
  if (schedule === undefined || occurrence === undefined) return invalid('due Work pair must be exactly one schedule update plus one occurrence insert, nothing else.');
  if ((schedule as { readonly kind?: unknown }).kind !== 'update' ||
    (occurrence as { readonly kind?: unknown }).kind !== 'insert') {
    return invalid('due Work pair must be exactly one schedule update plus one occurrence insert, nothing else.');
  }
  if (stableStringify(dataCopy(schedule)) !== stableStringify(dataCopy(admission.scheduleWrite))) {
    return invalid('due schedule write differs from its recorded staged admission.');
  }
  const row = (schedule as { readonly row?: unknown }).row;
  if (typeof row !== 'object' || row === null || Array.isArray(row)) return invalid('due schedule write carries no stored row.');
  const data = (row as { readonly data?: unknown }).data;
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return invalid('due schedule write carries no row data.');
  const fields = data as Record<string, unknown>;
  if ((schedule as { readonly id?: unknown }).id !== admission.occurrenceId ||
    fields['occurrenceId'] !== admission.occurrenceId || fields['key'] !== admission.key ||
    fields['event'] !== admission.event || fields['state'] !== 'admitted' ||
    fields['scopeApp'] !== admission.scope.app || fields['scopeOwner'] !== admission.scope.owner ||
    fields['scopeOwnerPackage'] !== admission.scope.ownerPackage) {
    return invalid('due schedule write disagrees with its admitted due coordinates.');
  }
  const orow = (occurrence as { readonly row?: unknown }).row;
  if (typeof orow !== 'object' || orow === null || Array.isArray(orow)) return invalid('due occurrence write carries no stored row.');
  const odata = (orow as { readonly data?: unknown }).data;
  if (typeof odata !== 'object' || odata === null || Array.isArray(odata)) return invalid('due occurrence write carries no row data.');
  const ofields = odata as Record<string, unknown>;
  if ((orow as { readonly id?: unknown }).id !== admission.occurrenceId ||
    ofields['occurrenceId'] !== admission.occurrenceId) {
    return invalid('due occurrence write disagrees with its admitted occurrence.');
  }
  const status = ofields['status'];
  if (status !== 'completed' && status !== 'failed') return invalid('due occurrence write carries no terminal status.');
  const code = ofields['code'], message = ofields['message'];
  if (status === 'failed') {
    if (typeof code !== 'string' || code === '' || typeof message !== 'string' || message === '' || result !== null) {
      return invalid('due failed terminal requires its exact code/message with a null result.');
    }
  } else if (code !== null || message !== null) {
    return invalid('due completed terminal requires null code/message.');
  }
  return status;
}

/** Retained declared handlers append their terminal Work pair outside the
 * owner's business finalizer. The pair is tied to the physical route loaded
 * at admission; all preceding Work writes remain byte-equal to that finalizer. */
function verifyRetainedNoticeTerminal(call: AdmittedCall, admission: RetainedGuardedHandlerAdmission,
  original: StoredRow | null, pair: readonly unknown[], refused=false): void {
  if (original === null || pair.length !== 2) return invalid('Rent correspondence lacks its exact retained terminal pair.');
  const update = object(pair[0], ['kind', 'model', 'id', 'expectedVersion', 'row']);
  const insert = object(pair[1], ['kind', 'model', 'row']);
  const changed = checkedRow(dataCopy(update['row']));
  const receipt = checkedRow(dataCopy(insert['row']));
  if (update['kind'] !== 'update' || update['model'] !== 'work.handler_occurrence' ||
      update['id'] !== admission.handlerOccurrenceId || update['expectedVersion'] !== original.version ||
      changed.id !== original.id || changed.version !== original.version + 1 ||
      !sameModelLifetime(original, changed) || changed.updated !== call.context.now ||
      changed.updatedBy !== call.context.trustedSource ||
      stableStringify(changed.data) !== stableStringify({ ...original.data, state: refused?'failed':'completed' }) ||
      insert['kind'] !== 'insert' || insert['model'] !== 'work.occurrence' ||
      receipt.id !== admission.handlerOccurrenceId || receipt.version !== 1 ||
      receipt.archivedAt !== null || receipt.parent !== null ||
      receipt.created !== call.context.now || receipt.updated !== call.context.now ||
      receipt.createdBy !== call.context.trustedSource || receipt.updatedBy !== call.context.trustedSource) {
    return invalid('Rent correspondence terminal changed its original retained route.');
  }
  const data = object(receipt.data, ['occurrenceId', 'status', 'result', 'code', 'message', 'recordedAtMs',
    ...(Object.hasOwn(receipt.data, 'filePayloadOrigin') ? ['filePayloadOrigin'] : [])]);
  if (data['occurrenceId'] !== admission.handlerOccurrenceId || data['status'] !== (refused?'failed':'completed') ||
      data['result'] !== null || data['code'] !== (refused?'require-false':null) ||
      data['message'] !== (refused?'handler requirement rejected the occurrence':null) ||
      data['recordedAtMs'] !== call.context.now ||
      Object.hasOwn(original.data, 'filePayloadOrigin') !== Object.hasOwn(data, 'filePayloadOrigin')) {
    return invalid('Rent correspondence terminal lacks its exact completed void receipt.');
  }
  if (Object.hasOwn(data, 'filePayloadOrigin')) {
    const header = object(data['filePayloadOrigin'], ['version', 'inventory', 'declarationSetId', 'slot',
      'scope', 'origin', 'files']);
    const origin = object(header['origin'], ['kind', 'occurrenceId', 'operationId', 'handler', 'event']);
    if (origin['kind'] !== 'handler-result' || origin['occurrenceId'] !== admission.handlerOccurrenceId ||
        origin['operationId'] !== call.context.operationId ||
        stableStringify(origin['event']) !== stableStringify(
          (original.data['filePayloadOrigin'] as { origin: unknown }).origin) ||
        (origin['handler'] as { callable?: { id?: unknown } }).callable?.id !== call.def.name) {
      return invalid('Rent correspondence terminal File header lost its retained handler source.');
    }
  }
}

/** The checked term source has two successful void tails. A hidden previous
 * Renewal is an idempotent replay; absence creates exactly one child and its
 * keyed RenewalDue schedule in the same committed effect set. */
function verifyPaidTermEffects(call: AdmittedCall, decision: NonNullable<Capture['termDecision']>,
  owner: ReceiptOwnerSession | undefined, effects: ExecutionEffects): void {
  if (owner === undefined || owner.finalized === null || call.def.name !== 'member_terms.term' ||
      effects.result !== null || effects.outbox.length !== 0 ||
      owner.finalized.schedules.length !== 0) {
    return invalid('paid term lacks its exact void owner effects.');
  }
  const writes = owner.finalized.writes;
  const work = owner.commitEffects!.writes.filter(isDueWorkWrite);
  if (decision.previous !== null) {
    if (owner.stage !== 0 || writes.length !== 0 || work.length !== 0 || effects.schedules.length !== 0) {
      return invalid('existing paid Renewal cannot create or schedule another term.');
    }
    return;
  }
  const write = writes[0], schedule = effects.schedules[0], scheduled = work[0];
  if (owner.stage !== 1 || writes.length !== 1 || write?.kind !== 'insert' ||
      write.model !== 'member_terms.Renewal' || effects.schedules.length !== 1 ||
      schedule?.op !== 'replace' || work.length !== 1 || scheduled?.kind !== 'insert' ||
      scheduled.model !== 'work.schedule') {
    return invalid('new paid term requires one Renewal insert and one schedule.');
  }
  const row = write.row;
  const actor = call.context.actor?.userId;
  const scope = call.checkpoint?.owner;
  const expectedKey = scope === undefined ? null :
    [call.context.app, 'member_terms', scope, row.id].map(encodeURIComponent).join('/');
  const lineage = scheduled.row;
  const payload = { renewal: encodeValue('member_terms.Renewal',
    makeRecordRef('member_terms.Renewal', row.id, BigInt(row.version))) };
  if (row.version !== 1 || row.archivedAt !== null || row.parent?.model !== 'member_terms.Membership' ||
      row.parent.id !== decision.membership.id ||
      decodeValue('int', row.data['cycle']) !== decision.cycle ||
      stableStringify(row.data['capture'] ?? null) !==
        stableStringify(decision.capture === null ? null : { id: decision.capture.id }) ||
      actor === undefined || stableStringify(row.data['requester']) !== stableStringify({ id: actor }) ||
      stableStringify(row.data['consent'] ?? null) !== stableStringify(decision.membership.data['consent'] ?? null) ||
      expectedKey === null || schedule.key !== expectedKey || schedule.at !== call.context.now ||
      schedule.event !== 'member_terms.RenewalDue' ||
      stableStringify(schedule.payload) !== stableStringify(payload) ||
      lineage.version !== 1 || lineage.archivedAt !== null || lineage.parent !== null ||
      lineage.data['occurrenceId'] !== lineage.id || lineage.data['key'] !== row.id ||
      lineage.data['scopeApp'] !== call.context.app || lineage.data['scopeOwner'] !== scope ||
      lineage.data['scopeOwnerPackage'] !== 'member_terms' || lineage.data['at'] !== call.context.now ||
      lineage.data['event'] !== 'member_terms.RenewalDue' || lineage.data['state'] !== 'pending' ||
      lineage.data['replaces'] !== null ||
      stableStringify(lineage.data['payload']) !== stableStringify(schedule.payload)) {
    return invalid('paid Renewal or RenewalDue differs from its original CREATE and SCHEDULE.');
  }
}
function verifyLeaveRequestEffects(call: AdmittedCall, decision: NonNullable<Capture['leaveRequestDecision']>,
  owner: ReceiptOwnerSession | undefined, effects: ExecutionEffects): void {
  if (owner === undefined || owner.finalized === null || owner.commitEffects === null ||
      call.def.name !== 'leave.request' || effects.result !== null ||
      effects.outbox.length !== 0 || effects.schedules.length !== 0 ||
      owner.finalized.schedules.length !== 0 ||
      owner.stage !== 1 + decision.years.length ||
      decision.years.length === 0 || decision.years.length > 10 ||
      owner.finalized.writes.length !== 1 + decision.years.length ||
      owner.commitEffects.writes.length !== owner.finalized.writes.length) {
    return invalid('leave request lacks its exact bounded Request and Portion effects.');
  }
  const request = owner.finalized.writes.find(write => write.kind === 'insert' &&
    write.model === 'leave.Request' && write.row.id === decision.requestId);
  if (request?.kind !== 'insert' || request.model !== 'leave.Request' ||
      request.row.id !== decision.requestId || request.row.version !== 1 ||
      request.row.archivedAt !== null || request.row.parent?.model !== 'leave.Calendar' ||
      request.row.parent.id !== decision.calendar.id) {
    return invalid('leave request omitted its exact first Request CREATE.');
  }
  const row = request.row, data = row.data;
  const reviewer = admittedInputWire(call.inputs, 'reviewer');
  const allowanceBucket = decision.policy.data['allowance_bucket'] ?? null;
  if (stableStringify(data['location']) !== stableStringify(decision.employee.data['home']) ||
      stableStringify(data['from']) !== stableStringify(admittedInputWire(call.inputs, 'from')) ||
      stableStringify(data['until']) !== stableStringify(admittedInputWire(call.inputs, 'until')) ||
      stableStringify(data['bucket']) !== stableStringify(admittedInputWire(call.inputs, 'bucket')) ||
      stableStringify(data['reason']) !== stableStringify(admittedInputWire(call.inputs, 'reason')) ||
      stableStringify(data['reviewer']) !== stableStringify(reviewer) ||
      stableStringify(data['timezone']) !== stableStringify(decision.calendar.data['timezone']) ||
      stableStringify(data['allowance_bucket'] ?? null) !== stableStringify(allowanceBucket) ||
      stableStringify(data['calendar_version']) !== stableStringify(decision.calendar.data['revision']) ||
      data['state'] !== 'pending' || data['sync'] !== 'none' || data['release_state'] !== 'none' ||
      data['reserve_delivery'] !== null || data['release_delivery'] !== null ||
      data['decision'] !== null || data['schedule_source'] !== null ||
      decodeValue('int', data['schedule_revision']) !== 1n) {
    return invalid('leave Request differs from its original CREATE fields and defaults.');
  }
  if (new Set([decision.requestId, ...decision.portionIds]).size !== 1 + decision.years.length) {
    return invalid('leave request reused an original staged row identity.');
  }
  for (const [index, year] of decision.years.entries()) {
    const write = owner.finalized.writes.find(candidate => candidate.kind === 'insert' &&
      candidate.model === 'leave.Portion' && candidate.row.id === decision.portionIds[index]);
    if (write?.kind !== 'insert' || write.model !== 'leave.Portion' ||
        write.row.id !== decision.portionIds[index] || write.row.version !== 1 ||
        write.row.archivedAt !== null || write.row.parent?.model !== 'leave.Request' ||
        write.row.parent.id !== decision.requestId ||
        stableStringify(write.row.data['allowance'] ?? null) !==
          stableStringify(year.allowance === null ? null : { id: year.allowance.id }) ||
        decodeValue('int', write.row.data['days']) !== BigInt(year.days.length) ||
        stableStringify(write.row.data['dates']) !== stableStringify(year.days.map(day => day.data['date']))) {
      return invalid('leave Portion differs from its selected year, Allowance or working dates.');
    }
  }
}
function verifyLeaveDecideEffects(call: AdmittedCall, decision: NonNullable<Capture['leaveDecideDecision']>,
  owner: ReceiptOwnerSession | undefined, effects: ExecutionEffects): void {
  const sends = owner?.framework;
  const expectedStages = decision.approve ? 2 : 1;
  if (owner === undefined || owner.finalized === null || owner.commitEffects === null ||
      call.def.name !== 'leave.decide' || effects.result !== null || owner.stage !== expectedStages ||
      decision.stageCount !== expectedStages || owner.finalized.writes.length !== 1 ||
      owner.finalized.schedules.length !== 0 || effects.schedules.length !== 0 ||
      sends === null || sends === undefined || sends.skipped.size !== 0 ||
      sends.ordinal !== (decision.approve ? 1 : 0) || sends.queued.size !== (decision.approve ? 1 : 0) ||
      effects.outbox.length !== sends.queued.size) {
    return invalid('leave decision lacks its exact Request and optional reserve SEND effects.');
  }
  const write = owner.finalized.writes[0];
  if (write?.kind !== 'update' || write.model !== 'leave.Request' || write.id !== decision.request.id ||
      write.row.id !== decision.request.id || write.row.archivedAt !== null ||
      write.row.version !== decision.request.version + 1 ||
      !sameModelLifetime(decision.request, write.row)) {
    return invalid('leave decision changed a foreign or incorrectly versioned Request.');
  }
  const [queued] = sends.queued.values();
  const boundRequest = decision.approve && queued !== undefined ?
    object(queued.arguments, ['binding', 'from', 'arguments']) : undefined;
  if (decision.approve && (queued === undefined ||
      queued.target !== 'shift.ScheduleV1.reserve' || queued.operationId !== call.context.operationId ||
      queued.operation !== call.context.operation ||
      queued.dispatchGuard !== owner.capture.bound.leaveDecideDecision?.sendRule.rule ||
      effects.outbox[0]?.intentId !== queued.intentId ||
      boundRequest?.['binding'] !== 'leave.StaffSchedule' ||
      !Object.hasOwn(boundRequest['arguments'] as object, 'value'))) {
    return invalid('leave decision lost its original StaffSchedule reserve SEND.');
  }
  const expected = decision.approve ? { ...decision.request.data,
    state: 'approved', decision: admittedInputWire(call.inputs, 'reason'),
    schedule_source: call.context.operationId, sync: 'pending', reserve_delivery: queued!.intentId } :
    { ...decision.request.data, state: 'rejected', decision: admittedInputWire(call.inputs, 'reason') };
  if (stableStringify(write.row.data) !== stableStringify(expected) ||
      decodeValue('int', write.row.data['schedule_revision']) !== decision.reserveRevision) {
    return invalid('leave decision Request differs from its original SET fields and source revision.');
  }
  if (decision.approve) {
    const request = (boundRequest!['arguments'] as Record<string, unknown>)['value'] as Record<string, unknown>;
    const employee = decodeValue('user', decision.employee.data['user']) as UserRef;
    const location = decodeValue('rent_catalog.Location', decision.request.data['location']) as { readonly id: string };
    if (!isUserRef(employee) || request['source'] !== call.context.operationId ||
        stableStringify(request['employee']) !== stableStringify({ id: employee.id }) ||
        request['location'] !== location.id || request['skill'] !== 'absence' || request['kind'] !== 'absence' ||
        decodeValue('int', request['revision']) !== decision.reserveRevision) {
      return invalid('leave reserve request differs from its checked employee, location or revision.');
    }
  }
}
function verifyMemberRetryEffects(call: AdmittedCall, decision: NonNullable<Capture['memberRetryDecision']>,
  owner: ReceiptOwnerSession | undefined, effects: ExecutionEffects): void {
  const ledger = owner?.framework;
  if (owner === undefined || owner.finalized === null || owner.commitEffects === null || ledger === null ||
      ledger === undefined || call.def.name !== 'member_terms.retry_collection' || effects.result !== null ||
      owner.stage !== 1 || owner.finalized.writes.length !== 1 || owner.finalized.schedules.length !== 0 ||
      effects.schedules.length !== 0 || ledger.ordinal !== 1 ||
      ledger.queued.size !== (decision.queued ? 1 : 0) ||
      ledger.skipped.size !== (decision.queued ? 0 : 1) ||
      effects.outbox.length !== (decision.queued ? 1 : 0)) {
    return invalid('member retry lacks its one guarded charge and one Term update.');
  }
  const write = owner.finalized.writes[0];
  if (write?.kind !== 'update' || write.model !== 'member_terms.Term' ||
      write.id !== decision.term.id || write.row.id !== decision.term.id ||
      write.row.archivedAt !== null || write.row.version !== decision.term.version + 1 ||
      !sameModelLifetime(decision.term, write.row) ||
      stableStringify(write.row.data) !== stableStringify({ ...decision.term.data,
        charge_delivery: decision.deliveryId, collection: 'pending' })) {
    return invalid('member retry changed a foreign Term or fields beyond its original SET.');
  }
  const queued = ledger.queued.values().next().value;
  const skipped = ledger.skipped.values().next().value;
  const intent = decision.queued ? queued : skipped;
  if (intent === undefined || intent.operationId !== call.context.operationId ||
      intent.operation !== call.context.operation || intent.target !== 'invoice.BillingV1.charge' ||
      (decision.queued ? queued!.intentId : skipped!.deliveryId) !== decision.deliveryId ||
      (decision.queued ? queued!.dispatchGuard : skipped!.guard?.rule) !==
        owner.capture.bound.memberRetryDecision?.sendRule.rule ||
      decision.queued && effects.outbox[0]?.intentId !== queued!.intentId) {
    return invalid('member retry lost its exact original guarded Billing charge.');
  }
  const request = object(decision.queued ? queued!.arguments : skipped!.request,
    ['binding', 'from', 'arguments']);
  const argumentsValue = object(request['arguments'], ['value']);
  const charge = argumentsValue['value'];
  const value = object(charge,
    ['source', 'customer', 'location', 'description', 'amount', 'due', 'consent', 'items',
      ...(typeof charge === 'object' && charge !== null && Object.hasOwn(charge, 'issuer') ? ['issuer'] : []),
      ...(typeof charge === 'object' && charge !== null && Object.hasOwn(charge, 'terms') ? ['terms'] : [])]);
  const items = list(value['items']);
  if (request['binding'] !== 'member_terms.Billing' || items.length !== 1 ||
      value['source'] !== decision.term.data['source'] || value['customer'] !== decision.customer.id ||
      value['location'] !== decision.locationId || value['description'] !== decision.term.data['title'] ||
      stableStringify(value['amount']) !== stableStringify(decision.term.data['price']) ||
      stableStringify(value['consent']) !== stableStringify(decision.term.data['consent'] ?? null) ||
      Object.hasOwn(value, 'issuer') && value['issuer'] !== null ||
      Object.hasOwn(value, 'terms') && value['terms'] !== null) {
    return invalid('member retry charge differs from its immutable Term and Customer snapshot.');
  }
  const from = decodeValue('datetime', decision.term.data['from']) as DatetimeValue;
  const timezone = decodeValue('timezone', decision.membership.data['timezone']) as string;
  const due = encodeValue('date', local_date(from, timezone));
  if (stableStringify(value['due']) !== stableStringify(due)) {
    return invalid('member retry due date differs from its original Membership timezone.');
  }
  const item = object(items[0], ['title', 'quantity', 'price', 'tax', 'discount', 'unit',
    'from', 'until', 'location', 'reference']);
  const price = decodeValue('money', decision.term.data['price']) as { readonly currency: string };
  const tax = decodeValue('money', item['tax']) as { readonly minor: bigint; readonly currency: string };
  const discount = decodeValue('money', item['discount']) as { readonly minor: bigint; readonly currency: string };
  if (item['title'] !== decision.term.data['title'] ||
      decodeValue('int', item['quantity']) !== 1n ||
      stableStringify(item['price']) !== stableStringify(decision.term.data['price']) ||
      tax.minor !== 0n || tax.currency !== price.currency ||
      discount.minor !== 0n || discount.currency !== price.currency ||
      item['unit'] !== 'term' ||
      stableStringify(item['from']) !== stableStringify(decision.term.data['from']) ||
      stableStringify(item['until']) !== stableStringify(decision.term.data['until']) ||
      item['location'] !== decision.locationId || item['reference'] !== decision.term.data['source']) {
    return invalid('member retry charge item differs from its original frozen Term payload.');
  }
}
function verifyInvoiceOverdueEffects(call: AdmittedCall,
  decision: NonNullable<Capture['invoiceOverdueDecision']>, owner: ReceiptOwnerSession | undefined,
  effects: ExecutionEffects, due: DueWorkAdmission | undefined): void {
  const ledger = owner?.framework;
  const dueScheduleKey = due === undefined ? null :
    [due.scope.app, due.scope.ownerPackage, due.scope.owner, due.key].map(encodeURIComponent).join('/');
  if (owner === undefined || owner.finalized === null || owner.commitEffects === null || ledger === null ||
      ledger === undefined || due === undefined || call.def.name !== 'invoice.overdue' || effects.result !== null ||
      owner.stage !== 0 || owner.finalized.writes.length !== 0 || owner.finalized.schedules.length !== 0 ||
      stableStringify(effects.schedules) !== stableStringify([{ op: 'cancel', key: dueScheduleKey }]) ||
      ledger.ordinal !== 1 || ledger.queued.size !== 1 ||
      ledger.skipped.size !== 0 || effects.outbox.length !== 1 || decision.balance.minor <= 0n ||
      decision.invoice.data['state'] !== 'issued') {
    return invalid('overdue decision lacks its one positive guarded Mail SEND and zero business writes.');
  }
  const queued = ledger.queued.values().next().value;
  if (queued === undefined || queued.intentId !== decision.deliveryId ||
      queued.operationId !== call.context.operationId || queued.operation !== call.context.operation ||
      queued.target !== 'std.EmailV1.send' ||
      queued.dispatchGuard !== owner.capture.bound.invoiceOverdueDecision?.sendRule.rule ||
      effects.outbox[0]?.intentId !== queued.intentId) {
    return invalid('overdue Mail differs from its actual source SEND occurrence.');
  }
  const request = object(queued.arguments, ['binding', 'from', 'arguments']);
  const value = request['arguments'];
  const args = object(value, ['to', 'subject', 'body',
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'attachments') ? ['attachments'] : [])]);
  if (request['binding'] !== 'invoice.Mail' ||
      args['to'] !== decision.invoice.data['recipient_email'] ||
      (args['subject'] !== 'Invoice overdue' && args['subject'] !== 'Factuur achterstallig') ||
      Object.hasOwn(args, 'attachments') && list(args['attachments']).length !== 0 ||
      typeof args['body'] !== 'string' ||
      !args['body'].startsWith(`${decision.invoice.data['description']} `)) {
    return invalid('overdue Mail recipient or message differs from its original Invoice source.');
  }
  const url = args['body'].slice(String(decision.invoice.data['description']).length + 1);
  let parsed: URL;
  try { parsed = new URL(url); }
  catch { return invalid('overdue Mail body lacks its original Invoice link.'); }
  if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username !== '' || parsed.password !== '' ||
      parsed.search !== '' || parsed.hash !== '' ||
      !parsed.pathname.endsWith(`/finance/invoice/${decision.invoice.id}`)) {
    return invalid('overdue Mail body differs from its original Invoice link.');
  }
}
function verifyInvoiceCollectEffects(call: AdmittedCall,
  decision: NonNullable<Capture['invoiceCollectDecision']>, owner: ReceiptOwnerSession | undefined,
  effects: ExecutionEffects): void {
  const ledger = owner?.framework;
  const writes = owner?.finalized?.writes.filter(write => !write.model.startsWith('work.')) ?? [];
  if (owner === undefined || owner.finalized === null || owner.commitEffects === null ||
      ledger === null || ledger === undefined || call.def.name !== 'invoice.collect' ||
      effects.result !== null || owner.stage !== 4 || writes.length !== 2 ||
      ledger.ordinal !== 1 || ledger.queued.size !== 1 || ledger.skipped.size !== 0 ||
      effects.outbox.length !== 1 || !decision.queued || decision.balance.minor <= 0n) {
    return invalid('Invoice collection lacks its exact Invoice, Attempt, guarded payment and settlement effects.');
  }
  const invoiceWrite = writes.find(write => write.model === 'invoice.Invoice');
  const attemptWrite = writes.find(write => write.model === 'invoice.Attempt');
  if (invoiceWrite?.kind !== 'update' || invoiceWrite.id !== decision.invoice.id ||
      invoiceWrite.expectedVersion !== decision.invoice.version ||
      invoiceWrite.row.version !== decision.invoice.version + 1 ||
      !sameModelLifetime(decision.invoice, invoiceWrite.row) ||
      stableStringify(invoiceWrite.row.data) !== stableStringify({ ...decision.invoice.data,
        next_collection: null,
        ledger_revision: encodeValue('int',
          (decodeValue('int', decision.invoice.data['ledger_revision']) as bigint) + 1n) })) {
    return invalid('Invoice collection final Invoice differs from its original two SET statements.');
  }
  const attemptModel = owner.capture.bound.artifactModels.get('invoice.Attempt' as ModelName);
  if (attemptModel === undefined) return invalid('Invoice collection lacks its checked Attempt model.');
  const expectedAttempt: Record<string, unknown> = {
    reference: call.context.operationId,
    amount: encodeValue('money', decision.amount), kind: 'collection', delivery: decision.deliveryId,
  };
  const explicit = new Set(Object.keys(expectedAttempt));
  for (const field of attemptModel.fields) {
    if (explicit.has(field.name) || field.default?.kind === 'derived') continue;
    if (field.default?.kind === 'literal') expectedAttempt[field.name] = field.default.value;
    else if (field.default?.kind === 'server' && field.default.init === 'now') {
      expectedAttempt[field.name] = new Date(call.context.now).toISOString();
    } else if (field.default?.kind === 'server' && field.default.init === 'actor') {
      const userId = call.context.actor?.userId;
      if (userId === undefined) return invalid('Invoice collection server actor default has no authenticated actor.');
      expectedAttempt[field.name] = { id: userId };
    } else if (field.nullable === true) expectedAttempt[field.name] = null;
    else if (field.array?.required === false) expectedAttempt[field.name] = [];
    else return invalid('Invoice collection Attempt has an unproved omitted field.');
  }
  if (attemptWrite?.kind !== 'insert' || attemptWrite.row.id !== decision.attemptId ||
      attemptWrite.row.version !== 1 || attemptWrite.row.archivedAt !== null ||
      attemptWrite.row.parent?.model !== 'invoice.Invoice' ||
      attemptWrite.row.parent.id !== decision.invoice.id ||
      stableStringify(attemptWrite.row.data) !== stableStringify(expectedAttempt)) {
    return invalid('Invoice collection Attempt differs from its original CREATE and delivery SET.');
  }
  const queued = ledger.queued.values().next().value;
  if (queued === undefined || queued.intentId !== decision.deliveryId ||
      queued.operationId !== call.context.operationId || queued.operation !== call.context.operation ||
      queued.target !== 'std.PaymentsV1.collect' || queued.occurrenceIndex !== 0 ||
      queued.dispatchGuard !== owner.capture.bound.invoiceCollectDecision?.sendRule.rule ||
      effects.outbox[0]?.intentId !== queued.intentId) {
    return invalid('Invoice collection differs from its one original guarded Payments SEND.');
  }
  const request = object(queued.arguments, ['binding', 'from', 'arguments']);
  const args = object(request['arguments'], ['customer', 'amount', 'reference', 'consent']);
  if (request['binding'] !== 'invoice.Payments' || args['customer'] !== decision.customer.id ||
      args['reference'] !== call.context.operationId || args['consent'] !== null ||
      stableStringify(args['amount']) !== stableStringify(encodeValue('money', decision.amount))) {
    return invalid('Invoice collection payment request differs from its Customer and current balance.');
  }
  const scheduleKey = [call.context.app, 'invoice', call.checkpoint?.owner,
    `${decision.invoice.id}:collection`].map(part => encodeURIComponent(String(part))).join('/');
  if (owner.finalized.schedules.length > 1 || effects.schedules.length > 1 ||
      owner.finalized.schedules.some(schedule => schedule.op !== 'cancel' || schedule.key !== scheduleKey) ||
      effects.schedules.some(schedule => schedule.op !== 'cancel' || schedule.key !== scheduleKey)) {
    return invalid('Invoice collection CANCEL changed another schedule key.');
  }
  const occurrences = effects.writes.filter(write => write.kind === 'insert' &&
    write.model === 'work.occurrence' && write.row.id === decision.eventOccurrenceId);
  const occurrence = occurrences[0];
  const result = occurrence?.kind === 'insert' ? occurrence.row.data['result'] : null;
  if (occurrences.length !== 1 || occurrence?.kind !== 'insert' ||
      occurrence.row.data['status'] !== 'completed' ||
      typeof result !== 'object' || result === null || Array.isArray(result) ||
      (result as Record<string, unknown>)['kind'] !== 'declared-event-source' ||
      (result as Record<string, unknown>)['event'] !== 'invoice.InvoiceSettlement' ||
      stableStringify((result as Record<string, unknown>)['payload']) !==
        stableStringify(decision.eventPayload)) {
    return invalid('Invoice collection lacks its exact declared InvoiceSettlement Work occurrence.');
  }
}
function verifyInvoiceIssueEffects(call: AdmittedCall,
  decision: NonNullable<Capture['invoiceIssueDecision']>, owner: ReceiptOwnerSession | undefined,
  effects: ExecutionEffects): void {
  const ledger = owner?.framework;
  const business = owner?.finalized?.writes.filter(write => !write.model.startsWith('work.')) ?? [];
  if (owner === undefined || owner.finalized === null || owner.commitEffects === null ||
      ledger === null || ledger === undefined || call.def.name !== 'invoice.issue' ||
      effects.result !== null || owner.stage !== 1 || business.length !== 1 ||
      ledger.ordinal !== 1 || ledger.queued.size !== 1 || ledger.skipped.size !== 0 ||
      effects.outbox.length !== 1) {
    return invalid('Invoice issue lacks its exact issued Invoice, settlement, Mail and Overdue effects.');
  }
  const write = business[0];
  const row = write?.kind === 'update' ? write.row : null;
  const data = row?.data;
  const expected = {
    ...decision.invoice.data, state: 'issued', total: encodeValue('money', decision.total),
    number: decision.number, issued_at: new Date(call.context.now).toISOString(),
    attempt_limit: decision.defaults.data['attempt_limit'],
    retry_delay: decision.defaults.data['retry_delay'],
    retry_until: encodeValue('datetime', decision.retryUntil),
    ledger_revision: encodeValue('int', decision.initialRevision + 1n),
  };
  if (write?.kind !== 'update' || write.model !== 'invoice.Invoice' ||
      write.id !== decision.invoice.id || write.expectedVersion !== decision.invoice.version ||
      row?.version !== decision.invoice.version + 1 || !sameModelLifetime(decision.invoice, row) ||
      stableStringify(data) !== stableStringify(expected)) {
    return invalid('Invoice issue SET differs from its selected Defaults, lines and original Invoice.');
  }
  const history = effects.history[0];
  if (effects.history.length !== 1 || history?.model !== 'invoice.Invoice' ||
      history.recordId !== row.id || history.version !== row.version ||
      history.operation !== call.context.operation || history.operationId !== call.context.operationId ||
      history.actor !== call.context.actor?.userId || history.at !== call.context.now ||
      history.change !== 'update' || stableStringify(history.before) !== stableStringify(decision.invoice.data) ||
      stableStringify(history.after) !== stableStringify(row.data)) {
    return invalid('Invoice issue history differs from its sole original SET.');
  }
  const queued = ledger.queued.values().next().value;
  if (queued === undefined || queued.intentId !== decision.deliveryId ||
      queued.operationId !== call.context.operationId || queued.operation !== call.context.operation ||
      queued.target !== 'std.EmailV1.send' || queued.occurrenceIndex !== 0 ||
      queued.dispatchGuard !== owner.capture.bound.invoiceIssueDecision?.sendRule.rule ||
      effects.outbox[0]?.intentId !== queued.intentId) {
    return invalid('Invoice issue differs from its one original guarded Mail SEND.');
  }
  const request = object(queued.arguments, ['binding', 'from', 'arguments']);
  const value = request['arguments'];
  const args = object(value, ['to', 'subject', 'body',
    ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'attachments') ? ['attachments'] : [])]);
  if (request['binding'] !== 'invoice.Mail' ||
      args['to'] !== decision.invoice.data['recipient_email'] ||
      args['subject'] !== decision.subject || args['body'] !== decision.body ||
      Object.hasOwn(args, 'attachments') && list(args['attachments']).length !== 0) {
    return invalid('Invoice issue Mail differs from its frozen recipient, message and deployment URL.');
  }
  const scopeOwner = call.checkpoint?.owner ?? call.context.team?.teamId ?? call.context.app;
  const scheduleKey = [call.context.app, 'invoice', scopeOwner, decision.invoice.id]
    .map(part => encodeURIComponent(String(part))).join('/');
  const payload = { invoice: encodeValue('invoice.Invoice', makeRecordRef('invoice.Invoice',
    decision.invoice.id, BigInt(decision.invoice.version + 1))),
    revision: encodeValue('int', BigInt(decision.invoice.version + 1)) };
  const schedule = effects.schedules[0];
  if (effects.schedules.length !== 1 ||
      schedule?.op !== 'replace' || schedule.key !== scheduleKey ||
      schedule.at !== decision.scheduleAt || schedule.event !== 'invoice.Overdue' ||
      stableStringify(schedule.payload) !== stableStringify(payload)) {
    return invalid('Invoice issue Overdue schedule differs from its original due date and version.');
  }
  const work = effects.writes.filter(write => write.model.startsWith('work.'));
  if (work.some(write => !['work.schedule', 'work.occurrence', 'work.dispatch', 'work.supersession',
    'work.receipt', 'work.receipt_association'].includes(write.model))) {
    return invalid('Invoice issue contains unrelated Work table writes.');
  }
  const heads = work.filter(write => write.model === 'work.schedule' && write.kind === 'insert' &&
    write.row.data['event'] === 'invoice.Overdue');
  const head = heads[0];
  if (heads.length !== 1 || head?.kind !== 'insert' || head.row.version !== 1 ||
      head.row.archivedAt !== null || head.row.parent !== null ||
      head.row.data['key'] !== decision.invoice.id || head.row.data['at'] !== decision.scheduleAt ||
      head.row.data['state'] !== 'pending' ||
      head.row.data['scopeApp'] !== call.context.app ||
      head.row.data['scopeOwner'] !== scopeOwner || head.row.data['scopeOwnerPackage'] !== 'invoice' ||
      stableStringify(head.row.data['payload']) !== stableStringify(payload)) {
    return invalid('Invoice issue lacks its physical scoped Overdue Work head.');
  }
  const occurrences = work.filter(write => write.kind === 'insert' &&
    write.model === 'work.occurrence' && write.row.id === decision.eventOccurrenceId);
  const occurrence = occurrences[0];
  const result = occurrence?.kind === 'insert' ? occurrence.row.data['result'] : null;
  if (occurrences.length !== 1 || occurrence?.kind !== 'insert' ||
      occurrence.row.data['status'] !== 'completed' ||
      typeof result !== 'object' || result === null || Array.isArray(result) ||
      (result as Record<string, unknown>)['kind'] !== 'declared-event-source' ||
      (result as Record<string, unknown>)['event'] !== 'invoice.InvoiceSettlement' ||
      stableStringify((result as Record<string, unknown>)['payload']) !==
        stableStringify(decision.eventPayload)) {
    return invalid('Invoice issue lacks its exact declared InvoiceSettlement Work occurrence.');
  }
}
function verifyRentNoticeEffects(call: AdmittedCall,
  decision: NonNullable<Capture['rentNoticeDecision']>, owner: ReceiptOwnerSession | undefined,
  effects: ExecutionEffects, due: DueWorkAdmission | undefined): void {
  const ledger = owner?.framework;
  const profile = owner?.capture.bound.rentNoticeDecision;
  if (owner === undefined || owner.finalized === null || owner.commitEffects === null ||
      ledger === null || ledger === undefined || profile === undefined ||
      call.def.name !== profile.owner || effects.result !== null ||
      owner.stage !== (decision.branch === 'none' ? 0 : 1) ||
      effects.uniqueClaims.length !== 0 ||
      effects.uniqueReleases.length !== 0) {
    return invalid('Rent Notice lacks its exact source effects and void result.');
  }
  const business = owner.finalized.writes.filter(write => !write.model.startsWith('work.'));
  const notices = business.filter(write => write.model === 'rent_reservations.Notice');
  const active = decision.branch !== 'none';
  if (business.length !== (active ? 1 : 0) || notices.length !== business.length ||
      ledger.ordinal !== (active ? 1 : 0) || ledger.queued.size !== (active ? 1 : 0) ||
      ledger.skipped.size !== 0 || effects.outbox.length !== (active ? 1 : 0)) {
    return invalid('Rent Notice changed another row or omitted its guarded Mail and Notice pair.');
  }
  const history = effects.history[0], noticeWrite = notices[0];
  if (effects.history.length !== (active ? 1 : 0) || active &&
      (noticeWrite?.kind !== 'insert' || history?.model !== 'rent_reservations.Notice' ||
        history.recordId !== noticeWrite.row.id || history.version !== noticeWrite.row.version ||
        history.operation !== call.context.operation || history.operationId !== call.context.operationId ||
        history.actor !== call.context.trustedSource || history.at !== call.context.now ||
        history.change !== 'create' || history.before !== null ||
        stableStringify(history.after) !== stableStringify(noticeWrite.row.data))) {
    return invalid('Rent Notice history differs from its sole original CREATE.');
  }
  if (active) {
    const write = notices[0];
    const queued = ledger.queued.values().next().value;
    const noticeModel = owner.capture.bound.artifactModels.get('rent_reservations.Notice' as ModelName);
    if (write?.kind !== 'insert' || noticeModel === undefined || queued === undefined ||
        write.row.id !== decision.noticeId || write.row.version !== 1 || write.row.archivedAt !== null ||
        write.row.parent?.model !== 'rent_reservations.Booking' ||
        write.row.parent.id !== decision.booking.id ||
        queued.intentId !== decision.deliveryId || queued.operation !== call.context.operation ||
        queued.operationId !== call.context.operationId || queued.target !== 'std.EmailV1.send' ||
        queued.occurrenceIndex !== 0 ||
        queued.dispatchGuard !== profile.sendRules.find(rule => rule.kind === decision.branch)?.rule ||
        effects.outbox[0]?.intentId !== queued.intentId) {
      return invalid('Rent Notice row or Mail intent differs from its exact selected branch.');
    }
    const expected: Record<string, unknown> = {
      kind: decision.branch, revision: encodeValue('int', decision.revision),
      subject: decision.subject, body: decision.body,
      delivery: encodeValue('delivery(std.EmailV1.send)?', makeDeliveryRef(queued.intentId, queued.target)),
    };
    const explicit = new Set(Object.keys(expected));
    for (const field of noticeModel.fields) {
      if (explicit.has(field.name) || field.default?.kind === 'derived') continue;
      if (field.default?.kind === 'literal') expected[field.name] = field.default.value;
      else if (field.default?.kind === 'server' && field.default.init === 'now') {
        expected[field.name] = new Date(call.context.now).toISOString();
      } else if (field.nullable === true) expected[field.name] = null;
      else if (field.array?.required === false) expected[field.name] = [];
      else return invalid('Rent Notice has an unproved omitted source field.');
    }
    if (stableStringify(write.row.data) !== stableStringify(expected)) {
      return invalid('Rent Notice stored presentation differs from its original Mail source.');
    }
    const request = object(queued.arguments, ['binding', 'from', 'arguments']);
    const value = request['arguments'];
    const args = object(value, ['to', 'subject', 'body',
      ...(typeof value === 'object' && value !== null && Object.hasOwn(value, 'attachments') ? ['attachments'] : [])]);
    if (request['binding'] !== 'rent_reservations.Mail' ||
        args['to'] !== decision.booking.data['email'] ||
        args['subject'] !== decision.subject || args['body'] !== decision.body ||
        Object.hasOwn(args, 'attachments') && list(args['attachments']).length !== 0) {
      return invalid('Rent Notice Mail arguments differ from the same Booking and presentation.');
    }
  }
  const scheduleOps = effects.schedules;
  const scheduleKey = decision.scheduleKey;
  const correspondence = profile.owner === 'rent_reservations.correspondence';
  const expectedDueKey = due === undefined ? null : [due.scope.app, due.scope.ownerPackage,
    due.scope.owner, due.key].map(encodeURIComponent).join('/');
  if (scheduleOps.length > (correspondence ? decision.scheduleAt === null ? 1 : 2 : 1) ||
      scheduleOps.some((op, index) => op.key !== (correspondence ? scheduleKey : expectedDueKey) ||
        op.op !== (correspondence && decision.scheduleAt !== null && index === scheduleOps.length - 1 ?
          'replace' : 'cancel')) ||
      !correspondence && (due === undefined || stableStringify(scheduleOps) !==
        stableStringify([{ op: 'cancel', key: expectedDueKey }])) ||
      correspondence && decision.scheduleAt !== null &&
        (scheduleOps.length === 0 || scheduleOps[scheduleOps.length - 1]?.op !== 'replace')) {
    return invalid('Rent Notice Work schedule effects differ from the original source key and branch.');
  }
  if (correspondence && decision.scheduleAt !== null) {
    const replacement = scheduleOps[scheduleOps.length - 1];
    if (replacement?.op !== 'replace' || replacement.at !== decision.scheduleAt ||
        replacement.event !== 'rent_reservations.Reminder' ||
        stableStringify(replacement.payload) !== stableStringify({
          booking: encodeValue('rent_reservations.Booking', makeRecordRef('rent_reservations.Booking',
            decision.booking.id, BigInt(decision.booking.version))),
          revision: encodeValue('int', decision.revision) })) {
      return invalid('Rent Notice replacement Reminder differs from the original event payload.');
    }
  }
  const work = effects.writes.filter(write => write.model.startsWith('work.'));
  if (work.some(write => !['work.schedule', 'work.occurrence', 'work.dispatch', 'work.supersession',
    'work.receipt', 'work.receipt_association', 'work.handler_occurrence'].includes(write.model))) {
    return invalid('Rent Notice contains unrelated Work table writes.');
  }
  const reminderInserts = work.filter(write => write.model === 'work.schedule' && write.kind === 'insert');
  if (reminderInserts.length !== (correspondence && decision.scheduleAt !== null ? 1 : 0)) {
    return invalid('Rent Notice omitted or added a physical Reminder schedule head.');
  }
  const scopeOwner = call.context.team?.teamId ?? call.context.app;
  for (const write of work.filter(write => write.model === 'work.schedule')) {
    const row = write.kind === 'remove' ? null : write.row;
    if (row === null || row.data['key'] !== decision.booking.data['source'] ||
        row.data['scopeApp'] !== call.context.app || row.data['scopeOwner'] !== scopeOwner ||
        row.data['scopeOwnerPackage'] !== 'rent_reservations') {
      return invalid('Rent Notice Work schedule row left its original scoped Booking key.');
    }
    if (correspondence && write.kind === 'insert' &&
        (decision.scheduleAt === null || row.data['event'] !== 'rent_reservations.Reminder' ||
          row.data['at'] !== decision.scheduleAt ||
          stableStringify(row.data['payload']) !== stableStringify({
            booking: encodeValue('rent_reservations.Booking', makeRecordRef('rent_reservations.Booking',
              decision.booking.id, BigInt(decision.booking.version))),
            revision: encodeValue('int', decision.revision) }))) {
      return invalid('Rent Notice Work Reminder row differs from the selected future schedule.');
    }
  }
}
function verifyRentMovementRefundEffects(call: AdmittedCall,
  decision: NonNullable<Capture['rentMovementRefundDecision']>, owner: ReceiptOwnerSession | undefined,
  effects: ExecutionEffects): void {
  const ledger = owner?.framework;
  if (owner === undefined || owner.finalized === null || owner.commitEffects === null ||
      ledger === null || ledger === undefined ||
      call.def.name !== 'rent_reservations.refund_movement_credit' || effects.result !== null ||
      owner.stage !== 1 || owner.finalized.writes.length !== 1 ||
      owner.finalized.schedules.length !== 0 || effects.schedules.length !== 0 ||
      ledger.ordinal !== 1 || ledger.queued.size !== 1 || ledger.skipped.size !== 0 ||
      effects.outbox.length !== 1) {
    return invalid('movement refund lacks its one Billing refund and one MovementCredit CREATE.');
  }
  const intent = ledger.queued.values().next().value;
  if (intent === undefined || intent.intentId !== decision.deliveryId ||
      intent.operationId !== call.context.operationId || intent.operation !== call.context.operation ||
      intent.target !== 'invoice.BillingV1.refund' || intent.occurrenceIndex !== 0 ||
      intent.dispatchGuard !== undefined || effects.outbox[0]?.intentId !== intent.intentId) {
    return invalid('movement refund differs from its one original Billing refund SEND.');
  }
  const request = object(intent.arguments, ['binding', 'from', 'arguments']);
  const args = object(request['arguments'], ['source', 'amount', 'reason']);
  if (request['binding'] !== 'rent_reservations.Billing' ||
      args['source'] !== decision.chargeSource || args['reason'] !== decision.reason ||
      stableStringify(args['amount']) !== stableStringify(encodeValue('money', decision.amount))) {
    return invalid('movement refund SEND arguments differ from its admitted source, amount or reason.');
  }
  const write = owner.finalized.writes[0];
  const hiddenDefault = owner.capture.bound.artifactModels
    .get('rent_reservations.MovementCredit' as ModelName)?.fields.some(field =>
      field.name === 'hidden' && field.field.kind === 'boolean' &&
      field.default?.kind === 'literal' && field.default.value === false) === true;
  if (write?.kind !== 'insert' || write.model !== 'rent_reservations.MovementCredit' ||
      write.row.id !== decision.createdId || write.row.version !== 1 || write.row.archivedAt !== null ||
      write.row.parent?.model !== 'rent_reservations.Movement' ||
      write.row.parent.id !== decision.movement.id ||
      stableStringify(write.row.data) !== stableStringify({
        charge_source: decision.chargeSource,
        amount: encodeValue('money', decision.amount),
        baseline: encodeValue('money', decision.baseline),
        delivery: decision.deliveryId,
        reason: decision.reason,
        state: 'pending',
        ...(hiddenDefault ? { hidden: false } : {}),
      })) {
    return invalid('movement refund CREATE differs from its selected Movement, baseline or delivery.');
  }
}
function verifyReferRejectEffects(call: AdmittedCall, decision: NonNullable<Capture['referRejectDecision']>,
  owner: ReceiptOwnerSession | undefined, effects: ExecutionEffects): void {
  const create = decision.first !== null && !decision.reversed;
  const expectedStages = create ? 2 : 1;
  if (owner === undefined || owner.finalized === null || owner.commitEffects === null ||
      call.def.name !== 'refer.reject_source' || effects.result !== null ||
      owner.stage !== expectedStages || owner.finalized.writes.length !== expectedStages ||
      owner.finalized.schedules.length !== 0 || effects.schedules.length !== 0 ||
      effects.outbox.length !== 0 || (owner.framework?.ordinal ?? 0) !== 0 ||
      (owner.framework?.queued.size ?? 0) !== 0 || (owner.framework?.skipped.size ?? 0) !== 0) {
    return invalid('referral rejection lacks its exact Evidence and optional reversal effects.');
  }
  const evidenceWrites = owner.finalized.writes.filter(write => write.model === 'refer.SourceEvidence' &&
    (write.kind === 'insert' ? write.row.id : write.id) === decision.evidence.id);
  const evidenceWrite = evidenceWrites[0];
  if (evidenceWrites.length !== 1 || evidenceWrite?.kind !== 'update' ||
      evidenceWrite.row.id !== decision.evidence.id || evidenceWrite.row.archivedAt !== null ||
      evidenceWrite.row.version !== decision.evidence.version + 1 ||
      !sameModelLifetime(decision.evidence, evidenceWrite.row) ||
      stableStringify(evidenceWrite.row.data) !== stableStringify({ ...decision.evidence.data,
        reversed: true, reason: admittedInputWire(call.inputs, 'reason') })) {
    return invalid('referral rejection Evidence differs from its original SET.');
  }
  const credits = owner.finalized.writes.filter(write => write.model === 'refer.Credit');
  if (!create) {
    if (credits.length !== 0 || decision.createdId !== null) {
      return invalid('referral rejection created an unselected reversal.');
    }
    return;
  }
  const first = decision.first!;
  const credit = credits[0];
  if (credits.length !== 1 || credit?.kind !== 'insert' || decision.createdId !== credit.row.id ||
      credit.row.version !== 1 || credit.row.archivedAt !== null ||
      credit.row.parent?.model !== 'refer.Advocate' || credit.row.parent.id !== decision.advocate.id ||
      stableStringify(Object.keys(credit.row.data).sort()) !==
        stableStringify(['amount', 'customer', 'qualification', 'reversal', 'source']) ||
      credit.row.data['source'] !== `${first.data['source']}:reversal` ||
      stableStringify(credit.row.data['customer']) !== stableStringify(first.data['customer']) ||
      credit.row.data['qualification'] !== admittedInputWire(call.inputs, 'reason') ||
      (decodeValue('refer.Credit', credit.row.data['reversal']) as { readonly id: string }).id !== first.id) {
    return invalid('referral reversal differs from its first selected Credit and original CREATE.');
  }
  const originalAmount = decodeValue('money', first.data['amount']) as { readonly minor: bigint; readonly currency: string };
  const reversalAmount = decodeValue('money', credit.row.data['amount']) as { readonly minor: bigint; readonly currency: string };
  if (reversalAmount.currency !== originalAmount.currency || reversalAmount.minor !== -originalAmount.minor) {
    return invalid('referral reversal amount differs from the selected Credit.');
  }
}
/** Invoke alone calls this after execution; no executor-supplied association is accepted. */
export function retainScenarioReceipt(call: AdmittedCall, effects: ExecutionEffects): ScenarioReceiptAssociation | undefined {
  const dataBudget=Math.max(sourceCopyDataBudget(sourceCopyDefinitionLimits(call.def as GeneratedOperationDef)),
            boundPlans.get(call.def as GeneratedOperationDef)?.plan.sourceEmissions===undefined?20_000:200_000);
  let state = captures.get(call);
  const owner = ownerSessions.get(call); ownerSessions.delete(call);
  const dueAdmission = dueWorkAdmissions.get(call); dueWorkAdmissions.delete(call);
  const retainedEventAdmission = retainedEventAdmissions.get(call); retainedEventAdmissions.delete(call);
  const retainedGuarded=retainedGuardedAdmissions.get(call);retainedGuardedAdmissions.delete(call);
  if (owner !== undefined) {
    if (!owner.closed || owner.finalized === null || owner.commitEffects === null || owner.capture.poisoned || owner.capture.pending !== 0) {
      return invalid('owner session must finalize successfully inside its actual execution.');
    }
    for (const key of ['history', 'uniqueClaims', 'uniqueReleases', 'resolvedDefaults'] as const) {
      if (stableStringify(dataCopy(effects[key],false,dataBudget)) !== stableStringify(owner.commitEffects[key])) {
        return invalid(`executor ${key} differ from the actual finalized owner effects.`);
      }
    }
    let dueEmptyNoAssociation = false;
    const returned = effects.writes as readonly unknown[];
    const committed = owner.commitEffects.writes as readonly unknown[];
    const isFrameworkWork = (write: unknown): boolean => (state?.bound.rentNoticeDecision !== undefined || retainedGuarded!==undefined) &&
      typeof write === 'object' && write !== null &&
      typeof (write as { readonly model?: unknown }).model === 'string' &&
      (write as { readonly model: string }).model.startsWith('work.') || isDueWorkWrite(write);
    const returnedWork = returned.filter(isFrameworkWork);
    const committedWork = committed.filter(isFrameworkWork);
    const returnedDomain = returned.filter(write => !isFrameworkWork(write));
    const committedDomain = committed.filter(write => !isFrameworkWork(write));
    if (stableStringify(dataCopy(returnedDomain,false,dataBudget)) !== stableStringify(dataCopy(committedDomain,false,dataBudget))) {
      return invalid('executor writes differ from the actual finalized owner effects.');
    }
    if (returnedWork.length !== 0 || committedWork.length !== 0) {
      // A declared event emitted by an ordinary receipt owner stages its
      // Work source through that owner's genuine finalization callback. Its
      // Work writes must be the exact finalized source suffix; business writes
      // still match the separate disclosure below. Due handlers retain their
      // stronger recorded terminal-pair admission.
      if (dueAdmission === undefined) {
        const retainedNotice = retainedGuarded!==undefined || retainedEventAdmission !== undefined &&
          state?.bound.rentNoticeDecision?.owner === 'rent_reservations.correspondence' &&
          state.rentNoticeDecision !== undefined;
        const expectedWork=retainedGuarded===undefined?committedWork:
          [...committedWork,...retainedGuarded.frameworkWrites.values()];
        const ownerWork = retainedNotice ? returnedWork.slice(0, expectedWork.length) : returnedWork;
        if (owner.options.stageSources === undefined ||
            owner.finalized.writes.some(isFrameworkWork) && state?.termDecision === undefined &&
              state?.rentNoticeDecision === undefined && retainedGuarded===undefined ||
            stableStringify(dataCopy(ownerWork,false,dataBudget)) !== stableStringify(dataCopy(expectedWork,false,dataBudget))) {
          return invalid('executor source Work writes differ from the actual finalized owner sources.');
        }
        if (retainedGuarded!==undefined) verifyRetainedNoticeTerminal(call,
          retainedGuarded.admission,retainedGuarded.handler,returnedWork.slice(expectedWork.length),retainedGuarded.refused);
        else if (retainedNotice) verifyRetainedNoticeTerminal(call, retainedEventAdmission!,
          state!.rentNoticeDecision!.handlerRow, returnedWork.slice(committedWork.length));
      } else {
        const dueNotice = state?.bound.rentNoticeDecision?.owner === 'rent_reservations.remind' &&
          state.rentNoticeDecision !== undefined;
        const ownerWork = dueNotice ? returnedWork.slice(0, committedWork.length) : returnedWork;
        if (stableStringify(dataCopy(ownerWork,false,dataBudget)) !== stableStringify(dataCopy(committedWork,false,dataBudget)) &&
            committedWork.length !== 0) {
          return invalid('executor Work writes differ from the actual finalized owner effects.');
        }
        const terminalWork = dueNotice ? returnedWork.slice(committedWork.length) : returnedWork;
        const terminalStatus = verifyDueWorkWrites(call, dueAdmission, terminalWork, effects.result);
        // Only the actual branded authored-failure shape (empty domain, null
        // result, failed Work terminal) deliberately lacks a successful State
        // return. A completed handler with zero domain writes follows the
        // normal checked return/capture/association handling below; empty
        // writes never waive it. Decided AFTER the independent framework-outbox
        // and owned-schedule checks: refusal still proves every retained guard
        // before its receipt association is withheld.
        if (returnedDomain.length === 0 && effects.result === null && terminalStatus === 'failed') {
          dueEmptyNoAssociation = true;
        }
      }
    }
    if (owner.framework !== null && stableStringify(dataCopy(effects.outbox)) !== stableStringify(owner.commitEffects.outbox)) {
      return invalid('executor outbox differs from its actual finalized framework effects.');
    }
    // Duplicate schedule keys use last-operation-wins semantics. An extra
    // cancel/replacement on an owned key would override actual owner effects.
    if(retainedGuarded!==undefined && stableStringify(effects.schedules)!==stableStringify(
        [...owner.finalized.schedules,...retainedGuarded.schedules])) {
      return invalid('retained handler omitted, mixed or reordered its installed Schedule/Cancel stages.');
    }
    const keys = new Set(owner.finalized.schedules.map(schedule => schedule.key));
    const owned = effects.schedules.filter(schedule => keys.has(schedule.key));
    if (stableStringify(owned) !== stableStringify(owner.finalized.schedules)) return invalid('executor omitted, changed or overrode an owned schedule.');
    if (dueEmptyNoAssociation) {
      // Refusal (or empty-domain success): every retained guard above
      // proved, so no State receipt association forms — mirroring the
      // non-receipt path. The verified Work pair still commits below with
      // the failed terminal persisting.
      captures.delete(call);
      return undefined;
    }
  }
  if (state?.bound.sourceRequireOnly) {
    if (owner === undefined || state.poisoned || state.pending !== 0 || state.returnId !== null ||
        state.observations.length !== 0 || state.intrinsics.length !== 0 || state.queries.length !== 0) {
      return invalid('source Require frame must close its actual owner without result captures.');
    }
    captures.delete(call);
    return undefined;
  }
  if(state?.bound.plan.retainedGuardedHandler!==undefined) {
    if(retainedGuarded===undefined || owner===undefined || effects.result!==null ||
        state.returnId!==null || state.observations.length!==0 || state.intrinsics.length!==0 || state.queries.length!==0) {
      return invalid('retained SEND frame cannot form a result association or escape its original owner.');
    }
    matchScenarioFileAssignments(call,effects);
    captures.delete(call);
    return undefined;
  }
  const files = boundPlans.has(call.def as GeneratedOperationDef) ? matchScenarioFileAssignments(call, effects) : [];
  captures.delete(call);
  const writes = owner?.finalized?.writes ?? effects.writes, result = effects.result;
  const bound = boundPlans.get(call.def as GeneratedOperationDef);
  if (bound === undefined) return undefined;
  if (bound.termDecision !== undefined) {
    if (state?.termDecision === undefined) return invalid('paid term omitted its original owner decision.');
    verifyPaidTermEffects(call, state.termDecision, owner, effects);
  }
  if (bound.leaveRequestDecision !== undefined) {
    if (state?.leaveRequestDecision === undefined) return invalid('leave request omitted its original owner decision.');
    verifyLeaveRequestEffects(call, state.leaveRequestDecision, owner, effects);
  }
  if (bound.leaveDecideDecision !== undefined) {
    if (state?.leaveDecideDecision === undefined) return invalid('leave decision omitted its original owner decision.');
    verifyLeaveDecideEffects(call, state.leaveDecideDecision, owner, effects);
  }
  if (bound.referRejectDecision !== undefined) {
    if (state?.referRejectDecision === undefined) return invalid('referral rejection omitted its original owner decision.');
    verifyReferRejectEffects(call, state.referRejectDecision, owner, effects);
  }
  if (bound.memberRetryDecision !== undefined) {
    if (state?.memberRetryDecision === undefined) return invalid('member retry omitted its original owner decision.');
    verifyMemberRetryEffects(call, state.memberRetryDecision, owner, effects);
  }
  if (bound.invoiceOverdueDecision !== undefined) {
    if (state?.invoiceOverdueDecision === undefined) return invalid('overdue omitted its original due owner decision.');
    verifyInvoiceOverdueEffects(call, state.invoiceOverdueDecision, owner, effects, dueAdmission);
  }
  if (bound.invoiceCollectDecision !== undefined) {
    if (state?.invoiceCollectDecision === undefined) {
      return invalid('Invoice collection omitted its original complete owner decision.');
    }
    verifyInvoiceCollectEffects(call, state.invoiceCollectDecision, owner, effects);
  }
  if (bound.invoiceIssueDecision !== undefined) {
    if (state?.invoiceIssueDecision === undefined) {
      return invalid('Invoice issue omitted its original complete owner decision.');
    }
    verifyInvoiceIssueEffects(call, state.invoiceIssueDecision, owner, effects);
  }
  if (bound.rentNoticeDecision !== undefined) {
    if (state?.rentNoticeDecision === undefined ||
        (bound.rentNoticeDecision.owner === 'rent_reservations.correspondence') !==
          (retainedEventAdmission !== undefined)) {
      return invalid('Rent Notice omitted its original declared or due Work decision.');
    }
    verifyRentNoticeEffects(call, state.rentNoticeDecision, owner, effects, dueAdmission);
  }
  if (bound.rentMovementRefundDecision !== undefined) {
    if (state?.rentMovementRefundDecision === undefined) {
      return invalid('movement refund omitted its original owner decision.');
    }
    verifyRentMovementRefundEffects(call, state.rentMovementRefundDecision, owner, effects);
  }
  // One checked empty path permits the ordinary implicit void return. Its
  // success receipt carries no business result and still saves changed rows.
  if (bound.type === 'void' && bound.plan.returns.length === 1 && bound.plan.returns[0]!.dependencies.length === 0 &&
      (bound.plan.returns[0]!.intrinsics?.length ?? 0) === 0) {
    state ??= { bound, returnId: null, poisoned: false, pending: 0, observations: [], rowIdGuards: [], intrinsics: [], queries: [], queryResult: undefined, files: [] };
    state.returnId ??= bound.plan.returns[0]!.id;
  }
  if (state === undefined || state.returnId === null) return invalid('checked scenario omitted its actual return capture.');
  if (state.poisoned || state.pending !== 0) return invalid('capture is poisoned or unfinished.');
  resultWire(bound, dataCopy(result));
  const returned = bound.plan.returns.find(entry => entry.id === state.returnId)!;
  requireQueryResult(state, returned, result);
  const required = new Set(returned.dependencies.map(dep => dep.id));
  const observed = state.observations.filter(entry => required.has(entry.dependencyId));
  if (state.observations.some(entry => storedFileInputs.get(entry)?.used && !observed.includes(entry))) {
    return invalid('return omitted an evaluated stored File CALL dependency.');
  }
  requireReturnDependencies(state, returned, observed);
  const intrinsicIds = new Set(returned.intrinsics?.map(dep => dep.id));
  const intrinsics = state.intrinsics.filter(entry => intrinsicIds.has(entry.dependencyId));
  if (returned.intrinsics?.some(dep => !intrinsics.some(entry => entry.dependencyId === dep.id))) return invalid('required intrinsic was not evaluated/captured.');
  if (writes.length > (sourceCopyDefinitionLimits(call.def as GeneratedOperationDef)?.maxWrites ?? MAX_ITEMS)) return invalid('changed snapshot budget exceeded.');
  const changed: ScenarioReceiptAssociation['changed'][number][] = [];
  const identities = new Set<string>();
  for (const write of writes) {
    const id = write.kind === 'insert' ? write.row.id : write.id; const key = `${write.model}/${id}`;
    if (identities.has(key)) return invalid('only final net writes can establish changed snapshots.'); identities.add(key);
    if (write.kind === 'remove') continue;
    const model = bound.models.get(write.model);
    if (model === undefined) return invalid('changed row has no defining model inventory.');
    if (model.fields.size > MAX_ITEMS) return invalid('original field inventory exceeds its finite budget.');
    const row = checkedRow(dataCopy(write.row));
    if (row.id !== id) return invalid('changed snapshot identity disagrees with its net write.');
    const assigned = (effects.fileAssignments ?? []).filter(raw => (raw as ScenarioReceiptFileAssignmentLocator).model === write.model &&
      (raw as ScenarioReceiptFileAssignmentLocator).recordId === row.id) as readonly ScenarioReceiptFileAssignmentLocator[];
    const assignedFields = new Set(assigned.map(locator => locator.field));
    const copies=owner===undefined?undefined:sourceCopyCaptures.get(owner);
    if(copies?.active)return invalid('Source copy callback is unfinished.');
    const sourceCopy=copies?.entries.find(entry=>entry.model===write.model&&entry.target.id===row.id);
    const copyLoop=bound.plan.sourceLoops?.loops.find(loop=>loop.copy?.model===write.model);
    if(copyLoop!==undefined&&write.kind==='insert'&&sourceCopy===undefined)return invalid('Copied constructor omitted its original DATA authority.');
    if(sourceCopy!==undefined&&stableStringify(sourceCopy.target)!==stableStringify(row))return invalid('Copied target changed after its original constructor.');
    changed.push({ model: write.model, row, secretFields: [...model.secrets],
      ...(sourceCopy===undefined?{}:{sourceCopy:{loop:sourceCopy.loop,row:sourceCopy.source}}),
      withheldFields: [...new Set([...model.withheld.filter(field => !assignedFields.has(field)), ...Object.keys(row.data).filter(field => !model.fields.has(field))])],
      fieldTypes: { ...Object.fromEntries(model.fields), ...Object.fromEntries(assigned.map(locator =>
        [locator.field, assignmentField(bound, write.model, locator.field).type])) } });
  }
  for (const entry of observed) if (!entry.stored && !entry.ownerSession && !changed.some(change => change.model === entry.model &&
      stableStringify(change.row) === stableStringify(entry.row))) {
    return invalid('provisional read is not the final committed own-row snapshot; owner-session join required.');
  }
  for (const selected of owner?.modelResults ?? []) {
    const write = writes.find(write => write.model === selected.model &&
      (write.kind === 'insert' ? write.row.id : write.id) === selected.row.id);
    if (selected.existing) {
      if (write !== undefined && (write.kind !== 'update' || !sameModelLifetime(selected.row, write.row))) {
        return invalid('existing returned model must preserve its original lifetime through the enclosing effects.');
      }
      continue;
    }
    if (write?.kind !== 'insert' || !sameModelLifetime(selected.row, write.row) ||
        !changed.some(change => change.model === selected.model && change.row.id === selected.row.id &&
          stableStringify(change.row) === stableStringify(write.row))) {
      return invalid('newly-created returned model must survive in its enclosing committed changed snapshots.');
    }
  }
  return deepFreeze(dataCopy({ kind: 'scenario-result/v1' as const, plan: bound.plan, resultType: bound.type,
    returnId: state.returnId,
    observations: observed.map(({ stored: _stored, ownerSession: _ownerSession, ...entry }) => entry),
    ...(Object.hasOwn(effects, 'fileAssignments') ? { fileAssignments: files } : {}),
    ...(owner === undefined || owner.calls.length === 0 ? {} : { calls: owner.calls }),
    ...(owner===undefined||!sourceCopyCaptures.get(owner)?.roots.length?{}:{sourceLoopRoots:sourceCopyCaptures.get(owner)!.roots}),
    ...(returned.intrinsics === undefined ? {} : { intrinsics }), ...queryAssociations(state, returned), changed },false,dataBudget));
}

/** Saved type association closes nullable/array wire shapes before any current
 * declaration or physical Files authority is consulted. */
function savedFileRefs(type: CanTypeId, wire: unknown): readonly string[] {
  if (!/^file(\[\])?\??$/.test(type)) return invalid('saved owning File type required.');
  if (wire === null) return type.endsWith('?') ? [] : invalid('nonnullable saved File field.');
  const values = type.includes('[]') ? list(wire) : [wire];
  return values.map(value => text(object(value, ['id'])['id']));
}
function isAssignmentType(type: unknown): type is CanTypeId {
  if (typeof type !== 'string') return false;
  if (/^file(\[\])?\??$/.test(type)) return true;
  try { storedNominalType(type); return true; } catch { return false; }
}
/** Nominal persistence establishes whole syntax only. Its refs require the
 * genuine current owning schema, never a schema-free JSON traversal. */
function savedAssignmentRefs(type: CanTypeId, wire: unknown): readonly string[] | null {
  if (/^file(\[\])?\??$/.test(type)) return savedFileRefs(type, wire);
  savedNominalWire(type, wire); return null;
}

/** Legacy receipts are unassociated; malformed recognized metadata refuses. */
export function readScenarioReceiptAssociation(receipt: Receipt,current?:CurrentScenarioReceiptSource): ScenarioReceiptAssociation | null {
  return readSavedScenarioAssociation(receipt,undefined,current);
}
function readSavedScenarioAssociation(receipt: Receipt,
  enclosingChanges?: ScenarioReceiptAssociation['changed'],current?:CurrentScenarioReceiptSource): ScenarioReceiptAssociation | null {
  const dataBudget=savedSourceCopyDataBudget(receipt,current);
  receipt = dataCopy(receipt,false,dataBudget);
  if (!Object.hasOwn(receipt.outcome, 'scenario')) return null;
  if (receipt.outcome.status !== 'committed') return invalid('association requires a committed outcome.');
  const scenario = dataCopy(receipt.outcome.scenario,false,dataBudget);
  const value = object(scenario, ['kind', 'plan', 'resultType', 'returnId', 'observations', 'changed',
    ...(typeof scenario === 'object' && scenario !== null && Object.hasOwn(scenario, 'fileAssignments') ? ['fileAssignments'] : []),
    ...(typeof scenario === 'object' && scenario !== null && Object.hasOwn(scenario, 'calls') ? ['calls'] : []),
    ...(typeof scenario === 'object' && scenario !== null && Object.hasOwn(scenario, 'intrinsics') ? ['intrinsics'] : []),
    ...(typeof scenario === 'object' && scenario !== null && Object.hasOwn(scenario, 'queries') ? ['queries'] : []),
    ...(typeof scenario === 'object' && scenario !== null && Object.hasOwn(scenario, 'sourceLoopRoots') ? ['sourceLoopRoots'] : [])]);
  if (value['kind'] !== 'scenario-result/v1') return invalid('unknown association version.');
  const plan = checkScenarioResultDisclosurePlan(value['plan']), resultModel = modelResultType(value['resultType']);
  const resultType = resultModel === undefined ? disclosureType(value['resultType'], plan) : resultModel as CanTypeId;
  const returned = plan.returns.find(entry => entry.id === value['returnId']);
  if (returned === undefined) return invalid('unknown selected return path.');
  if (resultModel !== undefined) {
    if (plan.returns.some(returned => returned.projection !== undefined)) return invalid('saved model result requires its singular source profile.');
    modelResultWire(receipt.outcome.result);
    checkSavedQueries(plan, returned, value['queries'], receipt.outcome.result);
  } else if (returned.projection === undefined) {
    // Same pure-control profile as registration: no stored reads, or only
    // stored CONTROL-role decision reads, means the influences are execution
    // gating only (admitted intrinsics are recorded replay-stable inputs),
    // and the saved queries below revalidate the gating snapshot. Void
    // results carry no value to shape (the wire demands null), so the
    // demand applies only to value-bearing returns, mirroring registration.
    if (resultType !== 'void' && returned.influences.length !== 0 && !returned.dependencies.every(dependency => dependency.role === 'control'))
      return invalid('saved scalar query influences require their defining profile.');
    scalarWire(resultType, receipt.outcome.result); checkSavedQueries(plan, returned, value['queries'], receipt.outcome.result); }
  else checkSavedQueries(plan, returned, value['queries'], receipt.outcome.result);
  const observations = list(value['observations']);
  for (const entry of observations) {
    const observation = object(entry, ['dependencyId', 'model', 'row', 'secretFields',
      ...(typeof entry === 'object' && entry !== null && Object.hasOwn(entry, 'files') ? ['files'] : [])]);
    const dependency = returned.dependencies.find(dep => dep.id === observation['dependencyId']);
    if (dependency === undefined || dependency.model !== observation['model']) return invalid('foreign saved dependency.');
    const row = checkedRow(observation['row']), wire = dependencyObservedWire(dependency, row);
    const query = dependency.queryId === undefined ? undefined : plan.queries?.find(query => query.id === dependency.queryId);
    const messageRole = dependency.role === 'data' && dependency.field === 'role' &&
      (dependency.type === 'TextMessage.role' || dependency.type === 'std.TextMessage.role') &&
      query?.model === dependency.model && stableStringify(query.source) === stableStringify(dependency.source) &&
      query.dependencies.some(entry => entry.role === 'data' && entry.field === dependency.field && entry.type === dependency.type &&
        stableStringify(entry.source) === stableStringify(dependency.source)) &&
      (wire === 'system' || wire === 'user' || wire === 'assistant');
    if (!messageRole) savedDependencyWire(dependency.type, wire);
    paths(observation['secretFields']);
    if (dependency.type === 'file[]' || Object.hasOwn(observation, 'files')) {
      const refs = dependency.type === 'file[]' ? new Set(savedFileRefs(dependency.type, dependencyObservedWire(dependency, row))) : null;
      if (refs === null) savedNominalWire(dependency.type, dependencyObservedWire(dependency, row));
      const files = list(observation['files']).map(checkRetainedScenarioFile);
      if (new Set(files.map(file => file.ref)).size !== files.length || refs !== null &&
          (files.length !== refs.size || files.some(file => !refs.has(file.ref)))) {
        return invalid('saved stored File dependency omitted its exact distinct File census.');
      }
      for (const file of files) {
        const expected = fileReceiver(receipt.identity.app, receipt.identity.principal === 'public' ? null : receipt.identity.principal,
          file.receiver.team === receipt.identity.principal && receipt.identity.owner === 'app' ? null : receipt.identity.owner);
        if (stableStringify(file.receiver) !== stableStringify(expected)) return invalid('stored File dependency receiver differs from its receipt.');
      }
    }
  }
  checkSavedLinkedDependencies(returned, observations as DependencyObservation[],
    (value['queries'] ?? []) as ScenarioReceiptQueryObservation[]);
  for (const saved of (value['queries'] ?? []) as readonly ScenarioReceiptQueryObservation[]) {
    const query = plan.queries!.find(query => query.id === saved.queryId)!;
    if (query.parent?.origin.kind !== 'stored-reference') continue;
    const dependencyId = query.parent.origin.dependencyId;
    const dependency = returned.dependencies.find(dependency => dependency.id === dependencyId);
    const selected = observations.filter(entry => (entry as DependencyObservation).dependencyId === dependencyId) as DependencyObservation[];
    if (dependency === undefined || selected.length !== 1 || saved.parent === undefined || dependency.type !== saved.parent.model ||
        stableStringify(dependencyObservedWire(dependency, selected[0]!.row)) !== stableStringify({ id: saved.parent.row.id })) {
      return invalid('saved query parent differs from its original stored reference observation.');
    }
  }
  const intrinsics = list(Object.hasOwn(value, 'intrinsics') ? value['intrinsics'] : []);
  if (observations.length + intrinsics.length > MAX_ITEMS) return invalid('observation budget exceeded.');
  for (const entry of intrinsics) {
    const kind = (entry as Record<string, unknown>)?.['kind'];
    const observation = object(entry, ['dependencyId', 'kind', 'wire',
      ...(kind === 'admitted-reference-version' ? ['model', 'row', 'secretFields'] : [])]);
    const dependency = returned.intrinsics?.find(dep => dep.id === observation['dependencyId']);
    if (dependency === undefined || dependency.kind !== kind) return invalid('foreign saved intrinsic.');
    scalarWire(dependency.type, observation['wire']);
    if (kind === 'operation-id') {
      if (observation['wire'] !== receipt.identity.operationId) return invalid('saved intrinsic identity differs from its receipt.');
    } else if (kind === 'admitted-input') {
      if (stableStringify(encodeValue(dependency.type, decodeValue(dependency.type, observation['wire']))) !==
          stableStringify(observation['wire'])) return invalid('invalid saved canonical input wire.');
    } else {
      const row = checkedRow(observation['row']); paths(observation['secretFields']);
      if (dependency.kind !== 'admitted-reference-version' || dependency.model !== observation['model'] ||
          row.archivedAt !== null || observation['wire'] !== String(row.version)) return invalid('invalid saved original reference version.');
    }
  }
  if (returned.intrinsics?.some(dep => !intrinsics.some(entry => (entry as Record<string, unknown>)['dependencyId'] === dep.id))) {
    return invalid('missing saved intrinsic.');
  }
  let changedMaximum=MAX_ITEMS;
  if(plan.sourceLoops?.loops.some(loop=>loop.copy!==undefined)){
    const children=list(value['calls']??[]).map(entry=>{
      const saved=entry as Record<string,unknown>,scenario=saved['scenario'] as Record<string,unknown>|undefined;
      if(scenario===undefined)return invalid('Saved source copy lacks its original child scenario receipt.');
      const childPlan=checkScenarioResultDisclosurePlan(scenario['plan']);
      return {name:text(saved['target']),result:text(scenario['resultType']),plan:childPlan};
    });
    changedMaximum=sourceCopyLimits(plan,children)!.maxWrites;
  }
  if(!Array.isArray(value['changed'])||value['changed'].length>changedMaximum)return invalid('changed snapshot exceeds its original source budget.');
  const roots=list(value['sourceLoopRoots']??[]).map(raw=>{
    const root=object(raw,['loop','parameter','model','row']),loop=plan.sourceLoops?.loops.find(loop=>loop.id===root['loop']);
    const row=checkedRow(root['row']);
    if(loop?.copy===undefined||root['parameter']!==loop.parameter||root['model']!==loop.parentModel||row.archivedAt!==null){
      return invalid('Saved copy root differs from its original admitted parameter census.');
    }
    return {loop:loop.id,model:loop.parentModel,row};
  });
  if(new Set(roots.map(root=>root.loop)).size!==roots.length)return invalid('Duplicate original source loop root.');
  const changed = value['changed'] as unknown[]; const identities = new Set<string>(),copySources=new Set<string>(); let fileFieldCount = 0;
  for (const entry of changed) {
    const change = object(entry, ['model', 'row', 'secretFields', 'withheldFields', 'fieldTypes',
      ...(Object.hasOwn(entry as object,'sourceCopy')?['sourceCopy']:[])]); text(change['model']);
    const row = checkedRow(change['row']); paths(change['secretFields']); paths(change['withheldFields']);
    const types = change['fieldTypes'];
    if (typeof types !== 'object' || types === null || Array.isArray(types) || Object.keys(types).length > MAX_ITEMS) return invalid('bounded original field inventory required.');
    for (const [field, type] of Object.entries(types)) {
      if (isAssignmentType(type)) {
        if (++fileFieldCount > MAX_ITEMS) return invalid('saved File field budget exceeded.');
        if (!Object.hasOwn(value, 'fileAssignments') || !Object.hasOwn(row.data, field) ||
            (change['withheldFields'] as string[]).includes(field)) return invalid('saved File field omitted its checked assignment closure.');
        savedAssignmentRefs(type, row.data[field]);
      } else if (type !== null) scalarType(type);
    }
    if(Object.hasOwn(change,'sourceCopy')){
      const saved=object(change['sourceCopy'],['loop','row']),loop=plan.sourceLoops?.loops.find(loop=>loop.id===saved['loop']),copy=loop?.copy;
      const source=checkedRow(saved['row']),root=roots.find(root=>root.loop===saved['loop']);
      const sourceKey=stableStringify([saved['loop'],source.id]);
      const child=(value['calls'] as ScenarioReceiptAssociation['calls'])?.find(child=>child.target===copy?.target&&child.caller===plan.sourceLoops?.owner);
      if(copy===undefined||copy.model!==change['model']||source.archivedAt!==null||source.parent?.model!==loop!.parentModel
          ||root===undefined||source.parent?.id!==root.row.id||source.id===row.id||child===undefined||row.parent?.model!==loop!.parentModel||row.parent.id!==modelResultWire(child.result)
          ||copySources.has(sourceKey)||copySources.size>=loop!.maximum||copy.fields.some(field=>!Object.hasOwn(source.data,field.name)
            ||stableStringify(source.data[field.name])!==stableStringify(row.data[field.name])
            ||(types as Record<string,unknown>)[field.name]!==field.type))return invalid('Saved copy differs from its original field/target census.');
      for(const field of copy.fields)scalarWire(field.type as CanTypeId,source.data[field.name]);
      copySources.add(sourceKey);
    }else if(plan.sourceLoops?.loops.some(loop=>loop.copy?.model===change['model']))return invalid('Saved copied Item omitted its original source DATA association.');
    const key = `${change['model']}/${row.id}`;
    if (identities.has(key) || !receipt.outcome.recordVersions.some(version => version.model === change['model'] &&
        version.id === row.id && version.version === row.version)) return invalid('changed snapshot disagrees with committed identities.');
    identities.add(key);
  }
  if (changed.length !== receipt.outcome.recordVersions.length) return invalid('incomplete committed changed snapshots.');
  const witnesses = enclosingChanges ?? changed as ScenarioReceiptAssociation['changed'];
  if (resultModel !== undefined) {
    const id = modelResultWire(receipt.outcome.result);
    const matches = witnesses.filter(change => change.model === resultModel && change.row.id === id);
    const observed = modelResultObservedRow(returned, observations as ScenarioReceiptAssociation['observations'], resultModel, id) ??
      firstSelectedSavedRow(plan, returned, (value['queries'] ?? []) as ScenarioReceiptQueryObservation[], resultModel, id);
    if (matches.length > 0 ? matches.length !== 1 || matches[0]!.row.archivedAt !== null : observed === undefined) {
      return invalid('saved model result lacks its enclosing surviving committed row.');
    }
  }
  const assignments = list(value['fileAssignments'] ?? []); const assignmentKeys = new Set<string>();
  for (const raw of assignments) {
    const assignment = object(raw, ['model', 'recordId', 'rowVersion', 'field', 'file']);
    const model = text(assignment['model']), id = text(assignment['recordId']), field = text(assignment['field']);
    const file = checkRetainedScenarioFile(assignment['file']);
    const change = changed.find(entry => (entry as Record<string, unknown>)['model'] === model &&
      ((entry as Record<string, unknown>)['row'] as StoredRow).id === id) as ScenarioReceiptAssociation['changed'][number] | undefined;
    const type = change?.fieldTypes[field];
    if (change === undefined || assignment['rowVersion'] !== change.row.version || !isAssignmentType(type) ||
        !Object.hasOwn(change.row.data, field) || change.withheldFields.includes(field) ||
        savedAssignmentRefs(type, change.row.data[field])?.includes(file.ref) === false) {
      return invalid('saved File assignment differs from its committed owning field.');
    }
    const expected = fileReceiver(receipt.identity.app, receipt.identity.principal === 'public' ? null : receipt.identity.principal,
      file.receiver.team === receipt.identity.principal && receipt.identity.owner === 'app' ? null : receipt.identity.owner);
    if (stableStringify(file.receiver) !== stableStringify(expected)) return invalid('saved File receiver differs from its receipt.');
    const key = stableStringify([model, id, field, file.ref]);
    if (assignmentKeys.has(key)) return invalid('duplicate saved File assignment.'); assignmentKeys.add(key);
  }
  for (const raw of changed) {
    const change = raw as ScenarioReceiptAssociation['changed'][number];
    for (const [field, type] of Object.entries(change.fieldTypes)) if (typeof type === 'string' && /^file(\[\])?\??$/.test(type)) {
      for (const ref of new Set(savedFileRefs(type as CanTypeId, change.row.data[field]))) {
        if (!assignmentKeys.has(stableStringify([change.model, change.row.id, field, ref]))) return invalid('incomplete saved File assignment closure.');
      }
    }
  }
  for (const entry of list(value['calls'] ?? [])) {
    const saved = object(entry, ['site', 'caller', 'target', 'targetInterface', 'references', 'result',
      ...(typeof entry === 'object' && entry !== null && Object.hasOwn(entry, 'scenario') ? ['scenario'] : [])]);
    text(saved['site']); text(saved['caller']); text(saved['target']); text(saved['targetInterface']);
    for (const reference of list(saved['references'])) {
      const ref = object(reference, ['model', 'row', 'secretFields']); text(ref['model']); checkedRow(ref['row']); paths(ref['secretFields']);
    }
    if (saved['scenario'] !== undefined) {
      const child = object(saved['scenario'], ['kind', 'plan', 'resultType', 'returnId', 'observations',
        ...(Object.hasOwn(saved['scenario'] as object, 'intrinsics') ? ['intrinsics'] : []),
        ...(Object.hasOwn(saved['scenario'] as object, 'queries') ? ['queries'] : [])]);
      readSavedScenarioAssociation({ ...receipt, identity: { ...receipt.identity, operation: saved['target'] as Receipt['identity']['operation'] },
        outcome: { status: 'committed', result: saved['result'], recordVersions: [],
          scenario: { ...child, changed: [] } as unknown as ScenarioReceiptAssociation } }, witnesses);
    }
  }
  return deepFreeze(value as unknown as ScenarioReceiptAssociation);
}

export interface ProjectScenarioReceiptInput {
  readonly receipt: Receipt; readonly registry: OperationRegistry; readonly policy: PolicyTable;
  readonly app: string; readonly identity: ResolvedIdentity; readonly store: StoragePort; readonly memberships: MembershipReader;
}

/** Current authority masks saved values, without re-execution or substitution.
 * Missing required influence access withholds result and changed records. This
 * version has no field-level influence map; readable changes cannot launder
 * private data/control. Unknown current inventory fails closed.
 */
export async function projectScenarioReceipt(input: ProjectScenarioReceiptInput): Promise<{
  readonly result: unknown; readonly records: readonly ProjectedRecord[];
}> {
  const dataBudget=savedSourceCopyDataBudget(input.receipt,input);
  const receipt = dataCopy(input.receipt,false,dataBudget); const association = readScenarioReceiptAssociation(receipt,input);
  if (association === null) return invalid('no supported saved scenario association.');
  const actorUserId = input.identity.actor?.user_id ?? null, teamId = input.identity.team?.team_id ?? null;
  if (receipt.identity.app !== input.app || receipt.identity.owner !== (teamId ?? 'app') ||
      receipt.identity.principal !== (actorUserId ?? 'public')) throw new StateError('forbidden', 'Saved scenario scope does not match the caller.');
  const def = input.registry.get(receipt.identity.operation); const currentBound = boundPlans.get(def as GeneratedOperationDef);
  if (def === undefined || def.name !== receipt.identity.operation || currentBound === undefined) return invalid('current checked scenario inventory required.');
  const storedFiles = [{ def: def as GeneratedOperationDef, association }, ...(association.calls ?? []).flatMap(call =>
    call.scenario === undefined ? [] : [{ def: input.registry.get(call.target) as GeneratedOperationDef, association: call.scenario }])]
    .flatMap(saved => saved.association.observations.filter(entry =>
      saved.association.plan.returns.find(returned => returned.id === saved.association.returnId)!.dependencies.some(dep =>
        dep.id === entry.dependencyId && (dep.type === 'file[]' ||
          boundPlans.get(saved.def)?.nominalDependencies.get(dep.id)?.profile.hasFiles === true))).map(observation => ({
          def: saved.def, dependency: saved.association.plan.returns.find(returned => returned.id === saved.association.returnId)!.dependencies.find(dep => dep.id === observation.dependencyId)!,
          observation: observation as DependencyObservation,
        })));
  const fileProducer = fileProducers.get(def as GeneratedOperationDef);
  const receiver = actorUserId === null ? null : fileReceiver(input.app, actorUserId, teamId);
  const fileFields = association.changed.flatMap(change => Object.entries(change.fieldTypes)
    .filter(([, type]) => isAssignmentType(type))
    .map(([field, type]) => ({ change, field, type: type as CanTypeId,
      assignments: (association.fileAssignments ?? []).filter(assignment => assignment.model === change.model &&
        assignment.recordId === change.row.id && assignment.field === field) })));
  const readableFileFields = async (change: ScenarioReceiptAssociation['changed'][number], current: StoredRow | null,
    nominalGrant: (field: string) => Promise<boolean>): Promise<string[]> => {
    if (fileProducer === undefined || fileProducer.app !== input.app || receiver === null || current === null ||
        current.id !== change.row.id || current.version < change.row.version || current.archivedAt !== null ||
        current.created !== change.row.created || current.createdBy !== change.row.createdBy ||
        (current.parent?.model ?? null) !== (change.row.parent?.model ?? null) ||
        (current.parent?.id ?? null) !== (change.row.parent?.id ?? null)) return [];
    const readable: string[] = [];
    for (const entry of fileFields.filter(entry => entry.change === change)) {
      try {
        const profile = assignmentField(currentBound, change.model, entry.field);
        if (profile.type !== entry.type || !Object.hasOwn(current.data, entry.field) ||
            stableStringify(current.data[entry.field]) !== stableStringify(change.row.data[entry.field])) continue;
        const refs = new Set(assignmentRefs(profile, change.row.data[entry.field]));
        assignmentRefs(profile, current.data[entry.field]);
        if (entry.assignments.length !== refs.size || new Set(entry.assignments.map(value => value.file.ref)).size !== refs.size ||
            entry.assignments.some(value => !refs.has(value.file.ref))) continue;
        if ('nominal' in profile) {
          if (!await nominalGrant(entry.field)) continue;
        }
        let valid = true;
        for (const assignment of entry.assignments) {
          if (stableStringify(assignment.file.receiver) !== stableStringify(receiver) ||
              (await fileProducer.revalidate(assignment.file, receiver)) !== true) { valid = false; break; }
        }
        if (valid) readable.push(entry.field);
      } catch { /* Current declaration drift or failed physical checks withhold this field. */ }
    }
    return readable;
  };
  const projectedChanges = new WeakMap<ProjectedRecord, ScenarioReceiptAssociation['changed'][number]>();
  const finalFileProjection = async (projection: { readonly result: unknown; readonly records: readonly ProjectedRecord[] }) => {
    if (fileFields.length === 0 && storedFiles.length === 0) return projection;
    // Complete every State row read before the final external physical checks.
    const pending: Array<{ readonly record: ProjectedRecord; readonly changed: ScenarioReceiptAssociation['changed'][number] | undefined; readonly current: StoredRow | null }> = [];
    for (const record of projection.records) {
      const changed = projectedChanges.get(record);
      pending.push({ record, changed, current: changed === undefined ? null : await input.store.load(changed.model, changed.row.id) });
    }
    // Finish State reads before the final external physical pass. Earlier
    // source projections already cover original grants and ancestors; the
    // following Identity snapshot and State fence protect those decisions.
    for (const saved of storedFiles) {
      const bound = boundPlans.get(saved.def), file = bound?.fileDependencies.get(saved.dependency.id),
        nominal = bound?.nominalDependencies.get(saved.dependency.id), profile = file ?? nominal;
      const current = await input.store.load(saved.observation.model, saved.observation.row.id);
      if (profile === undefined || stableStringify(profile.dependency) !== stableStringify(saved.dependency) || current === null ||
          !sameModelLifetime(saved.observation.row, current) || !Object.hasOwn(current.data, saved.dependency.field)) return { result: null, records: [] };
      try {
        if (file !== undefined) scenarioFileWireRefs(file.profile, current.data[saved.dependency.field]);
        else storedNominalFileRefs(nominal!.profile, current.data[saved.dependency.field]);
      }
      catch { return { result: null, records: [] }; }
    }
    const records: ProjectedRecord[] = [];
    for (const { record, changed, current } of pending) {
      if (changed === undefined) { records.push(record); continue; }
      // This is the same authentic projection whose whole source grant was
      // checked in projectOnce. Identity and State are fenced after this pass.
      const fields = await readableFileFields(changed, current, async field => Object.hasOwn(record.data, field));
      const data = { ...record.data };
      for (const entry of fileFields.filter(entry => entry.change === changed)) if (!fields.includes(entry.field)) delete data[entry.field];
      records.push({ ...record, data });
    }
    for (const saved of storedFiles) {
      const producer = fileProducers.get(saved.def);
      if (producer?.app !== input.app || receiver === null || saved.observation.files === undefined) return { result: null, records: [] };
      for (const file of saved.observation.files) {
        try {
          if (stableStringify(file.receiver) !== stableStringify(receiver) || await producer.revalidate(file, receiver) !== true) return { result: null, records: [] };
        } catch { return { result: null, records: [] }; }
      }
    }
    return { result: projection.result, records };
  };
  const revision = await input.store.readRevision();
  const retained = await input.store.readReceipt(receipt.identity);
  if (retained === null || stableStringify(dataCopy(retained,false,dataBudget)) !== stableStringify(receipt)) return invalid('exact retained receipt required.');
  const authorityFacts = new Map<string, { teamId: string; userId: string; snapshot: string }>();
  let authorityDrift = false;
  let coherentFacts: ReadonlyMap<string, Membership | null> | undefined;
  let unseenAuthority = false;
  const owningSnapshot = Object.getOwnPropertyDescriptor(input.memberships, 'findMembershipsSnapshot');
  const memberships: MembershipReader = {
    ...(owningSnapshot !== undefined && 'value' in owningSnapshot && typeof owningSnapshot.value === 'function' ? {
      findMembershipsSnapshot: async (team: string, users: readonly string[]): Promise<MembershipSnapshot> => {
        if (coherentFacts === undefined) return owningSnapshot.value.call(input.memberships, team, users);
        return { team_id: team, entries: users.map(user => {
          const key = stableStringify([team, user]);
          if (!coherentFacts!.has(key)) {
            unseenAuthority = true;
            throw new StateError('forbidden', 'Nested row grant requested authority absent from the coherent snapshot.');
          }
          return { user_id: user, membership: coherentFacts!.get(key)! };
        }) };
      },
    } : {}),
    async findMembership(team, user) {
      if (coherentFacts !== undefined) {
        const key = stableStringify([team, user]);
        if (!coherentFacts.has(key)) {
          unseenAuthority = true;
          throw new StateError('forbidden', 'Saved scenario authority was absent from the coherent snapshot.');
        }
        return coherentFacts.get(key)!;
      }
      const current = await input.memberships.findMembership(team, user);
      const key = stableStringify([team, user]), snapshot = stableStringify(dataCopy(current));
      const previous = authorityFacts.get(key);
      if (previous !== undefined && previous.snapshot !== snapshot) authorityDrift = true;
      if (previous === undefined) {
        if (authorityFacts.size >= MAX_ITEMS) return invalid('authority observation budget exceeded.');
        authorityFacts.set(key, { teamId: team, userId: user, snapshot });
      }
      return current;
    },
  };
  const membership = () => actorUserId !== null && teamId !== null
    ? memberships.findMembership(teamId, actorUserId) : Promise.resolve(null);
  const live = await membership(); const membershipSnapshot = stableStringify(dataCopy(live));
  const withheld = { result: null, records: [] } as const;
  const modelInfluence = currentBound.resultModel !== undefined || association.calls?.some(saved =>
    modelResultType(saved.scenario?.resultType) !== undefined) === true;
  const scopedQueryInfluence = currentBound.plan.queries?.some(query => query.parent !== undefined) === true ||
    association.calls?.some(saved => saved.scenario?.plan.queries?.some(query => query.parent !== undefined)) === true;
  const fileInfluence = storedFiles.length !== 0 || fileFields.some(entry => !/^file(\[\])?\??$/.test(entry.type));
  const modelSourceProducers = [def, ...(association.calls ?? []).map(saved => input.registry.get(saved.target))]
    .flatMap(def => def === undefined ? [] : [referenceProducers.get(def as GeneratedOperationDef)])
    .filter((producer): producer is NonNullable<typeof producer> => producer?.app === input.app && producer.readPolicies !== undefined);
  const rowIdInfluence = association.changed.some(change=>change.sourceCopy!==undefined) || currentBound.idDependencies.size !== 0 || association.calls?.some(saved => {
    const target = input.registry.get(saved.target);
    return target !== undefined && (boundPlans.get(target as GeneratedOperationDef)?.idDependencies.size ?? 0) !== 0;
  }) === true;
  const referenceInfluence = currentBound.referenceDependencies.size !== 0 ||
    association.calls?.some(saved => {
      const target = input.registry.get(saved.target);
      return target !== undefined && (boundPlans.get(target as GeneratedOperationDef)?.referenceDependencies.size ?? 0) !== 0;
    }) === true;
  const projectOnce = async (member: Awaited<ReturnType<typeof membership>>) => {
    const context = { actorUserId, teamId, membership: member, memberships };
    if (!await evaluateBy(def.by, context)) return withheld;
    const currentSavedRow = async (model: ModelName, saved: StoredRow) => {
      const current = await input.store.load(model, saved.id); const inventory = currentBound.models.get(model);
      if (inventory === undefined || current === null || current.archivedAt !== null || current.version < saved.version ||
          current.created !== saved.created || current.createdBy !== saved.createdBy ||
          (current.parent?.model ?? null) !== (saved.parent?.model ?? null) ||
          (current.parent?.id ?? null) !== (saved.parent?.id ?? null)) return null;
      return current;
    };
    const sourceProjection = async (producer: ScenarioReceiptReferenceProducer, model: ModelName, current: StoredRow) => {
      if (producer.readPolicies === undefined) return null;
      try {
        const projected = await projectInstalledSourceRowAndAncestors({ model, row: current,
          readPolicies: producer.readPolicies, policy: producer.policy, context, revision, fence: undefined,
          store: input.store, rows: new Map([[`${model}\0${current.id}`, current]]) });
        return projected.record === null ? null : projected;
      } catch (error) {
        // Source navigation can deny an unavailable ancestor with not_found.
        // The retained receipt stays valid; only its saved disclosure is denied.
        if (error instanceof StateError && error.code === 'not_found') return null;
        throw error;
      }
    };
    const modelResultReadable = async (def: GeneratedOperationDef, bound: BoundPlan, result: unknown,
      scope: Pick<ScenarioReceiptAssociation, 'plan' | 'returnId' | 'observations'> = association) => {
      if (bound.resultModel === undefined) return true;
      const id = modelResultWire(result), model = bound.resultModel;
      const returned = scope.plan.returns.find(returned => returned.id === scope.returnId);
      const witness = association.changed.find(change => change.model === model && change.row.id === id)?.row ??
        (returned === undefined ? undefined : modelResultObservedRow(returned, scope.observations, model, id) ??
          firstSelectedSavedRow(scope.plan, returned, association.queries ?? [], model, id));
      const producer = referenceProducers.get(def);
      if (witness === undefined || producer?.app !== input.app || producer.readPolicies === undefined) return false;
      const current = await currentSavedRow(model, witness);
      return current !== null && await sourceProjection(producer, model, current) !== null;
    };
    const savedProjection = async (model: ModelName, saved: StoredRow, originalSecrets: readonly string[], blocked: readonly string[], queryFields: readonly string[] = [], fileFields: readonly string[] = [],
      nominal?: { readonly field: string; readonly profile: StoredNominalFieldProfile },
      reference?: { readonly field: string; readonly profile: StoredReferenceFieldProfile },
      source?: ScenarioReceiptReferenceProducer) => {
      const current = await currentSavedRow(model, saved); const inventory = currentBound.models.get(model);
      if (current === null || inventory === undefined) return null;
      if (nominal !== undefined) {
        const field = Object.getOwnPropertyDescriptor(current.data, nominal.field);
        if (field === undefined || !('value' in field) || !field.enumerable) return null;
        try {
          storedNominalWire(nominal.profile, getDataPath(saved.data, nominal.field));
          storedNominalWire(nominal.profile, field.value);
        } catch { return null; }
      }
      if (reference !== undefined) {
        let currentWire: unknown;
        try { storedReferenceWire(reference.profile, saved); currentWire = storedReferenceWire(reference.profile, current); }
        catch { return null; }
        if (source !== undefined) {
          const authority = await sourceProjection(source, model, current);
          const projected = authority === null ? undefined : sourceReferenceProjection(reference.profile, authority.record);
          if (projected === undefined || stableStringify(projected) !== stableStringify(currentWire)) return null;
        } else {
          const policy = input.policy.get(model);
          if (policy === undefined) return null;
          const authority = await projectCurrentRecordForViewerPolicy({ policy, context, row: current });
          const projected = sourceReferenceProjection(reference.profile, authority.record);
          if (!wholeReferenceGrant(policy, authority.allowed, current, reference.profile) || projected === undefined ||
              stableStringify(projected) !== stableStringify(currentWire)) return null;
        }
      }
      const secrets = [...originalSecrets, ...blocked, ...inventory.secrets, ...inventory.withheld.filter(field =>
        !queryFields.includes(field) && !fileFields.includes(field) && field !== nominal?.field && field !== reference?.field)];
      if (source !== undefined || modelInfluence || scopedQueryInfluence) {
        const producer = source ?? modelSourceProducers.find(producer => producer.readPolicies?.has(model));
        if (producer === undefined) return null;
        const projected = await sourceProjection(producer, model, current);
        if (projected === null) return null;
        const read = producer.readPolicies!.get(model)!;
        if ('grants' in read) return projectSourceRowFields(saved, projected.grants, [...secrets, ...read.secretFields]);
        if (source !== undefined) return projectSavedRecordForViewer({ policy: producer.policy.get(model), context, current, saved, originalSecretFields: secrets });
      }
      return projectSavedRecordForViewer({ policy: input.policy.get(model), context, current, saved, originalSecretFields: secrets });
    };
    const dependencyProjection = async (consumer: GeneratedOperationDef, bound: BoundPlan,
      dependency: ScenarioResultDisclosurePlan['returns'][number]['dependencies'][number],
      observation: DependencyObservation) => {
      const linkedSource = dependency.queryId === undefined ? undefined : querySourceProducer(consumer, observation.model);
      if (dependency.queryId !== undefined && (linkedSource?.app !== input.app || linkedSource.readPolicies?.has(observation.model) !== true ||
          !bound.plan.queries?.some(query => query.id === dependency.queryId &&
            stableStringify(query.source) === stableStringify(dependency.source)) ||
          stableStringify(linkedSource.source) !== stableStringify(dependency.source))) return null;
      const file = bound.fileDependencies.get(dependency.id), protectedNominal = bound.nominalDependencies.get(dependency.id);
      if (file !== undefined || protectedNominal?.profile.hasFiles === true) {
        if (stableStringify((file ?? protectedNominal)!.dependency) !== stableStringify(dependency) || observation.files === undefined) return null;
        const current = await currentSavedRow(observation.model, observation.row), source = linkedSource ?? referenceProducers.get(consumer), producer = fileProducers.get(consumer);
        const read = source?.readPolicies?.get(observation.model);
        if (current === null || source?.app !== input.app || producer?.app !== input.app || receiver === null || read === undefined ||
            !('grants' in read) || !Object.hasOwn(current.data, dependency.field)) return null;
        try {
          const refs = [...new Set(file !== undefined
            ? scenarioFileWireRefs(file.profile, dependencyObservedWire(dependency, observation.row))
            : storedNominalFileRefs(protectedNominal!.profile, dependencyObservedWire(dependency, observation.row)))];
          if (observation.files.length !== refs.length || observation.files.some(fact => !refs.includes(fact.ref)) ||
              new Set(observation.files.map(fact => fact.ref)).size !== refs.length) return null;
          if (file !== undefined) scenarioFileWireRefs(file.profile, current.data[dependency.field]);
          else storedNominalFileRefs(protectedNominal!.profile, current.data[dependency.field]);
        } catch { return null; }
        const projected = await sourceProjection(source, observation.model, current);
        if (projected === null || !projected.grants.some(grant => grant.fields.includes(dependency.field))) return null;
        for (const fact of observation.files) {
          if (stableStringify(fact.receiver) !== stableStringify(receiver) || await producer.revalidate(fact, receiver) !== true) return null;
        }
        const inventory = bound.models.get(observation.model)!;
        return projectSourceRowFields(observation.row, projected.grants, [...observation.secretFields, ...inventory.secrets,
          ...read.secretFields, ...inventory.withheld.filter(field => field !== dependency.field)]);
      }
      const id = bound.idDependencies.get(dependency.id);
      if (id !== undefined) {
        if (stableStringify(id) !== stableStringify(dependency)) return null;
        const current = await currentSavedRow(observation.model, observation.row), producer = referenceProducers.get(consumer);
        if (current === null || producer?.app !== input.app || producer.readPolicies === undefined ||
            stableStringify(producer.source) !== stableStringify(dependency.source)) return null;
        return (await sourceProjection(producer, observation.model, current))?.record ?? null;
      }
      const reference = bound.referenceDependencies.get(dependency.id);
      if (reference !== undefined) {
        if (stableStringify(reference.dependency) !== stableStringify(dependency)) return null;
        return savedProjection(observation.model, observation.row, observation.secretFields, [], [], [], undefined,
          { field: dependency.field, profile: reference.profile }, linkedSource ??
            (referenceProducers.get(consumer)?.readPolicies?.has(observation.model) ? referenceProducers.get(consumer) : undefined));
      }
      const namedEnum = bound.namedEnumDependencies.get(dependency.id);
      if (namedEnum !== undefined) {
        try {
          const current = await currentSavedRow(observation.model, observation.row);
          if (current === null || observation.files !== undefined || linkedSource === undefined || stableStringify(namedEnum) !== stableStringify(dependency)) return null;
          for (const row of [observation.row, current]) validateValue(bound.valueSchema!, dependency.type, dependencyObservedWire(dependency, row), 'create');
          return savedProjection(observation.model, observation.row, observation.secretFields, [], [dependency.field], [], undefined, undefined, linkedSource);
        } catch { return null; }
      }
      const nominal = bound.nominalDependencies.get(dependency.id);
      if (nominal === undefined) {
        if (observation.files !== undefined) return null;
        const source = querySourceProducer(consumer, observation.model)?.readPolicies?.has(observation.model) ? querySourceProducer(consumer, observation.model) : undefined;
        const projection = await savedProjection(observation.model, observation.row, observation.secretFields, [], [], [], undefined, undefined, source);
        const narrowed = bound.narrowedDependencies.get(dependency.id);
        if (narrowed !== undefined) {
          const current = await currentSavedRow(observation.model, observation.row);
          if (current === null) return null;
          try { scalarWire(narrowed.declarationType, dependencyObservedWire(dependency, current)); }
          catch { return null; }
        }
        return bound.models.get(observation.model)?.fields.get(dependency.field) === (narrowed?.declarationType ?? dependency.type) ? projection : null;
      }
      if (stableStringify(nominal.dependency) !== stableStringify(dependency) || observation.files !== undefined) return null;
      // This exact dependency field alone may pass the internal authority
      // projection. Changed records and embedded reference identities gain no
      // disclosure or dereference grant from an owning stored contract.
      return savedProjection(observation.model, observation.row, observation.secretFields, [], [], [],
        { field: dependency.field, profile: nominal.profile });
    };
    const dependencyReadable = (bound: BoundPlan,
      dependency: ScenarioResultDisclosurePlan['returns'][number]['dependencies'][number],
      observation: ScenarioReceiptAssociation['observations'][number], projection: ProjectedRecord | null): boolean => {
      if (projection === null) return false;
      if (bound.idDependencies.has(dependency.id)) return projection.id === observation.row.id;
      const reference = bound.referenceDependencies.get(dependency.id);
      if (reference !== undefined) {
        const wire = sourceReferenceProjection(reference.profile, projection);
        return wire !== undefined && stableStringify(wire) === stableStringify(storedReferenceWire(reference.profile, observation.row));
      }
      return Object.hasOwn(projection.data, dependency.field) &&
        stableStringify(projection.data[dependency.field]) === stableStringify(observation.row.data[dependency.field]);
    };
    const queryAuthority = async (consumer: GeneratedOperationDef, bound: BoundPlan, saved: { readonly plan: ScenarioResultDisclosurePlan;
      readonly returnId: string; readonly queries?: readonly ScenarioReceiptQueryObservation[] }) => {
      const returned = saved.plan.returns.find(entry => entry.id === saved.returnId);
      if (returned === undefined) return false;
      for (const id of returnQueryIds(returned)) {
        const recipe = querySelections.get(consumer)?.get(id);
        if (bound.plan.queries?.find(query => query.id === id)?.dependencies.some(dependency => dependency.role === 'data') && bound.resultModel !== undefined) {
          if (recipe === undefined) return false;
          try {
            const observed = saved.queries?.find(query => query.queryId === id);
            if (observed === undefined) return false;
            scenarioQuerySelectionWire(recipe, observed.selectedIndices.map(index => observed.candidates[index]!.record));
          } catch { return false; }
        }
        const plan = bound.plan.queries?.find(query => query.id === id);
        const observed = saved.queries?.find(query => query.queryId === plan?.id);
        if (plan === undefined || observed === undefined) return false;
        try {
          const any = bound.anyQueries.get(id);
          if (any !== undefined) checkSavedScenarioQueryAny(any, observed);
          if (plan.parent !== undefined) {
            const parent = observed.parent, producer = querySourceProducer(consumer, plan.parent.model);
            if (parent === undefined || parent.model !== plan.parent.model || producer?.app !== input.app ||
                producer.readPolicies?.has(parent.model) !== true) return false;
            const current = await currentSavedRow(parent.model, parent.row);
            if (current === null || await sourceProjection(producer, parent.model, current) === null) return false;
          }
          const currentRows: StoredRow[] = [];
          for (const candidate of observed.candidates) {
            const current = await currentSavedRow(plan.model, candidate.row);
            if (current === null) return false;
            if (queryProducers.get(consumer)?.readPolicies !== undefined || bound.resultModel !== undefined || plan.parent !== undefined || plan.dependencies.some(dep => dep.field === 'parent')) {
              const producer = querySourceProducer(consumer, plan.model);
              if (producer?.app !== input.app || producer.readPolicies?.has(plan.model) !== true) return false;
              const source = await sourceProjection(producer, plan.model, current);
              const dependencies = any !== undefined || recipe !== undefined || (plan.parent !== undefined || queryProducers.get(consumer)?.readPolicies !== undefined) && bound.resultModel === undefined
                ? plan.dependencies.filter(dependency => candidate.dependencies.includes(dependency.id)) : plan.dependencies;
              if (source === null || dependencies.some(dependency => dependency.field === 'parent'
                ? source.record!.parent === null || source.record!.parent.model !== dependency.type
                : ('grants' in producer.readPolicies!.get(plan.model)! && !source.grants.some(grant => grant.fields.includes(dependency.field))) ||
                  !Object.hasOwn(source.record!.data, dependency.field))) return false;
            }
            currentRows.push(current);
          }
          const producer = queryProducers.get(consumer);
          await queryRecordsObserved({ model: plan.model, modelDescriptor: queryModelDescriptor(bound, plan), authority: 'viewer',
            policy: producer?.readPolicies === undefined ? input.policy : producer.policy,
            ...(producer?.readPolicies === undefined ? {} : { sourceReadPolicies: producer.readPolicies }), context: { actorUserId, teamId }, memberships,
            store: producer?.readPolicies === undefined ? { ...input.store, readRevision: () => input.store.readRevision(), query: async () => currentRows } : input.store,
            archived: plan.archived, ...(plan.order.length === 0 ? {} : { order: plan.order }) }, () => true,
          any === undefined ? [...new Set(plan.dependencies.filter(dep => dep.role === 'control' && dep.field !== 'parent').map(dep => dep.field))] : [], producer?.readPolicies === undefined ? undefined : currentRows);
        } catch (error) { if (error instanceof StateError) return false; throw error; }
      }
      return true;
    };
    let dependenciesReadable = true;
    for (const saved of association.calls ?? []) {
      const caller = input.registry.get(saved.caller), target = input.registry.get(saved.target);
      const calls = caller === undefined ? undefined : callProducers.get(caller as GeneratedOperationDef);
      const site = calls?.sites.find(site => site.id === saved.site);
      const alternative = site?.targets.find(target => target.operation === saved.target);
      if (target === undefined || !isGeneratedOperationDef(target) || alternative === undefined ||
          stableStringify(target.descriptor) !== saved.targetInterface || stableStringify(alternative.interface) !== saved.targetInterface ||
          !await evaluateBy(target.by, context)) { dependenciesReadable = false; continue; }
      for (const ref of saved.references) {
        if (await savedProjection(ref.model, ref.row, ref.secretFields, []) === null) dependenciesReadable = false;
      }
      const child = saved.scenario, current = boundPlans.get(target);
      if (child === undefined) continue;
      if (current === undefined || stableStringify(current.plan) !== stableStringify(child.plan) || current.type !== child.resultType) {
        dependenciesReadable = false; continue;
      }
      if (!savedNarrowedControls(current, child.observations)) dependenciesReadable = false;
      if (!await modelResultReadable(target, current, saved.result, saved.scenario ?? association)) dependenciesReadable = false;
      const returned = child.plan.returns.find(entry => entry.id === child.returnId)!;
      if (!await queryAuthority(target, current, child) || !await savedQueriesReadable(current, child, saved.result, (model, row, secrets, blocked) =>
        savedProjection(model, row, secrets, blocked, current.plan.queries?.filter(query => query.model === model).flatMap(query => query.dependencies.map(dep => dep.field)) ?? [], [], undefined, undefined,
          queryProducers.get(target)?.readPolicies?.has(model) ? querySourceProducer(target, model) : undefined))) dependenciesReadable = false;
      for (const observed of child.observations) {
        const dependency = returned.dependencies.find(dep => dep.id === observed.dependencyId)!;
        const projection = await dependencyProjection(target, current, dependency, observed);
        if (!dependencyReadable(current, dependency, observed, projection)) dependenciesReadable = false;
      }
      for (const observed of child.intrinsics ?? []) {
        const dependency = returned.intrinsics!.find(dep => dep.id === observed.dependencyId)!;
        if (observed.kind === 'operation-id') continue;
        if (observed.kind === 'admitted-input') { if (!primitiveInput(target, dependency)) dependenciesReadable = false; continue; }
        const projection = await savedProjection(observed.model, observed.row, observed.secretFields, []);
        if (!versionedReferenceInput(target, dependency) || projection === null || String(projection.version) !== observed.wire) dependenciesReadable = false;
      }
    }
    const returned = association.plan.returns.find(entry => entry.id === association.returnId)!;
    if (!savedNarrowedControls(currentBound, association.observations)) dependenciesReadable = false;
    if (currentBound.resultModel !== undefined && (stableStringify(currentBound.plan) !== stableStringify(association.plan) ||
        !await modelResultReadable(def as GeneratedOperationDef, currentBound, receipt.outcome.status === 'committed' ? receipt.outcome.result : null))) {
      dependenciesReadable = false;
    }
    if (!await queryAuthority(def as GeneratedOperationDef, currentBound, association) ||
        !await savedQueriesReadable(currentBound, association, receipt.outcome.status === 'committed' ? receipt.outcome.result : null, (model, row, secrets, blocked) =>
          savedProjection(model, row, secrets, blocked, currentBound.plan.queries?.filter(query => query.model === model).flatMap(query => query.dependencies.map(dep => dep.field)) ?? [], [], undefined, undefined,
            queryProducers.get(def as GeneratedOperationDef)?.readPolicies?.has(model) ? querySourceProducer(def as GeneratedOperationDef, model) : undefined))) dependenciesReadable = false;
    for (const observation of association.observations) {
      const dependency = returned.dependencies.find(dep => dep.id === observation.dependencyId)!;
      const projection = await dependencyProjection(def as GeneratedOperationDef, currentBound, dependency, observation);
      if (!dependencyReadable(currentBound, dependency, observation, projection)) dependenciesReadable = false;
    }
    for (const observation of association.intrinsics ?? []) {
      const dependency = returned.intrinsics!.find(dep => dep.id === observation.dependencyId)!;
      // Operation id belongs to this exact retained invocation and current
      // operation authority above; it does not confer business-row access.
      if (observation.kind === 'operation-id') continue;
      if (observation.kind === 'admitted-input') {
        if (!primitiveInput(def as GeneratedOperationDef, dependency)) dependenciesReadable = false;
        continue;
      }
      if (!versionedReferenceInput(def as GeneratedOperationDef, dependency)) { dependenciesReadable = false; continue; }
      const projection = await savedProjection(observation.model, observation.row, observation.secretFields, []);
      if (projection === null || String(projection.version) !== observation.wire) dependenciesReadable = false;
    }
    const records: ProjectedRecord[] = [];
    for (const changed of association.changed) {
      // New-row grants cannot launder original source DATA. Recheck only the
      // target's actual original source item; unrelated changes retain theirs.
      if(changed.sourceCopy!==undefined){
        const loop=currentBound.plan.sourceLoops?.loops.find(loop=>loop.id===changed.sourceCopy!.loop),copy=loop?.copy;
        const root=association.sourceLoopRoots?.find(root=>root.loop===loop?.id);
        if(root===undefined||changed.sourceCopy.row.parent?.id!==root.row.id||await currentSavedRow(root.model,root.row)===null)continue;
        const producer=querySourceProducer(def as GeneratedOperationDef,changed.model);
        const current=await currentSavedRow(changed.model,changed.sourceCopy.row);
        const projected=current===null||producer?.app!==input.app?null:await sourceProjection(producer,changed.model,current);
        const read=producer?.readPolicies?.get(changed.model);
        if(copy===undefined||stableStringify(currentBound.plan)!==stableStringify(association.plan)||projected===null||read===undefined
            ||copy.fields.some(field=>!Object.hasOwn(projected.record!.data,field.name)
              ||'grants' in read&&!projected.grants.some(grant=>grant.fields.includes(field.name))))continue;
      }
      const fields = currentBound.models.get(changed.model)?.fields;
      const files = fileFields.some(entry => entry.change === changed)
        ? await readableFileFields(changed, await currentSavedRow(changed.model, changed.row), async field => {
          const source = referenceProducers.get(def as GeneratedOperationDef), current = await currentSavedRow(changed.model, changed.row);
          if (current === null || source?.app !== input.app || source.readPolicies?.has(changed.model) !== true) return false;
          const projected = await sourceProjection(source, changed.model, current);
          return projected !== null && projected.grants.some(grant => grant.fields.includes(field));
        }) : [];
      const drifted = Object.keys(changed.row.data).filter(field => !files.includes(field) &&
        (!Object.hasOwn(changed.fieldTypes, field) || fields?.get(field) !== changed.fieldTypes[field]));
      const assignedNominal = fileFields.some(entry => entry.change === changed && !/^file(\[\])?\??$/.test(entry.type));
      const record = await savedProjection(changed.model, changed.row, changed.secretFields, [...changed.withheldFields, ...drifted], [], files,
        undefined, undefined, assignedNominal ? referenceProducers.get(def as GeneratedOperationDef) : undefined);
      if (record !== null && dependenciesReadable) { projectedChanges.set(record, changed); records.push(record); }
    }
    return { result: dependenciesReadable && association.resultType === currentBound.type && receipt.outcome.status === 'committed'
      ? dataCopy(receipt.outcome.result) : null, records };
  };
  const project = async (member: Awaited<ReturnType<typeof membership>>) => {
    try { const outcome = await projectOnce(member);
      return outcome; }
    catch (error) {
      // A current row grant can lose its complete Identity facts during an
      // awaited row projection. No partial retained influence escapes it.
      if ((referenceInfluence || modelInfluence || scopedQueryInfluence || fileInfluence || rowIdInfluence) && error instanceof StateError && error.code === 'forbidden' ||
          (modelInfluence || scopedQueryInfluence || fileInfluence || rowIdInfluence) && error instanceof FenceConflictError) return withheld;
      throw error;
    }
  };
  const first = await project(live);
  if (authorityFacts.size > 1) {
    // Discovery never authorizes this conjunction. One installed statement-time
    // snapshot must contain every same-Team fact; never chunk or replay source.
    const snapshotMethod = Object.getOwnPropertyDescriptor(input.memberships, 'findMembershipsSnapshot');
    if (snapshotMethod === undefined || !('value' in snapshotMethod) || typeof snapshotMethod.value !== 'function' ||
        teamId === null || authorityFacts.size > MAX_MEMBERSHIP_SNAPSHOT_USERS || authorityDrift ||
        [...authorityFacts.values()].some(fact => fact.teamId !== teamId) ||
        await input.store.readRevision() !== revision) return withheld;
    const readSnapshot = snapshotMethod.value as NonNullable<MembershipReader['findMembershipsSnapshot']>;
    const users = Object.freeze([...authorityFacts.values()].map(fact => fact.userId));
    const observed = checkedAuthoritySnapshot(await readSnapshot.call(input.memberships, teamId, users), teamId, users);
    if (await input.store.readRevision() !== revision || [...authorityFacts].some(([key, fact]) =>
      stableStringify(observed.get(key)) !== fact.snapshot)) return withheld;
    coherentFacts = observed;
    const coherentCaller = actorUserId === null ? null : observed.get(stableStringify([teamId, actorUserId]));
    if (coherentCaller === undefined) return withheld;
    let projected: Awaited<ReturnType<typeof project>>;
    try { projected = await project(coherentCaller); }
    catch (error) { if (unseenAuthority) return withheld; throw error; }
    if (unseenAuthority || stableStringify(projected) !== stableStringify(first) ||
        await input.store.readRevision() !== revision) return withheld;
    const final = checkedAuthoritySnapshot(await readSnapshot.call(input.memberships, teamId, users), teamId, users);
    if (users.some(user => { const key = stableStringify([teamId, user]);
      return stableStringify(final.get(key)) !== stableStringify(observed.get(key)); }) ||
        await input.store.readRevision() !== revision) return withheld;
    // The last owning physical read is followed by one retained Identity
    // statement-time check and State fence. Separate stores do not promise
    // atomic or return-time authority; source/discovery is never replayed.
    const finalProjection = await finalFileProjection(projected);
    if (fileFields.length !== 0 || fileInfluence) {
      const postPhysical = checkedAuthoritySnapshot(await readSnapshot.call(input.memberships, teamId, users), teamId, users);
      if (users.some(user => { const key = stableStringify([teamId, user]);
        return stableStringify(postPhysical.get(key)) !== stableStringify(observed.get(key)); })) return withheld;
    }
    if (await input.store.readRevision() !== revision) return withheld;
    return finalProjection;
  }
  if (await input.store.readRevision() !== revision) return withheld;
  const secondMembership = await membership();
  if (stableStringify(dataCopy(secondMembership)) !== membershipSnapshot ||
      stableStringify(await project(secondMembership)) !== stableStringify(first) || await input.store.readRevision() !== revision) return withheld;
  // Identity storage has its own lifetime: a State revision cannot fence a
  // caller or subject-role revocation during the final projection's reads.
  for (const fact of authorityFacts.values()) {
    if (stableStringify(dataCopy(await input.memberships.findMembership(fact.teamId, fact.userId))) !== fact.snapshot) return withheld;
  }
  if (authorityDrift) return withheld;
  const finalProjection = await finalFileProjection(first);
  // Cover an Identity mutation during the awaited last physical read using
  // the same retained full facts, without another physical/source pass.
  // This finite check does not promise cross-store atomicity or return-time access.
  if (fileFields.length !== 0 || fileInfluence) for (const fact of authorityFacts.values()) {
    if (stableStringify(dataCopy(await input.memberships.findMembership(fact.teamId, fact.userId))) !== fact.snapshot) return withheld;
  }
  if (await input.store.readRevision() !== revision) return withheld;
  return finalProjection;
}
