/**
 * @module push/device-time-context/src/device-time-context-sync
 */
jn.define('push/device-time-context/src/device-time-context-sync', (require, exports, module) => {
	const { Type } = require('type');
	const { clone, isEqual } = require('utils/object');

	const STORAGE_ID = 'mobile.push.device-time-context';
	const STATE_KEY_PREFIX = 'sync-state-user-';
	const RESYNC_INTERVAL = 24 * 60 * 60 * 1000;
	// Foreground retries of one unconfirmed pair back off, so a failing server is not hit on every activation.
	const RETRY_INTERVALS = [60 * 1000, 5 * 60 * 1000, 15 * 60 * 1000, 60 * 60 * 1000, 4 * 60 * 60 * 1000];
	const fallbackStorage = {
		getObject: (key, fallback) => fallback,
		setObject: () => {},
	};
	const isNullableTimeZoneId = (value) => Type.isNull(value) || Type.isStringFilled(value);
	const isNullableOffset = (value) => Type.isNull(value) || Type.isInteger(value);
	const normalizeUserId = (userId) => {
		if (!Type.isInteger(userId) && !Type.isStringFilled(userId))
		{
			return null;
		}

		const numericUserId = Number(userId);

		return Type.isInteger(numericUserId) && numericUserId > 0 ? String(numericUserId) : null;
	};
	const getCurrentUserId = () => {
		try
		{
			return typeof env === 'undefined' ? null : env.userId;
		}
		catch
		{
			return null;
		}
	};
	const createDefaultStorage = () => {
		try
		{
			return Application.storageById(STORAGE_ID);
		}
		catch
		{
			return fallbackStorage;
		}
	};

	/**
	 * @param {unknown} intlApi
	 * @return {PushDeviceTimeContextDto}
	 */
	const resolveDeviceTimeContext = (intlApi, nativeDevice = null, currentDate = new Date()) => {
		let timeZoneId = null;
		try
		{
			if (intlApi && Type.isFunction(intlApi.DateTimeFormat))
			{
				const dateTimeFormat = intlApi.DateTimeFormat();
				if (dateTimeFormat && Type.isFunction(dateTimeFormat.resolvedOptions))
				{
					timeZoneId = dateTimeFormat.resolvedOptions()?.timeZone;
				}
			}
		}
		catch
		{
			timeZoneId = null;
		}

		if (!Type.isStringFilled(timeZoneId))
		{
			try
			{
				timeZoneId = nativeDevice?.timeZoneId;
			}
			catch
			{
				timeZoneId = null;
			}
		}

		if (!Type.isStringFilled(timeZoneId))
		{
			return { timeZoneId: null, timeZoneOffsetMinutes: null };
		}

		let observedOffset = null;
		try
		{
			observedOffset = -currentDate.getTimezoneOffset();
		}
		catch
		{
			return { timeZoneId, timeZoneOffsetMinutes: null };
		}

		return {
			timeZoneId,
			timeZoneOffsetMinutes: Type.isInteger(observedOffset) ? observedOffset : null,
		};
	};

	/** @return {PushDeviceTimeContextDto} */
	const getDeviceTimeContext = () => resolveDeviceTimeContext(
		typeof Intl === 'undefined' ? null : Intl,
		typeof device === 'undefined' ? null : device,
	);

	class DeviceTimeContextSync
	{
		/**
		 * @param {PushDeviceTimeContextSyncOptions} options
		 */
		constructor(options = {})
		{
			this.storage = options.storage ?? createDefaultStorage();
			this.resolver = options.resolver ?? getDeviceTimeContext;
			this.now = options.now ?? (() => Date.now());
			const hasConstantUserId = Object.prototype.hasOwnProperty.call(options, 'userId');
			this.userIdResolver = Type.isFunction(options.userIdResolver)
				? options.userIdResolver
				: (hasConstantUserId ? () => options.userId : getCurrentUserId)
			;
			this.contextStateKeys = new WeakMap();
			this.retry = null;
		}

		/** @return {PushDeviceTimeContextDto} */
		observe()
		{
			let context = { timeZoneId: null, timeZoneOffsetMinutes: null };
			try
			{
				const resolvedContext = this.resolver();
				if (
					(
						resolvedContext?.timeZoneId === null
						&& resolvedContext?.timeZoneOffsetMinutes === null
					)
					|| (
						Type.isStringFilled(resolvedContext?.timeZoneId)
						&& Type.isInteger(resolvedContext?.timeZoneOffsetMinutes)
					)
				)
				{
					context = {
						timeZoneId: resolvedContext.timeZoneId,
						timeZoneOffsetMinutes: resolvedContext.timeZoneOffsetMinutes,
					};
				}
			}
			catch
			{
				context = { timeZoneId: null, timeZoneOffsetMinutes: null };
			}

			const stateKey = this.resolveStateKey();
			const state = this.readState(stateKey);
			const confirmationFresh = this.isConfirmationFresh(state);
			const nextState = {
				...state,
				observedTimeZoneId: context.timeZoneId,
				observedTimeZoneOffsetMinutes: context.timeZoneOffsetMinutes,
				pending: state.pending
					|| !state.hasConfirmation
					|| state.confirmedTimeZoneId !== context.timeZoneId
					|| state.confirmedTimeZoneOffsetMinutes !== context.timeZoneOffsetMinutes
					|| !confirmationFresh,
			};

			this.writeState(nextState, stateKey);
			const observedContext = clone(context);
			this.contextStateKeys.set(observedContext, stateKey);

			return observedContext;
		}

		/** @return {PushDeviceTimeContextDto|null} */
		getContextForSynchronization()
		{
			const context = this.observe();
			const stateKey = this.resolveContextStateKey(context);
			const retry = this.getRetry(context, stateKey);
			if (!this.readState(stateKey).pending || (retry && !this.isRetryDue(retry)))
			{
				return null;
			}

			return context;
		}

		/**
		 * Counts a request to the server. Requests of the other channel or late ones within the same
		 * interval belong to the same attempt.
		 *
		 * @param {PushDeviceTimeContextDto} context
		 */
		markAttempt(context)
		{
			const stateKey = this.resolveContextStateKey(context);
			const retry = this.getRetry(context, stateKey);
			if (retry && !this.isRetryDue(retry))
			{
				return;
			}

			const failures = (retry?.failures ?? 0) + 1;
			this.retry = {
				context,
				stateKey,
				failures,
				startedAt: this.now(),
				interval: RETRY_INTERVALS[Math.min(failures, RETRY_INTERVALS.length) - 1],
			};
		}

		/**
		 * @param {PushDeviceTimeContextDto} context
		 * @param {string|null} stateKey
		 * @return {PushDeviceTimeContextRetry|null}
		 */
		getRetry(context, stateKey)
		{
			const retry = this.retry;
			const isSameRetry = retry !== null
				&& retry.stateKey === stateKey
				&& retry.context.timeZoneId === context.timeZoneId
				&& retry.context.timeZoneOffsetMinutes === context.timeZoneOffsetMinutes
			;

			return isSameRetry ? retry : null;
		}

		/**
		 * @param {PushDeviceTimeContextRetry} retry
		 * @return {boolean}
		 */
		isRetryDue(retry)
		{
			const age = this.now() - retry.startedAt;

			return age < 0 || age >= retry.interval;
		}

		/**
		 * @param {Record<string, unknown>} requestData
		 * @param {PushDeviceTimeContextDto} context
		 * @return {Record<string, unknown>}
		 */
		appendToRequest(requestData, context)
		{
			return {
				...requestData,
				timeZoneId: context.timeZoneId,
				timeZoneOffsetMinutes: context.timeZoneOffsetMinutes,
			};
		}

		/**
		 * @param {PushDeviceTimeContextDto} context
		 * @param {PushDeviceRegistrationResponse} response
		 */
		handleResponse(context, response)
		{
			const stateKey = this.resolveContextStateKey(context);
			const state = this.readState(stateKey);
			const status = response?.time_zone_status ?? response?.data?.time_zone_status ?? null;
			const expectedStatus = context.timeZoneId === null ? 'cleared' : 'stored';
			const confirmed = status === expectedStatus
				&& state.observedTimeZoneId === context.timeZoneId
				&& state.observedTimeZoneOffsetMinutes === context.timeZoneOffsetMinutes
			;

			// A saved token without the zone means an old server or a rejected zone. It waits for the daily
			// resync as an acknowledgement does, which also holds when the confirmation cannot be stored.
			const tokenSaved = ['created', 'updated'].includes(
				response?.register_token ?? response?.data?.register_token,
			);
			if (confirmed || tokenSaved)
			{
				this.retry = { context, stateKey, failures: 0, startedAt: this.now(), interval: RESYNC_INTERVAL };
			}

			if (!confirmed)
			{
				this.markPending(context);

				return;
			}

			this.writeState({
				...state,
				confirmedTimeZoneId: context.timeZoneId,
				confirmedTimeZoneOffsetMinutes: context.timeZoneOffsetMinutes,
				confirmedAt: this.now(),
				hasConfirmation: true,
				pending: false,
			}, stateKey);
		}

		/**
		 * @param {PushDeviceTimeContextDto|null} context
		 * @return {boolean}
		 */
		markPending(context = null)
		{
			const stateKey = this.resolveContextStateKey(context);
			const state = this.readState(stateKey);
			if (
				context !== null
				&& (
					state.observedTimeZoneId !== context.timeZoneId
					|| state.observedTimeZoneOffsetMinutes !== context.timeZoneOffsetMinutes
				)
			)
			{
				return false;
			}

			if (
				context !== null
				&& state.hasConfirmation
				&& state.observedTimeZoneId === context.timeZoneId
				&& state.confirmedTimeZoneId === context.timeZoneId
				&& state.observedTimeZoneOffsetMinutes === context.timeZoneOffsetMinutes
				&& state.confirmedTimeZoneOffsetMinutes === context.timeZoneOffsetMinutes
				&& this.isConfirmationFresh(state)
			)
			{
				return false;
			}

			this.writeState({
				...state,
				pending: true,
			}, stateKey);

			return true;
		}

		/**
		 * @param {PushDeviceTimeContextSyncState} state
		 * @return {boolean}
		 */
		isConfirmationFresh(state)
		{
			if (state.confirmedAt === null)
			{
				return false;
			}

			const age = this.now() - state.confirmedAt;

			return age >= 0 && age < RESYNC_INTERVAL;
		}

		/** @return {PushDeviceTimeContextSyncState} */
		getState()
		{
			return clone(this.readState());
		}

		/** @return {string|null} */
		resolveStateKey()
		{
			let userId = null;
			try
			{
				userId = this.userIdResolver();
			}
			catch
			{
				userId = null;
			}

			const normalizedUserId = normalizeUserId(userId);

			return normalizedUserId === null ? null : `${STATE_KEY_PREFIX}${normalizedUserId}`;
		}

		/**
		 * @param {PushDeviceTimeContextDto|null} context
		 * @return {string|null}
		 */
		resolveContextStateKey(context)
		{
			if (context !== null && this.contextStateKeys.has(context))
			{
				return this.contextStateKeys.get(context);
			}

			return this.resolveStateKey();
		}

		/**
		 * @param {string|null} stateKey
		 * @return {PushDeviceTimeContextSyncState}
		 */
		readState(stateKey = this.resolveStateKey())
		{
			if (stateKey === null)
			{
				return this.createEmptyState(true);
			}

			try
			{
				const state = this.storage.getObject(stateKey, null);
				if (
					Type.isPlainObject(state)
					&& isNullableTimeZoneId(state.observedTimeZoneId)
					&& isNullableTimeZoneId(state.confirmedTimeZoneId)
					&& isNullableOffset(state.observedTimeZoneOffsetMinutes)
					&& isNullableOffset(state.confirmedTimeZoneOffsetMinutes)
					&& (
						Type.isNull(state.confirmedAt)
						|| (Type.isNumber(state.confirmedAt) && Number.isFinite(state.confirmedAt))
					)
					&& Type.isBoolean(state.hasConfirmation)
					&& Type.isBoolean(state.pending)
				)
				{
					return {
						observedTimeZoneId: state.observedTimeZoneId,
						confirmedTimeZoneId: state.confirmedTimeZoneId,
						observedTimeZoneOffsetMinutes: state.observedTimeZoneOffsetMinutes,
						confirmedTimeZoneOffsetMinutes: state.confirmedTimeZoneOffsetMinutes,
						confirmedAt: state.confirmedAt,
						hasConfirmation: state.hasConfirmation,
						pending: state.pending,
					};
				}
			}
			catch
			{
				// A storage error must not block push token registration.
			}

			return this.createEmptyState();
		}

		/**
		 * @param {boolean} pending
		 * @return {PushDeviceTimeContextSyncState}
		 */
		createEmptyState(pending = false)
		{
			return {
				observedTimeZoneId: null,
				confirmedTimeZoneId: null,
				observedTimeZoneOffsetMinutes: null,
				confirmedTimeZoneOffsetMinutes: null,
				confirmedAt: null,
				hasConfirmation: false,
				pending,
			};
		}

		/**
		 * @param {PushDeviceTimeContextSyncState} state
		 * @param {string|null} stateKey
		 */
		writeState(state, stateKey = this.resolveStateKey())
		{
			if (stateKey === null)
			{
				return;
			}

			try
			{
				if (!isEqual(this.readState(stateKey), state))
				{
					this.storage.setObject(stateKey, clone(state));
				}
			}
			catch
			{
				// A storage error must not block push token registration.
			}
		}
	}

	module.exports = {
		DeviceTimeContextSync,
		getDeviceTimeContext,
		resolveDeviceTimeContext,
	};
});
