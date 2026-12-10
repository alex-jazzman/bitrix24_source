import { ajax as Ajax, Type } from 'main.core';

/**
 * The state of the tab as the server names it (DTO-01). The value of an entry is what travels on the
 * wire, and the server is the owner of that table: nothing is added here.
 */
export const SummaryStatus = Object.freeze({
	None: 'none',
	Running: 'running',
	Ready: 'ready',
	Failed: 'failed',
	LimitExceeded: 'limit_exceeded',
} as const);

export type SummaryStatusValue = typeof SummaryStatus[keyof typeof SummaryStatus];

export type SummaryBlock = {
	title: string,
	content: string,
};

export type ClientSummary = {
	blocks: SummaryBlock[],
	coverageNote: string | null,
};

export type SummaryState = {
	status: SummaryStatusValue,
	clientTypeId: number,
	clientId: number,
	summary: ClientSummary | null,
};

const GET_STATE_ACTION = 'crm.v2.AiSummary.CallCard.getState';
const LAUNCH_ACTION = 'crm.v2.AiSummary.CallCard.launch';

export const UNKNOWN_ERROR = 'unknown';

/**
 * An answer that names no state of the contract. Unlike the codes above it never comes from the
 * server: it is how this client tells a malformed answer from a refusal.
 */
export const INVALID_RESPONSE_ERROR = 'invalid_response';

type ActionResponse = { data?: unknown };
type ActionError = { errors?: Array<{ code?: string }>, code?: string };

export class SummaryApiError extends Error
{
	code: string;

	constructor(code: string)
	{
		super(`Crm: AI: CallCardSummary: the action refused with ${code}`);

		this.code = code;
	}
}

/**
 * The two actions of the tab (API-01, API-02), and nothing besides them: the client sends a request
 * and brings the answer to the types of DTO-01. What to show of it is decided by the tab.
 */
export function getState(callId: string): Promise<SummaryState>
{
	return callAction(GET_STATE_ACTION, callId);
}

/**
 * A successful answer of the launch always carries `running`: the outcome of the generation arrives
 * as a signal, and this client never waits for it here (API-02).
 */
export function launch(callId: string): Promise<SummaryState>
{
	return callAction(LAUNCH_ACTION, callId);
}

/**
 * The answer of the action, taken over by a native promise.
 *
 * `runAction()` answers with the promise of the core, where a handler that returns nothing leaves the
 * next link of the chain unsettled forever. `Promise.resolve()` adopts that promise once, and the
 * whole chain below settles by the rules of a native one.
 */
function callAction(action: string, callId: string): Promise<SummaryState>
{
	return Promise.resolve(Ajax.runAction(action, { data: { callId } })).then(
		(response: ActionResponse) => parseState(response?.data),
		(error: ActionError) => {
			throw new SummaryApiError(resolveErrorCode(error));
		},
	);
}

/**
 * A state the contract does not name is an error and never "there is no summary": read as `none`, an
 * answer of a newer server would quietly offer to launch a generation that is already running.
 *
 * A broken contract is refused the same way wherever it is found, but not by the same means: `ready`
 * without a summary is answered with `failed`, not with a throw. On the way of the signal a throw is
 * swallowed and would leave the tab waiting forever, while `failed` is the outcome the operator can
 * act upon - the refusal of AC-012 with a retry beside it.
 */
function parseState(data: unknown): SummaryState
{
	const state = data as Partial<SummaryState> | null | undefined;
	const status = state?.status;

	if (!Type.isStringFilled(status) || !isKnownStatus(status))
	{
		throw new SummaryApiError(INVALID_RESPONSE_ERROR);
	}

	const summary = parseSummary(state?.summary);

	return {
		status: status === SummaryStatus.Ready && summary === null ? SummaryStatus.Failed : status,
		clientTypeId: Number(state?.clientTypeId) || 0,
		clientId: Number(state?.clientId) || 0,
		summary,
	};
}

function isKnownStatus(status: string): status is SummaryStatusValue
{
	return Object.values(SummaryStatus).includes(status as SummaryStatusValue);
}

/**
 * The blocks keep the order they arrived in: the order is the contract itself (AC-010).
 */
function parseSummary(summary: ClientSummary | null | undefined): ClientSummary | null
{
	if (!Type.isArrayFilled(summary?.blocks))
	{
		return null;
	}

	const note = summary.coverageNote;

	return {
		blocks: summary.blocks.map((block: SummaryBlock) => ({
			title: String(block?.title ?? ''),
			content: String(block?.content ?? ''),
		})),
		coverageNote: Type.isStringFilled(note) ? note : null,
	};
}

function resolveErrorCode(error: ActionError): string
{
	const code = error?.errors?.[0]?.code ?? error?.code ?? '';

	return Type.isStringFilled(code) ? code : UNKNOWN_ERROR;
}
