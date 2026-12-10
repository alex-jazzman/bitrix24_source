/* eslint-disable */
(function (exports, main_core) {
	'use strict';

	const TEMPLATE_ENTITY_ID = 'bizproc-start-workflow-template';
	const EDITOR_TEMPLATE_CONTEXT_CLASS = 'BX.Bizproc.EditorTemplateContext';
	const PARAMETERS_ROW_SELECTOR = '#row_template_parameters';
	const TRIGGER_ROW_SELECTOR = '#row_trigger_name';
	const REQUEST_FORM_NAME = 'start_workflow_map_form';
	const SEARCH_BOX_FORM_ID = 'bizproc-start-workflow-template-search';
	const RENDER_MODE = 'designer';
	const RENDER_FINISHED_EVENT = 'BX.Bizproc.FieldType.onCollectionRenderControlFinished';
	const NODE_SETTINGS_SAVING_EVENT = 'Bizproc.NodeSettings:nodeSettingsSaving';
	const ENGINE_PLACEHOLDER_TEXT = '...';
	class StartWorkflowActivityRenderer {
		#templateInput = main_core.Tag.render`<input type="hidden" name="template_id">`;
		#selector = null;
		#parametersBlock = main_core.Tag.render`<div></div>`;
		#shownParameters = {
			parameters: [],
			controls: {},
			warning: null
		};
		#documentType = [];
		#loadErrorMessage = '';
		#form = null;
		#renderings = [];
		#stopWaitingForNodes = () => {};
		#isDestroyed = false;
		#parametersRequestId = 0;
		#triggerSelect = null;
		#triggerError = main_core.Tag.render`
		<div id="bizproc-start-workflow-trigger-error-${main_core.Text.getRandom()}" role="alert"></div>
	`;
		#triggerControl = main_core.Tag.render`<div></div>`;
		#triggerPlaceholder = '';
		#triggersLoadErrorMessage = '';
		#triggersRequestId = 0;
		#isTriggerRequired = false;
		#isSavedTriggerDropped = false;
		#hasTriggerError = false;
		#triggerRequiredErrorMessage = '';
		getControlRenderers() {
			return {
				StartWorkflowTemplate: field => this.#renderTemplate(field),
				StartWorkflowTrigger: field => this.#renderTrigger(field),
				StartWorkflowParameters: field => this.#renderParameters(field),
				StartWorkflowAccessWarning: field => this.#renderMessage(field.property.Settings.message)
			};
		}
		whenControlsRendered() {
			return Promise.all(this.#renderings).then(() => {});
		}
		afterFormRender(form) {
			this.#form = form;
			this.#drawParametersBlock();
			this.#updateTriggerRow();
			if (this.#isSavedTriggerDropped && this.#triggerSelect) {
				this.#notifyInput(this.#triggerSelect);
			}
		}
		destroy() {
			this.#isDestroyed = true;
			this.#selector?.getDialog()?.destroy();
			this.#stopWaitingForNodes();
			main_core.Event.EventEmitter.unsubscribe(NODE_SETTINGS_SAVING_EVENT, this.#handleSettingsSaving);
		}
		#renderTemplate(field) {
			const templateId = main_core.Text.toInteger(field.value);
			const selectorNode = main_core.Tag.render`<div></div>`;
			this.#templateInput.value = field.value ?? '';
			this.#renderings.push(main_core.Runtime.loadExtension('ui.entity-selector').then(exports => {
				this.#selector = new exports.TagSelector({
					dialogOptions: {
						entities: [{
							id: TEMPLATE_ENTITY_ID,
							options: {
								anyManualTrigger: true
							}
						}],
						multiple: false,
						dropdownMode: true,
						enableSearch: true,
						hideOnSelect: true,
						hideOnDeselect: false,
						clearSearchOnSelect: true,
						showAvatars: false,
						compactView: true,
						height: 300,
						preselectedItems: templateId > 0 ? [[TEMPLATE_ENTITY_ID, templateId]] : [],
						events: {
							'Item:onSelect': this.#handleTemplateSelect,
							'Item:onDeselect': this.#handleTemplateDeselect
						}
					},
					multiple: false,
					tagMaxWidth: 500,
					textBoxWidth: 100
				});
				this.#selector.renderTo(selectorNode);
				main_core.Dom.attr(this.#selector.getTextBox(), 'form', SEARCH_BOX_FORM_ID);
			}).catch(error => {
				console.error('StartWorkflowActivityRenderer: the template selector is not loaded', error);
			}));
			return main_core.Tag.render`<div>${this.#templateInput}${selectorNode}</div>`;
		}
		#handleTemplateSelect = event => {
			const templateId = event.getData().item.getId();
			this.#templateInput.value = String(templateId);
			this.#requestParameters(String(templateId));
			this.#requestTriggers(String(templateId));
			this.#notifyInput(this.#templateInput);
		};
		#handleTemplateDeselect = () => {
			this.#parametersRequestId++;
			this.#templateInput.value = '';
			this.#showParameters([], null);
			this.#clearTriggers();
			this.#notifyInput(this.#templateInput);
		};
		#requestParameters(templateId) {
			this.#showParameters([], null);
			this.#parametersRequestId++;
			const requestId = this.#parametersRequestId;
			const params = {
				template_parameters: templateId,
				document_type: this.#documentType
			};
			this.#runActivityRequest(params).then(({
				data
			}) => {
				if (!this.#isLatestRequest(requestId)) {
					return;
				}
				if (main_core.Type.isPlainObject(data) && main_core.Type.isArray(data.parameters)) {
					this.#showParameters(data.parameters, data.warning ?? null);
				} else {
					this.#showParameters([], this.#loadErrorMessage);
				}
			}).catch(() => {
				if (this.#isLatestRequest(requestId)) {
					this.#showParameters([], this.#loadErrorMessage);
				}
			});
		}
		#isLatestRequest(requestId) {
			return !this.#isDestroyed && requestId === this.#parametersRequestId;
		}
		#runActivityRequest(params) {
			const requestData = {
				documentType: this.#documentType,
				activity: 'StartWorkflowActivity',
				params: {
					form_name: REQUEST_FORM_NAME,
					...params
				}
			};
			const editorTemplateContext = main_core.Reflection.getClass(EDITOR_TEMPLATE_CONTEXT_CLASS);
			return main_core.ajax.runAction('bizproc.activity.request', {
				data: editorTemplateContext?.appendTo(requestData) ?? requestData
			});
		}
		#renderTrigger(field) {
			const {
				Name,
				Settings
			} = field.property;
			this.#triggerPlaceholder = Settings.placeholder ?? '';
			this.#triggersLoadErrorMessage = Settings.loadErrorMessage ?? '';
			this.#triggerRequiredErrorMessage = Settings.requiredErrorMessage ?? '';
			const select = main_core.Tag.render`
			<select class="ui-ctl-element" name="trigger_name" data-testid="bizproc-start-workflow-trigger"></select>
		`;
			this.#triggerSelect = select;
			main_core.Dom.attr(select, 'aria-label', Name || null);
			main_core.Event.bind(select, 'change', () => this.#clearTriggerRequiredError());
			main_core.Event.EventEmitter.subscribe(NODE_SETTINGS_SAVING_EVENT, this.#handleSettingsSaving);
			const savedName = field.value ?? '';
			this.#showTriggers(Settings.triggers ?? [], savedName, '', Settings.isRequired === true);
			this.#isSavedTriggerDropped = savedName !== '' && select.value !== savedName;
			main_core.Dom.append(main_core.Tag.render`
			<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-w100">
				<div class="ui-ctl-after ui-ctl-icon-angle"></div>
				${this.#triggerSelect}
			</div>
		`, this.#triggerControl);
			main_core.Dom.append(this.#triggerError, this.#triggerControl);
			return this.#triggerControl;
		}
		#handleSettingsSaving = event => {
			const select = this.#triggerSelect;
			const {
				formData
			} = event.getData();
			if (this.#isDestroyed || !select?.isConnected || !this.#isTriggerRequired || select.value !== '' || formData?.activated === 'N' || !main_core.Type.isStringFilled(this.#triggerRequiredErrorMessage)) {
				return;
			}
			this.#setTriggerError(this.#triggerRequiredErrorMessage);
			main_core.Dom.attr(select, 'aria-invalid', 'true');
			select.focus();
			throw new Error('StartWorkflowActivity: the trigger of the template is required');
		};
		#clearTriggerRequiredError() {
			if (this.#triggerSelect?.getAttribute('aria-invalid') !== 'true') {
				return;
			}
			main_core.Dom.attr(this.#triggerSelect, 'aria-invalid', null);
			this.#setTriggerError('');
		}
		#setTriggerError(text) {
			this.#hasTriggerError = text !== '';
			main_core.Dom.toggleClass(this.#triggerControl, 'ui-ctl-warning', this.#hasTriggerError);
			main_core.Dom.attr(this.#triggerSelect, 'aria-describedby', this.#hasTriggerError ? this.#triggerError.id : null);
			this.#updateTriggerRow();
			main_core.Dom.clean(this.#triggerError);
			if (this.#hasTriggerError) {
				const message = main_core.Tag.render`<div class="ui-ctl-bottom"></div>`;
				main_core.Dom.adjust(message, {
					text
				});
				main_core.Dom.append(message, this.#triggerError);
			}
		}
		#requestTriggers(templateId) {
			this.#clearTriggers();
			const select = this.#triggerSelect;
			if (!select) {
				return;
			}
			const requestId = this.#triggersRequestId;
			const isLatest = () => !this.#isDestroyed && requestId === this.#triggersRequestId;
			this.#runActivityRequest({
				template_triggers: templateId
			}).then(({
				data
			}) => {
				if (!isLatest()) {
					return;
				}
				if (main_core.Type.isPlainObject(data) && main_core.Type.isArray(data.triggers)) {
					const onlyName = data.triggers.length === 1 ? data.triggers[0].name : '';
					this.#showTriggers(data.triggers, onlyName, '', data.isRequired === true);
					if (select.value !== '') {
						this.#notifyInput(select);
					}
				} else {
					this.#showTriggers([], '', this.#triggersLoadErrorMessage);
				}
			}).catch(() => {
				if (isLatest()) {
					this.#showTriggers([], '', this.#triggersLoadErrorMessage);
				}
			});
		}
		#clearTriggers() {
			this.#triggersRequestId++;
			this.#showTriggers([], '');
		}
		#showTriggers(triggers, value, error = '', isRequired = false) {
			const select = this.#triggerSelect;
			if (!select) {
				return;
			}
			main_core.Dom.clean(select);
			main_core.Dom.append(renderOption('', this.#triggerPlaceholder), select);
			triggers.forEach(({
				name,
				title
			}) => main_core.Dom.append(renderOption(name, title), select));
			select.value = triggers.some(({
				name
			}) => name === value) ? value : '';
			this.#isTriggerRequired = isRequired;
			main_core.Dom.attr(select, 'aria-invalid', null);
			main_core.Dom.attr(select, 'aria-required', isRequired ? 'true' : null);
			this.#setTriggerError(error);
		}
		#updateTriggerRow() {
			const row = this.#form?.querySelector(TRIGGER_ROW_SELECTOR);
			if (!row || !this.#triggerSelect) {
				return;
			}
			if (this.#triggerSelect.options.length > 1 || this.#hasTriggerError) {
				main_core.Dom.show(row);
			} else {
				main_core.Dom.hide(row);
			}
			const caption = row.querySelector(':scope > .field-row')?.previousElementSibling;
			if (caption instanceof HTMLElement) {
				main_core.Dom.toggleClass(caption, '--required', this.#isTriggerRequired);
			}
		}
		#renderParameters(field) {
			const {
				documentType,
				parameters,
				warning,
				loadErrorMessage
			} = field.property.Settings;
			this.#documentType = documentType;
			this.#loadErrorMessage = loadErrorMessage;
			this.#renderings.push(this.#showParameters(parameters, warning));
			return this.#parametersBlock;
		}
		#showParameters(parameters, warning) {
			this.#stopWaitingForNodes();
			const isOfForm = parameter => parameter.documentType.length === this.#documentType.length && parameter.documentType.every((part, index) => part === this.#documentType[index]);
			const templateParameters = parameters.filter(parameter => !isOfForm(parameter));
			const controls = {
				...renderControls(parameters.filter(parameter => isOfForm(parameter)), this.#documentType),
				...renderControls(templateParameters, templateParameters[0]?.documentType)
			};
			this.#shownParameters = {
				parameters,
				controls,
				warning
			};
			this.#drawParametersBlock();
			this.#notifyInput(this.#parametersBlock);
			return this.#whenNodesRendered(Object.values(controls));
		}
		#drawParametersBlock() {
			const {
				parameters,
				controls,
				warning
			} = this.#shownParameters;
			const block = this.#parametersBlock;
			main_core.Dom.clean(block);
			if (main_core.Type.isStringFilled(warning)) {
				main_core.Dom.append(this.#renderMessage(warning), block);
			}
			const captionSample = this.#findCaptionSample();
			parameters.forEach(({
				property
			}) => {
				main_core.Dom.append(this.#renderParameterRow(property, controls[property.FieldName], captionSample), block);
			});
			this.#updateParametersRow();
		}
		#findCaptionSample() {
			const fieldRow = this.#form?.querySelector(PARAMETERS_ROW_SELECTOR)?.querySelector(':scope > .field-row');
			return fieldRow?.previousElementSibling ?? null;
		}
		#renderParameterRow(property, control, captionSample) {
			const isRequired = property.Required === true;
			const caption = main_core.Tag.render`<div data-testid="bizproc-start-workflow-parameter-name"></div>`;
			if (!captionSample) {
				main_core.Dom.adjust(caption, {
					text: isRequired ? `${property.Name} *` : property.Name
				});
				return main_core.Tag.render`<div>${caption}${control}</div>`;
			}
			const classes = [...captionSample.classList].filter(name => !name.startsWith('--'));
			main_core.Dom.addClass(caption, isRequired ? [...classes, '--required'] : classes);
			main_core.Dom.adjust(caption, {
				text: property.Name
			});
			return main_core.Tag.render`<div>${caption}<div class="field-row">${control}</div></div>`;
		}
		#renderMessage(text) {
			const message = main_core.Tag.render`<div></div>`;
			main_core.Dom.adjust(message, {
				text
			});
			return message;
		}
		#whenNodesRendered(nodes) {
			if (nodes.length === 0) {
				return Promise.resolve();
			}
			return new Promise(resolve => {
				const handler = () => {
					if (nodes.every(node => node.childElementCount > 0 || node.textContent !== ENGINE_PLACEHOLDER_TEXT)) {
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
		#updateParametersRow() {
			const row = this.#form?.querySelector(PARAMETERS_ROW_SELECTOR);
			if (!row) {
				return;
			}
			if (this.#parametersBlock.childElementCount > 0) {
				main_core.Dom.show(row);
			} else {
				main_core.Dom.hide(row);
			}
		}
		#notifyInput(node) {
			node.dispatchEvent(new window.Event('input', {
				bubbles: true
			}));
		}
	}
	function renderOption(value, text) {
		return main_core.Tag.render`<option value="${main_core.Text.encode(value)}">${main_core.Text.encode(text ?? '')}</option>`;
	}
	function renderControls(parameters, documentType) {
		if (parameters.length === 0) {
			return {};
		}
		return BX.Bizproc.FieldType.renderControlCollection(documentType, parameters.map(({
			property,
			value
		}) => ({
			controlId: property.FieldName,
			fieldName: property.FieldName,
			property,
			value: value === 0 ? '0' : value
		})), RENDER_MODE);
	}

	exports.StartWorkflowActivityRenderer = StartWorkflowActivityRenderer;

})(this.window = this.window || {}, BX);
//# sourceMappingURL=renderer.js.map
