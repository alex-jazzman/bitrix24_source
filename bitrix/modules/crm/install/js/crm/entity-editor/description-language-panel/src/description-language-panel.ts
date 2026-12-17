import { Dom, Tag, Text, Type } from 'main.core';
import { Button, ButtonColor, type ButtonOptions, SaveButton } from 'ui.buttons';
import { Layout } from 'ui.sidepanel.layout';
import 'ui.alerts';

import { LanguagePicker } from './component/language-picker/language-picker';
import { addedLanguageRow, buildLanguageRows, LanguageRow } from './component/language-row/language-row';
import { ClassName, Panel } from './const/const';
import {
	collectChanges,
	hasOwnRecords,
	ownRecordLanguages,
	takeSnapshot,
} from './feature/collect-changes/collect-changes';
import { panelData } from './infrastructure/service/panel-data/panel-data';
import { phrase, pluralPhrase } from './lib/phrase/phrase';
import {
	type LanguageRowModel,
	type LanguageRowSet,
	type LanguageTexts,
	type PanelData,
	type PanelLanguage,
	type PanelOptions,
	type PanelResult,
} from './types';

import './css/style.css';

type SliderOptions = {
	width: number,
	cacheable: boolean,
	contentCallback: () => Promise<HTMLElement>,
	events: { [eventName: string]: () => void },
};

type SliderInstance = {
	open: (url: string, options: SliderOptions) => void,
	close: () => void,
};

// the slider always belongs to the root window, and `BX.SidePanel.Instance` is a getter that answers
// with the one of the top window whichever frame asks - the same way `list-editor` opens its slider
declare const BX: {
	SidePanel: { Instance: SliderInstance },
};

/** A button of the footer, the ones the layout makes itself included: all of them are of `ui.buttons`. */
type FooterButton = {
	getContainer: () => HTMLElement,
};

type LayoutButtons = {
	cancelButton: FooterButton,
	closeButton: FooterButton,
};

/** A button of the footer the panel makes of its own: the code of its caption and what it does. */
type FooterButtonOptions = {
	code: string,
	color: string,
	className?: string,
	testId: string,
	action: () => void,
};

type ErrorResponse = {
	errors?: Array<{ message?: string }>,
};

/**
 * The marks the tests walk the panel by (`references/testid-canon.md`): the container of the panel, the
 * lists of it and every button it makes itself. The marks of the rows and of the search stand in their
 * own components.
 */
const TestId = Object.freeze({
	Panel: 'crm-system-field-lang-panel',
	Counter: 'crm-system-field-lang-panel-counter',
	Rows: 'crm-system-field-lang-panel-rows',
	Warning: 'crm-system-field-lang-panel-warning',
	Apply: 'crm-system-field-lang-panel-apply',
	Reset: 'crm-system-field-lang-panel-reset',
	ResetConfirm: 'crm-system-field-lang-panel-reset-confirm',
	ResetCancel: 'crm-system-field-lang-panel-reset-cancel',
	Refusal: 'crm-system-field-lang-panel-refusal',
	RefusalText: 'crm-system-field-lang-panel-refusal-text',
});

const COUNTER_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_FILLED_COUNTER';

const RESET_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_RESET';

const RESET_CONFIRM_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_RESET_CONFIRM';

const RESET_CANCEL_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_RESET_CANCEL';

const RESET_WARNING_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_RESET_WARNING';

/**
 * The text of a refusal as the answer worded it. Every refusal of API-40 carries one, and the phrase
 * of our own stands in only where the request never reached the server.
 */
function errorMessage(response: ErrorResponse): string
{
	const message = response?.errors?.[0]?.message ?? '';

	return Type.isStringFilled(message)
		? message
		: phrase('CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_ERROR_TEXT')
	;
}

/**
 * The limit of the length as a number the panel can measure by, or nothing at all. The limit is named
 * by the form (TPL-40) or by the answer (API-40) and is never written here: a panel that was told no
 * limit draws no counter and blocks nothing.
 */
