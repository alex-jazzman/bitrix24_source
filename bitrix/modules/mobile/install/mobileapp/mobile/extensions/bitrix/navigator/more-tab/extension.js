/**
 * @module navigator/more-tab
 */
jn.define('navigator/more-tab', (require, exports, module) => {
	const { BaseNavigator } = require('navigator/base');
	const { NOTIFICATION_EVENTS, SUBSCRIPTION_EVENTS } = require('navigator/more-tab/meta');
	const { EntityReady } = require('entity-ready');
	const { AnalyticsEvent } = require('analytics');
	const { requireLazy } = require('require-lazy');

	let TASKS_ROOT_COMPONENT_NAME = null;
	let TASKS_TABS_NAVIGATOR = null;
	let TASKS_NOTIFICATION_EVENTS = null;
	try
	{
		TASKS_ROOT_COMPONENT_NAME = require('tasks/navigator/meta').TASKS_ROOT_COMPONENT_NAME;
		TASKS_TABS_NAVIGATOR = require('tasks/navigator/meta').TASKS_TABS_NAVIGATOR;
		TASKS_NOTIFICATION_EVENTS = require('tasks/navigator/meta').NOTIFICATION_EVENTS;
	}
	catch (e)
	{
		console.warn(e);
	}

	/**
	 * @class MoreTabNavigator
	 */
	class MoreTabNavigator extends BaseNavigator
	{
		subscribeToEvents(MoreTabMenu)
		{
			this.subscribeToTaskNotification(MoreTabMenu);
			this.subscribeToTaskCreateNotification(MoreTabMenu);
			this.subscribeToCrmNotification(MoreTabMenu);
			this.subscribeToInviteNotification();
			this.subscribeToOpenTasksTabs(MoreTabMenu);
			this.subscribeToCalenderNotification(MoreTabMenu);
		}

		unsubscribeFromEvents()
		{
			BX.removeCustomEvent(NOTIFICATION_EVENTS.TASKS, this.onTaskNotification.bind(this));
			BX.removeCustomEvent(NOTIFICATION_EVENTS.CRM, this.onCrmNotification.bind(this));
			BX.removeCustomEvent(NOTIFICATION_EVENTS.INVITE, this.onInviteNotification.bind(this));
			BX.removeCustomEvent(NOTIFICATION_EVENTS.CALENDAR, this.onCalenderNotification.bind(this));

			if (this.taskCreateHandler)
			{
				BX.removeCustomEvent(NOTIFICATION_EVENTS.TASK_CREATE_FROM_MORE, this.taskCreateHandler);
			}

			if (TASKS_TABS_NAVIGATOR)
			{
				BX.removeCustomEvent(TASKS_TABS_NAVIGATOR.makeActive, this.openTaskTab.bind(this));
			}
		}

		subscribeToCalenderNotification()
		{
			BX.addCustomEvent(NOTIFICATION_EVENTS.CALENDAR, this.onCalenderNotification.bind(this));
			this.onSubscribeToPushNotification(SUBSCRIPTION_EVENTS.CALENDAR);
		}

		onCalenderNotification(MoreTabMenu)
		{}

		subscribeToTaskNotification(MoreTabMenu)
		{
			BX.addCustomEvent(NOTIFICATION_EVENTS.TASKS, this.onTaskNotification.bind(this, MoreTabMenu));
			this.onSubscribeToPushNotification(SUBSCRIPTION_EVENTS.TASKS);
		}

		subscribeToOpenTasksTabs(MoreTabMenu)
		{
			if (TASKS_TABS_NAVIGATOR)
			{
				BX.addCustomEvent(TASKS_TABS_NAVIGATOR.makeActive, (data) => {
					this.openTaskTab.bind(this, MoreTabMenu)(data);
				});
			}
		}

		async openTaskTab(MoreTabMenu, tabId)
		{
			const taskMenuItem = MoreTabMenu.getItemById('tasks_tabs');
			if (taskMenuItem && TASKS_ROOT_COMPONENT_NAME && TASKS_TABS_NAVIGATOR)
			{
				if (!this.isActiveTab())
				{
					this.makeTabActive();
				}

				MoreTabMenu.triggerItemOnClick(taskMenuItem);
				await EntityReady.wait(TASKS_ROOT_COMPONENT_NAME);
				BX.postComponentEvent(TASKS_TABS_NAVIGATOR.makeTabActive, [tabId]);
			}
			else
			{
				console.error('Task menu item not found');
			}
		}

		onTaskNotification(MoreTabMenu)
		{
			if (!this.isActiveTab())
			{
				this.makeTabActive();
			}

			const taskMenuItem = MoreTabMenu.getItemById('tasks_tabs');
			if (taskMenuItem)
			{
				MoreTabMenu.triggerItemOnClick(taskMenuItem);
			}
			else
			{
				console.error('Task menu item not found');
			}
		}

		subscribeToTaskCreateNotification(MoreTabMenu)
		{
			// the same reference has to reach the unsubscribe, and `bind` makes a new function
			// on every call - the docblock of `boundHandler` in `navigator/base` tells the story
			this.taskCreateHandler ??= this.onTaskCreateNotification.bind(this, MoreTabMenu);

			BX.addCustomEvent(NOTIFICATION_EVENTS.TASK_CREATE_FROM_MORE, this.taskCreateHandler);
			this.onSubscribeToPushNotification(SUBSCRIPTION_EVENTS.TASK_CREATE_FROM_MORE);
		}

		/**
		 * A tap on the push that calls the user to create a task, arriving here because the tab
		 * of tasks is not in the bottom panel at all: there is no navigator of that tab to
		 * answer, and the section lives in this menu.
		 *
		 * The tab of the menu was already raised by the push handler. What is left is to open
		 * the section and hand the tap on to the tasks tab once its root component announces
		 * itself - that tab is a ui context and opens the form.
		 *
		 * @return {Promise<void>}
		 */
		async onTaskCreateNotification(MoreTabMenu, message)
		{
			const taskMenuItem = MoreTabMenu.getItemById('tasks_tabs');
			if (!taskMenuItem || !TASKS_ROOT_COMPONENT_NAME || !TASKS_NOTIFICATION_EVENTS)
			{
				console.error('Task menu item not found');

				return;
			}

			if (!this.isActiveTab())
			{
				this.makeTabActive();
			}

			MoreTabMenu.triggerItemOnClick(taskMenuItem);
			await EntityReady.wait(TASKS_ROOT_COMPONENT_NAME);

			BX.postComponentEvent(TASKS_NOTIFICATION_EVENTS.TASK_CREATE, [message]);
		}

		subscribeToCrmNotification(MoreTabMenu)
		{
			BX.addCustomEvent(NOTIFICATION_EVENTS.CRM, this.onCrmNotification.bind(this, MoreTabMenu));
			this.onSubscribeToPushNotification(SUBSCRIPTION_EVENTS.CRM);
		}

		onCrmNotification(MoreTabMenu)
		{
			if (!this.isActiveTab())
			{
				this.makeTabActive();
			}

			const crmMenuItem = MoreTabMenu.getItemById('crm_tabs');
			if (crmMenuItem)
			{
				MoreTabMenu.triggerItemOnClick(crmMenuItem);
			}
			else
			{
				console.error('CRM menu item not found');
			}
		}

		subscribeToInviteNotification()
		{
			BX.addCustomEvent(NOTIFICATION_EVENTS.INVITE, this.onInviteNotification.bind(this));

			this.onSubscribeToPushNotification(SUBSCRIPTION_EVENTS.INVITE);
		}

		async onInviteNotification()
		{
			const { openIntranetInviteWidget } = await requireLazy('intranet:invite-opener-new') || {};
			if (openIntranetInviteWidget)
			{
				void this.makeTabActive();

				openIntranetInviteWidget({
					analytics: new AnalyticsEvent().setSection('marketing_push'),
				});
			}
			else
			{
				console.error('Invite opener not found');
			}
		}
	}

	module.exports = {
		MoreTabNavigator,
	};
});
