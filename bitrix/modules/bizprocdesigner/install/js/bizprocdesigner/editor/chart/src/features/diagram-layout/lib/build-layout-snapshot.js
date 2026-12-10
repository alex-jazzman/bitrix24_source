/**
 * Builds the immutable snapshot read by the automatic diagram layout.
 *
 * The graph is untrusted - it comes from the server or from an import - so no identifier from the
 * input ever becomes an object key: every index is a Map or a Set. The module is pure: no DOM, no
 * store, no canvas, no exceptions. Any failure comes back as a rejected result with a static code.
 */

import { Type } from 'main.core';

import { assignFrameOwnership, buildHiddenBlocks } from '../../../entities/blocks/lib/frame-membership.ts';
import { readFrameState } from '../../../entities/blocks/utils/frame-state';
import { BLOCK_TYPES, PORT_TYPES, isBackdropBlockType } from '../../../shared/constants';
import {
	type Block,
	type BlockId,
	type BlockPosition,
	type Connection,
	type Port,
	type PortId,
} from '../../../shared/types';
import { standingPoolIds } from '../../pool-lanes';
import {
	LAYOUT_REJECTED_REASON,
	LAYOUT_STATUS,
	isSafeArrangeValue,
	layoutRejected,
	type LayoutBlock,
	type LayoutEdge,
	type LayoutRect,
	type LayoutRejectedReason,
	type LayoutSnapshot,
	type LayoutSnapshotResult,
	type MeasuredBlocksGeometry,
	type PlacementGroup,
} from '../model/types';

/** The trigger switcher is drawn to the left of the block box (block-diagram.js SWITCHER_WIDTH). */
const TRIGGER_LEFT_OVERHANG = 17;

const SWITCH_NODE_ACTIVITY = 'SwitchNode';
const SETUP_TEMPLATE_ACTIVITY = 'SetupTemplateActivity';
const AUX_CONNECTION_TYPE = 'aux';

/**
 * Rendered sizes of the block widgets, used when a block has no measurement yet. Mirrors
 * block-simple/trigger/tool (300x58), block-operator and block-service, which declare their size
 * inline instead of sharing a constant. Every value a widget declares is checked against this table
 * by diagram-layout-snapshot.test.ts, so the two cannot drift apart silently.
 *
 * The height of a complex node is derived rather than mirrored: block-complex declares no height at
 * all, its content builds one. So the table carries an upper bound of the drawn box instead - a box
 * shorter than the drawn one would let the layout pass an overlap as valid.
 */
const FALLBACK = Object.freeze({
	simpleWidth: 300,
	simpleHeight: 58,
	operatorWidth: 180,
	operatorBaseHeight: 58,
	operatorRowHeight: 36,
	complexWidth: 260,
	/**
	 * Covers the drawn chrome of a complex node, the optional relation section included: whether the
	 * section is drawn depends on server-owned availability the block model does not carry, and the
	 * fallback box has to stay an upper bound of the drawn one either way.
	 */
	complexBaseHeight: 122,
	complexRowHeight: 60,
	switchNodeWidth: 180,
	switchNodeMinRows: 3,
	/** block-complex.js MIN_RULE_ITEMS_COUNT: both rule columns always draw at least five rows. */
	complexMinRows: 5,
	serviceWidth: 260,
	serviceHeight: 96,
	setupTemplateServiceHeight: 162,
});

/**
 * Type-only sizes of the frame hit-test, independent of the port and rule counts. Mirrors
 * AgentBlockGeometry::hitTestSizeForType, so membership derived here matches the server.
 */
const HIT_TEST_SIZE = Object.freeze({
	simple: Object.freeze({ width: 300, height: 58 }),
	operators: Object.freeze({ width: 180, height: 58 }),
	complex: Object.freeze({ width: 260, height: 60 }),
	switchNode: Object.freeze({ width: 180, height: 60 }),
});

/**
 * Separator of the deduplication key of a connection, with its own escape character. The four
 * identifiers are untrusted, so a part carrying the separator is escaped instead of being trusted
 * not to carry it; only such a part pays for the escaping pass.
 */
const EDGE_KEY_SEPARATOR = '|';
const EDGE_KEY_ESCAPE = '\\';
const EDGE_KEY_ESCAPABLE = /[\\|]/g;

/**
 * Main-flow port pairs (validate-connection-rules.js), without the aux and the reverse ones. Mirror
 * of MATCHING_PORT_TYPES: a pair the editor lets the user draw has to be laid out as a branch of the
 * process, so a new allowance there has to be added here too.
 */
const PRIMARY_TARGET_PORT_TYPES = new Map([
	[PORT_TYPES.output, new Set([PORT_TYPES.input, PORT_TYPES.inputRelation])],
	[PORT_TYPES.outputRelation, new Set([PORT_TYPES.inputRelation, PORT_TYPES.input])],
]);

