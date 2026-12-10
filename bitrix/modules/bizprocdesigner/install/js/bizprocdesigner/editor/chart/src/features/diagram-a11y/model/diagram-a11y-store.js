import { Type } from 'main.core';
import { defineStore } from 'ui.vue3.pinia';

import { diagramStore as useDiagramStore } from '../../../entities/blocks/stores/diagram';
import { isBlockActivated } from '../../../entities/blocks/utils/blocks';
import { useNodeSettingsStore } from '../../../entities/node-settings/stores/node-settings-store';
import { getLiveComplexPorts } from '../../../entities/node-settings/utils/complex-block-view';
import { projectScopePins, useTemplateBlocksStore } from '../../../entities/template-blocks/index.ts';
import { BLOCK_TYPES } from '../../../shared/constants';
import { type Block, type BlockId, type Connection } from '../../../shared/types';
import {
	type DiagramA11yGraph,
	type NodeState,
	type NodeView,
	buildDiagramA11yGraph,
	describeConnection,
	describeDiagramSummary,
	describeDiagramSummaryMessages,
	describeNodeName,
	describeNodeNameMessages,
	describeNodeRelations,
	describeNodeRelationsMessages,
	describeScopePinName,
	getBlockDisplayTitle,
} from '../lib/describe-diagram';
import { getNodeDomId, getNodeRelationsDomId } from '../lib/node-dom-id';

export type RelationEntry = {
	domId: string,
	text: string,
};

type NodeAttrs = { [string]: string };

const CONNECTION_ATTRS: NodeAttrs = Object.freeze({ role: 'none' });
const NO_ATTRS: NodeAttrs = Object.freeze({});

function isBackdrop(block: Block): boolean
{
	return block.type === BLOCK_TYPES.FRAME || block.type === BLOCK_TYPES.POOL;
}

// A comment has no relations to describe; unlike the other nodes it is in the Tab order, its panel
// and its text are reached by the keyboard.
function isComment(block: ?Block): boolean
{
	return block?.type === BLOCK_TYPES.COMMENT;
}

/**
 * The states read the same maps as the label on the node (UpdatePublishedStatusLabel): a publish
 * error hides "not published", and "deactivated" goes first.
 */
function resolveStates(block: Block, diagram: Object): Array<NodeState>
{
	const states: Array<NodeState> = [];

	if (!isBlockActivated(block))
	{
		states.push('deactivated');
	}

	if (Type.isObject(diagram.blockCurrentPublishErrors[block.id]))
	{
		states.push('publishError');
	}
	else if (diagram.blockCurrentTimestamps[block.id] !== diagram.blockSavedTimestamps[block.id])
	{
		states.push('notPublished');
	}

	return states;
}

/**
 * The accessible model of the diagram, derived from the diagram store alone: it holds no state of
 * its own, so undo, redo, a version view and an id change reach the texts the way they reach the
 * canvas. The graph reads neither the position nor the dimensions of a block and is rebuilt once per
 * committed change of the blocks or the connections, never on a frame of a drag.
 */
export const useDiagramA11yStore = defineStore('bizprocdesigner-diagram-a11y', {
	getters: {
		graph(): DiagramA11yGraph
		{
			const diagram = useDiagramStore();
			const settings = useNodeSettingsStore();
			const scope = diagram.templateBlockScope;
			const definition = scope ? useTemplateBlocksStore().getDefinition(scope.definitionId) : null;
			const projection = definition
				? projectScopePins(JSON.stringify([scope.definitionId, scope.usageId]), definition) : null
			;

			return buildDiagramA11yGraph(diagram.scopeBlocks, diagram.scopeConnections, (block: Block): NodeView => ({
				title: getBlockDisplayTitle(block),
				ports: block.type === BLOCK_TYPES.COMPLEX ? getLiveComplexPorts(block, settings) : block.ports,
				states: resolveStates(block, diagram),
			}), projection);
		},
		summaryText(): string
		{
			return describeDiagramSummary(this.graph);
		},
		summaryMessages(): Array<string>
		{
			return describeDiagramSummaryMessages(this.graph);
		},
		relationTexts(): Map<BlockId, string>
		{
			const graph = this.graph;
			const texts = new Map();

			[...graph.order, ...graph.pins.keys()].forEach((blockId: BlockId) => {
				const block = graph.blocks.get(blockId);
				const text = block !== undefined && (isBackdrop(block) || isComment(block))
					? ''
					: describeNodeRelations(blockId, graph)
				;

				if (text !== '')
				{
					texts.set(blockId, text);
				}
			});

			return texts;
		},
		relationEntries(): Array<RelationEntry>
		{
			return [...this.relationTexts].map(([blockId, text]) => ({
				domId: getNodeRelationsDomId(blockId),
				text,
			}));
		},
		nodeAttrsMap(): Map<BlockId, NodeAttrs>
		{
			const graph = this.graph;
			const relationTexts = this.relationTexts;
			const attrsMap = new Map();

			graph.order.forEach((blockId: BlockId) => {
				const attrs: NodeAttrs = {
					id: getNodeDomId(blockId),
					role: 'group',
				};

				const block = graph.blocks.get(blockId);
				if (isComment(block))
				{
					attrs.tabindex = '0';
				}

				const name = describeNodeName(block, graph);
				if (name !== '')
				{
					attrs['aria-label'] = name;
				}

				if (relationTexts.has(blockId))
				{
					attrs['aria-describedby'] = getNodeRelationsDomId(blockId);
				}

				attrsMap.set(blockId, attrs);
			});

			return attrsMap;
		},
		nodeAttrs(): (blockId: BlockId) => NodeAttrs
		{
			return (blockId: BlockId): NodeAttrs => this.nodeAttrsMap.get(blockId) ?? NO_ATTRS;
		},
		pinAttrsMap(): Map<BlockId, NodeAttrs>
		{
			const attrsMap = new Map();
			for (const pin of this.graph.pins.values())
			{
				const attrs: NodeAttrs = { id: getNodeDomId(pin.id), role: 'group' };
				const name = describeScopePinName(pin);
				if (name !== '')
				{
					attrs['aria-label'] = name;
				}

				if (this.relationTexts.has(pin.id))
				{
					attrs['aria-describedby'] = getNodeRelationsDomId(pin.id);
				}
				attrsMap.set(pin.id, attrs);
			}

			return attrsMap;
		},
		pinAttrs(): (pinId: BlockId) => NodeAttrs
		{
			return (pinId: BlockId): NodeAttrs => this.pinAttrsMap.get(pinId) ?? NO_ATTRS;
		},
		connectionAttrs(): () => NodeAttrs
		{
			return (): NodeAttrs => CONNECTION_ATTRS;
		},
		connectionName(): (connection: Connection) => string
		{
			return (connection: Connection): string => describeConnection(connection, this.graph);
		},
		nodeNameMessages(): (blockId: BlockId) => Array<string>
		{
			return (blockId: BlockId): Array<string> => {
				const graph = this.graph;
				const block = graph.blocks.get(blockId);

				return block === undefined ? [] : describeNodeNameMessages(block, graph);
			};
		},
		relationMessages(): (blockId: BlockId) => Array<string>
		{
			return (blockId: BlockId): Array<string> => describeNodeRelationsMessages(blockId, this.graph);
		},
	},
});
