/* eslint-disable @bitrix24/bitrix24-rules/no-pseudo-private,no-underscore-dangle,no-throw-literal */
import 'crm_common';
import { ajax as Ajax, Type } from 'main.core';
import { ProcessRegistry } from '../process/process-registry';
import { ProcessState } from '../process/process-state';
import { Processor } from '../process/processor';
import { SummaryPanel } from '../process/summary-panel';

/**
 * @abstract
 */
export class BatchManager
{
	_id = '';
	_settings = {};

	_gridId = '';
	_entityTypeId = BX.CrmEntityType.enumeration.undefined;
	_entityIds = null;
	_filter = null;
	_operationHash = '';
	_startedPreparedHashes = new Set();
	_isReliableStopping = false;
	_cancelAndWaitPromise = null;
	_terminalSnapshot = null;

	_containerId = '';
	_errors = null;

	_progress = null;
	_hasLayout = false;

	_isRunning = false;
	_isProcessRegistered = false;
	#isRunStateReported = false;

	_progressChangeHandler = this.onProgress.bind(this);
	_documentUnloadHandler = this.onDocumentUnload.bind(this);

	_summaryLayoutHandler = this.onSummaryLayout.bind(this);
	_summaryClearLayoutHandler = this.onSummaryClearLayout.bind(this);

	static messages = {};

	constructor(id, settings)
	{
		this._id = Type.isStringFilled(id) ? id : `${this.getIdPrefix()}_${Math.random().toString().slice(2)}`;
		this._settings = settings || {};

		this._gridId = BX.prop.getString(this._settings, 'gridId', this._id);
		this._entityTypeId = BX.prop.getInteger(
			this._settings,
			'entityTypeId',
			BX.CrmEntityType.enumeration.undefined,
		);

		this._containerId = BX.prop.getString(this._settings, 'container', '');
		if (this._containerId === '')
		{
			throw `${this.getEventNamespace()}: Could not find container.`;
		}

		// region progress
		this._progress = Processor.create(
			`${this.getIdPrefix()}_${this._id}`,
			{
				controllerActionName: this.getProcessActionName(),
				container: this._containerId,
				enableCancellation: true,
				title: this.getMessage('title'),
				timeout: 1000,
				stateTemplate: BX.prop.getString(this._settings, 'stateTemplate', null),
				enableLayout: false,
				reliableLifecycle: BX.prop.getBoolean(this._settings, 'reliableLifecycle', false),
				enableProgressLayout: BX.prop.getBoolean(this._settings, 'enableProgressLayout', true),
			},
		);
		// region
		this._errors = [];
	}

	getEventNamespace(): string
	{
		return `BX.Crm.${this.getEventNamespacePostfix()}`;
	}

	/**
	 * @abstract
	 * @protected
	 */
	getEventNamespacePostfix(): string
	{
		this.#throwNotImplementedError();
	}

	/**
	 * @abstract
	 * @protected
	 */
	getIdPrefix(): string
	{
		this.#throwNotImplementedError();
	}

	/**
	 * @abstract
	 * @protected
	 */
	getProcessActionName(): string
	{
		this.#throwNotImplementedError();
	}

	/**
	 * @abstract
	 * @protected
	 */
	getPrepareActionName(): string
	{
		this.#throwNotImplementedError();
	}

	/**
	 * @abstract
	 * @protected
	 */
	getCancelActionName(): string
	{
		this.#throwNotImplementedError();
	}

	#throwNotImplementedError(): void
	{
		throw new Error('not implemented');
	}

	getId(): string
	{
		return this._id;
	}

	getGridId(): string
	{
		return this._gridId;
	}

	getEntityIds(): null | number[]
	{
		return this._entityIds;
	}

	setEntityIds(entityIds: number[]): void
	{
		this._entityIds = Type.isArray(entityIds) ? entityIds : [];
	}

	resetEntityIds(): void
	{
		this._entityIds = [];
	}

	getFilter(): ?Object
	{
		return this._filter;
	}

	setFilter(filter): void
	{
		this._filter = Type.isPlainObject(filter) ? filter : null;
	}

