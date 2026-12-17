import { addCustomEvent, removeCustomEvent } from 'main.core';

import {
	ExclusionBatchManager,
	type ExclusionBatchSelection,
	type PreparedExclusionBatch,
} from '../../infrastructure/service/exclusion-batch/exclusion-batch';
import { ExclusionList } from '../../model/exclusion-list/exclusion-list';
import { loadExclusionCount } from '../load-exclusion-count/load-exclusion-count';
import { loadExclusions } from '../load-exclusions/load-exclusions';

type BatchManagerPort = {
	setSelection: (selection: ExclusionBatchSelection) => void,
	prepareOnly: () => Promise<PreparedExclusionBatch>,
	runPrepared: (response: PreparedExclusionBatch) => boolean,
	cancelAndWait: () => Promise<Object | null>,
	getEventNamespace: () => string,
	getTerminalSnapshot: () => Object,
	destroy?: () => void,
};

type BatchState = {
	manager: BatchManagerPort,
	prepared: PreparedExclusionBatch | null,
	requestId: string,
	filter: string,
	entityIds: string,
	mode: 'page' | 'all',
	started: boolean,
	stopping: boolean,
	disposed: boolean,
	typeId: number,
	gridId: string,
	outcome: Object,
	preparePromise: Promise<PreparedExclusionBatch> | null,
	terminalPromise: Promise<void> | null,
	completionHandler: ((manager: BatchManagerPort) => void) | null,
	onTerminal: (() => void) | null,
	onUpdate: (() => void) | null,
};

type BatchDependencies = {
	createManager?: (id: string, settings: Object) => BatchManagerPort,
	onTerminal?: () => void,
	onUpdate?: () => void,
	containerId?: string,
};

const batchStates = new WeakMap<ExclusionList, BatchState>();
let requestCounter = 0;

function serializeFilter(model: ExclusionList): string
{
	const { entityId, name } = model.query.filter;

	return JSON.stringify({ entityId, name });
}

function getOrCreateState(
	model: ExclusionList,
	typeId: number,
	gridId: string,
	mode: 'page' | 'all',
	filter: string,
	entityIds: number[],
	dependencies: BatchDependencies,
): BatchState
{
	const existing = batchStates.get(model);
	const ids = JSON.stringify(entityIds);
	if (existing && existing.filter === filter && existing.entityIds === ids
		&& existing.mode === mode && existing.typeId === typeId && existing.gridId === gridId)
	{
		existing.onTerminal = dependencies.onTerminal ?? existing.onTerminal;
		existing.onUpdate = dependencies.onUpdate ?? existing.onUpdate;

		return existing;
	}

	if (existing)
	{
		existing.disposed = true;
		void existing.manager.cancelAndWait().then(() => existing.manager.destroy?.()).catch(() => {});
		clearPrepared(model);
	}

	requestCounter++;
	const requestId = `crm-exclusion-${typeId}-${requestCounter}-${Date.now()}`;
	let state: BatchState | null = null;
	const manager = (dependencies.createManager ?? ((id, settings) => new ExclusionBatchManager(id, settings)))(
		`exclusion-${gridId}-${requestCounter}`,
		{
			gridId,
			entityTypeId: typeId,
			container: dependencies.containerId ?? gridId,
			reliableLifecycle: true,
			onProgress: (snapshot: Object) => {
				if (state && batchStates.get(model) === state && !state.disposed)
				{
					model.applyBatch(snapshot);
					state.onUpdate?.();
				}
			},
		},
	);
	state = {
		manager,
		prepared: null,
		requestId,
		filter,
		entityIds: ids,
		mode,
		started: false,
		stopping: false,
		disposed: false,
		typeId,
		gridId,
		outcome: {},
		preparePromise: null,
		terminalPromise: null,
		completionHandler: null,
		onTerminal: dependencies.onTerminal ?? null,
		onUpdate: dependencies.onUpdate ?? null,
	};
	batchStates.set(model, state);

	return state;
}

function clearPrepared(model: ExclusionList): void
{
	const list = model;
	const state = batchStates.get(list);
	if (state?.completionHandler)
	{
		removeCustomEvent(window, `${state.manager.getEventNamespace()}:onProcessComplete`, state.completionHandler);
	}
	batchStates.delete(list);
	list.preparedSelection = null;
	list.batchSnapshot = null;
}

