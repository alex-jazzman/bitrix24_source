/* eslint-disable */
(function (exports, main_core, main_core_events) {
	'use strict';

	const DELETE_MODE_FIELD = 'delete_mode';

	/**
	 * The "filter by fields" control is a standard `conditiongroup` field now: it renders
	 * itself server-side and mounts via the field pipeline (self-bootstrap → initControl →
	 * decorateConditionGroupField). This renderer keeps only the activity-specific wiring
	 * around it — the delete-mode dependency, per-storage dynamic fields (API-02 setFields)
	 * and the value selector (API-02 setValueSelector). No robot global context anymore.
	 */
	class DeleteDataStorageActivityRenderer {
		#form = null;
		#settings = {};
		#currentStorageId = '';
		#deleteModeState = {
			value: '',
			expression: ''
		};
		#onFormChangeHandler;
		#dialog = null;
		#filterFieldRow = null;
		#conditionGroupControl = null;
		#filterFieldsMap = new Map();
		#storageBlocks = [];
		#visibilityController = null;
		#hasActiveVisibility = false;
		#context = null;
		constructor() {
			this.#onFormChangeHandler = this.#onFormChange.bind(this);
		}
		async afterFormRender(form, activityFields = {}, context) {
			this.#context = main_core.Type.isObject(context) ? context : null;
			this.#form = form;
			const fields = main_core.Type.isPlainObject(activityFields) ? Object.values(activityFields) : [];
			const field = main_core.Type.isPlainObject(activityFields) ? activityFields.filter_fields : null;
			this.#hasActiveVisibility = field?.meta?.visibilityActive === true && Object.hasOwn(field.property ?? {}, 'Visibility');
			this.#settings = field && main_core.Type.isPlainObject(field.property?.Settings) ? field.property.Settings : {};
			const {
				StorageSelector,
				mapStorageBlocksToFilterFields,
				resolveCurrentStorageId
			} = await main_core.Runtime.loadExtension('bizproc.storage-selector');
			const {
				decorateConditionGroupField
			} = await main_core.Runtime.loadExtension('bizproc.condition');
			if (this.#isStale()) {
				return;
			}
			this.#currentStorageId = resolveCurrentStorageId(this.#form);
			this.#deleteModeState = this.#readDeleteModeState();

			// The control is mounted by the field pipeline; decorate again is idempotent and
			// returns the same instance, which also covers a mount/afterFormRender race.
			this.#filterFieldRow = this.#form.querySelector('#row_filter_fields');
			const controlNode = this.#form.querySelector('[data-role="bp-condition-group"]');
			this.#conditionGroupControl = controlNode ? decorateConditionGroupField(controlNode) : null;
			if (this.#hasActiveVisibility) {
				await this.#loadVisibilityController(form, fields);
				if (this.#isStale()) {
					this.#visibilityController?.destroy();
					this.#visibilityController = null;
					return;
				}
			}
			if (this.#conditionGroupControl && main_core.Type.isFunction(window.BPAShowSelector)) {
				this.#conditionGroupControl.setValueSelector(targetInputId => window.BPAShowSelector(targetInputId, 'string', ''));
			}

			// Full per-storage field map arrives via the activity-private Settings channel;
			// canvas storage nodes augment it once the blocks are ready.
			this.#filterFieldsMap = new Map(Object.entries(main_core.Type.isPlainObject(this.#settings.filterFieldsMap) ? this.#settings.filterFieldsMap : {}).map(([storageId, fieldsMap]) => [String(storageId), fieldsMap]));
			main_core_events.EventEmitter.subscribeOnce('BX.Bizproc.CommonNodeSettings:onBlocksReady', event => {
				if (this.#isStale()) {
					return;
				}
				const {
					blocks
				} = event.getData();
				this.#storageBlocks = (blocks || []).filter(block => block.activity?.Type === 'CreateStorageNode');
				this.#filterFieldsMap = mapStorageBlocksToFilterFields(this.#storageBlocks, this.#filterFieldsMap);
				this.#applyFields();
			});
			this.#initStorageSelector(StorageSelector);

			// The fields of bizproc.fields sound their change from their root and without a name.
			main_core.Event.bind(this.#form, 'change', this.#onFormChangeHandler);
			main_core.Event.bind(this.#form, 'input', this.#onFormChangeHandler);
			this.#applyFields();
			this.#render();
		}
		async #loadVisibilityController(form, fields) {
			try {
				const {
					VisibilityController
				} = await main_core.Runtime.loadExtension('bizproc.feature.settings-visibility');
				this.#visibilityController = new VisibilityController({
					form,
					activityFields: fields,
					getCurrentValue: (propertyKey, fieldName) => this.#getVisibilityValue(propertyKey, fieldName),
					resolveElement: settingKey => {
						return settingKey === 'DynamicFilterFields' ? this.#filterFieldRow : null;
					}
				});
			} catch {
				this.#visibilityController = null;
			}
		}
		#initStorageSelector(StorageSelector) {
			this.#dialog = new StorageSelector({
				dialogId: 'entityselector_storage_id',
				onStateChange: this.#onStorageStateChange.bind(this),
				initialValue: this.#currentStorageId,
				storageCodeInput: this.#form?.querySelector('[name="storage_code"]')
			});
			this.#dialog.init();
		}
		#onStorageStateChange(newStorageId) {
			if (this.#isStale()) {
				return;
			}
			if (this.#currentStorageId !== String(newStorageId)) {
				this.#currentStorageId = String(newStorageId);
				// Conditions built for the previous storage reference its fields; those fields are
				// invalid for the new storage (backend drops them and the activity errors out), so
				// reset the group before feeding the new field set.
				if (this.#conditionGroupControl && main_core.Type.isFunction(this.#conditionGroupControl.clear)) {
					this.#conditionGroupControl.clear();
				}
				this.#applyFields();
			}
			this.#render();
		}
		#onFormChange() {
			if (this.#isStale()) {
				return;
			}
			const state = this.#readDeleteModeState();
			const previous = this.#deleteModeState;
			if (previous.value === state.value && previous.expression === state.expression) {
				return;
			}
			this.#deleteModeState = state;
			this.#render();
		}
		#readDeleteModeState() {
			if (!this.#context) {
				return {
					value: this.#form?.delete_mode?.value || '',
					expression: ''
				};
			}
			const value = this.#readValue(DELETE_MODE_FIELD);
			return {
				value: main_core.Type.isString(value) ? value : '',
				expression: this.#readExpression(DELETE_MODE_FIELD)
			};
		}
		#isExpressionMode() {
			return this.#deleteModeState.expression.trim() !== '';
		}
		#isStale() {
			return this.#context !== null && !this.#context.isActive();
		}
		#applyFields() {
			if (!this.#conditionGroupControl) {
				return;
			}

			// Editors that call afterFormRender without activityFields (edit-base-settings,
			// edit-extended-action) leave the per-storage map empty. When there is no entry for
			// the current storage, keep the server-rendered fields (DTO-01) instead of wiping them
			// with an empty set. An explicit map entry (even an empty one) is still applied.
			if (!this.#filterFieldsMap.has(this.#currentStorageId)) {
				return;
			}
			const storageFields = this.#filterFieldsMap.get(this.#currentStorageId) || {};
			this.#conditionGroupControl.setFields(Object.values(storageFields));
		}
		#render() {
			if (this.#hasActiveVisibility) {
				this.#visibilityController?.refresh();
				// The mode of an expression is unknown to the declaration: the filter stays at hand.
				if (this.#filterFieldRow && this.#currentStorageId && this.#isExpressionMode()) {
					// The controller hides the row by its style.
					main_core.Dom.style(this.#filterFieldRow, 'display', '');
					main_core.Dom.show(this.#filterFieldRow);
				}
				return;
			}
			if (!this.#filterFieldRow) {
				return;
			}
			const isFilterMode = this.#deleteModeState.value === 'multiple' || this.#isExpressionMode();
			if (this.#currentStorageId && isFilterMode) {
				main_core.Dom.show(this.#filterFieldRow);
			} else {
				main_core.Dom.hide(this.#filterFieldRow);
			}
		}
		destroy() {
			this.#visibilityController?.destroy();
			this.#visibilityController = null;
			if (this.#form) {
				main_core.Event.unbind(this.#form, 'change', this.#onFormChangeHandler);
				main_core.Event.unbind(this.#form, 'input', this.#onFormChangeHandler);
			}
			if (this.#dialog) {
				this.#dialog.destroy();
				this.#dialog = null;
			}
			if (this.#conditionGroupControl && main_core.Type.isFunction(this.#conditionGroupControl.destroy)) {
				this.#conditionGroupControl.destroy();
				this.#conditionGroupControl = null;
			}
		}
		#getVisibilityValue(propertyKey, fieldName) {
			if (propertyKey === 'StorageId') {
				return /^\d+$/.test(this.#currentStorageId) ? this.#currentStorageId : this.#form?.querySelector('input[name="storage_id"]')?.value;
			}
			if (propertyKey === 'DeleteMode') {
				if (!this.#context) {
					return this.#form?.delete_mode?.value;
				}
				const expression = this.#readExpression(DELETE_MODE_FIELD);
				if (expression.trim() !== '') {
					// The value of an expression is unknown at setup: the declaration keeps the filter as it is.
					return expression;
				}
				return this.#readValue(DELETE_MODE_FIELD) ?? undefined;
			}
			const control = this.#form?.elements.namedItem(fieldName);
			return control && 'value' in control ? control.value : undefined;
		}

		/**
		 * The value of a field by its name in both markups: a native select, the checked option of
		 * a framework list, otherwise the named input (the hidden input of a framework dropdown).
		 */
		#readValue(name) {
			const form = this.#form;
			if (!form) {
				return null;
			}
			const escaped = CSS.escape(name);
			const select = form.querySelector(`select[name="${escaped}"]`);
			if (select) {
				return select.value;
			}
			const inputs = [...form.querySelectorAll(`input[name="${escaped}"]`)];
			if (inputs.length === 0) {
				return null;
			}
			const values = inputs.filter(input => !['radio', 'checkbox'].includes(input.type) || input.checked).map(input => input.value);
			return values[0] ?? '';
		}
		#readExpression(name) {
			if (!this.#form) {
				return '';
			}
			const expression = main_core.ajax.prepareForm(this.#form).data?.[`${name}_text`];
			return main_core.Type.isString(expression) ? expression : '';
		}
	}

	exports.DeleteDataStorageActivityRenderer = DeleteDataStorageActivityRenderer;

})(this.window = this.window || {}, BX, BX.Event);
//# sourceMappingURL=renderer.js.map
