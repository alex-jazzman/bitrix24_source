import { sendData } from 'ui.analytics';

import {
	assignBatch,
	MAX_BATCH_SIZE,
	QuotaRequestError,
} from '../../infrastructure/service/quota/quota';
import {
	type AssignBatchRequest,
	type BatchFailure,
	type BatchOutcome,
} from '../../model/quota-list/types';
import { toChunks } from '../preview-quota-assignment/preview-quota-assignment';

/**
 * The code an employee is failed under when the batch they travelled in did not go through at all.
 * Nothing was written for any of them, and all of them are worth sending again.
 */
export const REQUEST_FAILED_CODE = 'REQUEST_FAILED';

/**
 * Assigns one limit to the whole selection, batch by batch and one batch after another.
 *
 * No batch is a transaction and neither is the whole: what was assigned stays assigned. An employee
 * a batch refused is named as the server named them, and a batch that did not go through at all -
 * the network, a failure of the server - fails every employee it carried instead of stopping the
 * rest. Sending the failed employees once more is the same call with only them: the ones the limit
 * already reached are not touched again.
 *
 * @param onProgress Told after every batch how many employees were sent of how many.
 */
export async function assignQuotas(
	request: AssignBatchRequest,
	onProgress?: (done: number, total: number) => void,
): Promise<BatchOutcome>
{
	const outcome: BatchOutcome = { assigned: [], failed: [] };
	const total = request.userIds.length;
	let done = 0;
	let changedCount = 0;

	for (const chunk of toChunks(request.userIds, MAX_BATCH_SIZE))
	{
		try
		{
			// eslint-disable-next-line no-await-in-loop -- batches go one after another, not at once
			const part = await assignBatch({ ...request, userIds: chunk });
			outcome.assigned.push(...part.assigned);
			outcome.failed.push(...part.failed);
			changedCount += part.changedCount;
		}
		catch (error)
		{
			outcome.failed.push(...chunk.map((userId: number): BatchFailure => ({
				userId,
				name: '',
				code: REQUEST_FAILED_CODE,
				message: error instanceof QuotaRequestError ? error.message : '',
			})));
		}

		done += chunk.length;
		onProgress?.(done, total);
	}

	if (changedCount > 0)
	{
		sendData({
			tool: 'files',
			category: 'restrictions',
			event: 'save_restriction',
			type: 'personal_quota',
			status: 'success',
			p1: 'action_apply',
		});
	}

	return outcome;
}
