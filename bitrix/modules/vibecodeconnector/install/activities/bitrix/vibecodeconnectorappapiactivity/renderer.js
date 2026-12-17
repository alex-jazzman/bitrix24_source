/* eslint-disable */
(function (exports, main_core, ui_buttons, ui_system_input) {
	'use strict';

	const ACTIVITY = 'VibecodeconnectorAppApiActivity';
	const FORM_NAME = 'vibecode_app_api_activity';
	const ROW_SELECTOR = '.node-settings-edit-box';
	const RENDER_MODE = 'designer';
	const RENDER_FINISHED_EVENT = 'BX.Bizproc.FieldType.onCollectionRenderControlFinished';
	const ENGINE_PLACEHOLDER_TEXT = '...';
	const DEFAULT_TIMEOUT = 60;
	const MAX_ASYNC_TIMEOUT = 86400;
	const WAIT_RESULT = 'WaitResult';
	const WAIT_RESULT_SELECTOR = `[name="${WAIT_RESULT}"]`;
	class VibecodeconnectorAppApiActivityRenderer {
		#documentType = [];
		#appId = 0;
		#methods = [];
		#methodId = '';
		#methodSchema = null;
		#savedInputFields = [];
		#inputValues = {};
		#inputRendered = Promise.resolve();
		#stopWaitingForNodes = () => {};
		#requestSeq = 0;
		#substitutedTimeout = null;
		#delayMinLimit = 0;
		#startTimeout = null;
		#tokenInput = null;
		#apiKeyIdInput = null;
		#tokenInfoNode = null;
		#tokenErrorNode = null;
		#methodSelect = null;
		#schemaInput = null;
		#inputList = null;
		#resultList = null;
		#form = null;
		getControlRenderers() {
			return {
				ApiKeyId: field => this.#renderToken(field),
				Method: field => this.#renderMethod(field),
				Input: field => this.#renderInput(field),
				MethodSchema: field => this.#renderResult(field)
			};
		}
		whenControlsRendered() {
			return this.#inputRendered;
		}
		afterFormRender(form, fields = {}) {
			const {
				Default: startTimeout,
				DelayLimits: delayLimits
			} = fields.Timeout?.property ?? {};
			const minSeconds = delayLimits?.minSeconds;
			this.#delayMinLimit = Number.isInteger(minSeconds) && minSeconds > 0 ? minSeconds : 0;
			this.#startTimeout = Number.isInteger(startTimeout) && startTimeout > 0 ? startTimeout : null;
			this.#form = form;
			main_core.Event.bind(form, 'change', this.#onFormChange);
			this.#showDelayLimits(delayLimits?.info);
			this.#syncTimeoutRow();
			this.#syncMethodRows();
		}
		destroy() {
			if (this.#form) {
				main_core.Event.unbind(this.#form, 'change', this.#onFormChange);
			}
			this.#form = null;
			this.#tokenInput?.destroy();
			this.#stopWaitingForNodes();
		}
		#renderToken(field) {
			this.#documentType = field.property.Settings.documentType;
			main_core.Loc.setMessage(field.property.Settings.messages);
			this.#appId = field.property.Settings.appId;
			const apiKeyId = Number(field.value) || 0;
			this.#tokenInput = new ui_system_input.PasswordInput({
				placeholder: main_core.Loc.getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_JS_TOKEN_PLACEHOLDER'),
				size: ui_system_input.InputSize.Sm
			});
			const tokenField = this.#tokenInput.render();
			main_core.Dom.attr(tokenField.querySelector('input'), {
				autocomplete: 'new-password',
				'data-testid': 'vibecode-app-api-activity-token-input'
			});
			const saveButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_JS_TOKEN_SAVE'),
				size: ui_buttons.ButtonSize.EXTRA_SMALL,
				color: ui_buttons.ButtonColor.LIGHT_BORDER,
				className: 'vibecode-app-api-activity__token-save',
				props: {
					type: 'button',
					'data-testid': 'vibecode-app-api-activity-token-save'
				},
				onclick: button => this.#saveToken(button)
			}).render();
			const {
				root,
				tokenInfoNode,
				tokenErrorNode,
				apiKeyIdInput
			} = main_core.Tag.render`
			<div class="vibecode-app-api-activity__field" data-testid="vibecode-app-api-activity-token">
				<div
					ref="tokenInfoNode"
					class="vibecode-app-api-activity__token-info"
					data-testid="vibecode-app-api-activity-token-info"
				></div>
				${tokenField}
				${saveButton}
				<div
					ref="tokenErrorNode"
					class="vibecode-app-api-activity-error"
					data-testid="vibecode-app-api-activity-token-error"
				></div>
				<input ref="apiKeyIdInput" type="hidden" name="ApiKeyId" value="${apiKeyId || ''}">
			</div>
		`;
			this.#tokenInfoNode = tokenInfoNode;
			this.#tokenErrorNode = tokenErrorNode;
			this.#apiKeyIdInput = apiKeyIdInput;
			if (apiKeyId > 0) {
				const isCurrent = this.#startRequest();
				this.#request({
					command: 'tokenInfo',
					apiKeyId
				}).then(info => {
					if (isCurrent()) {
						this.#showTokenInfo(info);
					}
				}).catch(error => {
					if (isCurrent()) {
						this.#tokenErrorNode.textContent = error.message;
					}
				});
			}
			return root;
		}
		#renderMethod(field) {
			this.#methodId = main_core.Type.isStringFilled(field.value) ? field.value : '';
			this.#methodSelect = main_core.Tag.render`
			<select
				name="Method"
				class="bizproc-type-control bizproc-type-control-select"
				onchange="${() => this.#onMethodChange()}"
			></select>
		`;
			return this.#methodSelect;
		}
		#renderInput(field) {
			this.#savedInputFields = field.property.Settings.inputFields;
			this.#inputValues = field.property.Settings.values;
			this.#inputList = main_core.Tag.render`
			<div class="vibecode-app-api-activity__field" data-testid="vibecode-app-api-activity-input"></div>
		`;
			return this.#inputList;
		}
		#renderResult(field) {
			this.#methodSchema = main_core.Type.isPlainObject(field.value) ? field.value : null;
			if (this.#methodSchema && this.#methodId !== '') {
				this.#methods = [{
					id: this.#methodId,
					title: this.#methodId,
					...this.#methodSchema,
					inputFields: this.#savedInputFields,
					responseFields: field.property.Settings.responseFields
				}];
			}
			const {
				root,
				resultList,
				schemaInput
			} = main_core.Tag.render`
			<div>
				<div
					ref="resultList"
					class="vibecode-app-api-activity__field"
					data-testid="vibecode-app-api-activity-result"
				></div>
				<input ref="schemaInput" type="hidden" name="MethodSchema">
			</div>
		`;
			this.#resultList = resultList;
			this.#schemaInput = schemaInput;
			this.#fillMethods();
			return root;
		}
		#onFormChange = event => {
			// The designer switcher announces a change from the root of its field, not from the hidden input inside it.
			if (event.target?.name === WAIT_RESULT || event.target?.querySelector?.(WAIT_RESULT_SELECTOR)) {
				this.#syncTimeoutRow();
				return;
			}
			if (event.target?.name !== 'AppId') {
				return;
			}
			const appId = Number(event.target.value) || 0;
			if (appId > 0 && appId !== this.#appId) {
				this.#appId = appId;
				this.#onAppChange();
			}
		};
		#onAppChange() {
			this.#apiKeyIdInput.value = '';
			this.#showTokenInfo(null);
			this.#resetMethods();
		}
		#resetMethods() {
			this.#methods = [];
			this.#methodId = '';
			this.#fillMethods();
		}
		#saveToken(saveButton) {
			this.#tokenErrorNode.textContent = '';
			saveButton.setWaiting(true);
			const isCurrent = this.#startRequest();
			this.#request({
				command: 'saveToken',
				catalogItemId: this.#appId,
				token: this.#tokenInput.getValue()
			}).then(answer => {
				saveButton.setWaiting(false);
				if (!isCurrent()) {
					return;
				}
				this.#tokenInput.setValue('');
				this.#apiKeyIdInput.value = String(answer.apiKeyId);
				this.#showTokenInfo(answer);
				this.#methods = answer.methods;
				this.#fillMethods();
			}).catch(error => {
				saveButton.setWaiting(false);
				if (!isCurrent()) {
					return;
				}
				this.#tokenErrorNode.textContent = error.message;
				this.#resetMethods();
			});
		}
		#showTokenInfo(info) {
			this.#tokenInfoNode.textContent = info ? main_core.Loc.getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_JS_TOKEN_SAVED', {
				'#LAST_CHARS#': info.lastChars,
				'#USER#': info.savedBy,
				'#DATE#': info.savedAt
			}) : '';
		}
		#fillMethods() {
			const options = [this.#renderOption('', main_core.Loc.getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_JS_METHOD_EMPTY'))];
			this.#methods.forEach(({
				id,
				title
			}) => options.push(this.#renderOption(id, title)));
			main_core.Dom.clean(this.#methodSelect);
			options.forEach(option => main_core.Dom.append(option, this.#methodSelect));
			this.#methodSelect.value = this.#methods.some(({
				id
			}) => id === this.#methodId) ? this.#methodId : '';
			this.#onMethodChange();
		}
		#onMethodChange() {
			if (this.#methodSelect.value !== this.#methodId) {
				this.#inputValues = {};
			}
			this.#methodId = this.#methodSelect.value;
			const method = this.#methods.find(({
				id
			}) => id === this.#methodId);
			this.#methodSchema = method ? {
				parameters: method.parameters,
				response: method.response
			} : null;
			if (this.#methodSchema && main_core.Type.isBoolean(method.idempotent)) {
				this.#methodSchema.idempotent = method.idempotent;
			}
			this.#schemaInput.value = this.#methodSchema ? JSON.stringify(this.#methodSchema) : '';
			this.#fillInput();
			this.#fillResult();
			this.#syncMethodRows();
			this.#substituteTimeout(method);
		}
		#substituteTimeout(method) {
			const timeout = method?.timeoutSeconds;
			const field = this.#form?.querySelector('[name="Timeout"]');
			if (method?.async !== true || !Number.isInteger(timeout) || timeout <= 0 || !field) {
				return;
			}
			const isExpression = main_core.Type.isStringFilled(this.#form.querySelector('[name="Timeout_text"]')?.value);
			const replaceable = [DEFAULT_TIMEOUT, this.#startTimeout, this.#substitutedTimeout].filter(value => value !== null).map(String);
			if (isExpression || !replaceable.includes(field.value)) {
				return;
			}
			this.#substitutedTimeout = Math.max(Math.min(timeout, MAX_ASYNC_TIMEOUT), this.#delayMinLimit);
			field.value = String(this.#substitutedTimeout);
			field.dispatchEvent(new window.Event('change'));
		}
		#fillInput() {
			this.#stopWaitingForNodes();
			main_core.Dom.clean(this.#inputList);
			const fields = this.#methods.find(({
				id
			}) => id === this.#methodId)?.inputFields ?? [];
			if (fields.length === 0) {
				const message = main_core.Loc.getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_JS_INPUT_EMPTY');
				main_core.Dom.append(main_core.Tag.render`<div>${main_core.Text.encode(message)}</div>`, this.#inputList);
				return;
			}
			const controls = BX.Bizproc.FieldType.renderControlCollection(this.#documentType, fields.map(({
				name,
				property
			}) => ({
				controlId: property.FieldName,
				fieldName: property.FieldName,
				property,
				value: this.#inputValues[name] === 0 ? '0' : this.#inputValues[name]
			})), RENDER_MODE);
			fields.forEach(({
				property
			}) => {
				main_core.Dom.append(main_core.Tag.render`
				<div data-testid="vibecode-app-api-activity-input-parameter">
					<div class="vibecode-app-api-activity__caption" data-testid="vibecode-app-api-activity-input-caption">
						${main_core.Text.encode(property.Name)}
					</div>
					<div class="field-row">${controls[property.FieldName]}</div>
				</div>
			`, this.#inputList);
			});
			this.#inputRendered = this.#whenNodesRendered(Object.values(controls));
		}
		#whenNodesRendered(nodes) {
			return new Promise(resolve => {
				const isFilled = node => node.childElementCount > 0 || node.textContent !== ENGINE_PLACEHOLDER_TEXT;
				const handler = () => {
					if (nodes.every(node => isFilled(node))) {
						this.#stopWaitingForNodes();
					}
				};
				this.#stopWaitingForNodes = () => {
					main_core.Event.EventEmitter.unsubscribe(RENDER_FINISHED_EVENT, handler);
					this.#stopWaitingForNodes = () => {};
					resolve();
				};
				main_core.Event.EventEmitter.subscribe(RENDER_FINISHED_EVENT, handler);
			});
		}
		#fillResult() {
			main_core.Dom.clean(this.#resultList);
			const paths = this.#methods.find(({
				id
			}) => id === this.#methodId)?.responseFields ?? [];
			const text = paths.length > 0 ? paths.join(', ') : main_core.Loc.getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_JS_RESULT_EMPTY');
			main_core.Dom.append(main_core.Tag.render`<div>${main_core.Text.encode(text)}</div>`, this.#resultList);
		}
		#showDelayLimits(info) {
			if (!main_core.Type.isStringFilled(info)) {
				return;
			}
			const wrapper = main_core.Tag.render`<div data-testid="vibecode-app-api-activity-delay-limits"></div>`;
			main_core.Dom.adjust(wrapper, {
				html: info
			});
			main_core.Dom.append(wrapper, this.#form.querySelector('#row_Timeout'));
			// The plate markup relies on ui.alerts styles, which the designer page does not always bring.
			main_core.Runtime.loadExtension('ui.alerts').catch(() => {});
		}
		#syncTimeoutRow() {
			const controls = [...this.#form.querySelectorAll(WAIT_RESULT_SELECTOR)];
			const isWaiting = controls.some(control => {
				return control.type === 'checkbox' ? control.checked : control.value === 'Y';
			});
			setRowShown(this.#form.querySelector('#row_Timeout'), isWaiting);
		}
		#syncMethodRows() {
			const isShown = this.#methods.length > 0;
			[this.#methodSelect, this.#inputList, this.#resultList].forEach(control => {
				setRowShown(control?.closest(ROW_SELECTOR), isShown);
			});
		}
		#startRequest() {
			this.#requestSeq++;
			const seq = this.#requestSeq;
			const appId = this.#appId;
			return () => seq === this.#requestSeq && appId === this.#appId;
		}
		#request(params) {
			return main_core.ajax.runAction('bizproc.activity.request', {
				data: {
					documentType: this.#documentType,
					activity: ACTIVITY,
					params: {
						...params,
						form_name: FORM_NAME
					}
				}
			}).then(({
				data
			}) => {
				if (main_core.Type.isStringFilled(data?.error)) {
					throw new Error(data.error);
				}
				return data;
			}, () => {
				throw new Error(main_core.Loc.getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_JS_REQUEST_FAILED'));
			});
		}
		#renderOption(value, title) {
			const option = main_core.Tag.render`<option value="${main_core.Text.encode(value)}"></option>`;
			option.textContent = title;
			return option;
		}
	}
	function setRowShown(row, isShown) {
		if (isShown) {
			main_core.Dom.show(row);
		} else {
			main_core.Dom.hide(row);
		}
	}

	exports.VibecodeconnectorAppApiActivityRenderer = VibecodeconnectorAppApiActivityRenderer;

})(this.window = this.window || {}, BX, BX.UI, BX.UI.System.Input);
//# sourceMappingURL=renderer.js.map
