import { Type } from 'main.core';
import { flattenActivityChildren } from './activity-tree';
import { createOutputSelectionPredicate, getOutputKeyId } from './output-visibility.ts';

export function hasCompleteOutputDescription(activity)
{
	return Array.isArray(activity?.ReturnProperties)
		&& (activity.Children ?? []).every((child) => hasCompleteOutputDescription(child));
}

function getPublications(activity)
{
	const publications = [];
	const collections = [
		{ rules: activity.Properties?.Rules, kind: 'filter' },
		{ rules: activity.Properties?.Relations, kind: 'relation' },
	];
	collections.forEach(({ rules, kind }) => {
		Object.entries(rules ?? {}).forEach(([inputPortId, portRule]) => {
			const cards = portRule.ruleCards ?? [];
			const ruleOutputPortIds = kind === 'filter' ? [...new Set(cards.flatMap((card) => (
				(card.constructions ?? [])
					.filter((item) => item.type === 'output')
					.map((item) => item.expression?.portId)
					.filter((id) => Type.isStringFilled(id))
			)))] : [];
			const heads = kind === 'relation'
				? cards.flatMap((card) => card.constructions ?? []).filter((item) => item.type === 'base-settings')
				: [];
			cards.forEach((card) => {
				const constructions = card.constructions ?? [];
				const cardOutputPortIds = [...new Set(constructions
					.filter((item) => item.type === 'output')
					.map((item) => item.expression?.portId)
					.filter((id) => Type.isStringFilled(id)))];
				const outputPortIds = kind === 'filter' && cardOutputPortIds.length === 0
					? ruleOutputPortIds : cardOutputPortIds;
				const sources = constructions.filter((item) => (
					item.type === 'action' || item.type === 'loop'
					|| (kind === 'filter' && ['filter', 'base-settings'].includes(item.type))
				));
				[...heads, ...sources].forEach((item) => {
					const ownerId = item.expression?.activityData?.Name ?? item.expression?.rawActivityData?.id ?? item.id;
					if (Type.isStringFilled(ownerId) && Type.isStringFilled(item.id)
						&& (kind === 'filter' || outputPortIds.length > 0))
					{
						publications.push({ ownerId, publicationOwnerId: item.id, inputPortId, outputPortIds, kind });
					}
				});
			});
		});
	});

	return publications;
}

function addEntry(context, property, expressionSourceId, key, ports)
{
	const { block, complex, outputPortIds, represented, entries } = context;
	const availablePorts = ports.filter((id) => outputPortIds.includes(id));
	const logicalPorts = complex ? [...new Set(availablePorts)] : [null];
	logicalPorts.forEach((outputPortId) => {
		const outputKey = { outputPortId, ...key };
		const identity = JSON.stringify([expressionSourceId, property.Id, outputKey]);
		if (represented.has(identity))
		{
			return;
		}

		represented.add(identity);
		entries.push({
			sourceNodeId: block.id,
			key: outputKey,
			property,
			expression: `{=${expressionSourceId}:${property.Id}}`,
			relatedPortsIds: complex ? [outputPortId] : outputPortIds,
			selected: context.isSelected(outputKey),
		});
	});
}

function getRelationPublications(context, ownerId, aliasId)
{
	const matching = context.publications.filter((item) => item.kind === 'relation' && item.ownerId === ownerId);
	const specific = matching.filter((item) => aliasId.startsWith(`Relation_${item.inputPortId}_`));

	return specific.length > 0 ? specific : matching;
}

function ownOwner(context, id)
{
	return [context.block.id, context.activity.Name].includes(id) ? null : id;
}

function addRelationProperty(context, property, source, isHost, origins, ports)
{
	origins.forEach(([aliasId, origin]) => {
		const ownerId = origin.SourceActivity;
		if (!Type.isStringFilled(ownerId) || !Type.isStringFilled(origin.SourceProperty))
		{
			return;
		}

		const publishers = getRelationPublications(context, ownerId, aliasId);
		const key = { kind: 'relation', ownerId: ownOwner(context, ownerId), propertyCode: origin.SourceProperty };
		const expressionSourceId = isHost ? context.block.id : source.Name;
		if (publishers.length === 0 && !context.authoritativeRelations)
		{
			addEntry(
				context,
				property,
				expressionSourceId,
				{ ...key, publicationOwnerId: null },
				context.childOutputs.get(ownerId) ?? ports,
			);
		}

		publishers.forEach((publisher) => addEntry(context, property, expressionSourceId, {
			...key, publicationOwnerId: publisher.publicationOwnerId,
		}, publisher.outputPortIds));
	});
}

