import { Dom, Event, Tag } from 'main.core';

import { type DependencyRule, type DependencyState, resolveDependencyState } from './dependency-state';

/** The state text of a field: the surfaces style it, the adapter only puts it in place. */
export const STATE_NODE_SELECTOR = '[data-role="dependent-fields-state"]';

const STATE_NODE_CLASS = 'bizproc-task-dependent-fields__state';

/** The control of a field as the form was drawn, kept whole so `destroy()` has something to return to. */
type BoundControl = {
	control: HTMLSelectElement,
	options: HTMLOptionElement[],
	disabled: boolean,
};

/**
 * Applies RULE-01 to the `<select>` the server drew: no rule of its own lives here. A row drawn by another
 * kind of control is left as it is - such a field is covered by the check of the server alone.
 */
export class DependentSelectBinding
{
	#form: HTMLElement;
	#rules: DependencyRule[];
	#titles: Record<string, string>;
	#controls: Map<string, BoundControl> = new Map();
	#handler: () => void = () => this.apply();
	#listening: boolean = false;

	constructor(form: HTMLElement, rules: DependencyRule[], titles: Record<string, string>)
	{
		this.#form = form;
		this.#rules = rules;
		this.#titles = titles;
	}

	apply(): void
	{
		this.#listen();
		this.#rules.forEach((rule) => this.#applyRule(rule));
	}

	destroy(): void
	{
		if (this.#listening)
		{
			Event.unbind(this.#form, 'change', this.#handler);
			this.#listening = false;
		}

		for (const bound of this.#controls.values())
		{
			const control = bound.control;

			this.#restoreOptions(bound);
			control.disabled = bound.disabled;
			this.#showState(control, '');
		}

		this.#controls.clear();
	}

	#listen(): void
	{
		if (this.#listening || this.#rules.length === 0)
		{
			return;
		}

		Event.bind(this.#form, 'change', this.#handler);
		this.#listening = true;
	}

	#applyRule(rule: DependencyRule): void
	{
		const bound = this.#bind(rule.fieldId);
		const parent = this.#findControl(rule.parentFieldId);
		if (!bound || !parent)
		{
			return;
		}

		const state = resolveDependencyState(
			rule,
			selectedValues(parent),
			selectedValues(bound.control),
			this.#titles[rule.parentFieldId] ?? '',
		);

		this.#restoreOptions(bound);
		this.#applyState(bound, state);
	}

	#applyState(bound: BoundControl, state: DependencyState): void
	{
		const control = bound.control;
		// the collection of options is live, and an option outside the set is removed while it is walked
		const options = [...control.options];

		for (const option of options)
		{
			if (option.value !== '' && !state.optionIds.includes(option.value))
			{
				Dom.remove(option);
				continue;
			}

			option.selected = state.values.includes(option.value);
		}

		if (state.values.length === 0 && !control.multiple)
		{
			control.selectedIndex = [...control.options].findIndex((option) => option.value === '');
		}

		control.disabled = bound.disabled || state.status !== 'ready';
		this.#showState(control, state.message);
	}

	/**
	 * The whole set of options is remembered at the first pass, so a return to a value of the parent seen
	 * before brings its options back. The set of the node is flat, hence the flat restore.
	 */
	#bind(fieldId: string): BoundControl | null
	{
		const bound = this.#controls.get(fieldId);
		if (bound)
		{
			return bound;
		}

		const control = this.#findControl(fieldId);
		if (!control)
		{
			return null;
		}

		const fresh = { control, options: [...control.options], disabled: control.disabled };
		this.#controls.set(fieldId, fresh);

		return fresh;
	}

	#restoreOptions(bound: BoundControl): void
	{
		Dom.clean(bound.control);
		bound.options.forEach((option) => Dom.append(option, bound.control));
	}

	#findControl(fieldId: string): HTMLSelectElement | null
	{
		return this.#row(fieldId)?.querySelector<HTMLSelectElement>('select') ?? null;
	}

	/**
	 * The marker of a row of a multi-value field drops the `[]` of its name, and the form is drawn both by
	 * the server and by the client, so both spellings are met.
	 */
	#row(fieldId: string): HTMLElement | null
	{
		const spellings = [fieldId, fieldId.replace('[]', ''), `${fieldId}[]`];

		for (const spelling of spellings)
		{
			const row = this.#form.querySelector<HTMLElement>(`.ui-form-row[data-cid="${CSS.escape(spelling)}"]`);
			if (row)
			{
				return row;
			}
		}

		return null;
	}

	#showState(control: HTMLSelectElement, message: string): void
	{
		const holder = control.closest<HTMLElement>('.ui-form-content') ?? control.parentElement;
		const node = holder?.querySelector<HTMLElement>(STATE_NODE_SELECTOR);

		if (message === '')
		{
			Dom.remove(node);

			return;
		}

		if (node)
		{
			node.textContent = message;

			return;
		}

		const state: HTMLElement = Tag.render`<div class="${STATE_NODE_CLASS}" data-role="dependent-fields-state" data-testid="bizproc-task-dependent-field-state"></div>`;
		state.textContent = message;
		Dom.append(state, holder);
	}
}

function selectedValues(control: HTMLSelectElement): string[]
{
	return [...control.selectedOptions].map((option) => option.value);
}
