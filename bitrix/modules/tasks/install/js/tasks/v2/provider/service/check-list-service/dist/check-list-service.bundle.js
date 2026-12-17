/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Provider = this.BX.Tasks.V2.Provider || {};
(function (exports, tasks_v2_model_users, tasks_v2_provider_service_userService, main_core, main_core_events, tasks_v2_core, tasks_v2_const, tasks_v2_lib_apiClient, tasks_v2_lib_idUtils, tasks_v2_provider_service_taskService) {
	'use strict';

	function prepareCheckLists(checklist) {
		const parentNodeIdMap = new Map();
		checklist.forEach(item => {
			parentNodeIdMap.set(item.id, item.nodeId);
		});
		return checklist.map(item => {
			const parentNodeId = item.parentId ? parentNodeIdMap.get(item.parentId) : 0;
			const isComplete = item.localCompleteState ?? item.isComplete;
			return {
				...item,
				parentNodeId,
				isComplete
			};
		});
	}

	// todo remove after features.isV2Enabled === true
	function prepareTitleCheckLists(checklist) {
		return checklist.map(item => {
			const title = prepareTitle(item);
			return {
				...item,
				title
			};
		});
	}
	function mapDtoToModel(checkList) {
		return {
			id: checkList.id,
			nodeId: checkList.nodeId,
			title: checkList.title,
			creator: checkList.creator ? tasks_v2_provider_service_userService.UserMappers.mapDtoToModel(checkList.creator) : null,
			toggledBy: checkList.toggledBy ? tasks_v2_provider_service_userService.UserMappers.mapDtoToModel(checkList.toggledBy) : null,
			toggledDate: checkList.toggledDate,
			accomplices: checkList.accomplices?.map(it => tasks_v2_provider_service_userService.UserMappers.mapDtoToModel(it)),
			auditors: checkList.auditors?.map(it => tasks_v2_provider_service_userService.UserMappers.mapDtoToModel(it)),
			attachments: checkList.attachments,
			isComplete: checkList.isComplete,
			isImportant: checkList.isImportant,
			parentId: checkList.parentId,
			parentNodeId: checkList.parentNodeId,
			sortIndex: checkList.sortIndex,
			actions: checkList.actions,
			link: mapLink(checkList.link),
			panelIsShown: checkList.panelIsShown,
			myFilterActive: checkList.myFilterActive,
			collapsed: checkList.collapsed,
			expanded: checkList.expanded,
			localCompleteState: checkList.localCompleteState,
			localCollapsedState: checkList.localCollapsedState,
			areCompletedCollapsed: checkList.areCompletedCollapsed,
			hidden: checkList.hidden,
			groupMode: checkList.groupMode
		};
	}
	function mapLink(link) {
		if (!link) {
			return null;
		}

		// Every field is spelled out: the store replaces the whole link, so a field missing in the response must not
		// leave the previous value behind.
		return {
			taskId: link.taskId ?? null,
			status: link.status ?? null,
			deadlineTs: link.deadlineTs ?? null
		};
	}
	function mapModelToSliderData(checkLists) {
		return Object.fromEntries(checkLists.map(item => {
			const accomplices = item.accomplices?.map(accomplice => ({
				ID: accomplice.id,
				TYPE: 'A',
				NAME: accomplice.name,
				IMAGE: accomplice.image,
				IS_COLLABER: accomplice.type === tasks_v2_model_users.UserTypes.Collaber ? 1 : ''
			}));
			const auditors = item.auditors?.map(auditor => ({
				ID: auditor.id,
				TYPE: 'U',
				NAME: auditor.name,
				IMAGE: auditor.image,
				IS_COLLABER: auditor.type === tasks_v2_model_users.UserTypes.Collaber ? 1 : ''
			}));
			const attachments = Object.fromEntries(item.attachments?.map(key => [key, key]));
			const members = [...accomplices, ...auditors].reduce((acc, curr) => {
				acc[curr.ID] = curr;
				return acc;
			}, {});
			const title = prepareTitle(item);
			const node = Object.fromEntries(Object.entries({
				NODE_ID: item.nodeId,
				TITLE: title,
				CREATED_BY: item.creator?.id,
				TOGGLED_BY: item.toggledBy?.id,
				TOGGLED_DATE: item.toggledDate,
				MEMBERS: members,
				NEW_FILE_IDS: attachments,
				ATTACHMENTS: attachments,
				IS_COMPLETE: item.isComplete,
				IS_IMPORTANT: item.isImportant,
				PARENT_ID: item.parentId,
				SORT_INDEX: item.sortIndex,
				ACTIONS: {
					MODIFY: item.actions.modify,
					REMOVE: item.actions.remove,
					TOGGLE: item.actions.toggle
				}
			}).filter(([, value]) => value !== null && value !== undefined));
			return [item.nodeId, node];
		}));
	}
	function getUserIdsFromChecklists(checkLists, userType) {
		return checkLists.flatMap(item => (item[userType] || []).map(user => user.id)).filter((id, idx, arr) => arr.indexOf(id) === idx);
	}
	function prepareTitle(item) {
		const names = [...(item.accomplices ?? []).map(member => member.name), ...(item.auditors ?? []).map(member => member.name)].join(' ');
		if (names) {
			return `${item.title} ${names}`;
		}
		return item.title;
	}

	/**
	 * Context for computing visibility of checklist items.
	 *
	 * @property {boolean} [hide] - Legacy override for all roots.
	 * @property {Set<number|string>} [currentUserItemIds=new Set()] - IDs of items the current user is
	 *   involved in (accomplice/auditor); used by the per-root myFilter dimension (see function header).
	 * @property {Set<number|string>} [forceHiddenItemIds=new Set()] - IDs of deleting items. Every item
	 *   in these subtrees remains hidden regardless of the other visibility dimensions.
	 */

	/**
	 * Original checklist item plus recomputed visibility fields.
	 */

	/**
	 * Full-recompute of checklist item visibility for a single entity (flat array, one entity):
	 * O(n) to build the itemById index + O(n * depth) for the per-item upward walks
	 * (findRoot / hasCollapsedParentAbove). Depth is the checklist nesting depth (small in practice).
	 * Upward walks stop on an already visited id, so a corrupted parentId cycle cannot hang the recompute.
	 *
	 * Items are hidden if any visibility dimension applies:
	 *   - collapse: some parent above has localCollapsedState === true (consistent with CheckListManager.isItemCollapsed);
	 *   - hideCompleted: item is completed AND its root has areCompletedCollapsed enabled; completeness is
	 *     (localCompleteState ?? isComplete) === true;
	 *   - myFilter (per-root): the item's ROOT has myFilterActive === true AND item.id is NOT in currentUserItemIds.
	 *     myFilterActive is read from the item's own root, not from context.
	 *   - forceHidden: the item or any ancestor is listed in forceHiddenItemIds.
	 *
	 * Collapse, hideCompleted and myFilter apply only to non-root items. A root is visible unless forceHidden applies;
	 * Each root owns areCompletedCollapsed. context.hide is used only by legacy callers.
	 *
	 * @param {CheckListModel[]} items
	 * @param {ApplyHideCompletedContext} context
	 * @returns {CheckListVisibilityUpdate[]}
	 */
	function applyHideCompleted(items, context) {
		const {
			hide,
			currentUserItemIds = new Set(),
			forceHiddenItemIds = new Set()
		} = context;
		const itemById = new Map();
		items.forEach(item => {
			itemById.set(item.id, item);
		});
		const updates = [];
		items.forEach(item => {
			const forceHidden = isForceHidden(item, itemById, forceHiddenItemIds);
			if (item.parentId === 0 || item.parentId === null || item.parentId === undefined) {
				updates.push({
					...item,
					hidden: forceHidden,
					areCompletedCollapsed: hide ?? item.areCompletedCollapsed ?? false
				});
				return;
			}

			// Non-root: compute the remaining three dimensions; forceHidden was resolved above.
			const collapseDimension = hasCollapsedParentAbove(item.parentId, itemById);
			// MyFilter is per-root: read myFilterActive from this item's own root.
			const root = findRoot(item, itemById);
			const hideCompletedDimension = (hide ?? root?.areCompletedCollapsed ?? false) && isCompleted(item);
			const myFilterDimension = root?.myFilterActive === true && !currentUserItemIds.has(item.id);
			const hidden = forceHidden || collapseDimension || hideCompletedDimension || myFilterDimension;
			updates.push({
				...item,
				hidden
			});
		});
		return updates;
	}
	function collectCurrentUserItemIds(items, currentUserId) {
		const currentUserItemIds = new Set();
		items.forEach(item => {
			const hasUser = item.accomplices?.some(user => user.id === currentUserId) || item.auditors?.some(user => user.id === currentUserId);
			if (hasUser && item.parentId !== 0) {
				currentUserItemIds.add(item.id);
			}
		});
		return currentUserItemIds;
	}

	/**
	 * Whether a recomputed item differs in visibility from its stored counterpart. applyHideCompleted
	 * clones every item, so callers use this to skip unchanged clones before upserting (avoids redundant
	 * Vuex updates and rerenders). A missing stored item counts as changed.
	 */
	function visibilityChanged(update, stored) {
		return !stored || stored.hidden !== update.hidden || stored.areCompletedCollapsed !== update.areCompletedCollapsed;
	}

	/** Collapse via localCollapsedState is true if any parent above (walking up via parentId) is collapsed. */
	function hasCollapsedParentAbove(parentId, itemById) {
		let currentParentId = parentId;
		const visitedIds = new Set();
		while (currentParentId !== 0 && currentParentId !== null && currentParentId !== undefined) {
			if (visitedIds.has(currentParentId)) {
				break;
			}
			visitedIds.add(currentParentId);
			const parentItem = itemById.get(currentParentId);
			if (!parentItem) {
				break;
			}
			if (parentItem.localCollapsedState === true) {
				return true;
			}
			currentParentId = parentItem.parentId ?? 0;
		}
		return false;
	}

	/**
	 * Root item (parentId === 0); null if no root is reachable via parentId (root not among items,
	 * or the parentId chain loops back on itself).
	 */
	function findRoot(item, itemById) {
		let current = item;
		const visitedIds = new Set();
		while (current && current.parentId !== 0 && current.parentId !== null && current.parentId !== undefined) {
			if (visitedIds.has(current.id)) {
				return null;
			}
			visitedIds.add(current.id);
			current = itemById.get(current.parentId);
		}
		return current ?? null;
	}
	function isCompleted(item) {
		return (item.localCompleteState ?? item.isComplete) === true;
	}
	function isForceHidden(item, itemById, forceHiddenItemIds) {
		let current = item;
		const visitedIds = new Set();
		while (current) {
			if (visitedIds.has(current.id)) {
				break;
			}
			visitedIds.add(current.id);
			if (forceHiddenItemIds.has(current.id)) {
				return true;
			}
			if (current.parentId === 0 || current.parentId === null || current.parentId === undefined) {
				break;
			}
			current = itemById.get(current.parentId);
		}
		return false;
	}

	// The events of the channel come from outside and carry the fact alone, so there is no series of edits of a user
	// to wait out: the window only has to glue together the burst of one change.
	const DebounceDelay$1 = 500;

	/**
	 * Per-task set of checklist items whose link has gone stale.
	 *
	 * The set is the whole state: the caller marks items and waits for nothing, so the batch owes it neither a promise
	 * nor a state to roll back to. Every task has a window of its own, so a burst of events over one task ends in a
	 * single read no matter how many items it named.
	 */
	class LinkRefreshBatch {
		#flush;
		#itemIds = {};
		#debounced = {};
		constructor(flush) {
			this.#flush = flush;
		}
		add(taskId, itemIds) {
			this.#itemIds[taskId] ??= new Set();
			itemIds.forEach(itemId => this.#itemIds[taskId].add(itemId));
			this.#debounced[taskId] ??= main_core.Runtime.debounce(this.#flush, DebounceDelay$1);
			this.#debounced[taskId](taskId);
		}
		takePending(taskId) {
			const itemIds = this.#itemIds[taskId] ?? new Set();
			delete this.#itemIds[taskId];
			return itemIds;
		}

		/**
		 * Gives back the items of a read that failed. No window is opened over them: the next event of the same task
		 * is what tries them again.
		 */
		restore(taskId, itemIds) {
			this.#itemIds[taskId] ??= new Set();
			itemIds.forEach(itemId => this.#itemIds[taskId].add(itemId));
		}
		clearTask(taskId) {
			delete this.#itemIds[taskId];
		}
	}

	const DebounceDelay = 1500;
	/**
	 * Per-task queue of checklist items waiting for one status endpoint (complete or renew).
	 * Keeps the pending ids, the states to roll back to and the promise callers await, so that
	 * the two opposite operations do not have to juggle parallel maps.
	 */
	class StatusBatch {
		#flush;
		#checkListIds = {};
		#originalStates = {};
		#promises = {};
		#inFlightPromises = {};
		#debounced = {};
		constructor(flush) {
			this.#flush = flush;
		}
		add(taskId, checkListId, originalState) {
			this.#checkListIds[taskId] ??= new Set();
			this.#checkListIds[taskId].add(checkListId);
			this.#originalStates[taskId] ??= new Map();
			this.#originalStates[taskId].set(checkListId, originalState);
			this.#promises[taskId] ??= new Resolvable();
			this.#debounced[taskId] ??= this.#createDebounced();
			this.#debounced[taskId](taskId);
			return this.#promises[taskId];
		}
		remove(taskId, checkListId) {
			const checkListIds = this.#checkListIds[taskId];
			if (!checkListIds?.delete(checkListId)) {
				return;
			}
			this.#originalStates[taskId]?.delete(checkListId);
			if (this.#originalStates[taskId]?.size === 0) {
				delete this.#originalStates[taskId];
			}
			if (checkListIds.size > 0) {
				return;
			}
			delete this.#checkListIds[taskId];
			const promise = this.#promises[taskId];
			delete this.#promises[taskId];
			promise?.resolve();
		}
		takePending(taskId) {
			const checkListIds = this.#checkListIds[taskId];
			delete this.#checkListIds[taskId];
			const originalStates = this.#originalStates[taskId] ?? new Map();
			delete this.#originalStates[taskId];
			const promise = this.#promises[taskId];
			delete this.#promises[taskId];
			return {
				checkListIds,
				originalStates,
				promise
			};
		}
		getOriginalState(taskId, checkListId) {
			return this.#originalStates[taskId]?.get(checkListId);
		}
		getPendingSize(taskId) {
			return this.#checkListIds[taskId]?.size ?? 0;
		}
		getPromise(taskId) {
			return this.#promises[taskId];
		}
		markInFlight(taskId, promise) {
			this.#inFlightPromises[taskId] = promise;
		}
		clearInFlight(taskId, promise) {
			if (this.#inFlightPromises[taskId] === promise) {
				delete this.#inFlightPromises[taskId];
			}
		}
		getInFlight(taskId) {
			return this.#inFlightPromises[taskId];
		}
		getTaskIds() {
			const taskIds = new Set([...Object.keys(this.#checkListIds), ...Object.keys(this.#inFlightPromises)]);
			return [...taskIds].map(taskId => tasks_v2_lib_idUtils.idUtils.isTemplate(taskId) ? taskId : Number(taskId));
		}
		clear(taskId) {
			delete this.#checkListIds[taskId];
			delete this.#originalStates[taskId];
			delete this.#inFlightPromises[taskId];
			const promise = this.#promises[taskId];
			delete this.#promises[taskId];
			promise?.resolve();
		}
		#createDebounced() {
			const debounced = main_core.Runtime.debounce(async taskId => {
				try {
					await this.#flush(taskId);
				} finally {
					if (this.#debounced[taskId] === debounced && !this.#checkListIds[taskId]) {
						delete this.#debounced[taskId];
					}
				}
			}, DebounceDelay);
			return debounced;
		}
	}
	function Resolvable() {
		const promise = new Promise((resolve, reject) => {
			this.resolve = resolve;
			this.reject = reject;
		});
		promise.resolve = this.resolve;
		promise.reject = this.reject;
		return promise;
	}

	const COPY_FAILED_CODE = 'COPY_FAILED';

	class SaveQueue
	{
		#save;
		#processing = new Map();
		#pending = new Map();
		#drains = new Map();
		#terminalErrors = new Map();

		constructor(save)
		{
			this.#save = save;
		}

		enqueue(taskId, args)
		{
			return new Promise((resolve, reject) => {
				const waiter = { resolve, reject };
				if (this.#processing.has(taskId))
				{
					const pending = this.#pending.get(taskId);
					if (pending)
					{
						SaveQueue.#refuseDisplacedCopy(taskId, pending, args);
						pending.arguments = SaveQueue.#absorbCopy(pending.arguments, args);
						pending.waiters.push(waiter);
						if (args.copySource)
						{
							pending.copyWaiter = waiter;
						}
					}
					else
					{
						this.#pending.set(taskId, {
							arguments: args,
							waiters: [waiter],
							copyWaiter: args.copySource ? waiter : null,
						});
					}

					return;
				}

				this.#drains.set(taskId, this.#createDrain());
				this.#start(taskId, args, [waiter]);
			});
		}

		static #absorbCopy(pending, next)
		{
			if (pending.copySource && !next.copySource)
			{
				return { ...next, copySource: pending.copySource };
			}

			return next;
		}

		static #refuseDisplacedCopy(taskId, queued, next)
		{
			if (!queued.arguments.copySource || !next.copySource)
			{
				return;
			}

			const displaced = queued.copyWaiter;
			queued.copyWaiter = null;
			if (!displaced)
			{
				return;
			}

			queued.waiters = queued.waiters.filter((it) => it !== displaced);
			displaced.reject(SaveQueue.#displacedCopyError(taskId));
		}

		static #displacedCopyError(taskId)
		{
			return Object.assign(
				new Error(`Checklist copy for ${taskId} gave way to a newer copy`),
				{ errors: [{ code: COPY_FAILED_CODE, message: '' }] },
			);
		}

		hasPending(taskId)
		{
			return this.#processing.has(taskId) || this.#pending.has(taskId);
		}

		hasTail(taskId)
		{
			return this.#pending.has(taskId);
		}

		getTaskIds()
		{
			return [...new Set([
				...this.#processing.keys(),
				...this.#pending.keys(),
			])];
		}

		async wait(taskId, rejectOnError = false)
		{
			const drain = this.#drains.get(taskId);
			if (!drain)
			{
				if (rejectOnError && this.#terminalErrors.has(taskId))
				{
					throw this.#terminalErrors.get(taskId);
				}

				return;
			}

			const errors = await drain.promise;
			if (rejectOnError && errors.length > 0)
			{
				throw errors[0];
			}
		}

		clearTerminalError(taskId)
		{
			this.#terminalErrors.delete(taskId);
		}

		clear(taskId)
		{
			const error = new Error(`Checklist save queue for ${taskId} was cleared`);
			const processing = this.#processing.get(taskId);
			const pending = this.#pending.get(taskId);

			processing?.waiters.forEach(({ reject }) => reject(error));
			pending?.waiters.forEach(({ reject }) => reject(error));

			this.#processing.delete(taskId);
			this.#pending.delete(taskId);
			this.#finishDrain(taskId, error);
		}

		#createDrain()
		{
			let drainResolve = () => null;
			const promise = new Promise((resolve) => {
				drainResolve = resolve;
			});

			return { promise, resolve: drainResolve, errors: [] };
		}

		#finishDrain(taskId, error)
		{
			const drain = this.#drains.get(taskId);
			if (!drain)
			{
				return;
			}

			if (error)
			{
				drain.errors.push(error);
			}

			if (drain.errors.length > 0)
			{
				this.#terminalErrors.set(taskId, drain.errors[0]);
			}

			this.#drains.delete(taskId);
			drain.resolve(drain.errors);
		}

		#start(taskId, args, waiters)
		{
			const promise = this.#runSave(taskId, args);
			this.#processing.set(taskId, { promise, waiters });

			void promise
				.then((result) => {
					if (this.#processing.get(taskId)?.promise !== promise)
					{
						return;
					}

					const pending = this.#pending.get(taskId);
					if (pending)
					{
						// An intermediate response is not applied while a tail is queued, so its callers
						// must settle with the write that does apply the result, not with this one.
						pending.waiters = [...waiters, ...pending.waiters];

						return;
					}

					const drain = this.#drains.get(taskId);
					if (drain)
					{
						drain.errors.length = 0;
					}

					waiters.forEach(({ resolve }) => resolve(result));
				})
				.catch((error) => {
					if (this.#processing.get(taskId)?.promise !== promise)
					{
						return;
					}

					this.#drains.get(taskId)?.errors.push(error);
					waiters.forEach(({ reject }) => reject(error));
				})
				.finally(() => {
					const processing = this.#processing.get(taskId);
					if (processing?.promise !== promise)
					{
						return;
					}

					const pending = this.#pending.get(taskId);
					this.#pending.delete(taskId);

					if (pending)
					{
						this.#start(taskId, pending.arguments, pending.waiters);

						return;
					}

					this.#processing.delete(taskId);
					this.#finishDrain(taskId);
				})
			;
		}

		#runSave(taskId, args)
		{
			try
			{
				return this.#save(taskId, args);
			}
			catch (error)
			{
				return Promise.reject(error);
			}
		}
	}

	const SEMANTIC_SCALAR_FIELDS = ['title', 'parentId', 'sortIndex', 'isImportant', 'isComplete'];
	const MEMBER_FIELDS = ['accomplices', 'auditors'];
	const ATTACHMENT_FIELD = 'attachments';
	const CARRIED_LOCAL_FIELDS = ['actions',
	// the link of an item is read per reader and travels in its own push, so a tree without it must not clear it
	'link', 'panelIsShown', 'myFilterActive', 'collapsed', 'expanded', 'localCollapsedState', 'areCompletedCollapsed', 'hidden', 'groupMode'];
	function carryLocalFields(target, localItem) {
		CARRIED_LOCAL_FIELDS.forEach(field => {
			if (target[field] !== undefined && target[field] !== null) {
				return;
			}
			if (localItem && localItem[field] !== undefined && localItem[field] !== null) {
				target[field] = localItem[field];
			} else {
				delete target[field];
			}
		});
		return target;
	}
	function reconcileLocalCompleteState(merged, localItem, id, isFieldActive) {
		const localValue = localItem ? localItem.localCompleteState : undefined;
		if (isFieldActive(id, 'isComplete') && localValue !== undefined && localValue !== null) {
			merged.localCompleteState = localValue;
		} else {
			merged.localCompleteState = null;
		}
	}
	function indexById(items) {
		const map = new Map();
		items.forEach(item => {
			map.set(item.id, item);
		});
		return map;
	}
	function memberSetsEqual(a, b) {
		const aIds = new Set((a ?? []).map(u => u.id));
		const bIds = new Set((b ?? []).map(u => u.id));
		if (aIds.size !== bIds.size) {
			return false;
		}
		for (const id of aIds) {
			if (!bIds.has(id)) {
				return false;
			}
		}
		return true;
	}
	function attachmentSetsEqual(a, b) {
		return memberSetsEqual(a, b);
	}
	function scalarChanged(base, candidate, field) {
		const baseVal = base ? base[field] : undefined;
		return baseVal !== candidate[field];
	}
	function resolveIncomingActions(incomingItem, options, localCanToggle = false) {
		const creatorId = incomingItem?.creator?.id;
		const currentUserId = options.currentUserId;
		const canEdit = options.checklistEdit === true || creatorId !== null && creatorId !== undefined && currentUserId !== null && currentUserId !== undefined && creatorId === currentUserId;
		return {
			modify: canEdit,
			remove: canEdit,
			toggle: options.checklistToggle === true || localCanToggle === true
		};
	}
	function mergeCheckLists(base, local, incoming, options = {}) {
		const isFieldActive = typeof options.isFieldActive === 'function' ? options.isFieldActive : () => false;
		const getActiveFieldValue = typeof options.getActiveFieldValue === 'function' ? options.getActiveFieldValue : () => undefined;
		const baseMap = indexById(base ?? []);
		const localMap = indexById(local ?? []);
		const incomingMap = indexById(incoming ?? []);
		const localCanToggle = [...localMap.values()].some(it => it?.actions?.toggle === true);
		const conflicts = [];
		const deferred = [];
		const allIds = new Set([...baseMap.keys(), ...localMap.keys(), ...incomingMap.keys()]);
		const mergedMap = new Map();
		allIds.forEach(id => {
			const baseItem = baseMap.get(id) ?? null;
			const localItem = localMap.get(id) ?? null;
			const incomingItem = incomingMap.get(id) ?? null;
			if (!incomingItem && localItem && baseItem) {
				const activeTitle = getActiveFieldValue(id, 'title');
				const localWithActiveTitle = activeTitle === undefined ? localItem : {
					...localItem,
					title: activeTitle
				};
				const localChanged = SEMANTIC_SCALAR_FIELDS.some(f => scalarChanged(baseItem, localWithActiveTitle, f)) || !memberSetsEqual(baseItem.accomplices, localItem.accomplices) || !memberSetsEqual(baseItem.auditors, localItem.auditors) || !attachmentSetsEqual(baseItem.attachments, localItem.attachments);
				if (localChanged) {
					conflicts.push({
						id,
						field: 'deleted',
						base: baseItem,
						local: localWithActiveTitle,
						incoming: null,
						resolution: 'MANUAL'
					});
					mergedMap.set(id, localWithActiveTitle);
				}
				return;
			}
			if (!localItem && incomingItem && baseItem) {
				const incomingChanged = SEMANTIC_SCALAR_FIELDS.some(f => scalarChanged(baseItem, incomingItem, f)) || !memberSetsEqual(baseItem.accomplices, incomingItem.accomplices) || !memberSetsEqual(baseItem.auditors, incomingItem.auditors) || !attachmentSetsEqual(baseItem.attachments, incomingItem.attachments);
				if (incomingChanged) {
					conflicts.push({
						id,
						field: 'deleted',
						base: baseItem,
						local: null,
						incoming: incomingItem,
						resolution: 'MANUAL'
					});
					mergedMap.set(id, carryLocalFields({
						...incomingItem
					}, null));
				}
				return;
			}
			if (!incomingItem && !baseItem && localItem) {
				mergedMap.set(id, localItem);
				return;
			}
			if (!localItem && !baseItem && incomingItem) {
				const newItem = carryLocalFields({
					...incomingItem
				}, null);
				if (newItem.actions === undefined) {
					newItem.actions = resolveIncomingActions(incomingItem, options, localCanToggle);
				}
				mergedMap.set(id, newItem);
				return;
			}
			if (!localItem && !incomingItem) {
				return;
			}
			if (!baseItem && localItem && incomingItem) {
				const merged = carryLocalFields({
					...incomingItem
				}, localItem);
				reconcileLocalCompleteState(merged, localItem, id, isFieldActive);
				mergedMap.set(id, merged);
				return;
			}
			const merged = {
				...incomingItem
			};
			SEMANTIC_SCALAR_FIELDS.forEach(field => {
				const localChanged = scalarChanged(baseItem, localItem, field);
				const incomingChanged = scalarChanged(baseItem, incomingItem, field);
				const divergentConflict = localChanged && incomingChanged && localItem[field] !== incomingItem[field];
				if (field === 'title' && divergentConflict) {
					conflicts.push({
						id,
						field: 'title',
						base: baseItem[field],
						local: localItem[field],
						incoming: incomingItem[field],
						resolution: 'MANUAL'
					});
					merged[field] = localItem[field];
					return;
				}
				if (incomingChanged && isFieldActive(id, field)) {
					merged[field] = localItem[field];
					deferred.push({
						id,
						field,
						value: incomingItem[field]
					});
					return;
				}
				if (divergentConflict) {
					merged[field] = incomingItem[field];
				} else if (localChanged && !incomingChanged) {
					merged[field] = localItem[field];
				}
			});
			MEMBER_FIELDS.forEach(field => {
				const localChanged = !memberSetsEqual(baseItem[field], localItem[field]);
				const incomingChanged = !memberSetsEqual(baseItem[field], incomingItem[field]);
				if (localChanged && !incomingChanged) {
					merged[field] = localItem[field];
				}
			});
			const baseAtts = baseItem[ATTACHMENT_FIELD] ?? [];
			const localAtts = localItem[ATTACHMENT_FIELD] ?? [];
			const incomingAtts = incomingItem[ATTACHMENT_FIELD] ?? [];
			const baseIds = new Set(baseAtts.map(a => a.id));
			const localIds = new Set(localAtts.map(a => a.id));
			const incomingIds = new Set(incomingAtts.map(a => a.id));
			const localAdded = localAtts.filter(a => !baseIds.has(a.id));
			const incomingAdded = incomingAtts.filter(a => !baseIds.has(a.id));
			const localRemoved = baseAtts.filter(a => !localIds.has(a.id));
			const incomingRemoved = baseAtts.filter(a => !incomingIds.has(a.id));
			const localAttsChanged = localAdded.length > 0 || localRemoved.length > 0;
			const incomingAttsChanged = incomingAdded.length > 0 || incomingRemoved.length > 0;
			const removalConflict = localAttsChanged && incomingAttsChanged && (localRemoved.some(a => incomingIds.has(a.id)) || incomingRemoved.some(a => localIds.has(a.id)));
			if (removalConflict) {
				conflicts.push({
					id,
					field: ATTACHMENT_FIELD,
					base: baseAtts,
					local: localAtts,
					incoming: incomingAtts,
					resolution: 'MANUAL'
				});
				merged[ATTACHMENT_FIELD] = incomingAtts;
			} else {
				const removedIds = new Set([...localRemoved, ...incomingRemoved].map(a => a.id));
				const attById = new Map();
				baseAtts.forEach(a => attById.set(a.id, a));
				localAtts.forEach(a => attById.set(a.id, a));
				incomingAtts.forEach(a => attById.set(a.id, a));
				const resultIds = new Set([...baseAtts.map(a => a.id).filter(attId => !removedIds.has(attId)), ...localAdded.map(a => a.id), ...incomingAdded.map(a => a.id)]);
				merged[ATTACHMENT_FIELD] = [...resultIds].map(attId => attById.get(attId));
			}
			carryLocalFields(merged, localItem);
			reconcileLocalCompleteState(merged, localItem, id, isFieldActive);
			mergedMap.set(id, merged);
		});
		const appendDescendants = (rootIds, sourceMap) => {
			if (rootIds.length === 0) {
				return;
			}
			const childrenByParent = new Map();
			sourceMap.forEach(it => {
				const siblings = childrenByParent.get(it.parentId) ?? [];
				siblings.push(it);
				childrenByParent.set(it.parentId, siblings);
			});
			const stack = [...rootIds];
			while (stack.length > 0) {
				const parentId = stack.pop();
				(childrenByParent.get(parentId) ?? []).forEach(child => {
					if (!mergedMap.has(child.id)) {
						mergedMap.set(child.id, carryLocalFields({
							...child
						}, localMap.get(child.id) ?? null));
					}
					stack.push(child.id);
				});
			}
		};
		const keptDeletedConflicts = conflicts.filter(c => c.field === 'deleted');
		appendDescendants(keptDeletedConflicts.filter(c => c.local !== null).map(c => c.id), localMap);
		appendDescendants(keptDeletedConflicts.filter(c => c.local === null && c.incoming !== null).map(c => c.id), incomingMap);
		return {
			merged: [...mergedMap.values()],
			conflicts,
			deferred
		};
	}
	function deriveParentCompletion(items, options = {}) {
		const isFieldActive = typeof options.isFieldActive === 'function' ? options.isFieldActive : () => false;
		const byId = indexById(items ?? []);
		const childIds = new Map();
		(items ?? []).forEach(item => {
			const siblings = childIds.get(item.parentId) ?? [];
			siblings.push(item.id);
			childIds.set(item.parentId, siblings);
		});
		const depthCache = new Map();
		const depthOf = item => {
			if (depthCache.has(item.id)) {
				return depthCache.get(item.id);
			}
			const path = [];
			const visited = new Set();
			let current = item;
			while (current && current.parentId && !depthCache.has(current.id) && !visited.has(current.id)) {
				path.push(current);
				visited.add(current.id);
				current = byId.get(current.parentId);
			}
			let depth = current && depthCache.has(current.id) ? depthCache.get(current.id) : 0;
			for (let index = path.length - 1; index >= 0; index--) {
				depth++;
				depthCache.set(path[index].id, depth);
			}
			return depthCache.get(item.id) ?? 0;
		};
		const parents = (items ?? []).filter(item => childIds.has(item.id)).sort((a, b) => depthOf(b) - depthOf(a));
		parents.forEach(parent => {
			if (isFieldActive(parent.id, 'isComplete')) {
				return;
			}
			const children = (childIds.get(parent.id) ?? []).map(id => byId.get(id));
			if (children.length === 0) {
				return;
			}
			const allComplete = children.every(child => child.localCompleteState ?? child.isComplete);
			const currentParent = byId.get(parent.id);
			if ((currentParent.isComplete ?? false) !== allComplete) {
				byId.set(parent.id, {
					...currentParent,
					isComplete: allComplete
				});
			}
		});
		return (items ?? []).map(item => byId.get(item.id));
	}

	class ActiveFieldRegistry {
		#registry = new Map();
		#key(itemId, field) {
			return `${itemId}:${field}`;
		}
		register(itemId, field) {
			const k = this.#key(itemId, field);
			const entry = this.#registry.get(k);
			this.#registry.set(k, {
				count: (entry?.count ?? 0) + 1,
				value: entry?.value
			});
		}
		release(itemId, field) {
			const k = this.#key(itemId, field);
			const entry = this.#registry.get(k);
			if (!entry || entry.count <= 1) {
				this.#registry.delete(k);
			} else {
				this.#registry.set(k, {
					...entry,
					count: entry.count - 1
				});
			}
		}
		isActive(itemId, field) {
			return this.#registry.has(this.#key(itemId, field));
		}
		getValue(itemId, field) {
			return this.#registry.get(this.#key(itemId, field))?.value;
		}
		setValue(itemId, field, value) {
			const k = this.#key(itemId, field);
			const entry = this.#registry.get(k);
			if (entry) {
				this.#registry.set(k, {
					...entry,
					value
				});
			}
		}
	}
	const activeFieldRegistry = new ActiveFieldRegistry();

	function selectSubtreeIds(checkLists, rootId) {
		const childrenByParentId = new Map();
		checkLists.forEach(item => {
			const children = childrenByParentId.get(item.parentId) ?? [];
			children.push(item);
			childrenByParentId.set(item.parentId, children);
		});
		const subtreeIds = new Set([rootId]);
		const queue = [rootId];
		for (let index = 0; index < queue.length; index++) {
			const children = childrenByParentId.get(queue[index]) ?? [];
			children.forEach(item => {
				if (!subtreeIds.has(item.id)) {
					subtreeIds.add(item.id);
					queue.push(item.id);
				}
			});
		}
		return subtreeIds;
	}
	function selectCopyDraftIds(checkLists, draft) {
		if (!draft) {
			return new Set();
		}
		return selectSubtreeIds(checkLists, draft.rootId);
	}
	function selectCopyDraftItems(checkLists, draft) {
		const draftIds = selectCopyDraftIds(checkLists, draft);
		const items = checkLists.filter(item => draftIds.has(item.id));
		return [...items.filter(item => item.id !== draft?.rootId), ...items.filter(item => item.id === draft?.rootId)];
	}
	function excludeCopyDraftItems(checkLists, draft) {
		if (!draft) {
			return checkLists;
		}
		const draftIds = selectCopyDraftIds(checkLists, draft);
		return checkLists.filter(item => !draftIds.has(item.id));
	}
	function mergeCopyDraftItems(checkLists, draftItems) {
		if (draftItems.length === 0) {
			return checkLists;
		}
		const draftIds = new Set(draftItems.map(({
			id
		}) => id));
		return [...checkLists.filter(item => !draftIds.has(item.id)), ...draftItems];
	}

	function buildCopyDraftPayload(checkLists, {
		sourceEntityId,
		sourceCheckListId,
		suffix
	}) {
		const subtree = selectServerSubtree(checkLists, sourceCheckListId);
		const root = subtree.find(item => item.id === sourceCheckListId);
		if (!root) {
			return null;
		}
		const idsMap = new Map(subtree.map(({
			id
		}) => [id, main_core.Text.getRandom()]));
		const rootId = idsMap.get(sourceCheckListId);
		const defaultTitle = buildDefaultTitle(root.title, suffix);
		const items = subtree.map(item => {
			const copy = copyItem(item, idsMap);
			return item.id === sourceCheckListId ? {
				...copy,
				title: defaultTitle
			} : copy;
		});
		return {
			sourceEntityId,
			sourceCheckListId,
			rootId,
			defaultTitle,
			items
		};
	}
	function toCopyDraftRecord(payload) {
		return {
			sourceEntityId: payload.sourceEntityId,
			sourceCheckListId: payload.sourceCheckListId,
			rootId: payload.rootId,
			defaultTitle: payload.defaultTitle
		};
	}
	function titleForRequest(root, draft) {
		return root.title === draft.defaultTitle ? '' : root.title;
	}
	function selectServerSubtree(checkLists, rootId) {
		const serverItems = checkLists.filter(item => main_core.Type.isNumber(item.id));
		const subtreeIds = selectSubtreeIds(serverItems, rootId);
		const subtree = serverItems.filter(item => subtreeIds.has(item.id));
		return [...subtree.filter(item => item.id !== rootId), ...subtree.filter(item => item.id === rootId)];
	}
	function copyItem(item, idsMap) {
		const id = idsMap.get(item.id);
		const parentId = idsMap.get(item.parentId) ?? 0;
		return {
			...item,
			id,
			nodeId: id,
			copiedId: item.id,
			parentId,
			parentNodeId: parentId === 0 ? null : parentId,
			isComplete: false,
			localCompleteState: null,
			toggledBy: null,
			toggledDate: null,
			link: null,
			actions: {
				modify: true,
				remove: true,
				toggle: true
			}
		};
	}
	function buildDefaultTitle(title, suffix) {
		return title.endsWith(suffix) ? title : `${title} ${suffix}`;
	}

	const TemplateCopyTransport = Object.freeze({
		endpoint: tasks_v2_const.Endpoint.TemplateCheckListCopy,
		targetParam: 'template',
		sourceParam: 'sourceTemplate',
		optionalFields: Object.freeze([])
	});

	const CopyDraftStatus = Object.freeze({
		Success: 'success',
		NotSent: 'notSent',
		Error: 'error'
	});
	const COPY_TRANSPORTS = Object.freeze({
		task: Object.freeze({
			endpoint: tasks_v2_const.Endpoint.CheckListCopy,
			targetParam: 'task',
			sourceParam: 'sourceTask',
			optionalFields: Object.freeze(['skipNotification', 'baseRevision'])
		}),
		template: TemplateCopyTransport
	});
	const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
	function resolveCopyTransport(entityId) {
		return COPY_TRANSPORTS[copyTransportKey(entityId)] ?? null;
	}
	function copyTransportKey(entityId) {
		return tasks_v2_lib_idUtils.idUtils.isTemplate(entityId) ? 'template' : 'task';
	}
	function buildCopyRequest(transport, {
		targetEntityId,
		checklist,
		draft,
		optional
	}) {
		const payload = {
			[transport.targetParam]: {
				id: tasks_v2_lib_idUtils.idUtils.unbox(targetEntityId),
				checklist
			},
			[transport.sourceParam]: {
				id: tasks_v2_lib_idUtils.idUtils.unbox(draft.sourceEntityId)
			},
			sourceCheckListId: draft.sourceCheckListId
		};
		transport.optionalFields.forEach(field => {
			if (optional[field] !== undefined) {
				payload[field] = optional[field];
			}
		});
		return payload;
	}
	function applyCopyTitle(checkLists, draft) {
		return checkLists.map(item => item.id === draft.rootId ? {
			...item,
			title: titleForRequest(item, draft)
		} : item);
	}
	function toCopyError(error) {
		const [firstError] = error?.errors ?? [];
		return {
			code: firstError?.code ?? NETWORK_ERROR_CODE,
			message: firstError?.message ?? error?.message ?? ''
		};
	}

	const CONFLICT_MAX_RETRIES = 3;
	const CONFLICT_RETRY_BASE_DELAY_MS = 300;
	const SAVE_RETRY_DELAYS_MS = [300, 600, 1200];

	// One link as the read of links answers it: the fields of the link field of an item, and the item it belongs to.

	// What the read of links says may be done with the link of an item. Unlike a link, it comes for every item asked
	// about -- an item that has just lost its link is exactly the one whose flags have to change.

	class CheckListService {
		#getPromises = {};
		#freshTreePromises = {};
		#refreshPromises = {};
		#completeBatch = new StatusBatch(taskId => this.#completeCheckLists(taskId));
		#renewBatch = new StatusBatch(taskId => this.#renewCheckLists(taskId));
		#linkRefreshBatch = new LinkRefreshBatch(taskId => this.#refreshLinks(taskId));
		#detachedLinkTokens = new Map();
		#saveQueue = new SaveQueue((taskId, args) => this.#saveQueued(taskId, args));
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
		#hideCompletedWriteChains = {};
		constructor() {
			main_core.Event.bind(window, 'beforeunload', this.handleBeforeUnload);
			main_core_events.EventEmitter.subscribe(tasks_v2_const.EventName.CardClosed, this.#handleCardClosed);
			main_core_events.EventEmitter.subscribe(tasks_v2_const.EventName.FullCardClosed, this.#handleCardClosed);
		}
		handleBeforeUnload = () => {
			void this.forceSaveAllPending();
		};
		#handleCardClosed = event => {
			const taskId = event?.getData()?.taskId;
			if (taskId !== undefined && taskId !== null) {
				void this.clearTask(taskId);
			}
		};
		clearTask(taskId) {
			if (!this.#hasPendingOperations(taskId)) {
				this.#clearTaskState(taskId);
				return this.discardCopyDraft(taskId);
			}
			const stateVersion = this.#getTaskStateVersion(taskId);
			const serverVersion = this.#getTaskServerVersion(taskId);
			return this.forceSavePending(taskId).finally(async () => {
				await this.discardCopyDraft(taskId);
				if (this.#getTaskStateVersion(taskId) !== stateVersion) {
					return;
				}

				// a pull that landed while closing was waiting keeps the server base alive for the next
				// opening — dropping it would send the next write without a base revision — but it is no
				// reopened card, so everything belonging to the closed session still goes
				if (this.#getTaskServerVersion(taskId) === serverVersion) {
					this.#clearTaskState(taskId);
				} else {
					this.#clearTaskSessionState(taskId);
				}
			});
		}
		#clearTaskState(taskId) {
			this.#clearTaskSessionState(taskId);
			delete this.#revisions[taskId];
			delete this.#serverTrees[taskId];
			delete this.#taskStateVersions[taskId];
			delete this.#taskServerVersions[taskId];
		}

		// everything a card session owns: the closed card leaves no pending write, no manual conflict and
		// no entity check behind, while the server base survives for whoever opens the task next
		#clearTaskSessionState(taskId) {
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
		#touchTaskState(taskId) {
			this.#taskStateVersions[taskId] = this.#getTaskStateVersion(taskId) + 1;
		}
		#getTaskStateVersion(taskId) {
			return this.#taskStateVersions[taskId] ?? 0;
		}
		#touchTaskServerState(taskId) {
			this.#taskServerVersions[taskId] = this.#getTaskServerVersion(taskId) + 1;
		}
		#getTaskServerVersion(taskId) {
			return this.#taskServerVersions[taskId] ?? 0;
		}
		#hasPendingOperations(taskId) {
			return this.#saveQueue.hasPending(taskId) || this.#completeBatch.getPendingSize(taskId) > 0 || this.#renewBatch.getPendingSize(taskId) > 0 || Boolean(this.#completeBatch.getInFlight(taskId)) || Boolean(this.#renewBatch.getInFlight(taskId));
		}
		#storeRevisionAndTree(taskId, revision, checklist) {
			if (revision !== undefined && revision !== null) {
				this.#revisions[taskId] = revision;
			}
			if (Array.isArray(checklist)) {
				this.#serverTrees[taskId] = checklist.map(it => mapDtoToModel(it));
			}
		}
		#setRevisionAndTree(taskId, revision, mappedTree) {
			if (revision !== undefined && revision !== null) {
				this.#revisions[taskId] = revision;
			}
			if (Array.isArray(mappedTree)) {
				this.#serverTrees[taskId] = mappedTree;
			}
		}
		#holdDeferredFields(incomingTree, baseTree, deferred) {
			const heldFields = new Map();
			deferred.forEach(({
				id,
				field
			}) => {
				if (!heldFields.has(id)) {
					heldFields.set(id, new Set());
				}
				heldFields.get(id).add(field);
			});
			const baseById = new Map((baseTree ?? []).map(it => [it.id, it]));
			return incomingTree.map(item => {
				const fields = heldFields.get(item.id);
				const baseItem = baseById.get(item.id);
				if (!fields || !baseItem) {
					return item;
				}
				const held = {
					...item
				};
				fields.forEach(field => {
					held[field] = baseItem[field];
				});
				return held;
			});
		}
		getRevision(taskId) {
			return this.#revisions[taskId];
		}

		// an empty store means "no checklists" only for a task whose tree already came from the server
		hasServerTree(taskId) {
			return Array.isArray(this.#serverTrees[taskId]);
		}

		// the call itself opens a card session for the task: a closing that began earlier must not drop the
		// state under the reopened card, and nothing else moves a generation when the store already holds
		// the tree — the early return skips loading and an untouched card runs no local operation
		initializeFromStore(taskId, checklist) {
			this.#touchTaskState(taskId);
			if (this.hasServerTree(taskId) || !Array.isArray(checklist)) {
				return;
			}
			if (tasks_v2_lib_idUtils.idUtils.isReal(taskId) && this.excludeCopyDraft(taskId, checklist).length !== checklist.length) {
				return;
			}
			this.#storeRevisionAndTree(taskId, undefined, checklist);
		}

		// a tree loaded earlier may already be behind, so only a check at the current revision proves that
		// the entity is missing from the server tree; without a revision nothing can be proven at all.
		// the revision moves only with pull, so a check of one entity says nothing about another one
		hasCheckedEntity(taskId, entityId) {
			return this.hasCheckedEntities(taskId, [entityId]);
		}
		hasCheckedEntities(taskId, entityIds) {
			const revision = this.#revisions[taskId];
			if (revision === undefined || revision === null || !this.hasServerTree(taskId)) {
				return false;
			}
			return this.#checkedEntities[taskId]?.get(this.#getEntityCheckKey(entityIds)) === revision;
		}
		#entityChecksOf(taskId) {
			if (!this.#checkedEntities[taskId]) {
				this.#checkedEntities[taskId] = new Map();
			}
			return this.#checkedEntities[taskId];
		}
		#getEntityCheckKey(entityIds) {
			return [...new Set(entityIds)].sort((a, b) => a - b).join(':');
		}
		#resolveActionRights(taskId) {
			const rights = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId)?.rights ?? {};
			return {
				currentUserId: this.$store.getters[`${tasks_v2_const.Model.Interface}/currentUserId`],
				checklistEdit: rights.checklistEdit === true,
				checklistToggle: rights.checklistToggle === true
			};
		}
		async applyIncomingTree(taskId, incomingDto, revision) {
			await this.#enqueueMerge(taskId, () => this.#mergeIncomingTree(taskId, incomingDto, revision));
		}

		// pull and refresh merge into the same base, so their merges run one after another per task:
		// otherwise both read the base before either writes it back, and the older answer wins the race
		#enqueueMerge(taskId, merge) {
			const chained = (this.#mergeChains[taskId] ?? Promise.resolve()).then(merge, merge);
			this.#mergeChains[taskId] = chained;
			const release = () => {
				if (this.#mergeChains[taskId] === chained) {
					delete this.#mergeChains[taskId];
				}
			};
			void chained.then(release, release);
			return chained;
		}

		// resolves to false when there is no store task to merge into, so nothing about it was proven
		async #mergeIncomingTree(taskId, incomingDto, revision) {
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			if (!task) {
				return false;
			}
			const base = this.#serverTrees[taskId] ?? [];
			const getById = this.$store.getters[`${tasks_v2_const.Model.CheckList}/getById`];
			const local = (task.checklist ?? []).map(id => getById(id)).filter(Boolean);
			const incoming = (incomingDto ?? []).map(it => mapDtoToModel(it));
			const {
				merged,
				conflicts,
				deferred
			} = mergeCheckLists(base, local, incoming, {
				isFieldActive: (itemId, field) => activeFieldRegistry.isActive(itemId, field),
				getActiveFieldValue: (itemId, field) => activeFieldRegistry.getValue(itemId, field),
				...this.#resolveActionRights(taskId)
			});
			const withParentCompletion = deriveParentCompletion(this.#withCanonicalLinks(merged, incomingDto ?? []), {
				isFieldActive: (itemId, field) => activeFieldRegistry.isActive(itemId, field)
			});
			const hasConflicts = Array.isArray(conflicts) && conflicts.length > 0;
			const hadConflictsForTask = this.#pullConflictsQueue.some(c => c.taskId === taskId);
			const otherTasksConflicts = this.#pullConflictsQueue.filter(c => c.taskId !== taskId);
			const priorConflictsForTask = this.#pullConflictsQueue.filter(c => c.taskId === taskId);
			const freshConflictsForTask = hasConflicts ? conflicts.map(c => ({
				...c,
				taskId
			})) : [];

			// Once #serverTrees advances to the server value, a still-diverging local edit looks like a
			// one-sided change and stops being reported by the merge. Replacing the queue outright would
			// drop the pending conflict, and the next save (revision matches) would overwrite the server
			// value without a popup. Keep each prior conflict until it is provably moot — the item is gone,
			// or local converged to the current server value; an explicit resolution clears the queue itself.
			const freshKeys = new Set(freshConflictsForTask.map(c => `${c.id}::${c.field}`));
			const localById = new Map(local.map(it => [it.id, it]));
			const incomingById = new Map(incoming.map(it => [it.id, it]));
			const carriedConflictsForTask = priorConflictsForTask.reduce((acc, c) => {
				if (freshKeys.has(`${c.id}::${c.field}`)) {
					return acc;
				}
				const localItem = localById.get(c.id) ?? null;
				const incomingItem = incomingById.get(c.id) ?? null;
				if (!localItem && !incomingItem) {
					return acc;
				}
				if (c.field === 'title') {
					if (localItem && (!incomingItem || localItem.title !== incomingItem.title)) {
						acc.push({
							...c,
							local: localItem.title,
							incoming: incomingItem ? incomingItem.title : c.incoming
						});
					}
					return acc;
				}
				acc.push(c);
				return acc;
			}, []);
			this.#pullConflictsQueue = [...otherTasksConflicts, ...freshConflictsForTask, ...carriedConflictsForTask];
			this.#invalidateDetachedLinkTokens(incomingDto ?? []);
			await this.#applyIncomingDelta(taskId, withParentCompletion, local);
			if (!Array.isArray(deferred) || deferred.length === 0) {
				this.#setRevisionAndTree(taskId, revision, incoming);
			}
			if (hasConflicts || hadConflictsForTask) {
				main_core_events.EventEmitter.emit('tasks:checkList:manualConflicts', {
					taskId,
					refreshOnly: true
				});
			}

			// an applied pull or refresh is a new generation of the server state: a card closing that started
			// earlier must not drop the revision and tree just applied here, yet a background pull is no
			// reason to keep the closed session alive either
			this.#touchTaskServerState(taskId);
			return true;
		}
		async #applyIncomingDelta(taskId, incomingMerged, currentItems) {
			// visibility is derived over the whole tree, so recompute it before diffing against the store
			const merged = this.#applyHideCompleted(incomingMerged);
			const currentById = new Map((currentItems ?? []).map(it => [it.id, it]));
			const currentIds = [...currentById.keys()];
			const mergedIds = merged.map(it => it.id);
			const mergedIdSet = new Set(mergedIds);
			const toUpsert = merged.filter(item => {
				const prev = currentById.get(item.id);
				return !prev || CheckListService.#checkListItemChanged(prev, item);
			});
			const removedIds = currentIds.filter(id => !mergedIdSet.has(id));
			const addedIds = mergedIds.filter(id => !currentById.has(id));
			const compositionChanged = addedIds.length > 0 || removedIds.length > 0;
			if (toUpsert.length === 0 && removedIds.length === 0 && !compositionChanged) {
				return;
			}
			const dispatches = [this.$store.dispatch(`${tasks_v2_const.Model.Interface}/setDisableCheckListAnimations`, true)];
			if (toUpsert.length > 0) {
				dispatches.push(this.$store.dispatch(`${tasks_v2_const.Model.CheckList}/upsertMany`, toUpsert));
			}
			if (removedIds.length > 0) {
				dispatches.push(this.$store.dispatch(`${tasks_v2_const.Model.CheckList}/deleteMany`, removedIds));
			}
			await Promise.all(dispatches);
			const membersChanged = toUpsert.some(item => {
				const prev = currentById.get(item.id);
				return !prev || !memberSetsEqual(prev.accomplices, item.accomplices) || !memberSetsEqual(prev.auditors, item.auditors);
			});
			if (compositionChanged || membersChanged) {
				await this.#updateTask(taskId, merged);
			}
			void this.$store.dispatch(`${tasks_v2_const.Model.Interface}/setDisableCheckListAnimations`, false);
		}
		static #checkListItemChanged(prev, next) {
			const SCALAR_FIELDS = ['title', 'parentId', 'parentNodeId', 'sortIndex', 'isImportant', 'isComplete', 'toggledDate'];
			for (const field of SCALAR_FIELDS) {
				if (prev[field] !== next[field]) {
					return true;
				}
			}
			if ((prev.creator?.id ?? null) !== (next.creator?.id ?? null)) {
				return true;
			}
			if ((prev.toggledBy?.id ?? null) !== (next.toggledBy?.id ?? null)) {
				return true;
			}
			if (!memberSetsEqual(prev.accomplices, next.accomplices) || !memberSetsEqual(prev.auditors, next.auditors) || !memberSetsEqual(prev.attachments, next.attachments)) {
				return true;
			}
			const prevActions = prev.actions ?? {};
			const nextActions = next.actions ?? {};
			return prevActions.modify !== nextActions.modify || prevActions.remove !== nextActions.remove || prevActions.toggle !== nextActions.toggle || prev.link?.taskId !== next.link?.taskId || prev.link?.status !== next.link?.status || prev.link?.deadlineTs !== next.link?.deadlineTs;
		}
		getPullConflicts() {
			return this.#pullConflictsQueue;
		}

		/**
		 * A finished save() is not a stored check list yet: a manual conflict leaves the tree waiting
		 * for the user, and a deferred merge waits for the save that carries it.
		 */
		isSaveConfirmed(taskId, saveResult) {
			const hasUnresolvedConflicts = this.getPullConflicts().some(conflict => conflict.taskId === taskId);
			return !hasUnresolvedConflicts && !saveResult?.hasDeferred;
		}
		#clearTerminalSaveErrorIfConfirmed(taskId, saveResult) {
			if (!this.#saveQueue.hasTail(taskId) && this.isSaveConfirmed(taskId, saveResult)) {
				this.#saveQueue.clearTerminalError(taskId);
			}
		}
		clearPullConflicts(taskId) {
			if (taskId !== undefined && taskId !== null) {
				this.#pullConflictsQueue = this.#pullConflictsQueue.filter(c => c.taskId !== taskId);
			} else {
				this.#pullConflictsQueue = [];
			}
		}
		async load(taskId, cloneTo) {
			this.#touchTaskState(cloneTo ?? taskId);
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			if (!tasks_v2_lib_idUtils.idUtils.isReal(taskId) && task.templateId) {
				await this.load(tasks_v2_lib_idUtils.idUtils.boxTemplate(task.templateId), taskId);
				return;
			}
			const toId = cloneTo ?? taskId;
			const pending = this.#getPromises[toId];
			if (pending) {
				await pending;
				return;
			}
			const promise = (async () => {
				const {
					revision,
					checklist: rawItems
				} = await this.#requestTree(taskId);
				let checkLists = rawItems.map(it => mapDtoToModel(it));
				if (cloneTo) {
					checkLists = this.#clone(checkLists);
				}
				await this.#enqueueMerge(toId, async () => {
					const appliedRevision = this.#revisions[toId];
					if (!CheckListService.#isResponseComparable(appliedRevision, revision) || CheckListService.#isAppliedNewerThanResponse(appliedRevision, revision)) {
						return;
					}
					const withDraft = this.#withCopyDraft(toId, checkLists);
					// Visibility must survive every save/merge path through this single store write point.
					const withVisibility = this.#applyHideCompleted(withDraft);
					if (!cloneTo) {
						this.#invalidateDetachedLinkTokens(rawItems);
					}
					await Promise.all([this.$store.dispatch(`${tasks_v2_const.Model.CheckList}/upsertMany`, withVisibility), tasks_v2_provider_service_taskService.taskService.updateStoreTask(toId, {
						containsChecklist: withVisibility.length > 0,
						checklist: withVisibility.map(({
							id
						}) => id)
					})]);
					this.#storeRevisionAndTree(toId, revision, rawItems);
				});
			})();
			this.#getPromises[toId] = promise;
			try {
				await promise;
			} finally {
				if (this.#getPromises[toId] === promise) {
					delete this.#getPromises[toId];
				}
			}
		}
		async #requestTree(taskId) {
			const isTemplate = tasks_v2_lib_idUtils.idUtils.isTemplate(taskId);
			const urlCheckListGet = isTemplate ? 'Template.CheckList.get' : tasks_v2_const.Endpoint.CheckListGet;
			const idKey = isTemplate ? 'templateId' : 'taskId';
			const response = await tasks_v2_lib_apiClient.apiClient.post(urlCheckListGet, {
				[idKey]: tasks_v2_lib_idUtils.idUtils.unbox(taskId)
			});
			if (Array.isArray(response)) {
				return {
					revision: undefined,
					checklist: response
				};
			}
			return {
				revision: response.revision,
				checklist: response.checklist ?? []
			};
		}

		// Completed snapshots are not cached: a later chat click must observe server changes that Pull may
		// have missed. Only overlapping requests share the same response.
		async getFreshTree(taskId) {
			let promise = this.#freshTreePromises[taskId];
			if (!promise) {
				promise = this.#requestTree(taskId).then(({
					checklist
				}) => {
					return checklist.map(({
						id,
						parentId
					}) => ({
						id: Number(id),
						parentId: Number(parentId) || 0
					}));
				});
				this.#freshTreePromises[taskId] = promise;
			}
			try {
				return await promise;
			} finally {
				if (this.#freshTreePromises[taskId] === promise) {
					delete this.#freshTreePromises[taskId];
				}
			}
		}

		// unlike load() this one may not discard unsaved local edits, so the response goes through the merge.
		// a tree already in the store proves nothing about entityId: it may predate the entity, so the check
		// is remembered for the pair and not for the task
		async refresh(taskId, entityIds) {
			const entityChecks = this.#entityChecksOf(taskId);
			const normalizedEntityIds = Array.isArray(entityIds) ? entityIds : [entityIds];
			const checkKey = this.#getEntityCheckKey(normalizedEntityIds);
			const refreshPromises = this.#refreshPromises[taskId] ?? new Map();
			this.#refreshPromises[taskId] = refreshPromises;
			let promise = refreshPromises.get(checkKey);
			if (!promise) {
				promise = this.#startRefresh(taskId);
				refreshPromises.set(checkKey, promise);
			}
			let outcome;
			try {
				outcome = await promise;
			} finally {
				if (refreshPromises.get(checkKey) === promise) {
					refreshPromises.delete(checkKey);
				}
			}

			// a card closed while the request was in flight dropped its checks, and they say nothing about
			// the next opening, so a late response must not bring them back
			if (outcome === false || this.#checkedEntities[taskId] !== entityChecks) {
				return;
			}
			entityChecks.set(checkKey, this.#revisions[taskId]);
		}

		// resolves to false when the response proved nothing about the store — it could not be ordered
		// against the applied state, or the merge found no store task to apply it to
		#startRefresh(taskId) {
			return this.#requestTree(taskId).then(response => this.#applyRefreshedTree(taskId, response));
		}
		async #applyRefreshedTree(taskId, response) {
			// the response is ordered against the applied revision inside the chain: a merge queued ahead
			// of this one may have already advanced the store past the response
			return this.#enqueueMerge(taskId, async () => {
				const appliedRevision = this.#revisions[taskId];
				if (!CheckListService.#isResponseComparable(appliedRevision, response.revision)) {
					return false;
				}
				if (CheckListService.#isAppliedNewerThanResponse(appliedRevision, response.revision)) {
					return true;
				}
				return this.#mergeIncomingTree(taskId, response.checklist, response.revision);
			});
		}

		// a versioned store cannot be ordered against a response that carries no revision
		static #isResponseComparable(appliedRevision, responseRevision) {
			return Number.isNaN(Number.parseInt(appliedRevision, 10)) || !Number.isNaN(Number.parseInt(responseRevision, 10));
		}

		// the backend serializes revision as a monotonic counter, so ordering it is a numeric comparison
		static #isAppliedNewerThanResponse(appliedRevision, responseRevision) {
			const applied = Number.parseInt(appliedRevision, 10);
			const response = Number.parseInt(responseRevision, 10);
			return !Number.isNaN(applied) && !Number.isNaN(response) && applied > response;
		}
		async ensureLoaded(taskId) {
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			if (!task?.containsChecklist) {
				return;
			}
			const checkListIds = task.checklist ?? [];
			const isComplete = checkListIds.length > 0 && checkListIds.every(checkListId => {
				return Boolean(this.$store.getters[`${tasks_v2_const.Model.CheckList}/getById`](checkListId));
			});
			if (!isComplete) {
				await this.load(taskId);
			}
		}
		#isCheckListDirty(taskId, checklists) {
			const serverTree = this.#serverTrees[taskId];
			if (!Array.isArray(serverTree)) {
				return true;
			}
			const serverMap = new Map(serverTree.map(it => [it.id, it]));
			const localMap = new Map((checklists ?? []).map(it => [it.id, it]));
			if (serverMap.size !== localMap.size) {
				return true;
			}
			for (const id of localMap.keys()) {
				if (!serverMap.has(id)) {
					return true;
				}
			}
			for (const [id, localItem] of localMap) {
				const serverItem = serverMap.get(id);
				for (const field of SEMANTIC_SCALAR_FIELDS) {
					if (localItem[field] !== serverItem[field]) {
						return true;
					}
				}
				for (const field of MEMBER_FIELDS) {
					if (!memberSetsEqual(localItem[field], serverItem[field])) {
						return true;
					}
				}
				if (!memberSetsEqual(localItem[ATTACHMENT_FIELD], serverItem[ATTACHMENT_FIELD])) {
					return true;
				}
			}
			return false;
		}
		getCopySnapshot(taskId, checklists) {
			const snapshot = this.excludeCopyDraft(taskId, this.#excludeDeletingItems(checklists));

			// an unknown server tree must not be reported as an empty one: that would drop the checklist
			if (!this.hasServerTree(taskId) && snapshot.length === 0) {
				return null;
			}
			return snapshot;
		}
		async buildCopyDraft(sourceEntityId, sourceCheckListId, suffix) {
			await this.forceSavePending(sourceEntityId, {
				rejectOnError: true
			});
			return buildCopyDraftPayload(this.#getStoreCheckLists(sourceEntityId), {
				sourceEntityId,
				sourceCheckListId,
				suffix
			});
		}
		async registerCopyDraft(taskId, payload) {
			if (payload.items.length === 0) {
				return;
			}
			await this.ensureLoaded(taskId);
			await this.discardCopyDraft(taskId);
			const checkLists = this.#getStoreCheckLists(taskId);
			await this.$store.dispatch(`${tasks_v2_const.Model.Interface}/setCheckListCopyDraft`, {
				taskId,
				draft: toCopyDraftRecord(payload)
			});
			await this.#applyCheckListsToStore(taskId, [...checkLists, ...CheckListService.#placeCopyDraftRoot(checkLists, payload)]);
		}
		static #placeCopyDraftRoot(checkLists, {
			items,
			rootId
		}) {
			const roots = checkLists.filter(item => item.parentId === 0);
			const sortIndex = roots.reduce((last, item) => Math.max(last, item.sortIndex + 1), roots.length);
			return items.map(item => item.id === rootId ? {
				...item,
				sortIndex
			} : item);
		}
		async discardCopyDraft(taskId) {
			const draft = this.#getCopyDraft(taskId);
			if (!draft) {
				return;
			}
			const kept = excludeCopyDraftItems(this.#getStoreCheckLists(taskId), draft);
			await this.$store.dispatch(`${tasks_v2_const.Model.Interface}/removeCheckListCopyDraft`, taskId);
			await this.#applyCheckListsToStore(taskId, kept);
		}
		#getCopyDraft(taskId) {
			return this.$store.getters[`${tasks_v2_const.Model.Interface}/checkListCopyDrafts`]?.[taskId] ?? null;
		}
		excludeCopyDraft(taskId, checkLists) {
			return excludeCopyDraftItems(checkLists, this.#getCopyDraft(taskId));
		}
		#withCopyDraft(taskId, checkLists) {
			const draft = this.#getCopyDraft(taskId);
			if (!draft) {
				return checkLists;
			}
			return mergeCopyDraftItems(checkLists, selectCopyDraftItems(this.#getStoreCheckLists(taskId), draft));
		}
		async sendCopyDraft(taskId, skipNotification = false) {
			const draft = this.#getCopyDraft(taskId);
			const transport = resolveCopyTransport(taskId);
			if (!draft || !transport) {
				return {
					status: CopyDraftStatus.NotSent,
					error: null
				};
			}
			this.#touchTaskState(taskId);
			try {
				const result = await this.#saveQueue.enqueue(taskId, {
					checklists: this.#snapshotCheckLists(this.#getStoreCheckLists(taskId)),
					serverTree: this.#snapshotCheckLists(this.#serverTrees[taskId] ?? []),
					skipNotification,
					useStoreTree: false,
					copySource: {
						draft,
						transport
					}
				});
				return {
					status: result?.copyCreated === true ? CopyDraftStatus.Success : CopyDraftStatus.NotSent,
					error: null
				};
			} catch (error) {
				return {
					status: CopyDraftStatus.Error,
					error: toCopyError(error)
				};
			}
		}
		async #onCopySuccess(taskId) {
			await this.$store.dispatch(`${tasks_v2_const.Model.Interface}/removeCheckListCopyDraft`, taskId);
		}
		async save(taskId, checklists, skipNotification = false) {
			this.#touchTaskState(taskId);
			const checkListsSnapshot = this.#snapshotCheckLists(checklists);
			const useStoreTree = this.#saveQueue.hasPending(taskId);
			this.#latestSaveTrees[taskId] = checkListsSnapshot;
			return this.#saveQueue.enqueue(taskId, {
				checklists: checkListsSnapshot,
				serverTree: this.#snapshotCheckLists(this.#serverTrees[taskId] ?? []),
				skipNotification,
				useStoreTree
			});
		}
		async #saveQueued(taskId, args) {
			const localChecklists = args.useStoreTree ? this.#getLatestStoreCheckLists(taskId, this.#latestSaveTrees[taskId] ?? args.checklists, true) : args.checklists;
			const hadPullConflicts = this.#pullConflictsQueue.some(conflict => conflict.taskId === taskId);
			const {
				merged,
				conflicts,
				deferred
			} = this.#mergeWithAcceptedSave(taskId, args.serverTree, localChecklists);
			if (hadPullConflicts) {
				this.#addPullConflicts(taskId, conflicts);
				this.#refreshPullConflictLocals(taskId, localChecklists);
				this.#dropResolvedPullConflicts(taskId, localChecklists, conflicts);
				const pullConflicts = this.#pullConflictsQueue.filter(conflict => conflict.taskId === taskId);
				if (pullConflicts.length > 0) {
					const checkListsForStore = this.#restoreManualConflictLocals(merged, localChecklists, pullConflicts);
					await this.#applyCheckListsToStoreIfLatest(taskId, checkListsForStore);
					main_core_events.EventEmitter.emit('tasks:checkList:manualConflicts', {
						taskId
					});
					return {
						hasDeferred: false
					};
				}

				// The tail resolved every queued conflict: consumers close their popup on an empty queue,
				// and the agreed state goes on through the regular save path below.
				main_core_events.EventEmitter.emit('tasks:checkList:manualConflicts', {
					taskId
				});
			}
			if (conflicts.length > 0) {
				this.#addPullConflicts(taskId, conflicts);
				await this.#applyCheckListsToStoreIfLatest(taskId, merged);
				main_core_events.EventEmitter.emit('tasks:checkList:manualConflicts', {
					taskId
				});
				return {
					hasDeferred: false
				};
			}
			if (deferred.length > 0) {
				await this.#applyCheckListsToStoreIfLatest(taskId, merged);
				return {
					hasDeferred: true
				};
			}
			const isCopy = Boolean(args.copySource);
			const checklists = isCopy ? this.#excludeDeletingItems(merged) : this.excludeCopyDraft(taskId, this.#excludeDeletingItems(merged));
			if (!isCopy && !this.#isCheckListDirty(taskId, checklists)) {
				await this.#applyCheckListsToStoreIfLatest(taskId, merged);
				return {
					hasDeferred: false
				};
			}
			return this.#saveWithRetry(taskId, checklists, args, 0);
		}
		#getLatestStoreCheckLists(taskId, tree, preferTree = false) {
			const getById = this.$store.getters[`${tasks_v2_const.Model.CheckList}/getById`];
			const storedTask = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			const storedIds = Array.isArray(storedTask?.checklist) ? new Set(storedTask.checklist) : null;
			if (preferTree) {
				return this.#snapshotCheckLists(tree);
			}
			const itemsById = new Map(tree.filter(item => storedIds === null || storedIds.has(item.id)).map(item => [item.id, item]));
			storedIds?.forEach(id => {
				const item = getById(id);
				if (item) {
					itemsById.set(item.id, item);
				}
			});
			return this.#snapshotCheckLists([...itemsById.values()]);
		}
		#snapshotCheckLists(checklists) {
			return (checklists ?? []).map(item => ({
				...item,
				creator: item.creator ? {
					...item.creator
				} : item.creator,
				toggledBy: item.toggledBy ? {
					...item.toggledBy
				} : item.toggledBy,
				accomplices: item.accomplices?.map(user => ({
					...user
				})),
				auditors: item.auditors?.map(user => ({
					...user
				})),
				attachments: item.attachments?.map(attachment => main_core.Type.isObject(attachment) ? {
					...attachment
				} : attachment),
				actions: item.actions ? {
					...item.actions
				} : item.actions
			}));
		}
		#mergeWithAcceptedSave(taskId, baseTree, localTree) {
			const acceptedTree = this.#acceptedSaveTrees[taskId] ?? [];
			const acceptedResponseByNodeId = new Map((this.#acceptedResponseTrees[taskId] ?? []).map(item => [item.nodeId, item]));
			// the response carries the ids the server assigned to created nodes, so its own nodes are worth
			// merging back — but a pull committed after this response proves whatever it dropped is deleted,
			// and a deleted node must not return to the server base. #rememberAssignedIds keeps the mapping
			// either way, so nothing is lost by leaving the tree out
			const acceptedResponseRevision = this.#acceptedResponseRevisions[taskId];
			const acceptedResponseTree = CheckListService.#isAppliedNewerThanResponse(this.#revisions[taskId], acceptedResponseRevision) ? [] : acceptedTree.map(item => acceptedResponseByNodeId.get(item.nodeId)).filter((responseItem, index) => responseItem && responseItem.id !== acceptedTree[index].id);
			delete this.#acceptedSaveTrees[taskId];
			delete this.#acceptedResponseTrees[taskId];
			delete this.#acceptedResponseRevisions[taskId];
			const idMappingTree = this.#idMappingSaveTrees[taskId] ?? [];
			const idMappingResponseTree = this.#idMappingResponseTrees[taskId] ?? [];
			if (acceptedResponseTree.length > 0) {
				const currentServerTree = this.#serverTrees[taskId] ?? [];
				const currentNodeIds = new Set(currentServerTree.map(item => item.nodeId));
				this.#serverTrees[taskId] = [...currentServerTree, ...acceptedResponseTree.filter(item => !currentNodeIds.has(item.nodeId))];
			}
			return this.#mergeWithCurrentTree(taskId, baseTree, localTree, acceptedTree, acceptedResponseTree, idMappingTree, idMappingResponseTree);
		}
		#mergeWithCurrentTree(taskId, baseTree, localTree, acceptedTree = [], acceptedResponseTree = [], idMappingTree = [], idMappingResponseTree = []) {
			const currentIncomingTree = this.#serverTrees[taskId] ?? [];
			const acceptedNodeIds = new Set(acceptedTree.map(item => item.nodeId).filter(nodeId => nodeId !== null && nodeId !== undefined));
			const currentIncomingNodeIds = new Set(currentIncomingTree.map(item => item.nodeId));
			const incomingTree = [...currentIncomingTree, ...acceptedResponseTree.filter(item => !currentIncomingNodeIds.has(item.nodeId))];
			const incomingByNodeId = new Map(incomingTree.filter(item => item.nodeId !== null && item.nodeId !== undefined).map(item => [item.nodeId, item]));
			const idMappingResponseByNodeId = new Map([...acceptedResponseTree, ...idMappingResponseTree].map(item => [item.nodeId, item]));
			const idMap = new Map();
			[...acceptedTree, ...idMappingTree].forEach(item => {
				const incomingItem = incomingByNodeId.get(item.nodeId) ?? idMappingResponseByNodeId.get(item.nodeId);
				if (incomingItem && incomingItem.id !== item.id) {
					idMap.set(item.id, incomingItem.id);
				}
			});
			const alignItem = item => ({
				...item,
				id: idMap.get(item.id) ?? item.id,
				parentId: idMap.get(item.parentId) ?? item.parentId
			});
			const alignedLocalTree = localTree.map(item => alignItem(item));
			const alignedAcceptedTree = acceptedTree.map(item => alignItem(item));
			const alignedBaseTree = acceptedTree.length === 0 ? baseTree : [...baseTree.filter(item => !acceptedNodeIds.has(item.nodeId)), ...alignedAcceptedTree];
			return mergeCheckLists(alignedBaseTree, alignedLocalTree, incomingTree, {
				isFieldActive: (itemId, field) => activeFieldRegistry.isActive(itemId, field),
				getActiveFieldValue: (itemId, field) => activeFieldRegistry.getValue(itemId, field),
				...this.#resolveActionRights(taskId)
			});
		}
		#applyHideCompleted(checkLists) {
			const currentUserId = this.$store.getters[`${tasks_v2_const.Model.Interface}/currentUserId`];
			const currentUserItemIds = collectCurrentUserItemIds(checkLists, currentUserId);
			const forceHiddenItemIds = this.#getDeletingCheckListIds();
			return applyHideCompleted(checkLists, {
				currentUserItemIds,
				forceHiddenItemIds
			});
		}
		#getDeletingCheckListIds() {
			const deletingMap = this.$store.getters[`${tasks_v2_const.Model.Interface}/deletingCheckListIds`] ?? {};
			return new Set(Object.values(deletingMap));
		}
		#addPullConflicts(taskId, conflicts) {
			const queueMap = new Map(this.#pullConflictsQueue.map(conflict => [`${conflict.taskId}::${conflict.id}::${conflict.field}`, conflict]));
			conflicts.forEach(conflict => {
				queueMap.set(`${taskId}::${conflict.id}::${conflict.field}`, {
					...conflict,
					taskId
				});
			});
			this.#pullConflictsQueue = [...queueMap.values()];
		}
		#refreshPullConflictLocals(taskId, localTree) {
			const localById = new Map(localTree.map(item => [item.id, item]));
			this.#pullConflictsQueue = this.#pullConflictsQueue.map(conflict => {
				if (conflict.taskId !== taskId) {
					return conflict;
				}
				const localItem = localById.get(conflict.id) ?? null;
				if (conflict.field === 'deleted') {
					return {
						...conflict,
						local: localItem
					};
				}
				return {
					...conflict,
					local: localItem ? localItem[conflict.field] : null
				};
			});
		}

		// A queued conflict outlives the merge that reported it: once #serverTrees advances to the server
		// value, a still-diverging local edit looks one-sided and stops being reported. Drop only what this
		// merge proved moot — the item is gone on both sides, or local converged to the current server value.
		#dropResolvedPullConflicts(taskId, localTree, freshConflicts) {
			const freshKeys = new Set(freshConflicts.map(conflict => `${conflict.id}::${conflict.field}`));
			const localById = new Map(localTree.map(item => [item.id, item]));
			const serverById = new Map((this.#serverTrees[taskId] ?? []).map(item => [item.id, item]));
			this.#pullConflictsQueue = this.#pullConflictsQueue.filter(conflict => {
				if (conflict.taskId !== taskId || freshKeys.has(`${conflict.id}::${conflict.field}`)) {
					return true;
				}
				const localItem = localById.get(conflict.id) ?? null;
				const serverItem = serverById.get(conflict.id) ?? null;
				if (!localItem && !serverItem) {
					return false;
				}
				if (conflict.field === 'deleted') {
					// the sides agreed once the item is present in both: either the tail restored it
					// or the deletion went through, and only a one-sided divergence stays open
					return !localItem || !serverItem;
				}
				if (!localItem) {
					return false;
				}
				if (!serverItem) {
					return true;
				}
				if (conflict.field === ATTACHMENT_FIELD) {
					return !memberSetsEqual(localItem[ATTACHMENT_FIELD], serverItem[ATTACHMENT_FIELD]);
				}
				return localItem[conflict.field] !== serverItem[conflict.field];
			});
		}
		#restoreManualConflictLocals(checkLists, localTree, conflicts) {
			const localById = new Map(localTree.map(item => [item.id, item]));
			const localDeletedRootIds = conflicts.filter(conflict => conflict.field === 'deleted' && !localById.has(conflict.id)).map(conflict => conflict.id);
			const localDeletedIds = this.#getBranchIds(localDeletedRootIds, this.#getChildrenByParentId(checkLists));
			const conflictFieldsById = new Map();
			conflicts.forEach(conflict => {
				if (conflict.field === 'deleted') {
					return;
				}
				const fields = conflictFieldsById.get(conflict.id) ?? [];
				fields.push(conflict.field);
				conflictFieldsById.set(conflict.id, fields);
			});
			return checkLists.filter(item => !localDeletedIds.has(item.id)).map(item => {
				const localItem = localById.get(item.id);
				const conflictFields = conflictFieldsById.get(item.id) ?? [];
				if (!localItem || conflictFields.length === 0) {
					return item;
				}
				return conflictFields.reduce((result, field) => ({
					...result,
					[field]: localItem[field]
				}), item);
			});
		}
		static #buildSaveRequest({
			entity,
			id,
			checklist,
			skipNotification,
			baseRevision
		}) {
			const payload = {
				[entity]: {
					id,
					checklist
				},
				skipNotification
			};
			if (baseRevision !== undefined) {
				payload.baseRevision = baseRevision;
			}
			return payload;
		}

		// eslint-disable-next-line max-lines-per-function
		async #saveWithRetry(taskId, checklists, args, attempt, transportAttempt = 0) {
			if (this.#pullConflictsQueue.some(conflict => conflict.taskId === taskId)) {
				main_core_events.EventEmitter.emit('tasks:checkList:manualConflicts', {
					taskId
				});
				return {
					hasDeferred: false
				};
			}
			const isTemplate = tasks_v2_lib_idUtils.idUtils.isTemplate(taskId);
			const idPure = tasks_v2_lib_idUtils.idUtils.unbox(taskId);
			const urlCheckListSave = isTemplate ? 'Template.CheckList.save' : tasks_v2_const.Endpoint.CheckListSave;
			const entity = isTemplate ? 'template' : 'task';
			const features = tasks_v2_core.Core.getParams().features;

			// todo remove after features.isV2Enabled === true
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			const canOpenFullCard = features.isV2Enabled || main_core.Type.isArray(features.allowedGroups) && features.allowedGroups.includes(task.groupId);
			const copySource = args.copySource ?? null;
			let listToSend = checklists;
			if (!canOpenFullCard) {
				// todo remove after features.isV2Enabled === true
				listToSend = prepareTitleCheckLists(checklists);
			}
			if (copySource) {
				listToSend = applyCopyTitle(listToSend, copySource.draft);
			}
			const baseRevision = this.#revisions[taskId];
			const baseTree = this.#serverTrees[taskId] ?? [];
			const checklist = prepareCheckLists(listToSend);
			const url = copySource ? copySource.transport.endpoint : urlCheckListSave;
			const requestPayload = copySource ? buildCopyRequest(copySource.transport, {
				targetEntityId: taskId,
				checklist,
				draft: copySource.draft,
				optional: {
					skipNotification: args.skipNotification,
					baseRevision
				}
			}) : CheckListService.#buildSaveRequest({
				entity,
				id: idPure,
				checklist,
				skipNotification: args.skipNotification,
				baseRevision
			});
			let response;
			try {
				response = await tasks_v2_lib_apiClient.apiClient.post(url, requestPayload);
			} catch (error) {
				if (copySource || !this.#isRetryableSaveError(error)) {
					throw error;
				}
				if (transportAttempt >= SAVE_RETRY_DELAYS_MS.length) {
					await this.#notifySyncFailed();
					throw error;
				}
				await this.#waitBeforeRetry(SAVE_RETRY_DELAYS_MS[transportAttempt]);
				return this.#saveWithRetry(taskId, this.#getLatestStoreCheckLists(taskId, checklists), args, attempt, transportAttempt + 1);
			}
			const isAccepted = Array.isArray(response) || response.status !== 'conflict';
			if (isAccepted && copySource) {
				await this.#onCopySuccess(taskId);
			}
			if (this.#revisions[taskId] !== baseRevision) {
				if (isAccepted) {
					this.#rememberAcceptedSave(taskId, checklists, response);
					if (!this.#saveQueue.hasTail(taskId)) {
						await this.#reconcileAcceptedSave(taskId, baseTree, checklists);
						this.#clearTerminalSaveErrorIfConfirmed(taskId, {
							hasDeferred: false
						});
					}
					return {
						hasDeferred: false,
						copyCreated: Boolean(copySource)
					};
				}
				if (this.#saveQueue.hasTail(taskId)) {
					return {
						hasDeferred: false
					};
				}
				const rebased = this.#mergeWithCurrentTree(taskId, baseTree, checklists);
				if (rebased.conflicts.length > 0) {
					this.#addPullConflicts(taskId, rebased.conflicts);
					await this.#applyCheckListsToStoreIfLatest(taskId, rebased.merged);
					main_core_events.EventEmitter.emit('tasks:checkList:manualConflicts', {
						taskId
					});
					return {
						hasDeferred: false
					};
				}
				if (rebased.deferred.length > 0) {
					await this.#applyCheckListsToStoreIfLatest(taskId, rebased.merged);
					return {
						hasDeferred: true
					};
				}
				if (!this.#isCheckListDirty(taskId, rebased.merged)) {
					this.#clearTerminalSaveErrorIfConfirmed(taskId, {
						hasDeferred: false
					});
					return {
						hasDeferred: false
					};
				}
				if (attempt >= CONFLICT_MAX_RETRIES) {
					await this.#notifySyncFailed();
					throw new Error(main_core.Loc.getMessage('TASKS_V2_CHECK_LIST_SERVICE_SYNC_FAILED'));
				}
				const delay = CONFLICT_RETRY_BASE_DELAY_MS * 2 ** attempt;
				await new Promise(resolve => {
					setTimeout(resolve, delay);
				});
				return this.#saveWithRetry(taskId, rebased.merged, args, attempt + 1);
			}
			if (isAccepted) {
				const applied = await this.#applySaveResponse(taskId, response, checklists);
				return {
					...applied,
					copyCreated: Boolean(copySource)
				};
			}
			const {
				revision,
				checklist: responseChecklist
			} = response;
			const incomingTree = responseChecklist.map(it => mapDtoToModel(it));
			const {
				merged: mergedTree,
				conflicts: mergeConflicts,
				deferred
			} = mergeCheckLists(baseTree, checklists, incomingTree, {
				isFieldActive: (itemId, field) => activeFieldRegistry.isActive(itemId, field),
				getActiveFieldValue: (itemId, field) => activeFieldRegistry.getValue(itemId, field),
				...this.#resolveActionRights(taskId)
			});
			const merged = this.#withCanonicalLinks(mergedTree, responseChecklist);
			const hasDeferred = Array.isArray(deferred) && deferred.length > 0;
			this.#invalidateDetachedLinkTokens(responseChecklist);
			if (hasDeferred) {
				this.#setRevisionAndTree(taskId, undefined, this.#holdDeferredFields(incomingTree, baseTree, deferred));
			} else {
				this.#setRevisionAndTree(taskId, revision, incomingTree);
			}
			if (Array.isArray(mergeConflicts) && mergeConflicts.length > 0) {
				this.#addPullConflicts(taskId, mergeConflicts);
				await this.#applyCheckListsToStoreIfLatest(taskId, merged);
				main_core_events.EventEmitter.emit('tasks:checkList:manualConflicts', {
					taskId
				});
				return {
					hasDeferred: false
				};
			}
			if (hasDeferred) {
				await this.#applyCheckListsToStoreIfLatest(taskId, merged);
				return {
					hasDeferred: true
				};
			}
			if (attempt >= CONFLICT_MAX_RETRIES) {
				await this.#notifySyncFailed();
				throw new Error(main_core.Loc.getMessage('TASKS_V2_CHECK_LIST_SERVICE_SYNC_FAILED'));
			}
			await this.#applyCheckListsToStoreIfLatest(taskId, merged);
			if (this.#saveQueue.hasTail(taskId)) {
				return {
					hasDeferred: false
				};
			}
			const delay = CONFLICT_RETRY_BASE_DELAY_MS * 2 ** attempt;
			await new Promise(resolve => {
				setTimeout(resolve, delay);
			});
			return this.#saveWithRetry(taskId, merged, args, attempt + 1);
		}
		#isRetryableSaveError(error) {
			const ajaxRejectData = error?.data?.ajaxRejectData;
			const httpStatus = [ajaxRejectData?.xhr?.status, ajaxRejectData?.data].find(value => main_core.Type.isInteger(value) && value > 0);
			if (httpStatus !== undefined) {
				return httpStatus === 408 || httpStatus === 429 || httpStatus >= 500 && httpStatus < 600;
			}
			return ['init', 'status', 'timeout'].includes(ajaxRejectData?.reason) && error?.errors?.some(ajaxError => ajaxError?.code === 'NETWORK_ERROR') === true;
		}
		async #waitBeforeRetry(delay) {
			await new Promise(resolve => {
				setTimeout(resolve, delay);
			});
		}
		async #applySaveResponse(taskId, response, sentChecklists) {
			const revision = Array.isArray(response) ? undefined : response.revision;
			const responseChecklist = Array.isArray(response) ? response : response.checklist ?? [];
			const checkLists = responseChecklist.map(it => mapDtoToModel(it));
			this.#invalidateDetachedLinkTokens(responseChecklist);
			this.#setRevisionAndTree(taskId, revision, checkLists);
			this.#rememberAcceptedSave(taskId, sentChecklists, response);
			await this.#applyCheckListsToStoreIfLatest(taskId, checkLists);
			this.clearPullConflicts(taskId);
			this.#clearTerminalSaveErrorIfConfirmed(taskId, {
				hasDeferred: false
			});
			return {
				hasDeferred: false
			};
		}

		// A response the pull outdated still carries the ids the server assigned to created items.
		// Without a tail to rebase onto, align them with the current pull tree here, otherwise the
		// store keeps the temporary node next to the server one.
		async #reconcileAcceptedSave(taskId, baseTree, sentChecklists) {
			const {
				merged,
				conflicts
			} = this.#mergeWithAcceptedSave(taskId, baseTree, sentChecklists);
			if (conflicts.length > 0) {
				this.#addPullConflicts(taskId, conflicts);
			}
			await this.#applyCheckListsToStoreIfLatest(taskId, merged);
			if (conflicts.length > 0) {
				main_core_events.EventEmitter.emit('tasks:checkList:manualConflicts', {
					taskId
				});
			}
		}
		#rememberAcceptedSave(taskId, sentChecklists, response) {
			const responseChecklist = Array.isArray(response) ? response : response.checklist ?? [];
			const mappedResponseTree = responseChecklist.map(item => mapDtoToModel(item));
			this.#acceptedSaveTrees[taskId] = sentChecklists;
			this.#acceptedResponseTrees[taskId] = mappedResponseTree;
			this.#acceptedResponseRevisions[taskId] = Array.isArray(response) ? undefined : response.revision;
			this.#rememberAssignedIds(taskId, sentChecklists, mappedResponseTree);
		}
		#rememberAssignedIds(taskId, sentChecklists, responseChecklist) {
			const responseByNodeId = new Map(responseChecklist.filter(item => item.nodeId !== null && item.nodeId !== undefined).map(item => [item.nodeId, item]));
			const idMappingSaveByNodeId = new Map((this.#idMappingSaveTrees[taskId] ?? []).map(item => [item.nodeId, item]));
			const idMappingResponseByNodeId = new Map((this.#idMappingResponseTrees[taskId] ?? []).map(item => [item.nodeId, item]));
			sentChecklists.forEach(item => {
				if (item.nodeId === null || item.nodeId === undefined) {
					return;
				}
				const responseItem = responseByNodeId.get(item.nodeId);
				if (!responseItem || responseItem.id === item.id) {
					return;
				}
				if (!idMappingSaveByNodeId.has(item.nodeId)) {
					idMappingSaveByNodeId.set(item.nodeId, item);
				}
				idMappingResponseByNodeId.set(item.nodeId, responseItem);
			});
			this.#idMappingSaveTrees[taskId] = [...idMappingSaveByNodeId.values()];
			this.#idMappingResponseTrees[taskId] = [...idMappingResponseByNodeId.values()];
		}
		async #applyCheckListsToStoreIfLatest(taskId, checkLists) {
			if (this.#saveQueue.hasTail(taskId)) {
				return;
			}
			await this.#applyCheckListsToStore(taskId, checkLists);
			if (!this.#saveQueue.hasTail(taskId)) {
				delete this.#acceptedSaveTrees[taskId];
				delete this.#acceptedResponseTrees[taskId];
				delete this.#acceptedResponseRevisions[taskId];
				delete this.#idMappingSaveTrees[taskId];
				delete this.#idMappingResponseTrees[taskId];
			}
		}
		async #applyCheckListsToStore(taskId, checkLists) {
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			const withDraft = this.#withCopyDraft(taskId, checkLists);
			// Visibility must survive every save/merge path through this single store write point.
			const withVisibility = this.#applyHideCompleted(withDraft);
			const nextIdSet = new Set(withVisibility.map(item => item.id));
			const removedIds = (task?.checklist ?? []).filter(id => !nextIdSet.has(id));
			const dispatches = [this.$store.dispatch(`${tasks_v2_const.Model.Interface}/setDisableCheckListAnimations`, true), this.$store.dispatch(`${tasks_v2_const.Model.CheckList}/upsertMany`, withVisibility)];
			if (removedIds.length > 0) {
				dispatches.push(this.$store.dispatch(`${tasks_v2_const.Model.CheckList}/deleteMany`, removedIds));
			}
			await Promise.all(dispatches);
			await this.#updateTask(taskId, withVisibility);
			void this.$store.dispatch(`${tasks_v2_const.Model.Interface}/setDisableCheckListAnimations`, false);
		}
		async #notifySyncFailed() {
			try {
				const {
					UI
				} = await main_core.Runtime.loadExtension('ui.notification');
				UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('TASKS_V2_CHECK_LIST_SERVICE_SYNC_FAILED')
				});
			} catch (error) {
				// Callers report a failure through this method, so its own failure must not replace theirs.
				console.error('CheckListService: failed to show the sync error notification', error?.message);
			}
		}
		async collapse(taskId, checkListId) {
			this.#touchTaskState(taskId);
			const isTemplate = tasks_v2_lib_idUtils.idUtils.isTemplate(taskId);
			const idPure = tasks_v2_lib_idUtils.idUtils.unbox(taskId);
			const urlCheckListCollapse = isTemplate ? 'Template.CheckList.collapse' : tasks_v2_const.Endpoint.CheckListCollapse;
			const entity = isTemplate ? 'template' : 'task';
			await tasks_v2_lib_apiClient.apiClient.post(urlCheckListCollapse, {
				[`${entity}Id`]: idPure,
				checkListId
			});
			void this.$store.dispatch(`${tasks_v2_const.Model.CheckList}/update`, {
				id: checkListId,
				fields: {
					collapsed: true,
					expanded: false
				}
			});
		}
		async expand(taskId, checkListId) {
			this.#touchTaskState(taskId);
			const isTemplate = tasks_v2_lib_idUtils.idUtils.isTemplate(taskId);
			const idPure = tasks_v2_lib_idUtils.idUtils.unbox(taskId);
			const urlCheckListExpand = isTemplate ? 'Template.CheckList.expand' : tasks_v2_const.Endpoint.CheckListExpand;
			const entity = isTemplate ? 'template' : 'task';
			await tasks_v2_lib_apiClient.apiClient.post(urlCheckListExpand, {
				[`${entity}Id`]: idPure,
				checkListId
			});
			void this.$store.dispatch(`${tasks_v2_const.Model.CheckList}/update`, {
				id: checkListId,
				fields: {
					collapsed: false,
					expanded: true
				}
			});
		}
		setHideCompleted(taskId, hide) {
			const isTemplate = tasks_v2_lib_idUtils.idUtils.isTemplate(taskId);
			const entityType = isTemplate ? tasks_v2_const.EntityType.Template : tasks_v2_const.EntityType.Task;
			void this.$store.dispatch(`${tasks_v2_const.Model.Interface}/setHideCompleted`, {
				entityType,
				hide
			});
			// Immediate cross-card sync (contract: applies to all open cards at once).
			void this.propagateHideCompleted(entityType, hide, taskId);
			const previousWrite = this.#hideCompletedWriteChains[entityType] ?? Promise.resolve();
			const write = previousWrite.then(() => this.#persistHideCompletedSetting(entityType, hide), () => this.#persistHideCompletedSetting(entityType, hide));
			this.#hideCompletedWriteChains[entityType] = write;
		}
		async #persistHideCompletedSetting(entityType, hide) {
			const isTemplate = entityType === tasks_v2_const.EntityType.Template;
			const url = isTemplate ? tasks_v2_const.Endpoint.TemplateCheckListSetHideCompleted : tasks_v2_const.Endpoint.CheckListSetHideCompleted;
			try {
				await tasks_v2_lib_apiClient.apiClient.post(url, {
					hide
				});
			} catch (error) {
				console.error('CheckListService: failed to persist hideCompleted setting', error?.message);

				// The optimistic UI keeps the new value, so a silent failure would only surface as an
				// unexplained rollback on the next load - the user has to learn about it now.
				await this.#notifySyncFailed();
			}
		}
		async propagateHideCompleted(entityType, hide, excludeEntityId) {
			const storedTasks = this.$store.getters[`${tasks_v2_const.Model.Tasks}/getAll`];
			const isTemplateType = entityType === tasks_v2_const.EntityType.Template;

			// Collect target entities first; bail out before building the global index when there is nothing to propagate to.
			const targetEntities = storedTasks.filter(entity => tasks_v2_lib_idUtils.idUtils.isTemplate(entity.id) === isTemplateType && entity.checklist?.length > 0 && entity.id !== excludeEntityId);
			if (targetEntities.length === 0) {
				return;
			}
			const storedCheckLists = this.$store.getters[`${tasks_v2_const.Model.CheckList}/getAll`];
			const checkListById = new Map();
			storedCheckLists.forEach(item => checkListById.set(item.id, item));
			const currentUserId = this.$store.getters[`${tasks_v2_const.Model.Interface}/currentUserId`];
			const currentUserItemIds = collectCurrentUserItemIds(storedCheckLists, currentUserId);
			const forceHiddenItemIds = this.#getDeletingCheckListIds();
			const allUpdates = [];
			targetEntities.forEach(entity => {
				// Gather items for this entity from the pre-built index.
				const items = entity.checklist.map(id => checkListById.get(id)).filter(Boolean);
				if (items.length === 0) {
					return;
				}

				// Full recompute incl. per-root myFilter (myFilterActive is read from each item's root
				// inside the canon; currentUserItemIds carries the current user's involvement).
				const updates = applyHideCompleted(items, {
					hide,
					currentUserItemIds,
					forceHiddenItemIds
				});
				updates.forEach(update => {
					if (visibilityChanged(update, checkListById.get(update.id))) {
						allUpdates.push(update);
					}
				});
			});
			if (allUpdates.length > 0) {
				await this.$store.dispatch(`${tasks_v2_const.Model.CheckList}/upsertMany`, allUpdates);
			}
		}

		// Collapse is one of applyHideCompleted's dimensions, so toggling a root's localCollapsedState must
		// recompute `hidden`; otherwise descendants hidden while collapsed stay hidden on expand and the
		// expanded root renders empty (getChildren filters by `!hidden`).
		async recomputeVisibility(entityId) {
			const entity = tasks_v2_provider_service_taskService.taskService.getStoreTask(entityId);
			if (!entity?.checklist?.length) {
				return;
			}
			const getById = this.$store.getters[`${tasks_v2_const.Model.CheckList}/getById`];
			const items = entity.checklist.map(id => getById(id)).filter(Boolean);
			if (items.length === 0) {
				return;
			}
			const storedById = new Map(items.map(item => [item.id, item]));
			const updates = this.#applyHideCompleted(items);
			const changed = updates.filter(update => visibilityChanged(update, storedById.get(update.id)));
			if (changed.length > 0) {
				await this.$store.dispatch(`${tasks_v2_const.Model.CheckList}/upsertMany`, changed);
			}
		}
		async complete(taskId, checkListId) {
			await this.#changeStatus(taskId, checkListId, true);
		}
		async renew(taskId, checkListId) {
			await this.#changeStatus(taskId, checkListId, false);
		}
		async #changeStatus(taskId, checkListId, isComplete) {
			await this.#waitForInFlightBatches(taskId);
			const [batch, oppositeBatch] = isComplete ? [this.#completeBatch, this.#renewBatch] : [this.#renewBatch, this.#completeBatch];
			const originalState = this.#getOriginalState(taskId, checkListId, batch, oppositeBatch);
			await this.$store.dispatch(`${tasks_v2_const.Model.CheckList}/update`, {
				id: checkListId,
				fields: {
					isComplete
				}
			});

			// the version must change together with the enqueue: an earlier touch is already
			// counted by clearTask and lets it drop this operation as an unchanged state
			this.#touchTaskState(taskId);
			oppositeBatch.remove(taskId, checkListId);
			await batch.add(taskId, checkListId, originalState).catch(() => {});
		}
		async delete(taskId, checkListId) {
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			const checklists = this.$store.getters[`${tasks_v2_const.Model.CheckList}/getByIds`](task.checklist);
			await this.save(taskId, checklists);
		}

		/**
		 * The description the task of an item would be created with, the origin quote among it. Composed by the server
		 * alone, so that the form can show it while the task does not exist yet.
		 *
		 * @return null when the draft cannot be read: the form opens without the quote, and the task is created
		 *         without it — what the form has shown is what the task carries.
		 */
		async getTaskDraftDescription(itemId) {
			try {
				const {
					description
				} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.CheckListLinkGetTaskDraft, {
					itemId
				});
				if (!main_core.Type.isStringFilled(description)) {
					return null;
				}
				return description;
			} catch (error) {
				console.error(tasks_v2_const.Endpoint.CheckListLinkGetTaskDraft, error);
				return null;
			}
		}
		detachLinkOfTask(itemId, taskId) {
			this.#detachedLinkTokens.delete(itemId);
			const link = this.#getById(itemId)?.link;
			if (!link || link.taskId !== taskId) {
				return null;
			}
			const token = Symbol('detachedLink');
			this.#detachedLinkTokens.set(itemId, token);
			void this.$store.dispatch(`${tasks_v2_const.Model.CheckList}/update`, {
				id: itemId,
				fields: {
					link: null
				}
			});
			return {
				link,
				token
			};
		}
		restoreLink(itemId, detached) {
			if (this.#detachedLinkTokens.get(itemId) !== detached.token) {
				return;
			}
			this.#detachedLinkTokens.delete(itemId);
			const item = this.#getById(itemId);
			if (!item || item.link) {
				return;
			}
			void this.$store.dispatch(`${tasks_v2_const.Model.CheckList}/update`, {
				id: itemId,
				fields: {
					link: detached.link
				}
			});
		}
		#withCanonicalLinks(checkList, canonical) {
			const links = new Map(canonical.filter(item => item.link !== undefined).map(item => [item.id, mapDtoToModel(item).link]));
			return checkList.map(item => links.has(item.id) ? {
				...item,
				link: links.get(item.id)
			} : item);
		}
		#invalidateDetachedLinkTokens(checkList) {
			// Trees may omit per-reader links; only an explicit server value supersedes an optimistic change.
			checkList.forEach(({
				id,
				link
			}) => {
				if (link !== undefined) {
					this.#detachedLinkTokens.delete(id);
				}
			});
		}

		/**
		 * Releases the link of an item and leaves the derived task alone.
		 */
		async unlink(itemId) {
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.CheckListLinkUnlink, {
					itemId
				});
				await this.#applyLinkState(data.checkList);
			} catch (error) {
				console.error(tasks_v2_const.Endpoint.CheckListLinkUnlink, error);
				return this.#mapLinkError(error);
			}
			return null;
		}

		/**
		 * Every link action answers with the checklist the server has ended up in. Only the link and the action flags
		 * are taken from it: the rest of an item may be under unsaved edits of an open checklist sheet.
		 */
		async #applyLinkState(checkList) {
			if (!main_core.Type.isArrayFilled(checkList)) {
				return;
			}
			const updates = this.#keepPresent(checkList.map(dto => {
				const {
					id,
					link,
					actions
				} = mapDtoToModel(dto);
				this.#detachedLinkTokens.delete(id);
				return {
					id,
					link,
					actions
				};
			}));
			if (updates.length === 0) {
				return;
			}
			await this.$store.dispatch(`${tasks_v2_const.Model.CheckList}/upsertMany`, updates);
		}
		#mapLinkError(error) {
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
		markLinksDirty(taskId, itemIds) {
			if (!main_core.Type.isArrayFilled(itemIds) || !this.hasServerTree(taskId)) {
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
		async refreshItemLinkNow(itemId) {
			const id = Number(itemId) || 0;
			if (id <= 0) {
				return;
			}
			try {
				const taskId = this.#getItemSourceTaskId(id);
				if (taskId === 0) {
					return;
				}
				const {
					links,
					actions
				} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.CheckListLinkList, {
					taskId,
					itemIds: [id]
				});
				await this.#applyLinks([id], links, actions);
			} catch (error) {
				console.error(tasks_v2_const.Endpoint.CheckListLinkList, error);
			}
		}
		#getItemSourceTaskId(itemId) {
			const owner = this.$store.getters[`${tasks_v2_const.Model.Tasks}/getAll`].find(task => !tasks_v2_lib_idUtils.idUtils.isTemplate(task.id) && tasks_v2_lib_idUtils.idUtils.isReal(task.id) && task.checklist?.includes(itemId));
			if (!owner) {
				// The invariant of the read: the checklist of the source task holds the item. Nobody is left to
				// ask about the link when it does not hold - the miss is named instead of passing for a success.
				console.error(tasks_v2_const.Endpoint.CheckListLinkList, `no task of the store holds the checklist item ${itemId}`);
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
		async #refreshLinks(taskId) {
			const pendingIds = this.#linkRefreshBatch.takePending(taskId);
			const itemIds = [...pendingIds].filter(itemId => this.#getById(itemId) !== null);
			if (itemIds.length === 0) {
				return;
			}
			let links;
			let actions;
			try {
				({
					links,
					actions
				} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.CheckListLinkList, {
					taskId,
					itemIds
				}));
			} catch (error) {
				console.error(tasks_v2_const.Endpoint.CheckListLinkList, error);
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
		async #applyLinks(itemIds, links, linkActions) {
			const linkByItemId = new Map((links ?? []).map(({
				itemId,
				...link
			}) => [itemId, link]));
			const actionsByItemId = new Map((linkActions ?? []).map(({
				itemId,
				...flags
			}) => [itemId, flags]));
			const updates = this.#keepPresent(itemIds.map(itemId => {
				const {
					id,
					link
				} = mapDtoToModel({
					id: itemId,
					link: linkByItemId.get(itemId) ?? null
				});
				this.#detachedLinkTokens.delete(id);
				const linkFlags = actionsByItemId.get(itemId);
				if (!linkFlags) {
					return {
						id,
						link
					};
				}

				// Only the flags that follow the link come back, so the rest of the action set of the item -- the
				// rights that no change of a link can touch -- is left exactly as it was.
				return {
					id,
					link,
					actions: {
						...(this.#getById(itemId)?.actions ?? {}),
						...linkFlags
					}
				};
			}));
			if (updates.length === 0) {
				return;
			}
			await this.$store.dispatch(`${tasks_v2_const.Model.CheckList}/upsertMany`, updates);
		}
		async #completeCheckLists(taskId) {
			const url = tasks_v2_lib_idUtils.idUtils.isTemplate(taskId) ? 'Template.CheckList.complete' : tasks_v2_const.Endpoint.CheckListComplete;
			await this.#sendBatch(taskId, this.#completeBatch, url, true);
		}
		async #renewCheckLists(taskId) {
			const url = tasks_v2_lib_idUtils.idUtils.isTemplate(taskId) ? 'Template.CheckList.renew' : tasks_v2_const.Endpoint.CheckListRenew;
			await this.#sendBatch(taskId, this.#renewBatch, url, false);
		}
		async #sendBatch(taskId, batch, url, isComplete) {
			const {
				checkListIds,
				originalStates,
				promise
			} = batch.takePending(taskId);
			if (!checkListIds || checkListIds.size === 0) {
				promise?.resolve();
				return;
			}
			batch.markInFlight(taskId, promise);
			try {
				const checkLists = [...checkListIds].map(checkListId => this.#getById(checkListId));
				await tasks_v2_lib_apiClient.apiClient.post(url, {
					[tasks_v2_lib_idUtils.idUtils.isTemplate(taskId) ? 'template' : 'task']: {
						id: tasks_v2_lib_idUtils.idUtils.unbox(taskId),
						checklist: prepareCheckLists(checkLists)
					}
				});
				promise?.resolve();
			} catch (error) {
				try {
					await this.#restoreOriginalStates(taskId, originalStates, isComplete);
				} finally {
					promise?.reject(error);
				}
			} finally {
				batch.clearInFlight(taskId, promise);
			}
		}
		#excludeDeletingItems(checkLists) {
			const deletingIds = this.#getDeletingIds(this.#getChildrenByParentId(checkLists));
			if (deletingIds.size === 0) {
				return checkLists;
			}
			return checkLists.filter(item => !deletingIds.has(item.id));
		}
		#getChildrenByParentId(checkLists) {
			const childrenByParentId = new Map();
			checkLists.forEach(item => {
				if (!childrenByParentId.has(item.parentId)) {
					childrenByParentId.set(item.parentId, []);
				}
				childrenByParentId.get(item.parentId).push(item);
			});
			return childrenByParentId;
		}
		#getDeletingIds(childrenByParentId) {
			return this.#getBranchIds([...this.#getDeletingCheckListIds()], childrenByParentId);
		}
		#getBranchIds(rootIds, childrenByParentId) {
			const branchIds = new Set();
			const queue = [];
			rootIds.forEach(id => {
				if (!branchIds.has(id)) {
					branchIds.add(id);
					queue.push(id);
				}
			});
			for (let index = 0; index < queue.length; index++) {
				const parentId = queue[index];
				const children = childrenByParentId.get(parentId) ?? [];
				children.forEach(item => {
					if (!branchIds.has(item.id)) {
						branchIds.add(item.id);
						queue.push(item.id);
					}
				});
			}
			return branchIds;
		}
		isCheckListExists(checkListId) {
			return this.#getById(checkListId) !== null;
		}
		filterItemsBelongingToCheckList(checkListId, checkListItemIds) {
			const result = [];
			checkListItemIds.forEach(checkListItemId => {
				const rootId = this.#getRootId(checkListItemId);
				if (rootId === checkListId) {
					result.push(checkListItemId);
				}
			});
			return result;
		}
		#getRootId(checkListItemId) {
			const item = this.#getById(checkListItemId);
			if (!item) {
				return 0;
			}
			if (item.parentId === 0) {
				return item.id;
			}
			return this.#getRootId(item.parentId);
		}
		#getById(checkListId) {
			return this.$store.getters[`${tasks_v2_const.Model.CheckList}/getById`](checkListId) ?? null;
		}
		#getStoreCheckLists(taskId) {
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			return (task?.checklist ?? []).map(checkListId => this.#getById(checkListId)).filter(Boolean);
		}

		/**
		 * An item dropped from the sheet while a request was in flight must not come back: an upsert of an item the
		 * store no longer holds would create it anew as a bare node. The check belongs right before the write, in the
		 * same synchronous step, so that no removal fits between the two.
		 */
		#keepPresent(updates) {
			return updates.filter(({
				id
			}) => this.#getById(id) !== null);
		}
		async #updateTask(taskId, checkLists) {
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			const accomplicesIdsSet = new Set(task?.accomplicesIds);
			const auditorsIdsSet = new Set(task?.auditorsIds);
			const storedIds = new Set(this.excludeCopyDraft(taskId, checkLists).map(({
				id
			}) => id));
			const users = [];
			checkLists.forEach(item => {
				const isStored = storedIds.has(item.id);
				item.accomplices?.forEach(accomplice => {
					users.push(accomplice);
					if (isStored) {
						accomplicesIdsSet.add(accomplice.id);
					}
				});
				item.auditors?.forEach(auditor => {
					users.push(auditor);
					if (isStored) {
						auditorsIdsSet.add(auditor.id);
					}
				});
			});
			const accomplicesIds = [...accomplicesIdsSet];
			const auditorsIds = [...auditorsIdsSet];
			await tasks_v2_core.Core.getStore().dispatch(`${tasks_v2_const.Model.Users}/upsertMany`, users);
			await tasks_v2_provider_service_taskService.taskService.updateStoreTask(taskId, {
				containsChecklist: checkLists.length > 0,
				checklist: checkLists.map(item => item.id),
				accomplicesIds,
				auditorsIds
			});
		}
		async forceCompletePending(taskId, options = {}) {
			await this.#forcePendingBatch(taskId, this.#completeBatch, () => this.#completeCheckLists(taskId), options.rejectOnError === true);
		}
		async forceRenewPending(taskId, options = {}) {
			await this.#forcePendingBatch(taskId, this.#renewBatch, () => this.#renewCheckLists(taskId), options.rejectOnError === true);
		}
		async forceHideCompletedPending() {
			await Promise.all(Object.values(this.#hideCompletedWriteChains));
		}
		async #forcePendingBatch(taskId, batch, send, rejectOnError) {
			const promises = [];
			const inFlight = batch.getInFlight(taskId);
			if (inFlight) {
				promises.push(inFlight);
			}
			if (batch.getPendingSize(taskId) > 0) {
				promises.push(batch.getPromise(taskId));
				await send();
			}
			await this.#waitForBatches(promises, rejectOnError);
		}
		async forceSavePending(taskId, options = {}) {
			const rejectOnError = options.rejectOnError === true;
			await this.#waitForBatches([this.#saveQueue.wait(taskId, rejectOnError), this.forceCompletePending(taskId, options), this.forceRenewPending(taskId, options)], rejectOnError);
		}
		async #waitForBatches(promises, rejectOnError) {
			const errors = await Promise.all(promises.map(promise => promise.then(() => null).catch(error => error)));
			if (rejectOnError) {
				const error = errors.find(Boolean);
				if (error) {
					throw error;
				}
			}
		}
		async #waitForInFlightBatches(taskId) {
			await this.#waitForBatches([this.#completeBatch.getInFlight(taskId), this.#renewBatch.getInFlight(taskId)].filter(Boolean), false);
		}
		#getOriginalState(taskId, checkListId, batch, oppositeBatch) {
			return batch.getOriginalState(taskId, checkListId) ?? oppositeBatch.getOriginalState(taskId, checkListId) ?? Boolean(this.#getById(checkListId)?.isComplete);
		}
		async #restoreOriginalStates(taskId, originalStates, optimisticState) {
			await Promise.all([...originalStates].map(async ([checkListId, isComplete]) => {
				if (this.#getById(checkListId)?.isComplete !== optimisticState) {
					return;
				}
				await this.$store.dispatch(`${tasks_v2_const.Model.CheckList}/update`, {
					id: checkListId,
					fields: {
						isComplete,
						localCompleteState: null
					}
				});
			}));
			await this.recomputeVisibility(taskId);
		}
		async forceSaveAllPending() {
			const allTaskIds = new Set([...this.#saveQueue.getTaskIds(), ...this.#completeBatch.getTaskIds(), ...this.#renewBatch.getTaskIds()]);
			await Promise.all([...[...allTaskIds].map(taskId => this.forceSavePending(taskId)), this.forceHideCompletedPending()]);
		}
		#clone(checkLists) {
			const {
				idsMap,
				nodeIdsMap
			} = checkLists.reduce((maps, {
				id,
				nodeId
			}) => {
				maps.idsMap.set(id, main_core.Text.getRandom());
				if (nodeId) {
					maps.nodeIdsMap.set(nodeId, main_core.Text.getRandom());
				}
				return maps;
			}, {
				idsMap: new Map(),
				nodeIdsMap: new Map()
			});
			return checkLists.map(checkList => ({
				...checkList,
				id: idsMap.get(checkList.id),
				copiedId: checkList.id,
				nodeId: nodeIdsMap.get(checkList.nodeId) ?? main_core.Text.getRandom(),
				parentId: idsMap.get(checkList.parentId) ?? 0,
				parentNodeId: nodeIdsMap.get(checkList.parentNodeId) ?? null,
				// The link belongs to the item of the origin: the copy is a free item until someone links it.
				link: null,
				actions: {
					modify: true,
					remove: true,
					toggle: true
				}
			}));
		}
		get $store() {
			return tasks_v2_core.Core.getStore();
		}
	}
	const checkListService = new CheckListService();

	const CheckListMappers = {
		mapModelToSliderData,
		getUserIdsFromChecklists
	};

	exports.CheckListMappers = CheckListMappers;
	exports.CopyDraftStatus = CopyDraftStatus;
	exports.activeFieldRegistry = activeFieldRegistry;
	exports.applyHideCompleted = applyHideCompleted;
	exports.checkListService = checkListService;
	exports.collectCurrentUserItemIds = collectCurrentUserItemIds;
	exports.selectCopyDraftIds = selectCopyDraftIds;
	exports.visibilityChanged = visibilityChanged;

})(this.BX.Tasks.V2.Provider.Service = this.BX.Tasks.V2.Provider.Service || {}, BX.Tasks.V2.Model, BX.Tasks.V2.Provider.Service, BX, BX.Event, BX.Tasks.V2, BX.Tasks.V2.Const, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Provider.Service);
//# sourceMappingURL=check-list-service.bundle.js.map
