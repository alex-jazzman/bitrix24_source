import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { Center as NotificationCenter } from 'ui.notification';
import type { BaseEvent } from 'main.core.events';
import {
	type BaseStub,
	Dialog,
	type DialogOptions,
	type Item,
	type ItemOptions,
	type Tab,
} from 'ui.entity-selector';
import { Icon, Outline } from 'ui.icon-set.api.core';
import 'ui.system.tooltip';

import { ROW_RULE_ENTITY_ID, RULE_SELECTOR_DIALOG_ID } from '../const';
import {
	failedRuleText,
	itemOptionsToText,
	loadRules,
	loadRuleTexts,
	missingRuleText,
	type RulesAnswer,
} from '../service/rule-loader';
import { openRuleWindow, type SavedRule } from '../service/rule-window';
import type { RuleText } from '../type';

export { ROW_RULE_ENTITY_ID, RULE_SELECTOR_DIALOG_ID };
const DIALOG_WIDTH = 560;
const RULE_TAB_ID = 'rules';
const SCREEN_MARGIN = 16;
const DESCRIPTION_SLOT_CLASS = 'biconnector-table-access-rule-selector__description-slot';
const DESCRIPTION_ICON_CLASS = 'biconnector-table-access-rule-selector__description';
const DESCRIPTION_ICON_SIZE = 18;
// A rule is a filter of the rows: every one of them carries its sign. The options of an entity are keyed by the
// type of an item and hold only a part of its options.
const RULE_ITEM_OPTIONS = {
	default: {
		avatarOptions: {
			icon: Outline.FILTER,
			iconColor: 'var(--ui-color-accent-main-success)',
			bgColor: 'var(--ui-color-accent-soft-green-3)',
			borderRadius: 'var(--ui-border-radius-xs)',
		},
		// The code of the field keeps to the right edge of the line of the text, as in the popup.
		captionOptions: {
			justifyContent: 'right',
			fitContent: true,
		},
	},
} as unknown as Record<string, ItemOptions>;

export type RuleSelectorOptions = {
	tableCode: string,
	ruleIds: () => number[],
	canAdd: () => boolean,
	canManageRules: boolean,
	// The button the dialog opens under and gives the focus back to.
	targetNode: () => HTMLElement | null,
	onSelect: (ruleId: number, text: RuleText) => void,
	onDeselect: (ruleId: number) => void,
	onTexts: (texts: Map<number, RuleText>) => void,
	onLimit: () => void,
};

function toRuleText(item: Item): RuleText
{
	const fieldCode = item.getCustomData().get('fieldCode');

	return {
		text: item.getTitle(),
		fieldCode: Type.isString(fieldCode) ? fieldCode : (item.getCaption() ?? ''),
		description: getDescription(item),
	};
}

function getDescription(item: Item): string
{
	const description = item.getCustomData().get('description');

	return Type.isString(description) ? description : '';
}

/**
 * The description of a rule is a sign at the end of its line, told in a tooltip: the line keeps one height.
 * The item of the platform has no place of its own for it, so a slot goes after the caption of every node; a rule
 * without a description keeps its slot empty, and the codes of the fields stay in one column.
 */
function renderDescriptionSlot(box: HTMLElement): HTMLElement
{
	const slot: HTMLElement = Tag.render`<span class="${DESCRIPTION_SLOT_CLASS}"></span>`;
	Dom.append(slot, box);

	return slot;
}

function syncDescriptionIcons(item: Item): void
{
	const description = getDescription(item);
	for (const node of item.getNodes())
	{
		const box: HTMLElement = node.getTitleBoxContainer();
		const slot: HTMLElement = box.querySelector(`.${DESCRIPTION_SLOT_CLASS}`) ?? renderDescriptionSlot(box);

		let sign: HTMLElement | null = slot.querySelector(`.${DESCRIPTION_ICON_CLASS}`);
		if (description === '')
		{
			Dom.remove(sign);

			continue;
		}

		if (sign === null)
		{
			sign = Tag.render`
				<span
					class="${DESCRIPTION_ICON_CLASS}"
					role="img"
					data-ui-tooltip-trigger="hover"
					data-testid="biconnector-table-access-rule-selector-description"
				></span>
			`;
			Dom.append(new Icon({ icon: Outline.INFO_CIRCLE, size: DESCRIPTION_ICON_SIZE }).render(), sign);
			Dom.append(sign, slot);
		}

		Dom.attr(sign, { 'data-ui-tooltip': description, 'aria-label': description });
	}
}

/**
 * The selector of the rules of the rows of one table. Its dialog loads the texts of the rules of the cell at once:
 * the preselected rules come back as items. A rule the server does not know comes back hidden and is gone, while a
 * failed load tells nothing about the rules and keeps them.
 */
