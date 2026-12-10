import { Runtime } from 'main.core';

import { PORT_TYPES } from '../../../shared/constants';
import { hasDefaultValue, isRequiredInput, isValidInputValue } from './type-compatibility.ts';
import { projectUsageInputs } from './input-rules.ts';

export function syncAllUsages(blocks, definitions)
{
	const definitionsById = new Map(Object.entries(definitions));
	for (const block of blocks)
	{
		if (block.activity?.Type !== 'NodeSubWorkflowActivity')
		{
			continue;
		}

		const definition = definitionsById.get(block.activity.Properties?.DefinitionId);
		if (definition)
		{
			syncUsage(block, definition, null, false);
		}
	}
}

export function syncUsages(definitionId, blocks, definition, guard = null)
{
	if (!definition)
	{
		return;
	}

	for (const block of blocks)
	{
		if (block.activity?.Type !== 'NodeSubWorkflowActivity'
			|| block.activity.Properties?.DefinitionId !== definitionId)
		{
			continue;
		}

		syncUsage(block, definition, guard);
	}
}

// Loading definitions keeps every value a usage carries; only a sync after a contract edit drops the values
// of inputs the contract no longer declares.
function syncUsage(block, definition, guard = null, pruneInputValues = true)
{
	const contract = definition.contract;
	const { activity } = block;
	guard?.();
	activity.Properties.InputValues = Object.fromEntries(
		Object.entries(activity.Properties.InputValues ?? {})
			.filter(([id]) => !pruneInputValues || Object.hasOwn(contract.Inputs ?? {}, id)),
	);
	const ports = [
		...(contract.ControlInputs ?? []).map(({ Id, Title }) => ({
			id: Id, title: Title, type: PORT_TYPES.input,
		})),
		...(contract.ControlOutputs ?? []).map(({ Id, Title }) => ({
			id: Id, title: Title, type: PORT_TYPES.output,
		})),
	];
	guard?.();
	Object.assign(block, { ports });
	const outputs = Object.fromEntries(Object.entries(contract.Outputs ?? {}).map(([id, output]) => {
		const projection = Runtime.clone(output);
		delete projection.Source;

		return [id, projection];
	}));
	guard?.();
	activity.Properties.Outputs = outputs;
	guard?.();
	activity.ReturnProperties = Object.entries(outputs).map(([Id, output]) => ({
		...Runtime.clone(output), Id,
	}));
	guard?.();
	delete activity.Children;
}

export function missingRequiredInputIssues(usage, definition, connections = null)
{
	const values = usage.activity?.Properties?.InputValues ?? {};

	return projectUsageInputs(usage, definition, connections).flatMap(({ id, portDescriptors }) => {
		return Object.entries(portDescriptors)
			.filter(([, input]) => isRequiredInput(input.Required)
				&& !isValidInputValue(input, effectiveInputValue(values, id, input)))
			.map(([portId]) => ({ fieldId: id, portId }))
		;
	});
}

export function missingRequiredInputs(usage, definition, connections = null)
{
	return [...new Set(missingRequiredInputIssues(usage, definition, connections).map(({ fieldId }) => fieldId))]
	;
}

// The keys are listed, not asked about: a reactive record tracks the keys it lists, so a computed that read
// the record before a value was added sees the value.
export function effectiveInputValue(values, id, input)
{
	if (Object.keys(values).includes(id))
	{
		return values[id];
	}

	const defaultKey = Object.hasOwn(input, 'ValueDefault') ? 'ValueDefault' : 'Default';

	return hasDefaultValue(input) ? input[defaultKey] : undefined;
}
