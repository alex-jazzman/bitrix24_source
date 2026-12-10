import { Dom, Event } from 'main.core';
import { MoveableBlock, useBlockDiagram } from 'bizprocdesigner.block-diagram';
import { toValue } from 'ui.vue3';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

import { announce } from '../../../../shared/a11y/announce';
import { IconDivider } from '../../../../shared/ui';
import { useLoc } from '../../../../shared/composables';
import { formatPhrase } from '../../../../shared/utils/format-phrase';
import {
	BlockContainer,
	ColorMenuTopBtn,
	MoreMenuTopBtn,
	COMMENT_COLOR_NAMES,
	COMMENT_DEFAULT_COLOR,
	COMMENT_DEFAULT_WIDTH,
	COMMENT_ICON_COLORS,
	COMMENT_TEXT_LIMIT,
	COMMENT_MAX_VISIBLE_LINES,
	getContextMenuName,
} from '../../../../entities/blocks';
import { DeleteBlockIconBtn, UpdatePublishedStatusLabel } from '../../../../features/blocks';
import { useEditComment } from '../../../../features/blocks/composables/use-edit-comment';
import { useDiagramA11yStore } from '../../../../features/diagram-a11y';
import { BlockLayoutWidget } from '../block-layout/block-layout';

import { type Block } from '../../../../shared/types';

import { BlockMediator } from '../../lib';

import './block-comment.css';

type Props = {
	block: Block,
	dragPreview?: boolean,
};

type Setup = {
	iconSet: { [string]: string },
	blockMediator: BlockMediator,
	diagramA11y: Object,
	editComment: Object,
	placeholder: string,
	colorNames: $ReadOnlyArray<string>,
	textLimit: number,
	textFieldLabel: string,
	deleteLabel: string,
	colorLabel: string,
	moreLabel: string,
	getMessage: (messageId: string) => string,
	getContextMenuName: (blockId: string) => string,
	canvasRoot: Object,
};

const COMMENT_LINE_HEIGHT = 20;
const CLICK_DISTANCE_LIMIT = 5;
const POPUP_SELECTOR = '.popup-window, .menu-popup';
const TOP_MENU_SELECTOR = '.editor-chart-block-layout__top-menu';
const BMP_MAX = 0xFFFF;

// The beginning of a pasted text that fits into the room left, a pair of surrogates is never cut in half.
function fitToRoom(text: string, room: number): string
{
	if (room <= 0)
	{
		return '';
	}

	const isCut = room < text.length && text.codePointAt(room - 1) > BMP_MAX;

	return text.slice(0, isCut ? room - 1 : room);
}

