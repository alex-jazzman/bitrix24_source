import { Type } from 'main.core';
import { NODE_BLOCK_TYPES, type BlockDescriptor, type NodeBlockType } from './types';
import { type AvailableBlocks } from '../types';

/** Internal registry: type → BlockDescriptor */
const registry: Map<NodeBlockType, BlockDescriptor> = new Map();

/**
 * registerBlock — additive block registration in the registry.
 */
export const registerBlock = (descriptor: BlockDescriptor): void => {
	registry.set(descriptor.type, descriptor);
};

/**
 * getBlockDescriptor — retrieve a descriptor by type.
 */
export const getBlockDescriptor = (type: NodeBlockType): ?BlockDescriptor => {
	return registry.get(type) ?? null;
};

/**
 * getAvailableBlockDescriptors — intersection of:
 *   registered ∩ available:true ∩ surface ∩ applies(ctx)
 * Result is sorted by sort.
 * An unregistered but available:true type is silently ignored — the frontend does not crash.
 */
export const getAvailableBlockDescriptors = (
	availableBlocks: AvailableBlocks,
	ctx: { surface: 'rules' | 'basic', currentRuleType?: string },
): BlockDescriptor[] => {
	const { surface, currentRuleType = '' } = ctx;
	const result: BlockDescriptor[] = [];

	registry.forEach((descriptor) => {
		// Check availability against the server descriptor
		const blockEntry = availableBlocks[descriptor.type];
		if (!blockEntry?.available)
		{
			return;
		}

		// Check surface
		if (!descriptor.surfaces.includes(surface))
		{
			return;
		}

		// Check the applies predicate
		if (descriptor.applies && !descriptor.applies({ currentRuleType }))
		{
			return;
		}

		result.push(descriptor);
	});

	result.sort((a, b) => a.sort - b.sort);

	return result;
};

/**
 * hasNoRulesSurface — whether the node has nothing on the rules surface but its general settings: the
 * server offers base-settings and no other registered block of the rules surface, no relations, and the
 * node does not manage its inputs. Read off availableBlocks alone (after the runtime gates of the
 * server), never off the kind of the node. The applies predicates are skipped on purpose: they answer
 * for a rule, and this is a question about the node.
 * An empty or missing descriptor (the legacy default) never counts: there base-settings is unavailable.
 */
export const hasNoRulesSurface = (
	availableBlocks: ?AvailableBlocks,
	ctx: { managesInputs: boolean },
): boolean => {
	if (!Type.isObject(availableBlocks) || Object.keys(availableBlocks).length === 0)
	{
		return false;
	}

	if (ctx.managesInputs !== false)
	{
		return false;
	}

	if (
		availableBlocks[NODE_BLOCK_TYPES.BASE_SETTINGS]?.available !== true
		|| availableBlocks[NODE_BLOCK_TYPES.RELATIONS]?.available === true
	)
	{
		return false;
	}

	for (const descriptor of registry.values())
	{
		if (
			descriptor.type !== NODE_BLOCK_TYPES.BASE_SETTINGS
			&& descriptor.surfaces.includes('rules')
			&& availableBlocks[descriptor.type]?.available === true
		)
		{
			return false;
		}
	}

	return true;
};

/**
 * normalizeAvailableBlocks — builds AvailableBlocks from the loaded descriptor, or falls back to
 * the legacy default when the server did not send availableBlocks (transition period).
 *
 * Legacy default:
 *   condition + action + output = true
 *   filter = filterSupported
 *   loop = false - the loop is a block of the server descriptor only, a node without one cannot save it
 *   relations = false - relations exist only where the server declares them, so a node arriving
 *     without a descriptor has none
 *   everything else = false
 */
export const normalizeAvailableBlocks = (
	loaded: ?AvailableBlocks,
	fallbackCtx: {
		filterSupported?: boolean,
	} = {},
): AvailableBlocks => {
	if (Type.isObject(loaded) && Object.keys(loaded).length > 0)
	{
		return loaded;
	}

	// Legacy default: preserve the prior node behaviour until the server descriptor arrives
	const { filterSupported = false } = fallbackCtx;

	return {
		[NODE_BLOCK_TYPES.BASE_SETTINGS]: { available: false, constraints: null },
		[NODE_BLOCK_TYPES.CONDITION]: { available: true, constraints: null },
		[NODE_BLOCK_TYPES.ACTION]: { available: true, constraints: null },
		[NODE_BLOCK_TYPES.FILTER]: { available: filterSupported, constraints: null },
		[NODE_BLOCK_TYPES.OUTPUT]: { available: true, constraints: null },
		[NODE_BLOCK_TYPES.GROUP]: { available: false, constraints: null },
		[NODE_BLOCK_TYPES.RELATIONS]: { available: false, constraints: null },
		[NODE_BLOCK_TYPES.STORAGES]: { available: false, constraints: null },
		[NODE_BLOCK_TYPES.LOOP]: { available: false, constraints: null },
	};
};
