/**
 * @module settings-v2/const
 */
jn.define('settings-v2/const', (require, exports, module) => {
	const { withCurrentDomain } = require('utils/url');
	const { Modules, ModuleToTitle } = require('settings-v2/const/src/modules');

	/**
	 * @type SettingsPageId
	 */
	const SettingsPageId = {
		ROOT: 'root',
		MESSENGER: 'messenger',
		THEME: 'theme',
		VIDEO_QUALITY: 'videoQuality',
		SYNC: 'sync',
		SECURITY: 'security',
		MEMORY: 'memory',
		LOC: 'loc',
		LICENSE: 'license',
		FEEDBACK: 'feedback',
		DEBUG: 'debug',
		DEVELOPER: 'developer',
		NOTIFICATIONS_ROOT: 'notificationsRoot',
		NOTIFICATIONS_MODULE: 'notificationsModule',
		NOTIFICATIONS_PUSH: 'notificationsPush',
		NOTIFICATIONS_COUNTER: 'notificationsCounter',
		NOTIFICATIONS_SCHEDULE: 'notificationsSchedule',
		DIAGNOSTIC_LOG: 'diagnosticLog',
	};

	/**
	 * @type SettingItemType
	 */
	const SettingItemType = {
		SECTION: 'section',
		LINK: 'link',
		CACHE_INFO: 'info',
		TOGGLE: 'toggle',
		BUTTON: 'button',
		TEXT_BUTTON: 'text-button',
		LINK_BUTTON: 'link-button',
		THEME: 'theme',
		FONT_SIZE: 'font-size',
		DESCRIPTION: 'description',
		VIDEO_QUALITY: 'video-quality',
		VIDEO_BANNER: 'video-banner',
		LOC_SELECTOR: 'loc-selector',
		REACTION_SELECTOR: 'reaction-selector',
		CACHE_INTERVAL: 'cache-interval',
		CACHE_BANNER: 'cache-banner',
		DEVICE_STORAGE_BAR: 'device-storage-bar',
		CACHE_INFO_BUTTON: 'cache-info-button',
		BANNER: 'banner',
		IMAGE: 'image',
		STYLE: 'style',
		APPEARANCE_BUNDLE: 'appearance-bundle',
		SECURITY_INFO: 'security-info',
		SECURITY_BANNER: 'security-banner',
		SECURITY_ALERT_BANNER: 'security-alert-banner',
		USER_SELECTOR: 'user-selector',
	};

	const ASSET_PATH = withCurrentDomain('/bitrix/mobileapp/mobile/extensions/bitrix/settings-v2/ui/assets/');

	const ThemeType = {
		LIGHT: 'light',
		DARK: 'dark',
		SYSTEM: 'system',
	};

	const VideoQualityType = {
		HIGH: 'HQ',
		MEDIUM: 'MQ',
		LOW: 'LQ',
	};

	const EventType = {
		changeVideoQuality: 'settings-v2:changeVideoQuality',
		changeChatSettings: 'ImMobile.Messenger.Settings.Chat:change',
		changeCacheSize: 'settings-v2:changeCacheSize',
		changeUserSelectorIsVisible: 'settings-v2:changeUserSelectorIsVisible',
		changeSecurityState: 'settings-v2:changeSecurityState',
		changeAppearanceBundle: 'settings-v2:changeAppearanceBundle',
	};

	const NotificationsCacheKey = {
		pushStatus: 'mobile.push.status',
		smartFilterStatus: 'mobile.push.smartfilter.status',
		pushTypes: 'mobile.push.types',
		pushConfig: 'mobile.push.config',
		counterTypes: 'mobile.counter.types',
		counterConfig: 'mobile.counter.config',
	};

	const NativeSettingsId = {
		CACHE_INTERVAL: 'cache_interval',
		CACHE_OTHER: 'cache_other',
		CACHE_FILES: 'cache_files',
		CACHE_MEDIA: 'cache_media',
		APP_STYLE: 'app_style',
		APP_BUNDLE: 'app_bundle',
		APP_THEME: 'app_theme',
		APP_FONT_SIZE: 'app_font_size',
		APP_FONT_SIZE_SYSTEM: 'app_font_size_system',
	};

	const DEFAULT_APP_BUNDLE = 'vibecode';

	const SettingApplyStatus = {
		SUCCESS: 'success',
		ERROR: 'error',
		CANCELLED: 'cancelled',
	};

	const AppearanceBundlesAvailability = {
		AVAILABLE: 'available',
		UNAVAILABLE: 'unavailable',
	};

	const BannerImageName = {
		THEME: 'theme',
		SYNC: 'sync',
		BIZPROC: 'bizproc',
		MAIL: 'mail',
		SOCIALNETWORK: 'socialnetwork',
		VOXIMPLANT: 'voximplant',
		HIGHT_PUSH_OTP: 'hight-push-otp',
	};

	const SECURITY_SETTINGS_KEY = 'security-settings';

	const SecurityOption = {
		IS_TAKE_SCREENSHOT_DISABLED: 'isTakeScreenshotDisabled',
		IS_COPY_TEXT_DISABLED: 'isCopyTextDisabled',
		IS_OTP_ENABLED: 'isOtpEnabled',
		IS_OTP_ENABLED_FOR_USER: 'isOtpEnabledForUser',
		IS_OTP_MANDATORY: 'isOtpMandatory',
		TAKE_SCREENSHOT_RIGHTS: 'takeScreenshotRights',
		COPY_TEXT_RIGHTS: 'copyTextRights',
		IS_BIOMETRIC_AUTH_ENABLED: 'biometric_auth',
	};

	const SecuritySetActionByOption = {
		[SecurityOption.IS_TAKE_SCREENSHOT_DISABLED]: 'mobile.Settings.setTakeScreenshotDisabled',
		[SecurityOption.IS_COPY_TEXT_DISABLED]: 'mobile.Settings.setCopyTextDisabled',
		[SecurityOption.TAKE_SCREENSHOT_RIGHTS]: 'mobile.Settings.setTakeScreenshotRights',
		[SecurityOption.COPY_TEXT_RIGHTS]: 'mobile.Settings.setCopyTextRights',
		[SecurityOption.IS_OTP_ENABLED]: null,
		[SecurityOption.IS_OTP_ENABLED_FOR_USER]: null,
		[SecurityOption.IS_OTP_MANDATORY]: null,
	};

	const REDUX_LOGGER_ID = 'enableReduxLogger';

	const ImageName = {
		NOTIFICATIONS_PUSH: 'notifications-push',
		NOTIFICATIONS_COUNTER: 'notifications-counter',
	};

	module.exports = {
		SettingsPageId,
		SettingItemType,
		ThemeType,
		VideoQualityType,
		ASSET_PATH,
		EventType,
		NotificationsCacheKey,
		NativeSettingsId,
		DEFAULT_APP_BUNDLE,
		SettingApplyStatus,
		AppearanceBundlesAvailability,
		BannerImageName,
		Modules,
		ModuleToTitle,
		ImageName,
		REDUX_LOGGER_ID,
		SECURITY_SETTINGS_KEY,
		SecurityOption,
		SecuritySetActionByOption,
	};
});
