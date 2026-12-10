// Kept in JS on purpose: chef takes the package language from the entry point (src/index.js), so a
// lone .ts source inside this extension would not resolve.
import { Type } from 'main.core';
import { toRaw, toValue, unref } from 'ui.vue3';

import { useBlockDiagram } from './block-diagram';
import { modelBlockRect, shouldRetainGeometry, toRectBounds } from '../utils';
import type { RectBounds } from '../utils';
import type { DiagramBlock, DiagramBlockId, DiagramContainerMembersResolver } from '../types';

export type GroupableArea = RectBounds;

export type UseGroupable = {
	isGroupableBlock: (blockId: DiagramBlockId) => boolean,
	isOverlappingBlock: (blockId: DiagramBlockId) => boolean,
	hasGroupableBlock: (blockIds: DiagramBlockId[]) => boolean,
	captureContainedBlockIds: (container: DiagramBlock) => DiagramBlockId[],
	registerGroupableBlock: () => void,
	unregisterGroupableBlock: () => void,
	updateMembersResolver: () => void,
};

// Alt asks the gesture to leave the content of a container behind, so the container travels alone.
// It is answered from the press event and only from it: the set of a gesture is fixed at the press,
// so a key pressed or released later changes nothing, and the keyboard state of the diagram is not
// consulted - a frame of the autoscroll loop has no event of its own, and there is nothing for it to
// decide anyway.
export function isCaptureCancelModifier(event: MouseEvent | null): boolean
{
	return event?.altKey === true;
}

function modelRect(block: DiagramBlock): GroupableArea | null
{
	const source = toValue(block);
	const rect = modelBlockRect(toValue(source?.position), toValue(source?.dimensions));

	return rect === null ? null : toRectBounds(rect);
}

// The record of a container lives as long as the block lives in the model, not as long as its
// component stays mounted: culling unmounts a block that keeps its record, so a block that left the
// model while unmounted has no other way out of the registry. Called from the props watcher, right
// where the selection is trimmed against the model by the very same rule. Takes a set of ids or a map
// keyed by them. The members functions follow the records they stand beside.
export function pruneGroupableBlocks(groupableBlockIds, blockIdsInModel, membersResolvers = null): void
{
	const registered = toValue(groupableBlockIds) ?? null;
	const modelIds = toValue(blockIdsInModel) ?? null;

	if (registered === null || modelIds === null)
	{
		return;
	}

	for (const blockId of registered.keys())
	{
		if (!modelIds.has(blockId))
		{
			registered.delete(blockId);
		}
	}

	const resolvers = toValue(membersResolvers) ?? null;

	if (resolvers === null)
	{
		return;
	}

	for (const blockId of resolvers.keys())
	{
		if (!modelIds.has(blockId))
		{
			resolvers.delete(blockId);
		}
	}
}

// Written together with the record of a container, so a mount that drops the prop takes back the
// function of an earlier one just as it takes back the record.
function writeMembersResolver(resolvers, blockId: DiagramBlockId, resolver): void
{
	if (resolvers === null)
	{
		return;
	}

	if (Type.isFunction(resolver))
	{
		resolvers.set(blockId, resolver);
	}
	else
	{
		resolvers.delete(blockId);
	}
}

// The answer of the members function, or null when there is none to take: a failure of the consumer
// leaves the geometry alone instead of breaking the gesture. Logged the way the failure of a paste
// subscriber is - the error itself, and nothing of the model it was handed.
function askMembers(
	resolver: DiagramContainerMembersResolver,
	container: DiagramBlock | null,
	blocks: Array<DiagramBlock>,
): Array<DiagramBlockId> | null
{
	let answer = null;

	try
	{
		answer = resolver(container, blocks);
	}
	catch (error)
	{
		console.error('bizprocdesigner.block-diagram: the members function of a container failed', error);

		return null;
	}

	if (!Array.isArray(answer))
	{
		console.error('bizprocdesigner.block-diagram: the members function of a container has to return an array');

		return null;
	}

	return answer;
}

// The answer filtered by the rules of the geometric capture: blocks of the model only, never the
// container itself, never another container, and no node twice.
function filterMemberIds(
	answer: Array<DiagramBlockId>,
	containerId: DiagramBlockId,
	captured: DiagramBlockId[],
	modelIds: Set<DiagramBlockId> | null,
	isGroupableBlock: (blockId: DiagramBlockId) => boolean,
): DiagramBlockId[]
{
	const takenIds = new Set(captured);
	const memberIds: DiagramBlockId[] = [];

	for (const memberId of answer)
	{
		if (
			memberId === containerId
			|| takenIds.has(memberId)
			|| modelIds?.has(memberId) !== true
			|| isGroupableBlock(memberId)
		)
		{
			continue;
		}

		takenIds.add(memberId);
		memberIds.push(memberId);
	}

	return memberIds;
}

