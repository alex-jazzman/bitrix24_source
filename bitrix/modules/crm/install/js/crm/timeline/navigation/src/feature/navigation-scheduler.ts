import
{
	type NavigationState,
}
	from '../model/navigation-state';
import
{
	type NavigationSnapshotV2,
}
	from '../model/navigation-snapshot';
import
{
	type CatalogResponse,
	type HistoryItemResponse,
	type HistoryResponse,
}
	from '../infrastructure/service/types';
const RETRY_DELAYS = [250, 500, 1000, 2000, 4000, 8000];
export class NavigationScheduler
{
	#state: NavigationState;
	#service: any;
	#history: any;
	#onState: (state: NavigationState) => void;
	#onNative: (payload: any) => void;
	#queue: Promise<any> = Promise.resolve();
	#pageRequested = false;
	#stopped = false;
	#catalogInFlight = false;
	#bootstrapPromise: Promise<any> | null = null;
	#nativeBootstrapPending = false;
	#pendingPulls: Map<number | symbol, any> = new Map();
	#pullDrainScheduled = false;
	constructor(
		{
			state,
			service,
			history,
			onState = () => {},
			onNative = () => {},
		}:
	{
		state: NavigationState,
		service: any,
		history: any,
		onState?: (state: NavigationState) => void,
		onNative?: (payload: any) => void,
	},
	)
	{
		this.#state = state;
		this.#service = service;
		this.#history = history;
		this.#onState = onState;
		this.#onNative = onNative;
	}

	start(): Promise<void>
	{
		this.#state.pendingRefresh = true;

		return this.#schedule();
	}

	changeConditions(snapshot: NavigationSnapshotV2): Promise<void>
	{
		this.#state.snapshot = snapshot;
		this.#state.fingerprint = null;
		this.#state.conditionsEpoch++;
		this.#state.history.cursor = null;
		this.#state.history.filtering = true;
		this.#state.pendingRefresh = true;
		this.#pageRequested = false;
		this.#notify();

		return this.#schedule();
	}

