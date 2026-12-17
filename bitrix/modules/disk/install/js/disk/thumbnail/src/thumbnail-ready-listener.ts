import { Reflection, Type } from 'main.core';

const PULL_MODULE_ID = 'disk';
const PULL_COMMAND = 'thumbnailReady';

// The server keeps a watch subscription for about 31 minutes and only prolongs a living one, so the tag is
// extended well before it expires - whether the page waits for a thumbnail or not: an upload into the open
// folder has to come alive too.
const EXTEND_WATCH_INTERVAL_MS = 600_000;

export type ThumbnailKind = 'video' | 'document' | 'svg';

// A server that knows nothing of the kind sends the event without it: the page then shows the thumbnail as is.
const THUMBNAIL_KINDS: ReadonlySet<string> = new Set(['video', 'document', 'svg']);

export type ThumbnailReadyEvent = {
	objectId: number,
	realObjectId: number,
	previewUrl: string,
	kind?: ThumbnailKind,
};

export type ThumbnailReadyHandler = (event: ThumbnailReadyEvent) => void;

// BX.PULL as this listener uses it. Taken through Reflection rather than through a `rel` on `pull.client`:
// a portal without a configured pull client simply has nothing to subscribe to.
type PullClient = {
	subscribe: (params: { moduleId: string, command: string, callback: (params: unknown) => void }) => unknown,
	extendWatch: (tag: string) => void,
	clearWatch: (tag: string) => void,
};

export class ThumbnailReadyListener
{
	#tag: string;
	#handler: ThumbnailReadyHandler;
	#pull: PullClient | null = null;
	#unsubscribe: (() => void) | null = null;
	#extendTimer: number | null = null;

	constructor(tag: string, handler: ThumbnailReadyHandler)
	{
		this.#tag = tag;
		this.#handler = handler;
	}

	start(): void
	{
		if (this.#pull !== null)
		{
			return;
		}

		const pull = Reflection.getClass('BX.PULL') as unknown as PullClient | null;
		if (
			!pull
			|| !Type.isFunction(pull.subscribe)
			|| !Type.isFunction(pull.extendWatch)
			|| !Type.isFunction(pull.clearWatch)
		)
		{
			return;
		}

		this.#pull = pull;
		const unsubscribe = pull.subscribe({
			moduleId: PULL_MODULE_ID,
			command: PULL_COMMAND,
			callback: this.#handleEvent,
		});
		this.#unsubscribe = Type.isFunction(unsubscribe) ? unsubscribe as () => void : null;

		this.#extendWatch();
		this.#extendTimer = setInterval(this.#extendWatch, EXTEND_WATCH_INTERVAL_MS);
	}

	stop(): void
	{
		if (this.#pull === null)
		{
			return;
		}

		if (this.#extendTimer !== null)
		{
			clearInterval(this.#extendTimer);
			this.#extendTimer = null;
		}

		this.#pull.clearWatch(this.#tag);
		this.#unsubscribe?.();
		this.#unsubscribe = null;
		this.#pull = null;
	}

	#extendWatch = (): void => {
		this.#pull?.extendWatch(this.#tag);
	};

	#handleEvent = (params: unknown): void => {
		const event = ThumbnailReadyListener.#normalize(params);
		if (event !== null)
		{
			this.#handler(event);
		}
	};

	static #normalize(params: unknown): ThumbnailReadyEvent | null
	{
		if (!Type.isPlainObject(params))
		{
			return null;
		}

		const { objectId, realObjectId, previewUrl, kind } = params as { [key: string]: unknown };
		const id = Number(objectId);
		const realId = Number(realObjectId);
		if (
			!Number.isInteger(id)
			|| id <= 0
			|| !Number.isInteger(realId)
			|| realId <= 0
			|| !Type.isStringFilled(previewUrl)
		)
		{
			return null;
		}

		const event: ThumbnailReadyEvent = { objectId: id, realObjectId: realId, previewUrl };
		if (Type.isString(kind) && THUMBNAIL_KINDS.has(kind))
		{
			event.kind = kind as ThumbnailKind;
		}

		return event;
	}
}
