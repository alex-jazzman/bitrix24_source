import { Dom, Event as CoreEvent, Loc, Runtime, Text, Type } from 'main.core';
import { SidePanel } from 'main.sidepanel';
import { Center } from 'ui.notification';
import { AirButtonStyle, Button, ButtonSize, CancelButton, type ButtonOptions } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { ProcessState } from 'ui.stepprocessing';

import {
	type EditorHandle,
	type RequisitePresetEditor as RequisitePresetEditorClass,
} from 'crm.requisite-preset-editor';

import { CountryNotice } from './internal/components/country-notice';
import { PresetService } from './internal/service/preset-service';
import { PresetBatchProcess } from './internal/service/batch-process';
import { type InlineFields, type InlineSnapshot, type ListOptions, type SaveValues } from './types';

const instances = new Map<string, RequisitePresetList>();

export class RequisitePresetList
{
	#options: ListOptions;
	#service = new PresetService();
	#editor: EditorHandle | null = null;
	#notice: CountryNotice | null = null;
	#pending = false;
	#disposed = false;
	#loadNumber = 0;
	#inline: InlineSnapshot | null = null;
	#batch: PresetBatchProcess | null = null;
	#deleteConfirmation: Dialog | null = null;
	#parentSlider: any;
	#onGridUpdated: (grid: any) => void;
	#onSelectionChanged: () => void;
	#onParentClosed: (event: any) => void;
	#onGridInteraction: (event: Event) => void;

	static create(options: ListOptions): RequisitePresetList
	{
		const existing = instances.get(options.gridId);
		if (existing)
		{
			return existing;
		}

		const instance = new RequisitePresetList(options);
		instances.set(options.gridId, instance);

		return instance;
	}

	static get(gridId: string): RequisitePresetList | undefined
	{
		return instances.get(gridId);
	}

