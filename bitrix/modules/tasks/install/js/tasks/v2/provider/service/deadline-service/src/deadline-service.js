import { type Store } from 'ui.vue3.vuex';

import { Model, Endpoint } from 'tasks.v2.const';
import { Core } from 'tasks.v2.core';
import { apiClient } from 'tasks.v2.lib.api-client';

export class DeadlineService
{
	async updateDeadlineChangeCount(taskId: number): Promise<void>
	{
		const deadlineChangeCount = await apiClient.post(
			Endpoint.TaskDeadlineGetDeadlineChangeCount,
			{ taskId },
		);

		void this.$store.dispatch(`${Model.Tasks}/update`, {
			id: taskId,
			fields: { deadlineChangeCount },
		});
	}

	get $store(): Store
	{
		return Core.getStore();
	}
}

export const deadlineService = new DeadlineService();
