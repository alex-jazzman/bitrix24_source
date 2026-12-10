import { Loc, Type } from 'main.core';

import { buildHiddenBlocks } from '../../../entities/blocks/lib/frame-membership.ts';
import { BLOCK_TYPES, PORT_TYPES } from '../../../shared/constants';
import { type Block, type BlockId, type Connection, type Port, type PortId } from '../../../shared/types';
import { getBlockUserTitle } from '../../../shared/utils/block-title';
import { formatPhrase, formatPluralPhrase } from '../../../shared/utils/format-phrase';
import { isDiagramNavigationNode } from './diagram-a11y-node';

/**
 * The only source of the accessible texts of the diagram: the name of a node, the name of a
 * connection, the description of the relations of a node and the summary of the whole diagram.
 *
 * Every function has a pair ending in `Messages` - the variant for `announce()`. A DOM text is full
 * and never truncated; an announcement is cut into messages of at most `ANNOUNCE_MESSAGE_LIMIT`
 * characters, a title inside it is shortened to `ANNOUNCE_TITLE_LIMIT`, and a long list is split by
 * its items. Neither variant reads the position or the dimensions of a block: the model does not
 * change while a node is dragged.
 */

export type NodeState = 'deactivated' | 'publishError' | 'notPublished';

export type NodeView = {
	title: string,
	ports: Array<Port>,
	states: Array<NodeState>,
};

type PortInfo = {
	index: number,
	title: string,
	type: string,
};

type AuxRelation = {
	connection: Connection,
	otherBlockId: BlockId,
};

type ScopePin = {
	id: string,
	direction: 'input' | 'output',
	title: string,
};

type ScopeProjection = {
	pins: Array<ScopePin>,
	edges: Array<{
		id: string,
		pinId: string,
		direction: 'input' | 'output',
		blockId: BlockId,
		portId: PortId,
	}>,
};

export type DiagramA11yGraph = {
	order: Array<BlockId>,
	blocks: Map<BlockId, Block>,
	pins: Map<BlockId, ScopePin>,
	views: Map<BlockId, NodeView>,
	ports: Map<BlockId, Map<PortId, PortInfo>>,
	outgoing: Map<BlockId, Array<Connection>>,
	incoming: Map<BlockId, Array<Connection>>,
	aux: Map<BlockId, Array<AuxRelation>>,
	linked: Set<BlockId>,
	hidden: Map<BlockId, BlockId>,
};

export const ANNOUNCE_MESSAGE_LIMIT = 160;
export const ANNOUNCE_TITLE_LIMIT = 36;
export const RELATIONS_LIST_LIMIT = 10;
export const SUMMARY_START_LIMIT = 3;

const PHRASE_PREFIX = 'BIZPROCDESIGNER_EDITOR_A11Y_';
const AUX_CONNECTION_TYPE = 'aux';
const ELLIPSIS = '…';

const TYPE_ORDER: Array<string> = [
	BLOCK_TYPES.SIMPLE,
	BLOCK_TYPES.TRIGGER,
	BLOCK_TYPES.COMPLEX,
	BLOCK_TYPES.TOOL,
	BLOCK_TYPES.SERVICES,
	BLOCK_TYPES.OPERATORS,
	BLOCK_TYPES.FRAME,
	BLOCK_TYPES.POOL,
];

const TYPE_PHRASE_SUFFIX: { [string]: string } = Object.freeze({
	[BLOCK_TYPES.SIMPLE]: 'SIMPLE',
	[BLOCK_TYPES.TRIGGER]: 'TRIGGER',
	[BLOCK_TYPES.COMPLEX]: 'COMPLEX',
	[BLOCK_TYPES.TOOL]: 'TOOL',
	[BLOCK_TYPES.SERVICES]: 'SERVICES',
	[BLOCK_TYPES.OPERATORS]: 'OPERATORS',
	[BLOCK_TYPES.FRAME]: 'FRAME',
	[BLOCK_TYPES.POOL]: 'POOL',
});

