import {Tag} from 'main.core';
import {Checkbox, CheckboxSize} from 'ui.system.checkbox';
import {ValueMode} from '../../const/const';
import {type ValueModeValue} from '../../const/type';

/** The line the switcher shares with the expression row it governs. */
export const EXPRESSION_LINE_CLASS: string = 'bizproc-fields-expression-line';

const SWITCHER_CLASS = 'bizproc-fields-value-mode';

/**
 * The id of a form that is never rendered. Bound to it, the checkbox has no form owner and is left
 * out of `form.elements`: the mode is no value of the field, and BX.ajax.prepareForm sends a checked
 * checkbox even without a name - as `data[""] = "on"` beside the values of the dialog.
 */
const DETACHED_FORM_ID = 'bizproc-fields-value-mode-detached';

// The component types its callback as a bare `Function`; this is the payload it passes today.
type CheckboxChange = {
	checked: boolean,
	event?: { stopPropagation: () => void },
};

export type ValueModeSwitcherParams = {
	activeMode: ValueModeValue,
	label: string,
	fieldName: string,
	readOnly: boolean,
	onSelect: (mode: ValueModeValue) => void,
};

/**
 * The rendered switcher: `node` is the checkbox the core puts in front of the expression row,
 * `setActiveMode` moves the selection without announcing it - what a programmatic change of the
 * mode uses.
 */
export type ValueModeSwitcher = {
	node: HTMLElement,
	setActiveMode: (mode: ValueModeValue) => void,
};

/**
 * The checkbox in front of the expression row: checked, the expression fills the field and the
 * control of the type goes quiet; cleared, the control fills it and the expression row goes quiet.
 *
 * A native checkbox carries its role, its state and its keyboard itself, so only its name comes
 * from outside - the field names it, since the checkbox stands next to the row rather than under
 * the name of the field.
 *
 * The checkbox of a read-only field stays on screen and keeps showing which carrier fills it - a
 * field opened on a saved expression has to show that it is filled that way - but takes the native
 * lock: the mode moves the value from one carrier to the other, and a field nobody may edit must
 * not lose the value it holds. The same lock the checkbox view of bool takes.
 */
export function buildValueModeSwitcher(params: ValueModeSwitcherParams): ValueModeSwitcher
{
	const checkbox = new Checkbox({
		size: CheckboxSize.Md,
		checked: params.activeMode === ValueMode.Expression,
		disabled: params.readOnly,
		attributes: {
			'aria-label': params.label,
			form: DETACHED_FORM_ID,
			'data-testid': `bizproc-field-mode-switcher-${params.fieldName}`,
		},
		onChange: ({checked, event}: CheckboxChange): void => {
			// The change of the mode is announced from the root of the field once the value has moved
			// (see BaseField.emitChange); the native one would reach a consumer a second time.
			event?.stopPropagation();
			params.onSelect(checked ? ValueMode.Expression : ValueMode.Value);
		},
	});

	const node: HTMLElement = Tag.render`
		<span class="${SWITCHER_CLASS}">${checkbox.render()}</span>
	`;

	const setActiveMode = (mode: ValueModeValue): void =>
	{
		checkbox.setChecked(mode === ValueMode.Expression);
	};

	return {node, setActiveMode};
}
