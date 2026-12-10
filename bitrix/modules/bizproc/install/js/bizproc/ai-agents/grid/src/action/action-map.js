import { Text } from 'main.core';

import { gridApi as Api } from '../api';
import { ACTION_TYPE } from '../constants';

import { BaseAction } from './base-action';
import { ChangeOwnerAction } from './change-owner-action';
import { EditAction } from './edit-action';
import { DeleteAction } from './delete-action';
import { RestartAction } from './restart-action';
import { UpgradeAction } from './upgrade-action';
import { ViewAction } from './view-action';

import { GroupDeleteAction } from './group/group-delete-action';

const leavesInFlight: Set<number> = new Set();

export class LeaveAction extends BaseAction
{
	templateId: number = 0;

	static getActionId(): string
	{
		return ACTION_TYPE.LEAVE_AGENT;
	}

	setActionParams(params: { templateId?: number | string } = {}): void
	{
		super.setActionParams(params);
		this.templateId = Text.toInteger(params?.templateId);
	}

	async run(): Promise<void>
	{
		if (this.templateId <= 0 || leavesInFlight.has(this.templateId))
		{
			return;
		}

		const templateId = this.templateId;
		leavesInFlight.add(templateId);

		try
		{
			if (await Api.leaveAgent(templateId))
			{
				this.grid?.reload();
			}
		}
		finally
		{
			leavesInFlight.delete(templateId);
		}
	}
}

export const actionMap = new Map([
	[EditAction.getActionId(), EditAction],
	[ViewAction.getActionId(), ViewAction],
	[DeleteAction.getActionId(), DeleteAction],
	[RestartAction.getActionId(), RestartAction],
	[UpgradeAction.getActionId(), UpgradeAction],
	[ChangeOwnerAction.getActionId(), ChangeOwnerAction],
	[LeaveAction.getActionId(), LeaveAction],
]);

export const groupActionMap = new Map([
	[GroupDeleteAction.getActionId(), GroupDeleteAction],
]);
