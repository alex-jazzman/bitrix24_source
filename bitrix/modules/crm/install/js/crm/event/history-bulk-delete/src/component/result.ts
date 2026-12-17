import { Dom, Runtime, Tag } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';

import { type Progress } from '../const/types';
import { type OperationSnapshot } from '../model/operation';
import { message } from './confirmation';

type ProcessManager = {
	stop(): void;
	getState(): number;
	getProcessedItemCount(): number;
	getTotalItemCount(): number;
};

type ProcessPanelInstance = {
	layout(): void;
	onManagerStateChange(): void;
	clearLayout(): void;
	setManager(manager: ProcessManager | null): void;
};

type SummaryPanelInstance = {
	layout(): void;
	clearLayout(): void;
};

type AutorunUi = {
	ProcessPanel: new(id: string, settings: Record<string, unknown>) => ProcessPanelInstance;
	ProcessState: { running: number };
	SummaryPanel: { create(id: string, settings: Record<string, unknown>): SummaryPanelInstance };
};

const REASON_KEYS: Record<string, string> = {
	NO_LONGER_VISIBLE: 'CRM_EVENT_BULK_REASON_NO_LONGER_VISIBLE',
	ALREADY_REMOVED: 'CRM_EVENT_BULK_REASON_ALREADY_REMOVED',
	DELETE_DENIED: 'CRM_EVENT_BULK_REASON_DELETE_DENIED',
	DELETE_FAILED: 'CRM_EVENT_BULK_REASON_DELETE_FAILED',
};

export class Result
{
	#container: HTMLElement;
	#processPanel: ProcessPanelInstance | null = null;
	#summaryPanel: SummaryPanelInstance | null = null;
	#fullSuccess: boolean = false;
	#revision: number = 0;

	constructor(container: HTMLElement)
	{
		this.#container = container;
		this.#container.dataset.testid = 'crm-history-bulk-delete-panel';
		this.#container.setAttribute('role', 'group');
		this.#container.setAttribute('aria-label', message('CRM_EVENT_BULK_PANEL_ARIA'));
	}

	async render(snapshot: OperationSnapshot, onRetry?: () => void, onCancel?: () => void): Promise<void>
	{
		const revision = ++this.#revision;
		if (snapshot.state === 'running')
		{
			await this.#showProgress(snapshot.scope?.count ?? 0, snapshot.progress, revision, onCancel);

			return;
		}

		if (snapshot.state === 'completed' || snapshot.state === 'failed' || snapshot.state === 'cancelled')
		{
			await this.#showResult(snapshot, onRetry, revision);
		}
	}

	getContainer(): HTMLElement
	{
		return this.#container;
	}

	isFullSuccess(): boolean
	{
		return this.#fullSuccess;
	}

