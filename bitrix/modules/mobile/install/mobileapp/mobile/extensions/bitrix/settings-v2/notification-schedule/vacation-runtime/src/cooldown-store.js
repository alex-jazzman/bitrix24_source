/**
 * @module settings-v2/notification-schedule/vacation-runtime/src/cooldown-store
 */
jn.define('settings-v2/notification-schedule/vacation-runtime/src/cooldown-store', (require, exports, module) => {
	const MINUTE_MS = 60 * 1000;
	const HOUR_MS = 60 * MINUTE_MS;
	const ERROR_REASON = 'ERROR';
	const ERROR_BACKOFF_MS = MINUTE_MS;
	const MAX_ERROR_BACKOFF_MS = 4 * HOUR_MS;
	// A confirmed save of the automatic mode resets the cooldown; the cap covers other devices and availability.
	const SETTINGS_REASONS = new Set(['AUTOMATIC_DISABLED', 'AUTOMATIC_UNAVAILABLE']);
	// The server checks vacations by its own date, so the device midnight only shortens the cap.
	const DAY_REASONS = new Set(['NO_ACTIVE_VACATION', 'ALREADY_CLAIMED']);

	const parse = (serialized) => {
		try
		{
			const record = serialized ? JSON.parse(serialized) : null;

			return record !== null && typeof record === 'object' ? record : null;
		}
		catch
		{
			return null;
		}
	};

	const untilLocalMidnight = (timestamp) => {
		const midnight = new Date(timestamp);
		midnight.setHours(24, 0, 0, 0);

		return midnight.getTime() - timestamp;
	};

	/**
	 * Remembers until when a claim of the scope makes no sense, so that app restarts do not repeat it.
	 */
	class VacationCooldownStore
	{
		/** @param {VacationCooldownStoreOptions} options */
		constructor(options = {})
		{
			this.storageFactory = options.storageFactory
				?? (() => Application.sharedStorage('mobile.push.schedule.vacation.cooldown'));
			this.now = options.now ?? Date.now;
			this.negativeCooldownMs = options.negativeCooldownMs ?? 8 * HOUR_MS;
		}

		/** @return {Promise<VacationCooldown>} */
		async read(scope)
		{
			try
			{
				const serialized = (await this.storageFactory().get(scope.key)) || null;
				const record = parse(serialized);
				const remaining = record === null ? 0 : Number(record.until) - this.now();
				const maxRemaining = record?.reason === ERROR_REASON ? MAX_ERROR_BACKOFF_MS : this.negativeCooldownMs;

				// A deadline beyond the cap comes from a clock set back and must not block for longer.
				return { blocked: remaining > 0 && remaining <= maxRemaining, record, serialized };
			}
			catch
			{
				return { blocked: false, record: null, serialized: undefined };
			}
		}

		/**
		 * Stores the answer to a claim: a refusal reason, ERROR_REASON or null for an allowed claim.
		 * @return {Promise<void>}
		 */
		async write(scope, reason, receivedAt, cooldown)
		{
			if (reason === null && cooldown.record?.reason !== ERROR_REASON)
			{
				return;
			}

			try
			{
				const storage = this.storageFactory();
				// A reset made by the settings during the claim wins over its older answer.
				if (((await storage.get(scope.key)) || null) !== cooldown.serialized)
				{
					return;
				}
				const record = reason === null ? null : this.createRecord(reason, receivedAt, cooldown.record);
				await storage.set(scope.key, record === null ? '' : JSON.stringify(record));
			}
			catch
			{
				// Without the storage the next activation simply claims again.
			}
		}

		createRecord(reason, receivedAt, previous)
		{
			if (reason === ERROR_REASON)
			{
				const isStreak = previous?.reason === ERROR_REASON
					&& Number.isSafeInteger(previous.attempt)
					&& receivedAt - previous.until <= MAX_ERROR_BACKOFF_MS;
				const attempt = isStreak ? previous.attempt + 1 : 1;
				const backoff = Math.min(ERROR_BACKOFF_MS * 2 ** (attempt - 1), MAX_ERROR_BACKOFF_MS);

				return { reason, attempt, until: receivedAt + backoff };
			}

			let cooldown = Math.min(5 * MINUTE_MS, this.negativeCooldownMs);
			if (SETTINGS_REASONS.has(reason))
			{
				cooldown = this.negativeCooldownMs;
			}
			else if (DAY_REASONS.has(reason))
			{
				cooldown = Math.min(this.negativeCooldownMs, untilLocalMidnight(receivedAt));
			}

			return { reason, until: receivedAt + cooldown };
		}

		/**
		 * Called after a confirmed change of the automatic mode.
		 * @return {Promise<void>}
		 */
		async reset(scope)
		{
			try
			{
				// A unique value lets a claim started before the reset notice it.
				const marker = { resetAt: this.now(), nonce: Math.random() };
				await this.storageFactory().set(scope.key, JSON.stringify(marker));
			}
			catch
			{
				// The cap still ends the cooldown.
			}
		}
	}

	module.exports = { VacationCooldownStore, VACATION_CLAIM_ERROR: ERROR_REASON };
});
