import { Dom, Event, Tag, Text, Type } from 'main.core';
import { Label, LabelSize, LabelStyle } from 'ui.system.label';
import 'ui.forms';

import { ClassName, ProductClassName, RowState } from '../../const/const';
import { phrase } from '../../lib/phrase/phrase';
import {
	type LanguageRowModel,
	type LanguageRowSet,
	type LanguageRowState,
	type LanguageTexts,
	type PanelData,
	type PanelLanguage,
	type PanelOptions,
} from '../../types';

import './language-row.css';

const FIELD_ROWS = 3;

const CAPTION_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_ROW_LABEL';

const BETA_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_LANGUAGE_BETA';

const NOTE_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_FILLED_ELSEWHERE';

const COUNTER_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_LENGTH_COUNTER';

const REMOVAL_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_RESET_MARK';

/**
 * The message of a text too long, worded by the product: the limit is one for every way the text is
 * written, so the panel takes the phrase of the editor of entities instead of wording a second one.
 */
const LENGTH_ERROR_PHRASE = 'UI_ENTITY_EDITOR_UF_CONFIGURATORS_TOOLTIP_LENGTH_VALIDATION_ERROR';

/**
 * The marks the tests walk a row by (`references/testid-canon.md`). The row itself is an item of a list
 * and carries the code of its language; everything inside it is looked for within that row, so the
 * marks of the parts need no code of their own.
 */
const TestId = Object.freeze({
	Row: 'crm-system-field-lang-panel-row',
	Label: 'crm-system-field-lang-panel-label',
	Text: 'crm-system-field-lang-panel-text',
	Length: 'crm-system-field-lang-panel-length',
	State: 'crm-system-field-lang-panel-state',
	Note: 'crm-system-field-lang-panel-note',
	Error: 'crm-system-field-lang-panel-error',
});

const StatePhrase: { [state: string]: string } = Object.freeze({
	[RowState.Current]: 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_STATE_CURRENT',
	[RowState.Filled]: 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_STATE_FILLED',
	[RowState.ProductDefault]: 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_STATE_PRODUCT_DEFAULT',
});

const StateStyle: { [state: string]: string } = Object.freeze({
	[RowState.Current]: LabelStyle.TINTED,
	[RowState.Filled]: LabelStyle.TINTED_SUCCESS,
	[RowState.ProductDefault]: LabelStyle.TINTED_NO_ACCENT,
});

type LanguageRowOptions = {
	model: LanguageRowModel,
	filledLanguageNames: string[],
	maxLength?: number,
	onInput?: () => void,
};

/**
 * One language of the panel: the caption of the field, the field itself, the counter of the length and
 * the marks of the state of the language. Where the language is empty while another one is not, a line
 * under the field says where the text does stand - the text of that language is never copied into this
 * field, because an administrator correcting a letter in it would save somebody else's language as a
 * translation of his own (rule 2 of section 5).
 *
 * The value and the phrase of the product are set as properties of the field and never interpolated
 * into the template: both are raw text, and an attribute of `Tag.render` is decoded rather than encoded.
 *
 * `maxLength` is the limit the answer named (API-40 / TPL-40) and never a number of our own. A row
 * built without it measures nothing: neither the counter nor the message of a text too long is drawn,
 * and the row is never the one that blocks the apply.
 */
export class LanguageRow
{
	#model: LanguageRowModel;
	#filledLanguageNames: string[];
	#maxLength: number;
	#onInput: () => void;
	#field: HTMLTextAreaElement | null = null;
	#fieldBox: HTMLElement | null = null;
	#labelNode: HTMLElement | null = null;
	#counter: HTMLElement | null = null;
	#error: HTMLElement | null = null;
	#removalMark: HTMLElement | null = null;

	constructor(options: LanguageRowOptions)
	{
		this.#model = options.model;
		this.#filledLanguageNames = options.filledLanguageNames;
		this.#maxLength = options.maxLength ?? 0;
		this.#onInput = options.onInput ?? (() => {});
	}

	get lang(): PanelLanguage
	{
		return this.#model.lang;
	}

	/** The text as it stands in the field, or the one the row was built with while it is not drawn yet. */
	get value(): string
	{
		return this.#field?.value ?? this.#model.value;
	}

	/** Whether the text of this row is longer than the limit - the answer the apply of the panel asks for. */
	get isTooLong(): boolean
	{
		return this.#maxLength > 0 && this.value.length > this.#maxLength;
	}

