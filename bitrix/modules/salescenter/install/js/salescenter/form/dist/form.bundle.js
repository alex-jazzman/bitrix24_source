/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	let fieldTitleCounter = 0;
	class Form {
		constructor(id, options = {
			config: [],
			fields: [],
			data: [],
			classes: {},
			container: null
		}) {
			this.id = id;
			this.config = options.config;
			this.fields = options.fields;
			this.data = options.data;
			if (options.container) {
				this.setContainer(options.container);
			}
			this.classes = new Map([['sectionContainer', 'salescenter-form-settings-section'], ['sectionTitle', 'ui-title-6'], ['controlContainer', 'salescenter-control-container'], ['controlRequired', 'salescenter-control-required'], ['subtextContainer', 'salescenter-subtext-container'], ['subtextLink', 'ui-link ui-link-dashed'], ['controlTitle', 'ui-ctl-label-text'], ['controlInner', 'ui-ctl ui-ctl-w100'], ['controlAfterIcon', 'ui-ctl-after-icon'], ['controlSelect', 'ui-ctl-dropdown ui-ctl-after-icon'], ['controlSelectIcon', 'ui-ctl-after ui-ctl-icon-angle'], ['controlFile', 'ui-ctl-file-btn ui-ctl-w33'], ['controlInput', 'ui-ctl-element'], ['controlCheckbox', 'ui-ctl-checkbox'], ['controlCheckboxLabel', 'ui-ctl-label-text']]);
			if (main_core.Type.isPlainObject(options.classes)) {
				this.classes.forEach((value, name) => {
					if (main_core.Type.isString(options.classes[name])) {
						this.classes[name] = options.classes[name];
					}
				});
			}
		}
		static getByName(collection, name) {
			let items = [];
			if (main_core.Type.isArray(collection) && main_core.Type.isString(name)) {
				items = collection.filter(item => {
					return item.name === name;
				});
				if (items.length > 0) {
					return items[0];
				}
			}
			return null;
		}

		/**
		 * @param {HTMLElement|null} nodeTo
		 * @returns {HTMLElement[]}
		 */
		render(nodeTo = null) {
			let result = '';
			this.config.forEach(section => {
				result += this.renderSection(section);
			});
			let nodes = main_core.Tag.render`${result}`;
			if (!main_core.Type.isArray(nodes)) {
				nodes = [nodes];
			}
			if (main_core.Type.isDomNode(nodeTo)) {
				nodes.forEach(node => {
					nodeTo.appendChild(node);
				});
			}
			return nodes;
		}

		/**
		 * @param field
		 * @returns {HTMLElement}
		 */
		renderField(field) {
			let result = '';
			if (!main_core.Type.isObject(field)) {
				return result;
			}
			if (!field.html) {
				field.html = this.renderFieldInput(field);
			}
			if (main_core.Type.isDomNode(field.html)) {
				field.input = field.html;
				field.html = field.html.innerHTML;
			} else {
				field.input = main_core.Tag.render`${field.html}`;
			}
			let label = '';
			let hint = '';
			if (field.hint) {
				hint = main_core.Tag.render`<span class="ui-ctl-after" data-hint="${main_core.Text.encode(field.hint)}"></span>`;
			}
			let title = '';
			if (field.title) {
				const titleId = `${this.id}-field-title-${++fieldTitleCounter}`;
				const requiredClass = field.required ? this.classes.get('controlRequired') : '';
				const titleClass = `${this.classes.get('controlTitle')} ${requiredClass}`;
				title = main_core.Tag.render`<div id="${titleId}" class="${titleClass}">${main_core.Text.encode(field.title)}</div>`;
				if (main_core.Type.isElementNode(field.input) && field.input.matches('input:not([type="checkbox"]):not([type="file"]):not([type="hidden"]), select, textarea')) {
					field.input.setAttribute('aria-labelledby', titleId);
				}
			}
			let subtextLink = '';
			if (field.subtextLinkOnClick && field.subtextLinkText) {
				subtextLink = main_core.Tag.render`<a onclick="${main_core.Text.encode(field.subtextLinkOnClick)}" class="${this.classes.get('subtextLink')}">${main_core.Text.encode(field.subtextLinkText)}</a>`;
			}
			let subtext = '';
			if (field.subtext) {
				subtext = main_core.Tag.render`<div class="${this.classes.get('subtextContainer')}">${main_core.Text.encode(field.subtext)} ${subtextLink}</div>`;
			}
			if (field.html.indexOf('type="checkbox"') > 0) {
				label = main_core.Tag.render`<label class="${this.classes.get('controlInner')} ${this.classes.get('controlCheckbox')}">${field.input}${field.title ? '<div class="' + this.classes.get('controlCheckboxLabel') + '">' + main_core.Text.encode(field.title) + '</div>' : ''}${hint}</label>`;
			} else if (field.type === 'file') {
				let hiddenFileInput = '';
				if (field.addHidden === true) {
					const hiddenFileField = {
						name: field.name,
						type: 'hidden',
						value: field.value
					};
					hiddenFileInput = this.renderFieldInput(hiddenFileField);
				}
				label = main_core.Tag.render`
				${title}
				<label class="${this.classes.get('controlInner')} ${this.classes.get('controlFile')}">
				${field.input}
				${field.label ? '<div class="ui-ctl-label-text">' + main_core.Text.encode(field.label) + '</div>' : ''}
				</label>
				<span></span>
				${hiddenFileInput}
				${subtext}
			`;
			} else if (field.type === 'list' || field.html.indexOf('select') > 0) {
				label = main_core.Tag.render`
				${title}
				<div class="${this.classes.get('controlSelect')} ${this.classes.get('controlInner')}">
					<div class="${this.classes.get('controlSelectIcon')}"></div>
					${field.input}
				</div>
				${subtext}
			`;
			} else {
				label = main_core.Tag.render`
				${title}
				<div class="${this.classes.get('controlInner')}${hint ? ' ' + this.classes.get('controlAfterIcon') : ''}">
					${field.input}${hint}
				</div>
				${subtext}
			`;
			}
			result = main_core.Tag.render`<div class="${this.classes.get('controlContainer')}">${label}</div>`;
			this.bindCheckboxInput(field, result);
			return result;
		}
		bindCheckboxInput(field, container) {
			if (field.type !== 'boolean') {
				return;
			}
			const checkbox = container.querySelector('input[type="checkbox"]');
			if (checkbox) {
				main_core.Event.bind(checkbox, 'keydown', this.onCheckboxKeydown);
			}
		}
		onCheckboxKeydown(event) {
			if (event.key === 'Enter') {
				event.preventDefault();
			}
		}

		/**
		 * @param field
		 * @returns {string}
		 */
		renderFieldInput(field) {
			let result = '';
			let type = field.type;
			if (!type) {
				type = 'text';
			}
			let value = '';
			if (field.hasOwnProperty('value')) {
				value = main_core.Text.encode(field.value);
			} else if (this.data[field.name]) {
				value = main_core.Text.encode(this.data[field.name]);
			}
			let required = '';
			if (field.required === true) {
				required = ' required="required"';
			}
			let attribute = '';
			if (field.attribute && main_core.Type.isArray(field.attribute)) {
				attribute = field.attribute.join(' ');
			}
			if (type === 'text') {
				result = `<input name="${field.name}"
				class="${this.classes.get('controlInput')}"
				value="${value}"${required}
				type="text"
				${attribute}>`;
			} else if (type === 'boolean') {
				value = 'Y';
				result = `<input type="hidden" name="${main_core.Text.encode(field.name)}" value = "N"><input type="checkbox" name="${main_core.Text.encode(field.name)}"${this.data[field.name] === value ? ' checked="checked"' : ''}${field.disabled ? ' disabled="disabled"' : ''}${required}
				value="${value}" class="${this.classes.get('controlInput')} salescenter-form-checkbox">`;
			} else if (type === 'list') {
				result = `<select class="${this.classes.get('controlInput')}" name="${main_core.Text.encode(field.name)}"${required}>`;
				if (field.data && main_core.Type.isArray(field.data.items)) {
					field.data.items.forEach(item => {
						result += `<option${main_core.Type.isString(item.VALUE) ? ' value="' + main_core.Text.encode(item.VALUE) + '"' : ''}${item.SELECTED ? ' selected="selected"' : ''}>${main_core.Text.encode(item.NAME)}</option>`;
					});
				}
				result += `</select>`;
			} else if (type === 'hidden') {
				result = `<input name="${main_core.Text.encode(field.name)}"
				value="${value}"
				type="hidden">`;
			} else if (type === 'file') {
				const onFileChange = ({
					target
				}) => {
					const value = target.value.split(/(\\|\/)/g).pop();
					target.parentNode.nextSibling.innerText = main_core.Text.encode(value);
				};
				result = main_core.Tag.render`<input 
				onchange="${onFileChange}" 
				name="${main_core.Text.encode(field.name)}"
				value=""
				class="${this.classes.get('controlInput')}"
				type="file">`;
			}
			return result;
		}

		/**
		 * @param section
		 * @returns {HTMLElement}
		 */
		renderSection(section) {
			let result = null;
			if (!main_core.Type.isObject(section)) {
				return result;
			}
			if (!main_core.Type.isArray(section.elements)) {
				section.elements = [];
			}
			let sectionId = '';
			if (section.name) {
				sectionId = ' id="' + this.id + '-' + section.name + '"';
			}
			result = `<div${sectionId} class="${this.classes.get('sectionContainer')}">`;
			if (section.title) {
				result += `<div class="${this.classes.get('sectionTitle')}">${main_core.Text.encode(section.title)}</div><hr class="ui-hr ui-mb-15">`;
			}
			result += `</div>`;
			result = main_core.Tag.render`${result}`;
			if (section.warning) {
				result.appendChild(main_core.Tag.render`<div class="ui-alert ui-alert-warning">${main_core.Text.encode(section.warning)}</div>`);
			}
			section.elements.forEach(element => {
				if (main_core.Type.isObject(element) && element.name) {
					let field = Form.getByName(this.fields, element.name);
					if (field) {
						result.appendChild(this.renderField(field));
					}
				}
			});
			return result;
		}

		/**
		 * @param container
		 */
		setContainer(container) {
			if (main_core.Type.isDomNode(container)) {
				this.container = container;
			}
		}

		/**
		 * @returns {HTMLElement}
		 */
		getContainer() {
			let container = this.container;
			if (!container) {
				container = document;
			}
			return container;
		}

		/**
		 * @param field
		 * @returns {Element | null}
		 */
		getFieldInput(field) {
			if (!field.input) {
				let container = this.getContainer();
				field.input = container.querySelector('[name="' + field.name + '"]');
			}
			return field.input;
		}

		/**
		 * @returns {Object}
		 */
		getData() {
			let result = {};
			var container = this.getContainer();
			if (container.nodeName === 'FORM') {
				return new FormData(container);
			}
			this.fields.forEach(field => {
				let input = this.getFieldInput(field);
				if (main_core.Type.isDomNode(input)) {
					if (input.getAttribute('type') === 'checkbox') {
						if (input.checked) {
							result[field.name] = main_core.Text.decode(input.value);
						}
					} else {
						result[field.name] = main_core.Text.decode(input.value);
					}
				}
			});
			return result;
		}
	}

	exports.Form = Form;

})(this.BX.Salescenter = this.BX.Salescenter || {}, BX);
//# sourceMappingURL=form.bundle.js.map