type Size = { +width: number, +height: number };

type IndexedBlock = {
	+block: Block,
	+index: number,
	+ports: Map<PortId, Port>,
};

type PlacedBlock = {
	+entry: IndexedBlock,
	+rect: LayoutRect,
};

type ValidatedEdges = {
	+all: LayoutEdge[],
	+primary: LayoutEdge[],
	+aux: LayoutEdge[],
};

type FrameBox = {
	+rect: LayoutRect,
	+index: number,
};

type OwnershipFrame = {
	+id: BlockId,
	+rect: LayoutRect,
	+zOrder: number,
	+index: number,
	+collapsedMembers: BlockId[] | null,
};

type ContainerMembership = {
	+containerIdByBlockId: Map<BlockId, BlockId>,
	+memberIdsByContainerId: Map<BlockId, BlockId[]>,
	+frameIdByBlockId: Map<BlockId, BlockId>,
	/** Every frame to the frames it travels with: the ones it shares area with, directly or not. */
	+stackByFrameId: Map<BlockId, BlockId[]>,
};

type ComposedBlocks = {
	+blocks: LayoutBlock[],
	+nodeById: Map<BlockId, LayoutBlock>,
};

type GroupedBlocks = {
	+groups: PlacementGroup[],
	+groupByNodeId: Map<BlockId, PlacementGroup>,
};

type Fallible<T> =
	| { +ok: true, +value: T }
	| { +ok: false, +reason: LayoutRejectedReason };

/**
 * Validates the model and derives everything the automatic layout needs from it. Any unexpected
 * input rejects the whole layout.
 *
 * A collapsed frame is an ordinary block of the size of its plate, and the blocks it hides are left
 * out: a connection to one of them is a connection to the plate standing in for it. The hidden blocks
 * follow the plate afterwards, see withHiddenBlocksFollowing.
 *
 * The owners the canvas shows, when given, are kept while their frame still contains the block: a node
 * carried in with its frame over another one is laid out with the frame that carried it.
 */
export function buildLayoutSnapshot(
	blocks: $ReadOnlyArray<Block>,
	connections: $ReadOnlyArray<Connection>,
	geometry: MeasuredBlocksGeometry | null | void,
	canvasOwners: Map<BlockId, BlockId> | null = null,
): LayoutSnapshotResult
{
	const indexed = indexBlocks(blocks);
	if (!indexed.ok)
	{
		return layoutRejected(indexed.reason);
	}

	const hidden = buildHiddenBlocks([...indexed.value.values()].map(({ block }) => block));

	const edges = buildEdges(connections, indexed.value, hidden);
	if (!edges.ok)
	{
		return layoutRejected(edges.reason);
	}

	const placed = placeBlocks(indexed.value, geometry, hidden);
	if (!placed.ok)
	{
		return layoutRejected(placed.reason);
	}

	const membership = deriveContainerMembership(placed.value, canvasOwners);
	if (!membership.ok)
	{
		return layoutRejected(membership.reason);
	}

	const composed = composeBlocks(placed.value, membership.value);
	const grouped = buildGroups(composed, membership.value);
	if (!grouped.ok)
	{
		return layoutRejected(grouped.reason);
	}

	const snapshot: LayoutSnapshot = {
		blocks: Object.freeze(composed.blocks),
		nodeById: composed.nodeById,
		groups: Object.freeze(grouped.value.groups),
		groupByNodeId: grouped.value.groupByNodeId,
		edges: Object.freeze(edges.value.all),
		primaryEdges: Object.freeze(edges.value.primary),
		auxEdges: Object.freeze(edges.value.aux),
	};

	return Object.freeze({ status: LAYOUT_STATUS.ok, snapshot: Object.freeze(snapshot) });
}

/**
 * The positions of a layout with the blocks hidden by a collapsed frame moved by the offset of the
 * plate standing in for them. The same map comes back when no plate moved.
 */
export function withHiddenBlocksFollowing(
	blocks: $ReadOnlyArray<Block>,
	positions: $ReadOnlyMap<BlockId, BlockPosition>,
): $ReadOnlyMap<BlockId, BlockPosition>
{
	const hidden = buildHiddenBlocks(blocks);
	if (hidden.size === 0)
	{
		return positions;
	}

	const positionById: Map<BlockId, BlockPosition> = new Map(blocks.map((block) => [block.id, block.position]));
	const followed: Map<BlockId, BlockPosition> = new Map(positions);

	for (const [blockId, proxyId] of hidden)
	{
		const proxyTo = positions.get(proxyId);
		const proxyFrom = positionById.get(proxyId);
		const from = positionById.get(blockId);
		if (!proxyTo || !proxyFrom || !from)
		{
			continue;
		}

		followed.set(blockId, { x: from.x + proxyTo.x - proxyFrom.x, y: from.y + proxyTo.y - proxyFrom.y });
	}

	return followed.size === positions.size ? positions : followed;
}

