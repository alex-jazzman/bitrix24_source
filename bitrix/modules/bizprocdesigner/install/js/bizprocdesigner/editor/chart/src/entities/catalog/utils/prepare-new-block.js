import { Runtime } from 'main.core';
import { Outline } from 'ui.icon-set.api.vue';
import { toValue } from 'ui.vue3';

import { COMMENT_DEFAULT_COLOR } from '../../blocks/constants';
import { BLOCK_TYPES, isBackdropBlockType } from '../../../shared/constants';
import { type Block } from '../../../shared/types';
import { createUniqueId } from '../../../shared/utils';
import { type CatalogMenuGroup, type CatalogMenuItem } from '../types';

// What the palette hands over to a drag: the block as the model will hold it, plus the declaration
// the canvas reads at the drop and keeps nowhere (`DiagramDraggedBlock` in bizprocdesigner.block-diagram).
export type CatalogDragBlock = {
	...Block,
	isBackdrop?: boolean,
};

const DEFAULT_ICON_NAME = Outline.FOLDER;
const FRAME_SIDE = 417;
const FRAME_SEPARATOR_POSITION = 380;

/**
 * Turns a card of the palette into the block the scheme will hold. Every call issues an id of its
 * own, so one card can be added as many times as it is asked for - by a drag and from the keyboard
 * alike.
 */
export function prepareNewBlock(item: CatalogMenuItem): CatalogDragBlock
{
	const id = createUniqueId();
	const {
		id: itemId,
		type,
		servedByUnifiedPanel = false,
		presetId,
		title,
		properties = {},
		returnProperties = [],
		colorIndex,
		contentBlockColor = null,
		icon = DEFAULT_ICON_NAME,
		hasAuxPorts = false,
		// The catalog always states it: a palette item declaring no relations has none.
		relationsAvailable = false,
		contentBlock = null,
		defaultSettings: {
			width,
			height,
			ports = [],
			frameColorName = null,
			frameTextAlign = null,
			frameSeparatorPosition = null,
			frameContent = null,
			frameContentFiles = null,
			poolLanes = null,
			commentColorName = null,
		},
	} = toValue(item);

	const blockData = type === BLOCK_TYPES.TEMPLATE_BLOCK
		? Runtime.clone({ properties, returnProperties, ports })
		: { properties, returnProperties, ports };

	return {
		id,
		type,
		// The canvas learns that a block is a backdrop from the `Groupable` wrapper `BlockFrame`
		// mounts, and that happens only after the drop has been written - until then its
		// no-overlap rule would push a frame off the very nodes it was dropped to cover. Told
		// here, the drop knows it in advance, so both say the same thing about the same block.
		// A pool is laid under the actions standing on it, so it is a backdrop of the drop too.
		...(isBackdropBlockType(type) ? { isBackdrop: true } : {}),
		activity: {
			Name: id,
			Type: type === BLOCK_TYPES.TEMPLATE_BLOCK ? 'NodeSubWorkflowActivity' : itemId,
			PresetId: presetId,
			Properties: {
				Title: title,
				...blockData.properties,
			},
			ReturnProperties: blockData.returnProperties || [],
			Activated: 'Y',
			...(contentBlock ? { ContentBlock: contentBlock } : {}),
		},
		dimensions: {
			width: type === BLOCK_TYPES.FRAME ? FRAME_SIDE : width,
			height: type === BLOCK_TYPES.FRAME ? FRAME_SIDE : height,
		},
		position: {
			x: 0,
			y: 0,
		},
		ports: blockData.ports,
		node: {
			colorIndex,
			icon,
			title,
			type,
			// Kept in step with the same marker TemplateToNodes writes for a saved block, so a node
			// dropped from the palette opens the very panel it reopens after the template reload.
			servedByUnifiedPanel: servedByUnifiedPanel === true,
			shouldShowAuxPorts: hasAuxPorts === true,
			relationsAvailable,
			...(contentBlockColor === null ? {} : { contentBlockColor }),
			...(frameColorName === null ? {} : { frameColorName }),
			...(frameTextAlign === null ? {} : { frameTextAlign }),
			...(frameSeparatorPosition === null ? {} : { frameSeparatorPosition: FRAME_SEPARATOR_POSITION }),
			...(frameContent === null ? {} : { frameContent: '' }),
			...(frameContentFiles === null ? {} : { frameContentFiles: [] }),
			...(type === BLOCK_TYPES.COMMENT
				? { commentText: '', commentColorName: commentColorName ?? COMMENT_DEFAULT_COLOR }
				: {}),
			// Copied rather than passed on: the palette item is one object for every drag, so a
			// shared array would make the lanes of one pool the lanes of the next one too.
			...(poolLanes === null ? {} : { poolLanes: poolLanes.map((lane) => ({ ...lane })) }),
		},
	};
}

export function findFrameCatalogCard(groups: Array<CatalogMenuGroup>): ?CatalogMenuItem
{
	for (const group of groups)
	{
		const card = (group.items ?? []).find((item: CatalogMenuItem) => toValue(item).type === BLOCK_TYPES.FRAME);
		if (card)
		{
			return card;
		}
	}

	return null;
}

// The frame is laid straight over the rectangle, not dropped, so it takes no drop declaration.
export function buildFrameBlockFromRect(
	card: CatalogMenuItem,
	rect: { x: number, y: number, width: number, height: number },
): Block
{
	const { isBackdrop, ...block } = prepareNewBlock(card);

	return {
		...block,
		position: { x: rect.x, y: rect.y },
		dimensions: { width: rect.width, height: rect.height },
	};
}
