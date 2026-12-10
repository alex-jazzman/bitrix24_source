export const TileWidgetSlot = {
	BEFORE_TILE_LIST: 'beforeTileList',
	AFTER_TILE_LIST: 'afterTileList',
	BEFORE_DROP_AREA: 'beforeDropArea',
	AFTER_DROP_AREA: 'afterDropArea',
	ITEM_EXTRA_ACTION: 'Item:extraAction',
} as const;

export type TileWidgetSlotValue = typeof TileWidgetSlot[keyof typeof TileWidgetSlot];
