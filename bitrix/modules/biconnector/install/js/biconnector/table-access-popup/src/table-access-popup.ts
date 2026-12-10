import { Loc, Tag } from 'main.core';
import { Popup, PopupManager } from 'main.popup';
import { BitrixVue } from 'ui.vue3';
import { App } from './app';
import { TABLE_ACCESS_POPUP_ID } from './const';
import { type TableAccessState, fromValues, rightsOf, toValues } from './model/table-access-value';
import { Store } from './store';
import type { TableAccessAppState, TableAccessPopupParams } from './type';

const POPUP_WIDTH = 720;
const LAYER_SELECTOR = '.popup-window, .popup-window-overlay';

/**
 * Rights of a table for a role: follows the rights of its group or holds its own, and the rules of the rows the
 * role sees in it.
 * Opened by a click on a cell of the table in the permission matrix; one popup at a time.
 */
export class TableAccessPopup
{
	static open(params: TableAccessPopupParams): void
	{
		PopupManager.getPopupById(TABLE_ACCESS_POPUP_ID)?.close();

		const { tableTitle, bindElement, onApply } = params;
		const container: HTMLElement = Tag.render`<div class="--ui-context-content-light"></div>`;
		let popup: Popup | null = null;

		const app = BitrixVue.createApp(App, {
			onApply: (state: TableAccessState): void => {
				onApply(toValues(state));
				popup?.close();
			},
			onCancel: (): void => {
				popup?.close();
			},
		});
		app.use(Store.buildStore(TableAccessPopup.buildState(params)));

		popup = new Popup({
			id: TABLE_ACCESS_POPUP_ID,
			className: 'biconnector-table-access-popup',
			ariaLabel: Loc.getMessage('BI_TABLE_ACCESS_POPUP_ARIA', { '#TABLE#': tableTitle }) ?? undefined,
			focusTrap: true,
			closeByEsc: true,
			width: POPUP_WIDTH,
			overlay: true,
			closeIcon: false,
			autoHide: true,
			// The selector of rules and the window of a rule are windows of their own above the popup: a click in
			// them, or on the overlay of the window of a rule, is not a click outside.
			autoHideHandler: (event: MouseEvent): boolean => {
				return !(event.target instanceof Element && event.target.closest(LAYER_SELECTOR) !== null);
			},
			padding: 0,
			cacheable: false,
			content: container,
			events: {
				onPopupClose: (): void => {
					app.unmount();
					// the cell the popup was opened from gets the focus back, the keyboard goes on from there
					if (bindElement?.isConnected)
					{
						bindElement.focus({ preventScroll: true });
					}
				},
			},
		});

		// Mounted first: the focus trap looks for the first control within show().
		app.mount(container);
		popup.show();
	}

	static buildState(params: TableAccessPopupParams): TableAccessAppState
	{
		const value: TableAccessState = fromValues(params.values);

		return {
			table: { title: params.tableTitle ?? '', code: params.tableCode ?? '' },
			group: {
				title: params.groupTitle ?? '',
				otherTitles: [...(params.otherGroupTitles ?? [])],
				rights: params.inheritedValues ? rightsOf(params.inheritedValues) : null,
			},
			value,
			hasOwnRights: !value.isInherited,
			texts: new Map(),
			isReadOnly: params.isReadOnly === true,
			canManageRules: params.canManageRules === true,
		};
	}
}