const TYPES_WITH_PORT_COUNTS: Set<string> = new Set([
	BLOCK_TYPES.SIMPLE,
	BLOCK_TYPES.TRIGGER,
	BLOCK_TYPES.COMPLEX,
	BLOCK_TYPES.SERVICES,
	BLOCK_TYPES.OPERATORS,
]);

const STATE_PHRASE_SUFFIX: Array<[NodeState, string]> = [
	['deactivated', 'STATE_DEACTIVATED'],
	['publishError', 'STATE_PUBLISH_ERROR'],
	['notPublished', 'STATE_NOT_PUBLISHED'],
];

const INPUT_PORT_TYPES: Set<string> = new Set([PORT_TYPES.input, PORT_TYPES.inputRelation]);
const OUTPUT_PORT_TYPES: Set<string> = new Set([PORT_TYPES.output, PORT_TYPES.outputRelation]);
const AUX_PORT_TYPES: Set<string> = new Set([PORT_TYPES.aux, PORT_TYPES.topAux]);

function phrase(suffix: string, values: { [string]: string } = {}): string
{
	return formatPhrase(Loc.getMessage(PHRASE_PREFIX + suffix), values);
}

function isBackdrop(type: ?string): boolean
{
	return type === BLOCK_TYPES.FRAME || type === BLOCK_TYPES.POOL;
}

/** A comment is a note for people beside the process: no ports, no relations, not a step of it. */
function isComment(type: ?string): boolean
{
	return type === BLOCK_TYPES.COMMENT;
}

// Control characters and line breaks of a plain text become spaces: a name is said in one line.
const CONTROL_CHARACTERS = /[\p{Cc}\s]+/gu;

/** The name of a comment says what it is and what it says, the text read in full or shortened. */
function buildCommentName(block: Block, announce: boolean): string
{
	const raw = Type.isString(block.node?.commentText) ? block.node.commentText : '';
	const text = raw.replaceAll(CONTROL_CHARACTERS, ' ').trim();

	if (text === '')
	{
		return phrase('NODE_COMMENT_EMPTY_ARIA');
	}

	return phrase('NODE_COMMENT_ARIA', { TEXT: announce ? truncate(text) : text });
}

function truncate(text: string): string
{
	const characters = [...text];

	if (characters.length <= ANNOUNCE_TITLE_LIMIT)
	{
		return text;
	}

	return characters.slice(0, ANNOUNCE_TITLE_LIMIT - 1).join('').trimEnd() + ELLIPSIS;
}

function clean(text: mixed): string
{
	return Type.isString(text) ? text.trim() : '';
}

/**
 * The title a user sees on a node. A frame and a pool show the title of their activity; every other
 * node, the complex one included, shows the user title if there is one and the catalog title
 * otherwise.
 */
export function getBlockDisplayTitle(block: Block): string
{
	if (isBackdrop(block.type))
	{
		return clean(block.activity?.Properties?.Title);
	}

	return clean(getBlockUserTitle(block) ?? block.node?.title);
}

function normalizeView(view: ?NodeView): NodeView
{
	return {
		title: clean(view?.title),
		ports: Type.isArray(view?.ports) ? view.ports : [],
		states: Type.isArray(view?.states) ? view.states : [],
	};
}

function pushTo<T>(index: Map<BlockId, Array<T>>, blockId: BlockId, item: T): void
{
	const list = index.get(blockId);

	if (list === undefined)
	{
		index.set(blockId, [item]);
	}
	else
	{
		list.push(item);
	}
}

/**
 * Every index the texts are built from, in one pass over the blocks and one over the connections.
 * The texts read the indices only, never the arrays of the store. A connection whose end is not a
 * block of the diagram is left out.
 */
