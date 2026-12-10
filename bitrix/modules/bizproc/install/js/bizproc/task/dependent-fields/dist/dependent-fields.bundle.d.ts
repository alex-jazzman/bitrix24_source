/* eslint-disable */
/**
 * RULE-01: the link of a child list to its parent as both surfaces spell it. The identifiers are the ones
 * of the surface: control names in the form of the executor, field identifiers in the preview of the node.
 */
type DependencyRule = {
	fieldId: string;
	parentFieldId: string;
	map: Record<string, string[]>;
};

type DependencyState = {
	status: DependencyStatus;
	optionIds: string[];
	values: string[];
	message: string;
};

type DependencyStatus = 'blocked' | 'empty' | 'ready';

declare namespace BX.Bizproc.Task {
	/**
	 * Several values of the parent give the union of their sets: a set empty for one of the chosen values
	 * takes nothing away from the others.
	 */
	function allowedOptionIds(rule: DependencyRule, parentValues: string[]): string[];

	function resolveDependencyState(rule: DependencyRule, parentValues: string[], currentValues: string[], parentTitle: string): DependencyState;

	/**
	 * Applies RULE-01 to the `<select>` the server drew: no rule of its own lives here. A row drawn by another
	 * kind of control is left as it is - such a field is covered by the check of the server alone.
	 */
	class DependentSelectBinding {
		constructor(form: HTMLElement, rules: DependencyRule[], titles: Record<string, string>);
		apply(): void;
		destroy(): void;
	}

	/** The state text of a field: the surfaces style it, the adapter only puts it in place. */
	const STATE_NODE_SELECTOR = "[data-role=\"dependent-fields-state\"]";
}
