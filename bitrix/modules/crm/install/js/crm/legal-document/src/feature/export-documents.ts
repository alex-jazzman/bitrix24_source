import { Loc } from 'main.core';
import { Dialog, ProcessManager } from 'ui.stepprocessing';

import { ExportService, type ExportSettings, type ExportStart } from '../infrastructure/service/export-service';

type ExportProcess = {
	start(): void;
	getDialog(): Dialog;
	setParam(name: string, value: string): void;
	dialog: Dialog | null;
};

export type ExportView = {
	count: number | null;
	busy: boolean;
	error: boolean;
	confirmationRequired: boolean;
	progress: boolean;
};

export class ExportDocuments
{
	settings: ExportSettings;
	manualFields: string[];
	view: ExportView = { count: null, busy: false, error: false, confirmationRequired: false, progress: false };
	#service = new ExportService();
	#generation = 0;
	#processId: string | null = null;
	#changed: () => void;

	constructor(settings: ExportSettings, changed: () => void)
	{
		this.settings = settings;
		this.manualFields = [...settings.fields];
		this.#changed = changed;
	}

	async preview(settings: ExportSettings = this.settings): Promise<void>
	{
		this.settings = settings;
		const generation = ++this.#generation;
		this.view = { count: null, busy: true, error: false, confirmationRequired: false, progress: false };
		this.#changed();
		try
		{
			if ((settings.scope === 'selected' && settings.selectedIds.length === 0)
				|| (settings.fieldMode !== 'all' && settings.fields.length === 0))
			{
				return;
			}
			const count = await this.#service.preview(settings);
			if (generation === this.#generation)
			{
				this.view.count = count;
			}
		}
		catch
		{
			if (generation === this.#generation)
			{
				this.view.error = true;
			}
		}
		finally
		{
			if (generation === this.#generation)
			{
				this.view.busy = false;
				this.#changed();
			}
		}
	}

	async confirm(): Promise<void>
	{
		if (this.view.busy)
		{
			return;
		}

		if (this.view.error)
		{
			await this.preview();

			return;
		}

		if (this.view.count === null || this.view.count <= 0)
		{
			return;
		}
		const generation = ++this.#generation;
		this.view.busy = true;
		this.#changed();
		try
		{
			const result = await this.#service.start(this.settings, this.view.count);
			if (generation !== this.#generation)
			{
				if (!result.confirmationRequired)
				{
					await this.#service.cancel(result);
				}

				return;
			}
			this.view.count = result.count;
			this.view.confirmationRequired = result.confirmationRequired;
			if (!result.confirmationRequired)
			{
				this.view.progress = true;
				this.#changed();
				this.#startProgress(result);
			}
		}
		catch
		{
			if (generation === this.#generation)
			{
				this.view.error = true;
				this.view.progress = false;
			}
		}
		finally
		{
			if (generation === this.#generation)
			{
				this.view.busy = false;
				this.#changed();
			}
		}
	}

	#startProgress(result: Extract<ExportStart, { confirmationRequired: false }>): void
	{
		if (this.#processId)
		{
			this.#deleteProcess(this.#processId);
		}
		const id = `crm-legal-export-${result.processToken}`;
		this.#processId = id;
		const options = {
			id,
			controller: 'crm.api.legalRegistryExport',
			params: {
				PROCESS_TOKEN: result.processToken,
				EXPORT_TYPE: result.exportType,
				COMPONENT_NAME: result.componentName,
				signedParameters: result.signedParameters,
			},
			queue: [{ action: 'dispatcher', title: '', progressBarTitle: '' }],
			showButtons: { start: false, stop: true, close: true },
			messages: {
				DialogTitle: Loc.getMessage(this.settings.list === 'catalog'
					? 'CRM_LEGAL_DOCUMENT_EXPORT_CATALOG_TITLE' : 'CRM_LEGAL_DOCUMENT_EXPORT_TITLE') ?? '',
				RequestError: Loc.getMessage('CRM_LEGAL_DOCUMENT_EXPORT_ARIA_ERROR') ?? '',
			},
			handlers: {
				RequestStart: (data: FormData) => {
					data.set('PROCESS_TOKEN', result.processToken);
					process.setParam('PROCESS_TOKEN', result.processToken);
				},
				StateChanged: (state: string) => {
					if (state === 'COMPLETED' || state === 'STOPPED')
					{
						this.view.progress = false;
						this.#changed();
					}

					if (state === 'ERROR')
					{
						queueMicrotask(() => {
							this.#deleteProcess(id);
							this.view = { ...this.view, progress: false, error: true, busy: false };
							this.#changed();
						});
					}
				},
			},
		};
		const process = ProcessManager.create(options) as unknown as ExportProcess;
		process.getDialog().setSetting('popupOptions', { overlay: false, focusTrap: false });
		process.getDialog().show();
		process.getDialog().progressBarBlock.setAttribute('role', 'status');
		process.getDialog().progressBarBlock.setAttribute('aria-live', 'polite');
		process.getDialog().progressBarBlock.setAttribute(
			'aria-label',
			Loc.getMessage('CRM_LEGAL_DOCUMENT_EXPORT_ARIA_PROGRESS') ?? '',
		);
		process.start();
	}

	#deleteProcess(id: string): void
	{
		const process = ProcessManager.get(id) as unknown as ExportProcess | null;
		if (process)
		{
			const dialog = process.getDialog();
			if (!dialog.isShown)
			{
				dialog.destroy();
				process.dialog = null;
			}

			ProcessManager.delete(id);
		}

		if (this.#processId === id)
		{
			this.#processId = null;
		}
	}

	showProgress(): void
	{
		if (this.#processId)
		{
			const process = ProcessManager.get(this.#processId) as unknown as ExportProcess | null;
			process?.getDialog().show();
		}
	}

	close(): void
	{
		this.#generation++;
		this.view.busy = false;
	}

	destroy(): void
	{
		this.close();
		if (this.#processId)
		{
			this.#deleteProcess(this.#processId);
		}
	}
}