// The geometric capture of a container plus the members its function names. The function gets the
// block of the live model rather than the object the gesture passed: the input of a component lags
// the model by a frame under render optimization, and a culled container has no component at all.
// Both the block and the model go unwrapped: the function reads them once per press and writes
// nothing, and a deep walk of the reactive model would pay a proxy on every read.
function appendMembers(
	resolver: DiagramContainerMembersResolver,
	captured: DiagramBlockId[],
	container: DiagramBlock | null,
	blocks: Array<DiagramBlock>,
	filter: {
		containerId: DiagramBlockId,
		modelIds: Set<DiagramBlockId> | null,
		isGroupableBlock: (blockId: DiagramBlockId) => boolean,
	},
): DiagramBlockId[]
{
	const answer = askMembers(resolver, container, blocks);

	if (answer === null)
	{
		return captured;
	}

	return [
		...captured,
		...filterMemberIds(answer, filter.containerId, captured, filter.modelIds, filter.isGroupableBlock),
	];
}

// `enabled` is what the wrapper of a block answers to a consumer flag: while it is false the block
// is not written into the registry, so an empty registry keeps the diagram exactly as it was before
// this feature.
// `resolveMembers` names members of the container on top of its geometric capture. It is read with
// `unref`, not `toValue`: the latter would call the function itself instead of handing it over.
// `overlapping` declares a container that may share its area with another such one.
// `capturedBlockIds` replaces the area of the container with a list of its own; null keeps the area.
export function useGroupable(
	block: DiagramBlock | null = null,
	enabled: boolean = true,
	resolveMembers: DiagramContainerMembersResolver | null = null,
	overlapping: boolean = false,
	capturedBlockIds: DiagramBlockId[] | null = null,
): UseGroupable
{
	const {
		groupableBlockIds,
		groupableMembersResolvers,
		overlappingGroupableBlockIds,
		groupableCapturedBlockIds,
		blockIntersections,
		blockIdsInModel,
		isRenderOptimizationAvailable,
		blocks,
		getBlockById,
	} = useBlockDiagram();

	function getOwnBlockId(): DiagramBlockId | null
	{
		return toValue(block)?.id ?? null;
	}

	function forgetGroupableBlock(blockId: DiagramBlockId): void
	{
		toValue(groupableBlockIds)?.delete(blockId);
		toValue(groupableMembersResolvers)?.delete(blockId);
		toValue(overlappingGroupableBlockIds)?.delete(blockId);
		toValue(groupableCapturedBlockIds)?.delete(blockId);
	}

	// The node gesture asks this on every press, and it also runs over state a consumer raised
	// itself - state that may predate the registry. No registry means no containers, which is the
	// diagram exactly as it was before this feature.
	function isGroupableBlock(blockId: DiagramBlockId): boolean
	{
		return toValue(groupableBlockIds)?.has(blockId) === true;
	}

	// Only a registered container may be an overlapping one: a record left behind in this registry
	// alone answers nothing.
	function isOverlappingBlock(blockId: DiagramBlockId): boolean
	{
		return isGroupableBlock(blockId) && toValue(overlappingGroupableBlockIds)?.has(blockId) === true;
	}

	// A container among the participants is what the raise of a drag is for: a gesture leading
	// ordinary nodes alone leaves the canvas as flat as it is today. An empty registry never answers
	// yes, so the rule lives here, beside the registry itself.
	function hasGroupableBlock(blockIds: DiagramBlockId[]): boolean
	{
		return blockIds.some((blockId) => isGroupableBlock(blockId));
	}

	// A block the model does not have is no part of the diagram: the same markup also mounts outside
	// the canvas - a consumer drags a preview of a block from its catalog - and the registry belongs
	// to the whole application. By the time a block of the diagram mounts the model already has it,
	// so the answer here is the state of the model, not a race with it.
	function registerGroupableBlock(): void
	{
		const blockId = getOwnBlockId();

		if (blockId === null)
		{
			return;
		}

		// A mount is the whole declaration of the block, so one that says "no container" takes back
		// the record of an earlier one. Under render optimization the record outlives the component
		// on purpose, and the watcher of the flag goes with that component: a flag switched off
		// while the block was culled has nothing else to answer it.
		if (toValue(enabled) !== true)
		{
			forgetGroupableBlock(blockId);

			return;
		}

		if (toValue(blockIdsInModel)?.has(blockId) !== true)
		{
			return;
		}

		toValue(groupableBlockIds)?.add(blockId);
		writeMembersResolver(toValue(groupableMembersResolvers) ?? null, blockId, unref(resolveMembers));

		if (toValue(overlapping) === true)
		{
			toValue(overlappingGroupableBlockIds)?.add(blockId);
		}
		else
		{
			toValue(overlappingGroupableBlockIds)?.delete(blockId);
		}

		const explicitIds = toValue(capturedBlockIds);

		if (Array.isArray(explicitIds))
		{
			toValue(groupableCapturedBlockIds)?.set(blockId, [...explicitIds]);
		}
		else
		{
			toValue(groupableCapturedBlockIds)?.delete(blockId);
		}
	}

	// The prop may change while the block stays mounted. Only a block that holds a record gets the
	// new function: one that is not a container right now has nothing to keep it beside.
	function updateMembersResolver(): void
	{
		const blockId = getOwnBlockId();

		if (blockId === null || !isGroupableBlock(blockId))
		{
			return;
		}

		writeMembersResolver(toValue(groupableMembersResolvers) ?? null, blockId, unref(resolveMembers));
	}

	function unregisterGroupableBlock(): void
	{
		const blockId = getOwnBlockId();

		if (blockId === null)
		{
			return;
		}

		// Culling unmounts an offscreen block while it stays in the model, and a frame carried off
		// the screen has to keep carrying its content: the record goes only with the block itself.
		// A block that is no longer a container is another matter - there the record has nothing to
		// wait for and goes at once, whether the block is on screen or not.
		const retain = toValue(enabled) === true && shouldRetainGeometry(
			toValue(isRenderOptimizationAvailable),
			toValue(blockIdsInModel),
			blockId,
		);

		if (retain)
		{
			return;
		}

		forgetGroupableBlock(blockId);
	}

	function searchArea(area: GroupableArea): DiagramBlock[]
	{
		return blockIntersections.search({
			minX: area.left,
			minY: area.top,
			maxX: area.right,
			maxY: area.bottom,
		});
	}

	// Nodes lying entirely inside the container area, compared in model coordinates with
	// non-strict bounds: a node pressed against the edge counts as inside. A container never takes
	// a rigid container; an overlapping one takes the overlapping containers lying entirely inside it.
	function captureByArea(container: DiagramBlock, containerId: DiagramBlockId): DiagramBlockId[]
	{
		const area = modelRect(container);
		const takesOverlapping = isOverlappingBlock(containerId);
		const captured: DiagramBlockId[] = [];

		// A container without an area captures nothing by geometry, and still carries the members it
		// names itself.
		for (const candidate of (area === null ? [] : searchArea(area)))
		{
			if (candidate.id === containerId)
			{
				continue;
			}

			if (isGroupableBlock(candidate.id) && !(takesOverlapping && isOverlappingBlock(candidate.id)))
			{
				continue;
			}

			const rect = modelRect(candidate);

			if (rect === null)
			{
				continue;
			}

			if (
				rect.left >= area.left
				&& rect.top >= area.top
				&& rect.right <= area.right
				&& rect.bottom <= area.bottom
			)
			{
				captured.push(candidate.id);
			}
		}

		const resolver = toValue(groupableMembersResolvers)?.get(containerId) ?? null;

		return resolver === null
			? captured
			: appendMembers(resolver, captured, toRaw(getBlockById(containerId)), toRaw(toValue(blocks)), {
				containerId,
				modelIds: toValue(blockIdsInModel),
				isGroupableBlock,
			});
	}

	// The list a consumer gave wins over the area. An overlapping container brings along whatever
	// each overlapping container it took carries, so a nested one travels with its own content even
	// when that content lies outside the area. The result is a set: a block reached twice moves once.
	function collectCaptured(
		container: DiagramBlock,
		containerId: DiagramBlockId,
		captured: Set<DiagramBlockId>,
		visited: Set<DiagramBlockId>,
	): void
	{
		const explicitIds = toValue(groupableCapturedBlockIds)?.get(containerId) ?? null;
		const ids = explicitIds ?? captureByArea(container, containerId);
		const takesOverlapping = isOverlappingBlock(containerId);

		for (const capturedId of ids)
		{
			captured.add(capturedId);

			if (!takesOverlapping || visited.has(capturedId) || !isOverlappingBlock(capturedId))
			{
				continue;
			}

			visited.add(capturedId);

			const nested = getBlockById(capturedId);

			if (nested !== null)
			{
				collectCaptured(nested, capturedId, captured, visited);
			}
		}
	}

	function captureContainedBlockIds(container: DiagramBlock): DiagramBlockId[]
	{
		const containerId = toValue(container)?.id ?? null;

		if (containerId === null || !isGroupableBlock(containerId))
		{
			return [];
		}

		const captured: Set<DiagramBlockId> = new Set();

		collectCaptured(container, containerId, captured, new Set([containerId]));
		captured.delete(containerId);

		return [...captured];
	}

	return {
		isGroupableBlock,
		isOverlappingBlock,
		hasGroupableBlock,
		captureContainedBlockIds,
		registerGroupableBlock,
		unregisterGroupableBlock,
		updateMembersResolver,
	};
}
