/* eslint-disable */
(function (exports, main_core) {
	'use strict';

	const DEPENDENT_ROWS = {
		result_type: {
			1: 'result_user',
			2: 'result_item'
		},
		access_type: {
			3: 'allowed_users'
		}
	};
	const FRAMEWORK_CONTROL_SELECTOR = '.bizproc-fields-control-wrap';
	class FixResultActivityRenderer {
		#form = null;
		#types = {};
		afterFormRender(form) {
			this.#form = form;
			this.#types = this.#readTypes();
			this.#updateVisibility();
			main_core.Event.bind(form, 'change', this.#handleChange);
		}
		destroy() {
			if (!this.#form) {
				return;
			}
			main_core.Event.unbind(this.#form, 'change', this.#handleChange);
			const dialog = this.#getResultItemDialog();
			const selectorNode = dialog?.getTagSelector()?.getOuterContainer();
			if (dialog && selectorNode && this.#form.contains(selectorNode)) {
				dialog.destroy();
			}
		}
		#handleChange = () => {
			const previousTypes = this.#types;
			this.#types = this.#readTypes();
			Object.entries(DEPENDENT_ROWS).forEach(([typeFieldName, rows]) => {
				const previousRow = rows[previousTypes[typeFieldName]];
				if (previousRow && this.#types[typeFieldName] !== previousTypes[typeFieldName]) {
					this.#clearRow(this.#getRow(previousRow));
				}
			});
			this.#updateVisibility();
		};
		#readTypes() {
			const data = main_core.ajax.prepareForm(this.#form).data;
			return Object.fromEntries(Object.keys(DEPENDENT_ROWS).map(typeFieldName => [typeFieldName, String(data[typeFieldName] ?? '')]));
		}
		#updateVisibility() {
			Object.entries(DEPENDENT_ROWS).forEach(([typeFieldName, rows]) => {
				Object.entries(rows).forEach(([typeValue, fieldName]) => {
					const row = this.#getRow(fieldName);
					if (row) {
						main_core.Dom.style(row, 'display', this.#types[typeFieldName] === typeValue ? '' : 'none');
					}
				});
			});
		}
		#clearRow(row) {
			if (!row || row.querySelector(FRAMEWORK_CONTROL_SELECTOR)) {
				return;
			}
			if (row === this.#getRow('result_item')) {
				this.#getResultItemDialog()?.deselectAll();
			}
			for (const control of row.querySelectorAll('input[name], textarea[name], select[name]')) {
				control.value = '';
				this.#notifyInput(control);
			}
		}
		#notifyInput(control) {
			control.dispatchEvent(new window.Event('input', {
				bubbles: true
			}));
		}
		#getResultItemDialog() {
			const dialogClass = main_core.Reflection.getClass('BX.UI.EntitySelector.Dialog');
			return dialogClass?.getById('entityselector_result_item') ?? null;
		}
		#getRow(fieldName) {
			return this.#form?.querySelector(`#row_${fieldName}`) ?? null;
		}
	}

	exports.FixResultActivityRenderer = FixResultActivityRenderer;

})(this.window = this.window || {}, BX);
//# sourceMappingURL=renderer.js.map
