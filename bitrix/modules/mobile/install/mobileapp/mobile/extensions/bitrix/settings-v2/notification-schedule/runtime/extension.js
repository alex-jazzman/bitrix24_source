/**
 * @module settings-v2/notification-schedule/runtime
 */
jn.define('settings-v2/notification-schedule/runtime', (require, exports, module) => {
	const {
		DEFAULT_RULE_ICON,
		RULE_NAME_MAX_LENGTH,
		RULES_MAX_COUNT,
		RULE_PRESETS,
		canAddRule,
		getRuleNameLength,
		getRulePreset,
		getRulePresetName,
		isValidRuleIcon,
		isValidRuleName,
		normalizeRuleMetadata,
		normalizeRuleName,
	} = require('settings-v2/notification-schedule/runtime/src/rule-metadata');
	const { NotificationScheduleService } = require(
		'settings-v2/notification-schedule/runtime/src/service',
	);
	const { ScopedNotificationScheduleService } = require(
		'settings-v2/notification-schedule/runtime/src/scoped-service',
	);
	const {
		CACHE_NAMESPACE,
		NotificationScheduleStorage,
		getCurrentScope,
		normalizeSnapshot,
	} = require(
		'settings-v2/notification-schedule/runtime/src/storage',
	);
	const {
		NotificationScheduleState,
		NotificationScheduleStateChange,
		normalizeExceptionSourceIds,
	} = require(
		'settings-v2/notification-schedule/runtime/src/state',
	);
	const {
		createVacationPopupCoordinator,
		vacationClaimClient,
		VacationClaimClient,
	} = require(
		'settings-v2/notification-schedule/vacation-runtime',
	);

	const notificationScheduleService = new ScopedNotificationScheduleService({
		scopeResolver: getCurrentScope,
		serviceFactory: (scope) => new NotificationScheduleService({
			vacationClaimClient,
			storage: new NotificationScheduleStorage(undefined, () => scope),
		}),
	});

	module.exports = {
		CACHE_NAMESPACE,
		DEFAULT_RULE_ICON,
		RULE_NAME_MAX_LENGTH,
		RULES_MAX_COUNT,
		RULE_PRESETS,
		canAddRule,
		createVacationPopupCoordinator,
		getRuleNameLength,
		getRulePreset,
		getRulePresetName,
		isValidRuleIcon,
		isValidRuleName,
		normalizeExceptionSourceIds,
		normalizeRuleMetadata,
		normalizeRuleName,
		normalizeSnapshot,
		notificationScheduleService,
		vacationClaimClient,
		NotificationScheduleService,
		NotificationScheduleStorage,
		NotificationScheduleState,
		NotificationScheduleStateChange,
		ScopedNotificationScheduleService,
		VacationClaimClient,
	};
});
