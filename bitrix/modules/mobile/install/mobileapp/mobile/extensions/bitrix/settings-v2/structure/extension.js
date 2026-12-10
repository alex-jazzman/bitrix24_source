/**
 * @module settings-v2/structure
 */
jn.define('settings-v2/structure', (require, exports, module) => {
	const { SettingsPageId } = require('settings-v2/const');
	const { RootPage } = require('settings-v2/structure/pages/root');
	const { ThemePage } = require('settings-v2/structure/pages/theme');
	const { SyncPage } = require('settings-v2/structure/pages/sync');
	const { SecurityPage } = require('settings-v2/structure/pages/security');
	const { DebugPage } = require('settings-v2/structure/pages/debug');
	const { MessengerPage } = require('settings-v2/structure/pages/messenger');
	const { VideoQualityPage } = require('settings-v2/structure/pages/video-quality');
	const { MemoryPage } = require('settings-v2/structure/pages/memory');
	const { NotificationsRootPage } = require('settings-v2/structure/pages/notifications/root');
	const { NotificationsModulePage } = require('settings-v2/structure/pages/notifications/module');
	const { NotificationsCounterPage } = require('settings-v2/structure/pages/notifications/counter');
	const { NotificationsPushPage } = require('settings-v2/structure/pages/notifications/push');
	const { DeveloperPage } = require('settings-v2/structure/pages/developer');
	const { Loc } = require('loc');
	const { Type } = require('type');
	const { requireLazy } = require('require-lazy');

	const NotificationsSchedulePage = {
		id: SettingsPageId.NOTIFICATIONS_SCHEDULE,
		title: Loc.getMessage('SETTINGS_V2_STRUCTURE_NOTIFICATIONS_SCHEDULE_TITLE'),
		items: [],
		load: async () => {
			const extension = await requireLazy('settings-v2/notification-schedule');
			if (typeof extension?.createNotificationSchedulePage !== 'function')
			{
				throw new Error('Notification schedule UI extension is unavailable.');
			}

			return extension.createNotificationSchedulePage({
				title: Loc.getMessage('SETTINGS_V2_STRUCTURE_NOTIFICATIONS_SCHEDULE_TITLE'),
			});
		},
	};

	const DiagnosticLogPage = {
		id: SettingsPageId.DIAGNOSTIC_LOG,
		title: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_DIAGNOSTIC_LOG'),
		items: [],
		load: async () => {
			const extension = await requireLazy('settings-v2/diagnostic-log');
			if (!Type.isFunction(extension?.createDiagnosticLogPage))
			{
				throw new TypeError('Diagnostic log UI extension is unavailable.');
			}

			return extension.createDiagnosticLogPage({
				title: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_DIAGNOSTIC_LOG'),
			});
		},
	};

	/**
	 * @type {Object.<SettingsPageId, SettingPage>}
	 */
	const Pages = {
		[SettingsPageId.ROOT]: RootPage,
		[SettingsPageId.MESSENGER]: MessengerPage,
		[SettingsPageId.THEME]: ThemePage,
		[SettingsPageId.SYNC]: SyncPage,
		[SettingsPageId.SECURITY]: SecurityPage,
		[SettingsPageId.DEBUG]: DebugPage,
		[SettingsPageId.DEVELOPER]: DeveloperPage,
		[SettingsPageId.VIDEO_QUALITY]: VideoQualityPage,
		[SettingsPageId.MEMORY]: MemoryPage,
		[SettingsPageId.NOTIFICATIONS_ROOT]: NotificationsRootPage,
		[SettingsPageId.NOTIFICATIONS_MODULE]: NotificationsModulePage,
		[SettingsPageId.NOTIFICATIONS_COUNTER]: NotificationsCounterPage,
		[SettingsPageId.NOTIFICATIONS_PUSH]: NotificationsPushPage,
		[SettingsPageId.NOTIFICATIONS_SCHEDULE]: NotificationsSchedulePage,
		[SettingsPageId.DIAGNOSTIC_LOG]: DiagnosticLogPage,
	};

	module.exports = {
		Pages,
	};
});
