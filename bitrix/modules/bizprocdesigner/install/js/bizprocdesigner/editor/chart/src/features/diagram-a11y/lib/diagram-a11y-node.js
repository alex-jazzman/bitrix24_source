import { BLOCK_TYPES } from '../../../shared/constants';
import { type Block, type BlockType } from '../../../shared/types';

/**
 * The block types whose card on the canvas is a node of the diagram accessibility: it carries the
 * name and the id of a node (`nodeAttrs`). Frames and pools are backdrops, not nodes; the card of
 * a template block has no such semantics yet. A new type stays out until its card gets them.
 */
export const DIAGRAM_A11Y_NODE_TYPES: Array<BlockType> = Object.freeze([
	BLOCK_TYPES.SIMPLE,
	BLOCK_TYPES.TRIGGER,
	BLOCK_TYPES.COMPLEX,
	BLOCK_TYPES.TOOL,
	BLOCK_TYPES.SERVICES,
	BLOCK_TYPES.OPERATORS,
]);

export const DIAGRAM_NAVIGATION_NODE_TYPES: Array<BlockType> = [
	...DIAGRAM_A11Y_NODE_TYPES,
	BLOCK_TYPES.FRAME,
	BLOCK_TYPES.POOL,
	BLOCK_TYPES.COMMENT,
	BLOCK_TYPES.TEMPLATE_BLOCK,
];

export function isDiagramA11yNode(block: Block): boolean
{
	return DIAGRAM_A11Y_NODE_TYPES.includes(block.type);
}

export function isDiagramNavigationNode(block: Block): boolean
{
	return DIAGRAM_NAVIGATION_NODE_TYPES.includes(block.type);
}