export function buildDiagramA11yGraph(
	blocks: Array<Block>,
	connections: Array<Connection>,
	resolveView: (Block) => NodeView,
	scopeProjection: ?ScopeProjection = null,
): DiagramA11yGraph
{
	const graph: DiagramA11yGraph = {
		order: [],
		blocks: new Map(),
		pins: new Map(),
		views: new Map(),
		ports: new Map(),
		outgoing: new Map(),
		incoming: new Map(),
		aux: new Map(),
		linked: new Set(),
		hidden: new Map(),
	};

	for (const block of blocks)
	{
		const blockId = block.id;

		if (graph.blocks.has(blockId))
		{
			continue;
		}

		const view = normalizeView(resolveView(block));
		const ports = new Map();
		view.ports.forEach((port, index) => {
			ports.set(port.id, { index, title: clean(port.title), type: port.type });
		});

		graph.order.push(blockId);
		graph.blocks.set(blockId, block);
		graph.views.set(blockId, view);
		graph.ports.set(blockId, ports);
	}

	graph.hidden = buildHiddenBlocks([...graph.blocks.values()]);

	for (const connection of connections)
	{
		const { sourceBlockId, targetBlockId } = connection;

		if (!graph.blocks.has(sourceBlockId) || !graph.blocks.has(targetBlockId))
		{
			continue;
		}

		graph.linked.add(sourceBlockId);
		graph.linked.add(targetBlockId);

		if (isAuxConnection(connection, graph))
		{
			pushTo(graph.aux, sourceBlockId, { connection, otherBlockId: targetBlockId });
			if (sourceBlockId !== targetBlockId)
			{
				pushTo(graph.aux, targetBlockId, { connection, otherBlockId: sourceBlockId });
			}

			continue;
		}

		pushTo(graph.outgoing, sourceBlockId, connection);
		pushTo(graph.incoming, targetBlockId, connection);
	}

	for (const pin of scopeProjection?.pins ?? [])
	{
		graph.pins.set(pin.id, pin);
	}

	for (const edge of scopeProjection?.edges ?? [])
	{
		if (!graph.pins.has(edge.pinId) || !graph.blocks.has(edge.blockId))
		{
			continue;
		}

		const connection = edge.direction === 'input'
			? {
				id: edge.id,
				sourceBlockId: edge.pinId,
				sourcePortId: '',
				targetBlockId: edge.blockId,
				targetPortId: edge.portId,
			}
			: {
				id: edge.id,
				sourceBlockId: edge.blockId,
				sourcePortId: edge.portId,
				targetBlockId: edge.pinId,
				targetPortId: '',
			}
		;
		pushTo(graph.outgoing, connection.sourceBlockId, connection);
		pushTo(graph.incoming, connection.targetBlockId, connection);
		graph.linked.add(connection.sourceBlockId);
		graph.linked.add(connection.targetBlockId);
	}

	return graph;
}

function isAuxConnection(connection: Connection, graph: DiagramA11yGraph): boolean
{
	if (connection.type === AUX_CONNECTION_TYPE)
	{
		return true;
	}

	const sourcePort = graph.ports.get(connection.sourceBlockId)?.get(connection.sourcePortId);

	return sourcePort !== undefined && AUX_PORT_TYPES.has(sourcePort.type);
}

function typeName(type: ?string): string
{
	const suffix = TYPE_PHRASE_SUFFIX[type ?? ''];

	return suffix === undefined ? '' : phrase(`NODE_TYPE_${suffix}`);
}

/** How a node is called inside another text: its title, or its type when it has no title. */
function nodeLabel(blockId: BlockId, graph: DiagramA11yGraph, announce: boolean): string
{
	const pin = graph.pins.get(blockId);
	if (pin !== undefined)
	{
		return buildScopePinName(pin, announce);
	}

	const title = graph.views.get(blockId)?.title ?? '';
	const label = title === '' ? typeName(graph.blocks.get(blockId)?.type) : title;

	return announce ? truncate(label) : label;
}

function branchOf(connection: Connection, graph: DiagramA11yGraph, announce: boolean): string
{
	const title = graph.ports.get(connection.sourceBlockId)?.get(connection.sourcePortId)?.title ?? '';

	return announce ? truncate(title) : title;
}

