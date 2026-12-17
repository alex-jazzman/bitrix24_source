import { Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';

import { type Bootstrap } from './const/types';
import {
	HistoryBulkDeleteApplication,
	type HistoryGrid,
	type HistoryGridData,
} from './application/history-bulk-delete';
import { Result } from './component/result';
import { DeleteHistory } from './feature/delete-history';
import { BulkDeleteService } from './infrastructure/service/bulk-delete';

export class HistoryBulkDelete
{
	#gridId: string;
	#mounted: boolean = false;
	#application: HistoryBulkDeleteApplication | null = null;
	#grid: HistoryGrid | null = null;
	#subscribed: boolean = false;
	#awaitingUpdate: boolean = false;
	#seenContexts: WeakSet<Element> = new WeakSet();
	#seenResponses: WeakSet<Element> = new WeakSet();
	#requestPending: boolean = false;
	#requestSequence: number = 0;
	#dispatchSequence: number | null = null;
	#responseSequence: number | null = null;
	#renderRef: string | null = null;
	#result: Result | null = null;
	#options: Bootstrap | null = null;
	#requestData: HistoryGridData | null = null;
	#originalRequest: NonNullable<HistoryGridData['request']> | null = null;
	static #instances: Map<string, HistoryBulkDelete> = new Map();

	static mount(options: Bootstrap, grid?: HistoryGrid, presentationContainer?: HTMLElement): HistoryBulkDelete
	{
		if (!this.#isValidBootstrap(options))
		{
			throw new TypeError('Invalid bootstrap');
		}

		const current = this.#instances.get(options.gridId ?? '');
		if (current && options.enabled)
		{
			current.#remount(options, grid, presentationContainer);

			return current;
		}
		current?.destroy();
		const instance = new HistoryBulkDelete(options, grid, presentationContainer);
		if (options.enabled)
		{
			this.#instances.set(options.gridId ?? '', instance);
		}

		return instance;
	}

	static apply(gridId: string): void
	{
		void this.#instances.get(gridId)?.apply();
	}

	private constructor(options: Bootstrap, grid?: HistoryGrid, presentationContainer?: HTMLElement)
	{
		this.#gridId = options.gridId ?? '';
		if (options.enabled)
		{
			this.#mounted = true;
			this.#subscribed = true;
			EventEmitter.subscribe('Grid::beforeRequest', this.#handleGridRequest);
			EventEmitter.subscribe('Grid::updated', this.#handleGridUpdated);
			const platform = window as Window & {
				BX?: { Main?: { gridManager?: { getInstanceById(id: string): HistoryGrid } } };
			};
			this.#grid = grid ?? platform.BX?.Main?.gridManager?.getInstanceById(this.#gridId) ?? null;
			if (this.#grid)
			{
				this.#installRequestFailureHandler();
				const container = presentationContainer
					?? document.getElementById(`crm-history-bulk-delete-${this.#gridId}-progress`)
					?? this.#createPresentationContainer()
				;
				this.#result = new Result(container);
				this.#createApplication(options);
				this.#renderRef = options.renderRef ?? null;
				this.#rememberContexts();
				this.#rememberResponse();
			}
		}
	}

	isMounted(): boolean
	{
		return this.#mounted;
	}

	destroy(): void
	{
		this.#requestSequence++;
		this.#requestPending = false;
		this.#responseSequence = null;
		this.#restoreRequestHandler();
		if (this.#subscribed)
		{
			EventEmitter.unsubscribe('Grid::beforeRequest', this.#handleGridRequest);
			EventEmitter.unsubscribe('Grid::updated', this.#handleGridUpdated);
			this.#subscribed = false;
			this.#awaitingUpdate = false;
			this.#mounted = false;
			this.#application?.destroy();
			this.#result?.destroy();
			if (HistoryBulkDelete.#instances.get(this.#gridId) === this)
			{
				HistoryBulkDelete.#instances.delete(this.#gridId);
			}
		}
	}

	async apply(): Promise<void>
	{
		if (this.#mounted && !this.#awaitingUpdate)
		{
			await this.#application?.apply();
		}
	}

	async whenIdle(): Promise<void>
	{
		await this.#application?.whenIdle();
	}

	#handleGridRequest = (event: BaseEvent): void => {
		const [source, request] = event.getData();
		if (this.#grid && source === this.#grid.getData() && source.parent === this.#grid
			&& request?.gridId === this.#gridId && request.cancelRequest !== true)
		{
			if (this.#application?.isRunning())
			{
				request.cancelRequest = true;
				this.#grid.tableUnfade();
			}
			else
			{
				if (this.#dispatchSequence === null)
				{
					this.#requestSequence++;
				}

				if (this.#renderRef && Type.isPlainObject(request.data))
				{
					request.data.crm_history_bulk_delete_render_ref = this.#renderRef;
					request.method = 'POST';
				}
				this.#rememberContexts();
				this.#rememberResponse();
				this.#requestPending = true;
				this.#awaitingUpdate = true;
				this.#mounted = false;
				if (!this.#application?.isReloading())
				{
					this.#application?.destroy(false);
					this.#application = null;
				}
			}
		}
	};

	#handleGridUpdated = (event: BaseEvent): void => {
		const [grid] = event.getData();
		if (!this.#subscribed || grid !== this.#grid || this.#application?.isRunning())
		{
			return;
		}

		const response = this.#grid?.getData().getResponse();
		const responseSequence = this.#responseSequence ?? this.#requestSequence;
		this.#responseSequence = null;
		if (responseSequence !== this.#requestSequence)
		{
			this.#rememberResponse();

			return;
		}

		if (!this.#requestPending)
		{
			return;
		}
		this.#requestPending = false;
		const fresh = response instanceof Element && !response.isConnected && response.id !== ''
			&& response !== this.#grid?.getContainer()
			&& response.id === this.#grid?.getContainer().id && !this.#seenResponses.has(response);
		if (response instanceof Element)
		{
			this.#seenResponses.add(response);
		}
		this.#application?.destroy(false);
		this.#application = null;
		this.#mounted = false;
		this.#awaitingUpdate = true;
		this.#renderRef = null;
		if (fresh)
		{
			const options = this.#readUpdatedBootstrap(response);
			if (options)
			{
				this.#createApplication(options);
				this.#renderRef = options.renderRef ?? null;
				this.#awaitingUpdate = false;
				this.#mounted = true;

				return;
			}
		}

		this.#rememberContexts();
		if (response instanceof Element)
		{
			this.#getContexts(response).forEach((context) => this.#seenContexts.add(context));
		}
		this.#grid?.disableActionsPanel();
	};

	#handleGridRequestFailure = (sequence: number): void => {
		if (sequence !== this.#requestSequence
			|| !this.#subscribed || !this.#requestPending || !this.#grid || !this.#options)
		{
			return;
		}

		this.#requestPending = false;
		this.#awaitingUpdate = false;
		this.#application?.destroy(false);
		this.#application = null;
		this.#createApplication(this.#options);
		this.#mounted = true;
		this.#grid.tableUnfade();
		this.#rememberContexts();
		this.#rememberResponse();
	};

	#readUpdatedBootstrap(response: Element): Bootstrap | null
	{
		const contexts = this.#getContexts(response);
		const panels = response.querySelectorAll('.main-grid-action-panel');
		const live = this.#getContexts();
		// Full reload moves the response panel child into the persistent live panel.
		const transferred = contexts.length === 0 && panels.length === 1
			&& panels[0].childElementCount === 0 && live.length === 1;
		const node = contexts.length === 1 ? contexts[0] : (transferred ? live[0] : null);
		const unseen = node && !this.#seenContexts.has(node);
		this.#rememberContexts();
		contexts.forEach((context) => this.#seenContexts.add(context));
		if (!unseen || !node.matches('span[hidden]') || node.childElementCount !== 0 || panels.length !== 1
			|| live.length > 1
			|| response.querySelectorAll('[data-crm-history-bulk-delete-context]').length !== contexts.length)
		{
			return null;
		}

		try
		{
			const options: Bootstrap = JSON.parse(node.getAttribute('data-crm-history-bulk-delete-context') ?? '');

			return HistoryBulkDelete.#isValidBootstrap(options) && options.enabled && options.gridId === this.#gridId
				? options : null;
		}
		catch
		{
			return null;
		}
	}

	#createApplication(options: Bootstrap): void
	{
		this.#options = options;
		if (this.#grid && this.#result)
		{
			this.#application = new HistoryBulkDeleteApplication(
				this.#grid,
				new DeleteHistory(options.renderRef ?? '', new BulkDeleteService(options.serviceUrl ?? '')),
				this.#result,
			);
		}
	}

	#remount(options: Bootstrap, grid?: HistoryGrid, presentationContainer?: HTMLElement): void
	{
		if (this.#application?.isRunning())
		{
			return;
		}

		this.#application?.destroy(false);
		if (grid && grid !== this.#grid)
		{
			this.#restoreRequestHandler();
			this.#grid = grid;
			this.#installRequestFailureHandler();
		}

		if (!this.#result && this.#grid)
		{
			const container = presentationContainer
				?? document.getElementById(`crm-history-bulk-delete-${this.#gridId}-progress`)
				?? this.#createPresentationContainer()
			;
			this.#result = new Result(container);
		}
		this.#createApplication(options);
		this.#renderRef = options.renderRef ?? null;
		this.#requestSequence++;
		this.#requestPending = false;
		this.#responseSequence = null;
		this.#awaitingUpdate = false;
		this.#mounted = true;
		this.#rememberContexts();
		this.#rememberResponse();
	}

	#installRequestFailureHandler(): void
	{
		const data = this.#grid?.getData();
		if (!data || !Type.isFunction(data.request) || this.#originalRequest)
		{
			return;
		}

		this.#requestData = data;
		this.#originalRequest = data.request;
		data.request = (...args): unknown => {
			const sequence = ++this.#requestSequence;
			this.#dispatchSequence = sequence;
			const requestArgs = [...args] as Parameters<NonNullable<HistoryGridData['request']>>;
			const then = requestArgs[4];
			const error = requestArgs[5];
			const rememberResponse = (): void => {
				this.#responseSequence = sequence;
			};

			const handleFailure = (): void => {
				this.#handleGridRequestFailure(sequence);
			};

			requestArgs[4] = function(this: unknown, ...thenArgs: unknown[]): void {
				rememberResponse();
				if (Type.isFunction(then))
				{
					then.apply(this, thenArgs);
				}
			};

			requestArgs[5] = function(this: unknown, ...errorArgs: unknown[]): void {
				handleFailure();
				if (Type.isFunction(error))
				{
					error.apply(this, errorArgs);
				}
			};

			try
			{
				return this.#originalRequest?.apply(data, requestArgs);
			}
			finally
			{
				this.#dispatchSequence = null;
			}
		};
	}

	#restoreRequestHandler(): void
	{
		if (this.#requestData && this.#originalRequest && this.#requestData.request)
		{
			this.#requestData.request = this.#originalRequest;
		}
		this.#requestData = null;
		this.#originalRequest = null;
	}

	#createPresentationContainer(): HTMLElement
	{
		const container = document.createElement('div');
		container.id = `crm-history-bulk-delete-${this.#gridId}-progress`;
		container.hidden = true;
		this.#grid?.getContainer().before(container);

		return container;
	}

	#getContexts(root: Element | null = this.#grid?.getContainer() ?? null): Element[]
	{
		return [...(root?.querySelectorAll(
			'.main-grid-action-panel [data-crm-history-bulk-delete-context]',
		) ?? [])];
	}

	#rememberResponse(): void
	{
		const response = this.#grid?.getData().getResponse();
		if (response instanceof Element)
		{
			this.#seenResponses.add(response);
			this.#getContexts(response).forEach((node) => this.#seenContexts.add(node));
		}
	}

	#rememberContexts(): void
	{
		this.#getContexts().forEach((node) => this.#seenContexts.add(node));
	}

	static #isValidBootstrap(options: Bootstrap): boolean
	{
		return Type.isPlainObject(options) && options.version === 1 && Type.isBoolean(options.enabled)
			&& (!options.enabled || (
				Type.isStringFilled(options.renderRef)
				&& Type.isStringFilled(options.gridId)
				&& options.serviceUrl === '/bitrix/components/bitrix/crm.event.view/list.ajax.php'
			));
	}
}
