import { Runtime, Type } from 'main.core';
import { defineStore } from 'ui.vue3.pinia';

import { TestRunErrorCode } from '../api';

export const activityRefKey = (ref) => JSON.stringify([ref.blockId, ref.constructionId ?? null]);

const pathKey = (path) => JSON.stringify(path);

const schemaOf = (form) => JSON.stringify([
	form.allowedModes,
	form.testAvailable,
	form.pinAvailable,
	form.targets.map(({ id, field, source }) => [id, field, source]),
	form.outputs.map(({ Id, Type: type, Multiple }) => [Id, type, Multiple ?? false]),
	form.ports.map(({ id }) => id),
]);

const EMPTY_PIN = Object.freeze({ values: {}, portId: null });

export const isPinPortChosen = (form, pin) => (
	(pin.portId === null && form.ports.length <= 1) || form.ports.some(({ id }) => id === pin.portId)
);

const toActivityRef = ({ blockId, constructionId }) => (
	Type.isStringFilled(constructionId) ? { blockId, constructionId } : { blockId }
);

export const useNodeSettingsStore = defineStore('bizprocdesigner-editor-test-run-node-settings', {
	state: () => ({
		templateId: 0,
		draftId: 0,
		generation: 0,
		scopeGeneration: 0,
		entries: {},
		refs: {},
		pinnedRefs: [],
		pinnedRevision: 0,
	}),
	getters: {
		refStateOf: (state) => (ref) => state.refs[activityRefKey(ref)] ?? null,
		entryOf: (state) => (ref) => {
			const path = state.refs[activityRefKey(ref)]?.path;

			return path ? state.entries[pathKey(path)] ?? null : null;
		},
		rootPinnedBlockIds: (state) => new Set(
			state.pinnedRefs.filter((ref) => !ref.constructionId).map((ref) => ref.blockId),
		),
	},
	actions: {
		setScope(templateId, draftId)
		{
			if (this.templateId === templateId && this.draftId === draftId)
			{
				return;
			}

			if (this.templateId !== templateId)
			{
				this.pinnedRefs = [];
			}

			this.templateId = templateId;
			this.draftId = draftId;
			this.entries = {};
			this.refs = {};
			this.invalidate();
			this.scopeGeneration = this.generation;
		},
		invalidate()
		{
			this.generation++;
			this.pinnedRevision++;
		},
		applyPinnedActivities(refs, revision)
		{
			if (!Type.isArray(refs) || revision !== this.pinnedRevision)
			{
				return;
			}

			this.pinnedRefs = refs.map((ref) => toActivityRef(ref));
			this.pinnedRevision++;
		},
		startLoading(ref)
		{
			const key = activityRefKey(ref);
			const previous = this.refs[key];
			const error = previous?.error?.code === TestRunErrorCode.accessDenied ? previous.error : null;
			this.refs[key] = { path: previous?.path ?? null, loading: true, error };
		},
		failLoad(ref, error, generation)
		{
			if (generation !== this.generation)
			{
				return;
			}

			const key = activityRefKey(ref);
			this.refs[key] = { path: this.refs[key]?.path ?? null, loading: false, error };
		},
		applyForm(ref, form, generation)
		{
			if (generation !== this.generation)
			{
				return;
			}

			this.refs[activityRefKey(ref)] = { path: form ? [...form.activityPath] : null, loading: false, error: null };
			if (!form)
			{
				return;
			}

			const key = pathKey(form.activityPath);
			const entry = this.entries[key];
			if (!entry?.dirty)
			{
				this.entries[key] = {
					ref: { ...ref },
					form: Runtime.clone(form),
					confirmed: Runtime.clone(form.settings),
					values: Runtime.clone(form.settings),
					dirty: false,
					saving: entry?.saving ?? false,
					error: null,
					editRevision: entry?.editRevision ?? 0,
				};

				return;
			}

			const isSameSettings = schemaOf(entry.form) === schemaOf(form)
				&& entry.form.settingsRevision === form.settingsRevision;
			entry.form = Runtime.clone(form);
			entry.confirmed = Runtime.clone(form.settings);
			if (!isSameSettings)
			{
				entry.error = { code: TestRunErrorCode.settingsChanged, message: '' };
			}
			else if (entry.error?.code === TestRunErrorCode.draftChanged)
			{
				entry.error = null;
			}
		},
		edit(ref, patch)
		{
			const entry = this.entryOf(ref);
			if (!entry)
			{
				return false;
			}

			const mode = patch?.mode ?? entry.values?.mode ?? entry.form.allowedModes[0];
			if (patch !== null && (mode === undefined || (mode === 'pin' && !entry.form.pinAvailable)))
			{
				return false;
			}

			const isPin = patch !== null && mode === 'pin';
			const pin = isPin ? Runtime.clone(patch.pin ?? entry.values?.pin ?? EMPTY_PIN) : null;
			entry.values = patch === null ? null : {
				mode,
				targets: { ...entry.values?.targets, ...Runtime.clone(patch.targets ?? {}) },
				...(pin === null ? {} : { pin }),
			};
			entry.dirty = true;
			entry.error = pin === null || isPinPortChosen(entry.form, pin)
				? null
				: { code: TestRunErrorCode.invalidValues, message: '' };
			entry.editRevision++;

			return true;
		},
		beginSave(ref)
		{
			const entry = this.entryOf(ref);
			if (!entry?.dirty || entry.error)
			{
				return null;
			}

			entry.saving = true;

			return {
				form: Runtime.clone(entry.form),
				values: Runtime.clone(entry.values),
				editRevision: entry.editRevision,
			};
		},
		confirm(ref, editRevision, form, generation)
		{
			const entry = this.entryOf(ref);
			if (!entry)
			{
				return;
			}

			entry.saving = false;
			if (generation < this.scopeGeneration)
			{
				return;
			}

			entry.form = Runtime.clone(form);
			entry.confirmed = Runtime.clone(form.settings);
			if (entry.editRevision === editRevision)
			{
				entry.values = Runtime.clone(form.settings);
				entry.dirty = false;
				entry.error = null;
			}
		},
		fail(ref, error, generation)
		{
			const entry = this.entryOf(ref);
			if (!entry)
			{
				return;
			}

			entry.saving = false;
			if (generation >= this.scopeGeneration)
			{
				entry.error = error;
			}
		},
	},
});
