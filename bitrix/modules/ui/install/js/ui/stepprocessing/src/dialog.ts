import 'ui.design-tokens';
import { ProgressBar } from 'ui.progressbar';
import { Type, Tag, Loc, Dom, Text } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { type Popup, PopupManager, type PopupOptions } from 'main.popup';
import { Alert, AlertColor, AlertIcon, AlertSize } from 'ui.alerts';
import { AirButtonStyle, Button, CancelButton } from 'ui.buttons';

import { type OptionsField, type OptionsFields, type FieldValue, type FieldValues, type ShowButtons } from './process-types';
import { BaseField } from './fields/base-field';
import { TextField } from './fields/text-field';
import { FileField } from './fields/file-field';
import { CheckboxField } from './fields/checkbox-field';
import { SelectField } from './fields/select-field';
import { RadioField } from './fields/radio-field';

/**
 * @namespace {BX.UI.StepProcessing}
 */
export type DialogHandler = (this: Dialog) => void;
export type DialogOptions = {
	id?: string;
	messages?: Record<string, string>;
	optionsFields?: OptionsFields;
	optionsFieldsValue?: FieldValues;
	showButtons?: ShowButtons;
	handlers?: Record<string, DialogHandler | null | undefined>;
	minWidth?: number;
	maxWidth?: number;
	popupOptions?: PopupOptions;
};

export const DialogStyle = {
	ProcessWindow: 'bx-stepprocessing-dialog-process',
	ProcessPopup: 'bx-stepprocessing-dialog-process-popup',
	ProcessSummary: 'bx-stepprocessing-dialog-process-summary',
	ProcessProgressbar: 'bx-stepprocessing-dialog-process-progressbar',
	ProcessOptions: 'bx-stepprocessing-dialog-process-options',
	ProcessOptionContainer: 'bx-stepprocessing-dialog-process-option-container',
	ProcessOptionsTitle: 'bx-stepprocessing-dialog-process-options-title',
	ProcessOptionsInput: 'bx-stepprocessing-dialog-process-options-input',
	ProcessOptionsObligatory: 'ui-alert ui-alert-xs ui-alert-warning',
	ProcessOptionText: 'bx-stepprocessing-dialog-process-option-text',
	ProcessOptionCheckbox: 'bx-stepprocessing-dialog-process-option-checkbox',
	ProcessOptionMultiple: 'bx-stepprocessing-dialog-process-option-multiple',
	ProcessOptionFile: 'bx-stepprocessing-dialog-process-option-file',
	ProcessOptionSelect: 'bx-stepprocessing-dialog-process-option-select',
	ButtonStart: 'popup-window-button-accept',
	ButtonStop: 'popup-window-button-disable',
	ButtonCancel: 'popup-window-button-link-cancel',
	ButtonDownload: 'popup-window-button-link-download',
	ButtonRemove: 'popup-window-button-link-remove',
};

export const DialogEvent = {
	Shown: 'BX.UI.StepProcessing.Dialog.Shown',
	Closed: 'BX.UI.StepProcessing.Dialog.Closed',
	Start: 'BX.UI.StepProcessing.Dialog.Start',
	Stop: 'BX.UI.StepProcessing.Dialog.Stop',
};

/**
 * UI of process dialog
 *
 * @namespace {BX.UI.StepProcessing}
 * @event BX.UI.StepProcessing.Dialog.Shown
 * @event BX.UI.StepProcessing.Dialog.Closed
 * @event BX.UI.StepProcessing.Dialog.Start
 * @event BX.UI.StepProcessing.Dialog.Stop
 */
export class Dialog
{
	id: string = '';

	/**
	 * @type {DialogOptions}
	 * @private
	 */
	#settings: DialogOptions = {};

	// popup
	popupWindow: Popup | null = null;
	isShown: boolean = false;

	// UI
	declare error: Alert;
	declare warning: Alert;
	declare progressBar: ProgressBar;
	buttons: Record<string, Button> = {};
	fields: { [name: string]: BaseField } = {};

