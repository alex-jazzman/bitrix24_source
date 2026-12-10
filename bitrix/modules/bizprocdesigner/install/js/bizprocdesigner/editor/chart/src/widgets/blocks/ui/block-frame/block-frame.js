import { Type } from 'main.core';
import { Groupable, ResizableBlock, useBlockDiagram } from 'bizprocdesigner.block-diagram';
import { toValue } from 'ui.vue3';
import { Outline } from 'ui.icon-set.api.vue';
import { UI } from 'ui.notification';
import type { MenuItemOptions } from 'ui.vue3.components.menu';

import { IconDivider, IconButton, textEditorServices } from '../../../../shared/ui';
import {
	BlockContainer,
	BlockLayout,
	BLOCK_LAYOUT_SLOT_NAMES,
	ColorMenuTopBtn,
	// ContentSeparator,
	FRAME_BG_COLORS,
	FRAME_BORDER_COLORS,
	FRAME_TEXT_ALIGN_OPTIONS,
	frameZIndex,
	getContextMenuName,
	getFrameMinSize,
	readFrameState,
	type FrameState,
} from '../../../../entities/blocks';
import {
	collectOwnedSubtree,
	useFrameOwnership,
} from '../../../../entities/blocks/composables/use-frame-ownership';
import {
	DeleteBlockIconBtn,
	UpdatePublishedStatusLabel,
	ChangeFrameColorTopBtn,
	ChangeFrameTextAlignTopBtn,
	EditFrameContent,
	ChangeEditFrameContentTopBtn,
	EditNodeTitle,
	FRAME_PLATE_HEIGHT,
	FRAME_PLATE_MIN_WIDTH,
	useFrameCollapse,
} from '../../../../features/blocks';
import { useEditFrameContent } from '../../../../features/blocks/composables/use-edit-frame-content';
import { frameBodyClipPath, useFrameCover } from '../../../../features/blocks/composables/use-frame-overlap';
import { useDiagramA11yStore } from '../../../../features/diagram-a11y';
import {
	LAYOUT_REJECTED_REASON,
	NOTICE_MESSAGE_IDS,
	runWithFailureNotice,
	useFrameContentLayout,
} from '../../../../features/diagram-layout';
import type { LayoutNoticeReason } from '../../../../features/diagram-layout';
import { useFrameCollapseFeature, useLoc } from '../../../../shared/composables';
import { isBackdropBlockType } from '../../../../shared/constants';
import { BlockLayoutWidget } from '../block-layout/block-layout';

import type { Block, BlockId } from '../../../../shared/types';

import { BlockMediator } from '../../lib';
import { type FrameContentLayoutCommand } from '../../lib/block-mediator';

import './block-frame.css';

type Props = {
	block: Block,
	dragPreview?: boolean,
};

type Setup = {
	iconSet: { [string]: string },
	blockMediator: BlockMediator,
	diagramA11y: Object,
	frameContentLayout: FrameContentLayoutCommand,
};

const DRAG_PREVIEW_INSET = 24;
const NOTIFICATION_DELAY_MS = 4000;
const FRAME_COLLAPSE_TEST_ID = 'bizprocdesigner-block-menu-frame-collapse';
// Share of the own colour a frame keeps while it covers blocks below it.
const OVERLAPPING_COLOR_SHARE = '40%';

function toSeeThroughColor(color: ?string): ?string
{
	return Type.isStringFilled(color) ? `color-mix(in srgb, ${color} ${OVERLAPPING_COLOR_SHARE}, transparent)` : color;
}

type FrameCollapseMenuItemOptions = {
	canToggle: boolean,
	isCollapsed: boolean,
	toggle: () => void,
	getMessage: (messageId: string) => string,
};

// The item of the frame menu that collapses or expands it; no action - no item.
export function getFrameCollapseMenuItem(options: FrameCollapseMenuItemOptions): MenuItemOptions | null
{
	if (!options.canToggle)
	{
		return null;
	}

	return {
		id: 'frameCollapse',
		text: options.getMessage(
			options.isCollapsed ? 'BIZPROCDESIGNER_EDITOR_FRAME_EXPAND' : 'BIZPROCDESIGNER_EDITOR_FRAME_COLLAPSE',
		),
		dataset: { testid: FRAME_COLLAPSE_TEST_ID },
		onclick: options.toggle,
	};
}