// @vue/component
export const BlockComment = {
	name: 'BlockComment',
	components: {
		MoveableBlock,
		BlockContainer,
		BlockLayoutWidget,
		BIcon,
		DeleteBlockIconBtn,
		UpdatePublishedStatusLabel,
		ColorMenuTopBtn,
		MoreMenuTopBtn,
		IconDivider,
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
		const { getMessage } = useLoc();
		const { getBlockById, blockDiagramRef } = useBlockDiagram();

		return {
			getBlockById,
			canvasRoot: blockDiagramRef,
			iconSet: Outline,
			blockMediator: new BlockMediator(),
			diagramA11y: useDiagramA11yStore(),
			editComment: useEditComment(),
			placeholder: getMessage('BIZPROCDESIGNER_EDITOR_COMMENT_PLACEHOLDER'),
			colorNames: COMMENT_COLOR_NAMES,
			textLimit: COMMENT_TEXT_LIMIT,
			textFieldLabel: getMessage('BIZPROCDESIGNER_EDITOR_COMMENT_TEXT_FIELD_ARIA_LABEL'),
			deleteLabel: getMessage('BIZPROCDESIGNER_EDITOR_COMMENT_DELETE_BTN_ARIA_LABEL'),
			colorLabel: getMessage('BIZPROCDESIGNER_EDITOR_COMMENT_COLOR_BTN_ARIA_LABEL'),
			moreLabel: getMessage('BIZPROCDESIGNER_EDITOR_COMMENT_MORE_BTN_ARIA_LABEL'),
			getMessage,
			getContextMenuName,
		};
	},
	data(): { draft: string, pressX: number, pressY: number }
	{
		return {
			draft: '',
			pressX: 0,
			pressY: 0,
		};
	},
	computed: {
		isEditing(): boolean
		{
			return this.editComment.isEditing(this.block.id);
		},
		// Without the right the panel is not there at all, the menu «…» included: nothing of it can be used.
		canEdit(): boolean
		{
			return !this.dragPreview && this.editComment.canEditComment();
		},
		text(): string
		{
			return this.block.node?.commentText ?? '';
		},
		colorName(): string
		{
			const name = this.block.node?.commentColorName;

			return COMMENT_COLOR_NAMES.includes(name) ? name : COMMENT_DEFAULT_COLOR;
		},
		iconPlateStyle(): { [string]: string }
		{
			const { icon, background } = COMMENT_ICON_COLORS[this.colorName];

			return { backgroundColor: background, color: icon };
		},
		iconColor(): string
		{
			return COMMENT_ICON_COLORS[this.colorName].icon;
		},
		colorLabels(): { [string]: string }
		{
			return Object.fromEntries(COMMENT_COLOR_NAMES.map((name) => [
				name,
				this.getMessage(`BIZPROCDESIGNER_EDITOR_COMMENT_COLOR_${name.toUpperCase()}`),
			]));
		},
		width(): number
		{
			return this.block.dimensions?.width ?? COMMENT_DEFAULT_WIDTH;
		},
		contextMenuItems(): Array<Object>
		{
			const items = this.blockMediator.getSettingsBlockMenuOptions(this.block).map((item) => {
				return item.id === 'copyBlock' ? { ...item, onclick: this.copyBlock } : item;
			});
			if (!this.canEdit)
			{
				return items.filter((item) => item.id === 'copyBlock');
			}

			return [
				...items,
				...this.colorNames.map((name) => ({
					id: `commentColor-${name}`,
					text: this.colorLabels[name],
					onclick: () => this.onColorChange(name),
				})),
			];
		},
	},
	watch: {
		isEditing(isEditing: boolean): void
		{
			if (isEditing)
			{
				this.draft = this.text;
				Event.bind(document, 'mousedown', this.onDocumentMouseDown, true);
				void this.$nextTick(() => this.focusField());
				announce(this.getMessage('BIZPROCDESIGNER_EDITOR_COMMENT_EDIT_ENTER_ARIA'));

				return;
			}

			Event.unbind(document, 'mousedown', this.onDocumentMouseDown, true);
			announce(this.getMessage('BIZPROCDESIGNER_EDITOR_COMMENT_EDIT_EXIT_ARIA'));
		},
		text(): void
		{
			void this.$nextTick(() => this.fitField());
		},
	},
	beforeUnmount(): void
	{
		Event.unbind(document, 'mousedown', this.onDocumentMouseDown, true);
		if (this.isEditing)
		{
			this.finishEditing();
		}

		this.blockMediator.destroy();
	},
	methods: {
		focusField(): void
		{
			const field = this.$refs.field;
			if (!field)
			{
				return;
			}

			this.fitField();
			field.focus();
			field.setSelectionRange(field.value.length, field.value.length);
		},
		// The field grows with the text by the line up to the limit of the visible lines, and scrolls after it.
		fitField(): void
		{
			const field = this.$refs.field;
			if (!field)
			{
				return;
			}

			// Whole lines: a fallback font of a glyph may stretch a line box by a pixel.
			Dom.style(field, 'height', 'auto');
			const lines = Math.round(field.scrollHeight / COMMENT_LINE_HEIGHT);
			const visibleLines = Math.min(Math.max(lines, 1), COMMENT_MAX_VISIBLE_LINES);
			Dom.style(field, 'height', `${visibleLines * COMMENT_LINE_HEIGHT}px`);
		},
		onInput(): void
		{
			this.fitField();
		},
		// The field takes no more than the limit: a paste over it keeps its beginning and says so.
		onPaste(event: ClipboardEvent): void
		{
			const field = this.$refs.field;
			const pasted = event.clipboardData?.getData('text/plain') ?? '';
			if (!field || pasted === '')
			{
				return;
			}

			const { selectionStart, selectionEnd, value } = field;
			const room = this.textLimit - (value.length - (selectionEnd - selectionStart));
			if (pasted.length <= room)
			{
				return;
			}

			event.preventDefault();
			const inserted = fitToRoom(pasted, room);
			field.setRangeText(inserted, selectionStart, selectionEnd, 'end');
			this.draft = value.slice(0, selectionStart) + inserted + value.slice(selectionEnd);
			this.fitField();
			announce(this.getMessage('BIZPROCDESIGNER_EDITOR_COMMENT_LIMIT_REACHED_ARIA'));
		},
		focusCanvas(): void
		{
			const origin = document.activeElement;
			if (!this.$el.contains(origin) && !origin?.closest?.(POPUP_SELECTOR))
			{
				return;
			}

			// Decided by where the focus is by now: a closing menu gives it back to the button of the panel
			// that opened it, a removed field drops it to the body; only a focus taken out of the node stays.
			void this.$nextTick(() => {
				const focused = document.activeElement;
				const isLost = !focused || focused === document.body;
				const isOwn = this.$el.contains(focused) || Boolean(focused?.closest?.(POPUP_SELECTOR));
				if (!isLost && !isOwn)
				{
					return;
				}

				const root = toValue(this.canvasRoot);
				(root instanceof HTMLElement ? root : this.$el)?.focus?.({ preventScroll: true });
			});
		},
		finishEditing(): void
		{
			const blockId = this.block.id;
			if (this.draft !== this.text)
			{
				this.editComment.commit(blockId, { commentText: this.draft });
			}

			this.editComment.exit(blockId);
		},
		// The menu is built before the typing and a press on it does not end the editing: the draft is
		// saved first, and the copy takes the block with the text the person sees in the field.
		copyBlock(): void
		{
			let block = this.getBlockById(this.block.id) ?? this.block;
			if (this.isEditing && this.draft !== this.text)
			{
				this.editComment.commit(block.id, { commentText: this.draft });
				// The model may not hold the written text yet at this point: the copy gets it from the draft.
				block = { ...block, node: { ...block.node, commentText: fitToRoom(this.draft, this.textLimit) } };
			}

			this.blockMediator.getCtxMenuItemCopyBlock(block).onclick();
			this.focusCanvas();
		},
		onDocumentMouseDown(event: MouseEvent): void
		{
			const target = event.target;
			if (this.$el.contains(target) || target?.closest?.(POPUP_SELECTOR))
			{
				return;
			}

			this.finishEditing();
		},
		onMouseDown(event: MouseEvent): void
		{
			this.pressX = event.clientX;
			this.pressY = event.clientY;
			this.blockMediator.handleMouseDown(event);
		},
		onMouseUp(event: MouseEvent): void
		{
			this.blockMediator.handleMouseUp(event, this.block);

			const isClick = event.button === 0
				&& !event.shiftKey
				&& !event.ctrlKey
				&& !event.metaKey
				&& Math.hypot(event.clientX - this.pressX, event.clientY - this.pressY) <= CLICK_DISTANCE_LIMIT;

			// A press on a button of the panel is the button's own: it does not open the field.
			const isOnPanel = Boolean(event.target?.closest?.(TOP_MENU_SELECTOR));

			if (isClick && !isOnPanel && !this.isEditing)
			{
				this.editComment.enter(this.block.id);
			}
		},
		onKeydown(event: KeyboardEvent): void
		{
			// Tab leaves the field like Escape does; the focus stays on the node, not lost with the field.
			// It moves before the field is gone: the move starts inside the region, so it is no entry into it.
			if (event.key === 'Tab' && this.isEditing && event.target === this.$refs.field)
			{
				event.preventDefault();
				this.focusCanvas();
				this.finishEditing();

				return;
			}

			if (event.key === 'Escape' && this.isEditing)
			{
				event.stopPropagation();
				this.finishEditing();
				this.focusCanvas();

				return;
			}

			if (event.key === 'Enter' && !this.isEditing && event.target === event.currentTarget)
			{
				event.preventDefault();
				this.editComment.enter(this.block.id);
			}
		},
		// A text taller than the node scrolls inside it: the wheel does not reach the canvas then.
		onWheel(event: WheelEvent): void
		{
			const scroller = this.isEditing ? this.$refs.field : this.$refs.text;
			if (scroller && scroller.scrollHeight > scroller.clientHeight)
			{
				event.stopPropagation();
			}
		},
		onColorChange(colorName: string): void
		{
			if (colorName === this.colorName)
			{
				return;
			}

			this.editComment.commit(this.block.id, { commentColorName: colorName });
			this.focusCanvas();
			announce(formatPhrase(this.getMessage('BIZPROCDESIGNER_EDITOR_COMMENT_COLOR_CHANGED_ARIA'), {
				COLOR: this.getMessage(`BIZPROCDESIGNER_EDITOR_COMMENT_COLOR_${colorName.toUpperCase()}`),
			}));
		},
		onDeleted(): void
		{
			this.editComment.exit(this.block.id);
		},
	},
	template: `
		<MoveableBlock
			:block="block"
			class="bizprocdesigner-block-comment-node editor-chart-a11y-focus-ring"
			v-bind="diagramA11y.nodeAttrs(block.id)"
			@keydown="onKeydown"
			@wheel="onWheel"
		>
			<template #default="{ isHighlighted, isDragged, isDisabled, isMakeNewConnection }">
				<BlockContainer
					class="bizprocdesigner-block-comment"
					:class="{ '--drag-preview': dragPreview, '--read-only': !canEdit }"
					:block="block"
					:width="width"
					:highlighted="(isHighlighted || isEditing) && !isDragged"
					:disabled="isDisabled"
					:hoverable="!isMakeNewConnection"
					:contextMenuItems="contextMenuItems"
					@mousedown="onMouseDown"
					@mouseup="onMouseUp"
				>
					<BlockLayoutWidget
						:block="block"
						:dragged="isDragged"
						:disabled="isDisabled"
						:hoverable="!isMakeNewConnection"
					>
						<template v-if="canEdit" #top-menu>
							<DeleteBlockIconBtn
								:blockId="block.id"
								:disabled="isDisabled"
								:aria-label="deleteLabel"
								@deletedBlock="onDeleted"
							/>
							<IconDivider/>
							<ColorMenuTopBtn
								:colorName="colorName"
								:options="colorNames"
								:optionLabels="colorLabels"
								:markPressed="true"
								:contextMenuName="getContextMenuName(block.id)"
								:aria-label="colorLabel"
								@update:colorName="onColorChange"
							/>
							<MoreMenuTopBtn
								:block="block"
								:moreMenuItems="contextMenuItems"
								:aria-label="moreLabel"
							/>
						</template>

						<template #default>
							<div class="bizprocdesigner-block-comment__body">
								<span
									class="bizprocdesigner-block-comment__icon"
									:style="iconPlateStyle"
									:data-testid="$testId('bizprocdesigner-block-comment-icon', block.id)"
								>
									<BIcon :name="iconSet.MESSAGE" :size="32" :color="iconColor"/>
								</span>
								<textarea
									v-if="isEditing"
									ref="field"
									v-model="draft"
									class="bizprocdesigner-block-comment__field"
									:maxlength="textLimit"
									:aria-label="textFieldLabel"
									rows="1"
									@input="onInput"
									@paste="onPaste"
									@mousedown.stop
									@mouseup.stop
								></textarea>
								<div
									v-else
									ref="text"
									class="bizprocdesigner-block-comment__text"
									:class="{ '--placeholder': text === '' }"
								>{{ text === '' ? placeholder : text }}</div>
							</div>
						</template>

						<template #status>
							<UpdatePublishedStatusLabel :block="block"/>
						</template>
					</BlockLayoutWidget>
				</BlockContainer>
			</template>
		</MoveableBlock>
	`,
};
