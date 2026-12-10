/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizproc = this.BX.Bizproc || {};
(function (exports, main_core) {
	'use strict';

	function isObject(value) {
		return value !== null && main_core.Type.isObject(value) && !Array.isArray(value);
	}
	function hasFields(value, required, optional = []) {
		return required.every(key => Object.hasOwn(value, key)) && Object.keys(value).every(key => required.includes(key) || optional.includes(key));
	}
	function isKey(value) {
		return main_core.Type.isString(value) && value !== '' && !/[./]/.test(value) && !['__proto__', 'constructor', 'prototype'].includes(value);
	}
	function isExpression(value) {
		return value.startsWith('{=') || value.startsWith('{{');
	}
	function normalize(value, input) {
		if (main_core.Type.isString(value) && isExpression(value)) {
			return null;
		}
		if (input.Kind === 'enum') {
			return main_core.Type.isString(value) && input.Allowed.includes(value) ? value : null;
		}
		if (input.Kind === 'string') {
			return main_core.Type.isString(value) ? value : null;
		}
		return normalizeIdentifier(value);
	}
	function normalizeIdentifier(value) {
		if (value === null || value === '') {
			return '';
		}
		if (main_core.Type.isNumber(value)) {
			if (!Number.isSafeInteger(value) || value < 0) {
				return null;
			}
			return String(value).replace(/^0+/, '');
		}
		return main_core.Type.isString(value) && /^\d+$/.test(value) ? value.replace(/^0+/, '') : null;
	}
	function validInput(value) {
		if (!isObject(value) || !hasFields(value, ['Kind', 'FieldName'], ['Default', 'Allowed']) || !['enum', 'id', 'string'].includes(value.Kind) || !main_core.Type.isString(value.FieldName) || value.FieldName === '') {
			return false;
		}
		if (value.Kind === 'enum') {
			if (!Array.isArray(value.Allowed) || value.Allowed.length === 0 || value.Allowed.some(item => !main_core.Type.isString(item) || isExpression(item)) || new Set(value.Allowed).size !== value.Allowed.length) {
				return false;
			}
		} else if (Object.hasOwn(value, 'Allowed')) {
			return false;
		}
		return !Object.hasOwn(value, 'Default') || normalize(value.Default, value) !== null;
	}
	function condition(when, inputs, values, depth, consumeNode) {
		if (!isObject(when) || depth > 8 || !consumeNode()) {
			return null;
		}
		const group = ['all', 'any'].find(key => Object.hasOwn(when, key));
		if (group) {
			const children = when[group];
			if (!hasFields(when, [group]) || !Array.isArray(children) || children.length === 0) {
				return null;
			}
			const results = children.map(child => condition(child, inputs, values, depth + 1, consumeNode));
			if (results.includes(null)) {
				return null;
			}
			return group === 'all' ? results.every(Boolean) : results.some(Boolean);
		}
		return leafCondition(when, inputs, values);
	}
	function leafCondition(when, inputs, values) {
		if (!isKey(when.Property) || !Object.hasOwn(inputs, when.Property)) {
			return null;
		}
		const input = inputs[when.Property];
		if (when.Op === 'selected') {
			return hasFields(when, ['Property', 'Op']) && input.Kind !== 'enum' ? values[when.Property] !== '' : null;
		}
		if (when.Op === 'eq' && hasFields(when, ['Property', 'Op', 'Value'])) {
			const expected = normalize(when.Value, input);
			return expected === null ? null : values[when.Property] === expected;
		}
		if (when.Op !== 'in' || !hasFields(when, ['Property', 'Op', 'Values']) || !Array.isArray(when.Values) || when.Values.length === 0) {
			return null;
		}
		const expected = new Set(when.Values.map(value => normalize(value, input)));
		return expected.has(null) ? null : expected.has(values[when.Property]);
	}
	function validVisibility(visibility) {
		if (!isObject(visibility) || !hasFields(visibility, ['Version', 'Inputs', 'When', 'History'], ['ValueKeys']) || visibility.Version !== 1 || !main_core.Type.isBoolean(visibility.History) || !isObject(visibility.Inputs) || Object.keys(visibility.Inputs).length === 0 || Object.keys(visibility.Inputs).length > 32) {
			return false;
		}
		if (Object.hasOwn(visibility, 'ValueKeys')) {
			const keys = visibility.ValueKeys;
			if (!Array.isArray(keys) || keys.length === 0 || keys.length > 32 || !keys.every(key => isKey(key)) || new Set(keys).size !== keys.length) {
				return false;
			}
		}
		return true;
	}
	function normalizeInputs(declared, values) {
		const inputs = {};
		const normalized = {};
		for (const [key, input] of Object.entries(declared)) {
			if (!isKey(key) || !validInput(input)) {
				return null;
			}
			const value = Object.hasOwn(values, key) && values[key] !== null ? values[key] : input.Default;
			if (value === undefined || value === null && !Object.hasOwn(input, 'Default')) {
				return null;
			}
			const result = normalize(value, input);
			if (result === null) {
				return null;
			}
			inputs[key] = input;
			normalized[key] = result;
		}
		return {
			inputs,
			normalized
		};
	}
	function evaluateVisibility(visibility, values) {
		if (!validVisibility(visibility)) {
			return 'unknown';
		}
		const snapshot = normalizeInputs(visibility.Inputs, values);
		if (snapshot === null) {
			return 'unknown';
		}
		let nodes = 0;
		const result = condition(visibility.When, snapshot.inputs, snapshot.normalized, 1, () => ++nodes <= 64);
		return result === null ? 'unknown' : result ? 'visible' : 'hidden';
	}

	class VisibilityController {
		#options;
		#lastKnown = new Map();
		#initialDisplay = new Map();
		#destroyed = false;
		constructor(options) {
			this.#options = options;
			main_core.Event.bind(options.form, 'change', this.#onChange);
			main_core.Event.bind(options.form, 'input', this.#onChange);
		}
		refresh() {
			if (this.#destroyed) {
				return;
			}
			for (const field of this.#options.activityFields) {
				const {
					property,
					meta
				} = field;
				if (meta?.visibilityActive !== true || !meta.settingKey || !property || !Object.hasOwn(property, 'Visibility')) {
					continue;
				}
				const state = evaluateVisibility(property.Visibility, this.#getValues(field));
				if (state === 'unknown') {
					continue;
				}
				this.#applyKnownState(meta.settingKey, property.Hidden === true ? 'hidden' : state);
			}
		}
		#applyKnownState(settingKey, state) {
			const element = this.#options.resolveElement(settingKey);
			if (element && this.#options.form.contains(element) && element.closest('form') === this.#options.form.closest('form')) {
				if (!this.#initialDisplay.has(element)) {
					const display = main_core.Dom.style(element, 'display');
					this.#initialDisplay.set(element, display === 'none' ? '' : display);
				}
				main_core.Dom.style(element, 'display', state === 'hidden' ? 'none' : this.#initialDisplay.get(element));
			}
			this.#lastKnown.set(settingKey, state);
			this.#options.onKnownState?.(settingKey, state);
		}
		destroy() {
			main_core.Event.unbind(this.#options.form, 'change', this.#onChange);
			main_core.Event.unbind(this.#options.form, 'input', this.#onChange);
			this.#lastKnown.clear();
			this.#initialDisplay.clear();
			this.#destroyed = true;
		}
		#getValues(field) {
			const values = {
				...field.meta?.visibilityValues
			};
			const visibility = field.property?.Visibility;
			if (visibility === null || !main_core.Type.isObject(visibility) || Array.isArray(visibility)) {
				return values;
			}
			const inputs = visibility.Inputs;
			if (inputs === null || !main_core.Type.isObject(inputs) || Array.isArray(inputs)) {
				return values;
			}
			for (const [key, input] of Object.entries(inputs)) {
				if (input !== null && main_core.Type.isObject(input) && !Array.isArray(input)) {
					this.#putCurrentValue(values, key, input);
				}
			}
			return values;
		}
		#putCurrentValue(values, key, input) {
			if (!main_core.Type.isString(input.FieldName)) {
				return;
			}
			const value = this.#options.getCurrentValue(key, input.FieldName);
			if (value === '' && input.Kind === 'enum' && Array.isArray(input.Allowed) && !input.Allowed.includes('')) {
				Reflect.deleteProperty(values, key);
			} else if (value !== undefined) {
				Object.defineProperty(values, key, {
					value,
					enumerable: true,
					configurable: true
				});
			}
		}
		#onChange = event => {
			const target = event.target;
			if (target instanceof Element && target.closest('form') !== this.#options.form.closest('form')) {
				return;
			}
			this.refresh();
		};
	}

	exports.VisibilityController = VisibilityController;
	exports.evaluateVisibility = evaluateVisibility;

})(this.BX.Bizproc.Feature = this.BX.Bizproc.Feature || {}, BX);
//# sourceMappingURL=settings-visibility.bundle.js.map
