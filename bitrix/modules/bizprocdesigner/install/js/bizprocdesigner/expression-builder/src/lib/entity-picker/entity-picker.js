import { Type } from 'main.core';
import { Dialog, type ItemOptions, type TabOptions } from 'ui.entity-selector';

// Every list the window offers - functions, modifiers, sources - is picked in the standard selector
// of the product (`ui.entity-selector`), the same dropdown with a search the rest of the designer
// opens from a field. One place builds it, so the three lists cannot drift apart in width, search or
// behaviour, and the window itself keeps no list markup of its own.

const ENTITY_ID = 'bizprocdesigner-expression';

/**
 * The tab a list is shown in when it comes as one list. A dialog without a declared tab has nowhere
 * to put the items it was given: it opens on its own "recent" tab, which is empty, and the list
 * appears only once something is typed into the search - so a tab is always declared, one for a
 * plain list and one per section for a list that comes in sections.
 */
const TAB_ID = 'items';

const DIALOG_WIDTH = 400;
const DIALOG_HEIGHT = 300;

export type PickerItem = {
	/** The value the caller gets back; unique within one list. */
	id: string,
	title: string,
	subtitle?: string,
};

export type PickerSection = {
	id: string,
	title: string,
	items: Array<PickerItem>,
};

export type PickerOptions = {
	targetNode: HTMLElement,
	/** A plain list, shown in one tab named by `tabTitle`. */
	items?: Array<PickerItem>,
	/** A list that comes in sections: one tab per section, named by the section. */
	sections?: Array<PickerSection>,
	tabTitle?: string,
	/**
	 * What the dialog is called. `main.popup` gives every dialog of the selector the same
	 * `role="dialog"`, and without a name of its own each of the three lists the window opens - the
	 * functions, the sources, the modifiers - is announced by the default name of the selector.
	 */
	ariaLabel?: string,
	/**
	 * Handed the dialog as it opens. The caller may have to close it before anything is picked - a
	 * window taken down by its host while the list stands open is the case - and the dialog is built
	 * here, so this is the one way out to it.
	 */
	onOpen?: (dialog: Dialog) => void,
};

const toItemOptions = (item: PickerItem, tabId: string): ItemOptions => {
	const options: ItemOptions = {
		id: item.id,
		entityId: ENTITY_ID,
		title: item.title,
		tabs: tabId,
		searchable: true,
	};

	if (Type.isStringFilled(item.subtitle))
	{
		options.subtitle = item.subtitle;
	}

	return options;
};

/**
 * The items and the tabs of the dialog, whichever way the list came: a plain list stands in one tab,
 * a sectioned one in a tab per section. A section with no item of its own is left out - an empty tab
 * is a promise of a list that is not there.
 */
const layOutList = (
	{ items, sections, tabTitle }: PickerOptions,
): { items: Array<ItemOptions>, tabs: Array<TabOptions> } => {
	if (Type.isArrayFilled(sections))
	{
		const filled = sections.filter((section: PickerSection) => Type.isArrayFilled(section.items));

		return {
			items: filled.flatMap(
				(section: PickerSection) => section.items.map(
					(item: PickerItem) => toItemOptions(item, section.id),
				),
			),
			tabs: filled.map((section: PickerSection) => ({ id: section.id, title: section.title })),
		};
	}

	return {
		items: (items ?? []).map((item: PickerItem) => toItemOptions(item, TAB_ID)),
		tabs: [{ id: TAB_ID, title: tabTitle ?? '' }],
	};
};

/**
 * One pick from a list, in the standard selector. Resolves with the id of the picked item, or with
 * `null` when the dialog is closed without a pick - closing is an answer of its own, and the caller
 * has to tell it from a pick to put the focus back where it came from.
 *
 * The dialog is not cacheable and is destroyed on hide: the lists it shows are built from the state
 * of the window (the catalog of the portal, the modifiers of the source in hand), and a cached one
 * would come back with the items of a previous open.
 */
export function pickOne(options: PickerOptions): Promise<?string>
{
	const { targetNode, ariaLabel, onOpen } = options;
	const { items, tabs } = layOutList(options);

	return new Promise((resolve) => {
		let picked = null;

		const dialog = new Dialog({
			targetNode,
			ariaLabel: Type.isStringFilled(ariaLabel) ? ariaLabel : null,
			width: DIALOG_WIDTH,
			height: DIALOG_HEIGHT,
			multiple: false,
			dropdownMode: true,
			enableSearch: true,
			cacheable: false,
			showAvatars: false,
			compactView: true,
			items,
			tabs,
			events: {
				'Item:onSelect': (event) => {
					picked = event.getData().item.getId();
					dialog.hide();
				},
				// One way out for both endings: a pick hides the dialog itself, so whatever the ending
				// was, the answer is given here exactly once.
				onHide: () => {
					resolve(picked);
					dialog.destroy();
				},
			},
		});

		if (Type.isFunction(onOpen))
		{
			onOpen(dialog);
		}

		dialog.show();
	});
}

/**
 * The picker as an object and not a bare export: a test replaces this one method to check what the
 * window does with the answer, without a real dialog in the document.
 */
export const EntityPicker = { pickOne };
