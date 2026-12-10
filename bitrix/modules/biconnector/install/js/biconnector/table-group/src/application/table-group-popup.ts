import { Dom, Event, Loc, Tag } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Popup, PopupManager } from 'main.popup';
import { BitrixVue } from 'ui.vue3';
import { FocusNavigator } from 'ui.a11y';
import {
	TABLE_GROUP_POPUP_ID,
	type Table,
	type TableGroup,
	type TableGroupAppParams,
	type TableGroupAppState,
	TableGroupPopupEvent,
	TableGroupType,
} from '../const/type';
import { Store } from '../model/group-store';
import { App } from './app';

const NEW_GROUP_ID = 'new_T0';
const POPUP_CLASS = 'biconnector-table-group-popup';

const buildState = (appParams: TableGroupAppParams): TableGroupAppState => {
	const group: TableGroup = appParams.groups.find((item: TableGroup) => item.id === appParams.groupId) ?? {
		id: NEW_GROUP_ID,
		name: '',
		type: TableGroupType.custom,
		tableCodes: [],
	};

	return {
		group,
		otherGroups: appParams.groups.filter((item: TableGroup) => item.id !== group.id),
		tables: new Map(appParams.tables.map((table: Table) => [table.code, table])),
		saveEnabled: appParams.saveEnabled === true,
	};
};

export class TableGroupPopup
{
	static open(appParams: TableGroupAppParams): void
	{
		const store = Store.buildStore(buildState(appParams));
		const app = BitrixVue.createApp(App);
		app.use(store);
		app.provide('escapeLock', {
			lock: (): void => TableGroupPopup.lockEscape(),
			unlock: (options: { byEscape?: boolean } = {}): void => TableGroupPopup.unlockEscape(options),
		});

		const container: HTMLElement = Tag.render`
			<div class="biconnector-table-group --ui-context-content-light"></div>
		`;

		const popup = new Popup({
			id: TABLE_GROUP_POPUP_ID,
			// The class reaches the content container of the popup: the application fills its height
			// instead of the popup growing with the list.
			className: POPUP_CLASS,
			ariaLabel: Loc.getMessage('BI_TABLE_GROUP_POPUP_ARIA') ?? undefined,
			focusTrap: {
				initialFocus: (): HTMLElement | null => TableGroupPopup.focusOnOpen(container),
			},
			closeByEsc: true,
			width: 800,
			height: 560,
			overlay: true,
			closeIcon: false,
			autoHide: true,
			padding: 0,
			cacheable: false,
			content: container,
			events: {
				onPopupClose: () => {
					EventEmitter.emit(TableGroupPopupEvent.PopupClose, {
						group: store.getters.groupData,
						isTitleEdited: store.getters.isTitleEdited,
						isTableListEdited: store.getters.isTableListEdited,
					});

					app.unmount();
				},
			},
		});

		// Mounted first: the focus trap of a popup with no animation looks for the first control within show().
		app.mount(container);
		popup.show();
	}

	/**
	 * The window opened by the pointer still shows where the focus has landed: the browser draws no
	 * :focus-visible after a click, so the first control carries a mark of its own until it loses the focus.
	 */
	static focusOnOpen(container: HTMLElement): HTMLElement | null
	{
		const target: HTMLElement | null = FocusNavigator.getFirst(container);
		if (!target)
		{
			return null;
		}

		Dom.attr(target, 'data-bic-initial-focus', 'true');
		Event.bind(target, 'blur', () => Dom.attr(target, 'data-bic-initial-focus', null), { once: true });
		target.focus({ preventScroll: true });

		return target;
	}

	/**
	 * Keeps the window open on Esc while a nested state of it, such as the editing of the name, owns the key.
	 */
	static lockEscape(): void
	{
		PopupManager.getPopupById(TABLE_GROUP_POPUP_ID)?.setClosingByEsc(false);
	}

	/**
	 * The window closes on the keyup of Esc, so a nested state left by the keydown of Esc gives the key back
	 * to the window only once that Esc is released.
	 */
	static unlockEscape({ byEscape = false }: { byEscape?: boolean } = {}): void
	{
		const unlock = (): void => {
			PopupManager.getPopupById(TABLE_GROUP_POPUP_ID)?.setClosingByEsc(true);
		};

		if (!byEscape)
		{
			unlock();

			return;
		}

		const onKeyUp = (event: KeyboardEvent): void => {
			if (event.key !== 'Escape')
			{
				return;
			}

			Event.unbind(document, 'keyup', onKeyUp, true);
			unlock();
		};
		Event.bind(document, 'keyup', onKeyUp, true);
	}
}
