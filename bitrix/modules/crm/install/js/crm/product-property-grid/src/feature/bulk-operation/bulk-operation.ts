import { Loc, Runtime, Text, Type } from 'main.core';
import 'ui.notification';
import { type ProcessState } from 'ui.stepprocessing';

import {
	productPropertyGridApi,
	type ProductPropertyGridApi,
} from '../../infrastructure/service/product-property-grid/product-property-grid';
import {
	type EditedRow,
	type StartScope,
	type StatusResult,
	type StepResult,
} from '../../infrastructure/service/product-property-grid/types';
import { formatCount } from '../../lib/format-count';

type Process = {
	showDialog: () => void,
	start: () => void,
	stop: () => void,
	closeDialog: () => void,
	getState: () => string,
	getDialog: () => { setProgressBar: (total: number, processed: number, label: string) => void },
	setParam: (name: string, value: unknown) => void,
	setState: (state: string) => void,
};

type Dependencies = {
	api?: ProductPropertyGridApi,
	processClass?: new (options: never) => Process,
	processState?: typeof ProcessState,
	notify?: (options: Record<string, unknown>) => void,
	storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
};

type StoredOperation = {
	token: string,
	stepNo: number,
	scope?: StartScope,
	draftRows?: EditedRow[],
	processedItems?: number,
	totalItems?: number,
	processedRows?: EditedRow[],
};

type DraftRow = {
	select: () => void,
	isEdit: () => boolean,
	getEditData: () => Record<string, unknown>,
	setEditData: (data: Record<string, unknown>) => void,
};

export type DraftGrid = {
	getRows: () => { getById: (id: number) => DraftRow | null },
	adjustRows: () => void,
	getContainer: () => HTMLElement,
};

const controller = 'crm.v2.ProductPropertyGrid';

export class BulkOperation
{
	#api: ProductPropertyGridApi;
	#processClass: (new (options: never) => Process) | null;
	#processState: typeof ProcessState | null;
	#processDependenciesPromise: Promise<void> | null = null;
	#notify: (options: Record<string, unknown>) => void;
	#storage: Dependencies['storage'];
	#storageKey: string;
	#reload: () => void;
	#active: StoredOperation | null = null;
	#starting = false;
	#resuming = false;
	#canceling = false;
	#process: Process | null = null;
	#completed = false;
	#destroyed = false;
	#scope: StartScope | null = null;
	#draftRows: EditedRow[] = [];
	#processedItems = 0;
	#totalItems = 0;
	#processedEditedRows: Map<number, EditedRow['fields']> = new Map();
	#restoreFailureNotified = false;

	constructor(gridId: string, reload: () => void, dependencies: Dependencies = {})
	{
		this.#api = dependencies.api ?? productPropertyGridApi;
		this.#processClass = dependencies.processClass ?? null;
		this.#processState = dependencies.processState ?? null;
		this.#notify = dependencies.notify ?? ((options) => BX.UI.Notification.Center.notify(options));
		try
		{
			this.#storage = dependencies.storage ?? window.sessionStorage;
		}
		catch
		{
			this.#storage = undefined;
		}
		this.#storageKey = `crm.product-property-grid.${gridId}`;
		this.#reload = reload;
	}

	get activeToken(): string | null
	{
		return this.#active?.token ?? null;
	}

	get nextStepNo(): number | null
	{
		return this.#active?.stepNo ?? null;
	}

	destroy(): void
	{
		this.#destroyed = true;
		this.#closeProcess();
	}

