import { Reflection, Type } from 'main.core';
import { PullClient } from 'pull.client';

import {
	type CallListRow,
	type CallLogCounterUpdate,
	type CallLogFeed,
	type CallLogFeedHandlers,
} from 'call.component.view.sync-calls-page';

import { mapCallLogRow, mapId } from '../mapper/call-log-mapper';
import { type CallLogPushItem } from '../mapper/call-log-response';

// The port of the live feed satisfied by the client of pull. The shape of an event does not cross the border of the
// port: the adapter checks it and hands a ready row, counter or list of ids out, read the way the answer of list is.

const PULL_MODULE_ID = 'call';

// Matched by the whole name, prefix and all: a subscription to the module alone would be woken by the whole
// signalling of a conversation.
const COMMAND_ROW_ADDED = 'Call::callLogAdd';
const COMMAND_ROW_UPDATED = 'Call::callLogUpdate';
const COMMAND_COUNTER_UPDATED = 'Call::callLogCounterUpdate';
const COMMAND_ROWS_DELETED = 'Call::callLogDelete';

const SOURCE_TYPE_CALL = 'call';
const SOURCE_TYPE_TELEPHONY = 'voximplant';

type PullSubscription = {
	type: string;
	moduleId: string;
	command: string;
	callback: (params: unknown) => void;
};

type DropSubscription = () => void;

// What the adapter asks of the client of pull and nothing besides.
export type PullSubscriber = {
	subscribe: (subscription: PullSubscription) => DropSubscription;
};

export type PullCallLogFeedOptions = {
	untitledPhrase: string;
	// Asked at the subscription and not at creation: a page may carry no client. The unit suite hands a double in.
	getPullClient?: () => PullSubscriber | null;
};

function globalPullClient(): PullSubscriber | null
{
	const pullClient: unknown = Reflection.getClass('BX.PULL');

	if (!Type.isObjectLike(pullClient) || !Type.isFunction(pullClient.subscribe))
	{
		return null;
	}

	return pullClient as PullSubscriber;
}

// The journal has sent an id both as a number and as a string. An empty string is no id: Number() would read it as
// the record zero.
function isIdentifier(value: unknown): boolean
{
	if (Type.isNumber(value))
	{
		return Number.isFinite(value);
	}

	return Type.isStringFilled(value) && Number.isFinite(Number(value));
}

// The check stops at callData: from there the event is trusted as far as the answer of list is, so a reload and the
// event never read one record apart.
function pushItemOf(params: unknown): CallLogPushItem | null
{
	if (!Type.isPlainObject(params))
	{
		return null;
	}

	const isRecord = (params.sourceType === SOURCE_TYPE_CALL || params.sourceType === SOURCE_TYPE_TELEPHONY)
		&& isIdentifier(params.id)
		&& Type.isNumber(params.sourceCallId)
		&& Type.isString(params.status)
		&& Type.isString(params.statusTime)
		&& Type.isString(params.type)
		&& Type.isBoolean(params.isUnseen)
		// a record with nothing behind it carries an empty array of PHP here
		&& Type.isObject(params.callData);

	return isRecord ? params as CallLogPushItem : null;
}

// An id that will not convert is dropped rather than turned into the record zero; the rest of the batch applies.
function rowIdsOf(callIds: unknown[]): number[]
{
	return callIds.filter((callId: unknown): boolean => isIdentifier(callId)).map((callId: unknown): number => {
		return mapId(callId);
	});
}

function counterUpdateOf(params: unknown): CallLogCounterUpdate | null
{
	if (!Type.isPlainObject(params))
	{
		return null;
	}

	const { counterValue, callIds } = params;

	if (!Type.isNumber(counterValue) || !Number.isFinite(counterValue) || !Type.isArray(callIds))
	{
		return null;
	}

	return { counterValue, rowIds: rowIdsOf(callIds) };
}

// A deletion that names no record it can read is no event: the list would hear of a change that never happened.
function deletedRowIdsOf(params: unknown): number[] | null
{
	if (!Type.isPlainObject(params) || !Type.isArray(params.callIds))
	{
		return null;
	}

	const rowIds = rowIdsOf(params.callIds);

	return rowIds.length > 0 ? rowIds : null;
}

export function createPullCallLogFeed(options: PullCallLogFeedOptions): CallLogFeed
{
	const getPullClient = options.getPullClient ?? globalPullClient;

	const rowOf = (params: unknown): CallListRow | null => {
		const item = pushItemOf(params);

		return item === null ? null : mapCallLogRow(item, options.untitledPhrase);
	};

	return {
		subscribe: (handlers: CallLogFeedHandlers): DropSubscription => {
			const pullClient = getPullClient();

			// the caller keeps one shape whether a client was found or not
			if (pullClient === null)
			{
				return (): void => {};
			}

			const subscribeToCommand = <Payload>(
				command: string,
				read: (params: unknown) => Payload | null,
				handle: (payload: Payload) => void,
			): DropSubscription => {
				return pullClient.subscribe({
					type: PullClient.SubscriptionType.Server,
					moduleId: PULL_MODULE_ID,
					command,
					callback: (params: unknown): void => {
						const payload = read(params);

						if (payload !== null)
						{
							handle(payload);
						}
					},
				});
			};

			const drops: DropSubscription[] = [
				subscribeToCommand(COMMAND_ROW_ADDED, rowOf, handlers.onRowAdded),
				subscribeToCommand(COMMAND_ROW_UPDATED, rowOf, handlers.onRowUpdated),
				subscribeToCommand(COMMAND_COUNTER_UPDATED, counterUpdateOf, handlers.onCounterUpdate),
				subscribeToCommand(COMMAND_ROWS_DELETED, deletedRowIdsOf, handlers.onRowsDeleted),
			];

			return (): void => {
				drops.forEach((drop: DropSubscription): void => drop());
			};
		},
	};
}