	getMessage(name: string, defaultValue: ?string = null): string
	{
		const messages = BX.prop.getObject(
			this._settings,
			'messages',
			this.getDefaultMessages(),
		);

		return BX.prop.getString(messages, name, defaultValue ?? name);
	}

	/**
	 * @protected
	 */
	getDefaultMessages(): {[messageKey: string]: string}
	{
		// kinda 'late static binding'
		return this.constructor.messages;
	}

	scrollInToView(): void
	{
		if (this._progress)
		{
			this._progress.scrollInToView();
			this.refreshGridHeader();
		}
	}

	refreshGridHeader(): void
	{
		window.requestAnimationFrame(
			() => {
				const grid = BX.Main.gridManager?.getById(this._gridId);
				if (grid && grid.instance && grid.instance.pinHeader)
				{
					grid.instance.pinHeader.refreshRect();
					grid.instance.pinHeader._onScroll();
				}
			},
		);
	}

	layout(): void
	{
		if (this._hasLayout)
		{
			return;
		}

		this._progress.layout();
		this._hasLayout = true;
	}

	clearLayout(): void
	{
		if (!this._hasLayout)
		{
			return;
		}

		this._progress.clearLayout();
		this._hasLayout = false;
	}

	getState(): number
	{
		return this._progress.getState();
	}

	getProgress(): Processor
	{
		return this._progress;
	}

	getTerminalSnapshot(): Object
	{
		return this._terminalSnapshot ?? this._progress.getServerSnapshot() ?? {};
	}

	setTerminalSnapshot(snapshot: Object): void
	{
		this._terminalSnapshot = snapshot;
	}

	getProcessedItemCount(): number
	{
		return this._progress.getProcessedItemCount();
	}

	getTotalItemCount(): number
	{
		return this._progress.getTotalItemCount();
	}

	execute(): void
	{
		this.layout();
		this.run();

		window.setTimeout(this.scrollInToView.bind(this), 100);
	}

	isRunning(): boolean
	{
		return this._isRunning;
	}

	run(): void
	{
		if (this._isRunning)
		{
			return;
		}
		this.#beginRun();
		Ajax.runAction(
			this.getPrepareActionName(),
			{
				data: {
					params: this.getPrepareActionParams(),
				},
			},
		).then((response) => {
			const hash = BX.prop.getString(
				BX.prop.getObject(response, 'data', {}),
				'hash',
				'',
			);

			if (hash === '')
			{
				this.reset();

				return;
			}

			this._startedPreparedHashes.add(hash);
			this.#startPreparedProcess(hash);
		}).catch(() => {
			this.onPrepareFailure();
		});
	}

	prepareOnly(params: Object = this.getPrepareActionParams()): Promise<Object>
	{
		return Ajax.runAction(
			this.getPrepareActionName(),
			{ data: { params } },
		).then((response) => BX.prop.getObject(response, 'data', {}));
	}

	runPrepared(preparedResponse: Object): boolean
	{
		const hash = BX.prop.getString(preparedResponse, 'hash', '');
		if (hash === '' || this._isRunning || this._startedPreparedHashes.has(hash))
		{
			return false;
		}

		this._startedPreparedHashes.add(hash);
		if (BX.prop.getBoolean(this._settings, 'reliableLifecycle', false))
		{
			this._terminalSnapshot = {
				...preparedResponse,
				succeededCount: 0,
				failedCount: 0,
				unprocessedCount: BX.prop.getInteger(preparedResponse, 'preparedCount', 0),
			};
		}
		this.#beginRun();
		this.#startPreparedProcess(hash);

		return true;
	}

	#beginRun(): void
	{
		this._isRunning = true;
		ProcessRegistry.Instance.registerProcessRun(this._gridId);
		this._isProcessRegistered = true;
		this.#reportRunState(true);
		BX.bind(window, 'beforeunload', this._documentUnloadHandler);
		this.enableGridFilter(false);
	}

	#startPreparedProcess(hash: string): void
	{
		this._operationHash = hash;
		this._progress.setParams({ hash });
		this._progress.run();
		BX.addCustomEvent(this._progress, 'ON_AUTORUN_PROCESS_STATE_CHANGE', this._progressChangeHandler);
	}

	onPrepareFailure(): void
	{
		this.reset();
	}

