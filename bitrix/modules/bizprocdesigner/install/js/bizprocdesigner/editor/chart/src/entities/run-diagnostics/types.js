/** Status of a production run as the state of the process tells it, never the journal. */
export type RunStatus = 'running' | 'completed' | 'stopped' | 'failed';

/** One run of the template in the list, `RunItem::toArray()`. `document` parts fall to null on a failed read. */
export type RunItem = {
	workflowId: string,
	startedAt: number,
	startedBy: { id: number, name: string } | null,
	document: { name: ?string, url: ?string },
	status: RunStatus,
	statusTitle: ?string,
};

/** The journal of the template in the cloud: off until enabled for a term, `canEnable` for the one who may publish. */
export type TemplateJournal = {
	restricted: boolean,
	activeTill: ?number,
	canEnable: boolean,
};

export type RunList = {
	items: RunItem[],
	nextCursor: ?string,
	journal: TemplateJournal,
};

/** State of a node in a run; a node without data has no entry at all. */
export type NodeState = 'completed' | 'running' | 'waiting' | 'skipped' | 'error';

/** What the canvas shows for a block while a run is selected: `neutral` is a block without data. */
export type RunNodeState = NodeState | 'neutral';

/** The journal record of the last attempt of a node; `note` is plain text the client escapes. */
export type NodeJournalEntry = {
	id: number,
	modified: number,
	type: number,
	title: ?string,
	note: ?string,
};

export type NodeDiagnostics = {
	state: NodeState,
	attempts: number,
	errorAttempts: number,
	stopPoint: boolean,
	reason: ?string,
	waitKind: ?string,
	entry: NodeJournalEntry | null,
};

/** Flags of the journal of one run on top of the journal of the template. */
export type RunJournal = TemplateJournal & {
	empty: boolean,
	truncated: boolean,
	capped: boolean,
};

/**
 * The summary of one run, `RunDiagnostics::toArray()`. `nodes` are keyed by the name of the node, which is the id
 * of its block.
 */
export type RunDiagnostics = {
	run: RunItem,
	readAt: number,
	nodes: { [blockId: string]: NodeDiagnostics },
	unmatchedCount: number,
	journal: RunJournal,
};
