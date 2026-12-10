import { apiClient } from 'tasks.v2.lib.api-client';

import { type CheckListCompletionSourceItem } from '../../../types';

// plain action name: this extension must stay free of tasks.v2.const (Endpoint dictionary)
const CheckListGetAction = 'CheckList.get';
const CheckListGetBatchAction = 'CheckList.getBatch';
const CheckListBatchSize = 50;

export class CheckListSnapshotService
{
	async getItems(taskId: number): Promise<CheckListCompletionSourceItem[]>
	{
		const response = await apiClient.post(CheckListGetAction, { taskId });

		return Array.isArray(response) ? response : (response?.checklist ?? []);
	}

	async getItemsBatch(taskIds: number[]): Promise<Map<number, CheckListCompletionSourceItem[]>>
	{
		const normalizedTaskIds = [...new Set(taskIds.map(Number).filter((taskId) => taskId > 0))];
		const chunks = [];
		for (let index = 0; index < normalizedTaskIds.length; index += CheckListBatchSize)
		{
			chunks.push(normalizedTaskIds.slice(index, index + CheckListBatchSize));
		}

		const responses = await Promise.all(chunks.map((chunk) => (
			apiClient.post(CheckListGetBatchAction, { taskIds: chunk })
		)));
		const checklists = Object.assign(
			{},
			...responses.map((response) => response?.checklists ?? {}),
		);

		return new Map(normalizedTaskIds.map((taskId) => [
			taskId,
			Array.isArray(checklists[taskId]) ? checklists[taskId] : [],
		]));
	}
}

export const checkListSnapshotService = new CheckListSnapshotService();
