/**
 * @module im/messenger/controller/recent/service/render/common
 */
jn.define('im/messenger/controller/recent/service/render/common', (require, exports, module) => {
	const { Type } = require('type');
	const { uniqBy } = require('utils/array');
	const { isEqual } = require('utils/object');
	const { PerfPoint } = require('debug/prism');
	const { Loc } = require('im/messenger/loc');
	const { Feature } = require('im/messenger/lib/feature');
	const { Worker } = require('im/messenger/lib/helper');
	const { RecentItem } = require('im/messenger/lib/element/recent');
	const { createPromiseWithResolvers } = require('im/messenger/lib/utils');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { BaseUiRecentService } = require('im/messenger/controller/recent/service/base');
	const { RenderQueue, QueueOperation, optimizeQueue } = require('im/messenger/controller/recent/service/render/lib/queue');
	const { RecentEventType } = require('im/messenger/controller/recent/const');
	const { RecentSection } = require('im/messenger/controller/recent/service/render/lib/section');
	const { RecentItemType } = require('im/messenger/controller/recent/service/render/lib/convertor/const');
	const { createFolderPinPredicate } = require('im/messenger/controller/recent/service/lib/folder-pin');

	/**
	 * Upper bound of idling under an active coalescing scope: even without composition changes the
	 * accumulated batch reaches the screen at least this often. Must stay well above the worker
	 * period, otherwise coalescing degenerates into the current behavior.
	 */
	const COALESCING_IDLE_LIMIT_MS = 2000;

	/**
	 * @desc Types of the rows the list injects into the collection itself and which never arrive in
	 * a content set: the pagination loader, the invite banner, the active call row and the empty
	 * state row. All of them must leave both sides of the ALG-05 comparison, otherwise the
	 * collection differs from an incoming set by their number alone and the full replace is
	 * performed on every pass.
	 * The call rows reach every full replace from the provider the `active-call` service of the tab
	 * registers, and the `empty-state` service puts its row back after `fullReplaceCompleted`, so no
	 * incoming set carries them either.
	 * The parent pseudo row is deliberately not here: it does arrive in the incoming set
	 * (`vuex/nested-list` prepends it), so dropping it would hide changes of its own content.
	 * The snapshot of the quick start gets the collection without the rows of this set. The cache
	 * `cache/shared-storage/recent` drops the loader, the call row and the invite banner once more
	 * by itself and spells the invite type out the same way, for the same reason: neither file may
	 * take a dependency on a sibling service of the recent controller.
	 * @type {Set<string>}
	 */
	const SELF_INJECTED_ROW_TYPES = new Set([
		RecentItemType.loader,
		RecentItemType.call,
		RecentItemType.emptyState,
		'invite',
	]);

	/**
	 * @desc Types of the self-injected rows whose operations outlive a replaced queue: their owners
	 * send an operation once, so a dropped one would never show the row of a call that has started or
	 * would leave the row of a finished one on the screen. The loader and the invite banner are not
	 * kept: their owners put them in again on the next page and on the next size change.
	 * @type {Set<string>}
	 */
	const KEPT_ROW_TYPES = new Set([
		RecentItemType.call,
		RecentItemType.emptyState,
	]);

	/**
	 * @desc Ids of the items of one queue operation, in the form both the queue index and the
	 * collection of the rendered rows are keyed by.
	 * @param {Array<{id: string|number}>} itemList
	 * @return {Array<string>}
	 */
	const getItemIds = (itemList) => itemList.map((item) => String(item.id));

	/**
	 * @param {RecentQueueItem} queueItem an upsert of prepared rows or a removal
	 * @return {Array<string>}
	 */
	const getOperationIds = (queueItem) => queueItem.ids ?? getItemIds(queueItem.preparedItems ?? queueItem.items);

	/**
	 * @param {object} target
	 * @return {Array<string>}
	 */
	const getDefinedKeys = (target) => Object.keys(target).filter((key) => target[key] !== undefined);

	/**
	 * @desc Deep equality that reads a missing key and a key holding undefined as the same state.
	 * The two differ only after a pass through JSON: the cache snapshot drops such keys on write
	 * while a freshly built widget item keeps them, and `isEqual` of `utils/object` compares objects
	 * by their key count. Rows that describe the same state must not be sent to the native list
	 * again. `null` is a value, not an absence, so it stays unequal to a missing key.
	 * @param {*} value
	 * @param {*} other
	 * @return {boolean}
	 */
	const isEqualIgnoringUndefined = (value, other) => {
		// the strict comparison is the fast path: it can only be stricter than this one
		if (isEqual(value, other))
		{
			return true;
		}

		if (Type.isArray(value) || Type.isArray(other))
		{
			return Type.isArray(value)
				&& Type.isArray(other)
				&& value.length === other.length
				&& value.every((item, index) => isEqualIgnoringUndefined(item, other[index]));
		}

		if (Type.isPlainObject(value) && Type.isPlainObject(other))
		{
			const keys = new Set([...getDefinedKeys(value), ...getDefinedKeys(other)]);

			return [...keys].every((key) => isEqualIgnoringUndefined(value[key], other[key]));
		}

		// dates, maps, sets and leaves are already answered by the strict comparison above
		return false;
	};

	/**
	 * @implements {IRenderService}
	 * @extends {BaseUiRecentService<CommonRenderServiceProps>}
	 * @class CommonRenderService
	 */
	class CommonRenderService extends BaseUiRecentService
	{
		#convertToRecentItems;

		/** @type {Set<string>} */
		#activeScopes = new Set();
		/**
		 * @desc Ids of the pagination loaders, built by the service from its own section list, so no
		 * content row can end up in the set. Kept next to the type check of #isServiceRow: a
		 * convertor that loses the type of the loader must not turn it back into a content row.
		 * @type {Set<string>}
		 */
		#serviceRowIds = new Set();
		/**
		 * @desc Ids the queue holds right now: the methods that put an operation there add them,
		 * #takeQueue drops them together with the queue itself. Exists so that hasItemPending never
		 * walks the operations - see the method for the cost of the walk.
		 * @type {Set<string>}
		 */
		#queuedItemIds = new Set();
		/**
		 * @desc Ids of the active call rows in the collection. The helpers that change the collection
		 * keep it in step, so the size without these rows is read without walking the collection.
		 * @type {Set<string>}
		 */
		#callRowIds = new Set();
		/**
		 * @desc Ids of the empty state rows in the collection, kept in step the same way: the row
		 * stands in for the absent content, so it must never be read as content itself.
		 * @type {Set<string>}
		 */
		#emptyStateRowIds = new Set();
		/** @type {Set<SelfInjectedRowProvider>} */
		#selfInjectedRowProviders = new Set();
		/** @type {boolean} the native set has been replaced whole in the current pass */
		#hasReplacedNativeSet = false;
		/** @type {number|null} */
		#lastEmittedSizeWithoutCallRows = null;
		/** @type {number|null} */
		#lastEmittedCallRowCount = null;
		#idleGuardTimerId = null;
		#coalescingIdleLimitMs = COALESCING_IDLE_LIMIT_MS;
		/** @type {Promise<void>} */
		#passChain = Promise.resolve();

		/** @type {RenderStats} */
		#renderStats = {
			setItemsToNative: 0,
			addItemsToNative: 0,
			updateItemsToNative: 0,
			removeFromNative: 0,
			queuePasses: 0,
			forcedPasses: 0,
			compositionForcedPasses: 0,
			scopeFinalPasses: 0,
			markedPasses: 0,
			skippedIdenticalSetItems: 0,
			compositionSignals: 0,
		};

		onInit()
		{
			this.sections = this.props.sections ?? [];
			this.defaultSection = this.props.defaultSection ?? '';
			this.itemOptions = this.#createItemOptions();
			this.#coalescingIdleLimitMs = this.props.coalescingIdleLimitMs ?? COALESCING_IDLE_LIMIT_MS;
			this.#convertToRecentItems = require(this.props.convertorExtension);
			this.#serviceRowIds = new Set(
				[this.defaultSection, ...this.sections].map((section) => this.#getLoaderId(section)),
			);

			this.queue = new RenderQueue();
			this.handlerCollection = {
				[QueueOperation.setItems]: this.#setItemsHandler,
				[QueueOperation.upsertItems]: this.#upsertItemsHandler,
				[QueueOperation.upsertPreparedItems]: this.#upsertPreparedItemsHandler,
				[QueueOperation.setPreparedItems]: this.#setPreparedItemsHandler,
				[QueueOperation.removeItems]: this.#removeItemsHandler,
				[QueueOperation.removeItemsByIds]: this.#removeItemsByIdsHandler,
			};

			this.findItemMethods = {
				findInCollection: this.hasItemRendered.bind(this),
				findInNative: this.#findItemInNative.bind(this),
			};
			/** @type {Map<string, RecentItem>} */
			this.itemCollection = new Map();
			/** @type {Array<Function>} */
			this.afterRenderCallbackList = [];
			this.lastEmittedItemCollectionSize = null;
		}

		/**
		 * Converts a batch, rebuilding the options first: the folder behind the tab is resolved from
		 * the store, and the layout of folders changes while the list lives. Resolved once per batch
		 * and not per row - the elements of one batch must answer the pin by one and the same source.
		 *
		 * @param {Array<RecentModelState>} items
		 * @return {Array<RecentItem>}
		 */
		#convert(items)
		{
			this.refreshItemOptions();

			return this.#convertToRecentItems(items);
		}

		/**
		 * Rebuilds the options of the conversion from the current state of the store. Called before
		 * every conversion and not once at init: the layout of folders arrives after the services of
		 * the tab are built on every cold start, and options fixed at init would keep handing over
		 * "no folder" long after the folder is there.
		 */
		refreshItemOptions()
		{
			this.itemOptions = this.#createItemOptions();
		}

		/**
		 * The options the tab declares, plus the folder pin predicate when the list of the tab has a
		 * folder-scoped source of the pin. Without the predicate a row keeps reading its general pin
		 * flag, so this is the only place where the source of the pin is decided.
		 *
		 * The predicate closes over the folder of the tab, and the layout of folders can arrive later
		 * than the services of the tab are built - the usual cold start. So "no predicate" must mean
		 * "no folder yet" and not "no folder ever": #convert rebuilds this before every conversion.
		 *
		 * The rules of the muted folders go along as a snapshot taken once per batch: every row asks
		 * whether it is muted, and building the rules walks all the folders. The row takes the snapshot
		 * out of its options, so it never reaches the native item.
		 *
		 * @return {CommonRenderServiceProps['itemOptions']}
		 */
		#createItemOptions()
		{
			const muteRuleSet = serviceLocator.get('core').getStore().getters['folderModel/getMuteRuleSet']();
			const isPinnedInFolder = createFolderPinPredicate(this.props.folderId);
			if (!isPinnedInFolder)
			{
				return { ...this.props.itemOptions, muteRuleSet };
			}

			return { ...this.props.itemOptions, isPinnedInFolder, muteRuleSet };
		}

		async onUiReady(ui)
		{
			if (!ui)
			{
				// widget.nestedWidgets() may return null if the native nested widget
				// for recentId isn't registered yet (race on dynamic tab addition).
				// Nothing to subscribe to — bail out without crashing.
				this.logger.warn('onUiReady received null ui, skipping subscribe');

				return;
			}

			this.ui = ui;
			this.worker = new Worker({
				frequency: 1000,
				callback: this.#onWorkerTick,
				context: `CommonRenderService.${this.recentLocator.get('id')}`,
			});

			await this.#setSections();
			void this.renderInstant();
		}

		subscribeEvents()
		{
			this.logger.log('subscribeEvents');
		}

		unsubscribeEvents()
		{
			this.logger.log('unsubscribeEvents');
			this.worker.stop();
			this.#disarmIdleGuard();
			this.#activeScopes.clear();
		}

		// region public interface

		/**
		 * @param {RenderInstantOptions} [options]
		 * @return {Promise<void>}
		 */
		async renderInstant({ force = false } = {})
		{
			await this.uiReadyPromise;

			if (force)
			{
				this.#renderStats.markedPasses += 1;
			}

			return this.#enqueuePass(force).catch((error) => this.logger.error(`renderInstant error: ${error}`));
		}

		/**
		 * @desc Opens a coalescing scope. While at least one scope is active the queue pass is not
		 * performed at all: both the worker tick and the immediate call only prolong accumulation.
		 * @param {string} scopeId
		 */
		beginCoalescingScope(scopeId)
		{
			this.logger.log('beginCoalescingScope', scopeId);
			this.#activeScopes.add(scopeId);
		}

		/**
		 * @desc Idempotent. The final pass happens when the last scope is closed.
		 * @param {string} scopeId
		 */
		endCoalescingScope(scopeId)
		{
			if (!this.#activeScopes.has(scopeId))
			{
				return;
			}

			this.logger.log('endCoalescingScope', scopeId);
			this.#activeScopes.delete(scopeId);
			if (this.#activeScopes.size > 0)
			{
				return;
			}

			this.#disarmIdleGuard();
			this.#renderStats.scopeFinalPasses += 1;
			void this.#runForcedPass();
		}

		/**
		 * @return {boolean}
		 */
		isCoalescing()
		{
			return this.#activeScopes.size > 0;
		}

		/**
		 * @desc Reports that the tab composition changed: a chat appeared in the tab set or left it.
		 * Under an active scope the accumulated batch goes to the screen without waiting for the exit.
		 */
		markCompositionChanged()
		{
			this.#renderStats.compositionSignals += 1;

			if (!this.isCoalescing())
			{
				return;
			}

			this.#renderStats.compositionForcedPasses += 1;
			void this.#runForcedPass();
		}

		hasItemRendered(id)
		{
			return this.itemCollection.has(id);
		}

		/**
		 * @desc The row belongs to this tab: it is rendered OR waits in the queue in any operation,
		 * a queued removal included. Under an active scope the collection is not filled, so the queue
		 * is part of the answer. The delete gates ask exactly this question, and a removal enqueued
		 * twice is collapsed by optimizeQueue, so a row on its way out still answers true.
		 * Both sides answer by a single lookup: the gates ask once per incoming row, and the queue
		 * is exactly what grows under a scope, so a walk over the operations would cost the square
		 * of what the scope accumulated.
		 * @param {string} id
		 * @return {boolean}
		 */
		hasItemPending(id)
		{
			return this.itemCollection.has(id) || this.#queuedItemIds.has(id);
		}

		getItemCollectionSize()
		{
			return this.itemCollection.size;
		}

		/**
		 * @desc Leaves out the active call rows and the empty state row: a call in progress is shown
		 * in every tab and says nothing about the content of this one, and the empty state row only
		 * stands in for the absent content - counted, it would make the empty state service see
		 * content of its own making. The loaders and the invite banner stay counted, the same way
		 * getItemCollectionSize counts them.
		 * @return {number}
		 */
		getItemCollectionSizeWithoutCallRows()
		{
			return this.itemCollection.size - this.#callRowIds.size - this.#emptyStateRowIds.size;
		}

		/**
		 * @desc The empty state service picks between the overlay and its row by this number: the
		 * native list keeps no overlay over rows.
		 * @return {number}
		 */
		getCallRowCount()
		{
			return this.#callRowIds.size;
		}

		/**
		 * @param {Array<RecentModelState|CallItemData|{id: string}>} itemList
		 * @param {DeleteItemsOptions} [options]
		 */
		deleteItems(itemList, options = {})
		{
			const ids = getItemIds(itemList);
			if (Feature.isAsyncRecentOperationsAvailable)
			{
				this.queue.removeItemsByIds(ids, options);
			}
			else
			{
				this.queue.removeItems(itemList, options);
			}

			// the index is fed from the single place the ids are computed: both forms enqueue the same
			// ones, one as items and the other as bare ids
			this.#rememberQueuedIds(ids);

			if (options.isServiceRow === true)
			{
				return;
			}

			this.markCompositionChanged();
		}

		setItems(itemList, options)
		{
			const keptOperations = this.#collectKeptOperations();
			this.queue.setItems(itemList, options, keptOperations);
			this.#resetQueuedIds(itemList, keptOperations);
		}

		setPreparedItems(itemList, options)
		{
			const keptOperations = this.#collectKeptOperations();
			this.queue.setPreparedItems(itemList, options, keptOperations);
			this.#resetQueuedIds(itemList, keptOperations);
		}

		/**
		 * @desc The rows of the provider go to the native list with every full replace, in the same
		 * native call as the content: a row put back by a pass of its own would leave the screen in
		 * between.
		 * @param {SelfInjectedRowProvider} provider
		 */
		registerSelfInjectedRowProvider(provider)
		{
			this.#selfInjectedRowProviders.add(provider);
		}

		/**
		 * @param {SelfInjectedRowProvider} provider
		 */
		unregisterSelfInjectedRowProvider(provider)
		{
			this.#selfInjectedRowProviders.delete(provider);
		}

		upsertItems(itemList, options)
		{
			this.queue.upsertItems(itemList, options);
			this.#rememberQueuedIds(getItemIds(itemList));
		}

		upsertPreparedItems(itemList, options)
		{
			this.queue.upsertPreparedItems(itemList, options);
			this.#rememberQueuedIds(getItemIds(itemList));
		}

		getSections()
		{
			this.logger.log('getSections');

			return this.sections;
		}

		/**
		 * @returns {Array<JNListWidgetSectionItem>}
		 */
		getSectionsData()
		{
			return this.getSections()
				.map((sectionId) => RecentSection[sectionId])
				.filter(Boolean)
			;
		}

		/**
		 * @returns {Array<RecentItem>}
		 */
		getItemList()
		{
			return [...this.itemCollection.values()];
		}

		showLoader(section = this.defaultSection)
		{
			this.logger.log(`showLoader: section = ${section}`);

			const loaderId = this.#getLoaderId(section);
			if (this.hasItemRendered(loaderId))
			{
				this.logger.info(`showLoader: loader for section ${section} is already rendered`);

				return;
			}

			const loader = {
				id: loaderId,
				title: Loc.getMessage('IMMOBILE_RECENT_RENDER_ITEM_LOADING'),
				type: RecentItemType.loader,
				unselectable: true,
				params: {
					disableTap: true,
				},
				sectionCode: section,
			};

			this.upsertItems([loader]);
		}

		/**
		 * @desc Asks about the queue too, unlike showLoader: under an active scope the collection is not
		 * filled, so a loader put there by the first server page waits in the queue alone. Reading only
		 * the rendered side would skip the removal, and the final pass of the scope would then bring the
		 * loader to the screen with pagination already over. The removal drops the id from the operations
		 * standing in the queue, so a loader that never reached the screen leaves with them.
		 * showLoader keeps asking about the rendered side: an id stays in the queue index while its own
		 * removal waits there, and a pending-based gate would refuse to show the loader again.
		 * @param {string} [section]
		 */
		hideLoader(section = this.defaultSection)
		{
			this.logger.log(`hideLoader: section = ${section}`);
			const loaderId = this.#getLoaderId(section);
			if (!this.hasItemPending(loaderId))
			{
				return;
			}

			this.deleteItems([{ id: loaderId }], { isServiceRow: true });
		}

		/**
		 * @return {RenderStats}
		 */
		getRenderStats()
		{
			return { ...this.#renderStats };
		}

		resetRenderStats()
		{
			Object.keys(this.#renderStats).forEach((counter) => {
				this.#renderStats[counter] = 0;
			});
		}

		// endregion public interface

		// region coalescing scope

		#onWorkerTick = () => {
			void this.#enqueuePass(false).catch((error) => this.logger.error(`worker tick error: ${error}`));
		};

		/**
		 * @desc The single gate of both reset channels - the worker tick and the immediate call.
		 * A suppressed pass only arms the idle guard and never joins the chain: otherwise the final
		 * pass of a scope would wait for empty links. Passes that do run are chained, so the next
		 * one reaches the native list only after the previous one awaited its own native calls;
		 * an error inside a pass must not break the chain.
		 * @param {boolean} isForcedPass
		 * @return {Promise<void>}
		 */
		#enqueuePass(isForcedPass)
		{
			if (this.isCoalescing() && !isForcedPass)
			{
				this.#armIdleGuard();

				return Promise.resolve();
			}

			this.#passChain = this.#passChain
				.catch(() => {})
				.then(() => this.#measurePass(isForcedPass))
			;

			return this.#passChain;
		}

		/**
		 * @desc Latency of one delivery to the native list. The coalescing scope batches updates into
		 * a pass, so the pass is the only place where the cost of the batching shows up as time.
		 * A pass over an empty queue is not measured: it carries no operations and would only
		 * flood the panel on every worker tick.
		 * @param {boolean} isForcedPass
		 * @return {Promise<void>}
		 */
		async #measurePass(isForcedPass)
		{
			if (!Type.isArrayFilled(this.queue.getValues()))
			{
				await this.#renderItemsFromQueue(isForcedPass);

				return;
			}

			const point = new PerfPoint('recent-render-pass', this.recentLocator?.get('id')).start();
			try
			{
				await this.#renderItemsFromQueue(isForcedPass);
			}
			finally
			{
				point.end();
			}
		}

		/**
		 * @desc Performs a pass despite the active scopes; the scopes themselves stay open.
		 * @return {Promise<void>}
		 */
		#runForcedPass()
		{
			return this.#enqueuePass(true).catch((error) => this.logger.error(`runForcedPass error: ${error}`));
		}

		#armIdleGuard()
		{
			if (this.#idleGuardTimerId)
			{
				return;
			}

			this.#idleGuardTimerId = setTimeout(this.#onIdleGuardFired, this.#coalescingIdleLimitMs);
		}

		#disarmIdleGuard()
		{
			if (!this.#idleGuardTimerId)
			{
				return;
			}

			clearTimeout(this.#idleGuardTimerId);
			this.#idleGuardTimerId = null;
		}

		#onIdleGuardFired = () => {
			this.#idleGuardTimerId = null;
			void this.#runForcedPass();
		};

		/**
		 * @desc The operation joined the queue, so its ids join the index. A removal is no exception:
		 * the queue drops the removed ids from the operations already standing in it, but carries
		 * them in the removal operation itself, so such a row keeps answering hasItemPending.
		 * @param {Array<string>} ids
		 */
		#rememberQueuedIds(ids)
		{
			ids.forEach((id) => this.#queuedItemIds.add(id));
		}

		/**
		 * @desc The operation replaced the queue instead of joining it: setItems and setPreparedItems
		 * drop everything standing there but the kept operations, so the ids of the dropped operations
		 * leave the index too.
		 * @param {Array<{id: string|number}>} itemList the rows of the replacing set
		 * @param {Array<RecentQueueItem>} keptOperations
		 */
		#resetQueuedIds(itemList, keptOperations)
		{
			const keptIds = keptOperations.flatMap((operation) => getOperationIds(operation));
			this.#queuedItemIds = new Set([...getItemIds(itemList), ...keptIds]);
		}

		/**
		 * @desc The operations of the rows of KEPT_ROW_TYPES in the queue about to be replaced, narrowed
		 * to those rows. They go on after the set: a skipped full replace leaves the screen as it was,
		 * so they still apply, and a native one supersedes them.
		 * @return {Array<RecentQueueItem>}
		 */
		#collectKeptOperations()
		{
			return this.queue.getValues()
				.map((queueItem) => this.#narrowToKeptRows(queueItem))
				.filter(Boolean)
			;
		}

		/**
		 * @desc A removal is kept for a rendered row only: a row that is merely queued leaves with the
		 * replaced queue anyway.
		 * @param {RecentQueueItem} queueItem
		 * @return {RecentQueueItem|null}
		 */
		#narrowToKeptRows(queueItem)
		{
			const keptItem = { ...queueItem, keptThroughReplace: true };
			switch (queueItem.operation)
			{
				case QueueOperation.upsertPreparedItems:
					keptItem.preparedItems = queueItem.preparedItems.filter((item) => KEPT_ROW_TYPES.has(item.type));
					break;
				case QueueOperation.removeItemsByIds:
					keptItem.ids = queueItem.ids.filter((id) => this.#isKeptRowRendered(id));
					break;
				case QueueOperation.removeItems:
					keptItem.items = queueItem.items.filter((item) => this.#isKeptRowRendered(String(item.id)));
					break;
				default:
					return null;
			}

			return Type.isArrayFilled(getOperationIds(keptItem)) ? keptItem : null;
		}

		/**
		 * @param {string} id
		 * @return {boolean}
		 */
		#isKeptRowRendered(id)
		{
			return this.#callRowIds.has(id) || this.#emptyStateRowIds.has(id);
		}

		/**
		 * @desc Takes the queue for the pass: the compressed operations, the queue itself and the
		 * index of the queued ids leave in one synchronous step. An operation enqueued while the
		 * pass awaits its native calls belongs to the next pass and must survive on both sides.
		 * @return {Array<RecentQueueItem>}
		 */
		#takeQueue()
		{
			const queue = optimizeQueue(this.queue.getValues());
			this.queue.reset();
			this.#queuedItemIds.clear();

			return queue;
		}

		// endregion coalescing scope

		/**
		 * @param {boolean} [isForcedPass]
		 * @return {Promise<void>}
		 */
		#renderItemsFromQueue = async (isForcedPass = false) => {
			this.#disarmIdleGuard();
			// every pass that was not suppressed counts, including a pass over an empty queue
			this.#renderStats.queuePasses += 1;
			if (isForcedPass)
			{
				this.#renderStats.forcedPasses += 1;
			}

			this.worker.stop();
			const queue = this.#takeQueue();

			const afterRenderCallbackList = this.afterRenderCallbackList;
			this.afterRenderCallbackList = [];

			if (!Type.isArrayFilled(queue))
			{
				this.#executeCallbackList(afterRenderCallbackList);
				this.#emitSizeSignalsIfChanged();

				this.startWorker();

				return;
			}

			this.logger.log('renderItemsFromQueue: current queue', [...queue]);

			this.#hasReplacedNativeSet = false;
			for (const queueItem of queue)
			{
				// the call rows came with the replaced set from their provider, and the empty state row
				// is decided anew after fullReplaceCompleted
				if (queueItem.keptThroughReplace && this.#hasReplacedNativeSet)
				{
					continue;
				}

				const handler = this.handlerCollection[queueItem.operation];
				if (!Type.isFunction(handler))
				{
					this.logger.error(`renderItemsFromQueue error: unexpected queue operation: ${queueItem.operation}`, queueItem);

					continue;
				}

				try
				{
					// eslint-disable-next-line no-await-in-loop
					await handler(queueItem);
				}
				catch (error)
				{
					this.logger.error('renderItemsFromQueue error', error);
				}
			}

			if (this.#hasReplacedNativeSet)
			{
				this.#emitFullReplaceCompleted();
			}

			this.#executeCallbackList(afterRenderCallbackList);
			this.#emitSizeSignalsIfChanged();

			this.#updateQuickRecent();
			this.startWorker();
		};

		startWorker()
		{
			if (!this.worker.isHasOnce())
			{
				this.worker.startOnce();
			}
		}

		executeAfterRender(callback)
		{
			if (!Type.isFunction(callback))
			{
				return;
			}

			this.afterRenderCallbackList.push(callback);
		}

		// region methods of interaction with itemCollection
		#resetCollection()
		{
			this.itemCollection.clear();
			this.#callRowIds.clear();
			this.#emptyStateRowIds.clear();
		}

		/**
		 * @param {Map<string, RecentItem>} collection
		 */
		#restoreCollection(collection)
		{
			this.#resetCollection();
			this.#setItemsInCollection([...collection.values()]);
		}

		#emitSizeSignalsIfChanged()
		{
			this.#emitItemCollectionSizeIfChanged();
			this.#emitItemCollectionSizeWithoutCallRowsIfChanged();
			this.#emitCallRowCountIfChanged();
		}

		#emitItemCollectionSizeIfChanged()
		{
			const size = this.itemCollection.size;
			if (size !== this.lastEmittedItemCollectionSize)
			{
				this.logger.log('#emitItemCollectionSizeIfChanged emit: ', size);

				this.recentLocator.get('emitter').emit(RecentEventType.render.itemCollectionSizeChanged, [size]);

				this.lastEmittedItemCollectionSize = size;
			}
		}

		/**
		 * @desc Tracked apart from the raw size: one pass may add a call row and remove the last chat,
		 * leaving the raw size as it was.
		 */
		#emitItemCollectionSizeWithoutCallRowsIfChanged()
		{
			const size = this.getItemCollectionSizeWithoutCallRows();
			if (size !== this.#lastEmittedSizeWithoutCallRows)
			{
				this.logger.log('#emitItemCollectionSizeWithoutCallRowsIfChanged emit: ', size);

				this.recentLocator.get('emitter')
					.emit(RecentEventType.render.itemCollectionSizeWithoutCallRowsChanged, [size])
				;

				this.#lastEmittedSizeWithoutCallRows = size;
			}
		}

		#emitCallRowCountIfChanged()
		{
			const count = this.getCallRowCount();
			if (count !== this.#lastEmittedCallRowCount)
			{
				this.logger.log('#emitCallRowCountIfChanged emit: ', count);

				this.recentLocator.get('emitter').emit(RecentEventType.render.callRowCountChanged, [count]);

				this.#lastEmittedCallRowCount = count;
			}
		}

		/**
		 * @param {Array<RecentItem>} itemList
		 */
		#setItemsInCollection(itemList)
		{
			for (const item of itemList)
			{
				const id = String(item.id);
				this.itemCollection.set(id, item);
				if (item.type === RecentItemType.call)
				{
					this.#callRowIds.add(id);
				}
				else if (item.type === RecentItemType.emptyState)
				{
					this.#emptyStateRowIds.add(id);
				}
			}
		}

		/**
		 * @param {Array<string>} itemIdList
		 */
		#removeItemsFromCollection(itemIdList)
		{
			for (const id of itemIdList)
			{
				this.itemCollection.delete(id);
				this.#callRowIds.delete(id);
				this.#emptyStateRowIds.delete(id);
			}
		}

		/**
		 * @param {RecentItem} item
		 * @returns {boolean}
		 */
		#isElementEqualToRendered(item)
		{
			return this.#isWidgetItemEqualToRendered(this.#prepareElementToRecentWidgetItem(item));
		}

		/**
		 * @param {RecentWidgetItem|RecentItem} widgetItem
		 * @returns {boolean}
		 */
		#isWidgetItemEqualToRendered(widgetItem)
		{
			const renderedItem = this.itemCollection.get(String(widgetItem.id));
			if (!renderedItem)
			{
				return false;
			}

			return isEqualIgnoringUndefined(this.#prepareElementToRecentWidgetItem(renderedItem), widgetItem);
		}

		/**
		 * @returns {Array<string>}
		 */
		#collectionKeysSnapshot()
		{
			return [...this.itemCollection.keys()];
		}

		/**
		 * @desc A row the list injects into the collection itself and never receives in a content
		 * set: the pagination loader, the invite banner, the active call row and the empty state row.
		 * Such a row leaves both sides of the ALG-05 comparison; every other row stays in it.
		 * Not the same question as the `isServiceRow` option of deleteItems (ALG-03): the parent
		 * pseudo row of a nested tab is a service row for the composition safety valve and a content
		 * row here, because it does arrive in the incoming set.
		 * @param {RecentWidgetItem|RecentItem} [item]
		 * @returns {boolean}
		 */
		#isServiceRow(item)
		{
			if (!item)
			{
				return false;
			}

			return SELF_INJECTED_ROW_TYPES.has(item.type) || this.#serviceRowIds.has(String(item.id));
		}

		/**
		 * @desc Keys of the rendered content rows. The service rows are dropped, otherwise the
		 * comparison against an incoming set would differ by their number alone and the full replace
		 * would always be performed.
		 * @returns {Array<string>}
		 */
		#renderedContentKeys()
		{
			return this.#collectionKeysSnapshot()
				.filter((key) => !this.#isServiceRow(this.itemCollection.get(key)))
			;
		}

		/**
		 * @desc The same exclusion the rendered side gets: a one-sided filter would give the same
		 * error with the opposite sign.
		 * @param {Array<RecentItem>} itemList
		 * @returns {Array<RecentItem>}
		 */
		#excludeServiceRows(itemList)
		{
			return itemList.filter((item) => !this.#isServiceRow(item));
		}

		/**
		 * @returns {Array<RecentItem>}
		 */
		#getRenderedServiceRows()
		{
			return this.getItemList().filter((item) => this.#isServiceRow(item));
		}

		/**
		 * @param {Array<string>} renderedKeys
		 * @param {Array<RecentWidgetItem|RecentItem>} widgetItems
		 * @returns {boolean} true when the rendered collection has the same items in the same order
		 */
		#isRenderedEqualTo(renderedKeys, widgetItems)
		{
			return renderedKeys.length === widgetItems.length
				&& renderedKeys.every((key, index) => {
					const widgetItem = widgetItems[index];

					return key === String(widgetItem.id) && this.#isWidgetItemEqualToRendered(widgetItem);
				})
			;
		}

		// endregion methods of interaction with itemCollection

		// region queue handlers
		/**
		 * @param {RecentQueueItem} queueItem
		 * @return {Promise<void>}
		 */
		#setItemsHandler = async (queueItem) => {
			const {
				items,
			} = queueItem;
			this.logger.log('setItemsHandler', queueItem);

			await this.#handleFullReplace(this.#convert(items));
		};

		/**
		 * @param {RecentQueueItem} queueItem
		 * @return {Promise<void>}
		 */
		#setPreparedItemsHandler = async (queueItem) => {
			const {
				preparedItems,
			} = queueItem;
			this.logger.log('setPreparedItemsHandler', queueItem);

			await this.#handleFullReplace(preparedItems);
		};

		/**
		 * @desc ALG-05: picks one of two branches - skip the native call or replace the whole native
		 * set. The rows of the providers join a replaced set but stay out of the comparison, like every
		 * self-injected row: their owners add and remove them one by one, so a difference in them alone
		 * is no reason to replace the whole list.
		 * @param {Array<RecentItem>} preparedItems
		 * @return {Promise<void>}
		 */
		async #handleFullReplace(preparedItems)
		{
			const contentItems = this.#excludeServiceRows(preparedItems);
			const widgetItems = this.#buildWidgetItems(contentItems);
			const renderedKeys = this.#renderedContentKeys();

			const isSameAsRendered = this.#isRenderedEqualTo(renderedKeys, widgetItems);
			const serviceRows = isSameAsRendered ? this.#getRenderedServiceRows() : this.#collectProvidedRows();

			// the mirror is filled before the native call and not after it: the queue is already taken by
			// this pass, so between the two the collection is the only answer the delete and update gates
			// of the vuex services have, and they ask it from outside the pass at any moment
			const previousCollection = new Map(this.itemCollection);
			this.#applyCollection(contentItems, serviceRows);

			if (isSameAsRendered)
			{
				this.#renderStats.skippedIdenticalSetItems += 1;
				this.logger.log('handleFullReplace: item list is equal to the rendered one, native call skipped');

				return;
			}

			try
			{
				await this.#callSetItemsNative([...this.#buildWidgetItems(serviceRows), ...widgetItems]);
			}
			catch (error)
			{
				// the screen kept the previous rows, so the mirror goes back to them: describing rows
				// nobody sees, it would read the next attempt with the same set as identical, skip the
				// native call and leave the screen stale until the set differs
				this.#restoreCollection(previousCollection);
				this.logger.error('handleFullReplace: the native call failed, the collection is rolled back', error);

				throw error;
			}

			this.#hasReplacedNativeSet = true;
		}

		/**
		 * @desc The pass has replaced the native set whole, so the self-injected rows no provider
		 * brought with it are gone from the screen and their owners have to put them back. Sent when
		 * the operations of the pass are over, like the size signals: a subscriber decides over the
		 * list the pass has left, not over one it is still changing. Carries no payload: every
		 * subscriber reads its own state itself. Neither the skipped branch nor a failed native call
		 * sends it - there the rows on the screen are the ones the subscribers already know about. Not
		 * awaited: a subscriber renders through the queue, and its own pass is chained after this one.
		 */
		#emitFullReplaceCompleted()
		{
			this.logger.log('#emitFullReplaceCompleted');

			this.recentLocator.get('emitter').emit(RecentEventType.render.fullReplaceCompleted, []);
		}

		/**
		 * @desc Asked synchronously, right before the native call of a full replace. A provider that
		 * fails loses its own rows only: the content still reaches the screen.
		 * @return {Array<RecentItem>}
		 */
		#collectProvidedRows()
		{
			return [...this.#selfInjectedRowProviders].flatMap((provider) => {
				try
				{
					return provider();
				}
				catch (error)
				{
					this.logger.error('collectProvidedRows: the provider failed', error);

					return [];
				}
			});
		}

		/**
		 * @desc The collection mirrors the native list: it takes the whole incoming set in both
		 * branches and exactly the service rows the branch leaves on the screen. The skipped branch
		 * keeps the rendered ones, otherwise `hideLoader()` would never find its own row again; a full
		 * replace wipes them natively and brings the rows of the providers instead.
		 * @param {Array<RecentItem>} contentItems
		 * @param {Array<RecentItem>} serviceRows
		 */
		#applyCollection(contentItems, serviceRows)
		{
			this.#resetCollection();
			this.#setItemsInCollection(contentItems);
			this.#setItemsInCollection(serviceRows);
		}

		/**
		 * @param {RecentQueueItem} queueItem
		 * @return {Promise<void>}
		 */
		#upsertItemsHandler = async (queueItem) => {
			const {
				items,
				options = {},
			} = queueItem;
			this.logger.log('upsertItemsHandler', queueItem);

			const convertedItems = this.#convert(items);

			return this.#upsert(convertedItems, {
				findItemMethod: this.findItemMethods[options.findItemMethod] ?? this.findItemMethods.findInCollection,
				skipCheckEquality: options.skipCheckEquality ?? false,
			});
		};

		/**
		 * @param {RecentQueueItem} queueItem
		 * @return {Promise<void>}
		 */
		#upsertPreparedItemsHandler = async (queueItem) => {
			const {
				preparedItems,
				options = {},
			} = queueItem;
			this.logger.log('upsertPreparedItemsHandler', queueItem);

			return this.#upsert(preparedItems, {
				findItemMethod: this.findItemMethods[options.findItemMethod] ?? this.findItemMethods.findInCollection,
				skipCheckEquality: options.skipCheckEquality ?? false,
			});
		};

		/**
		 * @param {Array<RecentItem>} preparedItems
		 * @param {} options
		 * @returns {Promise<void>}
		 */
		async #upsert(preparedItems, options)
		{
			this.logger.log('upsertItems', preparedItems);
			const { skipCheckEquality, findItemMethod } = options;

			const itemsToAdd = [];
			const itemsToUpdate = [];
			try
			{
				for (const recentItem of preparedItems)
				{
					// eslint-disable-next-line no-await-in-loop
					const hasItem = await findItemMethod(recentItem.id);
					if (hasItem)
					{
						itemsToUpdate.push(recentItem);
					}
					else
					{
						itemsToAdd.push(recentItem);
					}
				}

				if (Type.isArrayFilled(itemsToUpdate))
				{
					const filteredItemList = this.#filterItemsToUpdate(itemsToUpdate, skipCheckEquality);

					if (Type.isArrayFilled(filteredItemList))
					{
						await this.#updateItems(this.#formatItemListToUpdate(filteredItemList));
						this.#setItemsInCollection(filteredItemList);
					}
					else
					{
						this.logger.log('upsert filteredItemList is empty - skipping update', filteredItemList.length);
					}
				}

				if (Type.isArrayFilled(itemsToAdd))
				{
					await this.#addItems(itemsToAdd);
					this.#setItemsInCollection(itemsToAdd);
				}
			}
			catch (error)
			{
				this.logger.error('upsertItems error', error);
			}
		}

		/**
		 * @param {RecentQueueItem} queueItem
		 * @return {Promise<void>}
		 */
		#removeItemsHandler = async (queueItem) => {
			const {
				items,
			} = queueItem;
			this.logger.log('removeItemsHandler', queueItem);

			for (const item of items)
			{
				try
				{
					// eslint-disable-next-line no-await-in-loop
					await this.#removeItemNative(item);
				}
				catch (error)
				{
					this.logger.error('removeItem error', item, error);
				}
			}

			this.#removeItemsFromCollection(items.map((item) => String(item.id)));
		};

		/**
		 * @param {RecentQueueItem} queueItem
		 * @return {Promise<void>}
		 */
		#removeItemsByIdsHandler = async (queueItem) => {
			const {
				ids,
			} = queueItem;
			this.logger.log('removeItemsByIdsHandler', queueItem);

			await this.#removeItemsByIdsNative(ids);

			this.#removeItemsFromCollection(ids);
		};

		// endregion queue handlers

		// region methods of interaction with the UI

		async #setSections()
		{
			const sections = this.sections
				.map((sectionId) => RecentSection[sectionId])
				.filter(Boolean)
			;
			this.logger.log('setSections', sections);

			await this.ui.setSections(sections);
		}

		/**
		 * @param {Array<RecentWidgetItem|RecentItem>} widgetItemList
		 * @returns {Promise<void>}
		 */
		async #callSetItemsNative(widgetItemList)
		{
			this.logger.log('setItems to native', widgetItemList);
			this.#renderStats.setItemsToNative += 1;

			if (Type.isArrayFilled(widgetItemList))
			{
				// the only closer of the startup sub-point: the cache snapshot goes through this call
				// too, and a repeated endPoint of an already closed key does nothing
				serviceLocator.get('messenger-init-perf-point')?.endPoint('first-items');
			}

			return this.ui.setItems(widgetItemList);
		}

		/**
		 * @param {Array<RecentItem>} preparedItemList
		 * @returns {Promise<void>}
		 */
		async #addItems(preparedItemList)
		{
			const addItemList = preparedItemList.filter((item) => {
				return Type.isStringFilled(item.id) || item.id > 0;
			});

			const itemAddItemList = uniqBy(addItemList, (item) => String(item.id));

			return this.#callAddItemsNative(
				itemAddItemList.map((item) => this.#prepareElementToRecentWidgetItem(item)),
			);
		}

		/**
		 * @param {Array<RecentWidgetItem|RecentItem>} widgetItemList
		 * @returns {Promise<void>}
		 */
		async #callAddItemsNative(widgetItemList)
		{
			this.logger.log('addItems to native', widgetItemList);
			this.#renderStats.addItemsToNative += 1;

			return this.ui.addItems(widgetItemList);
		}

		/**
		 * @param {Array<UpdatingRecentData>} preparedItemList
		 * @returns {Promise<void>}
		 */
		async #updateItems(preparedItemList)
		{
			const preparedItems = preparedItemList.map((item) => {
				return {
					element: this.#prepareElementToRecentWidgetItem(item.element),
					filter: item.filter,
				};
			});
			this.logger.log('updateItems to native', preparedItems);
			this.#renderStats.updateItemsToNative += 1;

			return this.ui.updateItems(preparedItems);
		}

		/**
		 * @param {RecentItem|{id: string}} item
		 * @returns {Promise<void>}
		 */
		async #removeItemNative(item)
		{
			this.logger.log('removeItem to native', item);
			this.#renderStats.removeFromNative += 1;

			return this.ui.removeItem({ id: item.id });
		}

		/**
		 * @param {Array<string>} ids
		 * @returns {Promise<void>}
		 */
		async #removeItemsByIdsNative(ids)
		{
			this.logger.log('removeItemsByIds to native', ids);
			this.#renderStats.removeFromNative += 1;

			return this.ui.removeItemsByIds(ids);
		}

		/**
		 * @param id
		 * @returns {Promise<boolean>}
		 */
		async #findItemInNative(id)
		{
			const { promise, resolve } = createPromiseWithResolvers();

			this.ui.findItem({ id }, (item) => {
				resolve(Boolean(item));
			});

			return promise;
		}

		// endregion methods of interaction with the UI

		// region system methods
		/**
		 * @param {Array<RecentItem>} preparedItemList
		 * @param {boolean} skipCheckEquality
		 * @returns {Array<RecentItem>}
		 */
		#filterItemsToUpdate(preparedItemList, skipCheckEquality = false)
		{
			if (skipCheckEquality)
			{
				return preparedItemList;
			}

			return preparedItemList
				.filter((item) => !this.#isElementEqualToRendered(item))
			;
		}

		/**
		 * @param {Array<RecentItem>} preparedItemList
		 * @returns {Array<UpdatingRecentData>}
		 */
		#formatItemListToUpdate(preparedItemList)
		{
			return preparedItemList
				.map((item) => ({
					filter: { id: String(item.id) },
					element: item,
				}))
			;
		}

		/**
		 * @param {RecentItem} item
		 * @returns {RecentWidgetItem | RecentItem}
		 */
		#prepareElementToRecentWidgetItem(item)
		{
			if (item instanceof RecentItem)
			{
				return item.toRecentWidgetItem();
			}

			return item;
		}

		/**
		 * @param {Array<RecentItem>} preparedItemList
		 * @returns {Array<RecentWidgetItem|RecentItem>}
		 */
		#buildWidgetItems(preparedItemList)
		{
			return preparedItemList.map((item) => this.#prepareElementToRecentWidgetItem(item));
		}

		#getLoaderId(section = this.defaultSection)
		{
			return `loadNextPage-${section}`;
		}

		#updateQuickRecent()
		{
			if (!this.recentLocator.has('quick-recent'))
			{
				return;
			}

			try
			{
				// a service row has no place in the snapshot: its owner puts it back on the next start,
				// and the empty state row alone would make an empty tab read as a filled one
				const recentWidgetItems = this.#excludeServiceRows(this.getItemList())
					.map((item) => this.#prepareElementToRecentWidgetItem(item))
				;
				this.recentLocator.get('quick-recent').save(this.getSectionsData(), recentWidgetItems);
			}
			catch (error)
			{
				this.logger.error('updateQuickRecent catch:', error);
			}
		}

		/**
		 * @param {Array<Function>} callbackList
		 */
		#executeCallbackList(callbackList)
		{
			if (!Type.isArrayFilled(callbackList))
			{
				return;
			}

			this.logger.log('#executeCallbackList start: ', callbackList);

			callbackList.forEach((callback) => {
				try
				{
					callback();
				}
				catch (error)
				{
					this.logger.error(`#executeCallbackList error: ${error}`);
				}
			});

			this.logger.log('#executeCallbackList complete');
		}
		// endregion system methods
	}

	module.exports = CommonRenderService;
});