	render(): HTMLElement
	{
		this.#field = Tag.render<HTMLTextAreaElement>`
			<textarea class="ui-ctl-element ui-ctl-w100" rows="${FIELD_ROWS}" data-testid="${TestId.Text}"></textarea>
		`;
		this.#field.value = this.#model.value;
		this.#field.placeholder = this.#model.placeholder;
		Event.bind(this.#field, 'input', () => this.#onFieldInput());

		this.#fieldBox = Tag.render`<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">${this.#field}</div>`;

		this.#labelNode = Tag.render`
			<div class="ui-ctl-label-text ${ClassName.RowLabel}" data-testid="${TestId.Label}">
				${Text.encode(this.#caption())}${this.#betaLabel()}
			</div>
		`;

		const node = Tag.render`
			<div
				class="${ClassName.Row}"
				data-language="${this.#model.lang.id}"
				data-testid="${TestId.Row}-${this.#model.lang.id}"
			>
				${this.#labelNode}
				${this.#fieldBox}
				${this.#metaRow()}
				${this.#note()}
			</div>
		`;

		// a text that arrived over the limit says so at once, before a single letter is typed
		this.#refreshError();

		return node;
	}

	/** Moves the caret into the field - where a language added by the search is expected to be typed. */
	focus(): void
	{
		this.#field?.focus();
	}

	/** Whether the text is open to editing: a question the panel asks is answered and not typed over. */
	setEditable(isEditable: boolean): void
	{
		if (this.#field)
		{
			this.#field.disabled = !isEditable;
		}
	}

	/** The mark of a text the reset is about to take away, as the confirmation of the reset shows it. */
	setRemovalMark(isMarked: boolean): void
	{
		if (!isMarked)
		{
			this.#removalMark?.remove();
			this.#removalMark = null;

			return;
		}

		if (this.#removalMark)
		{
			return;
		}

		const mark = label(phrase(REMOVAL_PHRASE), LabelStyle.TINTED_ALERT);

		if (Type.isString(mark))
		{
			return;
		}

		this.#removalMark = mark;
		this.#labelNode?.append(mark);
	}

	#onFieldInput(): void
	{
		this.#refreshCounter();
		this.#refreshError();
		this.#onInput();
	}

	/** The counter of the length and the marks of the state stand on one line, as the mockup lays them. */
	#metaRow(): HTMLElement | string
	{
		const counter = this.#renderCounter();
		const states = this.#stateRow();

		return counter === '' && states === ''
			? ''
			: Tag.render`<div class="${ClassName.RowMeta}">${counter}${states}</div>`
		;
	}

	#renderCounter(): HTMLElement | string
	{
		if (this.#counterText() === '')
		{
			return '';
		}

		const counter = Tag.render`<div class="${ClassName.RowCounter}" data-testid="${TestId.Length}"></div>`;

		this.#counter = counter;
		this.#refreshCounter();

		return counter;
	}

	#refreshCounter(): void
	{
		if (this.#counter)
		{
			this.#counter.textContent = this.#counterText();
		}
	}

	#counterText(): string
	{
		return this.#maxLength > 0
			? phrase(COUNTER_PHRASE, {
				'#COUNT#': String(this.value.length),
				'#MAX#': String(this.#maxLength),
			})
			: ''
		;
	}

	/**
	 * The message of a text too long, under the field and in the class of the product. Where the phrase
	 * has not arrived, nothing is drawn - and the apply stays blocked all the same, because it asks the
	 * rows themselves and not this label.
	 */
	#refreshError(): void
	{
		if (!this.isTooLong)
		{
			this.#error?.remove();
			this.#error = null;

			return;
		}

		if (this.#error)
		{
			return;
		}

		const text = phrase(LENGTH_ERROR_PHRASE, { '#MAX_LENGTH#': String(this.#maxLength) });

		if (text === '')
		{
			return;
		}

		const error = Tag.render`
			<label class="${ProductClassName.FieldError} ${ClassName.RowError}" data-testid="${TestId.Error}"></label>
		`;

		error.textContent = text;
		this.#error = error;
		Dom.insertAfter(error, this.#fieldBox);
	}

	#caption(): string
	{
		return phrase(CAPTION_PHRASE, { '#LANGUAGE#': this.#model.lang.name });
	}

	#betaLabel(): HTMLElement | string
	{
		return this.#model.lang.isBeta ? label(phrase(BETA_PHRASE), LabelStyle.TINTED_NO_ACCENT) : '';
	}

	/**
	 * The marks of the state of the row. The mark of the current language stands next to the mark of what
	 * the language holds, because being the language of the administrator says nothing about its text.
	 */
	#stateRow(): HTMLElement | string
	{
		const labels = this.#states()
			.map((state: LanguageRowState) => label(phrase(StatePhrase[state] ?? ''), StateStyle[state]))
			.filter((node: HTMLElement | string): node is HTMLElement => node !== '')
		;

		return labels.length > 0
			? Tag.render`<div class="${ClassName.RowState}" data-testid="${TestId.State}">${labels}</div>`
			: ''
		;
	}

	#states(): LanguageRowState[]
	{
		const held = contentState(this.#model.value, this.#model.placeholder);

		return this.#model.state === RowState.Current && held !== RowState.Empty
			? [RowState.Current, held]
			: [this.#model.state]
		;
	}

	#note(): HTMLElement | string
	{
		if (!this.#model.filledElsewhere)
		{
			return '';
		}

		const text = phrase(NOTE_PHRASE, { '#LANGUAGES#': this.#filledLanguageNames.join(', ') });

		return text === ''
			? ''
			: Tag.render`<div class="${ClassName.RowNote}" data-testid="${TestId.Note}">${Text.encode(text)}</div>`
		;
	}
}

/**
 * The initial set of rows and the counter of the header (ALG-40).
 *
 * A language is shown once it has something to show - a text of its own, a phrase of the product, or
 * the fact that it is the language the administrator works in. `texts` and `defaultTexts` are sparse on
 * both sides: a missing key is a language with no record of its own, not a broken answer, so nothing is
 * looked up along a chain of languages here.
 */
export function buildLanguageRows(data: PanelData, options: PanelOptions): LanguageRowSet
{
	// a reset the form holds but has not saved yet takes the stored texts out of the picture: the write it
	// is about to make removes every language of the level, so drawing what the storage still holds would
	// show the administrator rows that are already gone as far as the form is concerned
	const texts = resolveTexts(data.languages, options.texts, options.isReset === true ? {} : data.texts);
	const phrases = resolveTexts(data.languages, options.defaultTexts, data.defaultTexts);
	const filledLanguages = data.languages.filter((lang: PanelLanguage) => texts[lang.id] !== '');
	const hasSomethingToShow = (lang: PanelLanguage): boolean => {
		return lang.isCurrent || texts[lang.id] !== '' || phrases[lang.id] !== '';
	};

	const rows = data.languages
		.filter((lang: PanelLanguage) => hasSomethingToShow(lang))
		.map((lang: PanelLanguage) => ({
			lang,
			value: texts[lang.id],
			placeholder: phrases[lang.id],
			state: rowState(lang, texts[lang.id], phrases[lang.id]),
			filledElsewhere: texts[lang.id] === '' && filledLanguages.length > 0,
		}))
	;

	return {
		rows,
		restLanguages: data.languages.filter((lang: PanelLanguage) => !hasSomethingToShow(lang)),
		filledCount: filledLanguages.length,
		totalCount: data.languages.length,
		filledLanguageNames: filledLanguages.map((lang: PanelLanguage) => lang.name),
	};
}

/**
 * The row a language added by the search starts from. The search offers a language only while it has
 * nothing at all to show, so such a row starts with neither a text nor a phrase of the product behind
 * it - and nothing is also what the collect of the changes measures it against, so a language added
 * and left alone is no edit (ALG-41).
 */
export function addedLanguageRow(lang: PanelLanguage, rowSet: LanguageRowSet): LanguageRowModel
{
	return {
		lang,
		value: '',
		placeholder: '',
		state: RowState.Empty,
		filledElsewhere: rowSet.filledLanguageNames.length > 0,
	};
}

/** The text of every language, the unsaved state of the form ahead of the answer of the server. */
function resolveTexts(
	languages: PanelLanguage[],
	formTexts: LanguageTexts = {},
	answerTexts: LanguageTexts = {},
): LanguageTexts
{
	return Object.fromEntries(
		languages.map((lang: PanelLanguage) => [lang.id, formTexts[lang.id] ?? answerTexts[lang.id] ?? '']),
	);
}

function rowState(lang: PanelLanguage, text: string, productPhrase: string): LanguageRowState
{
	return lang.isCurrent ? RowState.Current : contentState(text, productPhrase);
}

/** What the language holds, the language of the administrator aside: its own text beats the phrase. */
function contentState(text: string, productPhrase: string): LanguageRowState
{
	if (text !== '')
	{
		return RowState.Filled;
	}

	return productPhrase === '' ? RowState.Empty : RowState.ProductDefault;
}

/** A mark of the design system, or nothing at all where its phrase has not arrived. */
function label(value: string, style: string): HTMLElement | string
{
	if (value === '')
	{
		return '';
	}

	// `LabelOptions` of the module ui is a Flow type: its optional members read as required ones in
	// TypeScript, so every one of them is named here rather than left to the default of the class
	return new Label({ value, style, size: LabelSize.XS, border: false }).render();
}
