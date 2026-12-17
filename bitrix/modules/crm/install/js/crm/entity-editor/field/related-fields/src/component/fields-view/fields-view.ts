import { Dom, Event, Extension, Loc, Text, Type } from 'main.core';
import { MenuManager, type MenuItem } from 'main.popup';
import 'ui.icon-set.outline';

import { EntityEditorBaseAddressField } from 'crm.entity-editor.field.address.base';

import { FieldType, isKnownType } from '../../const/field-type';
import { addressListOf } from '../../lib/address-value/address-value';
import {
	type MultifieldValue,
	type RelatedEntity,
	type RelatedFieldsDataSource,
	type RelatedValue,
} from '../../model/related-entity/types';

import './fields-view.css';

const EXTENSION_NAME = 'crm.entity-editor.field.related-fields';
// The multifields of the view: a phone row holds all the values of one value type, any other key - a row per value
const PHONE_KEY = 'PHONE';
const MULTIFIELD_KEYS: ReadonlyArray<string> = Object.freeze([PHONE_KEY, 'EMAIL']);
// A list value is a mark: plain text through commas under the name
const MARK_TYPES: ReadonlyArray<string> = Object.freeze([FieldType.CrmStatus, FieldType.Enumeration]);
// A list value that starts with a digit ("50-250") is not clear without its label
const DIGIT_START = /^\d/;
// "Show all" of the address block of the card: it shows the other addresses (on the release of the button)
const SHOW_ALL_SELECTOR = '.ui-link-secondary.ui-link-dotted';
// The addresses of a link of a value: http(s) - an outer link; a path from the root of the site - an inner one
// ("//host" and "/\host" are other hosts); the browser drops the control characters, a path with them may become
// another host
const OUTER_LINK = /^https?:\/\//i;
const INNER_LINK = /^\/(?![/\\])/;
const CONTROL_CHAR = /\p{Cc}/u;

export type OpenFieldRequest = {
	entityKey: string,
	fieldName: string,
	title: string,
	// a row of one multifield value
	valueId?: number,
	// a row of several multifield values, in the order of the row
	valueIds?: number[],
	anchor: HTMLElement,
};

export type ValueClickRequest = {
	entityKey: string,
	fieldName: string,
	valueId: number,
	anchor: HTMLElement,
};

export type FieldsViewOptions = {
	dataSource: RelatedFieldsDataSource,
	entityKey: string,
	// a row, a value under the name or an item of "+ Add information": the caller opens the window or the edit mode
	onOpenField: (request: OpenFieldRequest) => void,
	// a multifield value: the caller acts on it (its menu, a call, a mail)
	onValueClick: (request: ValueClickRequest) => void,
	// the node of the name of the entity, drawn by the caller
	getNameNode?: () => HTMLElement | null,
	// the editor has the communication buttons (by default): a phone and an e-mail are links to onValueClick,
	// without them - a text, and a click on it opens the field as on the row
	communicationsEnabled?: boolean,
};

type ValueLink = {
	href: string,
	outer: boolean,
};

type Groups = {
	head: RelatedValue[],
	owners: RelatedValue[],
	marks: RelatedValue[],
	details: RelatedValue[],
	addresses: RelatedValue[],
};

type Communication = {
	key: string,
	item: MultifieldValue,
};

type LineGroup = 'icon' | 'detail' | 'address';

type Line = {
	group: LineGroup,
	key: string,
	fieldName: string,
	valueIds: number[],
	editable: boolean,
	values: MultifieldValue[],
	node: HTMLElement | null,
};

type AddItem = {
	name: string,
	fillable: boolean,
};

// The filled values, the multifield values and the empty fields of the entity, in the order of the view
type FieldSet = {
	values: RelatedValue[],
	communications: Communication[],
	addItems: AddItem[],
};

type RowEntry = {
	fieldName: string,
	valueIds: number[],
	node: HTMLElement,
};

