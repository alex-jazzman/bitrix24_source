import { toRaw } from 'ui.vue3';

import { blocksToView, canvasViewOffsetY } from '../../../entities/blocks';
import { BLOCK_TYPES } from '../../../shared/constants';
import { canEditPoolLanes } from './can-edit-pool-lanes';

/**
 * @typedef {import('../../../shared/types').Block} Block
 * @typedef {{ blocks: Block[], scopeBlocks: Block[], graphRevision: number, templateBlockScope: unknown,
 * isWriteLocked: boolean, canvasBlockOffsetY?: number }} LayoutStore
 * @typedef {{ blocks: import('ui.vue3').Ref<Block[]>,
 * historyCurrentState: import('ui.vue3').Ref<{ blocks: Block[] }>,
 * replaceBlocks: (blocks: Block[]) => void }} LayoutEngine
 * @typedef {{ engine: LayoutEngine }} Consumer
 * @typedef {{ original: Block, planned: Block, before: Record<string, unknown>,
 * after: Record<string, unknown>, positionBefore: Record<string, unknown>,
 * positionAfter: Record<string, unknown> }} Member
 * @typedef {{ root: Block[], revision: number, members: Member[], pool: Block,
 * poolDimensionsBefore: Record<string, unknown>, poolNodeBefore: Record<string, unknown>,
 * poolDimensions: Record<string, unknown>, poolNode: Record<string, unknown>,
 * poolLanesBefore?: string, poolLanesAfter: string,
 * consumed: boolean, accepted: boolean, consumer?: Consumer }} Publication
 */

/** @type {WeakMap<LayoutStore, Publication>} */
const publications = new WeakMap();
/** @type {WeakMap<LayoutStore, Map<LayoutEngine, Set<Consumer>>>} */
const consumers = new WeakMap();

/** @param {LayoutStore} store @param {LayoutEngine} engine */
export function registerPoolLaneLayoutPublication(store, engine)
{
	const key = toRaw(store);
	const engines = consumers.get(key) ?? new Map();
	const owners = engines.get(engine) ?? new Set();
	const consumer = { engine };
	owners.add(consumer);
	engines.set(engine, owners);
	consumers.set(key, engines);

	return {
		apply: (candidate) => applyPoolLaneLayoutPublication(store, candidate, consumer),
		dispose: () => {
			owners.delete(consumer);
			if (owners.size === 0 && engines.get(engine) === owners)
			{
				engines.delete(engine);
			}

			if (engines.size === 0 && consumers.get(key) === engines)
			{
				consumers.delete(key);
			}
		},
	};
}

/** @param {object} value @returns {Record<string, unknown>} */
function fields(value)
{
	return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toRaw(item)]));
}

/** @param {object} actual @param {object} expected @param {string[]} except @returns {boolean} */
function sameFields(actual, expected, except = [])
{
	const actualFields = fields(actual);
	const expectedFields = fields(expected);
	const keys = Object.keys(actualFields).filter((key) => !except.includes(key));
	const expectedKeys = Object.keys(expectedFields).filter((key) => !except.includes(key));

	return keys.length === expectedKeys.length
		&& keys.every((key) => Object.prototype.hasOwnProperty.call(expectedFields, key)
			&& actualFields[key] === expectedFields[key])
	;
}

/** @param {Block} pool @param {Block} planned @returns {boolean} */
function isPoolLayout(pool, planned)
{
	return pool.type === BLOCK_TYPES.POOL
		&& sameFields(planned, pool, ['dimensions', 'node'])
		&& sameFields(planned.dimensions, pool.dimensions, ['height'])
		&& Number.isFinite(planned.dimensions.height)
		&& sameFields(planned.node, pool.node, ['poolLanes'])
		&& Array.isArray(planned.node.poolLanes)
	;
}

/** @param {Block} block @param {Block} planned @returns {boolean} */
function isPositionLayout(block, planned)
{
	return sameFields(planned, block, ['position'])
		&& sameFields(planned.position, block.position, ['y'])
		&& Number.isFinite(planned.position.y)
	;
}

/**
 * @param {LayoutStore} store
 * @param {Block} pool
 * @param {Block[]} currentBlocks
 * @param {Block} plannedPool
 * @param {Block[]} updates
 * @returns {Publication | null}
 */
