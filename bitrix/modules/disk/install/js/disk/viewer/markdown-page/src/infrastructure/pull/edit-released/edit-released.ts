import { Reflection, Type } from 'main.core';

import { notifyEditReleased } from '../../../feature/unlock-wait/unlock-wait';

// The md session of the object was let go of; the event names the object only, sent to its tag.
const ModuleId = 'disk';
const Command = 'markdownEditorReleased';

type PullClient = { subscribe: (handler: unknown) => unknown };

/** Delivers `disk`/`markdownEditorReleased` to the pages waiting for the file. */
export class EditReleasedPullHandler
{
	getModuleId(): string
	{
		return ModuleId;
	}

	getMap(): Record<string, (params: unknown) => void>
	{
		return { [Command]: this.#handleReleased };
	}

	#handleReleased = (params: unknown): void => {
		const raw = Type.isPlainObject(params) ? (params as Record<string, unknown>).objectId : null;
		const objectId = Type.isStringFilled(raw) ? Number(raw) : raw;
		if (!Type.isInteger(objectId) || objectId <= 0)
		{
			return;
		}

		notifyEditReleased(objectId);
	};
}

let isSubscribed = false;

/** A portal without a pull client has nothing to subscribe to: the waiting page then relies on its timer. */
export function subscribeToEditReleased(): boolean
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

	pull.subscribe(new EditReleasedPullHandler());
	isSubscribed = true;

	return true;
}

subscribeToEditReleased();