/**
 * Phrase of every outcome the layout of the frame content reports. The outcomes of the arrangement
 * itself speak the same way they do for the whole scheme; only the content leaving its own frame is
 * an outcome the scheme-wide command has no counterpart for.
 */
export const FRAME_CONTENT_NOTICE_MESSAGE_IDS: { +[LayoutNoticeReason]: string } = Object.freeze({
	...NOTICE_MESSAGE_IDS,
	[LAYOUT_REJECTED_REASON.frameContentOverflow]: 'BIZPROCDESIGNER_EDITOR_DIAGRAM_LAYOUT_ERROR_FRAME_OVERFLOW',
});

/**
 * The layout of the frame content the way its menu runs it: every outcome, a run that threw
 * included, ends in a notice, so the click of the item never leaves a rejection behind.
 */
export function useFrameContentMenuLayout(): FrameContentLayoutCommand
{
	const { getMessage } = useLoc();

	const notice = (messageId: string): void => {
		UI.Notification.Center.notify({
			content: getMessage(messageId),
			autoHideDelay: NOTIFICATION_DELAY_MS,
		});
	};

	const layout = useFrameContentLayout({
		notify: (reason: LayoutNoticeReason): void => notice(FRAME_CONTENT_NOTICE_MESSAGE_IDS[reason]),
	});

	return {
		hasContent: layout.hasContent,
		run: (frameId: BlockId): Promise<void> => runWithFailureNotice(() => layout.run(frameId), notice),
	};
}

const FRAME_TEXT_CONTENT_SELECTOR = '[data-bizprocdesigner-frame-text-content]';
const FRAME_TEXT_EDITOR_SELECTOR = '.editor-chart-text-editor__editor-content';
const SCROLLABLE_OVERFLOW_VALUES = new Set(['auto', 'scroll']);
const OVERLAY_SCROLLBAR_SIZE = 12;

