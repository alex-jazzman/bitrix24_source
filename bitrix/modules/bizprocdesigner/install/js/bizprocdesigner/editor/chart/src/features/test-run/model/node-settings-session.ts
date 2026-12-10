import { EventEmitter } from 'main.core.events';
import { watch } from 'ui.vue3';

import { DIAGRAM_EVENTS } from '../../../entities/blocks/constants';
import { diagramStore } from '../../../entities/blocks/stores/diagram';
import {
	activityRefKey,
	testRunApi,
	TestRunErrorCode,
	useNodeSettingsStore,
	useTestRunStore,
} from '../../../entities/test-run';
import { getErrorCode, getErrorMessage } from '../../../shared/utils/response';
import { canRestoreTestRun } from '../composables/use-test-run-watch';

export const NODE_SETTINGS_SESSION_KEY = Symbol('bizprocdesigner-editor-test-run-node-settings-session');

const SAVE_DELAY_MS = 800;
const CONFLICT_CODES = new Set([TestRunErrorCode.draftChanged, TestRunErrorCode.settingsChanged]);

const reloadTestRunStatus = () => (canRestoreTestRun() ? useTestRunStore().loadStatus() : Promise.resolve());

const toError = (error) => ({
	code: getErrorCode(error) ?? '',
	message: getErrorMessage(error) ?? '',
});

function createKeyedQueue(delayMs)
{
	const timers = new Map();
	const chains = new Map();

	const cancelTimers = () => {
		timers.forEach((timer) => clearTimeout(timer));
		timers.clear();
	};

	return {
		cancelTimers,
		enqueue(ref, task)
		{
			const key = activityRefKey(ref);
			const run = (chains.get(key) ?? Promise.resolve()).then(task, task);
			chains.set(key, run);

			return run;
		},
		schedule(ref, task)
		{
			const key = activityRefKey(ref);
			clearTimeout(timers.get(key));
			timers.set(key, setTimeout(() => {
				timers.delete(key);
				task();
			}, delayMs));
		},
	};
}

async function readForm({ api, diagram, store, isDisposed }, ref)
{
	await diagram.draftSaveQueue;
	if (isDisposed() || diagram.templateId <= 0)
	{
		return;
	}

	const generation = store.generation;
	store.startLoading(ref);
	try
	{
		const { form } = await api.getNodeSettings({ templateId: diagram.templateId, activityRef: ref });
		store.applyForm(ref, form, generation);
	}
	catch (error)
	{
		store.failLoad(ref, toError(error), generation);
	}
}

async function writeForm(context, ref, onConflict)
{
	const { api, diagram, store, isDisposed, reloadStatus } = context;
	await diagram.draftSaveQueue;
	if (isDisposed() || diagram.isWriteLocked)
	{
		return false;
	}

	const draftRevision = store.entryOf(ref)?.form.draftRevision;
	if (diagram.draftRevision > 0 && draftRevision !== undefined && draftRevision !== diagram.draftRevision)
	{
		await readForm(context, ref);
	}

	const generation = store.generation;
	const pinnedRevision = store.pinnedRevision;
	const pending = store.beginSave(ref);
	if (!pending)
	{
		return !store.entryOf(ref)?.error;
	}

	try
	{
		const { form, settingsPinnedActivities } = await api.saveNodeSettings({
			templateId: diagram.templateId,
			activityRef: ref,
			draftId: pending.form.draftId,
			draftRevision: pending.form.draftRevision,
			expectedSettingsRevision: pending.form.settingsRevision,
			settings: pending.values,
		});
		store.confirm(ref, pending.editRevision, form, generation);
		if (generation === store.generation && pinnedRevision === store.pinnedRevision)
		{
			store.applyPinnedActivities(settingsPinnedActivities, pinnedRevision);
		}
		else if (generation === store.generation)
		{
			void reloadStatus();
		}

		return true;
	}
	catch (error)
	{
		const failure = toError(error);
		store.fail(ref, failure, generation);
		if (CONFLICT_CODES.has(failure.code))
		{
			onConflict(ref);
		}

		return false;
	}
}

async function reloadKeepingInput(store, load, scheduleSave, ref)
{
	await load(ref);
	const entry = store.entryOf(ref);
	if (entry?.dirty && !entry.error)
	{
		scheduleSave(ref);
	}
}