function limitOf(value?: number): number
{
	return Type.isNumber(value) && value > 0 ? value : 0;
}

/**
 * `ButtonOptions` of the module ui is a Flow type: its optional members read as required ones in
 * TypeScript, and a handler that returns nothing does not fit its `onclick` either.
 */
function buttonOptions(options: object): ButtonOptions
{
	return options as unknown as ButtonOptions;
}

/** Both states of the panel are drawn into one footer, and the state of the panel says which is seen. */
function showNode(node: HTMLElement | null, isShown: boolean): void
{
	if (node)
	{
		Dom.style(node, 'display', isShown ? null : 'none');
	}
}

function showButton(button: FooterButton | null, isShown: boolean): void
{
	showNode(button ? button.getContainer() : null, isShown);
}

/**
 * The hint of a system field in every language of the portal (TPL-40).
 *
 * The panel saves nothing: it hands the languages that changed back to the form, and the form writes
 * them when it is saved itself. So the promise is resolved by the button of the save of the panel and
 * by nothing else - a cancelled panel, a closed slider and `Esc` reject it, and the form stays as it
 * was.
 */
export class SystemFieldDescriptionLanguagePanel
{
	// one panel over one field: a second click while the slider stands open joins the promise of the
	// open one instead of stacking a slider over a slider
	static #current: SystemFieldDescriptionLanguagePanel | null = null;

