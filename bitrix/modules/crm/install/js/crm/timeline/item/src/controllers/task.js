import { Base } from './base';
import ConfigurableItem from '../configurable-item';
import type { ActionParams } from './base';
import { ajax, Event, Loc, Page, Tag, Text, Type } from 'main.core';
import { UI } from 'ui.notification';
import { confirm } from 'crm.timeline.dialog';
import 'main.sidepanel';
import 'crm_common';

export class Task extends Base
{
	#linkWrapper: ?HTMLElement = null;
	#linkHandler: ?Function = null;
	#trackedSliders = new WeakSet();
	#closeChecks = new Map();

	static isItemSupported(item: ConfigurableItem): boolean
	{
		return (
			item.getType() === 'Activity:TasksTask'
			|| item.getType() === 'TasksTaskCreation'
			|| item.getType() === 'TasksTaskModification'
			|| item.getType() === 'Activity:TasksTaskComment'
		);
	}

	onAfterItemLayout(item: ConfigurableItem): void
	{
		this.onBeforeItemClearLayout(item);
		this.#linkWrapper = item.getWrapper();
		this.#linkHandler = (event) => this.#trackTitleSlider(item, event);
		Event.bind(this.#linkWrapper, 'click', this.#linkHandler);
	}

	onBeforeItemClearLayout(): void
	{
		if (this.#linkWrapper && this.#linkHandler)
		{
			Event.unbind(this.#linkWrapper, 'click', this.#linkHandler);
		}
		this.#linkWrapper = null;
		this.#linkHandler = null;
	}

	#trackTitleSlider(item: ConfigurableItem, event: MouseEvent): void
	{
		if (!event.defaultPrevented || event.button !== 0
			|| event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
			|| !Type.isElementNode(event.target))
		{
			return;
		}

		const layout = item.getLayout().asPlainObject();
		const titleAction = layout?.body?.blocks?.Title?.properties?.contentBlock?.properties?.action;
		const openAction = layout?.footer?.buttons?.Open?.action;
		const taskId = openAction?.actionParams?.taskId;
		const path = titleAction?.value;
		if (titleAction?.type !== 'redirect' || !Type.isStringFilled(path)
			|| openAction?.type !== 'jsEvent' || openAction.value !== 'Task:View'
			|| Number(path.match(/\/tasks\/task\/(?:view|edit)\/([1-9]\d*)\//)?.[1]) !== Number(taskId))
		{
			return;
		}

		const link = event.target.closest('a');
		if (!link || !this.#linkWrapper.contains(link) || link.getAttribute('href') !== path
			|| (link.getAttribute('target') && link.getAttribute('target') !== '_self'))
		{
			return;
		}

		// SidePanel autobinding opens the slider in the document capture phase.
		const slider = BX.SidePanel.Instance.getSlider(path);
		const check = this.#getCloseHandler(item, taskId);
		if (!slider?.isOpen() || !check || this.#trackedSliders.has(slider))
		{
			return;
		}

		this.#trackedSliders.add(slider);
		Page.getRootWindow().BX.Event.EventEmitter.subscribeOnce(slider, 'SidePanel.Slider:onCloseComplete', () => {
			this.#trackedSliders.delete(slider);
			void check();
		});
	}

	onItemAction(item: ConfigurableItem, actionParams: ActionParams): void
	{
		const { action, actionType, actionData, animationCallbacks } = actionParams;
		if (!actionData)
		{
			return;
		}

		const taskId = actionData.taskId ?? null;
		if (!taskId)
		{
			return;
		}

		if (actionType !== 'jsEvent')
		{
			return;
		}

		switch (action)
		{
			case 'Task:Ping':
				this.ping(actionData);
				break;

			case 'Task:ChangeDeadline':
				this.changeDeadline(item, actionData);
				break;

			case 'Task:View':
				this.view(actionData, item);
				break;

			case 'Task:Edit':
				this.edit(actionData, item);
				break

			case 'Task:Delete':
				this.delete(item, actionData);
				break;

			case 'Task:ResultView':
				this.viewResult(actionData);
				break;
		}
	}

	ping(actionData): void
	{
		if (!actionData.taskId)
		{
			return;
		}

		ajax.runAction('tasks.task.ping', {
				data: {
					taskId: actionData.taskId,
				},
			},
		).then((response) => {
			if (response.status === 'success')
			{
				UI.Notification.Center.notify({
					content: Loc.getMessage('CRM_TIMELINE_ITEM_TASK_PING_SENT'),
					autoHideDelay: 3000,
				});
			}
		});
	}

	changeDeadline(item: ConfigurableItem, actionData): void
	{
		if (!actionData.taskId || !actionData.value)
		{
			return;
		}

		ajax.runAction('tasks.task.update', {
				data: {
					taskId: actionData.taskId,
					fields: {
						DEADLINE: (new Date(actionData.valueTs * 1000)).toISOString(),
					},
					params: {
						skipTimeZoneOffset: 'DEADLINE',
					}
				},
			},
		).catch(response => {
			const errors = response.errors ??  null;
			if (errors.length > 0)
			{
				UI.Notification.Center.notify({
					content: errors[0].message,
					autoHideDelay: 3000,
				});
				item.forceRefreshLayout();
			}
		});
	}

	view(actionData, item: ?ConfigurableItem = null): void
	{
		if (!actionData.path)
		{
			return;
		}

		const onCloseComplete = this.#getCloseHandler(item, actionData.taskId);
		BX.SidePanel.Instance.open(actionData.path, {
			cacheable: false,
			...(onCloseComplete ? { events: { onCloseComplete } } : {}),
		});
	}

	edit(actionData, item: ?ConfigurableItem = null): void
	{
		this.view(actionData, item);
	}

	#getCloseHandler(item: ?ConfigurableItem, taskId): ?Function
	{
		if (!item || item.getType() !== 'Activity:TasksTask' || !item.isScheduled()
			|| !Type.isInteger(Number(taskId)) || Number(taskId) <= 0)
		{
			return null;
		}

		const activityId = item.getId();
		const ownerTypeId = item.getOwnerTypeId();
		const ownerId = item.getOwnerId();
		if (!Type.isString(activityId) || !/^ACTIVITY_[1-9]\d*$/.test(activityId)
			|| !Type.isInteger(ownerTypeId) || !BX.CrmEntityType.isDefined(ownerTypeId)
			|| !Type.isInteger(ownerId) || ownerId <= 0)
		{
			return null;
		}

		const rootWindow = Page.getRootWindow();
		const rootBx = rootWindow.BX;
		const notify = this.#getOwnerUpdateHandler(ownerTypeId, ownerId);
		if (!Type.isFunction(rootBx?.ajax?.runAction) || !notify)
		{
			return null;
		}

		const load = rootBx.ajax.runAction.bind(rootBx.ajax);
		const retryDelays = [250, 500, 1000, 2000, 4000];
		let attempt = 0;
		let checked = false;
		let cancelled = false;
		let timer = null;
		let taskSynchronizationRequired = null;
		this.#closeChecks.get(activityId)?.();
		const cleanup = () => {
			cancelled = true;
			rootWindow.clearTimeout(timer);
			if (this.#closeChecks.get(activityId) === cleanup)
			{
				this.#closeChecks.delete(activityId);
			}
		};

		const scheduleRetry = (shouldRetry) => {
			if (cancelled || !shouldRetry || attempt >= retryDelays.length)
			{
				cleanup();

				return null;
			}

			timer = rootWindow.setTimeout(check, retryDelays[attempt++]);

			return null;
		};

		const checkTask = () => {
			if (taskSynchronizationRequired !== null)
			{
				return scheduleRetry(taskSynchronizationRequired);
			}

			return load('tasks.task.list', {
				data: {
					filter: { ID: Number(taskId) },
					select: ['ID', 'STATUS'],
					__calculateTotalCount: false,
				},
			}).then((response) => {
				taskSynchronizationRequired = this.#requiresTaskSynchronization(response, taskId);

				return scheduleRetry(taskSynchronizationRequired);
			});
		};

		const check = () => {
			return load('crm.timeline.item.load', {
				data: { ownerTypeId, ownerId, activityIds: [activityId] },
			}).then((response) => {
				if (cancelled || response?.status !== 'success'
					|| (response.errors && (!rootBx.Type.isArray(response.errors) || response.errors.length > 0))
					|| (!rootBx.Type.isArray(response.data) && !rootBx.Type.isPlainObject(response.data)))
				{
					cleanup();

					return null;
				}

				const itemIdPattern = /^(ACTIVITY|WAIT)_[1-9]\d*$/;
				const items = Object.entries(response.data);
				if (items.some(([id, entry]) => !rootBx.Type.isPlainObject(entry)
					|| (!itemIdPattern.test(id) && (!rootBx.Type.isString(entry.id) || !itemIdPattern.test(entry.id)))))
				{
					cleanup();

					return null;
				}

				if (items.some(([id, entry]) => id === activityId || entry.id === activityId))
				{
					return checkTask();
				}

				notify();
				cleanup();

				return null;
			}).catch(cleanup);
		};

		return () => {
			if (checked || cancelled)
			{
				return null;
			}
			checked = true;
			this.#closeChecks.set(activityId, cleanup);

			return check();
		};
	}

	#requiresTaskSynchronization(response, taskId): boolean
	{
		const tasks = response?.data?.tasks;
		if (response?.status !== 'success' || !Type.isArray(tasks)
			|| (response.errors && (!Type.isArray(response.errors) || response.errors.length > 0)))
		{
			return false;
		}

		return tasks.length === 0 || (tasks.length === 1
			&& Number(tasks[0]?.id) === Number(taskId) && [4, 5].includes(Number(tasks[0]?.status)));
	}

	#getOwnerUpdateHandler(ownerTypeId: number, ownerId: number): ?Function
	{
		if (!Type.isInteger(ownerTypeId) || !BX.CrmEntityType.isDefined(ownerTypeId)
			|| !Type.isInteger(ownerId) || ownerId <= 0)
		{
			return null;
		}

		const rootWindow = Page.getRootWindow();
		const rootBx = rootWindow.BX;
		const entityEvent = rootBx?.Crm?.EntityEvent;
		if (!Type.isFunction(entityEvent?.fireUpdate) || !Type.isFunction(rootBx?.localStorage?.get)
			|| !Type.isFunction(rootBx?.onCustomEvent))
		{
			return null;
		}

		const eventName = entityEvent.names.update;
		const updateSource = entityEvent.updateSources.activity;
		const sliderUrl = BX.SidePanel?.Instance?.getSliderByWindow?.(window)?.getUrl();

		return () => {
			const currentUpdate = rootBx.localStorage.get(eventName);
			entityEvent.fireUpdate(ownerTypeId, ownerId, '', {
				updateSource,
				...(sliderUrl ? { sliderUrl } : {}),
			});
			const update = rootBx.localStorage.get(eventName);
			if (rootBx.Type.isPlainObject(update) && update.notificationId
				&& update.notificationId !== currentUpdate?.notificationId)
			{
				const localUpdate = { ...update };
				if (sliderUrl && !rootBx.SidePanel?.Instance?.getSlider(sliderUrl))
				{
					delete localUpdate.sliderUrl;
				}
				rootBx.onCustomEvent(rootWindow, 'onLocalStorageSet', [{
					key: eventName, value: localUpdate, oldValue: currentUpdate,
				}]);
			}
		};
	}

	delete(item: ConfigurableItem, actionData: Object): void
	{
		if (!actionData.taskId)
		{
			return;
		}

		const entityTypeName = this.#getEntityTypeName(item);
		const notify = this.#getOwnerUpdateHandler(item.getOwnerTypeId(), item.getOwnerId());
		const rootBx = Page.getRootWindow().BX;
		const taskAjax = Type.isFunction(rootBx?.ajax?.runAction) ? rootBx.ajax : ajax;

		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dialogs
		confirm({
			content: Tag.render`<div>${Text.encode(Loc.getMessage('CRM_TIMELINE_ITEM_TASK_CONFIRM_DELETE'))}</div>`,
			preset: 'YES_NO',
			destructive: true,
			onConfirm: () => {
				return taskAjax.runAction('tasks.V2.Task.delete', {
						json: {
							taskId: actionData.taskId,
						},
						analytics: {
							tool: 'tasks',
							category: 'task_operations',
							event: 'task_delete',
							type: 'task',
							c_section: 'crm',
							c_sub_section: entityTypeName,
							c_element: 'context_menu',
						},
					},
				)
					.then((response) => {
						if (response?.status === 'success'
							&& (!response.errors || (Type.isArray(response.errors) && response.errors.length === 0)))
						{
							try
							{
								notify?.();
							}
							catch (error)
							{
								console.error(error);
							}
						}

						return response;
					})
				.catch((error) => {
					UI.Notification.Center.notify({
						content: error?.errors?.[0]?.message ?? 'Error',
						autoHideDelay: 3000,
					});

					throw error;
				});
			},
		});
	}

	#getEntityTypeName(item: ConfigurableItem): ?string
	{
		const ownerTypeId = item.getOwnerTypeId();
		if (!ownerTypeId)
		{
			return null;
		}

		const entityTypeName = BX.CrmEntityType.resolveName(ownerTypeId);
		if (!entityTypeName)
		{
			return null;
		}

		return entityTypeName.toLowerCase();
	}

	viewResult(actionData): void
	{
		if (!actionData.taskId)
		{
			return;
		}

		if (!actionData.path)
		{
			return;
		}

		ajax.runAction('tasks.task.result.getLast', {
				data: {
					taskId: actionData.taskId,
				},
			},
		).then((response) => {
			if (response.status === 'success')
			{
				const resultId = response.data.result;
				BX.SidePanel.Instance.open(actionData.path + '?RID=' + resultId, {
					cacheable: false,
				})
			}
		});
	}
}