	// DOM
	declare optionsFieldsBlock: HTMLElement;
	summaryBlock: HTMLElement | null = null;
	declare errorBlock: HTMLElement;
	declare warningBlock: HTMLElement;
	declare progressBarBlock: HTMLElement;

	/**
	 * @private
	 */
	#messages: Record<string, string> = {};

	/**
	 * @private
	 */
	#handlers: Record<string, DialogHandler | null | undefined> = {};

	/**
	 * @private
	 */
	isAdminPanel = false;

	constructor(settings: DialogOptions = {})
	{
		this.#settings = settings;

		this.id = this.getSetting('id', `ProcessDialog_${Math.random().toString().slice(2)}`) ?? '';

		this.#messages = this.getSetting('messages', {}) ?? {};

		const optionsFields: Record<string, OptionsField> = {};
		const fields = this.getSetting('optionsFields');
		if (Type.isArray(fields))
		{
			fields.forEach((option) => {
				if (Type.isPlainObject(option) && Object.prototype.hasOwnProperty.call(option, 'name') && Object.prototype.hasOwnProperty.call(option, 'type'))
				{
					optionsFields[option.name] = option;
				}
			});
		}
		else if (Type.isPlainObject(fields))
		{
			Object.keys(fields).forEach((optionName) => {
				const option = fields[optionName];
				if (Type.isPlainObject(option) && Object.prototype.hasOwnProperty.call(option, 'name') && Object.prototype.hasOwnProperty.call(option, 'type'))
				{
					optionsFields[option.name] = option;
				}
			});
		}
		this.setSetting('optionsFields', optionsFields);

		const optionsFieldsValue = this.getSetting('optionsFieldsValue');
		if (!optionsFieldsValue)
		{
			this.setSetting('optionsFieldsValue', {});
		}

		const showButtons = this.getSetting('showButtons');
		if (!showButtons)
		{
			this.setSetting('showButtons', { start: true, stop: true, close: true });
		}

		this.#handlers = this.getSetting('handlers', {}) ?? {};
	}

	destroy()
	{
		if (this.popupWindow)
		{
			this.popupWindow.destroy();
			this.popupWindow = null;
		}
	}

	getId()
	{
		return this.id;
	}

