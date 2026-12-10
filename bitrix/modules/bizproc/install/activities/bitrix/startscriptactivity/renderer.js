/* eslint-disable */
(function (exports, main_core) {
	'use strict';

	const SCRIPT_TEMPLATE_ENTITY = 'bizproc-script-template';
	const ENGINE_RENDER_FINISHED_EVENT = 'BX.Bizproc.FieldType.onCollectionRenderControlFinished';
	const ENGINE_PLACEHOLDER_TEXT = '...';
	const NO_TEMPLATE = '';
	class StartScriptActivityRenderer {
		#documentType = [];
		#templateInput = main_core.Tag.render`<input type="hidden" name="template_id">`;
		#selector = null;
		#parametersNode = main_core.Tag.render`<div class="bizproc-startscript-parameters"></div>`;
		#parametersRow = null;
		#hasParameters = false;
		#lastRequestId = 0;
		#isDestroyed = false;
		#renderings = [];
		#engineHandlers = new Set();
		getControlRenderers() {
			return {
				StartScriptTemplate: field => this.#renderTemplate(field),
				StartScriptParameters: field => this.#renderParameters(field)
			};
		}
		whenControlsRendered() {
			return Promise.all(this.#renderings).then(() => {});
		}
		afterFormRender(form) {
			this.#parametersRow = form.querySelector('#row_template_parameters');
			this.#updateParametersRow();
		}
		destroy() {
			this.#isDestroyed = true;
			this.#selector?.getDialog()?.destroy();
			this.#engineHandlers.forEach(handler => main_core.Event.EventEmitter.unsubscribe(ENGINE_RENDER_FINISHED_EVENT, handler));
			this.#engineHandlers.clear();
		}
		#renderTemplate(field) {
			const templateId = main_core.Text.toInteger(field.value);
			this.#documentType = field.property.Settings?.documentType ?? [];
			this.#templateInput.value = templateId > 0 ? String(templateId) : NO_TEMPLATE;
			const container = main_core.Tag.render`<div>${this.#templateInput}</div>`;
			this.#renderings.push(main_core.Runtime.loadExtension('ui.entity-selector').then(exports => {
				if (!this.#isDestroyed) {
					this.#renderSelector(exports.TagSelector, container, templateId);
				}
			}).catch(error => {
				console.error('StartScriptActivityRenderer: the script selector is not loaded', error);
			}));
			return container;
		}
		#renderSelector(TagSelectorClass, container, templateId) {
			const dialogOptions = {
				entities: [{
					id: SCRIPT_TEMPLATE_ENTITY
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
				preselectedItems: templateId > 0 ? [[SCRIPT_TEMPLATE_ENTITY, templateId]] : [],
				events: {
					'Item:onSelect': event => this.#changeTemplate(String(event.getData().item.getId())),
					'Item:onDeselect': () => this.#changeTemplate(NO_TEMPLATE)
				}
			};
			this.#selector = new TagSelectorClass({
				dialogOptions: dialogOptions,
				multiple: false,
				tagMaxWidth: 500
			});
			this.#selector.renderTo(container);
		}
		#renderParameters(field) {
			this.#renderings.push(this.#showParameters(StartScriptActivityRenderer.#toDescription(field.property.Settings)));
			return this.#parametersNode;
		}
		#changeTemplate(templateId) {
			this.#templateInput.value = templateId;
			StartScriptActivityRenderer.#notifyInput(this.#templateInput);
			this.#lastRequestId++;
			const requestId = this.#lastRequestId;
			this.#redrawParameters(StartScriptActivityRenderer.#toDescription(null));
			if (templateId === NO_TEMPLATE) {
				return;
			}
			const data = {
				documentType: this.#documentType,
				activity: 'StartScriptActivity',
				params: {
					template_id: templateId,
					form_name: 'sfa_form',
					document_type: this.#documentType,
					map_form: 'Y'
				}
			};
			const editorTemplateContext = main_core.Reflection.getClass('BX.Bizproc.EditorTemplateContext');
			main_core.ajax.runAction('bizproc.activity.request', {
				data: editorTemplateContext?.appendTo(data) ?? data
			}).then(response => {
				const isCurrent = requestId === this.#lastRequestId && templateId === this.#templateInput.value;
				if (isCurrent && !this.#isDestroyed) {
					this.#redrawParameters(StartScriptActivityRenderer.#toDescription(response.data));
				}
			})
			.catch(() => {});
		}
		#redrawParameters(description) {
			void this.#showParameters(description);
			StartScriptActivityRenderer.#notifyInput(this.#parametersNode);
		}
		#showParameters(description) {
			main_core.Dom.clean(this.#parametersNode);
			this.#hasParameters = description.fields.length > 0 || main_core.Type.isStringFilled(description.hiddenMessage);
			this.#updateParametersRow();
			if (main_core.Type.isStringFilled(description.hiddenMessage)) {
				main_core.Dom.append(main_core.Tag.render`<div class="bizproc-startscript-parameters__message">${main_core.Text.encode(description.hiddenMessage)}</div>`, this.#parametersNode);
				return Promise.resolve();
			}
			return this.#renderFields(description.fields);
		}
		#renderFields(fields) {
			const cells = new Map();
			const groups = new Map();
			fields.forEach(field => {
				const cell = main_core.Tag.render`<div class="bizproc-startscript-parameters__control"></div>`;
				cells.set(field.fieldName, cell);
				main_core.Dom.append(StartScriptActivityRenderer.#renderFieldRow(field, cell), this.#parametersNode);
				const groupKey = JSON.stringify(field.documentType);
				let group = groups.get(groupKey);
				if (!group) {
					group = {
						documentType: field.documentType,
						items: []
					};
					groups.set(groupKey, group);
				}
				group.items.push({
					controlId: field.fieldName,
					fieldName: field.fieldName,
					value: StartScriptActivityRenderer.#toEngineValue(field.value),
					property: field.property
				});
			});
			const nodes = [...groups.values()].flatMap(group => {
				const rendered = BX.Bizproc.FieldType.renderControlCollection(group.documentType, group.items, 'designer');
				return group.items.map(item => {
					const node = rendered[item.controlId];
					const cell = cells.get(item.controlId);
					if (node && cell) {
						main_core.Dom.append(node, cell);
					}
					return node;
				}).filter(Boolean);
			});
			return this.#whenEngineRendered(nodes);
		}
		#whenEngineRendered(nodes) {
			const isRendered = () => nodes.every(node => node.childElementCount > 0 || node.textContent !== ENGINE_PLACEHOLDER_TEXT);
			if (isRendered()) {
				return Promise.resolve();
			}
			return new Promise(resolve => {
				const handler = () => {
					if (isRendered()) {
						main_core.Event.EventEmitter.unsubscribe(ENGINE_RENDER_FINISHED_EVENT, handler);
						this.#engineHandlers.delete(handler);
						resolve();
					}
				};
				this.#engineHandlers.add(handler);
				main_core.Event.EventEmitter.subscribe(ENGINE_RENDER_FINISHED_EVENT, handler);
			});
		}
		#updateParametersRow() {
			if (this.#parametersRow) {
				main_core.Dom.style(this.#parametersRow, 'display', this.#hasParameters ? '' : 'none');
			}
		}
		static #renderFieldRow(field, cell) {
			const requiredMark = main_core.Text.toBoolean(field.property.Required) ? main_core.Tag.render`<span class="bizproc-startscript-parameters__required">*</span>` : '';
			return main_core.Tag.render`
			<div class="bizproc-startscript-parameters__field">
				<div class="bizproc-startscript-parameters__label">${main_core.Text.encode(field.property.Name ?? '')}${requiredMark}</div>
				${cell}
			</div>
		`;
		}
		static #toDescription(data) {
			if (!main_core.Type.isPlainObject(data) || !main_core.Type.isArray(data.fields)) {
				return {
					hiddenMessage: null,
					fields: []
				};
			}
			return {
				hiddenMessage: main_core.Type.isStringFilled(data.hiddenMessage) ? data.hiddenMessage : null,
				fields: data.fields
			};
		}
		static #toEngineValue(value) {
			if (main_core.Type.isNil(value)) {
				return '';
			}
			return main_core.Type.isObject(value) ? value : String(value);
		}
		static #notifyInput(node) {
			node.dispatchEvent(new window.Event('input', {
				bubbles: true
			}));
		}
	}

	exports.StartScriptActivityRenderer = StartScriptActivityRenderer;

})(this.window = this.window || {}, BX);
//# sourceMappingURL=renderer.js.map