function preparePublication(store, pool, currentBlocks, plannedPool, updates)
{
	if (store.templateBlockScope || store.isWriteLocked || !canEditPoolLanes()
		|| toRaw(currentBlocks) !== toRaw(store.blocks) || !isPoolLayout(pool, plannedPool))
	{
		return null;
	}

	const originals = new Map(currentBlocks.map((block) => [block.id, block]));
	const plannedById = new Map(updates.map((block) => [block.id, block]));
	if (originals.size !== currentBlocks.length || plannedById.size !== updates.length
		|| toRaw(originals.get(pool.id)) !== toRaw(pool) || plannedById.has(pool.id))
	{
		return null;
	}

	for (const planned of updates)
	{
		const original = originals.get(planned.id);
		if (!original || !isPositionLayout(original, planned))
		{
			return null;
		}
	}

	const members = currentBlocks.map((original) => {
		const planned = original.id === pool.id ? plannedPool : (plannedById.get(original.id) ?? original);

		return {
			original,
			planned,
			before: fields(original),
			after: fields(planned),
			positionBefore: fields(original.position),
			positionAfter: fields(planned.position),
		};
	});

	return {
		root: toRaw(currentBlocks),
		revision: store.graphRevision,
		members,
		pool,
		poolDimensionsBefore: fields(pool.dimensions),
		poolNodeBefore: fields(pool.node),
		poolDimensions: fields(plannedPool.dimensions),
		poolNode: fields(plannedPool.node),
		poolLanesBefore: JSON.stringify(pool.node.poolLanes),
		poolLanesAfter: JSON.stringify(plannedPool.node.poolLanes),
		consumed: false,
		accepted: false,
	};
}

/**
 * @param {LayoutStore} store
 * @param {Block} pool
 * @param {Block[]} currentBlocks
 * @param {Block} plannedPool
 * @param {Block[]} updates
 * @param {LayoutEngine} engine
 * @returns {boolean}
 */
export function publishPoolLaneLayout(store, pool, currentBlocks, plannedPool, updates, engine)
{
	const key = toRaw(store);
	const owners = consumers.get(key)?.get(engine);
	if (publications.has(key) || owners?.size !== 1)
	{
		return false;
	}

	const publication = preparePublication(store, pool, currentBlocks, plannedPool, updates);
	if (!publication)
	{
		return false;
	}
	publication.consumer = owners.values().next().value;

	publications.set(key, publication);
	try
	{
		engine.replaceBlocks(publication.members.map(({ planned }) => planned));

		return publication.accepted;
	}
	finally
	{
		publications.delete(key);
		if (!publication.accepted)
		{
			const { blocks, historyCurrentState } = engine;
			const viewBlocks = blocksToView(store.scopeBlocks, canvasViewOffsetY(store));
			blocks.value = viewBlocks;
			historyCurrentState.value.blocks = viewBlocks;
		}
	}
}

// Undefined delegates ordinary publications; null refuses an active, invalid qualification.
/**
 * @param {LayoutStore} store
 * @param {Block[]} candidate
 * @param {Consumer} consumer
 * @returns {Block[] | null | undefined}
 */
function applyPoolLaneLayoutPublication(store, candidate, consumer)
{
	const publication = publications.get(toRaw(store));
	if (!publication)
	{
		return publication;
	}

	if (publication.consumed)
	{
		return null;
	}
	publication.consumed = true;

	const owners = consumers.get(toRaw(store))?.get(consumer.engine);
	if (publication.consumer !== consumer || owners?.size !== 1 || !owners.has(consumer)
		|| store.templateBlockScope || store.isWriteLocked || !canEditPoolLanes()
		|| store.graphRevision !== publication.revision || toRaw(store.blocks) !== publication.root
		|| store.blocks.length !== publication.members.length || candidate.length !== publication.members.length
		|| !sameFields(publication.pool.dimensions, publication.poolDimensionsBefore)
		|| !sameFields(publication.pool.node, publication.poolNodeBefore)
		|| JSON.stringify(publication.pool.node.poolLanes) !== publication.poolLanesBefore)
	{
		return null;
	}

	const valid = publication.members.every((member, index) => {
		const { original, planned, before, after, positionBefore, positionAfter } = member;

		return toRaw(store.blocks[index]) === toRaw(original)
			&& toRaw(candidate[index]) === toRaw(planned)
			&& sameFields(original, before) && sameFields(original.position, positionBefore)
			&& sameFields(planned, after) && sameFields(planned.position, positionAfter)
			&& (original !== publication.pool || (sameFields(planned.dimensions, publication.poolDimensions)
				&& sameFields(planned.node, publication.poolNode)
				&& JSON.stringify(planned.node.poolLanes) === publication.poolLanesAfter))
		;
	});
	if (!valid)
	{
		return null;
	}

	const blocks = publication.members.map(({ original, planned }) => {
		if (original === publication.pool)
		{
			return planned;
		}

		if (original !== planned)
		{
			const block = original;
			block.position = { ...planned.position };
		}

		return original;
	});
	publication.accepted = true;

	return blocks;
}
