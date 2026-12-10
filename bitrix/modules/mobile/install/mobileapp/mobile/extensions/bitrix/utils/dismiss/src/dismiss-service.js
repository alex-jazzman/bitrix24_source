/**
 * @module utils/dismiss/src/dismiss-service
 */
jn.define('utils/dismiss/src/dismiss-service', (require, exports, module) => {
	const { DismissStore, DismissPendingKind, normalizeCode } = require('utils/dismiss/src/dismiss-store');
	const { DismissLoader } = require('utils/dismiss/src/dismiss-loader');
	const { DismissSync } = require('utils/dismiss/src/dismiss-sync');

	/**
	 * The server list adds to what the context knows instead of replacing it: an answer formed before
	 * the dismissal, or emptied by a failed request, must not bring the element back.
	 *
	 * @param {string[]} codes
	 */
	const mergeCodes = (codes, revision) => {
		DismissStore.setCodes(codes, revision);
	};

	// The loader holds the single request of the context and drops it on failure, so retrying a failed
	// attempt is its job — gating this on a loaded flag would freeze the store on an empty list.
	const ensureLoaded = async () => {
		const cacheId = DismissLoader.getCacheId();
		const { codes, revision } = await DismissLoader.loadSnapshot();
		if (DismissLoader.getCacheId() === cacheId)
		{
			mergeCodes(codes, revision);
		}
	};

	DismissSync.subscribe((code, revision, failed) => {
		if (failed)
		{
			DismissStore.dropRemote(code);
		}
		else if (revision === undefined)
		{
			DismissStore.addCode(code, DismissPendingKind.REMOTE);
		}
		else
		{
			DismissStore.confirmCode(code, revision);
		}
	});

	class DismissService
	{
		/**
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
		 * @param {string} code
		 * @return {Promise<void>}
		 */
		static async dismiss(code)
		{
			const normalized = normalizeCode(code);

			if (normalized === null)
			{
				return;
			}

			DismissStore.addCode(normalized);
			DismissSync.publish(normalized);
			const cacheId = DismissLoader.getCacheId();

			const { codes, revision } = await DismissLoader.sendDismissSnapshot(normalized);

			if (DismissLoader.getCacheId() !== cacheId)
			{
				return;
			}

			if (!codes.includes(normalized))
			{
				DismissSync.publishFailure(normalized);

				return;
			}

			mergeCodes(codes, revision);
			DismissLoader.markConfirmed(normalized, revision);
			DismissLoader.saveCodes(codes, revision);
			DismissSync.publish(normalized, revision);
		}
	}

	module.exports = { DismissService };
});
