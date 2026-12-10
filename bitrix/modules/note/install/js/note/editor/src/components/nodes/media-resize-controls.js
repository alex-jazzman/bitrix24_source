import { Loc, Type } from 'main.core';
import { BIcon } from 'ui.icon-set.api.vue';
import { ImageAlignLeftIcon, ImageAlignCenterIcon, ImageAlignRightIcon } from '../ui/icons';

// Shared resize handles + align/replace overlay pill, used by both image and video node views.
export const MediaResizeControls = {
	components: {
		ImageAlignLeftIcon,
		ImageAlignCenterIcon,
		ImageAlignRightIcon,
		BIcon,
	},
	props: {
		showHandles: { type: Boolean, default: false },
		showOverlay: { type: Boolean, default: false },
		overlayStyle: { type: Object, default: () => ({}) },
		align: { type: String, default: 'center' },
		alignTitles: { type: Object, default: () => ({}) },
		resizeValue: { type: Number, default: 100 },
		resizeMin: { type: Number, default: 10 },
		resizeMax: { type: Number, default: 100 },
		resizeStep: { type: Number, default: 5 },
		resizeTitles: { type: Object, default: () => ({}) },
		// 'both' (an HTML frame): the bottom corners change the width and the height, the middle of the bottom
		// the height alone; the keys reach the sizes through the corners.
		resizeAxes: { type: String, default: 'width' },
		// The handle being dragged ('left' | 'right' | 'bottom' | 'corner-left' | 'corner-right'), or null.
		resizeSide: { type: String, default: null },
		// The pill without the alignment (a frame shown to a reader or on a phone keeps its own actions only).
		showAlign: { type: Boolean, default: true },
		overlayClass: { type: [String, Object, Array], default: null },
		resizeHeightValue: { type: Number, default: 480 },
		resizeHeightMin: { type: Number, default: 160 },
		resizeHeightMax: { type: Number, default: 2000 },
		pointerResizing: { type: Boolean, default: false },
		onStartResize: { type: Function, default: null },
		onResize: { type: Function, default: null },
		onSyncResize: { type: Function, default: null },
		onSetAlign: { type: Function, default: null },
		// null = no replace button (video); function = show replace button (image)
		onReplace: { type: Function, default: null },
		replaceTitle: { type: String, default: '' },
		// null = no source-edit button (image, uploaded video); function = show it (video by link)
		onEditSource: { type: Function, default: null },
		editSourceTitle: { type: String, default: '' },
	},
	computed: {
		resizesHeight(): boolean
		{
			return this.resizeAxes === 'both';
		},
		// The handle of a box sized both ways is one slider of the width: the arrows along the height are said
		// in words, and the change of the height comes in the value text (its number stays the width).
		resizeKeysHint(): ?string
		{
			return this.resizesHeight ? Loc.getMessage('NOTE_EDITOR_MEDIA_RESIZE_SIZE_KEYS') : null;
		},
		resizeKeys(): ?string
		{
			return this.resizesHeight ? 'ArrowLeft ArrowRight ArrowUp ArrowDown Home End' : null;
		},
		resizeValueText(): string
		{
			if (this.resizesHeight)
			{
				return Loc.getMessage('NOTE_EDITOR_MEDIA_RESIZE_SIZE_VALUE', {
					'#WIDTH#': this.resizeValue,
					'#HEIGHT#': this.resizeHeightValue,
				});
			}

			return `${this.resizeValue}%`;
		},
		// One divider before the block-specific actions, no matter how many of them a node has.
		hasNodeActions(): boolean
		{
			return Boolean(this.onReplace) || Boolean(this.onEditSource) || Boolean(this.$slots.default);
		},
		// The side handles of an image and a video; a frame is sized by its bottom corners instead.
		sideSides(): string[]
		{
			return this.resizesHeight ? [] : ['left', 'right'];
		},
	},
	methods: {
		clampResizeValue(value: number): number
		{
			return Math.min(Math.max(value, this.resizeMin), this.resizeMax);
		},
		commitResizeValue(value: number, height: number = this.resizeHeightValue): void
		{
			if (!Number.isFinite(value) || !Number.isFinite(height) || !Type.isFunction(this.onResize))
			{
				return;
			}

			const normalized = this.clampResizeValue(value);
			if (!this.resizesHeight)
			{
				if (normalized !== this.resizeValue)
				{
					this.onResize(normalized);
				}

				return;
			}

			const normalizedHeight = Math.min(Math.max(Math.round(height), this.resizeHeightMin), this.resizeHeightMax);
			if (normalized !== this.resizeValue || normalizedHeight !== this.resizeHeightValue)
			{
				this.onResize(normalized, normalizedHeight);
			}
		},
		// Both axes: the arrows across change the width by 1% and the arrows along the height by 10 px,
		// tenfold and fivefold with Shift - a page needs finer steps than an image.
		keyboardSizeChange(event: KeyboardEvent): ?{ width: number, height: number }
		{
			const widthStep = event.shiftKey ? 10 : 1;
			const heightStep = event.shiftKey ? 50 : 10;
			const changes = {
				ArrowLeft: [-widthStep, 0],
				ArrowRight: [widthStep, 0],
				ArrowUp: [0, -heightStep],
				ArrowDown: [0, heightStep],
			};
			const change = changes[event.key];
			if (change)
			{
				return { width: this.resizeValue + change[0], height: this.resizeHeightValue + change[1] };
			}

			if (event.key === 'Home' || event.key === 'End')
			{
				return {
					width: event.key === 'Home' ? this.resizeMin : this.resizeMax,
					height: this.resizeHeightValue,
				};
			}

			return null;
		},
		handleResizeInput(event: Event): void
		{
			if (this.pointerResizing || !(event.currentTarget instanceof HTMLInputElement))
			{
				return;
			}

			this.commitResizeValue(Number(event.currentTarget.value));
		},
		handleResizeFocus(): void
		{
			if (Type.isFunction(this.onSyncResize))
			{
				this.onSyncResize();
			}
		},
		handleClasses(side: string): Object
		{
			return {
				'note-editor-media-resize-handle--active': this.resizeSide === side,
			};
		},
		handleResizeKeydown(event: KeyboardEvent): void
		{
			if (this.resizesHeight)
			{
				const size = this.keyboardSizeChange(event);
				if (size)
				{
					event.preventDefault();
					event.stopPropagation();
					this.commitResizeValue(size.width, size.height);
				}

				return;
			}

			const changes = {
				ArrowLeft: -this.resizeStep,
				ArrowDown: -this.resizeStep,
				ArrowRight: this.resizeStep,
				ArrowUp: this.resizeStep,
			};
			let value = null;

			const change = changes[event.key];
			if (Number.isFinite(change))
			{
				value = this.resizeValue + change;
			}
			else if (event.key === 'Home')
			{
				value = this.resizeMin;
			}
			else if (event.key === 'End')
			{
				value = this.resizeMax;
			}

			if (value === null)
			{
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			this.commitResizeValue(value);
		},
	},
	// language=Vue
	template: `
		<template v-if="showHandles">
			<span
				v-for="side in sideSides"
				:key="side"
				class="note-editor-media-resize-handle"
				:class="['note-editor-media-resize-handle--' + side, handleClasses(side)]"
				contenteditable="false"
				@pointerdown="onStartResize(side, $event)"
			>
				<input
					type="range"
					class="note-editor-media-resize-input"
					:min="resizeMin"
					:max="resizeMax"
					:step="resizeStep"
					:value="resizeValue"
					:aria-label="resizeTitles[side]"
					:aria-valuetext="resizeValueText"
					:aria-description="resizeKeysHint"
					:aria-keyshortcuts="resizeKeys"
					@focus="handleResizeFocus"
					@input="handleResizeInput"
					@keydown="handleResizeKeydown"
					:data-testid="'note-editor-media-resize-' + side"
				/>
			</span>
			<template v-if="resizesHeight">
				<span
					v-for="side in ['left', 'right']"
					:key="'corner-' + side"
					class="note-editor-media-resize-handle note-editor-media-resize-handle--corner"
					:class="['note-editor-media-resize-handle--corner-' + side, handleClasses('corner-' + side)]"
					contenteditable="false"
					:data-testid="'note-editor-media-resize-corner-' + side"
					@pointerdown="onStartResize('corner-' + side, $event)"
				>
					<input
						type="range"
						class="note-editor-media-resize-input"
						:min="resizeMin"
						:max="resizeMax"
						step="1"
						:value="resizeValue"
						:aria-label="resizeTitles[side]"
						:aria-valuetext="resizeValueText"
						:aria-description="resizeKeysHint"
						:aria-keyshortcuts="resizeKeys"
						@focus="handleResizeFocus"
						@input="handleResizeInput"
						@keydown="handleResizeKeydown"
						:data-testid="'note-editor-media-resize-' + side"
					/>
				</span>
				<span
					class="note-editor-media-resize-handle note-editor-media-resize-handle--bottom"
					:class="handleClasses('bottom')"
					contenteditable="false"
					aria-hidden="true"
					data-testid="note-editor-media-resize-bottom"
					@pointerdown="onStartResize('bottom', $event)"
				></span>
			</template>
		</template>
		<div
			v-if="showOverlay"
			class="note-editor-media-overlay"
			:class="overlayClass"
			:style="overlayStyle"
			contenteditable="false"
			@mousedown.prevent
		>
			<template v-if="$slots.lead">
				<slot name="lead"></slot>
				<span v-if="showAlign || hasNodeActions" class="note-editor-media-overlay-divider" aria-hidden="true"></span>
			</template>
			<template v-if="showAlign">
				<button
					type="button"
					class="note-editor-media-overlay-btn"
					:class="{ 'note-editor-media-overlay-btn--active': align === 'left' }"
					:title="alignTitles.left"
					:aria-label="alignTitles.left"
					:aria-pressed="align === 'left'"
					@click="onSetAlign('left')"
					data-testid="note-editor-media-align-left"
					>
					<ImageAlignLeftIcon aria-hidden="true"/>
				</button>
				<button
					type="button"
					class="note-editor-media-overlay-btn"
					:class="{ 'note-editor-media-overlay-btn--active': align === 'center' }"
					:title="alignTitles.center"
					:aria-label="alignTitles.center"
					:aria-pressed="align === 'center'"
					@click="onSetAlign('center')"
					data-testid="note-editor-media-align-center"
					>
					<ImageAlignCenterIcon aria-hidden="true"/>
				</button>
				<button
					type="button"
					class="note-editor-media-overlay-btn"
					:class="{ 'note-editor-media-overlay-btn--active': align === 'right' }"
					:title="alignTitles.right"
					:aria-label="alignTitles.right"
					:aria-pressed="align === 'right'"
					@click="onSetAlign('right')"
					data-testid="note-editor-media-align-right"
					>
					<ImageAlignRightIcon aria-hidden="true"/>
				</button>
				<span v-if="hasNodeActions" class="note-editor-media-overlay-divider" aria-hidden="true"></span>
			</template>
			<button
				v-if="onReplace"
				type="button"
				class="note-editor-media-overlay-btn"
				:title="replaceTitle"
				:aria-label="replaceTitle"
				@click="onReplace()"
				data-testid="note-editor-media-replace"
			>
				<BIcon name="o-change-order" :size="24" aria-hidden="true"/>
			</button>
			<button
				v-if="onEditSource"
				type="button"
				class="note-editor-media-overlay-btn"
				:title="editSourceTitle"
				:aria-label="editSourceTitle"
				data-testid="note-editor-media-source-open"
				@click="onEditSource()"
			>
				<BIcon name="o-link-update" :size="24" aria-hidden="true"/>
			</button>
			<slot></slot>
		</div>
	`,
};
