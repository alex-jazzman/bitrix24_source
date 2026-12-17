/**
 * @module utils/dismiss/src/dismiss-service
 */
jn.define('utils/dismiss/src/dismiss-service', (require, exports, module) => {
	const {
		DismissStore,
		DismissPendingKind,
		normalizeCode,
		normalizeTerm,
	} = require('utils/dismiss/src/dismiss-store');
	const { DismissLoader } = require('utils/dismiss/src/dismiss-loader');
	const { DismissSync } = require('utils/dismiss/src/dismiss-sync');

	/**
	 * The server list adds to what the context knows instead of replacing it: an answer formed before
	 * the dismissal, or emptied by a failed request, must not bring the element back.
	 *
	 * @param {string[]} codes
	 * @param {number} revision
	 * @param {Record<string, number>} until
	 */
	const mergeCodes = (codes, revision, until) => {
		DismissStore.setCodes(codes, revision, until);
	};

	/**
	 * The server refuses a term not later than its own clock with DISMISS_UNTIL_INVALID; the device clock
	 * stands in for it here, the way an invalid code is dropped before the request.
	 *
	 * @param {unknown} until
	 * @return {boolean}
	 */
	const isAcceptableTerm = (until) => until === null || (normalizeTerm(until) !== null && until * 1000 > Date.now());

	// The loader holds the single request of the context and drops it on failure, so retrying a failed
	// attempt is its job — gating this on a loaded flag would freeze the store on an empty list.
	const ensureLoaded = async () => {
		const cacheId = DismissLoader.getCacheId();
		const { codes, until, revision } = await DismissLoader.loadSnapshot();
		if (DismissLoader.getCacheId() === cacheId)
		{
			mergeCodes(codes, revision, until);
		}
	};

	DismissSync.subscribe((code, revision, failed, until = null) => {
		if (failed)
		{
			DismissStore.dropRemote(code);
		}
		else if (revision === undefined)
		{
			DismissStore.addCode(code, DismissPendingKind.REMOTE, until);
		}
		else
		{
			DismissStore.confirmCode(code, revision, until);
		}
	});

	class DismissService
	{
		/**
		 * A dated dismissal is checked against the device clock.
		 *
		 * @param {string} code
		 * @return {Promise<boolean>}
		 */
		static async isDismissed(code)
		{
			const normalized = normalizeCode(code);
			if (normalized === null)
			{
				return false;
			}

			const cacheId = DismissLoader.getCacheId();
			await ensureLoaded();
			if (DismissLoader.getCacheId() !== cacheId)
			{
				return false;
			}

			return DismissStore.hasCode(normalized) || DismissLoader.hasConfirmed(normalized);
		}

		/**
		 * @param {string} code
		 * @return {Promise<boolean>}
		 */
		static async isVisible(code)
		{
			return !(await DismissService.isDismissed(code));
		}

		/**
		 * Optimistic in memory: the code is hidden at once and a failed request does not bring it back.
		 *
		 * The record of the cache, though, is shared by every context of the application and lives a
		 * day, and a warm record is served without a request - so a list written into it short of the
		 * codes closed earlier brings them all back for that day. The list of the answer is the list
		 * the server holds after the dismissal. A confirmed code also gets its own cache key, so a stale
		 * list written by another context cannot make that code visible again. A failed request answers
		 * with an empty list, which is indistinguishable from an empty list of the server; what tells
		 * them apart is the code itself, which the answer of a dismissal that reached the server always
		 * carries.
		 *
		 * Without a term the dismissal is permanent; a term that is not whole seconds in the future
		 * dismisses nothing.
		 *
		 * @param {string} code
		 * @param {{ until?: number|null }} [options] until — Unix seconds, UTC
		 * @return {Promise<void>}
		 */
		static async dismiss(code, { until = null } = {})
		{
			const normalized = normalizeCode(code);

			if (normalized === null || !isAcceptableTerm(until))
			{
				return;
			}

			const token = Symbol('dismiss-write');
			DismissStore.addCode(normalized, DismissPendingKind.LOCAL, until, token);
			DismissSync.publish(normalized, undefined, until);
			const cacheId = DismissLoader.getCacheId();

			const {
				codes,
				until: answerUntil,
				revision,
			} = await DismissLoader.sendDismissSnapshot(normalized, until);

			if (DismissLoader.getCacheId() !== cacheId)
			{
				return;
			}

			if (!codes.includes(normalized))
			{
				DismissSync.publishFailure(normalized);

				return;
			}

			// The answer holds the term the server keeps, so it is what goes on from here.
			const term = answerUntil[normalized] ?? null;
			mergeCodes(codes, revision, answerUntil);
			DismissStore.confirmCode(normalized, revision, term, token);
			DismissLoader.markConfirmed(normalized, revision, term);
			DismissLoader.saveCodes(codes, revision, answerUntil);
			DismissSync.publish(normalized, revision, term);
		}
	}

	module.exports = { DismissService };
});
