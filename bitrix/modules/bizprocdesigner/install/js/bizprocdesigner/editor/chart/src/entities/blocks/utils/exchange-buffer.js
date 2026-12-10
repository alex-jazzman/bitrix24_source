import { Type } from 'main.core';
import { type DiagramBlockIdMap } from 'bizprocdesigner.block-diagram';

import { type ActivityData, type Block, type Connection } from '../../../shared/types';
import { createUniqueId } from '../../../shared/utils/create-unique-id';
import { withCollapsedMembersRemapped } from '../lib/frame-collapsed-members.ts';
import { remapOutputVisibility } from '../../../shared/utils/output-visibility.ts';
import { withLaneActivitiesKept } from '../lib/pool-lane-lists.ts';

type ActivityId = string;
type ActivityIds = Set<ActivityId>;
type ActivityIdsReplaceMap = Map<ActivityId, ActivityId>;

type BlocksContent = {
	blocks: Block[],
	connections: Connection[],
};

function addActivityIdsToSet(activity: ActivityData, activityIds: ActivityIds): void
{
	if (!Type.isObject(activity))
	{
		return;
	}

	if (Type.isStringFilled(activity?.Name))
	{
		activityIds.add(activity.Name);
	}

	[activity.Properties?.Rules, activity.Properties?.Relations].forEach((rules) => {
		Object.values(rules ?? {}).forEach((rule) => {
			(rule.ruleCards ?? []).forEach((card) => {
				(card.constructions ?? []).forEach((construction) => {
					// A filter keeps its id in the copy: the results it publishes (`<filterId>`,
					// `<filterId>_all`) and the actions reading `{=<filterId>:Document}` are named
					// after it, and expressions are copied as they are.
					if (construction.type === 'filter')
					{
						return;
					}

					if (Type.isStringFilled(construction.id))
					{
						activityIds.add(construction.id);
					}

					addActivityIdsToSet(construction.expression?.activityData, activityIds);
				});
			});
		});
	});

	if (Type.isArrayFilled(activity?.Children))
	{
		activity.Children.forEach((child: ActivityData): void => addActivityIdsToSet(child, activityIds));
	}
}

/**
 * Rewrites the domain references of a fragment the canvas has already re-identified: its blocks and
 * connections carry new ids, and blockIdMap says which block id replaced which. Seeding the
 * replacement map with that map is what keeps an activity named exactly like the block it belongs
 * to; the nested activity names, which the canvas knows nothing about, get ids of their own. A copied
 * pool lists only the blocks of the same copy: the rest of its lists still name the original ones, and
 * so does a copied collapsed frame.
 */
export function rewriteActivityIds(target: BlocksContent, blockIdMap: DiagramBlockIdMap): BlocksContent
{
	const content = replaceActivityIds(target, makeReplaceMap(target.blocks, blockIdMap));
	const copiedIds = new Set(content.blocks.map((block: Block): string => block.id));

	const blocks = withCollapsedMembersRemapped(withLaneActivitiesKept(content.blocks, copiedIds), blockIdMap);

	return { ...content, blocks };
}

function makeReplaceMap(blocks: Array<Block>, blockIdMap: DiagramBlockIdMap): ActivityIdsReplaceMap
{
	const replaceMap: ActivityIdsReplaceMap = new Map();

	blockIdMap.forEach((newId: ActivityId, oldId: ActivityId): void => {
		if (Type.isStringFilled(oldId))
		{
			replaceMap.set(oldId, newId);
		}
	});

	const activityIds: ActivityIds = new Set();
	blocks.forEach((block: Block): void => addActivityIdsToSet(block?.activity, activityIds));

	activityIds.forEach((id: ActivityId): void => {
		if (!replaceMap.has(id))
		{
			replaceMap.set(id, createUniqueId());
		}
	});

	return replaceMap;
}

function replacePortReference(reference: mixed, replaceMap: ActivityIdsReplaceMap): mixed
{
	if (Array.isArray(reference))
	{
		return reference.map((item) => replacePortReference(item, replaceMap));
	}

	const separator = Type.isString(reference) ? reference.lastIndexOf(':') : -1;
	const name = separator > 0 ? reference.slice(0, separator) : null;

	return replaceMap.has(name) ? `${replaceMap.get(name)}${reference.slice(separator)}` : reference;
}

/**
 * A complex node wires its children by `<activity>:<port>` references: in the keys of OutputNames,
 * in the values of InputNames and in Links. The quoted replacement leaves them on the original
 * children, so the copy would lose which child ends which output.
 */
function replaceChildPortReferences(activity: ActivityData, replaceMap: ActivityIdsReplaceMap): void
{
	const properties = activity?.Properties;
	if (!Type.isPlainObject(properties))
	{
		return;
	}

	if (Type.isPlainObject(properties.OutputNames))
	{
		properties.OutputNames = Object.fromEntries(Object.entries(properties.OutputNames).map(
			([reference, port]) => [replacePortReference(reference, replaceMap), port],
		));
	}

	if (Array.isArray(properties.InputNames))
	{
		properties.InputNames = replacePortReference(properties.InputNames, replaceMap);
	}
	else if (Type.isPlainObject(properties.InputNames))
	{
		properties.InputNames = Object.fromEntries(Object.entries(properties.InputNames).map(
			([port, references]) => [port, replacePortReference(references, replaceMap)],
		));
	}

	if (Array.isArray(properties.Links))
	{
		properties.Links = replacePortReference(properties.Links, replaceMap);
	}
}

function replaceActivityIds(target: BlocksContent, replaceMap: ActivityIdsReplaceMap): BlocksContent
{
	let serialized = JSON.stringify(target);

	for (const [pattern, replacement] of replaceMap.entries())
	{
		// Quoted on both sides on purpose: a whole string equal to the id is rewritten wherever it
		// sits, while a reference inside an expression keeps pointing at the original block.
		serialized = serialized.replaceAll(`"${pattern}"`, `"${replacement}"`);
	}

	const copy = JSON.parse(serialized);
	copy.blocks.forEach((block) => replaceChildPortReferences(block?.activity, replaceMap));
	copy.blocks = copy.blocks.map((block, index) => {
		const state = target.blocks[index]?.node?.outputVisibility;
		if (state !== undefined)
		{
			return { ...block, node: { ...block.node, outputVisibility: remapOutputVisibility(state, replaceMap) } };
		}

		return block;
	});

	return copy;
}