	getSetting<K extends keyof DialogOptions>(name: K): DialogOptions[K] | null;
	getSetting<K extends keyof DialogOptions, D>(name: K, defaultValue: D): DialogOptions[K] | D;
	getSetting<K extends keyof DialogOptions, D = null>(
		name: K,
		defaultValue: D | null = null,
	): DialogOptions[K] | D | null
	{
		return Object.prototype.hasOwnProperty.call(this.#settings, name) ? this.#settings[name] : defaultValue;
	}

	setSetting<K extends keyof DialogOptions>(name: K, value: DialogOptions[K])
	{
		this.#settings[name] = value;

		return this;
	}

	getMessage(name: string): string
	{
		return this.#messages[name] ?? '';
	}

	setMessage(name: string, text: string)
	{
		this.#messages[name] = text;

		return this;
	}

	// region Event handlers

	setHandler(type: string, handler: DialogHandler)
	{
		if (Type.isFunction(handler))
		{
			this.#handlers[type] = handler;
		}

		return this;
	}

	callHandler(type: string, args: [] = [])
	{
		if (Type.isFunction(this.#handlers[type]))
		{
			this.#handlers[type]!.apply(this, args);
		}
	}

	// endregion

	// region Run

	start()
	{
		this.callHandler('start');
		EventEmitter.emit(DialogEvent.Start, new BaseEvent({ data: { dialog: this } }));
	}

	stop()
	{
		this.callHandler('stop');
		EventEmitter.emit(DialogEvent.Stop, new BaseEvent({ data: { dialog: this } }));
	}

	show(): this | undefined
	{
		return this.isShown ? undefined : this.#showDialog();
	}

	#showDialog(): this
	{
		const optionElement = document.querySelector('#bx-admin-prefix');
		if (optionElement)
		{
			this.isAdminPanel = true;
		}

		this.progressBar = new ProgressBar({
			statusType: ProgressBar.Status.COUNTER,
			size: this.isAdminPanel ? ProgressBar.Size.LARGE : ProgressBar.Size.MEDIUM,
			fill: this.isAdminPanel,
			column: !this.isAdminPanel,
		});

		this.error = new Alert({
			color: AlertColor.DANGER,
			icon: AlertIcon.DANGER,
			size: AlertSize.XS,
		});

		this.warning = new Alert({
			color: AlertColor.WARNING,
			icon: AlertIcon.WARNING,
			size: AlertSize.XS,
		});

		this.popupWindow = PopupManager.create({
			id: this.getId(),
			cacheable: false,
			titleBar: this.getMessage('title'),
			autoHide: false,
			closeByEsc: false,
			closeIcon: true,
			content: this.#prepareDialogContent(),
			contentBackground: 'transparent',
			padding: 0,
			draggable: true,
			buttons: this.#prepareDialogButtons(),
			className: DialogStyle.ProcessWindow,
			bindOptions: { forceBindPosition: false },
			events: {
				onClose: this.onDialogClose.bind(this),
			},
			overlay: true,
			resizable: true,
			minWidth: Number.parseInt(String(this.getSetting('minWidth', 500)), 10),
			maxWidth: Number.parseInt(String(this.getSetting('maxWidth', 1000)), 10),
			...this.#settings.popupOptions,
		});

		if (!this.popupWindow.isShown())
		{
			this.popupWindow.show();
		}

		this.isShown = this.popupWindow.isShown();

		if (this.isShown)
		{
			this.callHandler('dialogShown');
			EventEmitter.emit(DialogEvent.Shown, new BaseEvent({ data: { dialog: this } }));
		}

		return this;
	}

	close(): this | undefined
	{
		return this.isShown ? this.#closeDialog() : undefined;
	}

	#closeDialog(): this
	{
		if (this.popupWindow)
		{
			this.popupWindow?.close();
		}
		this.isShown = false;

		this.callHandler('dialogClosed');
		EventEmitter.emit(DialogEvent.Closed, new BaseEvent({ data: { dialog: this } }));

		return this;
	}

	// endregion

	// region Dialog

	/**
	 * @private
	 */
	#prepareDialogContent()
	{
		this.summaryBlock = Tag.render`<div class="${DialogStyle.ProcessSummary}">${this.getMessage('summary')}</div>`;

		this.errorBlock = this.error.getContainer();
		this.warningBlock = this.warning.getContainer();
		Dom.style(this.errorBlock, 'display', 'none');
		Dom.style(this.warningBlock, 'display', 'none');

		if (this.progressBar)
		{
			this.progressBarBlock = Tag.render`<div class="${DialogStyle.ProcessProgressbar}" style="display:none"></div>`;
			Dom.append(this.progressBar.getContainer() as HTMLElement, this.progressBarBlock);
		}

		if (this.optionsFieldsBlock)
		{
			Dom.clean(this.optionsFieldsBlock);
		}
		else
		{
			this.optionsFieldsBlock = Tag.render`<div class="${DialogStyle.ProcessOptions}" style="display:none"></div>`;
		}

		const optionsFields: OptionsFields = this.getSetting('optionsFields') ?? {};
		const optionsFieldsValue: FieldValues = this.getSetting('optionsFieldsValue') ?? {};

		Object.entries(optionsFields ?? {}).forEach(([optionName, option]) => {
			const optionValue = optionsFieldsValue?.[optionName] || null;
			const optionBlock = this.#renderOption(option, optionValue);
			if (optionBlock instanceof HTMLElement)
			{
				Dom.append(optionBlock, this.optionsFieldsBlock);
				Dom.style(this.optionsFieldsBlock, 'display', 'block');
			}
		});

		const dialogContent = Tag.render`<div class="${DialogStyle.ProcessPopup}"></div>`;
		Dom.append(this.summaryBlock, dialogContent);
		Dom.append(this.warningBlock, dialogContent);
		Dom.append(this.errorBlock, dialogContent);

		if (this.progressBarBlock)
		{
			Dom.append(this.progressBarBlock, dialogContent);
		}

		if (this.optionsFieldsBlock)
		{
			Dom.append(this.optionsFieldsBlock, dialogContent);
		}

		return dialogContent;
	}

	/**
	 * @private
	 */
	#renderOption(option: OptionsField, optionValue: FieldValue = null)
	{
		Object.assign(option, { id: `${this.id}_opt_${option.name}` });

		switch (option.type)
		{
			case 'text':
				this.fields[option.name] = new TextField(option);
				break;

			case 'file':
				this.fields[option.name] = new FileField(option);
				break;

			case 'checkbox':
				this.fields[option.name] = new CheckboxField(option);
				break;

			case 'select':
				this.fields[option.name] = new SelectField(option);
				break;

			case 'radio':
				this.fields[option.name] = new RadioField(option);
				break;
			default:
				break;
		}

		if (optionValue !== null)
		{
			this.fields[option.name].setValue(optionValue);
		}
		const optionBlock = this.fields[option.name].getContainer();

		return optionBlock;
	}

	// endregion

	// region Events

	onDialogClose()
	{
		if (this.popupWindow)
		{
			this.popupWindow.destroy();
			this.popupWindow = null;
		}

		this.buttons = {};
		this.fields = {};
		this.summaryBlock = null;

		this.isShown = false;

		this.callHandler('dialogClosed');
		EventEmitter.emit(DialogEvent.Closed, new BaseEvent({ data: { dialog: this } }));
	}

	handleStartButtonClick()
	{
		const btn = this.getButton('start');
		if (btn && btn.isDisabled())
		{
			return;
		}

		this.start();
	}

	handleStopButtonClick()
	{
		const btn = this.getButton('stop');
		if (btn && btn.isDisabled())
		{
			return;
		}

		this.stop();
	}

	handleCloseButtonClick()
	{
		this.popupWindow?.close();
	}

	// endregion

	// region Buttons

	/**
	 * @private
	 */
	#prepareDialogButtons(): Button[]
	{
		const showButtons = this.getSetting('showButtons') ?? {};
		const ret = [];
		this.buttons = {};

		if (showButtons.start)
		{
			const startButtonText = this.getMessage('startButton');
			this.buttons.start = new Button({
				text: startButtonText || 'Start',
				useAirDesign: true,
				style: AirButtonStyle.FILLED,
				icon: Button.Icon.START,
				// className: DialogStyle.ButtonStart,
				events: {
					click: this.handleStartButtonClick.bind(this),
				},
			});
			ret.push(this.buttons.start);
		}

		if (showButtons.stop)
		{
			const stopButtonText = this.getMessage('stopButton');
			this.buttons.stop = new Button({
				text: stopButtonText || 'Stop',
				useAirDesign: true,
				style: AirButtonStyle.OUTLINE,
				icon: Button.Icon.STOP,
				// className: DialogStyle.ButtonStop,
				events: {
					click: this.handleStopButtonClick.bind(this),
				},
			});
			this.buttons.stop.setDisabled();
			ret.push(this.buttons.stop);
		}

		if (showButtons.close)
		{
			const closeButtonText = this.getMessage('closeButton');
			this.buttons.close = new CancelButton({
				text: closeButtonText || 'Close',
				dataset: { testid: 'ui-stepprocessing-close' },
				useAirDesign: true,
				style: AirButtonStyle.PLAIN,
				tag: Button.Tag.SPAN,
				events: {
					click: this.handleCloseButtonClick.bind(this),
				},
			});
			ret.push(this.buttons.close);
		}

		return ret;
	}

	/**
	 * @param {String} downloadLink
	 * @param {String} fileName
	 * @param {function} purgeHandler
	 * @return self
	 */
	setDownloadButtons(downloadLink: string, fileName?: string, purgeHandler?: () => void)
	{
		const ret = [];

		if (downloadLink)
		{
			let downloadButtonText = this.getMessage('downloadButton');
			downloadButtonText = downloadButtonText === '' ? 'Download file' : downloadButtonText;
			const downloadButton = new Button({
				text: downloadButtonText,
				useAirDesign: true,
				style: AirButtonStyle.FILLED,
				icon: Button.Icon.DOWNLOAD,
				className: DialogStyle.ButtonDownload,
				tag: Button.Tag.LINK,
				link: downloadLink,
				props: {
					// href: downloadLink,
					download: fileName ?? null,
				},
			});
			ret.push(downloadButton);
		}

		if (Type.isFunction(purgeHandler))
		{
			let clearButtonText = this.getMessage('clearButton');
			clearButtonText = clearButtonText === '' ? 'Delete file' : clearButtonText;
			const clearButton = new Button({
				text: clearButtonText,
				useAirDesign: true,
				style: AirButtonStyle.OUTLINE,
				icon: Button.Icon.REMOVE,
				className: DialogStyle.ButtonRemove,
				events: {
					click: purgeHandler,
				},
			});
			ret.push(clearButton);
		}

		if (this.buttons.close)
		{
			ret.push(this.buttons.close);
		}

		if (ret.length > 0 && this.popupWindow)
		{
			this.popupWindow.setButtons(ret);
		}

		return this;
	}

	resetButtons(showButtons: ShowButtons | null = { start: true, stop: true, close: true })
	{
		this.#prepareDialogButtons();

		const visibleButtons = showButtons || this.getSetting('showButtons') || {};

		const ret = [];

		if (visibleButtons.start)
		{
			ret.push(this.buttons.start);
		}

		if (visibleButtons.stop)
		{
			ret.push(this.buttons.stop);
		}

		if (visibleButtons.close)
		{
			ret.push(this.buttons.close);
		}

		if (ret.length > 0 && this.popupWindow)
		{
			this.popupWindow.setButtons(ret);
		}

		return this;
	}

	getButton(bid: string): Button | null | undefined
	{
		return this.buttons[bid] ?? null;
	}

	lockButton(bid: string, lock: boolean, wait?: boolean)
	{
		const btn = this.getButton(bid);
		if (btn)
		{
			btn.setDisabled(lock);
			if (Type.isBoolean(wait))
			{
				btn.setWaiting(wait);
			}
		}

		return this;
	}

	showButton(bid: string, show: boolean)
	{
		const btn = this.getButton(bid);
		if (btn)
		{
			Dom.style(btn.getContainer(), 'display', show ? '' : 'none');
		}

		if (bid === 'close' && this.popupWindow)
		{
			const closeIcon = this.popupWindow.getPopupContainer().querySelector<HTMLElement>('.popup-window-close-icon');
			Dom.style(closeIcon, 'display', show ? '' : 'none');
		}

		return this;
	}

	// endregion

	// region Summary

	setSummary(content: string | undefined, isHtml: boolean = false)
	{
		if (this.optionsFieldsBlock)
		{
			Dom.clean(this.optionsFieldsBlock);
			Dom.style(this.optionsFieldsBlock, 'display', 'none');
		}

		if (Type.isStringFilled(content) && this.summaryBlock)
		{
			if (isHtml)
			{
				this.summaryBlock.innerHTML = content;
			}
			else
			{
				this.summaryBlock.innerHTML = Text.encode(content);
			}

			Dom.style(this.summaryBlock, 'display', 'block');
		}
		else if (this.summaryBlock)
		{
			this.summaryBlock.innerHTML = '';
			Dom.style(this.summaryBlock, 'display', 'none');
		}

		return this;
	}

	// endregion

	// region Errors

	setErrors(errors: Array<string>, isHtml: boolean = false)
	{
		errors.forEach((err) => this.setError(err, isHtml));

		return this;
	}

	setError(content: string, isHtml: boolean = false)
	{
		if (Type.isStringFilled(content))
		{
			this.setSummary('');

			if (this.progressBar)
			{
				this.progressBar.setColor(ProgressBar.Color.DANGER);
			}

			if (isHtml)
			{
				this.error.setText(content);
			}
			else
			{
				this.error.setText(Text.encode(content));
			}

			Dom.style(this.errorBlock, 'display', 'flex');
		}

		return this;
	}

	clearErrors()
	{
		if (this.error)
		{
			this.error.setText('');
		}

		if (this.errorBlock)
		{
			Dom.style(this.errorBlock, 'display', 'none');
		}

		return this;
	}

	setWarning(err: string, isHtml: boolean = false)
	{
		if (Type.isStringFilled(err))
		{
			if (isHtml)
			{
				this.warning.setText(err);
			}
			else
			{
				this.warning.setText(Text.encode(err));
			}
			Dom.style(this.warningBlock, 'display', 'flex');
		}

		return this;
	}

	clearWarnings()
	{
		if (this.warning)
		{
			this.warning.setText('');
		}

		if (this.warningBlock)
		{
			Dom.style(this.warningBlock, 'display', 'none');
		}

		return this;
	}

	// endregion

	// region Progressbar

	setProgressBar(totalItems: number, processedItems: number, textBefore?: string)
	{
		if (this.progressBar)
		{
			if (Type.isNumber(processedItems) && Type.isNumber(totalItems) && totalItems > 0)
			{
				Dom.style(this.progressBarBlock, 'display', '');
				this.progressBar.setColor(ProgressBar.Color.PRIMARY);
				this.progressBar.setMaxValue(totalItems);
				if (Type.isStringFilled(textBefore))
				{
					this.progressBar.setTextBefore(textBefore);
				}
				else
				{
					this.progressBar.clearTextBefore();
				}
				this.progressBar.update(processedItems);
			}
			else
			{
				this.hideProgressBar();
			}
		}

		return this;
	}

	hideProgressBar()
	{
		if (this.progressBar)
		{
			Dom.style(this.progressBarBlock, 'display', 'none');
		}

		return this;
	}

	// endregion

	// region Initial options

	getOptionField(name: string): BaseField | null | undefined
	{
		if (Type.isString(name) && this.fields[name] && this.fields[name] instanceof BaseField)
		{
			return this.fields[name];
		}

		return null;
	}

	getOptionFieldValues()
	{
		const initialOptions: FieldValues = {};
		if (this.optionsFieldsBlock)
		{
			Object.keys(this.fields).forEach((optionName) => {
				const field = this.fields[optionName];
				const val = field.getValue();
				if (field.type === 'checkbox' && Type.isBoolean(val))
				{
					initialOptions[optionName] = val ? 'Y' : 'N';
				}
				else if (Type.isArray(val))
				{
					if (Type.isArrayFilled(val))
					{
						initialOptions[optionName] = val;
					}
				}
				else if (val)
				{
					initialOptions[optionName] = val;
				}
			});
		}

		return initialOptions;
	}

	checkOptionFields(): boolean
	{
		let checked = true;
		if (this.optionsFieldsBlock)
		{
			Object.keys(this.fields).forEach((optionName) => {
				const field = this.fields[optionName];
				if (field.obligatory)
				{
					if (field.isFilled())
					{
						field.hideWarning();
					}
					else
					{
						field.showWarning();
						checked = false;
					}
				}
			});
		}

		return checked;
	}

	lockOptionFields(flag: boolean = true)
	{
		if (this.optionsFieldsBlock)
		{
			Object.keys(this.fields).forEach((optionName) => {
				const field = this.fields[optionName];
				if (field)
				{
					field.lock(flag);
				}
			});
		}

		return this;
	}
	// endregion
}
