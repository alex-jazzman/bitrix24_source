// Wire DTOs. Field names and types are copied verbatim from the server contract; no local
// renaming happens anywhere in this extension.
import type { RunStateValue } from './const/run-state';
import type { StrictnessValue } from './const/strictness';
import type { SuccessorReasonValue } from './const/successor-reason';

// The rule editor and its components are the first to import `ui.vue3`, so the augmentation lands here —
// TS2664 rejects an augmentation of a module nothing in the program yet imports.
declare module 'ui.vue3' {
	interface ComponentCustomProperties {
		loc(name: string, replacements?: Record<string, string>): string;
	}
}

// DTO-01. The rule model in `model/` reuses these exact three keys, so no translation happens
// between the rule model and the wire shape.
export type RuleCondition = {
	fieldId: string,
	strictness: StrictnessValue,
	isOrJoined: boolean,
};

export type SearchRule = RuleCondition[];

// API-02 response. `runId: null` is the only field guaranteed present when there is no
// active run of the type; every other field is then absent on the wire (RunStateView::forActiveRunOfType).
export type RunSnapshot = {
	runId: number,
	state: RunStateValue,
	processedItems: number,
	totalItems: number,
	totalEntities: number | null,
	processedEntities?: number,
	resultIncomplete?: boolean,
	incompleteBuckets?: number,
	foundGroups: number,
	skippedBuckets: number,
	updatedAt: string,
	isStalled: boolean,
	isAgentAlive: boolean,
	errorCode: string | null,
	phaseTimings?: PhaseTiming[],
};

export type NoActiveRun = {
	runId: null,
};

export type RunSnapshotOrNone = RunSnapshot | NoActiveRun;

// EVENT-01 data is optional until the backend exposes the server-side journal through API-01.
// The client never measures or derives these values; it only renders the authoritative payload.
export type PhaseTiming = {
	runId: number,
	phase: string,
	startedAt: string,
	finishedAt: string,
	durationMs: number,
	status: string,
};

// API-05, fields half.
export type RuleField = {
	id: string,
	title: string,
	type: string,
	isMultiple: boolean,
	isLowCardinality: boolean,
	allowedStrictness: StrictnessValue[],
};

// API-05, templates half.
export type Template = {
	id: number,
	title: string,
	rule: SearchRule,
	isApplicable: boolean,
	missingFieldIds: string[],
};

// API-04 / API-06 result shapes. `items[]` in a group is only the first page;
// the rest is paged through API-06 (getGroupItems), which answers with the same item shape.
export type ResultMatch = {
	fieldId: string,
	fieldTitle: string,
	value: string,
	normalizedValue: string,
	matchStrictness?: 'exact' | 'normalized' | 'partial' | null,
	matchedValue?: string,
	isHidden: boolean,
};

export type ResultItem = {
	entityId: number,
	title: string,
	detailUrl: string,
	matches: ResultMatch[],
};

export type ResultGroup = {
	groupId: number,
	isStale: boolean,
	totalItems: number,
	hasMoreItems: boolean,
	isMergeable: boolean,
	items: ResultItem[],
	// Group-level and API-04 only: the recommendation is given once, when the group appears in the
	// result, and API-06 (paging a group's members) never revisits it. `successorEntityId` is
	// decided over every visible member of the group, so it can name a record past this page's
	// `items` — the client must not assume it is among them.
	successorEntityId?: number | null,
	successorReason?: SuccessorReasonValue | null,
};

// API-07 result shape. The full display catalog of one record, not just its matched
// conditions: `value` is absent entirely on a hidden field, never an empty string — the server
// does not send what the reader has no right to see.
export type CompareField = {
	fieldId: string,
	fieldTitle: string,
	value?: string,
	isDiffering: boolean,
	isHidden: boolean,
};

export type CompareItem = {
	entityId: number,
	fields: CompareField[],
};
