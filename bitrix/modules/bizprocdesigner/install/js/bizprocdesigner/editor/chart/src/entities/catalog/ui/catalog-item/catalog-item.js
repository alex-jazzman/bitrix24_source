import { Text, Type } from 'main.core';
import { DragBlock, useContextMenu, type DragData } from 'bizprocdesigner.block-diagram';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { computed, useTemplateRef } from 'ui.vue3';
import { hint } from 'ui.vue3.directives.hint';

import { BLOCK_TYPES } from '../../../../entities/blocks';
import { getBackgroundImage } from '../../../../shared/utils';
import { getDragItemSlotName, prepareNewBlock, type CatalogDragBlock, type GetDragItemSlotName } from '../../utils';

import './catalog-item.css';
import '../catalog-focus-ring.css';

type CatalogItemSetup = {
	preparedBlock: CatalogDragBlock,
	subtitleId: string,
	catalogItemClassNames: { [string]: boolean },
	iconWrapperClassNames: { [string]: boolean },
	isTrigger: boolean,
	getDragItemSlotName: GetDragItemSlotName,
	getIconName: (name: ?string) => string,
	getIconColor: (colorIndex: ?Number) => ?string;
	isUrl: (value: string) => boolean,
	getBackgroundImage: (value: string) => Object,
	onDragStartCapture: (event: DragEvent) => void,
	onDragStart: (event: DragEvent) => void,
	onDragEnd: (event: DragEvent) => void,
};

const CATALOG_ITEM_CLASS_NAMES = {
	base: 'editor-chart-catalog-item',
	active: '--active',
	drag: '--drag',
};

const ICON_WRAPPER_CLASS_NAMES = {
	base: 'editor-chart-catalog-item__icon-wrapper',
	bg_0: '--bg-0',
	bg_1: '--bg-1',
	bg_2: '--bg-2',
	bg_3: '--bg-3',
	bg_4: '--bg-4',
	bg_5: '--bg-5',
	bg_6: '--bg-6',
	bg_7: '--bg-7',
	bg_8: '--bg-8',
};

const ICON_COLORS = {
	0: 'var(--designer-bp-ai-icons)',
	1: 'var(--designer-bp-entities-icons)',
	2: 'var(--designer-bp-employe-icons)',
	3: 'var(--designer-bp-technical-icons)',
	4: 'var(--designer-bp-communication-icons)',
	5: 'var(--designer-bp-storage-icons)',
	6: 'var(--designer-bp-afiliate-icons)',
	7: 'var(--ui-color-palette-white-base)',
	8: 'var(--ui-color-palette-white-base)',
};

const DEFAULT_ICON_NAME = Outline.FOLDER;

function createCatalogItemSubtitleId(): string
{
	return `editor-chart-catalog-item-subtitle-${Text.getRandom().toLowerCase()}`;
}

function getIconName(name: ?string): string
{
	if (name && Object.prototype.hasOwnProperty.call(Outline, name))
	{
		return Outline[name];
	}

	return DEFAULT_ICON_NAME;
}

function getIconColor(colorIndex: ?Number): ?string
{
	if (colorIndex !== false && ICON_COLORS[colorIndex])
	{
		return ICON_COLORS[colorIndex];
	}

	return null;
}

function isUrl(value: string): boolean
{
	return Type.isString(value) && value.startsWith('https://');
}

