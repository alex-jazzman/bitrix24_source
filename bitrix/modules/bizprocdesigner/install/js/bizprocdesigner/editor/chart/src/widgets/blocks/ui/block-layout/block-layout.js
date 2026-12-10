import { useBlockDiagram } from 'bizprocdesigner.block-diagram';

import {
	BlockLayout,
	BLOCK_LAYOUT_SLOT_NAMES,
	MoreMenuTopBtn,
	VersionDiffMark,
	getContextMenuName,
	diagramStore as useDiagramStore,
} from '../../../../entities/blocks';
import { useVersionHistoryStore, type BlockDiffCategory } from '../../../../entities/blocks/stores/version-history';

import type { BlockId } from '../../../../shared/types';

type BlockLayoutWidgetSetup = {
	openedContextMenuName: string | null,
	getContextMenuName: (blockId: BlockId) => string,
	blockLayoutSlotNames: { [string]: string },
	diagramStore: Object,
	versionHistoryStore: Object,
};

// @vue/component
export const BlockLayoutWidget = {
	name: 'BlockLayoutWidget',
	components: {
		BlockLayout,
		MoreMenuTopBtn,
		VersionDiffMark,
	},
	props: {
		/** @type Block */
		block: {
			type: Object,
			required: true,
		},
		/** @type Array<DiagramContextMenuItemOptions> */
		moreMenuItems: {
			type: Array,
			default: () => ([]),
		},
		// the name of the menu button; a block that gives none leaves the button its own
		moreMenuAriaLabel: {
			type: String,
			default: '',
		},
		showTopMenu: {
			type: Boolean,
			default: false,
		},
		dragged: {
			type: Boolean,
			default: false,
		},
		resized: {
			type: Boolean,
			default: false,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		hoverable: {
			type: Boolean,
			default: true,
		},
		movableByTitle: {
			type: Boolean,
			default: false,
		},
	},
	setup(): BlockLayoutWidgetSetup
	{
		const { openedContextMenuName } = useBlockDiagram();

		return {
			openedContextMenuName,
			getContextMenuName,
			blockLayoutSlotNames: BLOCK_LAYOUT_SLOT_NAMES,
			diagramStore: useDiagramStore(),
			versionHistoryStore: useVersionHistoryStore(),
		};
	},
	computed: {
		isShowTopMenu(): boolean
		{
			return this.openedContextMenuName === getContextMenuName(this.block.id) || this.showTopMenu;
		},
		isShowEditingTopMenu(): boolean
		{
			return !this.diagramStore.isWriteLocked;
		},
		isShowMoreMenu(): boolean
		{
			return this.moreMenuItems.length > 0;
		},
		// Fallthrough attributes override the name the button gives itself, an empty one included:
		// the attribute is passed only when there is a name to put instead.
		moreMenuAttrs(): { [string]: string }
		{
			return this.moreMenuAriaLabel ? { 'aria-label': this.moreMenuAriaLabel } : {};
		},
		versionDiffCategory(): ?BlockDiffCategory
		{
			return this.diagramStore.isVersionViewMode
				? this.versionHistoryStore.getBlockDiffCategory(this.block.id)
				: null;
		},
		versionDiffClass(): ?string
		{
			return this.versionDiffCategory ? `--version-diff-${this.versionDiffCategory}` : null;
		},
	},
	template: `
		<BlockLayout
			:block="block"
			:dragged="dragged"
			:resized="resized"
			:disabled="disabled"
			:hoverable="hoverable"
			:movableByTitle="movableByTitle"
			:showTopMenu="isShowTopMenu"
			:class="versionDiffClass"
		>
			<template
				v-if="$slots[blockLayoutSlotNames.TOP_MENU]"
				#[blockLayoutSlotNames.TOP_MENU]
			>
				<slot v-if="isShowEditingTopMenu" :name="blockLayoutSlotNames.TOP_MENU"/>
				<MoreMenuTopBtn
					v-if="isShowMoreMenu"
					:block="block"
					:moreMenuItems="moreMenuItems"
					v-bind="moreMenuAttrs"
				/>
			</template>

			<template
				v-if="$slots[blockLayoutSlotNames.TOP_MENU_TITLE]"
				#[blockLayoutSlotNames.TOP_MENU_TITLE]
			>
				<slot :name="blockLayoutSlotNames.TOP_MENU_TITLE"/>
			</template>

			<template
				v-if="$slots[blockLayoutSlotNames.HEADER]"
				#[blockLayoutSlotNames.HEADER]
			>
				<slot :name="blockLayoutSlotNames.HEADER"/>
			</template>

			<template
				v-if="$slots[blockLayoutSlotNames.DEFAULT]"
				#[blockLayoutSlotNames.DEFAULT]
			>
				<slot :name="blockLayoutSlotNames.DEFAULT"/>
			</template>

			<template
				v-if="$slots[blockLayoutSlotNames.LEFT]"
				#[blockLayoutSlotNames.LEFT]
			>
				<slot :name="blockLayoutSlotNames.LEFT"/>
			</template>

			<template
				v-if="$slots[blockLayoutSlotNames.STATUS]"
				#[blockLayoutSlotNames.STATUS]
			>
				<slot :name="blockLayoutSlotNames.STATUS"/>
			</template>

			<template
				v-if="versionDiffCategory"
				#[blockLayoutSlotNames.MARK]
			>
				<VersionDiffMark :category="versionDiffCategory"/>
			</template>
		</BlockLayout>
	`,
};
