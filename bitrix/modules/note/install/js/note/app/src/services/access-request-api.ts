import { Type } from 'main.core';
import { getNoteClient } from 'note.client';

import { toWholeSeconds } from '../lib/retry-delay.ts';

const GET_MY_ACCESS_ACTION = 'note.infrastructure.DocumentController.getMyAccess';
const REQUEST_ACCESS_ACTION = 'note.infrastructure.DocumentController.requestAccess';

/**
 * The two controller calls behind the access request, and nothing else: no state, no texts and no
 * decision about what the screen does with the answer.
 *
 * Both go through the same wrapper as the route resolver, so the machine code of a refusal (and the
 * custom data that comes with it) reaches the caller instead of a message it would have to match on.
 */
export class AccessRequestApi
{
	#client = getNoteClient();

	/**
	 * The rights snapshot of an article the reader may well not be allowed to see. Deliberately poor:
	 * only the four fields the screen is allowed to know are read, and a missing `accessRequest` block
	 * means the scenario is unavailable - it never changes `canView`.
	 */
	async getSnapshot(docId)
	{
		const data = await this.#client.run(GET_MY_ACCESS_ACTION, { id: docId });
		const snapshot = Type.isPlainObject(data) ? data : {};
		const accessRequest = Type.isPlainObject(snapshot.accessRequest) ? snapshot.accessRequest : {};

		return {
			canView: Boolean(snapshot.canView),
			available: Boolean(accessRequest.available),
			requested: Boolean(accessRequest.requested),
			retryAfterSeconds: toWholeSeconds(accessRequest.retryAfterSeconds),
		};
	}

	async requestAccess(docId)
	{
		const data = await this.#client.run(REQUEST_ACCESS_ACTION, { id: docId });

		return { requested: Type.isPlainObject(data) ? Boolean(data.requested) : false };
	}
}
