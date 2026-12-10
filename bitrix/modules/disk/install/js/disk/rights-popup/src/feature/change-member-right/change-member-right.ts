import { type RightsStore } from '../../model/rights/rights';
import { type RightsMember } from '../../model/rights/types';

export function changeMemberRight(store: RightsStore, accessCode: string, taskId: string): boolean
{
	const member = store.members.find((item: RightsMember) => item.accessCode === accessCode);

	if (!member || member.isReadOnly || member.taskId === taskId)
	{
		return false;
	}

	store.setMemberTask(accessCode, taskId);
	store.markChanged();

	return true;
}
