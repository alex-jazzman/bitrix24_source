/**
 * @module feature
 */
jn.define('feature', (require, exports, module) => {
	const { feature } = require('native/feature');
	const { requireLazy } = require('require-lazy');
	const { Type } = require('type');
	const isAndroid = Application.getPlatform() === 'android';

	/**
	 * @class Feature
	 */
	class Feature
	{
		static async showDefaultUnsupportedWidget(props = {}, parentWidget = PageManager)
		{
			const { AppUpdateNotifier } = await requireLazy('app-update-notifier');

			AppUpdateNotifier.open(props, parentWidget);
		}

		static isToastSupported()
		{
			return Boolean(require('native/notify'));
		}

		static isSafeAreaSupportedOnAndroid()
		{
			return isAndroid && minApiVersion(59, 'isSafeAreaSupportedOnAndroid');
		}

		static isSelectorWidgetOnViewHiddenEventBugFixed()
		{
			if (isAndroid)
			{
				return minApiVersion(59, 'isSelectorWidgetOnViewHiddenEventBugFixed');
			}

			return true;
		}

		static get isSupportedMediaGalleryCollection()
		{
			return minApiVersion(
				60,
				'isSupportedMediaGalleryCollection',
			) && feature?.isFeatureEnabled('viewer_gallery');
		}

		static isMultipleFilesDownloadSupported()
		{
			return minApiVersion(60, 'isMultipleFilesDownloadSupported');
		}

		static isNativeStoreSupported()
		{
			// api 59
			return Boolean(require('native/store'));
		}

		static canUseAnimatedCounter()
		{
			return !isAndroid || minApiVersion(60, 'canUseAnimatedCounter');
		}

		static canGetAppActiveTab()
		{
			// api 61
			return feature?.isFeatureEnabled('tabbar_api_v2');
		}

		static canUseSpotlightIds()
		{
			return Boolean(feature?.isFeatureEnabled('reaction_v2'));
		}

		static canUseWidgetEventOpened()
		{
			return feature?.isFeatureEnabled('widget_event_opened');
		}

		static isNativeSettingApiSupported()
		{
			return Boolean(feature?.isFeatureEnabled('module-config-app-settings'));
		}

		static isNativeSettingsCacheApiSupported()
		{
			return Boolean(feature?.isFeatureEnabled('cache_module_api'));
		}

		static isDeviceStorageInfoSupported()
		{
			return Boolean(feature?.isFeatureEnabled('device_storage_info'));
		}

		static isAppFontSizeEnabled()
		{
			return Boolean(feature?.isFeatureEnabled('app_font_size_enabled'));
		}

		static isAppFontSizeSystemEnabled()
		{
			return Boolean(feature?.isFeatureEnabled('app_font_size_system_enabled'));
		}

		static isDefaultReactionAvailable()
		{
			return Boolean(feature?.isFeatureEnabled('chat_primary_reaction'));
		}

		static isNewReactionVersionSupported()
		{
			// api 61
			return Boolean(feature?.isFeatureEnabled('reaction_v2'));
		}

		static isNativeBottomPanelApiSupported()
		{
			return Boolean(feature?.isFeatureEnabled('bottom_panel'));
		}

		static isNativeSnapshotApiSupported()
		{
			return Boolean(feature?.isFeatureEnabled('jnlayout_take_snapshot'));
		}

		static isRefreshViewFixEnabled()
		{
			return Application.getPlatform() !== 'android' || Boolean(feature?.isFeatureEnabled('refresh_view_fixed'));
		}

		static isDynamicTabsEditSupported()
		{
			return Boolean(feature?.isFeatureEnabled('tabswidget_api_v1'));
		}

		/**
		 * Fullscreen backgrounds for user's profile screen and main menu
		 * @return {boolean}
		 */
		static canUseWidgetBackground()
		{
			return Boolean(feature?.isFeatureEnabled('widget_background_layout'));
		}

		static isAppearanceBundlesEnabled()
		{
			return Boolean(feature?.isFeatureEnabled('app_appearance_bundles'));
		}

		static isLocationStatusSupported()
		{
			return Boolean(feature?.isFeatureEnabled('device_location_status'));
		}

		static isDeviceTimeZoneIdSupported()
		{
			return Boolean(feature?.isFeatureEnabled('device_time_zone_id'));
		}

		static isLocationWatchSupported()
		{
			return Boolean(feature?.isFeatureEnabled('device_location_watch'));
		}

		static isPersistentScreenSupported()
		{
			return Boolean(feature?.isFeatureEnabled('persistent_screen'));
		}

		static isTextEditorSupported()
		{
			return feature?.isFeatureEnabled('text_editor_v1') === true;
		}

		/**
		 * Whether a tab may be raised by its id from outside it - `makeTabActive(tabId)` of the
		 * native navigator - with an outcome the caller can read.
		 *
		 * The version is the one from which the method answers with a promise: below it a raised
		 * tab and a silently ignored call look the same from here, and a fallback cannot be
		 * chosen on an outcome nobody reports. The method is checked as well, because it lives
		 * in the repository of the application and may be renamed or dropped there. One check
		 * does not stand for the other: the method is present on older builds too, just without
		 * the argument and without the promise.
		 */
		static isTabActivationByIdSupported()
		{
			return minApiVersion(55, 'isTabActivationByIdSupported')
				&& Type.isFunction(PageManager.getNavigator()?.makeTabActive);
		}
	}

	/**
	 * @private
	 * @param {number} minVersion
	 * @param {string} featureName
	 * @return {boolean}
	 */
	const minApiVersion = (minVersion, featureName) => {
		const currentVersion = Application.getApiVersion();
		if ((currentVersion - minVersion) > 2)
		{
			console.warn(`Feature ${featureName} requires API ${minVersion} and probably can be omitted (current is ${currentVersion}).`);
		}

		return currentVersion >= minVersion;
	};

	module.exports = { Feature };
});