export const BlockFrame = {
	name: 'BlockFrame',
	components: {
		Groupable,
		ResizableBlock,
		BlockContainer,
		BlockLayout,
		BlockLayoutWidget,
		EditNodeTitle,
		DeleteBlockIconBtn,
		UpdatePublishedStatusLabel,
		IconDivider,
		IconButton,
		ColorMenuTopBtn,
		ChangeFrameColorTopBtn,
		ChangeFrameTextAlignTopBtn,
		// ContentSeparator,
		EditFrameContent,
		ChangeEditFrameContentTopBtn,
	},
	props: {
		/** @type Block */
		block: {
			type: Object,
			required: true,
		},
		dragPreview: {
			type: Boolean,
			default: false,
		},
	},
	setup(props: Props): Setup
	{
		// const { zoom } = useBlockDiagram();

		const { editFrameContent } = useEditFrameContent();
		const frameContentLayout = useFrameContentMenuLayout();
		const { isAvailable: isFrameOverlapAvailable } = useFrameCollapseFeature();
		const { toggleFrameCollapsed, canToggle } = useFrameCollapse();
		const { hiddenBlocks, getBlockById } = useBlockDiagram();
		const { getMessage } = useLoc();
		const { isOverlapping, bodyHoles } = useFrameCover(() => props.block);
		const frameOwnership = useFrameOwnership();

		return {
			iconSet: Outline,
			editFrameContent,
			frameContentLayout,
			isFrameOverlapAvailable,
			toggleFrameCollapsed,
			canToggle,
			hiddenBlocks,
			getBlockById,
			getMessage,
			isOverlapping,
			bodyHoles,
			frameOwnership,
			blockMediator: new BlockMediator(),
			diagramA11y: useDiagramA11yStore(),
			frameBgColors: FRAME_BG_COLORS,
			frameBorderColors: FRAME_BORDER_COLORS,
			getContextMenuName,
			blockLayoutSlotNames: BLOCK_LAYOUT_SLOT_NAMES,
			// zoom,
		};
	},
	computed: {
		dragPreviewInset(): number
		{
			return this.dragPreview ? DRAG_PREVIEW_INSET : 0;
		},
		// Over the nodes the body takes the press for the frame everywhere but the windows over them.
		frameContainerStyle(): ?{ [string]: string }
		{
			const style = {};
			if (this.dragPreview)
			{
				style['--drag-preview-inset'] = `${this.dragPreviewInset}px`;
			}

			const bodyClipPath = this.isOverlapping ? frameBodyClipPath(this.bodyHoles) : null;
			if (bodyClipPath !== null)
			{
				style['--bizprocdesigner-frame-body-clip'] = bodyClipPath;
			}

			return Object.keys(style).length > 0 ? style : null;
		},
		// The text being edited in a see-through frame takes the pointer for the caret and the selection.
		isOverlappingTextEdited(): boolean
		{
			return this.isOverlapping && textEditorServices.get(this.block.id).isEdit.value;
		},
		frameTextAlign(): string
		{
			return this.block?.node?.frameTextAlign ?? FRAME_TEXT_ALIGN_OPTIONS.NONE;
		},
		// The saved order is shown whatever the flag says: only changing it is gated. A holder rests in
		// the layer slot of the ownership.
		restingZIndex(): number
		{
			const slot = toValue(this.frameOwnership)?.slotOf.get(this.block.id) ?? null;

			return frameZIndex(readFrameState(this.block.node).zOrder, slot);
		},
		frameState(): FrameState
		{
			return readFrameState(this.block.node);
		},
		isCollapsed(): boolean
		{
			return this.frameState.collapsed;
		},
		// While collapsed the plate carries its members by the list: they lie outside the plate area.
		// A frame raised above the nodes lies over them rather than holds them, so it carries nothing.
		// A holder carries its subtree of the ownership, never the area: the nodes of the shared area
		// stay with the lower frame.
		capturedBlockIds(): Array<BlockId>
		{
			if (this.isCollapsed)
			{
				return this.frameState.collapsedMembers;
			}

			if (this.frameState.zOrder > 0)
			{
				return [];
			}

			return collectOwnedSubtree(toValue(this.frameOwnership), this.block.id);
		},
		canToggleCollapse(): boolean
		{
			return this.canToggle(this.block.id);
		},
		// Nodes the plate stands in for, those of nested collapsed frames included.
		hiddenNodeCount(): number
		{
			let count = 0;
			toValue(this.hiddenBlocks)?.forEach((proxyId: BlockId, blockId: BlockId) => {
				if (proxyId === this.block.id && !isBackdropBlockType(this.getBlockById(blockId)?.type))
				{
					count += 1;
				}
			});

			return count;
		},
		collapsedCounterText(): string
		{
			return this.getMessage('BIZPROCDESIGNER_EDITOR_FRAME_COLLAPSED_COUNTER', {
				'#COUNT#': this.hiddenNodeCount,
			});
		},
		collapseButtonLabel(): string
		{
			return this.getMessage(
				this.isCollapsed ? 'BIZPROCDESIGNER_EDITOR_FRAME_EXPAND' : 'BIZPROCDESIGNER_EDITOR_FRAME_COLLAPSE',
			);
		},
		contextMenuItems(): Array<MenuItemOptions>
		{
			const collapseItem = getFrameCollapseMenuItem({
				canToggle: this.canToggleCollapse,
				isCollapsed: this.isCollapsed,
				toggle: this.onToggleCollapse,
				getMessage: this.getMessage,
			});
			const items = this.blockMediator.getFrameBlockMenuOptions(this.block, this.frameContentLayout);

			return collapseItem === null ? items : [collapseItem, ...items];
		},
		frameBackgroundColor(): ?string
		{
			const color = this.frameBgColors[this.block.node.frameColorName];

			return this.isOverlapping ? toSeeThroughColor(color) : color;
		},
		frameBorderColor(): ?string
		{
			const color = this.frameBorderColors[this.block.node.frameColorName];

			return this.isOverlapping ? toSeeThroughColor(color) : color;
		},
		frameWidth(): number
		{
			return this.block.dimensions.width;
		},
		frameHeight(): number
		{
			return this.block.dimensions.height;
		},
		preparedFrameMinWith(): number
		{
			return this.isCollapsed ? FRAME_PLATE_MIN_WIDTH : getFrameMinSize(this.frameTextAlign).width;
		},
		preparedFrameMinHeight(): number
		{
			return this.isCollapsed ? FRAME_PLATE_HEIGHT : getFrameMinSize(this.frameTextAlign).height;
		},
	},
	methods: {
		onToggleCollapse(): void
		{
			this.toggleFrameCollapsed(this.block.id);
		},
		canStartFrameMove(event: MouseEvent): boolean
		{
			const target = this.getEventTargetElement(event.target);

			if (target === null)
			{
				return true;
			}

			if (this.isFrameTextMoveBlocked(event, target))
			{
				event.stopPropagation();

				return false;
			}

			return true;
		},
		getEventTargetElement(target: EventTarget | null): HTMLElement | null
		{
			if (Type.isElementNode(target))
			{
				return target;
			}

			if (Type.isDomNode(target) && Type.isElementNode(target.parentElement))
			{
				return target.parentElement;
			}

			return null;
		},
		isFrameTextMoveBlocked(event: MouseEvent, target: HTMLElement): boolean
		{
			const frameTextContent = target.closest(FRAME_TEXT_CONTENT_SELECTOR);
			if (!Type.isElementNode(frameTextContent))
			{
				return false;
			}

			if (target.closest(FRAME_TEXT_EDITOR_SELECTOR))
			{
				return true;
			}

			let current = target;
			while (Type.isElementNode(current) && frameTextContent.contains(current))
			{
				if (this.isElementScrollbarEvent(event, current))
				{
					return true;
				}

				current = current.parentElement;
			}

			return false;
		},
		isElementScrollbarEvent(event: MouseEvent, element: HTMLElement): boolean
		{
			const { direction, overflowX, overflowY } = getComputedStyle(element);
			const rect = element.getBoundingClientRect();
			const scaleX = this.getElementScale(rect.width, element.offsetWidth);
			const scaleY = this.getElementScale(rect.height, element.offsetHeight);

			if (SCROLLABLE_OVERFLOW_VALUES.has(overflowY) && element.scrollHeight > element.clientHeight)
			{
				const scrollbarWidth = (element.offsetWidth - element.clientWidth || OVERLAY_SCROLLBAR_SIZE) * scaleX;
				const isVerticalScrollbar = direction === 'rtl'
					? event.clientX <= rect.left + scrollbarWidth
					: event.clientX >= rect.right - scrollbarWidth;

				if (
					isVerticalScrollbar
					&& event.clientX >= rect.left
					&& event.clientX <= rect.right
					&& event.clientY >= rect.top
					&& event.clientY <= rect.bottom
				)
				{
					return true;
				}
			}

			if (SCROLLABLE_OVERFLOW_VALUES.has(overflowX) && element.scrollWidth > element.clientWidth)
			{
				const scrollbarHeight = (element.offsetHeight - element.clientHeight || OVERLAY_SCROLLBAR_SIZE) * scaleY;

				if (
					event.clientY >= rect.bottom - scrollbarHeight
					&& event.clientY <= rect.bottom
					&& event.clientX >= rect.left
					&& event.clientX <= rect.right
				)
				{
					return true;
				}
			}

			return false;
		},
		getElementScale(rectSize: number, offsetSize: number): number
		{
			return rectSize > 0 && offsetSize > 0 ? rectSize / offsetSize : 1;
		},
		// The handler takes the gesture on the frame body as a whole, so the neighbours inside the
		// body stop it themselves: the toolbar in entities/blocks/ui/block-layout and the title in
		// entities/blocks/ui/node-title. A double click on the text of an open editor - where it
		// selects a word - does reach here, and the entry point ignores a frame already being edited.
		onDblClick(event: MouseEvent): void
		{
			event.stopPropagation();

			// The content of a collapsed frame is out of sight, and so out of editing.
			if (!this.isCollapsed)
			{
				this.editFrameContent(this.block.id);
			}
		},
	},
	template: `
		<Groupable
			:block="block"
			:overlapping="isFrameOverlapAvailable"
			:capturedBlockIds="capturedBlockIds"
		>
			<ResizableBlock
				:block="block"
				v-bind="diagramA11y.nodeAttrs(block.id)"
				:class="{
					'--frame-collapsed': isCollapsed,
					'--frame-overlapping': isOverlapping,
					'--frame-text-edited': isOverlappingTextEdited,
				}"
				:restingZIndex="restingZIndex"
				:minHeight="preparedFrameMinHeight"
				:minWidth="preparedFrameMinWith"
				:canStartMove="canStartFrameMove"
			>
				<template #default="{ isHighlighted, isResize, isDragged, isDisabled, isMakeNewConnection, width, height }">
					<BlockContainer
						class="bizprocdesigner-block-frame"
						:block="block"
						:class="{ '--drag-preview': dragPreview }"
						:style="frameContainerStyle"
						:highlighted="(isHighlighted || isResize) && !isDragged"
						:disabled="isDisabled"
						:hoverable="!isMakeNewConnection"
						:contextMenuItems="contextMenuItems"
						:backgroundColor="frameBackgroundColor"
						:borderColor="frameBorderColor"
						@mouseup="blockMediator.handleMouseUp($event, block)"
						@mousedown="blockMediator.handleMouseDown($event)"
						@dblclick="onDblClick"
					>
						<BlockLayoutWidget
							:data-testid="$testId('bizprocdesigner-block-frame', block.id)"
							:block="block"
							:moreMenuItems="contextMenuItems"
							:dragged="isDragged"
							:resized="isResize"
							:disabled="isDisabled"
							:hoverable="!isMakeNewConnection"
							:movableByTitle="isOverlapping"
						>
							<template #[blockLayoutSlotNames.TOP_MENU_TITLE]>
								<EditNodeTitle :block="block"/>
							</template>

							<template #[blockLayoutSlotNames.TOP_MENU]>
								<DeleteBlockIconBtn
									:blockId="block.id"
									:disabled="isDisabled"
									@deletedBlock="blockMediator.hideCurrentBlockSettings($event)"
								/>
								<IconDivider/>
								<IconButton
									v-if="canToggleCollapse"
									:icon-name="isCollapsed ? iconSet.EXPAND_L : iconSet.COLLAPSE_L"
									:color="'var(--ui-color-palette-gray-40)'"
									:aria-label="collapseButtonLabel"
									:data-testid="$testId('bizprocdesigner-frame-collapse-btn', block.id)"
									@click="onToggleCollapse"
									@mousedown.stop
									@mouseup.stop
								/>
								<template v-if="!isCollapsed">
									<ChangeEditFrameContentTopBtn :blockId="block.id"/>
									<ChangeFrameTextAlignTopBtn :block="block"/>
								</template>
								<ChangeFrameColorTopBtn :block="block"/>
							</template>

							<template #[blockLayoutSlotNames.DEFAULT]>
								<!--<ContentSeparator
									v-model:separatorPosition="block.node.frameSeparatorPosition"
									:blockId="block.id"
									:contentPosition="frameTextAlign"
									:width="width"
									:height="height"
									:zoom="zoom"
								>
									<template #content="{ height }">
										<EditFrameContent
											:block="block"
											:height="height"
										/>
									</template>
								</ContentSeparator>-->

								<div
									v-if="isCollapsed"
									class="bizprocdesigner-block-frame__plate"
									:data-testid="$testId('bizprocdesigner-block-frame-plate', block.id)"
								>
									{{ collapsedCounterText }}
								</div>
								<EditFrameContent
									v-else
									:block="block"
									:width="width - 2 * dragPreviewInset"
									:height="height - 2 * dragPreviewInset"
									:resizing="isResize"
								/>
							</template>

							<template #[blockLayoutSlotNames.STATUS]>
								<UpdatePublishedStatusLabel :block="block"/>
							</template>
						</BlockLayoutWidget>
					</BlockContainer>
				</template>
			</ResizableBlock>
		</Groupable>
	`,
};
