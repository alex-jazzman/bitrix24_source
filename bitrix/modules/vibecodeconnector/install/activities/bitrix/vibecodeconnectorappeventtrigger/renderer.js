/* eslint-disable */
(function (exports, main_core, ui_buttons) {
	'use strict';

	class VibecodeconnectorAppEventTriggerRenderer {
		#messages = {};
		#appId = 0;
		#form = null;
		#schemaInput = null;
		#statusNode = null;
		getControlRenderers() {
			return {
				JsonSchema: field => this.#renderSchema(field)
			};
		}
		afterFormRender(form) {
			this.#form = form;
			main_core.Event.bind(form, 'change', this.#onFormChange);
			this.#syncSchemaRow();
		}
		destroy() {
			if (this.#form) {
				main_core.Event.unbind(this.#form, 'change', this.#onFormChange);
			}
			this.#form = null;
		}
		#onFormChange = event => {
			if (event.target.name === 'AppId') {
				this.#appId = Number(event.target.value) || 0;
				this.#syncSchemaRow();
			}
		};
		#renderSchema(field) {
			const {
				messages,
				appId
			} = field.property.Settings;
			this.#messages = messages;
			this.#appId = appId;
			this.#schemaInput = main_core.Tag.render`
			<textarea
				name="JsonSchema"
				rows="8"
				class="bizproc-type-control bizproc-type-control-text"
				data-test-id="vibecode-app-event-trigger-schema-input"
				oninput="${() => this.#showStatus()}"
			></textarea>
		`;
			this.#schemaInput.value = main_core.Type.isString(field.value) ? field.value : '';
			this.#statusNode = main_core.Tag.render`
			<div class="vibecode-app-event-trigger__status" data-test-id="vibecode-app-event-trigger-schema-status"></div>
		`;
			const templateButton = new ui_buttons.Button({
				text: messages.TEMPLATE_BUTTON,
				size: ui_buttons.ButtonSize.EXTRA_SMALL,
				color: ui_buttons.ButtonColor.LIGHT_BORDER,
				className: 'vibecode-app-event-trigger__template',
				props: {
					type: 'button',
					'data-test-id': 'vibecode-app-event-trigger-schema-template'
				},
				onclick: () => this.#insertTemplate()
			}).render();
			this.#showStatus();
			this.#syncSchemaRow();
			return main_core.Tag.render`
			<div class="vibecode-app-event-trigger__field" data-test-id="vibecode-app-event-trigger-schema">
				${this.#schemaInput}
				${this.#statusNode}
				${templateButton}
				<div
					class="vibecode-app-event-trigger__description"
					data-test-id="vibecode-app-event-trigger-schema-description"
				>${main_core.Text.encode(messages.SCHEMA_DESCRIPTION)}</div>
			</div>
		`;
		}
		#showStatus() {
			const text = this.#schemaInput.value.trim();
			const isValid = this.#isJsonObject(text);
			this.#statusNode.textContent = text === '' ? '' : this.#messages[isValid ? 'SCHEMA_VALID' : 'SCHEMA_INVALID'];
			main_core.Dom.toggleClass(this.#statusNode, '--valid', isValid);
		}
		#isJsonObject(text) {
			try {
				return main_core.Type.isPlainObject(JSON.parse(text));
			} catch {
				return false;
			}
		}
		#insertTemplate() {
			const insert = () => {
				this.#schemaInput.value = this.#buildTemplate();
				this.#showStatus();
			};
			if (this.#schemaInput.value.trim() === '') {
				insert();
				return Promise.resolve();
			}
			return main_core.Runtime.loadExtension('ui.dialogs.messagebox').then(({
				MessageBox
			}) => {
				MessageBox.confirm(this.#messages.TEMPLATE_CONFIRM, messageBox => {
					insert();
					messageBox.close();
				});
			});
		}
		#buildTemplate() {
			const template = {
				title: this.#messages.TEMPLATE_TITLE,
				description: this.#messages.TEMPLATE_DESCRIPTION,
				type: 'object',
				properties: {
					status: {
						type: 'string',
						enum: ['new', 'done']
					},
					amount: {
						type: 'number'
					},
					tags: {
						type: 'array',
						items: {
							type: 'string'
						}
					}
				},
				required: ['status']
			};
			return JSON.stringify(template, null, 2);
		}
		#syncSchemaRow() {
			const row = this.#form?.querySelector('#row_JsonSchema');
			if (this.#appId > 0) {
				main_core.Dom.show(row);
			} else {
				main_core.Dom.hide(row);
			}
		}
	}

	exports.VibecodeconnectorAppEventTriggerRenderer = VibecodeconnectorAppEventTriggerRenderer;

})(this.window = this.window || {}, BX, BX.UI);
//# sourceMappingURL=renderer.js.map
