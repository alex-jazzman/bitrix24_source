/**
 * Operations on the draft of a template block contract.
 *
 * The draft is a copy of the contract the window edits; the original is a copy of the whole definition
 * taken when the window opened or last saved, so a change made elsewhere is told from an edit of the draft.
 *
 * The types are written as JSDoc and not as annotations: the entry point of this extension is a `.js`
 * file, so the build runs in the JavaScript mode and hands a `.ts` source straight to the bundler.
 */

import { Runtime, Type } from 'main.core';

import { hasDefaultValue } from '../../../entities/template-blocks/lib/type-compatibility.ts';
import { inputsForPort } from '../../../entities/template-blocks/lib/input-rules.ts';

/**
 * @typedef {'Inputs'|'Outputs'} FieldDirection
 * @typedef {'ControlInputs'|'ControlOutputs'} ControlPortKey
 */

// A field takes one of these types; select only when it already has options to choose from.
const CHANGEABLE_TYPES = new Set(['bool', 'date', 'datetime', 'double', 'int', 'select', 'string', 'text']);

/**
 * @param {?Object} definition
 * @returns {{draft: Object, original: ?Object}}
 */
export function cloneDraft(definition)
{
	return {
		draft: Runtime.clone(definition?.contract ?? {}),
		original: Runtime.clone(definition ?? null),
	};
}

/**
 * @param {Object} draft
 * @param {?Object} original
 * @returns {boolean}
 */
export function isDirty(draft, original)
{
	return !sameValue(draft, original?.contract ?? {});
}

/**
 * Whether the contract was changed elsewhere since the original was taken.
 *
 * @param {?Object} original
 * @param {?Object} definition
 * @returns {boolean}
 */
export function isStale(original, definition)
{
	return !sameValue(original?.contract, definition?.contract);
}

function sameValue(first, second)
{
	if (first === second)
	{
		return true;
	}

	if (!Type.isObjectLike(first) || !Type.isObjectLike(second) || Array.isArray(first) !== Array.isArray(second))
	{
		return false;
	}

	const keys = Object.keys(second);

	return Object.keys(first).length === keys.length && Object.entries(first).every(([key, value], index) => {
		return key === keys[index] && sameValue(value, second[key]);
	});
}

export function makeInputRulesExplicit(draft)
{
	const ports = (draft.ControlInputs ?? []).map((port) => {
		const fields = inputsForPort(draft, port.Id);
		const inputs = Object.fromEntries(Object.entries(fields).map(([id, descriptor]) => {
			const settings = { Required: descriptor.Required ?? false };
			if (hasDefaultValue(descriptor))
			{
				const key = Object.hasOwn(descriptor, 'ValueDefault') ? 'ValueDefault' : 'Default';
				settings.Default = Runtime.clone(descriptor[key]);
			}

			return [id, settings];
		}));

		return { ...Runtime.clone(port), Inputs: Object.hasOwn(port, 'Inputs') ? Runtime.clone(port.Inputs) : inputs };
	});
	for (const port of ports)
	{
		if (Array.isArray(port.Inputs))
		{
			port.Inputs = {};
		}
	}

	Object.assign(draft, { ControlInputs: ports });
}

export function setPortInput(draft, portId, fieldId, settings)
{
	const candidate = Runtime.clone(draft);
	makeInputRulesExplicit(candidate);
	inputsForPort(candidate, portId);
	const port = candidate.ControlInputs.find(({ Id }) => Id === portId);
	port.Inputs[fieldId] = Runtime.clone(settings);
	if (Type.isPlainObject(port.Inputs[fieldId]) && Type.isUndefined(port.Inputs[fieldId].Default))
	{
		Reflect.deleteProperty(port.Inputs[fieldId], 'Default');
	}
	inputsForPort(candidate, portId);
	Object.assign(draft, { ControlInputs: candidate.ControlInputs });
}

export function removePortInput(draft, portId, fieldId)
{
	const candidate = Runtime.clone(draft);
	makeInputRulesExplicit(candidate);
	inputsForPort(candidate, portId);
	const port = candidate.ControlInputs.find(({ Id }) => Id === portId);
	Reflect.deleteProperty(port.Inputs, fieldId);
	Object.assign(draft, { ControlInputs: candidate.ControlInputs });
}

/**
 * @param {Object} draft
 * @param {FieldDirection} direction
 * @param {string} id
 * @param {-1|1} offset
 * @returns {boolean} whether the field moved
 */
export function moveField(draft, direction, id, offset)
{
	const entries = Object.entries(draft[direction] ?? {});
	const position = entries.findIndex(([key]) => key === id);
	const target = position + offset;
	if (position < 0 || target < 0 || target >= entries.length)
	{
		return false;
	}

	[entries[position], entries[target]] = [entries[target], entries[position]];
	Object.assign(draft, { [direction]: Object.fromEntries(entries) });

	return true;
}

/**
 * @param {Object} draft
 * @param {FieldDirection} direction
 * @param {string} id
 */
export function removeField(draft, direction, id)
{
	if (draft[direction])
	{
		Reflect.deleteProperty(draft[direction], id);
		if (direction === 'Inputs')
		{
			for (const port of draft.ControlInputs ?? [])
			{
				if (port.Inputs)
				{
					Reflect.deleteProperty(port.Inputs, id);
				}
			}
		}
	}
}

/**
 * @param {Object} field
 * @param {string} type
 * @returns {boolean}
 */
export function canChangeType(field, type)
{
	return type === field.Type
		|| (CHANGEABLE_TYPES.has(type) && (type !== 'select' || Boolean(field.Options)))
	;
}

/**
 * @param {Object} field
 * @param {string} type
 */
export function setFieldType(field, type)
{
	// The metadata of the former type would keep binding the field as that type.
	if (field.Type === 'select' && type !== 'select')
	{
		Reflect.deleteProperty(field, 'Options');
	}

	// Default of a document descriptor is its document type, which is no value of any other type.
	if (field.Type === 'document' && type !== 'document')
	{
		for (const key of ['Default', 'Subtype', 'SubType', 'DocumentType'])
		{
			Reflect.deleteProperty(field, key);
		}
	}

	Object.assign(field, { Type: type });
}

/**
 * @param {Object} draft
 * @param {string} id
 * @param {*} value
 */
export function setDefault(draft, id, value)
{
	Object.assign(draft.Inputs[id], { Default: value });
}

/**
 * @param {Object} draft
 * @param {string} id
 */
export function unsetDefault(draft, id)
{
	if (hasDefaultValue(draft.Inputs[id]))
	{
		Reflect.deleteProperty(draft.Inputs[id], 'Default');
	}
}

/**
 * A used port is refused on save with its dependencies, so the author removes only a free one.
 *
 * @param {Object} draft
 * @param {ControlPortKey} key
 * @param {string} id
 */
export function removeControlPort(draft, key, id)
{
	if (Array.isArray(draft[key]))
	{
		Object.assign(draft, { [key]: draft[key].filter((port) => port.Id !== id) });
	}
}

/**
 * @param {Object} draft
 * @param {string} id a reserved input id
 * @param {Object} descriptor
 * @returns {boolean} false when the id is already taken
 */
export function addInput(draft, id, descriptor)
{
	if (Object.hasOwn(draft.Inputs ?? {}, id))
	{
		return false;
	}

	Object.assign(draft, { Inputs: { ...draft.Inputs, [id]: Runtime.clone(descriptor) } });

	return true;
}
