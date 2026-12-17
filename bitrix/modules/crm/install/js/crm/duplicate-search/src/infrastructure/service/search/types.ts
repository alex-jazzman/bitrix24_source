// Per-action request/response shapes.
import { type RunStateValue } from '../../../const/run-state';
import { type CompareItem, type PhaseTiming, type ResultGroup, type ResultItem, type RuleField, type RunSnapshotOrNone, type SearchRule, type Template } from '../../../types';

// API-01.
export type StartRunResponse = {
	runId: number,
	state: RunStateValue,
	totalItems: number,
};

// API-02.
export type GetRunStateResponse = RunSnapshotOrNone;

// API-03.
export type StopRunResponse = {
	runId: number,
	state: RunStateValue,
};

// API-04 (read half). `mergerUrl` and `hasTypoStrictness`: the merge conflict page address and whether the run's
// rule used the `typo` level are both things only the server can know (routing table, saved rule),
// so both come back with the result rather than being guessed or reconstructed on the client.
// `ResultMatch` itself (reused here and by `GetGroupItemsResponse.items[].matches` below) carries
// the original and normalized forms; partial matches also carry the shared prefix in `matchedValue`.
export type GetResultResponse = {
	runId: number,
	state: RunStateValue,
	totalGroups: number,
	autoMerge?: boolean,
	hasMore: boolean,
	nextGroupId: number | null,
	nextGroupOrderId: number | null,
	skippedBuckets: number,
	processedEntities?: number,
	totalEntities?: number | null,
	resultIncomplete?: boolean,
	incompleteBuckets?: number,
	mergeLimit: number,
	mergerUrl: string,
	hasTypoStrictness: boolean,
	phaseTimings?: PhaseTiming[],
	groups: ResultGroup[],
};

// API-04 (write half).
export type DismissItemResponse = {
	success: true,
	totalGroups: number,
};

// API-08: explicit retry of a persisted stale group.
export type RefreshGroupResponse = {
	success: true,
	totalGroups: number,
};

// API-05 (fields half). `rule` is the user's own saved rule when it can be parsed, even if it contains
// unavailable field IDs; otherwise it is the type's starter rule or an empty list. It rides along with the fields on
// purpose — a second round trip for one rule would be a wasted request.
export type GetRuleFieldsResponse = {
	fields: RuleField[],
	rule: SearchRule,
};

// API-05 (explicit reset). The response is the server's current starter rule; it is not the user's remembered rule.
export type GetDefaultRuleResponse = {
	rule: SearchRule,
};

// API-05 (templates half).
export type GetTemplatesResponse = {
	templates: Template[],
};

export type SaveTemplateResponse = {
	templateId: number,
};

export type DeleteTemplateResponse = {
	success: true,
};

export type ExclusionSort = 'id' | 'name';
export type ExclusionCursor = { entityId: number, titleValue?: string } | null;
export type ExclusionQuery = {
	filter: { entityId?: number, name?: string },
	sortBy: ExclusionSort,
	direction: 'asc' | 'desc',
	pageSize: 20 | 50 | 100,
	cursor: ExclusionCursor,
};
export type ExclusionItem = { entityId: number, title: string, detailUrl: string, canRestore: boolean };
export type GetExclusionsResponse = { items: ExclusionItem[], hasMore: boolean, nextCursor: ExclusionCursor };
export type GetExclusionCountResponse = { count: number };
export type GetExclusionGridUrlResponse = { url: string };
export type RestoreExclusionResponse = { success: true };

// API-06. `items[].matches` is the same `ResultMatch` shape as `GetResultResponse` above.
export type GetGroupItemsResponse = {
	groupId: number,
	isStale: boolean,
	totalItems: number,
	hasMore: boolean,
	items: ResultItem[],
};

// API-07.
export type GetGroupFieldsResponse = {
	groupId: number,
	items: CompareItem[],
};

export type { SearchRule };
