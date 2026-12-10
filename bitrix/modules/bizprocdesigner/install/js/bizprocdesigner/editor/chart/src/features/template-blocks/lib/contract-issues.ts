/**
 * Issues of the draft of a template block contract.
 *
 * Every issue comes from a dry run of the guarded edit with the draft (`prepareTemplateBlockEdit`), which
 * applies nothing: the window names what the save would refuse rather than repeat the rules of dependencies.
 * Errors are what the save refuses, warnings are usages the publication would stop on, info is the values
 * of usages the save drops. A collector is a function of the context; the list is open for later sections.
 *
 * The types are written as JSDoc and not as annotations: the entry point of this extension is a `.js`
 * file, so the build runs in the JavaScript mode and hands a `.ts` source straight to the bundler.
 */

import { Loc, Runtime, Type } from 'main.core';

import { diagramStore } from '../../../entities/blocks/stores/diagram';
import { useTemplateBlocksStore } from '../../../entities/template-blocks/stores/template-blocks.ts';
import { missingRequiredInputIssues } from '../../../entities/template-blocks/lib/usage-sync.ts';

/**
 * @typedef {{direction: 'input'|'output', portId: ?string, fieldId: ?string}} ContractIssueTarget
 * @typedef {{
 *   severity: 'error'|'warning'|'info',
 *   code: string,
 *   text: string,
 *   target: ContractIssueTarget,
 * }} ContractIssue
 * @typedef {{definitionId: string, definition: Object, draft: Object, candidate: ?Object, diagram: Object}}
 *   ContractIssueContext
 * @typedef {(context: ContractIssueContext) => Array<ContractIssue>} ContractIssueCollector
 */

const MESSAGE_PREFIX = 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_';

const TARGETS = {
	Inputs: { direction: 'input', isPort: false },
	Outputs: { direction: 'output', isPort: false },
	ControlInputs: { direction: 'input', isPort: true },
	ControlOutputs: { direction: 'output', isPort: true },
};

/**
 * The part of the contract an issue of the guarded edit is about, read from its parameter.
 *
 * @param {Object} issue
 * @returns {ContractIssueTarget}
 */
export function issueTarget(issue)
{
	if (issue.portId || issue.fieldId)
	{
		const direction = issue.portId?.startsWith('o') || issue.fieldId?.startsWith('Out_') ? 'output' : 'input';

		return { direction, portId: issue.portId ?? null, fieldId: issue.fieldId ?? null };
	}

	const parameter = issue.parameter ?? '';
	const separator = parameter.indexOf('.');
	const kind = separator > 0 ? parameter.slice(0, separator) : parameter;
	const id = separator > 0 ? parameter.slice(separator + 1) : null;
	const target = Object.hasOwn(TARGETS, kind) ? TARGETS[kind] : null;
	if (!target || !id)
	{
		return { direction: 'input', portId: null, fieldId: null };
	}

	return {
		direction: target.direction,
		portId: target.isPort ? id : null,
		fieldId: target.isPort ? null : id,
	};
}

/** Values may arrive with the legacy Properties prefix; their port is context, not an editor target. */
export function inputValueFieldId(issue)
{
	if (['TemplateBlockInputScope', 'TemplateBlockInputRule'].includes(issue.code))
	{
		return null;
	}

	const parts = (issue.parameter ?? '').split('.');
	const position = parts.indexOf('InputValues');
	const id = parts[position + 1];

	return position >= 0 && /^In_[1-9]\d*$/.test(id ?? '') ? id : null;
}

export function publicationIssueTarget(issue)
{
	const fieldId = inputValueFieldId(issue);
	if (fieldId)
	{
		return { kind: 'usage', fieldId };
	}

	if (issue.definitionId || issue.portId || issue.fieldId)
	{
		return { kind: 'contract', target: issueTarget(issue) };
	}

	return null;
}

function dryRun(definitionId, draft)
{
	return diagramStore().prepareTemplateBlockEdit(definitionId, (after) => {
		Object.assign(after, { contract: Runtime.clone(draft) });
	});
}

function usagesOf(diagram, definitionId)
{
	return diagram.blocks.filter((block) => block.activity?.Type === 'NodeSubWorkflowActivity'
		&& block.activity.Properties?.DefinitionId === definitionId);
}

