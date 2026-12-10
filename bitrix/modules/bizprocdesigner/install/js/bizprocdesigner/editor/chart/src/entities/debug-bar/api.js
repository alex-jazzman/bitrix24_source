import { ajax, Type } from 'main.core';
import { TEST_RUN_NODE_EVENTS } from '../test-run/constants';
import { type DebugSessionSchema, type DebugTraceSchema, type TestRunNodeSnapshot } from './types';

const post = async (action: string, data: Object): Promise<Object | null> => {
	const response = await ajax.runAction(`bizproc.v2.${action}`, {
		data,
	});

	if (response.status === 'success')
	{
		return response.data;
	}

	return null;
};

export type LoadSessionsPayload = {
	templateId: number,
}

export type LoadTracesPayload = {
	debugSessionId: number,
	page?: number,
	size?: number,
	afterId?: number,
}

export type DebugSessionsResponse = Array<DebugSessionSchema>;
export type DebugTracesResponse = Array<DebugTraceSchema>;

const NODE_EVENT_CODES: Set<string> = new Set(Object.values(TEST_RUN_NODE_EVENTS));

function hasErrorCode(error: mixed, code: string): boolean
{
	return Type.isArray(error?.errors) && error.errors.some((item) => item?.code === code);
}

/** The request got no answer of the server at all: worth asking again, unlike a refusal. */
export function isNetworkFailure(error: mixed): boolean
{
	return hasErrorCode(error, 'NETWORK_ERROR');
}

/** The server could not read the data this time, the reason is in its log: worth asking again, unlike a refusal. */
export function isReadFailure(error: mixed): boolean
{
	return hasErrorCode(error, 'GET_DATA_ERROR');
}

/** A session of a test run whose traces keep opaque aliases and static messages alone. */
export function isProtectedTestRunSession(session: ?DebugSessionSchema): boolean
{
	return session?.metadata?.testRunSideEffects === true;
}

function namesNode(trace: DebugTraceSchema): boolean
{
	return Type.isStringFilled(trace.context?.name) || NODE_EVENT_CODES.has(trace.context?.event_code);
}

/**
 * A node of a protected trace gets the label of the authorized snapshot, or null when the link to the node is
 * not proven. The label is a field of the view alone: the message and the context stay as the server gave them.
 */
export function projectTraceLabels(
	traces: DebugTraceSchema[],
	snapshot: TestRunNodeSnapshot | null,
): DebugTraceSchema[]
{
	const nodes = snapshot?.nodes ?? {};

	return traces.map((trace: DebugTraceSchema): DebugTraceSchema => {
		if (!namesNode(trace))
		{
			return trace;
		}

		const alias = trace.context?.name;
		const label = Type.isStringFilled(alias) && Object.hasOwn(nodes, alias) ? nodes[alias]?.displayLabel : null;

		return { ...trace, displayLabel: Type.isStringFilled(label) ? label : null };
	});
}

export const debugBarApi = Object.freeze({
	loadSessions: async (payload: LoadSessionsPayload): Promise<DebugSessionsResponse | null> => {
		const data = await post('DebugSession.getList', { templateId: payload.templateId });

		if (!data)
		{
			return null;
		}

		return Array.isArray(data) ? data : [];
	},

	/**
	 * The snapshot of the run with the fingerprint of the draft as it is now, to compare the canvas with.
	 * A denied or missing snapshot is null: the journal stays readable, and no alias is linked to a block.
	 * A request that got no answer or that the server failed to read rejects, so the caller can ask again
	 * instead of taking it for a refusal.
	 */
	getNodeSnapshot: async (debugSessionId: number): Promise<TestRunNodeSnapshot | null> => {
		try
		{
			const data = await post('DebugTrace.getNodeSnapshot', { debugSessionId, currentVersion: 'Y' });

			return Type.isPlainObject(data) && Type.isPlainObject(data.nodes) ? data : null;
		}
		catch (error)
		{
			if (isNetworkFailure(error) || isReadFailure(error))
			{
				throw error;
			}

			return null;
		}
	},

	loadTraces: async (payload: LoadTracesPayload): Promise<DebugTracesResponse | null> => {
		const data = await post('DebugTrace.getBySessionId', {
			debugSessionId: payload.debugSessionId,
			page: payload.page ?? 1,
			...(payload.afterId === undefined ? {} : { afterId: payload.afterId }),
		});

		if (!data)
		{
			return null;
		}

		return Array.isArray(data) ? data : [];
	},

	deleteAllSessions: async (): Promise<boolean> => {
		const data = await post('DebugSession.deleteAll', {});

		return data !== null;
	},

	enableDebug: async (templateId: number): Promise<boolean> => {
		const data = await post('Debug.enableForTemplate', {
			templateId,
		});

		return data !== null;
	},

	disableDebug: async (templateId: number): Promise<boolean> => {
		const data = await post('Debug.disable', {
			templateId,
		});

		return data !== null;
	},

	getDebugStatus: async (templateId: number): Promise<{ enabled: boolean } | null> => {
		const response = await ajax.runAction('bizproc.v2.Debug.getStatus', {
			data: { templateId },
		});

		if (response.status === 'success' && response.data)
		{
			return {
				enabled: response.data.enabled === true || response.data.enabled === 'Y',
			};
		}

		return { enabled: false };
	},
});