/**
 * The sentences of one list. A DOM text keeps the list in one sentence; an announcement puts as many
 * items into a sentence as its limit allows and carries the rest into the next ones, each rendered
 * by the same template. The remainder over `limit` is named once, in the last sentence.
 */
function listSentences(
	items: Array<string>,
	limit: number,
	announce: boolean,
	render: (list: string, isFirst: boolean) => string,
): Array<string>
{
	const named = items.filter((item) => item !== '');
	const shown = named.slice(0, limit);

	if (shown.length === 0)
	{
		return [];
	}

	const rest = named.length - shown.length;
	const more = rest > 0 ? phrase('LIST_MORE', { COUNT: String(rest) }) : '';
	const join = (chunk: Array<string>, isLast: boolean): string => {
		const list = chunk.join(', ');

		return isLast && more !== '' ? `${list} ${more}` : list;
	};

	if (!announce)
	{
		return [render(join(shown, true), true)].filter((sentence) => sentence !== '');
	}

	const chunks: Array<Array<string>> = [];
	let current: Array<string> = [];
	shown.forEach((item) => {
		const candidate = [...current, item];
		if (current.length > 0 && render(join(candidate, false), chunks.length === 0).length > ANNOUNCE_MESSAGE_LIMIT)
		{
			chunks.push(current);
			current = [item];
		}
		else
		{
			current = candidate;
		}
	});
	chunks.push(current);

	const last = chunks[chunks.length - 1];
	if (
		last.length > 1
		&& render(join(last, true), chunks.length === 1).length > ANNOUNCE_MESSAGE_LIMIT
	)
	{
		chunks[chunks.length - 1] = last.slice(0, -1);
		chunks.push(last.slice(-1));
	}

	return chunks
		.map((chunk, index) => render(join(chunk, index === chunks.length - 1), index === 0))
		.filter((sentence) => sentence !== '')
	;
}

/** Consecutive sentences share a message while it stays within the limit. */
function packMessages(sentences: Array<string>): Array<string>
{
	const messages: Array<string> = [];

	sentences.forEach((sentence) => {
		if (sentence === '')
		{
			return;
		}

		const lastIndex = messages.length - 1;
		const joined = lastIndex >= 0 ? `${messages[lastIndex]} ${sentence}` : '';

		if (lastIndex >= 0 && joined.length <= ANNOUNCE_MESSAGE_LIMIT)
		{
			messages[lastIndex] = joined;
		}
		else
		{
			messages.push(sentence);
		}
	});

	return messages;
}

function toMessages(text: string): Array<string>
{
	return text === '' ? [] : [text];
}

function buildNodeName(block: Block, graph: DiagramA11yGraph, announce: boolean): string
{
	if (isComment(block.type))
	{
		return buildCommentName(block, announce);
	}

	const type = typeName(block.type);

	if (type === '')
	{
		return '';
	}

	const view = graph.views.get(block.id) ?? normalizeView(null);
	const title = announce ? truncate(view.title) : view.title;
	const base = title === ''
		? phrase('NODE_UNTITLED', { TYPE: type })
		: phrase('NODE_NAMED', { TYPE: type, TITLE: title })
	;

	if (base === '')
	{
		return '';
	}

	const parts = [base];
	STATE_PHRASE_SUFFIX.forEach(([state, suffix]) => {
		if (view.states.includes(state))
		{
			parts.push(phrase(suffix));
		}
	});

	if (TYPES_WITH_PORT_COUNTS.has(block.type))
	{
		const inputs = view.ports.filter((port) => INPUT_PORT_TYPES.has(port.type)).length;
		const outputs = view.ports.filter((port) => OUTPUT_PORT_TYPES.has(port.type)).length;
		parts.push(phrase('NODE_PORTS', { INPUTS: String(inputs), OUTPUTS: String(outputs) }));
	}
	else if (block.type === BLOCK_TYPES.POOL)
	{
		const lanes = Type.isArray(block.node?.poolLanes) ? block.node.poolLanes.length : 0;
		parts.push(phrase('POOL_LANES', { COUNT: String(lanes) }));
	}

	return parts.filter((part) => part !== '').join(', ');
}

