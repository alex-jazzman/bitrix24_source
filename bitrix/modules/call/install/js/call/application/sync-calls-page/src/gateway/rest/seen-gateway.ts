import { ajax, Type, type AjaxResponse } from 'main.core';

import { type CallSeenGateway } from 'call.component.view.sync-calls-page';

// The port of the write command satisfied by the journal of the portal. A file of its own and not a method of
// the adapter of the journal: that one closes a request by a newer one, while a batch on its way is carried
// through to the end -- a closed batch would lose identifiers whose sign is already down on the screen.

const MARK_AS_SEEN_ACTION = 'call.CallLog.markAsSeen';

export type CallLogMarkAsSeenRequest = {
	data: {
		// integers, the way the action declares them: the way of the request is numeric from the model of a row
		// down to the controller
		callIds: number[];
	};
};

// The action answers with the new value of the counter, and the adapter has no use for it: the value arrives
// by a push event of its own.
export type CallLogMarkAsSeenRunAction = (
	action: string,
	config: CallLogMarkAsSeenRequest,
) => Promise<AjaxResponse<number | null>>;

export type SeenGatewayOptions = {
	// the transport is a dependency and not a global: the unit suite hands a double in
	runAction?: CallLogMarkAsSeenRunAction;
};

function isEnvelope(value: unknown): value is AjaxResponse<unknown>
{
	return Type.isObjectLike(value) && Type.isString(value.status) && Type.isArray(value.errors);
}

function reasonOf(envelope: AjaxResponse<unknown>): string
{
	const [firstError] = envelope.errors;

	return firstError ? String(firstError.code) : envelope.status;
}

// Errors of the action, a status other than success and a failure of the network are one state for the
// store, so all of them leave the port as one Error that names what was said.
function refusalOf(reason: unknown): Error
{
	if (reason instanceof Error)
	{
		return reason;
	}

	const said = isEnvelope(reason) ? reasonOf(reason) : String(reason);

	return new Error(`${MARK_AS_SEEN_ACTION}: the journal refused the request (${said})`);
}

export function createRestCallSeenGateway(options: SeenGatewayOptions = {}): CallSeenGateway
{
	// Read at the moment of the request and not at creation, the way the adapter of the journal does.
	const runAction: CallLogMarkAsSeenRunAction = options.runAction ?? (
		(action: string, config: CallLogMarkAsSeenRequest): Promise<AjaxResponse<number | null>> => {
			return ajax.runAction(action, config);
		}
	);

	return {
		markAsSeen: async (rowIds: number[]): Promise<void> => {
			let response: AjaxResponse<number | null> | null = null;

			try
			{
				response = await runAction(MARK_AS_SEEN_ACTION, { data: { callIds: rowIds } });
			}
			catch (reason)
			{
				throw refusalOf(reason);
			}

			if (response.status !== 'success' || response.errors.length > 0)
			{
				throw refusalOf(response);
			}
		},
	};
}
