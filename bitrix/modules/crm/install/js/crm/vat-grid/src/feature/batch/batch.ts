import { Tag, Text, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { AirButtonStyle, Button, ButtonSize, CancelButton, type ButtonOptions } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { Process, ProcessState } from 'ui.stepprocessing';

import { VatGridApi } from '../../infrastructure/service/vat-grid-api';
import { type InlineFields } from '../inline-save/inline-save';

type BatchKind = 'edit' | 'delete';
type BatchScope = 'selected' | 'all';
type BatchResult = {
	STATUS?: string,
	SUMMARY?: string,
	SUCCESSFUL_ITEMS?: number,
	FAILED_ITEMS?: number,
	FORMATTED_SUCCESSFUL_ITEMS?: string,
	FORMATTED_FAILED_ITEMS?: string,
	ITEM_ERRORS?: Array<{ id: number, message: string }>,
	nextStepNo?: number,
};
type BatchProcess = {
	currentStep: number,
	setParam(name: string, value: unknown): BatchProcess,
	getParams(): Record<string, unknown>,
	getDialog(): { setError(message: string, isHtml?: boolean): void, setSummary(message: string): void },
	showDialog(): BatchProcess,
	start(): BatchProcess,
	stop(): BatchProcess,
	getState(): string,
};

export class Batch
{
	#gridId: string;
	#text: Record<string, string>;
	#onFinish: () => void;
	#process: BatchProcess | null = null;
	#confirmation: Dialog | null = null;
	#token: string = '';
	#nextStepNo: number = 0;
	#finished: boolean = false;
	#lastResult: BatchResult = {};
	#cancelRequested: boolean = false;
	#destroyed: boolean = false;
	#dialogClosed: boolean = false;
	#prepared: boolean = false;

	constructor(gridId: string, text: Record<string, string>, onFinish: () => void)
	{
		this.#gridId = gridId;
		this.#text = text;
		this.#onFinish = onFinish;
	}

	confirmDelete(scope: BatchScope, ids: number[]): void
	{
		if (this.#process || this.#confirmation || (scope === 'selected' && ids.length === 0))
		{
			return;
		}

		const dialog = new Dialog({
			title: this.#text.batchDeleteTitle,
			content: Tag.render`<div>${Text.encode(
				scope === 'all' ? this.#text.batchDeleteAllQuestion : this.#text.batchDeleteQuestion,
			)}</div>`,
			hasOverlay: true,
			hasCloseButton: true,
			closeByEsc: true,
			closeByClickOutside: true,
			events: {
				onShow: () => {},
				onAfterShow: () => {},
				onHide: () => {
					this.#confirmation = null;
				},
				onAfterHide: () => {},
			},
			centerButtons: [
				new Button({
					text: this.#text.delete,
					size: ButtonSize.LARGE,
					style: AirButtonStyle.FILLED,
					useAirDesign: true,
					onclick: () => {
						dialog.hide();
						this.#confirmation = null;
						this.#start('delete', scope, ids);

						return {};
					},
				} as unknown as ButtonOptions),
				new CancelButton({
					text: this.#text.cancel,
					size: ButtonSize.LARGE,
					style: AirButtonStyle.OUTLINE,
					useAirDesign: true,
					onclick: () => {
						dialog.hide();
						this.#confirmation = null;

						return {};
					},
				} as unknown as ButtonOptions),
			],
		});
		this.#confirmation = dialog;
		dialog.show();
	}

	startEdit(ids: number[], fields: InlineFields): boolean
	{
		if (this.#process || ids.length === 0)
		{
			return false;
		}

		this.#start('edit', 'selected', ids, fields);

		return true;
	}

	destroy(): void
	{
		this.#destroyed = true;
		this.#confirmation?.hide();
		this.#confirmation = null;
		const process = this.#process;
		if (process?.getState() === ProcessState.running)
		{
			process.stop();
		}
	}

	#start(kind: BatchKind, scope: BatchScope, ids: number[], fields?: InlineFields): void
	{
		this.#token = Text.getRandom(32);
		this.#nextStepNo = 0;
		this.#finished = false;
		this.#lastResult = {};
		this.#cancelRequested = false;
		this.#dialogClosed = false;
		this.#prepared = false;

		const params: Record<string, unknown> = {
			gridId: this.#gridId,
			PROCESS_TOKEN: this.#token,
			kind,
			scope,
			stepNo: 0,
		};
		if (scope === 'selected')
		{
			params.ids = ids;
		}

		if (kind === 'edit')
		{
			params.FIELDS = fields;
		}

		const options = {
			id: `crm_vat_grid_${Text.getRandom()}`,
			controller: VatGridApi.controller,
			method: 'POST',
			params,
			messages: {
				DialogTitle: kind === 'edit' ? this.#text.batchEditTitle : this.#text.batchDeleteProcessTitle,
				DialogSummary: this.#text.batchPreparing,
			},
			showButtons: { start: false, stop: true, close: true },
			queue: [{
				action: 'prepare',
				title: this.#text.batchPreparing,
				progressBarTitle: this.#text.batchProgress,
				method: 'POST',
				handlers: {
					RequestStart: this.#requestStart,
					StepCompleted: this.#stepCompleted,
				},
			}],
			handlers: {
				StateChanged: this.#stateChanged,
				dialogClosed: () => {
					this.#dialogClosed = true;
					if (process.getState() === ProcessState.running)
					{
						process.stop();

						return;
					}

					if (process.getState() === ProcessState.canceling)
					{
						return;
					}

					if (this.#process === process)
					{
						this.#process = null;
					}
				},
			},
		};
		const ProcessClass = Process as unknown as new (options: Record<string, unknown>) => BatchProcess;
		const process = new ProcessClass(options);
		this.#process = process;
		const stockStop = process.stop.bind(process);
		process.stop = (): BatchProcess => {
			if (process.getState() === ProcessState.running)
			{
				this.#cancelRequested = true;
				this.#clearPrepareParams(process);
				process.setParam('PROCESS_TOKEN', this.#token);
				process.setParam('stepNo', this.#nextStepNo);
				const currentStep = process.currentStep;
				stockStop();
				// Core reads queue[currentStep] while handling cancel, although stop() sets it to -1.
				process.currentStep = currentStep;
			}

			return process;
		};
		process.showDialog();
		process.start();
	}

	#requestStart = (formData: FormData): void => {
		formData.set('PROCESS_TOKEN', this.#token);
		formData.set('stepNo', String(this.#nextStepNo));
		this.#process?.setParam('PROCESS_TOKEN', this.#token);
		this.#process?.setParam('stepNo', this.#nextStepNo);
	};

	#stepCompleted = (_status: string, result: BatchResult): void => {
		this.#lastResult = result;
		if (!this.#prepared)
		{
			this.#prepared = true;
			if (this.#process)
			{
				this.#clearPrepareParams(this.#process);
			}
		}

		if (Number.isSafeInteger(result.nextStepNo) && (result.nextStepNo as number) > 0)
		{
			this.#nextStepNo = result.nextStepNo as number;
			this.#process?.setParam('stepNo', this.#nextStepNo);
		}
	};

	#clearPrepareParams(process: BatchProcess): void
	{
		const params = process.getParams();
		delete params.ids;
		delete params.FIELDS;
		delete params.kind;
		delete params.scope;
	}

	#stateChanged = (state: string, result: BatchResult = {}): void => {
		if (state === ProcessState.completed || state === ProcessState.stopped || state === ProcessState.error)
		{
			if (state === ProcessState.completed && !this.#dialogClosed && !this.#destroyed)
			{
				this.#showResult(this.#lastResult.STATUS ? this.#lastResult : result);
			}

			if (!this.#finished && !this.#destroyed)
			{
				this.#finished = true;
				this.#onFinish();
			}

			if (this.#dialogClosed && this.#process)
			{
				this.#process = null;
			}
		}
	};

	#showResult(result: BatchResult): void
	{
		const formatter = new Intl.NumberFormat(document.documentElement.lang || undefined);
		const counts = this.#text.batchResult
			.replace('#SUCCESSFUL_ITEMS#', result.FORMATTED_SUCCESSFUL_ITEMS
				?? formatter.format(result.SUCCESSFUL_ITEMS ?? 0))
			.replace('#FAILED_ITEMS#', result.FORMATTED_FAILED_ITEMS
				?? formatter.format(result.FAILED_ITEMS ?? 0))
		;
		const summary = this.#cancelRequested && Type.isString(result.SUMMARY)
			? result.SUMMARY
			: counts
		;
		const errors = Array.isArray(result.ITEM_ERRORS) ? result.ITEM_ERRORS.slice(0, 10) : [];
		if (errors.length > 0)
		{
			const lines = errors.map(({ id, message }) => Text.encode(`${id}: ${message}`));
			this.#process?.getDialog().setError(`${Text.encode(summary)}<br>${lines.join('<br>')}`, true);
			LiveAnnouncer.announce(`${summary}. ${errors[0].id}: ${errors[0].message}`, 'assertive');
		}
		else
		{
			this.#process?.getDialog().setSummary(summary);
			LiveAnnouncer.announce(summary);
		}
	}
}