/**
 * @param {string} code
 * @param {Object} replacements
 * @returns {string}
 */
function loc(code, replacements)
{
	return Loc.getMessage(`${MESSAGE_PREFIX}${code}`, replacements) ?? '';
}

/**
 * How the window names a usage of the block. Usages are titled after the block by default, so two of them
 * often share a title: those are told apart by their order on the schema, never by the technical name.
 *
 * @param {Object} diagram
 * @param {string} usageName
 * @returns {string}
 */
export function usageLabel(diagram, usageName)
{
	const usage = diagram.blocks.find((block) => block.activity?.Name === usageName);
	if (!usage)
	{
		return '';
	}

	const title = usage.activity.Properties?.Title || '';
	const namesakes = usagesOf(diagram, usage.activity.Properties?.DefinitionId)
		.filter((block) => (block.activity.Properties?.Title || '') === title);
	if (title !== '' && namesakes.length < 2)
	{
		return title;
	}

	const number = namesakes.indexOf(usage) + 1;
	if (title === '')
	{
		return loc('USAGE_UNTITLED', { '#NUMBER#': number });
	}

	return loc('USAGE_NUMBERED', {
		'#TITLE#': title,
		'#NUMBER#': number,
	});
}

function fieldName(field, id)
{
	return field?.Name || id;
}

/**
 * The title a person gave the node; an expression standing for the title is not one.
 *
 * @param {Array<Object>} activities
 * @param {?string} name
 * @returns {string}
 */
function nodeTitle(activities, name)
{
	for (const activity of activities ?? [])
	{
		if (activity?.Name === name)
		{
			const title = activity.Properties?.Title;

			return Type.isString(title) && !title.includes('{=') ? title : '';
		}

		const nested = nodeTitle(activity?.Children, name);
		if (nested !== '')
		{
			return nested;
		}
	}

	return '';
}

/**
 * The text of a refusal of the guarded edit, by the names a person knows: of the field or the port, of
 * the node that uses it and of the usage it is used after. The technical names stay out of it.
 *
 * @param {Object} issue
 * @param {ContractIssueContext} context
 * @returns {Array<string>}
 */
function dependencyTexts(issue, { definitionId, definition, diagram })
{
	const { kind, elementId } = dependencyAddress(issue);
	const contract = definition?.contract ?? {};
	const blockTitle = definition?.title || '';
	const innerActivities = (definition?.blocks ?? []).map(({ activity }) => activity).filter(Boolean);
	const outerActivities = diagram.blocks.map(({ activity }) => activity).filter(Boolean);
	const dependencies = issue.dependencies ?? [];

	if (kind === 'Inputs')
	{
		const name = fieldName(contract.Inputs?.[elementId], elementId);
		const nodes = dependencies.map((dependency) => nodeTitle(innerActivities, dependency.activityName));

		return (nodes.length > 0 ? nodes : ['']).map((node) => loc(
			node === '' ? 'ISSUE_INPUT_USED' : 'ISSUE_INPUT_USED_BY_NODE',
			{ '#NAME#': name, '#NODE#': node, '#BLOCK#': blockTitle },
		));
	}

	const usage = usageLabel(diagram, issue.activityName);
	if (kind === 'Outputs')
	{
		const name = fieldName(contract.Outputs?.[elementId], elementId);
		const nodes = dependencies.map((dependency) => nodeTitle(outerActivities, dependency.activityName));

		return (nodes.length > 0 ? nodes : ['']).map((node) => loc(
			node === '' ? 'ISSUE_OUTPUT_USED' : 'ISSUE_OUTPUT_USED_BY_NODE',
			{ '#NAME#': name, '#NODE#': node, '#USAGE#': usage },
		));
	}

	if (kind === 'ControlInputs' || kind === 'ControlOutputs')
	{
		const port = (contract[kind] ?? []).find(({ Id }) => Id === elementId);

		return [loc(kind === 'ControlInputs' ? 'ISSUE_INPUT_PORT_CONNECTED' : 'ISSUE_OUTPUT_PORT_CONNECTED', {
			'#NAME#': port?.Title || elementId,
			'#USAGE#': usage,
		})];
	}

	return [diagram.formatTemplateBlockEditIssue(issue, definitionId)];
}

