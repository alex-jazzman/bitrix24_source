import { Runtime, Type } from 'main.core';

import { hasDefaultValue, isRequiredInput } from './type-compatibility.ts';

const REQUIRED_FLAGS = new Set([true, false, 'Y', 'N', 1, 0, '1', '0']);

function ruleError(portId, fieldId = null)
{
	const fieldPath = Type.isNull(fieldId) ? '' : `.${fieldId}`;

	return Object.assign(new TypeError('Invalid template block input rule'), {
		code: 'TemplateBlockInputRule',
		portId,
		fieldId,
		parameter: `ControlInputs.${portId}.Inputs${fieldPath}`,
	});
}

function isSettingsMap(value)
{
	return Type.isPlainObject(value) || (Array.isArray(value) && value.length === 0);
}

/** Returns effective descriptors in catalog order, leaving absent legacy rules absent. */
export function inputsForPort(contract, portId)
{
	const port = (contract.ControlInputs ?? []).find(({ Id }) => Id === portId);
	if (!port)
	{
		throw ruleError(portId);
	}

	const catalog = contract.Inputs ?? {};
	// Listing the keys tracks an absent Inputs key in a reactive port as well.
	if (!Object.keys(port).includes('Inputs'))
	{
		return Runtime.clone(catalog);
	}

	if (!isSettingsMap(port.Inputs))
	{
		throw ruleError(portId);
	}

	for (const [id, settings] of Object.entries(port.Inputs))
	{
		if (!Object.hasOwn(catalog, id) || !isSettingsMap(settings)
			|| Object.keys(settings).some((key) => !['Required', 'Default'].includes(key))
			|| (Object.hasOwn(settings, 'Required') && !REQUIRED_FLAGS.has(settings.Required)))
		{
			throw ruleError(portId, id);
		}
	}

	const assignedIds = new Set(Object.keys(port.Inputs));

	return Object.fromEntries(Object.entries(catalog)
		.filter(([id]) => assignedIds.has(id))
		.map(([id, field]) => {
			const descriptor = Runtime.clone(field);
			const settings = port.Inputs[id];
			descriptor.Required = settings.Required ?? false;
			delete descriptor.ValueDefault;
			if (descriptor.Type !== 'document')
			{
				delete descriptor.Default;
			}

			if (Object.keys(settings).includes('Default'))
			{
				descriptor.ValueDefault = Runtime.clone(settings.Default);
			}

			return [id, descriptor];
		}))
	;
}

/** Relation ports share the same iN/oN addresses as other control ports. */
export function connectedInputPorts(usage, connections)
{
	return [...new Set((connections ?? [])
		.filter(({ targetBlockId, targetPortId, sourcePortId }) => targetBlockId === usage.id
			&& /^i\d+$/.test(targetPortId) && /^o\d+$/.test(sourcePortId))
		.map(({ targetPortId }) => targetPortId))]
	;
}

function defaultValue(descriptor)
{
	return Object.hasOwn(descriptor, 'ValueDefault') ? descriptor.ValueDefault : descriptor.Default;
}

function equalValue(first, second)
{
	if (first === second)
	{
		return true;
	}

	if (Array.isArray(first) !== Array.isArray(second)
		|| (!Array.isArray(first) && (!Type.isPlainObject(first) || !Type.isPlainObject(second))))
	{
		return false;
	}

	return Object.keys(first).length === Object.keys(second).length
		&& Object.entries(first).every(([key, value]) => Object.hasOwn(second, key) && equalValue(value, second[key]));
}

/** One shared editor per catalog ID, with every participating port's own semantics retained. */
export function projectUsageInputs(usage, definition, connections = null)
{
	const contract = definition.contract;
	const portIds = Type.isNil(connections)
		? (contract.ControlInputs ?? []).map(({ Id }) => Id)
		: connectedInputPorts(usage, connections)
	;
	const rules = portIds.map((portId) => [portId, inputsForPort(contract, portId)]);

	return Object.entries(contract.Inputs ?? {}).flatMap(([id, field]) => {
		const portDescriptors = Object.fromEntries(rules
			.filter(([, inputs]) => Object.hasOwn(inputs, id))
			.map(([portId, inputs]) => [portId, inputs[id]]));
		const descriptors = Object.values(portDescriptors);
		if (descriptors.length === 0)
		{
			return [];
		}

		const first = descriptors[0];
		const hasDefault = hasDefaultValue(first);
		const hasMixedDefaults = descriptors.some((descriptor) => hasDefaultValue(descriptor) !== hasDefault
			|| (hasDefault && !equalValue(defaultValue(first), defaultValue(descriptor))));
		const descriptor = Runtime.clone(field);
		descriptor.Required = descriptors.some((input) => isRequiredInput(input.Required));
		delete descriptor.ValueDefault;
		if (descriptor.Type !== 'document')
		{
			delete descriptor.Default;
		}

		if (hasDefault && !hasMixedDefaults)
		{
			descriptor.ValueDefault = Runtime.clone(defaultValue(first));
		}

		return [{ id, descriptor, portDescriptors, hasMixedDefaults }];
	});
}
