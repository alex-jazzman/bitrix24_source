import { ajax as Ajax, Type } from 'main.core';
import { UI } from 'ui.notification';

import type ConfigurableItem from '../configurable-item';

export type ActionParams =
{
	action: String,
	actionType: String,
	actionData: ?Object,
	response: ?Object,
	animationCallbacks: ?ActionAnimationCallbacks,
	confirmationText: ?String,
};

export type ActionAnimationCallbacks =
{
	onStart: ?Function,
	onStop: ?Function,
};

export type ScheduleActionOptions =
{
	activateClient?: boolean,
};

export class Base
{
	getDeleteActionMethod(): string
	{
		return '';
	}

	getDeleteActionCfg(recordId: Number, ownerTypeId: Number, ownerId: Number): Object
	{
		return {
			data: {
				recordId,
				ownerTypeId,
				ownerId,
			},
		};
	}

	onInitialize(item: ConfigurableItem): void
	{}

	onItemAction(item: ConfigurableItem, actionParams: ActionParams): void
	{}

	getContentBlockComponents(item: ConfigurableItem): Object
	{
		return {};
	}

	/**
	 * May change the copy of the item layout the card shows, on the first render and on every refresh.
	 * The layout of the item itself stays as the server sent it.
	 */
	prepareLayout(item: ConfigurableItem, layout: Object): void
	{}

	onAfterItemRefreshLayout(item: ConfigurableItem): void
	{}

	onAfterItemLayout(item: ConfigurableItem, options): void
	{}

	onAfterDeleteAction(recordId: Number, ownerTypeId: Number, ownerId: Number): void
	{}

	/**
	 * Will be executed before item node deleted from DOM
	 * @param item
	 */
	onBeforeItemClearLayout(item: ConfigurableItem): void
	{}

	/**
	 * Delete timeline record action
	 *
	 * @param recordId Timeline record ID
	 * @param ownerTypeId Owner type ID
	 * @param ownerId Owner type ID
	 * @param animationCallbacks
	 *
	 * @returns {Promise}
	 *
	 * @protected
	 */
	runDeleteAction(recordId: Number, ownerTypeId: Number, ownerId: Number, animationCallbacks: ?Object): Promise
	{
		if (animationCallbacks?.onStart)
		{
			animationCallbacks.onStart();
		}

		return Ajax.runAction(
			this.getDeleteActionMethod(),
			this.getDeleteActionCfg(recordId, ownerTypeId, ownerId),
		).then(() => {
			this.onAfterDeleteAction(recordId, ownerTypeId, ownerId);

			if (animationCallbacks?.onStop)
			{
				animationCallbacks.onStop();
			}

			return true;
		}, (response) => {
			UI.Notification.Center.notify({
				content: response.errors[0].message,
				autoHideDelay: 5000,
			});

			if (animationCallbacks?.onStop)
			{
				animationCallbacks.onStop();
			}

			return true;
		});
	}

	/**
	 * Schedule TODO activity action
	 *
	 * @param activityId Activity ID
	 * @param scheduleDate Date to use in editor
	 * @param description Default description to use in editor
	 * @param options Additional editor options
	 *
	 * @protected
	 */
	runScheduleAction(
		activityId: Number,
		scheduleDate: String,
		description: String = '',
		options: ScheduleActionOptions = {},
	): void
	{
		const menuBar = BX.Crm?.Timeline?.MenuBar?.getDefault();
		if (menuBar)
		{
			menuBar.setActiveItemById('todo');
			menuBar.scrollIntoView();

			setTimeout(() => {
				const todoEditor = menuBar.getItemById('todo');

				todoEditor.focus();
				todoEditor.setParentActivityId(activityId);
				todoEditor.setDeadLine(scheduleDate);
				if (options.activateClient === true)
				{
					todoEditor.activateClientBlock();
				}

				if (Type.isStringFilled(description))
				{
					todoEditor.setDescription(description);
					todoEditor.focus();
				}
			}, 250);
		}
	}

	static isItemSupported(item: ConfigurableItem): boolean
	{
		return false;
	}
}