function addActivityProperties(context, source, ports, isHost)
{
	const { relationMap, filterMap, filterOwners, block } = context;
	const properties = Array.isArray(source.ReturnProperties) ? source.ReturnProperties : [];
	properties.forEach((property) => {
		if (!Type.isStringFilled(property?.Id))
		{
			return;
		}

		const relation = isHost ? relationMap[property.Id] : null;
		const childAliases = isHost ? [] : Object.entries(relationMap).filter(([, origin]) => (
			origin.SourceActivity === source.Name && origin.SourceProperty === property.Id
		));
		if (relation || childAliases.length > 0)
		{
			const origins = relation ? [[property.Id, relation]] : childAliases;
			addRelationProperty(context, property, source, isHost, origins, ports);

			return;
		}

		const filterOwner = isHost && Object.hasOwn(filterMap, property.Id)
			? filterOwners.find((id) => property.Id === id || property.Id.startsWith(`${id}_`))
			: null;
		if (filterOwner)
		{
			addFilterProperty(context, property, filterOwner, ports);

			return;
		}

		addEntry(context, property, isHost ? block.id : source.Name, {
			kind: 'activity',
			ownerId: isHost ? null : ownOwner(context, source.Name),
			publicationOwnerId: null,
			propertyCode: property.Id,
		}, ports);
	});
}

function addFilterProperty(context, property, ownerId, ports)
{
	const { publications, authoritativeRules, block, complex } = context;
	const matching = publications.filter((item) => item.kind === 'filter' && item.ownerId === ownerId);
	if (matching.length === 0 && authoritativeRules)
	{
		return;
	}

	const publishedPorts = matching.flatMap((item) => item.outputPortIds);
	const availablePorts = matching.length === 0 || (publishedPorts.length === 0 && complex === false)
		? ports : publishedPorts;
	addEntry(context, property, block.id, {
		kind: 'filter',
		ownerId,
		publicationOwnerId: null,
		propertyCode: property.Id.slice(ownerId.length),
	}, availablePorts);
}

function getInheritedChildPorts(context)
{
	const { activity, authoritativeRules, childOutputs, publications, outputPortIds } = context;
	if (!authoritativeRules || !Object.hasOwn(activity.Properties ?? {}, 'OutputNames'))
	{
		return outputPortIds;
	}

	return [...new Set([
		...[...childOutputs.values()].flat(),
		...publications.flatMap((publication) => publication.outputPortIds),
	])].filter((id) => outputPortIds.includes(id));
}

function addChildren(context, children, inheritedPorts, parentPublished = false, throughContainer = false)
{
	const orderedChildren = [
		...children.filter((child) => context.childOutputs.has(child.Name)),
		...children.filter((child) => !context.childOutputs.has(child.Name)),
	];
	orderedChildren.forEach((child) => {
		const rulePublications = context.publications.filter((item) => (
			item.kind === 'filter' && item.ownerId === child.Name
		));
		const ports = rulePublications.length > 0
			? rulePublications.flatMap((item) => item.outputPortIds)
			: (context.childOutputs.get(child.Name) ?? inheritedPorts);
		const hasRules = context.hasFilterRules || context.hasRelationRules;
		const hasPublication = context.publications.some((item) => item.ownerId === child.Name);
		if (!hasRules || hasPublication || throughContainer)
		{
			addActivityProperties(context, child, ports, false);
		}
	});
	orderedChildren.forEach((child) => {
		const ports = context.childOutputs.get(child.Name) ?? inheritedPorts;
		const hasPublication = context.publications.some((item) => item.ownerId === child.Name);
		const isContainer = parentPublished && !hasPublication && child.ReturnProperties?.length === 0;
		addChildren(context, child.Children ?? [], ports, hasPublication, throughContainer || isContainer);
	});
}