export class RuleSelector
{
	// The loader of extensions never settles on a failed network: past this time the window is reported not loaded.
	static loadTimeout: number = 15000;

	readonly #options: RuleSelectorOptions;
	readonly #dialog: Dialog;
	// The popup of the cell is gone: what comes back for it later is not put into it.
	#isDestroyed: boolean = false;
	readonly #fullHeight: number;
	#hasLoadErrors: boolean = false;

	constructor(options: RuleSelectorOptions)
	{
		this.#options = options;
		this.#dialog = this.#createDialog();
		this.#fullHeight = this.#dialog.getHeight();
	}

	getDialog(): Dialog
	{
		return this.#dialog;
	}

	/**
	 * Loads the texts of the rules of the cell without showing the dialog: only these rules are read, the list of the
	 * table is loaded by the dialog once it is shown.
	 */
	load(): void
	{
		const ruleIds = this.#options.ruleIds();
		if (ruleIds.length === 0)
		{
			return;
		}

		void loadRuleTexts(this.#options.tableCode, ruleIds).then((texts: Map<number, RuleText>) => {
			// the dialog has loaded the rules on its own meanwhile and told their texts already
			if (!this.#isDestroyed && !this.#dialog.isLoaded())
			{
				this.#options.onTexts(texts);
			}
		});
	}

