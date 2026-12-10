import { Type } from 'main.core';

// Personal-channel command the sidebar re-emits on the shared bus after someone's rights changed
// (create-pull-actions.js). Spelled out here rather than imported: note.sidebar publishes the bus
// and the event names, not the command vocabulary.
const PULL_COMMAND_DOCUMENT_ACCESS_CASCADE = 'documentAccessCascade';

// The same cascade reaches the personal channel by two paths, and the sidebar reloads its tree on
// it anyway: a reader parked on the refusal screen must not answer every delivery with a pair of
// requests of their own.
const REFETCH_COALESCE_MS = 1000;

/**
 * Whether a rights cascade covers the article the reader is looking at.
 *
 * The cascade either names the articles it covers or asks for a blanket reread when the list would
 * be too large to carry. The blanket reread is the flag itself and nothing else: the payload comes
 * from a channel, so a stray truthy value there is not a reason to send anyone to the server.
 */
export function isAccessCascadeForDocument(params, docId)
{
	if (!Type.isPlainObject(params))
	{
		return false;
	}

	if (params.requestRefetch === true)
	{
		return true;
	}

	return Array.isArray(params.documentIds)
		&& params.documentIds.some((id) => Number(id) === docId)
	;
}

/**
 * Someone's rights changed while the reader is looking at the refusal screen: read the article
 * again, and a successful resolve replaces the screen with it. Only the refusal is answered here -
 * on an open article the editor handles the same command itself, and a second refetch there would
 * be a duplicate request for what is already on screen.
 *
 * Kept apart from the application that subscribes to the bus: what the handler decides is a rule
 * about one command and one route, and it is worth reading - and testing - without a mounted
 * application around it.
 */
export class AccessCascadeHandler
{
	#getContext;
	#refetch;
	#running = null;
	#lastRefetchAt = null;

	constructor(options = {})
	{
		this.#getContext = options.getContext;
		this.#refetch = options.refetch;
	}

	handle(event)
	{
		const data = Type.isFunction(event?.getData) ? event.getData() : null;
		if (data?.command !== PULL_COMMAND_DOCUMENT_ACCESS_CASCADE)
		{
			return;
		}

		const context = this.#getContext();
		const docId = Number(context?.docId);
		if (context?.status !== 'access_denied' || docId <= 0)
		{
			return;
		}

		if (!isAccessCascadeForDocument(data.params, docId))
		{
			return;
		}

		void this.#refetchOnce();
	}

	/**
	 * Forced, like the reload after a restore from the trash: the idempotent guard of the resolver
	 * must not mistake the repeat for a route that has not moved.
	 *
	 * One reread at a time, and one per interval: a burst of deliveries about the same change is
	 * answered once, while a change that comes later still gets its own reread.
	 */
	async #refetchOnce()
	{
		const startedAt = Date.now();
		const isWithinInterval = this.#lastRefetchAt !== null
			&& (startedAt - this.#lastRefetchAt) < REFETCH_COALESCE_MS
		;
		if (this.#running !== null || isWithinInterval)
		{
			return;
		}

		this.#lastRefetchAt = startedAt;
		const request = Promise.resolve(this.#refetch());
		this.#running = request;

		try
		{
			await request;
		}
		catch
		{
			// the reread reports its own failure; the screen stays as it is
		}
		finally
		{
			if (this.#running === request)
			{
				this.#running = null;
			}
		}
	}
}