function isCollapsedFrame(block: Block): boolean
{
	return block.type === BLOCK_TYPES.FRAME && readFrameState(block.node).collapsed;
}

/** A frame drawn at its full size: a collapsed one is a plate and holds no blocks. */
function isExpandedFrame(block: Block): boolean
{
	return block.type === BLOCK_TYPES.FRAME && !isCollapsedFrame(block);
}

/** A container of the layout: a pool or an expanded frame; the plate of a collapsed frame is a block. */
function isLayoutContainer(block: Block): boolean
{
	return isBackdropBlockType(block.type) && !isCollapsedFrame(block);
}

function indexBlocks(blocks: $ReadOnlyArray<Block>): Fallible<Map<BlockId, IndexedBlock>>
{
	if (!Array.isArray(blocks))
	{
		return fail(LAYOUT_REJECTED_REASON.invalidGraph);
	}

	const index: Map<BlockId, IndexedBlock> = new Map();

	for (const [order, block] of blocks.entries())
	{
		if (!isRecord(block) || !isFilledString(block.id) || !isFilledString(block.type) || index.has(block.id))
		{
			return fail(LAYOUT_REJECTED_REASON.invalidGraph);
		}

		if (!isRecord(block.position) || !isSafeArrangeValue(block.position.x) || !isSafeArrangeValue(block.position.y))
		{
			return fail(LAYOUT_REJECTED_REASON.unsafeGeometry);
		}

		const ports = indexPorts(block);
		if (!ports.ok)
		{
			return ports;
		}

		index.set(block.id, { block, index: order, ports: ports.value });
	}

	return succeed(index);
}

function indexPorts(block: Block): Fallible<Map<PortId, Port>>
{
	const ports: Map<PortId, Port> = new Map();

	if (block.ports === null || block.ports === undefined)
	{
		return succeed(ports);
	}

	if (!Array.isArray(block.ports))
	{
		return fail(LAYOUT_REJECTED_REASON.invalidGraph);
	}

	for (const port of block.ports)
	{
		if (!isRecord(port) || !isFilledString(port.id) || ports.has(port.id))
		{
			return fail(LAYOUT_REJECTED_REASON.invalidGraph);
		}

		ports.set(port.id, port);
	}

	return succeed(ports);
}

/** Edge identity is the source/target block and port quadruple; `connection.id` is not used. */
function buildEdges(
	connections: $ReadOnlyArray<Connection>,
	index: Map<BlockId, IndexedBlock>,
	hidden: Map<BlockId, BlockId>,
): Fallible<ValidatedEdges>
{
	if (!Array.isArray(connections))
	{
		return fail(LAYOUT_REJECTED_REASON.invalidGraph);
	}

	const all: LayoutEdge[] = [];
	const primary: LayoutEdge[] = [];
	const aux: LayoutEdge[] = [];
	const seen: Set<string> = new Set();

	for (const connection of connections)
	{
		if (!isRecord(connection))
		{
			return fail(LAYOUT_REJECTED_REASON.invalidGraph);
		}

		const { sourceBlockId, sourcePortId, targetBlockId, targetPortId } = connection;
		const source = index.get(sourceBlockId);
		const target = index.get(targetBlockId);
		const sourcePort = source?.ports.get(sourcePortId);
		const targetPort = target?.ports.get(targetPortId);

		if (!source || !target || !sourcePort || !targetPort)
		{
			return fail(LAYOUT_REJECTED_REASON.invalidGraph);
		}

		const sourceNodeId = hidden.get(sourceBlockId) ?? sourceBlockId;
		const targetNodeId = hidden.get(targetBlockId) ?? targetBlockId;
		// A connection inside the content of one plate is no connection of the layout at all.
		if (sourceNodeId === targetNodeId && sourceBlockId !== targetBlockId)
		{
			continue;
		}

		const identity = edgeIdentity(sourceNodeId, sourcePortId, targetNodeId, targetPortId);
		if (seen.has(identity))
		{
			continue;
		}
		seen.add(identity);

		const edge = { sourceNodeId, targetNodeId };
		all.push(edge);

		if (isPrimaryEdge(connection, sourcePort, targetPort))
		{
			primary.push(edge);
		}

		const attachment = auxAttachment(edge, sourcePort, targetPort);
		if (attachment !== null)
		{
			aux.push(attachment);
		}
	}

	return succeed({ all, primary, aux });
}

