import { ajax, Loc } from 'main.core';
import { BatchManager } from 'crm.autorun';

export type ExclusionBatchSelection = {
	mode: 'page' | 'all',
	entityIds: number[],
	filter: { entityId?: number, name?: string },
	requestId: string,
};

type ExclusionBatchSettings = Object & { entityTypeId?: number, onProgress?: (snapshot: Object) => void };

export type PreparedExclusionBatch = { hash: string, preparedCount: number, status: string };

/** Adapts the duplicate exclusions API to the shared autorun lifecycle. */
export class ExclusionBatchManager extends BatchManager
{
	#selection: ExclusionBatchSelection | null = null;
	#preparedByRequestId: Map<string, Promise<PreparedExclusionBatch>> = new Map();
	#entityTypeId: number = 0;
	#preparing: Promise<PreparedExclusionBatch> | null = null;
	#prepared: PreparedExclusionBatch | null = null;
	#preparationCancelled: boolean = false;
	#cancelPreparation: Promise<Object | null> | null = null;
	#onProgress: ((snapshot: Object) => void) | null = null;

	constructor(id: string, settings: Object)
	{
		const message = (key: string): string => (Loc.getMessage(key) ?? '').replace('#COUNT#', '#number#');
		super(id, {
			...settings,
			reliableLifecycle: true,
			enableGridReload: false,
			enableGridFilter: false,
			enableProgressLayout: false,
			enableSummaryLayout: false,
			messages: {
				title: message('CRM_DUPLICATE_SEARCH_EXCLUSIONS_TITLE'),
				summaryCaption: message('CRM_DUPLICATE_SEARCH_EXCLUSIONS_TITLE'),
				summarySucceeded: message('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_SUCCEEDED'),
				summaryFailed: message('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_FAILED'),
				summaryUnprocessed: message('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_UNPROCESSED'),
				summarySelectionChanged: message('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_ESTIMATE'),
			},
		});
		this.#entityTypeId = Number((settings as ExclusionBatchSettings).entityTypeId) || 0;
		this.#onProgress = (settings as ExclusionBatchSettings).onProgress ?? null;
	}

	getEventNamespacePostfix(): string
	{
		return 'DuplicateExclusionBatchManager';
	}

	getIdPrefix(): string
	{
		return 'crm_duplicate_exclusion_batch';
	}

	getPrepareActionName(): string
	{
		return 'crm.v2.Duplicate.ExclusionBatch.prepare';
	}

	getProcessActionName(): string
	{
		return 'crm.v2.Duplicate.ExclusionBatch.process';
	}

	getCancelActionName(): string
	{
		return 'crm.v2.Duplicate.ExclusionBatch.cancel';
	}

	setSelection(selection: ExclusionBatchSelection): void
	{
		this.#selection = {
			mode: selection.mode,
			entityIds: selection.mode === 'page' ? [...new Set(selection.entityIds)].sort((a, b) => a - b) : [],
			filter: { ...selection.filter },
			requestId: selection.requestId,
		};
	}

	getPrepareActionParams(): Object
	{
		if (!this.#selection)
		{
			return {};
		}

		const params: {
			gridId: string,
			entityTypeId: number,
			mode: 'page' | 'all',
			filter: ExclusionBatchSelection['filter'],
			requestId: string,
			entityIds?: number[],
		} = {
			gridId: this.getGridId(),
			entityTypeId: this.#entityTypeId,
			mode: this.#selection.mode,
			filter: this.#selection.filter,
			requestId: this.#selection.requestId,
		};

		if (this.#selection.mode === 'page')
		{
			params.entityIds = this.#selection.entityIds;
		}

		return params;
	}

	prepareOnly(params: Object = this.getPrepareActionParams()): Promise<PreparedExclusionBatch>
	{
		const requestId = this.#selection?.requestId;
		if (!requestId)
		{
			return Promise.reject(new Error('Missing exclusion batch request id'));
		}
		const existing = this.#preparedByRequestId.get(requestId);
		if (existing)
		{
			return existing;
		}

		const preparation = this.#prepareUntilReady(params).catch((error) => {
			this.#preparedByRequestId.delete(requestId);
			throw error;
		});
		this.#preparing = preparation;
		this.#preparedByRequestId.set(requestId, preparation);

		return preparation;
	}

	async #prepareUntilReady(params: Object): Promise<PreparedExclusionBatch>
	{
		this.#prepared = await super.prepareOnly(params) as PreparedExclusionBatch;
		this.#onProgress?.(this.#prepared);
		if (this.#prepared.status === 'PREPARING' && !this.#preparationCancelled)
		{
			return this.#prepareUntilReady(params);
		}

		return this.#preparationCancelled ? { ...this.#prepared, status: 'STOPPED' } : this.#prepared;
	}

	cancelAndWait(): Promise<Object | null>
	{
		if (this.isRunning())
		{
			return super.cancelAndWait();
		}

		if (this.#cancelPreparation)
		{
			return this.#cancelPreparation;
		}

		this.#preparationCancelled = true;
		this.#cancelPreparation = this.#cancelPrepared().catch((error) => {
			this.#cancelPreparation = null;
			throw error;
		});

		return this.#cancelPreparation;
	}

	async #cancelPrepared(): Promise<Object | null>
	{
		await this.#preparing?.catch(() => null);
		if (!this.#prepared?.hash)
		{
			return null;
		}

		const response = await ajax.runAction(this.getCancelActionName(), {
			data: { params: { hash: this.#prepared.hash } },
		});
		const snapshot = response.data ?? {};
		this.setTerminalSnapshot(snapshot);

		return snapshot;
	}
}