export async function prepareBatch(
	model: ExclusionList,
	typeId: number,
	gridId: string,
	dependencies: BatchDependencies = {},
): Promise<Object>
{
	const list = model;
	const mode = list.selectionMode;
	if (!Number.isInteger(typeId) || typeId <= 0 || !gridId || !mode)
	{
		return { type: 'invalid' };
	}

	const entityIds = mode === 'page' ? [...list.selectedPageIds].sort((a, b) => a - b) : [];
	if (mode === 'page' && entityIds.length === 0)
	{
		return { type: 'invalid' };
	}

	const filter = serializeFilter(list);
	const state = getOrCreateState(list, typeId, gridId, mode, filter, entityIds, dependencies);
	if (state.prepared)
	{
		return state.outcome;
	}

	if (state.preparePromise)
	{
		await state.preparePromise;

		return state.outcome;
	}

	state.manager.setSelection({ mode, entityIds, filter: list.query.filter, requestId: state.requestId });
	state.preparePromise = state.manager.prepareOnly();
	const prepared = await state.preparePromise.catch((error) => {
		state.preparePromise = null;
		if (state.stopping && !state.disposed && batchStates.get(list) === state)
		{
			return { status: 'STOPPED' } as PreparedExclusionBatch;
		}
		throw error;
	});
	state.preparePromise = null;
	if (batchStates.get(list) !== state || state.stopping || state.disposed || prepared.status === 'STOPPED')
	{
		return { type: 'stopped' };
	}
	state.prepared = prepared;
	list.preparedSelection = Object.freeze({ mode, entityIds: Object.freeze(entityIds), filter });
	list.applyBatch({
		hash: prepared.hash,
		status: 'PREPARED',
		preparationComplete: true,
		preparedCount: prepared.preparedCount,
		succeededCount: 0,
		failedCount: 0,
		unprocessedCount: prepared.preparedCount,
	});
	state.onUpdate?.();

	if (mode === 'all')
	{
		state.outcome = { type: prepared.preparedCount === 0 ? 'empty' : 'confirmation', count: prepared.preparedCount };
		if (prepared.preparedCount === 0)
		{
			state.manager.destroy?.();
			clearPrepared(list);
			list.clearSelection();
		}

		return state.outcome;
	}

	bindCompletion(list, state);
	state.started = state.manager.runPrepared(prepared);
	state.outcome = { type: state.started ? 'started' : 'error' };

	return state.outcome;
}

export function confirmAndStart(model: ExclusionList, confirmed: boolean = true): Object
{
	const state = batchStates.get(model);
	if (!state || state.mode !== 'all' || state.stopping || state.disposed)
	{
		return { type: 'invalid' };
	}

	if (state.filter !== serializeFilter(model))
	{
		void stopBatch(model);

		return { type: 'stale' };
	}

	const prepared = state.prepared;
	if (!confirmed || !prepared || prepared.preparedCount === 0)
	{
		void stopBatch(model);

		return { type: confirmed ? 'empty' : 'declined' };
	}

	bindCompletion(model, state);
	state.started = state.manager.runPrepared(prepared);
	state.outcome = { type: state.started ? 'started' : 'error' };

	return state.outcome;
}

export async function stopBatch(model: ExclusionList): Promise<Object | null>
{
	const state = batchStates.get(model);
	if (!state)
	{
		return null;
	}
	state.stopping = true;
	try
	{
		const terminal = await state.manager.cancelAndWait();
		await applyTerminal(model, state, terminal ?? {});

		return terminal;
	}
	catch (error)
	{
		state.stopping = false;
		throw error;
	}
}

export async function disposeBatch(model: ExclusionList): Promise<void>
{
	const state = batchStates.get(model);
	if (!state)
	{
		return;
	}
	state.disposed = true;
	state.onUpdate = null;
	state.onTerminal = null;
	clearPrepared(model);
	try
	{
		await state.manager.cancelAndWait();
		state.manager.destroy?.();
	}
	catch
	{
		state.manager.destroy?.();
		clearPrepared(model);
	}
}

function bindCompletion(model: ExclusionList, state: BatchState): void
{
	const batchState = state;
	if (batchState.completionHandler)
	{
		return;
	}

	batchState.completionHandler = (manager: BatchManagerPort) => {
		if (manager !== batchState.manager || batchState.disposed || batchStates.get(model) !== batchState)
		{
			return;
		}
		void applyTerminal(model, batchState, manager.getTerminalSnapshot());
	};
	addCustomEvent(window, `${batchState.manager.getEventNamespace()}:onProcessComplete`, batchState.completionHandler);
}

async function applyTerminal(model: ExclusionList, state: BatchState, terminal: Object): Promise<void>
{
	const batchState = state;
	if (!batchState.terminalPromise)
	{
		batchState.terminalPromise = applyTerminalOnce(model, batchState, terminal);
	}

	return batchState.terminalPromise;
}

async function applyTerminalOnce(model: ExclusionList, state: BatchState, terminal: Object): Promise<void>
{
	if (state.disposed || model.isDisposed)
	{
		return;
	}
	model.clearSelection();
	if (state.started)
	{
		model.reset(model.query);
	}
	clearPrepared(model);
	state.manager.destroy?.();
	model.applyBatch(terminal);
	state.onTerminal?.();
	if (state.started)
	{
		void refreshTerminalList(model, state);
	}
}

async function refreshTerminalList(model: ExclusionList, state: BatchState): Promise<void>
{
	const list = model;
	const generation = list.readGeneration;
	const canApply = (): boolean => !list.isDisposed
		&& generation === list.readGeneration && !batchStates.has(list);
	const read = loadExclusions(list, state.typeId, list.query, canApply);
	state.onUpdate?.();
	try
	{
		await Promise.all([
			read.then(() => {
				if (canApply())
				{
					state.onUpdate?.();
				}
			}),
			loadExclusionCount(state.typeId).then((result) => {
				if (result.type === 'success' && canApply())
				{
					list.count = result.count;
				}
			}),
		]);
	}
	catch
	{
		if (canApply())
		{
			list.error = 'DUPLICATE_SEARCH_TRANSPORT_ERROR';
		}
	}
	finally
	{
		if (canApply())
		{
			state.onUpdate?.();
		}
	}
}
