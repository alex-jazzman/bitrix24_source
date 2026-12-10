import { Type } from 'main.core';

import { inputsForPort } from './input-rules.ts';

function isReference(referenceObject, referenceField, object, field)
{
	if (!Type.isString(referenceObject) || !Type.isString(referenceField))
	{
		return false;
	}

	const suffix = object.toLowerCase() === 'templateblockinput' ? /_printable$/i : /_printable$/;
	const nativeField = referenceField.replace(suffix, '').toLowerCase();
	const ownField = field.toLowerCase();

	return referenceObject.toLowerCase() === object.toLowerCase()
		&& (nativeField === ownField || nativeField.startsWith(`${ownField}.`));
}

function decodedRules(value, path)
{
	if (path.endsWith('.Rules'))
	{
		try
		{
			const decoded = JSON.parse(value);

			return Type.isObjectLike(decoded) ? decoded : null;
		}
		catch
		{
			// Malformed JSON may still contain executable expression references.
		}
	}

	return null;
}

function collectReferences(value, path)
{
	if (Type.isString(value))
	{
		const decoded = decodedRules(value, path);
		if (decoded)
		{
			return collectReferences(decoded, path).map((reference) => ({ ...reference, parameter: path }));
		}
		const pattern = /{=\s*(\w+)\s*:\s*([\w.]+)(?:\s*>\s*[\w:]+(?:\s*,\s*\w+)?)?\s*}/gi;

		return [...value.matchAll(pattern)].map((match) => ({
			object: match[1], field: match[2], parameter: path,
		}));
	}

	if (!Type.isObjectLike(value))
	{
		return [];
	}

	const pair = Array.isArray(value) && value.length === 2;
	const object = pair ? value[0] : value.object;
	const field = pair ? value[1] : (value.fieldId ?? value.field);
	const own = Type.isString(object) && Type.isString(field) ? [{ object, field, parameter: path }] : [];

	return [...own, ...Object.entries(value).flatMap(([key, item]) => {
		const childPath = `${path}.${key}`;

		return [...collectReferences(key, childPath), ...collectReferences(item, childPath)];
	})];
}

export function referencePaths(value, object, field, path)
{
	return [...new Set(collectReferences(value, path)
		.filter((reference) => isReference(reference.object, reference.field, object, field))
		.map(({ parameter }) => parameter))]
	;
}

export function references(value, object, field)
{
	return referencePaths(value, object, field, '').length > 0;
}

export function activityDependencies(activities, object, fieldId)
{
	return (Array.isArray(activities) ? activities : []).flatMap((activity) => {
		const owner = activity.Name ? { activityName: activity.Name } : {};

		return [
			...referencePaths(activity.Properties, object, fieldId, 'Properties')
				.map((parameter) => ({ ...owner, parameter, fieldId })),
			...activityDependencies(activity.Children, object, fieldId),
		];
	});
}

function connect(edges, source, target)
{
	if (!edges.has(source))
	{
		edges.set(source, new Set());
	}
	edges.get(source).add(target);
}

function collectActivity(activity, activities, edges)
{
	activities.set(activity.Name, activity);
	for (const child of activity.Children ?? [])
	{
		connect(edges, activity.Name, child.Name);
		collectActivity(child, activities, edges);
	}
}

function connectLink(edges, link)
{
	if (!Array.isArray(link) || !Type.isString(link[0]) || !Type.isString(link[1]))
	{
		return;
	}
	const [source, sourcePort] = link[0].split(':');
	const [target, targetPort] = link[1].split(':');
	if ((/^o\d+$/.test(sourcePort) && /^i\d+$/.test(targetPort)) || /^a\d+$/.test(sourcePort))
	{
		connect(edges, source, target);
	}

	if (/^a\d+$/.test(targetPort))
	{
		connect(edges, target, source);
	}
}

function graphOf(definition)
{
	const activities = new Map();
	const names = new Map();
	const edges = new Map();
	for (const block of definition.blocks ?? [])
	{
		if (block.activity)
		{
			names.set(block.id, block.activity.Name);
			collectActivity(block.activity, activities, edges);
		}
	}
	const links = (definition.connections ?? []).map((connection) => [
		`${names.get(connection.sourceBlockId) ?? connection.sourceBlockId}:${connection.sourcePortId}`,
		`${names.get(connection.targetBlockId) ?? connection.targetBlockId}:${connection.targetPortId}`,
	]);
	for (const activity of activities.values())
	{
		if (Array.isArray(activity.Properties?.Links))
		{
			links.push(...activity.Properties.Links);
		}
	}

	links.forEach((link) => connectLink(edges, link));

	return { activities, edges };
}

