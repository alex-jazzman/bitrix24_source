import { Reflection, Type } from 'main.core';

import { ApplyFromPull, type QueuePullPayload } from 'disk.docked-uploader.internal.feature.apply-from-pull';

// EVENT-01: the module the event is addressed to and the command name
// (DockedUploadQueueEvent::COMMAND, backend). Pull lowercases the incoming module id,
// so 'disk' matches the server module.
const MODULE_ID = 'disk';
const COMMAND = 'diskDockedUploadQueueCommand';

type PullClient = { subscribe: (handler: unknown) => unknown };

/**
 * Pull handler for docked-upload queue transitions (P4.T1). It subscribes itself to
 * BX.PULL at module load and delegates every command to the apply-from-pull feature -
 * it never touches the store directly (architecture.md section 7). getMap centralizes the
 * command name in one place; getModuleId scopes the handler to the `disk` module.
 *
 * Pull is a delivery improvement, not correctness: on portals without a configured
 * pull client BX.PULL is absent, the subscribe is skipped, and tabs converge through
 * restore instead.
 */
export class QueuePullHandler
{
	getModuleId(): string
	{
		return MODULE_ID;
	}

	getMap(): Record<string, (params: unknown) => void>
	{
		return { [COMMAND]: this.#handleQueueEvent };
	}

	#handleQueueEvent = (params: unknown): void => {
		if (!Type.isPlainObject(params))
		{
			return;
		}

		const payload = params as QueuePullPayload;
		if (!Type.isStringFilled(payload.queueId))
		{
			return;
		}

		ApplyFromPull.apply(payload);
	};
}

function subscribe(): void
{
	const pull = Reflection.getClass('BX.PULL') as unknown as PullClient | null;
	if (pull !== null && Type.isFunction(pull.subscribe))
	{
		pull.subscribe(new QueuePullHandler());
	}
}

// Self-subscribe on load: the facade's side-effect import (src/index.ts) pulls this
// module into the bundle, which runs this line and activates the handler.
subscribe();
