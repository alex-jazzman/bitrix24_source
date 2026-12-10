/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_stepbystep, main_core_events) {
	'use strict';

	class BaseField extends main_core_events.EventEmitter {
		#errorBlock;
		constructor(options) {
			super();
			this.setEventNamespace('BX.Rest.EInvoice.Field');
			this.options = options;
			this.value = this.options.value ?? null;
			this.readySave = !(main_core.Type.isNil(this.value) || this.value === '');
			this.options.id = main_core.Type.isStringFilled(this.options.id) ? this.options.id : main_core.Text.getRandom(8);
		}
		getId() {
			return this.options.id;
		}
		getName() {
			return this.options.name;
		}
		getContent() {
			const wrapper = main_core.Tag.render`
			<div class="container"></div>
		`;
			main_core.Dom.append(this.renderFieldContainer(), wrapper);
			main_core.Dom.append(this.renderErrorsContainer(), wrapper);
			main_core.Dom.hide(this.renderErrorsContainer());
			this.subscribe('error', event => {
				const messages = event.data.messages;
				this.renderErrorsContainer().innerHTML = main_core.Type.isArray(messages) ? messages.join('<br>') : messages;
				main_core.Dom.show(this.renderErrorsContainer());
				if (!main_core.Dom.hasClass(wrapper, 'ui-ctl-warning')) {
					main_core.Dom.addClass(wrapper, 'ui-ctl-warning');
				}
			});
			return wrapper;
		}
		renderFieldContainer() {
			throw new Error('Must be implemented in a child class');
		}
		isReadySave() {
			return this.readySave;
		}
		renderErrorsContainer() {
			if (!this.#errorBlock) {
				this.#errorBlock = main_core.Tag.render`
				<div class="ui-ctl-bottom bitrix-einvoice-error-block"></div>
			`;
			}
			return this.#errorBlock;
		}
		getValue() {
			return this.value;
		}
	}

	class DropdownList extends BaseField {
		constructor(options) {
			super(options);
			this.readySave = true;
		}
		renderFieldContainer() {
			const wrapper = main_core.Tag.render`
			<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown">
				<div class="ui-ctl-after ui-ctl-icon-angle"></div>
			</div>
		`;
			if (main_core.Type.isArray(this.options.items)) {
				const itemsWrapper = main_core.Tag.render`
				<select class="ui-ctl-element" id="${this.getId()}" />
			`;
				this.options.items.forEach(item => {
					const itemElement = main_core.Tag.render`
					<option value="${item.value}">${item.name}</option>
				`;
					if (this.options.value === item.value) {
						main_core.Dom.attr(itemElement, {
							selected: true
						});
					}
					main_core.Dom.append(itemElement, itemsWrapper);
				});
				main_core.Dom.append(itemsWrapper, wrapper);
				main_core.Event.bind(itemsWrapper, 'change', event => {
					this.value = event.target.value;
					if (Object.prototype.hasOwnProperty.call(this.options, 'updateForm') && this.options.updateForm) {
						this.emit('onFieldChange', {
							target: event.target,
							field: this
						});
					}
				});
			}
			return wrapper;
		}
	}

	class Input extends BaseField {
		renderFieldContainer() {
			const wrapper = main_core.Tag.render`
			<div class="ui-ctl-container"/>
		`;
			if (this.options.label) {
				const inputTitle = main_core.Tag.render`
				<div class="ui-ctl-top">
					<div class="ui-ctl-title">${this.options.label}</div>
				</div>
			`;
				main_core.Dom.append(inputTitle, wrapper);
			}
			const input = main_core.Tag.render`
			<div class="ui-ctl ui-ctl-textbox">
				<input type="text" id="${this.getId()}" class="ui-ctl-element">
			</div>
		`;
			const inputElement = input.querySelector('input');
			if (this.options.placeholder) {
				main_core.Dom.attr(inputElement, {
					placeholder: this.options.placeholder
				});
			}
			if (this.options.value) {
				main_core.Dom.attr(inputElement, {
					value: this.options.value
				});
			}
			main_core.Event.bind(inputElement, 'paste', event => {
				setTimeout(() => {
					this.#onInput(wrapper, event);
				}, 0);
			});
			main_core.Event.bind(inputElement, 'input', event => {
				this.#onInput(wrapper, event);
			});
			main_core.Dom.append(input, wrapper);
			return wrapper;
		}
		#onInput(wrapper, event) {
			main_core.Dom.hide(this.renderErrorsContainer());
			if (main_core.Dom.hasClass(wrapper, 'ui-ctl-warning')) {
				main_core.Dom.removeClass(wrapper, 'ui-ctl-warning');
			}
			if (main_core.Type.isNil(event.target.value) || event.target.value === '') {
				this.emit('onUnreadySave');
				this.readySave = false;
			} else {
				this.emit('onReadySave');
				this.readySave = true;
			}
			this.value = event.target.value;
		}
	}

	class FormConstructor extends main_core_events.EventEmitter {
		#options;
		#fields;
		#stepByStep;
		constructor(options) {
			super();
			this.setEventNamespace('BX.Rest.EInvoice');
			if (!main_core.Type.isArray(options.steps)) {
				throw new Error('Unexpected property type  "steps", expected type array');
			}
			this.#options = options;
			this.#fields = [];
			this.#stepByStep = new ui_stepbystep.StepByStep({
				content: this.#getContentConfig()
			});
		}
		getFields() {
			return this.#fields;
		}
		render() {
			return this.#stepByStep.getContentWrapper();
		}
		renderTo(target) {
			this.#stepByStep.target = target;
			this.#stepByStep.init();
		}
		#getContentConfig() {
			const contentConfig = [];
			this.#options.steps.forEach(item => {
				const stepConfig = {
					html: [{
						backgroundColor: '#ffffff'
					}]
				};
				if (item.title) {
					stepConfig.html[0].header = {
						title: item.title
					};
				}
				stepConfig.html[0].node = this.#getStepContent(item);
				contentConfig.push(stepConfig);
			});
			return contentConfig;
		}
		#getStepContent(stepConfig) {
			const wrapper = main_core.Tag.render`
			<div class="bitrix-einvoice-settings-step__wrapper"></div>
		`;
			if (stepConfig.description) {
				const description = main_core.Dom.create('div', {
					attrs: {
						className: 'bitrix-einvoice-settings-step__description'
					},
					text: stepConfig.description
				});
				main_core.Dom.append(description, wrapper);
			}
			if (stepConfig.fields) {
				stepConfig.fields.forEach((fieldConfig, index) => {
					let field;
					switch (fieldConfig.type) {
						case 'input':
							field = new Input(fieldConfig);
							break;
						case 'dropdown-list':
							field = new DropdownList(fieldConfig);
							break;
						default:
							throw new Error('Incorrect field type');
					}
					if (field instanceof BaseField) {
						field.subscribe('onReadySave', () => {
							this.emit('onReadySave');
						});
						field.subscribe('onUnreadySave', () => {
							this.emit('onUnreadySave');
						});
						field.subscribe('onFieldChange', event => {
							this.emit('onFieldChange', event);
						});
						this.#fields.push(field);
						const fieldContent = field.getContent();
						main_core.Dom.append(fieldContent, wrapper);
						if (index > 0) {
							main_core.Dom.style(fieldContent, 'margin-top', '12px');
						}
					}
				});
			}
			if (stepConfig.link && stepConfig.link.url.startsWith('https://')) {
				const linkArticle = main_core.Tag.render`
				<div class="bitrix-einvoice-settings-step-wrapper-link">
					<a href="${stepConfig.link.url}" class="bitrix-einvoice-settings-step__link">${main_core.Text.encode(stepConfig.link.name)}</a>
				</div>
			`;
				main_core.Dom.append(linkArticle, wrapper);
			}
			return wrapper;
		}
		getFormData() {
			let result = {};
			this.#fields.forEach(field => {
				if (field.isReadySave()) {
					result[field.getName()] = field.getValue();
				}
			});
			return result;
		}

		/*
		errors = {
			fieldName: ['error message']
		}
		 */
		showFieldErrors(errors) {
			for (const [fieldName, messages] of Object.entries(errors)) {
				this.#fields.forEach(field => {
					if (field.getName() === fieldName) {
						field.emit('error', new main_core_events.BaseEvent({
							data: {
								messages: messages
							}
						}));
					}
				});
			}
		}
		showTextInBalloon(text) {
			BX.UI.Notification.Center.notify({
				id: 'einvoice-error-save-settings',
				content: main_core.Tag.render`
						<div class="bitrix-einvoice-settings-notification-wrapper">
							<span class="ui-icon-set --warning"></span>
							${text}
						</div>
					`,
				autoHideDelay: 5000
			});
		}
	}

	exports.FormConstructor = FormConstructor;

})(this.BX.Rest = this.BX.Rest || {}, BX, BX.UI, BX.Event);
//# sourceMappingURL=form-constructor.bundle.js.map