	hide(): void
	{
		this.#revision++;
		this.#clearPanels();
		Dom.clean(this.#container);
		this.#container.hidden = true;
	}

	destroy(): void
	{
		this.hide();
	}

	async #showProgress(
		total: number,
		progress: Progress | null,
		revision: number,
		onCancel: (() => void) | undefined,
	): Promise<void>
	{
		const { ProcessPanel, ProcessState } = await this.#loadAutorunUi();
		if (revision !== this.#revision)
		{
			return;
		}
		this.#container.hidden = false;
		this.#fullSuccess = false;

		const manager: ProcessManager = {
			stop: () => {
				const cancel = this.#container.querySelector<HTMLElement>('.crm-view-progress-link');
				if (cancel?.getAttribute('aria-disabled') === 'true')
				{
					return;
				}
				cancel?.setAttribute('aria-disabled', 'true');
				onCancel?.();
			},
			getState: () => ProcessState.running,
			getProcessedItemCount: () => progress?.processed ?? 0,
			getTotalItemCount: () => total,
		};
		if (this.#processPanel)
		{
			this.#processPanel.setManager(manager);
		}
		else
		{
			this.#clearPanels();
			Dom.clean(this.#container);
			this.#processPanel = new ProcessPanel(`${this.#container.id}-process`, {
				container: this.#container,
				manager,
				title: message('CRM_EVENT_BULK_PANEL_TITLE'),
				stateTemplate: message('CRM_EVENT_BULK_PANEL_STATE'),
				enableCancellation: Boolean(onCancel),
			});
			this.#processPanel.layout();
			const state = this.#container.querySelector<HTMLElement>('.crm-view-progress-steps');
			if (state)
			{
				Dom.remove(state);
			}
			const cancel = this.#container.querySelector<HTMLElement>('.crm-view-progress-link');
			if (cancel)
			{
				cancel.dataset.testid = 'crm-history-bulk-delete-cancel';
				cancel.textContent = message('CRM_EVENT_BULK_CANCEL');
			}
			const live = Tag.render`
				<span class="crm-history-bulk-delete-live" aria-live="polite" aria-atomic="true"
					data-testid="crm-history-bulk-delete-status"></span>
			`;
			const info = this.#container.querySelector<HTMLElement>('.crm-view-progress-info');
			info?.append(document.createTextNode(' '));
			Dom.append(live, info);
		}
		this.#processPanel.onManagerStateChange();

		const live = this.#container.querySelector<HTMLElement>('.crm-history-bulk-delete-live');
		if (live)
		{
			live.textContent = this.#formatCounters('CRM_EVENT_BULK_PROGRESS_ARIA', progress, total);
		}
	}

	async #showResult(
		snapshot: OperationSnapshot,
		onRetry: (() => void) | undefined,
		revision: number,
	): Promise<void>
	{
		const { SummaryPanel } = await this.#loadAutorunUi();
		if (revision !== this.#revision)
		{
			return;
		}
		this.#clearPanels();
		Dom.clean(this.#container);
		this.#container.hidden = false;

		const progress = snapshot.progress ?? this.#emptyProgress();
		const hasExactCounters = progress.uncertain !== true;
		this.#fullSuccess = snapshot.state === 'completed' && progress.done && !progress.uncertain
			&& progress.skipped === 0 && progress.failed === 0
		;
		this.#summaryPanel = SummaryPanel.create(`${this.#container.id}-summary`, {
			container: this.#container,
			data: {
				succeededCount: hasExactCounters ? progress.deleted : 0,
				failedCount: hasExactCounters ? progress.failed : 0,
				errors: [],
			},
			messages: {
				summaryCaption: message(
					snapshot.state === 'cancelled' ? 'CRM_EVENT_BULK_CANCELLED' : (
						this.#fullSuccess ? 'CRM_EVENT_BULK_SUMMARY_CAPTION' : 'CRM_EVENT_BULK_PARTIAL'
					),
				),
				summarySucceeded: message('CRM_EVENT_BULK_SUMMARY_SUCCEEDED'),
				summaryFailed: message('CRM_EVENT_BULK_SUMMARY_FAILED'),
			},
			numberSubstitution: '#number#',
			displayTimeout: 0,
		});
		this.#summaryPanel.layout();

		const info = this.#container.querySelector<HTMLElement>('.crm-view-progress-info');
		if (!info)
		{
			return;
		}

		info.setAttribute('aria-live', 'polite');
		info.setAttribute('aria-atomic', 'true');
		info.dataset.testid = 'crm-history-bulk-delete-status';
		info.dataset.outcome = snapshot.state === 'cancelled' ? 'cancelled' : (this.#fullSuccess ? 'success' : 'partial');
		if (hasExactCounters)
		{
			this.#decorateSummary(info, progress, snapshot.state === 'cancelled');
		}
		this.#appendStatusError(info, snapshot, progress);
		await this.#appendRetry(info, snapshot, onRetry, revision);
	}

	#decorateSummary(info: HTMLElement, progress: Progress, cancelled: boolean): void
	{
		const summaryCounters = [...info.querySelectorAll<HTMLElement>(
			'.crm-view-progress-text, .crm-view-progress-text-button',
		)];
		let summaryIndex = 0;
		if (progress.deleted > 0)
		{
			summaryCounters[summaryIndex++].dataset.testid = 'crm-history-bulk-delete-deleted';
		}
		else
		{
			this.#appendCounter(info, 'crm-history-bulk-delete-deleted', 'CRM_EVENT_BULK_SUMMARY_SUCCEEDED', {
				'#number#': '0',
			});
		}

