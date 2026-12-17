import { Dom, Event, Loc, Tag, Text } from 'main.core';
import { AirButtonStyle, Button, ButtonSize, CancelButton, type ButtonOptions } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import 'ui.notification';

import { VatGridApi } from '../infrastructure/service/vat-grid-api';
import { Batch } from '../feature/batch/batch';
import { InlineSave } from '../feature/inline-save/inline-save';

type VatGridOptions = {
	gridId: string,
};

export class VatGrid
{
	static #instance: VatGrid | null = null;
	#options: VatGridOptions;
	#text: Record<string, string> = {
		deleteTitle: Loc.getMessage('CRM_VAT_GRID_DELETE_TITLE') ?? '',
		deleteQuestion: Loc.getMessage('CRM_VAT_GRID_DELETE_QUESTION') ?? '',
		delete: Loc.getMessage('CRM_VAT_GRID_DELETE_BUTTON') ?? '',
		cancel: Loc.getMessage('CRM_VAT_GRID_CANCEL') ?? '',
		error: Loc.getMessage('CRM_VAT_GRID_ERROR') ?? '',
		batchDeleteTitle: Loc.getMessage('CRM_VAT_GRID_BATCH_DELETE_TITLE') ?? '',
		batchDeleteProcessTitle: Loc.getMessage('CRM_VAT_GRID_BATCH_DELETE_PROCESS_TITLE') ?? '',
		batchDeleteQuestion: Loc.getMessage('CRM_VAT_GRID_BATCH_DELETE_QUESTION') ?? '',
		batchDeleteAllQuestion: Loc.getMessage('CRM_VAT_GRID_BATCH_DELETE_ALL_QUESTION') ?? '',
		batchEditTitle: Loc.getMessage('CRM_VAT_GRID_BATCH_EDIT_TITLE') ?? '',
		batchPreparing: Loc.getMessage('CRM_VAT_GRID_BATCH_PREPARING') ?? '',
		batchProgress: Loc.getMessage('CRM_VAT_GRID_BATCH_PROGRESS_TITLE') ?? '',
		batchResult: Loc.getMessage('CRM_VAT_GRID_BATCH_RESULT') ?? '',
		batchError: Loc.getMessage('CRM_VAT_GRID_BATCH_ERROR_TITLE') ?? '',
		editAllForbidden: Loc.getMessage('CRM_VAT_GRID_EDIT_ALL_FORBIDDEN') ?? '',
	};

	#batch: Batch;
	#inlineSave: InlineSave;
	#editButtonDisplay = new WeakMap<HTMLElement, string>();

	private constructor(options: VatGridOptions)
	{
		this.#options = options;
		this.#batch = new Batch(options.gridId, this.#text, () => this.#finishBatch());
		this.#inlineSave = new InlineSave(
			options.gridId,
			(ids, fields) => this.#batch.startEdit(ids, fields),
			() => this.#getSelectedIds(),
			() => this.#isAllSelected(),
			() => BX.Main.gridManager.getInstanceById(options.gridId)?.tableUnfade?.(),
			(reason) => this.#invalidInline(reason),
		);
		// Grid events use legacy arguments that EventEmitter does not preserve.
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
		BX.addCustomEvent(window, 'Grid::allRowsSelected', this.#syncEditButton);
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
		BX.addCustomEvent(window, 'Grid::allRowsUnselected', this.#syncEditButton);
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
		BX.addCustomEvent(window, 'Grid::updated', this.#syncEditButton);
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
		BX.addCustomEvent(window, 'Grid::resize', this.#limitNameLength);
		this.#syncEditButton();
		Event.bind(window, 'unload', this.#destroy);
	}

	static create(options: VatGridOptions): VatGrid
	{
		VatGrid.#instance?.destroy();
		VatGrid.#instance = new VatGrid(options);

		return VatGrid.#instance;
	}

	static confirmDelete(id: number): void
	{
		if (Number.isInteger(id) && id > 0)
		{
			const instance = VatGrid.#instance;
			if (instance)
			{
				instance.#confirmDelete(id);
			}
		}
	}

	static confirmBatchDelete(): void
	{
		const instance = VatGrid.#instance;
		if (instance)
		{
			instance.#confirmBatchDelete();
		}
	}

	destroy(): void
	{
		Event.unbind(window, 'unload', this.#destroy);
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
		BX.removeCustomEvent(window, 'Grid::allRowsSelected', this.#syncEditButton);
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
		BX.removeCustomEvent(window, 'Grid::allRowsUnselected', this.#syncEditButton);
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
		BX.removeCustomEvent(window, 'Grid::updated', this.#syncEditButton);
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
		BX.removeCustomEvent(window, 'Grid::resize', this.#limitNameLength);
		this.#inlineSave.destroy();
		this.#batch.destroy();
		if (VatGrid.#instance === this)
		{
			VatGrid.#instance = null;
		}
	}

	#destroy = (): void => {
		this.destroy();
	};

	#confirmBatchDelete(): void
	{
		const grid = BX.Main.gridManager.getInstanceById(this.#options.gridId);
		if (!grid)
		{
			return;
		}
		const all = this.#isAllSelected();
		const ids = this.#getSelectedIds()
			.map((value: string | number) => Number(value))
			.filter((id: number) => Number.isSafeInteger(id) && id > 0)
		;
		this.#batch.confirmDelete(all ? 'all' : 'selected', ids);
	}

	#getSelectedIds(): Array<string | number>
	{
		return BX.Main.gridManager.getInstanceById(this.#options.gridId)?.getRows()?.getSelectedIds() ?? [];
	}

	#isAllSelected(): boolean
	{
		return BX.Main.gridManager.getInstanceById(this.#options.gridId)
			?.getActionsPanel()?.getForAllCheckbox()?.checked === true;
	}

	#syncEditButton = (): void => {
		const grid = BX.Main.gridManager.getInstanceById(this.#options.gridId);
		const editButton = grid?.getActionsPanel()?.getPanel()?.querySelector<HTMLElement>('#grid_edit_button');
		if (!editButton)
		{
			return;
		}

		if (this.#isAllSelected())
		{
			if (!this.#editButtonDisplay.has(editButton))
			{
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-style
				this.#editButtonDisplay.set(editButton, editButton.style.display);
			}
			Dom.style(editButton, { display: 'none' });
		}
		else if (this.#editButtonDisplay.has(editButton))
		{
			Dom.style(editButton, { display: this.#editButtonDisplay.get(editButton) ?? '' });
			this.#editButtonDisplay.delete(editButton);
		}
	};

	#limitNameLength = (grid: { getId(): string, getContainer(): HTMLElement }): void => {
		if (grid?.getId() !== this.#options.gridId)
		{
			return;
		}

		for (const input of grid.getContainer().querySelectorAll<HTMLInputElement>('.main-grid-row-edit input[name="NAME"]'))
		{
			if (input.maxLength !== 50)
			{
				input.maxLength = 50;
			}
		}
	};

	#finishBatch(): void
	{
		const grid = BX.Main.gridManager.getInstanceById(this.#options.gridId);
		grid?.editSelectedCancel?.();
		grid?.reload();
	}

	#invalidInline(reason: 'all' | 'invalid'): void
	{
		BX.UI.Notification.Center.notify({
			content: reason === 'all' ? this.#text.editAllForbidden : this.#text.batchError,
			autoHide: true,
			autoHideDelay: 3000,
		});
		this.#finishBatch();
	}

	#confirmDelete(id: number): void
	{
		const dialog: Dialog = new Dialog({
			title: this.#text.deleteTitle,
			content: Tag.render`<div>${Text.encode(this.#text.deleteQuestion)}</div>`,
			hasOverlay: true,
			hasCloseButton: true,
			closeByEsc: true,
			closeByClickOutside: true,
			centerButtons: [
				new Button({
					text: this.#text.delete,
					size: ButtonSize.LARGE,
					style: AirButtonStyle.FILLED,
					useAirDesign: true,
					onclick: async () => {
						dialog.hide();
						try
						{
							await VatGridApi.delete(id);
							BX.Main.gridManager.getInstanceById(this.#options.gridId)?.reload();
						}
						catch
						{
							BX.UI.Notification.Center.notify({
								content: this.#text.error,
								autoHide: true,
								autoHideDelay: 3000,
							});
						}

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

						return {};
					},
				} as unknown as ButtonOptions),
			],
		});
		dialog.show();
	}
}