// @vue/component
export const CatalogItem = {
	name: 'catalog-item',
	components: {
		BIcon,
	},
	directives: {
		DragBlock,
		hint,
	},
	props: {
		/** @type CatalogMenuItem */
		item: {
			type: Object,
			required: true,
		},
		active: {
			type: Boolean,
			default: false,
		},
		dragDisabled: {
			type: Boolean,
			default: false,
		},
	},
	setup(props): CatalogItemSetup
	{
		const draggedItem = useTemplateRef('draggedItem');
		const preparedBlock: CatalogDragBlock = computed(() => prepareNewBlock(props.item));

		const catalogItemClassNames = computed((): { [string]: boolean } => ({
			[CATALOG_ITEM_CLASS_NAMES.base]: true,
			[CATALOG_ITEM_CLASS_NAMES.active]: props.active,
		}));

		const iconWrapperClassNames = computed((): { [string]: boolean } => {
			if (isUrl(props.item.icon))
			{
				return {
					[ICON_WRAPPER_CLASS_NAMES.base]: true,
					'--custom': true,
				};
			}

			const baseStyles = {
				[ICON_WRAPPER_CLASS_NAMES.base]: true,
				[ICON_WRAPPER_CLASS_NAMES.bg_0]: props.item.colorIndex === 0,
				[ICON_WRAPPER_CLASS_NAMES.bg_1]: props.item.colorIndex === 1,
				[ICON_WRAPPER_CLASS_NAMES.bg_2]: props.item.colorIndex === 2,
				[ICON_WRAPPER_CLASS_NAMES.bg_3]: props.item.colorIndex === 3,
				[ICON_WRAPPER_CLASS_NAMES.bg_4]: props.item.colorIndex === 4,
				[ICON_WRAPPER_CLASS_NAMES.bg_5]: props.item.colorIndex === 5,
				[ICON_WRAPPER_CLASS_NAMES.bg_6]: props.item.colorIndex === 6,
				[ICON_WRAPPER_CLASS_NAMES.bg_7]: props.item.colorIndex === 7,
				[ICON_WRAPPER_CLASS_NAMES.bg_8]: props.item.colorIndex === 8,
			};

			if (props.item.type === BLOCK_TYPES.TOOL)
			{
				baseStyles['--rounded'] = true;
			}

			return baseStyles;
		});

		const isTrigger = computed((): boolean => props.item.type === BLOCK_TYPES.TRIGGER);

		const dragPayload = computed(() => ({
			dragData: preparedBlock,
			dragImage: draggedItem,
		}));

		const { closeContextMenu } = useContextMenu();

		function getDragPayload(): DragData
		{
			return {
				dragData: prepareNewBlock(props.item),
				dragImage: draggedItem,
			};
		}

		function onDragStart(): void
		{
			closeContextMenu();
		}

		function onDragStartCapture(event: DragEvent): void
		{
			if (!props.dragDisabled)
			{
				return;
			}

			event.preventDefault();
			event.stopImmediatePropagation();
		}

		return {
			dragPayload,
			preparedBlock,
			subtitleId: createCatalogItemSubtitleId(),
			catalogItemClassNames,
			iconWrapperClassNames,
			isTrigger,
			getDragItemSlotName,
			getDragPayload,
			getIconName,
			getIconColor,
			isUrl,
			getBackgroundImage,
			onDragStartCapture,
			onDragStart,
		};
	},
	template: `
		<div
			v-drag-block="getDragPayload"
			:class="catalogItemClassNames"
			:data-test-id="$testId('catalogItem', item.id)"
			role="button"
			tabindex="-1"
			:aria-label="item.title"
			:aria-describedby="item.subtitle ? subtitleId : null"
			@dragstart.capture="onDragStartCapture"
			@dragstart="onDragStart"
		>
			<div
				ref="draggedItem"
				class="editor-chart-catalog-item__drag-item"
			>
				<slot
					:name="getDragItemSlotName(preparedBlock.type)"
					:item="preparedBlock"
				/>
			</div>
			<div class="editor-chart-catalog-item__icon-container">
				<!--
					The tab lies under the tile and only its left edge shows, the way the trigger block
					wears one on the canvas. It is drawn before the tile so the opaque tile covers the rest.
				-->
				<span
					v-if="isTrigger"
					class="editor-chart-catalog-item__trigger-tab"
					aria-hidden="true"
				/>
				<div :class="iconWrapperClassNames">
					<div
						v-if="isUrl(item.icon)"
						:style="getBackgroundImage(item.icon)"
						class="ui-selector-item-avatar"
					/>
					<BIcon
						v-else
						:name="getIconName(item.icon)"
						:color="getIconColor(item.colorIndex)"
						:size="28"
						class="editor-chart-catalog-item__icon"
					/>
				</div>
			</div>
			<div class="editor-chart-catalog-item__content">
				<div class="editor-chart-catalog-item__title">
					{{ item.title }}
				</div>
				<div
					v-if="item.subtitle"
					:id="subtitleId"
					class="editor-chart-catalog-item__subtitle">
					{{ item.subtitle }}
				</div>
			</div>
		</div>
	`,
};