export function describeNodeName(block: Block, graph: DiagramA11yGraph): string
{
	return buildNodeName(block, graph, false);
}

export function describeNodeNameMessages(block: Block, graph: DiagramA11yGraph): Array<string>
{
	return toMessages(buildNodeName(block, graph, true));
}

export function describeScopePinDirection(pin: ScopePin): string
{
	return phrase(pin.direction === 'input' ? 'SCOPE_INPUT_ARIA_TITLE' : 'SCOPE_OUTPUT_ARIA_TITLE');
}

function buildScopePinName(pin: ScopePin, announce: boolean): string
{
	const title = Type.isString(pin.title) ? pin.title : '';

	return phrase(pin.direction === 'input' ? 'SCOPE_INPUT_ARIA_LABEL' : 'SCOPE_OUTPUT_ARIA_LABEL', {
		TITLE: announce ? truncate(title) : title,
	});
}

export function describeScopePinName(pin: ScopePin): string
{
	return buildScopePinName(pin, false);
}

export function describeScopePinNameMessages(pin: ScopePin): Array<string>
{
	return toMessages(buildScopePinName(pin, true));
}

function buildConnection(connection: Connection, graph: DiagramA11yGraph, announce: boolean): string
{
	const { sourceBlockId, targetBlockId } = connection;

	if (!graph.blocks.has(sourceBlockId) || !graph.blocks.has(targetBlockId))
	{
		return '';
	}

	const values = {
		SOURCE: nodeLabel(sourceBlockId, graph, announce),
		TARGET: nodeLabel(targetBlockId, graph, announce),
	};

	if (isAuxConnection(connection, graph))
	{
		return phrase('CONNECTION_AUX', values);
	}

	const branch = branchOf(connection, graph, announce);

	return branch === ''
		? phrase('CONNECTION', values)
		: phrase('CONNECTION_BRANCH', { ...values, BRANCH: branch })
	;
}

export function describeConnection(connection: Connection, graph: DiagramA11yGraph): string
{
	return buildConnection(connection, graph, false);
}

export function describeConnectionMessages(connection: Connection, graph: DiagramA11yGraph): Array<string>
{
	return toMessages(buildConnection(connection, graph, true));
}

function relationItem(blockId: BlockId, branch: string, graph: DiagramA11yGraph, announce: boolean): string
{
	const title = nodeLabel(blockId, graph, announce);

	return branch === ''
		? phrase('RELATION_ITEM', { TITLE: title })
		: phrase('RELATION_BRANCH_ITEM', { TITLE: title, BRANCH: branch })
	;
}

/** Outgoing connections follow the order of the ports of the source, the store order within a port. */
export function sortedOutgoing(blockId: BlockId, graph: DiagramA11yGraph): Array<Connection>
{
	const outgoing = graph.outgoing.get(blockId) ?? [];
	const ports = graph.ports.get(blockId) ?? new Map();
	const portIndex = (connection: Connection): number => ports.get(connection.sourcePortId)?.index ?? ports.size;

	return outgoing
		.map((connection, index) => ({ connection, index }))
		.sort((a, b) => (portIndex(a.connection) - portIndex(b.connection)) || (a.index - b.index))
		.map(({ connection }) => connection)
	;
}

function relationSection(suffix: string, items: Array<string>, announce: boolean): Array<string>
{
	return listSentences(items, RELATIONS_LIST_LIMIT, announce, (list) => phrase(suffix, { LIST: list }));
}