	getPrepareActionParams(): Object
	{
		const params = {
			gridId: this._gridId,
			entityTypeId: this._entityTypeId,
			extras: BX.prop.getObject(this._settings, 'extras', {}),
		};

		if (Type.isArray(this._entityIds) && this._entityIds.length > 0)
		{
			params.entityIds = this._entityIds;
		}

		return params;
	}

	stop()
	{
		if (BX.prop.getBoolean(this._settings, 'reliableLifecycle', false))
		{
			return this.cancelAndWait();
		}
		if (!this._isRunning)
		{
			return;
		}
		this._isRunning = false;

		void Ajax.runAction(
			this.getCancelActionName(),
			{ data: { params: { hash: this._operationHash } } },
		);

		this.reset();
	}

	async cancelAndWait(): Promise<Object | null>
	{
		if (this._cancelAndWaitPromise)
		{
			return this._cancelAndWaitPromise;
		}
		if (!this._isRunning)
		{
			return null;
		}

		this._isReliableStopping = true;
		this._cancelAndWaitPromise = (async () => {
			try
			{
				const processSnapshot = await this._progress.stopAfterCurrentRequest();
				const response = await Ajax.runAction(
					this.getCancelActionName(),
					{ data: { params: { hash: this._operationHash } } },
				);
				const terminalSnapshot = BX.prop.getObject(response, 'data', processSnapshot ?? {});
				this._terminalSnapshot = terminalSnapshot;
				this.#showReliableSummary(terminalSnapshot);
				this._isReliableStopping = false;
				this.reset();
				BX.onCustomEvent(
					window,
					`${this.getEventNamespace()}:onProcessComplete`,
					[this],
				);

				return terminalSnapshot;
			}
			catch (error)
			{
				this._isReliableStopping = false;
				throw error;
			}
			finally
			{
				this._cancelAndWaitPromise = null;
			}
		})();

		return this._cancelAndWaitPromise;
	}

	#getReliableMessages(): Object
	{
		return BX.prop.getObject(this._settings, 'messages', this.constructor.messages);
	}

	#showReliableSummary(snapshot: Object): void
	{
		if (!BX.prop.getBoolean(this._settings, 'enableSummaryLayout', true))
		{
			return;
		}

		const errors = BX.prop.getArray(snapshot, 'errors', []);
		BX.addCustomEvent(window, 'BX.Crm.ProcessSummaryPanel:onLayout', this._summaryLayoutHandler);
		SummaryPanel.create(
			this._id,
			{
				container: this._containerId,
				data: {
					succeededCount: BX.prop.getInteger(snapshot, 'succeededCount', 0),
					failedCount: BX.prop.getInteger(snapshot, 'failedCount', errors.length),
					unprocessedCount: BX.prop.getInteger(snapshot, 'unprocessedCount', 0),
					selectionChanged: BX.prop.getBoolean(snapshot, 'selectionChanged', false),
					errors,
				},
				messages: this.#getReliableMessages(),
				numberSubstitution: '#number#',
				displayTimeout: 1500,
			},
		).layout();
	}

