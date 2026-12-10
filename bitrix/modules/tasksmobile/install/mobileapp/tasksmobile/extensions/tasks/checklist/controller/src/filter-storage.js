/** @module tasks/checklist/controller/src/filter-storage */
jn.define('tasks/checklist/controller/src/filter-storage', (require, exports, module) => {
	const { guid } = require('utils/guid');

	const STORAGE_KEY = 'tasks.checklist.filter';
	const WRITE_KEY = 'tasks.checklist.hideCompleted.write';

	// a published intent stops blocking server reads on its own, including when its context is killed mid-request
	const WRITE_LIFETIME = 60_000;

	/**
	 * The device-local filter cache provides an immediate value before server settings are loaded.
	 * `onlyMine` remains local, while the server is the source of truth for `hideCompleted`.
	 *
	 * @param {number|string} userId
	 * @return {string}
	 */
	const storageKey = (userId) => `${STORAGE_KEY}.${Number(userId) || 0}`;

	/**
	 * @param {number|string} userId
	 * @return {string}
	 */
	const writeStorageKey = (userId) => `${WRITE_KEY}.${Number(userId) || 0}`;

	/**
	 * @param {ChecklistConditions} [filter]
	 * @return {ChecklistConditions}
	 */
	const normalize = (filter) => ({
		onlyMine: Boolean(filter?.onlyMine),
		hideCompleted: Boolean(filter?.hideCompleted),
	});

	/**
	 * @param {number|string} userId
	 * @return {ChecklistConditions}
	 */
	const readChecklistFilter = (userId) => normalize(Application.storage.getObject(storageKey(userId), {}));

	/**
	 * @param {number|string} userId
	 * @param {ChecklistConditions} filter
	 */
	const saveChecklistFilter = (userId, filter) => {
		Application.storage.setObject(storageKey(userId), normalize(filter));
	};

	/**
	 * A card opens in its own JS context, so the write queue of one context is invisible to the others -
	 * the recent user intent is published to the shared storage instead. `writeId` identifies one publication,
	 * while `hideCompleted` holds the value the user is waiting for.
	 *
	 * @param {number|string} userId
	 * @return {ChecklistHideCompletedWrite}
	 */
	const readHideCompletedWrite = (userId) => {
		const record = Application.storage.getObject(writeStorageKey(userId), {});
		const startedAt = Number(record.startedAt) || 0;

		return {
			writeId: typeof record.writeId === 'string' ? record.writeId : '',
			startedAt,
			hideCompleted: record.hideCompleted === true,
			pending: record.pending === true && Date.now() - startedAt < WRITE_LIFETIME,
		};
	};

	/**
	 * @param {number|string} userId
	 * @param {boolean} hideCompleted
	 * @return {string} the id of this publication
	 */
	const startHideCompletedWrite = (userId, hideCompleted) => {
		const writeId = guid();

		Application.storage.setObject(writeStorageKey(userId), {
			writeId,
			startedAt: Date.now(),
			hideCompleted: Boolean(hideCompleted),
			pending: true,
		});

		return writeId;
	};

	/**
	 * Releasing the marker is scoped to one publication: an intent published by another JS context
	 * between the read and the write carries its own `writeId` and must survive this completion.
	 *
	 * @param {number|string} userId
	 * @param {string} writeId the id returned by the matching `startHideCompletedWrite`
	 * @return {ChecklistHideCompletedWrite} the latest published intent
	 */
	const finishHideCompletedWrite = (userId, writeId) => {
		const current = readHideCompletedWrite(userId);
		const isOwnMarker = current.writeId !== '' && current.writeId === writeId;
		if (!isOwnMarker)
		{
			return current;
		}

		const finished = { ...current, pending: false };
		Application.storage.setObject(writeStorageKey(userId), finished);

		return finished;
	};

	/**
	 * The server answers with the value it held when the read started, so a write overlapping that read
	 * makes the answer stale - including a write issued by another JS context.
	 *
	 * @param {number|string} userId
	 * @param {ChecklistHideCompletedWrite} snapshot
	 * @return {boolean}
	 */
	const hasHideCompletedWriteSince = (userId, snapshot) => {
		const current = readHideCompletedWrite(userId);

		return snapshot.pending || current.pending || snapshot.writeId !== current.writeId;
	};

	module.exports = {
		readChecklistFilter,
		saveChecklistFilter,
		readHideCompletedWrite,
		startHideCompletedWrite,
		finishHideCompletedWrite,
		hasHideCompletedWriteSince,
	};
});