function relationSentences(blockId: BlockId, graph: DiagramA11yGraph, announce: boolean): Array<string>
{
	const block = graph.blocks.get(blockId);

	if (
		(!graph.pins.has(blockId) && block === undefined)
		|| isBackdrop(block?.type)
		|| isComment(block?.type)
	)
	{
		return [];
	}

	const incoming = (graph.incoming.get(blockId) ?? []).map((connection) => {
		return relationItem(connection.sourceBlockId, branchOf(connection, graph, announce), graph, announce);
	});
	const outgoing = sortedOutgoing(blockId, graph).map((connection) => {
		return relationItem(connection.targetBlockId, branchOf(connection, graph, announce), graph, announce);
	});
	const aux = (graph.aux.get(blockId) ?? []).map(({ otherBlockId }) => {
		return relationItem(otherBlockId, '', graph, announce);
	});

	const sentences = [
		...relationSection('RELATIONS_INCOMING', incoming, announce),
		...relationSection('RELATIONS_OUTGOING', outgoing, announce),
		...relationSection('RELATIONS_AUX', aux, announce),
	];

	if (incoming.length === 0 && outgoing.length === 0 && aux.length === 0)
	{
		return [phrase('RELATIONS_NONE')].filter((sentence) => sentence !== '');
	}

	return sentences;
}

export function describeNodeRelations(blockId: BlockId, graph: DiagramA11yGraph): string
{
	return relationSentences(blockId, graph, false).join(' ');
}

export function describeNodeRelationsMessages(blockId: BlockId, graph: DiagramA11yGraph): Array<string>
{
	return packMessages(relationSentences(blockId, graph, true));
}

/**
 * Where the process starts: the triggers in the store order. A diagram without triggers starts at
 * the nodes that have no incoming main connection and at least one outgoing one; frames, pools and
 * tools never start a process.
 */
export function startBlockIds(graph: DiagramA11yGraph): Array<BlockId>
{
	const triggers = graph.order.filter((blockId) => graph.blocks.get(blockId)?.type === BLOCK_TYPES.TRIGGER);

	if (triggers.length > 0)
	{
		return triggers;
	}

	return graph.order.filter((blockId) => {
		const type = graph.blocks.get(blockId)?.type;

		return !isBackdrop(type)
			&& !isComment(type)
			&& type !== BLOCK_TYPES.TOOL
			&& (graph.incoming.get(blockId)?.length ?? 0) === 0
			&& (graph.outgoing.get(blockId)?.length ?? 0) > 0
		;
	});
}

/**
 * A node the process navigation may make active: a block of the navigation set that the canvas draws.
 * A block a collapsed frame stands in for is not drawn; the collapsed frame itself is.
 */
export function isProcessNavigationNode(blockId: BlockId, graph: DiagramA11yGraph): boolean
{
	const block = graph.blocks.get(blockId);

	return block !== undefined && isDiagramNavigationNode(block) && !graph.hidden.has(blockId);
}

/** The node of the process navigation standing for a block: the collapsed frame hiding it, or the block itself. */
export function processNodeId(blockId: BlockId, graph: DiagramA11yGraph): BlockId
{
	return graph.hidden.get(blockId) ?? blockId;
}

// The block itself and, for a collapsed frame, the blocks it hides, in the model order.
function representedBlockIds(blockId: BlockId, graph: DiagramA11yGraph): Array<BlockId>
{
	if (graph.hidden.size === 0 || graph.blocks.get(blockId)?.type !== BLOCK_TYPES.FRAME)
	{
		return [blockId];
	}

	return graph.order.filter((id) => id === blockId || graph.hidden.get(id) === blockId);
}

/**
 * The branches of a node: its outgoing main connections to other nodes. A collapsed frame stands in for the
 * blocks it hides: the connections of a hidden block are the connections of the frame, the hidden blocks
 * following each other in the model order. A connection between the blocks of one frame is no branch.
 */
export function processBranches(blockId: BlockId, graph: DiagramA11yGraph): Array<Connection>
{
	if (graph.hidden.has(blockId))
	{
		return [];
	}

	return representedBlockIds(blockId, graph).flatMap((id) => sortedOutgoing(id, graph)).filter((connection) => {
		const targetId = processNodeId(connection.targetBlockId, graph);

		return targetId !== blockId
			&& isProcessNavigationNode(targetId, graph)
			&& !isAuxConnection(connection, graph)
		;
	});
}

