import { Runtime, Type } from 'main.core';

import { diagramStore } from '../../blocks/stores/diagram';
import { useTemplateBlocksStore } from '../stores/template-blocks.ts';

export function scopeBlockInputs()
{
	const scope = diagramStore().templateBlockScope;
	if (!scope)
	{
		return null;
	}

	const definition = useTemplateBlocksStore().getDefinition(scope.definitionId);

	return definition ? Runtime.clone(definition.contract.Inputs ?? {}) : null;
}

export function stripInputPseudoBlock(template)
{
	if (!Array.isArray(template))
	{
		return template;
	}

	let changed = false;
	const result = [];
	for (const activity of template)
	{
		if (activity?.Name === 'TemplateBlockInput')
		{
			changed = true;

			continue;
		}

		const children = stripInputPseudoBlock(activity?.Children);
		if (children === activity?.Children)
		{
			result.push(activity);
		}
		else
		{
			changed = true;
			result.push({ ...activity, Children: children });
		}
	}

	return changed ? result : template;
}

export function decorateSettingsRequest(data)
{
	const inputs = scopeBlockInputs();
	const json = data.workflow?.workflowTemplate;
	let strippedJson = json;
	if (Type.isString(json))
	{
		try
		{
			const template = JSON.parse(json);
			const stripped = stripInputPseudoBlock(template);
			strippedJson = stripped === template ? json : JSON.stringify(stripped);
		}
		catch
		{
			// The transport retains malformed JSON for the server's ordinary validation.
		}
	}

	if (strippedJson === json && inputs === null)
	{
		return data;
	}

	return {
		...data,
		...(strippedJson === json ? {} : { workflow: { ...data.workflow, workflowTemplate: strippedJson } }),
		...(inputs === null ? {} : { options: { ...data.options, templateBlockInputs: inputs } }),
	};
}

export function decorateFormWorkflow(workflow)
{
	const template = stripInputPseudoBlock(workflow.template);
	const inputs = scopeBlockInputs();
	if (template === workflow.template && inputs === null)
	{
		return workflow;
	}

	return {
		...workflow,
		template,
		...(inputs === null ? {} : { templateBlockInputs: inputs }),
	};
}
