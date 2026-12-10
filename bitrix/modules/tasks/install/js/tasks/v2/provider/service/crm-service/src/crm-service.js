import { Core } from 'tasks.v2.core';
import { Model, Endpoint } from 'tasks.v2.const';
import { apiClient } from 'tasks.v2.lib.api-client';
import { idUtils } from 'tasks.v2.lib.id-utils';
import { taskService } from 'tasks.v2.provider.service.task-service';
import type { CrmItemModel } from 'tasks.v2.model.crm-items';

import { mapDtoToModel } from './mappers';
import type { CrmItemDto } from './types';

export const crmService = new class
{
	#confirmedIds: Map<string, Set<string>> = new Map();

	async list(id: number | string, crmItemIds: string[]): Promise<void>
	{
		this.#forgetUnlinked(id, crmItemIds);

		if (crmItemIds.length === 0)
		{
			return;
		}

		const data = await (idUtils.isTemplate(id) ? this.#listTemplate(id, crmItemIds) : this.#listTask(id, crmItemIds));

		const crmItems = data.map((dto: CrmItemDto): CrmItemModel => mapDtoToModel(dto));

		const returnedIds = new Set(data.map((dto: CrmItemDto): string => dto.id));
		const confirmedIds = this.#confirmedIdsOf(id);
		returnedIds.forEach((crmItemId: string) => confirmedIds.add(crmItemId));

		const actualIds = crmItemIds.filter((it) => returnedIds.has(it) || this.#isAwaitingSave(id, it));
		if (actualIds.length !== crmItemIds.length)
		{
			taskService.updateStoreTask(id, { crmItemIds: actualIds });
		}

		await Core.getStore().dispatch(`${Model.CrmItems}/upsertMany`, crmItems);
	}

	/**
	 * The dialog puts a freshly picked item into the store before its save request reaches
	 * the server, so the server legitimately does not know it yet: its absence from the answer
	 * says nothing about the item. An item the server has confirmed at least once is different —
	 * gone from the answer means gone from the task. Confirmation belongs to the link between
	 * the item and this task or template: the same item picked in a neighbouring card is still
	 * unknown to the server here.
	 */
	#isAwaitingSave(id: number | string, crmItemId: string): boolean
	{
		return !this.#confirmedIdsOf(id).has(crmItemId) && this.#isCached(crmItemId);
	}

	/**
	 * An item unlinked from the card loses its confirmation: picked again before the save
	 * request reaches the server, it is a fresh pick once more, not an item the server dropped.
	 */
	#forgetUnlinked(id: number | string, crmItemIds: string[]): void
	{
		const confirmedIds = this.#confirmedIdsOf(id);

		confirmedIds.forEach((crmItemId: string) => {
			if (!crmItemIds.includes(crmItemId))
			{
				confirmedIds.delete(crmItemId);
			}
		});
	}

	// the same card reaches the service both as 1001 and as '1001', and one card owns one ledger
	#confirmedIdsOf(id: number | string): Set<string>
	{
		const key = String(id);
		const confirmedIds = this.#confirmedIds.get(key) ?? new Set();
		this.#confirmedIds.set(key, confirmedIds);

		return confirmedIds;
	}

	#isCached(crmItemId: string): boolean
	{
		return Boolean(Core.getStore().getters[`${Model.CrmItems}/getById`](crmItemId));
	}

	#listTask(id: number, crmItemIds: string[]): Promise<CrmItemDto[]>
	{
		return apiClient.post(Endpoint.TaskCrmItemList, { task: { id, crmItemIds } });
	}

	#listTemplate(id: number, crmItemIds: string[]): Promise<CrmItemDto[]>
	{
		return apiClient.post('Template.CRM.Item.list', { template: { id: idUtils.unbox(id), crmItemIds } });
	}
}();
