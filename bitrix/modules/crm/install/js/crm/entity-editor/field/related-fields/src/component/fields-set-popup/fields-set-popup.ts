import { Dom, Loc, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { CheckboxList } from 'ui.dialogs.checkbox-list';

import {
	type DataSourceRefusal,
	type FieldInfo,
	type RelatedFieldsDataSource,
	type ViewScope,
} from '../../model/related-entity/types';

import './fields-set-popup.css';

// The same field may stand in two sections (a phone of both types): the id of an option is its type and its name
const ID_SEPARATOR = '::';
const COLUMN_COUNT = 3;
const POPUP_WIDTH = 900;
// the base class of the component stays; the root of the core carries the rules of the row above the footer
const POPUP_CLASS_NAME = 'ui-checkbox-list-popup crm-related-fields crm-related-fields-set-popup';
const ScopeValue = Object.freeze({
	Personal: 'P',
	Custom: 'CUSTOM',
});

export type FieldsSetPopupOptions = {
	dataSource: RelatedFieldsDataSource,
	typeIds: number[],
	// the titles of the sections, from the description of the relation
	titles: Record<number, string>,
	// where the set is kept: the caption above the footer names it
	scopeCaption: ViewScope,
};

type Section = {
	typeId: number,
	key: string,
	title: string,
	// the order of the list: the selected items in the order of the set, then the others in the order of the source
	items: FieldInfo[],
	// the names marked when the popup opened, in the order of the set
	initial: string[],
	// the names of the start set, marked by "Default"
	startSet: string[],
};

type Sets = Record<number, string[] | null>;

// The items of BX.UI.CheckboxList
type ListSection = {
	key: string,
	title: string,
	value: boolean,
};

type ListCategory = {
	key: string,
	sectionKey: string,
	title: string,
};

type ListOption = {
	id: string,
	title: string,
	categoryKey: string,
	value: boolean,
	defaultValue: boolean,
	data: { typeId: number, name: string },
};

function getPhrase(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

function getScopeNote(scope: ViewScope): string
{
	if (scope === ScopeValue.Personal)
	{
		return getPhrase('CRM_RELATED_FIELDS_SCOPE_PERSONAL');
	}

	if (scope === ScopeValue.Custom)
	{
		return getPhrase('CRM_RELATED_FIELDS_SCOPE_CUSTOM');
	}

	return getPhrase('CRM_RELATED_FIELDS_SCOPE_COMMON');
}

function isSameSet(names: string[], other: string[]): boolean
{
	return names.length === other.length && names.every((name) => other.includes(name));
}

function isSameList(names: string[], other: string[]): boolean
{
	return names.length === other.length && names.every((name, index) => other[index] === name);
}

function getErrorText(reason: unknown): string
{
	const errors = Type.isPlainObject(reason) && Type.isArray((reason as DataSourceRefusal).errors)
		? (reason as DataSourceRefusal).errors
		: [];
	const messages = errors
		.map((error) => (Type.isPlainObject(error) ? error.message : ''))
		.filter((message) => Type.isStringFilled(message));

	return messages.length > 0 ? messages.join(' ') : getPhrase('CRM_RELATED_FIELDS_SAVE_ERROR');
}

/**
 * The popup "Which fields to show" on the native BX.UI.CheckboxList: a section for each type of the
 * relation, the search, "Default", "Save" and "Cancel", the caption of the place of the set above the
 * footer. "Save" writes the changed sections in one call; the popup waits for the answer and shows a
 * refusal in itself. One popup on the page: opening a new one closes the former.
 */
export class FieldsSetPopup
{
	static #current: FieldsSetPopup | null = null;

	#options: FieldsSetPopupOptions;
	#sections: Section[];
	#list: CheckboxList | null = null;
	#alert: HTMLElement | null = null;
	#resolve: (() => void) | null = null;
	#defaultPressed: boolean = false;
	#saving: boolean = false;
	#closed: boolean = false;

	/**
	 * Fulfilled after "Save" has written the set, or when no section has changed (nothing is written).
	 * "Cancel", the cross, Esc and a click outside leave it pending.
	 */
	static open(options: FieldsSetPopupOptions): Promise<void>
	{
		if (!Type.isArrayFilled(options.typeIds))
		{
			return Promise.resolve();
		}

		if (FieldsSetPopup.#current)
		{
			FieldsSetPopup.#current.#destroy();
		}

		const popup = new FieldsSetPopup(options);
		FieldsSetPopup.#current = popup;

		return popup.#show();
	}

	constructor(options: FieldsSetPopupOptions)
	{
		this.#options = options;
		this.#sections = options.typeIds.map((typeId) => this.#createSection(typeId));
	}

	#createSection(typeId: number): Section
	{
		const { dataSource, titles } = this.#options;
		const offered = dataSource.getSelectable(typeId);
		const selectable = Type.isArray(offered) ? offered : [];
		const set = dataSource.getSet(typeId);
		const byName = new Map(selectable.map((item) => [item.name, item]));
		const used = new Set<string>();
		const selected: FieldInfo[] = [];
		(Type.isArray(set) ? set : []).forEach((name) => {
			const item = byName.get(name);
			if (item && !used.has(name))
			{
				selected.push(item);
				used.add(name);
			}
		});
		const others = selectable.filter((item) => {
			if (used.has(item.name))
			{
				return false;
			}
			used.add(item.name);

			return true;
		});

		return {
			typeId,
			key: String(typeId),
			title: Type.isStringFilled(titles?.[typeId]) ? titles[typeId] : String(typeId),
			items: [...selected, ...others],
			initial: selected.map((item) => item.name),
			startSet: selectable.filter((item) => item.isDefault === true).map((item) => item.name),
		};
	}

	#show(): Promise<void>
	{
		return new Promise((resolve) => {
			this.#resolve = resolve;
			const list = this.#createList();
			this.#list = list;
			list.show();
			// a click outside and Esc close the popup of the component without its "onCancel"
			list.getPopup().subscribe('onClose', this.#handleClose);
			this.#appendNote(list.getPopup().getContentContainer());
		});
	}

	#createList(): CheckboxList
	{
		const sections: ListSection[] = [];
		const categories: ListCategory[] = [];
		const options: ListOption[] = [];
		this.#sections.forEach((section) => {
			// a section and a category with the same key, as the card settings of the kanban do
			sections.push({ key: section.key, title: section.title, value: true });
			categories.push({ key: section.key, sectionKey: section.key, title: section.title });

			const marked = new Set(section.initial);
			section.items.forEach((item) => {
				options.push({
					id: FieldsSetPopup.#getOptionId(section, item.name),
					title: item.title,
					categoryKey: section.key,
					value: marked.has(item.name),
					defaultValue: item.isDefault === true,
					data: { typeId: section.typeId, name: item.name },
				});
			});
		});

		// The empty states are read by the component, though its type of the texts does not list them;
		// an empty text leaves the own phrase of the component
		const lang = {
			title: getPhrase('CRM_RELATED_FIELDS_SET_TITLE'),
			switcher: '',
			placeholder: getPhrase('CRM_RELATED_FIELDS_SET_SEARCH'),
			acceptBtn: getPhrase('CRM_RELATED_FIELDS_SAVE'),
			cancelBtn: getPhrase('CRM_RELATED_FIELDS_SET_CANCEL'),
			defaultBtn: getPhrase('CRM_RELATED_FIELDS_SET_DEFAULT'),
			selectAllBtn: '',
			deselectAllBtn: '',
			emptyStateTitle: getPhrase('CRM_RELATED_FIELDS_SET_EMPTY_TITLE'),
			emptyStateDescription: getPhrase('CRM_RELATED_FIELDS_SET_EMPTY_TEXT'),
			allSectionsDisabledTitle: getPhrase('CRM_RELATED_FIELDS_SET_ALL_HIDDEN'),
		};

		return new CheckboxList({
			columnCount: COLUMN_COUNT,
			lang,
			sections,
			categories,
			options,
			// the popup reads closeAfterApply from params only: it stays open until the write answers
			params: {
				useSearch: true,
				showBackToDefaultSettings: true,
				destroyPopupAfterClose: true,
				closeAfterApply: false,
			},
			// no events here: the component replaces them with its own
			popupOptions: {
				className: POPUP_CLASS_NAME,
				width: POPUP_WIDTH,
			},
			events: {
				onDefault: this.#handleDefault,
				onApply: this.#handleApply,
				onCancel: this.#handleCancel,
			},
		});
	}

	static #getOptionId(section: Section, name: string): string
	{
		return `${section.key}${ID_SEPARATOR}${name}`;
	}

	// The row above the footer: the caption of the place of the set and the container of an error, made before its text
	#appendNote(content: HTMLElement): void
	{
		this.#alert = Dom.create('div', {
			props: { className: 'crm-related-fields-set-popup-error' },
			attrs: { role: 'alert' },
		});
		const row = Dom.create('div', {
			props: { className: 'crm-related-fields-set-popup-row' },
			children: [
				Dom.create('div', {
					props: { className: 'crm-related-fields-set-popup-note' },
					text: getScopeNote(this.#options.scopeCaption),
				}),
				this.#alert,
			],
		});

		const footer = content.querySelector<HTMLElement>('.ui-checkbox-list__footer');
		if (footer)
		{
			Dom.insertBefore(row, footer);
		}
		else
		{
			Dom.append(row, content);
		}
	}

	// "Default" brings the start set back: a section left with it goes as null, the key of its set is removed
	#handleDefault = (): void => {
		this.#defaultPressed = true;
	};

	#handleCancel = (): void => {
		this.#closed = true;
	};

	#handleClose = (): void => {
		this.#closed = true;
	};

	#handleApply = (event: BaseEvent): void => {
		if (this.#closed || this.#saving)
		{
			return;
		}

		const data = event.getData();
		const checked = new Set<string>(Type.isArray(data?.fields) ? data.fields : []);
		const sets = this.#getChangedSets(checked);

		this.#saving = true;
		this.#showError('');
		const write = Object.keys(sets).length > 0
			? Promise.resolve().then(() => this.#options.dataSource.saveSet(sets))
			: Promise.resolve();

		// a popup closed during the write is left alone: the write goes on, its answer changes nothing here
		write
			.then(() => {
				this.#saving = false;
				if (!this.#closed)
				{
					this.#finish();
				}
			})
			.catch((reason: unknown) => {
				this.#saving = false;
				if (!this.#closed)
				{
					this.#showError(getErrorText(reason));
				}
			});
	};

	// Only the changed sections: the names of a section in the order of the list, or null after "Default"
	#getChangedSets(checked: Set<string>): Sets
	{
		const sets: Sets = {};
		this.#sections.forEach((section) => {
			const names = section.items
				.filter((item) => checked.has(FieldsSetPopup.#getOptionId(section, item.name)))
				.map((item) => item.name);

			if (this.#defaultPressed && isSameSet(names, section.startSet))
			{
				sets[section.typeId] = null;
			}
			else if (!isSameList(names, section.initial))
			{
				sets[section.typeId] = names;
			}
		});

		return sets;
	}

	#showError(message: string): void
	{
		if (this.#alert)
		{
			Dom.adjust(this.#alert, { text: message });
		}
	}

	#finish(): void
	{
		this.#destroy();
		this.#resolve?.();
	}

	#destroy(): void
	{
		this.#closed = true;
		this.#list?.destroy();
		this.#list = null;
		if (FieldsSetPopup.#current === this)
		{
			FieldsSetPopup.#current = null;
		}
	}
}
