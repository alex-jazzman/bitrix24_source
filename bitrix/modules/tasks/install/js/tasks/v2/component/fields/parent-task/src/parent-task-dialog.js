import { Dom, Loc, Runtime } from 'main.core';

import { Core } from 'tasks.v2.core';
import { Endpoint, EntitySelectorEntity, GroupType, Model, RelationKind, TaskField } from 'tasks.v2.const';
import { analytics, type AnalyticsContext } from 'tasks.v2.lib.analytics';
import { EntitySelectorDialog, type ItemId } from 'tasks.v2.lib.entity-selector-dialog';
import { relationError } from 'tasks.v2.lib.relation-error';
import { idUtils, type TaskId } from 'tasks.v2.lib.id-utils';
import { subTasksService } from 'tasks.v2.provider.service.relation-service';
import { taskService } from 'tasks.v2.provider.service.task-service';

import emptyStateImageUrl from './images/empty-state.webp';

type Params = {
	targetNode: HTMLElement,
	taskId: TaskId,
	withTemplates: boolean,
	onClose: Function,
	analyticsContext?: AnalyticsContext,
};

const dialogs: { [taskId: TaskId]: EntitySelectorDialog } = {};

export const parentTaskDialog = new class
{
	#taskId: TaskId;
	#withTemplates: boolean;
	#onClose: Function;
	#templateEntity: Object;
	#analyticsContext: AnalyticsContext | null;

	show(params: Params): void
	{
		this.#taskId = params.taskId;
		this.#withTemplates = params.withTemplates ?? true;
		this.#onClose = params.onClose;
		this.#analyticsContext = params.analyticsContext ?? null;

		this.#dialog.selectItemsByIds(this.#items);
		this.#dialog.showTo(params.targetNode);

		this.#updateTemplatesVisibility();
	}

	get #dialog(): EntitySelectorDialog
	{
		dialogs[this.#taskId] ??= this.#createDialog();

		return dialogs[this.#taskId];
	}

	#createDialog(): EntitySelectorDialog
	{
		const onItemChange = Runtime.debounce(this.#onItemChange, 10, this);

		return new EntitySelectorDialog({
			context: 'tasks-card',
			multiple: false,
			hideOnDeselect: true,
			enableSearch: true,
			width: 500,
			entities: [
				{
					id: EntitySelectorEntity.Task,
					options: {
						withTab: true,
						groupId: taskService.getStoreTask(this.#taskId)?.groupId,
						excludeIds: [this.#taskId],
						selectorKind: RelationKind.Parent,
					},
				},
				this.#isTemplate && {
					id: EntitySelectorEntity.Template,
					options: {
						withTab: true,
						withFooter: false,
					},
				},
			].filter((it) => it),
			preselectedItems: this.#items,
			recentTabOptions: {
				stubOptions: {
					title: Loc.getMessage('TASKS_V2_PARENT_TASK_DIALOG_EMPTY_TITLE'),
					subtitle: Loc.getMessage('TASKS_V2_PARENT_TASK_DIALOG_EMPTY_SUBTITLE'),
					icon: emptyStateImageUrl,
					iconOpacity: 100,
				},
			},
			events: {
				onLoad: this.#updateTemplatesVisibility,
				'Item:onSelect': onItemChange,
				'Item:onDeselect': onItemChange,
			},
			popupOptions: {
				events: {
					onClose: (): void => {
						this.#onClose?.();
					},
				},
			},
		});
	}

	async #onItemChange(): void
	{
		const item = this.#dialog.getSelectedItems()[0];
		const isTemplate = item?.getEntityId() === EntitySelectorEntity.Template;
		const selectedTaskId = isTemplate ? idUtils.boxTemplate(item.getId()) : (item?.getId() ?? 0);

		const { error, result } = await subTasksService.setParent(this.#taskId, selectedTaskId);

		if (error)
		{
			void relationError.setTaskId(this.#taskId).showError(error, TaskField.Parent);
		}

		// Only linking is an event: dropping the parent is not reported.
		if (selectedTaskId)
		{
			// A template parent is saved through Template.update, so its rejection lives in the save result.
			const isConfirmed = taskService.isUpdateConfirmed(this.#taskId, result, Endpoint.TemplateUpdate);

			this.#sendAnalytics(!error && isConfirmed);
		}
	}

	#sendAnalytics(isSuccess: boolean): void
	{
		const context = this.#analyticsContext;

		if (!context)
		{
			return;
		}

		const task = taskService.getStoreTask(this.#taskId);
		const group = Core.getStore().getters[`${Model.Groups}/getById`](task?.groupId);

		analytics.sendParentLinked(context.params, {
			cardType: context.cardType,
			embedded: context.embedded,
			isSuccess,
			taskId: this.#taskId,
			viewersCount: task?.auditorsIds?.length ?? 0,
			coexecutorsCount: task?.accomplicesIds?.length ?? 0,
			collabId: group?.type === GroupType.Collab ? group.id : null,
		});
	}

	#updateTemplatesVisibility = (): void => {
		if (!this.#isTemplate || !this.#dialog.isLoaded())
		{
			return;
		}

		if (!this.#withTemplates)
		{
			if (this.#templateEntity)
			{
				return;
			}

			const items = this.#dialog.getEntityItems(EntitySelectorEntity.Template);
			const tab = this.#dialog.getTab(EntitySelectorEntity.Template);

			this.#templateEntity = { items, tab };

			items.forEach((it) => it.setHidden(true));

			Dom.addClass(tab.getLabelContainer(), 'ui-selector-tab-label-hidden');
			if (tab.isSelected())
			{
				this.#dialog.selectFirstTab();
			}
		}
		else if (this.#templateEntity)
		{
			const { items, tab } = this.#templateEntity;

			items.forEach((it) => it.setHidden(false));

			Dom.removeClass(tab.getLabelContainer(), 'ui-selector-tab-label-hidden');

			this.#templateEntity = null;
		}
	};

	get #items(): ItemId[]
	{
		const parentId = taskService.getStoreTask(this.#taskId).parentId;
		const templateId = idUtils.unbox(parentId);
		const isTemplate = idUtils.isTemplate(parentId);
		const itemId = isTemplate ? [EntitySelectorEntity.Template, templateId] : [EntitySelectorEntity.Task, parentId];

		return parentId ? [itemId] : [];
	}

	get #isTemplate(): boolean
	{
		return idUtils.isTemplate(this.#taskId);
	}
}();
