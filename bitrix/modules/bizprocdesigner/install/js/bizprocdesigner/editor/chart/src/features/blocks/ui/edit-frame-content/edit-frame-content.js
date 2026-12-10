import { useBlockDiagram } from 'bizprocdesigner.block-diagram';
import { nextTick, toValue } from 'ui.vue3';
import {
	TextEditor,
	textEditorServices,
} from '../../../../shared/ui';
import {
	ContentSeparator,
	FRAME_TEXT_ALIGN_OPTIONS,
} from '../../../../entities/blocks';
import { getCanvasFocusReturn } from '../../../../shared/utils/canvas-action-focus';
import { focusProgrammatically } from '../../../../shared/utils/focus';

function getInitialTextEditorService(props: Object): Object
{
	return textEditorServices.get(props.block.id);
}

// @vue/component
export const EditFrameContent = {
	name: 'EditFrameContent',
	components: {
		TextEditor,
		ContentSeparator,
	},
	props: {
		/** @type Block */
		block: {
			type: Object,
			required: true,
		},
		width: {
			type: Number,
			default: 0,
		},
		height: {
			type: Number,
			default: 0,
		},
		readonly: {
			type: Boolean,
			default: true,
		},
		resizing: {
			type: Boolean,
			default: false,
		},
	},
	setup(props): Object
	{
		const { updateBlock, zoom, blockDiagramRef } = useBlockDiagram();

		return {
			zoom,
			textEditorService: getInitialTextEditorService(props),
			updateBlock,
			blockDiagramRef,
		};
	},
	computed: {
		frameTextContentAttributes(): Object
		{
			return {
				'data-bizprocdesigner-frame-text-content': true,
			};
		},
		isEditing(): boolean
		{
			return this.textEditorService.isEdit.value;
		},
		frameTextAlign(): string
		{
			return this.block?.node?.frameTextAlign ?? FRAME_TEXT_ALIGN_OPTIONS.NONE;
		},
		frameContent: {
			get(): string
			{
				return this.block.node.frameContent;
			},
			set(frameContent: string): void
			{
				this.updateBlock({
					...this.block,
					node: {
						...this.block.node,
						frameContent,
					},
				});
			},
		},
		frameContentFiles: {
			get(): Array<Object>
			{
				return this.block.node.frameContentFiles;
			},
			set(frameContentFiles): void
			{
				this.updateBlock({
					...this.block,
					node: {
						...this.block.node,
						frameContentFiles,
					},
				});
			},
		},
		frameSeparatorPosition: {
			get(): number
			{
				return this.block.node.frameSeparatorPosition;
			},
			set(frameSeparatorPosition: number): void
			{
				this.updateBlock({
					...this.block,
					node: {
						...this.block.node,
						frameSeparatorPosition,
					},
				});
			},
		},
	},
	watch: {
		isEditing(editing: boolean): void
		{
			const focusedElement = document.activeElement;
			if (editing || !this.$el?.contains(focusedElement))
			{
				return;
			}

			void nextTick(() => {
				if (document.activeElement !== focusedElement && document.activeElement !== document.body)
				{
					getCanvasFocusReturn()?.cancel();

					return;
				}

				focusProgrammatically(toValue(this.blockDiagramRef));
				getCanvasFocusReturn()?.complete();
			});
		},
	},
	methods: {
		onEditorEscape(event: KeyboardEvent): void
		{
			event.stopPropagation();
		},
	},
	template: `
		<ContentSeparator
			v-model:separatorPosition="frameSeparatorPosition"
			:blockId="block.id"
			:contentPosition="frameTextAlign"
			:width="width"
			:height="height"
			:zoom="zoom"
			:contentScrollable="isEditing"
			:resizing="resizing"
			:contentAttributes="frameTextContentAttributes"
		>
			<template #content="{ height }">
				<!--<EditFrameContent
					:block="block"
					:height="height"
				/>-->

				<TextEditor
					@keydown.esc="onEditorEscape"
					v-model:text="frameContent"
					v-model:files="frameContentFiles"
					:id="block.id"
				/>
			</template>
		</ContentSeparator>
	`,
};
