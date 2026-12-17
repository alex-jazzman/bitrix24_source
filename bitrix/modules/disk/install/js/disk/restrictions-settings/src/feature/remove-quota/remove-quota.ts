import { Loc } from 'main.core';
import { sendData } from 'ui.analytics';

import {
	type QuotaRemoval,
	type QuotaRemovalReason,
} from '../../infrastructure/service/quota/mappers';
import {
	QuotaRequestError,
	removeQuota as sendRemoval,
	removeQuotaBatch as sendBatchRemoval,
} from '../../infrastructure/service/quota/quota';

/**
 * An employee the limit is taken away from, as the row in front of the administrator names them.
 *
 * Everything the outcome shows about them travels together with the identifier and is not looked up
 * afterwards. What did not come off is shown as a row of its own - a face, a name, a position - and
 * by the time the answer arrives the page has been read anew: the rows moved up, the last page of
 * the outcome may be gone, and the employee the removal failed for can sit on a page nobody is
 * looking at. The row that was marked is the one place all of it is certainly at hand.
 */
export type QuotaEmployee = {
	userId: number,
	userName: string,
	userPosition: string | null,
	userAvatar: string | null,
};

// An employee the limit did not come off, drawn as the row drew them and explained as the server
// explained it.
export type QuotaRemovalFailure = QuotaEmployee & {
	message: string,
};

/**
 * What the removal did. It is not a failure and is shown whatever it says: employees the limit came
 * off and, where it did not come off everybody, the ones it stayed with.
 *
 * A removal that did not go through at all is another thing entirely and never arrives here - it is
 * the one line beside the list, and nothing was taken away.
 */
export type QuotaRemovalOutcome = {
	removed: number[],
	failed: QuotaRemovalFailure[],
};

/**
 * Takes the personal limit away from one employee.
 *
 * The same scenario serves the row and the selection, so neither the interface nor the server ends
 * up with two ways of taking a limit away. The two travel by different actions all the same: this
 * one is what the menu of a row asks for, and the batch would lose a lone employee sent as a number
 * to the binding of the engine before its action is entered.
 *
 * An employee who had no limit to begin with is the state the administrator asked for: the row was
 * stale - the page could have been read anew somewhere else - and it leaves the list with the
 * reading that follows. Called a failure, it would raise a dialog offering to ask again about an
 * employee who has no limit to take away, and the second answer would be the first one again.
 */
export async function removeQuota(
	employee: QuotaEmployee,
): Promise<[string | null, QuotaRemovalOutcome | null]>
{
	try
	{
		if (await sendRemoval(employee.userId))
		{
			reportQuotaRemoval();
		}

		return [null, { removed: [employee.userId], failed: [] }];
	}
	catch (error)
	{
		return [resolveErrorMessage(error), null];
	}
}

/**
 * Takes the personal limits away from the employees marked on the page.
 *
 * The two ways a removal can go wrong are kept apart, because the administrator is told about them
 * in different places. A call that did not go through - a request no batch can be made of, no
 * right to make one, a broken transport - took nothing away and is one line, as a failed read is.
 * A call that went through took away what it could: the outcome is shown whether it worked for
 * everybody or not, and the employees it did not work for are named beside it with the reason the
 * server gave for each.
 */
export async function removeQuotaBatch(
	employees: QuotaEmployee[],
): Promise<[string | null, QuotaRemovalOutcome | null]>
{
	try
	{
		const removal = await sendBatchRemoval(
			employees.map((employee: QuotaEmployee): number => employee.userId),
		);
		if (removal.removed.length > 0)
		{
			reportQuotaRemoval();
		}

		return [null, toOutcome(removal, employees)];
	}
	catch (error)
	{
		return [resolveErrorMessage(error), null];
	}
}

function reportQuotaRemoval(): void
{
	sendData({
		tool: 'files',
		category: 'restrictions',
		event: 'save_restriction',
		type: 'personal_quota',
		status: 'success',
		p1: 'action_remove',
	});
}

/**
 * The server names every employee it could not take the limit off (AC-029), and that name is the
 * one the outcome shows. The face and the position are taken from the very employees the removal
 * was asked for, in the order the server answered in: it is the order they were asked about, and
 * the administrator reads the failures against the marks they made.
 *
 * The server leaves the name empty for an employee the portal does not have; the name of the row
 * that was marked stands in for it then.
 */
function toOutcome(removal: QuotaRemoval, employees: QuotaEmployee[]): QuotaRemovalOutcome
{
	const asked = new Map<number, QuotaEmployee>(
		employees.map((employee: QuotaEmployee): [number, QuotaEmployee] => [
			employee.userId,
			employee,
		]),
	);

	return {
		removed: removal.removed,
		failed: removal.failed.map((reason: QuotaRemovalReason): QuotaRemovalFailure => ({
			userId: reason.userId,
			userName: reason.name === '' ? (asked.get(reason.userId)?.userName ?? '') : reason.name,
			userPosition: asked.get(reason.userId)?.userPosition ?? null,
			userAvatar: asked.get(reason.userId)?.userAvatar ?? null,
			message: reason.message,
		})),
	};
}

function resolveErrorMessage(error: unknown): string
{
	if (error instanceof QuotaRequestError && error.message !== '')
	{
		return error.message;
	}

	return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVE_ERROR') ?? '';
}
