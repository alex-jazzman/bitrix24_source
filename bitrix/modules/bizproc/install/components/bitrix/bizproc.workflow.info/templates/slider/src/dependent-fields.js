import { Type } from 'main.core';

import { type TaskField } from './types';

/**
 * CTL-01: the link of a child list as the task describes it - the name of the control of the parent in
 * the DOM and the map "option of the parent -> options of the child".
 */
type TaskFieldDependency = {
	FieldId: string,
	Map: { [string]: Array<string> },
};

/** RULE-01 as the adapter of `bizproc.task.dependent-fields` reads it. */
type DependencyRule = {
	fieldId: string,
	parentFieldId: string,
	map: { [string]: Array<string> },
};

/** The adapter the form is bound by - `DependentSelectBinding` of `bizproc.task.dependent-fields`. */
type SelectBinding = {
	apply: () => void,
	destroy: () => void,
};

/**
 * The links of the form as RULE-01 spells them, out of what the task says of its fields (CTL-01).
 * `DependsOn` names the control of the parent, while a row of the form is marked by the identifier of
 * the field, so the name of the control is read back into that identifier here. A link naming a field
 * the task does not carry is left out: the answer is checked by the server anyway.
 */
export function describeFieldDependencies(
	taskFields: ?Array<TaskField>,
): { rules: Array<DependencyRule>, titles: { [string]: string } }
{
	const rules = [];
	const titles = {};

	if (!Type.isArrayFilled(taskFields))
	{
		return { rules, titles };
	}

	const fieldsByControlName = new Map(taskFields.map((field) => [field.FieldId ?? field.Id, field]));

	taskFields.forEach((field) => {
		const dependency: ?TaskFieldDependency = field.DependsOn;
		const parent = dependency ? fieldsByControlName.get(dependency.FieldId) : null;
		if (!dependency || !parent)
		{
			return;
		}

		rules.push({
			fieldId: field.Id,
			parentFieldId: parent.Id,
			map: dependency.Map ?? {},
		});
		titles[parent.Id] = parent.Name;
	});

	return { rules, titles };
}

/**
 * Holds the link of the dependent lists of the form for exactly one task: rules of their own live
 * nowhere here, the data of the task is only fed to the adapter of `bizproc.task.dependent-fields`
 * (RULE-01), which is handed in so that this module stays free of the extension. A group pass draws
 * task after task in one and the same window, so the link of the previous task is let go before the
 * rows it was made of are.
 */
export class DependentFieldsBinder
{
	#form: HTMLElement;
	#createBinding: (form: HTMLElement, rules: Array<DependencyRule>, titles: { [string]: string }) => SelectBinding;
	#binding: ?SelectBinding = null;

	constructor(
		form: HTMLElement,
		createBinding: (
			form: HTMLElement,
			rules: Array<DependencyRule>,
			titles: { [string]: string },
		) => SelectBinding,
	)
	{
		this.#form = form;
		this.#createBinding = createBinding;
	}

	apply(taskFields: ?Array<TaskField>): void
	{
		this.destroy();

		const { rules, titles } = describeFieldDependencies(taskFields);
		if (rules.length === 0)
		{
			return;
		}

		this.#binding = this.#createBinding(this.#form, rules, titles);
		this.#binding.apply();
	}

	destroy(): void
	{
		this.#binding?.destroy();
		this.#binding = null;
	}
}