	static open(options: PanelOptions): Promise<PanelResult>
	{
		if (!this.#current)
		{
			this.#current = new this(options);
			this.#current.#showSlider();
		}

		return this.#current.#promise;
	}

	#options: PanelOptions;
	#data: PanelData | null = null;
	#rows: LanguageRow[] = [];
	#rowSet: LanguageRowSet | null = null;
	#content: HTMLElement | null = null;
	#rowList: HTMLElement | null = null;
	#warning: HTMLElement | null = null;
	#saveButton: SaveButton | null = null;
	#cancelButton: FooterButton | null = null;
	#footerGap: HTMLElement | null = null;
	#resetButton: Button | null = null;
	#confirmResetButton: Button | null = null;
	#cancelResetButton: Button | null = null;
	#maxLength: number = 0;
	#snapshot: LanguageTexts = {};
	#promise: Promise<PanelResult>;
	#resolve: (result: PanelResult) => void = () => {};
	#reject: (reason: Error) => void = () => {};
	#isApplied: boolean = false;
	#isConfirmingReset: boolean = false;

	constructor(options: PanelOptions)
	{
		this.#options = options;
		this.#promise = new Promise((resolve, reject) => {
			this.#resolve = resolve;
			this.#reject = reject;
		});
	}

	#showSlider(): void
	{
		BX.SidePanel.Instance.open(Panel.SliderUrl, {
			width: Panel.SliderWidth,
			cacheable: false,
			contentCallback: () => this.#createContent(),
			events: {
				onDestroy: () => this.#release(),
			},
		});
	}

	/**
	 * The slider is gone, whichever way it went. The panel that was applied has answered already;
	 * every other way out is a cancellation, and the form is told nothing at all.
	 */
	#release(): void
	{
		SystemFieldDescriptionLanguagePanel.#current = null;

		if (!this.#isApplied)
		{
			this.#reject(new Error('The language panel of the description was cancelled'));
		}
	}

	/**
	 * The form is handed the languages that changed and writes them itself: nothing is saved here, and
	 * nothing at all is saved until the form itself is saved.
	 *
	 * A text over the limit stops the apply here as well as at the button: the limit is checked the same
	 * on every path of the write (rule 7 of section 5), and a disabled button is a way of saying so and not the
	 * check itself.
	 */
	#apply(): void
	{
		if (this.#hasTooLongText())
		{
			return;
		}

		this.#isApplied = true;
		this.#resolve({
			changedLanguages: collectChanges(this.#rows, this.#snapshot),
			helpArticleCode: this.#helpArticleCode(),
			isReset: false,
		});

		BX.SidePanel.Instance.close();
	}

	/**
	 * The question of the reset: the warning above, a mark on every text about to go, and nothing left to
	 * edit while the question stands. Nothing is deleted here - the answer of the panel is what deletes,
	 * and the form is what writes that answer down.
	 */
	#startReset(): void
	{
		const removed = new Set(ownRecordLanguages(this.#snapshot));

		if (this.#isConfirmingReset || removed.size === 0)
		{
			return;
		}

		this.#isConfirmingReset = true;
		this.#rows.forEach((row: LanguageRow) => {
			row.setEditable(false);
			row.setRemovalMark(removed.has(row.lang.id));
		});

		Dom.addClass(this.#content, ClassName.Confirming);
		this.#showWarning(removed);
		this.#refreshFooter();
	}

	/** The question is taken back, and the panel stands as it stood - every text of it editable again. */
	#stopReset(): void
	{
		this.#isConfirmingReset = false;
		this.#rows.forEach((row: LanguageRow) => {
			row.setEditable(true);
			row.setRemovalMark(false);
		});

		Dom.removeClass(this.#content, ClassName.Confirming);
		this.#warning?.remove();
		this.#warning = null;
		this.#refreshFooter();
	}

	/**
	 * The answer of the reset (ALG-41): the flag alone, no text of any language and no code of an article
	 * - the hint of the field goes back to the phrase of the product, and the code the form was given
	 * belongs to a record that is about to be gone (TPL-40).
	 *
	 * The languages are not listed because listing them is exactly what the reset must not do: the panel
	 * is drawn on the active languages of the portal (API-40), and a language switched off or hidden by
	 * the intranet has no row here to be named by. Its record would stay where it was and go on being
	 * handed to every reader by the chain of ALG-02, with no way left of removing it through the
	 * interface. The removal of every language of the level is made by the server (API-21).
	 *
	 * The limit of the length blocks nothing here: the reset takes every text away, and a text that
	 * arrived over the limit goes with them.
	 */
	#applyReset(): void
	{
		this.#isApplied = true;
		this.#resolve({
			changedLanguages: {},
			helpArticleCode: null,
			isReset: true,
		});

		BX.SidePanel.Instance.close();
	}

	/** The warning of the question, naming the languages whose own text the reset takes away. */
	#showWarning(removed: Set<string>): void
	{
		const names = this.#rows
			.filter((row: LanguageRow) => removed.has(row.lang.id))
			.map((row: LanguageRow) => row.lang.name)
		;
		const text = phrase(RESET_WARNING_PHRASE, { '#LANGUAGES#': names.join(', ') });

		if (text === '' || !this.#content)
		{
			return;
		}

		// the names of the languages are text of the portal, so the warning is written and never interpolated
		const message = Tag.render`<span class="ui-alert-message"></span>`;

		message.textContent = text;

		this.#warning = Tag.render`
			<div
				class="ui-alert ui-alert-warning ui-alert-icon-warning ui-alert-xs ${ClassName.Warning}"
				data-testid="${TestId.Warning}"
			>
				${message}
			</div>
		`;

		Dom.prepend(this.#warning, this.#content);
	}

	/**
	 * The code of the article is not edited here: the panel answers with the one it was given, and the
	 * form keeps owning it.
	 */
	#helpArticleCode(): string | null
	{
		return Type.isStringFilled(this.#options.helpArticleCode)
			? this.#options.helpArticleCode
			: this.#data?.helpArticleCode ?? null
		;
	}

	/**
	 * The slider shows its own loader until this promise settles, so the request stands here and
	 * nothing is drawn over nothing. A refusal is answered with a stub rather than a rejection: a
	 * rejected content callback lands in the slider as raw text.
	 */
	#createContent(): Promise<HTMLElement>
	{
		return panelData
			.load({
				entityTypeId: this.#options.entityTypeId,
				categoryId: this.#options.categoryId ?? null,
				fieldName: this.#options.fieldName,
			})
			.then((data: PanelData) => {
				this.#data = data;

				return this.#createPanelLayout(data);
			})
			.catch((response: ErrorResponse) => this.#createErrorLayout(response))
		;
	}

	/**
	 * The rows are built before the layout and not inside its callback: the snapshot of ALG-41 is the
	 * state the panel was opened in, and a callback the slider may call more than once would take it
	 * again over already edited fields.
	 */
	#createPanelLayout(data: PanelData): Promise<HTMLElement>
	{
		const rowSet = buildLanguageRows(data, this.#options);

		this.#rowSet = rowSet;
		this.#maxLength = limitOf(this.#options.maxLength) || limitOf(data.maxLength);
		this.#rows = rowSet.rows.map((model: LanguageRowModel) => this.#createRow(model));
		this.#snapshot = takeSnapshot(rowSet.rows);

		return Layout.createContent({
			extensions: [Panel.ExtensionName],
			title: this.#title(),
			hint: null,
			toolbar: null,
			menu: null,
			design: { margin: true, section: true, alignButtonsLeft: false },
			content: () => this.#renderContent(rowSet),
			buttons: ({ cancelButton }: LayoutButtons) => this.#createFooter(cancelButton),
		});
	}

	/**
	 * Every button of both states of the panel at once: the layout builds its footer a single time and
	 * offers no way back to it, so the state of the panel decides which of them is seen and not which of
	 * them exists. The order is the order of the footer - the reset stands last, in a cluster of its own.
	 */
	#createFooter(cancelButton: FooterButton): object[]
	{
		// the main action of the footer is blue and never green: the green one belongs to the two cases of
		// the design system, and the preset of the save carries it by default
		this.#saveButton = new SaveButton(buttonOptions({
			color: ButtonColor.PRIMARY,
			dataset: { testid: TestId.Apply },
			onclick: () => {
				this.#apply();

				return {};
			},
		}));

		this.#cancelButton = cancelButton;

		this.#confirmResetButton = this.#button({
			code: RESET_CONFIRM_PHRASE,
			color: ButtonColor.PRIMARY,
			className: ClassName.FooterResetConfirm,
			testId: TestId.ResetConfirm,
			action: () => this.#applyReset(),
		});

		this.#cancelResetButton = this.#button({
			code: RESET_CANCEL_PHRASE,
			color: ButtonColor.LIGHT_BORDER,
			className: ClassName.FooterResetCancel,
			testId: TestId.ResetCancel,
			action: () => this.#stopReset(),
		});

		this.#resetButton = this.#button({
			code: RESET_PHRASE,
			color: ButtonColor.LINK,
			className: ClassName.FooterReset,
			testId: TestId.Reset,
			action: () => this.#startReset(),
		});
		this.#resetButton.setDisabled(!hasOwnRecords(this.#snapshot));

		const gap = Tag.render`<div class="${ClassName.FooterGap}"></div>`;

		this.#footerGap = gap;

		this.#refreshApplyState();
		this.#refreshFooter();

		return [
			this.#saveButton,
			cancelButton,
			this.#confirmResetButton,
			this.#cancelResetButton,
			gap,
			this.#resetButton,
		];
	}

	#button(options: FooterButtonOptions): Button
	{
		return new Button(buttonOptions({
			text: phrase(options.code),
			color: options.color,
			className: options.className,
			dataset: { testid: options.testId },
			onclick: () => {
				options.action();

				return {};
			},
		}));
	}

	#refreshFooter(): void
	{
		const isConfirming = this.#isConfirmingReset;

		showButton(this.#saveButton, !isConfirming);
		showButton(this.#cancelButton, !isConfirming);
		showButton(this.#resetButton, !isConfirming);
		showNode(this.#footerGap, !isConfirming);
		showButton(this.#confirmResetButton, isConfirming);
		showButton(this.#cancelResetButton, isConfirming);
	}

	#renderContent(rowSet: LanguageRowSet): HTMLElement
	{
		this.#rowList = Tag.render`
			<div class="${ClassName.Rows}" data-testid="${TestId.Rows}">
				${this.#rows.map((row: LanguageRow) => row.render())}
			</div>
		`;

		const content = Tag.render`
			<div class="${ClassName.Content}" data-testid="${TestId.Panel}">
				${this.#renderCounter(rowSet)}
				${this.#rowList}
				${this.#renderPicker(rowSet)}
			</div>
		`;

		this.#content = content;

		return content;
	}

	#createRow(model: LanguageRowModel): LanguageRow
	{
		return new LanguageRow({
			model,
			filledLanguageNames: this.#rowSet?.filledLanguageNames ?? [],
			maxLength: this.#maxLength,
			onInput: () => this.#refreshApplyState(),
		});
	}

	/** The search of a language, while there is a language of the portal the panel does not show yet. */
	#renderPicker(rowSet: LanguageRowSet): HTMLElement | string
	{
		if (rowSet.restLanguages.length === 0)
		{
			return '';
		}

		return new LanguagePicker({
			languages: rowSet.restLanguages,
			onSelect: (lang: PanelLanguage) => this.#addLanguage(lang),
		}).render();
	}

	/**
	 * A language chosen in the search gets a row at the end of the list and the caret in it. The snapshot
	 * of ALG-41 is not touched: the row starts empty, and an empty row of a language that never had a
	 * text of its own is no change at all.
	 */
	#addLanguage(lang: PanelLanguage): void
	{
		if (!this.#rowSet || !this.#rowList)
		{
			return;
		}

		const row = this.#createRow(addedLanguageRow(lang, this.#rowSet));

		this.#rows.push(row);
		this.#rowList.append(row.render());
		row.focus();
	}

	/** The apply is blocked while a text is longer than the limit the answer named (rule 7 of section 5). */
	#refreshApplyState(): void
	{
		this.#saveButton?.setDisabled(this.#hasTooLongText());
	}

	#hasTooLongText(): boolean
	{
		return this.#rows.some((row: LanguageRow) => row.isTooLong);
	}

	/** How many languages carry a text of their own, of all the languages the portal works in. */
	#renderCounter(rowSet: LanguageRowSet): HTMLElement | string
	{
		const text = pluralPhrase(COUNTER_PHRASE, rowSet.filledCount, {
			'#FILLED#': String(rowSet.filledCount),
			'#TOTAL#': String(rowSet.totalCount),
		});

		return text === ''
			? ''
			: Tag.render`
				<div class="${ClassName.Header}" data-testid="${TestId.Counter}">${Text.encode(text)}</div>
			`
		;
	}

	#createErrorLayout(response: ErrorResponse): Promise<HTMLElement>
	{
		const title = phrase('CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_ERROR_TITLE');
		const message = errorMessage(response);

		return Layout.createContent({
			extensions: ['ui.sidepanel-content'],
			title: null,
			hint: null,
			toolbar: null,
			menu: null,
			design: { margin: true, section: false, alignButtonsLeft: false },
			content: () => Tag.render`
				<div class="ui-slider-no-access" data-testid="${TestId.Refusal}">
					<div class="ui-slider-no-access-inner">
						<div class="ui-slider-no-access-title">${Text.encode(title)}</div>
						<div class="ui-slider-no-access-subtitle" data-testid="${TestId.RefusalText}">
							${Text.encode(message)}
						</div>
						<div class="ui-slider-no-access-img">
							<div class="ui-slider-no-access-img-inner"></div>
						</div>
					</div>
				</div>
			`,
			buttons: ({ closeButton }: LayoutButtons) => [closeButton],
		});
	}

	#title(): string
	{
		const fieldTitle = this.#options.fieldTitle;

		return Type.isStringFilled(fieldTitle)
			? phrase('CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_TITLE_FIELD', { '#FIELD#': fieldTitle })
			: phrase('CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_TITLE')
		;
	}
}
