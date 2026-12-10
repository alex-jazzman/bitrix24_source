import { BLOCK_TYPES } from '../../../shared/constants';

export const DRAG_ITEM_SLOT_NAMES: { [string]: string } = {
	default: 'drag-item',
	[BLOCK_TYPES.SIMPLE]: `drag-item:${BLOCK_TYPES.SIMPLE}`,
	[BLOCK_TYPES.TRIGGER]: `drag-item:${BLOCK_TYPES.TRIGGER}`,
	[BLOCK_TYPES.COMPLEX]: `drag-item:${BLOCK_TYPES.COMPLEX}`,
	[BLOCK_TYPES.TEMPLATE_BLOCK]: `drag-item:${BLOCK_TYPES.TEMPLATE_BLOCK}`,
	[BLOCK_TYPES.FRAME]: `drag-item:${BLOCK_TYPES.FRAME}`,
	[BLOCK_TYPES.TOOL]: `drag-item:${BLOCK_TYPES.TOOL}`,
	[BLOCK_TYPES.OPERATORS]: `drag-item:${BLOCK_TYPES.OPERATORS}`,
	[BLOCK_TYPES.SERVICES]: `drag-item:${BLOCK_TYPES.SERVICES}`,
	[BLOCK_TYPES.POOL]: `drag-item:${BLOCK_TYPES.POOL}`,
	[BLOCK_TYPES.COMMENT]: `drag-item:${BLOCK_TYPES.COMMENT}`,
};
