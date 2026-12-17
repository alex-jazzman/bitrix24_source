import { ajax, Type } from 'main.core';

import {
	type AssignmentState, type ResponsibleAssignmentRequest, type ResponsibleRemovalRequest,
	type PageModel, type SetupPath,
} from '../../../model/implementation-section/types';
import { mapPageDtoToModel } from './mappers';
import { type PageDto } from './types';

export type ActionRunner = {
	runAction: (action: string, options: {
		method?: 'GET' | 'POST',
		data?: Record<string, unknown>,
	}) => Promise<{ data: unknown }>,
};

const defaultActionRunner = ajax as unknown as ActionRunner;

export class ImplementationSectionClient
{
	constructor(private readonly actionRunner: ActionRunner = defaultActionRunner)
	{}

	async fetchPageData(): Promise<PageModel>
	{
		const response = await this.actionRunner.runAction('intranet.v2.ImplementationSection.getPageData', {
			method: 'GET',
			data: {},
		});

		return mapPageDtoToModel(response.data as PageDto);
	}

	async selectSetupPath(setupPath: SetupPath): Promise<void>
	{
		return this.runMutation('selectSetupPath', { setupPath });
	}

	async joinChat(): Promise<{ chatId: number }>
	{
		const response = await this.actionRunner.runAction('intranet.v2.ImplementationSection.joinChat', {
			method: 'POST',
		});
		const data = response.data;
		if (!Type.isPlainObject(data) || !Type.isNumber(data.chatId)
			|| !Number.isSafeInteger(data.chatId) || data.chatId <= 0)
		{
			throw new Error('Implementation section response does not contain a valid chat identifier.');
		}

		return { chatId: data.chatId };
	}

	async assignResponsible(request: ResponsibleAssignmentRequest): Promise<AssignmentState>
	{
		return this.runResponsibleAction('assignResponsible', request);
	}

	async removeResponsible(request: ResponsibleRemovalRequest): Promise<AssignmentState>
	{
		return this.runResponsibleAction('removeResponsible', request);
	}

	private async runResponsibleAction(
		action: 'assignResponsible' | 'removeResponsible',
		request: ResponsibleAssignmentRequest | ResponsibleRemovalRequest,
	): Promise<AssignmentState>
	{
		const response = await this.actionRunner.runAction(`intranet.v2.ImplementationSection.${action}`, {
			method: 'POST',
			data: request,
		});
		const assignment = response.data as Partial<AssignmentState>;
		if (
			!Type.isPlainObject(assignment)
			|| (assignment.responsibleId !== null && !Type.isNumber(assignment.responsibleId))
			|| (assignment.chatId !== null && !Type.isNumber(assignment.chatId))
			|| (assignment.responsibleStatus !== undefined && assignment.responsibleStatus !== null
				&& !Type.isString(assignment.responsibleStatus))
			|| !Type.isPlainObject(assignment.steps)
		)
		{
			throw new Error('Implementation section response does not contain assignment state.');
		}

		for (const status of Object.values(assignment.steps))
		{
			if (status !== 'not_started' && status !== 'done' && status !== 'disabled')
			{
				throw new Error('Implementation section response contains an invalid step status.');
			}
		}

		return {
			responsibleId: assignment.responsibleId,
			...(assignment.responsibleStatus !== undefined ? { responsibleStatus: assignment.responsibleStatus } : {}),
			chatId: assignment.chatId,
			steps: assignment.steps,
		};
	}

	private async runMutation(action: string, data: Record<string, unknown>): Promise<void>
	{
		await this.actionRunner.runAction(`intranet.v2.ImplementationSection.${action}`, {
			method: 'POST',
			data,
		});
	}
}

export const implementationSectionClient = new ImplementationSectionClient();
