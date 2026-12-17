import { Runtime, Type, Event, Text, Loc } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { type Store } from 'ui.vue3.vuex';

import { Core } from 'tasks.v2.core';
import { Endpoint, EntityType, EventName, Model } from 'tasks.v2.const';
import { apiClient } from 'tasks.v2.lib.api-client';
import { idUtils, type TaskId } from 'tasks.v2.lib.id-utils';
import { taskService } from 'tasks.v2.provider.service.task-service';
import { type CheckListItemLink, type CheckListModel } from 'tasks.v2.model.check-list';
import { type CheckListCopyDraft } from 'tasks.v2.model.interface';
import { type UserModel } from 'tasks.v2.model.users';

import {
	applyHideCompleted,
	collectCurrentUserItemIds,
	visibilityChanged,
	type CheckListVisibilityUpdate,
} from './apply-hide-completed';
import { mapDtoToModel, prepareCheckLists, prepareTitleCheckLists } from './mappers';
import { LinkRefreshBatch } from './link-refresh-batch';
import { StatusBatch } from './status-batch';
import { SaveQueue } from './save-queue.ts';
import { mergeCheckLists, deriveParentCompletion, memberSetsEqual, SEMANTIC_SCALAR_FIELDS, MEMBER_FIELDS, ATTACHMENT_FIELD } from './merge';
import { activeFieldRegistry } from './active-field-registry';
import {
	excludeCopyDraftItems,
	mergeCopyDraftItems,
	selectCopyDraftItems,
} from './copy/copy-draft-isolation';
import {
	buildCopyDraftPayload,
	toCopyDraftRecord,
	type CheckListCopyDraftPayload,
} from './copy/copy-draft-builder';
import {
	applyCopyTitle,
	buildCopyRequest,
	resolveCopyTransport,
	toCopyError,
	CopyDraftStatus,
	type CopyDraftResult,
	type CopyTransport,
} from './copy/copy-transport';
import { type CheckListDto } from './types';

type CopySource = {
	draft: CheckListCopyDraft,
	transport: CopyTransport,
};

type SaveArguments = {
	checklists: CheckListModel[],
	serverTree: CheckListModel[],
	skipNotification: boolean,
	useStoreTree: boolean,
	copySource?: CopySource,
};

type SaveResult = {
	hasDeferred: boolean,
	copyCreated?: boolean,
};

type SaveRequestParams = {
	entity: string,
	id: TaskId,
	checklist: Object[],
	skipNotification: boolean,
	baseRevision: ?string,
};

type ChildrenByParentId = Map<?(number | string), CheckListModel[]>;

type DetachedLink = {
	link: CheckListItemLink,
	token: symbol,
};

const CONFLICT_MAX_RETRIES = 3;

const CONFLICT_RETRY_BASE_DELAY_MS = 300;

const SAVE_RETRY_DELAYS_MS = [300, 600, 1200];
type EntityTypeValue = 'task' | 'template';

// One link as the read of links answers it: the fields of the link field of an item, and the item it belongs to.
type CheckListItemLinkDto = {
	itemId: number,
	taskId: ?number,
	status: ?string,
	deadlineTs: ?number,
};

// What the read of links says may be done with the link of an item. Unlike a link, it comes for every item asked
// about -- an item that has just lost its link is exactly the one whose flags have to change.
type CheckListItemLinkActionsDto = {
	itemId: number,
	createTask: boolean,
	unlink: boolean,
};

export class CheckListService
{
	#getPromises = {};
	#freshTreePromises = {};
	#refreshPromises = {};
	#completeBatch: StatusBatch = new StatusBatch((taskId: TaskId) => this.#completeCheckLists(taskId));
	#renewBatch: StatusBatch = new StatusBatch((taskId: TaskId) => this.#renewCheckLists(taskId));
	#linkRefreshBatch: LinkRefreshBatch = new LinkRefreshBatch((taskId: number) => this.#refreshLinks(taskId));
	#detachedLinkTokens: Map<number, symbol> = new Map();
	#saveQueue: SaveQueue = new SaveQueue((taskId: TaskId, args: SaveArguments) => this.#saveQueued(taskId, args));

	#revisions = {};

	#serverTrees = {};
	#acceptedSaveTrees = {};
	#acceptedResponseTrees = {};
	#acceptedResponseRevisions = {};
	#idMappingSaveTrees = {};
	#idMappingResponseTrees = {};
	#taskStateVersions = {};
	#taskServerVersions = {};
	#latestSaveTrees = {};

	#checkedEntities = {};

	#mergeChains = {};

	#pullConflictsQueue = [];

	#hideCompletedWriteChains: { [entityType: string]: Promise<void> } = {};

