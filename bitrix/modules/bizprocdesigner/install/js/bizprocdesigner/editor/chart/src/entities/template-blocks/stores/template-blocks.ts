import { Runtime, Type } from 'main.core';
import { toRaw } from 'ui.vue3';
import { defineStore } from 'ui.vue3.pinia';

import { PORT_TYPES } from '../../../shared/constants';
import { syncAllUsages, syncUsages } from '../lib/usage-sync.ts';
import { nextOutputId } from '../lib/contract-ids.ts';
import { activityDependencies, inputAvailabilityLoss, referencePaths, references } from '../lib/input-availability.ts';

function endpointExists(definition, endpoint, direction)
{
	const types = direction === PORT_TYPES.input
		? [PORT_TYPES.input, PORT_TYPES.inputRelation]
		: [PORT_TYPES.output, PORT_TYPES.outputRelation];

	return definition.blocks.some((block) => (block.ports ?? []).some((port) => {
		return `${block.activity?.Name ?? block.id}:${port.id}` === endpoint && types.includes(port.type);
	}));
}

function outputSourceExists(definition, source)
{
	const match = Type.isString(source)
		? /^\s*{=\s*(\w+)\s*:\s*([\w.]+)(?:\s*>[^}]+)?\s*}\s*$/i.exec(source) : null;
	const pair = match ? [match[1], match[2]] : (Array.isArray(source) && source.length === 2 ? source : null);
	if (!pair)
	{
		return false;
	}
	// The engine resolves Base.Field through the base property when no whole key matches.
	const base = Type.isString(pair[1]) && pair[1].includes('.') ? pair[1].slice(0, pair[1].indexOf('.')) : null;
	const exists = (activities) => activities.some((activity) => {
		return (activity.Name === pair[0] && (activity.ReturnProperties ?? [])
			.some((property) => property.Id === pair[1] || property.Id === base)) || exists(activity.Children ?? []);
	});

	return exists(definition.blocks.map(({ activity }) => activity).filter(Boolean));
}

function editDependencies(definitionId, before, after, graph)
{
	const issues = [];
	const usages = graph.blocks.filter((block) => block.activity?.Type === 'NodeSubWorkflowActivity'
		&& block.activity.Properties?.DefinitionId === definitionId);
	issues.push(...inputAvailabilityLoss(before, after));
	const add = (parameter, usage, reference, dependencies = []) => issues.push({
		code: 'TEMPLATE_BLOCK_DEPENDENCY',
		templateBlockId: definitionId,
		activityName: usage?.activity?.Name ?? '',
		parameter,
		reference,
		...(dependencies.length > 0 ? { dependencies } : {}),
	});
	for (const id of Object.keys(before.contract.Inputs ?? {}))
	{
		if (!Object.hasOwn(after.contract.Inputs ?? {}, id)
			&& (references(before.blocks, 'TemplateBlockInput', id)
				|| references(before.contract.Outputs, 'TemplateBlockInput', id)))
		{
			const consumers = [
				...activityDependencies(
					before.blocks.map(({ activity }) => activity).filter(Boolean),
					'TemplateBlockInput',
					id,
				),
				...referencePaths(before.contract.Outputs, 'TemplateBlockInput', id, 'Outputs')
					.map((parameter) => ({ parameter, fieldId: id })),
			];
			const dependencies = usages.length > 0
				? usages.flatMap((usage) => consumers.map((consumer) => ({
					...consumer, usageId: usage.activity.Name,
				})))
				: consumers;
			add(`Inputs.${id}`, null, `{=TemplateBlockInput:${id}}`, dependencies);
		}
	}

	for (const [direction, endpointKey, portType, blockKey, portKey] of [
		['ControlInputs', 'Targets', 'input', 'targetBlockId', 'targetPortId'],
		['ControlOutputs', 'Sources', 'output', 'sourceBlockId', 'sourcePortId'],
	])
	{
		for (const port of before.contract[direction] ?? [])
		{
			const replacement = (after.contract[direction] ?? []).find(({ Id }) => Id === port.Id);
			const valid = replacement && replacement[endpointKey]?.length > 0
				&& replacement[endpointKey].every((endpoint) => endpointExists(after, endpoint, portType));
			const wasValid = port[endpointKey]?.length > 0
				&& port[endpointKey].every((endpoint) => endpointExists(before, endpoint, portType));
			if (!replacement || (wasValid && !valid))
			{
				for (const usage of usages)
				{
					if (graph.connections.some((connection) => connection[blockKey] === usage.id
						&& connection[portKey] === port.Id))
					{
						add(`${direction}.${port.Id}`, usage, port[endpointKey]);
					}
				}
			}
		}
	}

	for (const [id, output] of Object.entries(before.contract.Outputs ?? {}))
	{
		const replacement = after.contract.Outputs?.[id];
		if (!replacement || (outputSourceExists(before, output.Source)
			&& !outputSourceExists(after, replacement.Source)))
		{
			for (const usage of usages)
			{
				if (references(graph.blocks, usage.activity.Name, id)
					|| references(graph.template, usage.activity.Name, id))
				{
					const consumers = [
						...activityDependencies(
							graph.blocks.map(({ activity }) => activity).filter(Boolean),
							usage.activity.Name,
							id,
						),
						...activityDependencies(graph.template, usage.activity.Name, id),
					];
					const dependencies = [...new Map(consumers.map((consumer) => [
						JSON.stringify(consumer), { ...consumer, usageId: usage.activity.Name },
					])).values()];
					add(`Outputs.${id}`, usage, `{=${usage.activity.Name}:${id}}`, dependencies);
				}
			}
		}
	}

	return issues;
}

