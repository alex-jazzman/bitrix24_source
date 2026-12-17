import { ajax, Type, type AjaxResponse } from 'main.core';

import {
	CallListFilter,
	type CallHistoryCursor,
	type CallHistoryGateway,
	type CallHistoryPage,
	type CallHistoryQuery,
	type CallListFilterType,
	type CallListRow,
} from 'call.component.view.sync-calls-page';

import { mapCallLogRow } from '../mapper/call-log-mapper';
import { type CallLogListPayload, type CallLogRawItem } from '../mapper/call-log-response';

// The port of the journal satisfied by the journal of the portal. The knowledge of the foreign
// contract lives here and nowhere else: the envelope is taken apart before the rows leave.

const LIST_ACTION = 'call.CallLog.list';

// MAX_LIMIT of call/lib/Controller/CallLog.php. The server clamps the value on its own, and a page
// cut shorter than it was asked for reads as the end of the list, so the adapter asks for no more
// than the server hands out.
const SOURCE_MAX_LIMIT = 100;

// The contract carries no absent value for the position: zero is what asks for the top of the journal.
const FIRST_PAGE_LAST_ID = 0;

// Values of the filter of the server, held apart from the points of the menu: they look alike today,
// and tying one to the other would send a rename of the domain into the request.
const WIRE_TYPE_INCOMING = 'incoming';
const WIRE_TYPE_OUTGOING = 'outgoing';
const WIRE_STATUS_MISSED = 'missed';

// Nothing but the closing is asked of the handle of a request the transport hands in.
export type CallLogListXhr = {
	abort: () => void;
};

export type CallLogListRequest = {
	data: {
		filter: Record<string, string>;
		lastId: number;
		count: number;
		// goes only together with a non-zero lastId: the pair is the position of the sorting
		lastStatusTime?: string;
	};
	// the handle of a request on its way reaches the adapter through this and no other way
	onrequeststart: (xhr: CallLogListXhr) => void;
};

export type CallLogListRunAction = (
	action: string,
	config: CallLogListRequest,
) => Promise<AjaxResponse<CallLogListPayload>>;

export type RestGatewayOptions = {
	// the phrase comes from the outside: the adapter reads no localization of its own
	untitledPhrase: string;
	// the transport is a dependency and not a global: the unit suite hands a double in
	runAction?: CallLogListRunAction;
};

// The two paths of the list behind the one port, told apart by the cursor. A newer request closes
// only the one of its own path: a reload closing a next page would drop the rows the reader scrolls
// into, a next page closing a reload would leave the list under the previous query.
type RequestPath = 'reload' | 'nextPage';

// The handle arrives a moment after the request has started, hence a record of it.
type PendingRequest = {
	xhr: CallLogListXhr | null;
	isClosed: boolean;
};

// A side alone would bring its missed calls along, so the missed ones are taken out by the server.
function sideOf(type: string): Record<string, string>
{
	return { TYPE: type, EXCLUDE_STATUS: WIRE_STATUS_MISSED };
}

// The server reads no TYPE beside a STATUS of its own, so the missed calls stand on the status alone.
function filterOfItem(item: CallListFilterType): Record<string, string>
{
	switch (item)
	{
		case CallListFilter.Incoming:
			return sideOf(WIRE_TYPE_INCOMING);
		case CallListFilter.Outgoing:
			return sideOf(WIRE_TYPE_OUTGOING);
		case CallListFilter.Missed:
			return { STATUS: WIRE_STATUS_MISSED };
		default:
			return {};
	}
}

function filterOf(query: CallHistoryQuery): Record<string, string>
{
	const filter = filterOfItem(query.filter);

	if (query.search !== '')
	{
		filter.SEARCH = query.search;
	}

	return filter;
}

function dataOf(query: CallHistoryQuery, count: number): CallLogListRequest['data']
{
	const filter = filterOf(query);

	if (query.cursor === null)
	{
		return { filter, lastId: FIRST_PAGE_LAST_ID, count };
	}

	return {
		filter,
		lastId: query.cursor.lastId,
		lastStatusTime: query.cursor.lastStatusTime,
		count,
	};
}

function pathOf(query: CallHistoryQuery): RequestPath
{
	return query.cursor === null ? 'reload' : 'nextPage';
}

