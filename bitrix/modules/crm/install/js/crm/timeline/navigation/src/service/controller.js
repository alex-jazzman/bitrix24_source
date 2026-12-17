import
{
	NavigationScheduler,
}
	from '../feature/navigation-scheduler.ts';
import
{
	TimelinePullAdapter,
}
	from '../infrastructure/pull/timeline-pull-adapter.ts';
import
{
	NavigationService,
}
	from '../infrastructure/service/navigation-service.ts';
import
{
	createSnapshot,
	restoreSnapshot,
	serializeSnapshot,
}
	from '../model/navigation-snapshot.ts';
import
{
	createNavigationState,
}
	from '../model/navigation-state.ts';
import
{
	StockFilter,
}
	from './stock-filter';
import { SnapshotStorage } from './snapshot-storage.ts';
export class NavigationController
{
	#state;
	#history;
	#scheduler;
	#stock;
	#pull;
	#storageKey;
	#onState;
	#onNative = () => {};
	constructor(options, history, onState = () => {})
	{
		this.#onState = onState;
		this.#history = history;
		const { entityTypeId, entityId, categoryId, scopeId, userId, native, viewId } = options;
		const owner = {
			entityTypeId,
			entityId,
			categoryId,
		};
		this.#storageKey = [
			'crm.timeline.navigation:v1', userId, owner.entityTypeId, owner.entityId,
			owner.categoryId, scopeId, viewId,
		].join(':');
		const fallback = createSnapshot(owner, scopeId, viewId, native);
		const restored = this.#readSnapshot(
			{
				owner,
				scopeId,
				viewId,
			},
		) ?? fallback;
		this.#state = createNavigationState(
			restored,
			String(native?.fields?.CREATED_datesel ?? restored.native.fields.CREATED_datesel ?? ''),
		);
		this.#stock = new StockFilter(scopeId);
		this.#stock.restoreLocal(restored);
		this.#scheduler = new NavigationScheduler(
			{
				state: this.#state,
				service: new NavigationService(),
				history,
				onState: () => {
					this.#persist();
					this.#onState(this.#state);
				},
				onNative: (payload) => this.#onNative(payload),
			},
		);
		this.#pull = new TimelinePullAdapter(this.#scheduler);
	}

	setOnState(listener)
	{
		this.#onState = listener;
		listener(this.#state);
	}

	setOnNative(listener)
	{
		this.#onNative = listener;
	}

	getState()
	{
		return this.#state;
	}

	start()
	{
		return this.#scheduler.start();
	}

	openCatalog()
	{
		return this.#scheduler.openCatalog();
	}

	closeCatalog()
	{
		this.#scheduler.closeCatalog();
	}

	retry()
	{
		return this.#scheduler.retry();
	}

	requestPage()
	{
		return this.#scheduler.requestPage();
	}

	getPendingPage()
	{
		return this.#scheduler.getPendingPage();
	}

	onHistoryPull(action)
	{
		return this.#pull.process(action);
	}

	getConditionsSnapshot()
	{
		return {
			native: this.#stock.captureNative(),
			crm: {
				typeMode: this.#state.snapshot.crm.typeMode ?? 'only',
				typeKeys: [...this.#state.snapshot.crm.typeKeys],
			},
		};
	}

	changeCrm(patch)
	{
		this.#state.snapshot = {
			...this.#state.snapshot,
			crm:
			{
				...this.#state.snapshot.crm,
				...patch,
			},
		};
		this.#persist();

		this.#history.notifyConditionsApplied?.();

		return this.#scheduler.changeConditions(this.#state.snapshot);
	}

	applyNativeChange(patch)
	{
		return this.#stock.applyNativeChange(patch);
	}

	onNativeApply(
		{
			native,
			promise,
			params,
		},
	)
	{
		if (params)
		{
			Object.assign(params, { autoResolve: false });
		}
		const capturedNative = native ?? this.#stock.captureNative();
		this.#state.snapshot = {
			...this.#state.snapshot,
			native: capturedNative,
		};
		this.#state.dateSelection = String(capturedNative.fields?.CREATED_datesel ?? '');
		this.#persist();
		const refresh = this.#scheduler.changeConditions(this.#state.snapshot);

		return refresh.then(
			() => promise?.fulfill?.(),
			() => promise?.reject?.(),
		);
	}

	async enterNative()
	{
		const payload = await this.#scheduler.enterNative();
		this.destroy();
		try
		{
			new SnapshotStorage(sessionStorage).remove(this.#storageKey);
		}
		catch
		{
			return payload;
		}

		return payload;
	}

	destroy()
	{
		this.#stock.destroy();
	}

	#readSnapshot(expected)
	{
		try
		{
			const storage = new SnapshotStorage(sessionStorage);
			const serialized = storage.get(this.#storageKey);
			const snapshot = restoreSnapshot(serialized, expected);
			if (serialized && !snapshot)
			{
				storage.remove(this.#storageKey);
			}

			return snapshot;
		}
		catch
		{
			return null;
		}
	}

	#persist()
	{
		try
		{
			new SnapshotStorage(sessionStorage).set(this.#storageKey, serializeSnapshot(this.#state.snapshot));
		}
		catch
		{
			// Browser storage may be disabled by policy.
		}
	}
}
