/* eslint-disable */
(function (exports, main_core) {
	'use strict';

	const TYPE_FIELD = 'type';
	const PUBLIC_TYPE = 'public';
	const PUBLIC_ROW_SELECTOR = ['#row_public_link_expire_date', '#row_public_link_password', '#row_public_link_access_right', '#row_shorten_public_link'].join(', ');
	const HINTED_FIELDS = ['public_link_expire_date', 'public_link_password'];
	class DiskGetLinkActivityRenderer {
		#unbind = () => {};
		afterFormRender(form, activityFields = {}, context) {
			if (main_core.Type.isObject(context) && context.isFieldsFramework === true) {
				this.#renderFramework(form, activityFields, context);
				return;
			}
			const typeSelect = form.querySelector('select[name="type"]');
			if (!typeSelect) {
				return;
			}
			const publicRows = form.querySelectorAll(PUBLIC_ROW_SELECTOR);
			const updateVisibility = () => {
				publicRows.forEach(row => {
					main_core.Dom.style(row, 'display', typeSelect.value === PUBLIC_TYPE ? '' : 'none');
				});
			};
			HINTED_FIELDS.forEach(fieldName => {
				const placeholder = this.#getPlaceholder(activityFields, fieldName);
				const input = form.querySelector(`[name^="${fieldName}"]`);
				if (main_core.Type.isString(placeholder) && input) {
					input.placeholder = placeholder;
				}
			});
			main_core.Event.bind(typeSelect, 'change', updateVisibility);
			updateVisibility();
		}
		destroy() {
			this.#unbind();
		}
		#renderFramework(form, activityFields, context) {
			HINTED_FIELDS.forEach(fieldName => {
				const placeholder = this.#getPlaceholder(activityFields, fieldName);
				if (!main_core.Type.isString(placeholder)) {
					return;
				}
				const isApplied = context.applyFieldProperty(fieldName, {
					Placeholder: placeholder
				});
				if (!isApplied && context.isActive()) {
					const input = form.querySelector(`#row_${fieldName} input[name="${fieldName}"], #row_${fieldName} textarea[name="${fieldName}"]`);
					if (input) {
						input.placeholder = placeholder;
					}
				}
			});
			const updateVisibility = () => {
				if (!context.isActive()) {
					return;
				}
				const isPublic = this.#readFrameworkType(form) === PUBLIC_TYPE;
				form.querySelectorAll(PUBLIC_ROW_SELECTOR).forEach(row => {
					if (isPublic) {
						main_core.Dom.show(row);
					} else {
						main_core.Dom.hide(row);
					}
				});
			};
			main_core.Event.bind(form, 'change', updateVisibility);
			main_core.Event.bind(form, 'input', updateVisibility);
			this.#unbind = () => {
				main_core.Event.unbind(form, 'change', updateVisibility);
				main_core.Event.unbind(form, 'input', updateVisibility);
			};
			updateVisibility();
		}
		#readFrameworkType(form) {
			const expression = main_core.ajax.prepareForm(form).data?.[`${TYPE_FIELD}_text`];
			if (main_core.Type.isString(expression) && expression.trim() !== '') {
				return '';
			}
			const control = form.querySelector([`select[name="${TYPE_FIELD}"]`, `input[type="radio"][name="${TYPE_FIELD}"]:checked`, `input[type="hidden"][name="${TYPE_FIELD}"]`].join(', '));
			return control ? control.value : '';
		}
		#getPlaceholder(activityFields, fieldName) {
			const placeholder = activityFields?.[fieldName]?.property?.Options?.placeholder;
			return main_core.Type.isString(placeholder) ? placeholder : null;
		}
	}

	exports.DiskGetLinkActivityRenderer = DiskGetLinkActivityRenderer;

})(this.window = this.window || {}, BX);
//# sourceMappingURL=renderer.js.map