function isEnvelope(value: unknown): value is AjaxResponse<unknown>
{
	return Type.isObjectLike(value) && Type.isString(value.status) && Type.isArray(value.errors);
}

function reasonOf(envelope: AjaxResponse<unknown>): string
{
	const [firstError] = envelope.errors;

	return firstError ? String(firstError.code) : envelope.status;
}

// Errors of the action, a status other than success and a failure of the network are one and the
// same state for the store, so all of them leave the port as one Error that names what was said.
function refusalOf(reason: unknown): Error
{
	if (reason instanceof Error)
	{
		return reason;
	}

	const said = isEnvelope(reason) ? reasonOf(reason) : String(reason);

	return new Error(`${LIST_ACTION}: the journal refused the request (${said})`);
}

// The cursor is the pair of the last raw item as it came: the time stays the string of the answer,
// since parsing it and writing it back would move the position.
function cursorOf(items: CallLogRawItem[]): CallHistoryCursor
{
	const last = items[items.length - 1];

	return { lastId: last.id, lastStatusTime: last.statusTime };
}

// The promise of a closed request is left unsettled on purpose: whoever asked for it has been
// replaced by whoever asked for the request that closed it. An answer would be applied to a list
// nobody asks for any more, and a refusal would light the error over a list that is loading well.
function unanswered(): Promise<CallHistoryPage>
{
	return new Promise((): void => {});
}

export function createRestCallHistoryGateway(options: RestGatewayOptions): CallHistoryGateway
{
	// Read at the moment of the request and not at creation: a double put over the transport after
	// the page was created still has to be the one that is asked.
	const runAction: CallLogListRunAction = options.runAction ?? (
		(action: string, config: CallLogListRequest): Promise<AjaxResponse<CallLogListPayload>> => {
			return ajax.runAction(action, config);
		}
	);

	const pending: Record<RequestPath, PendingRequest | null> = {
		reload: null,
		nextPage: null,
	};

	// Closed on the client side alone: a search the server has already started is not called back.
	function closePending(path: RequestPath): void
	{
		const request = pending[path];

		if (request === null)
		{
			return;
		}

		request.isClosed = true;
		request.xhr?.abort();
		pending[path] = null;
	}

	// A newer request of the path may have put its own record in by now, and that one stays.
	function forget(path: RequestPath, request: PendingRequest): void
	{
		if (pending[path] === request)
		{
			pending[path] = null;
		}
	}

	return {
		// the very constant a request below is cut down by
		maxPageSize: SOURCE_MAX_LIMIT,
		closePendingRequests: (): void => {
			closePending('reload');
			closePending('nextPage');
		},
		fetchPage: async (query: CallHistoryQuery): Promise<CallHistoryPage> => {
			const path = pathOf(query);

			closePending(path);

			const request: PendingRequest = { xhr: null, isClosed: false };

			pending[path] = request;

			const count = Math.min(query.limit, SOURCE_MAX_LIMIT);
			let response: AjaxResponse<CallLogListPayload> | null = null;

			try
			{
				response = await runAction(LIST_ACTION, {
					data: dataOf(query, count),
					onrequeststart: (xhr: CallLogListXhr): void => {
						request.xhr = xhr;
					},
				});
			}
			catch (reason)
			{
				// A closed request is told by the mark put on it and never by the shape of the refusal:
				// an aborted connection and a network that went down are refused alike.
				if (request.isClosed)
				{
					return unanswered();
				}

				throw refusalOf(reason);
			}
			finally
			{
				forget(path, request);
			}

			if (request.isClosed)
			{
				return unanswered();
			}

			if (response.status !== 'success' || response.errors.length > 0)
			{
				throw refusalOf(response);
			}

			const items = response.data.calls;
			const rows: CallListRow[] = items.map(
				(item: CallLogRawItem): CallListRow => mapCallLogRow(item, options.untitledPhrase),
			);
			// The end of the data is told by a short page: the server tells it no other way. A page of
			// nothing is the end as well and not a page to ask the next one behind.
			const hasMore = items.length > 0 && items.length === count;

			return {
				rows,
				cursor: hasMore ? cursorOf(items) : null,
				hasMore,
			};
		},
	};
}
