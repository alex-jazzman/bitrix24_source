/**
 * @module settings-v2/notification-schedule/runtime/src/state
 */
jn.define('settings-v2/notification-schedule/runtime/src/state', (require, exports, module) => {
	const { clone, isEqual } = require('utils/object');
	const { Type } = require('type');
	const NotificationScheduleStateChange = Object.freeze({
		HYDRATE: 'hydrate',
		REFRESH: 'refresh',
		START_EDITING: 'startEditing',
		DRAFT: 'draft',
		SAVE: 'save',
		CONFLICT: 'conflict',
		AUTOMATIC_UNAVAILABLE: 'automaticUnavailable',
		FEATURE_DISABLED: 'featureDisabled',
		SAVE_FAILURE: 'saveFailure',
		REBASE: 'rebase',
		DISCARD: 'discard',
		UNKNOWN: 'unknown',
	});

	const normalizeExceptionSourceIds = (snapshot, sourceIds) => {
		const availableIds = new Set(snapshot?.sources?.map((source) => source.id) ?? []);

		return [...new Set(sourceIds)].filter((sourceId) => availableIds.has(sourceId));
	};

	const createDraft = (snapshot) => ({
		automaticEnabled: snapshot.automatic.enabled,
		rules: snapshot.rules.map((rule) => ({
			id: rule.id,
			active: rule.active,
			name: rule.name,
			icon: rule.icon,
			days: [...rule.days],
			startMinute: rule.startMinute,
			endMinute: rule.endMinute,
		})),
		exceptionSourceIds: normalizeExceptionSourceIds(snapshot, snapshot.exceptionSourceIds),
	});

	class NotificationScheduleState
	{
		constructor()
		{
			this.value = {
				snapshot: null,
				draft: null,
				draftBaseRevision: null,
				conflict: null,
				isSynchronized: false,
				shouldClose: false,
				lastErrorCode: null,
			};
			this.listeners = new Set();
		}

		/** @return {PushScheduleStateValue} */
		getValue()
		{
			return clone(this.value);
		}

		/** @return {PushScheduleDto|null} */
		getSnapshot()
		{
			return clone(this.value.snapshot);
		}

		/** @return {PushScheduleDraft|null} */
		getDraft()
		{
			return clone(this.value.draft);
		}

		/**
		 * @param {PushScheduleDto|null} snapshot
		 * @return {boolean}
		 */
		hydrate(snapshot)
		{
			if (this.value.snapshot !== null || snapshot === null)
			{
				return false;
			}

			return this.update({ snapshot }, NotificationScheduleStateChange.HYDRATE);
		}

		/**
		 * @param {PushScheduleDto} snapshot
		 * @return {boolean}
		 */
		applyRefreshSuccess(snapshot)
		{
			if (snapshot.available !== true)
			{
				return this.update({
					snapshot,
					draft: null,
					draftBaseRevision: null,
					conflict: null,
					isSynchronized: true,
					shouldClose: true,
					lastErrorCode: 'FEATURE_DISABLED',
				}, NotificationScheduleStateChange.FEATURE_DISABLED);
			}

			if (this.isStaleSnapshot(snapshot))
			{
				return false;
			}

			const conflict = this.getDraftConflict(snapshot);

			return this.update({
				snapshot,
				conflict,
				isSynchronized: true,
				shouldClose: false,
				lastErrorCode: conflict === null ? null : 'REVISION_CONFLICT',
			}, NotificationScheduleStateChange.REFRESH);
		}

		/**
		 * @param {string|number} errorCode
		 * @return {boolean}
		 */
		applyRefreshFailure(errorCode)
		{
			return this.update({
				isSynchronized: false,
				lastErrorCode: errorCode,
			}, NotificationScheduleStateChange.REFRESH);
		}

		/** @return {PushScheduleDraft|null} */
		startEditing()
		{
			if (
				!this.value.isSynchronized
				|| this.value.shouldClose
				|| this.value.conflict !== null
			)
			{
				return null;
			}

			if (this.value.draft !== null)
			{
				return this.getDraft();
			}

			if (this.value.snapshot === null)
			{
				return null;
			}

			const draft = createDraft(this.value.snapshot);
			this.update({
				draft,
				draftBaseRevision: this.value.snapshot.revision,
			}, NotificationScheduleStateChange.START_EDITING);

			return clone(draft);
		}

		/**
		 * @param {PushScheduleDraft} draft
		 * @return {boolean}
		 */
		setDraft(draft)
		{
			if (
				!Type.isPlainObject(draft)
				|| !Type.isBoolean(draft.automaticEnabled)
				|| !Type.isArray(draft.rules)
				|| !Type.isArray(draft.exceptionSourceIds)
			)
			{
				return false;
			}

			return this.update({
				draft: {
					...draft,
					exceptionSourceIds: normalizeExceptionSourceIds(
						this.value.snapshot,
						draft.exceptionSourceIds,
					),
				},
				draftBaseRevision: this.value.draftBaseRevision ?? this.value.snapshot?.revision ?? null,
			}, NotificationScheduleStateChange.DRAFT);
		}

		/** @return {PushScheduleSaveParams|null} */
		getSaveParams()
		{
			if (!this.canSave())
			{
				return null;
			}

			return {
				revision: this.value.draftBaseRevision,
				automaticEnabled: this.value.draft.automaticEnabled,
				rules: clone(this.value.draft.rules),
				exceptionSourceIds: normalizeExceptionSourceIds(
					this.value.snapshot,
					this.value.draft.exceptionSourceIds,
				),
			};
		}

		/** @return {PushScheduleSaveParams|null} */
		getRetrySaveParams()
		{
			if (
				this.value.snapshot?.available !== true
				|| this.value.draft === null
				|| this.value.draftBaseRevision !== this.value.snapshot.revision
				|| this.value.conflict !== null
				|| this.value.shouldClose
			)
			{
				return null;
			}

			return {
				revision: this.value.draftBaseRevision,
				automaticEnabled: this.value.draft.automaticEnabled,
				rules: clone(this.value.draft.rules),
				exceptionSourceIds: normalizeExceptionSourceIds(
					this.value.snapshot,
					this.value.draft.exceptionSourceIds,
				),
			};
		}

		/**
		 * @param {PushScheduleDto} snapshot
		 * @param {boolean} preserveDraft
		 * @return {boolean}
		 */
		applySaveSuccess(snapshot, preserveDraft = false)
		{
			if (this.isStaleSnapshot(snapshot))
			{
				return false;
			}

			return this.update({
				snapshot,
				draft: preserveDraft ? this.value.draft : null,
				draftBaseRevision: preserveDraft ? snapshot.revision : null,
				conflict: null,
				isSynchronized: true,
				shouldClose: false,
				lastErrorCode: null,
			}, NotificationScheduleStateChange.SAVE);
		}

		/**
		 * @param {PushScheduleDto} snapshot
		 * @return {boolean}
		 */
		applyConflict(snapshot)
		{
			const currentSnapshot = this.isStaleSnapshot(snapshot)
				? this.value.snapshot
				: snapshot
			;

			return this.update({
				snapshot: currentSnapshot,
				conflict: { currentRevision: currentSnapshot.revision },
				isSynchronized: true,
				lastErrorCode: 'REVISION_CONFLICT',
			}, NotificationScheduleStateChange.CONFLICT);
		}

		/**
		 * @param {PushScheduleDto} snapshot
		 * @return {boolean}
		 */
		applyAutomaticModeUnavailable(snapshot)
		{
			if (this.isStaleSnapshot(snapshot))
			{
				return false;
			}

			let draft = this.value.draft === null
				? null
				: {
					...this.value.draft,
					automaticEnabled: snapshot.automatic.enabled,
				};
			if (draft !== null && isEqual(draft, createDraft(snapshot)))
			{
				draft = null;
			}

			return this.update({
				snapshot,
				draft,
				draftBaseRevision: draft === null ? null : snapshot.revision,
				conflict: null,
				isSynchronized: true,
				shouldClose: false,
				lastErrorCode: 'AUTOMATIC_MODE_UNAVAILABLE',
			}, NotificationScheduleStateChange.AUTOMATIC_UNAVAILABLE);
		}

		/** @return {boolean} */
		applyFeatureDisabled()
		{
			return this.update({
				isSynchronized: false,
				shouldClose: true,
				lastErrorCode: 'FEATURE_DISABLED',
			}, NotificationScheduleStateChange.FEATURE_DISABLED);
		}

		/**
		 * @param {string|number} errorCode
		 * @return {boolean}
		 */
		applySaveFailure(errorCode)
		{
			return this.update({
				isSynchronized: true,
				shouldClose: false,
				lastErrorCode: errorCode,
			}, NotificationScheduleStateChange.SAVE_FAILURE);
		}

		/**
		 * @param {object} [options]
		 * @param {number|null} [options.pendingDeleteRuleId]
		 * @return {boolean}
		 */
		rebase({ pendingDeleteRuleId = null } = {})
		{
			if (this.value.conflict === null || this.value.draft === null)
			{
				return false;
			}

			const currentRuleIds = new Set(this.value.snapshot.rules.map((rule) => rule.id));
			const draft = {
				...this.value.draft,
				rules: this.value.draft.rules.map((rule) => ({
					...rule,
					id: currentRuleIds.has(rule.id) || rule.id === pendingDeleteRuleId ? rule.id : null,
				})),
			};

			return this.update({
				draft,
				draftBaseRevision: this.value.snapshot.revision,
				conflict: null,
				lastErrorCode: null,
			}, NotificationScheduleStateChange.REBASE);
		}

		/** @return {boolean} */
		discard()
		{
			return this.update({
				draft: null,
				draftBaseRevision: null,
				conflict: null,
				shouldClose: false,
				lastErrorCode: null,
			}, NotificationScheduleStateChange.DISCARD);
		}

		/** @return {boolean} */
		canSave()
		{
			return this.value.snapshot?.available === true
				&& this.value.draft !== null
				&& this.value.draftBaseRevision === this.value.snapshot.revision
				&& this.value.conflict === null
				&& this.value.isSynchronized
				&& !this.value.shouldClose
			;
		}

		/**
		 * @param {PushScheduleDto} snapshot
		 * @return {boolean}
		 */
		isStaleSnapshot(snapshot)
		{
			return this.value.snapshot !== null
				&& snapshot.revision < this.value.snapshot.revision
			;
		}

		/**
		 * @param {PushScheduleDto} snapshot
		 * @return {PushScheduleConflict|null}
		 */
		getDraftConflict(snapshot)
		{
			if (
				this.value.draft === null
				|| this.value.draftBaseRevision === null
				|| this.value.draftBaseRevision === snapshot.revision
			)
			{
				return this.value.conflict;
			}

			return { currentRevision: snapshot.revision };
		}

		/**
		 * @param {PushScheduleStateListener} listener
		 * @return {() => void}
		 */
		subscribe(listener)
		{
			this.listeners.add(listener);

			return () => {
				this.listeners.delete(listener);
			};
		}

		/**
		 * @param {Partial<PushScheduleStateValue>} patch
		 * @param {string} changeType
		 * @return {boolean}
		 */
		update(patch, changeType = NotificationScheduleStateChange.UNKNOWN)
		{
			const nextValue = {
				...this.value,
				...clone(patch),
			};

			if (isEqual(this.value, nextValue))
			{
				return false;
			}

			this.value = nextValue;
			const state = this.getValue();
			this.listeners.forEach((listener) => listener(state, changeType));

			return true;
		}
	}

	module.exports = {
		NotificationScheduleState,
		NotificationScheduleStateChange,
		normalizeExceptionSourceIds,
	};
});