function watchDiagram({ diagram, store }, { onScopeChange, onCanvasChange, onLock, onGraphReplaced })
{
	store.setScope(diagram.templateId, diagram.draftId);
	const stopWatchers = [
		watch(() => [diagram.templateId, diagram.draftId], ([templateId], [previousTemplateId]) => {
			onScopeChange(templateId !== previousTemplateId);
		}, { flush: 'sync' }),
		watch(() => diagram.testRunCanvasGeneration, onCanvasChange, { flush: 'sync' }),
		watch(() => diagram.isWriteLocked, onLock, { flush: 'sync' }),
	];
	EventEmitter.subscribe(DIAGRAM_EVENTS.GRAPH_REPLACED, onGraphReplaced);

	return () => {
		stopWatchers.forEach((stop) => stop());
		EventEmitter.unsubscribe(DIAGRAM_EVENTS.GRAPH_REPLACED, onGraphReplaced);
	};
}

function createGraphReplacedHandler(diagram, invalidate, reloadStatus)
{
	let graphTemplateId = null;

	return () => {
		invalidate();
		// The first graph of an opened template comes with the status the editor restores on its own.
		const isTemplateOpened = graphTemplateId !== diagram.templateId && graphTemplateId !== 0;
		graphTemplateId = diagram.templateId;
		if (!isTemplateOpened)
		{
			void reloadStatus();
		}
	};
}

export function createNodeSettingsSession({
	api = testRunApi,
	diagram = diagramStore(),
	store = useNodeSettingsStore(),
	saveDelayMs = SAVE_DELAY_MS,
	reloadStatus = reloadTestRunStatus,
} = {})
{
	const knownRefs = new Map();
	const shownRefs = new Map();
	const queue = createKeyedQueue(saveDelayMs);
	let disposed = false;
	const context = { api, diagram, store, reloadStatus, isDisposed: () => disposed };

	const reload = (ref) => (disposed ? Promise.resolve() : queue.enqueue(ref, () => readForm(context, ref)));
	const load = (ref) => {
		knownRefs.set(activityRefKey(ref), ref);
		shownRefs.set(activityRefKey(ref), ref);

		return reload(ref);
	};

	const reloadShown = () => shownRefs.forEach((ref) => reload(ref));

	const scheduleSave = (ref) => queue.schedule(ref, () => save(ref));
	const reloadAfterConflict = (ref) => reloadKeepingInput(store, reload, scheduleSave, ref);
	const save = (ref) => queue.enqueue(ref, () => writeForm(context, ref, reloadAfterConflict));

	const invalidate = () => {
		queue.cancelTimers();
		store.invalidate();
		reloadShown();
	};

	const stopWatching = watchDiagram(context, {
		onScopeChange: (isTemplateChanged) => {
			queue.cancelTimers();
			if (isTemplateChanged)
			{
				knownRefs.clear();
				shownRefs.clear();
			}

			store.setScope(diagram.templateId, diagram.draftId);
			reloadShown();
		},
		onCanvasChange: reloadShown,
		onLock: (isLocked) => {
			if (isLocked)
			{
				queue.cancelTimers();
				store.invalidate();
			}
			else
			{
				reloadShown();
			}
		},
		onGraphReplaced: createGraphReplacedHandler(diagram, invalidate, reloadStatus),
	});

	return {
		load,
		release: (ref) => shownRefs.delete(activityRefKey(ref)),
		edit(ref, patch)
		{
			if (disposed || diagram.isWriteLocked || !store.edit(ref, patch))
			{
				return false;
			}

			scheduleSave(ref);

			return true;
		},
		async flush()
		{
			if (disposed)
			{
				return false;
			}

			queue.cancelTimers();
			const refsByEntry = new Map();
			knownRefs.forEach((ref) => {
				const entry = store.entryOf(ref);
				if (entry && (entry.dirty || entry.error) && !refsByEntry.has(entry))
				{
					refsByEntry.set(entry, ref);
				}
			});
			const results = await Promise.all([...refsByEntry.values()].map((ref) => save(ref)));

			return results.every(Boolean);
		},
		invalidate,
		dispose()
		{
			disposed = true;
			stopWatching();
			queue.cancelTimers();
			knownRefs.clear();
			shownRefs.clear();
			store.invalidate();
		},
	};
}