	show(): void
	{
		// The dialog loads the list on its first show, and the rules of the cell are marked in it as they are now.
		if (!this.#dialog.isLoaded() && !this.#dialog.isLoading())
		{
			this.#dialog.setPreselectedItems(this.#options.ruleIds().map((id: number) => [ROW_RULE_ENTITY_ID, id]));
		}
		else if (this.#dialog.isLoaded())
		{
			this.#syncSelection();
		}

		const targetNode = this.#options.targetNode();
		if (targetNode)
		{
			this.#dialog.setTargetNode(targetNode);
			void this.#dialog.setHeight(this.#fitHeight(targetNode));
		}

		this.#dialog.show();
	}

	isOpen(): boolean
	{
		return this.#dialog.isOpen();
	}

	/**
	 * The row of the popup has taken the rule off already: the dialog only drops its mark.
	 */
	deselect(ruleId: number): void
	{
		this.#dialog.getItem([ROW_RULE_ENTITY_ID, ruleId])?.deselect({ emitEvents: false });
	}

	/**
	 * The rules of the cell change without the dialog too: the rules of the roles kept drop the chosen ones. A mark
	 * left on such a rule would take it off once more on a click, so the marks follow the cell before every show.
	 */
	#syncSelection(): void
	{
		const ruleIds: number[] = this.#options.ruleIds();
		for (const item of this.#dialog.getSelectedItems())
		{
			if (item.getEntityId() === ROW_RULE_ENTITY_ID && !ruleIds.includes(Number(item.getId())))
			{
				item.deselect({ emitEvents: false });
			}
		}

		for (const ruleId of ruleIds)
		{
			const item: Item | null = this.#dialog.getItem([ROW_RULE_ENTITY_ID, ruleId]);
			if (item && !item.isSelected())
			{
				item.select({ emitEvents: false });
			}
		}
	}

	destroy(): void
	{
		this.#isDestroyed = true;
		this.#dialog.destroy();
	}

	/**
	 * The dialog keeps its height where it fits under the button or above it. The popup of the platform measures the
	 * room above in the page rather than on the screen: on a scrolled page it opens the dialog above the screen, and
	 * the focus of its search scrolls the page and the popup of the cell away. On a short screen the dialog is cut to
	 * the larger room, so it opens there and stays in view.
	 */
	#fitHeight(targetNode: HTMLElement): number
	{
		const rect: DOMRect = targetNode.getBoundingClientRect();
		const roomBelow: number = window.innerHeight - rect.bottom - SCREEN_MARGIN;
		const roomAbove: number = rect.top - SCREEN_MARGIN;
		if (roomBelow >= this.#fullHeight || roomAbove >= this.#fullHeight)
		{
			return this.#fullHeight;
		}

		return Math.max(Math.floor(Math.max(roomBelow, roomAbove)), 1);
	}

	#createDialog(): Dialog
	{
		const options: Partial<DialogOptions> = {
			id: RULE_SELECTOR_DIALOG_ID,
			width: DIALOG_WIDTH,
			multiple: true,
			dropdownMode: true,
			enableSearch: true,
			tagSelectorOptions: {
				placeholder: Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_SEARCH') ?? '',
			},
			hideOnSelect: false,
			cacheable: true,
			// The rules of the cell are not preselected here: a dialog with preselected items loads the whole list
			// of the table at once, and the popup needs only their texts until the list is asked for.
			entities: [
				{
					id: ROW_RULE_ENTITY_ID,
					options: { tableCode: this.#options.tableCode },
					dynamicLoad: true,
					dynamicSearch: true,
					itemOptions: RULE_ITEM_OPTIONS,
					// The text of a rule names the field and its values: the search goes by the code of the field
					// alone, as on the server.
					searchFields: [
						{ name: 'title', type: 'string', system: true, searchable: false },
						{ name: 'subtitle', type: 'string', system: true, searchable: false },
						{ name: 'caption', type: 'string', system: true, searchable: true },
					],
				},
			],
			...(this.#options.canManageRules ? { footer: [this.#renderCreateButton()] } : {}),
			popupOptions: {
				className: 'biconnector-table-access-rule-selector',
				events: {
					onShow: (): void => {
						this.#syncDescriptionIcons();
						this.#setExpanded(true);
					},
					onClose: (): void => {
						this.#setExpanded(false);
						// The popup closes after its own handlers have run: the focus is read once it is done.
						setTimeout(() => this.#returnFocus());
					},
					// Some browsers keep the focus in the search hidden by the closing animation, or give it back
					// there: the focus is checked again once the popup is gone.
					onAfterClose: (): void => this.#returnFocus(),
				},
			},
			events: {
				onLoad: (): void => this.#handleLoad(),
				onLoadError: (): void => this.#handleLoadError(),
				// the results of a search are nodes of their own
				onSearch: (): void => this.#syncDescriptionIcons(),
				'SearchTab:onLoad': (): void => this.#syncDescriptionIcons(),
				'Entity:onError': (): void => {
					this.#hasLoadErrors = true;
				},
				'Item:onBeforeSelect': (event: BaseEvent): void => {
					if (!this.#options.canAdd())
					{
						event.preventDefault();
						this.#options.onLimit();
					}
				},
				'Item:onSelect': (event: BaseEvent): void => {
					const item: Item = event.getData().item;
					this.#options.onSelect(Number(item.getId()), toRuleText(item));
				},
				'Item:onDeselect': (event: BaseEvent): void => {
					const item: Item = event.getData().item;
					this.#options.onDeselect(Number(item.getId()));
				},
			},
		};
		const targetNode: HTMLElement | null = this.#options.targetNode();
		if (targetNode !== null)
		{
			options.targetNode = targetNode;
		}

		return new Dialog(options as DialogOptions);
	}

	#syncDescriptionIcons(): void
	{
		for (const item of this.#dialog.getItems())
		{
			if (item.getEntityId() === ROW_RULE_ENTITY_ID)
			{
				syncDescriptionIcons(item);
			}
		}
	}

	#handleLoad(): void
	{
		this.#syncDescriptionIcons();
		this.#setEmptyStub(this.#hasLoadErrors);
		const ruleIds = this.#options.ruleIds();
		const texts: Map<number, RuleText> = new Map();
		for (const ruleId of ruleIds)
		{
			const item: Item | null = this.#dialog.getItem([ROW_RULE_ENTITY_ID, ruleId]);
			if (item && !item.isHidden())
			{
				texts.set(ruleId, toRuleText(item));
			}
			else
			{
				texts.set(ruleId, this.#hasLoadErrors ? failedRuleText() : missingRuleText());
			}
		}

		// A rule taken off in the popup while the dialog was loading is preselected still: its mark is dropped.
		for (const item of this.#dialog.getSelectedItems())
		{
			if (!ruleIds.includes(Number(item.getId())))
			{
				item.deselect({ emitEvents: false });
			}
		}

		this.#options.onTexts(texts);
	}

	/**
	 * The tab of the rules comes from the server with the stub of an empty category: it tells instead that the table
	 * has no rules yet, or that they were not read. A dialog open during the load may show the old stub already.
	 */
	#setEmptyStub(isFailed: boolean): void
	{
		const tab: Tab | null = this.#dialog.getTab(RULE_TAB_ID);
		if (tab === null)
		{
			return;
		}

		const oldStub: BaseStub | null = tab.getStub();
		const isShown: boolean = oldStub !== null && oldStub.getOuterContainer().isConnected;
		oldStub?.hide();
		const titleCode: string = isFailed
			? 'BI_TABLE_ACCESS_POPUP_RULES_LOAD_FAILED'
			: 'BI_TABLE_ACCESS_POPUP_RULES_NOT_CREATED'
		;
		tab.setStub(true, { title: Loc.getMessage(titleCode) ?? '' });
		if (isShown)
		{
			tab.getStub()?.show();
		}
	}

	#handleLoadError(): void
	{
		const texts: Map<number, RuleText> = new Map();
		for (const ruleId of this.#options.ruleIds())
		{
			texts.set(ruleId, failedRuleText());
		}

		this.#options.onTexts(texts);
	}

	#renderCreateButton(): HTMLElement
	{
		const button: HTMLElement = Tag.render`
			<button
				type="button"
				class="ui-selector-footer-link ui-selector-footer-link-add"
				data-testid="biconnector-table-access-rule-create"
			></button>
		`;
		button.textContent = Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_CREATE') ?? '';
		Event.bind(button, 'click', () => this.#openRulePopup());

		return button;
	}

	#openRulePopup(): void
	{
		openRuleWindow({
			tableCode: this.#options.tableCode,
			timeout: RuleSelector.loadTimeout,
			// a rule made for a closed popup would have no cell to go into
			isCancelled: (): boolean => this.#isDestroyed,
			// The window gives the focus back to what held it on opening, and the footer of the dialog is hidden
			// by then: without the button of the cell the next Esc goes past the popup and closes the slider.
			onBeforeOpen: (): void => this.#options.targetNode()?.focus({ preventScroll: true }),
			onSaved: (rule: SavedRule): void => this.#handleSaved(rule),
		}).catch(() => {
			NotificationCenter.notify({
				content: Text.encode(Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_WINDOW_FAILED') ?? ''),
				autoHideDelay: 5000,
			});
		});
	}

	/**
	 * The window of a chosen rule, to change it. The text of the saved rule replaces the one of its row; a rule moved
	 * to another table, or deleted meanwhile, is no rule of this table any more.
	 */
	editRule(ruleId: number): void
	{
		openRuleWindow({
			id: ruleId,
			tableCode: this.#options.tableCode,
			timeout: RuleSelector.loadTimeout,
			isCancelled: (): boolean => this.#isDestroyed,
			// The rule is opened from its row in the popup, which keeps the focus to come back to.
			onBeforeOpen: (): void => {},
			onSaved: (rule: SavedRule): void => this.#handleEdited(rule),
			onGone: (): void => this.#options.onTexts(new Map([[ruleId, missingRuleText()]])),
		}).catch(() => {
			NotificationCenter.notify({
				content: Text.encode(Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_WINDOW_FAILED') ?? ''),
				autoHideDelay: 5000,
			});
		});
	}

	#handleEdited(rule: SavedRule): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		if (rule.tableCode !== this.#options.tableCode)
		{
			this.#options.onTexts(new Map([[rule.id, missingRuleText()]]));

			return;
		}

		void this.#loadItem(rule.id).then((itemOptions: ItemOptions | null) => {
			if (this.#isDestroyed)
			{
				return;
			}

			if (itemOptions === null)
			{
				this.#options.onTexts(new Map([[rule.id, failedRuleText()]]));

				return;
			}

			// The list of the dialog shows the rule as it is now, too.
			const item: Item | null = this.#dialog.getItem(itemOptions);
			if (item)
			{
				item.setTitle(itemOptions.title);
				item.getCustomData().set('description', itemOptions.customData?.description ?? '');
				syncDescriptionIcons(item);
			}

			this.#options.onTexts(new Map([[rule.id, itemOptionsToText(itemOptions)]]));
		});
	}

	/**
	 * A saved rule is in the list of rules already, whatever happens to the popup; it goes into the cell while there
	 * is room. Its text is built by the server, so the item is asked from the provider like any other.
	 */
	#handleSaved(rule: SavedRule): void
	{
		if (this.#isDestroyed || rule.tableCode !== this.#options.tableCode)
		{
			return;
		}

		void this.#loadItem(rule.id).then((itemOptions: ItemOptions | null) => {
			if (this.#isDestroyed)
			{
				return;
			}

			if (itemOptions === null)
			{
				if (this.#options.canAdd())
				{
					this.#options.onSelect(rule.id, failedRuleText());
				}
				else
				{
					this.#options.onLimit();
				}

				return;
			}

			const item: Item = this.#dialog.getItem(itemOptions) ?? this.#dialog.addItem(itemOptions);
			syncDescriptionIcons(item);
			// The select checks the limit on its own and reports it.
			item.select();
		});
	}

	#loadItem(ruleId: number): Promise<ItemOptions | null>
	{
		return loadRules(this.#options.tableCode, [ruleId])
			.then(({ items }: RulesAnswer) => items.get(ruleId) ?? null)
		;
	}

	// The dialog does not mark the button it is opened from.
	#setExpanded(isExpanded: boolean): void
	{
		const targetNode: HTMLElement | null = this.#options.targetNode();
		if (targetNode)
		{
			Dom.attr(targetNode, 'aria-expanded', isExpanded ? 'true' : 'false');
		}
	}

	/**
	 * The dialog has no trap of its own: closed by Esc, it leaves the focus in its hidden search, so the focus
	 * goes back to the button it was opened from. A click outside has put the focus where it landed already.
	 */
	#returnFocus(): void
	{
		const active: Element | null = document.activeElement;
		const container: HTMLElement = this.#dialog.getPopup().getPopupContainer();
		if (active === null || active === document.body || container.contains(active))
		{
			this.#options.targetNode()?.focus({ preventScroll: true });
		}
	}
}
