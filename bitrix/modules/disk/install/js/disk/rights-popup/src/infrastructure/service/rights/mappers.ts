import { Type } from 'main.core';

import { type RightsLevel, type RightsMember } from '../../../model/rights/types';
import {
	type AccessCodeNameDto,
	type AccessCodeNamesDto,
	type RightOnObjectDto,
	type RightsByAccessCodeDto,
	type RightsMapDto,
	type RightsTaskDto,
	type RightsTasksDto,
} from './types';

/**
 * Keys of `tasks` are numeric ids, so the order is the ascending one of `for-in` in the legacy popup.
 */
export function mapTasksToLevels(tasks: RightsTasksDto): RightsLevel[]
{
	return Object.values(tasks).map((task: RightsTaskDto): RightsLevel => ({
		id: String(task.ID),
		title: task.TITLE,
	}));
}

function getFullName(accessCode: string, accessCodeName: AccessCodeNameDto | undefined): string
{
	if (Type.isNil(accessCodeName))
	{
		return accessCode;
	}

	return Type.isStringFilled(accessCodeName.provider)
		? `${accessCodeName.provider}: ${accessCodeName.name}`
		: accessCodeName.name;
}

/**
 * On Bitrix24 the user groups except "All users" (G2) are not shown, as in the legacy popup,
 * but stay in the list and go to the server on save.
 */
function isHiddenAccessCode(accessCode: string, isBitrix24: boolean): boolean
{
	return isBitrix24 && accessCode.startsWith('G') && accessCode !== 'G2';
}

export function mapRightsToMembers(
	rights: RightsByAccessCodeDto,
	accessCodeNames: AccessCodeNamesDto,
	isBitrix24: boolean,
): RightsMember[]
{
	const members: RightsMember[] = [];

	Object.entries(rights).forEach(([accessCode, rightsOfCode]) => {
		const list: RightOnObjectDto[] = Object.values(rightsOfCode);
		// the legacy popup overwrote the row with every right of the code, so the last one wins
		const right = list[list.length - 1];

		if (Type.isNil(right))
		{
			return;
		}

		members.push({
			accessCode,
			name: getFullName(accessCode, accessCodeNames[accessCode]),
			taskId: String(right.TASK?.ID ?? right.TASK_ID),
			isReadOnly: Boolean(right.READ_ONLY),
			isHidden: isHiddenAccessCode(accessCode, isBitrix24),
		});
	});

	return members;
}

/**
 * Every member goes to the server, hidden ones included: the server replaces the whole set of rights.
 */
export function mapMembersToRightsMap(members: RightsMember[], levels: RightsLevel[]): RightsMapDto
{
	const rightsMap: RightsMapDto = {};

	members.forEach((member: RightsMember) => {
		rightsMap[member.accessCode] = {
			item: {
				id: member.accessCode,
				name: member.name,
				avatar: null,
			},
			type: 'group',
			right: {
				id: member.taskId,
				title: levels.find((level: RightsLevel) => level.id === member.taskId)?.title ?? '',
			},
		};
	});

	return rightsMap;
}