		if (progress.failed > 0)
		{
			summaryCounters[summaryIndex++].dataset.testid = 'crm-history-bulk-delete-failed';
		}
		else
		{
			this.#appendCounter(info, 'crm-history-bulk-delete-failed', 'CRM_EVENT_BULK_SUMMARY_FAILED', {
				'#number#': '0',
			});
		}
		this.#appendCounter(info, 'crm-history-bulk-delete-skipped', 'CRM_EVENT_BULK_SUMMARY_SKIPPED', {
			'#SKIPPED#': String(progress.skipped),
		});
		for (const reason of progress.reasons)
		{
			const key = REASON_KEYS[reason.code];
			if (key)
			{
				this.#appendCounter(
					info,
					`crm-history-bulk-delete-reason-${reason.code.toLowerCase().replaceAll('_', '-')}`,
					key,
					{ '#COUNT#': String(reason.count) },
				);
			}
		}

		if (cancelled)
		{
			this.#appendCounter(info, 'crm-history-bulk-delete-processed', 'CRM_EVENT_BULK_SUMMARY_PROCESSED', {
				'#PROCESSED#': String(progress.processed),
			});
		}
	}

	#appendStatusError(info: HTMLElement, snapshot: OperationSnapshot, progress: Progress): void
	{
		if (snapshot.errorCode || progress.uncertain)
		{
			const error = Tag.render`<span class="crm-view-progress-text"></span>`;
			error.textContent = message(snapshot.state === 'cancelled' && progress.uncertain
				? 'CRM_EVENT_BULK_UNCERTAIN'
				: this.#errorMessageKey(snapshot.errorCode, progress.uncertain === true))
			;
			Dom.append(error, info);
		}
	}

	#errorMessageKey(errorCode: string | null, uncertain: boolean): string
	{
		if (errorCode === 'NETWORK_ERROR')
		{
			return 'CRM_EVENT_BULK_NETWORK_ERROR';
		}

		if (errorCode === 'CONTEXT_EXPIRED' || errorCode === 'INVALID_CONTEXT')
		{
			return 'CRM_EVENT_BULK_EXPIRED';
		}

		if (errorCode === 'EMPTY_SELECTION')
		{
			return 'CRM_EVENT_BULK_EMPTY';
		}

		return uncertain ? 'CRM_EVENT_BULK_UNCERTAIN' : 'CRM_EVENT_BULK_ERROR';
	}

	async #appendRetry(
		info: HTMLElement,
		snapshot: OperationSnapshot,
		onRetry: (() => void) | undefined,
		revision: number,
	): Promise<void>
	{
		if (snapshot.errorCode !== 'NETWORK_ERROR' || !snapshot.canRetry || !onRetry)
		{
			return;
		}

		if (revision !== this.#revision)
		{
			return;
		}
		const button = new Button({
			text: message('CRM_EVENT_BULK_RETRY'),
			useAirDesign: true,
			collapsedIcon: '',
			style: AirButtonStyle.OUTLINE,
			size: ButtonSize.MEDIUM,
			onclick: () => {
				onRetry();

				return true;
			},
		});
		Dom.append(button.getContainer(), info);
	}

	#appendCounter(
		container: HTMLElement,
		testId: string,
		key: string,
		replacements: Record<string, string>,
	): void
	{
		const node = Tag.render`<span class="crm-view-progress-text"></span>`;
		node.dataset.testid = testId;
		node.textContent = message(key, replacements);
		Dom.append(node, container);
	}

	#clearPanels(): void
	{
		this.#processPanel?.clearLayout();
		this.#processPanel?.setManager(null);
		this.#processPanel = null;
		this.#summaryPanel?.clearLayout();
		this.#summaryPanel = null;
	}

	#emptyProgress(): Progress
	{
		return {
			operationRef: '',
			state: 'failed',
			done: true,
			processed: 0,
			deleted: 0,
			skipped: 0,
			failed: 0,
			reasons: [],
		};
	}

	#formatCounters(key: string, progress: Progress | null, total: number): string
	{
		return message(key, {
			'#PROCESSED#': String(progress?.processed ?? 0),
			'#TOTAL#': String(total),
			'#DELETED#': String(progress?.deleted ?? 0),
			'#SKIPPED#': String(progress?.skipped ?? 0),
			'#FAILED#': String(progress?.failed ?? 0),
		});
	}

	async #loadAutorunUi(): Promise<AutorunUi>
	{
		return await Runtime.loadExtension('crm.autorun') as unknown as AutorunUi;
	}
}