/** The incoming connections that are branches of their source; a collapsed frame takes those of its blocks. */
export function processIncoming(blockId: BlockId, graph: DiagramA11yGraph): Array<Connection>
{
	if (graph.hidden.has(blockId))
	{
		return [];
	}

	return representedBlockIds(blockId, graph).flatMap((id) => graph.incoming.get(id) ?? []).filter((connection) => {
		return processBranches(processNodeId(connection.sourceBlockId, graph), graph).includes(connection);
	});
}

export function processOrder(graph: DiagramA11yGraph): {
	reachable: Array<BlockId>,
	terminals: Array<BlockId>,
}
{
	const reachable: Array<BlockId> = [];
	const terminals: Array<BlockId> = [];
	const visited = new Set();

	function visit(blockId: BlockId): void
	{
		if (visited.has(blockId))
		{
			return;
		}

		if (!isProcessNavigationNode(blockId, graph))
		{
			return;
		}

		visited.add(blockId);
		reachable.push(blockId);
		const branches = processBranches(blockId, graph);
		if (branches.length === 0)
		{
			terminals.push(blockId);
		}
		branches.forEach(({ targetBlockId }) => visit(processNodeId(targetBlockId, graph)));
	}

	startBlockIds(graph).forEach((blockId) => visit(processNodeId(blockId, graph)));

	return { reachable, terminals };
}

function summarySentences(graph: DiagramA11yGraph, announce: boolean): Array<string>
{
	// Comments are not nodes of the process: the summary neither counts them nor calls them unconnected.
	const order = graph.order.filter((blockId) => !isComment(graph.blocks.get(blockId)?.type));
	const total = order.length;

	if (total === 0)
	{
		return [phrase('SUMMARY_EMPTY')].filter((sentence) => sentence !== '');
	}

	const counts: Map<string, number> = new Map();
	let unconnected = 0;
	order.forEach((blockId) => {
		const type = graph.blocks.get(blockId)?.type ?? '';
		counts.set(type, (counts.get(type) ?? 0) + 1);

		if (!isBackdrop(type) && !graph.linked.has(blockId))
		{
			unconnected++;
		}
	});

	const typeItems = TYPE_ORDER
		.filter((type) => counts.has(type))
		.sort((a, b) => (counts.get(b) - counts.get(a)) || (TYPE_ORDER.indexOf(a) - TYPE_ORDER.indexOf(b)))
		.map((type) => phrase(`SUMMARY_TYPE_${TYPE_PHRASE_SUFFIX[type]}`, { COUNT: String(counts.get(type)) }))
	;
	const header = formatPluralPhrase(`${PHRASE_PREFIX}SUMMARY_NODES`, total, { COUNT: String(total) });
	const sentences = header === ''
		? []
		: listSentences(typeItems, typeItems.length, announce, (list, isFirst) => {
			return isFirst ? `${header} ${list}.` : `${list}.`;
		})
	;

	const starts = startBlockIds(graph).map((blockId) => relationItem(blockId, '', graph, announce));
	if (starts.length > 0)
	{
		sentences.push(
			...listSentences(starts, SUMMARY_START_LIMIT, announce, (list) => phrase('SUMMARY_START', { LIST: list })),
		);
	}
	else
	{
		sentences.push(phrase('SUMMARY_NO_START'));
	}

	if (unconnected > 0)
	{
		sentences.push(phrase('SUMMARY_UNCONNECTED', { COUNT: String(unconnected) }));
	}

	return sentences.filter((sentence) => sentence !== '');
}

export function describeDiagramSummary(graph: DiagramA11yGraph): string
{
	return summarySentences(graph, false).join(' ');
}

export function describeDiagramSummaryMessages(graph: DiagramA11yGraph): Array<string>
{
	return packMessages(summarySentences(graph, true));
}