	constructor()
	{
		Event.bind(window, 'beforeunload', this.handleBeforeUnload);

		EventEmitter.subscribe(EventName.CardClosed, this.#handleCardClosed);
		EventEmitter.subscribe(EventName.FullCardClosed, this.#handleCardClosed);
	}

	handleBeforeUnload = (): void => {
		void this.forceSaveAllPending();
	};

	#handleCardClosed = (event): void => {
		const taskId = event?.getData()?.taskId;
		if (taskId !== undefined && taskId !== null)
		{
			void this.clearTask(taskId);
		}
	};

	clearTask(taskId: TaskId): Promise<void>
	{
		if (!this.#hasPendingOperations(taskId))
		{
			this.#clearTaskState(taskId);

			return this.discardCopyDraft(taskId);
		}

		const stateVersion = this.#getTaskStateVersion(taskId);
		const serverVersion = this.#getTaskServerVersion(taskId);

		return this.forceSavePending(taskId).finally(async () => {
			await this.discardCopyDraft(taskId);

			if (this.#getTaskStateVersion(taskId) !== stateVersion)
			{
				return;
			}

			// a pull that landed while closing was waiting keeps the server base alive for the next
			// opening — dropping it would send the next write without a base revision — but it is no
			// reopened card, so everything belonging to the closed session still goes
			if (this.#getTaskServerVersion(taskId) === serverVersion)
			{
				this.#clearTaskState(taskId);
			}
			else
			{
				this.#clearTaskSessionState(taskId);
			}
		});
	}

	#clearTaskState(taskId: TaskId): void
	{
		this.#clearTaskSessionState(taskId);
		delete this.#revisions[taskId];
		delete this.#serverTrees[taskId];
		delete this.#taskStateVersions[taskId];
		delete this.#taskServerVersions[taskId];
	}

	// everything a card session owns: the closed card leaves no pending write, no manual conflict and
	// no entity check behind, while the server base survives for whoever opens the task next
	#clearTaskSessionState(taskId: TaskId): void
	{
		this.#saveQueue.clear(taskId);
		this.#completeBatch.clear(taskId);
		this.#renewBatch.clear(taskId);
		delete this.#acceptedSaveTrees[taskId];
		delete this.#acceptedResponseTrees[taskId];
		delete this.#acceptedResponseRevisions[taskId];
		delete this.#idMappingSaveTrees[taskId];
		delete this.#idMappingResponseTrees[taskId];
		delete this.#latestSaveTrees[taskId];
		delete this.#checkedEntities[taskId];
		delete this.#getPromises[taskId];
		this.#linkRefreshBatch.clearTask(taskId);
		delete this.#refreshPromises[taskId];
		this.clearPullConflicts(taskId);
	}

	#touchTaskState(taskId: TaskId): void
	{
		this.#taskStateVersions[taskId] = this.#getTaskStateVersion(taskId) + 1;
	}

	#getTaskStateVersion(taskId: TaskId): number
	{
		return this.#taskStateVersions[taskId] ?? 0;
	}

	#touchTaskServerState(taskId: TaskId): void
	{
		this.#taskServerVersions[taskId] = this.#getTaskServerVersion(taskId) + 1;
	}

	#getTaskServerVersion(taskId: TaskId): number
	{
		return this.#taskServerVersions[taskId] ?? 0;
	}

	#hasPendingOperations(taskId: TaskId): boolean
	{
		return this.#saveQueue.hasPending(taskId)
			|| this.#completeBatch.getPendingSize(taskId) > 0
			|| this.#renewBatch.getPendingSize(taskId) > 0
			|| Boolean(this.#completeBatch.getInFlight(taskId))
			|| Boolean(this.#renewBatch.getInFlight(taskId))
		;
	}

	#storeRevisionAndTree(taskId: TaskId, revision: ?string, checklist: ?Array): void
	{
		if (revision !== undefined && revision !== null)
		{
			this.#revisions[taskId] = revision;
		}

		if (Array.isArray(checklist))
		{
			this.#serverTrees[taskId] = checklist.map((it) => mapDtoToModel(it));
		}
	}

	#setRevisionAndTree(taskId: TaskId, revision: ?string, mappedTree: ?Array): void
	{
		if (revision !== undefined && revision !== null)
		{
			this.#revisions[taskId] = revision;
		}

		if (Array.isArray(mappedTree))
		{
			this.#serverTrees[taskId] = mappedTree;
		}
	}

	#holdDeferredFields(incomingTree: CheckListModel[], baseTree: CheckListModel[], deferred: Array): CheckListModel[]
	{
		const heldFields = new Map();
		deferred.forEach(({ id, field }) => {
			if (!heldFields.has(id))
			{
				heldFields.set(id, new Set());
			}
			heldFields.get(id).add(field);
		});

		const baseById = new Map((baseTree ?? []).map((it) => [it.id, it]));

		return incomingTree.map((item) => {
			const fields = heldFields.get(item.id);
			const baseItem = baseById.get(item.id);
			if (!fields || !baseItem)
			{
				return item;
			}

			const held = { ...item };
			fields.forEach((field) => {
				held[field] = baseItem[field];
			});

			return held;
		});
	}

	getRevision(taskId: TaskId): string | void
	{
		return this.#revisions[taskId];
	}

	// an empty store means "no checklists" only for a task whose tree already came from the server
	hasServerTree(taskId: TaskId): boolean
	{
		return Array.isArray(this.#serverTrees[taskId]);
	}

	// the call itself opens a card session for the task: a closing that began earlier must not drop the
	// state under the reopened card, and nothing else moves a generation when the store already holds
	// the tree — the early return skips loading and an untouched card runs no local operation
	initializeFromStore(taskId: TaskId, checklist: CheckListModel[]): void
	{
		this.#touchTaskState(taskId);

		if (this.hasServerTree(taskId) || !Array.isArray(checklist))
		{
			return;
		}

		if (idUtils.isReal(taskId) && this.excludeCopyDraft(taskId, checklist).length !== checklist.length)
		{
			return;
		}

		this.#storeRevisionAndTree(taskId, undefined, checklist);
	}

	// a tree loaded earlier may already be behind, so only a check at the current revision proves that
	// the entity is missing from the server tree; without a revision nothing can be proven at all.
	// the revision moves only with pull, so a check of one entity says nothing about another one
	hasCheckedEntity(taskId: TaskId, entityId: number): boolean
	{
		return this.hasCheckedEntities(taskId, [entityId]);
	}

	hasCheckedEntities(taskId: TaskId, entityIds: number[]): boolean
	{
		const revision = this.#revisions[taskId];
		if (revision === undefined || revision === null || !this.hasServerTree(taskId))
		{
			return false;
		}

		return this.#checkedEntities[taskId]?.get(this.#getEntityCheckKey(entityIds)) === revision;
	}

	#entityChecksOf(taskId: TaskId): Map<string, string>
	{
		if (!this.#checkedEntities[taskId])
		{
			this.#checkedEntities[taskId] = new Map();
		}

		return this.#checkedEntities[taskId];
	}

	#getEntityCheckKey(entityIds: number[]): string
	{
		return [...new Set(entityIds)].sort((a, b) => a - b).join(':');
	}

	#resolveActionRights(taskId: TaskId): Object
	{
		const rights = taskService.getStoreTask(taskId)?.rights ?? {};

		return {
			currentUserId: this.$store.getters[`${Model.Interface}/currentUserId`],
			checklistEdit: rights.checklistEdit === true,
			checklistToggle: rights.checklistToggle === true,
		};
	}

	async applyIncomingTree(taskId: TaskId, incomingDto: Array, revision: string): Promise<void>
	{
		await this.#enqueueMerge(taskId, () => this.#mergeIncomingTree(taskId, incomingDto, revision));
	}

	// pull and refresh merge into the same base, so their merges run one after another per task:
	// otherwise both read the base before either writes it back, and the older answer wins the race
	#enqueueMerge<T>(taskId: TaskId, merge: () => Promise<T>): Promise<T>
	{
		const chained = (this.#mergeChains[taskId] ?? Promise.resolve()).then(merge, merge);
		this.#mergeChains[taskId] = chained;

		const release = () => {
			if (this.#mergeChains[taskId] === chained)
			{
				delete this.#mergeChains[taskId];
			}
		};
		void chained.then(release, release);

		return chained;
	}

	// resolves to false when there is no store task to merge into, so nothing about it was proven
	async #mergeIncomingTree(taskId: TaskId, incomingDto: Array, revision: string): Promise<boolean>
	{
		const task = taskService.getStoreTask(taskId);
		if (!task)
		{
			return false;
		}

		const base = this.#serverTrees[taskId] ?? [];
		const getById = this.$store.getters[`${Model.CheckList}/getById`];
		const local = (task.checklist ?? [])
			.map((id) => getById(id))
			.filter(Boolean);
		const incoming = (incomingDto ?? []).map((it) => mapDtoToModel(it));

		const { merged, conflicts, deferred } = mergeCheckLists(base, local, incoming, {
			isFieldActive: (itemId, field) => activeFieldRegistry.isActive(itemId, field),
			getActiveFieldValue: (itemId, field) => activeFieldRegistry.getValue(itemId, field),
			...this.#resolveActionRights(taskId),
		});

		const withParentCompletion = deriveParentCompletion(this.#withCanonicalLinks(merged, incomingDto ?? []), {
			isFieldActive: (itemId, field) => activeFieldRegistry.isActive(itemId, field),
		});

		const hasConflicts = Array.isArray(conflicts) && conflicts.length > 0;
		const hadConflictsForTask = this.#pullConflictsQueue.some((c) => c.taskId === taskId);

		const otherTasksConflicts = this.#pullConflictsQueue.filter((c) => c.taskId !== taskId);
		const priorConflictsForTask = this.#pullConflictsQueue.filter((c) => c.taskId === taskId);
		const freshConflictsForTask = hasConflicts
			? conflicts.map((c) => ({ ...c, taskId }))
			: [];

		// Once #serverTrees advances to the server value, a still-diverging local edit looks like a
		// one-sided change and stops being reported by the merge. Replacing the queue outright would
		// drop the pending conflict, and the next save (revision matches) would overwrite the server
		// value without a popup. Keep each prior conflict until it is provably moot — the item is gone,
		// or local converged to the current server value; an explicit resolution clears the queue itself.
		const freshKeys = new Set(freshConflictsForTask.map((c) => `${c.id}::${c.field}`));
		const localById = new Map(local.map((it) => [it.id, it]));
		const incomingById = new Map(incoming.map((it) => [it.id, it]));
		const carriedConflictsForTask = priorConflictsForTask.reduce((acc, c) => {
			if (freshKeys.has(`${c.id}::${c.field}`))
			{
				return acc;
			}

			const localItem = localById.get(c.id) ?? null;
			const incomingItem = incomingById.get(c.id) ?? null;
			if (!localItem && !incomingItem)
			{
				return acc;
			}

			if (c.field === 'title')
			{
				if (localItem && (!incomingItem || localItem.title !== incomingItem.title))
				{
					acc.push({ ...c, local: localItem.title, incoming: incomingItem ? incomingItem.title : c.incoming });
				}

				return acc;
			}

			acc.push(c);

			return acc;
		}, []);

		this.#pullConflictsQueue = [...otherTasksConflicts, ...freshConflictsForTask, ...carriedConflictsForTask];

		this.#invalidateDetachedLinkTokens(incomingDto ?? []);
		await this.#applyIncomingDelta(taskId, withParentCompletion, local);

		if (!Array.isArray(deferred) || deferred.length === 0)
		{
			this.#setRevisionAndTree(taskId, revision, incoming);
		}

		if (hasConflicts || hadConflictsForTask)
		{
			EventEmitter.emit('tasks:checkList:manualConflicts', { taskId, refreshOnly: true });
		}

		// an applied pull or refresh is a new generation of the server state: a card closing that started
		// earlier must not drop the revision and tree just applied here, yet a background pull is no
		// reason to keep the closed session alive either
		this.#touchTaskServerState(taskId);

		return true;
	}

	async #applyIncomingDelta(
		taskId: TaskId,
		incomingMerged: CheckListModel[],
		currentItems: CheckListModel[],
	): Promise<void>
	{
		// visibility is derived over the whole tree, so recompute it before diffing against the store
		const merged = this.#applyHideCompleted(incomingMerged);
		const currentById = new Map((currentItems ?? []).map((it) => [it.id, it]));
		const currentIds = [...currentById.keys()];
		const mergedIds = merged.map((it) => it.id);
		const mergedIdSet = new Set(mergedIds);

		const toUpsert = merged.filter((item) => {
			const prev = currentById.get(item.id);

			return !prev || CheckListService.#checkListItemChanged(prev, item);
		});

		const removedIds = currentIds.filter((id) => !mergedIdSet.has(id));
		const addedIds = mergedIds.filter((id) => !currentById.has(id));

		const compositionChanged = addedIds.length > 0 || removedIds.length > 0;

		if (toUpsert.length === 0 && removedIds.length === 0 && !compositionChanged)
		{
			return;
		}

		const dispatches = [
			this.$store.dispatch(`${Model.Interface}/setDisableCheckListAnimations`, true),
		];
		if (toUpsert.length > 0)
		{
			dispatches.push(this.$store.dispatch(`${Model.CheckList}/upsertMany`, toUpsert));
		}

		if (removedIds.length > 0)
		{
			dispatches.push(this.$store.dispatch(`${Model.CheckList}/deleteMany`, removedIds));
		}
		await Promise.all(dispatches);

		const membersChanged = toUpsert.some((item) => {
			const prev = currentById.get(item.id);

			return !prev
				|| !memberSetsEqual(prev.accomplices, item.accomplices)
				|| !memberSetsEqual(prev.auditors, item.auditors);
		});

		if (compositionChanged || membersChanged)
		{
			await this.#updateTask(taskId, merged);
		}

		void this.$store.dispatch(`${Model.Interface}/setDisableCheckListAnimations`, false);
	}

	static #checkListItemChanged(prev: CheckListModel, next: CheckListModel): boolean
	{
		const SCALAR_FIELDS = [
			'title',
			'parentId',
			'parentNodeId',
			'sortIndex',
			'isImportant',
			'isComplete',
			'toggledDate',
		];

		for (const field of SCALAR_FIELDS)
		{
			if (prev[field] !== next[field])
			{
				return true;
			}
		}

		if ((prev.creator?.id ?? null) !== (next.creator?.id ?? null))
		{
			return true;
		}

		if ((prev.toggledBy?.id ?? null) !== (next.toggledBy?.id ?? null))
		{
			return true;
		}

		if (
			!memberSetsEqual(prev.accomplices, next.accomplices)
			|| !memberSetsEqual(prev.auditors, next.auditors)
			|| !memberSetsEqual(prev.attachments, next.attachments)
		)
		{
			return true;
		}

		const prevActions = prev.actions ?? {};
		const nextActions = next.actions ?? {};

		return prevActions.modify !== nextActions.modify
			|| prevActions.remove !== nextActions.remove
			|| prevActions.toggle !== nextActions.toggle
			|| prev.link?.taskId !== next.link?.taskId
			|| prev.link?.status !== next.link?.status
			|| prev.link?.deadlineTs !== next.link?.deadlineTs;
	}

	getPullConflicts(): Array
	{
		return this.#pullConflictsQueue;
	}

	/**
	 * A finished save() is not a stored check list yet: a manual conflict leaves the tree waiting
	 * for the user, and a deferred merge waits for the save that carries it.
	 */
	isSaveConfirmed(taskId: TaskId, saveResult: ?{ hasDeferred: boolean }): boolean
	{
		const hasUnresolvedConflicts = this.getPullConflicts().some((conflict) => conflict.taskId === taskId);

		return !hasUnresolvedConflicts && !saveResult?.hasDeferred;
	}

	#clearTerminalSaveErrorIfConfirmed(taskId: TaskId, saveResult: { hasDeferred: boolean }): void
	{
		if (!this.#saveQueue.hasTail(taskId) && this.isSaveConfirmed(taskId, saveResult))
		{
			this.#saveQueue.clearTerminalError(taskId);
		}
	}

	clearPullConflicts(taskId?: TaskId): void
	{
		if (taskId !== undefined && taskId !== null)
		{
			this.#pullConflictsQueue = this.#pullConflictsQueue.filter((c) => c.taskId !== taskId);
		}
		else
		{
			this.#pullConflictsQueue = [];
		}
	}

	async load(taskId: TaskId, cloneTo?: TaskId): Promise<void>
	{
		this.#touchTaskState(cloneTo ?? taskId);

		const task = taskService.getStoreTask(taskId);
		if (!idUtils.isReal(taskId) && task.templateId)
		{
			await this.load(idUtils.boxTemplate(task.templateId), taskId);

			return;
		}

		const toId = cloneTo ?? taskId;
		const pending = this.#getPromises[toId];
		if (pending)
		{
			await pending;

			return;
		}

		const promise = (async () => {
			const { revision, checklist: rawItems } = await this.#requestTree(taskId);

			let checkLists = rawItems.map((it) => mapDtoToModel(it));
			if (cloneTo)
			{
				checkLists = this.#clone(checkLists);
			}

			await this.#enqueueMerge(toId, async () => {
				const appliedRevision = this.#revisions[toId];
				if (
					!CheckListService.#isResponseComparable(appliedRevision, revision)
					|| CheckListService.#isAppliedNewerThanResponse(appliedRevision, revision)
				)
				{
					return;
				}

				const withDraft = this.#withCopyDraft(toId, checkLists);
				// Visibility must survive every save/merge path through this single store write point.
				const withVisibility = this.#applyHideCompleted(withDraft);
				if (!cloneTo)
				{
					this.#invalidateDetachedLinkTokens(rawItems);
				}

				await Promise.all([
					this.$store.dispatch(`${Model.CheckList}/upsertMany`, withVisibility),
					taskService.updateStoreTask(toId, {
						containsChecklist: withVisibility.length > 0,
						checklist: withVisibility.map(({ id }) => id),
					}),
				]);
				this.#storeRevisionAndTree(toId, revision, rawItems);
			});
		})();

		this.#getPromises[toId] = promise;

		try
		{
			await promise;
		}
		finally
		{
			if (this.#getPromises[toId] === promise)
			{
				delete this.#getPromises[toId];
			}
		}
	}

	async #requestTree(taskId: TaskId): Promise<{ revision: string | void, checklist: Array }>
	{
		const isTemplate = idUtils.isTemplate(taskId);
		const urlCheckListGet = isTemplate ? 'Template.CheckList.get' : Endpoint.CheckListGet;
		const idKey = isTemplate ? 'templateId' : 'taskId';

		const response = await apiClient.post(urlCheckListGet, {
			[idKey]: idUtils.unbox(taskId),
		});

		if (Array.isArray(response))
		{
			return { revision: undefined, checklist: response };
		}

		return { revision: response.revision, checklist: response.checklist ?? [] };
	}

	// Completed snapshots are not cached: a later chat click must observe server changes that Pull may
	// have missed. Only overlapping requests share the same response.
	async getFreshTree(taskId: TaskId): Promise<Array<{ id: number, parentId: number }>>
	{
		let promise = this.#freshTreePromises[taskId];
		if (!promise)
		{
			promise = this.#requestTree(taskId).then(({ checklist }) => {
				return checklist.map(({ id, parentId }) => ({
					id: Number(id),
					parentId: Number(parentId) || 0,
				}));
			});
			this.#freshTreePromises[taskId] = promise;
		}

		try
		{
			return await promise;
		}
		finally
		{
			if (this.#freshTreePromises[taskId] === promise)
			{
				delete this.#freshTreePromises[taskId];
			}
		}
	}

	// unlike load() this one may not discard unsaved local edits, so the response goes through the merge.
	// a tree already in the store proves nothing about entityId: it may predate the entity, so the check
	// is remembered for the pair and not for the task
	async refresh(taskId: TaskId, entityIds: number | number[]): Promise<void>
	{
		const entityChecks = this.#entityChecksOf(taskId);
		const normalizedEntityIds = Array.isArray(entityIds) ? entityIds : [entityIds];
		const checkKey = this.#getEntityCheckKey(normalizedEntityIds);
		const refreshPromises = this.#refreshPromises[taskId] ?? new Map();
		this.#refreshPromises[taskId] = refreshPromises;

		let promise = refreshPromises.get(checkKey);
		if (!promise)
		{
			promise = this.#startRefresh(taskId);
			refreshPromises.set(checkKey, promise);
		}

		let outcome;
		try
		{
			outcome = await promise;
		}
		finally
		{
			if (refreshPromises.get(checkKey) === promise)
			{
				refreshPromises.delete(checkKey);
			}
		}

		// a card closed while the request was in flight dropped its checks, and they say nothing about
		// the next opening, so a late response must not bring them back
		if (outcome === false || this.#checkedEntities[taskId] !== entityChecks)
		{
			return;
		}

		entityChecks.set(checkKey, this.#revisions[taskId]);
	}

	// resolves to false when the response proved nothing about the store — it could not be ordered
	// against the applied state, or the merge found no store task to apply it to
	#startRefresh(taskId: TaskId): Promise<boolean>
	{
		return this.#requestTree(taskId).then((response) => this.#applyRefreshedTree(taskId, response));
	}

	async #applyRefreshedTree(
		taskId: TaskId,
		response: { revision: string | void, checklist: Array },
	): Promise<boolean>
	{
		// the response is ordered against the applied revision inside the chain: a merge queued ahead
		// of this one may have already advanced the store past the response
		return this.#enqueueMerge(taskId, async () => {
			const appliedRevision = this.#revisions[taskId];
			if (!CheckListService.#isResponseComparable(appliedRevision, response.revision))
			{
				return false;
			}

			if (CheckListService.#isAppliedNewerThanResponse(appliedRevision, response.revision))
			{
				return true;
			}

			return this.#mergeIncomingTree(taskId, response.checklist, response.revision);
		});
	}

	// a versioned store cannot be ordered against a response that carries no revision
	static #isResponseComparable(appliedRevision: ?string, responseRevision: ?string): boolean
	{
		return Number.isNaN(Number.parseInt(appliedRevision, 10))
			|| !Number.isNaN(Number.parseInt(responseRevision, 10));
	}

	// the backend serializes revision as a monotonic counter, so ordering it is a numeric comparison
	static #isAppliedNewerThanResponse(appliedRevision: ?string, responseRevision: ?string): boolean
	{
		const applied = Number.parseInt(appliedRevision, 10);
		const response = Number.parseInt(responseRevision, 10);

		return !Number.isNaN(applied) && !Number.isNaN(response) && applied > response;
	}

	async ensureLoaded(taskId: TaskId): Promise<void>
	{
		const task = taskService.getStoreTask(taskId);
		if (!task?.containsChecklist)
		{
			return;
		}

		const checkListIds = task.checklist ?? [];
		const isComplete = checkListIds.length > 0 && checkListIds.every((checkListId) => {
			return Boolean(this.$store.getters[`${Model.CheckList}/getById`](checkListId));
		});

		if (!isComplete)
		{
			await this.load(taskId);
		}
	}

	#isCheckListDirty(taskId: TaskId, checklists: CheckListModel[]): boolean
	{
		const serverTree = this.#serverTrees[taskId];

		if (!Array.isArray(serverTree))
		{
			return true;
		}

		const serverMap = new Map(serverTree.map((it) => [it.id, it]));
		const localMap = new Map((checklists ?? []).map((it) => [it.id, it]));

		if (serverMap.size !== localMap.size)
		{
			return true;
		}

		for (const id of localMap.keys())
		{
			if (!serverMap.has(id))
			{
				return true;
			}
		}

		for (const [id, localItem] of localMap)
		{
			const serverItem = serverMap.get(id);

			for (const field of SEMANTIC_SCALAR_FIELDS)
			{
				if (localItem[field] !== serverItem[field])
				{
					return true;
				}
			}

			for (const field of MEMBER_FIELDS)
			{
				if (!memberSetsEqual(localItem[field], serverItem[field]))
				{
					return true;
				}
			}

			if (!memberSetsEqual(localItem[ATTACHMENT_FIELD], serverItem[ATTACHMENT_FIELD]))
			{
				return true;
			}
		}

		return false;
	}

	getCopySnapshot(taskId: TaskId, checklists: CheckListModel[]): ?CheckListModel[]
	{
		const snapshot = this.excludeCopyDraft(taskId, this.#excludeDeletingItems(checklists));

		// an unknown server tree must not be reported as an empty one: that would drop the checklist
		if (!this.hasServerTree(taskId) && snapshot.length === 0)
		{
			return null;
		}

		return snapshot;
	}

	async buildCopyDraft(
		sourceEntityId: TaskId,
		sourceCheckListId: number,
		suffix: string,
	): Promise<?CheckListCopyDraftPayload>
	{
		await this.forceSavePending(sourceEntityId, { rejectOnError: true });

		return buildCopyDraftPayload(this.#getStoreCheckLists(sourceEntityId), {
			sourceEntityId,
			sourceCheckListId,
			suffix,
		});
	}

	async registerCopyDraft(taskId: TaskId, payload: CheckListCopyDraftPayload): Promise<void>
	{
		if (payload.items.length === 0)
		{
			return;
		}

		await this.ensureLoaded(taskId);
		await this.discardCopyDraft(taskId);

		const checkLists = this.#getStoreCheckLists(taskId);

		await this.$store.dispatch(`${Model.Interface}/setCheckListCopyDraft`, {
			taskId,
			draft: toCopyDraftRecord(payload),
		});
		await this.#applyCheckListsToStore(taskId, [
			...checkLists,
			...CheckListService.#placeCopyDraftRoot(checkLists, payload),
		]);
	}

	static #placeCopyDraftRoot(
		checkLists: CheckListModel[],
		{ items, rootId }: CheckListCopyDraftPayload,
	): CheckListModel[]
	{
		const roots = checkLists.filter((item: CheckListModel) => item.parentId === 0);
		const sortIndex = roots.reduce(
			(last: number, item: CheckListModel) => Math.max(last, item.sortIndex + 1),
			roots.length,
		);

		return items.map((item: CheckListModel) => (item.id === rootId ? { ...item, sortIndex } : item));
	}

	async discardCopyDraft(taskId: TaskId): Promise<void>
	{
		const draft = this.#getCopyDraft(taskId);
		if (!draft)
		{
			return;
		}

		const kept = excludeCopyDraftItems(this.#getStoreCheckLists(taskId), draft);

		await this.$store.dispatch(`${Model.Interface}/removeCheckListCopyDraft`, taskId);
		await this.#applyCheckListsToStore(taskId, kept);
	}

	#getCopyDraft(taskId: TaskId): ?CheckListCopyDraft
	{
		return this.$store.getters[`${Model.Interface}/checkListCopyDrafts`]?.[taskId] ?? null;
	}

	excludeCopyDraft(taskId: TaskId, checkLists: CheckListModel[]): CheckListModel[]
	{
		return excludeCopyDraftItems(checkLists, this.#getCopyDraft(taskId));
	}

	#withCopyDraft(taskId: TaskId, checkLists: CheckListModel[]): CheckListModel[]
	{
		const draft = this.#getCopyDraft(taskId);
		if (!draft)
		{
			return checkLists;
		}

		return mergeCopyDraftItems(checkLists, selectCopyDraftItems(this.#getStoreCheckLists(taskId), draft));
	}

	async sendCopyDraft(taskId: TaskId, skipNotification: boolean = false): Promise<CopyDraftResult>
	{
		const draft = this.#getCopyDraft(taskId);
		const transport = resolveCopyTransport(taskId);
		if (!draft || !transport)
		{
			return { status: CopyDraftStatus.NotSent, error: null };
		}

		this.#touchTaskState(taskId);

		try
		{
			const result = await this.#saveQueue.enqueue(taskId, {
				checklists: this.#snapshotCheckLists(this.#getStoreCheckLists(taskId)),
				serverTree: this.#snapshotCheckLists(this.#serverTrees[taskId] ?? []),
				skipNotification,
				useStoreTree: false,
				copySource: { draft, transport },
			});

			return {
				status: result?.copyCreated === true ? CopyDraftStatus.Success : CopyDraftStatus.NotSent,
				error: null,
			};
		}
		catch (error)
		{
			return { status: CopyDraftStatus.Error, error: toCopyError(error) };
		}
	}

	async #onCopySuccess(taskId: TaskId): Promise<void>
	{
		await this.$store.dispatch(`${Model.Interface}/removeCheckListCopyDraft`, taskId);
	}

	async save(
		taskId: TaskId,
		checklists: CheckListModel[],
		skipNotification: boolean = false,
	): Promise<SaveResult>
	{
		this.#touchTaskState(taskId);
		const checkListsSnapshot = this.#snapshotCheckLists(checklists);
		const useStoreTree = this.#saveQueue.hasPending(taskId);
		this.#latestSaveTrees[taskId] = checkListsSnapshot;

		return this.#saveQueue.enqueue(taskId, {
			checklists: checkListsSnapshot,
			serverTree: this.#snapshotCheckLists(this.#serverTrees[taskId] ?? []),
			skipNotification,
			useStoreTree,
		});
	}

	async #saveQueued(taskId: TaskId, args: SaveArguments): Promise<SaveResult>
	{
		const localChecklists = args.useStoreTree
			? this.#getLatestStoreCheckLists(taskId, this.#latestSaveTrees[taskId] ?? args.checklists, true)
			: args.checklists
		;
		const hadPullConflicts = this.#pullConflictsQueue.some((conflict) => conflict.taskId === taskId);

		const { merged, conflicts, deferred } = this.#mergeWithAcceptedSave(
			taskId,
			args.serverTree,
			localChecklists,
		);
		if (hadPullConflicts)
		{
			this.#addPullConflicts(taskId, conflicts);
			this.#refreshPullConflictLocals(taskId, localChecklists);
			this.#dropResolvedPullConflicts(taskId, localChecklists, conflicts);
			const pullConflicts = this.#pullConflictsQueue.filter((conflict) => conflict.taskId === taskId);
			if (pullConflicts.length > 0)
			{
				const checkListsForStore = this.#restoreManualConflictLocals(
					merged,
					localChecklists,
					pullConflicts,
				);
				await this.#applyCheckListsToStoreIfLatest(taskId, checkListsForStore);
				EventEmitter.emit('tasks:checkList:manualConflicts', { taskId });

				return { hasDeferred: false };
			}

			// The tail resolved every queued conflict: consumers close their popup on an empty queue,
			// and the agreed state goes on through the regular save path below.
			EventEmitter.emit('tasks:checkList:manualConflicts', { taskId });
		}

		if (conflicts.length > 0)
		{
			this.#addPullConflicts(taskId, conflicts);
			await this.#applyCheckListsToStoreIfLatest(taskId, merged);
			EventEmitter.emit('tasks:checkList:manualConflicts', { taskId });

			return { hasDeferred: false };
		}

		if (deferred.length > 0)
		{
			await this.#applyCheckListsToStoreIfLatest(taskId, merged);

			return { hasDeferred: true };
		}

		const isCopy = Boolean(args.copySource);
		const checklists = isCopy
			? this.#excludeDeletingItems(merged)
			: this.excludeCopyDraft(taskId, this.#excludeDeletingItems(merged));

		if (!isCopy && !this.#isCheckListDirty(taskId, checklists))
		{
			await this.#applyCheckListsToStoreIfLatest(taskId, merged);

			return { hasDeferred: false };
		}

		return this.#saveWithRetry(taskId, checklists, args, 0);
	}

	#getLatestStoreCheckLists(
		taskId: TaskId,
		tree: CheckListModel[],
		preferTree: boolean = false,
	): CheckListModel[]
	{
		const getById = this.$store.getters[`${Model.CheckList}/getById`];
		const storedTask = taskService.getStoreTask(taskId);
		const storedIds = Array.isArray(storedTask?.checklist) ? new Set(storedTask.checklist) : null;
		if (preferTree)
		{
			return this.#snapshotCheckLists(tree);
		}

		const itemsById = new Map(
			tree
				.filter((item) => storedIds === null || storedIds.has(item.id))
				.map((item) => [item.id, item]),
		);
		storedIds?.forEach((id) => {
			const item = getById(id);
			if (item)
			{
				itemsById.set(item.id, item);
			}
		});
		return this.#snapshotCheckLists([...itemsById.values()]);
	}

	#snapshotCheckLists(checklists: CheckListModel[]): CheckListModel[]
	{
		return (checklists ?? []).map((item) => ({
			...item,
			creator: item.creator ? { ...item.creator } : item.creator,
			toggledBy: item.toggledBy ? { ...item.toggledBy } : item.toggledBy,
			accomplices: item.accomplices?.map((user) => ({ ...user })),
			auditors: item.auditors?.map((user) => ({ ...user })),
			attachments: item.attachments?.map((attachment) => (
				Type.isObject(attachment) ? { ...attachment } : attachment
			)),
			actions: item.actions ? { ...item.actions } : item.actions,
		}));
	}

	#mergeWithAcceptedSave(
		taskId: TaskId,
		baseTree: CheckListModel[],
		localTree: CheckListModel[],
	): { merged: CheckListModel[], conflicts: Array, deferred: Array }
	{
		const acceptedTree = this.#acceptedSaveTrees[taskId] ?? [];
		const acceptedResponseByNodeId = new Map(
			(this.#acceptedResponseTrees[taskId] ?? []).map((item) => [item.nodeId, item]),
		);
		// the response carries the ids the server assigned to created nodes, so its own nodes are worth
		// merging back — but a pull committed after this response proves whatever it dropped is deleted,
		// and a deleted node must not return to the server base. #rememberAssignedIds keeps the mapping
		// either way, so nothing is lost by leaving the tree out
		const acceptedResponseRevision = this.#acceptedResponseRevisions[taskId];
		const acceptedResponseTree = CheckListService.#isAppliedNewerThanResponse(
			this.#revisions[taskId],
			acceptedResponseRevision,
		)
			? []
			: acceptedTree
				.map((item) => acceptedResponseByNodeId.get(item.nodeId))
				.filter((responseItem, index) => responseItem && responseItem.id !== acceptedTree[index].id)
		;
		delete this.#acceptedSaveTrees[taskId];
		delete this.#acceptedResponseTrees[taskId];
		delete this.#acceptedResponseRevisions[taskId];
		const idMappingTree = this.#idMappingSaveTrees[taskId] ?? [];
		const idMappingResponseTree = this.#idMappingResponseTrees[taskId] ?? [];
		if (acceptedResponseTree.length > 0)
		{
			const currentServerTree = this.#serverTrees[taskId] ?? [];
			const currentNodeIds = new Set(currentServerTree.map((item) => item.nodeId));
			this.#serverTrees[taskId] = [
				...currentServerTree,
				...acceptedResponseTree.filter((item) => !currentNodeIds.has(item.nodeId)),
			];
		}

		return this.#mergeWithCurrentTree(
			taskId,
			baseTree,
			localTree,
			acceptedTree,
			acceptedResponseTree,
			idMappingTree,
			idMappingResponseTree,
		);
	}

	#mergeWithCurrentTree(
		taskId: TaskId,
		baseTree: CheckListModel[],
		localTree: CheckListModel[],
		acceptedTree: CheckListModel[] = [],
		acceptedResponseTree: CheckListModel[] = [],
		idMappingTree: CheckListModel[] = [],
		idMappingResponseTree: CheckListModel[] = [],
	): { merged: CheckListModel[], conflicts: Array, deferred: Array }
	{
		const currentIncomingTree = this.#serverTrees[taskId] ?? [];
		const acceptedNodeIds = new Set(
			acceptedTree
				.map((item) => item.nodeId)
				.filter((nodeId) => nodeId !== null && nodeId !== undefined),
		);
		const currentIncomingNodeIds = new Set(currentIncomingTree.map((item) => item.nodeId));
		const incomingTree = [
			...currentIncomingTree,
			...acceptedResponseTree.filter((item) => !currentIncomingNodeIds.has(item.nodeId)),
		];
		const incomingByNodeId = new Map(
			incomingTree
				.filter((item) => item.nodeId !== null && item.nodeId !== undefined)
				.map((item) => [item.nodeId, item]),
		);
		const idMappingResponseByNodeId = new Map(
			[...acceptedResponseTree, ...idMappingResponseTree].map((item) => [item.nodeId, item]),
		);
		const idMap = new Map();

		[...acceptedTree, ...idMappingTree].forEach((item) => {
			const incomingItem = incomingByNodeId.get(item.nodeId) ?? idMappingResponseByNodeId.get(item.nodeId);
			if (incomingItem && incomingItem.id !== item.id)
			{
				idMap.set(item.id, incomingItem.id);
			}
		});

		const alignItem = (item) => ({
			...item,
			id: idMap.get(item.id) ?? item.id,
			parentId: idMap.get(item.parentId) ?? item.parentId,
		});
		const alignedLocalTree = localTree.map((item) => alignItem(item));
		const alignedAcceptedTree = acceptedTree.map((item) => alignItem(item));
		const alignedBaseTree = acceptedTree.length === 0
			? baseTree
			: [
				...baseTree.filter((item) => !acceptedNodeIds.has(item.nodeId)),
				...alignedAcceptedTree,
			]
		;

		return mergeCheckLists(alignedBaseTree, alignedLocalTree, incomingTree, {
			isFieldActive: (itemId, field) => activeFieldRegistry.isActive(itemId, field),
			getActiveFieldValue: (itemId, field) => activeFieldRegistry.getValue(itemId, field),
			...this.#resolveActionRights(taskId),
		});
	}