/** Identity of a connection: the four identifiers that make it, in one key no part can forge. */
function edgeIdentity(sourceBlockId: string, sourcePortId: string, targetBlockId: string, targetPortId: string): string
{
	return escapeEdgeKeyPart(sourceBlockId)
		+ EDGE_KEY_SEPARATOR + escapeEdgeKeyPart(sourcePortId)
		+ EDGE_KEY_SEPARATOR + escapeEdgeKeyPart(targetBlockId)
		+ EDGE_KEY_SEPARATOR + escapeEdgeKeyPart(targetPortId);
}

function escapeEdgeKeyPart(value: string): string
{
	if (!value.includes(EDGE_KEY_SEPARATOR) && !value.includes(EDGE_KEY_ESCAPE))
	{
		return value;
	}

	return value.replaceAll(EDGE_KEY_ESCAPABLE, `${EDGE_KEY_ESCAPE}$&`);
}

function isPrimaryEdge(connection: Connection, sourcePort: Port, targetPort: Port): boolean
{
	if (connection.type === AUX_CONNECTION_TYPE || connection.sourceBlockId === connection.targetBlockId)
	{
		return false;
	}

	if (sourcePort.isActive === false || targetPort.isActive === false)
	{
		return false;
	}

	return PRIMARY_TARGET_PORT_TYPES.get(sourcePort.type)?.has(targetPort.type) ?? false;
}

/**
 * A tool attachment reduced to one direction: the `aux` port always belongs to the owner and the
 * `topAux` one to the tool (validate-connection-rules.js `validationAuxRule`), so an edge stored the
 * other way round is turned over here instead of being read twice later.
 */
function auxAttachment(edge: LayoutEdge, sourcePort: Port, targetPort: Port): LayoutEdge | null
{
	if (edge.sourceNodeId === edge.targetNodeId || sourcePort.isActive === false || targetPort.isActive === false)
	{
		return null;
	}

	if (sourcePort.type === PORT_TYPES.aux && targetPort.type === PORT_TYPES.topAux)
	{
		return edge;
	}

	if (sourcePort.type === PORT_TYPES.topAux && targetPort.type === PORT_TYPES.aux)
	{
		return { sourceNodeId: edge.targetNodeId, targetNodeId: edge.sourceNodeId };
	}

	return null;
}

function placeBlocks(
	index: Map<BlockId, IndexedBlock>,
	geometry: MeasuredBlocksGeometry | null | void,
	hidden: Map<BlockId, BlockId>,
): Fallible<PlacedBlock[]>
{
	const measured = copyMeasuredSizes(geometry, index);
	const placed: PlacedBlock[] = [];

	for (const [id, entry] of index)
	{
		if (hidden.has(id))
		{
			continue;
		}

		const size = resolveSize(entry, measured.get(id));
		if (!size.ok)
		{
			return size;
		}

		const rect = toVisualRect(entry.block, size.value);
		if (!isSafeRect(rect))
		{
			return fail(LAYOUT_REJECTED_REASON.unsafeGeometry);
		}

		placed.push({ entry, rect });
	}

	return succeed(placed);
}

/**
 * Own measured sizes of known blocks. The stored `x`/`y` are deliberately ignored: a block moved
 * while off screen keeps a stale measured position, whereas its model position is always current.
 */
function copyMeasuredSizes(
	geometry: MeasuredBlocksGeometry | null | void,
	index: Map<BlockId, IndexedBlock>,
): Map<BlockId, Size>
{
	const sizes: Map<BlockId, Size> = new Map();

	if (!isRecord(geometry))
	{
		return sizes;
	}

	for (const [blockId, rect] of Object.entries(geometry))
	{
		if (!index.has(blockId) || !isRecord(rect))
		{
			continue;
		}

		if (isPositiveSafeValue(rect.width) && isPositiveSafeValue(rect.height))
		{
			sizes.set(blockId, { width: rect.width, height: rect.height });
		}
	}

	return sizes;
}

function resolveSize(entry: IndexedBlock, measured: Size | void): Fallible<Size>
{
	if (isBackdropBlockType(entry.block.type))
	{
		return containerSize(entry.block);
	}

	if (measured)
	{
		return succeed(measured);
	}

	const fallback = fallbackSize(entry);

	return fallback === null ? fail(LAYOUT_REJECTED_REASON.invalidGraph) : succeed(fallback);
}

/**
 * A container - a frame or a pool - keeps the size it was resized to; it is never measured and never
 * recomputed. A collapsed frame keeps the size of its plate.
 */