function reachingPorts(ports, activities, edges)
{
	const reaching = new Map([...activities.keys()].map((name) => [name, []]));
	for (const port of ports)
	{
		const visited = new Set();
		const queue = (port.Targets ?? []).map((target) => target.split(':')[0]);
		while (queue.length > 0)
		{
			const name = queue.pop();
			if (visited.has(name) || !activities.has(name))
			{
				continue;
			}
			visited.add(name);
			reaching.get(name).push(port.Id);
			queue.push(...(edges.get(name) ?? []));
		}
	}

	return reaching;
}

/** null denotes an unresolved consumer; an existing unreachable activity has an empty port list. */
export function inputPortsReachingActivity(definition, activityName)
{
	const { activities, edges } = graphOf(definition);

	return reachingPorts(definition.contract.ControlInputs ?? [], activities, edges).get(activityName) ?? null;
}

function referenceIssues(reference, activityName, portIds, context)
{
	if (reference.object.toLowerCase() !== 'templateblockinput')
	{
		return [];
	}

	const field = reference.field.replace(/_printable$/i, '').split('.')[0];
	const fieldId = field;
	const known = context.fields.has(fieldId);

	return (!known && portIds.length === 0 ? [''] : portIds)
		.filter((portId) => !known || !Object.hasOwn(context.inputs.get(portId) ?? {}, fieldId))
		.map((portId) => ({
			code: 'TemplateBlockInputScope',
			message: 'Template block input is not available in this entry scope',
			definitionId: context.definitionId,
			activityName,
			parameter: reference.parameter,
			portId,
			fieldId,
			reason: known ? 'UNAVAILABLE' : 'UNKNOWN_FIELD',
		}))
	;
}

function defaultIssues(contract, ports, context)
{
	return ports.flatMap((port) => {
		const explicit = Object.hasOwn(port, 'Inputs');
		const fields = explicit ? port.Inputs : contract.Inputs ?? {};

		return Object.entries(fields).flatMap(([id, descriptor]) => {
			if (!Object.hasOwn(descriptor, 'Default') || (!explicit && descriptor.Type === 'document'))
			{
				return [];
			}
			const prefix = explicit ? `ControlInputs.${port.Id}.` : '';

			return collectReferences(descriptor.Default, `${prefix}Inputs.${id}.Default`)
				.flatMap((reference) => referenceIssues(reference, '', [port.Id], context));
		});
	});
}

export function inputAvailabilityIssues(definition)
{
	const { activities, edges } = graphOf(definition);
	const ports = definition.contract.ControlInputs ?? [];
	const context = {
		definitionId: definition.id,
		inputs: new Map(ports.map(({ Id }) => [Id, inputsForPort(definition.contract, Id)])),
		fields: new Set(Object.keys(definition.contract.Inputs ?? {})),
	};
	const reaching = reachingPorts(ports, activities, edges);
	const issues = [...activities].flatMap(([name, activity]) => {
		return collectReferences(activity.Properties, 'Properties')
			.flatMap((reference) => referenceIssues(reference, name, reaching.get(name), context));
	});
	for (const [id, output] of Object.entries(definition.contract.Outputs ?? {}))
	{
		issues.push(...collectReferences(output.Source, `Outputs.${id}.Source`)
			.flatMap((reference) => referenceIssues(reference, '', [...context.inputs.keys()], context)));
	}

	issues.push(...defaultIssues(definition.contract, ports, context));

	return [...new Map(issues.map((issue) => [JSON.stringify(issue), issue])).values()];
}

export function inputAvailabilityLoss(before, after)
{
	const hasRules = (definition) => (definition.contract.ControlInputs ?? [])
		.some((port) => Object.hasOwn(port, 'Inputs'));
	if (!hasRules(before) && !hasRules(after))
	{
		return [];
	}

	try
	{
		const issueKey = (issue) => JSON.stringify([
			issue.portId, issue.fieldId, issue.activityName, issue.parameter, issue.reason,
		]);
		const previous = new Set(inputAvailabilityIssues(before).map((issue) => issueKey(issue)));

		return inputAvailabilityIssues(after).filter((issue) => !previous.has(issueKey(issue)))
			.map((issue) => ({ ...issue, code: 'TemplateBlockDependency', kind: 'Inputs', dependencies: [issue] }));
	}
	catch (error)
	{
		if (!error.code)
		{
			throw error;
		}

		return [{
			code: error.code,
			message: error.message,
			definitionId: after.id,
			portId: error.portId,
			fieldId: error.fieldId,
			parameter: error.parameter,
		}];
	}
}
