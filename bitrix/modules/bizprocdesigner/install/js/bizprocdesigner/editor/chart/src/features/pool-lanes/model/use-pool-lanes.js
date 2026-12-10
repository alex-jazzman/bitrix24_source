/**
 * Insertion, deletion, reorder and renaming of pool lanes.
 *
 * The pool grows by exactly the height of the lane standing at the place of the insert, so the lanes
 * stay as tall as they were, and the activities standing in the lanes below the line of the insert
 * move down with it, one hanging over the bottom edge included. The top edge of the pool never moves:
 * a pool that grew upwards would push its own neighbours around.
 *
 * A rename touches no geometry at all: the height of the pool and the coordinates of what it holds
 * stay as they were, and only the record of the lane is written.
 * A deletion is judged by what stands in the lane, moves what stands in the lanes below it and keeps
 * one history step for all writes. An insert writes the pool with its lists reconciled after the moves.
 * A reorder keeps the pool where it is: the lanes change places with what stands in them, in one step.
 */

import { Loc, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { useBlockDiagram, useHistory } from 'bizprocdesigner.block-diagram';
import { toValue } from 'ui.vue3';

import { diagramStore as useDiagramStore, poolLaneTitle } from '../../../entities/blocks';
import { BLOCK_TYPES } from '../../../shared/constants';
import { type Block, type BlockId } from '../../../shared/types';
import { MAX_POOL_LANES } from '../constants';
import { createLaneId, type PoolLaneModel } from '../lib/create-lane-id';
import {
	currentLane,
	laneDeleteChanges,
	moveOffsets,
	standingIdsFrom,
	withReconciledLanes,
} from '../lib/pool-lane-content';
import { laneCount, lanesWithHeights, newLaneHeight, poolHeightAfterInsert } from '../lib/pool-geometry';
import { laneMoveChanges } from '../lib/pool-lane-move';
import { canEditPoolLanes } from './can-edit-pool-lanes';
import { publishPoolLaneLayout } from './pool-lane-layout-publication.ts';
import { notifyLaneMoveRefused } from './notify-lane-move-refused';
import { useLaneHighlight } from './use-lane-highlight';

// The mark of a new lane is a colour and nothing more, a rename leaves no mark at all, and a deleted
// lane leaves the scene without a word: what the pool does here is said out loud, or it reaches the
// screen reader in no way whatsoever.
const LANE_ADDED_ANNOUNCE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_LANE_ADDED_ANNOUNCE';
const LANE_DELETED_ANNOUNCE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_LANE_DELETED_ANNOUNCE';
const LANE_RENAMED_ANNOUNCE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_LANE_RENAMED_ANNOUNCE';
const LANE_MOVED_ANNOUNCE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_LANE_MOVED_ANNOUNCE';

type DeleteLaneResult = 'deleted' | 'last-lane' | 'not-empty' | 'unavailable' | 'save-rejected';
export type MoveLaneResult = 'moved' | 'unchanged' | 'refused' | 'unavailable' | 'save-rejected';

export type UsePoolLanes = {
	+canAddLane: (pool: Block) => boolean,
	+insertLane: (pool: Block, insertIndex: number) => Promise<void>,
	+renameLane: (pool: Block, laneIndex: number, title: string) => Promise<void>,
	+deleteLane: (pool: Block, laneIndex: number) => Promise<DeleteLaneResult>,
	+moveLane: (pool: Block, laneIndex: number, toIndex: number) => Promise<MoveLaneResult>,
};

// A phrase that failed to load comes back as null, and the announcer takes a string.
function announceLane(messageId: string, replacements: Object): void
{
	LiveAnnouncer.announce(Loc.getMessage(messageId, replacements) ?? '');
}

// A new array of new lane objects rather than a splice into the one in the model: a pool copied
// into the clipboard would otherwise share its lanes with the original. Every lane is written with
// its reconciled height, so an insert also settles saved heights that do not add up to the pool.
function lanesWithNewAt(pool: Block, insertIndex: number): Array<PoolLaneModel>
{
	const lanes = pool.node?.poolLanes ?? [];
	const withNew = lanesWithHeights(pool);
	// A pool with no lane list has no lane to inherit a height from: the record is written without
	// one, and the lane left without a height takes the whole body on the next read.
	const height = newLaneHeight(pool, insertIndex);

	withNew.splice(insertIndex, 0, { id: createLaneId(lanes), ...(height > 0 ? { height } : {}) });

	return withNew;
}

/**
 * The place of an insert in the pool as it stands now: above the lane that stood at the place, or below
 * the one above it for an insert at the end. A pool that had no lanes takes the new one last.
 */
function currentInsertPlace(blocks: Array<Block>, pool: Block, insertIndex: number): ?{ pool: Block, index: number }
{
	if (insertIndex < laneCount(pool))
	{
		return currentLane(blocks, pool, insertIndex);
	}

	if (insertIndex > 0)
	{
		const above = currentLane(blocks, pool, insertIndex - 1);

		return above ? { pool: above.pool, index: above.index + 1 } : null;
	}

	const currentPool = blocks.find((block) => block.id === pool.id);

	return currentPool?.type === BLOCK_TYPES.POOL ? { pool: currentPool, index: laneCount(currentPool) } : null;
}

// eslint-disable-next-line max-lines-per-function
export function usePoolLanes(): UsePoolLanes
{
	const diagram = useBlockDiagram();
	const { blocks, updateBlock, translateBlocksGeometry } = diagram;
	const { makeSnapshot } = useHistory();
	const { highlightLane } = useLaneHighlight();
	const store = useDiagramStore();

	const canAddLane = (pool: Block): boolean => laneCount(pool) < MAX_POOL_LANES;

	/**
	 * Publish the complete layout before translating measured geometry or taking its history step.
	 */
	async function insertLane(menuPool: Block, menuInsertIndex: number): Promise<void>
	{
		const currentBlocks = store.blocks;
		// The menu keeps the pool it was opened on, and the pool may have changed since.
		const place = currentInsertPlace(currentBlocks, menuPool, menuInsertIndex);
		if (!place || !canAddLane(place.pool) || !canEditPoolLanes())
		{
			return;
		}

		const { pool, index: insertIndex } = place;
		const lanes = lanesWithNewAt(pool, insertIndex);
		const height = newLaneHeight(pool, insertIndex);
		// A pool with no lane list gives its whole body to the first lane, so nothing moves.
		const shifted: Set<BlockId> = height === 0 ? new Set() : standingIdsFrom(pool, insertIndex, currentBlocks);

		const updates = currentBlocks
			.filter((block) => shifted.has(block.id))
			.map((block) => ({ ...block, position: { ...block.position, y: block.position.y + height } }))
		;
		const grownPool = {
			...pool,
			dimensions: { ...pool.dimensions, height: poolHeightAfterInsert(pool, insertIndex) },
			node: { ...pool.node, poolLanes: lanes },
		};

		const offsets = moveOffsets(currentBlocks, updates);

		const plannedPool = withReconciledLanes(grownPool, currentBlocks, updates);
		if (!publishPoolLaneLayout(store, pool, currentBlocks, plannedPool, updates, diagram))
		{
			return;
		}
		translateBlocksGeometry(offsets);

		makeSnapshot();
		// Outside the model and outside the snapshot above: an undo must not bring the mark back.
		highlightLane(pool.id, lanes[insertIndex].id);

		// Announced after the draft is accepted: a refused write is answered by re-reading the
		// schema, and the lane spoken about would be gone from the screen by then.
		if (await store.saveDraftWithStatus())
		{
			// A new lane carries no name of its own, so it is named by the place it took.
			announceLane(LANE_ADDED_ANNOUNCE_MESSAGE_ID, {
				'#NUMBER#': String(insertIndex + 1),
				'#COUNT#': String(lanes.length),
			});
		}
	}

	async function deleteLane(pool: Block, laneIndex: number): Promise<DeleteLaneResult>
	{
		const currentBlocks = store.blocks;
		const current = currentLane(currentBlocks, pool, laneIndex);
		if (!current || !canEditPoolLanes())
		{
			return 'unavailable';
		}

		const changes = laneDeleteChanges(current.pool, current.index, currentBlocks);
		if (Type.isString(changes))
		{
			return changes;
		}

		// Read before the write: the lane about to go is the one the announcement names.
		const deletedTitle = poolLaneTitle(current.pool.node.poolLanes[current.index], current.index);
		const offsets = moveOffsets(currentBlocks, changes.updates);

		if (!publishPoolLaneLayout(store, current.pool, currentBlocks, changes.pool, changes.updates, diagram))
		{
			return 'unavailable';
		}
		translateBlocksGeometry(offsets);
		makeSnapshot();

		if (!await store.saveDraftWithStatus())
		{
			return 'save-rejected';
		}

		// The only destroying operation of the feature, and the one leaving no mark on the screen at
		// all: the lane it took away is named, together with what the pool is left holding.
		announceLane(LANE_DELETED_ANNOUNCE_MESSAGE_ID, {
			'#TITLE#': deletedTitle,
			'#COUNT#': String(changes.pool.node.poolLanes.length),
		});

		return 'deleted';
	}

	/**
	 * The lane moved to the place `toIndex` of the pool as it stands now, written as one history step.
	 * A pool whose composition cannot be read refuses with a notification and writes nothing.
	 */
	async function moveLane(pool: Block, laneIndex: number, toIndex: number): Promise<MoveLaneResult>
	{
		const currentBlocks = store.blocks;
		const current = currentLane(currentBlocks, pool, laneIndex);
		if (
			!current
			|| !canEditPoolLanes()
			|| !Number.isInteger(toIndex)
			|| toIndex < 0
			|| toIndex >= laneCount(current.pool)
		)
		{
			return 'unavailable';
		}

		const changes = laneMoveChanges(current.pool, current.index, toIndex, currentBlocks);
		if (changes === 'unchanged')
		{
			return 'unchanged';
		}

		if (changes === 'unreadable')
		{
			notifyLaneMoveRefused();

			return 'refused';
		}

		const offsets = moveOffsets(currentBlocks, changes.updates);

		if (!publishPoolLaneLayout(store, current.pool, currentBlocks, changes.pool, changes.updates, diagram))
		{
			return 'unavailable';
		}
		translateBlocksGeometry(offsets);
		makeSnapshot();

		if (!await store.saveDraftWithStatus())
		{
			return 'save-rejected';
		}

		// A lane without a name of its own is named by the place it took, as it is drawn now.
		const lanes = changes.pool.node.poolLanes;
		announceLane(LANE_MOVED_ANNOUNCE_MESSAGE_ID, {
			'#TITLE#': poolLaneTitle(lanes[toIndex], toIndex),
			'#NUMBER#': String(toIndex + 1),
			'#COUNT#': String(lanes.length),
		});

		return 'moved';
	}

	/** Empty or unchanged titles leave both the model and history untouched. */
	async function renameLane(pool: Block, laneIndex: number, title: string): Promise<void>
	{
		const current = currentLane(toValue(blocks) ?? [], pool, laneIndex);
		if (!current || !canEditPoolLanes())
		{
			return;
		}

		const lanes = current.pool.node.poolLanes;
		const lane = lanes[current.index];
		const newTitle = title.trim();
		if (newTitle === '' || newTitle === (lane.title ?? ''))
		{
			return;
		}

		// Copies, not a write in place: a pool copied into the clipboard shares neither the array
		// of lanes nor the record of the one renamed.
		const renamed = lanes.map((item) => ({ ...item }));
		renamed[current.index].title = newTitle;

		updateBlock({ ...current.pool, node: { ...current.pool.node, poolLanes: renamed } });

		makeSnapshot();

		// Announce only after the draft accepts the new name.
		if (await store.saveDraftWithStatus())
		{
			announceLane(LANE_RENAMED_ANNOUNCE_MESSAGE_ID, {
				'#TITLE#': poolLaneTitle(renamed[current.index], current.index),
			});
		}
	}

	return { canAddLane, insertLane, renameLane, deleteLane, moveLane };
}
