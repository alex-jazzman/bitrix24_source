/**
 * @module settings-v2/notification-schedule
 */
jn.define('settings-v2/notification-schedule', (require, exports, module) => {
	const { SettingsPageId } = require('settings-v2/const');
	const {
		notificationScheduleService,
		NotificationScheduleService,
		NotificationScheduleStorage,
		NotificationScheduleState,
	} = require('settings-v2/notification-schedule/runtime');
	const { NotificationSchedulePage } = require('settings-v2/notification-schedule/src/page');
	const { ExceptionsList } = require('settings-v2/notification-schedule/src/exceptions-page');
	const { VacationPopup } = require('settings-v2/notification-schedule/vacation-popup');

	/**
	 * @param {NotificationSchedulePageOptions} options
	 * @return {SettingPage}
	 */
	const createNotificationSchedulePage = (options) => ({
		id: SettingsPageId.NOTIFICATIONS_SCHEDULE,
		title: options.title,
		items: [],
		componentFactory: (props) => new NotificationSchedulePage({
			...props,
			service: notificationScheduleService,
		}),
	});

	module.exports = {
		createNotificationSchedulePage,
		notificationScheduleService,
		NotificationScheduleService,
		NotificationScheduleStorage,
		NotificationScheduleState,
		NotificationSchedulePage,
		ExceptionsList,
		VacationPopup,
	};
});
