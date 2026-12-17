import { ajax, Loc, Text, Type } from 'main.core';
import {
	Process,
	ProcessCallback,
	ProcessState,
} from 'ui.stepprocessing';

const CONTROLLER = 'crm.v2.RequisitePreset.Batch';
const MAX_VISIBLE_ERRORS = 100;

type BatchOperation = 'edit' | 'delete';
type BatchScope = 'selected' | 'all';
type BatchFields = Record<number, Record<string, string | number>>;

export type BatchStartOptions = {
	operation: BatchOperation,
	scope: BatchScope,
	ids: number[],
	fields?: BatchFields,
};

type BatchError = {
	id?: number,
	code?: string,
	message?: string,
};

type BatchResult = {
	STATUS?: 'PROGRESS' | 'COMPLETED',
	STEP?: number | null,
	NEXT_STEP?: number,
	PROCESSED_ITEMS?: number,
	TOTAL_ITEMS?: number,
	SUCCEEDED_ITEMS?: number,
	FAILED_ITEMS?: number,
	ERRORS?: BatchError[],
	SUMMARY?: string,
	FINALIZE?: boolean,
	CANCELED?: boolean,
	ABORTED?: boolean,
};

type BatchProcessOptions = {
	id: string,
	onReload: () => void,
	onNotify: (message: string) => void,
};

type ProcessDialog = {
	show: () => ProcessDialog,
	close: () => ProcessDialog,
	setHandler: (type: string, handler: () => void) => ProcessDialog,
	setMessage: (name: string, message: string) => ProcessDialog,
	lockButton: (name: string, lock: boolean, wait?: boolean) => ProcessDialog,
	setSummary: (summary: string, isHtml?: boolean) => ProcessDialog,
	setErrors: (errors: string[], isHtml?: boolean) => ProcessDialog,
};

type PublicProcess = {
	isRequestRunning: boolean,
	queue: Array<{ title?: string, progressBarTitle?: string, handlers?: Record<string, (...args: any[]) => void> }>,
	start(...args: any[]): any,
	startRequest(): Promise<unknown> | null,
	destroy(): any,
	finalizeRequest(): Promise<unknown> | null,
	setHandler: (type: string, handler: (...args: any[]) => void) => PublicProcess,
	getDialog(): ProcessDialog,
	getState: () => string,
	setState: (state: string, result?: BatchResult) => PublicProcess,
	setParams: (params: Record<string, unknown>) => PublicProcess,
	getParam: (key: string) => any,
	getAction: () => string,
};

const PublicProcessClass = Process as unknown as new(options: Record<string, unknown>) => PublicProcess;

export class PresetBatchProcess extends PublicProcessClass
{
	#onReload: () => void;
	#onNotify: (message: string) => void;
	#stopRequested = false;
	#disposed = false;
	#requestPromise: Promise<unknown> | null = null;
	#cancelPromise: Promise<void> | null = null;
	#finalizePromise: Promise<void> | null = null;
	#destroyPromise: Promise<void> | null = null;
	#token: string | null = null;
	#cancelingAction: string | null = null;
	#lastResult: BatchResult | null = null;
	#handledSteps = new Set<string>();
	#errors: BatchError[] = [];
	#reloaded = false;
	#awaitingFinalize = false;

	constructor(options: BatchProcessOptions)
	{
		super({
			id: options.id,
			controller: CONTROLLER,
			method: 'POST',
			showButtons: { start: false, stop: true, close: true },
			queue: [{
				action: 'prepare',
				title: '',
				progressBarTitle: '',
			}],
		});

		this.#onReload = options.onReload;
		this.#onNotify = options.onNotify;
		this.queue[0].handlers = {
			[ProcessCallback.StepCompleted]: (_status: string, result: BatchResult) => {
				this.#handleStep(result);
			},
		};
		this.setHandler(ProcessCallback.StateChanged, (state: string, result: BatchResult) => {
			this.#handleState(state, result);
		});
		this.setHandler(ProcessCallback.RequestFinalize, () => {
			this.#requestFinalize();
		});
		this.getDialog().setHandler('stop', () => this.cancel());
	}

