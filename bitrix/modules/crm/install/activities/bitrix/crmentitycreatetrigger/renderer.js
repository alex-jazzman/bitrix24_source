/* eslint-disable */
(function (exports, main_core) {
	'use strict';

	class CrmEntityCreateTriggerRenderer {
		#documentType = ['bizproc', 'Bitrix\\Bizproc\\Public\\Entity\\Document\\Workflow', 'WORKFLOW'];
		#form = null;
		#categoryRow = null;
		#categoryCell = null;
		#categoryControlMultiple = null;
		#activityFields = {};
		#isFrameworkCell = false;
		#fieldManager = null;
		#categoryFieldId = null;
		#onDocumentChangeHandler = null;
		#onDocumentDeselectHandler = null;
		constructor() {
			this.#onDocumentChangeHandler = this.#onDocumentChange.bind(this);
			this.#onDocumentDeselectHandler = this.#onDocumentDeselect.bind(this);
		}
		afterFormRender(form, activityFields = {}, context) {
			this.#form = form;
			this.#activityFields = activityFields;
			this.#categoryRow = form.querySelector('#row_categoryId');
			this.#categoryCell = this.#categoryRow?.querySelector('.field-row > div') ?? this.#categoryRow?.querySelector('td:last-child');
			// The fields framework of the new designer leaves no <select> in the cell.
			this.#isFrameworkCell = Boolean(this.#categoryCell) && !this.#categoryCell.querySelector('select');
			this.#rememberCategoryControlMode();
			this.#applyListCategoryOptions(context);
			this.#bindEvents();
			this.#syncCategoryRowVisibility();
			setTimeout(() => this.#syncCategoryRowVisibility());
		}
		#bindEvents() {
			main_core.Event.EventEmitter.subscribe('BX.UI.EntitySelector.Dialog:Item:onSelect', this.#onDocumentChangeHandler);
			main_core.Event.EventEmitter.subscribe('BX.UI.EntitySelector.Dialog:Item:onDeselect', this.#onDocumentDeselectHandler);
		}
		#getCurrentCategorySelect() {
			return this.#categoryCell?.querySelector('select[name="categoryId"], select[name="categoryId[]"]');
		}
		#getCurrentDocumentValue() {
			return this.#form?.querySelector('[name="Document"]')?.value ?? '';
		}
		#resetCategorySelection() {
			const selectElement = this.#getCurrentCategorySelect();
			if (!selectElement) {
				return;
			}
			selectElement.value = '';
			selectElement.selectedIndex = 0;
		}
		#hasCategoryOptions() {
			if (this.#isFrameworkCell) {
				return Object.keys(this.#getCategoryProperty()?.Options ?? {}).length > 0;
			}
			const selectElement = this.#getCurrentCategorySelect();
			if (!selectElement) {
				return false;
			}
			return Array.from(selectElement.options).some(option => option.value !== '');
		}
		#syncCategoryRowVisibility() {
			this.#toggleCategoryRow(this.#hasCategoryOptions() || main_core.Type.isStringFilled(this.#getCurrentDocumentValue()));
		}
		#toggleCategoryRow(isVisible) {
			if (!this.#categoryRow) {
				return;
			}
			if (isVisible) {
				main_core.Dom.show(this.#categoryRow);
			} else {
				main_core.Dom.hide(this.#categoryRow);
			}
		}
		#createCategoryProperty(options) {
			this.#rememberCategoryControlMode();
			return {
				Type: 'select',
				FieldName: 'categoryId',
				Multiple: this.#categoryControlMultiple === true,
				Options: options,
				Required: false,
				AllowSelection: false
			};
		}
		#rememberCategoryControlMode() {
			if (main_core.Type.isBoolean(this.#categoryControlMultiple)) {
				return;
			}
			const select = this.#getCurrentCategorySelect();
			if (!select) {
				return;
			}
			this.#categoryControlMultiple = select.multiple || select.name === 'categoryId[]';
		}
		#renderCategoryControl(options) {
			if (!this.#categoryCell) {
				return;
			}
			const control = BX.Bizproc.FieldType.renderControl(this.#documentType, this.#createCategoryProperty(options), 'categoryId', '');
			main_core.Dom.clean(this.#categoryCell);
			main_core.Dom.append(control, this.#categoryCell);
			this.#resetCategorySelection();
			this.#toggleCategoryRow(Object.keys(options).length > 0 || main_core.Type.isStringFilled(this.#getCurrentDocumentValue()));
		}
		#getCategoryProperty() {
			return this.#activityFields?.categoryId?.property;
		}
		#getFieldManager() {
			if (!this.#fieldManager) {
				const FieldManager = main_core.Reflection.getClass('BX.Bizproc.Fields.FieldManager');
				if (!FieldManager) {
					return null;
				}
				this.#fieldManager = new FieldManager({
					documentType: this.#documentType,
					renderMode: main_core.Reflection.getClass('BX.Bizproc.Fields.RenderMode')?.NewDesigner ?? 'new-designer',
					showLabels: false
				});
			}
			return this.#fieldManager;
		}
		#renderCategoryField(options) {
			const fieldManager = this.#getFieldManager();
			if (!fieldManager) {
				this.#renderCategoryControl(options);
				return;
			}
			if (this.#categoryFieldId) {
				fieldManager.releaseField(this.#categoryFieldId);
			}
			const {
				fieldId,
				node
			} = fieldManager.renderField({
				property: {
					...this.#getCategoryProperty(),
					Options: options
				},
				fieldName: 'categoryId',
				value: null
			});
			this.#categoryFieldId = fieldId;
			main_core.Dom.clean(this.#categoryCell);
			main_core.Dom.append(node, this.#categoryCell);
			this.#toggleCategoryRow(Object.keys(options).length > 0 || main_core.Type.isStringFilled(this.#getCurrentDocumentValue()));
		}

		/**
		 * The funnels of a deal (ids 0, 1, ...) reach the framework as a list of names and are drawn empty, while
		 * the "Document" row of a deal is hidden and never sends them again: they are handed over in the shape
		 * the framework reads, and the saved choice is picked again among them.
		 */
		#applyListCategoryOptions(context) {
			const field = this.#activityFields?.categoryId;
			if (!main_core.Type.isObject(context) || !context.isActive() || !main_core.Type.isArray(field?.property?.Options)) {
				return;
			}

			// An empty list has nothing to apply, while applying it redraws the field and detaches the category cell
			if (field.property.Options.length === 0) {
				return;
			}
			const options = Object.entries(field.property.Options).map(([value, name]) => ({
				value,
				name
			}));
			if (!context.applyFieldProperty('categoryId', {
				Options: options
			})) {
				return;
			}
			const values = (main_core.Type.isArray(field.value) ? field.value : [field.value]).filter(value => !main_core.Type.isNil(value) && value !== '').map(String);
			if (values.length > 0 && context.isActive()) {
				context.writeFieldValue('categoryId', field.property.Multiple === true ? values : values[0]);
			}
		}
		#renderCategory(options) {
			if (this.#isFrameworkCell) {
				this.#renderCategoryField(options);
			} else {
				this.#renderCategoryControl(options);
			}
		}

		/**
		 * The dialog events of `ui.entity-selector` are global: the own event is the one whose dialog
		 * is anchored inside the row of "Document" of this form, so the dialog of "Funnels" is not taken
		 * for a new document.
		 */
		#isOwnDocumentEvent(event) {
			const {
				item
			} = event.getData();
			const targetNode = item?.getDialog?.()?.getTargetNode?.();
			const documentRow = this.#form?.querySelector('#row_Document');
			if (!main_core.Type.isDomNode(documentRow) || !main_core.Type.isDomNode(targetNode)) {
				return false;
			}
			return documentRow.contains(targetNode);
		}
		#onDocumentChange(event) {
			if (!this.#isOwnDocumentEvent(event)) {
				return;
			}
			const {
				item
			} = event.getData();
			const requestData = {
				documentType: this.#documentType,
				activity: 'CrmEntityCreateTrigger',
				params: {
					document: item.id,
					form_name: 'document'
				}
			};
			main_core.ajax.runAction('bizproc.activity.request', {
				// The Nodes editor names its template: the server grants the request by the right on it.
				data: main_core.Reflection.getClass('BX.Bizproc.EditorTemplateContext')?.appendTo(requestData) ?? requestData
			}).then(response => {
				const data = response.data;
				// The funnels keyed 0, 1, ... (a deal) come as a JSON list; the framework takes an object of them.
				if (this.#isFrameworkCell && main_core.Type.isArray(data)) {
					this.#renderCategoryField({
						...data
					});
					return;
				}
				if (!main_core.Type.isPlainObject(data)) {
					return;
				}
				this.#renderCategory(data);
			}).catch(e => console.error(e));
		}
		#onDocumentDeselect(event) {
			if (!this.#isOwnDocumentEvent(event)) {
				return;
			}
			this.#renderCategory({});
		}
		destroy() {
			this.#form = null;
			this.#categoryRow = null;
			this.#categoryCell = null;
			this.#categoryControlMultiple = null;
			this.#activityFields = {};
			this.#fieldManager?.destroy();
			this.#fieldManager = null;
			this.#categoryFieldId = null;
			main_core.Event.EventEmitter.unsubscribe('BX.UI.EntitySelector.Dialog:Item:onSelect', this.#onDocumentChangeHandler);
			main_core.Event.EventEmitter.unsubscribe('BX.UI.EntitySelector.Dialog:Item:onDeselect', this.#onDocumentDeselectHandler);
		}
	}

	exports.CrmEntityCreateTriggerRenderer = CrmEntityCreateTriggerRenderer;

})(this.window = this.window || {}, BX);
//# sourceMappingURL=renderer.js.map