function dependencyAddress(issue)
{
	const [kind, id] = (issue.parameter ?? '').split('.');

	return { kind: issue.kind ?? kind, elementId: issue.fieldId ?? id };
}

/**
 * @type {ContractIssueCollector}
 */
export function dependencyIssues(context)
{
	const issues = (context.candidate?.issues ?? []).flatMap((issue) => {
		return dependencyTexts(issue, context).map((text) => ({
			severity: 'error',
			code: issue.code ?? '',
			text,
			target: issueTarget(issue),
		}));
	});

	// The dry run checks the confirmed graph as well, so one refusal may come twice.
	return [...new Map(issues.map((issue) => [JSON.stringify(issue), issue])).values()];
}

/**
 * @type {ContractIssueCollector}
 */
export function missingRequiredIssues({ definitionId, candidate, diagram })
{
	if (!candidate)
	{
		return [];
	}

	const inputs = candidate.after.contract.Inputs ?? {};

	return usagesOf(diagram, definitionId).flatMap((usage) => {
		return missingRequiredInputIssues(usage, candidate.after, diagram.connections).map(({ fieldId, portId }) => ({
			severity: 'warning',
			code: 'TEMPLATE_BLOCK_REQUIRED_INPUT_EMPTY',
			text: Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_ISSUE_REQUIRED_EMPTY', {
				'#NAME#': fieldName(inputs[fieldId], fieldId),
				'#USAGE#': usageLabel(diagram, usage.activity.Name),
			}),
			target: { direction: 'input', portId, fieldId },
		}));
	});
}

/**
 * @type {ContractIssueCollector}
 */
export function removedValueIssues({ definitionId, definition, draft, diagram })
{
	const inputs = definition?.contract.Inputs ?? {};

	return usagesOf(diagram, definitionId).flatMap((usage) => {
		return Object.keys(usage.activity.Properties?.InputValues ?? {})
			.filter((id) => !Object.hasOwn(draft.Inputs ?? {}, id))
			.map((id) => ({
				severity: 'info',
				code: 'TEMPLATE_BLOCK_INPUT_VALUE_REMOVED',
				text: Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_ISSUE_VALUE_REMOVED', {
					'#NAME#': fieldName(inputs[id], id),
					'#USAGE#': usageLabel(diagram, usage.activity.Name),
				}),
				target: { direction: 'input', portId: null, fieldId: id },
			}))
		;
	});
}

export const DEFAULT_COLLECTORS = Object.freeze([dependencyIssues, missingRequiredIssues, removedValueIssues]);

/**
 * @param {{definitionId: string, draft: Object}} request
 * @param {Array<ContractIssueCollector>} collectors
 * @returns {Array<ContractIssue>}
 */
export function collectContractIssues({ definitionId, draft }, collectors = DEFAULT_COLLECTORS)
{
	const definition = useTemplateBlocksStore().getDefinition(definitionId);
	if (!definition)
	{
		return [];
	}

	const context = {
		definitionId,
		definition,
		draft,
		candidate: dryRun(definitionId, draft),
		diagram: diagramStore(),
	};

	return collectors.flatMap((collector) => collector(context));
}

/**
 * Which control ports of a direction may not leave the draft: one dry run of the draft without all of them
 * names, port by port, the usages whose connections continue it. The guarded edit judges every port on its
 * own, so one run answers for each port what a run without that port alone would.
 *
 * @param {string} definitionId
 * @param {Object} draft
 * @param {'ControlInputs'|'ControlOutputs'} key
 * @returns {Object<string, ?{usages: Array<string>}>}
 */
export function portRemovalBlocks(definitionId, draft, key)
{
	const portIds = (draft[key] ?? []).map((port) => port.Id);
	const blocks = Object.fromEntries(portIds.map((portId) => [portId, null]));
	if (portIds.length === 0)
	{
		return blocks;
	}

	const candidate = dryRun(definitionId, { ...draft, [key]: [] });
	const diagram = diagramStore();
	for (const portId of portIds)
	{
		const parameter = `${key}.${portId}`;
		const usages = (candidate?.issues ?? [])
			.filter((issue) => issue.parameter === parameter)
			.map((issue) => usageLabel(diagram, issue.activityName) || issue.activityName)
		;
		blocks[portId] = usages.length > 0 ? { usages: [...new Set(usages)] } : null;
	}

	return blocks;
}
