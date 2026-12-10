import { Loc, Type } from 'main.core';

/**
 * Label for the creation offset of a deadline-based regular task. The offset is stored in whole days
 * (`CREATE_OFFSET`, {@see \Bitrix\Tasks\Replication\Template\Time\Service\DeadlineCreationTimeService}).
 *
 * @param {?number} createOffset creation offset in days; not a number or 0 means the deadline day
 * @returns {string}
 */
export function formatCreateOffset(createOffset: ?number): string
{
	if (!Type.isNumber(createOffset) || createOffset <= 0)
	{
		return Loc.getMessage('TASKS_V2_REPLICATION_CREATE_OFFSET_DEADLINE_DAY');
	}

	return Loc.getMessagePlural('TASKS_V2_REPLICATION_CREATE_OFFSET_BEFORE', createOffset, {
		'#COUNT#': createOffset,
	});
}
