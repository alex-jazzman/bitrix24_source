/**
 * The lane lists of the pools follow a single drag of an activity.
 *
 * The lane is decided once the gesture is over, by the position the store holds by then: the
 * placement rule of the engine and the insert controller subscribed before this one have both had
 * their say. The pools are written in the same synchronous tick as the move, so the deferred history
 * snapshot of `endDragBlock` takes the move and the lists as one step. An activity dropped from the
 * catalog is written the same way, in the tick of its `addBlock`.
 *
 * A gesture of several participants, a drag of a pool and a resize are settled at `endGesture`: the
 * participants are taken from the store as the gesture opens, and the lists are rewritten from where
 * the gesture left them, in the tick of the end, so the snapshot the engine defers takes them too. A pool
 * whose height an edge changed gets the heights of its lanes written first, in the same replacement.
 *
 * Without the pool feature nothing gets listed anew, only the records the gesture made stale are
 * cleaned up; under a write lock nothing is touched.
 *
 * While a drag is carried the pools draw the lanes it aims at: a single activity aims at the lane of
 * its centre, a group at the lanes of the pools that stay put, the way the write at the end takes it.
 *
 * An activity the user put into a lane - dragged, dropped from the catalog, pasted, alone or in a group -
 * is let down clear of the caption and the buttons of the lane in the same write, so one step of the
 * history takes the move, the let-down and the lists; what nobody moved, a pool dragged over activities
 * included, stays.
 *
 * Inserted activities - a paste from the buffer, a fragment of the library - that no list names yet are
 * written by their centres, and the lists an inserted pool came with are reconciled with where its
 * activities stand, in one replacement, left to the snapshot the inserting side takes.
 *
 * A write is said out loud right away, with no wait for the draft: a move does not wait for the
 * server, and a refused draft re-reads the schema anyway.
 *
 * Everything is decided by the model the store holds, while the canvas draws it lower by the canvas
 * offset: what is published goes to the canvas as the view, so the store gets back exactly the model,
 * and a measured rect of the canvas is taken to the model before it meets the store.
 */

import { Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { useBlockDiagram, useHistory } from 'bizprocdesigner.block-diagram';
import { onUnmounted, ref, toValue, watch } from 'ui.vue3';

import {
	blocksToView,
	canvasViewOffsetY,
	diagramStore as useDiagramStore,
	poolLaneTitle,
	rectToModel,
} from '../../../entities/blocks';
import { announce } from '../../../shared/a11y';
import { BLOCK_TYPES } from '../../../shared/constants';
import {
	clearOfLaneCaption,
	gestureMembershipChanges,
	groupDropTargets,
	isLaneActivity,
	laneMembershipChanges,
	laneTargetAt,
	listedLaneAt,
	listedLaneIndex,
	listedLaneOf,
	reconcileLaneLists,
} from '../lib/pool-lane-membership.ts';
import { poolResizeLaneChanges } from '../lib/pool-size-limits.ts';
import { canEditPoolLanes } from './can-edit-pool-lanes';

const IN_LANE_ANNOUNCE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_ACTIVITY_IN_LANE_ANNOUNCE';
const LEFT_POOL_ANNOUNCE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_ACTIVITY_LEFT_POOL_ANNOUNCE';
const GROUP_IN_LANE_ANNOUNCE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_GROUP_IN_LANE_ANNOUNCE';
const GROUP_LEFT_POOL_ANNOUNCE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_GROUP_LEFT_POOL_ANNOUNCE';
const GROUP_CHANGED_ANNOUNCE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_GROUP_CHANGED_ANNOUNCE';

// One drag at a time on the canvas, and the pools draw the lanes the drag aims at.
const dropTargetLanes = ref([]);

/**
 * @returns {{ dropTargetLanes: Ref<Array<LaneTarget>> }}
 */
export function useLaneDropTarget()
{
	return { dropTargetLanes };
}

/**
 * The value changes only with the set of lanes, so a frame that aims at the same lanes does not redraw
 * the pools.
 *
 * @param {Array<LaneTarget>} targets
 */
function aimDropTargets(targets)
{
	const current = dropTargetLanes.value;
	const isKnown = (target) => current.some(
		({ blockId, laneId }) => blockId === target.blockId && laneId === target.laneId,
	);
	if (targets.length !== current.length || !targets.every((target) => isKnown(target)))
	{
		dropTargetLanes.value = targets;
	}
}

/**
 * A phrase that failed to load comes back as null, and the announcer takes a string.
 *
 * @param {Array<Block>} blocks The blocks the lists were rewritten into.
 * @param {Block} activity
 * @param {LaneTarget | null} before The lane listing the activity where it stood before the move.
 * @param {LaneTarget | null} target The lane listing the activity now.
 */
function announceMembership(blocks, activity, before, target)
{
	const poolOf = (lane) => blocks.find((block) => block.id === lane.blockId) ?? null;
	const activityTitle = activity.node?.title ?? '';

	if (target)
	{
		const lane = poolOf(target)?.node.poolLanes[target.index];
		LiveAnnouncer.announce(Loc.getMessage(IN_LANE_ANNOUNCE_MESSAGE_ID, {
			'#TITLE#': activityTitle,
			'#LANE#': poolLaneTitle(lane, target.index),
		}) ?? '', 'polite');
	}
	else if (before)
	{
		LiveAnnouncer.announce(Loc.getMessage(LEFT_POOL_ANNOUNCE_MESSAGE_ID, {
			'#TITLE#': activityTitle,
			'#POOL#': poolOf(before)?.node?.title ?? '',
		}) ?? '', 'polite');
	}
}

/**
 * @param {LaneTarget | null} lane
 * @param {LaneTarget} otherLane
 * @returns {boolean}
 */
function isSameLane(lane, otherLane)
{
	return lane?.blockId === otherLane.blockId && lane?.index === otherLane.index;
}

/**
 * One phrase for all the records a write of several activities changed: the lane they all went to,
 * the pool they all left, or just how many changed. A phrase that failed to load is not said.
 *
 * @param {Array<Block>} blocks The blocks the lists were rewritten into.
 * @param {Array<LaneMove>} moves
 */
function announceLaneMoves(blocks, moves)
{
	if (moves.length === 0)
	{
		return;
	}

	const poolOf = (lane) => blocks.find((block) => block.id === lane.blockId) ?? null;
	const count = moves.length;
	const [{ before: firstBefore, target: firstTarget }] = moves;

	if (firstTarget && moves.every(({ target }) => isSameLane(target, firstTarget)))
	{
		const lane = poolOf(firstTarget)?.node.poolLanes[firstTarget.index];
		announce(Loc.getMessagePlural(GROUP_IN_LANE_ANNOUNCE_MESSAGE_ID, count, {
			'#COUNT#': count,
			'#LANE#': poolLaneTitle(lane, firstTarget.index),
		}) ?? '');
	}
	else if (firstBefore && moves.every(({ before, target }) => !target && before?.blockId === firstBefore.blockId))
	{
		announce(Loc.getMessagePlural(GROUP_LEFT_POOL_ANNOUNCE_MESSAGE_ID, count, {
			'#COUNT#': count,
			'#POOL#': poolOf(firstBefore)?.node?.title ?? '',
		}) ?? '');
	}
	else
	{
		announce(Loc.getMessagePlural(GROUP_CHANGED_ANNOUNCE_MESSAGE_ID, count, { '#COUNT#': count }) ?? '');
	}
}

/**
 * @param {Array<Block>} blocks
 * @param {Block | null} activity
 * @param {{ x: number, y: number } | undefined} frameRect The rect of the gesture in `blocksRectMap`, in the model.
 */
function aimDropTarget(blocks, activity, frameRect)
{
	const target = activity && frameRect
		? laneTargetAt(blocks, { x: frameRect.x, y: frameRect.y, ...activity.dimensions })
		: null
	;

	aimDropTargets(target ? [target] : []);
}

/**
 * Without the right to write the record only follows the centre within the pool it is listed in.
 *
 * @param {Array<Block>} blocks
 * @param {Block} activity
 * @param {boolean} canWrite
 * @param {function(Array<Block>): void} publishBlocks
 * @param {{ x: number, y: number } | null} startPosition Where a dragged activity stood before the drag.
 */
function writeMembership(blocks, activity, canWrite, publishBlocks, startPosition = null)
{
	const listed = listedLaneOf(blocks, activity.id);
	const centreLane = laneTargetAt(blocks, { ...activity.position, ...activity.dimensions });
	const target = canWrite || centreLane?.blockId === listed?.blockId ? centreLane : null;
	const cleared = canWrite ? clearOfLaneCaption(blocks, activity.id, target) : blocks;
	const changes = laneMembershipChanges(cleared, activity.id, target);
	if (changes.length === 0 && cleared === blocks)
	{
		return;
	}

	const changedById = new Map(changes.map((pool) => [pool.id, pool]));
	const nextBlocks = cleared.map((block) => changedById.get(block.id) ?? block);
	publishBlocks(nextBlocks);
	if (canWrite)
	{
		const before = listedBeforeDrag(blocks, activity, startPosition);
		announceMembership(nextBlocks, activity, before, listedLaneAt(nextBlocks, activity));
	}
}

/**
 * The lane the activity was listed in where it stood before the drag, by the rule of the composition:
 * a stale record of a pool it did not stand in is no lane it was taken out of.
 *
 * @param {Array<Block>} blocks
 * @param {Block} activity
 * @param {{ x: number, y: number } | null} startPosition
 * @returns {LaneTarget | null}
 */
function listedBeforeDrag(blocks, activity, startPosition)
{
	if (startPosition === null)
	{
		return null;
	}

	const atStart = { ...activity, position: { ...startPosition } };

	return listedLaneAt(blocks.map((block) => (block.id === activity.id ? atStart : block)), atStart);
}

/**
 * The pools with the inserted activities no list names written into the lanes of their centres, and the
 * records that makes. A copy of a pool comes with its own lists already, and what stood on the canvas
 * before the insertion is not the insertion's to list.
 *
 * @param {Array<Block>} blocks
 * @param {Set<BlockId>} insertedIds
 * @returns {{ blocks: Array<Block>, moves: Array<LaneMove> }}
 */
function insertedMembershipChanges(blocks, insertedIds)
{
	const moves = [];
	let nextBlocks = blocks;

	for (const activity of blocks.filter((block) => insertedIds.has(block.id) && isLaneActivity(block)))
	{
		const target = listedLaneOf(nextBlocks, activity.id) === null
			? laneTargetAt(nextBlocks, { ...activity.position, ...activity.dimensions })
			: null
		;
		nextBlocks = clearOfLaneCaption(nextBlocks, activity.id, target);
		const changes = target === null ? [] : laneMembershipChanges(nextBlocks, activity.id, target);
		if (changes.length === 0)
		{
			continue;
		}

		const changedById = new Map(changes.map((pool) => [pool.id, pool]));
		nextBlocks = nextBlocks.map((block) => changedById.get(block.id) ?? block);
		moves.push({ activityId: activity.id, before: null, target });
	}

	return { blocks: nextBlocks, moves };
}

/**
 * The lists of a gesture of several participants, of a drag of a pool and of a resize, rewritten at
 * `endGesture`. A single drag of an activity is written earlier, at its end, and finds nothing to do here.
 *
 * @param {function(Array<Block>): void} publishBlocks
 */
function useGestureMembership(publishBlocks)
{
	const { hooks, gestureBlockIds } = useBlockDiagram();
	const store = useDiagramStore();
	// The participants of the last opened gesture as the store held them, until its end or the next one.
	let gestureStart = null;

	// The engine empties the set before `endGesture`, so the participants are kept here until then.
	const stopWatchingParticipants = watch(gestureBlockIds, (participants) => {
		if (participants.size === 0)
		{
			return;
		}

		gestureStart = new Map();
		for (const block of store.blocks.filter((item) => participants.has(item.id)))
		{
			gestureStart.set(block.id, { position: { ...block.position }, dimensions: { ...block.dimensions } });
		}
	}, { flush: 'sync' });

	// Reported only by a gesture that wrote the model, after the ends of its drags.
	const onEndGesture = () => {
		const before = gestureStart;
		gestureStart = null;
		if (before === null || store.isWriteLocked)
		{
			return;
		}

		// The lists are reconciled by the heights the lanes take after an edge of the pool has moved.
		const resized = poolResizeLaneChanges(store.blocks, before);
		const { blocks, moves } = gestureMembershipChanges(resized, before, canEditPoolLanes());
		if (blocks !== store.blocks)
		{
			publishBlocks(blocks);
			announceLaneMoves(blocks, moves);
		}
	};

	hooks.endGesture.on(onEndGesture);

	onUnmounted(() => {
		hooks.endGesture.off(onEndGesture);
		stopWatchingParticipants();
		gestureStart = null;
	});
}

/**
 * The records of inserted activities. The store already holds them where they landed, and the snapshot
 * is the inserting side's: the engine takes it right after `pasteBlocks`, and the editor saves the paste
 * from a handler subscribed after this one.
 *
 * @returns {{ recordInsertedActivities: function(Array<Block>): void }}
 */
function useInsertedMembership()
{
	const { hooks, replaceBlocks } = useBlockDiagram();
	const store = useDiagramStore();

	// The lists a copy of a pool inherited are reconciled first, the clean-up needing no right to write:
	// a record follows its activity to the lane of its centre, and an activity the copy lists but that
	// stands outside it is struck out, left to be listed where it stands like any other inserted one.
	const recordInsertedActivities = (insertedBlocks) => {
		if (store.isWriteLocked)
		{
			return;
		}

		const insertedIds = new Set(insertedBlocks.map((block) => block.id));
		const reconciled = reconcileLaneLists(store.blocks, insertedIds);
		const { blocks, moves } = canEditPoolLanes()
			? insertedMembershipChanges(reconciled, insertedIds)
			: { blocks: reconciled, moves: [] }
		;
		if (blocks !== store.blocks)
		{
			replaceBlocks(blocksToView(blocks, canvasViewOffsetY(store)));
			announceLaneMoves(blocks, moves);
		}
	};

	const onPasteBlocks = ({ blocks }) => recordInsertedActivities(blocks);

	hooks.pasteBlocks.on(onPasteBlocks);

	onUnmounted(() => {
		hooks.pasteBlocks.off(onPasteBlocks);
	});

	return { recordInsertedActivities };
}

/**
 * The lanes a group aims at while it is carried: a drag of the selection moves the measured rect of the
 * pressed block, a drag by the selection box shifts `groupDragOffset`, and every participant follows the
 * same shift. The pools of the gesture and the activities they list ride along and aim at nothing.
 */
function useGroupDropTarget()
{
	const { hooks, blocksRectMap, gestureBlockIds, groupDragOffset } = useBlockDiagram();
	const store = useDiagramStore();
	// { immobilePools, starts, rects, isShifted } of the group being carried, null otherwise.
	let group = null;

	function openGroup(participants)
	{
		const { blocks } = store;
		const members = blocks.filter((block) => participants.has(block.id));
		const movingPools = members.filter((block) => block.type === BLOCK_TYPES.POOL);
		const ridesWithPool = (activity) => movingPools.some((pool) => listedLaneIndex(pool, blocks, activity) !== null);

		group = {
			immobilePools: blocks.filter((block) => block.type === BLOCK_TYPES.POOL && !participants.has(block.id)),
			starts: new Map(members.map((block) => [block.id, { ...block.position }])),
			rects: members
				.filter((block) => isLaneActivity(block) && !ridesWithPool(block))
				.map((block) => ({ ...block.position, ...block.dimensions })),
			// The box resets its offset as it opens, and that is no frame yet.
			isShifted: false,
		};
	}

	function aimGroup(offset)
	{
		if (!canEditPoolLanes())
		{
			aimDropTargets([]);

			return;
		}

		const rects = group.rects.map((rect) => ({ ...rect, x: rect.x + offset.x, y: rect.y + offset.y }));
		aimDropTargets(groupDropTargets(group.immobilePools, rects));
	}

	const stopWatchingParticipants = watch(gestureBlockIds, (participants) => {
		group = null;
		aimDropTargets([]);
		if (participants.size > 1)
		{
			openGroup(participants);
		}
	}, { flush: 'sync' });

	const stopWatchingOffset = watch(groupDragOffset, (offset) => {
		if (group === null || (!group.isShifted && offset.x === 0 && offset.y === 0))
		{
			return;
		}

		group.isShifted = true;
		aimGroup(offset);
	}, { flush: 'sync' });

	const onMoveDragBlock = (block) => {
		const blockId = toValue(block)?.id;
		const start = group?.starts.get(blockId);
		const viewRect = toValue(blocksRectMap)?.[blockId];
		if (start && viewRect)
		{
			const frameRect = rectToModel(viewRect, canvasViewOffsetY(store));
			aimGroup({ x: frameRect.x - start.x, y: frameRect.y - start.y });
		}
	};

	hooks.moveDragBlock.on(onMoveDragBlock);

	onUnmounted(() => {
		hooks.moveDragBlock.off(onMoveDragBlock);
		stopWatchingParticipants();
		stopWatchingOffset();
		group = null;
	});
}

/**
 * @returns {{ recordInsertedActivities: function(Array<Block>): void }}
 */
export function useLaneMembership()
{
	const { hooks, blocksRectMap, gestureBlockIds, movingBlockId, replaceBlocks } = useBlockDiagram();
	const { makeSnapshot } = useHistory();
	const store = useDiagramStore();
	// { blockId, position, isGroup } of the drag that may write, null otherwise.
	let gesture = null;

	const findBlock = (blockId) => store.blocks.find((block) => block.id === blockId) ?? null;

	function resetGesture()
	{
		gesture = null;
		aimDropTargets([]);
	}

	// Not `updateBlock`: its hook raises the command flag of the canvas, and the watcher then skips the
	// full rebuild of the block index that a move published by the insert controller relies on, so the
	// placement rule would keep seeing the activity where the drag started.
	function publishBlocks(blocks)
	{
		replaceBlocks(blocksToView(blocks, canvasViewOffsetY(store)));
		void makeSnapshot();
	}

	// The selection says nothing here: the settings mediator, subscribed earlier, swaps it for the
	// block of an open panel. The participants of the gesture are set before it opens.
	const onStartDragBlock = (block) => {
		resetGesture();

		const blockId = toValue(block).id;
		const participants = toValue(gestureBlockIds);
		if (store.isWriteLocked || participants.size !== 1 || !participants.has(blockId))
		{
			return;
		}

		const activity = findBlock(blockId);
		if (activity && isLaneActivity(activity))
		{
			gesture = { blockId, position: { ...activity.position }, isGroup: false };
		}
	};

	// The model learns the position only at the commit; the frames move the measured rect.
	const onMoveDragBlock = (block) => {
		const blockId = toValue(block)?.id;
		if (gesture !== null && !gesture.isGroup && blockId === gesture.blockId && canEditPoolLanes())
		{
			const viewRect = toValue(blocksRectMap)?.[blockId];
			const frameRect = viewRect ? rectToModel(viewRect, canvasViewOffsetY(store)) : viewRect;
			aimDropTarget(store.blocks, findBlock(blockId), frameRect);
		}
	};

	// The satellites of a group are written first, each reported by an end of its own.
	const onEndDragBlock = (block) => {
		if (gesture === null)
		{
			return;
		}

		if (toValue(block)?.id !== gesture.blockId)
		{
			gesture.isGroup = true;
			aimDropTargets([]);

			return;
		}

		const { blockId, position, isGroup } = gesture;
		resetGesture();

		const activity = findBlock(blockId);
		if (isGroup || store.isWriteLocked || !activity)
		{
			return;
		}

		if (activity.position.x !== position.x || activity.position.y !== position.y)
		{
			writeMembership(store.blocks, activity, canEditPoolLanes(), publishBlocks, position);
		}
	};

	// The engine reports the drop right after `addBlock`, so the store already holds the block where
	// the placement rule put it.
	const onDropNewBlock = (dropped) => {
		const activity = findBlock(dropped.id);
		if (canEditPoolLanes() && activity && isLaneActivity(activity))
		{
			writeMembership(store.blocks, activity, true, publishBlocks);
		}
	};

	// A press without a move and Escape end the gesture with no end of the drag.
	const stopWatchingMove = watch(movingBlockId, (id) => {
		if (id === null)
		{
			resetGesture();
		}
	}, { flush: 'sync' });

	hooks.startDragBlock.on(onStartDragBlock);
	hooks.moveDragBlock.on(onMoveDragBlock);
	hooks.endDragBlock.on(onEndDragBlock);
	hooks.dropNewBlock.on(onDropNewBlock);
	useGestureMembership(publishBlocks);
	useGroupDropTarget();
	const { recordInsertedActivities } = useInsertedMembership();

	onUnmounted(() => {
		hooks.startDragBlock.off(onStartDragBlock);
		hooks.moveDragBlock.off(onMoveDragBlock);
		hooks.endDragBlock.off(onEndDragBlock);
		hooks.dropNewBlock.off(onDropNewBlock);
		stopWatchingMove();
		resetGesture();
	});

	return { recordInsertedActivities };
}
