import { Dom, Loc, Tag } from 'main.core';
import { Popup, PopupManager } from 'main.popup';
import { BitrixVue } from 'ui.vue3';
import { App } from './app';
import { TABLE_ACCESS_POPUP_ID } from './const';
import { type TableAccessState, fromValues, rightsOf, RULE_VALUE_PATTERN, toValues } from './model/table-access-value';
import { Store } from './store';
import type { RuleText, TableAccessAppState, TableAccessPopupParams } from './type';

const POPUP_WIDTH = 560;
// The least room between the window and the edges of the screen.
const SCREEN_GAP = 8;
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

		const store = Store.buildStore(TableAccessPopup.buildState(params));
		const app = BitrixVue.createApp(App, {
			onApply: (state: TableAccessState): void => {
				// Kept rights of the roles are not set: the values bring the rules only.
				const values: Set<string> = toValues(state);
				onApply(
					store.state.areRightsMixed
						? new Set([...values].filter((value: string) => RULE_VALUE_PATTERN.test(value)))
						: values,
					TableAccessPopup.ruleTextsOf(state.ruleIds, store.state.texts),
					{ keepRoleRules: store.state.keepRoleRules },
				);
				popup?.close();
			},
			onCancel: (): void => {
				popup?.close();
			},
		});
		app.use(store);

		popup = new Popup({
			id: TABLE_ACCESS_POPUP_ID,
			className: 'biconnector-table-access-popup',
			ariaLabel: TableAccessPopup.getAriaLabel(params) ?? undefined,
			focusTrap: true,
			closeByEsc: true,
			width: POPUP_WIDTH,
			overlay: true,
			// The window stands still on the screen and the page under it does not scroll.
			fixed: true,
			disableScroll: true,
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
		TableAccessPopup.keepOnScreen(popup);
	}

	// A rule gone or not loaded has no text to tell.
	static ruleTextsOf(ruleIds: number[], texts: Map<number, RuleText>): Map<number, string>
	{
		const known: Map<number, string> = new Map();
		for (const ruleId of ruleIds)
		{
			const text: RuleText | undefined = texts.get(ruleId);
			if (text && !text.isMissing && !text.isFailed && text.text !== '')
			{
				known.set(ruleId, text.text);
			}
		}

		return known;
	}

	/**
	 * The window grows with the rules added to it and stays in the middle of the screen; once it no longer fits,
	 * it keeps the gap at the top edge and its cards scroll.
	 */
	static keepOnScreen(popup: Popup): void
	{
		const node: HTMLElement = popup.getPopupContainer();
		const observer = new ResizeObserver((): void => {
			const top: number = Math.max(SCREEN_GAP, (window.innerHeight - node.offsetHeight) / 2);
			Dom.style(node, 'top', `${top}px`);
		});
		observer.observe(node);
		popup.subscribeOnce('onClose', (): void => observer.disconnect());
	}

	// The dialog of several roles says so in its name: the count of the roles is read out with the table.
	static getAriaLabel(params: TableAccessPopupParams): string | null | undefined
	{
		if (params.roleScope)
		{
			return Loc.getMessage('BI_TABLE_ACCESS_POPUP_ARIA_ALL_ROLES', {
				'#TABLE#': params.tableTitle,
				'#COUNT#': String(params.roleScope.count),
			});
		}

		return Loc.getMessage('BI_TABLE_ACCESS_POPUP_ARIA', { '#TABLE#': params.tableTitle });
	}

	static buildState(params: TableAccessPopupParams): TableAccessAppState
	{
		// The rights and the rules the roles all share come in the values and stay chosen, or applying without
		// a change would take them away. Different rights choose no mode, different rules choose no rule.
		const roleScope: { count: number } | null = params.roleScope
			? { count: Number(params.roleScope.count) }
			: null;
		const areRightsMixed: boolean = roleScope !== null && params.hasDifferentRights === true;
		let value: TableAccessState = fromValues(params.values);
		if (roleScope)
		{
			value = {
				...(areRightsMixed ? { isInherited: false, view: false, edit: false, export: false } : value),
				ruleIds: params.hasDifferentRules === true ? [] : value.ruleIds,
			};
		}
		const inheritedValues: Iterable<string> | null = roleScope ? null : (params.inheritedValues ?? null);

		return {
			table: { title: params.tableTitle ?? '', code: params.tableCode ?? '' },
			role: { title: params.roleTitle ?? '' },
			group: {
				title: params.groupTitle ?? '',
				otherTitles: [...(params.otherGroupTitles ?? [])],
				rights: inheritedValues ? rightsOf(inheritedValues) : null,
			},
			value,
			hasOwnRights: !value.isInherited,
			texts: new Map(),
			isReadOnly: params.isReadOnly === true,
			canManageRules: params.canManageRules === true,
			roleScope,
			hasDifferentRules: roleScope !== null && params.hasDifferentRules === true,
			hasDifferentRights: areRightsMixed,
			areRightsMixed,
			// Different rules of the roles are kept until the rules of the window are changed.
			keepRoleRules: roleScope !== null && params.hasDifferentRules === true,
		};
	}
}
