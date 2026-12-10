/**
 * @module diagnostic-log/src/availability
 */
jn.define('diagnostic-log/src/availability', (require, exports, module) => {
	const MIN_ANDROID_BUILD = 2443;
	const MIN_IOS_VERSION = 15;
	const DEFAULT_RETRY_DELAY_MS = 60000;
	const DEFAULT_ANSWER_TTL_MS = 60 * 60 * 1000;

	/**
	 * @param {{ platform: string, buildVersion: string, osVersion: string, hasDatabaseTable: boolean }} params
	 * @return {boolean}
	 */
	const isStorageSupported = ({ platform, buildVersion, osVersion, hasDatabaseTable }) => {
		if (hasDatabaseTable !== true)
		{
			return false;
		}

		if (platform === 'android')
		{
			return Number.parseInt(buildVersion, 10) >= MIN_ANDROID_BUILD;
		}

		return platform === 'ios' && Number.parseInt(osVersion, 10) >= MIN_IOS_VERSION;
	};

	// A bare boolean is the previous format of the shared answer, saved without its time: known, but expired.
	const toAnswer = (value) => {
		if (typeof value === 'boolean')
		{
			return { isEnabled: value, receivedAt: Number.NEGATIVE_INFINITY };
		}

		const isAnswer = typeof value?.isEnabled === 'boolean' && Number.isFinite(value.receivedAt);

		return isAnswer ? { isEnabled: value.isEnabled, receivedAt: value.receivedAt } : null;
	};

	const readSharedAnswer = async (sharedStorage, key) => {
		try
		{
			return toAnswer(await sharedStorage.get(key));
		}
		catch
		{
			return null;
		}
	};

	const readSharedAnswerSync = (sharedStorage, key) => {
		try
		{
			return toAnswer(sharedStorage.getSync?.(key));
		}
		catch
		{
			return null;
		}
	};

	// Anything but a boolean is a failed request, not a "disabled" answer to share with the other contexts.
	const requestAnswer = async (request) => {
		try
		{
			const answer = await request();

			return typeof answer === 'boolean' ? answer : null;
		}
		catch
		{
			return null;
		}
	};

	const saveSharedAnswer = async (sharedStorage, key, value) => {
		try
		{
			await sharedStorage.set(key, value);
		}
		catch
		{
			// A lost write only costs the other contexts a request of their own.
		}
	};

	/**
	 * An answer of the server, enabled or disabled, holds for `answerTtlMs` (an hour by default) after it was
	 * received. An expired answer never permits writing: until a new one comes, `isAvailable` answers false,
	 * so the option turned off on the portal stops the writes within `answerTtlMs` of the last answer.
	 *
	 * @param {{
	 *     isSupported: () => boolean,
	 *     request: () => Promise<boolean>,
	 *     sharedStorage: {
	 *         get: (key: string) => Promise<unknown>,
	 *         set: (key: string, value: { isEnabled: boolean, receivedAt: number }) => Promise<void>,
	 *         getSync?: (key: string) => unknown,
	 *     },
	 *     key: string,
	 *     now?: () => number,
	 *     retryDelayMs?: number,
	 *     answerTtlMs?: number,
	 * }} options
	 * @return {{ isAvailable: () => Promise<boolean>, getKnownAvailability: () => boolean | null }}
	 */
	const createAvailability = ({
		isSupported,
		request,
		sharedStorage,
		key,
		now = Date.now,
		retryDelayMs = DEFAULT_RETRY_DELAY_MS,
		answerTtlMs = DEFAULT_ANSWER_TTL_MS,
	}) => {
		let supported = null;
		let knownAnswer = null;
		let pendingAnswer = null;
		let pausedUntil = 0;

		const checkSupport = () => {
			try
			{
				supported ??= isSupported() === true;
			}
			catch
			{
				return false;
			}

			return supported;
		};

		const hasFreshAnswer = () => {
			if (knownAnswer === null)
			{
				return false;
			}

			const age = now() - knownAnswer.receivedAt;

			// A clock set back must not stretch the lifetime of the answer.
			return age >= 0 && age < answerTtlMs;
		};

		const acceptIfNewer = (answer) => {
			if (answer !== null && (knownAnswer === null || answer.receivedAt > knownAnswer.receivedAt))
			{
				knownAnswer = answer;
			}
		};

		const fetchAnswer = async () => {
			acceptIfNewer(await readSharedAnswer(sharedStorage, key));
			if (hasFreshAnswer())
			{
				return knownAnswer.isEnabled;
			}

			const serverAnswer = await requestAnswer(request);
			if (serverAnswer === null)
			{
				pausedUntil = now() + retryDelayMs;

				return false;
			}

			knownAnswer = { isEnabled: serverAnswer, receivedAt: now() };
			await saveSharedAnswer(sharedStorage, key, knownAnswer);

			return serverAnswer;
		};

		const resolveAvailability = async () => {
			if (!checkSupport())
			{
				return false;
			}

			if (hasFreshAnswer())
			{
				return knownAnswer.isEnabled;
			}

			if (now() < pausedUntil)
			{
				return false;
			}

			pendingAnswer ??= fetchAnswer().finally(() => {
				pendingAnswer = null;
			});

			return pendingAnswer;
		};

		/**
		 * The answer known to this context or saved by the others, without waiting and without a request:
		 * only a fresh one, null while there is none.
		 *
		 * @return {boolean|null}
		 */
		const getKnownAvailability = () => {
			if (!checkSupport())
			{
				return false;
			}

			if (!hasFreshAnswer())
			{
				acceptIfNewer(readSharedAnswerSync(sharedStorage, key));
			}

			return hasFreshAnswer() ? knownAnswer.isEnabled : null;
		};

		return {
			isAvailable: () => resolveAvailability().catch(() => false),
			getKnownAvailability,
		};
	};

	module.exports = { isStorageSupported, createAvailability };
});