	filterPreviouslySavedRows(scope: StartScope): StartScope
	{
		if (scope.mode !== 'editSelected' || this.#processedEditedRows.size === 0)
		{
			return scope;
		}

		return {
			mode: 'editSelected',
			rows: scope.rows.filter((row) => !this.#wasAlreadySaved(row)),
		};
	}

	persistDrafts(rows: EditedRow[], visibleIds: number[]): void
	{
		if (this.#scope?.mode !== 'editSelected' && this.#draftRows.length === 0)
		{
			return;
		}

		const visible = new Set(visibleIds);
		const edited = new Set(rows.map((row) => row.id));
		const drafts = new Map<number, EditedRow>(this.#draftRows
			.filter((row) => !this.#wasAlreadySaved(row) && (!visible.has(row.id) || edited.has(row.id)))
			.map((row): [number, EditedRow] => [row.id, row]));
		for (const row of rows)
		{
			if (!this.#wasAlreadySaved(row))
			{
				drafts.set(row.id, row);
			}
		}
		this.#draftRows = [...drafts.values()];
		this.#persist();
	}

	restoreDrafts(grid: DraftGrid | null): void
	{
		if (!grid)
		{
			return;
		}

		if (!this.#active && this.#draftRows.length === 0)
		{
			this.#restoreSavedOperation();
		}

		if (this.#draftRows.length === 0)
		{
			return;
		}

		const restored: Array<{ row: DraftRow, original: Record<string, unknown> }> = [];
		for (const draft of this.#draftRows)
		{
			if (this.#wasAlreadySaved(draft))
			{
				continue;
			}
			const row = grid.getRows().getById(draft.id);
			if (!row || row.isEdit())
			{
				continue;
			}
			const original = { ...row.getEditData() };
			row.setEditData({ ...original, ...draft.fields });
			row.select();
			restored.push({ row, original });
		}

		if (restored.length === 0)
		{
			return;
		}

		grid.adjustRows();
		const editButton = grid.getContainer().querySelector<HTMLButtonElement>('#grid_edit_button > button');
		editButton?.click();
		const editorOpened = restored.some(({ row }) => row.isEdit());
		for (const { row, original } of restored)
		{
			row.setEditData(original);
		}

		if (!editorOpened && !this.#restoreFailureNotified)
		{
			this.#restoreFailureNotified = true;
			this.#showError();
		}
		else if (editorOpened)
		{
			this.#restoreFailureNotified = false;
		}
	}

	async run(scope: StartScope): Promise<void>
	{
		if (this.#active || this.#starting || this.#resuming || this.#canceling || this.#destroyed)
		{
			return;
		}

		this.#starting = true;
		try
		{
			const started = await this.#api.start(scope);
			this.#scope = scope;
			this.#draftRows = scope.mode === 'editSelected' ? scope.rows : [];
			this.#processedItems = 0;
			this.#totalItems = started.totalItems;
			this.#completed = false;
			this.#save({ token: started.token, stepNo: started.nextStepNo });
			await this.#startProcess();
		}
		catch
		{
			this.#showError();
		}
		finally
		{
			this.#starting = false;
		}
	}

	async retry(): Promise<void>
	{
		if (!this.#active || this.#starting || this.#resuming || this.#canceling || this.#destroyed)
		{
			return;
		}

		this.#resuming = true;
		const active = this.#active;
		try
		{
			const result = await this.#api.retry(active.token);
			if (this.#active !== active || this.#canceling || this.#destroyed)
			{
				return;
			}
			this.#save({ token: active.token, stepNo: result.nextStepNo });
			await this.#startProcess();
		}
		catch
		{
			if (this.#active === active && !this.#canceling && !this.#destroyed)
			{
				this.#showError(true);
			}
		}
		finally
		{
			this.#resuming = false;
		}
	}

	async recover(): Promise<void>
	{
		if (this.#starting || this.#resuming || this.#canceling || this.#destroyed)
		{
			return;
		}

		const active = this.#active ?? this.#restoreSavedOperation();
		if (!active)
		{
			return;
		}

		this.#resuming = true;
		try
		{
			const status = await this.#api.status(active.token);
			if (this.#active !== active || this.#canceling || this.#destroyed)
			{
				return;
			}
			await this.#handleRecoveredStatus(active, status);
		}
		catch (error)
		{
			if (this.#active !== active || this.#canceling || this.#destroyed)
			{
				return;
			}

			if (this.#isLostSession(error))
			{
				// The old token cannot be resumed; inline editors keep their unsaved values.
				this.#clear(true);
				this.#closeProcess();
				this.#showError();
			}
			else
			{
				this.#showError(true);
			}
		}
		finally
		{
			this.#resuming = false;
		}
	}

	async #handleRecoveredStatus(active: StoredOperation, status: StatusResult): Promise<void>
	{
		this.#processedItems = status.processedItems;
		this.#totalItems = status.totalItems;
		this.#recordProcessedRows(status.processedItems);
		if (status.result === 'done' || status.result === 'cancelled')
		{
			this.#clear();
			this.#closeProcess();
			this.#reload();
		}
		else if (status.result === 'failed')
		{
			this.#save({ token: active.token, stepNo: status.nextStepNo });
			this.#showPartial(status.processedItems, status.totalItems, status.errors);
		}
		else
		{
			// A lost reply may have committed. Replay the last unacknowledged number.
			await this.#startProcess();
		}
	}

	#restoreSavedOperation(): StoredOperation | null
	{
		try
		{
			const saved = JSON.parse(this.#storage?.getItem(this.#storageKey) ?? 'null');
			if (Array.isArray(saved?.draftRows))
			{
				this.#draftRows = saved.draftRows;
			}

			if (Number.isSafeInteger(saved?.processedItems))
			{
				this.#processedItems = saved.processedItems;
			}

			if (Number.isSafeInteger(saved?.totalItems))
			{
				this.#totalItems = saved.totalItems;
			}

			if (Array.isArray(saved?.processedRows))
			{
				this.#processedEditedRows = new Map(saved.processedRows
					.filter((row: EditedRow) => Number.isSafeInteger(row?.id) && row.id > 0 && Type.isPlainObject(row.fields))
					.map((row: EditedRow) => [row.id, row.fields]));
			}

			if (saved?.scope?.mode === 'editSelected' || saved?.scope?.mode === 'deleteSelected'
				|| saved?.scope?.mode === 'deleteAll')
			{
				const scope = saved.scope as StartScope;
				this.#scope = scope;
				this.#recordProcessedRows(this.#processedItems);
			}

			if (Type.isStringFilled(saved?.token) && Number.isSafeInteger(saved?.stepNo))
			{
				this.#active = saved;

				return saved;
			}
		}
		catch
		{
			// Storage can be unavailable in restricted browser contexts.
		}

		return null;
	}

	async cancel(): Promise<void>
	{
		if (!this.#active || this.#canceling || this.#destroyed)
		{
			return;
		}

		this.#canceling = true;
		const active = this.#active;
		try
		{
			await this.#api.cancel(active.token);
			if (this.#active !== active)
			{
				return;
			}
			this.#clear(true);
			this.#closeProcess();
		}
		catch
		{
			this.#showError(true);
		}
		finally
		{
			this.#canceling = false;
		}
	}

	async #loadProcessDependencies(): Promise<void>
	{
		if (this.#processClass && this.#processState)
		{
			return;
		}

		this.#processDependenciesPromise ??= (Runtime.loadExtension('ui.stepprocessing') as unknown as Promise<{
			Process: new (options: never) => Process,
			ProcessState: typeof ProcessState,
		}>)
			.then((extension) => {
				this.#processClass ??= extension.Process;
				this.#processState ??= extension.ProcessState;
			})
			.catch((error: unknown) => {
				this.#processDependenciesPromise = null;
				throw error;
			});
		await this.#processDependenciesPromise;
	}

	async #startProcess(): Promise<void>
	{
		if (!this.#active || this.#destroyed)
		{
			return;
		}

		await this.#loadProcessDependencies();
		if (!this.#active || !this.#processClass || !this.#processState || this.#canceling || this.#destroyed)
		{
			return;
		}

		this.#closeProcess();
		const isDeletion = this.#scope?.mode === 'deleteSelected' || this.#scope?.mode === 'deleteAll';
		const summary = this.#message(isDeletion ? 'DELETE_PROCESS_SUMMARY' : 'COMPLETED');
		const processOptions = {
			controller,
			params: { token: this.#active.token, stepNo: this.#active.stepNo },
			queue: [{
				action: 'step',
				title: summary,
				progressBarTitle: this.#message(isDeletion ? 'DELETE_PROCESS_PROGRESS' : 'COMPLETED'),
				handlers: {
					RequestStart: (data: FormData) => {
						if (process === this.#process)
						{
							data.set('stepNo', String(this.#active?.stepNo ?? 0));
						}
					},
					StepCompleted: (status: string, result: StepResult) => {
						this.#onStepCompleted(status, result, process as Process);
					},
					RequestStop: () => {
						if (process === this.#process && !this.#canceling)
						{
							void this.cancel();
						}
					},
				},
			}],
			messages: {
				DialogTitle: this.#message(isDeletion ? 'DELETE_PROCESS_TITLE' : 'COMPLETED'),
				DialogSummary: summary,
			},
			handlers: {
				StateChanged: (state: string) => {
					if (process !== this.#process || this.#destroyed)
					{
						return;
					}

					if (state === this.#processState?.completed && this.#completed)
					{
						this.#closeProcess();
					}

					if (state === this.#processState?.error)
					{
						this.#showError(true);
					}
				},
				dialogClosed: () => {
					if (process === this.#process && process.getState() !== this.#processState?.running)
					{
						this.#process = null;
					}
				},
			},
			showButtons: { start: !isDeletion, stop: true, close: true },
		};
		const process = new this.#processClass(processOptions as never);
		this.#process = process;
		process.showDialog();
		if (isDeletion && this.#totalItems > 0)
		{
			process.getDialog().setProgressBar(
				this.#totalItems,
				this.#processedItems,
				this.#message('DELETE_PROCESS_PROGRESS'),
			);
		}
		process.start();
	}

	#onStepCompleted(status: string, result: StepResult, process: Process): void
	{
		if (process !== this.#process || this.#completed || this.#canceling || this.#destroyed)
		{
			return;
		}

		if (!this.#active || result.STATUS !== status || !Number.isSafeInteger(result.NEXT_STEP_NO))
		{
			this.#showError(true);

			return;
		}

		const stepNo = result.NEXT_STEP_NO;
		if (stepNo < this.#active.stepNo)
		{
			this.#showError(true);

			return;
		}

		this.#processedItems = result.PROCESSED_ITEMS;
		this.#totalItems = result.TOTAL_ITEMS;
		this.#recordProcessedRows(result.PROCESSED_ITEMS);
		this.#save({ token: this.#active.token, stepNo });
		process.setParam('stepNo', stepNo);

		if (status === 'COMPLETED' && result.result === 'done' && !this.#completed)
		{
			const isDeletion = this.#scope?.mode === 'deleteSelected' || this.#scope?.mode === 'deleteAll';
			this.#completed = true;
			this.#clear();
			this.#reload();
			if (!isDeletion)
			{
				this.#notify({ content: Text.encode(this.#message('SAVE_SUCCESS')) });
			}
		}
		else if (status === 'COMPLETED' && result.result === 'failed')
		{
			this.#showPartial(result.PROCESSED_ITEMS, result.TOTAL_ITEMS, result.errors, result.SUMMARY);
		}
	}

	#closeProcess(): void
	{
		const process = this.#process;
		this.#process = null;
		process?.stop();
		process?.closeDialog();
	}

	#showPartial(processed: number, total: number, errors: StepResult['errors'], summary?: string): void
	{
		const fallback = this.#message('PARTIAL_RESULT', {
			'#PROCESSED#': formatCount(processed),
			'#TOTAL#': formatCount(total),
		});
		const lines = [summary || Text.encode(fallback)];
		for (const error of errors ?? [])
		{
			lines.push(Text.encode(this.#message('ROW_ERROR', {
				'#ID#': String(error.id),
				'#MESSAGE#': error.message,
			})));
		}

		if (this.#scope?.mode === 'editSelected')
		{
			this.#reload();
		}

		this.#notify({
			content: lines.join('<br>'),
			autoHide: false,
			actions: [{
				id: 'retry',
				title: this.#message('RETRY'),
				events: {
					click: () => {
						void this.retry();
					},
				},
			}, {
				id: 'cancel',
				title: this.#message('CANCEL'),
				events: {
					click: () => {
						void this.cancel();
					},
				},
			}],
		});
	}

	#showError(recoverable = false): void
	{
		this.#notify({
			content: Text.encode(this.#message('NETWORK_ERROR')),
			autoHide: !recoverable,
			actions: recoverable ? [{
				id: 'retry',
				title: this.#message('RETRY'),
				events: {
					click: () => {
						void this.recover();
					},
				},
			}] : [],
		});
	}

	#message(suffix: string, replacements?: Record<string, string>): string
	{
		return Loc.getMessage(`CRM_PRODUCT_PROPERTY_GRID_${suffix}`, replacements) ?? '';
	}

	#isLostSession(error: unknown): boolean
	{
		if (!Type.isPlainObject(error) || !Array.isArray(error.errors))
		{
			return false;
		}

		return error.errors.some((item: unknown) => (
			Type.isPlainObject(item)
			&& Type.isString(item.code)
			&& ['CRM_PRODUCT_PROPERTY_GRID_INVALID_REQUEST', 'invalid_authentication'].includes(item.code)
		));
	}

	#recordProcessedRows(processedItems: number): void
	{
		if (this.#scope?.mode !== 'editSelected')
		{
			return;
		}

		for (const row of this.#scope.rows.slice(0, processedItems))
		{
			this.#processedEditedRows.set(row.id, row.fields);
		}
	}

	#wasAlreadySaved(row: EditedRow): boolean
	{
		const savedFields = this.#processedEditedRows.get(row.id);
		if (!savedFields)
		{
			return false;
		}

		const fields = Object.entries(row.fields);

		return fields.length === Object.keys(savedFields).length
			&& fields.every(([name, value]) => String(value) === String(savedFields[name as keyof typeof savedFields]));
	}

	#save(operation: StoredOperation): void
	{
		this.#active = operation;
		this.#persist();
	}

	#persist(): void
	{
		try
		{
			this.#storage?.setItem(this.#storageKey, JSON.stringify({
				...this.#active,
				scope: this.#scope,
				draftRows: this.#draftRows,
				processedItems: this.#processedItems,
				totalItems: this.#totalItems,
				processedRows: [...this.#processedEditedRows].map(([id, fields]) => ({ id, fields })),
			}));
		}
		catch
		{
			// Restricted browser contexts may block session storage.
		}
	}

	#clear(keepDrafts = false): void
	{
		this.#active = null;
		this.#scope = null;
		if (keepDrafts)
		{
			this.#persist();

			return;
		}
		this.#draftRows = [];
		this.#processedItems = 0;
		this.#totalItems = 0;
		this.#processedEditedRows.clear();
		try
		{
			this.#storage?.removeItem(this.#storageKey);
		}
		catch
		{
			// Restricted browser contexts may block session storage.
		}
	}
}