	reset()
	{
		BX.unbind(window, 'beforeunload', this._documentUnloadHandler);
		BX.removeCustomEvent(this._progress, 'ON_AUTORUN_PROCESS_STATE_CHANGE', this._progressChangeHandler);

		this._isRunning = false;
		if (this._isProcessRegistered)
		{
			ProcessRegistry.Instance.registerProcessStop(this._gridId);
			this._isProcessRegistered = false;
		}
		this._operationHash = '';
		this._errors = [];

		const enableGridReload = this._progress.getProcessedItemCount() > 0;
		this._progress.reset();

		if (this._hasLayout)
		{
			window.setTimeout(this.clearLayout.bind(this), 100);
		}

		this.enableGridFilter(true);
		if (enableGridReload && BX.prop.getBoolean(this._settings, 'enableGridReload', true))
		{
			BX.Main.gridManager?.reload(this._gridId);
		}

		if (this.#isRunStateReported)
		{
			this.#reportRunState(false);
		}
	}

	destroy()
	{
		this.reset();
		this._progress.destroy();
		this._progress = null;
		this._settings = {};
	}

	/**
	 * The event stays in the window of the manager: the process registry is shared with window.top,
	 * and the grids of the cards of one type have the same id, so it can't tell whose process runs.
	 */
	#reportRunState(isRunning: boolean): void
	{
		this.#isRunStateReported = isRunning;

		// the subscribers listen with BX.addCustomEvent, as to the other events of the managers
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
		BX.onCustomEvent(window, 'BX.Crm.Autorun.BatchManager:onRunStateChange', [this, isRunning]);
	}

	enableGridFilter(enable)
	{
		if (!BX.prop.getBoolean(this._settings, 'enableGridFilter', true))
		{
			return;
		}

		const container = this._gridId === '' ? null : BX(`${this._gridId}_search_container`);
		if (!container)
		{
			return;
		}

		if (enable)
		{
			BX.removeClass(container, 'main-ui-disable');
		}
		else
		{
			BX.addClass(container, 'main-ui-disable');
		}
	}

	getErrorCount(): number
	{
		return this._errors ? this._errors.length : 0;
	}

	getErrors(): Array
	{
		return this._errors ?? [];
	}

	/**
	 * Triggers a browser native warning when a user tries to close the tab that data may not be saved yet
	 */
	onDocumentUnload(event): string
	{
		// recommended MDN way
		event.preventDefault();

		// compatibility with older browsers
		// eslint-disable-next-line no-param-reassign
		event.returnValue = true;
	}

	onProgress(sender): void
	{
		const state = this._progress.getState();
		if (this._isReliableStopping
			&& [ProcessState.stopped, ProcessState.completed, ProcessState.error].includes(state))
		{
			return;
		}
		const serverSnapshot = this._progress.getServerSnapshot();
		const snapshot = serverSnapshot ? { ...this._terminalSnapshot, ...serverSnapshot } : null;
		if (snapshot && BX.prop.getBoolean(this._settings, 'reliableLifecycle', false))
		{
			this._terminalSnapshot = snapshot;
		}

		if (snapshot && Type.isFunction(this._settings.onProgress))
		{
			this._settings.onProgress(snapshot);
		}

		if (state === ProcessState.stopped)
		{
			if (this._isReliableStopping)
			{
				return;
			}
			this.stop();

			return;
		}

		const errors = this._progress.getErrors();
		if (errors.length > 0)
		{
			if (this._errors)
			{
				this._errors = [...this._errors, ...errors];
			}
			else
			{
				this._errors = errors;
			}
		}

		if (state === ProcessState.completed || state === ProcessState.error)
		{
			if (BX.prop.getBoolean(this._settings, 'reliableLifecycle', false))
			{
				this._terminalSnapshot = snapshot;
				this.#showReliableSummary(snapshot ?? {});
				this.reset();
				window.setTimeout(() => {
					BX.onCustomEvent(window, `${this.getEventNamespace()}:onProcessComplete`, [this]);
				}, 300);

				return;
			}

			const failed = this.getErrorCount();
			const succeeded = this.getProcessedItemCount() - failed;

			BX.addCustomEvent(window, 'BX.Crm.ProcessSummaryPanel:onLayout', this._summaryLayoutHandler);
			SummaryPanel.create(
				this._id,
				{
					container: this._containerId,
					data: { succeededCount: succeeded, failedCount: failed, errors: this.getErrors() },
					messages: BX.prop.getObject(this._settings, 'messages', this.constructor.messages),
					numberSubstitution: '#number#',
					displayTimeout: 1500,
				},
			).layout();
			this.reset();

			window.setTimeout(
				() => {
					BX.onCustomEvent(
						window,
						`${this.getEventNamespace()}:onProcessComplete`,
						[this],
					);
				},
				300,
			);
		}
	}

	onSummaryLayout()
	{
		this.refreshGridHeader();
		BX.removeCustomEvent(window, 'BX.Crm.ProcessSummaryPanel:onLayout', this._summaryLayoutHandler);
		BX.addCustomEvent(window, 'BX.Crm.ProcessSummaryPanel:onClearLayout', this._summaryClearLayoutHandler);
	}

	onSummaryClearLayout()
	{
		this.refreshGridHeader();
		BX.removeCustomEvent(window, 'BX.Crm.ProcessSummaryPanel:onClearLayout', this._summaryClearLayoutHandler);
	}
}