function containerSize(block: Block): Fallible<Size>
{
	const dimensions = block.dimensions;

	if (!isRecord(dimensions) || !isPositiveSafeValue(dimensions.width) || !isPositiveSafeValue(dimensions.height))
	{
		return fail(LAYOUT_REJECTED_REASON.unsafeGeometry);
	}

	return succeed({ width: dimensions.width, height: dimensions.height });
}

function fallbackSize(entry: IndexedBlock): Size | null
{
	const { block } = entry;

	if (block.type === BLOCK_TYPES.SIMPLE || block.type === BLOCK_TYPES.TRIGGER || block.type === BLOCK_TYPES.TOOL)
	{
		return { width: FALLBACK.simpleWidth, height: FALLBACK.simpleHeight };
	}

	if (block.type === BLOCK_TYPES.OPERATORS)
	{
		const rows = Math.max(countPorts(entry, PORT_TYPES.input), countPorts(entry, PORT_TYPES.output));

		return {
			width: FALLBACK.operatorWidth,
			height: FALLBACK.operatorBaseHeight + Math.max(0, rows - 1) * FALLBACK.operatorRowHeight,
		};
	}

	if (block.type === BLOCK_TYPES.COMPLEX)
	{
		return complexSize(entry);
	}

	if (block.type === BLOCK_TYPES.SERVICES)
	{
		// A service is always drawn at a fixed width, unlike a complex node: block-service.js passes
		// the literal to BlockContainer and never reads `dimensions`, which a block still carries from
		// the catalog. Reading the stored width here would describe a box the canvas does not draw.
		return {
			width: FALLBACK.serviceWidth,
			height: block.activity?.Type === SETUP_TEMPLATE_ACTIVITY
				? FALLBACK.setupTemplateServiceHeight
				: FALLBACK.serviceHeight,
		};
	}

	if (block.type === BLOCK_TYPES.COMMENT)
	{
		// A comment is an ordinary rectangle without ports; it keeps the size it is drawn at.
		const { dimensions } = block;

		return isRecord(dimensions) && isPositiveSafeValue(dimensions.width) && isPositiveSafeValue(dimensions.height)
			? { width: dimensions.width, height: dimensions.height }
			: null;
	}

	return null;
}

/**
 * Both rule columns of a complex node are always drawn, so the taller one sets the height, and
 * neither ever falls below the minimum row count the widget reserves. Counting fewer rows than that
 * would place the boxes closer than they are drawn and let the layout pass an overlap as valid.
 */
function complexSize(entry: IndexedBlock): Size
{
	const switchNode = isSwitchNode(entry.block);
	const rows = Math.max(
		countPorts(entry, PORT_TYPES.output),
		countPorts(entry, PORT_TYPES.input),
		switchNode ? FALLBACK.switchNodeMinRows : FALLBACK.complexMinRows,
	);

	return {
		width: complexWidth(entry.block, switchNode),
		height: FALLBACK.complexBaseHeight + rows * FALLBACK.complexRowHeight,
	};
}

function complexWidth(block: Block, switchNode: boolean): number
{
	if (switchNode)
	{
		return FALLBACK.switchNodeWidth;
	}

	const dimensions = block.dimensions;

	return isRecord(dimensions) && isPositiveSafeValue(dimensions.width) ? dimensions.width : FALLBACK.complexWidth;
}

function countPorts(entry: IndexedBlock, type: string): number
{
	let count = 0;

	for (const port of entry.ports.values())
	{
		if (port.type === type)
		{
			count++;
		}
	}

	return count;
}

function toVisualRect(block: Block, size: Size): LayoutRect
{
	const overhang = block.type === BLOCK_TYPES.TRIGGER ? TRIGGER_LEFT_OVERHANG : 0;

	return {
		x: block.position.x - overhang,
		y: block.position.y,
		width: size.width + overhang,
		height: size.height,
	};
}

/**
 * A container - a frame or a pool - holds a rigid group of blocks, and the two kinds decide their
 * members by their own rules.
 *
 * Frame membership follows the ownership rule the canvas and the server share (assignFrameOwnership,
 * FrameOwnership): a block belongs to the holder containing it entirely - the nested one before its
 * container, the lower one of the stack where frames cross, the earlier one in the model on a tie. A frame
 * raised above the nodes holds nothing. The rectangles are the server's: coordinates truncated the way
 * PHP casts to int, a block sized by its type only, the frame boundary counted as inside, a collapsed
 * frame by its expanded size. A block the canvas gives an owner is sized by its own dimensions, as the
 * canvas sizes it: a node narrower than its type stays with the frame that holds it on the canvas.
 * Only an expanded frame holds members in the layout: a block a collapsed
 * frame owns without hiding it stays free, as on the server. No frame is a member, the plate of a
 * collapsed one included: a frame is never owned by another frame, on the canvas and on the server alike.
 *
 * A pool holds the activities whose centre stands in one of its lanes, the rule of its lane lists
 * (`standingPoolIds`); a pool whose lanes cannot be read holds nothing.
 *
 * What the members are to each other is not asked. A frame is an annotation the author draws over a
 * region of the canvas, so it may hold several unrelated flows or nothing at all. Frames sharing area
 * travel together as one stack. Only an undecidable grouping is refused: a pool sharing area with another
 * container, or a block claimed by a frame and a pool at once. A container is never a member of another one.
 *
 * The passes over the containers are plain nested loops. Containers are drawn by hand over regions of the
 * canvas, so their number stays in the units and an interval index over them would cost more than it saves.
 */
