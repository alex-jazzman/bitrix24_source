import { Type } from 'main.core';

import { post } from '../../shared/api';
import { getErrorCode } from '../../shared/utils';
import {
	type NodeDiagnostics,
	type NodeState,
	type RunDiagnostics,
	type RunItem,
	type RunList,
	type RunStatus,
	type TemplateJournal,
} from './types';

/** Refusals of the diagnostics the editor tells apart; every other one is a plain failure. */
export const RunDiagnosticsErrorCode = Object.freeze({
	runNotFound: 'RUN_NOT_FOUND',
	accessDenied: 'ACCESS_DENIED',
});

const KNOWN_ERROR_CODES: Set<string> = new Set(Object.values(RunDiagnosticsErrorCode));
const NODE_STATES: Set<NodeState> = new Set(['completed', 'running', 'waiting', 'skipped', 'error']);
const RUN_STATUSES: Set<RunStatus> = new Set(['running', 'completed', 'stopped', 'failed']);
const FALLBACK_STATUS: RunStatus = 'completed';

export const runDiagnosticsErrorCodeOf = (error: mixed): ?string => {
	const code = getErrorCode(error);

	return KNOWN_ERROR_CODES.has(code) ? code : null;
};

// A status the editor does not know is shown as a finished run, and its title would describe something else.
const toRunItem = (item: RunItem): RunItem => {
	if (RUN_STATUSES.has(item?.status))
	{
		return item;
	}

	return { ...item, status: FALLBACK_STATUS, statusTitle: null };
};

// A state the editor does not know means no data, and a node without data has no entry.
const toNodes = (nodes: mixed): { [blockId: string]: NodeDiagnostics } => {
	if (!Type.isPlainObject(nodes))
	{
		return {};
	}

	return Object.fromEntries(
		Object.entries(nodes).filter(([, node]) => NODE_STATES.has(node?.state)),
	);
};

export const runDiagnosticsApi = {
	list: async (params: { templateId: number, cursor?: ?string }): Promise<RunList> => {
		const { templateId, cursor } = params;
		const data = await post(
			'RunDiagnostics.list',
			Type.isStringFilled(cursor) ? { templateId, cursor } : { templateId },
		);

		return {
			items: Type.isArray(data?.items) ? data.items.map((item) => toRunItem(item)) : [],
			nextCursor: Type.isStringFilled(data?.nextCursor) ? data.nextCursor : null,
			journal: data?.journal,
		};
	},
	get: async (params: { templateId: number, workflowId: string }): Promise<RunDiagnostics> => {
		const { templateId, workflowId } = params;
		const data = await post('RunDiagnostics.get', { templateId, workflowId });

		return {
			...data,
			run: toRunItem(data?.run),
			nodes: toNodes(data?.nodes),
		};
	},
	enableTemplateJournal: (params: { templateId: number }): Promise<$Shape<TemplateJournal>> => {
		return post('RunDiagnostics.enableTemplateJournal', { templateId: params.templateId });
	},
};
