import { Dom, Event, Loc, Runtime, Text, Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { type Popup as PopupClass } from 'main.popup';
import {
	type AirButtonStyle as AirButtonStyleValue,
	type Button as ButtonClass,
	type ButtonSize as ButtonSizeValue,
} from 'ui.buttons';
import 'ui.notification';

import { BulkOperation, type DraftGrid } from '../feature/bulk-operation/bulk-operation';
import {
	collectEditedRows,
	collectSelectedIds,
	collectVisibleIds,
	type SelectedGrid,
} from '../feature/selected-operation/selected-operation';
import { productPropertyGridApi } from '../infrastructure/service/product-property-grid/product-property-grid';
import { type ProductPropertyFilter } from '../infrastructure/service/product-property-grid/types';
import { formatCount } from '../lib/format-count';

export type ProductPropertyGridOptions = {
	gridId: string,
	filterId: string,
	editUrl: string,
	scopeCount: number,
	filter: ProductPropertyFilter,
};

type GridInstance = { getId: () => string, getContainer: () => HTMLElement };
type ActionGrid = SelectedGrid & DraftGrid & {
	getContainer?: () => HTMLElement,
	getActionsPanel?: () => {
		getForAllCheckbox?: () => HTMLInputElement | null,
		hideControl?: (id: string) => void,
		showControl?: (id: string) => void,
	} | null,
};

const editButtonId = 'grid_edit_button';

export class ProductPropertyGrid
{
	static #instances: Map<string, ProductPropertyGrid> = new Map();
	#options: ProductPropertyGridOptions;
	#bulk: BulkOperation;
	#deletingRow = false;
	#deleteDialogLoading = false;
	#editHiddenForAll = false;
	#destroyed = false;
	#sliderEventEmitter: typeof EventEmitter;

	private constructor(options: ProductPropertyGridOptions)
	{
		this.#options = options;
		this.#bulk = new BulkOperation(options.gridId, () => this.reload());
		const rootWindow = window.top as Window & {
			BX?: { Event?: { EventEmitter?: typeof EventEmitter } },
		};
		this.#sliderEventEmitter = rootWindow.BX?.Event?.EventEmitter ?? EventEmitter;
		this.#sliderEventEmitter.subscribe('SidePanel.Slider:onCloseComplete', this.#onSliderClose);
		this.#sliderEventEmitter.subscribe('SidePanel.Slider:onDestroy', this.#onSliderDestroy);
		EventEmitter.subscribe('CRM:ProductPropertyGrid:deleteRow', this.#onDeleteRow);
		EventEmitter.subscribe('CRM:ProductPropertyGrid:deleteSelected', this.#onDeleteSelected);
		EventEmitter.subscribe('CRM:ProductPropertyGrid:editSelected', this.#onEditSelected);
		EventEmitter.subscribe('CRM:ProductPropertyGrid:deleteAll', this.#onDeleteAll);
		EventEmitter.subscribe('Grid::updated', this.#onGridUpdated);
		EventEmitter.subscribe('Grid::allRowsSelected', this.#onSelectionChanged);
		EventEmitter.subscribe('Grid::allRowsUnselected', this.#onSelectionChanged);
		EventEmitter.subscribe('BX.Main.Grid:onBeforeReload', this.#onBeforeGridReload);
		Event.bind(document, 'click', this.#onEditClick, true);
		Event.bind(window, 'pagehide', this.#onPageHide);
		this.#bulk.restoreDrafts(this.#grid());
		void this.#bulk.recover();
		this.#syncEditAction();
	}

	static init(options: ProductPropertyGridOptions): ProductPropertyGrid
	{
		const existing = ProductPropertyGrid.#instances.get(options.gridId);
		if (existing)
		{
			existing.#options = options;

			return existing;
		}

		const instance = new ProductPropertyGrid(options);
		ProductPropertyGrid.#instances.set(options.gridId, instance);

		return instance;
	}

	get scopeCount(): number
	{
		return this.#options.scopeCount;
	}

	reload(): void
	{
		BX.Main.gridManager.getInstanceById(this.#options.gridId)?.reload();
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		this.#sliderEventEmitter.unsubscribe('SidePanel.Slider:onCloseComplete', this.#onSliderClose);
		this.#sliderEventEmitter.unsubscribe('SidePanel.Slider:onDestroy', this.#onSliderDestroy);
		EventEmitter.unsubscribe('CRM:ProductPropertyGrid:deleteRow', this.#onDeleteRow);
		EventEmitter.unsubscribe('CRM:ProductPropertyGrid:deleteSelected', this.#onDeleteSelected);
		EventEmitter.unsubscribe('CRM:ProductPropertyGrid:editSelected', this.#onEditSelected);
		EventEmitter.unsubscribe('CRM:ProductPropertyGrid:deleteAll', this.#onDeleteAll);
		EventEmitter.unsubscribe('Grid::updated', this.#onGridUpdated);
		EventEmitter.unsubscribe('Grid::allRowsSelected', this.#onSelectionChanged);
		EventEmitter.unsubscribe('Grid::allRowsUnselected', this.#onSelectionChanged);
		EventEmitter.unsubscribe('BX.Main.Grid:onBeforeReload', this.#onBeforeGridReload);
		Event.unbind(document, 'click', this.#onEditClick, true);
		Event.unbind(window, 'pagehide', this.#onPageHide);
		this.#bulk.destroy();
		ProductPropertyGrid.#instances.delete(this.#options.gridId);
	}

	#onSliderDestroy = (event: BaseEvent): void => {
		const sliderEvent = event.getData()?.[0] as {
			getSlider?: () => { getFrameWindow?: () => Window | null },
		} | undefined;
		if (sliderEvent?.getSlider?.()?.getFrameWindow?.() !== window)
		{
			return;
		}

		this.#persistDrafts();
		this.destroy();
	};

	#onSliderClose = (event: BaseEvent): void => {
		const sliderEvent = event.getData()?.[0] as {
			getSlider?: () => {
				getUrl?: () => string,
				getData?: () => { get?: (key: string) => unknown },
			},
		} | undefined;
		const slider = sliderEvent?.getSlider?.();
		const sliderUrl = slider?.getUrl?.();
		if (!Type.isStringFilled(sliderUrl))
		{
			return;
		}

		const sliderAddress = new URL(sliderUrl, window.location.href);
		const editAddress = new URL(this.#options.editUrl, window.location.href);
		if (
			sliderAddress.origin === editAddress.origin
			&& sliderAddress.pathname === editAddress.pathname
			&& slider?.getData?.()?.get?.('crmProductPropertySaveSucceeded') === true
		)
		{
			this.reload();
		}
	};

	#onDeleteRow = (event: BaseEvent): void => {
		const id = Number((event.getData() as { id?: number })?.id);
		if (!Number.isSafeInteger(id) || id <= 0 || this.#deletingRow)
		{
			return;
		}

		const restoreFocus = this.#grid()?.getContainer?.()?.querySelector<HTMLElement>(
			`.main-grid-row-body[data-id="${id}"] .main-grid-row-action-button`,
		) ?? null;
		this.#confirmDelete('DELETE_ROW_CONFIRM', 'DELETE_ROW_CONTENT', { '#ID#': String(id) }, () => {
			this.#deletingRow = true;
			void productPropertyGridApi.deleteRow(id).then(() => {
				this.reload();
			}).catch(() => {
				this.#notify('DELETE_FAILED');
			}).finally(() => {
				this.#deletingRow = false;
			});
		}, restoreFocus);
	};

	#onDeleteSelected = (): void => {
		const grid = this.#grid();
		if (!grid)
		{
			return;
		}

		if (grid.getActionsPanel?.()?.getForAllCheckbox?.()?.checked)
		{
			EventEmitter.emit('CRM:ProductPropertyGrid:deleteAll', {
				scopeCount: this.#options.scopeCount,
				filter: this.#options.filter,
			});

			return;
		}

		const ids = collectSelectedIds(grid);
		if (ids.length === 0)
		{
			this.#notify('NOTHING_SELECTED');

			return;
		}

		this.#confirmDelete('DELETE_SELECTED_CONFIRM', 'DELETE_SELECTED_CONTENT', { '#COUNT#': formatCount(ids.length) }, () => {
			void this.#bulk.run({ mode: 'deleteSelected', ids });
		}, grid.getContainer?.()?.querySelector<HTMLElement>('#grid_remove_button_control') ?? null);
	};

	#onEditSelected = (): void => {
		const grid = this.#grid();
		if (!grid)
		{
			return;
		}

		if (grid.getActionsPanel?.()?.getForAllCheckbox?.()?.checked)
		{
			this.#notify('EDIT_ALL_UNSUPPORTED');

			return;
		}

		if (collectSelectedIds(grid).length === 0)
		{
			this.#notify('NOTHING_SELECTED');

			return;
		}

		const scope = this.#bulk.filterPreviouslySavedRows({ mode: 'editSelected', rows: collectEditedRows(grid) });
		if (scope.mode === 'editSelected' && scope.rows.length > 0)
		{
			void this.#bulk.run(scope);
		}
	};

	#onDeleteAll = (event: BaseEvent): void => {
		const { scopeCount, filter } = event.getData() as { scopeCount: number, filter: unknown };
		const normalizedFilter = this.#normalizeClientFilter(filter);
		if (!Number.isSafeInteger(scopeCount) || scopeCount <= 0 || normalizedFilter === null)
		{
			return;
		}

		this.#confirmDelete('DELETE_ALL_CONFIRM', 'DELETE_BULK_CONTENT', { '#COUNT#': formatCount(scopeCount) }, () => {
			void this.#bulk.run({ mode: 'deleteAll', filter: normalizedFilter });
		}, this.#grid()?.getContainer?.()?.querySelector<HTMLElement>('#grid_remove_button_control') ?? null);
	};

	async #confirmDelete(
		titleKey: string,
		contentKey: string,
		replacements: Record<string, string>,
		onConfirm: () => void,
		restoreFocus: HTMLElement | null,
	): Promise<void>
	{
		if (this.#deleteDialogLoading)
		{
			return;
		}

		this.#deleteDialogLoading = true;
		try
		{
			const [popupExtension, buttonExtension] = await Promise.all([
				Runtime.loadExtension('main.popup'),
				Runtime.loadExtension('ui.buttons'),
			]) as unknown as [
				{ Popup: typeof PopupClass },
				{
					AirButtonStyle: typeof AirButtonStyleValue,
					Button: typeof ButtonClass,
					ButtonSize: typeof ButtonSizeValue,
				},
			];
			const { Popup } = popupExtension;
			const { AirButtonStyle, Button, ButtonSize } = buttonExtension;
			const title = this.#message(titleKey, replacements);
			const dialog = new Popup({
				titleBar: title,
				ariaLabel: title,
				content: Dom.create('div', {
					text: this.#message(contentKey, replacements),
					attrs: { 'data-testid': 'crm-product-property-delete-dialog-content' },
				}),
				buttons: [
					new Button({
						text: this.#message('DELETE_DIALOG_DELETE'),
						size: ButtonSize.LARGE,
						style: AirButtonStyle.FILLED,
						useAirDesign: true,
						dataset: { testid: 'crm-product-property-delete-dialog-confirm' },
						onclick: (): {} => {
							dialog.close();
							onConfirm();

							return {};
						},
					} as any),
					new Button({
						text: this.#message('DELETE_DIALOG_CANCEL'),
						size: ButtonSize.LARGE,
						style: AirButtonStyle.OUTLINE,
						useAirDesign: true,
						dataset: { testid: 'crm-product-property-delete-dialog-cancel', autofocus: '' },
						onclick: (): {} => {
							dialog.close();

							return {};
						},
					} as any),
				],
				closeIcon: true,
				closeByEsc: true,
				autoHide: true,
				overlay: true,
				cacheable: false,
				focusTrap: { initialFocus: '[data-autofocus]', restoreFocus: restoreFocus ?? true },
			});
			dialog.show();
		}
		catch
		{
			this.#notify('DELETE_FAILED');
		}
		finally
		{
			this.#deleteDialogLoading = false;
		}
	}

	#grid(): ActionGrid | null
	{
		return BX.Main?.gridManager?.getInstanceById?.(this.#options.gridId) as ActionGrid | null;
	}

	#persistDrafts(): void
	{
		const grid = this.#grid();
		if (grid)
		{
			this.#bulk.persistDrafts(collectEditedRows(grid), collectVisibleIds(grid));
		}
	}

	#onPageHide = (event: PageTransitionEvent): void => {
		this.#persistDrafts();
		if (!event.persisted)
		{
			this.destroy();
		}
	};

	#onBeforeGridReload = (event: BaseEvent): void => {
		const [grid] = event.getData() as [GridInstance?];
		if (grid?.getId?.() === this.#options.gridId)
		{
			this.#persistDrafts();
		}
	};

	#message(suffix: string, replacements?: Record<string, string>): string
	{
		return Loc.getMessage(`CRM_PRODUCT_PROPERTY_GRID_${suffix}`, replacements) ?? '';
	}

	#normalizeClientFilter(filter: unknown): ProductPropertyFilter | null
	{
		const normalized = Array.isArray(filter) && filter.length === 0 ? {} : filter;

		return Type.isPlainObject(normalized) ? normalized as ProductPropertyFilter : null;
	}

	#notify(suffix: string): void
	{
		BX.UI.Notification.Center.notify({ content: Text.encode(this.#message(suffix)) });
	}

	#onSelectionChanged = (): void => {
		this.#syncEditAction();
	};

	#syncEditAction(): void
	{
		const panel = this.#grid()?.getActionsPanel?.();
		if (!panel)
		{
			return;
		}

		if (panel.getForAllCheckbox?.()?.checked)
		{
			if (panel.hideControl)
			{
				panel.hideControl(editButtonId);
				this.#editHiddenForAll = true;
			}
		}
		else if (this.#editHiddenForAll && panel.showControl)
		{
			panel.showControl(editButtonId);
			this.#editHiddenForAll = false;
		}
	}

	#onGridUpdated = (event: BaseEvent): void => {
		const [grid] = event.getData() as [GridInstance?];
		if (grid?.getId?.() !== this.#options.gridId)
		{
			return;
		}
		this.#syncEditAction();
		this.#bulk.restoreDrafts(this.#grid());

		const scope = grid.getContainer()?.querySelector<HTMLElement>(
			'[data-role="crm-product-property-grid-scope"]',
		);
		const count = Number(scope?.dataset.scopeCount);
		if (!scope || !Number.isSafeInteger(count) || count < 0)
		{
			return;
		}

		let filter: unknown = null;
		try
		{
			filter = JSON.parse(scope.dataset.filter ?? '');
		}
		catch
		{
			return;
		}

		const normalizedFilter = this.#normalizeClientFilter(filter);
		if (normalizedFilter === null)
		{
			return;
		}

		this.#options = {
			...this.#options,
			scopeCount: count,
			filter: normalizedFilter,
		};
	};

	#onEditClick = (event: MouseEvent): void => {
		const target = event.target;
		if (!Type.isElementNode(target))
		{
			return;
		}

		const editButton = target.closest('#grid_edit_button_control');
		const grid = this.#grid();
		if (
			editButton
			&& grid?.getContainer?.()?.contains(editButton)
			&& grid.getActionsPanel?.()?.getForAllCheckbox?.()?.checked
		)
		{
			event.preventDefault();
			event.stopImmediatePropagation();
			this.#notify('EDIT_ALL_UNSUPPORTED');
		}
	};
}

const scannedOptions = new WeakMap<HTMLElement, string>();

function scanGrid(): void
{
	document.querySelectorAll<HTMLElement>('[data-role="crm-product-property-grid"]')
		.forEach((node) => {
			const options = node.dataset.options;
			if (!options || scannedOptions.get(node) === options)
			{
				return;
			}

			try
			{
				ProductPropertyGrid.init(JSON.parse(options) as ProductPropertyGridOptions);
				scannedOptions.set(node, options);
			}
			catch
			{
				// The component may still be replacing its markup; the next scan will retry.
			}
		});
}

function bootstrap(): void
{
	if (!document.body)
	{
		Event.bindOnce(document, 'DOMContentLoaded', bootstrap);

		return;
	}

	scanGrid();
	new MutationObserver(scanGrid).observe(document.body, { childList: true, subtree: true });
}

bootstrap();