function deriveContainerMembership(
	placed: $ReadOnlyArray<PlacedBlock>,
	canvasOwners: Map<BlockId, BlockId> | null,
): Fallible<ContainerMembership>
{
	const boxes = collectFrameBoxes(placed);
	if (!boxes.ok)
	{
		return boxes;
	}

	const poolBoxes = collectPoolBoxes(placed);
	if (!poolBoxes.ok)
	{
		return poolBoxes;
	}

	const violation = validatePools(poolBoxes.value, boxes.value);
	if (violation !== null)
	{
		return fail(violation);
	}

	const preferredOwners = canvasOwners instanceof Map ? canvasOwners : null;
	const ownerOf = assignFrameOwnership(
		collectOwnershipFrames(placed),
		collectOwnershipRects(placed, preferredOwners),
		preferredOwners,
	);
	const poolIdByBlockId = standingPoolIds(placed.map(({ entry }) => entry.block));

	const containerIdByBlockId: Map<BlockId, BlockId> = new Map();
	const memberIdsByContainerId: Map<BlockId, BlockId[]> = new Map();
	const frameIdByBlockId: Map<BlockId, BlockId> = new Map();

	for (const containerId of [...boxes.value.keys(), ...poolBoxes.value.keys()])
	{
		memberIdsByContainerId.set(containerId, []);
	}

	for (const { entry } of placed)
	{
		if (isLayoutContainer(entry.block))
		{
			continue;
		}

		const frameOwner = ownerOf.get(entry.block.id);
		const frameId = frameOwner !== undefined && boxes.value.has(frameOwner) ? frameOwner : null;
		const poolId = poolIdByBlockId.get(entry.block.id) ?? null;
		// A block claimed by a frame and by a pool at once is as undecidable as two pools sharing area.
		if (frameId !== null && poolId !== null)
		{
			return fail(LAYOUT_REJECTED_REASON.rigidGroupOverlap);
		}

		const owner = frameId ?? poolId;
		if (owner === null || !memberIdsByContainerId.has(owner))
		{
			continue;
		}

		containerIdByBlockId.set(entry.block.id, owner);
		memberIdsByContainerId.get(owner)?.push(entry.block.id);

		if (frameId !== null)
		{
			frameIdByBlockId.set(entry.block.id, frameId);
		}
	}

	return succeed({
		containerIdByBlockId,
		memberIdsByContainerId,
		frameIdByBlockId,
		stackByFrameId: collectFrameStacks(boxes.value),
	});
}

function collectPoolBoxes(placed: $ReadOnlyArray<PlacedBlock>): Fallible<Map<BlockId, LayoutRect>>
{
	const boxes: Map<BlockId, LayoutRect> = new Map();

	for (const { entry } of placed)
	{
		if (!isLayoutContainer(entry.block) || entry.block.type === BLOCK_TYPES.FRAME)
		{
			continue;
		}

		const size = containerSize(entry.block);
		if (!size.ok)
		{
			return size;
		}

		boxes.set(entry.block.id, truncatedRect(entry.block, size.value));
	}

	return succeed(boxes);
}

/**
 * A pool is a rigid container: sharing area with another pool or with an expanded frame leaves the
 * membership of the blocks between them undecidable. Frames sharing area with each other form a stack.
 */
function validatePools(
	poolBoxes: Map<BlockId, LayoutRect>,
	frameBoxes: Map<BlockId, FrameBox>,
): LayoutRejectedReason | null
{
	const others = [
		...[...poolBoxes].map(([id, rect]) => ({ id, rect })),
		...[...frameBoxes].map(([id, box]) => ({ id, rect: box.rect })),
	];

	for (const [poolId, poolRect] of poolBoxes)
	{
		if (others.some((other) => other.id !== poolId && rectsShareArea(poolRect, other.rect)))
		{
			return LAYOUT_REJECTED_REASON.rigidGroupOverlap;
		}
	}

	return null;
}

