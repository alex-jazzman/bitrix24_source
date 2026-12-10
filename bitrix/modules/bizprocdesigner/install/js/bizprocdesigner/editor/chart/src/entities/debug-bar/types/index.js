import { type DEBUG_TRACE_TYPES } from '../constants';

export type DebugSessionSchema = {
	id: number,
	template_id: number,
	workflow_id: string | null,
	module_id: string | null,
	start_time: number,
	end_time: number | null,
	hasErrors: boolean,
	metadata: Object | null,
};

export type DebugTraceSchema = {
	id: number,
	debugSessionId: number,
	type: $Values<typeof DEBUG_TRACE_TYPES>,
	message: string,
	key: string | null,
	timestamp: number,
	data: Object | null,
	context: Object | null,
	createdAt: string | null,
	displayLabel?: string | null,
};

/**
 * The private snapshot of the version a protected test run went on, `DebugTrace.getNodeSnapshot`.
 * `versionFingerprint` is the version of the run, `templateFingerprint` repeats it for older clients;
 * `currentTemplateFingerprint` comes on request alone: the same hash of the draft as it is now, null once
 * the draft is not that version any more.
 */
export type TestRunNodeSnapshot = {
	draftId: number,
	draftRevision: number,
	versionFingerprint?: string,
	templateFingerprint?: string,
	currentTemplateFingerprint?: string | null,
	nodes: { [alias: string]: { blockId?: string, displayLabel: string } },
};
