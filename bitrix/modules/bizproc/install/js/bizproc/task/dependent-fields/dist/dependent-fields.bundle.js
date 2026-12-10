/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizproc = this.BX.Bizproc || {};
(function (exports, main_core) {
	'use strict';

	function filledValues(values) {
		return values.filter(value => main_core.Type.isStringFilled(value));
	}
	function phrase(messageId, replacements = null) {
		return main_core.Loc.getMessage(messageId, replacements) ?? '';
	}
	function allowedOptionIds(rule, parentValues) {
		const allowed = [];
		filledValues(parentValues).forEach(parentValue => {
			const optionIds = Object.hasOwn(rule.map, parentValue) ? rule.map[parentValue] : [];
			optionIds.forEach(optionId => {
				if (!allowed.includes(optionId)) {
					allowed.push(optionId);
				}
			});
		});
		return allowed;
	}
	function resolveDependencyState(rule, parentValues, currentValues, parentTitle) {
		if (filledValues(parentValues).length === 0) {
			return {
				status: 'blocked',
				optionIds: [],
				values: [],
				message: phrase('BIZPROC_TASK_DEPENDENT_FIELDS_WAIT_PARENT', {
					'#FIELD#': parentTitle
				})
			};
		}
		const optionIds = allowedOptionIds(rule, parentValues);
		if (optionIds.length === 0) {
			return {
				status: 'empty',
				optionIds,
				values: [],
				message: phrase('BIZPROC_TASK_DEPENDENT_FIELDS_EMPTY')
			};
		}
		return {
			status: 'ready',
			optionIds,
			values: filledValues(currentValues).filter(value => optionIds.includes(value)),
			message: ''
		};
	}

	const STATE_NODE_SELECTOR = '[data-role="dependent-fields-state"]';
	const STATE_NODE_CLASS = 'bizproc-task-dependent-fields__state';
	class DependentSelectBinding {
		#form;
		#rules;
		#titles;
		#controls = new Map();
		#handler = () => this.apply();
		#listening = false;
		constructor(form, rules, titles) {
			this.#form = form;
			this.#rules = rules;
			this.#titles = titles;
		}
		apply() {
			this.#listen();
			this.#rules.forEach(rule => this.#applyRule(rule));
		}
		destroy() {
			if (this.#listening) {
				main_core.Event.unbind(this.#form, 'change', this.#handler);
				this.#listening = false;
			}
			for (const bound of this.#controls.values()) {
				const control = bound.control;
				this.#restoreOptions(bound);
				control.disabled = bound.disabled;
				this.#showState(control, '');
			}
			this.#controls.clear();
		}
		#listen() {
			if (this.#listening || this.#rules.length === 0) {
				return;
			}
			main_core.Event.bind(this.#form, 'change', this.#handler);
			this.#listening = true;
		}
		#applyRule(rule) {
			const bound = this.#bind(rule.fieldId);
			const parent = this.#findControl(rule.parentFieldId);
			if (!bound || !parent) {
				return;
			}
			const state = resolveDependencyState(rule, selectedValues(parent), selectedValues(bound.control), this.#titles[rule.parentFieldId] ?? '');
			this.#restoreOptions(bound);
			this.#applyState(bound, state);
		}
		#applyState(bound, state) {
			const control = bound.control;
			const options = [...control.options];
			for (const option of options) {
				if (option.value !== '' && !state.optionIds.includes(option.value)) {
					main_core.Dom.remove(option);
					continue;
				}
				option.selected = state.values.includes(option.value);
			}
			if (state.values.length === 0 && !control.multiple) {
				control.selectedIndex = [...control.options].findIndex(option => option.value === '');
			}
			control.disabled = bound.disabled || state.status !== 'ready';
			this.#showState(control, state.message);
		}
		#bind(fieldId) {
			const bound = this.#controls.get(fieldId);
			if (bound) {
				return bound;
			}
			const control = this.#findControl(fieldId);
			if (!control) {
				return null;
			}
			const fresh = {
				control,
				options: [...control.options],
				disabled: control.disabled
			};
			this.#controls.set(fieldId, fresh);
			return fresh;
		}
		#restoreOptions(bound) {
			main_core.Dom.clean(bound.control);
			bound.options.forEach(option => main_core.Dom.append(option, bound.control));
		}
		#findControl(fieldId) {
			return this.#row(fieldId)?.querySelector('select') ?? null;
		}
		#row(fieldId) {
			const spellings = [fieldId, fieldId.replace('[]', ''), `${fieldId}[]`];
			for (const spelling of spellings) {
				const row = this.#form.querySelector(`.ui-form-row[data-cid="${CSS.escape(spelling)}"]`);
				if (row) {
					return row;
				}
			}
			return null;
		}
		#showState(control, message) {
			const holder = control.closest('.ui-form-content') ?? control.parentElement;
			const node = holder?.querySelector(STATE_NODE_SELECTOR);
			if (message === '') {
				main_core.Dom.remove(node);
				return;
			}
			if (node) {
				node.textContent = message;
				return;
			}
			const state = main_core.Tag.render`<div class="${STATE_NODE_CLASS}" data-role="dependent-fields-state" data-testid="bizproc-task-dependent-field-state"></div>`;
			state.textContent = message;
			main_core.Dom.append(state, holder);
		}
	}
	function selectedValues(control) {
		return [...control.selectedOptions].map(option => option.value);
	}

	exports.DependentSelectBinding = DependentSelectBinding;
	exports.STATE_NODE_SELECTOR = STATE_NODE_SELECTOR;
	exports.allowedOptionIds = allowedOptionIds;
	exports.resolveDependencyState = resolveDependencyState;

})(this.BX.Bizproc.Task = this.BX.Bizproc.Task || {}, BX);
//# sourceMappingURL=dependent-fields.bundle.js.map