	constructor(options: ListOptions)
	{
		this.#options = options;
		this.#parentSlider = SidePanel.Instance.getTopSlider();
		this.#onGridUpdated = (grid) => {
			if (grid?.getId?.() === this.#options.gridId)
			{
				this.#renderNotice();
				this.#syncEditAction();
			}
		};
		this.#onSelectionChanged = () => this.#syncEditAction();

		this.#onParentClosed = (event) => {
			const slider = event?.getSlider?.() ?? event;
			if (slider === this.#parentSlider)
			{
				this.destroy();
			}
		};
		this.#onGridInteraction = (event) => this.#guardGridInteraction(event);
		(BX as any).addCustomEvent(window, 'Grid::updated', this.#onGridUpdated);
		for (const event of ['Grid::allRowsSelected', 'Grid::allRowsUnselected', 'Grid::thereSelectedRows'])
		{
			(BX as any).addCustomEvent(window, event, this.#onSelectionChanged);
		}
		CoreEvent.bind(document, 'click', this.#onGridInteraction, { capture: true });
		CoreEvent.bind(document, 'change', this.#onGridInteraction, { capture: true });
		if (this.#parentSlider)
		{
			(BX as any).addCustomEvent(window, 'SidePanel.Slider:onCloseComplete', this.#onParentClosed);
		}
		this.#renderNotice();
		this.#syncEditAction();
	}

	async add(): Promise<void>
	{
		await this.#openEditor('create');
	}

	async edit(id: number): Promise<void>
	{
		await this.#openEditor('edit', id);
	}

	async setDefault(id: number, ownerType: 'company' | 'contact'): Promise<void>
	{
		if (this.#busy() || !this.#validId(id)
			|| (ownerType !== 'company' && ownerType !== 'contact'))
		{
			return;
		}
		this.#pending = true;
		try
		{
			await this.#service.setDefault(id, ownerType);
		}
		catch (error)
		{
			this.#notify(error);
		}
		finally
		{
			this.#pending = false;
			this.#reload();
		}
	}

	startEdit(): void
	{
		if (this.#busy() || this.#inline || this.#forAll())
		{
			return;
		}
		const grid = this.#grid();
		const ids = this.#selectedIds();
		if (!grid || ids.length === 0)
		{
			return;
		}
		const fields: Record<number, InlineFields> = {};
		grid.editSelected();
		const initial = grid.getRows().getEditSelectedValues(false);
		for (const id of ids)
		{
			const data = initial[id];
			if (!data || !Object.keys(data).some((field) => ['NAME', 'ACTIVE', 'SORT'].includes(field)))
			{
				grid.editSelectedCancel();
				this.#notify(new Error(Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_READ_ERROR') ?? ''));

				return;
			}

			fields[id] = Object.freeze({
				...(Object.prototype.hasOwnProperty.call(data, 'NAME') ? { NAME: String(data.NAME) } : {}),
				...(Object.prototype.hasOwnProperty.call(data, 'ACTIVE') ? { ACTIVE: data.ACTIVE } : {}),
				...(Object.prototype.hasOwnProperty.call(data, 'SORT') ? { SORT: data.SORT } : {}),
			});
		}
		this.#inline = Object.freeze({ ids: Object.freeze([...ids]), fields: Object.freeze(fields) });
	}

	saveSelected(): void
	{
		if (this.#busy() || !this.#inline)
		{
			return;
		}
		const edited = this.#grid()?.getRows()?.getEditSelectedValues(false) ?? {};
		const fields = this.#buildInlinePatches(edited, this.#inline);
		if (!fields)
		{
			return;
		}
		const ids = Object.keys(fields).map(Number);
		if (ids.length === 0)
		{
			this.cancelEdit();

			return;
		}
		this.#grid()?.editSelectedCancel();
		this.#inline = null;
		this.#startBatch('edit', 'selected', ids, fields);
	}

	cancelEdit(): void
	{
		if (this.#busy())
		{
			return;
		}
		this.#inline = null;
		this.#grid()?.editSelectedCancel();
	}

	deleteSelected(): void
	{
		if (this.#busy() || this.#inline)
		{
			return;
		}
		const scope = this.#forAll() ? 'all' : 'selected';
		const ids = scope === 'all' ? [] : this.#selectedIds();
		if (scope === 'selected' && ids.length === 0)
		{
			return;
		}
		this.#confirmDelete(scope, Object.freeze([...ids]));
	}

	destroy(): void
	{
		if (this.#disposed)
		{
			return;
		}
		this.#disposed = true;
		this.#loadNumber++;
		this.#deleteConfirmation?.hide();
		this.#deleteConfirmation = null;
		void this.#batch?.destroy();
		this.#batch = null;
		this.#inline = null;
		this.#editor?.destroy();
		this.#editor = null;
		this.#notice?.destroy();
		this.#notice = null;
		(BX as any).removeCustomEvent(window, 'Grid::updated', this.#onGridUpdated);
		for (const event of ['Grid::allRowsSelected', 'Grid::allRowsUnselected', 'Grid::thereSelectedRows'])
		{
			(BX as any).removeCustomEvent(window, event, this.#onSelectionChanged);
		}
		CoreEvent.unbind(document, 'click', this.#onGridInteraction, { capture: true });
		CoreEvent.unbind(document, 'change', this.#onGridInteraction, { capture: true });
		if (this.#parentSlider)
		{
			(BX as any).removeCustomEvent(window, 'SidePanel.Slider:onCloseComplete', this.#onParentClosed);
		}
		instances.delete(this.#options.gridId);
	}

	async #openEditor(mode: 'create' | 'edit', id?: number): Promise<void>
	{
		if (this.#busy() || this.#inline || this.#editor || (mode === 'edit' && !this.#validId(id)))
		{
			return;
		}
		this.#pending = true;
		const loadNumber = ++this.#loadNumber;
		try
		{
			const [{ RequisitePresetEditor }, data] = await Promise.all([
				Runtime.loadExtension('crm.requisite-preset-editor') as unknown as Promise<{
					RequisitePresetEditor: typeof RequisitePresetEditorClass,
				}>,
				this.#service.get(id),
			]);
			if (this.#disposed || loadNumber !== this.#loadNumber)
			{
				return;
			}
			this.#editor = RequisitePresetEditor.open({
				mode,
				data,
				onSave: (values: SaveValues) => {
					return mode === 'create'
						? this.#service.create(values) : this.#service.update(id as number, values);
				},
				onClose: ({ reason, error }) => {
					this.#editor = null;
					this.#pending = false;
					if (this.#disposed)
					{
						return;
					}

					if (reason === 'failed')
					{
						this.#notify(error);
					}

					if (reason === 'saved' || reason === 'failed')
					{
						this.#reload();
					}
				},
			});
		}
		catch (error)
		{
			if (!this.#disposed)
			{
				this.#notify(error);
			}
			this.#pending = false;
		}
	}

	async #changeCountry(change: 0 | 1): Promise<void>
	{
		if (this.#busy() || this.#inline || !this.#notice)
		{
			return;
		}
		this.#pending = true;
		this.#notice.setPending(true);
		try
		{
			await this.#service.changeCurrentCountry(change);
			if (!this.#disposed)
			{
				this.#hideNotice();
				this.#reload();
			}
		}
		catch (error)
		{
			this.#notify(error);
		}
		finally
		{
			this.#pending = false;
			this.#notice?.setPending(false);
		}
	}

	#renderNotice(): void
	{
		if (this.#disposed || !this.#options.countryNotice)
		{
			return;
		}
		const root = document.querySelector('[data-testid="crm-requisite-preset-list-root"]');
		if (!root)
		{
			return;
		}

		if (!this.#notice)
		{
			this.#notice = new CountryNotice(
				this.#options.countryNotice,
				() => {
					this.#changeCountry(1);
				},
				() => {
					this.#changeCountry(0);
				},
				() => this.#hideNotice(),
			);
		}

		if (!root.contains(this.#notice.render()))
		{
			root.prepend(this.#notice.render());
		}
	}

	#hideNotice(): void
	{
		this.#notice?.destroy();
		this.#notice = null;
		this.#options.countryNotice = null;
	}

	#startBatch(
		operation: 'edit' | 'delete',
		scope: 'selected' | 'all',
		ids: number[],
		fields?: Record<number, Record<string, string | number>>,
	): void
	{
		this.#batch ??= new PresetBatchProcess({
			id: `crm_requisite_presets_${this.#options.gridId}`,
			onReload: () => this.#reload(),
			onNotify: (message) => this.#notify(new Error(message)),
		});
		this.#batch.start({ operation, scope, ids, ...(fields === undefined ? {} : { fields }) });
	}

	#confirmDelete(scope: 'selected' | 'all', ids: readonly number[]): void
	{
		const selected = scope === 'selected';
		const title = Loc.getMessage(selected
			? 'CRM_REQUISITE_PRESET_LIST_DELETE_SELECTED_TITLE'
			: 'CRM_REQUISITE_PRESET_LIST_DELETE_ALL_TITLE') ?? '';
		const message = Loc.getMessage(selected
			? 'CRM_REQUISITE_PRESET_LIST_DELETE_SELECTED_TEXT'
			: 'CRM_REQUISITE_PRESET_LIST_DELETE_ALL_TEXT', {
			'#COUNT#': String(ids.length),
		}) ?? '';
		const content = document.createElement('div');
		content.textContent = message;
		content.dataset.testid = 'crm-requisite-presets-delete-confirmation';
		let settled = false;
		const release = (): boolean => {
			if (settled)
			{
				return false;
			}
			settled = true;
			this.#deleteConfirmation = null;

			return true;
		};

		const close = (): boolean => {
			if (!release())
			{
				return false;
			}
			dialog.hide();

			return true;
		};
		const dialog = new Dialog({
			title,
			content,
			centerButtons: [
				new Button({
					text: Loc.getMessage('CRM_REQUISITE_PRESET_LIST_DELETE_CONFIRM') ?? '',
					dataset: { testid: 'crm-requisite-presets-delete-confirm' },
					size: ButtonSize.LARGE,
					style: AirButtonStyle.FILLED,
					useAirDesign: true,
					onclick: () => {
						if (close() && !this.#disposed)
						{
							this.#startBatch('delete', scope, [...ids]);
						}

						return {};
					},
				} as unknown as ButtonOptions),
				new CancelButton({
					dataset: { testid: 'crm-requisite-presets-delete-cancel' },
					size: ButtonSize.LARGE,
					style: AirButtonStyle.OUTLINE,
					useAirDesign: true,
					onclick: () => {
						close();

						return {};
					},
				} as unknown as ButtonOptions),
			],
			hasOverlay: true,
			closeByEsc: true,
			closeByClickOutside: true,
			events: {
				onShow: () => {
					const container = content.closest('.ui-system-dialog');
					container?.setAttribute('role', 'dialog');
					container?.setAttribute('aria-label', title);
				},
				onAfterShow: () => {},
				onHide: () => {
					release();
				},
				onAfterHide: () => {},
			},
		});
		this.#deleteConfirmation = dialog;
		dialog.show();
	}

	#buildInlinePatches(
		edited: Record<number, Record<string, unknown>>,
		snapshot: InlineSnapshot,
	): Record<number, Record<string, string | number>> | null
	{
		const fields: Record<number, Record<string, string | number>> = {};
		for (const id of snapshot.ids)
		{
			const current = edited[id];
			const original = snapshot.fields[id];
			if (!current || !original)
			{
				this.#notify(new Error(Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_READ_ERROR') ?? ''));

				return null;
			}
			const patch = this.#buildRowPatch(id, current, original);
			if (!patch)
			{
				return null;
			}

			if (Object.keys(patch).length > 0)
			{
				fields[id] = patch;
			}
		}

		return fields;
	}

	#buildRowPatch(
		id: number,
		current: Record<string, unknown>,
		original: InlineFields,
	): Record<string, string | number> | null
	{
		const patch: Record<string, string | number> = {};
		for (const field of ['NAME', 'ACTIVE', 'SORT'] as const)
		{
			const value = this.#changedValue(field, current, original);
			if (value === null)
			{
				this.#notify(new Error(Loc.getMessage(`CRM_REQUISITE_PRESET_LIST_BATCH_INVALID_${field}`, {
					'#ID#': String(id),
				}) ?? ''));
				this.#focusInvalidCell(id, field);

				return null;
			}

			if (value !== undefined)
			{
				patch[field] = value;
			}
		}

		return patch;
	}

	#focusInvalidCell(id: number, field: 'NAME' | 'ACTIVE' | 'SORT'): void
	{
		const root = (this.#grid()?.getContainer?.() ?? document) as ParentNode;
		root.querySelector<HTMLElement>(`tr.main-grid-row-body[data-id="${id}"] [name="${field}"]`)?.focus();
	}

	#changedValue(
		field: 'NAME' | 'ACTIVE' | 'SORT',
		current: Record<string, unknown>,
		original: InlineFields,
	): string | number | null | undefined
	{
		if (!Object.prototype.hasOwnProperty.call(original, field)
			|| !Object.prototype.hasOwnProperty.call(current, field)
			|| String(current[field]) === String(original[field]))
		{
			return undefined;
		}

		return this.#editableValue(field, current[field]);
	}

	#editableValue(field: 'NAME' | 'ACTIVE' | 'SORT', value: unknown): string | number | null
	{
		if (field === 'NAME')
		{
			if (!Type.isString(value))
			{
				return null;
			}
			const name = value.trim();

			return [...name].length > 0 && [...name].length <= 255 ? name : null;
		}

		if (field === 'ACTIVE')
		{
			return value === 'Y' || value === 'N' ? value : null;
		}

		if (!Type.isString(value) && !Type.isNumber(value))
		{
			return null;
		}
		const sort = String(value).trim();
		if (!/^-?\d+$/.test(sort))
		{
			return null;
		}
		const number = Number(sort);

		return Number.isInteger(number) && number >= -2_147_483_648 && number <= 2_147_483_647 ? number : null;
	}

	#selectedIds(): number[]
	{
		const values: unknown[] = this.#grid()?.getRows()?.getSelectedIds() ?? [];

		return [...new Set(values.map(Number).filter((id) => this.#validId(id)))].sort((left, right) => left - right);
	}

	#forAll(): boolean
	{
		const grid = this.#grid();

		return grid?.getActionsPanel?.()?.getValues?.()?.[grid.getForAllKey()] === 'Y';
	}

	#syncEditAction(): void
	{
		const control = this.#grid()?.getActionsPanel?.()?.getPanel?.()?.querySelector('#grid_edit_button');
		if (control)
		{
			Dom.style(control, 'display', this.#forAll() ? 'none' : '');
		}
	}

	#busy(): boolean
	{
		return this.#disposed || this.#pending || this.#deleteConfirmation !== null
			|| this.#batch?.isRequestRunning === true
			|| this.#batch?.getState() === ProcessState.running
			|| this.#batch?.getState() === ProcessState.canceling;
	}

	#guardGridInteraction(event: Event): void
	{
		if ((!this.#inline && !this.#busy()) || !(event.target instanceof Element))
		{
			return;
		}
		const root = this.#grid()?.getContainer?.()
			?? document.getElementById(this.#options.gridId);
		if (!root?.contains(event.target))
		{
			return;
		}

		if (this.#inline && !this.#busy()
			&& event.target.closest('.main-grid-editor, #grid_save_button_control, #grid_cancel_button_control'))
		{
			return;
		}

		event.preventDefault();
		event.stopImmediatePropagation();
	}

	#notify(error: unknown): void
	{
		if (this.#disposed)
		{
			return;
		}
		const message = error instanceof Error ? error.message : String(error);
		Center.notify({ content: Text.encode(message) });
	}

	#reload(): void
	{
		if (!this.#disposed)
		{
			this.#grid()?.reload();
		}
	}

	#grid(): any
	{
		return (BX as any).Main.gridManager.getById(this.#options.gridId)?.instance;
	}

	#validId(id: unknown): id is number
	{
		return Type.isNumber(id) && Number.isSafeInteger(id) && id > 0;
	}
}