function collectFrameBoxes(placed: $ReadOnlyArray<PlacedBlock>): Fallible<Map<BlockId, FrameBox>>
{
	const boxes: Map<BlockId, FrameBox> = new Map();

	for (const { entry } of placed)
	{
		if (!isExpandedFrame(entry.block))
		{
			continue;
		}

		const size = containerSize(entry.block);
		if (!size.ok)
		{
			return size;
		}

		boxes.set(entry.block.id, {
			rect: truncatedRect(entry.block, size.value),
			index: entry.index,
		});
	}

	return succeed(boxes);
}

/** Every frame of the layout as the ownership rule reads it; containerSize has validated the sizes. */
function collectOwnershipFrames(placed: $ReadOnlyArray<PlacedBlock>): Array<OwnershipFrame>
{
	const frames = [];

	for (const { entry } of placed)
	{
		if (entry.block.type !== BLOCK_TYPES.FRAME)
		{
			continue;
		}

		const { collapsed, zOrder, expandedSize, collapsedMembers } = readFrameState(entry.block.node);
		frames.push({
			id: entry.block.id,
			rect: truncatedRect(
				entry.block,
				collapsed && expandedSize !== null ? expandedSize : hitTestSize(entry.block),
			),
			zOrder,
			index: entry.index,
			collapsedMembers: collapsed ? collapsedMembers : null,
		});
	}

	return frames;
}

/** The blocks that may be members: every placed block but a container, a frame expanded or collapsed. */
function collectOwnershipRects(
	placed: $ReadOnlyArray<PlacedBlock>,
	canvasOwners: Map<BlockId, BlockId> | null,
): Map<BlockId, LayoutRect>
{
	const rects: Map<BlockId, LayoutRect> = new Map();

	for (const { entry } of placed)
	{
		if (!isBackdropBlockType(entry.block.type))
		{
			const size = canvasOwners?.has(entry.block.id) ? canvasSize(entry.block) : hitTestSize(entry.block);
			rects.set(entry.block.id, truncatedRect(entry.block, size));
		}
	}

	return rects;
}

/** The size the ownership of the canvas reads a block by (frame-membership.ts): its own dimensions. */
function canvasSize(block: Block): Size
{
	const { dimensions } = block;
	if (isRecord(dimensions) && isPositiveSafeValue(dimensions.width) && isPositiveSafeValue(dimensions.height))
	{
		return { width: dimensions.width, height: dimensions.height };
	}

	return hitTestSize(block);
}

function truncatedRect(block: Block, size: Size): LayoutRect
{
	return {
		x: Math.trunc(block.position.x),
		y: Math.trunc(block.position.y),
		width: Math.trunc(size.width),
		height: Math.trunc(size.height),
	};
}

function hitTestSize(block: Block): Size
{
	// The plate of a collapsed frame is drawn at the size it carries; containerSize has validated it.
	if (block.type === BLOCK_TYPES.FRAME)
	{
		return { width: block.dimensions.width, height: block.dimensions.height };
	}

	if (block.type === BLOCK_TYPES.COMPLEX)
	{
		return isSwitchNode(block) ? HIT_TEST_SIZE.switchNode : HIT_TEST_SIZE.complex;
	}

	return block.type === BLOCK_TYPES.OPERATORS ? HIT_TEST_SIZE.operators : HIT_TEST_SIZE.simple;
}

/**
 * The frames sharing area, directly or through another frame, travel together: moved apart, a frame
 * lying over another one would be pulled off it. Each stack lists its frames in the model order.
 */
function collectFrameStacks(boxes: Map<BlockId, FrameBox>): Map<BlockId, BlockId[]>
{
	const stackByFrameId: Map<BlockId, BlockId[]> = new Map();

	for (const frameId of boxes.keys())
	{
		if (stackByFrameId.has(frameId))
		{
			continue;
		}

		const stack = [frameId];
		stackByFrameId.set(frameId, stack);

		for (let cursor = 0; cursor < stack.length; cursor++)
		{
			const box = boxes.get(stack[cursor]);

			for (const [otherId, other] of boxes)
			{
				if (!stackByFrameId.has(otherId) && box && rectsShareArea(box.rect, other.rect))
				{
					stack.push(otherId);
					stackByFrameId.set(otherId, stack);
				}
			}
		}

		stack.sort((first, second) => (boxes.get(first)?.index ?? 0) - (boxes.get(second)?.index ?? 0));
	}

	return stackByFrameId;
}

/** Nesting and crossing are both a positive-area overlap; touching along a border is not. */
function rectsShareArea(box: LayoutRect, other: LayoutRect): boolean
{
	return box.x < other.x + other.width
		&& other.x < box.x + box.width
		&& box.y < other.y + other.height
		&& other.y < box.y + box.height;
}

