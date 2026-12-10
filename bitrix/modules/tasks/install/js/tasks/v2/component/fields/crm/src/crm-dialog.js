import { Extension } from 'main.core';

import { Core } from 'tasks.v2.core';
import { Endpoint, EntitySelectorEntity, GroupType, Model } from 'tasks.v2.const';
import { analytics, type AnalyticsContext } from 'tasks.v2.lib.analytics';
import { idUtils, type TaskId } from 'tasks.v2.lib.id-utils';
import { CrmMappers } from 'tasks.v2.provider.service.crm-service';
import { taskService } from 'tasks.v2.provider.service.task-service';
import { EntitySelectorDialog, type Item, type ItemId } from 'tasks.v2.lib.entity-selector-dialog';
import type { CrmItemModel } from 'tasks.v2.model.crm-items';

type Params = {
	targetNode: HTMLElement,
	taskId: TaskId,
	onClose: Function,
	onUpdate?: Function,
	analyticsContext?: AnalyticsContext,
};

const dialogs: { [taskId: TaskId]: EntitySelectorDialog } = {};

export const crmDialog = new class
{
	#taskId: TaskId;
	#onClose: Function | null;
	#onUpdate: Function | null;
	#analyticsContext: AnalyticsContext | null;

	fillDialog(taskId: TaskId): void
	{
		this.#taskId = taskId;

		this.#syncSelectedItems();
	}

	show(params: Params): void
	{
		this.#taskId = params.taskId;
		this.#onClose = params.onClose;
		this.#onUpdate = params.onUpdate;
		this.#analyticsContext = params.analyticsContext ?? null;

		this.#syncSelectedItems();
		this.#dialog.showTo(params.targetNode);
	}

	get #dialog(): EntitySelectorDialog
	{
		dialogs[this.#taskId] ??= this.#createDialog();

		return dialogs[this.#taskId];
	}

	#createDialog(): EntitySelectorDialog
	{
		const { crmIntegration } = Extension.getSettings('tasks.v2.component.fields.crm');
		const settings = idUtils.isTemplate(this.#taskId) ? crmIntegration?.template : crmIntegration?.task;

		const dynamicTypeIds = Object.entries(settings ?? {})
			.filter(([entityId, enabled]) => enabled === 'Y' && entityId.startsWith('DYNAMIC_'))
			.map(([entityId]) => Number(entityId.slice(8)))
		;

		return new EntitySelectorDialog({
			context: 'tasks-card',
			enableSearch: true,
			entities: [
				EntitySelectorEntity.Deal,
				EntitySelectorEntity.Contact,
				EntitySelectorEntity.Company,
				EntitySelectorEntity.Lead,
				EntitySelectorEntity.SmartInvoice,
				EntitySelectorEntity.DynamicMultiple,
			].map((entityId: string) => ({
				id: entityId,
				dynamicLoad: true,
				dynamicSearch: true,
				options: {
					dynamicTypeIds,
					showTab: true,
					allowAllCategories: true,
				},
				dynamicSearchMatchMode: 'all',
			})),
			preselectedItems: this.#items,
			events: {
				onLoad: (): void => {
					this.#syncSelectedItems();
					void this.#fillStore();
				},
			},
			popupOptions: {
				events: {
					onClose: this.#handleClose,
				},
			},
		});
	}

	#handleClose = async (): Promise<void> => {
		try
		{
			if (!this.#dialog.isLoaded())
			{
				return;
			}

			const taskId = this.#taskId;
			const idsBefore = this.#ids;

			const items = await this.#fillStore();

			const crmItemIds = items.map(({ id }) => id);
			const updatePromise = taskService.update(taskId, { crmItemIds });

			if (this.#hasNewItems(idsBefore, crmItemIds))
			{
				const analyticsContext = this.#analyticsContext;

				// The crm items go through their own endpoint, so the errors of Task.update never
				// describe this call; a rejected promise is an error of the same action.
				void updatePromise
					.then((result: Object) => {
						this.#sendAnalytics(
							analyticsContext,
							taskId,
							taskService.isUpdateConfirmed(taskId, result, Endpoint.TaskCrmItemAdd),
						);
					})
					.catch(() => {
						this.#sendAnalytics(analyticsContext, taskId, false);
					});
			}

			this.#onUpdate?.();
		}
		finally
		{
			this.#onClose?.();
		}
	};

	#hasNewItems(before: string[], after: string[]): boolean
	{
		const known = new Set(before);

		return after.some((id: string) => !known.has(id));
	}

	#sendAnalytics(context: ?AnalyticsContext, taskId: TaskId, isSuccess: boolean): void
	{
		if (!context)
		{
			return;
		}

		const task = taskService.getStoreTask(taskId);
		const group = Core.getStore().getters[`${Model.Groups}/getById`](task?.groupId);

		analytics.sendCrmLink(context.params, {
			cardType: context.cardType,
			embedded: context.embedded,
			isSuccess,
			taskId,
			viewersCount: task?.auditorsIds?.length ?? 0,
			coexecutorsCount: task?.accomplicesIds?.length ?? 0,
			collabId: group?.type === GroupType.Collab ? group.id : null,
		});
	}

	#fillStore = async (): Promise<CrmItemModel[]> => {
		const crmItems = this.#dialog.getSelectedItems().map((item: Item) => this.#mapItemToModel(item));

		await Core.getStore().dispatch(`${Model.CrmItems}/upsertMany`, crmItems);

		return crmItems;
	};

	#syncSelectedItems(): void
	{
		this.#fillDialog(this.#ids);
		this.#dialog.selectItemsByIds(this.#items);
	}

	#fillDialog(ids: string[]): void
	{
		if (!this.#dialog.isLoaded())
		{
			return;
		}

		const itemIds = new Set(this.#dialog.getItems().map((it) => CrmMappers.mapId(it.getEntityId(), it.getId())));
		ids.forEach((crmItemId: string) => {
			const [entityId, id] = CrmMappers.splitId(crmItemId);

			if (itemIds.has(crmItemId))
			{
				this.#dialog.getItem([entityId, id]).select(true);

				return;
			}

			const crmItem: CrmItemModel = Core.getStore().getters[`${Model.CrmItems}/getById`](crmItemId);
			if (!crmItem)
			{
				return;
			}

			this.#dialog.addItem({
				id,
				entityId,
				title: crmItem.title,
				customData: {
					entityInfo: {
						typeNameTitle: crmItem.typeName,
						url: crmItem.link,
					},
				},
				selected: true,
				tabs: ['recents', entityId, entityId.toUpperCase()],
			});
		});
	}

	#mapItemToModel(item: Item): CrmItemModel
	{
		const entityInfo = item.getCustomData().get('entityInfo');
		const id = item.getId();

		return {
			id: CrmMappers.mapId(item.getEntityId(), item.getId()),
			entityId: Number.isInteger(id) ? id : Number(id.split(':')[1]),
			type: item.getEntityId(),
			typeName: entityInfo.typeNameTitle,
			title: item.getTitle(),
			link: entityInfo.url,
		};
	}

	get #items(): ItemId[]
	{
		return this.#ids.map((id) => CrmMappers.splitId(id));
	}

	get #ids(): string[]
	{
		return taskService.getStoreTask(this.#taskId).crmItemIds ?? [];
	}
}();
