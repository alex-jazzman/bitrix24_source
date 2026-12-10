/**
 * @module navigator/more-tab/meta
 */
jn.define('navigator/more-tab/meta', (require, exports, module) => {
	const NOTIFICATION_EVENTS = {
		TASKS: 'PushNotifications::TasksTabsOpenFromMore',
		/**
		 * A tap on the push that calls the user to create a task, when the tasks tab is not in
		 * the bottom panel at all: the section is opened through this menu, and the create form
		 * is opened by the tasks tab once it announces itself.
		 */
		TASK_CREATE_FROM_MORE: 'PushNotifications::TasksOpenTaskCreationFromMore',
		CRM: 'PushNotifications::CrmTabsOpenFromMore',
		CALENDAR: 'PushNotifications::CalendarEventsOpenFromMore',
		INVITE: 'PushNotifications::OpenInvite',
		RETURN: 'PushNotifications::OpenReturn',
		SET_NOTIFICATIONS: 'PushNotifications::OpenSetNotifications',
		DEMO_WEB: 'PushNotifications::OpenDemoWeb',
		PROMOTION: 'PushNotifications::OpenPromotion',
		MEETUP: 'PushNotifications::OpenMeetup',
		IMPLEMENTATION_HELP: 'PushNotifications::OpenImplementationHelp',
	};

	const SUBSCRIPTION_EVENTS = {
		TASKS: 'PushNotifications::SubscribeToTasksTabsOpenFromMore',
		TASK_CREATE_FROM_MORE: 'PushNotifications::SubscribeToTasksOpenTaskCreationFromMore',
		CRM: 'PushNotifications::SubscribeToCrmTabsOpenFromMore',
		CALENDAR: 'PushNotifications::SubscribeToCalendarOpenFromMore',
		INVITE: 'PushNotifications::SubscribeToOpenInvite',
		RETURN: 'PushNotifications::SubscribeToOpenReturn',
		SET_NOTIFICATIONS: 'PushNotifications::SubscribeToOpenSetNotifications',
		DEMO_WEB: 'PushNotifications::SubscribeToOpenDemoWeb',
		PROMOTION: 'PushNotifications::SubscribeToOpenPromotion',
		MEETUP: 'PushNotifications::SubscribeToOpenMeetup',
		IMPLEMENTATION_HELP: 'PushNotifications::SubscribeToOpenImplementationHelp',
	};

	const NAVIGATION_EVENTS = {
		SCROLL_TO_MENU_ITEM: 'MoreMenu::ScrollToMenuItem',
	};

	module.exports = {
		NOTIFICATION_EVENTS,
		NAVIGATION_EVENTS,
		SUBSCRIPTION_EVENTS,
	};
});
