import { Dom, Event, Loc, Text, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { MenuManager, type MenuItemOptions, type MenuOptions } from 'main.popup';
import {
	TagSelector,
	type Dialog,
	type DialogOptions,
	type EntityOptions,
	type Item,
	type ItemId,
} from 'ui.entity-selector';
import { InputDesign, InputSize } from 'ui.system.input';
// the formats of the currencies and the base one (the phrase CURRENCY), as the card takes them
import 'core_money_editor';
import 'date';
import 'ui.icon-set.outline';

import { MoneyEditor } from 'currency.money-editor';

import { EntityEditorBaseAddressField } from 'crm.entity-editor.field.address.base';
import { PhoneNumberInput } from 'crm.entity-editor.field.phone-number-input';

import { FieldType, isKnownType } from '../../const/field-type';
import { addressListOf, listOf, objectOf, stringOf } from '../../lib/address-value/address-value';
import { type FieldDescriptor, type MultifieldItem } from '../../model/related-entity/types';

const EXTENSION_NAME = 'crm.entity-editor.field.related-fields';
// the contexts of the selector dialogs: their recent items are kept apart from the other selectors
const USER_CONTEXT = 'CRM_RELATED_FIELDS_USER';
const ENTITY_CONTEXT = 'CRM_RELATED_FIELDS_ENTITY';
const PHONE_CONTEXT = 'CRM_ENTITY_EDITOR_PHONE';
const PHONE_TYPE = 'PHONE';
const DIALOG_HEIGHT = 280;
// multiple is a part of these types; for any other type it breaks the contract
const MULTIPLE_TYPES: ReadonlySet<string> = new Set([FieldType.CrmEntity, FieldType.CrmMultifield]);
// the narrow list beside a field (a currency, a value type)
const SIDE_LIST_CLASS = 'crm-related-fields-fill-side';
// the currency of a sum among the side lists: as wide as its names, as the currency of the card
const CURRENCY_CLASS = 'crm-related-fields-fill-currency';
// the keys a focused list of the browser opens itself with or changes its value by: the menu takes them
const MENU_KEYS: ReadonlySet<string> = new Set(['Enter', ' ', 'Spacebar', 'ArrowDown', 'ArrowUp', 'F4']);
// the menu of a list keeps this far from the edge of the screen it opens to, as the list of the card
const MENU_ROOM_ABOVE = 50;
const MENU_ROOM_BELOW = 100;
// the menu drops an item without a text: an item without a name keeps its place
const NO_NAME = '\u00A0';

export type ControlContext = {
	// the multifield value to change; without it a new value is added
	valueId?: number,
	// "Save" of the window waits while the control is busy (an address is being found)
	onSaveLock?: (locked: boolean) => void,
	// a change the DOM events of the control do not tell of: a calendar day, a tag, an address
	onChange?: () => void,
};

export type FieldControl = {
	node: HTMLElement,
	// Enter in its field may save
	singleLine: boolean,
	readOnly: boolean,
	focus(): void,
	// the value in the shape of the write of the field
	getValue(): unknown,
	isUnchanged?(): boolean,
	destroy(): void,
};

type Builder = {
	title: string,
	context: ControlContext,
};

type Factory = (descriptor: FieldDescriptor, builder: Builder) => FieldControl;

type ListItem = {
	value: string,
	name: string,
	// an item of a list the user cannot choose (IS_EDITABLE of the card): it is shown only as the current value
	editable?: boolean,
};

type AirFieldOptions = {
	multi?: boolean,
	dropdown?: boolean,
	before?: HTMLElement | null,
	icon?: HTMLElement | null,
	className?: string,
};

type InputOptions = {
	type?: string,
	inputMode?: string,
	placeholder?: string,
};

type Select = {
	node: HTMLElement,
	select: HTMLSelectElement,
	// the menu of the list is closed and destroyed
	destroy(): void,
};

// The look of the field of a list while its menu is open, as the list of the card of the same kind
type OpenLook = Readonly<{
	// the chevron turns up
	chevronUp: boolean,
	// the frame of an active field stays all the time the menu is open; otherwise only while the pointer is over
	// the field
	keepsFrame: boolean,
}>;

// a list of the card (BX.UI.EntityEditorList): its ui-ctl-active keeps the frame, the chevron stays down
const LIST_LOOK: OpenLook = { chevronUp: false, keepsFrame: true };
// the type of a value of the multifield of the card: its class active turns the chevron up, :hover gives the frame
const VALUE_TYPE_LOOK: OpenLook = { chevronUp: true, keepsFrame: false };
// the currency of the money field of the card: its class active has no rule, :hover gives the frame
const CURRENCY_LOOK: OpenLook = { chevronUp: false, keepsFrame: false };

type EntityItem = {
	entityId: string,
	id: number | string,
	title: string,
};

type AddressValue = {
	requisiteId: number,
	addresses: Array<{ type: string, value: string }>,
};

type PhoneChange = {
	value: string,
	countryCode?: string,
};

type CountryChange = {
	country?: string,
};

function phrase(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

// The second list of a control (a currency, a value type) is named apart from its field: the title and what it is
function listLabel(code: string, title: string): string
{
	const label = Loc.getMessage(code, { '#TITLE#': title });

	// a missing phrase is an empty string, not null
	return Type.isStringFilled(label) ? label : title;
}

// the text of a value of any shape: a read-only control shows it as it is
function textOf(value: unknown): string
{
	if (Type.isArray(value))
	{
		return value.map((item) => textOf(item)).filter((item) => Type.isStringFilled(item)).join(', ');
	}

	if (Type.isPlainObject(value))
	{
		const object = value as Record<string, unknown>;

		return [textOf(object.value), textOf(object.currency)].filter((item) => Type.isStringFilled(item)).join(' ');
	}

	return stringOf(value);
}

function listItems(value: unknown): ListItem[]
{
	return listOf(value).map((item) => {
		const option = objectOf(item);
		const itemValue = stringOf(option.value);

		return {
			value: itemValue,
			name: Type.isNil(option.name) ? itemValue : String(option.name),
			editable: option.editable !== false,
		};
	});
}

// the AIR field of the kit (ui.system.input) around an own element: the masked phone, the calendar and the
// selects need their own input / select, so the shell is the kit markup and the kit classes
function createAirField(element: HTMLElement, options: AirFieldOptions = {}): HTMLElement
{
	Dom.addClass(element, options.multi ? 'ui-system-input-value --multi' : 'ui-system-input-value');
	const container = Dom.create('div', { props: { className: 'ui-system-input-container' } });
	if (options.before)
	{
		Dom.append(options.before, container);
	}

	Dom.append(element, container);
	if (options.icon)
	{
		Dom.append(options.icon, container);
	}

	const classNames = [
		'ui-system-input',
		`--${InputDesign.Grey}`,
		`--${InputSize.Md}`,
		options.dropdown ? '--dropdown' : '',
		options.multi ? '--multi' : '',
		options.className ?? '',
	];
	const node = Dom.create('div', {
		props: { className: classNames.filter((className) => className !== '').join(' ') },
		children: [container],
	});
	Event.bind(element, 'focus', () => Dom.addClass(node, '--active'));
	Event.bind(element, 'blur', () => Dom.removeClass(node, '--active'));

	return node;
}

function createAirIcon(icon: string, className: string = ''): HTMLElement
{
	const classNames = ['ui-icon-set', `--${icon}`, className];

	return Dom.create('div', {
		props: { className: classNames.filter((name) => name !== '').join(' ') },
		attrs: { 'aria-hidden': 'true' },
	});
}

function createInput(value: string, title: string, options: InputOptions = {}): HTMLInputElement
{
	const attrs: Record<string, string> = { type: options.type ?? 'text', autocomplete: 'off' };
	if (options.inputMode)
	{
		attrs.inputmode = options.inputMode;
	}

	if (options.placeholder)
	{
		attrs.placeholder = options.placeholder;
	}

	if (title !== '')
	{
		attrs['aria-label'] = title;
	}

	return Dom.create('input', { props: { value }, attrs }) as HTMLInputElement;
}

function createTextControl(value: string, title: string, options: InputOptions & { multiline?: boolean }): FieldControl
{
	const field = options.multiline
		? Dom.create('textarea', {
			props: { value },
			attrs: { rows: '3', 'aria-label': title },
			style: { resize: 'none' },
		}) as HTMLTextAreaElement
		: createInput(value, title, options);

	return {
		node: createAirField(field, { multi: options.multiline === true }),
		singleLine: options.multiline !== true,
		readOnly: false,
		focus: (): void => {
			field.focus();
			field.select();
		},
		getValue: (): string => field.value,
		destroy: (): void => {},
	};
}

// The menu at the field as the list of the card places it (BX.UI.EntityEditorList.openMenu): as wide as the field, a
// narrow side list as the narrow currency of the card - not narrower than the field and wider for a long name; as high
// as the screen lets it on the side it opens to
function listMenuOptions(field: HTMLElement, narrow: boolean, byKeyboard: boolean, onClose: () => void): MenuOptions
{
	const width = field.offsetWidth;
	const top = field.getBoundingClientRect().top;
	const below = document.documentElement.clientHeight - top;
	const options: MenuOptions = {
		angle: false,
		maxHeight: top > below ? top - MENU_ROOM_ABOVE : below - MENU_ROOM_BELOW,
		events: { onPopupClose: onClose },
	};
	if (narrow)
	{
		options.minWidth = width;
	}
	else
	{
		options.width = width;
	}

	if (byKeyboard)
	{
		// the items take the focus and the arrows, as showMenuKeepingScroll of the card
		options.focusTrap = { initialFocus: 'container' };
	}

	return options;
}

// The field of a list looks open while its menu is open, as the list of the card of the same kind (OpenLook): the
// chevron of its kind and the frame of an active field all the time or only while the pointer is over the field,
// wherever the focus is; closed - the chevron down and the frame only while the select has the focus (the frame of the
// focus is the one of the AIR field), the pointer over the closed field changes nothing. Returns the switch of the look
function bindOpenLook(
	select: HTMLSelectElement,
	field: HTMLElement,
	chevron: HTMLElement,
	look: OpenLook,
): (open: boolean) => void
{
	let looksOpen = false;
	let isPointed = false;
	const showFrame = (): void => {
		const framed = looksOpen ? look.keepsFrame || isPointed : document.activeElement === select;
		if (framed)
		{
			Dom.addClass(field, '--active');
		}
		else
		{
			Dom.removeClass(field, '--active');
		}
	};

	// the focus goes into the open menu and back, the pointer comes and goes: the open field keeps its own frame
	const followOpen = (): void => {
		if (looksOpen)
		{
			showFrame();
		}
	};
	Event.bind(select, 'focus', followOpen);
	Event.bind(select, 'blur', followOpen);
	Event.bind(field, 'mouseenter', () => {
		isPointed = true;
		followOpen();
	});
	Event.bind(field, 'mouseleave', () => {
		isPointed = false;
		followOpen();
	});

	return (open: boolean): void => {
		looksOpen = open;
		// a click opens the menu with the pointer over its field
		isPointed = isPointed || field.matches(':hover');
		const up = open && look.chevronUp;
		Dom.removeClass(chevron, up ? '--chevron-down-l' : '--chevron-top-l');
		Dom.addClass(chevron, up ? '--chevron-top-l' : '--chevron-down-l');
		showFrame();
	};
}

// The menu of the list of the card (BX.UI.EntityEditorList, the currency of BX.UI.EntityEditorMoney) in place of the
// list of the browser: the select keeps the value and the focus and tells of a choice by its change event; an item the
// user cannot choose is not offered. Returns the destroy of the menu
function bindListMenu(
	select: HTMLSelectElement,
	field: HTMLElement,
	chevron: HTMLElement,
	entries: ListItem[],
	narrow: boolean,
	look: OpenLook,
): () => void
{
	const menuId = `crm-related-fields-list-${Text.getRandom().toLowerCase()}`;
	let isDestroyed = false;
	const isOpen = (): boolean => MenuManager.getMenuById(menuId)?.getPopupWindow().isShown() === true;
	const close = (): void => MenuManager.getMenuById(menuId)?.close();
	const showOpen = bindOpenLook(select, field, chevron, look);

	const choose = (value: string): void => {
		close();
		select.focus();
		const option = [...select.options].find((item) => item.value === value);
		if (option && !option.selected)
		{
			option.selected = true;
			// the events of a choice in the list of the browser; Event of main.core takes the name in this file
			select.dispatchEvent(new window.Event('input', { bubbles: true }));
			select.dispatchEvent(new window.Event('change', { bubbles: true }));
		}
	};

	const handleClose = (): void => {
		const container = MenuManager.getMenuById(menuId)?.getPopupWindow().getPopupContainer();
		const hadFocus = container?.contains(document.activeElement) === true;
		// the menu is built anew on every open, as the list of the card
		MenuManager.destroy(menuId);
		// Esc or Tab in the menu gives the focus back to the list; a click elsewhere keeps its own focus
		if (hadFocus && !isDestroyed)
		{
			select.focus();
		}

		showOpen(false);
	};

	const open = (byKeyboard: boolean): void => {
		if (isDestroyed)
		{
			return;
		}

		MenuManager.destroy(menuId);
		const items: MenuItemOptions[] = entries
			.filter((entry) => entry.editable !== false)
			.map((entry) => ({
				// the menu encodes the text itself
				text: entry.name === '' ? NO_NAME : entry.name,
				onclick: (): void => choose(entry.value),
			}));
		const scroller = document.scrollingElement;
		const scrollTop = scroller?.scrollTop ?? 0;
		MenuManager.show(menuId, field, items, listMenuOptions(field, narrow, byKeyboard, handleClose));
		showOpen(true);
		if (byKeyboard)
		{
			MenuManager.getMenuById(menuId)?.getNavigation().focusFirst();
		}

		// the focus of an item scrolls the page before the menu is placed: the card gives the scroll back the same way
		if (scroller)
		{
			scroller.scrollTop = scrollTop;
		}
	};

	// the list of the browser opens on the press: the press only takes the focus and the click opens the menu, as the
	// selector of the card; a menu opened on the press would be hidden by the click of the same press (autoHide)
	Event.bind(field, 'mousedown', (event: MouseEvent) => {
		if (event.button === 0)
		{
			event.preventDefault();
			select.focus();
		}
	});
	Event.bind(field, 'click', () => {
		if (isOpen())
		{
			close();
		}
		else
		{
			open(false);
		}
	});
	Event.bind(select, 'keydown', (event: KeyboardEvent) => {
		// Ctrl/Cmd+Enter is left to the window
		if (event.ctrlKey || event.metaKey || event.isComposing || !MENU_KEYS.has(event.key))
		{
			return;
		}

		// the window does not save on an Enter the list takes
		event.preventDefault();
		if (!event.repeat)
		{
			open(true);
		}
	});

	return (): void => {
		isDestroyed = true;
		// a destroyed menu tells of no close
		MenuManager.destroy(menuId);
		showOpen(false);
	};
}

// The caller tells the look of the open list by the list of the card it stands for, not by the name of the field
function createSelect(
	items: ListItem[],
	value: string,
	emptyText: string | null,
	title: string,
	look: OpenLook,
	className: string = '',
): Select
{
	const select = Dom.create('select', { attrs: { 'aria-label': title } }) as HTMLSelectElement;
	if (emptyText !== null)
	{
		Dom.append(Dom.create('option', { props: { value: '' }, text: emptyText }), select);
	}

	items.forEach((item) => {
		Dom.append(
			Dom.create('option', { props: { value: item.value, selected: item.value === value }, text: item.name }),
			select,
		);
	});

	const chevron = createAirIcon('chevron-down-l', 'ui-system-input-dropdown');
	const node = createAirField(select, { dropdown: true, icon: chevron, className });
	const entries = emptyText === null ? items : [{ value: '', name: emptyText }, ...items];

	return { node, select, destroy: bindListMenu(select, node, chevron, entries, className === SIDE_LIST_CLASS, look) };
}

// The list of the card (BX.UI.EntityEditorList): an item the user cannot choose is not offered, but the current
// value stays with its name; one empty item — the one of the server or the own "not selected"
function createListControl(descriptor: FieldDescriptor, builder: Builder): FieldControl
{
	const value = stringOf(descriptor.value);
	const items = listItems(descriptor.settings.items).filter((item) => {
		return item.editable !== false || item.value === value;
	});
	const list = createSelect(
		items,
		value,
		items.some((item) => item.value === '') ? null : phrase('CRM_RELATED_FIELDS_NOT_SELECTED'),
		builder.title,
		LIST_LOOK,
	);

	return {
		node: list.node,
		singleLine: true,
		readOnly: false,
		focus: (): void => list.select.focus(),
		getValue: (): string => list.select.value,
		destroy: (): void => list.destroy(),
	};
}

function createDateControl(descriptor: FieldDescriptor, builder: Builder, withTime: boolean): FieldControl
{
	const format = phrase(withTime ? 'FORMAT_DATETIME' : 'FORMAT_DATE');
	const field = createInput(stringOf(descriptor.value), builder.title, {
		placeholder: format.replace(/:SS$/, '').toLowerCase(),
	});
	const icon = createAirIcon('o-calendar', 'crm-related-fields-fill-calendar');
	// half of the field as the date field of the card; a date with the time is not narrower than its value
	const node = createAirField(field, {
		icon,
		className: `crm-related-fields-fill-date${withTime ? ' --with-time' : ''}`,
	});
	const openCalendar = (): void => {
		// the calendar of the CJSCore extension "date" has no function in main.core
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
		BX.calendar({
			node,
			field,
			bTime: withTime,
			bHideTime: !withTime,
			callback_after: () => builder.context.onChange?.(),
		});
	};
	Event.bind(field, 'click', openCalendar);
	Event.bind(icon, 'click', openCalendar);

	return {
		node,
		singleLine: true,
		readOnly: false,
		focus: (): void => field.focus(),
		getValue: (): string => field.value,
		destroy: (): void => {
			const calendar = BX.calendar.get();
			if (calendar.popup && calendar.params?.field === field)
			{
				calendar.Close();
			}
		},
	};
}

// a yes / no field is an AIR select: the window has one control, and "No" is a value the user can save
function createBooleanControl(descriptor: FieldDescriptor, builder: Builder): FieldControl
{
	const list = createSelect(
		[{ value: 'Y', name: phrase('CRM_RELATED_FIELDS_YES') }, { value: 'N', name: phrase('CRM_RELATED_FIELDS_NO') }],
		descriptor.value === 'Y' ? 'Y' : 'N',
		null,
		builder.title,
		LIST_LOOK,
	);

	return {
		node: list.node,
		singleLine: true,
		readOnly: false,
		focus: (): void => list.select.focus(),
		getValue: (): string => list.select.value,
		destroy: (): void => list.destroy(),
	};
}

// The dialog of a tag selector is bound to the selector itself (Dialog.getTargetNode), so it gets no target node
function dialogOptionsOf(options: Omit<DialogOptions, 'targetNode'>): DialogOptions
{
	return options as DialogOptions;
}

function createSelectorControl(selector: TagSelector, getValue: () => unknown): FieldControl
{
	const node = Dom.create('div', { props: { className: 'crm-related-fields-fill-user' } });
	selector.renderTo(node);
	// the destroyed dialog has no methods any more: the control forgets it
	let dialog: Dialog | null = selector.getDialog();
	// the window opens the list itself and the button of the selector stays shown: a click on the selector is not a
	// click outside, else autoHide closes the very list the click opens
	dialog?.setAutoHideHandler((event: MouseEvent): boolean => !node.contains(event.target as Node));
	// the open list follows the selector when it grows: the button puts the text box on a new line, and the popup
	// shown already does not count its place anew. An observer of the size, not the click of the button: the window
	// moves first by the observer of its body, then the list takes its place by the moved window
	const observer = new ResizeObserver((): void => {
		if (dialog?.isOpen())
		{
			dialog.adjustPosition();
		}
	});
	observer.observe(selector.getOuterContainer());
	dialog?.subscribe('onDestroy', (): void => {
		observer.disconnect();
		dialog = null;
	});

	return {
		node,
		singleLine: true,
		readOnly: false,
		focus: (): void => {
			if (dialog && !dialog.isOpen())
			{
				dialog.show();
			}
		},
		getValue,
		destroy: (): void => {
			observer.disconnect();
			dialog?.destroy();
		},
	};
}

type EmployeeKind = {
	entities: () => EntityOptions[],
	// the employee cannot be removed, another one replaces it
	kept: boolean,
};

// an employee field of its own: the employees of the dialog
const EMPLOYEE: EmployeeKind = {
	entities: (): EntityOptions[] => [{ id: 'user', options: { inviteEmployeeLink: false } }],
	kept: false,
};

// the responsible: the dialog of the card (BX.Crm.EntityEditorUser) — the employees of the intranet without
// the e-mail users and the invitations, the structure that selects employees; the responsible cannot be removed
const RESPONSIBLE: EmployeeKind = {
	entities: (): EntityOptions[] => [
		{
			id: 'user',
			options: { inviteEmployeeLink: false, emailUsers: false, inviteGuestLink: false, intranetUsersOnly: true },
		},
		{ id: 'structure-node', options: { selectMode: 'usersOnly' } },
	],
	kept: true,
};

// the chosen employee of a kept field is not removed either: the tag of the dialog item takes its flag
function keepChosen(event: BaseEvent): void
{
	(event.getData().item as Item).setDeselectable(false);
}

// ui.entity-selector: one employee, the current one is a tag at once
function createUserControl(descriptor: FieldDescriptor, builder: Builder, kind: EmployeeKind): FieldControl
{
	const user = objectOf(descriptor.settings.user);
	const userId = Type.isNil(user.id) || user.id === '' ? null : user.id as number | string;
	const current = (): ItemId[] => (userId === null ? [] : [['user', userId]]);
	const notify = (): void => builder.context.onChange?.();
	const selector = new TagSelector({
		multiple: false,
		// the flag of the selector is only for a tag without its own: the tags the dialog creates take the flag of
		// their item (undeselectedItems below)
		deselectable: !kind.kept,
		// the preselected items of the dialog come only with its first load: the current user is a tag at once
		items: userId === null
			? []
			: [{ id: userId, entityId: 'user', title: stringOf(user.name), avatar: stringOf(user.avatar) }],
		textBoxWidth: '100%',
		addButtonCaption: phrase('CRM_RELATED_FIELDS_SELECT'),
		addButtonCaptionMore: phrase('CRM_RELATED_FIELDS_CHANGE'),
		dialogOptions: dialogOptionsOf({
			context: USER_CONTEXT,
			preselectedItems: current(),
			undeselectedItems: kind.kept ? current() : [],
			entities: kind.entities(),
			height: DIALOG_HEIGHT,
			events: kind.kept ? { 'Item:onBeforeSelect': keepChosen } : {},
		}),
		events: { onAfterTagAdd: notify, onAfterTagRemove: notify },
	});
	const control = createSelectorControl(selector, (): string => {
		const tags = selector.getTags();

		return tags.length > 0 ? String(tags[0].getId()) : '';
	});
	// the tag of the constructor comes before its caption "Change": set again, it is applied to the button
	selector.setAddButtonCaptionMore(phrase('CRM_RELATED_FIELDS_CHANGE'));

	return control;
}

// several CRM items: the entities of the dialog and the items come from the settings as they are
function createEntityControl(descriptor: FieldDescriptor, builder: Builder): FieldControl
{
	const items: EntityItem[] = listOf(descriptor.settings.items).map((item) => {
		const option = objectOf(item);

		return { entityId: stringOf(option.entityId), id: option.id as number | string, title: stringOf(option.title) };
	});
	const preselectedItems: ItemId[] = items.map((item) => [item.entityId, item.id]);
	const entities: EntityOptions[] = listOf(descriptor.settings.selectorEntities).map((entity) => {
		const options = objectOf(entity);

		return { ...options, id: stringOf(options.id), dynamicLoad: true, dynamicSearch: true } as EntityOptions;
	});
	const notify = (): void => builder.context.onChange?.();
	const selector = new TagSelector({
		multiple: true,
		textBoxWidth: '100%',
		addButtonCaption: phrase('CRM_RELATED_FIELDS_SELECT'),
		addButtonCaptionMore: phrase('CRM_RELATED_FIELDS_ADD_MORE'),
		items: items.map((item) => ({ id: item.id, entityId: item.entityId, title: item.title })),
		dialogOptions: dialogOptionsOf({
			context: ENTITY_CONTEXT,
			preselectedItems,
			entities,
			height: DIALOG_HEIGHT,
		}),
		events: { onAfterTagAdd: notify, onAfterTagRemove: notify },
	});
	const control = createSelectorControl(selector, (): string[] => {
		return selector.getTags().map((tag) => String(tag.getId()));
	});
	selector.setAddButtonCaptionMore(phrase('CRM_RELATED_FIELDS_ADD_MORE'));

	return control;
}

// The currency of a sum, as the money field of the card: the saved one, an empty one is the base currency of the
// portal. It stays its own out of the list of the field too: the list gets an item named by its code, as the card
// names a currency it does not list (findOption of the editor)
function currencyOf(saved: string): string
{
	return saved === '' ? MoneyEditor.getBaseCurrencyId() : saved;
}

// The money field of the card (BX.UI.EntityEditorMoney) in the AIR shell: the money editor of the card puts the digit
// groups of the currency format into the sum as it is typed and formats it again for another currency; the sum is
// written as a number without the digit groups
function createMoneyControl(descriptor: FieldDescriptor, builder: Builder): FieldControl
{
	const money = objectOf(descriptor.value);
	const sum = stringOf(money.value);
	const state = { currency: currencyOf(stringOf(money.currency)) };
	const listed = listItems(descriptor.settings.currencies);
	const currencies = listed.some((item) => item.value === state.currency)
		? listed
		: [{ value: state.currency, name: state.currency }, ...listed];
	const field = createInput(
		MoneyEditor.getFormattedValue(sum, state.currency),
		builder.title,
		{ inputMode: 'decimal' },
	);
	const amount = createAirField(field, { className: 'crm-related-fields-fill-grow' });
	const currency = createSelect(
		currencies,
		state.currency,
		null,
		listLabel('CRM_RELATED_FIELDS_CURRENCY_ARIA', builder.title),
		CURRENCY_LOOK,
		SIDE_LIST_CLASS,
	);
	Dom.addClass(currency.node, CURRENCY_CLASS);
	const editor = new MoneyEditor({
		input: field,
		currency: state.currency,
		value: sum,
		// the sum is read from the field on the save: the editor tells nothing more
		callback: (): void => {},
	});
	editor.changeValue();
	// the editor formats the sum on keyup, cut, paste and drop (it unbinds change); a value put into the field
	// otherwise (an input event) gets the digit groups by the editor too
	const format = (): void => editor.formatValue();
	Event.bind(field, 'input', format);
	Event.bind(currency.select, 'change', () => {
		state.currency = currency.select.value;
		editor.setCurrency(state.currency);
	});

	return {
		node: Dom.create('div', {
			props: { className: 'crm-related-fields-fill-row' },
			children: [amount, currency.node],
		}),
		singleLine: true,
		readOnly: false,
		focus: (): void => field.focus(),
		getValue: (): { value: string, currency: string } => ({
			value: MoneyEditor.getUnFormattedValue(field.value, state.currency),
			currency: state.currency,
		}),
		destroy: (): void => {
			Event.unbind(field, 'input', format);
			editor.clean();
			currency.destroy();
		},
	};
}

// a phone or an e-mail: the value of context.valueId or a new one, and its type; the phone input is the native
// masked one
function createMultifieldControl(descriptor: FieldDescriptor, builder: Builder): FieldControl
{
	const settings = descriptor.settings;
	const isPhone = settings.multifieldTypeId === PHONE_TYPE;
	const valueId = builder.context.valueId;
	const edited: Record<string, unknown> = (Type.isNil(valueId) ? null : listOf(descriptor.value)
		.map((item) => objectOf(item))
		.find((item) => Number(item.id) === valueId)) ?? {};
	const editedId = Type.isNil(edited.id) ? null : Number(edited.id);
	const state: { value: string | null, countryCode: string } = {
		value: null,
		countryCode: stringOf(edited.countryCode),
	};
	// BX.PhoneNumber.Input takes only a text input (type "tel" throws, and the mask and the flag are lost)
	const field = createInput(
		stringOf(edited.value),
		builder.title,
		isPhone ? { inputMode: 'tel' } : { type: 'email' },
	);
	let masked: PhoneNumberInput | null = null;
	let flag: HTMLElement | null = null;
	if (isPhone)
	{
		// the flag is drawn only for a known country: "" is the global one until the number tells the country,
		// the default country comes with the descriptor
		flag = Dom.create('span', { props: { className: 'crm-related-fields-fill-flag' } });
		// the options type of the input lists every key: null is the default of BX.PhoneNumber.Input;
		// savedCountryCode is read by the input, the type does not list it
		const options = {
			node: field,
			flagNode: flag,
			defaultCountry: null,
			forceLeadingPlus: null,
			countryPopupHeight: null,
			countryPopupClassName: null,
			countryTopList: null,
			onInitialize: null,
			// the indicator of the choice of the country on the flag, as the phone field of the card
			isSelectionIndicatorEnabled: true,
			searchDialogContextCode: PHONE_CONTEXT,
			userDefaultCountry: stringOf(settings.defaultCountry) || null,
			savedCountryCode: state.countryCode,
			// a choice of the country by the flag writes the field itself: no DOM event tells of it
			onChange: (event: PhoneChange): void => {
				const countryCode = event.countryCode ?? null;
				state.value = PhoneNumberInput.isCountryCodeOnly(event.value, countryCode) ? '' : event.value;
				state.countryCode = event.countryCode || state.countryCode;
				builder.context.onChange?.();
			},
			onCountryChange: (event: CountryChange): void => {
				state.countryCode = event.country || '';
				builder.context.onChange?.();
			},
		};
		try
		{
			masked = new PhoneNumberInput(options);
		}
		catch
		{
			masked = null;
			flag = null;
		}
	}

	const valueNode = createAirField(field, {
		before: flag,
		className: `crm-related-fields-fill-grow${flag ? ' crm-related-fields-fill-phone' : ''}`,
	});
	const valueType = createSelect(
		listItems(settings.valueTypes),
		editedId === null ? stringOf(settings.defaultValueType) : stringOf(edited.valueType),
		null,
		listLabel('CRM_RELATED_FIELDS_VALUE_TYPE_ARIA', builder.title),
		VALUE_TYPE_LOOK,
		SIDE_LIST_CLASS,
	);

	return {
		node: Dom.create('div', {
			props: { className: 'crm-related-fields-fill-row --value-with-type' },
			children: [valueNode, valueType.node],
		}),
		singleLine: true,
		readOnly: false,
		focus: (): void => field.focus(),
		getValue: (): MultifieldItem[] => {
			const item: MultifieldItem = {
				...(editedId === null ? {} : { id: editedId }),
				value: masked && state.value !== null ? state.value : field.value,
				valueType: valueType.select.value,
			};
			if (isPhone)
			{
				item.countryCode = state.countryCode || '';
			}

			// one value is changed (an empty one is removed) or added, the others are not touched
			return [item];
		},
		destroy: (): void => {
			masked?.destroy();
			valueType.destroy();
		},
	};
}

/**
 * The address control of the card with the addresses of the requisite of the settings. "Save" sends
 * {requisiteId, addresses}; onSaveLock(true) while an address is being found.
 */
function createAddressControl(descriptor: FieldDescriptor, builder: Builder): FieldControl
{
	const settings = descriptor.settings;
	const requisiteId = Number.parseInt(stringOf(settings.requisiteId), 10) || 0;
	const control = EntityEditorBaseAddressField.create(`crm-related-fields-address-${Text.getRandom()}`, {
		// the settings of the native address field of the card (crm.entity-editor.field.address)
		crmCompatibilityMode: true,
		enableAutocomplete: settings.autocompleteEnabled === true,
		hideDefaultAddressType: true,
		showAddressTypeInViewMode: true,
		addressZoneConfig: objectOf(settings.addressZoneConfig),
		countryId: Number.parseInt(stringOf(settings.countryId), 10) || 0,
		defaultAddressTypeByCategory: Number.parseInt(stringOf(settings.defaultAddressTypeByCategory), 10) || 0,
	});
	control.setMultiple(true);
	control.setTypesList(objectOf(settings.types));
	control.setValue(addressListOf(descriptor.value));
	// the addresses of the control without the emptied ones: an emptied address is deleted on the save
	const getValue = (): AddressValue => ({
		requisiteId,
		addresses: listOf(control.getValue())
			.map((item) => objectOf(item))
			.filter((address) => Type.isStringFilled(address.value))
			.map((address) => ({ type: stringOf(address.type), value: stringOf(address.value) })),
	});
	// the saved addresses in the shape of the control: an unchanged address is not sent
	const initial = JSON.stringify(getValue());
	const node = control.layout(true) as HTMLElement;
	// as the native field: "Save" waits while the address is being found, the old one would be sent
	Event.EventEmitter.subscribe(control, 'onStartLoadAddress', () => builder.context.onSaveLock?.(true));
	Event.EventEmitter.subscribe(control, 'onAddressLoaded', () => builder.context.onSaveLock?.(false));
	Event.EventEmitter.subscribe(control, 'onError', () => builder.context.onSaveLock?.(false));
	Event.EventEmitter.subscribe(control, 'onUpdate', () => builder.context.onChange?.());

	return {
		node,
		// Enter picks a suggestion of the address search, it does not save
		singleLine: false,
		readOnly: false,
		focus: (): void => node.querySelector<HTMLInputElement>('input.ui-ctl-textbox')?.focus(),
		getValue,
		isUnchanged: (): boolean => JSON.stringify(getValue()) === initial,
		destroy: (): void => control.release(),
	};
}

// a field that is not changed here: its value as text
function createReadOnlyControl(descriptor: FieldDescriptor): FieldControl
{
	return {
		node: Dom.create('div', {
			props: { className: 'crm-related-fields-fill-read-only' },
			text: textOf(descriptor.value),
		}),
		singleLine: true,
		readOnly: true,
		focus: (): void => {},
		getValue: (): unknown => descriptor.value,
		isUnchanged: (): boolean => true,
		destroy: (): void => {},
	};
}

// The registry "type -> control": every type of the dictionary but crm_requisite (its requisites are not changed
// in the window); a new type goes into the dictionary and here together
const FACTORIES: Readonly<Record<string, Factory>> = Object.freeze({
	[FieldType.String]: (descriptor: FieldDescriptor, builder: Builder): FieldControl => createTextControl(
		stringOf(descriptor.value),
		builder.title,
		{ multiline: Number(descriptor.settings.rows) > 1 },
	),
	[FieldType.Integer]: (descriptor: FieldDescriptor, builder: Builder): FieldControl => createTextControl(
		stringOf(descriptor.value),
		builder.title,
		{ inputMode: 'numeric' },
	),
	[FieldType.Double]: (descriptor: FieldDescriptor, builder: Builder): FieldControl => createTextControl(
		stringOf(descriptor.value),
		builder.title,
		{ inputMode: 'decimal' },
	),
	[FieldType.Boolean]: createBooleanControl,
	[FieldType.Url]: (descriptor: FieldDescriptor, builder: Builder): FieldControl => createTextControl(
		stringOf(descriptor.value),
		builder.title,
		{ type: 'url', placeholder: 'https://' },
	),
	[FieldType.Date]: (descriptor: FieldDescriptor, builder: Builder): FieldControl => createDateControl(
		descriptor,
		builder,
		false,
	),
	[FieldType.Datetime]: (descriptor: FieldDescriptor, builder: Builder): FieldControl => createDateControl(
		descriptor,
		builder,
		true,
	),
	[FieldType.Enumeration]: createListControl,
	[FieldType.CrmStatus]: createListControl,
	[FieldType.Employee]: (descriptor: FieldDescriptor, builder: Builder): FieldControl => createUserControl(
		descriptor,
		builder,
		EMPLOYEE,
	),
	[FieldType.User]: (descriptor: FieldDescriptor, builder: Builder): FieldControl => createUserControl(
		descriptor,
		builder,
		RESPONSIBLE,
	),
	[FieldType.Money]: createMoneyControl,
	[FieldType.CrmEntity]: createEntityControl,
	[FieldType.CrmMultifield]: createMultifieldControl,
	[FieldType.CrmAddress]: createAddressControl,
});

/**
 * The type has a window control: every type of the dictionary but crm_requisite; multiple is a part of
 * crm_entity and is not taken into account for crm_multifield.
 */
export function isSupported(type: string, multiple: boolean = false): boolean
{
	return Object.hasOwn(FACTORIES, type) && (!multiple || MULTIPLE_TYPES.has(type));
}

/**
 * The control of a field by the type and the settings of its descriptor. A field not editable (or without
 * the flag), of a type without a control or with multiple of a type without it is read-only; a broken
 * contract (a type outside the dictionary, multiple, no editable flag) is told in the console, never thrown.
 */
export function createControl(descriptor: FieldDescriptor, context: ControlContext = {}): FieldControl
{
	const multiple = descriptor.multiple === true;
	if (!isKnownType(descriptor.type) || (multiple && !MULTIPLE_TYPES.has(descriptor.type)))
	{
		// eslint-disable-next-line no-console
		console.warn(
			`${EXTENSION_NAME}: the type "${descriptor.type}"${multiple ? ' (multiple)' : ''}`,
			`of the field ${descriptor.name} has no control, the field is read-only`,
		);
	}

	if (!Type.isBoolean(descriptor.editable))
	{
		// eslint-disable-next-line no-console
		console.warn(
			`${EXTENSION_NAME}: the field ${descriptor.name} has no "editable" flag,`,
			'the field is read-only',
		);
	}

	// only an explicit permission makes a field editable: the view refuses by default too
	if (descriptor.editable !== true || !isSupported(descriptor.type, multiple))
	{
		return createReadOnlyControl(descriptor);
	}

	return FACTORIES[descriptor.type](descriptor, { title: descriptor.title, context });
}
