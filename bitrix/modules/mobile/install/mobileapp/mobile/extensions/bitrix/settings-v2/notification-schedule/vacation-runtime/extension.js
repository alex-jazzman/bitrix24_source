/**
 * @module settings-v2/notification-schedule/vacation-runtime
 */
jn.define('settings-v2/notification-schedule/vacation-runtime', (require, exports, module) => {
	const { Feature } = require('feature');
	const { Loc } = require('loc');
	const { MemoryStorage } = require('native/memorystore');
	const { VacationPopupPresenter } = require(
		'settings-v2/notification-schedule/vacation-runtime/src/popup-presenter',
	);
	const { VacationPopupScreen } = require(
		'settings-v2/notification-schedule/vacation-runtime/src/popup-screen',
	);
	const { requireLazy } = require('require-lazy');
	const { VacationClaimClient } = require(
		'settings-v2/notification-schedule/vacation-runtime/src/claim-client',
	);
	const { VacationPopupCoordinator } = require(
		'settings-v2/notification-schedule/vacation-runtime/src/vacation-coordinator',
	);
	const { VacationJournal, resolveVacationScope } = require(
		'settings-v2/notification-schedule/vacation-runtime/src/vacation-journal',
	);
	const { VacationCooldownStore } = require(
		'settings-v2/notification-schedule/vacation-runtime/src/cooldown-store',
	);

	const popupRequests = new MemoryStorage('mobile.push.schedule.vacation.popup');
	const vacationClaimClient = new VacationClaimClient();
	const vacationJournal = new VacationJournal();
	const getVacationPopupTitle = () => Loc.getMessage(
		'MOBILE_PUSH_NOTIFICATION_SCHEDULE_VACATION_TITLE',
	);
	const loadVacationPopup = async () => {
		const extension = await requireLazy('settings-v2/notification-schedule/vacation-popup', false);

		return extension?.VacationPopup ?? null;
	};

	const loadNotificationSchedulePage = async () => {
		const extension = await requireLazy('settings-v2/structure');
		const page = extension?.Pages?.notificationsSchedule;

		return typeof page?.load === 'function' ? page.load() : null;
	};

	const createVacationPopupCoordinator = (options) => new VacationPopupCoordinator({
		claimClient: options.claimClient ?? vacationClaimClient,
		journal: options.journal ?? vacationJournal,
		getRootContext: options.getRootContext,
		openPopup: options.openPopup ?? ((params) => new VacationPopupPresenter({
			...params,
			store: popupRequests,
		})),
		isSupported: options.isSupported ?? Feature.isDeviceTimeZoneIdSupported,
		now: options.now,
		negativeCooldownMs: options.negativeCooldownMs,
	});

	const invalidateVacationClaimCooldown = (scope) => new VacationCooldownStore().reset(scope);

	const mountVacationPopup = (widget, params) => new VacationPopupScreen({
		widget,
		params,
		events: BX,
		store: popupRequests,
		loadPopup: loadVacationPopup,
		getTitle: getVacationPopupTitle,
		resolveScope: resolveVacationScope,
		loadSettingsPage: loadNotificationSchedulePage,
	}).start();

	module.exports = {
		invalidateVacationClaimCooldown,
		resolveVacationScope,
		mountVacationPopup,
		createVacationPopupCoordinator,
		vacationClaimClient,
		VacationClaimClient,
	};
});
