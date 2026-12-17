import { Reflection, Type } from 'main.core';

import { pageNewVersionNotice } from '../../../feature/new-version-notice/new-version-notice';

// PULL-01: the light signal of a new content of a file, sent to the tag of the object on every write.
const ModuleId = 'disk';
const Command = 'markdownContentUpdated';

type PullClient = { subscribe: (handler: unknown) => unknown };

/** Delivers `disk`/`markdownContentUpdated` to the notice of the page; what the event means is decided there. */
export class ContentUpdatedPullHandler
{
	getModuleId(): string
	{
		return ModuleId;
	}

	getMap(): Record<string, (params: unknown) => void>
	{
		return { [Command]: this.#handleContentUpdated };
	}

	#handleContentUpdated = (params: unknown): void => {
		if (!Type.isPlainObject(params))
		{
			return;
		}

		const { objectId: rawObjectId, updatedBy } = params as Record<string, unknown>;
		const objectId = toId(rawObjectId);
		if (objectId === null)
		{
			return;
		}

		pageNewVersionNotice.applyFromPull(objectId, toId(updatedBy));
	};
}

let isSubscribed = false;

/** A portal without a pull client has nothing to subscribe to: the page simply hears of no new versions. */
export function subscribeToContentUpdated(): boolean
{
	if (isSubscribed)
	{
		return true;
	}

	const pull = Reflection.getClass('BX.PULL') as unknown as PullClient | null;
	if (pull === null || !Type.isFunction(pull.subscribe))
	{
		return false;
	}

	pull.subscribe(new ContentUpdatedPullHandler());
	isSubscribed = true;

	return true;
}

function toId(value: unknown): number | null
{
	const number = Type.isStringFilled(value) ? Number(value) : value;

	return Type.isInteger(number) && number > 0 ? number : null;
}

// The module subscribes once while the bundle is evaluated; the page retries when it starts to watch.
subscribeToContentUpdated();
