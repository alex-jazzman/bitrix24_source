/**
 * @module layout/ui/banner-slot/src/empty-answer-cache
 */
jn.define('layout/ui/banner-slot/src/empty-answer-cache', (require, exports, module) => {
	const STORAGE_ID = 'mobile-banner-slot';
	const MAX_TTL_SECONDS = 3600;

	/**
	 * The storage is shared by the whole app and split neither by portal nor by user, so both belong in the
	 * key, or an empty answer of one account would silence the place for the next one signed in on this device.
	 * Read at every call: the session may become known after the cache was made.
	 *
	 * @param {string} placement
	 * @return {string|null} null while the portal or the user of the session is unknown
	 */
	const getKey = (placement) => {
		const domain = globalThis.currentDomain;
		const userId = Number(globalThis.env?.userId);

		return typeof domain === 'string' && domain !== '' && Number.isInteger(userId) && userId > 0
			? `empty:${domain}:${userId}:${placement}`
			: null
		;
	};

	/**
	 * Keeps the empty answer of a place until the moment the server named (`retryAt`), so the place sends no
	 * request in between. The moment is carried over to the device clock as a distance from the server `now`:
	 * a device clock running early or late does not move it, and the distance is capped at an hour. A record
	 * whose device clock was moved back, an unreadable record, a failing storage or an unknown session give
	 * no cache, never a silenced place.
	 */
	class EmptyAnswerCache
	{
		#application;

		#clock;

		#storage = null;

		/**
		 * @param {{
		 *     application?: { sharedStorage: (storageId: string) => JSSharedStorage },
		 *     clock?: () => number,
		 * }} [options]
		 */
		constructor({ application = Application, clock = () => Date.now() } = {})
		{
			this.#application = application;
			this.#clock = clock;
		}

		/**
		 * @param {string} placement
		 * @return {boolean} true while the empty answer of the place still holds
		 */
		isFresh(placement)
		{
			const key = getKey(placement);
			if (key === null)
			{
				return false;
			}

			try
			{
				const value = this.#getStorage().get(key);
				const record = typeof value === 'string' ? JSON.parse(value) : null;
				if (!Number.isSafeInteger(record?.until) || !Number.isSafeInteger(record?.storedAt))
				{
					return false;
				}

				const nowMs = this.#clock();

				return nowMs < record.until && nowMs >= record.storedAt;
			}
			catch
			{
				return false;
			}
		}

		/**
		 * @param {string} placement
		 * @param {{ now: unknown, retryAt: unknown }} moments the server moment and the moment the answer of
		 * the place may change, UTC seconds; anything but a whole distance within an hour writes nothing
		 */
		remember(placement, { now, retryAt })
		{
			const key = getKey(placement);
			if (key === null || !Number.isSafeInteger(now) || !Number.isSafeInteger(retryAt))
			{
				return;
			}

			const ttl = retryAt - now;
			if (ttl <= 0 || ttl > MAX_TTL_SECONDS)
			{
				return;
			}

			try
			{
				const storedAt = this.#clock();
				this.#getStorage().set(key, JSON.stringify({ until: storedAt + ttl * 1000, storedAt }));
			}
			catch (error)
			{
				console.error(error);
			}
		}

		/**
		 * @return {JSSharedStorage}
		 */
		#getStorage()
		{
			this.#storage ??= this.#application.sharedStorage(STORAGE_ID);

			return this.#storage;
		}
	}

	module.exports = { EmptyAnswerCache, MAX_TTL_SECONDS };
});
