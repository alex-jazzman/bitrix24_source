import { ajax, Type } from 'main.core';

import { locateField, locateValueTarget } from '../../../shared/utils/legacy-form-fields';

/**
 * DOM helpers for the legacy activity settings form used by relation autofill.
 * The utility knows only about the form DOM — never about the store or the diagram.
 * Reading reuses ajax.prepareForm (the same path the rest of the form relies on), so
 * emptiness detection matches what the backend will later receive; writing repeats the
 * single existing pattern in the codebase (el.value = expr; dispatch a 'change' event).
 *
 * Reading stays on the DOM in both branches on purpose: a field of the framework submits through the
 * very same controls (`{name}` and its companion `{name}_text`), so what prepareForm sees is what the
 * backend will receive whoever drew the field. Writing is the half that cannot stay there — see
 * setFieldValue — and a form drawn by the framework hands its own write in.
 */

function readFormData(form: HTMLFormElement): Object
{
	return ajax.prepareForm(form).data;
}

/**
 * The lookups themselves live one layer below (shared/utils/legacy-form-fields): they know the form DOM
 * alone, and the readers of the broken references and the render slice need them there. Re-exported
 * here, where the users of the form helpers look for them.
 */
export { locateField, locateValueTarget };

/**
 * True when the form actually exposes the field: its main control OR the paired expression area
 * `fieldCode_text`. A multiple entity selector prints one hidden input per selected value, so an
 * empty one carries no main control at all while its expression area (locateValueTarget, the control
 * a write lands in) is always rendered. Recognition follows the write target on purpose: a field
 * the form can receive an expression for is a field the form has.
 */
export function hasField(form: ?HTMLFormElement, fieldCode: string): boolean
{
	return locateValueTarget(form, fieldCode) !== null;
}

/**
 * Single-value emptiness: the criterion validateForm uses (`!value || trimmed string is empty`),
 * extended with Multiple (array) fields. An absent key is `undefined`, which counts as empty.
 */
function isValueEmpty(value: mixed): boolean
{
	const values = Type.isArray(value) ? value : [value];

	return values.every((item) => !item || (Type.isString(item) && item.trim() === ''));
}

/**
 * Emptiness of a form field, judged on the prepared form data (isDataFieldEmpty) with one addition
 * available only here, where the DOM is at hand: a field the form renders as an expression area
 * alone. An empty multiple entity selector prints one hidden input per selected value, so an empty
 * one has no main control at all and the prepared data carries no key for it, while the control a
 * write lands in (`fieldCode_text`) is rendered anyway - such a field is judged by that control.
 * The DOM check bounds the addition to that shape: ajax.prepareForm also drops a control the form
 * DOES render (disabled, unchecked checkbox, unselected radio, empty file input, multiple select
 * with no selection), and every one of those keeps falling through to the strict criterion, which
 * treats the field as NOT empty. A selector emptied with the cross leaves an empty hidden input
 * behind, so its key is present and the strict criterion handles it as well.
 *
 * Callers looping over many fields can pass a pre-taken form snapshot (readFormData/snapshotValues)
 * to avoid re-running ajax.prepareForm per field; omitting it keeps the original single-field behaviour.
 *
 * A caller that knows the description of the property passes it in: a "list" field is then judged by
 * isListFieldEmpty.
 */
export function isFieldEmpty(
	form: ?HTMLFormElement,
	fieldCode: string,
	snapshot: ?Object = null,
	property: ?Object = null,
): boolean
{
	if (!form || !Type.isStringFilled(fieldCode))
	{
		return false;
	}

	const data = snapshot ?? readFormData(form);
	if (!Type.isPlainObject(data))
	{
		return false;
	}

	if (property?.Type === 'select' && property.Settings?.ViewType !== 'menu')
	{
		return isListFieldEmpty(data, fieldCode, property);
	}

	const expressionCode = `${fieldCode}_text`;
	if (!(fieldCode in data) && expressionCode in data && locateField(form, fieldCode) === null)
	{
		return isValueEmpty(data[expressionCode]);
	}

	return isDataFieldEmpty(data, fieldCode);
}

/**
 * The same emptiness on prepared form data alone, without a form to read it from: the data the form
 * committed to the store (rawActivityData) is prepared by the very same ajax.prepareForm, so a reader
 * with no form on screen judges its fields by exactly the criterion above.
 *
 * A field is empty when BOTH its main control (`fieldCode`) and its paired expression control
 * (`fieldCode_text`, where a bizproc expression lives) are empty. This mirrors the server, which
 * reads `fieldCode_text` as the expression only while the main control is empty (Base::extractValue).
 * Conservative by design: a field absent from the prepared data is treated as NOT empty, so autofill
 * never touches an unrecognized control shape - prepareForm leaves a control out for many reasons,
 * and none of them says the field carries no value. A missing `_text` key counts as empty, so plain
 * fields without an expression control stay unaffected. The verdict never depends on how the control
 * got empty: a value cleared on purpose is kept cleared by the session snapshot of the "Create" form,
 * not by this criterion.
 */
export function isDataFieldEmpty(data: ?Object, fieldCode: string): boolean
{
	if (!Type.isPlainObject(data) || !Type.isStringFilled(fieldCode) || !(fieldCode in data))
	{
		return false;
	}

	return isValueEmpty(data[fieldCode]) && isValueEmpty(data[`${fieldCode}_text`]);
}

