/**
 * @module settings-v2/structure/pages/notifications/push
 */
jn.define('settings-v2/structure/pages/notifications/push', (require, exports, module) => {
	const {
		createToggle,
		createLink,
		createSection,
		createImage,
	} = require('settings-v2/structure/helpers/item-create-helper');
	const { SettingsPageId, NotificationsCacheKey } = require('settings-v2/const');
	const { NotificationLoadService } = require('settings-v2/services/notification-load');
	const { PushStatusSettingController } = require('settings-v2/controller/push-status');
	const { SmartFilterStatusSettingController } = require('settings-v2/controller/smartfilter-status');
	const { Feature } = require('feature');
	const { Loc } = require('loc');
	const { ModuleToTitle, ImageName } = require('settings-v2/const');
	const { requireLazy } = require('require-lazy');
	const { Indent } = require('tokens');
	const { Type } = require('type');
	const pushStatusController = new PushStatusSettingController({ settingId: 'enable-notifications' });
	const smartFilterStatusController = new SmartFilterStatusSettingController({
		settingId: 'enable-intelligent-filtering',
	});

	const createRequestSettingsData = ({
		scheduleRuntimeLoader = () => requireLazy('settings-v2/notification-schedule/runtime', false),
		pushController = pushStatusController,
		smartFilterController = smartFilterStatusController,
		getCachedValue = (key) => Application.storage.get(key),
		fetchPushTypes = () => NotificationLoadService.fetchPushSettings().then((data) => data.pushTypes),
	} = {}) => async ({ onSettingsDataChange } = {}) => {
		const cachedPushTypes = getCachedValue(NotificationsCacheKey.pushTypes);
		const cachedPushConfig = getCachedValue(NotificationsCacheKey.pushConfig);
		const cachedPushStatus = getCachedValue(NotificationsCacheKey.pushStatus);
		const cachedSmartFilterStatus = getCachedValue(NotificationsCacheKey.smartFilterStatus);
		const initialPushDisabled = pushController.isDisabled();
		const initialSmartFilterDisabled = smartFilterController.isDisabled();
		const statusesRefreshPromise = Promise.all([
			pushController.refresh(),
			smartFilterController.refresh(),
		]);
		const pushTypesPromise = cachedPushTypes && cachedPushConfig
			? Promise.resolve(cachedPushTypes)
			: fetchPushTypes()
		;
		const scheduleOpenPromise = Promise.resolve()
			.then(() => scheduleRuntimeLoader())
			.then((runtime) => {
				const scheduleService = runtime?.notificationScheduleService;
				if (!Type.isFunction(scheduleService?.open))
				{
					return null;
				}

				const result = scheduleService.open();
				const snapshot = Type.isFunction(result?.state?.getSnapshot)
					? result.state.getSnapshot()
					: null
				;

				return {
					snapshot,
					refreshPromise: result?.refreshPromise,
				};
			})
			.catch(() => null)
		;
		const [pushTypes, scheduleOpen] = await Promise.all([pushTypesPromise, scheduleOpenPromise]);
		const normalizedPushTypes = Type.isArray(pushTypes) ? pushTypes : [];
		const notificationScheduleAvailable = scheduleOpen?.snapshot?.available === true;

		void statusesRefreshPromise
			.then(([pushState, smartFilterState]) => {
				if (!Type.isFunction(onSettingsDataChange))
				{
					return null;
				}

				const controllerValues = {};
				if (
					pushState.value !== cachedPushStatus
					|| pushState.disabled !== initialPushDisabled
				)
				{
					controllerValues['enable-notifications'] = pushState.value;
				}

				if (
					smartFilterState.value !== cachedSmartFilterStatus
					|| smartFilterState.disabled !== initialSmartFilterDisabled
				)
				{
					controllerValues['enable-intelligent-filtering'] = smartFilterState.value;
				}

				if (Object.keys(controllerValues).length === 0)
				{
					return null;
				}

				return onSettingsDataChange(null, {
					preserveItems: true,
					controllerValues,
				});
			})
			.catch(() => {})
		;

		if (Type.isFunction(scheduleOpen?.refreshPromise?.then))
		{
			void scheduleOpen.refreshPromise
				.then((result) => {
					const refreshedAvailability = result.success === true && result.snapshot?.available === true;
					if (
						refreshedAvailability !== notificationScheduleAvailable
						&& Type.isFunction(onSettingsDataChange)
					)
					{
						return onSettingsDataChange({
							pushTypes: normalizedPushTypes,
							notificationScheduleAvailable: refreshedAvailability,
						});
					}

					return null;
				})
				.catch(() => {})
			;
		}

		return {
			pushTypes: normalizedPushTypes,
			notificationScheduleAvailable,
		};
	};
	const requestSettingsData = createRequestSettingsData();

	const prepareItems = (settingsData) => {
		const items = [];
		const pushTypes = settingsData?.pushTypes ?? [];

		pushTypes.forEach((pushType) => {
			const title = ModuleToTitle[pushType.module_id] || pushType.name;

			items.push(
				createLink({
					id: `notifications-${pushType.module_id}`,
					title,
					nextPage: SettingsPageId.NOTIFICATIONS_MODULE,
					nextPageParams: {
						moduleId: pushType.module_id,
						title,
					},
				}),
			);
		});

		return items;
	};

	const prepareNotificationScheduleItems = (settingsData) => (
		settingsData?.notificationScheduleAvailable === true
			? [createLink({
				id: 'notification-schedule',
				title: Loc.getMessage('SETTINGS_V2_STRUCTURE_NOTIFICATIONS_SCHEDULE_TITLE'),
				subtitle: Loc.getMessage('SETTINGS_V2_STRUCTURE_NOTIFICATIONS_SCHEDULE_SUBTITLE'),
				nextPage: SettingsPageId.NOTIFICATIONS_SCHEDULE,
				prefilter: Feature.isDeviceTimeZoneIdSupported,
			})]
			: []
	);

	/** @type SettingPage */
	const NotificationsPushPage = {
		id: SettingsPageId.NOTIFICATIONS_ROOT,
		title: Loc.getMessage('SETTINGS_V2_STRUCTURE_NOTIFICATIONS_ROOT_NOTIFICATION_PUSH'),
		requestSettingsData,
		items: [
			createImage({
				id: 'notifications-push-image',
				name: ImageName.NOTIFICATIONS_PUSH,
				externalStyle: {
					marginTop: Indent.XL4.toNumber(),
					height: 216,
				},
			}),
			createSection({
				id: 'notifications-section',
				items: [
					createToggle({
						id: 'enable-notifications',
						title: Loc.getMessage('SETTINGS_V2_STRUCTURE_NOTIFICATIONS_ROOT_NOTIFICATION_PUSH'),
						subtitle: Loc.getMessage('SETTINGS_V2_STRUCTURE_NOTIFICATIONS_ROOT_NOTIFICATION_PUSH_SUBTITLE'),
						controller: pushStatusController,
					}),
				],
			}),
			createSection({
				id: 'intelligent-filtering-section',
				items: [
					createToggle({
						id: 'enable-intelligent-filtering',
						title: Loc.getMessage('SETTINGS_V2_STRUCTURE_NOTIFICATIONS_ROOT_INTELLIGENT_FILTERING'),
						subtitle: Loc.getMessage('SETTINGS_V2_STRUCTURE_NOTIFICATIONS_ROOT_INTELLIGENT_DESCRIPTION'),
						controller: smartFilterStatusController,
					}),
				],
			}),
			createSection({
				id: 'notification-schedule-section',
				items: [],
				prepareItems: prepareNotificationScheduleItems,
			}),
			createSection({
				id: 'advanced-notifications-section',
				title: Loc.getMessage('SETTINGS_V2_STRUCTURE_NOTIFICATIONS_ROOT_ADVANCED_NOTIFICATIONS_SECTION_TITLE'),
				items: [],
				prepareItems,
			}),
		],
	};

	module.exports = {
		NotificationsPushPage,
		createRequestSettingsData,
	};
});
