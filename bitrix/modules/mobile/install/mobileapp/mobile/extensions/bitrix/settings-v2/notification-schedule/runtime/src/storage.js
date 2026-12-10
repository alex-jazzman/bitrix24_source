/**
 * @module settings-v2/notification-schedule/runtime/src/storage
 */
jn.define('settings-v2/notification-schedule/runtime/src/storage', (require, exports, module) => {
	const { Type } = require('type');
	const {
		isValidRuleIcon,
		isValidRuleName,
		normalizeRuleMetadata,
	} = require('settings-v2/notification-schedule/runtime/src/rule-metadata');

	const CACHE_NAMESPACE = 'mobile.push.schedule';
	const SNAPSHOT_KEY = 'snapshot';
	const AUTOMATIC_MODES = new Set(['schedule', 'time_tracking', 'none', 'unknown']);
	const ICON_TYPES = new Set(['named', 'uri']);
	const fallbackStorage = {
		getObject: (key, fallback) => fallback,
		setObject: () => {},
	};
	const isNullableString = (value) => Type.isNull(value) || Type.isString(value);
	const isMinute = (value) => Type.isInteger(value) && value >= 0 && value <= 1439;
	const isValidDays = (days) => Type.isArray(days) && days.every((day, index) => (
		Type.isInteger(day)
		&& day >= 1
		&& day <= 7
		&& (index === 0 || day > days[index - 1])
	));
	const isValidRule = (rule) => Type.isPlainObject(rule)
		&& Type.isInteger(rule.id)
		&& rule.id >= 1
		&& Type.isBoolean(rule.active)
		&& (typeof rule.name === 'undefined' || isValidRuleName(rule.name))
		&& (typeof rule.icon === 'undefined' || isValidRuleIcon(rule.icon))
		&& isValidDays(rule.days)
		&& isMinute(rule.startMinute)
		&& isMinute(rule.endMinute)
	;
	const isValidSource = (source) => Type.isPlainObject(source)
		&& Type.isStringFilled(source.id)
		&& source.id.length <= 64
		&& Type.isString(source.label)
		&& isNullableString(source.description)
		&& Type.isPlainObject(source.icon)
		&& ICON_TYPES.has(source.icon.type)
		&& Type.isStringFilled(source.icon.value)
	;
	const projectSnapshot = (snapshot) => ({
		available: snapshot.available,
		revision: snapshot.revision,
		automatic: {
			enabled: snapshot.automatic.enabled,
			available: snapshot.automatic.available,
			mode: snapshot.automatic.mode,
			unavailableReason: snapshot.automatic.unavailableReason,
		},
		rules: snapshot.rules.map((rule) => {
			const metadata = normalizeRuleMetadata(rule);

			return {
				id: rule.id,
				active: rule.active,
				name: metadata.name,
				icon: metadata.icon,
				days: [...rule.days],
				startMinute: rule.startMinute,
				endMinute: rule.endMinute,
			};
		}),
		exceptionSourceIds: [...snapshot.exceptionSourceIds],
		sources: snapshot.sources.map((source) => ({
			id: source.id,
			label: source.label,
			description: source.description,
			icon: {
				type: source.icon.type,
				value: source.icon.value,
			},
		})),
		vacationPopupEligible: snapshot.vacationPopupEligible,
	});
	const isValidSnapshot = (snapshot) => Type.isPlainObject(snapshot)
		&& Type.isBoolean(snapshot.available)
		&& Type.isInteger(snapshot.revision)
		&& snapshot.revision >= 0
		&& Type.isPlainObject(snapshot.automatic)
		&& Type.isBoolean(snapshot.automatic.enabled)
		&& Type.isBoolean(snapshot.automatic.available)
		&& AUTOMATIC_MODES.has(snapshot.automatic.mode)
		&& isNullableString(snapshot.automatic.unavailableReason)
		&& Type.isArray(snapshot.rules)
		&& snapshot.rules.every((rule) => isValidRule(rule))
		&& Type.isArray(snapshot.exceptionSourceIds)
		&& snapshot.exceptionSourceIds.every((sourceId) => Type.isStringFilled(sourceId))
		&& Type.isArray(snapshot.sources)
		&& snapshot.sources.every((source) => isValidSource(source))
		&& Type.isBoolean(snapshot.vacationPopupEligible)
	;
	const normalizeSnapshot = (snapshot) => (
		isValidSnapshot(snapshot) ? projectSnapshot(snapshot) : null
	);
	const getCurrentScope = () => {
		try
		{
			const userId = Number(env?.userId);
			const portal = typeof currentDomain === 'string' ? currentDomain.trim() : '';

			return Type.isInteger(userId) && userId > 0 && portal !== ''
				? `${portal}:${userId}`
				: null
			;
		}
		catch
		{
			return null;
		}
	};

	const getSnapshotKey = (scope) => {
		if (Type.isInteger(scope) && scope > 0)
		{
			return `${SNAPSHOT_KEY}:${scope}`;
		}

		return Type.isStringFilled(scope) ? `${SNAPSHOT_KEY}:${scope}` : null;
	};

	const getDefaultStorage = () => {
		try
		{
			return Application.storageById(CACHE_NAMESPACE);
		}
		catch
		{
			return fallbackStorage;
		}
	};

	class NotificationScheduleStorage
	{
		constructor(storage = getDefaultStorage(), scopeResolver = getCurrentScope)
		{
			this.storage = storage;
			this.scopeResolver = scopeResolver;
		}

		/**
		 * @return {PushScheduleDto|null}
		 */
		getSnapshot()
		{
			const snapshotKey = getSnapshotKey(this.scopeResolver());
			if (snapshotKey === null)
			{
				return null;
			}

			try
			{
				const snapshot = this.storage.getObject(snapshotKey, null);

				return normalizeSnapshot(snapshot);
			}
			catch
			{
				return null;
			}
		}

		/**
		 * @param {PushScheduleDto} snapshot
		 */
		setSnapshot(snapshot)
		{
			const snapshotKey = getSnapshotKey(this.scopeResolver());
			if (snapshotKey === null)
			{
				return;
			}

			const normalized = normalizeSnapshot(snapshot);
			if (normalized === null)
			{
				return;
			}

			try
			{
				this.storage.setObject(snapshotKey, normalized);
			}
			catch
			{
				// Cache failure must not block server synchronization.
			}
		}

		/**
		 * @param {unknown} snapshot
		 * @return {boolean}
		 */
		isValidSnapshot(snapshot)
		{
			return isValidSnapshot(snapshot);
		}
	}

	module.exports = {
		CACHE_NAMESPACE,
		getCurrentScope,
		getSnapshotKey,
		NotificationScheduleStorage,
		normalizeSnapshot,
	};
});
