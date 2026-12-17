/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, ui_switcher, main_core, ui_infoHelper, main_core_events, ui_section, main_popup, ui_entitySelector) {
	'use strict';

	class Badge {
		#text;
		constructor(options) {
			this.#text = main_core.Type.isStringFilled(options.text) ? options.text : '';
		}
		render() {
			return main_core.Tag.render`
			<div class="ui-section__field-badge ui-counter ui-counter-md --air --style-filled-extra">
				<div class="ui-counter-inner">${this.#text}</div>
			</div>
		`;
		}
	}

	class BaseField extends main_core_events.EventEmitter {
		#id = '';
		#inputName = '';
		field;
		#isEnable = true;
		#bannerCode = null;
		#helpDeskCode = null;
		#label = '';
		#helpMessageProvider = null;
		#helpMessage = null;
		#errorContainer = null;
		#isFieldDisabled = false;
		#badge = null;
		constructor(params) {
			super();
			this.setEventNamespace('UI.Section');
			this.#label = main_core.Type.isStringFilled(params.label) ? params.label : '';
			if (main_core.Type.isStringFilled(params.id)) {
				this.#id = params.id;
			} else {
				this.#id = this.prefixId() + main_core.Text.getRandom(8);
			}
			if (main_core.Type.isStringFilled(params.inputName)) {
				this.#inputName = params.inputName;
			} else {
				this.#inputName = main_core.Text.getRandom(8);
			}
			this.#isEnable = params.isEnable !== false;
			this.#bannerCode = main_core.Type.isStringFilled(params.bannerCode) ? params.bannerCode : null;
			this.#helpDeskCode = main_core.Type.isStringFilled(params.helpDesk) ? params.helpDesk : null;
			this.#helpMessageProvider = main_core.Type.isFunction(params.helpMessageProvider) ? params.helpMessageProvider : null;
			this.#isFieldDisabled = main_core.Type.isBoolean(params.isFieldDisabled) ? params.isFieldDisabled : false;
			this.#badge = main_core.Type.isStringFilled(params.badge) ? new Badge({
				text: params.badge
			}) : null;
			BaseField.#subscribeOnBeforeSave(this);
		}
		static #subscribeOnBeforeSave(field) {
			const fieldRef = new WeakRef(field);
			const handler = () => {
				const target = fieldRef.deref();
				if (target) {
					target.cleanError();
				} else {
					main_core_events.EventEmitter.unsubscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'BX.Intranet.Settings:onBeforeSave', handler);
				}
			};
			main_core_events.EventEmitter.subscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'BX.Intranet.Settings:onBeforeSave', handler);
		}
		getHelpMessage() {
			if (this.#helpMessage instanceof ui_section.HelpMessage) {
				return this.#helpMessage;
			}
			this.#helpMessage = main_core.Type.isFunction(this.#helpMessageProvider) ? this.#helpMessageProvider(this.getId(), this.getInputNode()) : null;
			return this.#helpMessage;
		}
		cleanError() {
			main_core.Dom.clean(this.#errorContainer);
			main_core.Dom.removeClass(this.getErrorBox(), '--error');
		}
		setErrors(errorMessages) {
			this.cleanError();
			if (main_core.Type.isArray(errorMessages) && errorMessages.length > 0) {
				main_core.Dom.addClass(this.getErrorBox(), '--error');
				for (const message of errorMessages) {
					const error = main_core.Tag.render`
					<div class="ui-section__error-message">
						<span class="ui-icon-set --warning"></span>
						<span>${message}</span>
					</div>
				`;
					main_core.Dom.append(error, this.renderErrors());
				}
			}
		}
		getErrorBox() {
			return this.getInputNode();
		}
		renderErrors() {
			if (this.#errorContainer) {
				return this.#errorContainer;
			}
			const container = main_core.Tag.render`<div class="ui-section__error-container"></div>`;
			this.#errorContainer = container;
			return container;
		}
		getId() {
			return this.#id;
		}
		getLabel() {
			return this.#label;
		}
		prefixId() {
			return '';
		}
		getValue() {
			return '';
		}
		getName() {
			return this.#inputName;
		}
		getInputNode() {
			return null;
		}
		setName(name) {
			this.#inputName = name;
		}
		cancel() {}
		render() {
			if (this.field) {
				return this.field;
			}
			this.field = this.renderContentField();
			return this.field;
		}
		renderContentField() {
			return main_core.Tag.render``;
		}
		isEnable() {
			return this.#isEnable;
		}
		getBannerCode() {
			return this.#bannerCode;
		}
		showBanner() {
			if (this.getBannerCode()) {
				BX.UI.InfoHelper.show(this.getBannerCode());
			}
		}
		getHelpdeskCode() {
			return this.#helpDeskCode;
		}
		showHelpdesk() {
			const helpdeskCode = this.getHelpdeskCode();
			if (helpdeskCode) {
				top.BX.Helper.show(helpdeskCode);
			}
		}
		renderLockElement() {
			if (!this.getBannerCode()) {
				return '';
			}
			const lockElement = main_core.Tag.render`<span class="ui-icon-set --lock field-has-lock"></span>`;
			main_core.Event.bind(lockElement, 'click', () => {
				this.showBanner();
			});
			return lockElement;
		}
		renderMoreElement(helpdeskCode) {
			return main_core.Tag.render`
			${this.getMoreElement(helpdeskCode)}
		`;
		}
		getMoreElement(helpdeskCode) {
			return `
			<a class="more" href="javascript:top.BX.Helper.show('${helpdeskCode}');">
				${main_core.Loc.getMessage('INTRANET_SETTINGS_CANCEL_MORE')}
			</a>
		`;
		}
		isFieldDisabled() {
			return this.#isFieldDisabled;
		}
		getBadge() {
			return this.#badge;
		}
	}

	class Checker extends BaseField {
		switcher;
		hintOn;
		hintOff;
		defaultValue;
		hideSeparator;
		alignCenter;
		noMarginBottom;
		size;
		#renderMore = null;
		#moreElement = '';
		constructor(params) {
			super({
				...params,
				label: params.title
			});
			this.hintOn = params.hintOn;
			this.hintOff = params.hintOff;
			this.hideSeparator = params.hideSeparator;
			this.alignCenter = params.alignCenter;
			this.noMarginBottom = params.noMarginBottom;
			this.size = params.size;
			this.defaultValue = params.checked;
			this.switcher = new ui_switcher.Switcher({
				inputName: this.getName(),
				checked: params.checked,
				id: this.getId(),
				attributeName: params.attributeName,
				handlers: params.handlers,
				color: params.colors,
				size: params.size,
				disabled: !this.isEnable()
			});
			if (this.isFieldDisabled()) {
				this.switcher.disable(true);
			}
			main_core_events.EventEmitter.subscribe(this.switcher, 'toggled', () => {
				if (!this.isEnable()) {
					this.switcher.check(this.defaultValue, false);
					if (!main_core.Type.isNil(this.getHelpMessage())) {
						this.getHelpMessage().show();
					}
					return;
				}
				this.switcher.inputNode.form.dispatchEvent(new Event('change'));
				this.changeHint(this.isChecked());
				this.emit('change', this.isChecked());
			});
		}
		setHideSeparator(isHide) {
			this.hideSeparator = isHide;
		}
		getValue() {
			return this.switcher.inputNode.value;
		}
		getInputNode() {
			return this.switcher.node;
		}
		prefixId() {
			return 'checker_';
		}
		isChecked() {
			return this.switcher.isChecked();
		}
		renderMore() {
			if (this.#renderMore) {
				return this.#renderMore;
			}
			const helpdeskCode = this.getHelpdeskCode();
			this.#renderMore = main_core.Type.isNil(helpdeskCode) ? null : this.renderMoreElement(helpdeskCode);
			return this.#renderMore;
		}
		#getMore() {
			if (!this.#moreElement) {
				const helpdeskCode = this.getHelpdeskCode();
				this.#moreElement = main_core.Type.isNil(helpdeskCode) ? '' : this.getMoreElement(helpdeskCode);
			}
			return this.#moreElement;
		}
		renderContentField() {
			const lockElement = this.isEnable() ? null : this.renderLockElement();
			return main_core.Tag.render`
			<div
				id="${this.getId()}"
				class="
					ui-section__field-switcher
					${this.hideSeparator ? '--hide-separator' : ''}
					${this.alignCenter ? '--align-center --gray-title' : ''}
					${this.noMarginBottom ? '--no-margin-bottom' : ''}
					${this.size ? `--${this.size}` : ''}
				"
			>
				<div class="ui-section__field">
					<div class="ui-section__switcher">
						${this.getInputNode()}
					</div>
					<div class="ui-section__field-inner">
						<div class="ui-section__title">
							${this.getLabel()} ${this.getBadge()?.render()} ${lockElement}
						</div>
						${this.#renderHint(this.isChecked())}
					</div>
				</div>
				${this.renderErrors()}
			</div>
		`;
		}
		getHint(isChecked) {
			if (!main_core.Type.isStringFilled(this.hintOff)) {
				return main_core.Type.isStringFilled(this.hintOn) ? this.hintOn : '';
			}
			const result = isChecked ? this.hintOn : this.hintOff;
			return main_core.Type.isStringFilled(result) ? result : '';
		}
		changeHint(isChecked) {
			const hintElement = this.field.querySelector('.ui-section__hint');
			main_core.Dom.replace(hintElement, this.#renderHint(isChecked));
		}
		#renderHint(isChecked) {
			let result = '';
			const moreText = this.#getMore();
			const hintText = this.getHint(isChecked);
			if (hintText.includes('#MORE_DETAILS#')) {
				result = hintText.replace('#MORE_DETAILS#', moreText);
			} else {
				result = `${hintText} ${moreText}`;
			}
			return main_core.Tag.render`
			<div class="ui-section__hint">
				${result}
			</div>
		`;
		}
	}

	class InlineChecker extends Checker {
		hintTitle;
		#hintDescElement;
		constructor(params) {
			super(params);
			this.hintTitle = main_core.Type.isStringFilled(params.hintTitle) ? params.hintTitle : '';
			this.#hintDescElement = main_core.Tag.render`
			<div class="ui-section__description">
				${this.isChecked() ? this.hintOn : this.hintOff}
			</div>
		`;
		}
		prefixId() {
			return 'inline_checker_';
		}
		renderContentField() {
			const content = main_core.Tag.render`
			<div id="${this.getId()}" class="ui-section__field-switcher --field-separator --align-center">
				<div class="ui-section__field-inline-box">
					<div class="ui-section__field-switcher-box">
						<div class="ui-section__switcher"></div>
						<div class="ui-section__switcher-title">
							${this.getLabel()}
						</div>
					</div>
					<div class="ui-section__field-inline-separator"></div>
					<div class="ui-section__hint">
						<div class="ui-section__title">
							${this.hintTitle}
						</div>
						${this.#hintDescElement}
					</div>
				</div>
			</div>
		`;
			this.switcher.renderTo(content.querySelector('.ui-section__switcher'));
			return content;
		}
		changeHint(isChecked) {
			this.#hintDescElement.innerText = this.getHint(isChecked);
		}
	}

	function htmlToText(html) {
		if (main_core.Type.isNil(html)) {
			return '';
		}
		return new DOMParser().parseFromString(String(html), 'text/html').body.textContent ?? '';
	}

	class ItemPicker extends BaseField {
		#items = [];
		#selectNode;
		#isMulti;
		constructor(params) {
			super(params);
			this.#items = params.items ?? [];
			this.#isMulti = params.isMulti === true;
			if (this.#isMulti && this.getName().slice(this.getName().length - 2) !== '[]') {
				this.setName(`${this.getName()}[]`);
			}
			this.#selectNode = this.#buildSelector();
		}
		prefixId() {
			return 'item_picker_';
		}
		renderContentField() {
			return main_core.Tag.render`
			<div class="ui-section__picker-wrapper" id="${this.getId()}">
				<div class="ui-section__field-label">${this.getLabel()}</div>
				${this.#buildItems()}
				${this.renderErrors()}
				${this.getInputNode()}
			</div>
		`;
		}
		getInputNode() {
			return this.#selectNode;
		}
		onClickHandler(event) {
			const target = event.target;
			main_core.Dom.toggleClass(target, 'ui-section__selected');
			if (!main_core.Dom.hasClass(target, 'ui-section__selected') && this.#isMulti) {
				this.unSelect(target);
			} else {
				this.select(target);
			}
		}
		createItem(text, value, isSelected = false) {
			return main_core.Dom.create('div', {
				text,
				props: {
					className: `ui-section__item ${isSelected ? 'ui-section__selected' : ''}`
				},
				dataset: {
					value
				},
				events: {
					click: this.onClickHandler.bind(this)
				}
			});
		}
		#buildSelector() {
			const options = [];
			for (const {
				value,
				name,
				selected
			} of this.#items) {
				const selectedAttr = selected === true ? 'selected' : '';
				const option = main_core.Tag.render`<option ${selectedAttr} value="${value}"></option>`;
				option.textContent = htmlToText(name);
				options.push(option);
			}
			return main_core.Dom.create('select', {
				attrs: {
					multiple: this.#isMulti ? 'on' : '',
					name: this.getName(),
					disabled: this.isEnable() ? '' : 'disable'
				},
				style: {
					display: 'none'
				},
				children: options
			});
		}
		#buildItems() {
			const collectionNode = main_core.Tag.render`<div class="ui-section__item-collection"></div>`;
			for (const {
				value,
				name,
				selected
			} of this.#items) {
				main_core.Dom.append(this.createItem(name, value, selected), collectionNode);
			}
			return collectionNode;
		}
		select(node, fireEvent = true) {
			if (!this.#isMulti) {
				this.unSelectAll();
			}
			const optNode = this.#findOption(node.dataset.value);
			if (optNode) {
				main_core.Dom.addClass(node, 'ui-section__selected');
				optNode.selected = true;
				if (fireEvent) {
					this.fireEvent();
				}
			}
		}
		unSelect(node, fireEvent = true) {
			const optNode = this.#findOption(node.dataset.value);
			if (optNode) {
				main_core.Dom.removeClass(node, 'ui-section__selected');
				optNode.selected = false;
				if (fireEvent) {
					this.fireEvent();
				}
			}
		}
		unSelectAll(fireEvent = false) {
			if (main_core.Type.isDomNode(this.field)) {
				const items = this.field.querySelectorAll('.ui-section__item.ui-section__selected');
				items.forEach(item => {
					main_core.Dom.removeClass(item, 'ui-section__selected');
				});
			}
			const optsNodes = this.#selectNode.querySelectorAll('option');
			for (const option of optsNodes) {
				option.selected = false;
			}
			if (fireEvent) {
				this.fireEvent();
			}
		}
		getNodesByValue(data) {
			let query = '';
			if (main_core.Type.isArray(data)) {
				query = data.map(value => `.ui-section__item[data-value="${CSS.escape(String(value))}"]`).join(', ');
			} else {
				query = `.ui-section__item[data-value="${CSS.escape(String(data))}"]`;
			}
			return this.field.querySelectorAll(query);
		}
		#findOption(value) {
			return [...this.#selectNode.options].find(option => option.value === value) ?? null;
		}
		fireEvent() {
			this.#selectNode.dispatchEvent(new Event('change'));
			this.#selectNode.form.dispatchEvent(new Event('change'));
		}
	}

	class Selector extends BaseField {
		#items = [];
		#hintTitle;
		#hints = {};
		defaultValue;
		#hintTitleElement;
		#hintDescElement;
		#inputNode;
		#selectorNode = null;
		#hintSeparatorElement;
		constructor(params) {
			super({
				...params,
				inputName: params.name
			});
			this.#items = params.items ?? [];
			this.#hintTitle = main_core.Type.isString(params.hintTitle) ? params.hintTitle : '';
			this.#hints = main_core.Type.isObject(params.hints) ? params.hints : {};
			this.defaultValue = params.current;
			this.#hintTitleElement = main_core.Tag.render`<div class="ui-section__title"></div>`;
			this.#hintDescElement = main_core.Tag.render`<div class="ui-section__description"></div>`;
			this.#hintSeparatorElement = main_core.Tag.render`<div class="ui-section__field-inline-separator"></div>`;
			this.#inputNode = this.#buildSelector();
		}
		getHint(key) {
			const hint = this.#hints[key];
			if (!main_core.Type.isString(hint) || hint === '') {
				return null;
			}
			return hint;
		}
		prefixId() {
			return 'selector_';
		}
		setHint(key) {
			const helpdeskCode = this.getHelpdeskCode();
			const more = main_core.Type.isNil(helpdeskCode) ? '' : this.renderMoreElement(helpdeskCode).outerHTML;
			const hint = this.getHint(key);
			this.#hintTitleElement.innerText = main_core.Type.isNil(hint) ? '' : this.#hintTitle;
			this.#hintDescElement.innerHTML = main_core.Type.isNil(hint) ? '' : `${hint} ${more}`;
			main_core.Dom.removeClass(this.field, '--field-separator');
			main_core.Dom.remove(this.#hintSeparatorElement);
			if (!main_core.Type.isNil(hint)) {
				main_core.Dom.addClass(this.field, '--field-separator');
				const fieldContainer = this.field.querySelector('.ui-section__field-inline-box .ui-section__field');
				main_core.Dom.insertAfter(this.#hintSeparatorElement, fieldContainer);
			}
		}
		renderContentField() {
			const lockElement = this.isEnable() ? null : this.renderLockElement();
			return main_core.Tag.render`
			<div id="${this.getId()}" class="ui-section__field-selector ">
				<div class="ui-section__field-container">
					<div class="ui-section__field-label_box">
						<label class="ui-section__field-label" for="${this.getName()}">${this.getLabel()}</label>
						${lockElement}
					</div>
					<div class="ui-section__field-inline-box">
						<div class="ui-section__field">
							${this.getSelector()}
						</div>
						<div class="ui-section__hint">
							${this.#hintTitleElement}
							${this.#hintDescElement}
						</div>
					</div>
				</div>
			</div>
		`;
		}
		render() {
			const render = super.render();
			this.setHint(this.getInputNode().value);
			return render;
		}
		getItems() {
			return this.#items;
		}
		getValue() {
			return this.getInputNode().value;
		}
		getSelector() {
			const disableClass = !this.isEnable() || this.isFieldDisabled() ? 'ui-ctl-disabled' : '';
			this.#selectorNode ??= main_core.Tag.render`
			<div class="ui-ctl ui-ctl-w100 ui-ctl-after-icon ui-ctl-dropdown ${disableClass}">
				<div class="ui-ctl-after ui-ctl-icon-angle"></div>
				${this.getInputNode()}
			</div>
		`;
			return this.#selectorNode;
		}
		getInputNode() {
			return this.#inputNode;
		}
		#buildSelector() {
			const options = [];
			for (const {
				value,
				name,
				selected,
				disabled,
				hidden
			} of this.#items) {
				const selectedAttr = selected === true ? 'selected' : '';
				const disabledAttr = disabled === true ? 'disabled' : '';
				const hiddenAttr = hidden === true ? 'hidden' : '';
				const option = main_core.Tag.render`<option ${selectedAttr} ${disabledAttr} ${hiddenAttr} value="${value}"></option>`;
				option.textContent = htmlToText(name);
				options.push(option);
			}
			return main_core.Dom.create('select', {
				attrs: {
					name: this.getName(),
					class: 'ui-ctl-element'
				},
				events: {
					change: event => {
						this.setHint(event.target.value);
					},
					click: event => {
						if (!this.isEnable()) {
							if (!main_core.Type.isNil(this.getHelpMessage())) {
								this.getHelpMessage().show();
							}
							event.preventDefault();
						}
					},
					mousedown: event => {
						if (!this.isEnable() || this.isFieldDisabled()) {
							event.preventDefault();
						}
					}
				},
				children: options
			});
		}
	}

	class SelectorMenu extends Selector {
		#menu;
		constructor(params) {
			const items = (params.items ?? []).map(item => ({
				value: item.id,
				name: item.text,
				...item,
				onclick: (event, menuItem) => {
					this.#selectValue(String(menuItem.value));
					this.#menu.close();
				}
			}));
			super({
				...params,
				items
			});
			main_core.Dom.style(this.getInputNode(), 'pointer-events', 'none');
			main_core.Dom.style(this.getSelector(), 'cursor', 'pointer');
			main_core.Event.bind(this.getSelector(), 'click', this.#showMenu.bind(this));
		}
		getItems() {
			return super.getItems();
		}
		prefixId() {
			return 'menu_';
		}
		#selectValue(value) {
			const inputNode = this.getInputNode();
			if (inputNode.value === value) {
				return;
			}
			inputNode.value = value;
			inputNode.dispatchEvent(new window.Event('change', {
				bubbles: true
			}));
		}
		#showMenu() {
			if (!this.isEnable()) {
				this.getHelpMessage()?.show();
				return;
			}
			if (this.isFieldDisabled()) {
				return;
			}
			const handleScroll = () => {
				const popup = this.#menu.getPopupWindow();
				popup.adjustPosition();
				const popupRect = this.getInputNode().getBoundingClientRect();
				if (popupRect.top > window.innerHeight || popupRect.bottom < 0) {
					this.#menu.close();
				}
			};
			this.#menu = main_popup.MenuManager.create({
				id: `ui-form-elements-menu${this.getId()}`,
				bindElement: this.getInputNode(),
				items: this.getItems().map(item => {
					const selected = item.value === this.getValue() ? 'ui-form-elements-menu-item --selected' : '';
					return {
						...item,
						className: item.className ? `${item.className} ${selected}` : `menu-popup-no-icon ${selected}`
					};
				}),
				events: {
					onShow: () => {
						const popup = this.#menu.getPopupWindow();
						const elementWidth = this.getInputNode().offsetWidth;
						popup.setOffset({
							offsetLeft: 0,
							offsetTop: 5
						});
						popup.setWidth(elementWidth);
						popup.adjustPosition();
						main_core.Event.bind(window, 'scroll', handleScroll, true);
					},
					onClose: () => {
						this.#menu.destroy();
						main_core.Event.unbind(window, 'scroll', handleScroll, true);
					}
				}
			});
			this.#menu.show();
		}
	}

	class SingleChecker extends BaseField {
		switcher;
		constructor(params) {
			super(params);
			this.switcher = params.switcher;
			main_core.Event.bind(this.switcher.getNode(), 'click', () => {
				if (!this.isEnable() && !this.switcher.isChecked()) {
					this.switcher.check(true, false);
					if (!main_core.Type.isNil(this.getHelpMessage())) {
						this.getHelpMessage().show();
					}
					return;
				}
				this.switcher.inputNode.form.dispatchEvent(new window.Event('change'));
				this.emit('change', this.switcher.isChecked());
			});
		}
	}

	class TextInput extends BaseField {
		defaultValue = '';
		hintTitle = '';
		placeholder = '';
		#inputNode = null;
		#maxlength;
		inputDefaultWidth = '';
		inputType = 'text';
		constructor(params) {
			super(params);
			this.defaultValue = main_core.Type.isStringFilled(params.value) ? params.value : '';
			this.hintTitle = main_core.Type.isStringFilled(params.hintTitle) ? params.hintTitle : '';
			this.placeholder = main_core.Type.isStringFilled(params.placeholder) ? params.placeholder : '';
			this.#maxlength = main_core.Type.isInteger(params.maxlength) ? params.maxlength : 255;
			this.inputDefaultWidth = main_core.Type.isBoolean(params.inputDefaultWidth) ? params.inputDefaultWidth : '';
			this.inputType = main_core.Type.isStringFilled(params.type) ? params.type : 'text';
			if (!this.isEnable()) {
				main_core.Event.bind(this.getInputNode(), 'click', event => {
					event.preventDefault();
					if (!main_core.Type.isNil(this.getHelpMessage())) {
						this.getHelpMessage().show();
					}
				});
			}
			if (this.isEnable()) {
				main_core.Event.bind(this.getInputNode(), 'input', () => {
					this.getInputNode().form.dispatchEvent(new window.Event('change'));
				});
			}
		}
		prefixId() {
			return 'text_';
		}
		getValue() {
			return this.getInputNode().value;
		}
		getInputNode() {
			this.#inputNode ??= this.#renderInputNode();
			return this.#inputNode;
		}
		#renderInputNode() {
			return main_core.Tag.render`
			<input
				value="${main_core.Text.encode(this.defaultValue)}"
				name="${main_core.Text.encode(this.getName())}"
				type="${this.inputType}"
				class="ui-ctl-element ${this.isEnable() ? '' : '--readonly'}"
				placeholder="${main_core.Text.encode(this.placeholder)}"
				maxlength="${this.#maxlength}"
				${this.isEnable() ? '' : 'readonly'}
			>
		`;
		}
		renderContentField() {
			const lockElement = this.isEnable() ? null : this.renderLockElement();
			return main_core.Tag.render`
			<div id="${this.getId()}" class="ui-section__field-selector">
				<div class="ui-section__field-container">
					<div class="ui-section__field-label_box">
						<label for="${this.getName()}" class="ui-section__field-label">
							${this.getLabel()}
						</label>
						${lockElement}
					</div>
					<div class="ui-ctl ui-ctl-textbox ui-ctl-block ${this.inputDefaultWidth ? '' : 'ui-ctl-w100'}">
						${this.getInputNode()}
					</div>
					${this.renderErrors()}
				</div>
				<div class="ui-section__hint">
					${this.hintTitle}
				</div>
			</div>
		`;
		}
	}

	class TextArea extends BaseField {
		#defaultValue = '';
		#hintTitle = '';
		#placeholder = '';
		#inputDefaultWidth = false;
		#resizeOnlyY = false;
		#resizeOnlyX = false;
		#node = null;
		constructor(params) {
			super(params);
			this.setEventNamespace('UI.Form.Textarea');
			this.#defaultValue = main_core.Type.isStringFilled(params.value) ? params.value : '';
			this.#hintTitle = main_core.Type.isStringFilled(params.hintTitle) ? params.hintTitle : '';
			this.#placeholder = main_core.Type.isStringFilled(params.placeholder) ? params.placeholder : '';
			this.#inputDefaultWidth = main_core.Type.isBoolean(params.inputDefaultWidth) ? params.inputDefaultWidth : false;
			this.#resizeOnlyY = main_core.Type.isBoolean(params.resizeOnlyY) ? params.resizeOnlyY : false;
			this.#resizeOnlyX = main_core.Type.isBoolean(params.resizeOnlyX) ? params.resizeOnlyX : false;
		}
		prefixId() {
			return 'textarea_';
		}
		getValue() {
			return this.getNode().value;
		}
		renderContentField() {
			const lockElement = this.isEnable() ? null : this.renderLockElement();
			let resizeUiClass = this.#resizeOnlyY ? 'ui-ctl-resize-y' : '';
			if (resizeUiClass === '') {
				resizeUiClass = this.#resizeOnlyX ? 'ui-ctl-resize-x' : '';
			}
			const defaultWidthUIClass = this.#inputDefaultWidth ? '' : 'ui-ctl-w100';
			return main_core.Tag.render`
			<div id="${this.getId()}" class="ui-section__field-selector">
				<div class="ui-section__field-container">
					<div class="ui-section__field-label_box">
						<label for="${this.getName()}" class="ui-section__field-label">
							${this.getLabel()}
						</label>
						${lockElement}
					</div>
					<div class="ui-ctl ui-ctl-textarea ui-form-textarea ${resizeUiClass} ${defaultWidthUIClass}">
						${this.getNode()}
					</div>
					${this.renderErrors()}
				</div>
				<div class="ui-section__hint">
					${this.#hintTitle}
				</div>
			</div>
		`;
		}
		getNode() {
			this.#node ??= this.#renderNode();
			return this.#node;
		}
		#renderNode() {
			const node = main_core.Tag.render`
			<textarea
				class="ui-ctl-element"
				name="${main_core.Text.encode(this.getName())}"
				placeholder="${main_core.Text.encode(this.#placeholder)}"
				${this.isEnable() ? '' : 'readonly'}
			></textarea>
		`;
			node.value = this.#defaultValue;
			return node;
		}
	}

	class TextInputInline extends TextInput {
		valueColor;
		#hintDesc;
		#hintBlock;
		constructor(params) {
			super(params);
			this.valueColor = params.valueColor === true ? '--color-blue' : '';
			this.#hintDesc = main_core.Type.isStringFilled(params.hintDesc) ? params.hintDesc : '';
			this.#hintBlock = main_core.Tag.render`<div></div>`;
			main_core.Event.bind(this.getInputNode(), 'keyup', () => {
				main_core.Dom.clean(this.#hintBlock);
				main_core.Dom.append(this.renderHint(), this.#hintBlock);
			});
		}
		renderContentField() {
			const lockElement = this.isEnable() ? null : this.renderLockElement();
			const content = main_core.Tag.render`
			<div id="${this.getId()}" class="ui-section__field-selector --field-separator">
				<div class="ui-section__field-container">
					<div class="ui-section__field-label_box">
						<label for="${main_core.Text.encode(this.getName())}" class="ui-section__field-label">${this.getLabel()}</label>
						${lockElement}
					</div>
					<div class="ui-section__field-inline-box">
						<div class="ui-section__field">
							<div class="ui-ctl ui-ctl-textbox ui-ctl-block ui-ctl-w100">
								${this.getInputNode()}
							</div>
						</div>
						<div class="ui-section__field-inline-separator"></div>
						${this.#hintBlock}
					</div>
					${this.renderErrors()}
				</div>
			</div>
		`;
			main_core.Dom.append(this.renderHint(), this.#hintBlock);
			return content;
		}
		prefixId() {
			return 'text_inline_';
		}
		renderHint() {
			return main_core.Tag.render`
			<div class="ui-section__hint">
				<div class="ui-section__title">${this.hintTitle}</div>
				<div class="ui-section__value ${this.valueColor}">${main_core.Text.encode(this.getInputNode().value)}</div>
				<div class="ui-section__description">${this.#hintDesc}</div>
			</div>
		`;
		}
	}

	class UserSelector extends BaseField {
		#entitySelector;
		#defaultValues = [];
		#inputContainer;
		#encode = null;
		#decode = null;
		#className;
		#enableUsers;
		#enableAll;
		#enableDepartments;
		#dialogEvents = null;
		constructor(params) {
			super(params);
			this.#encode = main_core.Type.isFunction(params.encodeValue) ? params.encodeValue : null;
			this.#decode = main_core.Type.isFunction(params.decodeValue) ? params.decodeValue : null;
			this.#inputContainer = main_core.Tag.render`<div class="ui-section__input-container"></div>`;
			this.#className = params.className;
			this.#enableUsers = params.enableUsers !== false;
			this.#enableAll = this.#enableUsers && params.enableAll !== false;
			this.#enableDepartments = params.enableDepartments === true;
			this.#dialogEvents = main_core.Type.isObject(params.dialogEvents) ? params.dialogEvents : null;
			this.#initInput(params.values);
			const entities = [];
			if (this.#enableUsers) {
				entities.push({
					id: 'user',
					options: {
						intranetUsersOnly: true
					}
				});
			}
			if (this.#enableUsers || this.#enableDepartments) {
				entities.push({
					id: 'department',
					options: {
						selectMode: this.#getDepartamentsSelectMode(),
						allowFlatDepartments: main_core.Type.isNil(params.allowFlatDepartments) ? this.#enableDepartments : params.allowFlatDepartments,
						allowSelectRootDepartment: this.#enableDepartments
					}
				});
			}
			if (this.#enableAll) {
				entities.push({
					id: 'meta-user',
					options: {
						'all-users': this.#enableAll
					}
				});
			}
			if (params.entities) {
				entities.push(...params.entities);
			}
			const multiple = params.multiple !== false;
			const onChangeSelector = this.onChangeSelector.bind(this);
			const baseEvents = {
				'Item:onSelect': onChangeSelector,
				'Item:onDeselect': onChangeSelector
			};
			const events = {
				...baseEvents,
				...this.#dialogEvents
			};
			const dialogOptions = {
				id: this.getId(),
				preselectedItems: this.#defaultValues,
				multiple,
				hideOnDeselect: !multiple,
				events,
				entities
			};
			this.#entitySelector = new ui_entitySelector.TagSelector({
				id: this.getId(),
				textBoxAutoHide: false,
				textBoxWidth: 350,
				maxHeight: 99,
				dialogOptions: dialogOptions,
				multiple
			});
			if (!this.isEnable()) {
				this.#entitySelector.hideAddButton();
				this.#entitySelector.getTextBox().readOnly = true;
				main_core.Dom.adjust(this.#entitySelector.getContainer(), {
					events: {
						click: event => {
							event.preventDefault();
							if (!main_core.Type.isNil(this.getHelpMessage())) {
								this.getHelpMessage().show();
							}
						}
					}
				});
			}
		}
		#getDepartamentsSelectMode() {
			if (this.#enableUsers && this.#enableDepartments) {
				return 'usersAndDepartments';
			}
			if (this.#enableUsers && !this.#enableDepartments) {
				return 'usersOnly';
			}
			return 'departmentsOnly';
		}
		getSelector() {
			return this.#entitySelector;
		}
		getInputNode() {
			return this.#entitySelector.getContainer();
		}
		getErrorBox() {
			return this.#entitySelector.getOuterContainer();
		}
		prefixId() {
			return 'user_selector_';
		}
		renderContentField() {
			const helpdeskCode = this.getHelpdeskCode();
			const moreElement = helpdeskCode ? this.renderMoreElement(helpdeskCode) : '';
			const content = main_core.Tag.render`
			<div id="${this.getId()}" class="ui-section__field-user_selector ${this.#className}">
				<div class="ui-section__field">
					<div class="ui-section__field-label">
						${this.getLabel()} ${moreElement}
					</div>
				</div>
				${this.renderErrors()}
				<div class="ui-section__input-box">
					${this.#inputContainer}
				</div>
			</div>
		`;
			this.#entitySelector.renderTo(content.querySelector('.ui-section__field'));
			return content;
		}
		onChangeSelector(event) {
			const selectedItems = event.target.getSelectedItems();
			main_core.Dom.clean(this.#inputContainer);
			if (main_core.Type.isArray(selectedItems)) {
				selectedItems.forEach(item => {
					let type = '';
					switch (item.entityId) {
						case 'meta-user':
							type = 'AU';
							break;
						case 'department':
							if (item.id.toString().split(':')[1] === 'F') {
								type = 'D';
							} else {
								type = 'DR';
							}
							break;
						case 'user':
							type = 'U';
							break;
					}
					if (type) {
						const value = main_core.Type.isFunction(this.#encode) ? this.#encode({
							id: item.id,
							type
						}) : item.id;
						if (value) {
							main_core.Dom.append(this.#createInputElement(value.toString()), this.#inputContainer);
						}
					}
				});
			}
			this.#triggerEventChange();
		}
		#createInputElement(value) {
			return main_core.Dom.create('input', {
				attrs: {
					name: this.getName(),
					value: main_core.Type.isNil(value) ? '' : main_core.Text.encode(String(value)),
					type: 'text'
				},
				style: {
					display: 'none'
				}
			});
		}
		setValues(values) {
			if (!main_core.Type.isArray(values)) {
				this.#defaultValues = [];
				return;
			}
			for (const userId of values) {
				const value = main_core.Type.isFunction(this.#decode) ? this.#decode(userId) : userId;
				const item = this.#resolvePresetValue(value);
				if (item) {
					this.#defaultValues.push(item);
				} else if (main_core.Type.isArrayFilled(value)) {
					this.#defaultValues.push(value);
				}
			}
		}
		#resolvePresetValue(value) {
			if (!main_core.Type.isObject(value)) {
				return null;
			}
			const decoded = value;
			if (!main_core.Type.isString(decoded.type) || !main_core.Type.isString(decoded.id)) {
				return null;
			}
			switch (decoded.type) {
				case 'AU':
					return ['meta-user', 'all-users'];
				case 'DR':
					return this.#enableDepartments ? ['department', decoded.id] : null;
				case 'D':
					return this.#enableDepartments ? ['department', `${decoded.id}:F`] : null;
				case 'U':
					return ['user', decoded.id];
				default:
					return null;
			}
		}
		#initInput(values) {
			if (main_core.Type.isArray(values)) {
				for (const value of values) {
					const input = this.#createInputElement(value);
					main_core.Dom.append(input, this.#inputContainer);
				}
				this.setValues(values);
			}
		}
		#triggerEventChange() {
			const input = this.#inputContainer.firstChild;
			let form = null;
			if (main_core.Type.isNil(input)) {
				const placeholder = this.#createInputElement('');
				main_core.Dom.append(placeholder, this.#inputContainer);
				form = placeholder.form;
				main_core.Dom.remove(placeholder);
			} else {
				form = input.form;
			}
			form.dispatchEvent(new Event('change'));
		}
	}

	class FieldFactory {
		static createUserSelector(userSelectorParams) {
			userSelectorParams.encodeValue = value => {
				if (!main_core.Type.isNil(value.id)) {
					return value.id === 'all-users' ? 'UA' : value.type + value.id.toString().split(':')[0];
				}
				return null;
			};
			userSelectorParams.decodeValue = value => {
				if (value === 'UA') {
					return {
						type: 'AU',
						id: ''
					};
				}
				const arr = userSelectorParams.enableDepartments ? value.match(/^(U|DR|D)(\d+)/) : value.match(/^(U)(\d+)/);
				if (!main_core.Type.isArray(arr)) {
					return {
						type: null,
						id: null
					};
				}
				return {
					type: arr[1],
					id: arr[2]
				};
			};
			if (main_core.Type.isObject(userSelectorParams.values)) {
				userSelectorParams.values = Object.values(userSelectorParams.values);
			}
			return new UserSelector(userSelectorParams);
		}
	}

	exports.BaseField = BaseField;
	exports.Checker = Checker;
	exports.FieldFactory = FieldFactory;
	exports.InlineChecker = InlineChecker;
	exports.ItemPicker = ItemPicker;
	exports.Selector = Selector;
	exports.SelectorMenu = SelectorMenu;
	exports.SingleChecker = SingleChecker;
	exports.TextArea = TextArea;
	exports.TextInput = TextInput;
	exports.TextInputInline = TextInputInline;
	exports.UserSelector = UserSelector;

})(this.BX.UI.FormElements = this.BX.UI.FormElements || {}, BX.UI, BX, BX.UI, BX.Event, BX.UI, BX.Main, BX.UI.EntitySelector);
//# sourceMappingURL=view.bundle.js.map