function composeBlocks(placed: $ReadOnlyArray<PlacedBlock>, membership: ContainerMembership): ComposedBlocks
{
	const blocks: LayoutBlock[] = [];
	const nodeById: Map<BlockId, LayoutBlock> = new Map();

	for (const { entry, rect } of placed)
	{
		const layoutBlock: LayoutBlock = {
			id: entry.block.id,
			index: entry.index,
			type: entry.block.type,
			isFrame: isExpandedFrame(entry.block),
			frameId: membership.frameIdByBlockId.get(entry.block.id) ?? null,
			isContainer: isLayoutContainer(entry.block),
			containerId: membership.containerIdByBlockId.get(entry.block.id) ?? null,
			position: { x: entry.block.position.x, y: entry.block.position.y },
			rect,
		};

		blocks.push(layoutBlock);
		nodeById.set(layoutBlock.id, layoutBlock);
	}

	return { blocks, nodeById };
}

/**
 * One rigid group per pool, one per stack of frames and one per remaining block. The group index follows
 * the model order of its earliest block, so every later pass has a stable tiebreaker.
 */
function buildGroups(composed: ComposedBlocks, membership: ContainerMembership): Fallible<GroupedBlocks>
{
	const { memberIdsByContainerId, stackByFrameId } = membership;

	const groups: PlacementGroup[] = [];
	const groupByNodeId: Map<BlockId, PlacementGroup> = new Map();

	for (const block of composed.blocks)
	{
		if (groupByNodeId.has(block.id))
		{
			continue;
		}

		const containerId = block.isContainer ? block.id : block.containerId;
		const nodeIds = containerId === null
			? [block.id]
			: stackNodeIds(stackByFrameId.get(containerId) ?? [containerId], memberIdsByContainerId, composed.nodeById);

		const bounds = unionBounds(nodeIds, composed.nodeById);
		if (bounds === null)
		{
			return fail(LAYOUT_REJECTED_REASON.unsafeGeometry);
		}

		const group: PlacementGroup = { index: groups.length, isRigid: containerId !== null, nodeIds, bounds };
		groups.push(group);

		for (const id of nodeIds)
		{
			groupByNodeId.set(id, group);
		}
	}

	return succeed({ groups, groupByNodeId });
}

/** The containers of the stack first - a pool stands alone - then their members in the model order. */
function stackNodeIds(
	frameIds: $ReadOnlyArray<BlockId>,
	memberIdsByFrameId: Map<BlockId, BlockId[]>,
	nodeById: Map<BlockId, LayoutBlock>,
): BlockId[]
{
	const memberIds = frameIds.flatMap((frameId) => memberIdsByFrameId.get(frameId) ?? []);
	if (frameIds.length > 1)
	{
		memberIds.sort((first, second) => (nodeById.get(first)?.index ?? 0) - (nodeById.get(second)?.index ?? 0));
	}

	return [...frameIds, ...memberIds];
}

function unionBounds(nodeIds: $ReadOnlyArray<BlockId>, nodeById: Map<BlockId, LayoutBlock>): LayoutRect | null
{
	let minX = Number.POSITIVE_INFINITY;
	let minY = Number.POSITIVE_INFINITY;
	let maxX = Number.NEGATIVE_INFINITY;
	let maxY = Number.NEGATIVE_INFINITY;

	for (const id of nodeIds)
	{
		const rect = nodeById.get(id)?.rect;
		if (!rect)
		{
			return null;
		}

		minX = Math.min(minX, rect.x);
		minY = Math.min(minY, rect.y);
		maxX = Math.max(maxX, rect.x + rect.width);
		maxY = Math.max(maxY, rect.y + rect.height);
	}

	const bounds = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };

	return isSafeRect(bounds) ? bounds : null;
}

function isSwitchNode(block: Block): boolean
{
	return block.activity?.Type === SWITCH_NODE_ACTIVITY;
}

function isRecord(value: mixed): boolean
{
	return Type.isObjectLike(value);
}

function isFilledString(value: mixed): boolean
{
	return Type.isStringFilled(value);
}

function isPositiveSafeValue(value: mixed): boolean
{
	return isSafeArrangeValue(value) && value > 0;
}

function isSafeRect(rect: LayoutRect): boolean
{
	return isSafeArrangeValue(rect.x)
		&& isSafeArrangeValue(rect.y)
		&& isPositiveSafeValue(rect.width)
		&& isPositiveSafeValue(rect.height)
		&& isSafeArrangeValue(rect.x + rect.width)
		&& isSafeArrangeValue(rect.y + rect.height);
}

function succeed<T>(value: T): Fallible<T>
{
	return { ok: true, value };
}

function fail<T>(reason: LayoutRejectedReason): Fallible<T>
{
	return { ok: false, reason };
}
