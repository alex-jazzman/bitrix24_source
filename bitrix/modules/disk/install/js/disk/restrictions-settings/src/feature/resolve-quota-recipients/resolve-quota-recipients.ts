import { describeSelection, resolveRecipients } from '../../infrastructure/service/quota/quota';
import {
	type CoveredDepartment,
	type RecipientEntity,
	type RecipientResolution,
} from '../../model/quota-list/types';

/**
 * Resolves the chips added to the recipient field into the employees each of them stands for. The
 * answer is kept by the chip as it came: what a department was at the moment it was added is what
 * the assignment goes to, however the department changes afterwards.
 *
 * A refusal is passed on as the error of the transport, so the field can name it beside the chip.
 */
export function resolveQuotaRecipients(entities: RecipientEntity[]): Promise<RecipientResolution>
{
	return resolveRecipients(entities);
}

/**
 * Names the departments the rows marked in the list take in whole, so an edit of them starts from
 * departments instead of from a hundred people.
 */
export async function describeQuotaSelection(userIds: number[]): Promise<CoveredDepartment[]>
{
	return (await describeSelection(userIds)).departments;
}
