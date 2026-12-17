import { Dom, Event, Extension, Loc, Tag, Text, Type, util } from 'main.core';
import { Dialog, type OptionsField } from 'ui.stepprocessing';

import { type ExportDocuments, type ExportView } from '../feature/export-documents';

type ExportChoices = {
	format: 'csv' | 'excel';
	scope: 'filter' | 'all' | 'selected';
	fieldMode: 'visible' | 'all' | 'manual';
	fields: string[];
};

function loc(key: string): string
{
	return Loc.getMessage(`CRM_LEGAL_DOCUMENT_EXPORT_${key}`) ?? '';
}

function exportFields(columns: Record<string, string>): Record<string, string>
{
	const fields = { ...columns };
	const detailFields = {
		presentedAt: 'PRESENTED',
		effectiveText: 'TEXT',
		effectiveLabel: 'LABEL',
		substitutions: 'SUBSTITUTIONS',
		contentHash: 'CONTENT_HASH',
		textHash: 'TEXT_HASH',
		timezone: 'TIMEZONE',
		expiryRule: 'EXPIRY_RULE',
		documentId: 'DOCUMENT_ID',
		versionId: 'VERSION_ID',
		formId: 'FORM_ID',
		submissionId: 'SUBMISSION_ID',
		events: 'EVENTS',
		revokedBy: 'REVOKED_BY',
		revokedAt: 'REVOKED_AT',
		originalSubject: 'ORIGINAL_SUBJECT',
		originalBindings: 'ORIGINAL_BINDINGS',
		resultId: 'RESULT_ID',
		activityId: 'ACTIVITY_ID',
		languageId: 'LANGUAGE',
	};
	for (const [key, label] of Object.entries(detailFields))
	{
		fields[key] = Loc.getMessage(`CRM_LEGAL_DOCUMENT_FACT_${label}`) ?? '';
	}

	return fields;
}

export class ExportDialog
{
	#dialog: Dialog | null = null;
	#trigger: HTMLElement;
	#fields: Record<string, string>;
	#selected: boolean;
	#scenario: ExportDocuments;
	#change: (choices: ExportChoices) => void;
	#count: HTMLElement | null = null;
	#message: HTMLElement | null = null;
	#container: HTMLElement | null = null;

	constructor(options: {
		trigger: HTMLElement;
		fields: Record<string, string>;
		selected: boolean;
		scenario: ExportDocuments;
		change: (choices: ExportChoices) => void;
	})
	{
		this.#trigger = options.trigger;
		this.#fields = options.scenario.settings.list === 'catalog' ? { ...options.fields } : exportFields(options.fields);
		this.#selected = options.selected;
		this.#scenario = options.scenario;
		this.#change = options.change;
	}

	setTrigger(trigger: HTMLElement): void
	{
		this.#trigger = trigger;
	}