type ValueTypeIcons = Record<string, Record<string, string>>;

/**
 * The view "Groups by type" of the values of a related entity: the head values under the name, the marks
 * (list values), the values with an icon (multifields, users), the other fields "label value", the address
 * block of the card, then "+ Add information" with the empty fields. The view opens nothing itself: a click
 * goes to the caller.
 */
export class FieldsView
{
	static #liveViews: FieldsView[] = [];

	#options: FieldsViewOptions;
	#root: HTMLElement | null = null;
	#entity: RelatedEntity | null = null;
	#rows: RowEntry[] = [];
	// the address blocks of the layout: every one holds a widget of the location module with its popups
	#addressControls: EntityEditorBaseAddressField[] = [];
	#addInfoNode: HTMLElement | null = null;
	#icons: ValueTypeIcons = {};
	#selectableTitles: Map<string, string> | null = null;
	#menuId: string;

	constructor(options: FieldsViewOptions)
	{
		this.#options = options;
		this.#menuId = `crm-related-fields-add-info-${Text.getRandom()}`;
	}

	// The last drawn view of the entity that is in the document
	static findLive(entityKey: string): FieldsView | null
	{
		const live = FieldsView.#liveViews.filter((view) => {
			return view.#options.entityKey === entityKey && view.#root?.isConnected === true;
		});

		return live.length > 0 ? live[live.length - 1] : null;
	}

	// A view of the same entity taken off the page leaves the registry: a caller that draws the block anew
	// without destroy() would keep it with its nodes and data for the life of the page
	static #register(view: FieldsView): void
	{
		const kept = FieldsView.#liveViews.filter((item) => {
			return item !== view
				&& (item.#options.entityKey !== view.#options.entityKey || item.#root?.isConnected === true);
		});
		FieldsView.#liveViews = [...kept, view];
	}

	render(): HTMLElement
	{
		this.#root ??= Dom.create('div', { props: { className: 'crm-related-fields' } });
		this.#layout();

		return this.#root;
	}

	refresh(): void
	{
		if (this.#root !== null)
		{
			this.#layout();
		}
	}

	// The row where the value stands now, otherwise the first row of the field
	getRowNode(fieldName: string, valueId?: number): HTMLElement | null
	{
		const rows = this.#rows.filter((row) => row.fieldName === fieldName);
		const byValue = Type.isNumber(valueId) ? rows.find((row) => row.valueIds.includes(valueId)) : undefined;

		return (byValue ?? rows[0])?.node ?? null;
	}

	getAddInfoNode(): HTMLElement | null
	{
		return this.#addInfoNode;
	}

	getNameNode(): HTMLElement | null
	{
		return Type.isFunction(this.#options.getNameNode) ? (this.#options.getNameNode() ?? null) : null;
	}

	destroy(): void
	{
		MenuManager.destroy(this.#menuId);
		FieldsView.#liveViews = FieldsView.#liveViews.filter((view) => view !== this);
		this.#releaseAddressControls();
		Dom.remove(this.#root);
		this.#rows = [];
		this.#addInfoNode = null;
	}

	#layout(): void
	{
		MenuManager.destroy(this.#menuId);
		this.#releaseAddressControls();
		Dom.clean(this.#root);
		this.#rows = [];
		this.#addInfoNode = null;
		this.#selectableTitles = null;
		this.#icons = this.#loadValueTypeIcons();
		this.#entity = this.#options.dataSource.getEntities().find((entity) => {
			return entity.key === this.#options.entityKey;
		}) ?? null;
		FieldsView.#register(this);

		// the caller draws the placeholder of a hidden entity: there are no data of it
		if (this.#entity !== null && this.#entity.hidden !== true)
		{
			this.#layoutFieldSet(this.#entity);
		}
	}

	// The head values in the order of the source, the other values and the multifields in the set order;
	// the empty ones go to "+ Add information", the empty head values first
	#layoutFieldSet(entity: RelatedEntity): void
	{
		const headValues = entity.values.filter((item) => item.head === true);
		headValues.forEach((item) => FieldsView.#warnUnknownType(item));
		const fieldSet: FieldSet = {
			values: headValues.filter((item) => !FieldsView.#isEmpty(item)),
			communications: [],
			addItems: headValues.filter((item) => FieldsView.#isEmpty(item)).map((item) => FieldsView.#toAddItem(item)),
		};
		const setValues = new Map(entity.values.filter((item) => item.head !== true).map((item) => [item.name, item]));
		this.#options.dataSource.getSet(entity.typeId).forEach((name) => {
			if (MULTIFIELD_KEYS.includes(name))
			{
				FieldsView.#collectMultifield(name, entity.multifields[name], fieldSet);
			}
			else
			{
				FieldsView.#collectValue(setValues.get(name), fieldSet);
			}
		});

		this.#layoutView(fieldSet.values, fieldSet.communications);

		const fillable = this.#canEdit() ? fieldSet.addItems.filter((item) => item.fillable) : [];
		if (fillable.length > 0)
		{
			this.#addInfoNode = this.#createAddLine(fillable);
			Dom.append(this.#addInfoNode, this.#root);
		}
	}

	// No key: the type is not available to the entity - no row and nothing to add
	static #collectMultifield(name: string, list: MultifieldValue[] | undefined, fieldSet: FieldSet): void
	{
		if (!Type.isArray(list))
		{
			return;
		}

		list.forEach((item) => fieldSet.communications.push({ key: name, item }));
		if (list.length === 0)
		{
			fieldSet.addItems.push({ name, fillable: true });
		}
	}

	// A name of the set without an element is not a field of this entity; the filled requisites are not a line:
	// as in the card, they are shown by the card of the requisites on the name (the caller draws the name)
	static #collectValue(item: RelatedValue | undefined, fieldSet: FieldSet): void
	{
		if (!item)
		{
			return;
		}

		FieldsView.#warnUnknownType(item);
		if (FieldsView.#isEmpty(item))
		{
			fieldSet.addItems.push(FieldsView.#toAddItem(item));
		}
		else if (item.type !== FieldType.CrmRequisite)
		{
			fieldSet.values.push(item);
		}
	}

	// The address block goes after all the lines, before "+ Add information", wherever the address stands in the set
	#layoutView(values: RelatedValue[], communications: Communication[]): void
	{
		const wrapper = Dom.create('div', { props: { className: 'crm-related-fields-layout' } });
		Dom.append(wrapper, this.#root);
		const groups = this.#splitValuesByType(values);
		this.#layoutLines(wrapper, groups, communications);
		groups.addresses.forEach((item) => {
			const line = {
				...FieldsView.#line('address', item.name, item.name, this.#canChange(item)),
				node: this.#createAddressLine(item),
			};
			Dom.append(this.#createLineRow(line), this.#root);
		});
	}

	// The groups by the signs of the values, not by the names of the fields
	#splitValuesByType(values: RelatedValue[]): Groups
	{
		const groups: Groups = { head: [], owners: [], marks: [], details: [], addresses: [] };
		values.forEach((item) => {
			if (item.head === true)
			{
				groups.head.push(item);
			}
			else if (item.type === FieldType.CrmAddress)
			{
				groups.addresses.push(item);
			}
			else if (item.type === FieldType.User)
			{
				groups.owners.push(item);
			}
			else if (MARK_TYPES.includes(item.type))
			{
				groups.marks.push(item);
			}
			else
			{
				groups.details.push(item);
			}
		});

		return groups;
	}

	// The head values and the marks are the lines under the name; then the values with an icon, then the other fields
	#layoutLines(wrapper: HTMLElement, groups: Groups, communications: Communication[]): void
	{
		const descriptionLines: Array<{ node: HTMLElement, items: RelatedValue[] }> = [];
		if (groups.head.length > 0)
		{
			descriptionLines.push({ node: this.#createHeadLine(groups.head), items: groups.head });
		}

		if (groups.marks.length > 0)
		{
			descriptionLines.push({ node: this.#createMarkLine(groups.marks), items: groups.marks });
		}

		descriptionLines.forEach((line) => {
			Dom.addClass(line.node, ['crm-related-fields-description', 'crm-entity-widget-client-box-position']);
			this.#bindDescriptionLine(line.node, line.items);
			Dom.append(line.node, wrapper);
		});

		this.#appendLineGroups(wrapper, this.#getLines(groups, communications));
	}

	// A phone row is a value type at the place of its first phone; any other multifield value is a row of its own
	#getLines(groups: Groups, communications: Communication[]): Line[]
	{
		const lines: Line[] = [];
		const phoneLines: Map<string, Line> = new Map();
		const canEdit = this.#canEdit();
		communications.forEach(({ key, item }) => {
			if (key !== PHONE_KEY)
			{
				lines.push({
					...FieldsView.#line('icon', `${key}:${item.id}`, key, canEdit),
					valueIds: [item.id],
					node: this.#createCommunicationItem(key, item),
				});

				return;
			}

			const lineKey = `${key}:${item.valueType}`;
			let line = phoneLines.get(lineKey);
			if (!line)
			{
				line = FieldsView.#line('icon', lineKey, key, canEdit);
				phoneLines.set(lineKey, line);
				lines.push(line);
			}

			line.values.push(item);
			line.valueIds.push(item.id);
		});

		phoneLines.forEach((line) => {
			if (line.values.length === 1)
			{
				Object.assign(line, {
					key: `${PHONE_KEY}:${line.values[0].id}`,
					node: this.#createCommunicationItem(PHONE_KEY, line.values[0]),
				});
			}
			else
			{
				Object.assign(line, { node: this.#createCommunicationGroupItem(PHONE_KEY, line.values) });
			}
		});

		groups.owners.forEach((item) => {
			lines.push({
				...FieldsView.#line('icon', item.name, item.name, this.#canChange(item)),
				node: this.#createOwnerLine(item),
			});
		});

		groups.details.forEach((item) => {
			lines.push({
				...FieldsView.#line('detail', item.name, item.name, this.#canChange(item)),
				node: this.#createPair(item),
			});
		});

		return lines;
	}

	static #line(group: LineGroup, key: string, fieldName: string, editable: boolean): Line
	{
		return { group, key, fieldName, valueIds: [], editable, values: [], node: null };
	}

	// The lines of one group go in a row: the values with an icon, the other fields
	#appendLineGroups(container: HTMLElement, lines: Line[]): void
	{
		let groupNode: HTMLElement | null = null;
		let group: LineGroup | null = null;
		lines.forEach((line) => {
			if (line.group !== group)
			{
				group = line.group;
				groupNode = Dom.create('div', { props: { className: 'crm-related-fields-layout-group' } });
				if (group === 'icon')
				{
					Dom.addClass(groupNode, 'crm-related-fields-icon-stack');
				}

				Dom.append(groupNode, container);
			}

			Dom.append(this.#createLineRow(line), groupNode);
		});
	}

	// A click on the row - the label, the value, the free space - goes to the caller (a link in it and "Show all"
	// of the address block keep their own action); a read-only row is marked as a control too, so that the editor
	// does not switch to the edit mode
	#createLineRow(line: Line): HTMLElement
	{
		const row = Dom.create('div', {
			props: { className: 'crm-related-fields-line-row' },
			attrs: { 'data-line-key': line.key, 'data-editor-control-type': 'button' },
			children: line.node === null ? [] : [line.node],
		});
		this.#rows.push({ fieldName: line.fieldName, valueIds: line.valueIds, node: row });
		if (!line.editable)
		{
			return row;
		}

		Dom.addClass(row, '--editable');
		const open = (event: MouseEvent | KeyboardEvent): void => {
			event.preventDefault();
			this.#openField(line.fieldName, row, line.valueIds);
		};
		Event.bind(row, 'click', (event: MouseEvent) => {
			const target = event.target;
			if (Type.isElementNode(target) && (target as Element).closest(`a, button, ${SHOW_ALL_SELECTOR}`) !== null)
			{
				return;
			}

			open(event);
		});
		FieldsView.#bindKeyboardOpen(row, open);

		return row;
	}

	// The keyboard opens what a click opens: Tab to the node, Enter or Space (not on a link inside it)
	static #bindKeyboardOpen(node: HTMLElement, open: (event: KeyboardEvent) => void): void
	{
		Dom.attr(node, 'tabindex', '0');
		Event.bind(node, 'keydown', (event: KeyboardEvent) => {
			if (event.target !== node || (event.key !== 'Enter' && event.key !== ' ') || event.isComposing)
			{
				return;
			}

			open(event);
		});
	}

	// A click on a value of a line under the name opens its field, a click between the values - the first field
	// of the line; a read-only value opens nothing. The keyboard walks the line by its values
	#bindDescriptionLine(node: HTMLElement, items: RelatedValue[]): void
	{
		Dom.attr(node, 'data-editor-control-type', 'button');
		const names = items.filter((item) => this.#canChange(item)).map((item) => item.name);
		if (names.length === 0)
		{
			return;
		}

		Dom.addClass(node, '--editable');
		Event.bind(node, 'click', (event: MouseEvent) => {
			const target = event.target;
			const valueNode = Type.isElementNode(target) ? (target as Element).closest('[data-field-name]') : null;
			const name = valueNode === null ? '' : (valueNode.getAttribute('data-field-name') ?? '');
			if (valueNode !== null && !names.includes(name))
			{
				return;
			}

			event.preventDefault();
			const fieldName = names.includes(name) ? name : names[0];
			this.#openField(fieldName, this.getRowNode(fieldName) ?? node);
		});
	}

	// "Organization · Position"
	#createHeadLine(items: RelatedValue[]): HTMLElement
	{
		const line = Dom.create('div', { props: { className: 'crm-related-fields-head' } });
		items.forEach((item, index) => {
			if (index > 0)
			{
				Dom.append(Dom.create('span', { props: { className: 'crm-related-fields-dot' }, text: ' · ' }), line);
			}

			Dom.append(this.#markValueField(FieldsView.#createValueNode(item), item, true), line);
		});

		return line;
	}

	// The list values as plain text through commas; a value that starts with a digit goes with its label
	#createMarkLine(items: RelatedValue[]): HTMLElement
	{
		const line = Dom.create('div', { props: { className: 'crm-related-fields-marks' } });
		items.forEach((item, index) => {
			if (index > 0)
			{
				line.append(', ');
			}

			if (DIGIT_START.test(item.display))
			{
				Dom.append(this.#markValueField(FieldsView.#createLabelNode(item), item, false), line);
			}

			Dom.append(this.#markValueField(FieldsView.#createValueNode(item), item, true), line);
		});

		return line;
	}

	// The field of a value of a line under the name; the value itself is the Tab stop of its field
	#markValueField(node: HTMLElement, item: RelatedValue, isStop: boolean): HTMLElement
	{
		Dom.attr(node, 'data-field-name', item.name);
		if (!isStop)
		{
			return node;
		}

		this.#rows.push({ fieldName: item.name, valueIds: [], node });
		if (this.#canChange(item))
		{
			Dom.addClass(node, '--editable');
			FieldsView.#bindKeyboardOpen(node, (event: KeyboardEvent) => {
				event.preventDefault();
				this.#openField(item.name, node);
			});
		}

		return node;
	}

	// A user value: the icon of a person and the name
	#createOwnerLine(item: RelatedValue): HTMLElement
	{
		return Dom.create('div', {
			props: { className: 'crm-related-fields-owner' },
			children: [FieldsView.#createOwnerIcon(), FieldsView.#createLinkValueNode(item)],
		});
	}

	static #createOwnerIcon(): HTMLElement
	{
		return Dom.create('span', {
			props: { className: 'crm-related-fields-owner-icon ui-icon-set --o-person' },
			attrs: { 'aria-hidden': 'true' },
		});
	}

	// "label value": the secondary colour of the label is enough, no colon
	#createPair(item: RelatedValue): HTMLElement
	{
		return Dom.create('div', {
			props: { className: 'crm-related-fields-inline-pair' },
			children: [FieldsView.#createLabelNode(item), FieldsView.#createLinkValueNode(item)],
		});
	}

	// The address block of the view of the card: the label of the type, the address in lines by its format, of several
	// addresses - the first one and "Show all"; the location module encodes the address, the control - the type.
	// Without the location module, the address types or the addresses the block shows nothing: "label value"
	#createAddressLine(item: RelatedValue): HTMLElement
	{
		const types = item.settings?.types;
		const addresses = addressListOf(item.value);
		if (
			!FieldsView.#isLocationInstalled()
			|| !Type.isPlainObject(types)
			|| Object.keys(types).length === 0
			|| Object.keys(addresses).length === 0
		)
		{
			return this.#createPair(item);
		}

		const control = EntityEditorBaseAddressField.create(`crm-related-fields-address-${Text.getRandom()}`, {
			showFirstItemOnly: true,
			showAddressTypeInViewMode: true,
		});
		control.setMultiple(true);
		control.setTypesList(types);
		control.setValue(addresses);
		this.#addressControls.push(control);

		return Dom.create('div', {
			props: { className: 'crm-related-fields-address' },
			children: [control.layout(false) as HTMLElement],
		});
	}

	// The same check as the address block of the card makes
	static #isLocationInstalled(): boolean
	{
		const location: unknown = Reflect.get(BX, 'Location');

		return Type.isObjectLike(location) && !Type.isUndefined(location.Core) && !Type.isUndefined(location.Widget);
	}

	// A block left behind keeps the widgets of its addresses and their popups
	#releaseAddressControls(): void
	{
		this.#addressControls.forEach((control) => control.release());
		this.#addressControls = [];
	}

	static #createLabelNode(item: RelatedValue): HTMLElement
	{
		return Dom.create('span', { props: { className: 'crm-related-fields-label' }, text: `${item.title} ` });
	}

	// A value has no hint naming its field
	static #createValueNode(item: RelatedValue): HTMLElement
	{
		return Dom.create('span', { props: { className: 'crm-related-fields-value' }, text: item.display });
	}

	// A value with the address of a link is the link, an outer one opens a new tab; a click on it and Enter are its
	// own action (the row skips a link); without an allowed address the value is a text
	static #createLinkValueNode(item: RelatedValue): HTMLElement
	{
		const link = FieldsView.#linkOf(item.href);
		if (link === null)
		{
			return FieldsView.#createValueNode(item);
		}

		const newTab: Record<string, string> = link.outer ? { target: '_blank', rel: 'noopener noreferrer' } : {};

		return Dom.create('a', {
			props: { className: 'crm-related-fields-value-link' },
			attrs: { href: link.href, ...newTab },
			text: item.display,
		});
	}

	// The only rule of the address of a link: an allowed list, not a list of the schemes to cut
	static #linkOf(href: string | undefined): ValueLink | null
	{
		const value = href ?? '';
		if (value === '' || CONTROL_CHAR.test(value))
		{
			return null;
		}

		if (OUTER_LINK.test(value))
		{
			return { href: value, outer: true };
		}

		return INNER_LINK.test(value) ? { href: value, outer: false } : null;
	}

	// One multifield value: the icon of the value type and the value that acts
	#createCommunicationItem(key: string, item: MultifieldValue): HTMLElement
	{
		return this.#createCommunicationItemNode(key, item, [this.#createCommunicationValue(key, item)]);
	}

	// The phones of one value type in one row: the icon once, the values through commas; every value acts
	#createCommunicationGroupItem(key: string, items: MultifieldValue[]): HTMLElement
	{
		const valueNodes: Array<HTMLElement | string> = [];
		items.forEach((item, index) => {
			if (index > 0)
			{
				valueNodes.push(', ');
			}

			valueNodes.push(this.#createCommunicationValue(key, item));
		});
		const node = this.#createCommunicationItemNode(key, items[0], valueNodes);
		Dom.addClass(node, 'crm-related-fields-value-group');

		return node;
	}

	#createCommunicationItemNode(
		key: string,
		item: MultifieldValue,
		valueNodes: Array<HTMLElement | string>,
	): HTMLElement
	{
		const kind = key === PHONE_KEY ? 'crm-related-fields-value-item-phone' : 'crm-related-fields-value-item-email';
		const node = Dom.create('div', {
			props: { className: `crm-related-fields-value-item ${kind}` },
			// disables the autodetection of a phone number in Microsoft Edge
			attrs: { 'x-ms-format-detection': 'none' },
		});
		const icon = this.#getValueTypeIcon(key, item.valueType);
		if (icon !== '')
		{
			Dom.append(
				Dom.create('span', {
					props: { className: `crm-related-fields-value-type ui-icon-set ${icon}` },
					attrs: { 'aria-hidden': 'true' },
				}),
				node,
			);
		}

		node.append(...valueNodes);

		return node;
	}

	// Without the communication buttons of the editor the value is a text, as in the card
	#createCommunicationValue(key: string, item: MultifieldValue): HTMLElement
	{
		const text = Type.isStringFilled(item.value) ? item.value : '';
		if (text === '' || this.#options.communicationsEnabled === false)
		{
			return Dom.create('span', { props: { className: 'crm-related-fields-value' }, text });
		}

		const link = Dom.create('a', {
			props: { className: 'crm-related-fields-value-link', href: '#' },
			text,
		});
		Event.bind(link, 'click', (event: MouseEvent) => {
			event.preventDefault();
			event.stopPropagation();
			this.#options.onValueClick({
				entityKey: this.#options.entityKey,
				fieldName: key,
				valueId: item.id,
				anchor: link,
			});
		});

		return link;
	}

	// The icon of a value type from the settings of the extension; a value type out of the table takes OTHER
	#getValueTypeIcon(key: string, valueType: string): string
	{
		const icons = this.#icons[key];
		if (!Type.isPlainObject(icons))
		{
			return '';
		}

		const icon = icons[valueType] ?? icons.OTHER;

		return Type.isStringFilled(icon) ? icon : '';
	}

	#loadValueTypeIcons(): ValueTypeIcons
	{
		const icons: unknown = Extension.getSettings(EXTENSION_NAME).get('valueTypeIcons', {});

		return Type.isPlainObject(icons) ? (icons as ValueTypeIcons) : {};
	}

	// "+ Add information": the last line, a menu of the empty fields
	#createAddLine(items: AddItem[]): HTMLElement
	{
		const trigger = Dom.create('span', {
			props: { className: 'crm-related-fields-add-link crm-related-fields-add-trigger' },
			attrs: { role: 'button', tabindex: '0', 'aria-haspopup': 'menu', 'aria-expanded': 'false' },
			children: FieldsView.#createAddContent(Loc.getMessage('CRM_RELATED_FIELDS_ADD_INFO') ?? ''),
		});
		const open = (event: MouseEvent | KeyboardEvent): void => {
			this.#openAddMenu(trigger, items, event);
		};
		Event.bind(trigger, 'click', open);
		Event.bind(trigger, 'keydown', (event: KeyboardEvent) => {
			if (event.key === 'Enter' || event.key === ' ')
			{
				open(event);
			}
		});

		return Dom.create('div', {
			props: { className: 'crm-related-fields-add-line crm-related-fields-add-info' },
			attrs: { 'data-editor-control-type': 'button' },
			children: [trigger],
		});
	}

	// The "+" of the action is an icon apart from the text
	static #createAddContent(text: string): HTMLElement[]
	{
		return [
			Dom.create('span', {
				props: { className: 'crm-related-fields-add-icon ui-icon-set --plus-m' },
				attrs: { 'aria-hidden': 'true' },
			}),
			Dom.create('span', { text }),
		];
	}

	#openAddMenu(trigger: HTMLElement, items: AddItem[], event: MouseEvent | KeyboardEvent): void
	{
		event.preventDefault();
		event.stopPropagation();

		const menuItems = items.map((item) => ({
			id: item.name,
			text: this.#titleOf(item.name),
			onclick: (clickEvent: MouseEvent, menuItem: MenuItem): void => {
				menuItem.getMenuWindow()?.close();
				this.#openField(item.name, trigger);
			},
		}));

		// a menu of the same id keeps its old items: the list is built anew on every open
		MenuManager.destroy(this.#menuId);
		MenuManager.show(this.#menuId, trigger, menuItems, {
			autoHide: true,
			offsetTop: 4,
			angle: false,
			// the keyboard reaches the items in a delivery too, as the menu sets it on a developer installation
			focusTrap: { initialFocus: 'container' },
			events: {
				onPopupShow: (): void => {
					Dom.attr(trigger, 'aria-expanded', 'true');
				},
				onPopupClose: (): void => {
					Dom.attr(trigger, 'aria-expanded', 'false');
				},
			},
		});
	}

	#openField(fieldName: string, anchor: HTMLElement, valueIds: number[] = []): void
	{
		const request: OpenFieldRequest = {
			entityKey: this.#options.entityKey,
			fieldName,
			title: this.#titleOf(fieldName),
			anchor,
		};
		if (valueIds.length === 1)
		{
			request.valueId = valueIds[0];
		}
		else if (valueIds.length > 1)
		{
			request.valueIds = [...valueIds];
		}

		this.#options.onOpenField(request);
	}

	// The title of a value of the source; a multifield is named by the selectable fields of the type
	#titleOf(fieldName: string): string
	{
		const value = this.#entity?.values.find((item) => item.name === fieldName);
		if (value)
		{
			return value.title;
		}

		if (this.#selectableTitles === null)
		{
			const fields = this.#entity === null ? [] : this.#options.dataSource.getSelectable(this.#entity.typeId);
			this.#selectableTitles = new Map(fields.map((field) => [field.name, field.title]));
		}

		return this.#selectableTitles.get(fieldName) ?? fieldName;
	}

	static #toAddItem(item: RelatedValue): AddItem
	{
		return { name: item.name, fillable: item.editable === true && isKnownType(item.type) };
	}

	#canEdit(): boolean
	{
		return this.#entity !== null && this.#entity.canEdit === true && this.#entity.hidden !== true;
	}

	// A value is changed when the entity can be changed, the value is editable and its type is known
	#canChange(item: RelatedValue): boolean
	{
		return this.#canEdit() && item.editable === true && isKnownType(item.type);
	}

	// A type outside the dictionary breaks the contract: the field is read-only and the console tells of it
	static #warnUnknownType(item: RelatedValue): void
	{
		if (!isKnownType(item.type))
		{
			// eslint-disable-next-line no-console
			console.warn(
				`${EXTENSION_NAME}: the type "${item.type}" of the field ${item.name} is unknown,`,
				'the field is read-only',
			);
		}
	}

	static #isEmpty(item: RelatedValue): boolean
	{
		return !Type.isStringFilled(item.display);
	}
}