export function buildOutgoingCatalog(block, activityData)
{
	const activity = activityData ?? block.activity;
	if (!activity)
	{
		return [];
	}

	const publications = getPublications(activity);
	const complete = hasCompleteOutputDescription(activity);
	const authoritativeRules = complete && Object.hasOwn(activity.Properties ?? {}, 'Rules');
	// Partial legacy blocks omit ports; an explicit list remains authoritative.
	const outputPortIds = [...new Set(block.ports === undefined
		? [
			...Object.values(activity.Properties?.OutputNames ?? {}).map((number) => `o${number}`),
			...publications.flatMap((publication) => publication.outputPortIds),
		]
		: (block.ports ?? []).filter((port) => ['output', 'outputRelation'].includes(port.type) && !port.isDraft)
			.map((port) => port.id))];
	const filterMap = activity.Properties?.FilterReturnPropertiesMap ?? {};
	const filterOwners = [...new Set([
		...publications.filter((item) => item.kind === 'filter').map((item) => item.ownerId),
		...Object.keys(filterMap).filter((id) => Object.hasOwn(filterMap, `${id}_all`)),
	])].sort((left, right) => right.length - left.length);
	const childOutputs = new Map();
	Object.entries(activity.Properties?.OutputNames ?? {}).forEach(([name, portNumber]) => {
		const ownerId = name.split(':')[0];
		const ports = childOutputs.get(ownerId) ?? [];
		ports.push(`o${portNumber}`);
		childOutputs.set(ownerId, ports);
	});
	const context = {
		block,
		activity,
		isSelected: createOutputSelectionPredicate(block.node?.outputVisibility),
		outputPortIds,
		publications,
		authoritativeRules,
		authoritativeRelations: complete && Object.hasOwn(activity.Properties ?? {}, 'Relations'),
		filterMap,
		filterOwners,
		hasFilterRules: Object.values(activity.Properties?.Rules ?? {})
			.some((rule) => Array.isArray(rule?.ruleCards)),
		hasRelationRules: Object.values(activity.Properties?.Relations ?? {})
			.some((rule) => Array.isArray(rule?.ruleCards)),
		childOutputs,
		complex: block.type === 'complex',
		relationMap: activity.Properties?.RelationReturnPropertiesMap ?? {},
		entries: [],
		represented: new Set(),
	};
	addActivityProperties(context, activity, outputPortIds, true);
	if (context.complex)
	{
		addChildren(context, activity.Children ?? [], getInheritedChildPorts(context));
	}

	return context.entries;
}

export function getCanonicalOutputs(entries)
{
	const canonical = new Map();
	entries.forEach((entry) => {
		// A host alias and the child result it publishes share a key, but both references stay available.
		const id = JSON.stringify([entry.sourceNodeId, getOutputKeyId(entry.key), entry.expression]);
		const previous = canonical.get(id);
		const ownsExpression = entry.key.ownerId && entry.expression.startsWith(`{=${entry.key.ownerId}:`);
		if (!previous || ownsExpression)
		{
			canonical.set(id, entry);
		}
	});

	return [...canonical.values()];
}

export function getSuggestedOutputs(context)
{
	const entries = (context?.ancestors ?? []).flatMap(({ block, connections }) => (
		buildOutgoingCatalog(block).filter((entry) => entry.selected).flatMap((entry) => {
			const targetInputs = [...new Set(block.ports === undefined && block.type !== 'complex'
				? Object.values(connections).flat()
				: entry.relatedPortsIds.flatMap((id) => connections[id] ?? []))];

			return targetInputs.length > 0 ? [{ ...entry, relatedPortsIds: targetInputs }] : [];
		})
	));
	const localEntries = (context?.localBlocks ?? []).flatMap((block) => (
		[block, ...flattenActivityChildren(block.activity).map((activity) => ({ ...block, id: activity.Name, activity }))]
			.flatMap((source) => buildOutgoingCatalog({
				...source,
				type: 'activity',
				node: { ...source.node, outputVisibility: undefined },
			}).map((entry) => ({ ...entry, sourceNodeId: block.id })))
	));

	return getCanonicalOutputs([...localEntries, ...entries]);
}

export function groupOutputEntries(block, entries)
{
	const groups = new Map();
	const findActivity = (activity, name) => {
		if (activity?.Name === name)
		{
			return activity;
		}

		return (activity?.Children ?? []).map((child) => findActivity(child, name)).find(Boolean);
	};
	entries.forEach((entry) => {
		const expressionSourceId = entry.expression.slice(2, entry.expression.lastIndexOf(':'));
		let outputPortId = entry.key.outputPortId;
		if (block.ports === undefined && block.type === 'complex' && entry.key.kind === 'activity')
		{
			const isOutputActivity = Object.keys(block.activity?.Properties?.OutputNames ?? {})
				.some((name) => name.split(':')[0] === expressionSourceId);
			outputPortId = expressionSourceId === block.id ? undefined : (isOutputActivity ? outputPortId : null);
		}

		const id = JSON.stringify([outputPortId, expressionSourceId, entry.key.ownerId]);
		if (!groups.has(id))
		{
			const activity = findActivity(block.activity, expressionSourceId) ?? block.activity;
			groups.set(id, {
				block: {
					...block,
					id: expressionSourceId,
					activity: { ...activity, Properties: { ...activity?.Properties }, ReturnProperties: [] },
				},
				outputPortId,
				entries: [],
			});
		}

		const group = groups.get(id);
		group.entries.push(entry);
		if (block.ports !== undefined
			|| !group.block.activity.ReturnProperties.some((property) => property.Id === entry.property.Id))
		{
			group.block.activity.ReturnProperties.push(entry.property);
		}
	});

	return [...groups.values()];
}
