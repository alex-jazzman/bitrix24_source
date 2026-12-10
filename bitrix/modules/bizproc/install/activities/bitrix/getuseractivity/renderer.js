/* eslint-disable */
(function (exports, main_core) {
	'use strict';

	const BOSS_TYPE = 'boss';
	class GetUserActivityRenderer {
		#unbind = () => {};
		afterFormRender(form, activityFields = {}) {
			const usersProperty = activityFields.user_parameter?.property ?? {};
			const applyType = () => {
				this.#applyType(form, usersProperty);
			};
			main_core.Event.bind(form, 'change', applyType);
			main_core.Event.bind(form, 'input', applyType);
			this.#unbind = () => {
				main_core.Event.unbind(form, 'change', applyType);
				main_core.Event.unbind(form, 'input', applyType);
			};
			applyType();
		}
		destroy() {
			this.#unbind();
		}
		#applyType(form, usersProperty) {
			const typeControl = form.querySelector(['select[name="user_type"]', 'input[type="hidden"][name="user_type"]:not(:disabled)', 'input[name="user_type"]:checked'].join(', '));
			const isBoss = typeControl?.value === BOSS_TYPE;
			const expression = main_core.ajax.prepareForm(form).data.user_type_text;
			const hasExpression = main_core.Type.isString(expression) && expression.trim() !== '';
			const levelRow = form.querySelector('#row_max_level');
			if (levelRow) {
				main_core.Dom.style(levelRow, 'display', isBoss || hasExpression ? null : 'none');
			}
			const caption = form.querySelector(['#row_user_parameter .node-settings-edit-caption > span', '#row_user_parameter [data-role="project-field-caption"] > span'].join(', '));
			const captionText = isBoss ? usersProperty.Settings?.NameForBoss : usersProperty.Name;
			if (caption && main_core.Type.isStringFilled(captionText)) {
				caption.textContent = captionText;
			}
		}
	}

	exports.GetUserActivityRenderer = GetUserActivityRenderer;

})(this.window = this.window || {}, BX);
//# sourceMappingURL=renderer.js.map
