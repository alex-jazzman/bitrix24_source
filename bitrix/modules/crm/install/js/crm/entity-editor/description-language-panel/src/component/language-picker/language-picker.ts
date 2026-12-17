import { Dom, Event, Tag, Text } from 'main.core';
import 'ui.forms';

import { ClassName } from '../../const/const';
import { phrase } from '../../lib/phrase/phrase';
import { type PanelLanguage } from '../../types';

import './language-picker.css';

const TITLE_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_PICKER_TITLE';

const PLACEHOLDER_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_PICKER_PLACEHOLDER';

const EMPTY_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_PICKER_EMPTY';

/**
 * The marks the tests walk the search by (`references/testid-canon.md`). A language offered is an item
 * of a list and carries the code of that language.
 */
const TestId = Object.freeze({
	Picker: 'crm-system-field-lang-panel-picker',
	Search: 'crm-system-field-lang-panel-picker-search',
	List: 'crm-system-field-lang-panel-picker-list',
	Empty: 'crm-system-field-lang-panel-picker-empty',
	Item: 'crm-system-field-lang-panel-picker-item',
});

type LanguagePickerOptions = {
	languages: PanelLanguage[],
	onSelect: (lang: PanelLanguage) => void,
};

/**
 * The search of a language and the languages the panel does not show yet.
 *
 * The languages are the ones of the answer of API-40 and never a list of the panel's own: choosing one
 * asks the server nothing at all, it only adds a row. A chosen language leaves the search for good, and
 * there is no way back - a row of a language is never removed, a language is emptied by an empty text.
 */
export class LanguagePicker
{
	#rest: PanelLanguage[];
	#onSelect: (lang: PanelLanguage) => void;
	#node: HTMLElement | null = null;
	#list: HTMLElement | null = null;
	#search: HTMLInputElement | null = null;

	constructor(options: LanguagePickerOptions)
	{
		this.#rest = [...options.languages];
		this.#onSelect = options.onSelect;
	}

	render(): HTMLElement
	{
		this.#search = Tag.render<HTMLInputElement>`
			<input class="ui-ctl-element" type="text" data-testid="${TestId.Search}">
		`;
		this.#search.placeholder = phrase(PLACEHOLDER_PHRASE);
		Event.bind(this.#search, 'input', () => this.#refresh());

		this.#list = Tag.render`<div class="${ClassName.PickerList}" data-testid="${TestId.List}"></div>`;

		const node = Tag.render`
			<div class="${ClassName.Picker}" data-testid="${TestId.Picker}">
				${this.#title()}
				<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">${this.#search}</div>
				${this.#list}
			</div>
		`;

		this.#node = node;
		this.#refresh();

		return node;
	}

	#title(): HTMLElement | string
	{
		const text = phrase(TITLE_PHRASE);

		return text === '' ? '' : Tag.render`<div class="ui-ctl-label-text">${Text.encode(text)}</div>`;
	}

	/** The languages the search offers right now: the ones with no row yet, matched by name or by code. */
	#matched(): PanelLanguage[]
	{
		const query = (this.#search?.value ?? '').trim().toLowerCase();

		return query === '' ? this.#rest : this.#rest.filter((lang: PanelLanguage) => matches(lang, query));
	}

	#refresh(): void
	{
		if (!this.#list)
		{
			return;
		}

		Dom.clean(this.#list);

		// every language of the portal is shown by a row of its own: there is nothing left to add
		if (this.#rest.length === 0)
		{
			Dom.hide(this.#node);

			return;
		}

		const matched = this.#matched();

		if (matched.length === 0)
		{
			this.#showNothingFound();

			return;
		}

		matched.forEach((lang: PanelLanguage) => this.#list?.append(this.#link(lang)));
	}

	#showNothingFound(): void
	{
		const text = phrase(EMPTY_PHRASE);

		if (text === '')
		{
			return;
		}

		const note = Tag.render`<div class="${ClassName.PickerEmpty}" data-testid="${TestId.Empty}"></div>`;
		note.textContent = text;
		this.#list?.append(note);
	}

	/** The name of a language is text of the portal, so it is set as a property and never interpolated. */
	#link(lang: PanelLanguage): HTMLElement
	{
		const link = Tag.render`
			<a class="ui-link" href="#" data-language="${lang.id}" data-testid="${TestId.Item}-${lang.id}"></a>
		`;
		link.textContent = lang.name;
		Event.bind(link, 'click', (event: MouseEvent) => {
			event.preventDefault();
			this.#select(lang);
		});

		return link;
	}

	/**
	 * The search is emptied along with the choice: the query that found the language would otherwise
	 * answer the next look with the very language that has just left the list.
	 */
	#select(lang: PanelLanguage): void
	{
		this.#rest = this.#rest.filter((item: PanelLanguage) => item.id !== lang.id);

		if (this.#search)
		{
			this.#search.value = '';
		}

		this.#refresh();
		this.#onSelect(lang);
	}
}

function matches(lang: PanelLanguage, query: string): boolean
{
	return lang.name.toLowerCase().includes(query) || lang.id.toLowerCase().includes(query);
}
