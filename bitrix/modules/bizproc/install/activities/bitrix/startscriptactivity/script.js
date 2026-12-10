/* eslint-disable */
(function (main_core, ui_entitySelector) {
	'use strict';

	const namespace = main_core.Reflection.namespace('BX.Bizproc.Activity');
	class StartScriptActivity {
		#templateNode;
		#templateInput;
		#templateId = null;
		#parametersNode;
		#documentType;
		#formName;
		#isRobot = false;
		constructor(options) {
			if (!main_core.Type.isElementNode(options.templateNode)) {
				throw 'templateNode must be HTML Element';
			}
			this.#templateNode = options.templateNode;
			if (!main_core.Type.isElementNode(options.templateInput)) {
				throw 'templateInput must be HTML Input Element';
			}
			this.#templateInput = options.templateInput;
			if (!main_core.Type.isElementNode(options.parametersNode)) {
				throw 'parametersNode must be HTML Element';
			}
			this.#parametersNode = options.parametersNode;
			const templateId = main_core.Text.toInteger(options.templateId);
			if (templateId > 0) {
				this.#templateId = templateId;
			}
			this.#documentType = main_core.Type.isArrayFilled(options.documentType) ? options.documentType : [];
			this.#formName = main_core.Type.isStringFilled(options.formName) ? options.formName : '';
			this.#isRobot = main_core.Type.isBoolean(options.isRobot) ? options.isRobot : false;
		}
		init() {
			this.#initTemplateSelector();
		}
		#initTemplateSelector() {
			const preselectedItems = [];
			if (this.#templateId) {
				preselectedItems.push(['bizproc-script-template', this.#templateId]);
			}
			const selector = new ui_entitySelector.TagSelector({
				dialogOptions: {
					entities: [{
						id: 'bizproc-script-template'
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
					preselectedItems: preselectedItems,
					events: {
						'Item:onSelect': event => {
							const {
								item: selectedItem
							} = event.getData();
							this.#renderTemplateParameters(selectedItem.getId());
							this.#templateInput.value = selectedItem.getId();
						},
						'Item:onDeselect': () => {
							this.#renderTemplateParameters(-1);
							this.#templateInput.value = '';
						}
					}
				},
				multiple: false,
				tagMaxWidth: 500
			});
			selector.renderTo(this.#templateNode);
		}
		#renderTemplateParameters(templateId) {
			this.#parametersNode.innerHTML = '';
			templateId = main_core.Text.toInteger(templateId);
			if (templateId <= 0) {
				return;
			}
			const data = {
				documentType: this.#documentType,
				activity: 'StartScriptActivity',
				params: {
					template_id: templateId,
					form_name: this.#formName,
					document_type: this.#documentType
				}
			};
			main_core.ajax.runAction('bizproc.activity.request', {
				data: main_core.Reflection.getClass('BX.Bizproc.EditorTemplateContext')?.appendTo(data) ?? data
			}).then(response => {
				this.#parametersNode.innerHTML = response.data;
			});
		}
	}
	namespace.StartScriptActivity = StartScriptActivity;

})(BX, BX.UI.EntitySelector);
//# sourceMappingURL=script.js.map
