import 'pull.client';

import {
	getState,
	SummaryApiError,
	SummaryStatus,
	type SummaryState,
	type SummaryStatusValue,
} from './service/summary-api';

/**
 * EVENT-01. The signal is addressed to the person who asked for the summary and carries no text of it:
 * the module, the command and the three fields below are the whole of the contract.
 */
const SIGNAL_MODULE_ID = 'crm';
const SIGNAL_COMMAND = 'aiSummary.clientSummaryStateChanged';

/**
 * The signal as it arrives. Nothing of it is taken to be of the shape of the contract: it is read off
 * the wire, and a field of the wrong type is a signal about nobody.
 */
type Signal = {
	clientTypeId?: unknown,
	clientId?: unknown,
	status?: unknown,
};

/**
 * As much of the tab as the signal needs: the call it lives in, the state it shows now and the one
 * door a new state comes in by.
 */
export type SummaryStateHolder = {
	callId: string,
	known: () => SummaryState,
	apply: (state: SummaryState) => void,
	refuse?: (error: SummaryApiError) => void,

	/**
	 * Whether the tab is still in the document. Nothing on the side of the call window tells the tab
	 * that the window closed, so a signal is the first moment the holder can be asked - and a holder
	 * that answers `false` is left alone: reading the state of a call nobody is in any more is a
	 * request for nothing.
	 */
	isAlive?: () => boolean,
};

/**
 * The outcomes a signal is enough to show. Both of them also arrive from a launch that never got as
 * far as a job, and the server would answer a question about such a state with "there is no summary"
 * (DTO-01) - the message would be gone before it was read. The text of a refusal is the tab's own, so
 * nothing of the server is needed to show it either.
 */
const SHOWN_AS_IS: Set<SummaryStatusValue> = new Set([SummaryStatus.Failed, SummaryStatus.LimitExceeded]);

/**
 * As much of the client of the push channel as the tab uses. The extension of the transport publishes
 * no typings of its own, so the shape of the one call made on it is named here.
 */
type PullSubscriber = {
	subscribe: (params: {
		moduleId: string,
		command: string,
		callback: (params: Signal) => void,
	}) => () => void,
};

/**
 * The client of the push channel, read where the page keeps it: the module of the transport publishes
 * the instance as a global and exports none.
 *
 * A portal without `pull` has none, and that is not a failure here for the same reason it is not one
 * on the server: the signal is an addition to the tab, and the state is read at every creation of it
 * anyway.
 */
function pullClient(): PullSubscriber | null
{
	return (globalThis as unknown as { BX?: { PULL?: PullSubscriber } }).BX?.PULL ?? null;
}

/**
 * @return the call that takes the subscription away again
 */
export function subscribeToStateChanges(holder: SummaryStateHolder): () => void
{
	const client = pullClient();
	if (client === null)
	{
		return () => {};
	}

	const handleSignal = createSignalHandler(holder);

	const unsubscribe = client.subscribe({
		moduleId: SIGNAL_MODULE_ID,
		command: SIGNAL_COMMAND,
		callback: (params: Signal) => {
			handleSignal(params).catch(() => null);
		},
	});

	return () => unsubscribe();
}

/**
 * What one signal does to the tab.
 *
 * A signal about another client changes nothing: the signal is addressed to the operator and names
 * the client, not the call, so the tab also hears the launches the same operator made elsewhere -
 * from the detail header of a card of somebody else. A finished generation is answered by reading
 * the state again - that is where the right to the client is checked anew and where the text of the
 * summary comes from.
 */
export function createSignalHandler(holder: SummaryStateHolder): (params: Signal) => Promise<void>
{
	return async (params: Signal): Promise<void> => {
		if (holder.isAlive?.() === false)
		{
			return;
		}

		const known = holder.known();
		if (!isAboutOwnClient(params, known))
		{
			return;
		}

		const status = params.status as SummaryStatusValue;

		if (SHOWN_AS_IS.has(status))
		{
			holder.apply({ ...known, status, summary: null });

			return;
		}

		if (status !== SummaryStatus.Ready)
		{
			return;
		}

		const isCurrent = (): boolean => holder.isAlive?.() !== false
			&& isAboutOwnClient(known, holder.known())
		;

		try
		{
			const state = await getState(holder.callId);
			if (isCurrent())
			{
				holder.apply(state);
			}
		}
		catch (error)
		{
			if (isCurrent() && error instanceof SummaryApiError)
			{
				holder.refuse?.(error);
			}
		}
	};
}

function isAboutOwnClient(params: Signal, known: SummaryState): boolean
{
	return Number(params.clientTypeId) === known.clientTypeId
		&& Number(params.clientId) === known.clientId
	;
}