const GEOMETRY_FIELDS = new Set(['position', 'dimensions']);

// The geometry a reported node carries over the node held, or null when it differs in anything else.
// The canvas copies a node it moves field by field, so every other field is still the same object.
function geometryChange(node, block)
{
	if (!Type.isPlainObject(block) || block.id !== node.id)
	{
		return null;
	}

	const change = {};
	for (const key of new Set([...Object.keys(node), ...Object.keys(block)]))
	{
		const value = toRaw(block[key]);
		if (!GEOMETRY_FIELDS.has(key))
		{
			if (Object.hasOwn(node, key) !== Object.hasOwn(block, key) || toRaw(node[key]) !== value)
			{
				return null;
			}
		}
		else if (JSON.stringify(node[key]) !== JSON.stringify(value))
		{
			if (!Type.isPlainObject(value))
			{
				return null;
			}

			change[key] = Runtime.clone(value);
		}
	}

	return change;
}

function replaceFields(target, source)
{
	Object.keys(target).forEach((key) => {
		if (!Object.hasOwn(source, key))
		{
			Reflect.deleteProperty(target, key);
		}
	});

	return Object.assign(target, source);
}

export const useTemplateBlocksStore = defineStore('bizprocdesigner-editor-template-blocks', {
	state: () => ({ definitions: {} }),
	actions: {
		setDefinitions(map, blocks) {
			const source = map ?? {};
			const definitions = Runtime.clone(source);
			Object.keys(source).forEach((id) => {
				const definition = source[id];
				if (definition && !Object.hasOwn(definition, 'description')
					&& Type.isString(this.getDefinition(id)?.description))
				{
					definitions[id].description = '';
				}
			});
			this.definitions = definitions;
			syncAllUsages(blocks, this.definitions);
		},
		getDefinition(id) {
			return Object.prototype.hasOwnProperty.call(this.definitions, id)
				? this.definitions[id] ?? null : null;
		},
		syncUsages(id, blocks, guard = null) {
			syncUsages(id, blocks, this.getDefinition(id), guard);
		},
		usageCount(id, blocks) {
			return blocks.filter((block) => block.activity?.Type === 'NodeSubWorkflowActivity'
				&& block.activity.Properties?.DefinitionId === id).length;
		},
		addOutput(definitionId, innerName, returnProperty, reservedId = null) {
			const definition = this.getDefinition(definitionId);
			const block = definition?.blocks.find(({ activity }) => activity?.Name === innerName);
			const property = block?.activity.ReturnProperties?.find(({ Id }) => Id === returnProperty.Id);
			if (!property)
			{
				return null;
			}

			const source = `{=${innerName}:${property.Id}}`;
			const outputs = definition.contract.Outputs ?? {};
			const id = reservedId ?? nextOutputId(definition.contract);
			if (Object.hasOwn(outputs, id) || Object.values(outputs).some((output) => output.Source === source))
			{
				return null;
			}

			const descriptor = Runtime.clone(property);
			delete descriptor.Id;
			definition.contract.Outputs = { ...outputs, [id]: { ...descriptor, Source: source } };

			return id;
		},
		updateInnerActivity(definitionId, blockId, activity) {
			const block = this.getDefinition(definitionId)?.blocks.find(({ id }) => id === blockId);
			if (block)
			{
				block.activity = Runtime.clone(activity);
			}
		},
		setInnerPorts(definitionId, blockId, ports) {
			const block = this.getDefinition(definitionId)?.blocks.find(({ id }) => id === blockId);
			if (block)
			{
				block.ports = Runtime.clone(ports);
			}
		},
		setInnerOutputVisibility(definitionId, blockId, outputVisibility) {
			const blocks = this.getDefinition(definitionId)?.blocks ?? [];
			const index = blocks.findIndex(({ id }) => id === blockId);
			if (index !== -1)
			{
				const block = blocks[index];
				block.node = { ...block.node, outputVisibility: Runtime.clone(outputVisibility) };
			}
		},
		setInnerConnections(definitionId, connections) {
			const definition = this.getDefinition(definitionId);
			if (definition)
			{
				definition.connections = Runtime.clone(connections);
			}
		},
		deleteInnerPortConnections(definitionId, blockId, portId) {
			const definition = this.getDefinition(definitionId);
			if (!definition)
			{
				return;
			}

			definition.connections = definition.connections.filter((connection) => {
				const isSource = connection.sourceBlockId === blockId && connection.sourcePortId === portId;
				const isTarget = connection.targetBlockId === blockId && connection.targetPortId === portId;

				return !isSource && !isTarget;
			});
		},
		prepareEdit(definitionId, change, graph, confirmedGraph = null) {
			const before = this.getDefinition(definitionId);
			if (!before)
			{
				return null;
			}

			const after = Runtime.clone(before);
			change(after);
			const issues = editDependencies(definitionId, before, after, graph);
			let previousById = null;
			let blocksById = null;
			const hasPort = (blockId, portId) => (blocksById.get(blockId) ?? [])
				.some((block) => block.ports.some(({ id }) => id === portId));

			for (const connection of after.connections)
			{
				// The first one of an id wins, as a search over the list would find it.
				previousById ??= before.connections.reduce((map, item) => {
					return map.has(item.id) ? map : map.set(item.id, item);
				}, new Map());
				const old = previousById.get(connection.id);
				if (JSON.stringify(old) === JSON.stringify(connection))
				{
					continue;
				}

				blocksById ??= after.blocks.reduce((map, block) => {
					return map.set(block.id, [...(map.get(block.id) ?? []), block]);
				}, new Map());
				if (!hasPort(connection.sourceBlockId, connection.sourcePortId)
					|| !hasPort(connection.targetBlockId, connection.targetPortId))
				{
					issues.push({ code: 'TEMPLATE_BLOCK_INVALID_CONNECTION', parameter: `connections.${connection.id}` });
				}
			}

			if (after.blocks.some((block) => block.activity?.Type === 'NodeSubWorkflowActivity'))
			{
				issues.push({ code: 'TEMPLATE_BLOCK_NESTING_UNSUPPORTED', templateBlockId: definitionId, parameter: 'blocks' });
			}

			if (confirmedGraph)
			{
				const confirmedDefinition = confirmedGraph.templateBlocks?.[definitionId] ?? before;
				issues.push(...editDependencies(definitionId, confirmedDefinition, after, confirmedGraph));
			}

			return { definitionId, before: Runtime.clone(before), after, issues };
		},
		applyEdit(candidate, blocks) {
			if (!candidate || candidate.issues.length > 0
				|| JSON.stringify(this.getDefinition(candidate.definitionId)) !== JSON.stringify(candidate.before))
			{
				return false;
			}

			// Written into the objects already held: a save of an inner node finds its node by the object of the
			// node and of its definition (see captureNodeIdentity), so a replaced object would lose every save
			// still in flight.
			const definition = this.definitions[candidate.definitionId];
			const after = Runtime.clone(candidate.after);
			const nodes = new Map(definition.blocks.map((block) => [block.id, block]));
			after.blocks = after.blocks.map((block) => {
				const node = nodes.get(block.id);

				return node ? replaceFields(node, block) : block;
			});
			replaceFields(definition, after);
			this.syncUsages(candidate.definitionId, blocks);

			return true;
		},
		// A move or a resize leaves the contract, the connections and the usages as they were, so it needs
		// no guarded edit: the geometry goes into the nodes already held, as applyEdit writes them.
		// Null when the reported list differs in anything but the geometry of its nodes.
		applyGeometry(definitionId, blocks) {
			const definition = this.getDefinition(definitionId);
			if (!definition || !Array.isArray(blocks) || definition.blocks.length !== blocks.length)
			{
				return null;
			}

			const changes = [];
			for (const [index, node] of definition.blocks.entries())
			{
				const block = toRaw(blocks[index]);
				const change = toRaw(node) === block ? {} : geometryChange(toRaw(node), block);
				if (change === null)
				{
					return null;
				}

				if (Object.keys(change).length > 0)
				{
					changes.push([node, change]);
				}
			}

			if (changes.length === 0)
			{
				return false;
			}

			changes.forEach(([node, change]) => Object.assign(node, change));
			// A new list, as applyEdit leaves one: the canvas rereads its model only when the list is replaced.
			definition.blocks = [...toRaw(definition.blocks)];

			return true;
		},
		addDefinition(definition) {
			this.definitions[definition.id] = Runtime.clone(definition);
		},
		removeDefinition(id, blocks) {
			if (this.usageCount(id, blocks) > 0)
			{
				return false;
			}

			delete this.definitions[id];

			return true;
		},
		buildInputPseudoBlock(definitionId) {
			const definition = this.getDefinition(definitionId);
			if (!definition)
			{
				return null;
			}

			return {
				id: 'TemplateBlockInput',
				activity: {
					Name: 'TemplateBlockInput',
					Properties: { Title: definition.title },
					ReturnProperties: Object.entries(definition.contract.Inputs ?? {}).map(([Id, input]) => ({
						...Runtime.clone(input), Id,
					})),
				},
			};
		},
	},
});