	start(options: BatchStartOptions): this
	{
		if (this.#disposed)
		{
			return this;
		}

		if (this.isRequestRunning || this.getState() === ProcessState.running || this.#awaitingFinalize)
		{
			this.getDialog().show();

			return this;
		}

		if (this.getState() === ProcessState.error)
		{
			this.setState(ProcessState.intermediate);
		}

		this.#reset();
		const isEdit = options.operation === 'edit';
		const title = Loc.getMessage(isEdit
			? 'CRM_REQUISITE_PRESET_LIST_BATCH_EDIT_TITLE'
			: 'CRM_REQUISITE_PRESET_LIST_BATCH_DELETE_TITLE') ?? '';
		const progress = Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_PROGRESS') ?? '';
		this.getDialog().setMessage('title', title);
		this.getDialog().setMessage('summary', title);
		this.queue[0].title = title;
		this.queue[0].progressBarTitle = progress;
		this.setParams({
			operation: options.operation,
			scope: options.scope,
			ids: options.ids,
			...(options.operation === 'edit' ? { fieldsJson: JSON.stringify(options.fields ?? {}) } : {}),
		});
		this.getDialog().show();
		super.start();

		return this;
	}

	startRequest(): Promise<unknown> | null
	{
		if (this.#stopRequested || this.#disposed)
		{
			return null;
		}

		this.#cancelingAction = this.getAction();
		const request = super.startRequest();
		if (request)
		{
			this.#requestPromise = request;
		}

		return request;
	}

	cancel(): Promise<void>
	{
		if (this.#cancelPromise)
		{
			return this.#cancelPromise;
		}

		this.#stopRequested = true;
		this.#token ??= this.getParam('PROCESS_TOKEN');
		this.#cancelingAction ??= this.getAction();
		this.getDialog().lockButton('start', true).lockButton('stop', true, true);
		this.#cancelPromise = this.#cancelAfterRequest();

		return this.#cancelPromise;
	}

	destroy(): Promise<void>
	{
		if (this.#destroyPromise)
		{
			return this.#destroyPromise;
		}

		this.#disposed = true;
		this.#stopRequested = true;
		this.#destroyPromise = this.#destroyAfterCancel();

		return this.#destroyPromise;
	}

	#reset(): void
	{
		this.#stopRequested = false;
		this.#requestPromise = null;
		this.#cancelPromise = null;
		this.#finalizePromise = null;
		this.#token = null;
		this.#cancelingAction = null;
		this.#lastResult = null;
		this.#handledSteps.clear();
		this.#errors = [];
		this.#reloaded = false;
		this.#awaitingFinalize = false;
	}

	#handleStep(result: BatchResult): void
	{
		this.#lastResult = result;
		this.#awaitingFinalize ||= result.FINALIZE === true;
		this.#token = this.getParam('PROCESS_TOKEN');
		this.#cancelingAction = this.getAction();

		const stepKey = result.STEP === null ? 'prepare' : String(result.STEP);
		if (!this.#handledSteps.has(stepKey))
		{
			this.#handledSteps.add(stepKey);
			for (const error of result.ERRORS ?? [])
			{
				if (this.#errors.length < MAX_VISIBLE_ERRORS)
				{
					this.#errors.push(error);
				}
			}
		}

		if (Type.isNumber(result.NEXT_STEP) && this.#token)
		{
			this.setParams({ PROCESS_TOKEN: this.#token, step: result.NEXT_STEP });
		}
	}

	#handleState(state: string, result: BatchResult): void
	{
		if (this.#stopRequested)
		{
			return;
		}

		if (state === ProcessState.completed)
		{
			this.#showResult(result);
			this.#reloadOnce();
		}
		else if (state === ProcessState.error)
		{
			this.#reloadOnce();
		}
	}

	async #cancelAfterRequest(): Promise<void>
	{
		try
		{
			await this.#settle(this.#requestPromise);
			if (!this.#token)
			{
				this.getDialog().close();

				return;
			}

			if (this.#lastResult?.STATUS !== 'COMPLETED')
			{
				const response = await ajax.runAction(`${CONTROLLER}.cancel`, {
					data: {
						PROCESS_TOKEN: this.#token,
						...(this.#cancelingAction ? { cancelingAction: this.#cancelingAction } : {}),
					},
					method: 'POST',
				});
				this.#handleStep(response.data as BatchResult);
			}

			if (!this.#disposed)
			{
				this.#showResult(this.#lastResult ?? {});
				this.setState(ProcessState.completed, this.#lastResult ?? {});
				this.#reloadOnce();
			}
			this.finalizeRequest();
		}
		catch
		{
			if (!this.#disposed)
			{
				this.getDialog().setSummary(
					this.#summaryHtml(
						Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_CANCEL_UNCONFIRMED') ?? '',
					),
					true,
				);
				this.setState(ProcessState.error);
				this.#reloadOnce();
			}
		}
	}

	#requestFinalize(): void
	{
		if (this.#finalizePromise || !this.#token)
		{
			return;
		}

		this.#finalizePromise = (async () => {
			try
			{
				if (this.#cancelPromise)
				{
					await this.#settle(this.#cancelPromise);
				}
				await ajax.runAction(`${CONTROLLER}.finalize`, {
					data: { PROCESS_TOKEN: this.#token },
					method: 'POST',
				});
			}
			catch
			{
				if (!this.#disposed)
				{
					this.#onNotify(Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_FINALIZE_ERROR') ?? '');
				}
			}
			finally
			{
				this.#awaitingFinalize = false;
			}
		})();
	}

	#showResult(result: BatchResult): void
	{
		const processed = result.PROCESSED_ITEMS ?? 0;
		const succeeded = result.SUCCEEDED_ITEMS ?? 0;
		const failed = result.FAILED_ITEMS ?? 0;
		const state = result.CANCELED
			? (Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_CANCELED') ?? '')
			: (result.ABORTED ? (Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_ABORTED') ?? '') : '');
		const summary = Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_SUMMARY', {
			'#STATE#': state,
			'#PROCESSED#': String(processed),
			'#SUCCEEDED#': String(succeeded),
			'#FAILED#': String(failed),
		}) ?? result.SUMMARY ?? '';
		if (this.#errors.length > 0)
		{
			const errors = this.#errors.map((error) => {
				const id = Type.isNumber(error.id) ? `#${error.id}: ` : '';

				return Text.encode(`${id}${error.message ?? error.code ?? ''}`);
			});
			if (failed > this.#errors.length)
			{
				errors.push(Text.encode(Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_ERRORS_TRUNCATED', {
					'#VISIBLE#': String(this.#errors.length),
					'#TOTAL#': String(failed),
				}) ?? ''));
			}
			this.getDialog().setErrors([
				`<div data-testid="crm-requisite-presets-batch-errors">${errors.join('<br>')}</div>`,
			], true);
		}

		this.getDialog().setSummary(
			this.#summaryHtml(summary),
			true,
		);
	}

	#summaryHtml(summary: string): string
	{
		return `<span data-testid="crm-requisite-presets-batch-summary">${Text.encode(summary)}</span>`;
	}

	#reloadOnce(): void
	{
		if (!this.#reloaded && !this.#disposed)
		{
			this.#reloaded = true;
			this.#onReload();
		}
	}

	async #destroyAfterCancel(): Promise<void>
	{
		await this.#settle(this.cancel());
		await this.#settle(this.#finalizePromise);
		super.destroy();
	}

	async #settle(promise: Promise<unknown> | null): Promise<void>
	{
		try
		{
			await promise;
		}
		catch
		{
			// The caller decides how an unknown transport result is presented.
		}
	}
}