	requestPage(): Promise<void>
	{
		this.#pageRequested = this.#state.history.hasMore;

		return this.#schedule().then(() => {
			if (this.#state.history.error)
			{
				throw this.#state.history.error;
			}
		});
	}

	getPendingPage(): Promise<void> | null
	{
		if (!this.#state.pendingRefresh && !this.#state.history.refreshing)
		{
			return null;
		}

		return this.#queue.then(() => {
			if (this.#state.history.error)
			{
				throw this.#state.history.error;
			}
		});
	}

	onHistoryPull(action: any): boolean
	{
		if (this.#stopped)
		{
			return false;
		}
		this.#state.catalog.dirty = true;
		const native = this.#state.snapshot.native;
		const crm = this.#state.snapshot.crm;
		const needsFilteredRefresh = native.find !== ''
			|| Object.keys(native.fields).length > 0
			|| crm.typeKeys.length > 0;
		if (needsFilteredRefresh)
		{
			this.#state.historyPullSerial++;
			this.#pendingPulls.set(this.#getPullTarget(action), action);
			this.#schedulePullDrain();
		}
		else
		{
			this.#state.giveCatalogTurn = this.#state.catalog.open && !this.#catalogInFlight;
			this.#schedule();
		}

		return needsFilteredRefresh;
	}

	openCatalog(): Promise<void>
	{
		this.#state.catalog.open = true;
		if ((!this.#state.catalog.done || this.#state.catalog.dirty) && !this.#catalogInFlight)
		{
			this.#state.giveCatalogTurn = true;
		}

		return this.#schedule();
	}

	closeCatalog(): void
	{
		this.#state.catalog.open = false;
	}

	retry(): Promise<void>
	{
		this.#state.history.error = null;
		this.#state.catalog.error = null;
		if (this.#nativeBootstrapPending)
		{
			this.#notify();

			return this.enterNative();
		}
		this.#state.pendingRefresh = true;

		return this.#schedule();
	}

	enterNative(): Promise<any>
	{
		if (this.#bootstrapPromise)
		{
			return this.#bootstrapPromise;
		}
		this.#nativeBootstrapPending = true;
		const generation = ++this.#state.generation;
		this.#bootstrapPromise = (async () => {
			const
				{
					owner,
					scopeId,
					viewId,
				} = this.#state.snapshot;
			const payload = await this.#service.bootstrap(
				{
					owner,
					scopeId,
					viewId,
				},
			);
			if (generation === this.#state.generation)
			{
				this.#stopped = true;
				this.#nativeBootstrapPending = false;
				this.#history.enterNativeMode(payload);
				this.#onNative(payload);
			}

			return payload;
		})().finally(() => {
			this.#bootstrapPromise = null;
		});

		return this.#bootstrapPromise;
	}

	#schedule(): Promise<void>
	{
		return this.#enqueue(() => this.#drain());
	}

	#enqueue<T>(task: () => Promise<T> | T): Promise<T>
	{
		const result = this.#queue.then(task, task);
		this.#queue = result.catch(() => {});

		return result;
	}

	#getPullTarget(action: any): number | symbol
	{
		const movedFromHistory = action?.action === 'move' && action?.params?.fromStream === 'history';
		const id = Number(movedFromHistory ? action?.params?.fromId : action?.id);

		return Number.isInteger(id) && id > 0 ? id : Symbol('invalid-pull-target');
	}

	#schedulePullDrain(): void
	{
		if (this.#pullDrainScheduled || this.#stopped)
		{
			return;
		}

		this.#pullDrainScheduled = true;
		this.#enqueue(() => this.#drainPulls()).finally(() => {
			this.#pullDrainScheduled = false;
			if (this.#stopped)
			{
				this.#pendingPulls.clear();

				return;
			}

			if (this.#pendingPulls.size > 0)
			{
				this.#schedulePullDrain();
			}
		}).catch(() => {});
	}

	async #drainPulls(): Promise<void>
	{
		if (this.#stopped)
		{
			this.#pendingPulls.clear();

			return;
		}

		const pending = this.#pendingPulls.entries().next();
		if (pending.done)
		{
			return;
		}

		const [target, action] = pending.value;
		this.#pendingPulls.delete(target);
		try
		{
			await this.#reconcilePull(action);
		}
		catch (error: any)
		{
			this.#handlePullError(error);
		}
	}

	#handlePullError(error: any): void
	{
		const code = error?.errors?.[0]?.code ?? error?.code;
		if (code === 'NAV_CURSOR_EXPIRED')
		{
			this.#state.pendingRefresh = true;
			this.#schedule();

			return;
		}
		this.#state.history.error = error;
		this.#notify();
	}

	async #drain(): Promise<void>
	{
		let catalogTurnReserved = false;
		while (!this.#stopped && !this.#nativeBootstrapPending)
		{
			if (catalogTurnReserved && this.#state.giveCatalogTurn && this.#state.catalog.open)
			{
				catalogTurnReserved = false;
				this.#state.giveCatalogTurn = false;
				// eslint-disable-next-line no-await-in-loop
				await this.#loadCatalog();
			}
			else if (this.#state.pendingRefresh)
			{
				// Serialized IO is the scheduler's invariant.
				// eslint-disable-next-line no-await-in-loop
				await this.#loadHistory(false);
				this.#state.giveCatalogTurn = this.#state.catalog.open;
				catalogTurnReserved = this.#state.giveCatalogTurn;
			}
			else if (this.#state.giveCatalogTurn && this.#state.catalog.open)
			{
				this.#state.giveCatalogTurn = false;
				// eslint-disable-next-line no-await-in-loop
				await this.#loadCatalog();
			}
			else if (this.#pageRequested)
			{
				this.#pageRequested = false;
				if (this.#state.history.hasMore && this.#state.history.cursor !== null)
				{
					// eslint-disable-next-line no-await-in-loop
					await this.#loadHistory(true);
				}
			}
			else
			{
				break;
			}
		}
	}

	async #loadHistory(append: boolean): Promise<void>
	{
		const generation = this.#state.generation;
		const epoch = this.#state.conditionsEpoch;
		const pullSerial = this.#state.historyPullSerial;
		const cursor = append ? this.#state.history.cursor : null;
		this.#state.pendingRefresh = false;
		this.#state.history.refreshing = true;
		this.#notify();
		try
		{
			const response: HistoryResponse = await this.#withRetry<HistoryResponse>(
				() => this.#service.loadHistory(this.#state.snapshot, cursor, 10),
			);
			if (response.available === false)
			{
				await this.enterNative();

				return;
			}

			if (generation !== this.#state.generation || epoch !== this.#state.conditionsEpoch)
			{
				return;
			}

			if (append && pullSerial !== this.#state.historyPullSerial)
			{
				this.#state.pendingRefresh = true;

				return;
			}
			if (response.hasMore && (response.cursor === null || (append && response.cursor === cursor)))
			{
				throw new Error('History page cursor did not advance');
			}
			this.#state.snapshot = response.normalizedSnapshot;
			this.#state.fingerprint = response.snapshotFingerprint;
			Object.assign(
				this.#state.history,
				{
					items: append
						? [...this.#state.history.items, ...response.items]
						: [...response.items],
					fixedItems: Array.isArray(response.fixedItems)
						? [...response.fixedItems]
						: this.#state.history.fixedItems,
					cursor: response.cursor,
					hasMore: response.hasMore,
					error: null,
				},
			);
			if (append)
			{
				this.#history.appendNavigationPage(response.items, response.cursor, response.hasMore);
			}
			else
			{
				this.#history.replaceNavigationPage(
					response.items,
					response.fixedItems,
					response.cursor,
					response.hasMore,
				);
			}

			if (response.items.length === 0 && response.hasMore)
			{
				this.#pageRequested = true;
			}

			if (pullSerial !== this.#state.historyPullSerial)
			{
				this.#state.pendingRefresh = true;
			}
		}
		catch (error: any)
		{
			this.#state.history.error = error;
			throw error;
		}
		finally
		{
			this.#state.history.refreshing = false;
			if (epoch === this.#state.conditionsEpoch)
			{
				this.#state.history.filtering = false;
			}
			this.#notify();
		}
	}

	async #reconcilePull(action: any): Promise<void>
	{
		const generation = this.#state.generation;
		const epoch = this.#state.conditionsEpoch;
		const movedFromHistory = action?.action === 'move' && action?.params?.fromStream === 'history';
		const id = Number(movedFromHistory ? action?.params?.fromId : action?.id);
		if (!Number.isInteger(id) || id <= 0)
		{
			throw new TypeError('Invalid timeline pull item id');
		}

		let item: any = null;
		let fixedItem: any = null;
		let insertHistoryItem = false;
		if (action?.action !== 'delete' && !movedFromHistory)
		{
			const response: HistoryItemResponse = await this.#withRetry<HistoryItemResponse>(
				() => this.#service.loadHistoryItem(this.#state.snapshot, id, this.#state.history.cursor),
			);
			if (response.available === false)
			{
				await this.enterNative();

				return;
			}
			item = response.item;
			fixedItem = response.fixedItem;
			insertHistoryItem = response.insertHistoryItem;
		}

		if (generation !== this.#state.generation || epoch !== this.#state.conditionsEpoch)
		{
			return;
		}
		await this.#history.reconcileNavigationItem(id, item, fixedItem, insertHistoryItem);
		this.#state.history.items = this.#replaceStateItem(
			this.#state.history.items,
			id,
			item,
			insertHistoryItem,
		);
		this.#state.history.fixedItems = this.#replaceStateItem(
			this.#state.history.fixedItems,
			id,
			fixedItem,
			true,
		);
		this.#state.history.error = null;
		this.#notify();
		if (this.#state.catalog.open && !this.#catalogInFlight)
		{
			this.#state.giveCatalogTurn = true;
			this.#schedule();
		}
	}

	#replaceStateItem(items: Object[], id: number, item: Object | null, insertItem: boolean): Object[]
	{
		const index = items.findIndex((candidate: any) => Number(candidate?.id ?? candidate?.ID) === id);
		const result = items.filter((candidate: any) => Number(candidate?.id ?? candidate?.ID) !== id);
		if (item !== null && index >= 0)
		{
			result.splice(Math.min(index, result.length), 0, item);
		}
		else if (item !== null && insertItem)
		{
			result.unshift(item);
		}

		return result;
	}

	async #loadCatalog(): Promise<void>
	{
		const passSerial = this.#state.catalog.passSerial;
		this.#catalogInFlight = true;
		try
		{
			const response: CatalogResponse = await this.#withRetry<CatalogResponse>(
				() => this.#service.loadCatalog(this.#state.snapshot, this.#state.catalog.cursor),
			);
			if (response.available === false)
			{
				await this.enterNative();

				return;
			}

			if (passSerial !== this.#state.catalog.passSerial)
			{
				return;
			}
			this.#state.catalog.cursor = response.cursor;
			if (!response.done)
			{
				this.#state.giveCatalogTurn = this.#state.catalog.open;

				return;
			}

			if (this.#state.catalog.dirty)
			{
				Object.assign(
					this.#state.catalog,
					{
						dirty: false,
						cursor: null,
						done: false,
					},
				);
				this.#state.catalog.passSerial++;
				this.#state.giveCatalogTurn = this.#state.catalog.open;

				return;
			}
			Object.assign(
				this.#state.catalog,
				{
					rows: response.types,
					selectedRows: response.selectedTypes,
					technicalPresent: response.technicalPresent,
					done: true,
					error: null,
				},
			);
		}
		catch (error: any)
		{
			const code = error?.errors?.[0]?.code ?? error?.code;
			if (
				passSerial === this.#state.catalog.passSerial
				&& this.#state.catalog.cursor !== null
				&& ['NAV_CATALOG_EXPIRED', 'NAV_CATALOG_STALE'].includes(code)
			)
			{
				Object.assign(
					this.#state.catalog,
					{
						cursor: null,
						done: false,
						error: null,
					},
				);
				this.#state.catalog.passSerial++;
				this.#state.giveCatalogTurn = this.#state.catalog.open;

				return;
			}

			if (code === 'NAV_CATALOG_OVERFLOW')
			{
				this.#state.catalog.rows = [];
				this.#state.catalog.selectedRows = [];
				this.#state.catalog.technicalPresent = false;
				this.#state.catalog.done = false;
			}
			this.#state.catalog.error = error;
			throw error;
		}
		finally
		{
			this.#catalogInFlight = false;
			this.#notify();
		}
	}

	async #withRetry<T>(operation: () => Promise<T>): Promise<T>
	{
		let lastError: unknown = null;
		for (const delay of [0, ...RETRY_DELAYS])
		{
			if (delay > 0)
			{
				// Retry order must remain serialized.
				// eslint-disable-next-line no-await-in-loop
				await new Promise((resolve) => {
					setTimeout(resolve, delay);
				});
			}

			try
			{
				// eslint-disable-next-line no-await-in-loop
				return await operation();
			}
			catch (error: any)
			{
				lastError = error;
				const code = error?.errors?.[0]?.code ?? error?.code;
				if (code !== 'NAV_RETRYABLE')
				{
					throw error;
				}
			}
		}
		throw lastError;
	}

	#notify(): void
	{
		this.#onState(this.#state);
	}
}
