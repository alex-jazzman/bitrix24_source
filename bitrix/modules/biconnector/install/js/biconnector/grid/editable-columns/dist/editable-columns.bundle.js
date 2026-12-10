/* eslint-disable */
this.BX = this.BX || {};
this.BX.BIConnector = this.BX.BIConnector || {};
(function (exports, main_core, biconnector_errorMessage, ui_notification) {
	'use strict';

	class EditableColumnManager {
		static instances = new Map();
		constructor(gridId, field) {
			this.gridId = gridId;
			this.grid = BX.Main.gridManager.getById(gridId)?.instance;
			this.columnId = field.name;
			this.saveEndpoint = field.saveEndpoint;
			this.onSave = field.onSave;
			this.onValueCheck = field.onValueCheck;
			if (!EditableColumnManager.instances.has(field.name)) {
				EditableColumnManager.instances.set(field.name, this);
			}
		}
		static init(gridId, fields) {
			fields.forEach(field => {
				new EditableColumnManager(gridId, field);
			});
		}
		static editCell(columnId, rowId) {
			const instance = EditableColumnManager.instances.get(columnId);
			if (!instance) {
				return;
			}
			instance.#editCell(rowId);
		}
		#editCell(rowId) {
			const row = this.grid.getRows().getById(rowId);
			if (!row) {
				return;
			}
			main_core.Dom.removeClass(row.getNode(), 'editable-column-edited');
			const cell = row.getCellById(this.columnId);
			let currentValue = row.getEditData()[this.columnId];
			if (!currentValue) {
				currentValue = '';
			}
			const wrapper = cell.querySelector('.editable-column-wrapper');
			if (!wrapper) {
				return;
			}
			const fieldLabel = wrapper.querySelector('.editable-column-pencil')?.dataset.bicFieldLabel ?? '';
			const editor = this.#buildEditor(rowId, currentValue, fieldLabel);
			const preview = wrapper.querySelector('.editable-column-preview');
			if (preview) {
				main_core.Dom.style(preview, {
					display: 'none'
				});
			}
			main_core.Dom.append(editor, wrapper);
			editor.querySelector('input')?.focus();
			const actionsClickHandler = () => {
				main_core.Event.unbind(row.getActionsButton(), 'click', actionsClickHandler);
				this.#cancelEdit(rowId);
			};
			main_core.Event.bind(row.getActionsButton(), 'click', actionsClickHandler);
		}
		#buildEditor(rowId, value, fieldLabel) {
			const input = main_core.Tag.render`<input class="main-grid-editor main-grid-editor-text" type="text">`;
			input.value = value;
			if (main_core.Type.isStringFilled(fieldLabel)) {
				input.setAttribute('aria-label', fieldLabel);
			}
			const applyButton = main_core.Tag.render`
			<button type="button" class="editable-column-apply">
				<i class="ui-icon-set --check" aria-hidden="true"></i>
			</button>
		`;
			applyButton.setAttribute('aria-label', main_core.Loc.getMessage('BICONNECTOR_GRID_EDITABLE_COLUMN_APPLY_ARIA'));
			const cancelButton = main_core.Tag.render`
			<button type="button" class="editable-column-cancel">
				<i class="ui-icon-set --cross-60" aria-hidden="true"></i>
			</button>
		`;
			cancelButton.setAttribute('aria-label', main_core.Loc.getMessage('BICONNECTOR_GRID_EDITABLE_COLUMN_CANCEL_ARIA'));
			const onSave = newValue => {
				main_core.Dom.removeClass(input, 'editable-column-input-danger');
				input.removeAttribute('aria-invalid');
				if (!this.onValueCheck(newValue)) {
					main_core.Dom.addClass(input, 'editable-column-input-danger');
					input.setAttribute('aria-invalid', 'true');
					input.focus();
					return;
				}
				this.#saveValue(rowId, newValue, input);
			};
			const onCancel = () => {
				const restoreFocus = this.#isFocusLost(input.closest('.editable-column-edit'));
				this.#cancelEdit(rowId);
				if (restoreFocus) {
					this.#focusPencil(rowId);
				}
			};
			main_core.Event.bind(applyButton, 'click', event => {
				event.preventDefault();
				onSave(input.value);
			});
			main_core.Event.bind(cancelButton, 'click', event => {
				event.preventDefault();
				onCancel();
			});
			main_core.Event.bind(input, 'keydown', event => {
				// Enter that ends an IME composition belongs to the input method, it does not save the value.
				if (event.isComposing || event.keyCode === 229) {
					return;
				}
				if (event.key === 'Enter') {
					event.preventDefault();
					onSave(input.value);
				} else if (event.key === 'Escape') {
					// The grid and the slider listen to Escape too: the key only closes the editor.
					event.preventDefault();
					event.stopPropagation();
					onCancel();
				}
			});
			return main_core.Tag.render`
			<div class="editable-column-wrapper__item editable-column-edit">
				${input}
				<div class="editable-column-wrapper__buttons-wrapper">
					<div class="editable-column-wrapper__buttons">
						${applyButton}
						${cancelButton}
					</div>
				</div>
			</div>
		`;
		}
		#cancelEdit(rowId) {
			const row = this.grid.getRows().getById(rowId);
			const cell = row.getCellById(this.columnId);
			const wrapper = cell.querySelector('.editable-column-wrapper');
			const editor = wrapper.querySelector('.editable-column-edit');
			const preview = wrapper.querySelector('.editable-column-preview');
			if (editor) {
				editor.remove();
			}
			if (preview) {
				main_core.Dom.style(preview, {
					display: 'flex'
				});
			}
		}
		#getPencil(rowId) {
			const cell = this.grid.getRows().getById(rowId)?.getCellById(this.columnId);
			return cell?.querySelector('.editable-column-wrapper .editable-column-pencil') ?? null;
		}
		#focusPencil(rowId) {
			this.#getPencil(rowId)?.focus({
				preventScroll: true
			});
		}
		#isFocusLost(editor) {
			const active = document.activeElement;
			return !active || active === document.body || !active.isConnected || main_core.Type.isDomNode(editor) && editor.contains(active);
		}
		#updatePencilLabel(rowId, newValue) {
			const pencil = this.#getPencil(rowId);
			const template = pencil?.dataset.bicAriaTemplate;
			if (!main_core.Type.isStringFilled(template)) {
				return;
			}
			const emptyLabel = pencil.dataset.bicAriaEmpty;
			const label = newValue.trim() === '' && main_core.Type.isStringFilled(emptyLabel) ? emptyLabel : template.split('#VALUE#').join(newValue);
			pencil.setAttribute('aria-label', label);
		}
		#saveValue(rowId, newValue, input) {
			main_core.ajax.runAction(this.saveEndpoint, {
				data: {
					id: rowId,
					columnId: this.columnId,
					value: newValue
				}
			}).then(() => {
				this.onSave(rowId, newValue);
				const row = this.grid.getRows().getById(rowId);
				const cell = row.getCellById(this.columnId);
				const wrapper = cell.querySelector('.editable-column-wrapper');
				const content = wrapper.querySelector('.editable-column-content');
				main_core.Dom.addClass(row.getNode(), 'editable-column-edited');
				const rowEditData = row.getEditData();
				rowEditData[this.columnId] = newValue;
				const editableData = this.grid.getParam('EDITABLE_DATA');
				if (main_core.Type.isPlainObject(editableData)) {
					editableData[row.getId()] = rowEditData;
				}
				if (content) {
					content.textContent = newValue;
					main_core.Dom.style(content, {
						display: 'flex'
					});
				}
				this.#updatePencilLabel(rowId, newValue);
				const restoreFocus = this.#isFocusLost(wrapper.querySelector('.editable-column-edit'));
				this.#cancelEdit(rowId);
				if (restoreFocus) {
					this.#focusPencil(rowId);
				}
			}).catch(response => {
				this.#notifyError(response);
				if (input.isConnected && this.#isFocusLost(input.closest('.editable-column-edit'))) {
					input.focus();
				}
			});
		}
		#notifyError(response) {
			ui_notification.Center.notify({
				content: biconnector_errorMessage.resolveErrorHtml(response, main_core.Loc.getMessage('BICONNECTOR_GRID_EDITABLE_COLUMN_SAVE_ERROR'))
			});
		}
	}

	exports.EditableColumnManager = EditableColumnManager;

})(this.BX.BIConnector.Grid = this.BX.BIConnector.Grid || {}, BX, BX.BIConnector, BX.UI.Notification);
//# sourceMappingURL=editable-columns.bundle.js.map