	show(): void
	{
		if (this.#dialog)
		{
			return;
		}
		const settings = this.#scenario.settings;
		const dialogTitle = loc(settings.list === 'catalog' ? 'CATALOG_TITLE' : 'TITLE');
		const fields: OptionsField[] = Object.entries(this.#fields).map(([name, title]) => ({
			name: `exportField_${name}`, type: 'checkbox', title: Text.encode(title),
		}));
		this.#dialog = new Dialog({
			id: `crm-legal-export-settings-${Text.getRandom()}`,
			messages: {
				title: dialogTitle,
				startButton: loc('START'),
				closeButton: Loc.getMessage('CRM_LEGAL_DOCUMENT_CANCEL') ?? '',
			},
			optionsFields: [
				{ name: 'format', type: 'radio', title: loc('FORMAT'), list: { csv: 'CSV', excel: 'Excel' } },
				{
					name: 'scope',
					type: 'radio',
					title: loc('SCOPE'),
					list: {
						filter: loc('FILTER'), all: loc('ALL'), selected: loc('SELECTED'),
					},
				},
				{
					name: 'fieldMode',
					type: 'radio',
					title: loc('FIELDS'),
					list: {
						visible: loc('VISIBLE'), all: loc('ALL_FIELDS'), manual: loc('MANUAL'),
					},
				},
				...fields,
			],
			optionsFieldsValue: {
				format: settings.format,
				scope: settings.scope,
				fieldMode: settings.fieldMode,
				...Object.fromEntries(Object.keys(this.#fields).map((name) => [
					`exportField_${name}`, this.#scenario.manualFields.includes(name) ? 'Y' : 'N',
				])),
			},
			showButtons: { start: true, stop: false, close: true },
			popupOptions: { closeByEsc: true, focusTrap: true },
			handlers: {
				start: () => {
					void this.#scenario.confirm();
				},
				dialogClosed: () => {
					this.#scenario.close();
					this.#detach();
					if (this.#trigger.isConnected)
					{
						this.#trigger.focus();
					}
				},
			} as unknown as NonNullable<ConstructorParameters<typeof Dialog>[0]>['handlers'],
		});
		this.#dialog.show();
		this.#container = this.#dialog.popupWindow.getPopupContainer();
		Dom.addClass(this.#container, 'crm-legal-document-export-dialog');
		this.#dialog.popupWindow.setMinWidth(null);
		this.#dialog.popupWindow.setMaxWidth(null);
		this.#dialog.popupWindow.adjustPosition();
		this.#container.setAttribute('role', 'dialog');
		this.#container.setAttribute('aria-modal', 'true');
		this.#container.setAttribute('aria-label', dialogTitle);
		this.#count = Tag.render`<div role="status" aria-live="polite"></div>`;
		this.#message = Tag.render`<div role="alert"></div>`;
		Dom.append(this.#count, this.#dialog.optionsFieldsBlock);
		Dom.append(this.#message, this.#dialog.optionsFieldsBlock);
		Dom.style(this.#dialog.optionsFieldsBlock, { maxHeight: '60vh', overflowY: 'auto' });
		Event.bind(this.#container, 'change', this.#onChange);
		this.update(this.#scenario.view);
	}

	#onChange = (): void => {
		if (!this.#dialog)
		{
			return;
		}
		const values = this.#dialog.getOptionFieldValues() as ExportChoices & Record<string, unknown>;
		this.#change({
			format: values.format,
			scope: values.scope,
			fieldMode: values.fieldMode,
			fields: Object.keys(this.#fields).filter((name) => values[`exportField_${name}`] === 'Y'),
		});
	};

	update(view: ExportView): void
	{
		if (view.progress)
		{
			this.destroy();

			return;
		}

		if (!this.#dialog || !this.#container || !this.#count || !this.#message)
		{
			return;
		}
		const submitting = view.busy && view.count !== null;
		this.#lockFields(submitting);
		this.#dialog.getButton('start')?.setText(view.error ? loc('RETRY') : loc('START'));
		this.#dialog.getButton('start')?.setDisabled(view.busy || (!view.error && !view.count));
		this.#dialog.getButton('close')?.setDisabled(submitting);
		this.#count.textContent = view.count === null
			? (view.busy ? loc('ARIA_PREVIEW') : '') : this.#formatCount(view.count)
		;
		this.#count.setAttribute('aria-label', loc('ARIA_COUNT'));
		this.#message.textContent = view.error ? loc('ARIA_ERROR')
			: (view.confirmationRequired ? loc('CHANGED_COUNT') : '');
		if (!view.busy && view.count === null && !view.error)
		{
			this.#message.textContent = loc('SELECT_FIELDS');
		}
	}

	#formatCount(count: number): string
	{
		const settings = Extension.getSettings('crm.legal-document');
		const decimalSeparator = settings.get('numberDecimalSeparator');
		const thousandsSeparator = settings.get('numberThousandsSeparator');

		return Type.isString(decimalSeparator) && Type.isString(thousandsSeparator)
			? util.number_format(count, 0, decimalSeparator, thousandsSeparator)
			: String(count)
		;
	}

	#lockFields(submitting: boolean): void
	{
		if (!this.#dialog || !this.#container)
		{
			return;
		}
		this.#dialog.lockOptionFields(submitting);
		const selected = this.#container.querySelector<HTMLInputElement>('input[name="scope"][value="selected"]');
		if (selected)
		{
			selected.disabled = submitting || !this.#selected;
		}

		for (const name of Object.keys(this.#fields))
		{
			const input = this.#container.querySelector<HTMLInputElement>(`input[name="exportField_${name}"]`);
			const block = input?.closest<HTMLElement>('.bx-stepprocessing-dialog-process-option-container');
			if (block)
			{
				block.hidden = this.#scenario.settings.fieldMode !== 'manual';
			}
			this.#dialog.getOptionField(`exportField_${name}`)?.lock(
				submitting || this.#scenario.settings.fieldMode !== 'manual',
			);
		}
	}

	#detach(): void
	{
		if (this.#container)
		{
			Event.unbind(this.#container, 'change', this.#onChange);
		}
		this.#container = null;
		this.#dialog = null;
	}

	destroy(): void
	{
		const dialog = this.#dialog;
		this.#detach();
		dialog?.destroy();
	}
}
