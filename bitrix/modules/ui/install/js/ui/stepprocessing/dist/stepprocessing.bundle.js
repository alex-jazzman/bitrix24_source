/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, main_core_events, ui_designTokens, ui_progressbar, main_popup, ui_alerts, ui_buttons) {
	'use strict';

	const ProcessResultStatus = {
		progress: 'PROGRESS',
		completed: 'COMPLETED'
	};
	const ProcessState = {
		intermediate: 'INTERMEDIATE',
		running: 'RUNNING',
		completed: 'COMPLETED',
		stopped: 'STOPPED',
		error: 'ERROR',
		canceling: 'CANCELING'
	};

	class BaseField {
		id;
		type;
		name;
		title;
		obligatory = false;
		emptyMessage = '';
		className = '';
		disabled = false;
		value = null;
		constructor(options) {
			this.id = options.id ?? `ProcessDialogField_${Math.random().toString().slice(2)}`;
			this.name = options.name;
			this.type = options.type;
			this.title = options.title;
			this.obligatory = Boolean(options.obligatory);
			if ('value' in options) {
				this.setValue(options.value);
			}
			if ('emptyMessage' in options && main_core.Type.isStringFilled(options.emptyMessage)) {
				this.emptyMessage = options.emptyMessage;
			} else {
				this.emptyMessage = main_core.Loc.getMessage('UI_STEP_PROCESSING_EMPTY_ERROR') || '';
			}
		}
		setValue(value) {
			throw new Error('BX.UI.StepProcessing: Must be implemented by a subclass');
		}
		getValue() {
			throw new Error('BX.UI.StepProcessing: Must be implemented by a subclass');
		}
		render() {
			throw new Error('BX.UI.StepProcessing: Must be implemented by a subclass');
		}
		lock(flag = true) {
			throw new Error('BX.UI.StepProcessing: Must be implemented by a subclass');
		}
		isFilled() {
			throw new Error('BX.UI.StepProcessing: Must be implemented by a subclass');
		}
		getInput() {
			return this.field || null;
		}
		getContainer() {
			if (!this.container) {
				this.container = main_core.Tag.render`<div class="${DialogStyle.ProcessOptionContainer} ${this.className}"></div>`;
				if (this.title) {
					const title = main_core.Tag.render`<div class="${DialogStyle.ProcessOptionsTitle}"></div>`;
					main_core.Dom.append(main_core.Tag.render`<label for="${this.id}_inp">${this.title}</label>`, title);
					main_core.Dom.append(title, this.container);
				}
				const input = main_core.Tag.render`<div class="${DialogStyle.ProcessOptionsInput}"></div>`;
				main_core.Dom.append(this.render(), input);
				main_core.Dom.append(input, this.container);
				if (this.obligatory) {
					const alertId = `${this.id}_alert`;
					const alert = main_core.Tag.render`<div id="${alertId}" class="${DialogStyle.ProcessOptionsObligatory}"></div>`;
					main_core.Dom.style(alert, 'display', 'none');
					main_core.Dom.append(main_core.Tag.render`<span class="ui-alert-message">${this.emptyMessage}</span>`, alert);
					main_core.Dom.append(alert, this.container);
				}
			}
			return this.container;
		}
		showWarning(message) {
			const messageText = message ?? this.emptyMessage;
			const alertId = `${this.id}_alert`;
			const optionElement = this.container.querySelector(`#${alertId}`);
			if (optionElement) {
				if (main_core.Type.isStringFilled(messageText)) {
					const messageElement = optionElement.querySelector('.ui-alert-message');
					if (messageElement) {
						messageElement.innerHTML = messageText;
					}
				}
				main_core.Dom.style(optionElement, 'display', 'block');
			} else if (main_core.Type.isStringFilled(messageText)) {
				const alert = main_core.Tag.render`<div id="${alertId}" class="${DialogStyle.ProcessOptionsObligatory}"></div>`;
				main_core.Dom.append(main_core.Tag.render`<span class="ui-alert-message">${messageText}</span>`, alert);
				main_core.Dom.append(alert, this.container);
			}
			return this;
		}
		hideWarning() {
			const alertId = `${this.id}_alert`;
			const optionElement = this.container.querySelector(`#${alertId}`);
			if (optionElement) {
				main_core.Dom.style(optionElement, 'display', 'none');
			}
			return this;
		}
	}

	class TextField extends BaseField {
		type = 'text';
		className = DialogStyle.ProcessOptionText;
		rows = 10;
		cols = 50;
		constructor(options) {
			super(options);
			if (options.textSize) {
				this.cols = options.textSize;
			}
			if (options.textLine) {
				this.rows = options.textLine;
			}
		}
		setValue(value) {
			this.value = value;
			if (this.field) {
				this.field.value = this.value;
			}
			return this;
		}
		getValue() {
			if (this.field && this.disabled !== true && !main_core.Type.isUndefined(this.field.value)) {
				this.value = this.field.value;
			}
			return this.value;
		}
		isFilled() {
			if (this.field && !main_core.Type.isUndefined(this.field.value)) {
				return main_core.Type.isStringFilled(this.field.value);
			}
			return false;
		}
		render() {
			if (!this.field) {
				this.field = main_core.Tag.render`<textarea id="${this.id}" name="${this.name}" cols="${this.cols}" rows="${this.rows}"></textarea>`;
			}
			if (this.value) {
				this.field.value = this.value;
			}
			return this.field;
		}
		lock(flag = true) {
			this.disabled = flag;
			this.field.disabled = Boolean(flag);
			return this;
		}
	}

	class FileField extends BaseField {
		type = 'file';
		className = DialogStyle.ProcessOptionFile;
		constructor(options) {
			if (!('emptyMessage' in options)) {
				Object.assign(options, {
					emptyMessage: main_core.Loc.getMessage('UI_STEP_PROCESSING_FILE_EMPTY_ERROR') ?? ''
				});
			}
			super(options);
		}
		setValue(value) {
			this.value = value;
			if (this.field) {
				if (value instanceof FileList) {
					this.field.files = value;
				} else if (value instanceof File) {
					const transfer = new DataTransfer();
					transfer.items.add(value);
					this.field.files = transfer.files;
				}
			}
			return this;
		}
		getValue() {
			if (this.field && this.disabled !== true && !main_core.Type.isUndefined(this.field.files[0])) {
				this.value = this.field.files[0];
			}
			return this.value;
		}
		isFilled() {
			if (this.field && !main_core.Type.isUndefined(this.field.files[0])) {
				return true;
			}
			return false;
		}
		render() {
			if (!this.field) {
				this.field = main_core.Tag.render`<input type="file" id="${this.id}" name="${this.name}">`;
			}
			return this.field;
		}
		lock(flag = true) {
			this.disabled = flag;
			this.field.disabled = Boolean(flag);
			return this;
		}
	}

	class CheckboxField extends BaseField {
		type = 'checkbox';
		list = {};
		multiple = false;
		className = DialogStyle.ProcessOptionCheckbox;
		constructor(options) {
			super(options);
			if ('list' in options) {
				this.list = options.list ?? {};
			}
			this.multiple = Object.keys(this.list).length > 1;
			if (this.multiple) {
				this.className = DialogStyle.ProcessOptionMultiple;
				this.setValue(options.value ?? []);
			}
		}
		setValue(value) {
			if (this.multiple) {
				this.value = main_core.Type.isArray(value) ? value : [value];
			} else if (value === 'Y' || value === 'N' || value === null || value === undefined) {
				this.value = value === 'Y';
			} else {
				this.value = value;
			}
			if (this.field) {
				if (this.multiple) {
					const optionElements = this.field.querySelectorAll('input[type=checkbox]');
					if (optionElements) {
						for (const optionElement of optionElements) {
							optionElement.checked = this.value.includes(optionElement.value);
						}
					}
				} else {
					const optionElement = this.field.querySelector('input[type=checkbox]');
					if (optionElement) {
						optionElement.checked = main_core.Type.isBoolean(this.value) ? this.value : optionElement.value === this.value;
					}
				}
			}
			return this;
		}
		getValue() {
			if (this.field && this.disabled !== true) {
				if (this.multiple) {
					this.value = [];
					const optionElements = this.field.querySelectorAll('input[type=checkbox]');
					if (optionElements) {
						for (const optionElement of optionElements) {
							if (optionElement.checked) {
								this.value.push(optionElement.value);
							}
						}
					}
				} else {
					const optionElement = this.field.querySelector('input[type=checkbox]');
					if (optionElement) {
						if (optionElement.value && optionElement.value !== 'Y') {
							this.value = optionElement.checked ? optionElement.value : '';
						} else {
							this.value = optionElement.checked;
						}
					}
				}
			}
			return this.value;
		}
		isFilled() {
			if (this.field) {
				return this.field.querySelector('input[type=checkbox]:checked') !== null;
			}
			return false;
		}
		getInput() {
			if (this.field) {
				if (this.multiple) {
					const optionElements = this.field.querySelectorAll('input[type=checkbox]');
					if (optionElements) {
						return optionElements;
					}
				} else {
					const optionElement = this.field.querySelector('input[type=checkbox]');
					if (optionElement) {
						return optionElement;
					}
				}
			}
			return null;
		}
		render() {
			if (!this.field) {
				this.field = main_core.Tag.render`<div id="${this.id}"></div>`;
			}
			if (this.multiple) {
				Object.keys(this.list).forEach(itemId => {
					if (this.value.includes(itemId)) {
						main_core.Dom.append(main_core.Tag.render`<label><input type="checkbox" name="${this.name}[]" value="${itemId}" checked>${this.list[itemId]}</label>`, this.field);
					} else {
						main_core.Dom.append(main_core.Tag.render`<label><input type="checkbox" name="${this.name}[]" value="${itemId}">${this.list[itemId]}</label>`, this.field);
					}
				});
			} else if (main_core.Type.isBoolean(this.value)) {
				if (this.value) {
					main_core.Dom.append(main_core.Tag.render`<input type="checkbox" id="${this.id}_inp" name="${this.name}" value="Y" checked>`, this.field);
				} else {
					main_core.Dom.append(main_core.Tag.render`<input type="checkbox" id="${this.id}_inp" name="${this.name}" value="Y">`, this.field);
				}
			} else if (this.value === '') {
				main_core.Dom.append(main_core.Tag.render`<input type="checkbox" id="${this.id}_inp" name="${this.name}" value="${this.value}">`, this.field);
			} else {
				main_core.Dom.append(main_core.Tag.render`<input type="checkbox" id="${this.id}_inp" name="${this.name}" value="${this.value}" checked>`, this.field);
			}
			return this.field;
		}
		lock(flag = true) {
			this.disabled = flag;
			if (this.field) {
				const optionElements = this.field.querySelectorAll('input[type=checkbox]');
				if (optionElements) {
					for (const optionElement of optionElements) {
						optionElement.disabled = Boolean(flag);
					}
				}
			}
			return this;
		}
	}

	class SelectField extends BaseField {
		type = 'select';
		multiple = false;
		size;
		list = {};
		className = DialogStyle.ProcessOptionSelect;
		constructor(options) {
			super(options);
			if ('multiple' in options) {
				this.multiple = main_core.Type.isBoolean(options.multiple) ? options.multiple === true : options.multiple === 'Y';
			}
			if (this.multiple) {
				this.setValue(options.value ?? []);
				if ('size' in options) {
					this.size = options.size;
				}
			}
			if ('list' in options) {
				this.list = options.list ?? {};
			}
		}
		setValue(value) {
			if (this.multiple) {
				this.value = main_core.Type.isArray(value) ? value : [value];
			} else {
				this.value = value;
			}
			if (this.field) {
				if (this.multiple) {
					for (let k = 0; k < this.field.options.length; k++) {
						this.field.options[k].selected = this.value.includes(this.field.options[k].value);
					}
				} else {
					this.field.value = this.value;
				}
			}
			return this;
		}
		getValue() {
			if (this.field && this.disabled !== true) {
				if (this.multiple) {
					this.value = [];
					for (let k = 0; k < this.field.options.length; k++) {
						if (this.field.options[k].selected) {
							this.value.push(this.field.options[k].value);
						}
					}
				} else {
					this.value = this.field.value;
				}
			}
			return this.value;
		}
		isFilled() {
			if (this.field) {
				for (let k = 0; k < this.field.options.length; k++) {
					if (this.field.options[k].selected) {
						return true;
					}
				}
			}
			return false;
		}
		render() {
			if (!this.field) {
				this.field = main_core.Tag.render`<select id="${this.id}" name="${this.name}"></select>`;
			}
			if (this.multiple) {
				this.field.multiple = true;
				if (this.size) {
					this.field.size = this.size;
				}
			}
			Object.keys(this.list).forEach(itemId => {
				let selected = false;
				if (this.multiple === true) {
					selected = this.value.includes(itemId);
				} else {
					selected = itemId === this.value;
				}
				const option = main_core.Tag.render`<option value="${itemId}">${this.list[itemId]}</option>`;
				main_core.Dom.append(option, this.field);
				if (selected) {
					option.selected = true;
				}
			});
			return this.field;
		}
		lock(flag = true) {
			this.disabled = flag;
			this.field.disabled = Boolean(flag);
			return this;
		}
	}

	class RadioField extends BaseField {
		type = 'radio';
		list = {};
		className = DialogStyle.ProcessOptionMultiple;
		constructor(options) {
			super(options);
			if ('list' in options) {
				this.list = options.list ?? {};
			}
		}
		setValue(value) {
			this.value = value;
			if (this.field) {
				const optionElements = this.field.querySelectorAll('input[type=radio]');
				if (optionElements) {
					for (const optionElement of optionElements) {
						optionElement.checked = optionElement.value === this.value;
					}
				}
			}
			return this;
		}
		getValue() {
			if (this.field) {
				const optionElements = this.field.querySelectorAll('input[type=radio]');
				if (optionElements) {
					for (const optionElement of optionElements) {
						if (optionElement.checked) {
							this.value = optionElement.value;
							break;
						}
					}
				}
			}
			return this.value;
		}
		isFilled() {
			if (this.field) {
				const optionElements = this.field.querySelectorAll('input[type=radio]');
				if (optionElements) {
					for (const optionElement of optionElements) {
						if (optionElement.checked) {
							return true;
						}
					}
				}
			}
			return false;
		}
		getInput() {
			if (this.field && this.disabled !== true) {
				const optionElement = this.field.querySelector('input[type=radio]');
				if (optionElement) {
					return optionElement;
				}
			}
			return null;
		}
		render() {
			if (!this.field) {
				this.field = main_core.Tag.render`<div id="${this.id}"></div>`;
			}
			Object.keys(this.list).forEach(itemId => {
				if (itemId === this.value) {
					main_core.Dom.append(main_core.Tag.render`<label><input type="radio" name="${this.name}" value="${itemId}" checked>${this.list[itemId]}</label>`, this.field);
				} else {
					main_core.Dom.append(main_core.Tag.render`<label><input type="radio" name="${this.name}" value="${itemId}">${this.list[itemId]}</label>`, this.field);
				}
			});
			return this.field;
		}
		lock(flag = true) {
			this.disabled = flag;
			if (this.field) {
				const optionElements = this.field.querySelectorAll('input[type=radio]');
				if (optionElements) {
					for (const optionElement of optionElements) {
						optionElement.disabled = Boolean(flag);
					}
				}
			}
			return this;
		}
	}

	const DialogStyle = {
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
		ButtonDownload: 'popup-window-button-link-download',
		ButtonRemove: 'popup-window-button-link-remove'
	};
	const DialogEvent = {
		Shown: 'BX.UI.StepProcessing.Dialog.Shown',
		Closed: 'BX.UI.StepProcessing.Dialog.Closed',
		Start: 'BX.UI.StepProcessing.Dialog.Start',
		Stop: 'BX.UI.StepProcessing.Dialog.Stop'
	};
	class Dialog {
		id = '';
		#settings = {};
		popupWindow = null;
		isShown = false;
		buttons = {};
		fields = {};
		summaryBlock = null;
		#messages = {};
		#handlers = {};
		isAdminPanel = false;
		constructor(settings = {}) {
			this.#settings = settings;
			this.id = this.getSetting('id', `ProcessDialog_${Math.random().toString().slice(2)}`) ?? '';
			this.#messages = this.getSetting('messages', {}) ?? {};
			const optionsFields = {};
			const fields = this.getSetting('optionsFields');
			if (main_core.Type.isArray(fields)) {
				fields.forEach(option => {
					if (main_core.Type.isPlainObject(option) && Object.prototype.hasOwnProperty.call(option, 'name') && Object.prototype.hasOwnProperty.call(option, 'type')) {
						optionsFields[option.name] = option;
					}
				});
			} else if (main_core.Type.isPlainObject(fields)) {
				Object.keys(fields).forEach(optionName => {
					const option = fields[optionName];
					if (main_core.Type.isPlainObject(option) && Object.prototype.hasOwnProperty.call(option, 'name') && Object.prototype.hasOwnProperty.call(option, 'type')) {
						optionsFields[option.name] = option;
					}
				});
			}
			this.setSetting('optionsFields', optionsFields);
			const optionsFieldsValue = this.getSetting('optionsFieldsValue');
			if (!optionsFieldsValue) {
				this.setSetting('optionsFieldsValue', {});
			}
			const showButtons = this.getSetting('showButtons');
			if (!showButtons) {
				this.setSetting('showButtons', {
					start: true,
					stop: true,
					close: true
				});
			}
			this.#handlers = this.getSetting('handlers', {}) ?? {};
		}
		destroy() {
			if (this.popupWindow) {
				this.popupWindow.destroy();
				this.popupWindow = null;
			}
		}
		getId() {
			return this.id;
		}
		getSetting(name, defaultValue = null) {
			return Object.prototype.hasOwnProperty.call(this.#settings, name) ? this.#settings[name] : defaultValue;
		}
		setSetting(name, value) {
			this.#settings[name] = value;
			return this;
		}
		getMessage(name) {
			return this.#messages[name] ?? '';
		}
		setMessage(name, text) {
			this.#messages[name] = text;
			return this;
		}
		setHandler(type, handler) {
			if (main_core.Type.isFunction(handler)) {
				this.#handlers[type] = handler;
			}
			return this;
		}
		callHandler(type, args = []) {
			if (main_core.Type.isFunction(this.#handlers[type])) {
				this.#handlers[type].apply(this, args);
			}
		}
		start() {
			this.callHandler('start');
			main_core_events.EventEmitter.emit(DialogEvent.Start, new main_core_events.BaseEvent({
				data: {
					dialog: this
				}
			}));
		}
		stop() {
			this.callHandler('stop');
			main_core_events.EventEmitter.emit(DialogEvent.Stop, new main_core_events.BaseEvent({
				data: {
					dialog: this
				}
			}));
		}
		show() {
			return this.isShown ? undefined : this.#showDialog();
		}
		#showDialog() {
			const optionElement = document.querySelector('#bx-admin-prefix');
			if (optionElement) {
				this.isAdminPanel = true;
			}
			this.progressBar = new ui_progressbar.ProgressBar({
				statusType: ui_progressbar.ProgressBar.Status.COUNTER,
				size: this.isAdminPanel ? ui_progressbar.ProgressBar.Size.LARGE : ui_progressbar.ProgressBar.Size.MEDIUM,
				fill: this.isAdminPanel,
				column: !this.isAdminPanel
			});
			this.error = new ui_alerts.Alert({
				color: ui_alerts.AlertColor.DANGER,
				icon: ui_alerts.AlertIcon.DANGER,
				size: ui_alerts.AlertSize.XS
			});
			this.warning = new ui_alerts.Alert({
				color: ui_alerts.AlertColor.WARNING,
				icon: ui_alerts.AlertIcon.WARNING,
				size: ui_alerts.AlertSize.XS
			});
			this.popupWindow = main_popup.PopupManager.create({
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
				bindOptions: {
					forceBindPosition: false
				},
				events: {
					onClose: this.onDialogClose.bind(this)
				},
				overlay: true,
				resizable: true,
				minWidth: Number.parseInt(String(this.getSetting('minWidth', 500)), 10),
				maxWidth: Number.parseInt(String(this.getSetting('maxWidth', 1000)), 10),
				...this.#settings.popupOptions
			});
			if (!this.popupWindow.isShown()) {
				this.popupWindow.show();
			}
			this.isShown = this.popupWindow.isShown();
			if (this.isShown) {
				this.callHandler('dialogShown');
				main_core_events.EventEmitter.emit(DialogEvent.Shown, new main_core_events.BaseEvent({
					data: {
						dialog: this
					}
				}));
			}
			return this;
		}
		close() {
			return this.isShown ? this.#closeDialog() : undefined;
		}
		#closeDialog() {
			if (this.popupWindow) {
				this.popupWindow?.close();
			}
			this.isShown = false;
			this.callHandler('dialogClosed');
			main_core_events.EventEmitter.emit(DialogEvent.Closed, new main_core_events.BaseEvent({
				data: {
					dialog: this
				}
			}));
			return this;
		}
		#prepareDialogContent() {
			this.summaryBlock = main_core.Tag.render`<div class="${DialogStyle.ProcessSummary}">${this.getMessage('summary')}</div>`;
			this.errorBlock = this.error.getContainer();
			this.warningBlock = this.warning.getContainer();
			main_core.Dom.style(this.errorBlock, 'display', 'none');
			main_core.Dom.style(this.warningBlock, 'display', 'none');
			if (this.progressBar) {
				this.progressBarBlock = main_core.Tag.render`<div class="${DialogStyle.ProcessProgressbar}" style="display:none"></div>`;
				main_core.Dom.append(this.progressBar.getContainer(), this.progressBarBlock);
			}
			if (this.optionsFieldsBlock) {
				main_core.Dom.clean(this.optionsFieldsBlock);
			} else {
				this.optionsFieldsBlock = main_core.Tag.render`<div class="${DialogStyle.ProcessOptions}" style="display:none"></div>`;
			}
			const optionsFields = this.getSetting('optionsFields') ?? {};
			const optionsFieldsValue = this.getSetting('optionsFieldsValue') ?? {};
			Object.entries(optionsFields ?? {}).forEach(([optionName, option]) => {
				const optionValue = optionsFieldsValue?.[optionName] || null;
				const optionBlock = this.#renderOption(option, optionValue);
				if (optionBlock instanceof HTMLElement) {
					main_core.Dom.append(optionBlock, this.optionsFieldsBlock);
					main_core.Dom.style(this.optionsFieldsBlock, 'display', 'block');
				}
			});
			const dialogContent = main_core.Tag.render`<div class="${DialogStyle.ProcessPopup}"></div>`;
			main_core.Dom.append(this.summaryBlock, dialogContent);
			main_core.Dom.append(this.warningBlock, dialogContent);
			main_core.Dom.append(this.errorBlock, dialogContent);
			if (this.progressBarBlock) {
				main_core.Dom.append(this.progressBarBlock, dialogContent);
			}
			if (this.optionsFieldsBlock) {
				main_core.Dom.append(this.optionsFieldsBlock, dialogContent);
			}
			return dialogContent;
		}
		#renderOption(option, optionValue = null) {
			Object.assign(option, {
				id: `${this.id}_opt_${option.name}`
			});
			switch (option.type) {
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
			}
			if (optionValue !== null) {
				this.fields[option.name].setValue(optionValue);
			}
			const optionBlock = this.fields[option.name].getContainer();
			return optionBlock;
		}
		onDialogClose() {
			if (this.popupWindow) {
				this.popupWindow.destroy();
				this.popupWindow = null;
			}
			this.buttons = {};
			this.fields = {};
			this.summaryBlock = null;
			this.isShown = false;
			this.callHandler('dialogClosed');
			main_core_events.EventEmitter.emit(DialogEvent.Closed, new main_core_events.BaseEvent({
				data: {
					dialog: this
				}
			}));
		}
		handleStartButtonClick() {
			const btn = this.getButton('start');
			if (btn && btn.isDisabled()) {
				return;
			}
			this.start();
		}
		handleStopButtonClick() {
			const btn = this.getButton('stop');
			if (btn && btn.isDisabled()) {
				return;
			}
			this.stop();
		}
		handleCloseButtonClick() {
			this.popupWindow?.close();
		}
		#prepareDialogButtons() {
			const showButtons = this.getSetting('showButtons') ?? {};
			const ret = [];
			this.buttons = {};
			if (showButtons.start) {
				const startButtonText = this.getMessage('startButton');
				this.buttons.start = new ui_buttons.Button({
					text: startButtonText || 'Start',
					useAirDesign: true,
					style: ui_buttons.AirButtonStyle.FILLED,
					icon: ui_buttons.Button.Icon.START,
					events: {
						click: this.handleStartButtonClick.bind(this)
					}
				});
				ret.push(this.buttons.start);
			}
			if (showButtons.stop) {
				const stopButtonText = this.getMessage('stopButton');
				this.buttons.stop = new ui_buttons.Button({
					text: stopButtonText || 'Stop',
					useAirDesign: true,
					style: ui_buttons.AirButtonStyle.OUTLINE,
					icon: ui_buttons.Button.Icon.STOP,
					events: {
						click: this.handleStopButtonClick.bind(this)
					}
				});
				this.buttons.stop.setDisabled();
				ret.push(this.buttons.stop);
			}
			if (showButtons.close) {
				const closeButtonText = this.getMessage('closeButton');
				this.buttons.close = new ui_buttons.CancelButton({
					text: closeButtonText || 'Close',
					dataset: {
						testid: 'ui-stepprocessing-close'
					},
					useAirDesign: true,
					style: ui_buttons.AirButtonStyle.PLAIN,
					tag: ui_buttons.Button.Tag.SPAN,
					events: {
						click: this.handleCloseButtonClick.bind(this)
					}
				});
				ret.push(this.buttons.close);
			}
			return ret;
		}
		setDownloadButtons(downloadLink, fileName, purgeHandler) {
			const ret = [];
			if (downloadLink) {
				let downloadButtonText = this.getMessage('downloadButton');
				downloadButtonText = downloadButtonText === '' ? 'Download file' : downloadButtonText;
				const downloadButton = new ui_buttons.Button({
					text: downloadButtonText,
					useAirDesign: true,
					style: ui_buttons.AirButtonStyle.FILLED,
					icon: ui_buttons.Button.Icon.DOWNLOAD,
					className: DialogStyle.ButtonDownload,
					tag: ui_buttons.Button.Tag.LINK,
					link: downloadLink,
					props: {
						download: fileName ?? null
					}
				});
				ret.push(downloadButton);
			}
			if (main_core.Type.isFunction(purgeHandler)) {
				let clearButtonText = this.getMessage('clearButton');
				clearButtonText = clearButtonText === '' ? 'Delete file' : clearButtonText;
				const clearButton = new ui_buttons.Button({
					text: clearButtonText,
					useAirDesign: true,
					style: ui_buttons.AirButtonStyle.OUTLINE,
					icon: ui_buttons.Button.Icon.REMOVE,
					className: DialogStyle.ButtonRemove,
					events: {
						click: purgeHandler
					}
				});
				ret.push(clearButton);
			}
			if (this.buttons.close) {
				ret.push(this.buttons.close);
			}
			if (ret.length > 0 && this.popupWindow) {
				this.popupWindow.setButtons(ret);
			}
			return this;
		}
		resetButtons(showButtons = {
			start: true,
			stop: true,
			close: true
		}) {
			this.#prepareDialogButtons();
			const visibleButtons = showButtons || this.getSetting('showButtons') || {};
			const ret = [];
			if (visibleButtons.start) {
				ret.push(this.buttons.start);
			}
			if (visibleButtons.stop) {
				ret.push(this.buttons.stop);
			}
			if (visibleButtons.close) {
				ret.push(this.buttons.close);
			}
			if (ret.length > 0 && this.popupWindow) {
				this.popupWindow.setButtons(ret);
			}
			return this;
		}
		getButton(bid) {
			return this.buttons[bid] ?? null;
		}
		lockButton(bid, lock, wait) {
			const btn = this.getButton(bid);
			if (btn) {
				btn.setDisabled(lock);
				if (main_core.Type.isBoolean(wait)) {
					btn.setWaiting(wait);
				}
			}
			return this;
		}
		showButton(bid, show) {
			const btn = this.getButton(bid);
			if (btn) {
				main_core.Dom.style(btn.getContainer(), 'display', show ? '' : 'none');
			}
			if (bid === 'close' && this.popupWindow) {
				const closeIcon = this.popupWindow.getPopupContainer().querySelector('.popup-window-close-icon');
				main_core.Dom.style(closeIcon, 'display', show ? '' : 'none');
			}
			return this;
		}
		setSummary(content, isHtml = false) {
			if (this.optionsFieldsBlock) {
				main_core.Dom.clean(this.optionsFieldsBlock);
				main_core.Dom.style(this.optionsFieldsBlock, 'display', 'none');
			}
			if (main_core.Type.isStringFilled(content) && this.summaryBlock) {
				if (isHtml) {
					this.summaryBlock.innerHTML = content;
				} else {
					this.summaryBlock.innerHTML = main_core.Text.encode(content);
				}
				main_core.Dom.style(this.summaryBlock, 'display', 'block');
			} else if (this.summaryBlock) {
				this.summaryBlock.innerHTML = '';
				main_core.Dom.style(this.summaryBlock, 'display', 'none');
			}
			return this;
		}
		setErrors(errors, isHtml = false) {
			errors.forEach(err => this.setError(err, isHtml));
			return this;
		}
		setError(content, isHtml = false) {
			if (main_core.Type.isStringFilled(content)) {
				this.setSummary('');
				if (this.progressBar) {
					this.progressBar.setColor(ui_progressbar.ProgressBar.Color.DANGER);
				}
				if (isHtml) {
					this.error.setText(content);
				} else {
					this.error.setText(main_core.Text.encode(content));
				}
				main_core.Dom.style(this.errorBlock, 'display', 'flex');
			}
			return this;
		}
		clearErrors() {
			if (this.error) {
				this.error.setText('');
			}
			if (this.errorBlock) {
				main_core.Dom.style(this.errorBlock, 'display', 'none');
			}
			return this;
		}
		setWarning(err, isHtml = false) {
			if (main_core.Type.isStringFilled(err)) {
				if (isHtml) {
					this.warning.setText(err);
				} else {
					this.warning.setText(main_core.Text.encode(err));
				}
				main_core.Dom.style(this.warningBlock, 'display', 'flex');
			}
			return this;
		}
		clearWarnings() {
			if (this.warning) {
				this.warning.setText('');
			}
			if (this.warningBlock) {
				main_core.Dom.style(this.warningBlock, 'display', 'none');
			}
			return this;
		}
		setProgressBar(totalItems, processedItems, textBefore) {
			if (this.progressBar) {
				if (main_core.Type.isNumber(processedItems) && main_core.Type.isNumber(totalItems) && totalItems > 0) {
					main_core.Dom.style(this.progressBarBlock, 'display', '');
					this.progressBar.setColor(ui_progressbar.ProgressBar.Color.PRIMARY);
					this.progressBar.setMaxValue(totalItems);
					if (main_core.Type.isStringFilled(textBefore)) {
						this.progressBar.setTextBefore(textBefore);
					} else {
						this.progressBar.clearTextBefore();
					}
					this.progressBar.update(processedItems);
				} else {
					this.hideProgressBar();
				}
			}
			return this;
		}
		hideProgressBar() {
			if (this.progressBar) {
				main_core.Dom.style(this.progressBarBlock, 'display', 'none');
			}
			return this;
		}
		getOptionField(name) {
			if (main_core.Type.isString(name) && this.fields[name] && this.fields[name] instanceof BaseField) {
				return this.fields[name];
			}
			return null;
		}
		getOptionFieldValues() {
			const initialOptions = {};
			if (this.optionsFieldsBlock) {
				Object.keys(this.fields).forEach(optionName => {
					const field = this.fields[optionName];
					const val = field.getValue();
					if (field.type === 'checkbox' && main_core.Type.isBoolean(val)) {
						initialOptions[optionName] = val ? 'Y' : 'N';
					} else if (main_core.Type.isArray(val)) {
						if (main_core.Type.isArrayFilled(val)) {
							initialOptions[optionName] = val;
						}
					} else if (val) {
						initialOptions[optionName] = val;
					}
				});
			}
			return initialOptions;
		}
		checkOptionFields() {
			let checked = true;
			if (this.optionsFieldsBlock) {
				Object.keys(this.fields).forEach(optionName => {
					const field = this.fields[optionName];
					if (field.obligatory) {
						if (field.isFilled()) {
							field.hideWarning();
						} else {
							field.showWarning();
							checked = false;
						}
					}
				});
			}
			return checked;
		}
		lockOptionFields(flag = true) {
			if (this.optionsFieldsBlock) {
				Object.keys(this.fields).forEach(optionName => {
					const field = this.fields[optionName];
					if (field) {
						field.lock(flag);
					}
				});
			}
			return this;
		}
	}

	const ProcessEvent = {
		StateChanged: 'BX.UI.StepProcessing.StateChanged',
		BeforeRequest: 'BX.UI.StepProcessing.BeforeRequest'
	};
	const ProcessCallback = {
		StateChanged: 'StateChanged',
		RequestStart: 'RequestStart',
		RequestStop: 'RequestStop',
		RequestFinalize: 'RequestFinalize',
		StepCompleted: 'StepCompleted'
	};
	const ProcessDefaultLabels = {
		AuthError: main_core.Loc.getMessage('UI_STEP_PROCESSING_AUTH_ERROR'),
		RequestError: main_core.Loc.getMessage('UI_STEP_PROCESSING_REQUEST_ERR'),
		DialogStartButton: main_core.Loc.getMessage('UI_STEP_PROCESSING_BTN_START'),
		DialogStopButton: main_core.Loc.getMessage('UI_STEP_PROCESSING_BTN_STOP'),
		DialogCloseButton: main_core.Loc.getMessage('UI_STEP_PROCESSING_BTN_CLOSE'),
		RequestCanceling: main_core.Loc.getMessage('UI_STEP_PROCESSING_CANCELING'),
		RequestCanceled: main_core.Loc.getMessage('UI_STEP_PROCESSING_CANCELED'),
		RequestCompleted: main_core.Loc.getMessage('UI_STEP_PROCESSING_COMPLETED'),
		DialogExportDownloadButton: main_core.Loc.getMessage('UI_STEP_PROCESSING_FILE_DOWNLOAD'),
		DialogExportClearButton: main_core.Loc.getMessage('UI_STEP_PROCESSING_FILE_DELETE'),
		WaitingResponse: main_core.Loc.getMessage('UI_STEP_PROCESSING_WAITING')
	};
	const EndpointType = {
		Controller: 'controller',
		Component: 'component'
	};
	class Process {
		options;
		id;
		action = '';
		method = 'POST';
		params = {};
		xhr;
		ajaxPromise;
		isRequestRunning = false;
		#destroyed = false;
		#requestGeneration = 0;
		#pendingTimers = new Set();
		#sentOptionFiles = new Set();
		queue = [];
		currentStep = -1;
		state = ProcessState.intermediate;
		dialog = null;
		initialOptionValues = {};
		optionsFields = {};
		handlers = {};
		messages = new Map();
		constructor(options) {
			this.options = main_core.Type.isPlainObject(options) ? options : {};
			this.id = this.getOption('id', '') ?? '';
			if (!main_core.Type.isStringFilled(this.id)) {
				this.id = `Process_${main_core.Text.getRandom().toLowerCase()}`;
			}
			const controller = this.getOption('controller', '');
			const component = this.getOption('component', '');
			if (main_core.Type.isStringFilled(controller)) {
				this.controller = controller;
				this.controllerDefault = controller;
				this.endpointType = EndpointType.Controller;
			} else if (main_core.Type.isStringFilled(component)) {
				this.component = component;
				this.endpointType = EndpointType.Component;
				this.componentMode = this.getOption('componentMode', 'class') ?? 'class';
			}
			if (!main_core.Type.isStringFilled(this.controller) && !main_core.Type.isStringFilled(this.component)) {
				throw new TypeError('BX.UI.StepProcessing: There no any ajax endpoint was defined.');
			}
			this.setQueue(this.getOption('queue', [])).setParams(this.getOption('params', {})).setOptionsFields(this.getOption('optionsFields', {})).setHandlers(this.getOption('handlers', {})).setMessages(ProcessDefaultLabels).setMessages(this.getOption('messages', {}));
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			this.#closeConnection();
			const dialog = this.dialog;
			if (dialog instanceof Dialog) {
				dialog.close();
				dialog.destroy();
				this.dialog = null;
			}
		}
		start(startStep = 1) {
			this.#refreshHash();
			const canStart = this.state === ProcessState.intermediate || this.state === ProcessState.stopped || this.state === ProcessState.completed;
			return canStart && !this.getDialog().checkOptionFields() ? undefined : this.#start(startStep);
		}
		#start(startStep) {
			const firstStep = startStep || 1;
			if (this.state === ProcessState.intermediate || this.state === ProcessState.stopped || this.state === ProcessState.completed) {
				this.getDialog().clearErrors().clearWarnings();
				this.networkErrorCount = 0;
				this.#sentOptionFiles.clear();
				if (this.getQueueLength() > 0) {
					this.currentStep = 0;
					if (firstStep > 1) {
						this.currentStep = firstStep - 1;
					}
					if (this.endpointType === EndpointType.Controller && main_core.Type.isStringFilled(this.queue[this.currentStep].controller)) {
						this.setController(this.queue[this.currentStep].controller);
					}
					if (!main_core.Type.isStringFilled(this.queue[this.currentStep].action)) {
						throw new Error('BX.UI.StepProcessing: Could not find controller action at the queue position.');
					}
					this.setAction(this.queue[this.currentStep].action);
					this.startRequest();
					if (this.queue[this.currentStep].title) {
						this.getDialog().setSummary(this.queue[this.currentStep].title ?? '');
					} else {
						this.getDialog().setSummary(this.getMessage('WaitingResponse'));
					}
				} else {
					this.startRequest();
				}
			}
			return this;
		}
		stop() {
			if (this.state === ProcessState.running) {
				this.stopRequest();
				this.currentStep = -1;
			}
			return this;
		}
		startRequest() {
			if (this.#destroyed || this.isRequestRunning || this.state === ProcessState.canceling) {
				return this.ajaxPromise;
			}
			this.isRequestRunning = true;
			this.ajaxPromise = null;
			const generation = this.#requestGeneration;
			const actionData = new FormData();
			const appendData = (data, prefix) => {
				if (main_core.Type.isPlainObject(data)) {
					Object.keys(data).forEach(name => {
						let id = name;
						if (prefix) {
							id = `${prefix}[${name}]`;
						}
						if (main_core.Type.isArray(data[name]) || main_core.Type.isPlainObject(data[name])) {
							appendData(data[name], id);
						} else {
							const value = data[name];
							actionData.append(id, value instanceof Blob ? value : String(value));
						}
					});
				} else if (main_core.Type.isArray(data)) {
					data.forEach(element => actionData.append(`${prefix}[]`, element instanceof Blob ? element : String(element)));
				}
			};
			appendData(this.params);
			if (this.queue[this.currentStep]?.params) {
				appendData(this.queue[this.currentStep].params);
			}
			const initialOptions = this.#excludeSentOptionFiles(this.getDialog().getOptionFieldValues());
			if (Object.keys(initialOptions).length > 0) {
				appendData(initialOptions);
				this.initialOptionValues = initialOptions;
				this.storeOptionFieldValues(initialOptions);
			} else {
				Object.keys(this.initialOptionValues).forEach(name => {
					if (this.initialOptionValues[name] instanceof File) {
						delete this.initialOptionValues[name];
					}
				});
				appendData(this.initialOptionValues);
			}
			this.setState(ProcessState.running);
			if (this.hasActionHandler(ProcessCallback.RequestStart)) {
				this.callActionHandler(ProcessCallback.RequestStart, [actionData]);
			} else if (this.hasHandler(ProcessCallback.RequestStart)) {
				this.callHandler(ProcessCallback.RequestStart, [actionData]);
			}
			main_core_events.EventEmitter.emit(ProcessEvent.BeforeRequest, new main_core_events.BaseEvent({
				data: {
					process: this,
					actionData
				}
			}));
			const params = {
				data: actionData,
				method: this.method,
				onrequeststart: this.#onRequestStart.bind(this, generation)
			};
			if (this.endpointType === EndpointType.Controller) {
				this.ajaxPromise = main_core.ajax.runAction(`${this.controller}.${this.getAction()}`, params).then(this.#onRequestSuccess.bind(this, generation), this.#onRequestFailure.bind(this, generation));
			} else if (this.endpointType === EndpointType.Component) {
				params.mode = this.componentMode;
				if ('signedParameters' in params.data) {
					params.signedParameters = params.data.signedParameters;
					delete params.data.signedParameters;
				}
				this.ajaxPromise = main_core.ajax.runComponentAction(this.component, this.getAction(), params).then(this.#onRequestSuccess.bind(this, generation), this.#onRequestFailure.bind(this, generation));
			}
			return this.ajaxPromise;
		}
		#excludeSentOptionFiles(options) {
			const result = {};
			Object.keys(options).forEach(name => {
				const value = options[name];
				if (value instanceof File) {
					if (this.#sentOptionFiles.has(value)) {
						return;
					}
					this.#sentOptionFiles.add(value);
				}
				result[name] = value;
			});
			return result;
		}
		stopRequest() {
			if (this.#destroyed || this.state === ProcessState.canceling) {
				return this.ajaxPromise;
			}
			this.setState(ProcessState.canceling);
			this.#closeConnection();
			const generation = this.#requestGeneration;
			const actionData = main_core.Runtime.clone(this.params);
			actionData.cancelingAction = this.getAction();
			this.getDialog().setSummary(this.getMessage('RequestCanceling'));
			let proceedAction = true;
			if (this.hasActionHandler(ProcessCallback.RequestStop)) {
				proceedAction = false;
				this.callActionHandler(ProcessCallback.RequestStop, [actionData]);
			} else if (this.hasHandler(ProcessCallback.RequestStop)) {
				proceedAction = false;
				this.callHandler(ProcessCallback.RequestStop, [actionData]);
			}
			main_core_events.EventEmitter.emit(ProcessEvent.BeforeRequest, new main_core_events.BaseEvent({
				data: {
					process: this,
					actionData
				}
			}));
			this.ajaxPromise = null;
			if (proceedAction) {
				const params = {
					data: actionData,
					method: this.method,
					onrequeststart: this.#onRequestStart.bind(this, generation)
				};
				if (this.endpointType === EndpointType.Controller) {
					this.setController(this.controllerDefault);
					this.ajaxPromise = main_core.ajax.runAction(`${this.controller}.cancel`, params).then(this.#onRequestSuccess.bind(this, generation), this.#onRequestFailure.bind(this, generation));
				} else if (this.endpointType === EndpointType.Component) {
					params.mode = this.componentMode;
					if ('signedParameters' in params.data) {
						params.signedParameters = params.data.signedParameters;
						delete params.data.signedParameters;
					}
					this.ajaxPromise = main_core.ajax.runComponentAction(this.component, 'cancel', params).then(this.#onRequestSuccess.bind(this, generation), this.#onRequestFailure.bind(this, generation));
				}
			}
			return this.ajaxPromise;
		}
		finalizeRequest() {
			const generation = this.#requestGeneration;
			if (this.#destroyed || this.state === ProcessState.canceling) {
				return this.ajaxPromise;
			}
			const actionData = main_core.Runtime.clone(this.params);
			let proceedAction = true;
			if (this.hasActionHandler(ProcessCallback.RequestFinalize)) {
				proceedAction = false;
				this.callActionHandler(ProcessCallback.RequestFinalize, [actionData]);
			} else if (this.hasHandler(ProcessCallback.RequestFinalize)) {
				proceedAction = false;
				this.callHandler(ProcessCallback.RequestFinalize, [actionData]);
			}
			main_core_events.EventEmitter.emit(ProcessEvent.BeforeRequest, new main_core_events.BaseEvent({
				data: {
					process: this,
					actionData
				}
			}));
			this.ajaxPromise = null;
			if (proceedAction) {
				const params = {
					data: actionData,
					method: this.method,
					onrequeststart: this.#onRequestStart.bind(this, generation)
				};
				if (this.endpointType === EndpointType.Controller) {
					this.setController(this.controllerDefault);
					this.ajaxPromise = main_core.ajax.runAction(`${this.controller}.finalize`, params);
				} else if (this.endpointType === EndpointType.Component) {
					params.mode = this.componentMode;
					if ('signedParameters' in params.data) {
						params.signedParameters = params.data.signedParameters;
						delete params.data.signedParameters;
					}
					this.ajaxPromise = main_core.ajax.runComponentAction(this.component, 'finalize', params);
				}
			}
			return this.ajaxPromise;
		}
		#refreshHash() {
			this.hash = this.id + Date.now();
			this.setParam('PROCESS_TOKEN', this.hash);
			return this;
		}
		#onRequestSuccess(generation, response) {
			if (this.#destroyed || generation !== this.#requestGeneration) {
				return;
			}
			this.isRequestRunning = false;
			this.xhr = null;
			this.ajaxPromise = null;
			if (!response) {
				this.getDialog().setError(this.getMessage('RequestError'));
				this.setState(ProcessState.error);
				return;
			}
			if (main_core.Type.isArrayFilled(response.errors)) {
				const errors = response.errors.slice(-10);
				const errMessages = [];
				errors.forEach(err => errMessages.push(err.message));
				this.getDialog().setErrors(errMessages, true);
				this.setState(ProcessState.error);
				return;
			}
			this.networkErrorCount = 0;
			const result = response.data;
			const status = main_core.Type.isStringFilled(result.STATUS) ? result.STATUS : '';
			let summary = '';
			if (main_core.Type.isStringFilled(result.SUMMARY)) {
				summary = result.SUMMARY;
			} else if (main_core.Type.isStringFilled(result.SUMMARY_HTML)) {
				summary = result.SUMMARY_HTML;
			}
			const processedItems = main_core.Type.isNumber(result.PROCESSED_ITEMS) ? result.PROCESSED_ITEMS : 0;
			const totalItems = main_core.Type.isNumber(result.TOTAL_ITEMS) ? result.TOTAL_ITEMS : 0;
			const finalize = Boolean(result.FINALIZE);
			if (this.hasActionHandler(ProcessCallback.StepCompleted)) {
				this.callActionHandler(ProcessCallback.StepCompleted, [status, result]);
			}
			if (main_core.Type.isStringFilled(result.WARNING)) {
				this.getDialog().setWarning(result.WARNING);
			}
			if (status === ProcessResultStatus.progress || status === ProcessResultStatus.completed) {
				if (totalItems > 0) {
					if (this.queue[this.currentStep]?.progressBarTitle) {
						this.getDialog().setProgressBar(totalItems, processedItems, this.queue[this.currentStep].progressBarTitle);
					} else {
						this.getDialog().setProgressBar(totalItems, processedItems);
					}
				} else {
					this.getDialog().hideProgressBar();
				}
			}
			if (status === ProcessResultStatus.progress) {
				this.#continueStep(result, summary);
				return;
			}
			if (this.state === ProcessState.canceling) {
				this.getDialog().setSummary(this.getMessage('RequestCanceled'));
				this.setState(ProcessState.completed);
			} else if (status === ProcessResultStatus.completed) {
				this.#completeStep(result, summary, finalize);
			} else {
				this.getDialog().setSummary('').setError(this.getMessage('RequestError'));
				this.setState(ProcessState.error);
			}
		}
		#continueStep(result, summary) {
			if (summary !== '') {
				this.getDialog().setSummary(summary, true);
			}
			if (this.state === ProcessState.canceling) {
				this.setState(ProcessState.stopped);
			} else {
				if (this.endpointType === EndpointType.Controller) {
					const nextController = main_core.Type.isStringFilled(result.NEXT_CONTROLLER) ? result.NEXT_CONTROLLER : '';
					if (nextController !== '') {
						this.setController(nextController);
					} else if (main_core.Type.isStringFilled(this.queue[this.currentStep]?.controller)) {
						this.setController(this.queue[this.currentStep].controller);
					} else {
						this.setController(this.controllerDefault);
					}
				}
				const nextAction = main_core.Type.isStringFilled(result.NEXT_ACTION) ? result.NEXT_ACTION : '';
				if (nextAction !== '') {
					this.setAction(nextAction);
				}
				this.#schedule(this.startRequest.bind(this), 100);
			}
		}
		#completeStep(result, summary, shouldFinalize) {
			let finalize = shouldFinalize;
			if (this.getQueueLength() > 0 && this.currentStep + 1 < this.getQueueLength()) {
				this.currentStep++;
				if (this.endpointType === EndpointType.Controller) {
					if (main_core.Type.isStringFilled(this.queue[this.currentStep].controller)) {
						this.setController(this.queue[this.currentStep].controller);
					} else {
						this.setController(this.controllerDefault);
					}
				}
				if (!main_core.Type.isStringFilled(this.queue[this.currentStep].action)) {
					throw new Error('BX.UI.StepProcessing: Could not find controller action at the queue position.');
				}
				if ('finalize' in this.queue[this.currentStep]) {
					finalize = true;
					this.setAction(this.queue[this.currentStep].action);
				} else {
					this.setAction(this.queue[this.currentStep].action);
					this.getDialog().setSummary(this.queue[this.currentStep].title ?? '');
					this.#schedule(this.startRequest.bind(this), 100);
					return;
				}
			}
			if (summary === '') {
				this.getDialog().setSummary(this.getMessage('RequestCompleted'));
			} else {
				this.getDialog().setSummary(summary, true);
			}
			if (main_core.Type.isStringFilled(result.DOWNLOAD_LINK)) {
				if (main_core.Type.isStringFilled(result.DOWNLOAD_LINK_NAME)) {
					this.getDialog().setMessage('downloadButton', result.DOWNLOAD_LINK_NAME);
				}
				if (main_core.Type.isStringFilled(result.CLEAR_LINK_NAME)) {
					this.getDialog().setMessage('clearButton', result.CLEAR_LINK_NAME);
				}
				this.getDialog().setDownloadButtons(result.DOWNLOAD_LINK, result.FILE_NAME, () => {
					this.getDialog().resetButtons({
						stop: true,
						close: true
					});
					this.callAction('clear');
					this.#schedule(() => {
						this.getDialog().resetButtons({
							close: true
						});
					}, 1000);
				});
			}
			this.setState(ProcessState.completed, result);
			if (finalize) {
				this.#schedule(this.finalizeRequest.bind(this), 100);
			}
		}
		#onRequestFailure(generation, response) {
			if (this.#destroyed || generation !== this.#requestGeneration) {
				return;
			}
			this.isRequestRunning = false;
			this.ajaxPromise = null;
			if (main_core.Type.isPlainObject(response) && 'data' in response && main_core.Type.isPlainObject(response.data) && 'ajaxRejectData' in response.data && main_core.Type.isPlainObject(response.data.ajaxRejectData) && 'reason' in response.data.ajaxRejectData && response.data.ajaxRejectData.reason === 'status' && 'data' in response.data.ajaxRejectData && response.data.ajaxRejectData.data === 401) {
				this.getDialog().setError(this.getMessage('AuthError'));
			}
			else if (main_core.Type.isPlainObject(response) && 'errors' in response && main_core.Type.isArrayFilled(response.errors)) {
				let abortingState = false;
				let networkError = false;
				response.errors.forEach(err => {
					if (err.code === 'NETWORK_ERROR') {
						if (this.state === ProcessState.canceling) {
							abortingState = true;
						} else {
							networkError = true;
						}
					}
				});
				if (abortingState) {
					return;
				}
				if (networkError) {
					this.networkErrorCount++;
					if (this.networkErrorCount <= 2) {
						this.#schedule(this.startRequest.bind(this), 15000);
						return;
					}
				}
				const errors = response.errors.slice(-10);
				const errMessages = [];
				errors.forEach(err => {
					if (err.code === 'NETWORK_ERROR') {
						errMessages.push(this.getMessage('RequestError'));
					} else {
						errMessages.push(err.message);
					}
				});
				this.getDialog().setErrors(errMessages, true);
			} else {
				this.getDialog().setError(this.getMessage('RequestError'));
			}
			this.xhr = null;
			this.currentStep = -1;
			this.setState(ProcessState.error);
		}
		#schedule(callback, delay) {
			const generation = this.#requestGeneration;
			const timer = setTimeout(() => {
				this.#pendingTimers.delete(timer);
				if (!this.#destroyed && generation === this.#requestGeneration) {
					callback();
				}
			}, delay);
			this.#pendingTimers.add(timer);
		}
		#closeConnection() {
			this.#requestGeneration++;
			this.#pendingTimers.forEach(timer => clearTimeout(timer));
			this.#pendingTimers.clear();
			this.isRequestRunning = false;
			this.ajaxPromise = null;
			if (this.xhr instanceof XMLHttpRequest) {
				try {
					this.xhr.abort();
					this.xhr = null;
				} catch {
				}
			}
		}
		#onRequestStart(generation, xhr) {
			if (this.#destroyed || generation !== this.#requestGeneration) {
				xhr.abort();
				return;
			}
			this.xhr = xhr;
		}
		setId(id) {
			this.id = id;
			return this;
		}
		getId() {
			return this.id;
		}
		setQueue(queue = []) {
			queue.forEach(action => this.addQueueAction(action));
			return this;
		}
		addQueueAction(action) {
			this.queue.push(action);
			return this;
		}
		getQueueLength() {
			return this.queue.length;
		}
		setOption(name, value) {
			this.options[name] = value;
			return this;
		}
		getOption(name, defaultValue = null) {
			return Object.prototype.hasOwnProperty.call(this.options, name) ? this.options[name] : defaultValue;
		}
		setOptionsFields(optionsFields = {}) {
			Object.entries(optionsFields).forEach(([id, field]) => this.addOptionsField(id, field));
			return this;
		}
		addOptionsField(id, field) {
			this.optionsFields[id] = field;
			return this;
		}
		storeOptionFieldValues(values) {
			if ('sessionStorage' in window) {
				const valuesToStore = {};
				Object.keys(this.optionsFields).forEach(name => {
					const field = this.optionsFields[name];
					switch (field.type) {
						case 'checkbox':
						case 'select':
						case 'radio':
							if (field.name in values) {
								valuesToStore[field.name] = values[field.name];
							}
							break;
					}
				});
				window.sessionStorage.setItem(`bx.${this.getId()}`, JSON.stringify(valuesToStore));
			}
			return this;
		}
		restoreOptionFieldValues() {
			let values = {};
			if ('sessionStorage' in window) {
				values = JSON.parse(window.sessionStorage.getItem(`bx.${this.getId()}`) ?? 'null');
				if (!main_core.Type.isPlainObject(values)) {
					values = {};
				}
			}
			return values;
		}
		setParams(params = {}) {
			this.params = {};
			Object.keys(params).forEach(name => this.setParam(name, params[name]));
			return this;
		}
		getParams() {
			return this.params;
		}
		setParam(key, value) {
			this.params[key] = value;
			return this;
		}
		getParam(key) {
			return this.params[key] || null;
		}
		setState(state, result = {}) {
			if (this.state === state) {
				return this;
			}
			this.state = state;
			this.#updateDialogState();
			if (this.hasActionHandler(ProcessCallback.StateChanged)) {
				this.callActionHandler(ProcessCallback.StateChanged, [state, result]);
			} else if (this.hasHandler(ProcessCallback.StateChanged)) {
				this.callHandler(ProcessCallback.StateChanged, [state, result]);
			}
			main_core_events.EventEmitter.emit(ProcessEvent.StateChanged, new main_core_events.BaseEvent({
				data: {
					state,
					result
				}
			}));
			return this;
		}
		#updateDialogState() {
			switch (this.state) {
				case ProcessState.intermediate:
				case ProcessState.stopped:
					{
						this.getDialog().lockButton('start', false).lockButton('stop', true).showButton('close', true);
						break;
					}
				case ProcessState.running:
					{
						this.getDialog().lockButton('start', true, true).lockButton('stop', false).showButton('close', false);
						break;
					}
				case ProcessState.canceling:
					{
						this.getDialog().lockButton('start', true).lockButton('stop', true, true).showButton('close', false).hideProgressBar();
						break;
					}
				case ProcessState.error:
					{
						this.getDialog().lockButton('start', true).lockButton('stop', true).showButton('close', true);
						break;
					}
				case ProcessState.completed:
					{
						this.getDialog().lockButton('start', true).lockButton('stop', true).showButton('close', true).hideProgressBar();
						break;
					}
			}
		}
		getState() {
			return this.state;
		}
		setController(controller) {
			this.controller = controller;
			return this;
		}
		getController() {
			return this.controller;
		}
		setComponent(component, componentMode = 'class') {
			this.component = component;
			this.componentMode = componentMode;
			return this;
		}
		getComponent() {
			return this.component;
		}
		setAction(action) {
			this.action = action;
			return this;
		}
		getAction() {
			return this.action;
		}
		callAction(action) {
			this.setAction(action).#refreshHash();
			return this.startRequest();
		}
		setHandlers(handlers = {}) {
			Object.entries(handlers).forEach(([type, handler]) => this.setHandler(type, handler));
			return this;
		}
		setHandler(type, handler) {
			if (main_core.Type.isFunction(handler)) {
				this.handlers[type] = handler;
			}
			return this;
		}
		hasHandler(type) {
			return main_core.Type.isFunction(this.handlers[type]);
		}
		callHandler(type, args) {
			const handler = this.handlers[type];
			if (main_core.Type.isFunction(handler)) {
				const callback = handler;
				callback.apply(this, args);
			}
		}
		hasActionHandler(type) {
			return main_core.Type.isFunction(this.queue[this.currentStep]?.handlers?.[type]);
		}
		callActionHandler(type, args) {
			const handler = this.queue[this.currentStep]?.handlers?.[type];
			if (main_core.Type.isFunction(handler)) {
				const callback = handler;
				callback.apply(this, args);
			}
		}
		setMessages(messages = {}) {
			Object.keys(messages).forEach(id => this.setMessage(id, messages[id]));
			return this;
		}
		setMessage(id, text) {
			this.messages.set(id, text ?? '');
			return this;
		}
		getMessage(id, placeholders = null) {
			let phrase = this.messages.get(id) ?? '';
			if (main_core.Type.isStringFilled(phrase) && main_core.Type.isPlainObject(placeholders)) {
				Object.keys(placeholders).forEach(placeholder => {
					phrase = phrase.replace(`#${placeholder}#`, placeholders[placeholder]);
				});
			}
			return phrase;
		}
		getDialog() {
			if (!this.dialog) {
				this.dialog = new Dialog({
					id: this.id,
					optionsFields: this.getOption('optionsFields', {}),
					minWidth: Number.parseInt(String(this.getOption('dialogMinWidth', 500)), 10),
					maxWidth: Number.parseInt(String(this.getOption('dialogMaxWidth', 1000)), 10),
					optionsFieldsValue: this.restoreOptionFieldValues(),
					messages: {
						title: this.getMessage('DialogTitle'),
						summary: this.getMessage('DialogSummary'),
						startButton: this.getMessage('DialogStartButton'),
						stopButton: this.getMessage('DialogStopButton'),
						closeButton: this.getMessage('DialogCloseButton'),
						downloadButton: this.getMessage('DialogExportDownloadButton'),
						clearButton: this.getMessage('DialogExportClearButton')
					},
					showButtons: this.getOption('showButtons') ?? undefined,
					handlers: {
						start: this.start.bind(this),
						stop: this.stop.bind(this),
						dialogShown: main_core.Type.isFunction(this.handlers.dialogShown) ? this.handlers.dialogShown : null,
						dialogClosed: main_core.Type.isFunction(this.handlers.dialogClosed) ? this.handlers.dialogClosed : null
					},
					popupOptions: this.options.popupOptions
				});
			}
			return this.dialog;
		}
		showDialog() {
			const dialog = this.getDialog().setSetting('optionsFieldsValue', this.restoreOptionFieldValues());
			const isProcessing = this.state === ProcessState.running || this.state === ProcessState.canceling;
			if (!isProcessing) {
				dialog.resetButtons(this.getOption('showButtons'));
			}
			dialog.show();
			if (isProcessing) {
				this.#updateDialogState();
			} else {
				this.setState(ProcessState.intermediate);
			}
			return this;
		}
		closeDialog() {
			if (this.isRequestRunning) {
				this.stop();
			}
			this.getDialog().close();
			return this;
		}
	}

	class ProcessManager {
		static instances;
		static create(props) {
			if (!this.instances) {
				this.instances = new Map();
			}
			const process = new Process(props);
			this.instances.set(process.getId(), process);
			return process;
		}
		static get(id) {
			if (this.instances && this.instances.has(id)) {
				return this.instances.get(id);
			}
			return null;
		}
		static has(id) {
			if (this.instances) {
				return this.instances.has(id);
			}
			return false;
		}
		static delete(id) {
			if (this.instances && this.instances.has(id)) {
				this.instances.get(id)?.destroy();
				this.instances.delete(id);
			}
		}
	}

	exports.Dialog = Dialog;
	exports.DialogEvent = DialogEvent;
	exports.Process = Process;
	exports.ProcessCallback = ProcessCallback;
	exports.ProcessEvent = ProcessEvent;
	exports.ProcessManager = ProcessManager;
	exports.ProcessResultStatus = ProcessResultStatus;
	exports.ProcessState = ProcessState;

})(this.BX.UI.StepProcessing = this.BX.UI.StepProcessing || {}, BX, BX.Event, window, BX.UI, BX.Main, BX.UI, BX.UI);
//# sourceMappingURL=stepprocessing.bundle.js.map
