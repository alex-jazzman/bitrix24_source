import { Type } from 'main.core';

import { apiClient } from 'tasks.v2.lib.api-client';
import { Endpoint, Model, Module } from 'tasks.v2.const';

const requests: Map<number, Promise<boolean>> = new Map();
let isPullSubscribed = false;

export const resultAccess = {
	canAddResult(taskId: number): Promise<boolean>
	{
		const storeRight = getStoreRight(taskId);
		if (Type.isBoolean(storeRight))
		{
			return Promise.resolve(storeRight);
		}

		subscribeToPull();

		if (!requests.has(taskId))
		{
			requests.set(taskId, requestRight(taskId));
		}

		return requests.get(taskId);
	},
};

// The task card has already loaded full rights with Task.get. tasks.v2.core is not a dependency here,
// so the messenger does not load the tasks store just for this check.
function getStoreRight(taskId: number): ?boolean
{
	const getters = BX.Tasks?.V2?.Core?.getStore?.()?.getters;
	if (!getters || getters[`${Model.Tasks}/isPartiallyLoaded`]?.(taskId) !== false)
	{
		return null;
	}

	const createResult = getters[`${Model.Tasks}/getById`]?.(taskId)?.rights?.createResult;

	return Type.isBoolean(createResult) ? createResult : null;
}

function requestRight(taskId: number): Promise<boolean>
{
	const request = (async () => {
		try
		{
			const response = await apiClient.post(Endpoint.TaskAccessGet, { task: { id: taskId } });

			return Boolean(response?.rights?.createResult);
		}
		catch (error)
		{
			if (requests.get(taskId) === request)
			{
				requests.delete(taskId);
			}

			console.error('TaskResultButton: access check failed', error);

			return false;
		}
	})();

	return request;
}

function subscribeToPull(): void
{
	if (isPullSubscribed || !Type.isFunction(BX.PULL?.subscribe))
	{
		return;
	}

	isPullSubscribed = true;

	const forget = (params: { TASK_ID?: number | string }): void => {
		requests.delete(Number(params?.TASK_ID));
	};

	BX.PULL.subscribe({ moduleId: Module.Tasks, command: 'task_update', callback: forget });
	BX.PULL.subscribe({ moduleId: Module.Tasks, command: 'task_remove', callback: forget });
}