/**
 * Emptiness of a "list" field: a single field is empty only with its empty option picked, and one without
 * that option is taken for filled; a multiple field is empty only when it submits its key with no values.
 * A field whose key is absent from the data is taken for filled, whatever its `_text` key holds.
 */
function isListFieldEmpty(data: Object, fieldCode: string, property: Object): boolean
{
	if (property.Multiple !== true && !showsEmptyOption(property))
	{
		return false;
	}

	return isDataFieldEmpty(data, fieldCode);
}

/**
 * The rule of the framework (`SelectField.showEmptyOption`): an unset `ShowEmptyValue` shows the empty
 * option on a single field only, a set one is read the way the backend `CBPHelper::getBool` reads it.
 */
function showsEmptyOption(property: Object): boolean
{
	const setting = property.Settings?.ShowEmptyValue;
	if (Type.isNil(setting))
	{
		return property.Multiple !== true;
	}

	if (
		setting === false
		|| setting === 0
		|| setting === ''
		|| setting === '0'
		|| setting === 'false'
		|| (Type.isString(setting) && setting.toUpperCase() === 'N')
		|| (Type.isArray(setting) && setting.length === 0)
	)
	{
		return false;
	}

	return Boolean(setting);
}

/**
 * Writes a scalar expression into a form field's expression control and notifies listeners, repeating
 * the only existing write pattern in the codebase. Non-string values are skipped on purpose: the legacy
 * scalar-input pattern cannot safely populate multiple-value controls.
 *
 * A form whose fields were drawn by the framework of `bizproc.fields` hands in its write
 * (`writeFieldValue` of the render slice): the value then goes through the field itself, which is what
 * settles the visible control, the mode of the field and its widget together - a write straight into
 * the DOM reaches the carrier of the expression and leaves the field around it showing the old state.
 * Where the framework does not keep the field (the legacy branch, a field drawn by the server) the
 * write falls back to the DOM, so a form on the legacy path writes exactly as it did before.
 *
 * The notification is the same in both branches and lands on the same node: the framework raises no
 * event of its own for a programmatic write (`BaseField.setValue`), and the listeners bound to that
 * node - the inline clear of a required-field error among them - are what the local event is for.
 */
export function setFieldValue(
	form: ?HTMLFormElement,
	fieldCode: string,
	value: mixed,
	writeFieldValue: ?Function = null,
): boolean
{
	if (!form || !Type.isString(value))
	{
		return false;
	}

	const field = locateValueTarget(form, fieldCode);
	if (!field)
	{
		return false;
	}

	if (!Type.isFunction(writeFieldValue) || !writeFieldValue(fieldCode, value))
	{
		field.value = value;
	}
	// Local (non-bubbling) change: notifies the control itself (e.g. its own inline required-error
	// clear listener) without waking the form-level FormInputTracker on every write. Mass callers
	// (fillEmptyFields / recompute) fire the form-level reaction once after the whole pass, so a
	// batch autofill triggers O(1) rawActivityData rebuilds instead of O(fields).
	field.dispatchEvent(new window.Event('change'));

	return true;
}

/**
 * Snapshot of the current form values via ajax.prepareForm. Session-only; it is
 * never serialized to the server.
 */
export function snapshotValues(form: ?HTMLFormElement): Object
{
	if (!form)
	{
		return {};
	}

	return { ...readFormData(form) };
}

/**
 * Writes each [fieldCode, expr] pair into the form, but only where the field exists and is
 * empty, returning the codes actually filled. Shared by apply-on-select and session
 * restore so the "empty-only" invariant lives in a single place.
 *
 * A caller that already holds a snapshot of the same form (snapshotValues) passes it in, so a pass
 * that reads the form for several steps in a row pays for one prepareForm instead of one per step.
 * `writeFieldValue` travels down to setFieldValue untouched — see it for what the two write branches are.
 * `properties` (`{ [fieldCode]: property }`) carries the descriptions isFieldEmpty judges by.
 */
export function fillEmptyFields(
	form: ?HTMLFormElement,
	values: ?Object,
	knownSnapshot: ?Object = null,
	writeFieldValue: ?Function = null,
	properties: ?Object = null,
): Array<string>
{
	const filled = [];
	if (!form || !Type.isPlainObject(values))
	{
		return filled;
	}

	// One prepareForm snapshot for the whole pass: each field is written at most once and never
	// re-read, so a single snapshot stays valid while avoiding the per-field O(controls) rescan.
	const snapshot = knownSnapshot ?? readFormData(form);

	for (const [fieldCode, expr] of Object.entries(values))
	{
		if (!hasField(form, fieldCode) || !isFieldEmpty(form, fieldCode, snapshot, properties?.[fieldCode]))
		{
			continue;
		}

		if (setFieldValue(form, fieldCode, expr, writeFieldValue))
		{
			filled.push(fieldCode);
		}
	}

	// One form-level reaction for the whole batch: each setFieldValue above fired only a local
	// change, so wake the form-level FormInputTracker once here instead of once per filled field.
	// bubbles so it also reaches a tracker bound on the form's ancestor (legacy property-dialog
	// container). Skipped when nothing was written, matching the pre-batch "no write, no change".
	if (filled.length > 0)
	{
		form.dispatchEvent(new window.Event('change', { bubbles: true }));
	}

	return filled;
}
