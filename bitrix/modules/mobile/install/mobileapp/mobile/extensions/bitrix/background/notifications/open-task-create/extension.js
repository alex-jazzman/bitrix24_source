/**
 * @module background/notifications/open-task-create
 */
jn.define('background/notifications/open-task-create', (require, exports, module) => {
	const { BaseNotificationHandler } = require('background/notifications/base');
	const { campaignClickEvent } = require('background/notifications/campaign-analytics');
	const { activateTab, TAB_ACTIVATION } = require('background/notifications/tab-activation');
	const { NOTIFICATION_EVENTS, SUBSCRIPTION_EVENTS } = require('navigator/more-tab/meta');
	const { EntityReady } = require('entity-ready');

	/**
	 * Contract with the tasks module: `NOTIFICATION_EVENTS.TASK_CREATE` and
	 * `SUBSCRIPTION_EVENTS.TASK_CREATE` of `tasks:navigator/meta`. The strings are repeated
	 * here rather than read from there: the tasks module is a child of this one and may be
	 * absent from the portal, so the background bundle of the core cannot require its
	 * extensions. Both ends are pinned by their own suites.
	 */
	const NOTIFICATION_EVENT = 'PushNotifications::TasksOpenTaskCreation';
	const SUBSCRIPTION_EVENT = 'PushNotifications::SubscribeToTasksOpenTaskCreation';

	/**
	 * The tab of tasks as the application names it. The server names the same tab `task`
	 * (`PushType::TASK->value`, `mobile/.tab_config.php`), and the id handed to the application
	 * comes from `Manager::getActiveTabsData()`, where `mobile/tabs/task.php` answers `tasks`.
	 * The two ends are not the same word, and asking the bottom panel for `task` would quietly
	 * find nothing.
	 */
	const TASKS_TAB_ID = 'tasks';

	/**
	 * The More tab, which is named by the feature flag of the menu: `mobile/tabs/menu_new.php`
	 * answers `menu`, the older `mobile/tabs/menu.php` answers `more`. Both are offered and the
	 * one the bottom panel actually carries is raised.
	 */
	const MORE_TAB_IDS = ['menu', 'more'];

	/**
	 * The "create a task" step of the activation series: the tap opens the task create form
	 * rather than the task list - the push calls to create, and that is where it leads.
	 *
	 * The form is opened by the tasks tab, not here. Push handlers live in the `background`
	 * component, which has no root widget of its own, and the form is shown by
	 * `PageManager.openWidget`: a context without a root widget may not show a widget, so the
	 * native side refuses it, writes "Component can't show widget in non-ui context" to the log
	 * and settles the call. Nothing throws and nothing rejects, which leaves a retry nothing to
	 * go on - the tap is simply lost. So the tap travels to `tasks/navigator` as a component
	 * event; that navigator lives in the tasks tab, a ui context, and it opens the form.
	 *
	 * Whoever answers that event has to exist, and that is what this handler now makes sure of
	 * instead of hoping: it raises the tab itself before handing the tap over. Where the tab is
	 * not in the bottom panel at all, the tap goes to the More menu, which every preset carries.
	 *
	 * @class OpenTaskCreateNotification
	 */
	class OpenTaskCreateNotification extends BaseNotificationHandler
	{
		constructor()
		{
			super();

			this.isMoreSubscribed = false;
			this.emitMoreNotificationOnSubscribe = false;
			this.emitMoreNotificationMessage = null;

			BX.addCustomEvent(
				SUBSCRIPTION_EVENTS.TASK_CREATE_FROM_MORE,
				this.onSubscribeToMoreNotification.bind(this),
			);

			EntityReady.wait(SUBSCRIPTION_EVENTS.TASK_CREATE_FROM_MORE)
				.then(() => this.onSubscribeToMoreNotification())
				.catch(console.error)
			;
		}

		getNotificationType()
		{
			return 'MOBILE_OPEN_TASK_CREATE';
		}

		handleNotificationClick(message)
		{
			this.sendAnalytics(message);

			void this.deliverTap(message);
		}

		/**
		 * Hands the tap to whoever can open the form, having first made sure that someone is
		 * there. One tap leaves exactly one event behind: the destination is chosen by what
		 * became of the tab, so the tasks tab and the More menu never both answer.
		 *
		 * Only `ABSENT` means the tab is not in the bottom panel - the case the More menu is
		 * for. Everything else, including a build with nothing to call and a call that did not
		 * work out, keeps the way the tap went before: the event, and the wait for its
		 * subscriber if the tab has not announced itself yet.
		 *
		 * @return {Promise<void>}
		 */
		async deliverTap(message)
		{
			if (await activateTab(TASKS_TAB_ID) !== TAB_ACTIVATION.ABSENT)
			{
				this.postOrHold(message);

				return;
			}

			await activateTab(MORE_TAB_IDS);

			this.postOrHoldMore(message);
		}

		/**
		 * The three lines of the base handler, applied after the route is chosen rather than at
		 * the moment of the tap. The fields are the ones the base replays from, so a tap held
		 * here goes out on the announcement exactly as it did before.
		 */
		postOrHold(message)
		{
			if (this.isSubscribed)
			{
				BX.postComponentEvent(NOTIFICATION_EVENT, [message]);

				return;
			}

			this.emitNotificationOnSubscribe = true;
			this.emitNotificationMessage = message;
		}

		/** The same for the More menu, which has its own announcement and its own held tap. */
		postOrHoldMore(message)
		{
			if (this.isMoreSubscribed)
			{
				BX.postComponentEvent(NOTIFICATION_EVENTS.TASK_CREATE_FROM_MORE, [message]);

				return;
			}

			this.emitMoreNotificationOnSubscribe = true;
			this.emitMoreNotificationMessage = message;
		}

		onSubscribeToMoreNotification()
		{
			if (this.isMoreSubscribed)
			{
				return;
			}

			this.isMoreSubscribed = true;

			if (this.emitMoreNotificationOnSubscribe)
			{
				BX.postComponentEvent(
					NOTIFICATION_EVENTS.TASK_CREATE_FROM_MORE,
					[this.emitMoreNotificationMessage],
				);

				this.emitMoreNotificationOnSubscribe = false;
				this.emitMoreNotificationMessage = null;
			}
		}

		getAnalytics(message)
		{
			return campaignClickEvent(message, 'push_mobile_1-8d_tasks', '1-8d');
		}

		getNotificationEventName()
		{
			return NOTIFICATION_EVENT;
		}

		getSubscriptionEventName()
		{
			return SUBSCRIPTION_EVENT;
		}
	}

	module.exports = {
		OpenTaskCreateNotification,
	};
});