	#applyHideCompleted(checkLists: CheckListModel[]): CheckListModel[]
	{
		const currentUserId = this.$store.getters[`${Model.Interface}/currentUserId`];
		const currentUserItemIds = collectCurrentUserItemIds(checkLists, currentUserId);
		const forceHiddenItemIds = this.#getDeletingCheckListIds();

		return applyHideCompleted(checkLists, { currentUserItemIds, forceHiddenItemIds });
	}

	#getDeletingCheckListIds(): Set<number | string>
	{
		const deletingMap = this.$store.getters[`${Model.Interface}/deletingCheckListIds`] ?? {};

		return new Set(Object.values(deletingMap));
	}

	#addPullConflicts(taskId: TaskId, conflicts: Array): void
	{
		const queueMap = new Map(
			this.#pullConflictsQueue.map((conflict) => [
				`${conflict.taskId}::${conflict.id}::${conflict.field}`,
				conflict,
			]),
		);
		conflicts.forEach((conflict) => {
			queueMap.set(`${taskId}::${conflict.id}::${conflict.field}`, { ...conflict, taskId });
		});
		this.#pullConflictsQueue = [...queueMap.values()];
	}

	#refreshPullConflictLocals(taskId: TaskId, localTree: CheckListModel[]): void
	{
		const localById = new Map(localTree.map((item) => [item.id, item]));
		this.#pullConflictsQueue = this.#pullConflictsQueue.map((conflict) => {
			if (conflict.taskId !== taskId)
			{
				return conflict;
			}

			const localItem = localById.get(conflict.id) ?? null;
			if (conflict.field === 'deleted')
			{
				return { ...conflict, local: localItem };
			}

			return {
				...conflict,
				local: localItem ? localItem[conflict.field] : null,
			};
		});
	}

	// A queued conflict outlives the merge that reported it: once #serverTrees advances to the server
	// value, a still-diverging local edit looks one-sided and stops being reported. Drop only what this
	// merge proved moot — the item is gone on both sides, or local converged to the current server value.
	#dropResolvedPullConflicts(taskId: TaskId, localTree: CheckListModel[], freshConflicts: Array): void
	{
		const freshKeys = new Set(freshConflicts.map((conflict) => `${conflict.id}::${conflict.field}`));
		const localById = new Map(localTree.map((item) => [item.id, item]));
		const serverById = new Map((this.#serverTrees[taskId] ?? []).map((item) => [item.id, item]));

		this.#pullConflictsQueue = this.#pullConflictsQueue.filter((conflict) => {
			if (conflict.taskId !== taskId || freshKeys.has(`${conflict.id}::${conflict.field}`))
			{
				return true;
			}

			const localItem = localById.get(conflict.id) ?? null;
			const serverItem = serverById.get(conflict.id) ?? null;
			if (!localItem && !serverItem)
			{
				return false;
			}

			if (conflict.field === 'deleted')
			{
				// the sides agreed once the item is present in both: either the tail restored it
				// or the deletion went through, and only a one-sided divergence stays open
				return !localItem || !serverItem;
			}

			if (!localItem)
			{
				return false;
			}

			if (!serverItem)
			{
				return true;
			}

			if (conflict.field === ATTACHMENT_FIELD)
			{
				return !memberSetsEqual(localItem[ATTACHMENT_FIELD], serverItem[ATTACHMENT_FIELD]);
			}

			return localItem[conflict.field] !== serverItem[conflict.field];
		});
	}

	#restoreManualConflictLocals(
		checkLists: CheckListModel[],
		localTree: CheckListModel[],
		conflicts: Array,
	): CheckListModel[]
	{
		const localById = new Map(localTree.map((item) => [item.id, item]));
		const localDeletedRootIds = conflicts
			.filter((conflict) => conflict.field === 'deleted' && !localById.has(conflict.id))
			.map((conflict) => conflict.id)
		;
		const localDeletedIds = this.#getBranchIds(
			localDeletedRootIds,
			this.#getChildrenByParentId(checkLists),
		);

		const conflictFieldsById = new Map();
		conflicts.forEach((conflict) => {
			if (conflict.field === 'deleted')
			{
				return;
			}

			const fields = conflictFieldsById.get(conflict.id) ?? [];
			fields.push(conflict.field);
			conflictFieldsById.set(conflict.id, fields);
		});

		return checkLists
			.filter((item) => !localDeletedIds.has(item.id))
			.map((item) => {
				const localItem = localById.get(item.id);
				const conflictFields = conflictFieldsById.get(item.id) ?? [];
				if (!localItem || conflictFields.length === 0)
				{
					return item;
				}

				return conflictFields.reduce((result, field) => ({
					...result,
					[field]: localItem[field],
				}), item);
			})
		;
	}

	static #buildSaveRequest({ entity, id, checklist, skipNotification, baseRevision }: SaveRequestParams): Object
	{
		const payload = {
			[entity]: {
				id,
				checklist,
			},
			skipNotification,
		};

		if (baseRevision !== undefined)
		{
			payload.baseRevision = baseRevision;
		}

		return payload;
	}

	// eslint-disable-next-line max-lines-per-function
	async #saveWithRetry(
		taskId: TaskId,
		checklists: CheckListModel[],
		args: SaveArguments,
		attempt: number,
		transportAttempt: number = 0,
	): Promise<SaveResult>
	{
		if (this.#pullConflictsQueue.some((conflict) => conflict.taskId === taskId))
		{
			EventEmitter.emit('tasks:checkList:manualConflicts', { taskId });

			return { hasDeferred: false };
		}

		const isTemplate = idUtils.isTemplate(taskId);
		const idPure = idUtils.unbox(taskId);
		const urlCheckListSave = isTemplate ? 'Template.CheckList.save' : Endpoint.CheckListSave;
		const entity = isTemplate ? 'template' : 'task';
		const features = Core.getParams().features;

		// todo remove after features.isV2Enabled === true
		const task = taskService.getStoreTask(taskId);
		const canOpenFullCard = (
			features.isV2Enabled
			|| (
				Type.isArray(features.allowedGroups)
				&& features.allowedGroups.includes(task.groupId)
			)
		);

		const copySource = args.copySource ?? null;

		let listToSend = checklists;
		if (!canOpenFullCard)
		{
			// todo remove after features.isV2Enabled === true
			listToSend = prepareTitleCheckLists(checklists);
		}

		if (copySource)
		{
			listToSend = applyCopyTitle(listToSend, copySource.draft);
		}

		const baseRevision = this.#revisions[taskId];
		const baseTree = this.#serverTrees[taskId] ?? [];
		const checklist = prepareCheckLists(listToSend);

		const url = copySource ? copySource.transport.endpoint : urlCheckListSave;
		const requestPayload = copySource
			? buildCopyRequest(copySource.transport, {
				targetEntityId: taskId,
				checklist,
				draft: copySource.draft,
				optional: { skipNotification: args.skipNotification, baseRevision },
			})
			: CheckListService.#buildSaveRequest({
				entity,
				id: idPure,
				checklist,
				skipNotification: args.skipNotification,
				baseRevision,
			});

		let response;
		try
		{
			response = await apiClient.post(url, requestPayload);
		}
		catch (error)
		{
			if (copySource || !this.#isRetryableSaveError(error))
			{
				throw error;
			}

			if (transportAttempt >= SAVE_RETRY_DELAYS_MS.length)
			{
				await this.#notifySyncFailed();

				throw error;
			}

			await this.#waitBeforeRetry(SAVE_RETRY_DELAYS_MS[transportAttempt]);

			return this.#saveWithRetry(
				taskId,
				this.#getLatestStoreCheckLists(taskId, checklists),
				args,
				attempt,
				transportAttempt + 1,
			);
		}

		const isAccepted = Array.isArray(response) || response.status !== 'conflict';

		if (isAccepted && copySource)
		{
			await this.#onCopySuccess(taskId);
		}

		if (this.#revisions[taskId] !== baseRevision)
		{
			if (isAccepted)
			{
				this.#rememberAcceptedSave(taskId, checklists, response);
				if (!this.#saveQueue.hasTail(taskId))
				{
					await this.#reconcileAcceptedSave(taskId, baseTree, checklists);
					this.#clearTerminalSaveErrorIfConfirmed(taskId, { hasDeferred: false });
				}

				return { hasDeferred: false, copyCreated: Boolean(copySource) };
			}

			if (this.#saveQueue.hasTail(taskId))
			{
				return { hasDeferred: false };
			}

			const rebased = this.#mergeWithCurrentTree(taskId, baseTree, checklists);
			if (rebased.conflicts.length > 0)
			{
				this.#addPullConflicts(taskId, rebased.conflicts);
				await this.#applyCheckListsToStoreIfLatest(taskId, rebased.merged);
				EventEmitter.emit('tasks:checkList:manualConflicts', { taskId });

				return { hasDeferred: false };
			}

			if (rebased.deferred.length > 0)
			{
				await this.#applyCheckListsToStoreIfLatest(taskId, rebased.merged);

				return { hasDeferred: true };
			}

			if (!this.#isCheckListDirty(taskId, rebased.merged))
			{
				this.#clearTerminalSaveErrorIfConfirmed(taskId, { hasDeferred: false });

				return { hasDeferred: false };
			}

			if (attempt >= CONFLICT_MAX_RETRIES)
			{
				await this.#notifySyncFailed();

				throw new Error(Loc.getMessage('TASKS_V2_CHECK_LIST_SERVICE_SYNC_FAILED'));
			}

			const delay = CONFLICT_RETRY_BASE_DELAY_MS * (2 ** attempt);
			await new Promise((resolve) => {
				setTimeout(resolve, delay);
			});

			return this.#saveWithRetry(taskId, rebased.merged, args, attempt + 1);
		}

		if (isAccepted)
		{
			const applied = await this.#applySaveResponse(taskId, response, checklists);

			return { ...applied, copyCreated: Boolean(copySource) };
		}

		const { revision, checklist: responseChecklist } = response;

		const incomingTree = responseChecklist.map((it) => mapDtoToModel(it));

		const { merged: mergedTree, conflicts: mergeConflicts, deferred } = mergeCheckLists(
			baseTree,
			checklists,
			incomingTree,
			{
				isFieldActive: (itemId, field) => activeFieldRegistry.isActive(itemId, field),
				getActiveFieldValue: (itemId, field) => activeFieldRegistry.getValue(itemId, field),
				...this.#resolveActionRights(taskId),
			},
		);

		const merged = this.#withCanonicalLinks(mergedTree, responseChecklist);
		const hasDeferred = Array.isArray(deferred) && deferred.length > 0;

		this.#invalidateDetachedLinkTokens(responseChecklist);
		if (hasDeferred)
		{
			this.#setRevisionAndTree(taskId, undefined, this.#holdDeferredFields(incomingTree, baseTree, deferred));
		}
		else
		{
			this.#setRevisionAndTree(taskId, revision, incomingTree);
		}

		if (Array.isArray(mergeConflicts) && mergeConflicts.length > 0)
		{
			this.#addPullConflicts(taskId, mergeConflicts);

			await this.#applyCheckListsToStoreIfLatest(taskId, merged);

			EventEmitter.emit('tasks:checkList:manualConflicts', { taskId });

			return { hasDeferred: false };
		}

		if (hasDeferred)
		{
			await this.#applyCheckListsToStoreIfLatest(taskId, merged);

			return { hasDeferred: true };
		}

		if (attempt >= CONFLICT_MAX_RETRIES)
		{
			await this.#notifySyncFailed();

			throw new Error(Loc.getMessage('TASKS_V2_CHECK_LIST_SERVICE_SYNC_FAILED'));
		}

		await this.#applyCheckListsToStoreIfLatest(taskId, merged);
		if (this.#saveQueue.hasTail(taskId))
		{
			return { hasDeferred: false };
		}

		const delay = CONFLICT_RETRY_BASE_DELAY_MS * (2 ** attempt);
		await new Promise((resolve) => {
			setTimeout(resolve, delay);
		});

		return this.#saveWithRetry(taskId, merged, args, attempt + 1);
	}

	#isRetryableSaveError(error): boolean
	{
		const ajaxRejectData = error?.data?.ajaxRejectData;
		const httpStatus = [
			ajaxRejectData?.xhr?.status,
			ajaxRejectData?.data,
		].find((value) => Type.isInteger(value) && value > 0);

		if (httpStatus !== undefined)
		{
			return httpStatus === 408 || httpStatus === 429 || (httpStatus >= 500 && httpStatus < 600);
		}

		return ['init', 'status', 'timeout'].includes(ajaxRejectData?.reason)
			&& error?.errors?.some((ajaxError) => ajaxError?.code === 'NETWORK_ERROR') === true
		;
	}

	async #waitBeforeRetry(delay: number): Promise<void>
	{
		await new Promise((resolve) => {
			setTimeout(resolve, delay);
		});
	}

	async #applySaveResponse(
		taskId: TaskId,
		response,
		sentChecklists: CheckListModel[],
	): Promise<{ hasDeferred: boolean }>
	{
		const revision = Array.isArray(response) ? undefined : response.revision;
		const responseChecklist = Array.isArray(response) ? response : (response.checklist ?? []);
		const checkLists = responseChecklist.map((it) => mapDtoToModel(it));

		this.#invalidateDetachedLinkTokens(responseChecklist);
		this.#setRevisionAndTree(taskId, revision, checkLists);
		this.#rememberAcceptedSave(taskId, sentChecklists, response);
		await this.#applyCheckListsToStoreIfLatest(taskId, checkLists);
		this.clearPullConflicts(taskId);
		this.#clearTerminalSaveErrorIfConfirmed(taskId, { hasDeferred: false });

		return { hasDeferred: false };
	}

	// A response the pull outdated still carries the ids the server assigned to created items.
	// Without a tail to rebase onto, align them with the current pull tree here, otherwise the
	// store keeps the temporary node next to the server one.
	async #reconcileAcceptedSave(
		taskId: TaskId,
		baseTree: CheckListModel[],
		sentChecklists: CheckListModel[],
	): Promise<void>
	{
		const { merged, conflicts } = this.#mergeWithAcceptedSave(taskId, baseTree, sentChecklists);
		if (conflicts.length > 0)
		{
			this.#addPullConflicts(taskId, conflicts);
		}

		await this.#applyCheckListsToStoreIfLatest(taskId, merged);

		if (conflicts.length > 0)
		{
			EventEmitter.emit('tasks:checkList:manualConflicts', { taskId });
		}
	}

	#rememberAcceptedSave(taskId: TaskId, sentChecklists: CheckListModel[], response): void
	{
		const responseChecklist = Array.isArray(response) ? response : (response.checklist ?? []);
		const mappedResponseTree = responseChecklist.map((item) => mapDtoToModel(item));

		this.#acceptedSaveTrees[taskId] = sentChecklists;
		this.#acceptedResponseTrees[taskId] = mappedResponseTree;
		this.#acceptedResponseRevisions[taskId] = Array.isArray(response) ? undefined : response.revision;
		this.#rememberAssignedIds(taskId, sentChecklists, mappedResponseTree);
	}

	#rememberAssignedIds(
		taskId: TaskId,
		sentChecklists: CheckListModel[],
		responseChecklist: CheckListModel[],
	): void
	{
		const responseByNodeId = new Map(
			responseChecklist
				.filter((item) => item.nodeId !== null && item.nodeId !== undefined)
				.map((item) => [item.nodeId, item]),
		);
		const idMappingSaveByNodeId = new Map(
			(this.#idMappingSaveTrees[taskId] ?? []).map((item) => [item.nodeId, item]),
		);
		const idMappingResponseByNodeId = new Map(
			(this.#idMappingResponseTrees[taskId] ?? []).map((item) => [item.nodeId, item]),
		);

		sentChecklists.forEach((item) => {
			if (item.nodeId === null || item.nodeId === undefined)
			{
				return;
			}

			const responseItem = responseByNodeId.get(item.nodeId);
			if (!responseItem || responseItem.id === item.id)
			{
				return;
			}

			if (!idMappingSaveByNodeId.has(item.nodeId))
			{
				idMappingSaveByNodeId.set(item.nodeId, item);
			}
			idMappingResponseByNodeId.set(item.nodeId, responseItem);
		});

		this.#idMappingSaveTrees[taskId] = [...idMappingSaveByNodeId.values()];
		this.#idMappingResponseTrees[taskId] = [...idMappingResponseByNodeId.values()];
	}

	async #applyCheckListsToStoreIfLatest(taskId: TaskId, checkLists: CheckListModel[]): Promise<void>
	{
		if (this.#saveQueue.hasTail(taskId))
		{
			return;
		}

		await this.#applyCheckListsToStore(taskId, checkLists);
		if (!this.#saveQueue.hasTail(taskId))
		{
			delete this.#acceptedSaveTrees[taskId];
			delete this.#acceptedResponseTrees[taskId];
			delete this.#acceptedResponseRevisions[taskId];
			delete this.#idMappingSaveTrees[taskId];
			delete this.#idMappingResponseTrees[taskId];
		}
	}

	async #applyCheckListsToStore(taskId: TaskId, checkLists: CheckListModel[]): Promise<void>
	{
		const task = taskService.getStoreTask(taskId);
		const withDraft = this.#withCopyDraft(taskId, checkLists);
		// Visibility must survive every save/merge path through this single store write point.
		const withVisibility = this.#applyHideCompleted(withDraft);
		const nextIdSet = new Set(withVisibility.map((item) => item.id));
		const removedIds = (task?.checklist ?? []).filter((id) => !nextIdSet.has(id));

		const dispatches = [
			this.$store.dispatch(`${Model.Interface}/setDisableCheckListAnimations`, true),
			this.$store.dispatch(`${Model.CheckList}/upsertMany`, withVisibility),
		];

		if (removedIds.length > 0)
		{
			dispatches.push(this.$store.dispatch(`${Model.CheckList}/deleteMany`, removedIds));
		}
		await Promise.all(dispatches);

		await this.#updateTask(taskId, withVisibility);

		void this.$store.dispatch(`${Model.Interface}/setDisableCheckListAnimations`, false);
	}

	async #notifySyncFailed(): Promise<void>
	{
		try
		{
			const { UI } = await Runtime.loadExtension('ui.notification');

			UI.Notification.Center.notify({
				content: Loc.getMessage('TASKS_V2_CHECK_LIST_SERVICE_SYNC_FAILED'),
			});
		}
		catch (error)
		{
			// Callers report a failure through this method, so its own failure must not replace theirs.
			console.error('CheckListService: failed to show the sync error notification', error?.message);
		}
	}

	async collapse(taskId: TaskId, checkListId: number): Promise<void>
	{
		this.#touchTaskState(taskId);

		const isTemplate = idUtils.isTemplate(taskId);
		const idPure = idUtils.unbox(taskId);
		const urlCheckListCollapse = isTemplate ? 'Template.CheckList.collapse' : Endpoint.CheckListCollapse;
		const entity = isTemplate ? 'template' : 'task';

		await apiClient.post(urlCheckListCollapse, {
			[`${entity}Id`]: idPure,
			checkListId,
		});

		void this.$store.dispatch(`${Model.CheckList}/update`, {
			id: checkListId,
			fields: {
				collapsed: true,
				expanded: false,
			},
		});
	}

	async expand(taskId: TaskId, checkListId: number): Promise<void>
	{
		this.#touchTaskState(taskId);

		const isTemplate = idUtils.isTemplate(taskId);
		const idPure = idUtils.unbox(taskId);
		const urlCheckListExpand = isTemplate ? 'Template.CheckList.expand' : Endpoint.CheckListExpand;
		const entity = isTemplate ? 'template' : 'task';

		await apiClient.post(urlCheckListExpand, {
			[`${entity}Id`]: idPure,
			checkListId,
		});

		void this.$store.dispatch(`${Model.CheckList}/update`, {
			id: checkListId,
			fields: {
				collapsed: false,
				expanded: true,
			},
		});
	}

	setHideCompleted(taskId: TaskId, hide: boolean): void
	{
		const isTemplate = idUtils.isTemplate(taskId);
		const entityType = isTemplate ? EntityType.Template : EntityType.Task;

		void this.$store.dispatch(`${Model.Interface}/setHideCompleted`, { entityType, hide });
		// Immediate cross-card sync (contract: applies to all open cards at once).
		void this.propagateHideCompleted(entityType, hide, taskId);

		const previousWrite = this.#hideCompletedWriteChains[entityType] ?? Promise.resolve();
		const write = previousWrite.then(
			() => this.#persistHideCompletedSetting(entityType, hide),
			() => this.#persistHideCompletedSetting(entityType, hide),
		);

		this.#hideCompletedWriteChains[entityType] = write;
	}

	async #persistHideCompletedSetting(entityType: EntityTypeValue, hide: boolean): Promise<void>
	{
		const isTemplate = entityType === EntityType.Template;
		const url = isTemplate
			? Endpoint.TemplateCheckListSetHideCompleted
			: Endpoint.CheckListSetHideCompleted;

		try
		{
			await apiClient.post(url, { hide });
		}
		catch (error)
		{
			console.error('CheckListService: failed to persist hideCompleted setting', error?.message);

			// The optimistic UI keeps the new value, so a silent failure would only surface as an
			// unexplained rollback on the next load - the user has to learn about it now.
			await this.#notifySyncFailed();
		}
	}

	async propagateHideCompleted(entityType: EntityTypeValue, hide: boolean, excludeEntityId: TaskId): Promise<void>
	{
		const storedTasks = this.$store.getters[`${Model.Tasks}/getAll`];
		const isTemplateType = (entityType === EntityType.Template);

		// Collect target entities first; bail out before building the global index when there is nothing to propagate to.
		const targetEntities = storedTasks.filter((entity) => (
			idUtils.isTemplate(entity.id) === isTemplateType
			&& entity.checklist?.length > 0
			&& entity.id !== excludeEntityId
		));

		if (targetEntities.length === 0)
		{
			return;
		}

		const storedCheckLists = this.$store.getters[`${Model.CheckList}/getAll`];

		const checkListById = new Map();
		storedCheckLists.forEach((item: CheckListModel) => checkListById.set(item.id, item));

		const currentUserId = this.$store.getters[`${Model.Interface}/currentUserId`];
		const currentUserItemIds = collectCurrentUserItemIds(storedCheckLists, currentUserId);
		const forceHiddenItemIds = this.#getDeletingCheckListIds();

		const allUpdates: CheckListModel[] = [];

		targetEntities.forEach((entity) => {
			// Gather items for this entity from the pre-built index.
			const items: CheckListModel[] = entity.checklist
				.map((id) => checkListById.get(id))
				.filter(Boolean);

			if (items.length === 0)
			{
				return;
			}

			// Full recompute incl. per-root myFilter (myFilterActive is read from each item's root
			// inside the canon; currentUserItemIds carries the current user's involvement).
			const updates = applyHideCompleted(items, { hide, currentUserItemIds, forceHiddenItemIds });

			updates.forEach((update: CheckListVisibilityUpdate) => {
				if (visibilityChanged(update, checkListById.get(update.id)))
				{
					allUpdates.push(update);
				}
			});
		});

		if (allUpdates.length > 0)
		{
			await this.$store.dispatch(`${Model.CheckList}/upsertMany`, allUpdates);
		}
	}

	// Collapse is one of applyHideCompleted's dimensions, so toggling a root's localCollapsedState must
	// recompute `hidden`; otherwise descendants hidden while collapsed stay hidden on expand and the
	// expanded root renders empty (getChildren filters by `!hidden`).
	async recomputeVisibility(entityId: TaskId): Promise<void>
	{
		const entity = taskService.getStoreTask(entityId);
		if (!entity?.checklist?.length)
		{
			return;
		}

		const getById = this.$store.getters[`${Model.CheckList}/getById`];
		const items: CheckListModel[] = entity.checklist
			.map((id) => getById(id))
			.filter(Boolean);
		if (items.length === 0)
		{
			return;
		}

		const storedById = new Map(items.map((item: CheckListModel) => [item.id, item]));

		const updates = this.#applyHideCompleted(items);
		const changed = updates.filter(
			(update: CheckListVisibilityUpdate) => visibilityChanged(update, storedById.get(update.id)),
		);

		if (changed.length > 0)
		{
			await this.$store.dispatch(`${Model.CheckList}/upsertMany`, changed);
		}
	}

	async complete(taskId: TaskId, checkListId: number): Promise<void>
	{
		await this.#changeStatus(taskId, checkListId, true);
	}

	async renew(taskId: TaskId, checkListId: number): Promise<void>
	{
		await this.#changeStatus(taskId, checkListId, false);
	}

	async #changeStatus(taskId: TaskId, checkListId: number, isComplete: boolean): Promise<void>
	{
		await this.#waitForInFlightBatches(taskId);

		const [batch, oppositeBatch] = isComplete
			? [this.#completeBatch, this.#renewBatch]
			: [this.#renewBatch, this.#completeBatch];

		const originalState = this.#getOriginalState(taskId, checkListId, batch, oppositeBatch);
		await this.$store.dispatch(`${Model.CheckList}/update`, {
			id: checkListId,
			fields: { isComplete },
		});

		// the version must change together with the enqueue: an earlier touch is already
		// counted by clearTask and lets it drop this operation as an unchanged state
		this.#touchTaskState(taskId);
		oppositeBatch.remove(taskId, checkListId);

		await batch.add(taskId, checkListId, originalState).catch(() => {});
	}

	async delete(taskId: TaskId, checkListId: number): Promise<void>
	{
		const task = taskService.getStoreTask(taskId);
		const checklists = this.$store.getters[`${Model.CheckList}/getByIds`](task.checklist);
		await this.save(taskId, checklists);
	}

	/**
	 * The description the task of an item would be created with, the origin quote among it. Composed by the server
	 * alone, so that the form can show it while the task does not exist yet.
	 *
	 * @return null when the draft cannot be read: the form opens without the quote, and the task is created
	 *         without it — what the form has shown is what the task carries.
	 */
	async getTaskDraftDescription(itemId: number | string): Promise<?string>
	{
		try
		{
			const { description } = await apiClient.post(Endpoint.CheckListLinkGetTaskDraft, { itemId });
			if (!Type.isStringFilled(description))
			{
				return null;
			}

			return description;
		}
		catch (error)
		{
			console.error(Endpoint.CheckListLinkGetTaskDraft, error);

			return null;
		}
	}

	detachLinkOfTask(itemId: number, taskId: number): ?DetachedLink
	{
		this.#detachedLinkTokens.delete(itemId);
		const link = this.#getById(itemId)?.link;
		if (!link || link.taskId !== taskId)
		{
			return null;
		}

		const token = Symbol('detachedLink');
		this.#detachedLinkTokens.set(itemId, token);
		void this.$store.dispatch(`${Model.CheckList}/update`, { id: itemId, fields: { link: null } });

		return { link, token };
	}

	restoreLink(itemId: number, detached: DetachedLink): void
	{
		if (this.#detachedLinkTokens.get(itemId) !== detached.token)
		{
			return;
		}

		this.#detachedLinkTokens.delete(itemId);
		const item = this.#getById(itemId);
		if (!item || item.link)
		{
			return;
		}

		void this.$store.dispatch(`${Model.CheckList}/update`, { id: itemId, fields: { link: detached.link } });
	}

	#withCanonicalLinks(checkList: CheckListModel[], canonical: CheckListDto[]): CheckListModel[]
	{
		const links = new Map(canonical
			.filter((item) => item.link !== undefined)
			.map((item) => [item.id, mapDtoToModel(item).link]));

		return checkList.map((item) => (
			links.has(item.id) ? { ...item, link: links.get(item.id) } : item
		));
	}

	#invalidateDetachedLinkTokens(checkList: CheckListDto[]): void
	{
		// Trees may omit per-reader links; only an explicit server value supersedes an optimistic change.
		checkList.forEach(({ id, link }) => {
			if (link !== undefined)
			{
				this.#detachedLinkTokens.delete(id);
			}
		});
	}

	/**
	 * Releases the link of an item and leaves the derived task alone.
	 */
	async unlink(itemId: number): Promise<?Error>
	{
		try
		{
			const data = await apiClient.post(Endpoint.CheckListLinkUnlink, { itemId });

			await this.#applyLinkState(data.checkList);
		}
		catch (error)
		{
			console.error(Endpoint.CheckListLinkUnlink, error);

			return this.#mapLinkError(error);
		}

		return null;
	}

	/**
	 * Every link action answers with the checklist the server has ended up in. Only the link and the action flags
	 * are taken from it: the rest of an item may be under unsaved edits of an open checklist sheet.
	 */
	async #applyLinkState(checkList: ?CheckListDto[]): Promise<void>
	{
		if (!Type.isArrayFilled(checkList))
		{
			return;
		}

		const updates = this.#keepPresent(checkList.map((dto: CheckListDto) => {
			const { id, link, actions } = mapDtoToModel(dto);
			this.#detachedLinkTokens.delete(id);

			return { id, link, actions };
		}));

		if (updates.length === 0)
		{
			return;
		}

		await this.$store.dispatch(`${Model.CheckList}/upsertMany`, updates);
	}

	#mapLinkError(error: { errors?: { message: string, code: number }[] }): Error
	{
		const [firstError] = error.errors ?? [];
		const mapped = new Error(firstError?.message);
		mapped.code = firstError?.code;

		return mapped;
	}

	/**
	 * Tells the service that the links of these items of this task are no longer to be trusted. The event of the
	 * channel carries the fact alone, so the state itself is reread here — once per task, when the burst of events
	 * has settled.
	 *
	 * A task whose tree this service does not hold is left alone: the read of the tree brings the links with it,
	 * and closing the card drops the tree, so a card no one reads any more asks the server for nothing.
	 */
	markLinksDirty(taskId: number, itemIds: number[]): void
	{
		if (!Type.isArrayFilled(itemIds) || !this.hasServerTree(taskId))
		{
			return;
		}

		this.#linkRefreshBatch.add(taskId, itemIds);
	}

	/**
	 * The link of one item, read at once: the chip of a task just created from the item has to stand while the
	 * user is still looking at the row, so neither the batch of the channel nor the tree the service happens to
	 * hold is asked about it.
	 *
	 * `Link.list` answers for a source task, and the form of creation knows the item alone — the task the item
	 * belongs to is the one whose checklist holds it. A refusal is only logged: the task is created either way,
	 * and the chip is brought by the next event of the channel.
	 */
	async refreshItemLinkNow(itemId: number): Promise<void>
	{
		const id = Number(itemId) || 0;
		if (id <= 0)
		{
			return;
		}

		try
		{
			const taskId = this.#getItemSourceTaskId(id);
			if (taskId === 0)
			{
				return;
			}

			const { links, actions } = await apiClient.post(Endpoint.CheckListLinkList, { taskId, itemIds: [id] });

			await this.#applyLinks([id], links, actions);
		}
		catch (error)
		{
			console.error(Endpoint.CheckListLinkList, error);
		}
	}

	#getItemSourceTaskId(itemId: number): number
	{
		const owner = this.$store.getters[`${Model.Tasks}/getAll`].find((task) => (
			!idUtils.isTemplate(task.id) && idUtils.isReal(task.id) && task.checklist?.includes(itemId)
		));

		if (!owner)
		{
			// The invariant of the read: the checklist of the source task holds the item. Nobody is left to
			// ask about the link when it does not hold - the miss is named instead of passing for a success.
			console.error(Endpoint.CheckListLinkList, `no task of the store holds the checklist item ${itemId}`);

			return 0;
		}

		return Number(owner.id);
	}

	/**
	 * One read of the links of a task, and the tree of the checklist is never among what it reads.
	 *
	 * A refusal keeps the items dirty instead of guessing their state: the next event of the same task tries them
	 * again, and until then the links stay as the user last saw them.
	 */
	async #refreshLinks(taskId: number): Promise<void>
	{
		const pendingIds = this.#linkRefreshBatch.takePending(taskId);
		const itemIds = [...pendingIds].filter((itemId) => this.#getById(itemId) !== null);
		if (itemIds.length === 0)
		{
			return;
		}

		let links;
		let actions;
		try
		{
			({ links, actions } = await apiClient.post(Endpoint.CheckListLinkList, { taskId, itemIds }));
		}
		catch (error)
		{
			console.error(Endpoint.CheckListLinkList, error);
			this.#linkRefreshBatch.restore(taskId, pendingIds);

			return;
		}

		await this.#applyLinks(itemIds, links, actions);
	}

	/**
	 * The answer is whole for the items asked about, so an item missing from its links has lost its link.
	 *
	 * The flags travel with the link because one is worthless without the other: a flag left from the state the
	 * link has just left hides both the taking of a new task and the release of the old one. Only these two
	 * fields are written: the rest of an item may be under unsaved edits of an open checklist sheet.
	 */
	async #applyLinks(
		itemIds: number[],
		links: ?CheckListItemLinkDto[],
		linkActions: ?CheckListItemLinkActionsDto[],
	): Promise<void>
	{
		const linkByItemId = new Map((links ?? []).map(({ itemId, ...link }) => [itemId, link]));
		const actionsByItemId = new Map((linkActions ?? []).map(({ itemId, ...flags }) => [itemId, flags]));

		const updates = this.#keepPresent(itemIds.map((itemId) => {
			const { id, link } = mapDtoToModel({ id: itemId, link: linkByItemId.get(itemId) ?? null });
			this.#detachedLinkTokens.delete(id);

			const linkFlags = actionsByItemId.get(itemId);
			if (!linkFlags)
			{
				return { id, link };
			}

			// Only the flags that follow the link come back, so the rest of the action set of the item -- the
			// rights that no change of a link can touch -- is left exactly as it was.
			return { id, link, actions: { ...(this.#getById(itemId)?.actions ?? {}), ...linkFlags } };
		}));

		if (updates.length === 0)
		{
			return;
		}

		await this.$store.dispatch(`${Model.CheckList}/upsertMany`, updates);
	}

	async #completeCheckLists(taskId: TaskId): Promise<void>
	{
		const url = idUtils.isTemplate(taskId) ? 'Template.CheckList.complete' : Endpoint.CheckListComplete;

		await this.#sendBatch(taskId, this.#completeBatch, url, true);
	}

	async #renewCheckLists(taskId: TaskId): Promise<void>
	{
		const url = idUtils.isTemplate(taskId) ? 'Template.CheckList.renew' : Endpoint.CheckListRenew;

		await this.#sendBatch(taskId, this.#renewBatch, url, false);
	}

	async #sendBatch(taskId: TaskId, batch: StatusBatch, url: string, isComplete: boolean): Promise<void>
	{
		const { checkListIds, originalStates, promise } = batch.takePending(taskId);
		if (!checkListIds || checkListIds.size === 0)
		{
			promise?.resolve();

			return;
		}

		batch.markInFlight(taskId, promise);

		try
		{
			const checkLists = [...checkListIds].map((checkListId) => this.#getById(checkListId));

			await apiClient.post(url, {
				[idUtils.isTemplate(taskId) ? 'template' : 'task']: {
					id: idUtils.unbox(taskId),
					checklist: prepareCheckLists(checkLists),
				},
			});

			promise?.resolve();
		}
		catch (error)
		{
			try
			{
				await this.#restoreOriginalStates(taskId, originalStates, isComplete);
			}
			finally
			{
				promise?.reject(error);
			}
		}
		finally
		{
			batch.clearInFlight(taskId, promise);
		}
	}

	#excludeDeletingItems(checkLists: CheckListModel[]): CheckListModel[]
	{
		const deletingIds = this.#getDeletingIds(this.#getChildrenByParentId(checkLists));

		if (deletingIds.size === 0)
		{
			return checkLists;
		}

		return checkLists.filter((item: CheckListModel) => !deletingIds.has(item.id));
	}

	#getChildrenByParentId(checkLists: CheckListModel[]): ChildrenByParentId
	{
		const childrenByParentId = new Map();
		checkLists.forEach((item: CheckListModel) => {
			if (!childrenByParentId.has(item.parentId))
			{
				childrenByParentId.set(item.parentId, []);
			}

			childrenByParentId.get(item.parentId).push(item);
		});

		return childrenByParentId;
	}

	#getDeletingIds(childrenByParentId: ChildrenByParentId): Set<number | string>
	{
		return this.#getBranchIds([...this.#getDeletingCheckListIds()], childrenByParentId);
	}

	#getBranchIds(
		rootIds: Array<number | string>,
		childrenByParentId: ChildrenByParentId,
	): Set<number | string>
	{
		const branchIds = new Set();
		const queue = [];
		rootIds.forEach((id: number | string) => {
			if (!branchIds.has(id))
			{
				branchIds.add(id);
				queue.push(id);
			}
		});

		for (let index = 0; index < queue.length; index++)
		{
			const parentId = queue[index];
			const children = childrenByParentId.get(parentId) ?? [];
			children.forEach((item: CheckListModel) => {
				if (!branchIds.has(item.id))
				{
					branchIds.add(item.id);
					queue.push(item.id);
				}
			});
		}

		return branchIds;
	}

	isCheckListExists(checkListId: number): boolean
	{
		return this.#getById(checkListId) !== null;
	}

	filterItemsBelongingToCheckList(checkListId: number, checkListItemIds: number[]): number[]
	{
		const result = [];

		checkListItemIds.forEach((checkListItemId: number) => {
			const rootId = this.#getRootId(checkListItemId);
			if (rootId === checkListId)
			{
				result.push(checkListItemId);
			}
		});

		return result;
	}

	#getRootId(checkListItemId: number): number
	{
		const item = this.#getById(checkListItemId);

		if (!item)
		{
			return 0;
		}

		if (item.parentId === 0)
		{
			return item.id;
		}

		return this.#getRootId(item.parentId);
	}

	#getById(checkListId: number): CheckListModel | null
	{
		return this.$store.getters[`${Model.CheckList}/getById`](checkListId) ?? null;
	}

	#getStoreCheckLists(taskId: TaskId): CheckListModel[]
	{
		const task = taskService.getStoreTask(taskId);

		return (task?.checklist ?? [])
			.map((checkListId: number | string) => this.#getById(checkListId))
			.filter(Boolean)
		;
	}

	/**
	 * An item dropped from the sheet while a request was in flight must not come back: an upsert of an item the
	 * store no longer holds would create it anew as a bare node. The check belongs right before the write, in the
	 * same synchronous step, so that no removal fits between the two.
	 */
	#keepPresent(updates: { id: number }[]): { id: number }[]
	{
		return updates.filter(({ id }) => this.#getById(id) !== null);
	}

	async #updateTask(taskId: TaskId, checkLists: CheckListModel[]): void
	{
		const task = taskService.getStoreTask(taskId);

		const accomplicesIdsSet = new Set(task?.accomplicesIds);
		const auditorsIdsSet = new Set(task?.auditorsIds);
		const storedIds = new Set(this.excludeCopyDraft(taskId, checkLists).map(({ id }) => id));

		const users = [];
		checkLists.forEach((item: CheckListModel) => {
			const isStored = storedIds.has(item.id);

			item.accomplices?.forEach((accomplice: UserModel) => {
				users.push(accomplice);

				if (isStored)
				{
					accomplicesIdsSet.add(accomplice.id);
				}
			});
			item.auditors?.forEach((auditor: UserModel) => {
				users.push(auditor);

				if (isStored)
				{
					auditorsIdsSet.add(auditor.id);
				}
			});
		});

		const accomplicesIds = [...accomplicesIdsSet];
		const auditorsIds = [...auditorsIdsSet];

		await Core.getStore().dispatch(`${Model.Users}/upsertMany`, users);

		await taskService.updateStoreTask(taskId, {
			containsChecklist: checkLists.length > 0,
			checklist: checkLists.map((item: CheckListModel) => item.id),
			accomplicesIds,
			auditorsIds,
		});
	}

	async forceCompletePending(taskId: TaskId, options: { rejectOnError?: boolean } = {}): Promise<void>
	{
		await this.#forcePendingBatch(
			taskId,
			this.#completeBatch,
			() => this.#completeCheckLists(taskId),
			options.rejectOnError === true,
		);
	}

	async forceRenewPending(taskId: TaskId, options: { rejectOnError?: boolean } = {}): Promise<void>
	{
		await this.#forcePendingBatch(
			taskId,
			this.#renewBatch,
			() => this.#renewCheckLists(taskId),
			options.rejectOnError === true,
		);
	}

	async forceHideCompletedPending(): Promise<void>
	{
		await Promise.all(Object.values(this.#hideCompletedWriteChains));
	}

	async #forcePendingBatch(
		taskId: TaskId,
		batch: StatusBatch,
		send: () => Promise<void>,
		rejectOnError: boolean,
	): Promise<void>
	{
		const promises = [];
		const inFlight = batch.getInFlight(taskId);
		if (inFlight)
		{
			promises.push(inFlight);
		}

		if (batch.getPendingSize(taskId) > 0)
		{
			promises.push(batch.getPromise(taskId));
			await send();
		}

		await this.#waitForBatches(promises, rejectOnError);
	}

	async forceSavePending(taskId: TaskId, options: { rejectOnError?: boolean } = {}): Promise<void>
	{
		const rejectOnError = options.rejectOnError === true;
		await this.#waitForBatches([
			this.#saveQueue.wait(taskId, rejectOnError),
			this.forceCompletePending(taskId, options),
			this.forceRenewPending(taskId, options),
		], rejectOnError);
	}

	async #waitForBatches(promises: Promise<void>[], rejectOnError: boolean): Promise<void>
	{
		const errors = await Promise.all(promises.map((promise) => (
			promise
				.then(() => null)
				.catch((error) => error)
		)));

		if (rejectOnError)
		{
			const error = errors.find(Boolean);
			if (error)
			{
				throw error;
			}
		}
	}

	async #waitForInFlightBatches(taskId: TaskId): Promise<void>
	{
		await this.#waitForBatches([
			this.#completeBatch.getInFlight(taskId),
			this.#renewBatch.getInFlight(taskId),
		].filter(Boolean), false);
	}

	#getOriginalState(
		taskId: TaskId,
		checkListId: number,
		batch: StatusBatch,
		oppositeBatch: StatusBatch,
	): boolean
	{
		return batch.getOriginalState(taskId, checkListId)
			?? oppositeBatch.getOriginalState(taskId, checkListId)
			?? Boolean(this.#getById(checkListId)?.isComplete)
		;
	}

	async #restoreOriginalStates(
		taskId: number,
		originalStates: Map<number, boolean>,
		optimisticState: boolean,
	): Promise<void>
	{
		await Promise.all([...originalStates].map(async ([checkListId, isComplete]) => {
			if (this.#getById(checkListId)?.isComplete !== optimisticState)
			{
				return;
			}

			await this.$store.dispatch(`${Model.CheckList}/update`, {
				id: checkListId,
				fields: { isComplete, localCompleteState: null },
			});
		}));

		await this.recomputeVisibility(taskId);
	}

	async forceSaveAllPending(): Promise<void>
	{
		const allTaskIds = new Set([
			...this.#saveQueue.getTaskIds(),
			...this.#completeBatch.getTaskIds(),
			...this.#renewBatch.getTaskIds(),
		]);

		await Promise.all([
			...[...allTaskIds].map((taskId) => this.forceSavePending(taskId)),
			this.forceHideCompletedPending(),
		]);
	}

	#clone(checkLists: CheckListModel[]): CheckListModel[]
	{
		const { idsMap, nodeIdsMap } = checkLists.reduce((maps, { id, nodeId }) => {
			maps.idsMap.set(id, Text.getRandom());
			if (nodeId)
			{
				maps.nodeIdsMap.set(nodeId, Text.getRandom());
			}

			return maps;
		}, { idsMap: new Map(), nodeIdsMap: new Map() });

		return checkLists.map((checkList: CheckListModel) => ({
			...checkList,
			id: idsMap.get(checkList.id),
			copiedId: checkList.id,
			nodeId: nodeIdsMap.get(checkList.nodeId) ?? Text.getRandom(),
			parentId: idsMap.get(checkList.parentId) ?? 0,
			parentNodeId: nodeIdsMap.get(checkList.parentNodeId) ?? null,
			// The link belongs to the item of the origin: the copy is a free item until someone links it.
			link: null,
			actions: {
				modify: true,
				remove: true,
				toggle: true,
			},
		}));
	}

	get $store(): Store
	{
		return Core.getStore();
	}
}

export const checkListService = new CheckListService();
